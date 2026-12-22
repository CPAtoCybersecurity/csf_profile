import React, { useState } from 'react';
import Dialog from './ui/Dialog';
import { isFirstVisit, acknowledgeFirstVisit } from '../utils/backupTracking';

/** Greets a new visitor, introduces the sample data and says where data is kept. */
const FirstVisitWarning = () => {
  const [isVisible, setIsVisible] = useState(isFirstVisit);
  if (!isVisible) return null;

  const handleClose = () => {
    acknowledgeFirstVisit();
    setIsVisible(false);
  };

  return (
    <Dialog title="Welcome to CSF_Profile" description="NIST CSF 2.0 Assessment Tool" onClose={handleClose}>
      <div className="dialog-body">
        <p>
          Score one subcategory in each of the 22 CSF categories every quarter, then compare quarters
          to see what improved and why.
        </p>
        <p>
          For a closer look, a detailed sample assessment for <strong>Alma Security</strong>, a
          fictional company, is pre-loaded and selected. With it you can:
        </p>
        <ul>
          <li>Score current vs. target state per subcategory</li>
          <li>Watch the Dashboard radar update as you go</li>
          <li>Document observations, findings, and evidence</li>
          <li>Export audit-ready CSV workpapers</li>
        </ul>
        <p className="dialog-note">
          Data lives in your browser&apos;s local storage. Use &ldquo;Back up now&rdquo; at the top of any page to
          download a copy of everything.
        </p>
      </div>
      <div className="dialog-footer">
        <button type="button" className="btn-terminal btn-terminal-primary" onClick={handleClose} data-autofocus>
          Start exploring
        </button>
      </div>
    </Dialog>
  );
};

export default FirstVisitWarning;
