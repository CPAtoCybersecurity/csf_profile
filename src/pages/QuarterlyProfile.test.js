import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as confirm from '../components/ui/confirm';
import QuarterlyProfile from './QuarterlyProfile';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';

const store = () => useQuarterlyProfileStore.getState();
const renderPage = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/quarterly${search}`]}>
      <QuarterlyProfile />
    </MemoryRouter>
  );
const rowFor = (id) =>
  screen
    .getAllByRole('row')
    .find((row) => within(row).queryByRole('rowheader', { name: new RegExp(`^${id.replace('.', '\\.')}`) }));

const openRow = (id) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${id.replace('.', '\\.')}`) }));
const expandAll = () => fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));

const seedTwoQuarters = () => {
  const { id } = store().createProfile({ company: 'Alma Security', year: 2025, quarter: 4 });
  store().updateEntry(id, '2025-Q4', 'PR.AT', { score: 4 });
  store().updateEntry(id, '2025-Q4', 'PR.DS', { score: 8 });
  store().addQuarter(id, { year: 2026, quarter: 1 });
  store().updateEntry(id, '2026-Q1', 'PR.AT', { score: 6, commentary: 'Phishing drills now run monthly' });
  store().updateEntry(id, '2026-Q1', 'PR.DS', { subcategoryId: 'PR.DS-11' });
  store().updateEntry(id, '2026-Q1', 'PR.DS', { score: 3 });
  store().setQuarterCommentary(id, '2026-Q1', 'New training platform rolled out');
  return id;
};

beforeEach(() => {
  window.localStorage.clear();
  useQuarterlyProfileStore.setState({ quarterlyProfiles: [] });
});

afterEach(() => jest.restoreAllMocks());

test('creates a company and scores a category', () => {
  renderPage();
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Alma Security' } });
  fireEvent.change(screen.getByLabelText('Year'), { target: { value: '2026' } });
  fireEvent.change(screen.getByLabelText('Quarter'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create profile' }));

  expect(screen.queryByLabelText(/ selected subcategory$/)).not.toBeInTheDocument();
  expandAll();
  expect(screen.getAllByLabelText(/ selected subcategory$/)).toHaveLength(22);
  expect(screen.getByText('0 of 22 categories scored')).toBeInTheDocument();

  const score = screen.getByLabelText('PR.AT-01 score');
  expect(within(score).getAllByRole('option').map((o) => o.textContent)).toEqual([
    'Not scored', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'
  ]);
  fireEvent.change(score, { target: { value: '7' } });
  fireEvent.change(screen.getByLabelText('PR.AT-01 commentary'), { target: { value: 'Better' } });

  expect(screen.getByText('1 of 22 categories scored')).toBeInTheDocument();
  expect(store().quarterlyProfiles[0].quarters[0].entries['PR.AT']).toEqual({
    subcategoryId: 'PR.AT-01',
    score: 7,
    commentary: 'Better'
  });
});

test('asks before a subcategory change discards a score', async () => {
  const { id } = store().createProfile({ company: 'Alma Security', year: 2026, quarter: 1 });
  store().updateEntry(id, '2026-Q1', 'PR.DS', { score: 5 });
  const ask = jest.spyOn(confirm, 'confirmAction').mockResolvedValue(false);
  renderPage();
  openRow('PR.DS');

  const choose = async (value) => {
    fireEvent.change(screen.getByLabelText('PR.DS selected subcategory'), { target: { value } });
    await waitFor(() => expect(ask).toHaveBeenCalled());
  };
  await choose('PR.DS-11');
  expect(screen.getByLabelText('PR.DS selected subcategory')).toHaveValue('PR.DS-01');

  ask.mockResolvedValue(true);
  await choose('PR.DS-11');
  expect(screen.getByLabelText('PR.DS-11 score')).toHaveValue('');
});

test('changes an unused selection without asking', () => {
  store().createProfile({ company: 'Alma Security', year: 2026, quarter: 1 });
  const ask = jest.spyOn(confirm, 'confirmAction');
  renderPage();
  openRow('PR.DS');
  fireEvent.change(screen.getByLabelText('PR.DS selected subcategory'), { target: { value: 'PR.DS-11' } });
  expect(ask).not.toHaveBeenCalled();
  expect(screen.getByLabelText('PR.DS-11 score')).toBeInTheDocument();
});

test('adding commentary opens the row at the commentary field', () => {
  store().createProfile({ company: 'Alma Security', year: 2026, quarter: 1 });
  renderPage();
  fireEvent.click(screen.getByRole('button', { name: 'Add PR.AT-01 commentary' }));
  expect(screen.getByLabelText('PR.AT-01 commentary')).toHaveFocus();
});

test('the not scored filter keeps a row in place while it is being scored', () => {
  const { id } = store().createProfile({ company: 'Alma Security', year: 2026, quarter: 1 });
  store().updateEntry(id, '2026-Q1', 'PR.DS', { score: 5 });
  renderPage('?filter=unscored');
  expect(rowFor('PR.DS')).toBeUndefined();
  fireEvent.change(screen.getByLabelText('PR.AT-01 score'), { target: { value: '7' } });
  expect(rowFor('PR.AT')).toBeInTheDocument();
});

test('adds the next quarter and shows last quarter beside it', () => {
  const { id } = store().createProfile({ company: 'Alma Security', year: 2025, quarter: 4 });
  store().updateEntry(id, '2025-Q4', 'PR.AT', { score: 4 });
  renderPage();
  fireEvent.click(screen.getByRole('button', { name: 'New quarter' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add quarter' }));

  expect(screen.getByText('Overall score, Q1 2026')).toBeInTheDocument();
  expect(within(rowFor('PR.AT')).getByText('was 4')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('PR.AT-01 score'), { target: { value: '6' } });
  expect(within(rowFor('PR.AT')).getByText('improved')).toBeInTheDocument();
});

test('compares quarters with deltas, commentary and a flagged subcategory change', () => {
  seedTwoQuarters();
  renderPage('?view=compare');

  expect(screen.getByText('New training platform rolled out')).toBeInTheDocument();
  const training = within(rowFor('PR.AT'));
  expect(training.getByText(/\+2/)).toBeInTheDocument();
  expect(training.getByText('Phishing drills now run monthly')).toBeInTheDocument();

  const data = within(rowFor('PR.DS'));
  expect(data.getByText(/Not comparable/)).toBeInTheDocument();
  expect(data.getByText('PR.DS-01 to PR.DS-11')).toBeInTheDocument();
  expect(within(rowFor('Overall')).getByText('1 of 22 comparable')).toBeInTheDocument();

  openRow('PR.DS');
  expect(screen.getByText(/changed from PR\.DS-01 to PR\.DS-11/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /^Improved/ }));
  expect(rowFor('PR.AT')).toBeInTheDocument();
  expect(rowFor('PR.DS')).toBeUndefined();
});

test('picking periods out of order still compares earlier to later', () => {
  const id = seedTwoQuarters();
  store().addQuarter(id, { year: 2026, quarter: 2 });
  renderPage('?view=compare');
  expect(screen.getByLabelText('From')).toHaveValue('2026-Q1');
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2025-Q4' } });
  expect(screen.getByLabelText('From')).toHaveValue('2025-Q4');
  expect(screen.getByLabelText('To')).toHaveValue('2026-Q1');
});

test('explains that one quarter cannot be compared', () => {
  store().createProfile({ company: 'Alma Security', year: 2026, quarter: 1 });
  renderPage('?view=compare');
  expect(screen.getByText(/has one quarter so far/)).toBeInTheDocument();
});

test('the trend table lists every quarter and marks a subcategory change', () => {
  seedTwoQuarters();
  renderPage('?view=trend');
  expect(screen.getByRole('columnheader', { name: 'Q4 2025' })).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'Q1 2026' })).toBeInTheDocument();
  expect(screen.getByText('Changed to PR.DS-11')).toBeInTheDocument();
});

describe('scores above 8', () => {
  const FLAG = 'Too Much Security';
  const seed = (from, to) => {
    const { id } = store().createProfile({ company: 'Alma Security', year: 2026, quarter: 1 });
    store().updateEntry(id, '2026-Q1', 'PR.AT', { score: from });
    store().addQuarter(id, { year: 2026, quarter: 2 });
    store().updateEntry(id, '2026-Q2', 'PR.AT', { score: to });
  };
  const EXPECTED_FILTERS = [
    'All22', 'Improved0', 'Declined0', 'No change0', 'Involving Too Much Security1', 'Subcategory changed0', 'Missing a score21'
  ];
  const filters = () =>
    within(screen.getByRole('group', { name: 'Show categories' })).getAllByRole('button').map((b) => b.textContent);

  test('can be picked in Assess, and are flagged in words', () => {
    seed(7, 8);
    renderPage();
    const row = within(rowFor('PR.AT'));
    expect(row.getByText('improved')).toBeInTheDocument();
    expect(row.queryByText(FLAG)).not.toBeInTheDocument();

    const group = row.getByRole('group', { name: FLAG });
    expect(within(group).getAllByRole('option').map((o) => o.textContent)).toEqual(['9', '10']);

    fireEvent.change(row.getByLabelText('PR.AT-01 score'), { target: { value: '9' } });
    expect(row.getByText(FLAG)).toBeInTheDocument();
    expect(row.getByText(/\+2, now above 8/)).toBeInTheDocument();
    expect(row.queryByText('improved')).not.toBeInTheDocument();
  });

  test('a rise above 8 has its own place in Compare', () => {
    seed(7, 10);
    renderPage('?view=compare');
    const row = within(rowFor('PR.AT'));
    expect(row.getByText(FLAG)).toBeInTheDocument();
    expect(row.getByText(/\+3, now above 8/)).toBeInTheDocument();
    expect(filters()).toEqual(EXPECTED_FILTERS);
    expect(screen.queryByText('improved')).not.toBeInTheDocument();
  });

  test('coming back to 8 or below is not a decline', () => {
    seed(10, 7);
    renderPage('?view=compare');
    expect(within(rowFor('PR.AT')).getByText(/\u22123, back from above 8/)).toBeInTheDocument();
    expect(filters()).toEqual(EXPECTED_FILTERS);
    expect(screen.queryByText('declined')).not.toBeInTheDocument();
  });

  test('are flagged in the Trend table, along with averages above 8', () => {
    seed(7, 9);
    renderPage('?view=trend');
    // The category, its function and the overall average, all in Q2 only.
    ['PR.AT', 'Protect', 'Overall'].forEach((name) => {
      const [q1, q2] = within(rowFor(name)).getAllByRole('cell');
      expect(within(q1).queryByText(FLAG)).not.toBeInTheDocument();
      expect(within(q2).getByText(FLAG)).toBeInTheDocument();
    });
  });
});
