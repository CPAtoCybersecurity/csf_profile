import React from 'react';
import { AlertTriangle, ArrowDown, ArrowRightLeft, ArrowUp, Minus, Shuffle } from 'lucide-react';
import { CHANGE } from '../../utils/quarterlyProfile';
import { formatScore, isTooMuch, tooMuchText } from '../../utils/scoringScale';

const signed = (delta) => (delta > 0 ? `+${formatScore(delta)}` : `\u2212${formatScore(Math.abs(delta))}`);

/**
 * A score change as icon plus words, so it never depends on colour alone.
 * `from` and `to` are the two scores or averages behind the change.
 */
const ScoreChange = ({ status, delta, from, to }) => {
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
    case CHANGE.TOO_MUCH: {
      const Icon = isTooMuch(to) ? AlertTriangle : ArrowRightLeft;
      return (
        <span className="qp-change qp-change-too-much">
          <Icon size={14} aria-hidden="true" /> {signed(delta)}, {tooMuchText(from, to)}
        </span>
      );
    }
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
