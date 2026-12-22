import React from 'react';

const Pagination = ({ page, totalPages, onChange }) => (
  <nav className="pagination" aria-label="Pages">
    <button type="button" className="btn-terminal" onClick={() => onChange(page - 1)} disabled={page <= 1}>
      Previous
    </button>
    <span>Page {page} of {Math.max(totalPages, 1)}</span>
    <button type="button" className="btn-terminal" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>
      Next
    </button>
  </nav>
);

export default Pagination;
