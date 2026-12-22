import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import useAuditLogStore from './auditLogStore';
import useControlsStore, { CONTROL_STATUSES } from './controlsStore';
import useRequirementsStore from './requirementsStore';
import useUserStore from './userStore';
import { SYNC_FIELDS, autoMapProperties, buildSyncFields, findUser } from '../utils/notionSync';

/**
 * Notion import: talks to the backend's read-only /api/notion routes and
 * applies an approved sync plan to the other stores.
 *
 * The Notion token stays on the backend. Only the user's choices (database,
 * property mapping, last sync summary) are persisted here. The access key the
 * backend asks for is a separate secret; see saveAccessKey.
 */

const API_BASE_URL = process.env.REACT_APP_API_URL || '';

// Kept for this browser tab only: out of localStorage, backups and exports.
const ACCESS_KEY_STORAGE = 'csf-notion-access-key';

const request = async (path) => {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/notion${path}`, {
      headers: { 'X-Notion-Access-Key': window.sessionStorage.getItem(ACCESS_KEY_STORAGE) || '' }
    });
  } catch {
    throw new Error('Can\'t reach the backend. Start it with "node server/index.js", then try again.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.error || 'The backend could not complete the Notion request.');
    error.code = body?.code;
    throw error;
  }
  // Without a backend, a static host answers every path with the app's HTML.
  if (!body) throw new Error('No backend is available at this address, so the Notion import can\'t run.');
  return body;
};

const resolveUserId = (person) => {
  const existing = findUser(person, useUserStore.getState().users);
  if (existing) return existing.id;
  return useUserStore.getState().addUser({ name: person.name, title: 'Imported User', email: person.email });
};

const CONTROL_UPDATES = {
  owner: ([person]) => ({ ownerId: person ? resolveUserId(person) : null }),
  stakeholders: (people) => ({ stakeholderIds: [...new Set(people.map(resolveUserId))] }),
  inScope: () => ({})
};

const toControlUpdates = ({ field, value }) =>
  (CONTROL_UPDATES[field] ? CONTROL_UPDATES[field](value) : { [field]: value });

const newControl = (item, now) => ({
  controlId: item.controlId,
  name: '',
  implementationDescription: '',
  ownerId: null,
  stakeholderIds: [],
  linkedRequirementIds: item.requirementIds,
  status: CONTROL_STATUSES[0],
  tests: '',
  frameworks: '',
  artifacts: '',
  findings: '',
  controlEvaluationBackLink: '',
  externalUrl: '',
  assessmentId: null,
  createdDate: now
});

const useNotionStore = create(
  persist(
    (set, get) => ({
      databaseId: null,
      // { [databaseId]: { [field key]: Notion property ID, '' = don't import } }
      mappings: {},
      // { [databaseId]: { at, title, created, updated } }
      lastSyncs: {},

      status: { checking: true, needsKey: false, configured: false, connected: false, workspace: null, error: null },
      databases: [],
      databasesTruncated: false,

      checkStatus: async () => {
        set({ status: { ...get().status, checking: true, error: null } });
        try {
          const { configured, connected, workspace, error } = await request('/status');
          set({ status: { checking: false, needsKey: false, configured, connected, workspace, error: error || null } });
        } catch (err) {
          const needsKey = err.code === 'access_key_required';
          const rejected = needsKey && window.sessionStorage.getItem(ACCESS_KEY_STORAGE);
          if (rejected) window.sessionStorage.removeItem(ACCESS_KEY_STORAGE);
          set({
            status: {
              checking: false,
              needsKey,
              configured: false,
              connected: false,
              workspace: null,
              error: rejected ? `That access key was not accepted. ${err.message}` : err.message
            }
          });
        }
      },

      saveAccessKey: (key) => {
        if (/^(ntn_|secret_)/.test(key)) {
          throw new Error('That looks like your Notion token, which belongs only in the .env file. Enter the value of NOTION_ACCESS_KEY.');
        }
        if (!/^[\x21-\x7e]+$/.test(key)) throw new Error('An access key has no spaces or special letters. Copy it again from the .env file.');
        window.sessionStorage.setItem(ACCESS_KEY_STORAGE, key);
        return get().checkStatus();
      },

      loadDatabases: async () => {
        const { databases, truncated } = await request('/databases');
        set({ databases, databasesTruncated: truncated });
      },

      selectDatabase: (databaseId) => set({ databaseId }),

      setMapping: (databaseId, field, propertyId) =>
        set((state) => ({
          mappings: {
            ...state.mappings,
            [databaseId]: { ...state.mappings[databaseId], [field]: propertyId }
          }
        })),

      /**
       * The mapping in effect, as field key → property. Saved choices win over
       * suggestions; a property that was deleted in Notion drops out.
       */
      getMapping: (database) => {
        const choices = { ...autoMapProperties(database.properties), ...get().mappings[database.id] };
        return Object.fromEntries(
          SYNC_FIELDS
            .map(({ key }) => [key, database.properties.find((p) => p.id === choices[key])])
            .filter(([, property]) => property)
        );
      },

      loadRows: async (databaseId, propertyNames) => {
        const params = new URLSearchParams([...new Set(propertyNames)].map((name) => ['properties', name]));
        return request(`/databases/${encodeURIComponent(databaseId)}/rows?${params}`);
      },

      /**
       * Apply the approved parts of a sync plan.
       *
       * isApproved(item, change) decides each change; isIncluded(item) decides
       * whether a subcategory with no control yet gets one. All control
       * changes go through a single setControls call.
       */
      applySync: ({ plan, database, isApproved, isIncluded }) => {
        const now = new Date().toISOString();
        const items = plan.items.filter((item) => !item.isNew || isIncluded(item));
        const approvals = new Map(items.map((item) => [item, item.changes.filter((c) => isApproved(item, c))]));

        const scopeChanges = { Yes: [], No: [] };
        approvals.forEach((approved, item) => approved
          .filter((change) => change.field === 'inScope')
          .forEach((change) => scopeChanges[change.value].push(...item.requirementIds)));
        Object.entries(scopeChanges).forEach(([value, ids]) => {
          if (ids.length > 0) useRequirementsStore.getState().bulkSetInScope(ids, value === 'Yes');
        });

        const { controls } = useControlsStore.getState();
        const added = [];
        const replaced = new Map();
        const requirements = useRequirementsStore.getState().requirements;

        items.forEach((item) => {
          const approved = approvals.get(item);
          const existing = controls.find((c) => c.controlId === item.controlId);
          const current = existing || newControl(item, now);
          const updates = Object.assign({}, ...approved.map(toControlUpdates));
          const changed = item.isNew || Object.keys(updates).length > 0;
          const control = { ...current, ...updates, ...(changed ? { lastModified: now } : {}) };
          const samePage = current.notionSync?.pageId === item.pageId;
          control.notionSync = {
            pageId: item.pageId,
            pageUrl: item.pageUrl,
            databaseId: database.id,
            subcategoryId: item.subcategoryId,
            lastSyncedAt: now,
            fields: buildSyncFields({
              item,
              approved,
              control,
              requirements: requirements.filter((r) => item.requirementIds.includes(r.id)),
              users: useUserStore.getState().users,
              previous: samePage ? current.notionSync.fields : {}
            })
          };
          if (existing) replaced.set(existing, control);
          else added.push(control);
        });
        useControlsStore.getState().setControls([...controls.map((c) => replaced.get(c) || c), ...added]);

        const created = items.filter((item) => item.isNew).length;
        const updated = items.filter((item) => !item.isNew && approvals.get(item).length > 0).length;

        // One entry for the import, plus one per app value the user chose to
        // replace, so the log still shows what was there.
        const { addEntry } = useAuditLogStore.getState();
        approvals.forEach((approved, item) => approved
          .filter((change) => change.kind === 'conflict' || change.kind === 'kept')
          .forEach((change) => addEntry({
            action: 'notion_import',
            entity: item.controlId,
            field: change.field,
            oldValue: change.before,
            newValue: change.after,
            targetType: 'control',
            targetId: item.controlId
          })));
        addEntry({
          action: 'notion_import',
          entity: database.title,
          newValue: `${created} added, ${updated} updated`
        });

        set((state) => ({
          lastSyncs: { ...state.lastSyncs, [database.id]: { at: now, created, updated } }
        }));
        return { created, updated };
      }
    }),
    {
      name: 'csf-notion-storage',
      partialize: ({ databaseId, mappings, lastSyncs }) => ({ databaseId, mappings, lastSyncs })
    }
  )
);

export default useNotionStore;
