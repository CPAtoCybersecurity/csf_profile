import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotionImport from './NotionImport';
import useAuditLogStore from '../stores/auditLogStore';
import useControlsStore from '../stores/controlsStore';
import useNotionStore from '../stores/notionStore';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';
import useRequirementsStore from '../stores/requirementsStore';
import useUserStore, { DEFAULT_USERS } from '../stores/userStore';
import { buildShareableExport, exportAllDataJSON } from '../utils/dataExport';
import { importCompleteDatabase } from '../utils/dataImport';

const DATABASE = {
  id: 'db-1',
  title: 'subcategories',
  properties: [
    { id: 'title', name: 'ID', type: 'title' },
    { id: 'p1', name: 'Owner', type: 'rich_text' },
    { id: 'p2', name: 'Test Procedures', type: 'rich_text' },
    { id: 'p3', name: 'In Scope?', type: 'select' },
    { id: 'p4', name: 'Category', type: 'relation' },
    { id: 'p5', name: 'Plan', type: 'rich_text' }
  ]
};

let rows;
let respond;

const notionRow = (id, values) => ({ id: `page-${id}`, url: `https://app.notion.com/p/${id}`, values: { ID: id, ...values } });
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const getControl = (id) => useControlsStore.getState().getControl(id);
const scopeOf = (subcategoryId) => useRequirementsStore.getState().requirements
  .filter((r) => r.subcategoryId === subcategoryId)
  .map((r) => r.inScope);

const renderPage = () => render(<MemoryRouter><NotionImport /></MemoryRouter>);
const preview = async () => {
  const button = await screen.findByRole('button', { name: 'Preview changes' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await screen.findByRole('heading', { name: 'Preview' });
};
const applyButton = () => screen.getByRole('button', { name: /^(Add|Update|Keep app values|Nothing)/ });
const tick = (name) => screen.getByRole('checkbox', { name });
const editControl = (id, updates) => act(() => useControlsStore.getState().updateControl(id, updates));
const importAll = async () => {
  await preview();
  fireEvent.click(applyButton());
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  rows = [
    notionRow('GV.OC-01', { Owner: 'nadia.khan <nadia.khan@almasecurity.com>', 'Test Procedures': 'Read the charter', 'In Scope?': 'Yes' }),
    notionRow('DE.AE-02', { Owner: 'Sam New <sam@example.com>', 'Test Procedures': '', 'In Scope?': 'No' }),
    notionRow('Meeting notes', {})
  ];
  respond = {
    '/status': () => json({ configured: true, connected: true, workspace: 'Test workspace' }),
    '/databases': () => json({ databases: [DATABASE], truncated: false }),
    '/databases/db-1/rows': () => json({ rows, truncated: false })
  };
  global.fetch = jest.fn(async (url) => respond[url.replace(/^.*\/api\/notion/, '').split('?')[0]]());

  useControlsStore.setState({ controls: [] });
  useQuarterlyProfileStore.setState({ quarterlyProfiles: [] });
  useUserStore.setState({ users: DEFAULT_USERS });
  useAuditLogStore.setState({ entries: [] });
  useNotionStore.setState({
    databaseId: 'db-1', mappings: {}, lastSyncs: {}, databases: [], status: useNotionStore.getInitialState().status
  });
  useRequirementsStore.setState({
    requirements: ['GV.OC-01 Ex1', 'GV.OC-01 Ex2', 'DE.AE-02 Ex1'].map((id) => ({
      id, frameworkId: 'nist-csf-2.0', subcategoryId: id.split(' ')[0], subcategoryDescription: '', inScope: true
    }))
  });
});

describe('connection', () => {
  test('explains the setup when no token is configured, and offers nowhere to type one', async () => {
    respond['/status'] = () => json({ configured: false, connected: false, workspace: null });
    renderPage();
    expect(await screen.findByText(/no Notion token yet/)).toBeInTheDocument();
    expect(screen.getByText(/Add connections/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Notion database')).not.toBeInTheDocument();
  });

  describe('access key', () => {
    const KEY = 'test-access-key-0123456789';
    const sentKeys = () => global.fetch.mock.calls.map(([, options]) => options.headers['X-Notion-Access-Key']);
    const submitKey = async (key) => {
      fireEvent.change(await screen.findByLabelText('Access key'), { target: { value: key } });
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    };

    beforeEach(() => {
      const connected = respond['/status'];
      respond['/status'] = () => (sentKeys().at(-1) === KEY
        ? connected()
        : json({ error: 'Enter the access key from NOTION_ACCESS_KEY in the backend\'s .env file.', code: 'access_key_required' }, 401));
    });

    test('asks for the key, then sends it with every request and keeps it out of saved data', async () => {
      renderPage();
      await submitKey(` ${KEY} `);
      await importAll();
      expect(sentKeys()[0]).toBe('');
      expect(sentKeys().slice(1).every((key) => key === KEY)).toBe(true);
      expect(sentKeys().length).toBeGreaterThan(3);
      expect(JSON.stringify({ ...window.localStorage })).not.toContain(KEY);
      expect(JSON.stringify(exportAllDataJSON({ controlsStore: useControlsStore }))).not.toContain(KEY);
    });

    test('forgets a rejected key and asks again', async () => {
      renderPage();
      await submitKey('not-the-right-key-000');
      expect(await screen.findByText(/was not accepted/)).toBeInTheDocument();
      expect(screen.getByLabelText('Access key')).toHaveAttribute('type', 'password');
      expect(window.sessionStorage).toHaveLength(0);
    });

    test('still asks for the key when failed attempts are being limited', async () => {
      const answer = respond['/status'];
      respond['/status'] = () => (sentKeys().at(-1) === KEY
        ? answer()
        : json({ error: 'Too many attempts without the right access key.', code: 'access_key_required' }, 429));
      renderPage();
      expect(await screen.findByText(/Too many attempts/)).toBeInTheDocument();
      await submitKey(KEY);
      expect(await screen.findByText(/Connected to Test workspace/)).toBeInTheDocument();
    });

    test('refuses a Notion token without sending or saving it', async () => {
      renderPage();
      await submitKey('ntn_1234567890abcdef');
      expect(screen.getByRole('alert')).toHaveTextContent('looks like your Notion token');
      expect(sentKeys()).toEqual(['']);
      expect(window.sessionStorage).toHaveLength(0);
    });
  });

  test('says so when there is no backend', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    renderPage();
    expect(await screen.findByText(/Can't reach the backend/)).toBeInTheDocument();
  });

  test('shows an error from reading rows and saves nothing', async () => {
    respond['/databases/db-1/rows'] = () => json({ error: 'Notion is rate limiting this connection. Try again in 600 seconds.' }, 429);
    renderPage();
    const button = await screen.findByRole('button', { name: 'Preview changes' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('600 seconds');
    expect(useControlsStore.getState().controls).toEqual([]);
  });
});

describe('import', () => {
  test('previews first, then creates linked controls and reports unmatched rows', async () => {
    renderPage();
    await preview();
    expect(screen.getByText('Meeting notes')).toBeInTheDocument();
    expect(useControlsStore.getState().controls).toEqual([]);
    expect(useUserStore.getState().users).toHaveLength(DEFAULT_USERS.length);

    fireEvent.click(screen.getByRole('button', { name: 'Add 2 controls' }));

    expect(getControl('GV.OC-01')).toMatchObject({
      ownerId: 6,
      tests: 'Read the charter',
      linkedRequirementIds: ['GV.OC-01 Ex1', 'GV.OC-01 Ex2'],
      assessmentId: null,
      notionSync: { pageId: 'page-GV.OC-01', pageUrl: 'https://app.notion.com/p/GV.OC-01' }
    });
    expect(useUserStore.getState().getUserByEmail('sam@example.com')).toMatchObject({ name: 'Sam New' });
    expect(scopeOf('DE.AE-02')).toEqual([false]);
    expect(scopeOf('GV.OC-01')).toEqual([true, true]);
    expect(screen.getByRole('link', { name: 'Open Controls' })).toBeInTheDocument();
    expect(screen.getByText('Meeting notes')).toBeInTheDocument();
    expect(useAuditLogStore.getState().entries).toMatchObject([{ action: 'notion_import', newValue: '2 added, 0 updated' }]);
  });

  test('leaves out new controls the user unticks', async () => {
    renderPage();
    await preview();
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Add control' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 control' }));
    expect(useControlsStore.getState().controls.map((c) => c.controlId)).toEqual(['DE.AE-02']);
  });

  test('requests only mapped properties and remembers a changed mapping', async () => {
    renderPage();
    fireEvent.change(await screen.findByLabelText('Tests'), { target: { value: 'p5' } });
    fireEvent.change(screen.getByLabelText('Owner'), { target: { value: '' } });
    await preview();
    const url = new URL(global.fetch.mock.calls.at(-1)[0], 'http://localhost');
    expect(url.searchParams.getAll('properties')).toEqual(['ID', 'Plan', 'In Scope?']);
    expect(JSON.parse(window.localStorage.getItem('csf-notion-storage')).state.mappings)
      .toEqual({ 'db-1': { tests: 'p5', owner: '' } });
  });

  test('relations are shown but cannot be mapped', async () => {
    renderPage();
    const select = await screen.findByLabelText('Tests');
    expect(within(select).getByRole('option', { name: /Category/ })).toBeDisabled();
  });
});

describe('syncing again', () => {
  test('changes nothing when neither side changed', async () => {
    renderPage();
    await importAll();
    const before = useControlsStore.getState().controls;
    await preview();
    expect(applyButton()).toHaveTextContent('Nothing to apply');
    expect(applyButton()).toBeDisabled();
    expect(useControlsStore.getState().controls).toBe(before);
  });

  test('takes Notion edits, keeps app edits, and never adds a second control', async () => {
    renderPage();
    await importAll();
    editControl('DE.AE-02', { tests: 'Written in the app' });
    rows[0].values['Test Procedures'] = 'Read the new charter';
    await importAll();

    expect(useControlsStore.getState().controls).toHaveLength(2);
    expect(getControl('GV.OC-01').tests).toBe('Read the new charter');
    expect(getControl('DE.AE-02').tests).toBe('Written in the app');
  });

  test('an edit on both sides is a conflict: kept by default, not raised again, replaced only when ticked', async () => {
    renderPage();
    await importAll();
    editControl('GV.OC-01', { tests: 'App version' });
    rows[0].values['Test Procedures'] = 'Notion version';

    await preview();
    const name = 'Use the Notion value for Tests on GV.OC-01';
    expect(tick(name)).not.toBeChecked();
    expect(screen.getByText('Conflict')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep app values and save links' }));
    expect(getControl('GV.OC-01').tests).toBe('App version');

    await preview();
    expect(screen.queryByText('Conflict')).not.toBeInTheDocument();
    expect(tick(name)).not.toBeChecked();
    fireEvent.click(tick(name));
    fireEvent.click(screen.getByRole('button', { name: 'Update 1 control' }));
    expect(getControl('GV.OC-01').tests).toBe('Notion version');
    expect(useAuditLogStore.getState().getEntriesForRecord('control', 'GV.OC-01')[0])
      .toMatchObject({ action: 'notion_import', field: 'tests', oldValue: 'App version', newValue: 'Notion version' });
  });

  test('a value cleared in Notion is offered as an update', async () => {
    renderPage();
    await importAll();
    rows[0].values['Test Procedures'] = '';
    await importAll();
    expect(getControl('GV.OC-01').tests).toBe('');
  });
});

test('share exports leave out the Notion link; complete backups keep it', async () => {
  renderPage();
  await importAll();
  const stores = { controlsStore: useControlsStore };
  expect(JSON.stringify(exportAllDataJSON(stores))).toContain('app.notion.com');
  expect(JSON.stringify(buildShareableExport(stores))).not.toContain('notion');
  expect(JSON.stringify(buildShareableExport(stores, { includePrivate: true }))).not.toContain('notion');
});

test('one complete backup carries the Notion link and the quarterly links, and a shareable copy carries neither', async () => {
  renderPage();
  await importAll();
  const quarterly = useQuarterlyProfileStore.getState();
  const { id } = quarterly.createProfile({ company: 'Alma Security', year: 2026, quarter: 1 });
  quarterly.addLinks(id, [{
    subcategoryId: 'GV.OC-01', type: 'control', title: 'Charter review', url: 'https://grc.example.com/controls/1', note: ''
  }]);
  const stores = { controlsStore: useControlsStore, quarterlyProfileStore: useQuarterlyProfileStore };
  const backup = JSON.parse(JSON.stringify(exportAllDataJSON(stores)));
  const share = JSON.stringify(buildShareableExport(stores));
  expect(JSON.stringify(backup)).toContain('grc.example.com');
  expect(share).not.toContain('notion');
  expect(share).not.toContain('grc.example.com');

  const savedSync = getControl('GV.OC-01').notionSync;
  const savedProfiles = useQuarterlyProfileStore.getState().quarterlyProfiles;
  act(() => {
    useControlsStore.getState().setControls([]);
    useQuarterlyProfileStore.setState({ quarterlyProfiles: [] });
    importCompleteDatabase(
      { formatVersion: backup.formatVersion, data: { controls: backup.data.controls, quarterlyProfiles: backup.data.quarterlyProfiles } },
      stores,
      { backupFirst: false }
    );
  });
  expect(getControl('GV.OC-01').notionSync).toEqual(savedSync);
  expect(useQuarterlyProfileStore.getState().quarterlyProfiles).toEqual(savedProfiles);
});

test('restoring controls from a backup keeps the sync state, so the next sync is clean', async () => {
  renderPage();
  await importAll();
  const stores = { controlsStore: useControlsStore };
  const { formatVersion, data } = JSON.parse(JSON.stringify(exportAllDataJSON(stores)));
  const saved = getControl('GV.OC-01').notionSync;
  act(() => {
    useControlsStore.getState().setControls([]);
    importCompleteDatabase({ formatVersion, data: { controls: data.controls } }, stores, { backupFirst: false });
  });
  expect(getControl('GV.OC-01').notionSync).toEqual(saved);
  await preview();
  expect(applyButton()).toHaveTextContent('Nothing to apply');
});
