import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { isTooMuch } from '../../utils/quarterlyProfile';

/** The scoring reference's "Too Much Security" label, for a score or average above 8. */
const TooMuchFlag = ({ score }) =>
  isTooMuch(score) ? (
    <span className="qp-too-much">
      <AlertTriangle size={12} aria-hidden="true" /> Too Much Security
    </span>
  ) : null;

export default TooMuchFlag;
