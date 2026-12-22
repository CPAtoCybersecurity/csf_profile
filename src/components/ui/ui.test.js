import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ActionMenu from './ActionMenu';
import Dialog from './Dialog';
import { ConfirmHost, confirmAction } from './confirm';

const ask = (options) => {
  let answer;
  act(() => {
    answer = confirmAction({ title: 'Delete FY26?', message: 'This cannot be undone.', ...options });
  });
  return answer;
};

describe('confirmAction', () => {
  test('resolves true only from the confirm button', async () => {
    render(<ConfirmHost />);
    const answer = ask();
    expect(screen.getByRole('dialog', { name: 'Delete FY26?' })).toHaveAccessibleDescription('This cannot be undone.');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await expect(answer).resolves.toBe(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test.each([
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ['Escape', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })]
  ])('%s resolves false', async (_name, dismiss) => {
    render(<ConfirmHost />);
    const answer = ask();
    dismiss();
    await expect(answer).resolves.toBe(false);
  });

  test('a second question answers the first with false', async () => {
    render(<ConfirmHost />);
    const first = ask();
    ask({ title: 'Delete FY27?' });
    await expect(first).resolves.toBe(false);
    expect(screen.getByRole('dialog', { name: 'Delete FY27?' })).toBeInTheDocument();
  });
});

describe('Dialog', () => {
  const Example = () => {
    const [isOpen, setIsOpen] = React.useState(false);
    return (
      <>
        <button type="button" onClick={() => setIsOpen(true)}>Open</button>
        {isOpen && (
          <Dialog title="Rename" onClose={() => setIsOpen(false)}>
            <input aria-label="Name" data-autofocus />
            <button type="button">Save</button>
          </Dialog>
        )}
      </>
    );
  };

  test('takes focus, keeps Tab inside and returns focus on close', () => {
    render(<Example />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByLabelText('Name')).toHaveFocus();

    const save = screen.getByRole('button', { name: 'Save' });
    save.focus();
    fireEvent.keyDown(save, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe('ActionMenu', () => {
  test('works from the keyboard', () => {
    const onDelete = jest.fn();
    render(<ActionMenu label="More" items={[{ label: 'Rename', onSelect: () => {} }, { label: 'Delete', onSelect: onDelete }]} />);
    const button = screen.getByRole('button', { name: 'More' });
    fireEvent.click(button);
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Rename' }), { key: 'ArrowDown' });
    const item = screen.getByRole('menuitem', { name: 'Delete' });
    expect(item).toHaveFocus();
    fireEvent.click(item);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  test('Escape closes it and returns to the button', () => {
    render(<ActionMenu label="More" items={[{ label: 'Rename', onSelect: () => {} }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.keyDown(screen.getByRole('menuitem'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More' })).toHaveFocus();
  });
});
