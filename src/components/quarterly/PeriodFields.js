import React from 'react';
import { MAX_YEAR, MIN_YEAR, QUARTERS } from '../../utils/quarterlyProfile';

/** Year and quarter inputs shared by the new-company and add-quarter forms. */
const PeriodFields = ({ idPrefix, year, quarter, onYearChange, onQuarterChange }) => (
  <>
    <div>
      <label className="qp-label" htmlFor={`${idPrefix}-year`}>Year</label>
      <input
        id={`${idPrefix}-year`}
        className="qp-input"
        type="number"
        min={MIN_YEAR}
        max={MAX_YEAR}
        step="1"
        required
        value={year}
        onChange={(e) => onYearChange(e.target.value)}
      />
    </div>
    <div>
      <label className="qp-label" htmlFor={`${idPrefix}-quarter`}>Quarter</label>
      <select
        id={`${idPrefix}-quarter`}
        className="qp-input"
        value={quarter}
        onChange={(e) => onQuarterChange(Number(e.target.value))}
      >
        {QUARTERS.map((q) => <option key={q} value={q}>Q{q}</option>)}
      </select>
    </div>
  </>
);

export default PeriodFields;
