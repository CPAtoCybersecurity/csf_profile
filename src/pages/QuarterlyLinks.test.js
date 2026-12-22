/* eslint-disable no-script-url -- unsafe URLs are what these tests are about */
/** Links to another GRC tool, on the Assess and Compare views. */
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as confirm from '../components/ui/confirm';
import QuarterlyProfile from './QuarterlyProfile';
import useAuditLogStore from '../stores/auditLogStore';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';

const store = () => useQuarterlyProfileStore.getState();
const links = () => store().quarterlyProfiles[0].links;
const renderPage = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/quarterly${search}`]}>
      <QuarterlyProfile />
    </MemoryRouter>
  );
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const CONTROL = { subcategoryId: 'PR.DS-01', type: 'control', title: 'Disk encryption', url: 'https://grc.example.com/c/1', note: '' };
const TEST = { subcategoryId: 'PR.DS-01', type: 'test', title: 'Encryption check', url: 'https://grc.example.com/t/1', note: 'Monthly' };

let id;
beforeEach(() => {
  window.localStorage.clear();
  useQuarterlyProfileStore.setState({ quarterlyProfiles: [] });
  useAuditLogStore.setState({ entries: [] });
  id = store().createProfile({ company: 'Alma Security', year: 2026, quarter: 1 }).id;
});
afterEach(() => jest.restoreAllMocks());

test('adds a link from the row, and opens it safely in a new tab', () => {
  renderPage();
  click('Add PR.DS-01 link');
  expect(screen.getByLabelText('Type')).toHaveFocus();

  type('Title', 'Disk encryption');
  type('URL', 'javascript:alert(1)');
  fireEvent.submit(screen.getByRole('form', { name: 'Add PR.DS-01 link' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/full web address/);
  expect(screen.getByLabelText('URL')).toHaveFocus();
  expect(links()).toEqual([]);

  type('URL', 'https://grc.example.com/c/1');
  fireEvent.submit(screen.getByRole('form', { name: 'Add PR.DS-01 link' }));
  expect(links()).toEqual([{ id: expect.any(String), ...CONTROL }]);

  const anchor = screen.getByRole('link', { name: /Disk encryption/ });
  expect(anchor).toHaveAttribute('href', 'https://grc.example.com/c/1');
  expect(anchor).toHaveAttribute('target', '_blank');
  expect(anchor).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getByRole('button', { name: 'Add link' })).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Show PR.DS-01 links: 1 control' })).toBeInTheDocument();
});

test('refuses a URL with a password in it', () => {
  renderPage();
  click('Add PR.DS-01 link');
  type('Title', 'Disk encryption');
  type('URL', 'https://user:pass@grc.example.com/c/1');
  fireEvent.submit(screen.getByRole('form', { name: 'Add PR.DS-01 link' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Remove the user name and password from the URL');
  expect(links()).toEqual([]);
  expect(store().addLinks(id, [{ ...CONTROL, url: 'https://user:pass@grc.example.com/c/1' }])).toHaveLength(0);
});

test.each(['constructor', 'toString', '__proto__', 'nonsense'])('?filter=%s in the address shows every row', (filter) => {
  renderPage(`?filter=${filter}`);
  expect(screen.getAllByLabelText(/^[A-Z.]+-\d+ score$/)).toHaveLength(22);
});

test('refuses the same link twice', () => {
  store().addLinks(id, [CONTROL]);
  renderPage();
  click('Show PR.DS-01 links: 1 control');
  click('Add link');
  type('Title', 'Again');
  type('URL', CONTROL.url);
  fireEvent.submit(screen.getByRole('form', { name: 'Add PR.DS-01 link' }));
  expect(screen.getByRole('alert')).toHaveTextContent('PR.DS-01 already has this control link');
  expect(links()).toHaveLength(1);
});

test('edits a link, and asks before removing one', async () => {
  store().addLinks(id, [CONTROL]);
  renderPage();
  click('Show PR.DS-01 links: 1 control');
  click('Edit Disk encryption');
  type('Type', 'document');
  type('Title', 'Encryption standard');
  fireEvent.submit(screen.getByRole('form', { name: 'Edit Disk encryption' }));
  expect(links()[0]).toMatchObject({ type: 'document', title: 'Encryption standard', url: CONTROL.url });

  const ask = jest.spyOn(confirm, 'confirmAction').mockResolvedValue(false);
  click('Remove Encryption standard');
  await waitFor(() => expect(ask).toHaveBeenCalled());
  expect(links()).toHaveLength(1);
  ask.mockResolvedValue(true);
  click('Remove Encryption standard');
  await waitFor(() => expect(links()).toEqual([]));
});

test('links carry into the next quarter and survive a change of subcategory', () => {
  store().addLinks(id, [CONTROL, TEST]);
  store().addQuarter(id, { year: 2026, quarter: 2 });
  renderPage();
  expect(screen.getByText('Overall score, Q2 2026')).toBeInTheDocument();
  click('Show PR.DS-01 links: 1 control, 1 test');

  type('PR.DS selected subcategory', 'PR.DS-11');
  expect(screen.queryByRole('link', { name: /Disk encryption/ })).not.toBeInTheDocument();
  expect(screen.getByText('Links are also kept for PR.DS-01 (2).')).toBeInTheDocument();

  type('PR.DS selected subcategory', 'PR.DS-01');
  expect(screen.getByRole('link', { name: /Disk encryption/ })).toBeInTheDocument();
});

test('the no links filter keeps a row in place once it has a link', () => {
  store().addLinks(id, [CONTROL]);
  renderPage();
  click(/^No links\s?21$/);
  expect(screen.queryByLabelText('PR.DS-01 score')).not.toBeInTheDocument();
  expect(screen.getByLabelText('PR.AT-01 score')).toBeInTheDocument();
  click('Add PR.AT-01 link');
  type('Title', 'Training policy');
  type('URL', 'https://grc.example.com/d/1');
  fireEvent.submit(screen.getByRole('form', { name: 'Add PR.AT-01 link' }));
  expect(screen.getByLabelText('PR.AT-01 score')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^No links\s?20$/ })).toBeInTheDocument();
});

test('compare shows links to read and open, but not to edit', () => {
  store().addLinks(id, [CONTROL, TEST, { ...CONTROL, subcategoryId: 'PR.DS-11', title: 'Backup policy' }]);
  store().addQuarter(id, { year: 2026, quarter: 2 });
  store().updateEntry(id, '2026-Q2', 'PR.DS', { subcategoryId: 'PR.DS-11' });
  renderPage('?view=compare');
  fireEvent.click(screen.getByRole('button', { name: /^PR\.DS/ }));
  expect(screen.getByRole('link', { name: /Disk encryption/ })).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getByRole('link', { name: /Backup policy/ })).toBeInTheDocument();
  expect(screen.getByText('Monthly')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^(Add|Edit|Remove)/ })).not.toBeInTheDocument();
});

test('an unsafe URL edited into browser storage is never a link', () => {
  useQuarterlyProfileStore.setState({
    quarterlyProfiles: [{ ...store().quarterlyProfiles[0], links: [{ id: 'x', ...CONTROL, url: 'javascript:alert(1)' }] }]
  });
  renderPage();
  click('Show PR.DS-01 links: 1 control');
  expect(screen.getByText('Disk encryption')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Disk encryption/ })).not.toBeInTheDocument();
});

test('a profile saved before links existed still works', () => {
  const { links: _links, ...old } = store().quarterlyProfiles[0];
  useQuarterlyProfileStore.setState({ quarterlyProfiles: [old] });
  renderPage();
  expect(screen.getByRole('button', { name: /^No links\s?22$/ })).toBeInTheDocument();
  store().addLinks(id, [CONTROL]);
  expect(links()).toHaveLength(1);
});

test('the store checks links itself, and keeps URLs out of the history log', () => {
  expect(store().addLinks(id, [{ ...CONTROL, url: 'data:text/html,x' }, CONTROL, CONTROL])).toHaveLength(1);
  const [link] = links();
  expect(store().updateLink(id, link.id, { url: 'javascript:alert(1)' })).toBe(false);
  expect(store().updateLink(id, link.id, { title: 'Renamed' })).toBe(true);
  store().removeLink(id, link.id);
  const log = useAuditLogStore.getState().entries;
  expect(log.slice(0, 3).map((e) => e.action)).toEqual(['link_deleted', 'link_updated', 'link_added']);
  expect(JSON.stringify(log)).not.toContain('grc.example.com');
});

describe('bulk import', () => {
  const ROWS = [
    'Subcategory ID,Type,Title,URL,Note',
    'PR.DS-01,Control,Disk encryption,https://grc.example.com/c/1,',
    'PR.DS-01,Test,Encryption check,https://grc.example.com/t/1,Monthly',
    'PR.DS-11,Document,Backup policy,https://grc.example.com/d/2,'
  ];
  const paste = (rows) => type('Paste rows, or choose a CSV file', rows.join('\n'));

  test('previews first, then adds what is valid and reports the rest', () => {
    renderPage();
    click('Import links');
    paste([...ROWS, 'PR.DS-01,Control,Repeat,https://grc.example.com/c/1', 'PR.DS-01,Control,Bad,javascript:alert(1)']);
    const preview = within(screen.getByRole('region', { name: 'Preview' }));
    expect(preview.getByText('Repeats row 2')).toBeInTheDocument();
    expect(preview.getByText(/full web address/)).toBeInTheDocument();
    expect(preview.getByText('Not assessed this quarter')).toBeInTheDocument();
    expect(preview.queryByRole('link')).not.toBeInTheDocument();
    expect(links()).toEqual([]);

    click(/^Rejected\s?1$/);
    expect(preview.getAllByRole('row')).toHaveLength(2);

    click('Add 3 links');
    expect(links().map(({ title }) => title)).toEqual(['Disk encryption', 'Encryption check', 'Backup policy']);
    const dialog = screen.getByRole('dialog', { name: '3 links added' });
    expect(within(dialog).getByText('2 rows were not added.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Done' })).toHaveFocus();
    click('Done');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('closes when every row goes in, and finds them all again as duplicates', () => {
    renderPage();
    click('Import links');
    paste(ROWS);
    click('Add 3 links');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    click('Import links');
    paste(ROWS);
    expect(screen.getAllByText('Already linked')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Add links' })).toBeDisabled();
  });

  test('reads a CSV file, and refuses a very large one', async () => {
    renderPage();
    click('Import links');
    const input = screen.getByLabelText('CSV file');
    fireEvent.change(input, { target: { files: [new File([ROWS.join('\r\n')], 'links.csv', { type: 'text/csv' })] } });
    expect(await screen.findByRole('button', { name: 'Add 3 links' }, { timeout: 5000 })).toBeEnabled();

    const big = new File(['x'], 'big.csv');
    Object.defineProperty(big, 'size', { value: 2 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [big] } });
    expect(screen.getByRole('alert')).toHaveTextContent('larger than 1 MB');
    expect(screen.getByRole('button', { name: 'Add links' })).toBeDisabled();
  });
});
