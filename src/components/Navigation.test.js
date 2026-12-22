import React from 'react';
import fs from 'fs';
import path from 'path';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Navigation, { NAV_GROUPS, findNavItem } from './Navigation';

const renderAt = (url) => render(<MemoryRouter initialEntries={[url]}><Navigation /></MemoryRouter>);

test('every route has a nav item', () => {
  const app = fs.readFileSync(path.join(__dirname, '../App.js'), 'utf8');
  const routes = [...app.matchAll(/<Route path="(\/[^"*]*)"/g)].map((match) => match[1]);
  const linked = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.to.split('?')[0]));
  expect(routes.length).toBeGreaterThan(10);
  expect(routes.filter((route) => !linked.includes(route))).toEqual([]);
});

test.each([
  ['/', 'Overview'],
  ['/quarterly', 'Assess'],
  ['/quarterly?view=compare&company=1', 'Compare'],
  ['/settings', 'Settings']
])('%s marks %s as the current page', (url, label) => {
  renderAt(url);
  expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent(label);
  expect(document.title).toBe(`${label} | CSF Profile`);
});

test('an unknown page has no current item', () => {
  expect(findNavItem({ pathname: '/nowhere', search: '' })).toBeNull();
});

test('the drawer closes on Escape and on navigation, returning focus', () => {
  renderAt('/');
  const trigger = screen.getByRole('button', { name: 'Open navigation' });
  trigger.focus();
  fireEvent.click(trigger);
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Navigation' }), { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();

  fireEvent.click(trigger);
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Compare' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
