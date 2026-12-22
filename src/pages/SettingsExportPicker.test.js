import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Settings from './Settings';
import useAssessmentsStore from '../stores/assessmentsStore';

const ALWAYS_INCLUDED = /quarterly profiles are included whichever assessments you choose, with their scores, commentary and links/;

const assessment = (id) => ({ id, name: id, scopeType: 'requirements', scopeIds: [], observations: {} });

const openPicker = (button, { withPrivate = false } = {}) => {
  useAssessmentsStore.setState({ assessments: [assessment('ASM-1'), assessment('ASM-2')] });
  render(<MemoryRouter><Settings /></MemoryRouter>);
  if (withPrivate) fireEvent.click(screen.getByRole('checkbox', { name: /private pack data/i }));
  fireEvent.click(screen.getByRole('button', { name: button }));
  return within(screen.getByRole('dialog'));
};

test('the Complete Database picker says quarterly profiles are always included', () => {
  expect(openPicker('Complete Database').getByText(ALWAYS_INCLUDED)).toBeInTheDocument();
});

test('so does a shareable copy with private data', () => {
  expect(openPicker('Shareable Copy', { withPrivate: true }).getByText(ALWAYS_INCLUDED)).toBeInTheDocument();
});

test.each(['Shareable Copy', 'Assessments Only'])('%s leaves profiles out and does not claim otherwise', (button) => {
  expect(openPicker(button).queryByText(ALWAYS_INCLUDED)).not.toBeInTheDocument();
});
