import React, { useState } from 'react';
import {
  CHANGE,
  compareQuarters,
  getSubcategory,
  periodKey,
  periodLabel
} from '../../utils/quarterlyProfile';
import { linksFor } from '../../utils/grcLinks';
import { formatScore } from '../../utils/scoringScale';
import FilterGroup from '../ui/FilterGroup';
import CategoryToggle, { useOpenRows } from './CategoryToggle';
import LinkCounts from './LinkCounts';
import ScoreChange from './ScoreChange';
import { LinkList } from './SubcategoryLinks';
import TooMuchFlag from '../TooMuchFlag';

const ALL = 'all';
const COLUMNS = 6;

const FigureCell = ({ value, empty }) => (
  <td className="qp-num">
    {value === null ? <span className="qp-muted">{empty}</span> : formatScore(value)}
    <TooMuchFlag score={value} />
  </td>
);

const Notes = ({ notes, currentSubcategoryId }) =>
  notes.length === 0 ? (
    <p className="qp-muted">No commentary</p>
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

const RollUpRow = ({ name, result }) => (
  <tr className="qp-group">
    <th scope="row">{name}</th>
    <td className="qp-wide" />
    <FigureCell value={result.from} empty={'\u2013'} />
    <FigureCell value={result.to} empty={'\u2013'} />
    <td><ScoreChange {...result} /></td>
    <td className="qp-wide qp-muted">{result.comparable} of {result.total} comparable</td>
  </tr>
);

const ComparisonRow = ({ profile, row, isOpen, onToggle }) => {
  const { category, from, to, notes } = row;
  const detailId = `qp-compare-${category.id.replace('.', '-')}`;
  const reselected = row.status === CHANGE.RESELECTED;
  const links = linksFor(profile, to.subcategoryId);

  return (
    <>
      <tr className={isOpen ? 'is-open' : undefined}>
        <th scope="row">
          <CategoryToggle
            category={category}
            isOpen={isOpen}
            detailId={detailId}
            hasCommentary={notes.length > 0}
            links={links}
            onToggle={onToggle}
          />
        </th>
        <td className="qp-wide">
          {reselected ? (
            <span className="qp-reselected">{from.subcategoryId} to {to.subcategoryId}</span>
          ) : (
            to.subcategoryId
          )}{' '}
          <LinkCounts links={links} />
        </td>
        <FigureCell value={from.score} empty="Not scored" />
        <FigureCell value={to.score} empty="Not scored" />
        <td><ScoreChange status={row.status} delta={row.delta} from={from.score} to={to.score} /></td>
        <td className="qp-wide qp-truncate">
          {notes.length > 0 && <span title={notes[0].text}>{notes[0].text}</span>}
        </td>
      </tr>
      {isOpen && (
        <tr id={detailId} className="qp-detail">
          <td colSpan={COLUMNS}>
            <div className="qp-detail-grid">
              <div>
                <h3 className="qp-label">Assessed subcategory</h3>
                <p>
                  {reselected && `Subcategory changed from ${from.subcategoryId} to ${to.subcategoryId}. `}
                  <strong>{to.subcategoryId}</strong> {getSubcategory(to.subcategoryId).description}
                </p>
              </div>
              <div>
                <h3 className="qp-label">Commentary</h3>
                <Notes notes={notes} currentSubcategoryId={to.subcategoryId} />
              </div>
              <div className="qp-detail-wide">
                <h3 className="qp-label">Links</h3>
                <LinkList
                  profile={profile}
                  category={category}
                  subcategoryIds={reselected ? [from.subcategoryId, to.subcategoryId] : [to.subcategoryId]}
                />
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
};

const PeriodSelect = ({ id, label, quarters, value, otherValue, onChange }) => (
  <div className="qp-inline-field">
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
  const [filter, setFilter] = useState(ALL);
  const result = compareQuarters(profile.quarters, from, to);
  const fromKey = periodKey(result.from);
  const toKey = periodKey(result.to);
  const fromLabel = periodLabel(result.from);
  const toLabel = periodLabel(result.to);
  const { overall, counts } = result;

  const isShown = (row) => filter === ALL || row.status === filter;
  const shownIds = result.functions.flatMap((fn) => fn.rows.filter(isShown).map((row) => row.category.id));
  const rows = useOpenRows(shownIds);

  return (
    <div className="qp-stack">
      <div className="card qp-compare-summary">
        <div className="qp-periods">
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
        <div>
          <div className="terminal-kpi-label">Overall, {fromLabel} to {toLabel}</div>
          <div className="qp-figure">
            {overall.delta === null
              ? 'Nothing to compare'
              : `${formatScore(overall.from)} \u2192 ${formatScore(overall.to)}`}{' '}
            {overall.delta !== null && <ScoreChange {...overall} />}
          </div>
          <TooMuchFlag score={overall.to} />
          {overall.comparable < overall.total && (
            <p className="qp-muted">
              Averages the {overall.comparable} of {overall.total} categories scored in both quarters
              against the same subcategory.
            </p>
          )}
        </div>
        <div className="qp-summary-commentary">
          <h2 className="qp-label">What changed</h2>
          <Notes notes={result.notes} />
        </div>
      </div>

      <div className="qp-table-tools">
        <FilterGroup
          label="Show categories"
          value={filter}
          onChange={setFilter}
          options={[
            { id: ALL, label: 'All', count: overall.total },
            { id: CHANGE.UP, label: 'Improved', count: counts.up },
            { id: CHANGE.DOWN, label: 'Declined', count: counts.down },
            { id: CHANGE.SAME, label: 'No change', count: counts.same },
            { id: CHANGE.TOO_MUCH, label: 'Involving Too Much Security', count: counts.tooMuch },
            { id: CHANGE.RESELECTED, label: 'Subcategory changed', count: counts.reselected },
            { id: CHANGE.UNSCORED, label: 'Missing a score', count: counts.unscored }
          ]}
        />
        <button type="button" className="btn-terminal" onClick={rows.toggleAll}>
          {rows.allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>

      <div className="card qp-table-card">
        <table className="table-professional qp-table qp-table-comparison">
          <caption className="sr-only">
            {profile.company} scores, {fromLabel} compared with {toLabel}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="qp-col-category">Category</th>
              <th scope="col" className="qp-wide qp-col-subcategory">Subcategory</th>
              <th scope="col" className="qp-col-figure">{fromLabel}</th>
              <th scope="col" className="qp-col-figure">{toLabel}</th>
              <th scope="col" className="qp-col-change">Change</th>
              <th scope="col" className="qp-wide">Commentary</th>
            </tr>
          </thead>
          {filter === ALL && <tbody><RollUpRow name="Overall" result={overall} /></tbody>}
          {result.functions.map((fn) => {
            const shown = fn.rows.filter(isShown);
            if (shown.length === 0) return null;
            return (
              <tbody key={fn.id}>
                <RollUpRow name={`${fn.name} (${fn.id})`} result={fn} />
                {shown.map((row) => (
                  <ComparisonRow
                    key={row.category.id}
                    profile={profile}
                    row={row}
                    isOpen={rows.isOpen(row.category.id)}
                    onToggle={() => rows.toggle(row.category.id)}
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

export default QuarterComparison;
