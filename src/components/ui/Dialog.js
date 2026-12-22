import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import useFocusTrap from '../../hooks/useFocusTrap';

/**
 * The app's modal dialog. Mount it to open it and unmount it to close it.
 * Escape, the close button and a click outside all call onClose.
 *
 * Put the actions in a <div className="dialog-footer"> as the last child, inside
 * the form when there is one, so they stay visible while the body scrolls.
 */
const Dialog = ({ title, description, onClose, size = 'md', children, ...rest }) => {
  const id = useId();
  const ref = useFocusTrap(onClose);

  return createPortal(
    <div
      className="dialog-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-description` : undefined}
        className={`dialog dialog-${size}`}
        {...rest}
      >
        <div className="dialog-header">
          <div className="dialog-heading">
            <h2 id={`${id}-title`} className="dialog-title">{title}</h2>
            {description && <p id={`${id}-description`} className="dialog-description">{description}</p>}
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
};

export default Dialog;
