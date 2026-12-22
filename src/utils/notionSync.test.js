import {
  autoMapProperties,
  buildSyncPlan,
  parsePeople,
  parseSubcategoryId
} from './notionSync';

const DB = 'db-1';
const MAPPING = { subcategoryId: 'ID', owner: 'Owner', tests: 'Tests', inScope: 'In Scope?', status: 'Status' };

const requirement = (subcategoryId, example, inScope = true) => ({
  id: `${subcategoryId} Ex${example}`,
  frameworkId: 'nist-csf-2.0',
  subcategoryId,
  subcategoryDescription: `${subcategoryId} description`,
  inScope
});
const REQUIREMENTS = [requirement('GV.OC-01', 1), requirement('GV.OC-01', 2), requirement('DE.AE-02', 1)];
const USERS = [{ id: 1, name: 'Nadia.Khan', email: 'nadia@example.com' }];

const row = (id, values, pageId = `page-${id}`) => ({
  id: pageId,
  url: `https://app.notion.com/p/${pageId}`,
  values: { ID: id, ...values }
});
const control = (overrides) => ({
  controlId: 'GV.OC-01',
  ownerId: null,
  stakeholderIds: [],
  linkedRequirementIds: ['GV.OC-01 Ex1', 'GV.OC-01 Ex2'],
  status: 'Not Implemented',
  tests: '',
  ...overrides
});
const plan = (overrides) => buildSyncPlan({
  rows: [],
  truncated: false,
  databaseId: DB,
  mapping: MAPPING,
  controls: [],
  requirements: REQUIREMENTS,
  users: USERS,
  ...overrides
});

describe('autoMapProperties', () => {
  // Property names and types from GET_THE_NOTION_TEMPLATE/subcategories.csv.
  const template = [
    ['ID', 'title'], ['Category', 'relation'], ['Function', 'relation'], ['Description', 'rich_text'],
    ['In Scope?', 'select'], ['Owner', 'rich_text'], ['Stakeholders', 'rich_text'],
    ['NIST 800-53 Control Ref', 'rich_text'], ['Test Procedures', 'rich_text'], ['Score', 'number']
  ].map(([name, type]) => ({ id: `id-${name}`, name, type }));

  test('maps the repository template', () => {
    expect(autoMapProperties(template)).toEqual({
      subcategoryId: 'id-ID',
      owner: 'id-Owner',
      stakeholders: 'id-Stakeholders',
      tests: 'id-Test Procedures',
      frameworks: 'id-NIST 800-53 Control Ref',
      inScope: 'id-In Scope?'
    });
  });

  test('falls back to the title for the ID and skips types with no text', () => {
    expect(autoMapProperties([
      { id: 'a', name: 'Outcome', type: 'title' },
      { id: 'b', name: 'Owner', type: 'relation' }
    ])).toEqual({ subcategoryId: 'a' });
  });
});

describe('parseSubcategoryId', () => {
  const known = new Set(['GV.OC-01', 'DE.AE-02']);

  test.each([
    ['GV.OC-01', 'GV.OC-01'],
    ['gv.oc-1: mission is understood', 'GV.OC-01'],
    ['GV.OC-01 (see GV.OC-01)', 'GV.OC-01']
  ])('%s matches', (text, id) => {
    expect(parseSubcategoryId(text, known)).toEqual({ id });
  });

  test.each([
    ['', /No CSF subcategory ID/],
    ['Meeting notes', /No CSF subcategory ID/],
    ['ID.BE-01', /not a CSF 2.0 subcategory/],
    ['GV.OC-01, DE.AE-02', /more than one/],
    ['DE.AE-02 Ex1', /implementation example/]
  ])('"%s" is reported', (text, reason) => {
    expect(parseSubcategoryId(text, known).reason).toMatch(reason);
  });
});

test('parsePeople reads the template, Notion people and plain names', () => {
  expect(parsePeople('nadia.khan <nadia@example.com>; Sam Lee')).toEqual([
    { name: 'nadia.khan', email: 'nadia@example.com' },
    { name: 'Sam Lee', email: '' }
  ]);
  expect(parsePeople('Ann, Bob')).toHaveLength(2);
  expect(parsePeople('Khan, Nadia <nadia@example.com>, Bo <bo@example.com>')).toEqual([
    { name: 'Khan, Nadia', email: 'nadia@example.com' },
    { name: 'Bo', email: 'bo@example.com' }
  ]);
  expect(parsePeople('')).toEqual([]);
});

describe('buildSyncPlan matching', () => {
  test('a subcategory without a control becomes a new control covering its requirements', () => {
    const { items } = plan({ rows: [row('GV.OC-01', { Tests: 'Interview the CEO' })] });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      isNew: true,
      controlId: 'GV.OC-01',
      requirementIds: ['GV.OC-01 Ex1', 'GV.OC-01 Ex2']
    });
    expect(items[0].changes).toMatchObject([{ field: 'tests', kind: 'add', after: 'Interview the CEO' }]);
  });

  test('uses the one control that already covers the whole subcategory, but never demo data', () => {
    const rows = [row('GV.OC-01')];
    expect(plan({ rows, controls: [control({ controlId: 'CTL-001' })] }).items[0])
      .toMatchObject({ isNew: false, controlId: 'CTL-001' });
    expect(plan({ rows, controls: [control({ controlId: 'CTL-001', seedSource: 'demo' })] }).items[0].isNew).toBe(true);
    expect(plan({ rows, controls: [control({ controlId: 'CTL-001', linkedRequirementIds: ['GV.OC-01 Ex1'] })] }).items[0].isNew)
      .toBe(true);
  });

  test('reports duplicate and unknown rows instead of importing them', () => {
    const { items, unmatched } = plan({
      rows: [row('GV.OC-01', {}, 'p1'), row('GV.OC-01', {}, 'p2'), row('Notes', {}, 'p3')]
    });
    expect(items).toEqual([]);
    expect(unmatched.map((u) => [u.pageId, u.reason])).toEqual([
      ['p1', expect.stringMatching(/2 rows/)],
      ['p2', expect.stringMatching(/2 rows/)],
      ['p3', 'No CSF subcategory ID']
    ]);
  });

  test('reports controls whose page is gone or now names another subcategory', () => {
    const linked = (pageId) => control({ notionSync: { pageId, databaseId: DB, subcategoryId: 'GV.OC-01', fields: {} } });
    expect(plan({ controls: [linked('deleted')] }).missing).toMatchObject([{ reason: expect.stringMatching(/no longer/) }]);
    expect(plan({ controls: [linked('p1')], rows: [row('DE.AE-02', {}, 'p1')] }).missing)
      .toMatchObject([{ reason: expect.stringMatching(/DE\.AE-02/) }]);
    expect(plan({ controls: [linked('deleted')], truncated: true }).missing).toEqual([]);
  });
});

describe('buildSyncPlan values without a previous sync', () => {
  const change = (values, controlOverrides, extra = {}) =>
    plan({ rows: [row('GV.OC-01', values)], controls: [control(controlOverrides)], ...extra }).items[0];

  test('a different app value is a conflict, and an empty Notion value never clears it', () => {
    expect(change({ Tests: 'Notion' }, { tests: 'App' }).changes).toMatchObject([{ kind: 'conflict', before: 'App', after: 'Notion' }]);
    expect(change({ Tests: '' }, { tests: 'App' }).changes).toEqual([]);
  });

  test('unreadable values are skipped', () => {
    expect(change({ Tests: null }, { tests: 'App' }).changes).toEqual([]);
  });

  test('people are compared by email, not by how the name is written', () => {
    expect(change({ Owner: 'Nadia Khan <NADIA@example.com>' }, { ownerId: 1 }).changes).toEqual([]);
  });

  test('extra owners and unknown statuses are called out', () => {
    const item = change({ Owner: 'nadia@example.com; Sam', Status: 'Someday' }, {});
    expect(item.changes.map((c) => c.field)).toEqual(['owner']);
    expect(item.warnings).toEqual([expect.stringMatching(/Someday/), expect.stringMatching(/2 owners/)]);
  });

  test('scope covers the whole subcategory and a blank is not a No', () => {
    expect(change({ 'In Scope?': 'No' }, {}).changes).toMatchObject([{ field: 'inScope', kind: 'add', before: 'Yes', after: 'No' }]);
    expect(change({ 'In Scope?': '' }, {}).changes).toEqual([]);
    const partly = [requirement('GV.OC-01', 1, false), requirement('GV.OC-01', 2)];
    expect(change({ 'In Scope?': 'Yes' }, {}, { requirements: partly }).changes)
      .toMatchObject([{ kind: 'conflict', before: 'Some requirements' }]);
  });
});
