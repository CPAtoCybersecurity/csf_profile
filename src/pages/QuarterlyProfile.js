import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';
import {
  comparePeriods,
  findQuarter,
  periodKey,
  periodLabel,
  previousQuarter
} from '../utils/quarterlyProfile';
import AddQuarterForm from '../components/quarterly/AddQuarterForm';
import CompanyForm from '../components/quarterly/CompanyForm';
import QuarterComparison from '../components/quarterly/QuarterComparison';
import QuarterScoring from '../components/quarterly/QuarterScoring';
import QuarterTrend from '../components/quarterly/QuarterTrend';
import '../components/quarterly/quarterly.css';

/**
 * Quarterly Profile — one CSF 2.0 profile per company per quarter: a selected
 * subcategory in each of the 22 categories, scored 1-10, with commentary, a
 * quarter-over-quarter comparison and a trend.
 *
 * The view, company and quarters live in the URL, so a view can be linked to.
 */

const VIEWS = [
  { id: 'assess', label: 'Assess' },
  { id: 'compare', label: 'Compare' },
  { id: 'trend', label: 'Trend' }
];

const mostRecent = (profiles) =>
  profiles.reduce((best, p) => (!best || p.lastModified > best.lastModified ? p : best), null);

const RenameForm = ({ profile, onDone }) => {
  const renameCompany = useQuarterlyProfileStore((state) => state.renameCompany);
  const [company, setCompany] = useState(profile.company);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!renameCompany(profile.id, company)) {
      toast.error('Enter a company name that is not already in use');
      return;
    }
    onDone();
  };

  return (
    <form className="qp-form" onSubmit={handleSubmit}>
      <div className="qp-form-grow">
        <label className="qp-label" htmlFor="qp-rename">Company name</label>
        <input
          id="qp-rename"
          className="qp-input"
          value={company}
          autoComplete="off"
          onChange={(e) => setCompany(e.target.value)}
        />
      </div>
      <button type="submit" className="btn-terminal btn-terminal-primary">Save name</button>
      <button type="button" className="btn-terminal" onClick={onDone}>Cancel</button>
    </form>
  );
};

const QuarterlyProfile = () => {
  const profiles = useQuarterlyProfileStore((state) => state.quarterlyProfiles);
  const deleteProfile = useQuarterlyProfileStore((state) => state.deleteProfile);
  const deleteQuarter = useQuarterlyProfileStore((state) => state.deleteQuarter);
  const [params, setParams] = useSearchParams();
  const [openForm, setOpenForm] = useState(null); // 'company' | 'rename' | 'quarter' | null
  const closeForm = () => setOpenForm(null);

  const profile = profiles.find((p) => p.id === params.get('company')) || mostRecent(profiles);

  if (!profile) {
    return (
      <div className="qp qp-stack">
        <div>
          <h1 className="qp-title">Quarterly Profile</h1>
          <p className="qp-intro">
            Score one CSF 2.0 subcategory in each of the 22 categories every quarter, record what
            changed, and compare quarters. Start with a company and its first quarter.
          </p>
        </div>
        <div className="card qp-panel">
          <CompanyForm onCreated={(created) => setParams({ company: created.id })} />
        </div>
      </div>
    );
  }

  const { quarters } = profile;
  const latest = quarters[quarters.length - 1];
  const view = VIEWS.some((v) => v.id === params.get('view')) ? params.get('view') : 'assess';
  const quarter = findQuarter(profile, params.get('quarter')) || latest;

  const requestedTo = findQuarter(profile, params.get('to'));
  const requestedFrom = findQuarter(profile, params.get('from'));
  const hasRequestedPair = requestedFrom && requestedTo && requestedFrom !== requestedTo;
  const to = hasRequestedPair ? requestedTo : latest;
  const from = hasRequestedPair ? requestedFrom : previousQuarter(quarters, latest);

  const updateParams = (updates) => {
    const next = new URLSearchParams(params);
    next.set('company', profile.id);
    Object.entries(updates).forEach(([key, value]) => next.set(key, value));
    setParams(next, { replace: true });
  };

  const openCompany = (id) => {
    closeForm();
    setParams({ company: id, view }, { replace: true });
  };

  const handlePeriodsChange = (fromKey, toKey) => {
    const [first, second] = [findQuarter(profile, fromKey), findQuarter(profile, toKey)].sort(comparePeriods);
    updateParams({ from: periodKey(first), to: periodKey(second) });
  };

  const handleDeleteCompany = () => {
    const count = quarters.length === 1 ? 'its 1 quarter' : `all ${quarters.length} of its quarters`;
    if (!window.confirm(`Delete ${profile.company} and ${count}? This cannot be undone.`)) return;
    closeForm();
    deleteProfile(profile.id);
    setParams({}, { replace: true });
  };

  const handleDeleteQuarter = () => {
    const label = periodLabel(quarter);
    if (!window.confirm(`Delete ${label} for ${profile.company}, with its scores and commentary? This cannot be undone.`)) return;
    deleteQuarter(profile.id, periodKey(quarter));
    setParams({ company: profile.id }, { replace: true });
  };

  return (
    <div className="qp qp-stack">
      <div className="qp-header">
        <h1 className="qp-title">Quarterly Profile</h1>
        <div className="qp-group-controls">
          <div>
            <label className="qp-label" htmlFor="qp-profile">Company</label>
            <select
              id="qp-profile"
              className="qp-input"
              value={profile.id}
              onChange={(e) => openCompany(e.target.value)}
            >
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}
            </select>
          </div>
          <button type="button" className="btn-terminal" onClick={() => setOpenForm('rename')}>
            <Pencil size={14} aria-hidden="true" /> Rename
          </button>
          <button type="button" className="btn-terminal btn-terminal-danger" onClick={handleDeleteCompany}>
            <Trash2 size={14} aria-hidden="true" /> Delete company
          </button>
          <button type="button" className="btn-terminal" onClick={() => setOpenForm('company')}>
            <Plus size={14} aria-hidden="true" /> New company
          </button>
        </div>
      </div>

      {openForm === 'company' && (
        <div className="card qp-panel">
          <CompanyForm
            onCancel={closeForm}
            onCreated={(created) => {
              closeForm();
              setParams({ company: created.id });
            }}
          />
        </div>
      )}
      {openForm === 'rename' && (
        <div className="card qp-panel">
          <RenameForm key={profile.id} profile={profile} onDone={closeForm} />
        </div>
      )}

      <div className="qp-bar">
        <div className="qp-tabs" role="group" aria-label="View">
          {VIEWS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="btn-terminal"
              aria-pressed={view === id}
              onClick={() => updateParams({ view: id })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="qp-group-controls">
          {view === 'assess' && (
            <>
              <div>
                <label className="qp-label" htmlFor="qp-quarter">Quarter</label>
                <select
                  id="qp-quarter"
                  className="qp-input"
                  value={periodKey(quarter)}
                  onChange={(e) => updateParams({ quarter: e.target.value })}
                >
                  {quarters.map((q) => (
                    <option key={periodKey(q)} value={periodKey(q)}>{periodLabel(q)}</option>
                  ))}
                </select>
              </div>
              {quarters.length > 1 && (
                <button type="button" className="btn-terminal btn-terminal-danger" onClick={handleDeleteQuarter}>
                  <Trash2 size={14} aria-hidden="true" /> Delete quarter
                </button>
              )}
            </>
          )}
          <button
            type="button"
            className="btn-terminal btn-terminal-primary"
            onClick={() => setOpenForm('quarter')}
          >
            <Plus size={14} aria-hidden="true" /> New quarter
          </button>
        </div>
      </div>

      {openForm === 'quarter' && (
        <div className="card qp-panel">
          <AddQuarterForm
            key={profile.id}
            profile={profile}
            onCancel={closeForm}
            onAdded={(created) => {
              closeForm();
              updateParams({ view: 'assess', quarter: periodKey(created) });
            }}
          />
        </div>
      )}

      {view === 'assess' && (
        <QuarterScoring key={`${profile.id}-${periodKey(quarter)}`} profile={profile} quarter={quarter} />
      )}
      {view === 'compare' &&
        (from ? (
          <QuarterComparison profile={profile} from={from} to={to} onPeriodsChange={handlePeriodsChange} />
        ) : (
          <p className="callout callout-info qp-callout">
            {profile.company} has one quarter so far. Add another to compare them.
          </p>
        ))}
      {view === 'trend' && <QuarterTrend profile={profile} />}
    </div>
  );
};

export default QuarterlyProfile;
