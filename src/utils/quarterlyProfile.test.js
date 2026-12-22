import fs from 'fs';
import path from 'path';
import Papa from 'papaparse';
import {
  CHANGE,
  CSF_CATEGORIES,
  CSF_FUNCTIONS,
  DEFAULT_SELECTION,
  buildTrend,
  compareQuarters,
  createEntries,
  isSubcategoryOf,
  nextPeriod,
  normalizeQuarterlyProfiles,
  previousQuarter,
  selectionSource,
  summarizeQuarter
} from './quarterlyProfile';
import { isTooMuch } from './scoringScale';

const makeQuarter = (year, quarter, overrides = {}, commentary = '') => {
  const entries = createEntries();
  Object.entries(overrides).forEach(([id, patch]) => {
    entries[id] = { ...entries[id], ...patch };
  });
  return { year, quarter, commentary, entries, createdDate: '', lastModified: '' };
};

const rowOf = (result, categoryId) =>
  result.functions.flatMap((fn) => fn.rows).find((row) => row.category.id === categoryId);

describe('CSF 2.0 catalogue', () => {
  test('has 6 functions, 22 categories and 106 subcategories', () => {
    expect(CSF_FUNCTIONS.map((fn) => fn.id)).toEqual(['GV', 'ID', 'PR', 'DE', 'RS', 'RC']);
    expect(CSF_CATEGORIES).toHaveLength(22);
    const ids = CSF_CATEGORIES.flatMap((c) => c.subcategories.map((s) => s.id));
    expect(new Set(ids).size).toBe(106);
  });

  test('matches the ids and text in the published spreadsheet', () => {
    const file = path.join(__dirname, '../../GET_THE_SPREADSHEETS/yyyy-mm-dd_CSF_Profile.csv');
    const { data } = Papa.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), {
      header: true,
      skipEmptyLines: true
    });
    const published = Object.fromEntries(
      data.map((row) => [row['Subcategory ID'], row['Subcategory Description']])
    );
    const bundled = Object.fromEntries(
      CSF_CATEGORIES.flatMap((c) => c.subcategories.map((s) => [s.id, s.description]))
    );
    expect(bundled).toEqual(published);
  });

  test('has one default subcategory for every category, from that category', () => {
    expect(Object.keys(DEFAULT_SELECTION).sort()).toEqual(CSF_CATEGORIES.map((c) => c.id).sort());
    Object.entries(DEFAULT_SELECTION).forEach(([categoryId, subcategoryId]) => {
      expect(isSubcategoryOf(subcategoryId, categoryId)).toBe(true);
    });
  });
});

describe('periods', () => {
  test('the quarter after Q4 is Q1 of the next year', () => {
    expect(nextPeriod({ year: 2025, quarter: 4 })).toEqual({ year: 2026, quarter: 1 });
    expect(nextPeriod({ year: 2026, quarter: 1 })).toEqual({ year: 2026, quarter: 2 });
  });

  test('the previous quarter is the closest recorded one, across years and gaps', () => {
    const quarters = [makeQuarter(2025, 2), makeQuarter(2025, 4), makeQuarter(2026, 3)];
    expect(previousQuarter(quarters, { year: 2026, quarter: 3 })).toBe(quarters[1]);
    expect(previousQuarter(quarters, { year: 2025, quarter: 2 })).toBeNull();
  });

  test('a backfilled first quarter takes its selection from the next later one', () => {
    const quarters = [makeQuarter(2026, 3), makeQuarter(2026, 2)];
    expect(selectionSource(quarters, { year: 2026, quarter: 1 })).toBe(quarters[1]);
    expect(selectionSource(quarters, { year: 2026, quarter: 4 })).toBe(quarters[0]);
  });
});

describe('averages', () => {
  test('categories that are not scored are left out, never counted as low', () => {
    const summary = summarizeQuarter(makeQuarter(2026, 1, { 'GV.OC': { score: 8 }, 'GV.RM': { score: 5 } }));
    expect(summary.overall).toEqual({ average: 6.5, scored: 2, total: 22 });
    expect(summary.functions.GV).toEqual({ average: 6.5, scored: 2, total: 6 });
    expect(summary.functions.PR).toEqual({ average: null, scored: 0, total: 5 });
  });

  test('every category weighs the same in the overall score', () => {
    // Function means are 4 and 10; averaging those would give 7.
    const summary = summarizeQuarter(
      makeQuarter(2026, 1, { 'GV.OC': { score: 4 }, 'GV.RM': { score: 4 }, 'RC.RP': { score: 10 } })
    );
    expect(summary.overall.average).toBe(6);
  });
});

describe('compareQuarters', () => {
  const q1 = makeQuarter(2026, 1, {
    'GV.OC': { score: 3 },
    'GV.RM': { score: 6 },
    'GV.RR': { score: 5 },
    'GV.PO': { score: 9 },
    'GV.OV': { score: 2 }
  });
  const q2 = makeQuarter(2026, 2, {
    'GV.OC': { score: 5, commentary: 'Obligations register approved' },
    'GV.RM': { score: 4 },
    'GV.RR': { score: 5 },
    'GV.PO': { score: 2, subcategoryId: 'GV.PO-02' }
  });

  test('gives each category its status and delta', () => {
    const result = compareQuarters([q1, q2], q1, q2);
    expect(rowOf(result, 'GV.OC')).toMatchObject({ status: CHANGE.UP, delta: 2 });
    expect(rowOf(result, 'GV.RM')).toMatchObject({ status: CHANGE.DOWN, delta: -2 });
    expect(rowOf(result, 'GV.RR')).toMatchObject({ status: CHANGE.SAME, delta: 0 });
    expect(rowOf(result, 'GV.OV')).toMatchObject({ status: CHANGE.UNSCORED, delta: null });
    expect(result.counts).toEqual({ up: 1, down: 1, same: 1, tooMuch: 0, reselected: 1, unscored: 18 });
  });

  test('a changed subcategory has no delta and stays out of both averages', () => {
    const result = compareQuarters([q1, q2], q1, q2);
    expect(rowOf(result, 'GV.PO')).toMatchObject({ status: CHANGE.RESELECTED, delta: null });
    // (3+6+5)/3 against (5+4+5)/3: the 9 and the 2 for GV.PO appear in neither.
    expect(result.overall).toEqual({
      from: 4.67, to: 4.67, status: CHANGE.SAME, delta: 0, comparable: 3, total: 22
    });
    expect(result.functions[1]).toMatchObject({ from: null, to: null, delta: null, comparable: 0 });
  });

  test('the delta equals the difference of the averages shown', () => {
    const a = makeQuarter(2026, 1, { 'GV.OC': { score: 1 }, 'GV.RM': { score: 1 }, 'GV.RR': { score: 2 } });
    const b = makeQuarter(2026, 2, { 'GV.OC': { score: 2 }, 'GV.RM': { score: 2 }, 'GV.RR': { score: 1 } });
    expect(compareQuarters([a, b], a, b).overall).toMatchObject({ from: 1.33, to: 1.67, delta: 0.34 });
  });

  test('always runs from the earlier quarter to the later one', () => {
    const result = compareQuarters([q1, q2], q2, q1);
    expect(result.from).toBe(q1);
    expect(rowOf(result, 'GV.OC').delta).toBe(2);
  });

  test('collects commentary after From up to and including To, newest first', () => {
    const a = makeQuarter(2025, 4, { 'GV.OC': { commentary: 'before' } }, 'before');
    const b = makeQuarter(2026, 1, { 'GV.OC': { commentary: 'middle' } }, 'middle');
    const c = makeQuarter(2026, 2, { 'GV.OC': { commentary: '  ' } }, 'latest');
    const d = makeQuarter(2026, 3, { 'GV.OC': { commentary: 'after' } }, 'after');
    const result = compareQuarters([a, b, c, d], a, c);
    expect(result.notes.map((n) => n.text)).toEqual(['latest', 'middle']);
    expect(rowOf(result, 'GV.OC').notes).toEqual([
      { period: 'Q1 2026', subcategoryId: 'GV.OC-03', text: 'middle' }
    ]);
  });
});

describe('Too Much Security: scores above 8', () => {
  const compareScores = (from, to) => {
    const a = makeQuarter(2026, 1, { 'GV.OC': { score: from } });
    const b = makeQuarter(2026, 2, { 'GV.OC': { score: to } });
    return compareQuarters([a, b], a, b);
  };

  test('uses the band in the published scoring reference', () => {
    const file = path.join(__dirname, '../../public/scoring_legend.csv');
    const { data } = Papa.parse(fs.readFileSync(file, 'utf8'), { header: true, skipEmptyLines: true });
    const band = data.find((row) => row.Description.startsWith('Too Much Security'));
    expect(band.Score).toBe('8.1-10.0');
    expect([7.99, 8, 8.01, 8.1, 9, 10].map((score) => isTooMuch(score))).toEqual([false, false, true, true, true, true]);
    expect(isTooMuch(null)).toBe(false);
  });

  test.each([
    [7, 8, CHANGE.UP, 1],
    [8, 7, CHANGE.DOWN, -1],
    [8, 9, CHANGE.TOO_MUCH, 1],
    [2, 10, CHANGE.TOO_MUCH, 8],
    [9, 10, CHANGE.TOO_MUCH, 1],
    [10, 9, CHANGE.TOO_MUCH, -1],
    [9, 8, CHANGE.TOO_MUCH, -1],
    [10, 3, CHANGE.TOO_MUCH, -7],
    [9, 9, CHANGE.SAME, 0]
  ])('%i to %i is %s with delta %i', (from, to, status, delta) => {
    const result = compareScores(from, to);
    expect(rowOf(result, 'GV.OC')).toMatchObject({ status, delta });
    expect(result.counts[status]).toBe(1);
    // One scored category, so its function and the overall average move the same way.
    expect(result.functions[0]).toMatchObject({ from, to, status, delta });
    expect(result.overall).toMatchObject({ from, to, status, delta });
  });

  test('averages stay plain arithmetic, and one above 8 takes the band', () => {
    const a = makeQuarter(2026, 1, { 'GV.OC': { score: 7 }, 'GV.RM': { score: 8 } });
    const b = makeQuarter(2026, 2, { 'GV.OC': { score: 10 }, 'GV.RM': { score: 7 } });
    expect(compareQuarters([a, b], a, b).overall).toMatchObject({
      from: 7.5, to: 8.5, status: CHANGE.TOO_MUCH, delta: 1
    });
  });
});

test('buildTrend orders quarters and flags gaps and selection changes', () => {
  const trend = buildTrend([
    makeQuarter(2026, 3, { 'PR.DS': { subcategoryId: 'PR.DS-11' } }),
    makeQuarter(2026, 1),
    makeQuarter(2025, 4)
  ]);
  expect(trend.map((c) => c.label)).toEqual(['Q4 2025', 'Q1 2026', 'Q3 2026']);
  expect(trend.map((c) => c.gapBefore)).toEqual([false, false, true]);
  expect(trend.map((c) => c.reselected)).toEqual([[], [], ['PR.DS']]);
});

describe('normalizeQuarterlyProfiles', () => {
  const valid = {
    id: 'p1',
    company: 'Alma Security',
    createdDate: 'x',
    lastModified: 'y',
    quarters: [makeQuarter(2026, 1, { 'GV.OC': { score: 4, commentary: 'note' } })],
    links: [{ id: 'l1', subcategoryId: 'GV.OC-03', type: 'control', title: 'Register', url: 'https://grc.example.com/1', note: '' }]
  };

  test('leaves a well-formed record unchanged', () => {
    expect(normalizeQuarterlyProfiles([valid])).toEqual([valid]);
  });

  test.each([0, 11, 2.5, '7', undefined, NaN])('turns the invalid score %p into not scored', (score) => {
    const quarter = makeQuarter(2026, 1, { 'GV.OC': { score } });
    const [profile] = normalizeQuarterlyProfiles([{ ...valid, quarters: [quarter] }]);
    expect(profile.quarters[0].entries['GV.OC'].score).toBeNull();
  });

  test('does not move a score onto the default when its subcategory is unusable', () => {
    const quarter = makeQuarter(2026, 1, {
      'GV.OC': { subcategoryId: 'PR.DS-01', score: 9, commentary: 'kept' }
    });
    const [profile] = normalizeQuarterlyProfiles([{ ...valid, quarters: [quarter] }]);
    expect(profile.quarters[0].entries['GV.OC']).toEqual({
      subcategoryId: 'GV.OC-03',
      score: null,
      commentary: 'kept'
    });
  });

  test('fills missing categories and drops junk, unknown categories and duplicates', () => {
    const result = normalizeQuarterlyProfiles([
      null,
      'junk',
      { company: 'No id', quarters: valid.quarters },
      { id: 'empty', company: 'No quarters', quarters: [{ year: 2026, quarter: 5 }] },
      { ...valid, quarters: [{ year: 2026, quarter: 2, entries: { 'XX.YY': {} } }, valid.quarters[0], valid.quarters[0]] },
      valid
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].quarters.map((q) => q.quarter)).toEqual([1, 2]);
    expect(Object.keys(result[0].quarters[1].entries)).toEqual(CSF_CATEGORIES.map((c) => c.id));
  });
});
