import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ChevronDown, DatabaseBackup, FileText, Keyboard, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import useUIStore from '../stores/uiStore';
import useAssessmentsStore from '../stores/assessmentsStore';
import useRequirementsStore from '../stores/requirementsStore';
import useFindingsStore from '../stores/findingsStore';
import useArtifactStore from '../stores/artifactStore';
import AutoSaveIndicator from './AutoSaveIndicator';
import UndoRedoButtons from './UndoRedoButtons';
import ThemeToggle from './ThemeToggle';
import ActionMenu from './ui/ActionMenu';
import { findNavItem } from './Navigation';
import { generateExecutiveSummary } from '../utils/executiveSummaryPDF';
import { filterByScope } from '../utils/assessmentScope';
import {
  getTimeSinceLastExport,
  getLastExportDate,
  getBackupWarningLevel,
} from '../utils/backupTracking';

const QUARTERS = [1, 2, 3, 4];

// The detailed-assessment pages that follow the selected assessment, and the
// two of them that also follow the quarter. Nothing else reads these controls.
const ASSESSMENT_PAGES = ['/dashboard', '/requirements', '/controls', '/assessments', '/artifacts', '/findings'];
const QUARTER_PAGES = ['/dashboard', '/assessments'];

const AssessmentControls = ({ pathname }) => {
  const navigate = useNavigate();
  const selectedQuarter = useUIStore((s) => s.selectedQuarter);
  const setSelectedQuarter = useUIStore((s) => s.setSelectedQuarter);
  const requestAuditModal = useUIStore((s) => s.requestAuditModal);

  const assessments = useAssessmentsStore((s) => s.assessments);
  const currentAssessmentId = useAssessmentsStore((s) => s.currentAssessmentId);
  const setCurrentAssessmentId = useAssessmentsStore((s) => s.setCurrentAssessmentId);
  const current = assessments.find((a) => a.id === currentAssessmentId);

  const handleExportSummary = () => {
    try {
      generateExecutiveSummary({
        assessment: current,
        requirements: useRequirementsStore.getState().requirements,
        // Only this assessment's records belong in its summary (issue #297)
        findings: filterByScope(useFindingsStore.getState().findings, current.id),
        artifacts: filterByScope(useArtifactStore.getState().artifacts, current.id),
        selectedQuarter,
      });
    } catch (err) {
      // Toast is transient, so keep a durable trace of the failure.
      console.error('Export summary failed:', err);
      toast.error(`Export failed: ${err.message || err}`);
    }
  };

  // The Dashboard page owns the audit report dialog.
  const handleAuditReport = () => {
    requestAuditModal();
    if (pathname !== '/dashboard') navigate('/dashboard');
  };

  return (
    <div className="app-toolbar-context">
      <label className="app-toolbar-label" htmlFor="toolbar-assessment">Assessment</label>
      <select
        id="toolbar-assessment"
        className="app-toolbar-select"
        value={currentAssessmentId || ''}
        onChange={(e) => setCurrentAssessmentId(e.target.value || null)}
      >
        <option value="">Select an assessment…</option>
        {assessments.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name || a.id}{a.year ? ` (${a.year})` : ''}
          </option>
        ))}
      </select>

      {QUARTER_PAGES.includes(pathname) && (
        <span className="app-toolbar-segmented" role="group" aria-label="Assessment quarter">
          {QUARTERS.map((q) => (
            <button
              key={q}
              type="button"
              aria-pressed={selectedQuarter === q}
              className={`app-toolbar-segment${selectedQuarter === q ? ' is-active' : ''}`}
              onClick={() => setSelectedQuarter(q)}
            >
              Q{q}
            </button>
          ))}
        </span>
      )}

      {current && (
        <ActionMenu
          label="Reports for this assessment"
          items={[
            { label: 'Executive summary (PDF)', Icon: FileText, onSelect: handleExportSummary },
            { label: 'Audit report', Icon: ShieldCheck, onSelect: handleAuditReport },
          ]}
        >
          Reports <ChevronDown size={14} aria-hidden="true" />
        </ActionMenu>
      )}
    </div>
  );
};

const BackupStatus = ({ onBackupClick }) => {
  const [age, setAge] = useState(getTimeSinceLastExport);
  const [level, setLevel] = useState(getBackupWarningLevel);

  useEffect(() => {
    const refresh = () => {
      setAge(getTimeSinceLastExport());
      setLevel(getBackupWarningLevel());
    };
    refresh();
    const id = setInterval(refresh, 60000);
    window.addEventListener('csfExportCompleted', refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener('csfExportCompleted', refresh);
    };
  }, []);

  const last = getLastExportDate();
  const status = last ? `Backed up ${age.toLowerCase()}` : 'Not backed up yet';

  return (
    <>
      <span className={`app-toolbar-backup is-${level || 'neutral'}`} title={last ? last.toLocaleString() : undefined}>
        {status}
      </span>
      <button
        type="button"
        className="btn-terminal app-toolbar-backup-button"
        onClick={onBackupClick}
        title={`Download a complete backup. ${status}.`}
      >
        <DatabaseBackup size={15} aria-hidden="true" />
        <span className="app-toolbar-button-text">Back up now</span>
      </button>
    </>
  );
};

/** The top bar: where you are, the controls this page responds to, and app-wide actions. */
const Toolbar = ({ onBackupClick }) => {
  const location = useLocation();
  const { pathname } = location;
  const place = findNavItem(location);
  const hasAssessmentControls = ASSESSMENT_PAGES.includes(pathname);

  return (
    <header className={`app-toolbar${hasAssessmentControls ? ' has-context' : ''}`}>
      <div className="app-toolbar-place">
        {place && (
          <>
            <span className="app-toolbar-place-group">{place.group.title}</span>
            <span className="app-toolbar-place-item">{place.item.label}</span>
          </>
        )}
      </div>

      {hasAssessmentControls && <AssessmentControls pathname={pathname} />}

      <div className="app-toolbar-actions">
        <AutoSaveIndicator />
        <UndoRedoButtons />
        <BackupStatus onBackupClick={onBackupClick} />
        <button
          type="button"
          className="btn-icon app-toolbar-keyboard"
          onClick={() => window.dispatchEvent(new CustomEvent('keyboard-show-help'))}
          title="Keyboard shortcuts (press ?)"
          aria-label="Show keyboard shortcuts"
        >
          <Keyboard size={17} aria-hidden="true" />
        </button>
        <ThemeToggle />
      </div>
    </header>
  );
};

export default Toolbar;
