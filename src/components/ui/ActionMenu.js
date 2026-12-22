import React, { useEffect, useId, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

/**
 * A menu button for actions that should not compete with the page's main one.
 * items: [{ label, onSelect, Icon, danger, disabled }]
 */
const ActionMenu = ({ label, items, children, className = 'btn-terminal' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const menuItems = () => [...menuRef.current.querySelectorAll('[role="menuitem"]:not([disabled])')];

  useEffect(() => {
    if (!isOpen) return undefined;
    menuItems()[0]?.focus();
    const handlePointerDown = (event) => {
      if (!wrapRef.current.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    buttonRef.current.focus();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Tab') {
      setIsOpen(false);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    const all = menuItems();
    const index = all.indexOf(document.activeElement);
    const next = {
      ArrowDown: (index + 1) % all.length,
      ArrowUp: (index - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    all[next].focus();
  };

  return (
    <div className="action-menu" ref={wrapRef}>
      <button
        type="button"
        ref={buttonRef}
        className={className}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        aria-label={label}
        title={children ? undefined : label}
        onClick={() => setIsOpen((open) => !open)}
      >
        {children || <MoreHorizontal size={16} aria-hidden="true" />}
      </button>
      {isOpen && (
        <div id={id} ref={menuRef} role="menu" tabIndex={-1} aria-label={label} className="action-menu-list" onKeyDown={handleKeyDown}>
          {items.map(({ label: itemLabel, onSelect, Icon, danger, disabled }) => (
            <button
              key={itemLabel}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={disabled}
              className={`action-menu-item${danger ? ' is-danger' : ''}`}
              onClick={() => {
                close();
                onSelect();
              }}
            >
              {Icon && <Icon size={15} aria-hidden="true" />}
              {itemLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ActionMenu;
