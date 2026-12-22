import React, { useState, useMemo } from 'react';
import { Download, Trash2, History } from 'lucide-react';
import useAuditLogStore from '../stores/auditLogStore';
// Action labels/colors + timestamp formatting are shared with the per-record
// History tab (RecordPanel) — one home in utils/auditActions.js.
import { ACTION_META, ACTION_OPTIONS, formatAuditTimestamp as formatTimestamp } from '../utils/auditActions';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import SearchInput from '../components/ui/SearchInput';
import { confirmAction } from '../components/ui/confirm';

const ActionBadge = ({ action }) => {
  const meta = ACTION_META[action] || { label: action, color: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${meta.color}`}>
      {meta.label}
    </span>
  );
};

const AuditLog = () => {
  const entries = useAuditLogStore((state) => state.entries);
  const clearLog = useAuditLogStore((state) => state.clearLog);
  const exportCSV = useAuditLogStore((state) => state.exportCSV);

  const [actionFilter, setActionFilter] = useState('');
  const [entitySearch, setEntitySearch] = useState('');

  const filtered = useMemo(() => {
    let result = entries;
    if (actionFilter) result = result.filter(e => e.action === actionFilter);
    if (entitySearch.trim()) {
      const term = entitySearch.trim().toLowerCase();
      result = result.filter(e => e.entity?.toLowerCase().includes(term));
    }
    return result;
  }, [entries, actionFilter, entitySearch]);

  const handleClear = async () => {
    const confirmed = await confirmAction({
      title: 'Clear the history?',
      message: `All ${entries.length} entries will be deleted. Backups do not include the history, so export it to CSV first if you need to keep it.`,
      confirmLabel: 'Clear history'
    });
    if (confirmed) clearLog();
  };

  const clearFilters = () => {
    setActionFilter('');
    setEntitySearch('');
  };

  return (
    <div className="page">
      <PageHeader
        title="History"
        description={`Changes to assessments, controls and profiles. ${
          filtered.length !== entries.length
            ? `Showing ${filtered.length} of ${entries.length} entries.`
            : `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}.`
        }`}
      >
        <button type="button" onClick={exportCSV} disabled={entries.length === 0} className="btn-terminal">
          <Download size={14} />
          Export CSV
        </button>
        <button type="button" onClick={handleClear} disabled={entries.length === 0} className="btn-terminal">
          <Trash2 size={14} />
          Clear history
        </button>
      </PageHeader>

      <div className="list-toolbar">
        <SearchInput value={entitySearch} onChange={setEntitySearch} placeholder="Search entity" />
        <select
          value={actionFilter}
          onChange={e => setActionFilter(e.target.value)}
          className="field"
          aria-label="Action"
        >
          {ACTION_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        {(actionFilter || entitySearch) && (
          <button type="button" onClick={clearFilters} className="btn-terminal">Clear filters</button>
        )}
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0 }}>
        {entries.length === 0 ? (
          <EmptyState
            icon={History}
            title="No history yet"
            description="Changes to assessments and quarterly profiles are recorded here automatically."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="search"
            title="No entries match your filters"
            onAction={clearFilters}
            actionLabel="Clear filters"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-professional">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-750">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    Timestamp
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    Action
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400">
                    Entity
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400">
                    Field
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400">
                    Change
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400">
                    User
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {filtered.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                  >
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400 whitespace-nowrap text-xs font-mono">
                      {formatTimestamp(entry.timestamp)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <ActionBadge action={entry.action} />
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200 font-medium max-w-xs truncate">
                      {entry.entity || '—'}
                    </td>
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                      {entry.field || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {entry.oldValue != null || entry.newValue != null ? (
                        <span className="flex items-center gap-1.5 text-xs">
                          {entry.oldValue != null && (
                            <span className="px-1.5 py-0.5 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 rounded font-mono">
                              {entry.oldValue}
                            </span>
                          )}
                          {entry.oldValue != null && entry.newValue != null && (
                            <span className="text-gray-400">→</span>
                          )}
                          {entry.newValue != null && (
                            <span className="px-1.5 py-0.5 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded font-mono">
                              {entry.newValue}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400 whitespace-nowrap text-xs">
                      {entry.user || 'System'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AuditLog;
