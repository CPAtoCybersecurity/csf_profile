import React from 'react';
import { ArrowDown, ArrowUp, Minus, Shuffle } from 'lucide-react';
import { CHANGE } from '../../utils/quarterlyProfile';
import { formatScore } from '../../utils/scoringScale';

const signed = (delta) => (delta > 0 ? `+${formatScore(delta)}` : `\u2212${formatScore(Math.abs(delta))}`);

/** Change between two averages, or null when nothing is comparable. */
export const statusOfDelta = (delta) => {
  if (delta === null) return CHANGE.UNSCORED;
  if (delta === 0) return CHANGE.SAME;
  return delta > 0 ? CHANGE.UP : CHANGE.DOWN;
};

/** A score change as icon plus words, so it never depends on colour alone. */
const ScoreChange = ({ status, delta }) => {
  switch (status) {
    case CHANGE.UP:
      return (
        <span className="qp-change qp-change-up">
          <ArrowUp size={14} aria-hidden="true" /> {signed(delta)} <span className="sr-only">improved</span>
        </span>
      );
    case CHANGE.DOWN:
      return (
        <span className="qp-change qp-change-down">
          <ArrowDown size={14} aria-hidden="true" /> {signed(delta)} <span className="sr-only">declined</span>
        </span>
      );
    case CHANGE.SAME:
      return (
        <span className="qp-change">
          <Minus size={14} aria-hidden="true" /> No change
        </span>
      );
    case CHANGE.RESELECTED:
      return (
        <span className="qp-change qp-change-reselected">
          <Shuffle size={14} aria-hidden="true" /> Not comparable
        </span>
      );
    default:
      return <span className="qp-muted">Not available</span>;
  }
};

export default ScoreChange;
