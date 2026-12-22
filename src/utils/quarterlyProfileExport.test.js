/* eslint-disable no-script-url -- unsafe URLs are what these tests are about */
/** Quarterly profiles through the real stores: backup, restore and share. */
import { buildShareableExport, exportAllDataJSON } from './dataExport';
import { importCompleteDatabase } from './dataImport';
import useAssessmentsStore from '../stores/assessmentsStore';
import useControlsStore from '../stores/controlsStore';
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

const stores = {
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
};

const quarterly = () => useQuarterlyProfileStore.getState();
const throughFile = (envelope) => JSON.parse(JSON.stringify(envelope));
const restore = (envelope) => importCompleteDatabase(envelope, stores, { backupFirst: false });

beforeEach(() => {
  quarterly().setQuarterlyProfiles([]);
  const { id } = quarterly().createProfile({ company: 'Zephyrine Holdings', year: 2026, quarter: 1 });
  quarterly().updateEntry(id, '2026-Q1', 'GV.OC', { score: 2, commentary: 'zephyrine commentary' });
  quarterly().addLinks(id, [
    { subcategoryId: 'GV.OC-03', type: 'control', title: 'Zephyrine control', url: 'https://grc.zephyrine.test/1', note: 'internal' }
  ]);
});

test('a complete backup restores the profiles exactly', () => {
  const before = quarterly().quarterlyProfiles;
  const file = throughFile(exportAllDataJSON(stores));
  quarterly().setQuarterlyProfiles([]);
  expect(restore(file).applied).toContain('quarterlyProfiles');
  expect(quarterly().quarterlyProfiles).toEqual(before);
});

test('a share export leaves them out unless private data is included', () => {
  const shared = buildShareableExport(stores);
  expect(shared.data).not.toHaveProperty('quarterlyProfiles');
  expect(JSON.stringify(shared)).not.toMatch(/zephyrine/i);

  const withPrivate = buildShareableExport(stores, { includePrivate: true });
  expect(withPrivate.data.quarterlyProfiles).toEqual(quarterly().quarterlyProfiles);
});

test('restoring an older backup leaves the current profiles alone', () => {
  const file = throughFile(exportAllDataJSON(stores));
  file.formatVersion = 7;
  delete file.data.quarterlyProfiles;
  expect(restore(file).skipped).toContain('quarterlyProfiles');
  expect(quarterly().quarterlyProfiles).toHaveLength(1);
});

test('a restore drops unsafe links and says how many', () => {
  const file = throughFile(exportAllDataJSON(stores));
  const [good] = file.data.quarterlyProfiles[0].links;
  file.data.quarterlyProfiles[0].links.push(
    { ...good, id: 'a', url: 'javascript:alert(1)' },
    { ...good, id: 'b', url: 'data:text/html,x' },
    { ...good, id: 'c', url: 'https://user:pass@grc.example.com/c/9' },
    null
  );
  expect(restore(file).droppedLinks).toBe(4);
  expect(quarterly().quarterlyProfiles[0].links).toEqual([good]);
});

test('a backup made before links existed restores with none', () => {
  const file = throughFile(exportAllDataJSON(stores));
  file.formatVersion = 8;
  delete file.data.quarterlyProfiles[0].links;
  expect(restore(file).droppedLinks).toBe(0);
  expect(quarterly().quarterlyProfiles[0].links).toEqual([]);
});

test('damaged records are repaired on the way in', () => {
  const file = throughFile(exportAllDataJSON(stores));
  file.data.quarterlyProfiles[0].quarters[0].entries = { 'GV.OC': { subcategoryId: 'GV.OC-01', score: 99 } };
  file.data.quarterlyProfiles.push('junk');
  restore(file);
  const [profile, ...rest] = quarterly().quarterlyProfiles;
  expect(rest).toEqual([]);
  expect(Object.keys(profile.quarters[0].entries)).toHaveLength(22);
  expect(profile.quarters[0].entries['GV.OC']).toEqual({ subcategoryId: 'GV.OC-01', score: null, commentary: '' });
});
