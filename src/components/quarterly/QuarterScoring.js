import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload } from 'lucide-react';
import useQuarterlyProfileStore from '../../stores/quarterlyProfileStore';
import {
  CHANGE,
  CSF_CATEGORIES,
  CSF_FUNCTIONS,
  MAX_SCORE,
  MIN_SCORE,
  compareEntries,
  getSubcategory,
  periodKey,
  periodLabel,
  previousQuarter,
  summarizeQuarter
} from '../../utils/quarterlyProfile';
import { describeCounts, linksFor } from '../../utils/grcLinks';
import { formatScore, isTooMuch } from '../../utils/scoringScale';
import FilterGroup from '../ui/FilterGroup';
import { confirmAction } from '../ui/confirm';
import CategoryToggle, { useOpenRows } from './CategoryToggle';
import ImportLinksDialog from './ImportLinksDialog';
import LinkCounts from './LinkCounts';
import ScoreChange from './ScoreChange';
import SubcategoryLinks from './SubcategoryLinks';
import TooMuchFlag from '../TooMuchFlag';

const SCORES = Array.from({ length: MAX_SCORE - MIN_SCORE + 1 }, (_, i) => MIN_SCORE + i);
const TOO_MUCH_SCORES = SCORES.filter((score) => isTooMuch(score));
const ALL = 'all';
const NOT_SCORED = 'unscored';
const NO_LINKS = 'unlinked';

/** The categories each filter shows. */
const matchFilters = (profile, quarter) => {
  const idsWhere = (test) => CSF_CATEGORIES.filter(({ id }) => test(quarter.entries[id])).map(({ id }) => id);
  return {
    [ALL]: CSF_CATEGORIES.map(({ id }) => id),
    [NOT_SCORED]: idsWhere((entry) => entry.score === null),
    [NO_LINKS]: idsWhere((entry) => linksFor(profile, entry.subcategoryId).length === 0)
  };
};

const EntryDetail = ({ id, profile, category, entry, previous, previousLabel, columns, onChange, commentaryRef, wantsLink, onLinkStarted }) => {
  const subcategory = getSubcategory(entry.subcategoryId);

  const handleSelection = async (subcategoryId) => {
    const hasContent = entry.score !== null || entry.commentary.trim() !== '';
    if (hasContent) {
      const confirmed = await confirmAction({
        title: `Switch ${category.id} to ${subcategoryId}?`,
        message: `The score and commentary for ${entry.subcategoryId} in this quarter will be cleared.`,
        confirmLabel: 'Switch and clear'
      });
      if (!confirmed) return;
    }
    onChange({ subcategoryId });
  };

  return (
    <tr id={id} className="qp-detail">
      <td colSpan={columns}>
        <div className="qp-detail-grid">
          <div>
            <label className="qp-label" htmlFor={`${id}-subcategory`}>Assessed subcategory</label>
            <select
              id={`${id}-subcategory`}
              className="qp-input"
              aria-label={`${category.id} selected subcategory`}
              value={entry.subcategoryId}
              onChange={(e) => handleSelection(e.target.value)}
            >
              {category.subcategories.map((s) => (
                <option key={s.id} value={s.id}>{s.id}: {s.description}</option>
              ))}
            </select>
            <p className="qp-description">{subcategory.description}</p>
          </div>
          <div>
            <label className="qp-label" htmlFor={`${id}-commentary`}>Commentary</label>
            <textarea
              id={`${id}-commentary`}
              ref={commentaryRef}
              className="qp-input"
              rows={3}
              aria-label={`${entry.subcategoryId} commentary`}
              placeholder="What improved or changed?"
              value={entry.commentary}
              onChange={(e) => onChange({ commentary: e.target.value })}
            />
            {previous?.commentary.trim() && (
              <p className="qp-description qp-note">
                <strong>
                  {previousLabel}
                  {previous.subcategoryId !== entry.subcategoryId && ` (${previous.subcategoryId})`}
                </strong>{' '}
                {previous.commentary.trim()}
              </p>
            )}
          </div>
          <div className="qp-detail-wide">
            <SubcategoryLinks
              key={entry.subcategoryId}
              profile={profile}
              category={category}
              subcategoryId={entry.subcategoryId}
              startAdding={wantsLink}
              onStarted={onLinkStarted}
            />
          </div>
        </div>
      </td>
    </tr>
  );
};

const EntryRow = ({ profile, category, entry, previous, previousLabel, columns, isOpen, onToggle, onOpen, scrollOnMount, onChange }) => {
  const detailId = `qp-detail-${category.id.replace('.', '-')}`;
  const rowRef = useRef(null);
  const commentaryRef = useRef(null);
  const [wantsCommentary, setWantsCommentary] = useState(false);
  const [wantsLink, setWantsLink] = useState(false);
  const handleLinkStarted = useCallback(() => setWantsLink(false), []);
  const links = linksFor(profile, entry.subcategoryId);
  const commentary = entry.commentary.trim();
  const change = previous && compareEntries(previous, entry);

  useEffect(() => {
    if (scrollOnMount) rowRef.current.scrollIntoView?.({ block: 'center' });
  }, [scrollOnMount]);

  useEffect(() => {
    if (!wantsCommentary || !isOpen) return;
    commentaryRef.current.focus();
    setWantsCommentary(false);
  }, [wantsCommentary, isOpen]);

  return (
    <>
      <tr ref={rowRef} className={isOpen ? 'is-open' : undefined}>
        <th scope="row">
          <CategoryToggle
            category={category}
            isOpen={isOpen}
            detailId={detailId}
            hasCommentary={Boolean(commentary)}
            links={links}
            onToggle={onToggle}
          />
        </th>
        <td className="qp-wide qp-truncate" title={getSubcategory(entry.subcategoryId).description}>
          <strong>{entry.subcategoryId}</strong>{' '}
          <span className="qp-muted">{getSubcategory(entry.subcategoryId).description}</span>
        </td>
        <td>
          <select
            className={`qp-input qp-score${entry.score === null ? ' is-empty' : ''}`}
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
          <td className="qp-cell-change">
            {change.status !== CHANGE.UNSCORED && <ScoreChange {...change} from={previous.score} to={entry.score} />}{' '}
            <span className="qp-muted">
              {previous.score === null ? 'was not scored' : `was ${previous.score}`}
              {isTooMuch(previous.score) && ', Too Much Security'}
            </span>
          </td>
        )}
        <td className="qp-wide">
          <button
            type="button"
            className={`qp-commentary-preview${commentary ? '' : ' is-empty'}`}
            aria-label={`${commentary ? 'Edit' : 'Add'} ${entry.subcategoryId} commentary${commentary ? `: ${commentary}` : ''}`}
            onClick={() => {
              onOpen();
              setWantsCommentary(true);
            }}
          >
            {commentary || 'Add commentary'}
          </button>
        </td>
        <td className="qp-wide">
          <button
            type="button"
            className={`qp-commentary-preview qp-links-preview${links.length > 0 ? '' : ' is-empty'}`}
            aria-label={
              links.length > 0
                ? `Show ${entry.subcategoryId} links: ${describeCounts(links)}`
                : `Add ${entry.subcategoryId} link`
            }
            onClick={() => {
              onOpen();
              if (links.length === 0) setWantsLink(true);
            }}
          >
            {links.length > 0 ? <LinkCounts links={links} /> : 'Add link'}
          </button>
        </td>
      </tr>
      {isOpen && (
        <EntryDetail
          id={detailId}
          profile={profile}
          category={category}
          entry={entry}
          previous={previous}
          previousLabel={previousLabel}
          columns={columns}
          onChange={onChange}
          commentaryRef={commentaryRef}
          wantsLink={wantsLink}
          onLinkStarted={handleLinkStarted}
        />
      )}
    </>
  );
};

const QuarterScoring = ({ profile, quarter, initialCategory, initialFilter }) => {
  const updateEntry = useQuarterlyProfileStore((state) => state.updateEntry);
  const setQuarterCommentary = useQuarterlyProfileStore((state) => state.setQuarterCommentary);

  const key = periodKey(quarter);
  const previous = previousQuarter(profile.quarters, quarter);
  const previousLabel = previous && periodLabel(previous);
  const summary = summarizeQuarter(quarter);
  const columns = previous ? 6 : 5;
  const matches = matchFilters(profile, quarter);

  // The filter keeps the rows it matched when it was chosen, so a row does not
  // vanish the moment it gets a score or a link.
  const [filter, setFilter] = useState(() => {
    // The filter comes from the address bar, so it may be any text.
    const isKnown = Object.prototype.hasOwnProperty.call(matches, initialFilter);
    return isKnown && matches[initialFilter].length > 0 ? initialFilter : ALL;
  });
  const [filteredIds, setFilteredIds] = useState(matches[filter]);
  const [isImporting, setIsImporting] = useState(false);
  const isShown = ({ id }) => filteredIds.includes(id);
  const shownIds = CSF_CATEGORIES.filter(isShown).map(({ id }) => id);
  const rows = useOpenRows(shownIds, initialCategory ? [initialCategory] : []);

  const chooseFilter = (next) => {
    setFilteredIds(matches[next]);
    setFilter(next);
  };

  return (
    <div className="qp-stack">
      <div className="card qp-assess-summary">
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
          <p className="qp-muted">
            Scores run from 1 to 10. Above 8 is Too Much Security: the work is done at excessive
            cost. <Link to="/scoring">Scoring reference</Link>
          </p>
        </div>
        <div className="qp-summary-commentary">
          <label className="qp-label" htmlFor="qp-quarter-commentary">
            Overall commentary for {periodLabel(quarter)}
          </label>
          <textarea
            id="qp-quarter-commentary"
            className="qp-input"
            rows={2}
            placeholder="What improved or changed this quarter?"
            value={quarter.commentary}
            onChange={(e) => setQuarterCommentary(profile.id, key, e.target.value)}
          />
        </div>
      </div>

      <div className="qp-table-tools">
        <FilterGroup
          label="Show categories"
          value={filter}
          onChange={chooseFilter}
          options={[
            { id: ALL, label: 'All', count: CSF_CATEGORIES.length },
            { id: NOT_SCORED, label: 'Not scored', count: matches[NOT_SCORED].length },
            { id: NO_LINKS, label: 'No links', count: matches[NO_LINKS].length }
          ]}
        />
        <div className="page-actions">
          <button type="button" className="btn-terminal" onClick={() => setIsImporting(true)}>
            <Upload size={14} aria-hidden="true" /> Import links
          </button>
          <button type="button" className="btn-terminal" onClick={rows.toggleAll}>
            {rows.allOpen ? 'Collapse all' : 'Expand all'}
          </button>
        </div>
      </div>
      {isImporting && (
        <ImportLinksDialog profile={profile} quarter={quarter} onClose={() => setIsImporting(false)} />
      )}

      <div className="card qp-table-card">
        <table className="table-professional qp-table qp-table-scoring">
          <caption className="sr-only">
            {profile.company} scores for {periodLabel(quarter)}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="qp-col-category">Category</th>
              <th scope="col" className="qp-wide">Assessed subcategory</th>
              <th scope="col" className="qp-col-score">Score</th>
              {previous && <th scope="col" className="qp-col-change">Since {previousLabel}</th>}
              <th scope="col" className="qp-wide">Commentary</th>
              <th scope="col" className="qp-wide qp-col-links">Links</th>
            </tr>
          </thead>
          {CSF_FUNCTIONS.map((fn) => {
            const categories = fn.categories.filter(isShown);
            if (categories.length === 0) return null;
            const { average, scored, total } = summary.functions[fn.id];
            return (
              <tbody key={fn.id}>
                <tr className="qp-group">
                  <th scope="rowgroup">{fn.name} ({fn.id})</th>
                  <td className="qp-wide qp-muted">{scored} of {total} scored</td>
                  <td className="qp-num">
                    {average === null ? '\u2013' : formatScore(average)}
                    <TooMuchFlag score={average} />
                  </td>
                  {previous && <td />}
                  <td className="qp-wide" />
                  <td className="qp-wide" />
                </tr>
                {categories.map((category) => (
                  <EntryRow
                    key={category.id}
                    profile={profile}
                    category={category}
                    entry={quarter.entries[category.id]}
                    previous={previous?.entries[category.id]}
                    previousLabel={previousLabel}
                    columns={columns}
                    isOpen={rows.isOpen(category.id)}
                    onToggle={() => rows.toggle(category.id)}
                    onOpen={() => rows.openRow(category.id)}
                    scrollOnMount={category.id === initialCategory}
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
