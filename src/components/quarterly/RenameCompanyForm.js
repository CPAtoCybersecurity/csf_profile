import React, { useState } from 'react';
import toast from 'react-hot-toast';
import useQuarterlyProfileStore from '../../stores/quarterlyProfileStore';

const RenameCompanyForm = ({ profile, onDone }) => {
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
    <form onSubmit={handleSubmit}>
      <div className="dialog-body">
        <label className="qp-label" htmlFor="qp-rename">Company name</label>
        <input
          id="qp-rename"
          className="qp-input"
          value={company}
          autoComplete="off"
          data-autofocus
          onChange={(e) => setCompany(e.target.value)}
        />
      </div>
      <div className="dialog-footer">
        <button type="button" className="btn-terminal" onClick={onDone}>Cancel</button>
        <button type="submit" className="btn-terminal btn-terminal-primary">Save name</button>
      </div>
    </form>
  );
};

export default RenameCompanyForm;
