import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import Settings from './Settings';
import { ConfirmHost } from '../components/ui/confirm';
import useControlsStore from '../stores/controlsStore';
import useFrameworksStore from '../stores/frameworksStore';
import useRequirementsStore from '../stores/requirementsStore';

const initialFrameworks = useFrameworksStore.getState().frameworks;
const CSF_ROW = { id: 'GV.OC-01 Ex1', frameworkId: 'nist-csf-2.0', inScope: true };

const openFrameworks = () => render(
  <MemoryRouter initialEntries={['/settings#frameworks']}><Settings /><ConfirmHost /></MemoryRouter>
);
const countOf = (id) => useRequirementsStore.getState().getRequirementCount(id);

beforeEach(() => {
  useFrameworksStore.setState({ frameworks: initialFrameworks });
  useControlsStore.setState({ controls: [] });
  useRequirementsStore.setState({ requirements: [CSF_ROW] });
});

afterEach(() => jest.restoreAllMocks());

const addAcme = () => {
  useFrameworksStore.getState().addFramework({ id: 'acme-policy-1', name: 'Acme policy', shortName: 'ACME' });
  useRequirementsStore.setState({ requirements: [
    CSF_ROW,
    { id: 'AC-1.a', frameworkId: 'acme-policy-1', inScope: true },
    { id: 'AC-2.a', frameworkId: 'acme-policy-1', inScope: false }
  ] });
};

test('deleting an imported framework deletes its requirements once confirmed', async () => {
  addAcme();
  useControlsStore.setState({ controls: [{ controlId: 'CTL-1', linkedRequirementIds: ['AC-1.a'] }] });
  openFrameworks();

  fireEvent.click(screen.getByRole('button', { name: 'Delete framework: Acme policy' }));
  expect(screen.getByText(/also deletes its 2 requirements\. 1 control is linked to them and will be kept\./)).toBeInTheDocument();
  expect(countOf('acme-policy-1')).toBe(2);
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

  await waitFor(() => expect(useFrameworksStore.getState().getFramework('acme-policy-1')).toBeUndefined());
  expect(useRequirementsStore.getState().requirements).toEqual([CSF_ROW]);
  expect(useControlsStore.getState().controls).toHaveLength(1);
});

test('cancelling keeps the framework and its requirements', async () => {
  addAcme();
  openFrameworks();

  fireEvent.click(screen.getByRole('button', { name: 'Delete framework: Acme policy' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

  expect(useFrameworksStore.getState().getFramework('acme-policy-1')).toBeDefined();
  expect(countOf('acme-policy-1')).toBe(2);
});

test('the built-in catalog cannot be deleted, even when another framework is the default', () => {
  addAcme();
  useFrameworksStore.getState().setDefaultFramework('acme-policy-1');
  const error = jest.spyOn(toast, 'error');
  openFrameworks();

  fireEvent.click(screen.getByRole('button', { name: 'Delete framework: NIST CSF 2.0' }));

  expect(error).toHaveBeenCalledWith('NIST CSF 2.0 is built in and cannot be deleted.');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(countOf('nist-csf-2.0')).toBe(1);
});

test('importing a file with two frameworks adds each row once and reports the real count', async () => {
  const success = jest.spyOn(toast, 'success');
  let input;
  jest.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function open() { input = this; });
  openFrameworks();
  const text = 'FRAMEWORK,ID\nacme-policy-1,AC-1.a\nacme-policy-1,AC-2.a\nsoc2-2017,CC1.1';
  const file = Object.assign(new File([text], 'two.csv'), { text: async () => text });

  fireEvent.click(screen.getByRole('button', { name: 'Import CSV' }));
  fireEvent.change(input, { target: { files: [file] } });

  await waitFor(() => expect(success).toHaveBeenCalledWith('Created 2 new framework(s) and imported 3 requirements'));
  expect([countOf('acme-policy-1'), countOf('soc2-2017'), countOf('nist-csf-2.0')]).toEqual([2, 1, 1]);
});
