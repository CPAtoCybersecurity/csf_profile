import React, { useMemo, useState, useEffect } from 'react';
import { AlertTriangle, ClipboardList } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import Dialog from '../components/ui/Dialog';
import { averageScores, coverageText, getScoringScale, isQuarterScored, isTooMuch, tooMuchText } from '../utils/scoringScale';
import TooMuchFlag from '../components/TooMuchFlag';
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  ResponsiveContainer,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  LineChart,
  Line,
  LabelList,
} from 'recharts';
import useAssessmentsStore from '../stores/assessmentsStore';
import useControlsStore from '../stores/controlsStore';
import useUserStore from '../stores/userStore';
import useRequirementsStore from '../stores/requirementsStore';
import useUIStore from '../stores/uiStore';
import useFindingsStore from '../stores/findingsStore';
import useArtifactStore from '../stores/artifactStore';
import KPICard from '../components/KPICard';
import { generateAuditReportMarkdown } from '../utils/auditReportMarkdown';
import { filterByScope } from '../utils/assessmentScope';
import EvidenceTracker from '../components/EvidenceTracker';

// Format number to always show one decimal place
const formatScore = (value) => {
  if (value === null || value === undefined) return null;
  return Number(value).toFixed(1);
};

/** Colour for a score read against its target. A score above 8 is flagged, never green. */
const scoreColor = (actual, target, scale) => {
  if (isTooMuch(actual, scale)) return 'score-too-much';
  if (actual >= target) return 'text-green-600';
  return actual >= target * 0.7 ? 'text-amber-600' : 'text-red-600';
};

const varianceColor = (actual, variance, scale, tolerance = scale / 10) => {
  if (isTooMuch(actual, scale)) return 'score-too-much';
  if (variance >= 0) return 'text-green-600';
  return variance >= -tolerance ? 'text-amber-600' : 'text-red-600';
};

const scoreWithBand = (value, scale) =>
  `${formatScore(value)}${isTooMuch(Number(value), scale) ? ', Too Much Security' : ''}`;

/** Averages for a group of items, rounded as they are displayed so every row adds up. */
const displayAverages = (quarters) => {
  const averages = averageScores(quarters);
  const round = (value) => (value === null ? null : +value.toFixed(1));
  const actual = round(averages.actual);
  const target = round(averages.target);
  return { ...averages, actual, target, variance: averages.isComparable ? +(actual - target).toFixed(1) : null };
};

const withCoverage = (text, averages) => {
  const coverage = averages && coverageText(averages);
  return coverage ? `${text} (${coverage})` : text;
};

/** Tooltip text for a charted average. Charts draw a missing score or target at 0. */
const scoreText = (value, averages, scale) =>
  (averages?.actual === null ? 'Not scored' : withCoverage(scoreWithBand(value, scale), averages));
const targetText = (value, averages) => (averages?.target === null ? 'Not set' : formatScore(value));

const Neutral = ({ children }) => <span className="text-xs text-gray-500">{children}</span>;

/** An average score with the number of items it covers, when that is not all of them. */
const ActualAverage = ({ averages, scale }) => {
  const { actual, target, isComparable } = averages;
  if (actual === null) return <Neutral>Not scored</Neutral>;
  const coverage = coverageText(averages);
  return (
    <>
      <span className={`font-semibold ${isComparable || isTooMuch(actual, scale) ? scoreColor(actual, target, scale) : 'text-gray-700'}`}>
        {formatScore(actual)}
        <TooMuchFlag score={actual} scale={scale} compact />
      </span>
      {coverage && <div className="text-xs font-normal text-gray-500">{coverage}</div>}
    </>
  );
};

const TargetAverage = ({ target }) =>
  (target === null ? <Neutral>Not set</Neutral> : <span className="text-gray-700">{formatScore(target)}</span>);

const Variance = ({ averages, scale, tolerance }) => {
  const { actual, variance } = averages;
  if (variance === null) return <span className="text-gray-400">-</span>;
  return (
    <span className={`font-semibold ${varianceColor(actual, variance, scale, tolerance)}`}>
      {variance >= 0 ? '+' : ''}{formatScore(variance)}
    </span>
  );
};

const TooMuchLegend = () => (
  <span className="score-too-much font-semibold">
    <AlertTriangle size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px' }} /> Above 8 (Too Much Security)
  </span>
);

/** One quarter of the function table: actual, target and variance. */
const QuarterCells = ({ averages, scale }) => {
  const cell = 'border border-gray-200 px-3 py-3 text-center';
  return (
    <>
      <td className={cell} style={{ whiteSpace: 'nowrap' }}><ActualAverage averages={averages} scale={scale} /></td>
      <td className={cell} style={{ whiteSpace: 'nowrap' }}><TargetAverage target={averages.target} /></td>
      <td className={cell}><Variance averages={averages} scale={scale} /></td>
    </>
  );
};

// Define the order of functions for the pivot table
const FUNCTION_ORDER = ['GOVERN (GV)', 'IDENTIFY (ID)', 'PROTECT (PR)', 'DETECT (DE)', 'RESPOND (RS)', 'RECOVER (RC)'];

// Function weights for gap prioritization scoring
const FUNCTION_WEIGHTS = {
  'GOVERN (GV)': 1.2,
  'IDENTIFY (ID)': 1.0,
  'PROTECT (PR)': 1.1,
  'DETECT (DE)': 1.1,
  'RESPOND (RS)': 1.0,
  'RECOVER (RC)': 0.9,
};

const groupBy = (items, keyOf) =>
  items.reduce((groups, item) => {
    const key = keyOf(item);
    (groups[key] = groups[key] || []).push(item);
    return groups;
  }, {});

// Map function names to standard format
const normalizeFunctionName = (func) => {
  if (!func) return 'Unknown';
  const upper = func.toUpperCase();
  if (upper.includes('GOVERN') || upper.startsWith('GV')) return 'GOVERN (GV)';
  if (upper.includes('IDENTIFY') || upper.startsWith('ID')) return 'IDENTIFY (ID)';
  if (upper.includes('PROTECT') || upper.startsWith('PR')) return 'PROTECT (PR)';
  if (upper.includes('DETECT') || upper.startsWith('DE')) return 'DETECT (DE)';
  if (upper.includes('RESPOND') || upper.startsWith('RS')) return 'RESPOND (RS)';
  if (upper.includes('RECOVER') || upper.startsWith('RC')) return 'RECOVER (RC)';
  return func;
};

// Extract category ID from control ID (e.g., "GV.OC-01 Ex1" -> "GV.OC")
const extractCategoryId = (controlId) => {
  if (!controlId) return 'Unknown';
  const match = controlId.match(/^([A-Z]{2}\.[A-Z]{2})/);
  return match ? match[1] : controlId.split('-')[0] || 'Unknown';
};

// Define the order of category IDs for the subcategory table
const CATEGORY_ORDER = [
  'GV.OC', 'GV.OV', 'GV.PO', 'GV.RM', 'GV.RR', 'GV.SC',
  'ID.AM', 'ID.IM', 'ID.RA',
  'PR.AA', 'PR.AT', 'PR.DS', 'PR.IR', 'PR.PS',
  'DE.AE', 'DE.CM',
  'RS.AN', 'RS.CO', 'RS.MA', 'RS.MI',
  'RC.CO', 'RC.RP',
];

// Status colors for pie chart
const STATUS_COLORS = {
  'Complete': '#22c55e',      // green-500
  'In Progress': '#3b82f6',    // blue-500
  'Not Started': '#9ca3af',    // gray-400
  'Blocked': '#ef4444',        // red-500
  'Submitted': '#f59e0b', // amber-500
};

// Status order for consistent display
const STATUS_ORDER = ['Not Started', 'In Progress', 'Submitted', 'Complete', 'Blocked'];

const Dashboard = () => {
  const assessments = useAssessmentsStore((state) => state.assessments);
  const getControl = useControlsStore((state) => state.getControl);
  const controls = useControlsStore((state) => state.controls);
  const users = useUserStore((state) => state.users);
  const requirements = useRequirementsStore((state) => state.requirements);
  const darkMode = useUIStore((state) => state.darkMode);
  const findings = useFindingsStore((state) => state.findings);
  const artifacts = useArtifactStore((state) => state.artifacts);

  // Build a lookup map from requirement/control ID to Function and Category
  // This supports both requirements-based and controls-based assessments
  const requirementLookup = useMemo(() => {
    const lookup = new Map();

    requirements.forEach(req => {
      // Store by the full ID (e.g., "GV.SC-04 Ex1")
      if (req.id) {
        lookup.set(req.id, {
          function: normalizeFunctionName(req.function),
          category: req.category,
          categoryId: extractCategoryId(req.subcategoryId || req.id),
          subcategoryId: req.subcategoryId
        });
      }
    });

    return lookup;
  }, [requirements]);

  // Selected assessment + quarter — sourced from the global stores so the
  // terminal status bar selectors stay in sync with this page.
  const selectedAssessmentId = useAssessmentsStore((state) => state.currentAssessmentId);
  const setSelectedAssessmentId = useAssessmentsStore((state) => state.setCurrentAssessmentId);
  const selectedQuarter = useUIStore((state) => state.selectedQuarter);
  const setSelectedQuarter = useUIStore((state) => state.setSelectedQuarter);

  // Audit report modal state
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditMetadata, setAuditMetadata] = useState({
    reportNumber: 'IA-2025-001',
    engagementType: 'Cybersecurity Program Assessment (NIST CSF 2.0)',
    assessmentPeriod: '',
    reportDate: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    classification: 'Confidential',
    preparedFor: 'Board of Directors and Audit Committee',
    preparedBy: 'Internal Audit Department',
    leadAssessor: '',
    qualityReviewer: '',
    organizationName: '',
  });

  // Set default assessment on load
  useEffect(() => {
    if (!selectedAssessmentId && assessments.length > 0) {
      setSelectedAssessmentId(assessments[0].id);
    }
  }, [assessments, selectedAssessmentId]);

  // Honor an audit-modal request from the terminal status bar.
  const auditModalRequested = useUIStore((state) => state.auditModalRequested);
  const clearAuditModalRequest = useUIStore((state) => state.clearAuditModalRequest);
  useEffect(() => {
    if (auditModalRequested) {
      setShowAuditModal(true);
      clearAuditModalRequest();
    }
  }, [auditModalRequested, clearAuditModalRequest]);

  // Get selected assessment
  const selectedAssessment = useMemo(() => {
    return assessments.find(a => a.id === selectedAssessmentId);
  }, [assessments, selectedAssessmentId]);

  // Scoring scale of the selected assessment (10 default, 5 CMMI-style) — issue #277
  const scoringScale = getScoringScale(selectedAssessment);

  // Chart colors based on theme
  // Slate design-system values. `background` in particular is read by the
  // contrast note on FUNCTION_LINE_COLORS below, so it tracks --bg-secondary.
  const chartColors = {
    text: darkMode ? '#e2e8f0' : '#334155',
    textMuted: darkMode ? '#94a3b8' : '#64748b',
    grid: darkMode ? '#253451' : '#e2e8f0',
    background: darkMode ? '#1a2540' : '#ffffff',
    border: darkMode ? '#253451' : '#e2e8f0',
  };

  // Build dashboard data from selected assessment
  const dashboardData = useMemo(() => {
    if (!selectedAssessment) return [];

    const { scopeIds, observations, scopeType } = selectedAssessment;

    return scopeIds.map(itemId => {
      const obs = observations[itemId] || {};
      const quarters = obs.quarters || {};

      // Look up function and category from requirements
      // This works for both controls and requirements since controls use implementation example IDs
      let functionName = 'Unknown';
      let categoryId = extractCategoryId(itemId);

      // First, try to look up directly in requirements by ID
      const reqInfo = requirementLookup.get(itemId);
      if (reqInfo) {
        functionName = reqInfo.function;
        categoryId = reqInfo.categoryId;
      } else if (scopeType === 'controls') {
        // For controls, also check the controlsStore for additional info
        const control = getControl(itemId);
        if (control) {
          // If control has a csfCategoryId (for non-CSF frameworks), use that
          if (control.csfCategoryId) {
            categoryId = control.csfCategoryId;
            // Derive function from CSF category prefix
            const prefix = control.csfCategoryId.substring(0, 2);
            const prefixMap = { 'GV': 'GOVERN (GV)', 'ID': 'IDENTIFY (ID)', 'PR': 'PROTECT (PR)', 'DE': 'DETECT (DE)', 'RS': 'RESPOND (RS)', 'RC': 'RECOVER (RC)' };
            functionName = prefixMap[prefix] || 'Unknown';
          } else if (control.function) {
            functionName = normalizeFunctionName(control.function);
            categoryId = extractCategoryId(control.subcategoryId || control.controlId);
          }
        } else {
          // Fallback: infer from ID prefix for NIST CSF format IDs
          const prefix = itemId.substring(0, 2);
          const prefixMap = { 'GV': 'GOVERN (GV)', 'ID': 'IDENTIFY (ID)', 'PR': 'PROTECT (PR)', 'DE': 'DETECT (DE)', 'RS': 'RESPOND (RS)', 'RC': 'RECOVER (RC)' };
          functionName = prefixMap[prefix] || 'Unknown';
        }
      } else {
        // For requirements-type assessments, fallback to prefix inference
        const prefix = itemId.substring(0, 2);
        const prefixMap = { 'GV': 'GOVERN (GV)', 'ID': 'IDENTIFY (ID)', 'PR': 'PROTECT (PR)', 'DE': 'DETECT (DE)', 'RS': 'RESPOND (RS)', 'RC': 'RECOVER (RC)' };
        functionName = prefixMap[prefix] || 'Unknown';
      }

      return {
        itemId,
        function: functionName,
        categoryId,
        quarters: {
          Q1: quarters.Q1 || { actualScore: 0, targetScore: 0, testingStatus: 'Not Started' },
          Q2: quarters.Q2 || { actualScore: 0, targetScore: 0, testingStatus: 'Not Started' },
          Q3: quarters.Q3 || { actualScore: 0, targetScore: 0, testingStatus: 'Not Started' },
          Q4: quarters.Q4 || { actualScore: 0, targetScore: 0, testingStatus: 'Not Started' },
        }
      };
    });
  }, [selectedAssessment, getControl, requirementLookup]);

  // Calculate pivot table data: Score by Function by Quarter
  const pivotTableData = useMemo(() => {
    if (dashboardData.length === 0) return [];

    const itemsByFunction = groupBy(dashboardData, (item) => item.function);
    const results = Object.entries(itemsByFunction).map(([name, items]) => ({
      name,
      ...Object.fromEntries(['Q1', 'Q2', 'Q3', 'Q4'].map((q) => [q, displayAverages(items.map((item) => item.quarters[q]))])),
    }));

    // Sort by the defined function order
    return results.sort((a, b) => {
      const indexA = FUNCTION_ORDER.indexOf(a.name);
      const indexB = FUNCTION_ORDER.indexOf(b.name);
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;
      return indexA - indexB;
    });
  }, [dashboardData]);

  // Calculate bar chart data for functions (Actual + Gap to Target)
  const functionBarChartData = useMemo(() => {
    if (!pivotTableData || pivotTableData.length === 0) return { data: [], maxTarget: 0 };

    const quarterKey = `Q${selectedQuarter}`;
    let maxTarget = 0;
    const chartData = pivotTableData.map(row => {
      const averages = row[quarterKey];
      const actual = averages.actual ?? 0;
      const target = averages.target ?? 0;
      // Null rather than 0, which the tooltip would show as a target that is met.
      const gap = averages.isComparable ? Math.max(0, target - actual) : null;

      if (target > maxTarget) maxTarget = target;

      return {
        name: row.name,
        averages,
        actual: actual,
        gap: gap,
        target: target,
      };
    });

    return { data: chartData, maxTarget };
  }, [pivotTableData, selectedQuarter]);

  // Calculate subcategory (Category ID) data for the selected quarter
  const subcategoryData = useMemo(() => {
    if (dashboardData.length === 0) return [];

    const quarterKey = `Q${selectedQuarter}`;

    const itemsByCategory = groupBy(dashboardData, (item) => item.categoryId);
    const results = Object.entries(itemsByCategory).map(([categoryId, items]) => ({
      categoryId,
      ...displayAverages(items.map((item) => item.quarters[quarterKey])),
    }));

    // Sort by the defined category order
    return results.sort((a, b) => {
      const indexA = CATEGORY_ORDER.indexOf(a.categoryId);
      const indexB = CATEGORY_ORDER.indexOf(b.categoryId);
      if (indexA === -1 && indexB === -1) return a.categoryId.localeCompare(b.categoryId);
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;
      return indexA - indexB;
    });
  }, [dashboardData, selectedQuarter]);

  // The whole assessment, averaged over its items rather than over the category
  // averages, so the Grand Total row and the Overall Score card always agree.
  const overallAverages = useMemo(
    () => displayAverages(dashboardData.map((item) => item.quarters[`Q${selectedQuarter}`])),
    [dashboardData, selectedQuarter]
  );

  // Prepare radar chart data
  const radarChartData = useMemo(() => {
    return subcategoryData.map(item => ({
      category: item.categoryId,
      'Target': item.target,
      'Actual Score': item.actual,
      averages: item,
    }));
  }, [subcategoryData]);

  // Calculate assessment status data for pie chart
  const statusChartData = useMemo(() => {
    if (dashboardData.length === 0) return [];

    const quarterKey = `Q${selectedQuarter}`;

    // Count statuses
    const statusCounts = dashboardData.reduce((acc, item) => {
      const quarterData = item.quarters[quarterKey];
      const status = quarterData?.testingStatus || 'Not Started';
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {});

    // Convert to array and sort by STATUS_ORDER
    const results = Object.entries(statusCounts)
      .map(([name, value]) => ({
        name,
        value,
        color: STATUS_COLORS[name] || '#9ca3af',
      }))
      .sort((a, b) => {
        const indexA = STATUS_ORDER.indexOf(a.name);
        const indexB = STATUS_ORDER.indexOf(b.name);
        if (indexA === -1 && indexB === -1) return a.name.localeCompare(b.name);
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        return indexA - indexB;
      });

    return results;
  }, [dashboardData, selectedQuarter]);

  // Calculate total for percentage display
  const statusTotal = useMemo(() => {
    return statusChartData.reduce((sum, item) => sum + item.value, 0);
  }, [statusChartData]);

  // Calculate top 10 priority gaps for the selected quarter
  const priorityGaps = useMemo(() => {
    if (!dashboardData || dashboardData.length === 0) return [];

    const quarterKey = `Q${selectedQuarter}`;

    const gaps = dashboardData
      .map(item => {
        const quarterData = (item.quarters || {})[quarterKey];
        if (!quarterData) return null;
        const actual = quarterData.actualScore ?? 0;
        const target = quarterData.targetScore ?? 0;
        const gap = target - actual;
        if (gap <= 0) return null;
        const weight = FUNCTION_WEIGHTS[item.function] ?? 1.0;
        const priorityScore = +(gap * weight).toFixed(2);
        return {
          itemId: item.itemId || '',
          function: item.function || 'Unknown',
          actual: isQuarterScored(quarterData) ? +actual.toFixed(1) : null,
          target: +target.toFixed(1),
          gap: +gap.toFixed(1),
          priorityScore,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .slice(0, 10);

    return gaps;
  }, [dashboardData, selectedQuarter]);

  let noGapsText = 'No gaps detected — all scores meet or exceed targets.';
  if (overallAverages.actual === null) noGapsText = `Nothing is scored for Q${selectedQuarter} yet.`;
  else if (overallAverages.target === null) noGapsText = `No targets are set for Q${selectedQuarter} yet.`;

  // Colors for each CSF function in the trend line chart
  const FUNCTION_LINE_COLORS = {
    // NIST CSF 2.0 wheel hues, held at the lightness that clears WCAG 1.4.11 (3:1)
    // against BOTH chart backgrounds — white and the dark-mode #1a2540 (chartColors
    // above, which tracks --bg-secondary). The audit report captures this chart onto
    // white whatever theme is active, so a single set has to satisfy both. Worst case
    // is 3.82:1 on white; keep any edit above 3:1 on each.
    'GOVERN (GV)': '#A07E0C',
    'IDENTIFY (ID)': '#2989C5',
    'PROTECT (PR)': '#8477CD',
    'DETECT (DE)': '#BB710A',
    'RESPOND (RS)': '#DA5753',
    'RECOVER (RC)': '#2C9455',
  };

  // Calculate quarterly trend data: average actualScore per function per quarter
  const trendChartData = useMemo(() => {
    if (dashboardData.length === 0) return [];

    // Only include quarters up to and including the selected quarter
    const quarters = ['Q1', 'Q2', 'Q3', 'Q4'].slice(0, selectedQuarter);

    return quarters.map(q => {
      const row = { quarter: q, averages: {} };
      FUNCTION_ORDER.forEach(fn => {
        const averages = averageScores(dashboardData.filter(item => item.function === fn).map(item => item.quarters[q]));
        if (averages.actual === null) return;
        row[fn] = +averages.actual.toFixed(2);
        row.averages[fn] = averages;
      });
      return row;
    }).filter(row => Object.keys(row.averages).length > 0);
  }, [dashboardData, selectedQuarter]);

  // ── KPI Cards ──────────────────────────────────────────────────────────────
  const kpiData = useMemo(() => {
    const prevQuarterKey = selectedQuarter > 1 ? `Q${selectedQuarter - 1}` : null;

    if (!selectedAssessment || dashboardData.length === 0) {
      return {
        overallScore: { value: '--', trend: null },
        inScopeItems: { value: '--', trend: null },
        evidenceCoverage: { value: '--', trend: null },
        openFindings: { value: '--', trend: null },
      };
    }

    // 1. Overall Score — average of the items scored in the selected quarter
    const overall = overallAverages.actual;
    let overallTrend = null;
    if (prevQuarterKey && overall !== null) {
      const { actual: previous } = displayAverages(dashboardData.map(item => item.quarters[prevQuarterKey]));
      if (previous !== null) {
        const delta = +(overall - previous).toFixed(1);
        overallTrend = {
          value: `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`,
          direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral',
        };
        // A change that touches the band is neither an improvement nor a decline.
        if (delta !== 0 && (isTooMuch(previous, scoringScale) || isTooMuch(overall, scoringScale))) {
          overallTrend.direction = 'tooMuch';
          overallTrend.note = tooMuchText(previous, overall);
        }
      }
    }

    // 2. In-Scope Items — count of scopeIds
    const inScopeCount = selectedAssessment.scopeIds?.length || 0;

    // 3. Evidence Coverage — % of in-scope items with at least one artifact
    // (only this assessment's artifacts count — issue #297)
    const controlsWithArtifacts = new Set(
      filterByScope(artifacts, selectedAssessment.id)
        .filter(a => a.controlId)
        .map(a => a.controlId)
    );
    const scopeIds = selectedAssessment.scopeIds || [];
    const coveredCount = scopeIds.filter(id => controlsWithArtifacts.has(id)).length;
    const evidencePct = inScopeCount > 0
      ? `${Math.round((coveredCount / inScopeCount) * 100)}%`
      : '--';

    // 4. Open Findings — status !== 'Resolved', scoped to this assessment (issue #297)
    const openCount = filterByScope(findings, selectedAssessment.id)
      .filter(f => f.status !== 'Resolved').length;

    return {
      overallScore: { value: overall === null ? '--' : formatScore(overall), trend: overallTrend },
      inScopeItems: { value: inScopeCount, trend: null },
      evidenceCoverage: {
        value: evidencePct,
        subtitle: inScopeCount > 0 ? `${coveredCount} of ${inScopeCount} in-scope items` : null,
        trend: null,
      },
      openFindings: { value: openCount, trend: null },
    };
  }, [selectedAssessment, dashboardData, overallAverages, selectedQuarter, artifacts, findings, scoringScale]);
  // ── End KPI Cards ──────────────────────────────────────────────────────────

  // ── Portfolio Overview ─────────────────────────────────────────────────────
  // Workspace-wide rollups across ALL assessments and ALL controls. These are
  // deliberately independent of selectedAssessmentId / selectedQuarter — they
  // answer "how is the whole program doing", not "how is this eval doing".

  // Assessments by status (assessment.status: Not Started | In Progress | Complete)
  const portfolioStatusData = useMemo(() => {
    const counts = assessments.reduce((acc, a) => {
      const status = a.status || 'Not Started';
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {});

    return Object.entries(counts)
      .map(([name, value]) => ({
        name,
        value,
        color: STATUS_COLORS[name] || '#9ca3af',
      }))
      .sort((a, b) => {
        const indexA = STATUS_ORDER.indexOf(a.name);
        const indexB = STATUS_ORDER.indexOf(b.name);
        if (indexA === -1 && indexB === -1) return a.name.localeCompare(b.name);
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        return indexA - indexB;
      });
  }, [assessments]);

  const portfolioStatusTotal = useMemo(() => {
    return portfolioStatusData.reduce((sum, item) => sum + item.value, 0);
  }, [portfolioStatusData]);

  // Controls per owner, sorted highest count first. Null/missing ownerId
  // aggregates into "Unassigned"; a deleted user's ID degrades to a stable
  // fallback label rather than crashing the lookup.
  const controlOwnerChartData = useMemo(() => {
    const nameById = new Map(users.map(u => [u.id, u.name]));
    const counts = new Map();
    controls.forEach(c => {
      const key = c.ownerId || null;
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    return Array.from(counts.entries())
      .map(([ownerId, count]) => ({
        name: ownerId === null
          ? 'Unassigned'
          : (nameById.get(ownerId) || `User ${ownerId}`),
        count,
        unassigned: ownerId === null,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [controls, users]);

  const unassignedControlsCount = useMemo(() => {
    return controls.filter(c => !c.ownerId).length;
  }, [controls]);

  const unassignedAssessmentsCount = useMemo(() => {
    return assessments.filter(a => !a.users || a.users.length === 0).length;
  }, [assessments]);
  // ── End Portfolio Overview ─────────────────────────────────────────────────

  if (assessments.length === 0) {
    return (
      <div className="page">
        <EmptyState
          icon={ClipboardList}
          title="No assessment data yet"
          description="Create your first assessment to see dashboard analytics."
          actionLabel="Go to Assessments"
          actionLink="/assessments"
        />
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        title={selectedAssessment?.name || 'Dashboard'}
        description={selectedAssessment?.description}
        badge={selectedAssessment && (
          <span className="badge badge-neutral">{selectedAssessment.scopeIds?.length || 0} in scope</span>
        )}
      />

      {dashboardData.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64">
          <ClipboardList size={48} className="mb-4 opacity-50 text-gray-400" />
          <div className="text-xl font-semibold text-gray-600">No data in this assessment</div>
          <p className="text-gray-500 mt-2">Add items to the assessment scope to see dashboard data</p>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <KPICard
              title="Overall Score"
              value={kpiData.overallScore.value}
              subtitle={['Avg actual score this quarter', coverageText(overallAverages)].filter(Boolean).join(', ')}
              flag={<TooMuchFlag score={Number(kpiData.overallScore.value)} scale={scoringScale} />}
              trend={kpiData.overallScore.trend}
              darkMode={darkMode}
            />
            <KPICard
              title="In-Scope Items"
              value={kpiData.inScopeItems.value}
              subtitle="Controls / requirements in scope"
              trend={kpiData.inScopeItems.trend}
              darkMode={darkMode}
            />
            <KPICard
              title="Evidence Coverage"
              value={kpiData.evidenceCoverage.value}
              subtitle={kpiData.evidenceCoverage.subtitle || 'In-scope items with artifact records linked'}
              trend={kpiData.evidenceCoverage.trend}
              darkMode={darkMode}
            />
            <KPICard
              title="Open Findings"
              value={kpiData.openFindings.value}
              subtitle="Findings not yet resolved"
              trend={kpiData.openFindings.trend}
              darkMode={darkMode}
            />
          </div>

          {/* Pivot Table and Bar Chart Side by Side */}
          <div className="dashboard-split mb-6">
            {/* Pivot Table: Score by Function by Quarter */}
            <div className="card" style={{padding: '0.75rem'}}>
              <h2 className="text-base font-semibold mb-3">Function Scores by Quarter</h2>
            <div className="overflow-auto">
              <table className="min-w-full border-collapse">
                <thead>
                  <tr className="bg-gray-50">
                    <th rowSpan={2} className="border border-gray-200 px-4 py-3 text-left font-semibold text-gray-700 align-bottom">Function</th>
                    <th colSpan={3} className="border border-gray-200 px-3 py-2 text-center font-semibold text-gray-700">Q1</th>
                    <th colSpan={3} className="border border-gray-200 px-3 py-2 text-center font-semibold text-gray-700">Q2</th>
                    <th colSpan={3} className="border border-gray-200 px-3 py-2 text-center font-semibold text-gray-700">Q3</th>
                    <th colSpan={3} className="border border-gray-200 px-3 py-2 text-center font-semibold text-gray-700">Q4</th>
                  </tr>
                  <tr className="bg-gray-50">
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Actual</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Target</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Variance</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Actual</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Target</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Variance</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Actual</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Target</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Variance</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Actual</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Target</th>
                    <th className="border border-gray-200 px-3 py-2 text-center text-xs font-medium text-gray-600">Variance</th>
                  </tr>
                </thead>
                <tbody>
                  {pivotTableData.map((row, index) => (
                    <tr key={row.name} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                      <td className="border border-gray-200 px-4 py-3 font-medium text-gray-900">{row.name}</td>
                      {['Q1', 'Q2', 'Q3', 'Q4'].map((q) => (
                        <QuarterCells key={q} averages={row[q]} scale={scoringScale} />
                      ))}
                    </tr>
                  ))}
                  {pivotTableData.length === 0 && (
                    <tr>
                      <td colSpan={13} className="border border-gray-200 px-4 py-8 text-center text-gray-500">
                        No data available. Add quarterly scores to see the pivot table.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
              <div className="mt-3 text-xs text-gray-500">
                Actual score colors: <span className="text-green-600 font-semibold">Green (meets target)</span>, <span className="text-amber-600 font-semibold">Amber (70%+ of target)</span>, <span className="text-red-600 font-semibold">Red (&lt;70% of target)</span>
                {scoringScale !== 5 && <>, <TooMuchLegend /></>}
              </div>
            </div>

            {/* Function Bar Chart */}
            <div className="card flex-1" style={{padding: '0.75rem'}}>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-base font-semibold">Function Actual vs Target (Q{selectedQuarter})</h2>
              </div>

              {functionBarChartData.data.length > 0 ? (
                <div id="audit-chart-bar">
                <ResponsiveContainer width="100%" height={320}>
                  <ComposedChart
                    data={functionBarChartData.data}
                    margin={{ top: 15, right: 30, left: 10, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartColors.grid} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12, fill: chartColors.text }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      domain={[0, scoringScale]}
                      tick={{ fontSize: 11, fill: chartColors.text }}
                      tickLine={false}
                      axisLine={false}
                      width={30}
                    />
                    <Tooltip
                      formatter={(value, name, item) => [
                        name === 'actual' ? scoreText(value, item?.payload?.averages, scoringScale) : formatScore(value),
                        name === 'actual' ? 'Actual Score' : name === 'gap' ? 'Gap to Target' : name
                      ]}
                      contentStyle={{ backgroundColor: chartColors.background, border: `1px solid ${chartColors.border}`, borderRadius: 6, fontSize: 12, color: chartColors.text }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: 12 }}
                      formatter={(value) => (
                        <span style={{ color: chartColors.text, fontSize: 12 }}>
                          {value === 'actual' ? 'Actual Score' : value === 'gap' ? 'Gap to Target' : value}
                        </span>
                      )}
                    />
                    <Bar
                      dataKey="actual"
                      stackId="a"
                      fill="#60a5fa"
                      radius={[4, 4, 0, 0]}
                      name="actual"
                      barSize={80}
                    />
                    <Bar
                      dataKey="gap"
                      stackId="a"
                      fill="#f9a8d4"
                      radius={[4, 4, 0, 0]}
                      name="gap"
                      barSize={80}
                    />
                    {functionBarChartData.maxTarget > 0 && (
                      <ReferenceLine
                        y={functionBarChartData.maxTarget}
                        stroke="#1e40af"
                        strokeDasharray="5 5"
                        strokeWidth={2}
                        label={{
                          value: `Target (${formatScore(functionBarChartData.maxTarget)})`,
                          position: 'insideTopRight',
                          fill: '#1e40af',
                          fontSize: 11,
                        }}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-gray-500 text-sm">
                  No data for Q{selectedQuarter}.
                </div>
              )}
            </div>
          </div>

          {/* Evidence Completeness Tracker */}
          <div className="mb-6">
            <EvidenceTracker assessment={selectedAssessment} artifacts={artifacts} />
          </div>

          {/* Subcategory Assessment Section */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">CSF Subcategories (Q{selectedQuarter})</h2>
            </div>

            <div className="dashboard-radar">
              {/* Subcategory Table */}
              <div>
                <table className="border-collapse">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border border-gray-300 px-3 py-2 text-left text-sm font-semibold text-gray-700">Category</th>
                      <th className="border border-gray-300 px-3 py-2 text-center text-sm font-semibold text-gray-700">Actual</th>
                      <th className="border border-gray-300 px-3 py-2 text-center text-sm font-semibold text-gray-700">Target</th>
                      <th className="border border-gray-300 px-3 py-2 text-center text-sm font-semibold text-gray-700">Variance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subcategoryData.map((row, index) => (
                      <tr key={row.categoryId} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                        <td className="border border-gray-300 px-3 py-1 text-sm font-medium text-gray-900">{row.categoryId}</td>
                        <td className="border border-gray-300 px-3 py-1 text-sm text-center"><ActualAverage averages={row} scale={scoringScale} /></td>
                        <td className="border border-gray-300 px-3 py-1 text-sm text-center"><TargetAverage target={row.target} /></td>
                        <td className="border border-gray-300 px-3 py-1 text-sm text-center"><Variance averages={row} scale={scoringScale} tolerance={1} /></td>
                      </tr>
                    ))}
                    {subcategoryData.length > 0 && (
                      <tr className="bg-blue-100 font-semibold">
                        <td className="border border-gray-300 px-3 py-2 text-sm text-gray-900">Grand Total</td>
                        <td className="border border-gray-300 px-3 py-2 text-sm text-center"><ActualAverage averages={overallAverages} scale={scoringScale} /></td>
                        <td className="border border-gray-300 px-3 py-2 text-sm text-center"><TargetAverage target={overallAverages.target} /></td>
                        <td className="border border-gray-300 px-3 py-2 text-sm text-center"><Variance averages={overallAverages} scale={scoringScale} /></td>
                      </tr>
                    )}
                    {subcategoryData.length === 0 && (
                      <tr>
                        <td colSpan={4} className="border border-gray-300 px-4 py-8 text-center text-gray-500">
                          No data available for Q{selectedQuarter}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                {scoringScale !== 5 && <p className="mt-3 text-xs"><TooMuchLegend /></p>}
              </div>

              {/* Radar Chart */}
              <div>
                <div className="text-center mb-2">
                  <h3 className="text-base font-semibold text-gray-700">CSF Subcategories; Q{selectedQuarter}</h3>
                </div>
                {radarChartData.length > 0 ? (
                  <div id="audit-chart-radar">
                  <ResponsiveContainer width="100%" height={500}>
                    <RadarChart data={radarChartData} margin={{ top: 20, right: 30, bottom: 20, left: 30 }}>
                      <PolarGrid gridType="polygon" stroke={chartColors.grid} />
                      <PolarAngleAxis
                        dataKey="category"
                        tick={{ fontSize: 10, fill: chartColors.text }}
                      />
                      <PolarRadiusAxis
                        angle={90}
                        domain={[0, scoringScale]}
                        tick={{ fontSize: 10, fill: chartColors.text }}
                        tickCount={6}
                      />
                      <Radar
                        name="Target"
                        dataKey="Target"
                        stroke="#1e40af"
                        fill="#bfdbfe"
                        fillOpacity={0.3}
                        strokeWidth={2}
                        strokeDasharray="5 5"
                        dot={{ r: 2, fill: '#1e40af', fillOpacity: 1 }}
                      />
                      <Radar
                        name="Actual"
                        dataKey="Actual Score"
                        stroke="#0891b2"
                        fill="#f9a8d4"
                        fillOpacity={0.5}
                        strokeWidth={2}
                        dot={{ r: 3, fill: '#0891b2', fillOpacity: 1 }}
                      />
                      <Legend
                        wrapperStyle={{ paddingTop: 20 }}
                        formatter={(value) => <span style={{ color: chartColors.text, fontSize: 12 }}>{value}</span>}
                      />
                      <Tooltip
                        labelFormatter={(category) => {
                          const averages = subcategoryData.find((item) => item.categoryId === category);
                          return averages?.actual === null ? `${category} (Not scored)` : category;
                        }}
                        formatter={(value, name, item) => (name === 'Actual' ? scoreText(value, item?.payload?.averages, scoringScale) : targetText(value, item?.payload?.averages))}
                        contentStyle={{ backgroundColor: chartColors.background, border: `1px solid ${chartColors.border}`, borderRadius: 8, color: chartColors.text }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-96 text-gray-500">
                    No data available for radar chart.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Assessment Status Pie Chart */}
          <div className="card mt-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Assessment Status (Q{selectedQuarter})</h2>
            </div>

            <div className="dashboard-status">
              {/* Pie Chart */}
              <div>
                {statusChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={400}>
                    <PieChart margin={{ left: 100, right: 80 }}>
                      <Pie
                        data={statusChartData}
                        cx="50%"
                        cy="50%"
                        labelLine={{ stroke: chartColors.textMuted }}
                        label={({ name, percent, x, y }) => (
                          <text x={x} y={y} fill={chartColors.text} textAnchor="middle" dominantBaseline="middle" fontSize={12}>
                            {`${name} (${(percent * 100).toFixed(0)}%)`}
                          </text>
                        )}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {statusChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value, name) => [`${value} items (${((value / statusTotal) * 100).toFixed(1)}%)`, name]}
                        contentStyle={{ backgroundColor: chartColors.background, border: `1px solid ${chartColors.border}`, borderRadius: 8, color: chartColors.text }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center" style={{ width: 520, height: 400 }}>
                    <span className="text-gray-500">No data available for Q{selectedQuarter}.</span>
                  </div>
                )}
              </div>

              {/* Legend / Status Table */}
              <div className="flex-1">
                <h3 className="text-base font-semibold text-gray-700 mb-3">Q{selectedQuarter} Status Summary</h3>
                <table className="border-collapse w-full max-w-md">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border border-gray-300 px-3 py-2 text-left text-sm font-semibold text-gray-700">Status</th>
                      <th className="border border-gray-300 px-3 py-2 text-center text-sm font-semibold text-gray-700">Count</th>
                      <th className="border border-gray-300 px-3 py-2 text-center text-sm font-semibold text-gray-700">Percentage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statusChartData.map((item, index) => (
                      <tr key={item.name} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                        <td className="border border-gray-300 px-3 py-2 text-sm">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            {item.name}
                          </div>
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-sm text-center font-medium">
                          {item.value}
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-sm text-center">
                          {statusTotal > 0 ? ((item.value / statusTotal) * 100).toFixed(1) : 0}%
                        </td>
                      </tr>
                    ))}
                    {statusChartData.length > 0 && (
                      <tr className="bg-blue-100 font-semibold">
                        <td className="border border-gray-300 px-3 py-2 text-sm">Total</td>
                        <td className="border border-gray-300 px-3 py-2 text-sm text-center">{statusTotal}</td>
                        <td className="border border-gray-300 px-3 py-2 text-sm text-center">100%</td>
                      </tr>
                    )}
                    {statusChartData.length === 0 && (
                      <tr>
                        <td colSpan={3} className="border border-gray-300 px-4 py-8 text-center text-gray-500">
                          No data available for Q{selectedQuarter}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Quarterly Trend Line Chart */}
          <div className="card mt-6">
            <h2 className="text-lg font-semibold mb-4">Score Trends by Quarter</h2>
            {trendChartData.length > 0 ? (
              <div id="audit-chart-trend">
              <ResponsiveContainer width="100%" height={300}>
                <LineChart
                  data={trendChartData}
                  margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} />
                  <XAxis
                    dataKey="quarter"
                    tick={{ fontSize: 12, fill: chartColors.text }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, scoringScale]}
                    tick={{ fontSize: 11, fill: chartColors.text }}
                    tickLine={false}
                    axisLine={false}
                    width={30}
                  />
                  <Tooltip
                    formatter={(value, name, item) => [withCoverage(`${Number(value).toFixed(2)}${isTooMuch(value, scoringScale) ? ', Too Much Security' : ''}`, item?.payload?.averages?.[name]), name]}
                    contentStyle={{
                      backgroundColor: chartColors.background,
                      border: `1px solid ${chartColors.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                      color: chartColors.text,
                    }}
                  />
                  <Legend
                    wrapperStyle={{ paddingTop: 20 }}
                    formatter={(value) => (
                      <span style={{ color: chartColors.text, fontSize: 12 }}>{value}</span>
                    )}
                  />
                  {FUNCTION_ORDER.map(fn => (
                    <Line
                      key={fn}
                      type="monotone"
                      dataKey={fn}
                      stroke={FUNCTION_LINE_COLORS[fn]}
                      strokeWidth={2}
                      dot={true}
                      activeDot={{ r: 5 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex items-center justify-center h-48 text-gray-500 text-sm">
                No quarterly score data available to display trends.
              </div>
            )}
          </div>
        </>
      )}

      {/* Portfolio Overview — workspace-wide, independent of the selected assessment */}
      <div className="mt-6">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">Portfolio Overview</h2>

        {/* Assignment coverage KPI cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <KPICard
            title="Assessments"
            value={assessments.length}
            subtitle="Total evaluations in workspace"
            darkMode={darkMode}
          />
          <KPICard
            title="Unassigned Assessments"
            value={unassignedAssessmentsCount}
            subtitle={`${unassignedAssessmentsCount} of ${assessments.length} with no users assigned`}
            darkMode={darkMode}
          />
          <KPICard
            title="Controls"
            value={controls.length}
            subtitle="Total controls in library"
            darkMode={darkMode}
          />
          <KPICard
            title="Unassigned Controls"
            value={unassignedControlsCount}
            subtitle={`${unassignedControlsCount} of ${controls.length} with no control owner`}
            darkMode={darkMode}
          />
        </div>

        {/* Assessments by Status Pie Chart */}
        <div className="card mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Assessment Status — All Evaluations</h2>
          </div>

          <div className="dashboard-status">
            {/* Pie Chart */}
            <div>
              {portfolioStatusData.length > 0 ? (
                <ResponsiveContainer width="100%" height={360}>
                  <PieChart margin={{ left: 100, right: 80 }}>
                    <Pie
                      data={portfolioStatusData}
                      cx="50%"
                      cy="50%"
                      labelLine={{ stroke: chartColors.textMuted }}
                      label={({ name, percent, x, y }) => (
                        <text x={x} y={y} fill={chartColors.text} textAnchor="middle" dominantBaseline="middle" fontSize={12}>
                          {`${name} (${(percent * 100).toFixed(0)}%)`}
                        </text>
                      )}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {portfolioStatusData.map((entry, index) => (
                        <Cell key={`portfolio-cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [`${value} assessments (${((value / portfolioStatusTotal) * 100).toFixed(1)}%)`, name]}
                      contentStyle={{ backgroundColor: chartColors.background, border: `1px solid ${chartColors.border}`, borderRadius: 8, color: chartColors.text }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center" style={{ width: 520, height: 360 }}>
                  <span className="text-gray-500">No assessments yet.</span>
                </div>
              )}
            </div>

            {/* Per-evaluation status table */}
            <div className="flex-1">
              <h3 className="text-base font-semibold text-gray-700 mb-3">Status by Evaluation</h3>
              <table className="border-collapse w-full max-w-md">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="border border-gray-300 px-3 py-2 text-left text-sm font-semibold text-gray-700">Assessment</th>
                    <th className="border border-gray-300 px-3 py-2 text-left text-sm font-semibold text-gray-700">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {assessments.map((a, index) => {
                    const status = a.status || 'Not Started';
                    return (
                      <tr key={a.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                        <td className="border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900">{a.name}</td>
                        <td className="border border-gray-300 px-3 py-2 text-sm">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: STATUS_COLORS[status] || '#9ca3af' }}
                            />
                            {status}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {assessments.length > 0 && (
                    <tr className="bg-blue-100 font-semibold">
                      <td className="border border-gray-300 px-3 py-2 text-sm">Total</td>
                      <td className="border border-gray-300 px-3 py-2 text-sm">{portfolioStatusTotal} assessments</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Controls by Owner Bar Chart */}
        <div className="card mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Controls by Owner</h2>
          </div>

          {controlOwnerChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={Math.max(220, controlOwnerChartData.length * 40 + 60)}>
              <ComposedChart
                layout="vertical"
                data={controlOwnerChartData}
                margin={{ top: 10, right: 60, left: 10, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chartColors.grid} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: chartColors.text }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={160}
                  tick={{ fontSize: 12, fill: chartColors.text }}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [`${value} control${value === 1 ? '' : 's'}`, 'Controls']}
                  cursor={{ fill: 'rgba(148, 163, 184, 0.1)' }}
                  contentStyle={{ backgroundColor: chartColors.background, border: `1px solid ${chartColors.border}`, borderRadius: 6, fontSize: 12, color: chartColors.text }}
                />
                <Bar dataKey="count" name="Controls" radius={[0, 4, 4, 0]} barSize={22}>
                  {controlOwnerChartData.map((entry, index) => (
                    <Cell key={`owner-cell-${index}`} fill={entry.unassigned ? '#9ca3af' : '#60a5fa'} />
                  ))}
                  <LabelList dataKey="count" position="right" style={{ fill: chartColors.text, fontSize: 12 }} />
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-48 text-gray-500 text-sm">
              No controls in the library yet.
            </div>
          )}
        </div>
      </div>

      {/* Audit Report Metadata Modal */}
      {showAuditModal && (
        <Dialog title="Audit report settings" onClose={() => setShowAuditModal(false)}>
            <div className="dialog-body">
              {[
                ['organizationName', 'Organization Name'],
                ['reportNumber', 'Report Number'],
                ['engagementType', 'Engagement Type'],
                ['assessmentPeriod', 'Assessment Period'],
                ['reportDate', 'Report Date'],
                ['classification', 'Classification'],
                ['preparedFor', 'Prepared For'],
                ['preparedBy', 'Prepared By'],
                ['leadAssessor', 'Lead Assessor'],
                ['qualityReviewer', 'Quality Reviewer'],
              ].map(([key, label]) => (
                <div key={key}>
                  <label className="form-label" htmlFor={`audit-${key}`}>{label}</label>
                  <input
                    id={`audit-${key}`}
                    className="field w-full"
                    type="text"
                    value={auditMetadata[key]}
                    onChange={(e) => setAuditMetadata(prev => ({ ...prev, [key]: e.target.value }))}

                  />
                </div>
              ))}
            </div>
            <div className="dialog-footer">
              <button
                type="button"
                className="btn-terminal"
                onClick={() => setShowAuditModal(false)}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  generateAuditReportMarkdown({
                    assessment: selectedAssessment,
                    requirements,
                    // Only this assessment's records belong in its report (issue #297)
                    findings: filterByScope(findings, selectedAssessment?.id),
                    artifacts: filterByScope(artifacts, selectedAssessment?.id),
                    selectedQuarter,
                    reportMetadata: auditMetadata,
                  });
                  setShowAuditModal(false);
                }}
                type="button"
                className="btn-terminal btn-terminal-primary"
              >
                Generate Markdown Report
              </button>
            </div>
        </Dialog>
      )}

      {/* Gap Prioritization Matrix */}
      <div className="card mt-6 p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className={`text-lg font-semibold ${darkMode ? 'text-gray-100' : 'text-gray-900'}`}>
            Priority Gaps (Q{selectedQuarter})
          </h2>
        </div>
        {priorityGaps.length === 0 ? (
          <p className={`text-sm text-center py-6 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
            {noGapsText}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={`text-xs border-b ${darkMode ? 'text-gray-400 border-gray-600' : 'text-gray-500 border-gray-200'}`}>
                  <th className="text-left py-2 px-3">Rank</th>
                  <th className="text-left py-2 px-3">ID</th>
                  <th className="text-left py-2 px-3">Function</th>
                  <th className="text-right py-2 px-3">Actual</th>
                  <th className="text-right py-2 px-3">Target</th>
                  <th className="text-right py-2 px-3">Gap</th>
                  <th className="text-right py-2 px-3">Priority Score</th>
                </tr>
              </thead>
              <tbody>
                {priorityGaps.map((row, index) => {
                  let scoreClass;
                  if (row.priorityScore >= 3.0 * (scoringScale / 10)) {
                    scoreClass = darkMode
                      ? 'text-red-400 bg-red-900/30'
                      : 'text-red-600 bg-red-50';
                  } else if (row.priorityScore >= 2.0 * (scoringScale / 10)) {
                    scoreClass = darkMode
                      ? 'text-orange-400 bg-orange-900/30'
                      : 'text-orange-600 bg-orange-50';
                  } else if (row.priorityScore >= 1.0 * (scoringScale / 10)) {
                    scoreClass = darkMode
                      ? 'text-yellow-400 bg-yellow-900/30'
                      : 'text-yellow-600 bg-yellow-50';
                  } else {
                    scoreClass = darkMode
                      ? 'text-green-400 bg-green-900/30'
                      : 'text-green-600 bg-green-50';
                  }
                  return (
                    <tr
                      key={`${row.itemId}-${index}`}
                      className={`border-b ${darkMode ? 'border-gray-700 hover:bg-gray-700/50' : 'border-gray-100 hover:bg-gray-50'}`}
                    >
                      <td className={`py-2 px-3 font-medium ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                        {index + 1}
                      </td>
                      <td className={`py-2 px-3 font-mono text-xs ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>
                        {row.itemId}
                      </td>
                      <td className={`py-2 px-3 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                        {row.function}
                      </td>
                      <td className={`py-2 px-3 text-right font-semibold ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>
                        {row.actual === null ? <Neutral>Not scored</Neutral> : formatScore(row.actual)}
                        <TooMuchFlag score={row.actual} scale={scoringScale} compact />
                      </td>
                      <td className={`py-2 px-3 text-right ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                        {formatScore(row.target)}
                      </td>
                      <td className={`py-2 px-3 text-right font-semibold text-red-500 dark:text-red-400`}>
                        {formatScore(row.gap)}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <span className={`inline-block px-2 py-0.5 rounded font-semibold text-xs ${scoreClass}`}>
                          {row.priorityScore.toFixed(2)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
