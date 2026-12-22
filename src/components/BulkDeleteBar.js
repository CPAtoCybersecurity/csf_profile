import React from 'react';
import { Trash2, X } from 'lucide-react';

/**
 * Selection strip for the record list pages. Appears only while rows are
 * selected and carries the one destructive action the pages share.
 */
const BulkDeleteBar = ({ count, onDelete, onClear, noun = 'item' }) => {
  if (!count) return null;

  const plural = count === 1 ? noun : `${noun}s`;

  return (
    <div className="flex items-center gap-3 px-4 py-2 bg-blue-50 border-b" data-testid="bulk-delete-bar">
      <span className="text-sm font-medium text-gray-700">
        {count} {plural} selected
      </span>
      <button
        type="button"
        onClick={onDelete}
        className="btn-terminal btn-terminal-danger"
        title={`Delete the ${count} selected ${plural}`}
      >
        <Trash2 size={14} />
        Delete {count}
      </button>
      <button
        type="button"
        onClick={onClear}
        className="btn-terminal"
        title="Clear selection"
      >
        <X size={14} />
        Clear
      </button>
    </div>
  );
};

export default BulkDeleteBar;
