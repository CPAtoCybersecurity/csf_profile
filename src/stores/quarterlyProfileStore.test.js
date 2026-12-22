import useQuarterlyProfileStore from './quarterlyProfileStore';
import useAuditLogStore from './auditLogStore';
import { CSF_CATEGORIES, DEFAULT_SELECTION } from '../utils/quarterlyProfile';

const store = () => useQuarterlyProfileStore.getState();
const profile = () => store().quarterlyProfiles[0];
const entry = (index, categoryId) => profile().quarters[index].entries[categoryId];

const seed = () => store().createProfile({ company: ' Alma Security ', year: 2026, quarter: 1 });

beforeEach(() => {
  window.localStorage.clear();
  useQuarterlyProfileStore.setState({ quarterlyProfiles: [] });
  useAuditLogStore.setState({ entries: [] });
});

test('a new company starts with one quarter covering all 22 categories, unscored', () => {
  seed();
  expect(profile().company).toBe('Alma Security');
  const { entries } = profile().quarters[0];
  expect(Object.keys(entries)).toHaveLength(22);
  CSF_CATEGORIES.forEach(({ id }) => {
    expect(entries[id]).toEqual({ subcategoryId: DEFAULT_SELECTION[id], score: null, commentary: '' });
  });
});

test('rejects blank or duplicate companies and invalid periods', () => {
  seed();
  expect(store().createProfile({ company: 'ALMA security', year: 2026, quarter: 1 })).toBeNull();
  expect(store().createProfile({ company: '  ', year: 2026, quarter: 1 })).toBeNull();
  expect(store().createProfile({ company: 'Other', year: 2026, quarter: 5 })).toBeNull();
  expect(store().createProfile({ company: 'Other', year: NaN, quarter: 1 })).toBeNull();
  expect(store().quarterlyProfiles).toHaveLength(1);
});

test('a new quarter carries the selection forward but not scores or commentary', () => {
  const { id } = seed();
  store().updateEntry(id, '2026-Q1', 'PR.DS', { subcategoryId: 'PR.DS-11' });
  store().updateEntry(id, '2026-Q1', 'PR.DS', { score: 6, commentary: 'Restore test passed' });
  store().addQuarter(id, { year: 2026, quarter: 2 });

  expect(entry(1, 'PR.DS')).toEqual({ subcategoryId: 'PR.DS-11', score: null, commentary: '' });
  expect(entry(0, 'PR.DS').score).toBe(6);
  expect(store().addQuarter(id, { year: 2026, quarter: 2 })).toBeNull();
});

test('quarters stay in calendar order when one is backfilled', () => {
  const { id } = seed();
  store().addQuarter(id, { year: 2025, quarter: 3 });
  expect(profile().quarters.map((q) => `${q.year}-${q.quarter}`)).toEqual(['2025-3', '2026-1']);
});

test('changing the subcategory clears the score and commentary of the old one', () => {
  const { id } = seed();
  store().updateEntry(id, '2026-Q1', 'ID.AM', { score: 7, commentary: 'CMDB complete' });
  store().updateEntry(id, '2026-Q1', 'ID.AM', { subcategoryId: 'ID.AM-01' });
  expect(entry(0, 'ID.AM')).toEqual({ subcategoryId: 'ID.AM-01', score: null, commentary: '' });
});

test('ignores invalid scores and subcategories from another category', () => {
  const { id } = seed();
  store().updateEntry(id, '2026-Q1', 'ID.AM', { score: 5 });
  [0, 11, 4.5, '6'].forEach((score) => store().updateEntry(id, '2026-Q1', 'ID.AM', { score }));
  store().updateEntry(id, '2026-Q1', 'ID.AM', { subcategoryId: 'PR.DS-01' });
  expect(entry(0, 'ID.AM')).toMatchObject({ subcategoryId: 'ID.AM-02', score: 5 });

  store().updateEntry(id, '2026-Q1', 'ID.AM', { score: null });
  expect(entry(0, 'ID.AM').score).toBeNull();
});

test('deletes a quarter but always keeps one', () => {
  const { id } = seed();
  store().addQuarter(id, { year: 2026, quarter: 2 });
  store().deleteQuarter(id, '2026-Q1');
  expect(profile().quarters).toHaveLength(1);
  store().deleteQuarter(id, '2026-Q2');
  expect(profile().quarters).toHaveLength(1);
});

test('renames keep the id, and refuse a name another company uses', () => {
  const { id } = seed();
  store().createProfile({ company: 'Borealis Foods', year: 2026, quarter: 1 });
  expect(store().renameCompany(id, 'borealis foods')).toBe(false);
  expect(store().renameCompany(id, 'Alma Group')).toBe(true);
  expect(profile()).toMatchObject({ id, company: 'Alma Group' });
});

test('records score changes in the history', () => {
  const { id } = seed();
  store().updateEntry(id, '2026-Q1', 'ID.AM', { score: 5 });
  const logged = useAuditLogStore.getState().entries.find((e) => e.action === 'score_changed');
  expect(logged.entity).toBe('Alma Security Q1 2026');
  expect(JSON.stringify(logged)).toContain('ID.AM-02 score');
});

test('survives a reload', async () => {
  seed();
  const saved = JSON.parse(window.localStorage.getItem('csf-quarterly-profiles-storage'));
  expect(saved.state.quarterlyProfiles[0].company).toBe('Alma Security');
  expect(saved.version).toBe(1);
});
