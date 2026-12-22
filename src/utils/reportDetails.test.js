/**
 * Evidence coverage is one number wherever it appears, the PDF header has room
 * for a long assessment name, and the audit report reads well without an
 * organization name.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import jsPDF from 'jspdf';
import Dashboard from '../pages/Dashboard';
import useArtifactStore from '../stores/artifactStore';
import useAssessmentsStore from '../stores/assessmentsStore';
import useRequirementsStore from '../stores/requirementsStore';
import useUIStore from '../stores/uiStore';
import { generateAuditReportMarkdown } from './auditReportMarkdown';
import { evidenceCoverage } from './evidenceCoverage';
import { generateExecutiveSummary } from './executiveSummaryPDF';

const SCORED = { actualScore: 5, targetScore: 6, observations: '', testingStatus: 'Complete' };
const LONG_NAME = '2026 Alma Security Comprehensive CSF Assessment';

const assessment = (overrides = {}) => ({
  id: 'ASM-1',
  name: LONG_NAME,
  scopeType: 'requirements',
  scoringScale: 10,
  year: 2026,
  createdDate: '2026-04-30T12:00:00.000Z',
  scopeIds: ['GV.OC-01', 'PR.AA-01', 'PR.AA-02'],
  observations: {
    'GV.OC-01': { linkedArtifacts: ['Security policy'], quarters: { Q1: SCORED } },
    'PR.AA-01': { linkedArtifacts: ['Security policy', 'Access review'], quarters: { Q1: SCORED } },
    'PR.AA-02': { linkedArtifacts: [], quarters: { Q1: SCORED } }
  },
  ...overrides
});
// Names PR.AA-02 in its Control ID, but is attached to the other two items.
const artifacts = [{ id: 'a1', artifactId: 'AR-1', name: 'Security policy', controlId: 'PR.AA-02', assessmentId: 'ASM-1' }];

const auditReport = (item, organizationName = '') => generateAuditReportMarkdown({
  assessment: item, requirements: [], findings: [], artifacts, selectedQuarter: 1, reportMetadata: { organizationName }
});

/** Every line of text in the PDF header, with its position and width in mm. */
const pdfHeader = (item) => {
  let doc;
  jsPDF.API.save = function save() { doc = this; return this; };
  generateExecutiveSummary({ assessment: item, requirements: [], findings: [], artifacts, selectedQuarter: 1 });
  const { scaleFactor } = doc.internal;
  doc.setFont('helvetica', 'normal').setFontSize(9);
  const lines = [...doc.output().matchAll(/([\d.]+) ([\d.]+) Td\s*\((.*)\) Tj/g)].map(([, x, y, raw]) => {
    const text = raw.replace(/\\(.)/g, '$1');
    return {
      text, left: x / scaleFactor, y: doc.internal.pageSize.getHeight() - y / scaleFactor, width: doc.getTextWidth(text)
    };
  });
  const from = lines.findIndex(({ text }) => text.startsWith('Assessment: ') || text.startsWith('Created: '));
  const to = lines.findIndex(({ text }) => text.startsWith('Overall Maturity Score'));
  return { header: lines.slice(from, to), next: lines[to], text: doc.output() };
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

describe('evidence coverage', () => {
  it('counts items with an artifact attached, and handles an empty scope', () => {
    expect(evidenceCoverage(assessment())).toMatchObject({ withEvidence: 2, total: 3 });
    expect(evidenceCoverage(assessment(), ['PR.AA-01', 'PR.AA-02'])).toEqual({ withEvidence: 1, total: 2, percent: 50 });
    expect(evidenceCoverage({ scopeIds: ['GV.OC-01'] })).toEqual({ withEvidence: 0, total: 1, percent: 0 });
    expect(evidenceCoverage(undefined)).toEqual({ withEvidence: 0, total: 0, percent: 0 });
  });

  it('is the same on the Dashboard card, in its panel and in both reports', () => {
    const item = assessment();
    useArtifactStore.setState({ artifacts });
    useRequirementsStore.setState({ requirements: [] });
    useAssessmentsStore.setState({ assessments: [item], currentAssessmentId: item.id });
    useUIStore.setState({ selectedAssessmentId: item.id, selectedQuarter: 1 });
    render(<MemoryRouter><Dashboard /></MemoryRouter>);

    expect(screen.getByText('2 of 3 in-scope items')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 in-scope items with evidence documented')).toBeInTheDocument();
    expect(screen.getAllByText('67%')).toHaveLength(2);
    expect(pdfHeader(item).text).toContain('Evidence Coverage: 67%  \\(2 of 3 items have linked artifacts\\)');
    expect(auditReport(item)).toContain('- **Evidence Coverage:** 66.7% of controls have linked artifacts');
    expect(auditReport(item)).toContain('| **Evidence Coverage** | 66.7% |');
  });
});

describe('PDF header', () => {
  it.each([
    ['short', 'Alma 2026', 2],
    ['long', LONG_NAME, 2],
    ['very long', `${LONG_NAME}, covering every subsidiary, supplier and data center in North America and Europe (final)`, 3]
  ])('keeps a %s assessment name clear of the dates', (_, name, lineCount) => {
    const { header, next } = pdfHeader(assessment({ name }));
    expect(header).toHaveLength(lineCount);
    expect(header.map(({ text }) => text).join(' ')).toContain(name);
    expect(header[lineCount - 1].text).toMatch(/^Created: April 30, 2026 {2}\| {2}Generated: .* Q1 2026$/);
    const below = [...header.slice(1), next];
    header.forEach(({ left, width, y }, i) => {
      expect(below[i].y - y).toBeGreaterThan(4);
      expect(left + width).toBeLessThanOrEqual(195.1);
    });
  });
});

describe('audit report without an organization name', () => {
  it.each(['', '   ', undefined])('reads correctly when it is %j', (organizationName) => {
    const report = auditReport(assessment(), organizationName);
    expect(report).toContain(`# Cybersecurity Program Assessment\n# ${LONG_NAME}\n`);
    expect(report).toContain("we conclude that the organization's cybersecurity program");
    expect(report).toContain("This assessment evaluated the organization's implementation of the NIST Cybersecurity Framework");
    expect(report).toContain('six NIST CSF 2.0 functions for the organization. ');
    expect(report).not.toMatch(/ 's |for \. |^# *$/m);
  });

  it('starts the opinion with a capital when nothing is scored', () => {
    expect(auditReport(assessment({ observations: {} }))).toContain("\nThe organization's cybersecurity program");
  });

  it('uses the name when there is one', () => {
    const report = auditReport(assessment(), 'Alma Security');
    expect(report).toContain('# Alma Security\n');
    expect(report).toContain("we conclude that Alma Security's cybersecurity program");
    expect(report).toContain('functions for Alma Security. ');
    expect(report).toContain("evaluated Alma Security's implementation");
  });
});
