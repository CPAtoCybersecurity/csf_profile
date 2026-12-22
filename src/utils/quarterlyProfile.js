/**
 * Quarterly CSF profile — pure logic (no store, no React).
 *
 * A quarterly profile tracks one company. Each quarter covers all 22 CSF 2.0
 * categories, with exactly one selected subcategory per category scored on a
 * whole-number 1-10 maturity scale.
 *
 * Three rules keep the quarter-over-quarter numbers honest:
 *  - `score: null` means "not scored yet". It is never read as a low score and
 *    never enters an average.
 *  - A score is only comparable with a score for the SAME subcategory. When the
 *    selection changed between two quarters there is no delta for that
 *    category, and comparison averages leave it out on both sides.
 *  - A change that starts or ends above 8 is neither an improvement nor a
 *    decline. It has its own status and keeps its real delta.
 */
import CSF_CORE from '../data/csfCore.json';

export const MIN_SCORE = 1;
export const MAX_SCORE = 10;

/**
 * The scoring reference calls 8.1 to 10 "Too Much Security": the work is done,
 * but at excessive cost. Higher is therefore not always better, and a score or
 * average above this line is flagged instead of celebrated.
 */
export const TOO_MUCH_ABOVE = 8;
export const isTooMuch = (score) => typeof score === 'number' && score > TOO_MUCH_ABOVE;

export const QUARTERS = [1, 2, 3, 4];
export const MIN_YEAR = 1970;
export const MAX_YEAR = 2100;

export const CSF_FUNCTIONS = CSF_CORE;
export const CSF_CATEGORIES = CSF_CORE.flatMap((fn) =>
  fn.categories.map((category) => ({ ...category, functionId: fn.id }))
);

const CATEGORY_BY_ID = new Map(CSF_CATEGORIES.map((c) => [c.id, c]));
const SUBCATEGORY_BY_ID = new Map(
  CSF_CATEGORIES.flatMap((c) => c.subcategories.map((s) => [s.id, s]))
);

/**
 * The starting selection: for each category, the subcategory closest to the
 * category's core intent that can be evidenced every quarter, through routine
 * operation, a review, or an exercise, without waiting for a real incident.
 */
export const DEFAULT_SELECTION = Object.freeze({
  'GV.OC': 'GV.OC-03', // legal, regulatory and contractual obligations
  'GV.RM': 'GV.RM-02', // risk appetite and tolerance
  'GV.RR': 'GV.RR-02', // roles and responsibilities
  'GV.PO': 'GV.PO-01', // policy established and enforced
  'GV.OV': 'GV.OV-03', // performance evaluated and reviewed
  'GV.SC': 'GV.SC-07', // supplier risk through the relationship
  'ID.AM': 'ID.AM-02', // software, service and system inventory
  'ID.RA': 'ID.RA-05', // inherent risk drives prioritization
  'ID.IM': 'ID.IM-01', // improvements from evaluations
  'PR.AA': 'PR.AA-05', // access permissions and least privilege
  'PR.AT': 'PR.AT-01', // workforce awareness and training
  'PR.DS': 'PR.DS-01', // data at rest
  'PR.PS': 'PR.PS-02', // software maintained and patched
  'PR.IR': 'PR.IR-01', // networks protected from unauthorized access
  'DE.CM': 'DE.CM-09', // endpoints, software and runtimes monitored
  'DE.AE': 'DE.AE-02', // adverse events analyzed
  'RS.MA': 'RS.MA-01', // response plan executed
  'RS.AN': 'RS.AN-03', // incident root cause
  'RS.CO': 'RS.CO-02', // stakeholders notified
  'RS.MI': 'RS.MI-01', // incidents contained
  'RC.RP': 'RC.RP-03', // backups verified before restoration
  'RC.CO': 'RC.CO-03' // recovery progress communicated
});

// --- lookups -----------------------------------------------------------------

export const getSubcategory = (subcategoryId) => SUBCATEGORY_BY_ID.get(subcategoryId) || null;

export const isSubcategoryOf = (subcategoryId, categoryId) =>
  Boolean(CATEGORY_BY_ID.get(categoryId)?.subcategories.some((s) => s.id === subcategoryId));

// --- periods -----------------------------------------------------------------

export const isValidPeriod = ({ year, quarter } = {}) =>
  Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR && QUARTERS.includes(quarter);

export const periodKey = ({ year, quarter }) => `${year}-Q${quarter}`;
export const periodLabel = ({ year, quarter }) => `Q${quarter} ${year}`;
const periodIndex = ({ year, quarter }) => year * 4 + (quarter - 1);
const periodFromIndex = (index) => ({ year: Math.floor(index / 4), quarter: (index % 4) + 1 });

export const comparePeriods = (a, b) => periodIndex(a) - periodIndex(b);
export const nextPeriod = (period) => periodFromIndex(periodIndex(period) + 1);
export const currentPeriod = (date = new Date()) => ({
  year: date.getFullYear(),
  quarter: Math.floor(date.getMonth() / 3) + 1
});

export const findQuarter = (profile, key) =>
  profile?.quarters.find((q) => periodKey(q) === key) || null;

/** The closest recorded quarter before `period`, or null. */
export const previousQuarter = (quarters, period) =>
  quarters.reduce(
    (best, q) =>
      comparePeriods(q, period) < 0 && (!best || comparePeriods(q, best) > 0) ? q : best,
    null
  );

// --- entries -----------------------------------------------------------------

export const isValidScore = (score) =>
  Number.isInteger(score) && score >= MIN_SCORE && score <= MAX_SCORE;

export const createEntry = (subcategoryId) => ({ subcategoryId, score: null, commentary: '' });

/**
 * Entries for a new quarter. The subcategory selection carries forward from
 * `source`; scores and commentary do not, because each quarter has to be
 * assessed on its own evidence.
 */
export const createEntries = (source = null) =>
  Object.fromEntries(
    CSF_CATEGORIES.map(({ id }) => [
      id,
      createEntry(source?.entries?.[id]?.subcategoryId || DEFAULT_SELECTION[id])
    ])
  );

/** Selection source for a new quarter: the latest earlier one, else the next later one. */
export const selectionSource = (quarters, period) =>
  previousQuarter(quarters, period) ||
  [...quarters].sort(comparePeriods).find((q) => comparePeriods(q, period) > 0) ||
  null;

// --- averages ----------------------------------------------------------------

export const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

const average = (scores) =>
  scores.length ? round2(scores.reduce((sum, s) => sum + s, 0) / scores.length) : null;

/** Mean of the scored categories, with how many of them were scored. */
const summarize = (quarter, categories) => {
  const scores = categories
    .map((c) => quarter.entries[c.id]?.score)
    .filter((score) => isValidScore(score));
  return { average: average(scores), scored: scores.length, total: categories.length };
};

/**
 * Averages for one quarter. Every category carries equal weight, so the overall
 * score is the mean of the scored categories, not a mean of function means.
 */
export const summarizeQuarter = (quarter) => ({
  overall: summarize(quarter, CSF_CATEGORIES),
  functions: Object.fromEntries(CSF_FUNCTIONS.map((fn) => [fn.id, summarize(quarter, fn.categories)]))
});

// --- comparison --------------------------------------------------------------

export const CHANGE = Object.freeze({
  UP: 'up',
  DOWN: 'down',
  SAME: 'same',
  TOO_MUCH: 'tooMuch',
  UNSCORED: 'unscored',
  RESELECTED: 'reselected'
});

/** Status and delta between two scores, or two averages, that can be compared. */
const compareScores = (from, to) => {
  const delta = round2(to - from);
  if (delta === 0) return { status: CHANGE.SAME, delta };
  if (isTooMuch(from) || isTooMuch(to)) return { status: CHANGE.TOO_MUCH, delta };
  return { status: delta > 0 ? CHANGE.UP : CHANGE.DOWN, delta };
};

export const compareEntries = (from, to) => {
  if (from.subcategoryId !== to.subcategoryId) return { status: CHANGE.RESELECTED, delta: null };
  if (from.score === null || to.score === null) return { status: CHANGE.UNSCORED, delta: null };
  return compareScores(from.score, to.score);
};

/** Like-for-like roll-up: both averages use only the comparable rows. */
const rollUp = (rows) => {
  const comparable = rows.filter((row) => row.delta !== null);
  const from = average(comparable.map((row) => row.from.score));
  const to = average(comparable.map((row) => row.to.score));
  return {
    from,
    to,
    // Difference of the displayed averages, so the row always adds up on screen.
    ...(comparable.length ? compareScores(from, to) : { status: CHANGE.UNSCORED, delta: null }),
    comparable: comparable.length,
    total: rows.length
  };
};

/**
 * Compare two quarters of one profile. The arguments may come in either order;
 * the result always runs from the earlier quarter to the later one.
 *
 * `notes` holds the commentary written after `from`, up to and including `to`.
 * Comparing Q1 with Q4 therefore also shows what was recorded in Q2 and Q3.
 */
export const compareQuarters = (quarters, a, b) => {
  const [from, to] = [a, b].sort(comparePeriods);
  const between = quarters
    .filter((q) => comparePeriods(q, from) > 0 && comparePeriods(q, to) <= 0)
    .sort((x, y) => comparePeriods(y, x));

  const functions = CSF_FUNCTIONS.map((fn) => {
    const rows = fn.categories.map((category) => {
      const fromEntry = from.entries[category.id];
      const toEntry = to.entries[category.id];
      return {
        category,
        from: fromEntry,
        to: toEntry,
        ...compareEntries(fromEntry, toEntry),
        notes: between
          .map((q) => ({
            period: periodLabel(q),
            subcategoryId: q.entries[category.id].subcategoryId,
            text: q.entries[category.id].commentary.trim()
          }))
          .filter((note) => note.text)
      };
    });
    return { id: fn.id, name: fn.name, rows, ...rollUp(rows) };
  });

  const rows = functions.flatMap((fn) => fn.rows);
  const counts = Object.fromEntries(
    Object.values(CHANGE).map((status) => [status, rows.filter((r) => r.status === status).length])
  );

  return {
    from,
    to,
    functions,
    overall: rollUp(rows),
    counts,
    notes: between
      .map((q) => ({ period: periodLabel(q), text: q.commentary.trim() }))
      .filter((note) => note.text)
  };
};

// --- trend -------------------------------------------------------------------

/**
 * One column per recorded quarter, oldest first. `gapBefore` marks a column
 * whose previous calendar quarter was not assessed; `reselected` lists the
 * categories whose subcategory differs from the previous recorded quarter.
 */
export const buildTrend = (quarters) => {
  const ordered = [...quarters].sort(comparePeriods);
  return ordered.map((quarter, i) => {
    const previous = ordered[i - 1] || null;
    return {
      key: periodKey(quarter),
      label: periodLabel(quarter),
      quarter,
      summary: summarizeQuarter(quarter),
      gapBefore: Boolean(previous) && comparePeriods(quarter, previous) > 1,
      reselected: previous
        ? CSF_CATEGORIES.filter(
            ({ id }) => previous.entries[id].subcategoryId !== quarter.entries[id].subcategoryId
          ).map(({ id }) => id)
        : []
    };
  });
};

// --- normalization (restore lane) --------------------------------------------

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const asString = (value) => (typeof value === 'string' ? value : '');

const normalizeEntry = (raw, categoryId) => {
  // A score belongs to its subcategory. If the selection is unusable, falling
  // back to the default must not hand that default someone else's score.
  if (!isObject(raw) || !isSubcategoryOf(raw.subcategoryId, categoryId)) {
    return { ...createEntry(DEFAULT_SELECTION[categoryId]), commentary: asString(raw?.commentary) };
  }
  return {
    subcategoryId: raw.subcategoryId,
    score: isValidScore(raw.score) ? raw.score : null,
    commentary: asString(raw.commentary)
  };
};

const normalizeQuarter = (raw) => {
  if (!isObject(raw) || !isValidPeriod(raw)) return null;
  const entries = isObject(raw.entries) ? raw.entries : {};
  return {
    year: raw.year,
    quarter: raw.quarter,
    commentary: asString(raw.commentary),
    entries: Object.fromEntries(CSF_CATEGORIES.map(({ id }) => [id, normalizeEntry(entries[id], id)])),
    createdDate: asString(raw.createdDate),
    lastModified: asString(raw.lastModified)
  };
};

/**
 * Shape repair for the restore path, whose bulk setter bypasses every store
 * action. Junk records and duplicate ids or quarters are dropped, every quarter
 * comes out with exactly the 22 categories, and invalid scores become "not
 * scored". Idempotent.
 */
export const normalizeQuarterlyProfiles = (profiles) => {
  if (!Array.isArray(profiles)) return [];
  const seenIds = new Set();
  return profiles.flatMap((raw) => {
    if (!isObject(raw) || typeof raw.id !== 'string' || !raw.id || seenIds.has(raw.id)) return [];
    const quarters = new Map();
    (Array.isArray(raw.quarters) ? raw.quarters : []).forEach((q) => {
      const quarter = normalizeQuarter(q);
      if (quarter && !quarters.has(periodKey(quarter))) quarters.set(periodKey(quarter), quarter);
    });
    if (quarters.size === 0) return [];
    seenIds.add(raw.id);
    return [
      {
        id: raw.id,
        company: asString(raw.company).trim() || 'Unnamed company',
        quarters: [...quarters.values()].sort(comparePeriods),
        createdDate: asString(raw.createdDate),
        lastModified: asString(raw.lastModified)
      }
    ];
  });
};
