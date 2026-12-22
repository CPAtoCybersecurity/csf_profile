import React from 'react';
import {
  compareQuarters,
  getSubcategory,
  periodKey,
  periodLabel
} from '../../utils/quarterlyProfile';
import { formatScore } from '../../utils/scoringScale';
import ScoreChange from './ScoreChange';
import TooMuchFlag from './TooMuchFlag';

const scoreText = (score) => (score === null ? 'Not scored' : formatScore(score));

const Notes = ({ notes, currentSubcategoryId }) =>
  notes.length === 0 ? (
    <span className="qp-muted">No commentary</span>
  ) : (
    notes.map((note) => (
      <p key={note.period} className="qp-note">
        <strong>
          {note.period}
          {note.subcategoryId && note.subcategoryId !== currentSubcategoryId && ` (${note.subcategoryId})`}
        </strong>{' '}
        {note.text}
      </p>
    ))
  );

const RollUpCells = ({ result }) => (
  <>
    {[result.from, result.to].map((average, i) => (
      <td key={i === 0 ? 'from' : 'to'} className="qp-num">
        {average === null ? '\u2013' : formatScore(average)}
        <TooMuchFlag score={average} />
      </td>
    ))}
    <td><ScoreChange {...result} /></td>
    <td className="qp-muted">{result.comparable} of {result.total} comparable</td>
  </>
);

const ComparisonRow = ({ row }) => {
  const reselected = row.from.subcategoryId !== row.to.subcategoryId;
  return (
    <tr>
      <th scope="row" className="qp-cell-category">
        <span className="qp-id">{row.category.id}</span>
        <span className="qp-name">{row.category.name}</span>
        <span className="qp-description">
          {reselected ? (
            <>
              Subcategory changed from {row.from.subcategoryId} to {row.to.subcategoryId}:{' '}
              {getSubcategory(row.to.subcategoryId).description}
            </>
          ) : (
            <>{row.to.subcategoryId}: {getSubcategory(row.to.subcategoryId).description}</>
          )}
        </span>
      </th>
      <td className="qp-num">
        {scoreText(row.from.score)}
        <TooMuchFlag score={row.from.score} />
        {reselected && <span className="qp-muted qp-block">{row.from.subcategoryId}</span>}
      </td>
      <td className="qp-num">
        {scoreText(row.to.score)}
        <TooMuchFlag score={row.to.score} />
        {reselected && <span className="qp-muted qp-block">{row.to.subcategoryId}</span>}
      </td>
      <td><ScoreChange status={row.status} delta={row.delta} from={row.from.score} to={row.to.score} /></td>
      <td className="qp-cell-notes"><Notes notes={row.notes} currentSubcategoryId={row.to.subcategoryId} /></td>
    </tr>
  );
};

const PeriodSelect = ({ id, label, quarters, value, otherValue, onChange }) => (
  <div>
    <label className="qp-label" htmlFor={id}>{label}</label>
    <select id={id} className="qp-input" value={value} onChange={(e) => onChange(e.target.value)}>
      {quarters.map((q) => (
        <option key={periodKey(q)} value={periodKey(q)} disabled={periodKey(q) === otherValue}>
          {periodLabel(q)}
        </option>
      ))}
    </select>
  </div>
);

const QuarterComparison = ({ profile, from, to, onPeriodsChange }) => {
  const result = compareQuarters(profile.quarters, from, to);
  const fromKey = periodKey(result.from);
  const toKey = periodKey(result.to);
  const fromLabel = periodLabel(result.from);
  const toLabel = periodLabel(result.to);
  const { overall, counts } = result;

  return (
    <div className="qp-stack">
      <div className="qp-form">
        <PeriodSelect
          id="qp-from"
          label="From"
          quarters={profile.quarters}
          value={fromKey}
          otherValue={toKey}
          onChange={(key) => onPeriodsChange(key, toKey)}
        />
        <PeriodSelect
          id="qp-to"
          label="To"
          quarters={profile.quarters}
          value={toKey}
          otherValue={fromKey}
          onChange={(key) => onPeriodsChange(fromKey, key)}
        />
      </div>

      <div className="card qp-panel">
        <div className="qp-summary">
          <div>
            <div className="terminal-kpi-label">Overall, {fromLabel} to {toLabel}</div>
            <div className="qp-figure">
              {overall.delta === null
                ? 'Nothing to compare'
                : `${formatScore(overall.from)} \u2192 ${formatScore(overall.to)}`}
            </div>
            {overall.delta !== null && <ScoreChange {...overall} />}
            <TooMuchFlag score={overall.to} />
          </div>
          <dl className="qp-counts">
            <div><dt>Improved</dt><dd>{counts.up}</dd></div>
            <div><dt>Declined</dt><dd>{counts.down}</dd></div>
            <div><dt>No change</dt><dd>{counts.same}</dd></div>
            <div><dt>Involving Too Much Security</dt><dd>{counts.tooMuch}</dd></div>
            <div><dt>Subcategory changed</dt><dd>{counts.reselected}</dd></div>
            <div><dt>Missing a score</dt><dd>{counts.unscored}</dd></div>
          </dl>
        </div>
        <h2 className="qp-heading">What changed</h2>
        <Notes notes={result.notes} />
      </div>

      {overall.comparable < overall.total && (
        <p className="callout callout-info qp-callout">
          Averages here use the {overall.comparable} of {overall.total} categories scored in both
          quarters against the same subcategory, so they can differ from each quarter&apos;s own average.
        </p>
      )}

      <div className="card qp-table-wrap">
        <table className="table-professional qp-table qp-table-comparison">
          <caption className="sr-only">
            {profile.company} scores, {fromLabel} compared with {toLabel}
          </caption>
          <thead>
            <tr>
              <th scope="col">Category and subcategory</th>
              <th scope="col">{fromLabel}</th>
              <th scope="col">{toLabel}</th>
              <th scope="col">Change</th>
              <th scope="col">Commentary</th>
            </tr>
          </thead>
          <tbody>
            <tr className="qp-group">
              <th scope="row">Overall</th>
              <RollUpCells result={overall} />
            </tr>
          </tbody>
          {result.functions.map((fn) => (
            <tbody key={fn.id}>
              <tr className="qp-group">
                <th scope="row">{fn.name} ({fn.id})</th>
                <RollUpCells result={fn} />
              </tr>
              {fn.rows.map((row) => <ComparisonRow key={row.category.id} row={row} />)}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
};

export default QuarterComparison;
