/**
 * Props that let the keyboard open a clickable list row. Enter acts only when
 * the row itself has focus, so the checkboxes and buttons inside keep theirs.
 */
export const openableRow = (onOpen) => ({
  tabIndex: 0,
  onClick: onOpen,
  onKeyDown: (event) => {
    if (event.key !== 'Enter' || event.target !== event.currentTarget) return;
    event.preventDefault();
    onOpen();
  }
});
