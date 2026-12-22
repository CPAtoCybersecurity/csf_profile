import toast from 'react-hot-toast';
import useControlsStore from '../stores/controlsStore';
import useAssessmentsStore from '../stores/assessmentsStore';
import useRequirementsStore from '../stores/requirementsStore';
import useFrameworksStore from '../stores/frameworksStore';
import useArtifactStore from '../stores/artifactStore';
import useUserStore from '../stores/userStore';
import useFindingsStore from '../stores/findingsStore';
import useMetricsStore from '../stores/metricsStore';
import useOrgProfileStore from '../stores/orgProfileStore';
import useInventoryStore from '../stores/inventoryStore';
import useCommentsStore from '../stores/commentsStore';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';
import { exportCompleteDatabase } from './dataExport';
import { updateLastExportDate } from './backupTracking';

/** Every store that a complete database export and restore carries. */
export const DATABASE_STORES = Object.freeze({
  controlsStore: useControlsStore,
  assessmentsStore: useAssessmentsStore,
  requirementsStore: useRequirementsStore,
  frameworksStore: useFrameworksStore,
  artifactStore: useArtifactStore,
  userStore: useUserStore,
  findingsStore: useFindingsStore,
  metricsStore: useMetricsStore,
  orgProfileStore: useOrgProfileStore,
  inventoryStore: useInventoryStore,
  commentsStore: useCommentsStore,
  quarterlyProfileStore: useQuarterlyProfileStore
});

/**
 * Download the complete database, then record the backup. The order matters: a
 * failed export throws before the backup is marked done, and an export of only
 * some assessments is not a backup, so it is never marked.
 */
export const backUpDatabase = ({ assessmentIds = null } = {}) => {
  exportCompleteDatabase(DATABASE_STORES, { assessmentIds });
  if (assessmentIds === null) updateLastExportDate();
};

/** The one-click backup behind the toolbar, the reminder and Settings. */
export const backUpNow = () => {
  try {
    backUpDatabase();
    toast.success('Backup downloaded with your assessments, quarterly profiles and all other records');
    return true;
  } catch (err) {
    console.error('Backup failed:', err);
    toast.error('Backup failed. Your last backup date has not changed.');
    return false;
  }
};
