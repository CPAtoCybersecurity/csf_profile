/**
 * The catalog file loads on every visit. Whatever the server sends instead of
 * it must leave saved requirements alone, and the next good load must recover.
 */
import fs from 'fs';
import path from 'path';
import { catalogCsv, isFiller } from '../testUtils/catalogCsv';
import useRequirementsStore from './requirementsStore';

const SHIPPED = fs.readFileSync(path.join(process.cwd(), 'public', 'Confluence-Requirements.csv'), 'utf8');
const GOOD = catalogCsv({ 'GV.OC-01 Ex1': 'Old wording', 'GV.OC-02 Ex1': 'Second' });
const UPDATED = catalogCsv({ 'GV.OC-01 Ex1': 'New wording', 'GV.OC-02 Ex1': 'Second' });
const HTML = '<!doctype html>\n<html>\n<body>\n<h1>Service unavailable</h1>\n</body>\n</html>';
const ONE_LINE_HTML = '<!doctype html><html><body><div id="root"></div></body></html>';

const answer = (body, status = 200) => async () => ({ ok: status < 400, status, text: async () => body });
const lines = (text, count) => text.split('\n').slice(0, count).join('\n');

const BAD_ANSWERS = [
  ['a 503 error page', answer(HTML, 503)],
  ['a 404 that still carries the catalog', answer(GOOD, 404)],
  ['an HTML page with status 200', answer(HTML)],
  ['a one-line HTML page with status 200', answer(ONE_LINE_HTML)],
  ['JSON', answer('{"error":"unavailable"}')],
  ['an empty file', answer('')],
  ['only the header row', answer(lines(GOOD, 1))],
  ['a file cut off between rows', answer(lines(GOOD, 40))],
  ['a file cut off inside a quoted field', answer(SHIPPED.slice(0, 100000))],
  ['a file cut off inside its last row', answer(SHIPPED.slice(0, -3))],
  ['a network failure', async () => { throw new TypeError('Failed to fetch'); }],
  ['a connection lost while downloading', async () => ({
    ok: true, status: 200, text: async () => { throw new TypeError('network error'); }
  })]
];

const store = () => useRequirementsStore.getState();
const load = async (respond) => {
  global.fetch = jest.fn(respond);
  return store().loadInitialData().then(() => 'loaded', () => 'failed');
};
const saved = () => JSON.parse(localStorage.getItem('csf-requirements-storage')).state.requirements;
const byId = (id) => store().requirements.find((r) => r.id === id);

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  localStorage.clear();
  useRequirementsStore.setState({ requirements: [], loading: false, error: null });
});

afterEach(() => jest.restoreAllMocks());

test('the shipped catalog is accepted', async () => {
  expect(await load(answer(SHIPPED))).toBe('loaded');
  expect(store().requirements).toHaveLength(362);
  expect(store().error).toBeNull();
});

describe.each(BAD_ANSWERS)('%s', (_name, respond) => {
  test('leaves saved requirements and scope alone, and the next good load updates the catalog', async () => {
    await load(answer(GOOD));
    await store().importRequirementsCSV('FRAMEWORK,ID\nacme-policy-1,AC-1.a', 'acme-policy-1');
    store().updateRequirement('GV.OC-01 Ex1', { inScope: false });
    const before = store().requirements;

    expect(await load(respond)).toBe('failed');
    expect(store().requirements).toEqual(before);
    expect(saved()).toEqual(before);
    expect(store()).toMatchObject({ loading: false, error: expect.stringContaining('could not be loaded') });

    expect(await load(answer(UPDATED))).toBe('loaded');
    expect(byId('GV.OC-01 Ex1')).toMatchObject({ implementationExample: 'New wording', inScope: false });
    expect(byId('AC-1.a')).toBeDefined();
    expect(store().error).toBeNull();
  });

  test('on a first visit saves nothing and recovers on the next good load', async () => {
    expect(await load(respond)).toBe('failed');
    expect(store()).toMatchObject({ requirements: [], loading: false });

    expect(await load(answer(GOOD))).toBe('loaded');
    expect(store().requirements.filter((r) => !isFiller(r)).map((r) => [r.id, r.inScope])).toEqual([
      ['GV.OC-01 Ex1', true],
      ['GV.OC-02 Ex1', true]
    ]);
  });
});

test('storage already damaged by an error page recovers, but the lost scope choices do not', async () => {
  // What the old code saved after a 503: one blank catalog row per line of HTML.
  const blank = { id: '', frameworkId: 'nist-csf-2.0', subcategoryId: '', inScope: true };
  store().setRequirements([blank, blank, { id: 'AC-1.a', frameworkId: 'acme-policy-1', inScope: false }]);

  expect(await load(answer(GOOD))).toBe('loaded');

  expect(store().requirements.filter((r) => !r.id)).toEqual([]);
  expect(byId('GV.OC-01 Ex1').inScope).toBe(true);
  expect(byId('AC-1.a').inScope).toBe(false);
});
