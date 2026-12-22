import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Requirements from './Requirements';
import { catalogCsv } from '../testUtils/catalogCsv';
import useRequirementsStore from '../stores/requirementsStore';

test('a failed first load says so and can be retried', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  useRequirementsStore.setState({ requirements: [], loading: false, error: null });
  global.fetch = jest.fn(async () => ({ ok: false, status: 503, text: async () => '<html></html>' }));
  render(<MemoryRouter><Requirements /></MemoryRouter>);

  expect(await screen.findByText(/CSF catalog could not be loaded/)).toBeInTheDocument();
  expect(screen.queryByText('No requirements yet')).not.toBeInTheDocument();

  const csv = catalogCsv({ 'GV.OC-01 Ex1': 'One' });
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, text: async () => csv }));
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('106 of 106 requirements')).toBeInTheDocument();
});
