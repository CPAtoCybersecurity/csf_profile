import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import useActiveProfile from '../hooks/useActiveProfile';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';
import useUIStore from '../stores/uiStore';
import {
  comparePeriods,
  findQuarter,
  periodKey,
  periodLabel,
  previousQuarter
} from '../utils/quarterlyProfile';
import AddQuarterForm from '../components/quarterly/AddQuarterForm';
import CompanyForm from '../components/quarterly/CompanyForm';
import CompanySelect from '../components/quarterly/CompanySelect';
import QuarterComparison from '../components/quarterly/QuarterComparison';
import QuarterScoring from '../components/quarterly/QuarterScoring';
import QuarterTrend from '../components/quarterly/QuarterTrend';
import RenameCompanyForm from '../components/quarterly/RenameCompanyForm';
import ActionMenu from '../components/ui/ActionMenu';
import Dialog from '../components/ui/Dialog';
import FilterGroup from '../components/ui/FilterGroup';
import PageHeader from '../components/ui/PageHeader';
import { confirmAction } from '../components/ui/confirm';
import '../components/quarterly/quarterly.css';

/**
 * One CSF 2.0 profile per company per quarter: a selected subcategory in each of
 * the 22 categories, scored 1-10, with commentary, a quarter-over-quarter
 * comparison and a trend.
 *
 * The view, company and quarters live in the URL, so a view can be linked to.
 */

const VIEWS = [
  { id: 'assess', label: 'Assess', title: 'Quarterly assessment' },
  { id: 'compare', label: 'Compare', title: 'Quarterly comparison' },
  { id: 'trend', label: 'Trend', title: 'Quarterly trend' }
];

const QuarterlyProfile = () => {
  const { profiles, profile } = useActiveProfile();
  const setActiveProfileId = useUIStore((state) => state.setActiveProfileId);
  const deleteProfile = useQuarterlyProfileStore((state) => state.deleteProfile);
  const deleteQuarter = useQuarterlyProfileStore((state) => state.deleteQuarter);
  const [params, setParams] = useSearchParams();
  const [openForm, setOpenForm] = useState(null); // 'company' | 'rename' | 'quarter' | null
  const closeForm = () => setOpenForm(null);
  const hasProfile = Boolean(profile);

  useEffect(() => {
    if (!hasProfile) return undefined;
    const openNewQuarter = () => setOpenForm('quarter');
    window.addEventListener('keyboard-new-item', openNewQuarter);
    return () => window.removeEventListener('keyboard-new-item', openNewQuarter);
  }, [hasProfile]);

  const view = VIEWS.find((v) => v.id === params.get('view')) || VIEWS[0];

  if (!profile) {
    return (
      <div className="page">
        <PageHeader
          title={view.title}
          description="Score one CSF 2.0 subcategory in each of the 22 categories every quarter, record what changed, and compare quarters. Start with a company and its first quarter."
        />
        <div className="card qp-inline-form">
          <CompanyForm onCreated={(created) => setParams({ company: created.id })} />
        </div>
      </div>
    );
  }

  const { quarters } = profile;
  const latest = quarters[quarters.length - 1];
  const quarter = findQuarter(profile, params.get('quarter')) || latest;

  const requestedTo = findQuarter(profile, params.get('to'));
  const requestedFrom = findQuarter(profile, params.get('from'));
  const hasRequestedPair = requestedFrom && requestedTo && requestedFrom !== requestedTo;
  const to = hasRequestedPair ? requestedTo : latest;
  const from = hasRequestedPair ? requestedFrom : previousQuarter(quarters, latest);

  const updateParams = (updates) => {
    const next = new URLSearchParams(params);
    // These open a row or filter once, when a link is followed.
    next.delete('category');
    next.delete('filter');
    next.set('company', profile.id);
    Object.entries(updates).forEach(([key, value]) => next.set(key, value));
    setParams(next, { replace: true });
  };

  const handlePeriodsChange = (fromKey, toKey) => {
    const [first, second] = [findQuarter(profile, fromKey), findQuarter(profile, toKey)].sort(comparePeriods);
    updateParams({ from: periodKey(first), to: periodKey(second) });
  };

  const handleDeleteCompany = async () => {
    const count = quarters.length === 1 ? 'its 1 quarter' : `all ${quarters.length} of its quarters`;
    const confirmed = await confirmAction({
      title: `Delete ${profile.company}?`,
      message: `This deletes the company and ${count}, with every score, comment and link. It cannot be undone.`,
      confirmLabel: 'Delete company'
    });
    if (!confirmed) return;
    deleteProfile(profile.id);
    setActiveProfileId(null);
    setParams({}, { replace: true });
  };

  const handleDeleteQuarter = async () => {
    const label = periodLabel(quarter);
    const confirmed = await confirmAction({
      title: `Delete ${label}?`,
      message: `This deletes the ${label} scores and commentary for ${profile.company}. It cannot be undone.`,
      confirmLabel: 'Delete quarter'
    });
    if (!confirmed) return;
    deleteQuarter(profile.id, periodKey(quarter));
    setParams({ company: profile.id }, { replace: true });
  };

  const menuItems = [
    { label: 'New company', Icon: Building2, onSelect: () => setOpenForm('company') },
    { label: 'Rename company', Icon: Pencil, onSelect: () => setOpenForm('rename') },
    ...(view.id === 'assess' && quarters.length > 1
      ? [{ label: `Delete ${periodLabel(quarter)}`, Icon: Trash2, danger: true, onSelect: handleDeleteQuarter }]
      : []),
    { label: 'Delete company', Icon: Trash2, danger: true, onSelect: handleDeleteCompany }
  ];

  return (
    <div className="page qp">
      <PageHeader title={view.title}>
        <CompanySelect
          profiles={profiles}
          value={profile.id}
          onChange={(id) => setParams({ company: id, view: view.id }, { replace: true })}
        />
        <button type="button" className="btn-terminal btn-terminal-primary" onClick={() => setOpenForm('quarter')}>
          <Plus size={15} aria-hidden="true" /> New quarter
        </button>
        <ActionMenu label="More actions" items={menuItems} />
      </PageHeader>

      <div className="qp-bar">
        <FilterGroup label="View" options={VIEWS.map(({ id, label }) => ({ id, label }))} value={view.id} onChange={(id) => updateParams({ view: id })} />
        {view.id === 'assess' && (
          <div className="qp-inline-field">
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
        )}
      </div>

      {view.id === 'assess' && (
        <QuarterScoring
          key={`${profile.id}-${periodKey(quarter)}`}
          profile={profile}
          quarter={quarter}
          initialCategory={params.get('category')}
          initialFilter={params.get('filter')}
        />
      )}
      {view.id === 'compare' &&
        (from ? (
          <QuarterComparison
            key={`${profile.id}-${periodKey(from)}-${periodKey(to)}`}
            profile={profile}
            from={from}
            to={to}
            onPeriodsChange={handlePeriodsChange}
          />
        ) : (
          <p className="callout callout-info qp-callout">
            {profile.company} has one quarter so far. Add another to compare them.
          </p>
        ))}
      {view.id === 'trend' && <QuarterTrend profile={profile} />}

      {openForm === 'company' && (
        <Dialog title="New company" description="Start a quarterly profile with its first quarter." onClose={closeForm}>
          <CompanyForm
            onCancel={closeForm}
            onCreated={(created) => {
              closeForm();
              setParams({ company: created.id });
            }}
          />
        </Dialog>
      )}
      {openForm === 'rename' && (
        <Dialog title="Rename company" onClose={closeForm} size="sm">
          <RenameCompanyForm profile={profile} onDone={closeForm} />
        </Dialog>
      )}
      {openForm === 'quarter' && (
        <Dialog title={`New quarter for ${profile.company}`} onClose={closeForm} size="sm">
          <AddQuarterForm
            profile={profile}
            onCancel={closeForm}
            onAdded={(created) => {
              closeForm();
              updateParams({ view: 'assess', quarter: periodKey(created) });
            }}
          />
        </Dialog>
      )}
    </div>
  );
};

export default QuarterlyProfile;
