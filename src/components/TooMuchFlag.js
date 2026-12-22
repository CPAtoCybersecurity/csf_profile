import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { isTooMuch } from '../utils/scoringScale';

/**
 * The scoring reference's "Too Much Security" label, for a score or average
 * above 8. `compact` shows the icon alone in dense tables; those need a legend.
 */
const TooMuchFlag = ({ score, scale, compact = false }) => {
  if (!isTooMuch(score, scale)) return null;
  return (
    <span className={`too-much-flag${compact ? ' is-compact' : ''}`} title={compact ? 'Too Much Security' : undefined}>
      <AlertTriangle size={12} aria-hidden="true" />{' '}
      {compact ? <span className="sr-only">Too Much Security</span> : 'Too Much Security'}
    </span>
  );
};

export default TooMuchFlag;
