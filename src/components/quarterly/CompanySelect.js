import React from 'react';

const CompanySelect = ({ profiles, value, onChange }) => (
  <div className="qp-inline-field">
    <label className="qp-label" htmlFor="qp-profile">Company</label>
    <select id="qp-profile" className="qp-input" value={value} onChange={(e) => onChange(e.target.value)}>
      {profiles.map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}
    </select>
  </div>
);

export default CompanySelect;
