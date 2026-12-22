/**
 * Imported frameworks across page loads. Each "reload" loads the stores again
 * from localStorage, then loads the shipped catalog the way App.js does.
 */
const CATALOG_V1 = [
  'Requirement ID,Framework,Subcategory ID,Implementation Example',
  'GV.OC-01 Ex1,NIST CSF 2.0,GV.OC-01,Old wording',
  'GV.OC-02 Ex1,NIST CSF 2.0,GV.OC-02,Retired example'
].join('\n');
const CATALOG_V2 = [
  'Requirement ID,Framework,Subcategory ID,Implementation Example',
  'GV.OC-01 Ex1,NIST CSF 2.0,GV.OC-01,New wording',
  'GV.OC-03 Ex1,NIST CSF 2.0,GV.OC-03,Added example'
].join('\n');
const csvFor = (...rows) => ['FRAMEWORK,SUBCATEGORY ID,ID', ...rows].join('\n');
const ACME = csvFor('acme-policy-1,AC-1,AC-1.a', 'acme-policy-1,AC-2,AC-2.a');
const SOC2 = csvFor('soc2-2017,CC1,CC1.1');

let catalog;
let requirements;
let frameworks;

const openPage = () => {
  jest.resetModules();
  requirements = require('./requirementsStore').default;
  frameworks = require('./frameworksStore').default;
};
const reload = async () => {
  openPage();
  await requirements.getState().loadInitialData();
};
const importCsv = (csv, id) => requirements.getState().importRequirementsCSV(csv, id);
const idsOf = (frameworkId) =>
  requirements.getState().requirements.filter((r) => r.frameworkId === frameworkId).map((r) => r.id);
const byId = (id) => requirements.getState().requirements.find((r) => r.id === id);
const frameworkIds = () => frameworks.getState().frameworks.map((f) => f.id);

beforeEach(async () => {
  localStorage.clear();
  catalog = CATALOG_V1;
  global.fetch = jest.fn(async () => ({ text: async () => catalog }));
  await reload();
});

afterEach(() => jest.restoreAllMocks());

test('several imported frameworks survive repeated reloads next to the catalog', async () => {
  await importCsv(ACME, 'acme-policy-1');
  await importCsv(SOC2, 'soc2-2017');

  await reload();
  await reload();

  expect(idsOf('acme-policy-1')).toEqual(['AC-1.a', 'AC-2.a']);
  expect(idsOf('soc2-2017')).toEqual(['CC1.1']);
  expect(idsOf('nist-csf-2.0')).toEqual(['GV.OC-01 Ex1', 'GV.OC-02 Ex1']);
});

test('scope edits survive in both the catalog and an imported framework', async () => {
  await importCsv(ACME, 'acme-policy-1');
  requirements.getState().updateRequirement('AC-2.a', { inScope: true });
  requirements.getState().updateRequirement('GV.OC-02 Ex1', { inScope: false });

  await reload();

  expect(byId('AC-1.a').inScope).toBe(false);
  expect(byId('AC-2.a').inScope).toBe(true);
  expect(byId('GV.OC-01 Ex1').inScope).toBe(true);
  expect(byId('GV.OC-02 Ex1').inScope).toBe(false);
});

test('catalog updates still arrive and imported rows are left alone', async () => {
  await importCsv(ACME, 'acme-policy-1');
  requirements.getState().updateRequirement('GV.OC-01 Ex1', { inScope: false });
  catalog = CATALOG_V2;

  await reload();

  expect(idsOf('nist-csf-2.0')).toEqual(['GV.OC-01 Ex1', 'GV.OC-03 Ex1']);
  expect(byId('GV.OC-01 Ex1')).toMatchObject({ implementationExample: 'New wording', inScope: false });
  expect(idsOf('acme-policy-1')).toEqual(['AC-1.a', 'AC-2.a']);
});

test('an imported row that reuses a catalog id does not change catalog scope', async () => {
  await importCsv(csvFor('acme-policy-1,GV.OC-01,GV.OC-01 Ex1'), 'acme-policy-1');

  await reload();

  const scopes = requirements.getState().requirements
    .filter((r) => r.id === 'GV.OC-01 Ex1')
    .map((r) => [r.frameworkId, r.inScope]);
  expect(scopes).toEqual([['nist-csf-2.0', true], ['acme-policy-1', false]]);
});

describe('a server catalog that also lists another framework', () => {
  beforeEach(() => {
    catalog = `${CATALOG_V1}\nEX-1.a,extra-fw,EX-1,From the server\nEX-2.a,extra-fw,EX-2,From the server`;
  });

  test('its rows are loaded once, however often the page loads', async () => {
    await reload();
    await reload();
    await reload();

    expect(idsOf('extra-fw')).toEqual(['EX-1.a', 'EX-2.a']);
    expect(idsOf('nist-csf-2.0')).toEqual(['GV.OC-01 Ex1', 'GV.OC-02 Ex1']);
  });

  test('its rows start in scope and keep the scope the user set', async () => {
    await reload();
    expect(byId('EX-1.a').inScope).toBe(true);

    requirements.getState().updateRequirement('EX-1.a', { inScope: false });
    await reload();
    await reload();

    expect([byId('EX-1.a').inScope, byId('EX-2.a').inScope]).toEqual([false, true]);
  });

  test('an imported framework that reuses one of its ids is kept, with its own scope', async () => {
    await reload();
    await importCsv(csvFor('acme-policy-1,EX-1,EX-1.a'), 'acme-policy-1');
    await reload();
    await reload();

    const scopes = requirements.getState().requirements
      .filter((r) => r.id === 'EX-1.a')
      .map((r) => [r.frameworkId, r.inScope]);
    expect(scopes).toEqual([['extra-fw', true], ['acme-policy-1', false]]);
  });
});

test('an import that finishes while the catalog is loading is kept', async () => {
  let respond;
  global.fetch = jest.fn(() => new Promise((resolve) => { respond = resolve; }));
  openPage();
  const loading = requirements.getState().loadInitialData();
  await importCsv(ACME, 'acme-policy-1');
  respond({ text: async () => CATALOG_V1 });
  await loading;

  expect(idsOf('acme-policy-1')).toEqual(['AC-1.a', 'AC-2.a']);
});

test('a deleted framework does not come back, and the others stay', async () => {
  await importCsv(ACME, 'acme-policy-1');
  await importCsv(SOC2, 'soc2-2017');
  await reload();

  frameworks.getState().deleteFramework('acme-policy-1');
  requirements.getState().deleteRequirementsByFramework('acme-policy-1');
  await reload();

  expect(idsOf('acme-policy-1')).toEqual([]);
  expect(frameworkIds()).toEqual(['nist-csf-2.0', 'soc2-2017']);
  expect(idsOf('soc2-2017')).toEqual(['CC1.1']);
});

test('frameworks restored from a backup survive a reload', async () => {
  await importCsv(ACME, 'acme-policy-1');
  requirements.getState().updateRequirement('AC-1.a', { inScope: true });
  const files = [];
  window.URL.createObjectURL = (blob) => { files.push(blob); return 'blob:test'; };
  window.URL.revokeObjectURL = () => {};
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  require('../utils/backup').backUpDatabase();
  const backup = JSON.parse(await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(files[0]);
  }));

  localStorage.clear();
  await reload();
  expect(idsOf('acme-policy-1')).toEqual([]);

  const { DATABASE_STORES } = require('../utils/backup');
  require('../utils/dataImport').importCompleteDatabase(backup, DATABASE_STORES);
  await reload();

  expect(idsOf('acme-policy-1')).toEqual(['AC-1.a', 'AC-2.a']);
  expect(byId('AC-1.a').inScope).toBe(true);
  expect(frameworkIds()).toContain('acme-policy-1');
});

describe('a browser with data saved by an earlier version', () => {
  const save = (key, state, version = 0) => localStorage.setItem(key, JSON.stringify({ state, version }));

  test('rows not yet wiped are kept, and legacy catalog rows are replaced rather than duplicated', async () => {
    save('csf-requirements-storage', { requirements: [
      { id: 'GV.OC-01 Ex1', frameworkId: 'NIST CSF 2.0', inScope: false },
      { id: 'GV.OC-02 Ex1', inScope: false },
      { id: 'AC-1.a', frameworkId: 'acme-policy-1', inScope: true }
    ] });

    await reload();

    expect(requirements.getState().requirements.map((r) => [r.frameworkId, r.id, r.inScope])).toEqual([
      ['nist-csf-2.0', 'GV.OC-01 Ex1', false],
      ['nist-csf-2.0', 'GV.OC-02 Ex1', false],
      ['acme-policy-1', 'AC-1.a', true]
    ]);
    expect(frameworkIds()).toEqual(['nist-csf-2.0', 'acme-policy-1']);
  });

  test('a framework whose rows were already wiped keeps its entry and accepts the CSV again', async () => {
    frameworks.getState().addFramework({ id: 'acme-policy-1', name: 'Acme policy', shortName: 'ACME' });
    await reload();
    expect(idsOf('acme-policy-1')).toEqual([]);

    await importCsv(ACME, 'acme-policy-1');
    await reload();

    expect(idsOf('acme-policy-1')).toEqual(['AC-1.a', 'AC-2.a']);
    expect(frameworks.getState().getFramework('acme-policy-1').name).toBe('Acme policy');
  });
});

describe('importing', () => {
  test('a file with several frameworks does not duplicate rows', async () => {
    const both = csvFor('acme-policy-1,AC-1,AC-1.a', 'soc2-2017,CC1,CC1.1', 'nist-csf-2.0,GV.OC-01,GV.OC-01 Ex1');
    await importCsv(both, 'acme-policy-1');
    await importCsv(both, 'soc2-2017');

    expect(idsOf('acme-policy-1')).toEqual(['AC-1.a']);
    expect(idsOf('soc2-2017')).toEqual(['CC1.1']);
    expect(idsOf('nist-csf-2.0').sort()).toEqual(['GV.OC-01 Ex1', 'GV.OC-02 Ex1']);
  });

  test('a framework without an entry gets one, so Settings can delete it', async () => {
    await importCsv('SUBCATEGORY ID,ID\nCC1,CC1.1', 'soc2-2017');

    expect(frameworks.getState().getFramework('soc2-2017')).toMatchObject({ name: 'Soc2 2017', shortName: 'SOC2' });
    expect(frameworkIds()).toHaveLength(2);
  });
});
