/**
 * Every older score display flags scores above 8 and never paints them green.
 * A score of exactly 8 keeps its usual colour.
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import jsPDF from 'jspdf';
import Dashboard from '../pages/Dashboard';
import KPICard from '../components/KPICard';
import useAssessmentsStore from '../stores/assessmentsStore';
import useRequirementsStore from '../stores/requirementsStore';
import useUIStore from '../stores/uiStore';
import { generateAuditReportMarkdown } from './auditReportMarkdown';
import { generateExecutiveSummary } from './executiveSummaryPDF';

const REQUIREMENTS = [
  { id: 'GV.OC-01', subcategoryId: 'GV.OC-01', function: 'GOVERN (GV)', category: 'Organizational Context (GV.OC)', frameworkId: 'nist-csf' },
  { id: 'PR.AA-01', subcategoryId: 'PR.AA-01', function: 'PROTECT (PR)', category: 'Identity Management (PR.AA)', frameworkId: 'nist-csf' },
];

const quarters = (actual, before, target = 7) => ({
  Q1: { actualScore: before, targetScore: target, observations: '', observationDate: '', testingStatus: 'Complete' },
  Q2: { actualScore: actual, targetScore: target, observations: '', observationDate: '', testingStatus: 'Complete' },
  Q3: { actualScore: 0, targetScore: 0 },
  Q4: { actualScore: 0, targetScore: 0 },
});

const assessment = (over = {}, scores = [9, 8]) => ({
  id: 'ASM-1',
  name: 'Alma Security 2026',
  scopeType: 'requirements',
  scoringScale: 10,
  year: 2026,
  scopeIds: ['GV.OC-01', 'PR.AA-01'],
  observations: {
    'GV.OC-01': { quarters: quarters(scores[0], 6) },
    'PR.AA-01': { quarters: quarters(scores[1], 6) },
  },
  createdDate: '2026-01-01T00:00:00.000Z',
  lastModified: '2026-01-01T00:00:00.000Z',
  ...over,
});

const report = (item) => generateAuditReportMarkdown({
  assessment: item,
  requirements: REQUIREMENTS,
  findings: [],
  artifacts: [],
  selectedQuarter: 2,
  reportMetadata: { organizationName: 'Alma Security', reportDate: '2026-07-20' },
});

describe('detailed dashboard', () => {
  const show = (item) => {
    useRequirementsStore.setState({ requirements: REQUIREMENTS });
    useAssessmentsStore.setState({ assessments: [item], currentAssessmentId: item.id });
    useUIStore.setState({ selectedAssessmentId: item.id, selectedQuarter: 'Q2' });
    return render(<MemoryRouter><Dashboard /></MemoryRouter>);
  };
  const functionRow = (name) => screen.getAllByRole('row')
    .find((row) => within(row).queryByRole('cell', { name: new RegExp(`^${name}`) }));

  it('flags a function above 8 and leaves one at exactly 8 green', () => {
    show(assessment());
    const above = within(functionRow('GOVERN')).getByText('9.0');
    expect(above).toHaveClass('score-too-much');
    expect(above).not.toHaveClass('text-green-600');
    expect(above).toHaveTextContent('Too Much Security');
    expect(within(functionRow('GOVERN')).getByText('+2.0')).toHaveClass('score-too-much');

    const eight = within(functionRow('PROTECT')).getByText('8.0');
    expect(eight).toHaveClass('text-green-600');
    expect(eight).not.toHaveTextContent('Too Much Security');
  });

  it('never flags a 5-point assessment', () => {
    show(assessment({ scoringScale: 5 }, [5, 5]));
    expect(screen.queryByText(/Too Much Security/)).not.toBeInTheDocument();
  });
});

describe('KPI card', () => {
  it('shows a change into the band without the up or down colour', () => {
    render(<KPICard title="Overall Score" value={8.5} trend={{ value: '+2.5', direction: 'tooMuch', note: 'now above 8' }} />);
    // eslint-disable-next-line testing-library/no-node-access
    const trend = screen.getByText('+2.5 vs prev quarter, now above 8').parentElement;
    expect(trend).toHaveClass('score-too-much');
    expect(trend).not.toHaveClass('text-green-500');
  });
});

describe('audit report', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:report';
    URL.revokeObjectURL = () => {};
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  it('flags scores above 8 and leaves exactly 8 alone', () => {
    const text = report(assessment());
    const appendix = (id) => text.split('<tr').find((row) => row.includes(id) && row.includes('font-weight:600'));
    expect(appendix('GV.OC-01')).toContain('Too Much Security');
    expect(appendix('GV.OC-01')).not.toContain('#dcfce7');
    expect(appendix('PR.AA-01')).not.toContain('Too Much Security');
    expect(appendix('PR.AA-01')).toContain('#dcfce7');
  });

  it('calls an average of exactly 8 fully optimized', () => {
    const text = report(assessment({}, [8, 8]));
    const body = text.slice(0, text.indexOf('## Appendix B'));
    expect(body).toContain('Fully Optimized');
    expect(body).not.toContain('Too Much Security');
  });

  it('counts a move into the band as neither improvement nor decline', () => {
    const text = report(assessment({}, [9, 9]));
    expect(text).toContain('neither an improvement nor a decline');
    expect(text).not.toMatch(/demonstrated improvement|positive momentum/);
  });
});

describe('executive summary PDF', () => {
  afterEach(() => { delete jsPDF.API.save; });

  it('names the band for a score above 8 but not for 8', () => {
    let output;
    jsPDF.API.save = function save() { output = this.output(); return this; };
    const make = (scores) => {
      generateExecutiveSummary({ assessment: assessment({}, scores), requirements: REQUIREMENTS, findings: [], artifacts: [], selectedQuarter: 2 });
      return output;
    };
    expect(make([9, 9])).toContain('Too Much Security');
    expect(make([8, 8])).not.toContain('Too Much Security');
  });
});
