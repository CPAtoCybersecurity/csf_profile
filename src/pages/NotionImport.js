import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ExternalLink, Import, RefreshCw } from 'lucide-react';
import useControlsStore from '../stores/controlsStore';
import useNotionStore from '../stores/notionStore';
import useRequirementsStore from '../stores/requirementsStore';
import useUserStore from '../stores/userStore';
import { formatAuditTimestamp } from '../utils/auditActions';
import { sanitizeExternalUrl } from '../utils/externalLinks';
import { CHANGE_KINDS, SYNC_FIELDS, buildSyncPlan, changeKey, isReadableProperty } from '../utils/notionSync';

const KIND_BADGES = { add: 'badge-success', update: 'badge-info', conflict: 'badge-warning', kept: 'badge-neutral' };

const count = (n, singular, plural = `${singular}s`) => `${n} ${n === 1 ? singular : plural}`;

// The result of a click appears below the fold, so bring it into view.
const scrollIntoViewRef = (element) => element?.scrollIntoView?.({ block: 'start' });

const Section = ({ title, description, action, children, sectionRef }) => (
  <section className="card mb-4" ref={sectionRef}>
    <div className="card-header flex items-center justify-between gap-2">
      <div>
        <h2 className="settings-section-title">{title}</h2>
        {description && <p className="settings-section-desc">{description}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const NotionLink = ({ url, children }) => {
  const href = sanitizeExternalUrl(url);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
    >
      <ExternalLink size={12} />
      {children}
    </a>
  );
};

const SetupSteps = () => (
  <ol className="text-sm space-y-2" style={{ listStyle: 'decimal', paddingLeft: '1.25rem' }}>
    <li>
      In the{' '}
      <a href="https://app.notion.com/developers/connections" target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 underline">Notion developer portal</a>,
      {' '}create an internal connection. Read content is the only capability it needs, plus user information with email addresses if your owners are Notion people.
    </li>
    <li>Copy its API token into <code>NOTION_TOKEN</code> in the <code>.env</code> file next to the app, never into this page.</li>
    <li>In the same file, set <code>NOTION_ACCESS_KEY</code> to a random password of at least 20 characters. This page asks for it once the backend is restarted with <code>node server/index.js</code>.</li>
    <li>In Notion, open the database with your subcategories, choose ••• then Add connections, and pick your connection.</li>
  </ol>
);

const AccessKeyForm = ({ onSubmit }) => {
  const [key, setKey] = useState('');
  const [error, setError] = useState(null);
  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      setError(null);
      onSubmit(key.trim());
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <form className="mt-2" onSubmit={handleSubmit}>
      <label htmlFor="notion-access-key" className="text-sm font-medium">Access key</label>
      <div className="flex items-center gap-2 mt-1">
        <input
          id="notion-access-key"
          type="password"
          autoComplete="off"
          className="w-full p-2 border rounded"
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        <button type="submit" className="btn-terminal btn-terminal-primary" disabled={!key.trim()}>Connect</button>
      </div>
      <p className="text-xs text-gray-500 mt-1">Remembered until you close this browser tab.</p>
      {error && <p className="text-sm mt-1" role="alert">{error}</p>}
    </form>
  );
};

const Connection = ({ status, onCheck, onAccessKey }) => {
  let message = 'Checking the connection…';
  if (!status.checking) {
    if (status.connected) message = `Connected to ${status.workspace || 'Notion'}. The app only reads from Notion.`;
    else message = status.error || 'The backend has no Notion token yet.';
  }
  return (
    <Section
      title="Connection"
      action={(
        <button type="button" className="btn-terminal" onClick={onCheck} disabled={status.checking}>
          <RefreshCw size={14} /> Check again
        </button>
      )}
    >
      <p className="text-sm" role="status">{message}</p>
      {status.needsKey && !status.checking && <AccessKeyForm onSubmit={onAccessKey} />}
      {!status.checking && !status.connected && !status.needsKey && <div className="mt-2"><SetupSteps /></div>}
    </Section>
  );
};

const MappingTable = ({ database, mapping, onChange, disabled }) => (
  <table className="min-w-full text-sm">
    <thead>
      <tr className="text-left text-xs text-gray-500">
        <th className="py-1">App field</th>
        <th className="py-1">Notion property</th>
      </tr>
    </thead>
    <tbody>
      {SYNC_FIELDS.map(({ key, label, required, hint }) => (
        <tr key={key}>
          <td className="py-1 pr-4">
            <label htmlFor={`notion-map-${key}`}>{label}{required && ' (required)'}</label>
            {hint && <div className="text-xs text-gray-500">{hint}</div>}
          </td>
          <td className="py-1">
            <select
              id={`notion-map-${key}`}
              className="w-full p-2 border rounded"
              value={mapping[key]?.id || ''}
              onChange={(e) => onChange(key, e.target.value)}
              disabled={disabled}
            >
              <option value="">{required ? 'Choose a property' : "Don't import"}</option>
              {database.properties.map((property) => (
                <option key={property.id} value={property.id} disabled={!isReadableProperty(property)}>
                  {property.name}{isReadableProperty(property) ? '' : ` (${property.type}: not supported)`}
                </option>
              ))}
            </select>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

const Value = ({ text }) => (
  text
    ? <div className="whitespace-pre-wrap" style={{ maxHeight: '6rem', overflow: 'auto' }}>{text}</div>
    : <span className="text-gray-500">(empty)</span>
);

const ItemRows = ({ item, changes, included, onInclude, isApproved, onApprove }) => (
  <>
    <tr>
      <td colSpan={5} className="bg-gray-50 dark:bg-gray-800">
        <div className="flex items-center gap-3 flex-wrap">
          {item.isNew && (
            <label className="inline-flex items-center gap-1">
              <input type="checkbox" checked={included} onChange={(e) => onInclude(item, e.target.checked)} />
              Add control
            </label>
          )}
          <strong>{item.subcategoryId}</strong>
          {!item.isNew && item.controlId !== item.subcategoryId && <span>Control {item.controlId}</span>}
          <NotionLink url={item.pageUrl}>Notion page</NotionLink>
        </div>
        <div className="text-xs text-gray-500">{item.description}</div>
      </td>
    </tr>
    {changes.map((change) => (
      <tr key={change.field}>
        <td>
          <input
            type="checkbox"
            aria-label={`Use the Notion value for ${change.label} on ${item.subcategoryId}`}
            checked={included && isApproved(item, change)}
            disabled={!included}
            onChange={(e) => onApprove(item, change, e.target.checked)}
          />
        </td>
        <td className="whitespace-nowrap">{change.label}</td>
        <td><span className={`badge ${KIND_BADGES[change.kind]}`}>{CHANGE_KINDS[change.kind].label}</span></td>
        <td><Value text={change.before} /></td>
        <td><Value text={change.after} /></td>
      </tr>
    ))}
  </>
);

const Preview = ({ plan, truncated, database, onApplied }) => {
  const applySync = useNotionStore((s) => s.applySync);
  const [approvals, setApprovals] = useState({});
  const [excluded, setExcluded] = useState(() => new Set());
  const [filter, setFilter] = useState('all');

  const isApproved = useCallback(
    (item, change) => approvals[changeKey(item, change)] ?? CHANGE_KINDS[change.kind].defaultApply,
    [approvals]
  );
  const isIncluded = useCallback((item) => !item.isNew || !excluded.has(item.subcategoryId), [excluded]);

  const newItems = plan.items.filter((item) => item.isNew);
  const kindCounts = { add: 0, update: 0, conflict: 0, kept: 0 };
  plan.items.filter((item) => !item.isNew).forEach((item) => item.changes.forEach((c) => { kindCounts[c.kind] += 1; }));
  const unchanged = plan.items.filter((item) => !item.isNew && item.changes.length === 0).length;
  const warnings = plan.items.flatMap((item) => item.warnings.map((text) => `${item.subcategoryId}: ${text}`));

  const toCreate = newItems.filter(isIncluded).length;
  const toUpdate = plan.items.filter((item) => !item.isNew && item.changes.some((c) => isApproved(item, c))).length;
  // Applying also records Notion links and which differences the user declined.
  const hasSomethingToRecord = plan.items.some((item) =>
    isIncluded(item) && (!item.isLinked || item.changes.some((change) => change.kind !== 'kept')));

  let applyLabel = 'Nothing to apply';
  if (toCreate || toUpdate) {
    applyLabel = [toCreate && `Add ${count(toCreate, 'control')}`, toUpdate && `Update ${count(toUpdate, 'control')}`]
      .filter(Boolean).join(' and ');
  } else if (hasSomethingToRecord) applyLabel = 'Keep app values and save links';

  const visible = plan.items
    .map((item) => ({
      item,
      changes: item.changes.filter((c) => filter === 'all' || (filter === 'new' ? item.isNew : !item.isNew && c.kind === filter))
    }))
    .filter(({ item, changes }) => changes.length > 0 || (item.isNew && (filter === 'all' || filter === 'new')));

  const setAllConflicts = (useNotion) => setApprovals((current) => {
    const next = { ...current };
    plan.items.forEach((item) => item.changes
      .filter((change) => change.kind === 'conflict')
      .forEach((change) => { next[changeKey(item, change)] = useNotion; }));
    return next;
  });

  const toggleIncluded = (items, include) => setExcluded((current) => {
    const next = new Set(current);
    items.forEach(({ subcategoryId }) => (include ? next.delete(subcategoryId) : next.add(subcategoryId)));
    return next;
  });

  const handleApply = () => {
    const result = applySync({ plan, database, isApproved, isIncluded });
    toast.success('Notion import applied');
    onApplied({ ...result, unmatched: plan.unmatched });
  };

  return (
    <Section
      sectionRef={scrollIntoViewRef}
      title="Preview"
      description="Nothing is saved until you apply. Ticked rows take the Notion value."
      action={(
        <button
          type="button"
          className="btn-terminal btn-terminal-primary"
          onClick={handleApply}
          disabled={!toCreate && !toUpdate && !hasSomethingToRecord}
        >
          {applyLabel}
        </button>
      )}
    >
      <p className="text-sm mb-3">
        {[
          newItems.length && count(newItems.length, 'new control'),
          kindCounts.add && `${count(kindCounts.add, 'empty field')} to fill`,
          kindCounts.update && count(kindCounts.update, 'Notion update'),
          kindCounts.conflict && count(kindCounts.conflict, 'conflict'),
          kindCounts.kept && `${count(kindCounts.kept, 'app edit')} kept`,
          unchanged && `${count(unchanged, 'control')} unchanged`,
          plan.unmatched.length && `${count(plan.unmatched.length, 'row')} not matched`
        ].filter(Boolean).join(' · ') || 'This database has no rows.'}
      </p>

      {truncated && (
        <div className="callout callout-warning text-sm mb-3">
          This database has more rows than one import reads, so some rows are missing here.
        </div>
      )}
      {kindCounts.conflict > 0 && (
        <div className="callout callout-warning text-sm mb-3 flex items-center gap-3 flex-wrap">
          <span>{count(kindCounts.conflict, 'field')} already {kindCounts.conflict === 1 ? 'has' : 'have'} a different value in the app. App values stay unless you tick them.</span>
          <button type="button" className="btn-terminal" onClick={() => setAllConflicts(true)}>Use Notion for all conflicts</button>
          <button type="button" className="btn-terminal" onClick={() => setAllConflicts(false)}>Keep app for all conflicts</button>
        </div>
      )}

      <div className="flex items-center gap-4 mb-3 flex-wrap text-sm">
        <label className="inline-flex items-center gap-2">
          Show
          <select className="p-2 border rounded" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All changes</option>
            <option value="new">New controls</option>
            <option value="add">Empty fields to fill</option>
            <option value="update">Notion updates</option>
            <option value="conflict">Conflicts</option>
            <option value="kept">App edits kept</option>
          </select>
        </label>
        {newItems.length > 0 && (
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={toCreate === newItems.length}
              onChange={(e) => toggleIncluded(newItems, e.target.checked)}
            />
            Add all new controls
          </label>
        )}
      </div>

      {visible.length > 0 ? (
        <div className="overflow-auto" style={{ maxHeight: '60vh' }}>
          <table className="table-professional min-w-full">
            <thead>
              <tr>
                <th>Use Notion</th>
                <th>Field</th>
                <th>Change</th>
                <th>In the app</th>
                <th>In Notion</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ item, changes }) => (
                <ItemRows
                  key={item.subcategoryId}
                  item={item}
                  changes={changes}
                  included={isIncluded(item)}
                  onInclude={(target, include) => toggleIncluded([target], include)}
                  isApproved={isApproved}
                  onApprove={(target, change, value) =>
                    setApprovals((current) => ({ ...current, [changeKey(target, change)]: value }))}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-gray-500">
          {filter === 'all' ? 'Every matched control already has the Notion values.' : 'No changes of this kind.'}
        </p>
      )}

      <UnmatchedRows rows={plan.unmatched} />
      <Notes title="Values not imported" notes={warnings} />
      <Notes
        title="Imported before, no longer matched (kept in the app)"
        notes={plan.missing.map(({ controlId, reason }) => `${controlId}: ${reason}`)}
      />
    </Section>
  );
};

const Notes = ({ title, notes }) => {
  if (notes.length === 0) return null;
  return (
    <div className="mt-2 text-sm">
      <h3 className="font-semibold">{title} ({notes.length})</h3>
      <ul className="mt-1 space-y-1">{notes.map((note) => <li key={note}>{note}</li>)}</ul>
    </div>
  );
};

const UnmatchedRows = ({ rows }) => {
  if (rows.length === 0) return null;
  return (
    <div className="mt-2 text-sm">
      <h3 className="font-semibold">Rows not matched ({rows.length})</h3>
      <ul className="mt-1 space-y-1">
        {rows.map((row) => (
          <li key={row.pageId} className="flex items-center gap-2 flex-wrap">
            <span className="font-medium">{row.title || '(blank)'}</span>
            <span className="text-gray-500">{row.reason}</span>
            <NotionLink url={row.url}>Notion page</NotionLink>
          </li>
        ))}
      </ul>
    </div>
  );
};

const Result = ({ result }) => (
  <div className="callout callout-success mb-4" ref={scrollIntoViewRef}>
    <p className="text-sm" role="status">
      Added {count(result.created, 'control')} and updated {result.updated}.{' '}
      <Link to="/controls" className="text-blue-600 dark:text-blue-400 underline">Open Controls</Link>
    </p>
    <UnmatchedRows rows={result.unmatched} />
  </div>
);

const NotionImport = () => {
  const {
    status, databases, databasesTruncated, databaseId, mappings, lastSyncs,
    checkStatus, saveAccessKey, loadDatabases, selectDatabase, setMapping, getMapping, loadRows
  } = useNotionStore();
  const controls = useControlsStore((s) => s.controls);
  const requirements = useRequirementsStore((s) => s.requirements);
  const users = useUserStore((s) => s.users);

  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [fetched, setFetched] = useState(null);
  const [result, setResult] = useState(null);

  const run = useCallback(async (label, task) => {
    setBusy(label);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => { checkStatus(); }, [checkStatus]);
  useEffect(() => {
    if (status.connected) run('databases', loadDatabases);
  }, [status.connected, run, loadDatabases]);

  const database = databases.find((db) => db.id === databaseId) || null;
  // `mappings` is what getMapping reads, so it has to trigger the recompute.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mapping = useMemo(() => (database ? getMapping(database) : {}), [database, mappings, getMapping]);

  const plan = useMemo(() => {
    if (!fetched) return null;
    const { rows, truncated, mapping: names } = fetched;
    return buildSyncPlan({ rows, truncated, databaseId: fetched.database.id, mapping: names, controls, requirements, users });
  }, [fetched, controls, requirements, users]);

  const reset = () => {
    setFetched(null);
    setResult(null);
    setError(null);
  };

  const handlePreview = () => {
    reset();
    run('rows', async () => {
      const names = Object.fromEntries(Object.entries(mapping).map(([key, property]) => [key, property.name]));
      const { rows, truncated } = await loadRows(database.id, Object.values(names));
      setFetched({ database, mapping: names, rows, truncated });
    });
  };

  const lastSync = database && lastSyncs[database.id];

  return (
    <div className="flex flex-col h-full p-6 overflow-auto">
      <div className="flex items-center gap-3 mb-6">
        <Import size={22} />
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">Notion Import</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Bring a Notion database of CSF subcategories into your controls, and sync it again when it changes.
          </p>
        </div>
      </div>

      <Connection status={status} onCheck={() => { reset(); checkStatus(); }} onAccessKey={saveAccessKey} />

      {error && <div className="callout callout-danger text-sm mb-4" role="alert">{error}</div>}

      {status.connected && (
        <Section
          title="Database"
          description="Only databases shared with your Notion connection appear here."
          action={(
            <button
              type="button"
              className="btn-terminal"
              disabled={Boolean(busy)}
              onClick={() => { reset(); run('databases', loadDatabases); }}
            >
              <RefreshCw size={14} /> Reload list
            </button>
          )}
        >
          <label htmlFor="notion-database" className="text-sm font-medium">Notion database</label>
          <select
            id="notion-database"
            className="mt-1 mb-3 w-full p-2 border rounded"
            value={database?.id || ''}
            disabled={Boolean(busy)}
            onChange={(e) => { reset(); selectDatabase(e.target.value || null); }}
          >
            <option value="">{busy === 'databases' ? 'Loading…' : 'Choose a database'}</option>
            {databases.map((db) => <option key={db.id} value={db.id}>{db.title}</option>)}
          </select>
          {databasesTruncated && (
            <p className="text-sm mb-3">Your connection can see more databases than this list shows. Share it with fewer to find yours.</p>
          )}
          {!busy && databases.length === 0 && !error && (
            <p className="text-sm">No databases are shared with this connection yet. In Notion, open the database, choose ••• then Add connections, and pick it.</p>
          )}

          {database && (
            <>
              <MappingTable
                database={database}
                mapping={mapping}
                disabled={Boolean(busy)}
                onChange={(key, propertyId) => { reset(); setMapping(database.id, key, propertyId); }}
              />
              <div className="flex items-center gap-3 mt-2 flex-wrap">
                <button
                  type="button"
                  className="btn-terminal btn-terminal-primary"
                  onClick={handlePreview}
                  disabled={Boolean(busy) || !mapping.subcategoryId || requirements.length === 0}
                >
                  {busy === 'rows' ? 'Reading Notion…' : 'Preview changes'}
                </button>
                {lastSync && (
                  <span className="text-xs text-gray-500">
                    Last import {formatAuditTimestamp(lastSync.at)}: {lastSync.created} added, {lastSync.updated} updated
                  </span>
                )}
              </div>
            </>
          )}
        </Section>
      )}

      {result && <Result result={result} />}

      {plan && (
        <Preview
          plan={plan}
          truncated={fetched.truncated}
          database={fetched.database}
          onApplied={(applied) => { setFetched(null); setResult(applied); }}
        />
      )}
    </div>
  );
};

export default NotionImport;
