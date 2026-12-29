/**
 * Charts are drawn with design tokens. An exported chart has no stylesheet, so
 * the audit report must carry the token values instead.
 */
import { generateAuditReportMarkdown } from './auditReportMarkdown';

const report = () => generateAuditReportMarkdown({
  assessment: { id: 'ASM-1', name: 'Q1', scoringScale: 10, scopeIds: [], observations: {} },
  requirements: [], findings: [], artifacts: [], selectedQuarter: 1, reportMetadata: {}
});

const exportedChart = () => {
  const [, base64] = report().match(/data:image\/svg\+xml;base64,([\w+/=]+)/);
  return atob(base64);
};

beforeEach(() => {
  URL.createObjectURL = () => 'blob:report';
  URL.revokeObjectURL = () => {};
  HTMLAnchorElement.prototype.click = () => {};
});

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('style');
});

test('an exported chart carries token values, not tokens', () => {
  document.documentElement.style.setProperty('--border-color', '#e2e8f0');
  document.body.innerHTML = `
    <div id="audit-chart-bar">
      <svg width="10" height="10"><line stroke="var(--border-color)" /><path style="stroke: var(--border-color)" /></svg>
    </div>`;

  const svg = exportedChart();

  expect(svg).toContain('stroke="#e2e8f0"');
  expect(svg).not.toContain('var(');
});

test('an unknown token is left as it is', () => {
  document.body.innerHTML = '<div id="audit-chart-bar"><svg><line stroke="var(--missing)" /></svg></div>';

  expect(exportedChart()).toContain('stroke="var(--missing)"');
});
