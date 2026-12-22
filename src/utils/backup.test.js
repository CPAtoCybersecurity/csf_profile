import toast from 'react-hot-toast';
import * as dataExport from './dataExport';
import { DATABASE_STORES, backUpDatabase, backUpNow } from './backup';
import { getLastExportDate } from './backupTracking';
import { importCompleteDatabase } from './dataImport';
import useAssessmentsStore from '../stores/assessmentsStore';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';
import useRequirementsStore from '../stores/requirementsStore';

const captureDownload = () => {
  const files = [];
  window.URL.createObjectURL = (blob) => {
    files.push(blob);
    return 'blob:test';
  };
  window.URL.revokeObjectURL = () => {};
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  return files;
};

const readText = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsText(blob);
  });

beforeEach(() => {
  localStorage.clear();
  useQuarterlyProfileStore.setState({ quarterlyProfiles: [] });
  useAssessmentsStore.setState({ assessments: [{ id: 'A-1', name: 'FY26', scopeIds: [], observations: {} }] });
});

afterEach(() => jest.restoreAllMocks());

test('a backup restores quarterly profiles and assessments', async () => {
  const { createProfile, updateEntry } = useQuarterlyProfileStore.getState();
  const { id } = createProfile({ company: 'Alma Security', year: 2026, quarter: 3 });
  updateEntry(id, '2026-Q3', 'PR.AT', { score: 7, commentary: 'Monthly drills' });
  const files = captureDownload();

  expect(backUpNow()).toBe(true);
  expect(getLastExportDate()).not.toBeNull();
  const saved = JSON.parse(await readText(files[0]));

  useQuarterlyProfileStore.setState({ quarterlyProfiles: [] });
  useAssessmentsStore.setState({ assessments: [] });
  importCompleteDatabase(saved, DATABASE_STORES);

  const [profile] = useQuarterlyProfileStore.getState().quarterlyProfiles;
  expect(profile.company).toBe('Alma Security');
  expect(profile.quarters[0].entries['PR.AT']).toMatchObject({ score: 7, commentary: 'Monthly drills' });
  expect(useAssessmentsStore.getState().assessments.map((a) => a.name)).toEqual(['FY26']);
});

test('a failed backup is reported and not marked done', () => {
  jest.spyOn(dataExport, 'exportCompleteDatabase').mockImplementation(() => {
    throw new Error('disk full');
  });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const error = jest.spyOn(toast, 'error');

  expect(backUpNow()).toBe(false);
  expect(error).toHaveBeenCalled();
  expect(getLastExportDate()).toBeNull();
});

test('an export of some assessments does not count as a backup', () => {
  captureDownload();
  backUpDatabase({ assessmentIds: ['A-1'] });
  expect(getLastExportDate()).toBeNull();
});

test('a requirements CSV export does not count as a backup', () => {
  captureDownload();
  useRequirementsStore.getState().exportRequirementsCSV();
  expect(getLastExportDate()).toBeNull();
});
