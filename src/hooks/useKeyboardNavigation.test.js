import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import useKeyboardNavigation from './useKeyboardNavigation';

const Page = () => {
  useKeyboardNavigation();
  return (
    <>
      <button type="button">Save</button>
      <input type="search" aria-label="Search" />
    </>
  );
};

const press = (element, key, init = {}) => fireEvent.keyDown(element, { key, ...init });

// fireEvent returns false when the handler called preventDefault.
test('keys without a matching shortcut stay with the browser', () => {
  render(<Page />);
  const button = screen.getByRole('button', { name: 'Save' });
  button.focus();
  for (const key of ['Enter', ' ', 'ArrowDown', 'Tab']) expect(press(button, key)).toBe(true);
  expect(press(button, 'z', { ctrlKey: true })).toBe(true);
});

test('slash focuses the search box, and typing there is left alone', () => {
  render(<Page />);
  expect(press(document.body, '/')).toBe(false);
  const search = screen.getByRole('searchbox');
  expect(search).toHaveFocus();
  expect(press(search, '/')).toBe(true);
});
