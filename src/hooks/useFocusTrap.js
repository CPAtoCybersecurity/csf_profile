import { useEffect, useRef } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

// Open traps, innermost last: only the top one reacts to Escape and Tab.
const stack = [];

/**
 * Keep keyboard focus inside an open dialog or drawer, close it on Escape, and
 * hand focus back to whatever had it before. Returns the ref for the container,
 * which needs tabIndex={-1}.
 */
export function useFocusTrap(onClose) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const container = ref.current;
    const trap = {};
    const active = document.activeElement;
    const alreadyInside = container.contains(active);
    // An autoFocus field takes focus before this effect runs, so there is no
    // opener left to return to.
    const opener = alreadyInside ? null : active;
    stack.push(trap);

    if (!alreadyInside) {
      (container.querySelector('[data-autofocus]') || container).focus();
    }

    const handleKeyDown = (event) => {
      if (stack[stack.length - 1] !== trap) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = [...container.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === first || current === container || !container.contains(current))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || !container.contains(current))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      stack.splice(stack.indexOf(trap), 1);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);

  return ref;
}

export default useFocusTrap;
