import React from 'react';
import Dialog from './ui/Dialog';

/**
 * AssessmentPicker
 *
 * The selection step in front of every export that would otherwise take the
 * whole store. Opens with everything selected, so confirming without touching
 * anything reproduces the historical export-everything behaviour exactly.
 *
 * @param {boolean} isOpen
 * @param {string} [title]
 * @param {string} [description]
 * @param {Array} assessments - [{ id, name, scopeIds }]
 * @param {Function} onCancel
 * @param {Function} onConfirm - called with the selected id array
 * @param {string} [confirmLabel]
 */
const AssessmentPicker = ({
  isOpen,
  title = 'Choose assessments to export',
  description,
  assessments = [],
  onCancel,
  onConfirm,
  confirmLabel = 'Export'
}) => {
  const [selectedIds, setSelectedIds] = React.useState([]);

  // Reopening always resets to "everything selected" — a picker that
  // remembered a narrow prior selection is how someone ships a one-assessment
  // file believing it is their backup.
  React.useEffect(() => {
    if (!isOpen) return;
    setSelectedIds(assessments.map((a) => a.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const total = assessments.length;
  const selectedCount = selectedIds.length;
  const noneSelected = selectedCount === 0;
  const isSubset = selectedCount > 0 && selectedCount < total;

  const toggle = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (noneSelected) return;
    // A full selection reports null, not the id list: downstream that means
    // "no narrowing", which keeps the default export byte-identical.
    onConfirm?.(selectedCount === total ? null : selectedIds);
  };

  return (
    <Dialog title={title} description={description} onClose={() => onCancel?.()} data-testid="assessment-picker">
        <form onSubmit={handleSubmit}>
          <div className="dialog-body">
            {/* Bulk controls + live count */}
            <div className="flex items-center justify-between mb-2">
              <span
                className="text-sm font-medium text-gray-700 dark:text-gray-200"
                data-testid="assessment-picker-count"
              >
                {selectedCount} of {total} selected
              </span>
              <span className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds(assessments.map((a) => a.id))}
                  className="btn-terminal"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="btn-terminal"
                >
                  Clear
                </button>
              </span>
            </div>

            {/* Pick list */}
            <div
              className="overflow-y-auto max-h-72 border border-gray-200 dark:border-gray-700 rounded-lg"
              style={{ overflowY: 'auto', maxHeight: '18rem' }}
            >
              {total === 0 ? (
                <p className="text-sm text-gray-600 dark:text-gray-300 p-3">
                  No assessments to export yet.
                </p>
              ) : (
                assessments.map((a) => (
                  <label
                    key={a.id}
                    className="flex items-start gap-2 p-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700"
                    style={{ cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(a.id)}
                      onChange={() => toggle(a.id)}
                      style={{ marginTop: '0.2rem' }}
                    />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium text-gray-900 dark:text-white">
                        {a.name}
                      </span>
                      <span className="block text-xs text-gray-600 dark:text-gray-400">
                        {(a.scopeIds || []).length} scoped item
                        {(a.scopeIds || []).length === 1 ? '' : 's'}
                      </span>
                    </span>
                  </label>
                ))
              )}
            </div>

            {isSubset ? (
              <p
                className="text-xs text-gray-600 dark:text-gray-400 mt-2"
                data-testid="assessment-picker-subset-note"
              >
                Partial export: findings and evidence artifacts belonging to the
                assessments you left out are excluded, and the filename is marked
                <span className="font-medium"> _subset</span> so it is not mistaken
                for a full backup. Records that belong to no assessment at all,
                and org-level data (systems, metrics, the control catalogue),
                still ride along.
              </p>
            ) : null}
          </div>

          <div className="dialog-footer">
            <button type="button" onClick={onCancel} className="btn-terminal">Cancel</button>
            <button type="submit" disabled={noneSelected} className="btn-terminal btn-terminal-primary">
              {confirmLabel}
            </button>
          </div>
        </form>
    </Dialog>
  );
};

export default AssessmentPicker;
