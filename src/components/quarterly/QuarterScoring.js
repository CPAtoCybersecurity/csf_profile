import React from 'react';
import { Link } from 'react-router-dom';
import useQuarterlyProfileStore from '../../stores/quarterlyProfileStore';
import {
  CSF_FUNCTIONS,
  MAX_SCORE,
  MIN_SCORE,
  compareEntries,
  getSubcategory,
  isTooMuch,
  periodKey,
  periodLabel,
  previousQuarter,
  summarizeQuarter
} from '../../utils/quarterlyProfile';
import { formatScore } from '../../utils/scoringScale';
import ScoreChange from './ScoreChange';
import TooMuchFlag from './TooMuchFlag';

const SCORES = Array.from({ length: MAX_SCORE - MIN_SCORE + 1 }, (_, i) => MIN_SCORE + i);
const TOO_MUCH_SCORES = SCORES.filter(isTooMuch);

const EntryRow = ({ category, entry, previous, previousLabel, onChange }) => {
  const handleSelection = (subcategoryId) => {
    const hasContent = entry.score !== null || entry.commentary.trim() !== '';
    if (
      hasContent &&
      !window.confirm(
        `Switch ${category.id} to ${subcategoryId}? The score and commentary for ${entry.subcategoryId} in this quarter will be cleared.`
      )
    ) {
      return;
    }
    onChange({ subcategoryId });
  };

  return (
    <tr>
      <th scope="row" className="qp-cell-category">
        <span className="qp-id">{category.id}</span>
        <span className="qp-name">{category.name}</span>
      </th>
      <td data-label="Selected subcategory" className="qp-cell-selection">
        <select
          className="qp-input"
          aria-label={`${category.id} selected subcategory`}
          value={entry.subcategoryId}
          onChange={(e) => handleSelection(e.target.value)}
        >
          {category.subcategories.map((s) => (
            <option key={s.id} value={s.id}>{s.id}: {s.description}</option>
          ))}
        </select>
        <p className="qp-description">{getSubcategory(entry.subcategoryId).description}</p>
      </td>
      <td data-label="Score" className="qp-cell-score">
        <select
          className="qp-input"
          aria-label={`${entry.subcategoryId} score`}
          value={entry.score ?? ''}
          onChange={(e) => onChange({ score: e.target.value === '' ? null : Number(e.target.value) })}
        >
          <option value="">Not scored</option>
          {SCORES.filter((s) => !isTooMuch(s)).map((s) => <option key={s} value={s}>{s}</option>)}
          <optgroup label="Too Much Security">
            {TOO_MUCH_SCORES.map((s) => <option key={s} value={s}>{s}</option>)}
          </optgroup>
        </select>
        <TooMuchFlag score={entry.score} />
      </td>
      {previous && (
        <td data-label={`Since ${previousLabel}`} className="qp-cell-change">
          <ScoreChange {...compareEntries(previous, entry)} from={previous.score} to={entry.score} />
          <span className="qp-muted qp-block">
            {previous.subcategoryId !== entry.subcategoryId && `${previous.subcategoryId}: `}
            {previous.score === null ? 'was not scored' : `was ${previous.score}`}
            {isTooMuch(previous.score) && ', Too Much Security'}
          </span>
        </td>
      )}
      <td data-label="Commentary" className="qp-cell-commentary">
        <textarea
          className="qp-input"
          rows={2}
          aria-label={`${entry.subcategoryId} commentary`}
          placeholder="What improved or changed?"
          value={entry.commentary}
          onChange={(e) => onChange({ commentary: e.target.value })}
        />
      </td>
    </tr>
  );
};

const QuarterScoring = ({ profile, quarter }) => {
  const updateEntry = useQuarterlyProfileStore((state) => state.updateEntry);
  const setQuarterCommentary = useQuarterlyProfileStore((state) => state.setQuarterCommentary);

  const key = periodKey(quarter);
  const previous = previousQuarter(profile.quarters, quarter);
  const previousLabel = previous && periodLabel(previous);
  const summary = summarizeQuarter(quarter);
  const columns = previous ? 5 : 4;

  return (
    <div className="qp-stack">
      <div className="card qp-panel">
        <div className="qp-summary">
          <div>
            <div className="terminal-kpi-label">Overall score, {periodLabel(quarter)}</div>
            <div className="qp-figure">
              {summary.overall.average === null ? 'Not scored' : formatScore(summary.overall.average)}
            </div>
            <TooMuchFlag score={summary.overall.average} />
          </div>
          <div className="qp-progress">
            <label htmlFor="qp-progress">
              {summary.overall.scored} of {summary.overall.total} categories scored
            </label>
            <progress id="qp-progress" value={summary.overall.scored} max={summary.overall.total} />
          </div>
          <p className="qp-muted qp-summary-note">
            Scores run from 1 to 10. Above 8 is Too Much Security: the work is done at excessive
            cost, so those scores are flagged. Categories that are not scored are left out of the
            averages. <Link to="/scoring">Scoring reference</Link>
          </p>
        </div>
        <label className="qp-label" htmlFor="qp-quarter-commentary">
          Overall commentary for {periodLabel(quarter)}
        </label>
        <textarea
          id="qp-quarter-commentary"
          className="qp-input"
          rows={3}
          placeholder="What improved or changed this quarter?"
          value={quarter.commentary}
          onChange={(e) => setQuarterCommentary(profile.id, key, e.target.value)}
        />
      </div>

      <div className="card qp-table-wrap">
        <table className="table-professional qp-table qp-table-scoring">
          <caption className="sr-only">
            {profile.company} scores for {periodLabel(quarter)}
          </caption>
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">Selected subcategory</th>
              <th scope="col">Score</th>
              {previous && <th scope="col">Since {previousLabel}</th>}
              <th scope="col">Commentary</th>
            </tr>
          </thead>
          {CSF_FUNCTIONS.map((fn) => {
            const { average, scored, total } = summary.functions[fn.id];
            return (
              <tbody key={fn.id}>
                <tr className="qp-group">
                  <th scope="rowgroup" colSpan={columns}>
                    <span className="qp-group-name">{fn.name} ({fn.id})</span>
                    <span className="qp-group-figure">
                      {average === null ? 'Not scored' : `Average ${formatScore(average)}`}, {scored} of {total} scored
                    </span>
                    <TooMuchFlag score={average} />
                  </th>
                </tr>
                {fn.categories.map((category) => (
                  <EntryRow
                    key={category.id}
                    category={category}
                    entry={quarter.entries[category.id]}
                    previous={previous?.entries[category.id]}
                    previousLabel={previousLabel}
                    onChange={(updates) => updateEntry(profile.id, key, category.id, updates)}
                  />
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
};

export default QuarterScoring;
