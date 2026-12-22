import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, GitCompareArrows, ListChecks } from 'lucide-react';
import useActiveProfile from '../hooks/useActiveProfile';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';
import useUIStore from '../stores/uiStore';
import {
  CHANGE,
  CSF_CATEGORIES,
  CSF_FUNCTIONS,
  MAX_SCORE,
  MIN_SCORE,
  buildTrend,
  comparePeriods,
  compareQuarters,
  currentPeriod,
  isTooMuch,
  periodKey,
  periodLabel,
  previousQuarter,
  summarizeQuarter
} from '../utils/quarterlyProfile';
import { formatScore } from '../utils/scoringScale';
import CompanyForm from '../components/quarterly/CompanyForm';
import CompanySelect from '../components/quarterly/CompanySelect';
import ScoreChange from '../components/quarterly/ScoreChange';
import TooMuchFlag from '../components/quarterly/TooMuchFlag';
import PageHeader from '../components/ui/PageHeader';
import '../components/quarterly/quarterly.css';

const MAX_MOVERS = 5;
const MAX_NOTES = 4;
const MAX_HISTORY = 8;

const barWidth = (score) => `${((score ?? 0) / MAX_SCORE) * 100}%`;

const quarterlyLink = (params) => `/quarterly?${new URLSearchParams(params)}`;

/** The newest quarter with any commentary, and what it says. */
const latestCommentary = (quarters) => {
  for (const quarter of [...quarters].sort((a, b) => comparePeriods(b, a))) {
    const overall = quarter.commentary.trim();
    const notes = CSF_CATEGORIES.flatMap((category) => {
      const text = quarter.entries[category.id].commentary.trim();
      return text ? [{ category, text }] : [];
    });
    if (overall || notes.length > 0) return { quarter, overall, notes };
  }
  return null;
};

/** Largest changes first, among rows with one of the given statuses. */
const largestChanges = (comparison, statuses) =>
  comparison.functions
    .flatMap((fn) => fn.rows)
    .filter((row) => statuses.includes(row.status))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.delta - b.delta)
    .slice(0, MAX_MOVERS);

const Welcome = () => {
  const navigate = useNavigate();
  return (
    <div className="page ov">
      <PageHeader
        title="Quarterly CSF profile"
        description="Score one subcategory in each of the 22 CSF 2.0 categories every quarter, then see what improved, what slipped and why."
      />
      <div className="card qp-inline-form">
        <h2 className="qp-heading">Start with a company and its first quarter</h2>
        <CompanyForm onCreated={(created) => navigate(quarterlyLink({ company: created.id }))} />
      </div>
      <p className="qp-muted ov-aside">
        Looking for the implementation-level assessments, controls and findings?{' '}
        <Link to="/dashboard">Open the detailed dashboard</Link>
      </p>
    </div>
  );
};

const OverallCard = ({ quarter, previous, comparison, summary, trend }) => {
  const { overall } = summary;
  const history = trend.slice(-MAX_HISTORY);
  const tooMuch = CSF_CATEGORIES.filter(({ id }) => isTooMuch(quarter.entries[id].score)).length;
  return (
    <section className="card ov-card" aria-labelledby="ov-overall">
      <h2 id="ov-overall" className="qp-heading">Overall score, {periodLabel(quarter)}</h2>
      <div className="ov-score">
        <span className="ov-score-value">{overall.average === null ? 'Not scored' : formatScore(overall.average)}</span>
        {overall.average !== null && <span className="qp-muted">on a {MIN_SCORE} to {MAX_SCORE} scale</span>}
      </div>
      <TooMuchFlag score={overall.average} />
      {comparison && (
        <p className="ov-change">
          <ScoreChange {...comparison.overall} />{' '}
          <span className="qp-muted">
            since {periodLabel(previous)}, across {comparison.overall.comparable} comparable{' '}
            {comparison.overall.comparable === 1 ? 'category' : 'categories'}
          </span>
        </p>
      )}
      <div className="qp-progress">
        <label htmlFor="ov-progress">{overall.scored} of {overall.total} categories scored</label>
        <progress id="ov-progress" value={overall.scored} max={overall.total} />
      </div>
      {tooMuch > 0 && (
        <p className="qp-too-much">
          <AlertTriangle size={12} aria-hidden="true" />
          {tooMuch} {tooMuch === 1 ? 'score' : 'scores'} above 8, Too Much Security
        </p>
      )}
      {comparison && (
        <dl className="qp-counts">
          <div><dt>Improved</dt><dd>{comparison.counts.up}</dd></div>
          <div><dt>Declined</dt><dd>{comparison.counts.down}</dd></div>
          <div><dt>No change</dt><dd>{comparison.counts.same}</dd></div>
          <div><dt>Involving Too Much Security</dt><dd>{comparison.counts.tooMuch}</dd></div>
        </dl>
      )}
      {history.length > 1 && (
        <div className="ov-history">
          <h3 className="qp-label">Overall by quarter</h3>
          <ol>
            {history.map((column) => (
              <li key={column.key}>
                <span>{column.summary.overall.average === null ? '\u2013' : formatScore(column.summary.overall.average)}</span>
                {isTooMuch(column.summary.overall.average) && (
                  <span className="qp-too-much" title="Too Much Security">
                    <AlertTriangle size={12} aria-hidden="true" />
                    <span className="sr-only">Too Much Security</span>
                  </span>
                )}
                <span className="ov-history-track" aria-hidden="true">
                  <span style={{ height: barWidth(column.summary.overall.average) }} />
                </span>
                <span className="qp-muted">{column.label}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
};

const FunctionsCard = ({ previous, comparison, summary }) => (
  <section className="card ov-card" aria-labelledby="ov-functions">
    <h2 id="ov-functions" className="qp-heading">Score by function</h2>
    <table className="table-professional qp-table ov-functions">
      <thead>
        <tr>
          <th scope="col">Function</th>
          <th scope="col" className="qp-wide"><span className="sr-only">Score as a bar</span></th>
          <th scope="col">Score</th>
          {comparison && <th scope="col">Since {periodLabel(previous)}</th>}
          <th scope="col" className="qp-wide">Scored</th>
        </tr>
      </thead>
      <tbody>
        {CSF_FUNCTIONS.map((fn, i) => {
          const { average, scored, total } = summary.functions[fn.id];
          const change = comparison?.functions[i];
          return (
            <tr key={fn.id}>
              <th scope="row">{fn.name} <span className="qp-muted">{fn.id}</span></th>
              <td className="qp-wide ov-bar-cell">
                <span className="ov-bar" aria-hidden="true"><span className={isTooMuch(average) ? 'is-too-much' : undefined} style={{ width: barWidth(average) }} /></span>
              </td>
              <td className="qp-num">
                <strong>{average === null ? '\u2013' : formatScore(average)}</strong>
                <TooMuchFlag score={average} />
              </td>
              {change && (
                <td>
                  <ScoreChange {...change} />
                  {change.comparable > 0 && change.comparable < scored && (
                    <div className="qp-muted ov-basis">
                      {formatScore(change.from)} {'\u2192'} {formatScore(change.to)} in {change.comparable} comparable
                    </div>
                  )}
                </td>
              )}
              <td className="qp-wide qp-muted qp-num">{scored} of {total}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
    {comparison && comparison.overall.comparable < comparison.overall.total && (
      <p className="qp-muted ov-footnote">
        Changes compare only the categories scored in both quarters against the same subcategory.
      </p>
    )}
  </section>
);

const ChangeList = ({ profile, rows }) => (
  <ul className="ov-list">
    {rows.map((row) => (
      <li key={row.category.id}>
        <div className="ov-list-row">
          <Link to={quarterlyLink({ company: profile.id, category: row.category.id })}>
            <strong>{row.category.id}</strong> {row.category.name}
          </Link>
          <span className="qp-num">
            <span className="qp-muted">{row.from.score} {'\u2192'} {row.to.score}</span>{' '}
            <ScoreChange status={row.status} delta={row.delta} from={row.from.score} to={row.to.score} />
          </span>
        </div>
        {row.notes[0] && <p className="ov-snippet">{row.notes[0].text}</p>}
      </li>
    ))}
  </ul>
);

const MoversCard = ({ profile, previous, comparison }) => {
  const movers = comparison ? largestChanges(comparison, [CHANGE.UP, CHANGE.DOWN]) : [];
  const tooMuch = comparison ? largestChanges(comparison, [CHANGE.TOO_MUCH]) : [];
  return (
    <section className="card ov-card" aria-labelledby="ov-movers">
      <h2 id="ov-movers" className="qp-heading">
        Biggest movers{previous && ` since ${periodLabel(previous)}`}
      </h2>
      {movers.length === 0 ? (
        <p className="qp-muted">
          {comparison
            ? 'No category has improved or declined yet. Changes appear here as you score this quarter.'
            : 'Changes appear here once there is a second quarter to compare.'}
        </p>
      ) : (
        <ChangeList profile={profile} rows={movers} />
      )}
      {tooMuch.length > 0 && (
        <>
          <h3 className="qp-label ov-subheading">Involving Too Much Security, above 8</h3>
          <ChangeList profile={profile} rows={tooMuch} />
        </>
      )}
      {comparison && (
        <Link className="ov-more" to={quarterlyLink({ company: profile.id, view: 'compare' })}>
          Full comparison <ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
    </section>
  );
};

const UnscoredCard = ({ profile, quarter }) => {
  const unscored = CSF_CATEGORIES.filter(({ id }) => quarter.entries[id].score === null);
  return (
    <section className="card ov-card" aria-labelledby="ov-unscored">
      <h2 id="ov-unscored" className="qp-heading">
        Not scored in {periodLabel(quarter)} <span className="qp-muted">{unscored.length}</span>
      </h2>
      {unscored.length === 0 ? (
        <p className="qp-muted">All {CSF_CATEGORIES.length} categories are scored.</p>
      ) : (
        <>
          <ul className="ov-list ov-list-compact">
            {unscored.map((category) => (
              <li key={category.id}>
                <Link to={quarterlyLink({ company: profile.id, category: category.id })}>
                  <strong>{category.id}</strong> {category.name}
                </Link>
              </li>
            ))}
          </ul>
          <Link className="ov-more" to={quarterlyLink({ company: profile.id, filter: 'unscored' })}>
            Score {unscored.length === 1 ? 'it' : 'these'} now <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </>
      )}
    </section>
  );
};

const CommentaryCard = ({ profile }) => {
  const latest = latestCommentary(profile.quarters);
  return (
    <section className="card ov-card" aria-labelledby="ov-commentary">
      <h2 id="ov-commentary" className="qp-heading">
        Latest commentary{latest && `, ${periodLabel(latest.quarter)}`}
      </h2>
      {!latest ? (
        <p className="qp-muted">Notes on what improved or changed appear here.</p>
      ) : (
        <>
          {latest.overall && <p className="qp-note ov-lead">{latest.overall}</p>}
          <ul className="ov-list">
            {latest.notes.slice(0, MAX_NOTES).map(({ category, text }) => (
              <li key={category.id}>
                <Link
                  to={quarterlyLink({
                    company: profile.id,
                    quarter: periodKey(latest.quarter),
                    category: category.id
                  })}
                >
                  <strong>{category.id}</strong> {category.name}
                </Link>
                <p className="ov-snippet">{text}</p>
              </li>
            ))}
          </ul>
          {latest.notes.length > MAX_NOTES && (
            <Link
              className="ov-more"
              to={quarterlyLink({ company: profile.id, quarter: periodKey(latest.quarter) })}
            >
              {latest.notes.length - MAX_NOTES} more <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </>
      )}
    </section>
  );
};

/** The landing page: where a company stands this quarter and what moved. */
const Overview = () => {
  const navigate = useNavigate();
  const { profiles, profile } = useActiveProfile();
  const setActiveProfileId = useUIStore((state) => state.setActiveProfileId);
  const addQuarter = useQuarterlyProfileStore((state) => state.addQuarter);

  if (!profile) return <Welcome />;

  const { quarters } = profile;
  const quarter = quarters[quarters.length - 1];
  const previous = previousQuarter(quarters, quarter);
  const comparison = previous && compareQuarters(quarters, previous, quarter);
  const summary = summarizeQuarter(quarter);
  const now = currentPeriod();
  const isBehind = comparePeriods(now, quarter) > 0;

  const startCurrentQuarter = () => {
    const created = addQuarter(profile.id, now);
    if (created) navigate(quarterlyLink({ company: profile.id, quarter: periodKey(created) }));
  };

  return (
    <div className="page ov">
      <PageHeader
        title={profile.company}
        description={`CSF 2.0 profile for ${periodLabel(quarter)}${previous ? `, compared with ${periodLabel(previous)}` : ''}`}
      >
        {profiles.length > 1 && (
          <CompanySelect profiles={profiles} value={profile.id} onChange={setActiveProfileId} />
        )}
        {previous && (
          <Link className="btn-terminal" to={quarterlyLink({ company: profile.id, view: 'compare' })}>
            <GitCompareArrows size={15} aria-hidden="true" /> Compare quarters
          </Link>
        )}
        <Link className="btn-terminal btn-terminal-primary" to={quarterlyLink({ company: profile.id })}>
          <ListChecks size={15} aria-hidden="true" /> Assess {periodLabel(quarter)}
        </Link>
      </PageHeader>

      {isBehind && (
        <div className="callout callout-info ov-callout">
          <p>{periodLabel(now)} has not been started. It will use the same subcategories as {periodLabel(quarter)}.</p>
          <button type="button" className="btn-terminal" onClick={startCurrentQuarter}>
            Start {periodLabel(now)}
          </button>
        </div>
      )}

      <div className="ov-grid ov-grid-top">
        <OverallCard
          quarter={quarter}
          previous={previous}
          comparison={comparison}
          summary={summary}
          trend={buildTrend(quarters)}
        />
        <FunctionsCard previous={previous} comparison={comparison} summary={summary} />
      </div>
      <div className="ov-grid ov-grid-bottom">
        <MoversCard profile={profile} previous={previous} comparison={comparison} />
        <CommentaryCard profile={profile} />
        <UnscoredCard profile={profile} quarter={quarter} />
      </div>
    </div>
  );
};

export default Overview;
