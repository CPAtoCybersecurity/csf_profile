import React, { useState } from 'react';
import toast from 'react-hot-toast';
import useQuarterlyProfileStore from '../../stores/quarterlyProfileStore';
import { currentPeriod } from '../../utils/quarterlyProfile';
import PeriodFields from './PeriodFields';

/** Start tracking a company with its first quarter. */
const CompanyForm = ({ onCreated, onCancel }) => {
  const createProfile = useQuarterlyProfileStore((state) => state.createProfile);
  const [company, setCompany] = useState('');
  const [period, setPeriod] = useState(currentPeriod);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!company.trim()) {
      toast.error('Enter a company name');
      return;
    }
    const profile = createProfile({ company, year: Number(period.year), quarter: period.quarter });
    if (!profile) {
      toast.error('That company already has a profile, or the year is not valid');
      return;
    }
    onCreated(profile);
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="dialog-body">
        <div className="qp-fields">
          <div className="qp-field-wide">
            <label className="qp-label" htmlFor="qp-company">Company</label>
            <input
              id="qp-company"
              className="qp-input"
              value={company}
              autoComplete="off"
              data-autofocus
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>
          <PeriodFields
            idPrefix="qp-first"
            year={period.year}
            quarter={period.quarter}
            onYearChange={(year) => setPeriod((p) => ({ ...p, year }))}
            onQuarterChange={(quarter) => setPeriod((p) => ({ ...p, quarter }))}
          />
        </div>
      </div>
      <div className="dialog-footer">
        {onCancel && <button type="button" className="btn-terminal" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn-terminal btn-terminal-primary">Create profile</button>
      </div>
    </form>
  );
};

export default CompanyForm;
