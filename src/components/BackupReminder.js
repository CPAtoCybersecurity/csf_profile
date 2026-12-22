import React from 'react';
import { createPortal } from 'react-dom';
import { DatabaseBackup, X } from 'lucide-react';

/** A periodic, non-blocking reminder to download a complete backup. */
const BackupReminder = ({ onClose, onExport }) =>
  createPortal(
    <div className="notice border-orange-400" role="status">
      <DatabaseBackup size={20} className="text-orange-600 shrink-0" aria-hidden="true" />
      <div className="notice-body">
        <h2 className="notice-title">Time to back up your data</h2>
        <p>
          It&apos;s been a while since your last export. This saves everything in one file: assessments,
          quarterly profiles, findings and evidence.
        </p>
        <div className="notice-actions">
          <button type="button" onClick={onExport} className="btn-terminal btn-terminal-primary">Export now</button>
          <button type="button" onClick={onClose} className="btn-terminal">Remind later</button>
        </div>
      </div>
      <button type="button" onClick={onClose} className="btn-icon" aria-label="Close reminder">
        <X size={18} aria-hidden="true" />
      </button>
    </div>,
    document.body
  );

export default BackupReminder;
