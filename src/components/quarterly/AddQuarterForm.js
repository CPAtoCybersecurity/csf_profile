import React, { useState } from 'react';
import toast from 'react-hot-toast';
import useQuarterlyProfileStore from '../../stores/quarterlyProfileStore';
import {
  findQuarter,
  nextPeriod,
  periodKey,
  periodLabel,
  selectionSource
} from '../../utils/quarterlyProfile';
import PeriodFields from './PeriodFields';

/** Add a quarter to a company, starting from the one after its latest. */
const AddQuarterForm = ({ profile, onAdded, onCancel }) => {
  const addQuarter = useQuarterlyProfileStore((state) => state.addQuarter);
  const [period, setPeriod] = useState(() =>
    nextPeriod(profile.quarters[profile.quarters.length - 1])
  );
  const target = { year: Number(period.year), quarter: period.quarter };
  const source = selectionSource(profile.quarters, target);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (findQuarter(profile, periodKey(target))) {
      toast.error(`${periodLabel(target)} already exists`);
      return;
    }
    const created = addQuarter(profile.id, target);
    if (!created) {
      toast.error('Enter a valid year');
      return;
    }
    onAdded(created);
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="dialog-body">
        <div className="qp-fields">
          <PeriodFields
            idPrefix="qp-add"
            year={period.year}
            quarter={period.quarter}
            onYearChange={(year) => setPeriod((p) => ({ ...p, year }))}
            onQuarterChange={(quarter) => setPeriod((p) => ({ ...p, quarter }))}
          />
        </div>
        {source && (
          <p className="qp-muted">
            Uses the subcategories selected in {periodLabel(source)}. Scores and commentary start blank.
          </p>
        )}
      </div>
      <div className="dialog-footer">
        <button type="button" className="btn-terminal" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-terminal btn-terminal-primary">Add quarter</button>
      </div>
    </form>
  );
};

export default AddQuarterForm;
