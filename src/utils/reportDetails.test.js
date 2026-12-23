/**
 * Evidence coverage is one number wherever it appears, the PDF header has room
 * for a long assessment name, and the audit report reads well without an
 * organization name.
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import jsPDF from 'jspdf';
import Dashboard from '../pages/Dashboard';
import useArtifactStore, { SEEDED_ARTIFACTS } from '../stores/artifactStore';
import useAssessmentsStore from '../stores/assessmentsStore';
import { COMPREHENSIVE_ASSESSMENT_ID } from '../stores/comprehensiveAssessmentData';
import useRequirementsStore from '../stores/requirementsStore';
import useUIStore from '../stores/uiStore';
import { generateAuditReportMarkdown } from './auditReportMarkdown';
import { evidenceCoverage } from './evidenceCoverage';
import { DATABASE_STORES } from './backup';
import { exportAllDataJSON, buildShareableExport } from './dataExport';
import { importCompleteDatabase } from './dataImport';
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
const currentArtifacts = () => useArtifactStore.getState().artifacts;
const withEvidence = () => evidenceCoverage(useAssessmentsStore.getState().assessments[0], currentArtifacts()).withEvidence;

const auditReport = (item, organizationName = '') => generateAuditReportMarkdown({
  assessment: item, requirements: [], findings: [], artifacts: currentArtifacts(), selectedQuarter: 1, reportMetadata: { organizationName }
});

/** Every line of text in the PDF header, with its position and width in mm. */
const pdfHeader = (item) => {
  let doc;
  jsPDF.API.save = function save() { doc = this; return this; };
  generateExecutiveSummary({
    assessment: item, requirements: [], findings: [], artifacts: currentArtifacts(), selectedQuarter: 1
  });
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
  useArtifactStore.setState({ artifacts });
  useRequirementsStore.setState({ requirements: [] });
  useAssessmentsStore.setState({ assessments: [assessment()], currentAssessmentId: 'ASM-1' });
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
    expect(evidenceCoverage(assessment(), artifacts)).toMatchObject({ withEvidence: 2, total: 3 });
    expect(evidenceCoverage(assessment(), artifacts, ['PR.AA-01', 'PR.AA-02'])).toEqual({ withEvidence: 1, total: 2, percent: 50 });
    expect(evidenceCoverage({ scopeIds: ['GV.OC-01'] }, artifacts)).toEqual({ withEvidence: 0, total: 1, percent: 0 });
    expect(evidenceCoverage(undefined, undefined)).toEqual({ withEvidence: 0, total: 0, percent: 0 });
  });

  it('is the same on the Dashboard card, in its panel and in both reports', () => {
    const item = useAssessmentsStore.getState().assessments[0];
    useUIStore.setState({ selectedAssessmentId: item.id, selectedQuarter: 1 });
    render(<MemoryRouter><Dashboard /></MemoryRouter>);

    expect(screen.getByText('2 of 3 in-scope items')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 in-scope items with evidence documented')).toBeInTheDocument();
    expect(screen.getAllByText('67%')).toHaveLength(2);
    expect(pdfHeader(item).text).toContain('Evidence Coverage: 67%  \\(2 of 3 items have linked artifacts\\)');
    expect(auditReport(item)).toContain('- **Evidence Coverage:** 66.7% of controls have linked artifacts');
    expect(auditReport(item)).toContain('| **Evidence Coverage** | 66.7% |');

    act(() => useArtifactStore.getState().deleteArtifact('a1'));
    expect(screen.getByText('0 of 3 in-scope items')).toBeInTheDocument();
    expect(screen.getByText('0 of 3 in-scope items with evidence documented')).toBeInTheDocument();
    expect(pdfHeader(item).text).toContain('Evidence Coverage: 0%  \\(0 of 3 items have linked artifacts\\)');
    expect(auditReport(item)).toContain('| **Evidence Coverage** | 0.0% |');
    expect(useAssessmentsStore.getState().assessments[0]).toBe(item);
  });

  it('keeps an item whose other artifact still exists', () => {
    useArtifactStore.getState().addArtifact({ id: 'a2', name: 'Access review' });
    useArtifactStore.getState().deleteArtifact('a1');
    expect(withEvidence()).toBe(1);
  });

  it('counts an artifact attached from another assessment', () => {
    useArtifactStore.setState({ artifacts: [{ ...artifacts[0], assessmentId: 'ASM-2' }] });
    expect(withEvidence()).toBe(2);
    expect(auditReport(assessment())).toContain('| **Evidence Coverage** | 66.7% |');
  });

  it('counts a renamed artifact until it is deleted', () => {
    const { updateArtifact, deleteArtifact } = useArtifactStore.getState();
    const form = { ...artifacts[0] };
    updateArtifact('a1', { ...form, name: 'Information security policy' });
    updateArtifact('a1', { ...form, name: 'Security policy 2027' });
    updateArtifact('a1', { status: 'ACTIVE' });
    expect(currentArtifacts()[0]).toMatchObject({
      name: 'Security policy 2027', previousNames: ['Security policy', 'Information security policy']
    });
    expect(withEvidence()).toBe(2);
    deleteArtifact('a1');
    expect(withEvidence()).toBe(0);
  });

  it('counts deleted and renamed artifacts again after a backup is restored', () => {
    const { updateArtifact, deleteArtifact } = useArtifactStore.getState();
    const restore = (backup) => importCompleteDatabase(JSON.parse(backup), DATABASE_STORES, { backupFirst: false });
    const original = JSON.stringify(exportAllDataJSON(DATABASE_STORES));
    updateArtifact('a1', { name: 'Security policy 2027' });
    const renamed = JSON.stringify(exportAllDataJSON(DATABASE_STORES));

    deleteArtifact('a1');
    expect(withEvidence()).toBe(0);
    restore(renamed);
    expect(currentArtifacts()[0].name).toBe('Security policy 2027');
    expect(withEvidence()).toBe(2);

    deleteArtifact('a1');
    restore(original);
    expect(currentArtifacts()[0].name).toBe('Security policy');
    expect(withEvidence()).toBe(2);
  });

  it('restores a backup made before artifacts kept their former names', () => {
    const backup = JSON.parse(JSON.stringify(exportAllDataJSON(DATABASE_STORES)));
    backup.storeVersions.artifacts = 9;
    expect(backup.data.artifacts[0]).not.toHaveProperty('previousNames');
    const { updateArtifact } = useArtifactStore.getState();
    updateArtifact('a1', { name: 'Security policy 2027' });

    importCompleteDatabase(backup, DATABASE_STORES, { backupFirst: false });
    expect(currentArtifacts()[0].name).toBe('Security policy');
    expect(withEvidence()).toBe(2);
    updateArtifact('a1', { name: 'Security policy 2028' });
    expect(withEvidence()).toBe(2);
  });

  it('shares a former name only when a shared evaluation still uses it', () => {
    const { updateArtifact, addArtifact } = useArtifactStore.getState();
    updateArtifact('a1', { name: 'Security policy 2027' });
    addArtifact({ id: 'a2', name: 'Confidential customer audit' });
    updateArtifact('a2', { name: 'Customer audit' });
    [false, true].forEach((includePrivate) => {
      const { data } = buildShareableExport(DATABASE_STORES, { includePrivate });
      expect(data.artifacts.map(({ previousNames }) => previousNames)).toEqual([['Security policy'], undefined]);
      expect(evidenceCoverage(data.assessments[0], data.artifacts).withEvidence).toBe(2);
    });
  });

  it('is 104 of 105 for the Alma Security sample', () => {
    const { assessments } = useAssessmentsStore.getInitialState();
    const sample = assessments.find(({ id }) => id === COMPREHENSIVE_ASSESSMENT_ID);
    expect(evidenceCoverage(sample, SEEDED_ARTIFACTS)).toMatchObject({ withEvidence: 104, total: 105 });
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
