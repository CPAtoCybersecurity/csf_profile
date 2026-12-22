import React from 'react';

/**
 * One choice from a short list, shown as buttons with an optional count.
 * options: [{ id, label, count }]
 */
const FilterGroup = ({ label, options, value, onChange }) => (
  <div className="filter-group" role="group" aria-label={label}>
    {options.map(({ id, label: optionLabel, count }) => (
      <button
        key={id}
        type="button"
        className="filter-option"
        aria-pressed={value === id}
        disabled={count === 0 && value !== id}
        onClick={() => onChange(id)}
      >
        {optionLabel}
        {count !== undefined && <span className="filter-count">{count}</span>}
      </button>
    ))}
  </div>
);

export default FilterGroup;
