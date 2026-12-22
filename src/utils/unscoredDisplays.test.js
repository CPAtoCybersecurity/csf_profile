/**
 * A quarter nobody has scored holds zeros for both score and target. It must
 * read "Not scored", never as a green 0.0 that met its target.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import jsPDF from 'jspdf';
import Dashboard from '../pages/Dashboard';
import useAssessmentsStore from '../stores/assessmentsStore';
import useRequirementsStore from '../stores/requirementsStore';
import useUIStore from '../stores/uiStore';
import { generateAuditReportMarkdown } from './auditReportMarkdown';
import { generateExecutiveSummary } from './executiveSummaryPDF';
import { isQuarterScored } from './scoringScale';

const REQUIREMENTS = [
  { id: 'GV.OC-01', subcategoryId: 'GV.OC-01', function: 'GOVERN (GV)', category: 'Organizational Context (GV.OC)', frameworkId: 'nist-csf' },
  { id: 'PR.AA-01', subcategoryId: 'PR.AA-01', function: 'PROTECT (PR)', category: 'Identity Management (PR.AA)', frameworkId: 'nist-csf' }
];

const EMPTY = { actualScore: 0, targetScore: 0, observations: '', testingStatus: 'Not Started' };
const SCORED = { actualScore: 7, targetScore: 6, observations: '', testingStatus: 'Complete' };
const TARGET_ONLY = { ...EMPTY, targetScore: 6 };
const REAL_ZERO = { ...SCORED, actualScore: 0 };

// Q1 is scored; Q2 is whatever the test is about.
const assessment = (govern, protect = govern) => ({
  id: 'ASM-1',
  name: 'Alma Security 2026',
  scopeType: 'requirements',
  scoringScale: 10,
  year: 2026,
  scopeIds: ['GV.OC-01', 'PR.AA-01'],
  observations: {
    'GV.OC-01': { quarters: { Q1: SCORED, Q2: govern } },
    'PR.AA-01': { quarters: { Q1: SCORED, Q2: protect } }
  },
  createdDate: '2026-01-01T00:00:00.000Z',
  lastModified: '2026-01-01T00:00:00.000Z'
});

test.each([
  [undefined, false],
  [{}, false],
  [EMPTY, false],
  [TARGET_ONLY, false],
  [{ ...EMPTY, testingStatus: 'In Progress' }, false],
  [{ ...EMPTY, testingStatus: 'Submitted' }, true],
  [REAL_ZERO, true],
  [{ ...EMPTY, actualScore: 0.25 }, true]
])('isQuarterScored(%j) is %s', (quarterData, expected) => {
  expect(isQuarterScored(quarterData)).toBe(expected);
});

describe('detailed dashboard', () => {
  const show = (item) => {
    useRequirementsStore.setState({ requirements: REQUIREMENTS });
    useAssessmentsStore.setState({ assessments: [item], currentAssessmentId: item.id });
    useUIStore.setState({ selectedAssessmentId: item.id, selectedQuarter: 2 });
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
  };
  const row = (name) => within(screen.getAllByRole('row').find((r) => within(r).queryByRole('cell', { name })));
  const texts = (name) => row(name).getAllByRole('cell').map((cell) => cell.textContent);

  it('shows unscored quarters as not scored, in the neutral style', () => {
    show(assessment(EMPTY));
    expect(texts('GOVERN (GV)')).toEqual([
      'GOVERN (GV)', '7.0', '6.0', '+1.0', 'Not scored', 'Not set', '-', 'Not scored', 'Not set', '-', 'Not scored', 'Not set', '-'
    ]);
    expect(texts('GV.OC')).toEqual(['GV.OC', 'Not scored', 'Not set', '-']);
    expect(texts('Grand Total')).toEqual(['Grand Total', 'Not scored', 'Not set', '-']);
    screen.getAllByText(/^Not (scored|set)$/).forEach((label) => {
      expect(label).toHaveClass('text-gray-500');
      expect(label).not.toHaveClass('text-green-600');
    });
    expect(screen.getByText('Nothing is scored for Q2 yet.')).toBeInTheDocument();
    expect(screen.queryByText(/all scores meet or exceed/)).not.toBeInTheDocument();
  });

  it('keeps a target that has no score yet', () => {
    show(assessment(TARGET_ONLY));
    expect(texts('GV.OC')).toEqual(['GV.OC', 'Not scored', '6.0', '-']);
  });

  it('still shows a real zero as 0.0 and below target', () => {
    show(assessment(REAL_ZERO));
    expect(texts('GV.OC')).toEqual(['GV.OC', '0.0', '6.0', '-6.0']);
    expect(row('GV.OC').getByText('0.0')).toHaveClass('text-red-600');
  });
});

describe('audit report', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:report';
    URL.revokeObjectURL = () => {};
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });
  const report = (item, selectedQuarter = 2) => generateAuditReportMarkdown({
    assessment: item,
    requirements: REQUIREMENTS,
    findings: [],
    artifacts: [],
    selectedQuarter,
    reportMetadata: { organizationName: 'Alma Security', reportDate: '2026-07-20' }
  });

  it('does not rate, praise or trend a quarter with no scores', () => {
    const text = report(assessment(EMPTY));
    const body = text.slice(0, text.indexOf('## Appendix B'));
    expect(body).toContain('**Overall Assessment Rating: NOT ASSESSED**');
    expect(body).toContain('| **Controls Meeting Target** | 0 of 2 (0%) |');
    expect(body).toContain('| **Controls Not Scored** | 2 of 2 |');
    expect(body).toContain('cannot be compared');
    expect(body).not.toMatch(/SATISFACTORY|Satisfactory|Insecurity|closely aligned|Scores decreased|All 2 controls/);
    expect(body).not.toContain('#dcfce7');
    expect(body).not.toContain('#16a34a');
  });

  it('does not call a first scored quarter an improvement on an unscored one', () => {
    const item = assessment(EMPTY);
    Object.values(item.observations).forEach((obs) => { obs.quarters.Q3 = SCORED; });
    expect(report(item, 3)).not.toMatch(/demonstrated improvement|positive momentum/);
  });

  it('rates the functions that have scores and says which were left out', () => {
    const text = report(assessment(SCORED, EMPTY));
    expect(text).toContain('**Overall Assessment Rating: SATISFACTORY**');
    expect(text).toContain('1 of 2 functions in scope has no scores for Q2 and is not part of this rating.');
    expect(text).toContain('| **Controls Meeting Target** | 1 of 2 (50%) |');
    expect(text).toContain('1 have not been scored for Q2');
  });
});

describe('executive summary PDF', () => {
  afterEach(() => { delete jsPDF.API.save; });

  it('says a quarter with no scores is not scored', () => {
    let output;
    jsPDF.API.save = function save() { output = this.output(); return this; };
    const make = (item) => {
      generateExecutiveSummary({ assessment: item, requirements: REQUIREMENTS, findings: [], artifacts: [], selectedQuarter: 2 });
      return output;
    };
    const empty = make(assessment(EMPTY));
    expect(empty).toContain('Overall Maturity Score: Not scored');
    expect(empty).toContain('Nothing was scored in the selected quarter.');
    expect(make(assessment(SCORED))).not.toContain('Not scored');
  });
});

test.each(['src', 'public'])('the %s scoring reference spells its bands correctly', (folder) => {
  const legend = fs.readFileSync(path.join(__dirname, '../..', folder, 'scoring_legend.csv'), 'utf8');
  expect(legend).toContain('Minimally Acceptable Security');
  expect(legend).not.toContain('Minmially');
});
