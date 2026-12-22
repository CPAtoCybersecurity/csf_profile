import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { openableRow } from './rowKeys';

test('Enter opens a focused row but not from a control inside it', () => {
  const onOpen = jest.fn();
  render(
    <div data-testid="row" {...openableRow(onOpen)}>
      <input type="checkbox" aria-label="Select" />
    </div>
  );
  fireEvent.keyDown(screen.getByLabelText('Select'), { key: 'Enter' });
  expect(onOpen).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByTestId('row'), { key: 'Enter' });
  expect(onOpen).toHaveBeenCalledTimes(1);
});
