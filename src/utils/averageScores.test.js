/**
 * Averages of assessment scores leave unscored items out, say how many items
 * they cover, and agree wherever they appear.
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import jsPDF from 'jspdf';
import Dashboard from '../pages/Dashboard';
import useAssessmentsStore from '../stores/assessmentsStore';
import useEvaluationsStore from '../stores/evaluationsStore';
import useRequirementsStore from '../stores/requirementsStore';
import useUIStore from '../stores/uiStore';
import { generateAuditReportMarkdown } from './auditReportMarkdown';
import { generateExecutiveSummary } from './executiveSummaryPDF';
import { averageScores, coverageText } from './scoringScale';

// Charts have no size in jsdom, so these stand-ins show the data they are given.
jest.mock('recharts', () => {
  const showData = (type) => ({ data }) => <div data-testid={type}>{JSON.stringify(data)}</div>;
  return {
    ...jest.requireActual('recharts'),
    ResponsiveContainer: ({ children }) => <div>{children}</div>,
    ComposedChart: showData('ComposedChart'),
    RadarChart: showData('RadarChart')
  };
});

const quarter = (actualScore, targetScore, testingStatus = 'Complete') => ({ actualScore, targetScore, testingStatus, observations: '' });
const unscored = (targetScore = 0) => quarter(0, targetScore, 'Not Started');

describe('averageScores', () => {
  it('leaves unscored items out of both averages', () => {
    expect(averageScores([quarter(6, 7), quarter(4, 5), unscored(9), unscored()]))
      .toEqual({ actual: 5, target: 6, isComparable: true, scored: 2, total: 4 });
  });

  it.each(['Submitted', 'Complete'])('counts a 0 once testing is %s', (status) => {
    expect(averageScores([quarter(6, 6), quarter(0, 6, status)])).toMatchObject({ actual: 3, scored: 2 });
  });

  it('has no score for a group with nothing scored, but keeps its targets', () => {
    expect(averageScores([unscored(8), unscored(6), unscored()]))
      .toEqual({ actual: null, target: 7, isComparable: false, scored: 0, total: 3 });
    expect(averageScores([unscored(), undefined])).toMatchObject({ actual: null, target: null, total: 2 });
    expect(averageScores([])).toEqual({ actual: null, target: null, isComparable: false, scored: 0, total: 0 });
  });

  it('does not read a target that is not set as 0', () => {
    expect(averageScores([quarter(6, 8), quarter(4, 0)])).toMatchObject({ actual: 5, target: 8, isComparable: true });
    expect(averageScores([quarter(6, 0), unscored(8)])).toMatchObject({ actual: 6, target: 8, isComparable: false });
  });

  it('describes coverage only when it is partial', () => {
    expect(coverageText({ scored: 3, total: 5 })).toBe('3 of 5 scored');
    expect(coverageText({ scored: 5, total: 5 })).toBe('');
    expect(coverageText({ scored: 0, total: 5 })).toBe('');
  });
});

// Govern is partly scored over two uneven categories and holds a real 0, Protect
// is fully scored, Detect is not scored, and Recover is scored without a target.
const Q2 = {
  'GV.OC-01': quarter(7, 6),
  'GV.OC-02': quarter(6, 6),
  'GV.OC-03': quarter(0, 6, 'Submitted'),
  'GV.OC-04': unscored(9),
  'GV.PO-01': quarter(8, 7),
  'PR.AA-01': quarter(4, 6),
  'DE.CM-01': unscored(),
  'RC.RP-01': quarter(5, 0)
};
const FUNCTIONS = { GV: 'GOVERN (GV)', PR: 'PROTECT (PR)', DE: 'DETECT (DE)', RC: 'RECOVER (RC)' };
const requirements = Object.keys(Q2).map((id) => ({
  id, subcategoryId: id, function: FUNCTIONS[id.slice(0, 2)], category: `Category (${id.slice(0, 5)})`, frameworkId: 'nist-csf'
}));
const assessment = (quarters = Q2, Q1 = {}) => ({
  id: 'ASM-1',
  name: 'Alma Security 2026',
  scopeType: 'requirements',
  scoringScale: 10,
  year: 2026,
  scopeIds: Object.keys(quarters),
  observations: Object.fromEntries(Object.entries(quarters).map(([id, q]) => [id, { quarters: { Q1: Q1[id] || unscored(), Q2: q } }])),
  createdDate: '2026-01-01T00:00:00.000Z',
  lastModified: '2026-01-01T00:00:00.000Z'
});

const showDashboard = (item) => {
  useRequirementsStore.setState({ requirements });
  useAssessmentsStore.setState({ assessments: [item], currentAssessmentId: item.id });
  useUIStore.setState({ selectedAssessmentId: item.id, selectedQuarter: 2 });
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
};
const chartData = (type) => JSON.parse(screen.getAllByTestId(type)[0].textContent);
const row = (name) => within(screen.getAllByRole('row').find((r) => within(r).queryByRole('cell', { name })));
const cells = (name) => row(name).getAllByRole('cell').map((cell) => cell.textContent);

const reportParams = (item) => ({ assessment: item, requirements, findings: [], artifacts: [], selectedQuarter: 2 });
const auditReport = (item) =>
  generateAuditReportMarkdown({ ...reportParams(item), reportMetadata: { organizationName: 'Alma Security', reportDate: '2026-07-20' } });
const pdfText = (item) => {
  let output;
  jsPDF.API.save = function save() { output = this.output(); return this; };
  generateExecutiveSummary(reportParams(item));
  return output;
};

beforeEach(() => {
  URL.createObjectURL = () => 'blob:report';
  URL.revokeObjectURL = () => {};
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});
afterEach(() => {
  delete jsPDF.API.save;
  jest.restoreAllMocks();
});

describe('one average everywhere', () => {
  // (7 + 6 + 0 + 8 + 4 + 5) / 6 = 5.0, against targets (6 + 6 + 6 + 7 + 6) / 5 = 6.2
  it('agrees between the Overall Score card, the Grand Total and both reports', () => {
    showDashboard(assessment());
    /* eslint-disable testing-library/no-node-access */
    const card = screen.getByText('Overall Score').closest('.terminal-kpi');
    /* eslint-enable testing-library/no-node-access */
    expect(within(card).getByText('5.0')).toBeInTheDocument();
    expect(within(card).getByText('Avg actual score this quarter, 6 of 8 scored')).toBeInTheDocument();
    expect(cells('Grand Total')).toEqual(['Grand Total', '5.06 of 8 scored', '6.2', '-1.2']);

    const report = auditReport(assessment());
    expect(report).toContain('- **Overall Average Score:** 5.0 (6 of 8 scored), target 6.20');
    expect(report).toContain('Averages cover the 6 of 8 controls that have been scored.');
    const pdf = pdfText(assessment());
    expect(pdf).toContain('Overall Maturity Score: 5 / 10.0');
    expect(pdf).toContain('6 of 8 scored');
  });

  it('counts the real 0 and leaves the unscored item out of its function and category', () => {
    showDashboard(assessment());
    expect(cells('GOVERN (GV)').slice(4, 7)).toEqual(['5.34 of 5 scored', '6.3', '-1.0']);
    expect(cells('GV.OC')).toEqual(['GV.OC', '4.33 of 4 scored', '6.0', '-1.7']);
    expect(cells('GV.PO')).toEqual(['GV.PO', '8.0', '7.0', '+1.0']);
    expect(row('GV.OC').getByText('3 of 4 scored')).toHaveClass('text-gray-500');
    expect(auditReport(assessment())).toContain('| Governance (GV) | 5.25 (4 of 5 scored) |');
  });

  it('shows a missing score or target in the neutral style and draws no conclusion from it', () => {
    showDashboard(assessment());
    expect(cells('DE.CM')).toEqual(['DE.CM', 'Not scored', 'Not set', '-']);
    expect(cells('RC.RP')).toEqual(['RC.RP', '5.0', 'Not set', '-']);
    expect(row('RC.RP').getByText('Not set')).toHaveClass('text-gray-500');
    expect(row('RC.RP').getByText('5.0')).toHaveClass('text-gray-700');

    const report = auditReport(assessment());
    expect(report).toContain('| **Controls Meeting Target** | 3 of 8 (38%) |');
    expect(report).toContain('| **Scored Controls Without a Target** | 1 of 8 |');
    expect(report).toContain('1 of 4 functions in scope has no targets on scored controls for Q2');
    const recover = report.split('<tr').find((r) => r.includes('Recover (RC)'));
    expect(recover).toContain('Not set');
    expect(recover).toContain('Not Assessed');
    expect(recover).not.toContain('Satisfactory');
    expect(pdfText(assessment())).toContain('Not set');
  });

  it('does not rate or praise a quarter whose scores have no targets', () => {
    const item = assessment({ 'GV.OC-01': quarter(7, 0) });
    showDashboard(item);
    expect(screen.getByText('No targets are set for Q2 yet.')).toBeInTheDocument();
    const report = auditReport(item);
    expect(report).toContain('**Overall Assessment Rating: NOT ASSESSED**');
    expect(report).toContain('no scored control has a target');
    expect(pdfText(item)).toContain('No targets are set for the selected quarter.');
  });

  it('compares quarters by their scored items, and says when those differ', () => {
    const Q1 = { 'GV.OC-01': quarter(5, 6), 'GV.OC-02': quarter(4, 6) };
    const report = auditReport(assessment(Q2, Q1));
    expect(report).toContain('| Q1 | 4.5 (2 of 8 scored) | — |');
    expect(report).toContain('| Q2 | 5.0 (6 of 8 scored) | +0.5 |');
    expect(report).toContain('The two averages do not cover the same controls');
    showDashboard(assessment(Q2, Q1));
    expect(screen.getByText('+0.5 vs prev quarter')).toBeInTheDocument();
  });

  it('draws no gap in the chart where the table shows no variance', () => {
    showDashboard(assessment({
      'GV.OC-01': quarter(6, 8),
      'PR.AA-01': quarter(6, 0),
      'PR.AA-02': unscored(8),
      'DE.CM-01': unscored(7)
    }));
    expect(cells('PROTECT (PR)').slice(4, 7)).toEqual(['6.01 of 2 scored', '8.0', '-']);
    const gaps = Object.fromEntries(chartData('ComposedChart').map(({ name, gap }) => [name, gap]));
    expect(gaps).toEqual({ 'GOVERN (GV)': 2, 'PROTECT (PR)': null, 'DETECT (DE)': null });
  });

  it('leaves a gap in the radar for an unscored category instead of drawing 0', () => {
    showDashboard(assessment());
    const actual = Object.fromEntries(chartData('RadarChart').map((point) => [point.category, point['Actual Score']]));
    expect(actual).toMatchObject({ 'GV.PO': 8, 'DE.CM': null });
  });

  it('says nothing about coverage when everything is scored', () => {
    const item = assessment({ 'GV.OC-01': quarter(7, 6), 'GV.OC-02': quarter(5, 6) });
    showDashboard(item);
    expect(cells('GV.OC')).toEqual(['GV.OC', '6.0', '6.0', '+0.0']);
    expect(screen.queryByText(/of 2 scored/)).not.toBeInTheDocument();
    expect(auditReport(item)).not.toMatch(/of 2 scored/);
  });
});

test('evaluation averages use the same calculation', () => {
  const rows = [quarter(6, 8), quarter(4, 6), unscored(9)].map((q, i) => ({ ...q, id: `${i}`, assessmentId: 'ASM-1', quarter: 'Q1' }));
  useEvaluationsStore.setState({ evaluations: rows });
  expect(useEvaluationsStore.getState().getAssessmentScores('ASM-1', 'Q1')).toEqual({ avgActual: 5, avgTarget: 7, count: 2, total: 3 });
  expect(useEvaluationsStore.getState().getAssessmentScores('ASM-2')).toEqual({ avgActual: null, avgTarget: null, count: 0, total: 0 });
});
