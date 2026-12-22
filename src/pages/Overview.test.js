import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Overview from './Overview';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';
import useUIStore from '../stores/uiStore';
import { currentPeriod, periodKey } from '../utils/quarterlyProfile';

const store = () => useQuarterlyProfileStore.getState();
const renderPage = () => render(<MemoryRouter><Overview /></MemoryRouter>);
const card = (name) => screen.getByRole('region', { name });

const seed = () => {
  const { id } = store().createProfile({ company: 'Alma Security', year: 2026, quarter: 1 });
  store().updateEntry(id, '2026-Q1', 'PR.AT', { score: 4 });
  store().updateEntry(id, '2026-Q1', 'PR.DS', { score: 6 });
  store().addQuarter(id, { year: 2026, quarter: 2 });
  store().updateEntry(id, '2026-Q2', 'PR.AT', { score: 7, commentary: 'Drills run monthly' });
  store().updateEntry(id, '2026-Q2', 'PR.DS', { score: 5 });
  store().setQuarterCommentary(id, '2026-Q2', 'New training platform');
  return id;
};

beforeEach(() => {
  localStorage.clear();
  useQuarterlyProfileStore.setState({ quarterlyProfiles: [] });
  useUIStore.setState({ activeProfileId: null });
});

test('offers to create a profile when there is none', () => {
  renderPage();
  expect(screen.getByRole('button', { name: 'Create profile' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /detailed dashboard/i })).toHaveAttribute('href', '/dashboard');
});

test('shows the score, the change, movers, gaps and commentary', () => {
  seed();
  renderPage();

  const overall = card(/^Overall score, Q2 2026/);
  expect(within(overall).getByText('2 of 22 categories scored')).toBeInTheDocument();
  expect(within(overall).getByText(/across 2 comparable categories/)).toBeInTheDocument();

  const functions = card('Score by function');
  expect(within(within(functions).getByRole('row', { name: /^Protect/ })).getByText('2 of 5')).toBeInTheDocument();

  const movers = within(card(/^Biggest movers since Q1 2026/)).getAllByRole('listitem');
  expect(movers[0]).toHaveTextContent('PR.AT');
  expect(movers[0]).toHaveTextContent('Drills run monthly');
  expect(movers[1]).toHaveTextContent('PR.DS');

  expect(within(card(/^Not scored in Q2 2026/)).getAllByRole('listitem')).toHaveLength(20);
  expect(within(card(/^Latest commentary, Q2 2026/)).getByText('New training platform')).toBeInTheDocument();
});

test('starts the current quarter when the profile is behind', () => {
  const { id } = store().createProfile({ company: 'Alma Security', year: 2020, quarter: 1 });
  renderPage();
  fireEvent.click(screen.getByRole('button', { name: /^Start Q/ }));
  const { quarters } = store().quarterlyProfiles.find((p) => p.id === id);
  expect(quarters.map(periodKey)).toEqual(['2020-Q1', periodKey(currentPeriod())]);
});
