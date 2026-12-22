import { useEffect, useCallback } from 'react';
import useUIStore from '../stores/uiStore';
import useCSFStore from '../stores/csfStore';
import { useFilters } from './useFilters';

const isTextField = (element) =>
  ['INPUT', 'TEXTAREA', 'SELECT'].includes(element?.tagName) || Boolean(element?.isContentEditable);

// Controls that already do something with Enter, Space or the arrow keys.
const isControl = (element) =>
  Boolean(element?.closest?.('a[href], button, summary, [role="menu"], [role="dialog"]'));

const isDialogOpen = () => Boolean(document.querySelector('[role="dialog"], [role="menu"]'));

/**
 * App-wide shortcuts. A key is taken from the browser only when a shortcut acts
 * on it, so scrolling, native undo in text fields, and Enter or Space on a
 * focused button keep working.
 */
export function useKeyboardNavigation() {
  const {
    currentItemId,
    setCurrentItemId,
    editMode,
    setEditMode,
    selectedItemIds,
    toggleItemSelection,
    clearSelection,
  } = useUIStore();

  const { undo, redo, canUndo, canRedo } = useCSFStore();
  const { filteredData, getNextItem, getPrevItem, goToNextPage, goToPrevPage } = useFilters();

  // Get current item
  const currentItem = filteredData.find(item => item.ID === currentItemId);

  // Navigate to next item
  const navigateToNext = useCallback(() => {
    if (!currentItemId) {
      // If no item selected, select the first one
      if (filteredData.length > 0) {
        setCurrentItemId(filteredData[0].ID);
      }
      return;
    }

    const nextItem = getNextItem(currentItemId);
    if (nextItem) {
      setCurrentItemId(nextItem.ID);
    }
  }, [currentItemId, filteredData, getNextItem, setCurrentItemId]);

  // Navigate to previous item
  const navigateToPrev = useCallback(() => {
    if (!currentItemId) {
      // If no item selected, select the last one
      if (filteredData.length > 0) {
        setCurrentItemId(filteredData[filteredData.length - 1].ID);
      }
      return;
    }

    const prevItem = getPrevItem(currentItemId);
    if (prevItem) {
      setCurrentItemId(prevItem.ID);
    }
  }, [currentItemId, filteredData, getPrevItem, setCurrentItemId]);

  // Handle keyboard events
  const handleKeyDown = useCallback((event) => {
    const activeElement = document.activeElement;
    if (isTextField(activeElement)) return;

    // event.key carries the SHIFTED character, so Shift+Z arrives as 'Z' (and
    // Caps Lock alone flips plain Z the same way). Compare case-insensitively
    // or the Shift+Z redo chord the shortcuts overlay advertises never fires.
    const letter = typeof event.key === 'string' ? event.key.toLowerCase() : '';

    // Undo: Ctrl/Cmd + Z
    if ((event.ctrlKey || event.metaKey) && letter === 'z' && !event.shiftKey) {
      if (canUndo()) {
        event.preventDefault();
        undo();
      }
      return;
    }

    // Redo: Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y
    if ((event.ctrlKey || event.metaKey) && (
      (letter === 'z' && event.shiftKey) ||
      letter === 'y'
    )) {
      if (canRedo()) {
        event.preventDefault();
        redo();
      }
      return;
    }

    if (event.altKey || isDialogOpen()) return;

    const hasItems = filteredData.length > 0;

    if (event.ctrlKey || event.metaKey) {
      if (letter === 'a' && hasItems) {
        event.preventDefault();
        useUIStore.getState().selectAllItems(filteredData.map(item => item.ID));
      }
      return;
    }

    if (event.key === 'n') {
      event.preventDefault();
      // Pages listen for this to open their "new" form
      window.dispatchEvent(new CustomEvent('keyboard-new-item'));
      return;
    }

    if (event.key === '/') {
      const searchInput = document.querySelector('input[placeholder*="Search"]') ||
        document.querySelector('input[type="search"]');
      if (searchInput) {
        event.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
      return;
    }

    if (event.key === '?') {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent('keyboard-show-help'));
      return;
    }

    // The rest move through the item list, so they need one.
    if (hasItems && !isControl(activeElement)) {
      switch (event.key) {
        case 'ArrowDown':
        case 'j': // Vim-style navigation
          event.preventDefault();
          if (event.shiftKey && currentItemId) {
            // Shift+Down: extend selection
            toggleItemSelection(currentItemId);
          }
          navigateToNext();
          break;

        case 'ArrowUp':
        case 'k': // Vim-style navigation
          event.preventDefault();
          if (event.shiftKey && currentItemId) {
            // Shift+Up: extend selection
            toggleItemSelection(currentItemId);
          }
          navigateToPrev();
          break;

        case 'ArrowRight':
        case 'l': // Vim-style navigation
          event.preventDefault();
          goToNextPage();
          break;

        case 'ArrowLeft':
        case 'h': // Vim-style navigation
          event.preventDefault();
          goToPrevPage();
          break;

        case 'Enter':
          event.preventDefault();
          if (currentItemId && !editMode) {
            setEditMode(true);
          }
          break;

        case 'Escape':
          if (editMode) {
            setEditMode(false);
          } else if (selectedItemIds.length > 0) {
            clearSelection();
          } else if (currentItemId) {
            setCurrentItemId(null);
          }
          break;

        case ' ': // Space to toggle selection
          event.preventDefault();
          if (currentItemId) {
            toggleItemSelection(currentItemId);
          }
          break;

        default:
          break;
      }
    }
  }, [
    editMode,
    currentItemId,
    selectedItemIds,
    filteredData,
    canUndo,
    canRedo,
    undo,
    redo,
    navigateToNext,
    navigateToPrev,
    goToNextPage,
    goToPrevPage,
    setEditMode,
    toggleItemSelection,
    clearSelection,
    setCurrentItemId,
  ]);

  // Add/remove keyboard event listener
  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);

  return {
    currentItem,
    navigateToNext,
    navigateToPrev,
  };
}

export default useKeyboardNavigation;
