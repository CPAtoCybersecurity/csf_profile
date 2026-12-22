/**
 * Notion → app sync: match rows to controls and work out what would change.
 *
 * Everything here is pure. buildSyncPlan() compares Notion rows with the
 * current stores and returns a plan; notionStore.applySync() writes the parts
 * the user approved.
 *
 * Local edits are protected by a three-way comparison. Each synced control
 * remembers, per field, a fingerprint of the Notion value and of the app value
 * as of the last sync (control.notionSync.fields). A difference is then one of:
 *
 *   add       the app has no value yet
 *   update    only Notion changed since the last sync
 *   conflict  both changed, or this field was never synced before
 *   kept      only the app changed; Notion still has the older value
 *
 * Only add and update are ticked by default.
 */

import { CONTROL_STATUSES } from '../stores/controlsStore';
import { isCsfRequirement } from '../stores/requirementsStore';
import { sanitizeInput } from './sanitize';

export const SYNC_FIELDS = [
  {
    key: 'subcategoryId',
    label: 'Subcategory ID',
    required: true,
    hint: 'Matches each row to a CSF 2.0 subcategory, such as GV.OC-01.',
    aliases: ['id', 'subcategory id', 'csf subcategory id', 'csf id', 'csf subcategory', 'subcategory']
  },
  { key: 'name', label: 'Control name', aliases: ['control name'] },
  { key: 'status', label: 'Status', hint: CONTROL_STATUSES.join(', '), aliases: ['status', 'implementation status', 'control status'] },
  { key: 'owner', label: 'Owner', aliases: ['owner', 'control owner'] },
  { key: 'stakeholders', label: 'Stakeholders', aliases: ['stakeholders', 'stakeholder(s)'] },
  {
    key: 'implementationDescription',
    label: 'Implementation description',
    aliases: ['implementation description', 'control implementation description', 'implementation description (control)']
  },
  { key: 'tests', label: 'Tests', aliases: ['test procedures', 'test procedure(s)', 'tests'] },
  { key: 'frameworks', label: 'Frameworks', aliases: ['frameworks', 'nist 800-53 control ref'] },
  { key: 'inScope', label: 'In scope', hint: 'Yes or No. Applies to every requirement in the subcategory.', aliases: ['in scope', 'in scope?'] }
];

const VALUE_FIELDS = SYNC_FIELDS.filter((field) => field.key !== 'subcategoryId');

export const CHANGE_KINDS = {
  add: { label: 'Add', defaultApply: true },
  update: { label: 'Update', defaultApply: true },
  conflict: { label: 'Conflict', defaultApply: false },
  kept: { label: 'App edit kept', defaultApply: false }
};

const READABLE_TYPES = new Set([
  'title', 'rich_text', 'number', 'url', 'email', 'phone_number', 'select', 'status',
  'multi_select', 'people', 'checkbox', 'date', 'unique_id', 'formula', 'rollup'
]);

/** Relations, files and similar property types have no text the app can read. */
export const isReadableProperty = (property) => READABLE_TYPES.has(property.type);

/** Suggest a mapping of field key → Notion property ID from the property names. */
export const autoMapProperties = (properties) => {
  const readable = properties.filter(isReadableProperty);
  const mapping = {};
  SYNC_FIELDS.forEach(({ key, aliases }) => {
    const match = aliases
      .map((alias) => readable.find((p) => p.name.trim().toLowerCase() === alias))
      .find(Boolean);
    if (match) mapping[key] = match.id;
  });
  if (!mapping.subcategoryId) {
    const title = readable.find((p) => p.type === 'title');
    if (title) mapping.subcategoryId = title.id;
  }
  return mapping;
};

const ID_PATTERN = /\b(GV|ID|PR|DE|RS|RC)\.([A-Z]{2})-(\d{1,2})(?!\d)(\s*Ex\s*\d+)?/gi;

/** Find the one CSF subcategory a cell names, or say why there isn't one. */
export const parseSubcategoryId = (text, knownIds) => {
  const matches = [...(text || '').matchAll(ID_PATTERN)];
  const ids = [...new Set(matches.map((m) => `${m[1]}.${m[2]}-${m[3].padStart(2, '0')}`.toUpperCase()))];
  if (ids.length === 0) return { reason: 'No CSF subcategory ID' };
  if (ids.length > 1) return { reason: `Names more than one subcategory (${ids.join(', ')})` };
  if (matches.some((m) => m[4])) return { reason: 'Names an implementation example, not a subcategory' };
  if (!knownIds.has(ids[0])) return { reason: `${ids[0]} is not a CSF 2.0 subcategory` };
  return { id: ids[0] };
};

/** Parse "Name <email>" entries, or plain names, separated by ; or , or newlines. */
export const parsePeople = (text) => {
  const separator = text.includes('<') ? /[;\n]/ : /[;,\n]/;
  return text
    .replace(/>\s*,/g, '>;')
    .split(separator)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const match = entry.match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/);
      if (match) return { name: match[1] || match[2], email: match[2] };
      return entry.includes('@') && !entry.includes(' ')
        ? { name: entry, email: entry }
        : { name: entry, email: '' };
    });
};

/** Find the directory user a parsed person refers to. Email wins over name. */
export const findUser = (person, users) => {
  const same = (a, b) => a?.toLowerCase() === b.toLowerCase();
  return person.email
    ? users.find((user) => same(user.email, person.email))
    : users.find((user) => same(user.name, person.name));
};

// 53-bit string hash (cyrb53). Fingerprints only answer "did this change?",
// and storing them instead of the text keeps localStorage small.
const fingerprint = (text) => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

const cleanText = (text) => String(text ?? '').replace(/\r\n/g, '\n').trim();

const STATUS_SYNONYMS = {
  'not started': CONTROL_STATUSES[0],
  'in progress': CONTROL_STATUSES[1],
  partial: CONTROL_STATUSES[1],
  complete: CONTROL_STATUSES[2],
  completed: CONTROL_STATUSES[2],
  done: CONTROL_STATUSES[2],
  'n/a': CONTROL_STATUSES[3]
};

const parseStatus = (text) => {
  const lower = text.toLowerCase();
  return CONTROL_STATUSES.find((status) => status.toLowerCase() === lower) || STATUS_SYNONYMS[lower];
};

const parseYesNo = (text) => {
  if (/^(yes|y|true|in scope)$/i.test(text)) return 'Yes';
  if (/^(no|n|false|out of scope)$/i.test(text)) return 'No';
  return undefined;
};

const personKey = (person, users) => {
  const user = findUser(person, users);
  return user ? String(user.id) : `new:${(person.email || person.name).toLowerCase()}`;
};

const peopleValue = (people, users) => ({
  value: people,
  key: [...new Set(people.map((person) => personKey(person, users)))].sort().join('|'),
  text: people
    .map((person) => findUser(person, users) || person)
    .map(({ name, email }) => (email && email !== name ? `${name} <${email}>` : name))
    .join('; ')
});

const textValue = (value) => ({ value, key: value, text: value });

/**
 * Read a field's Notion value as { value, key, text }: what to store, what to
 * compare and what to show. Returns only { warning } for a value the app can't
 * use, or null when there is nothing to import.
 */
const readRemote = (field, raw, propertyName, users) => {
  if (raw === null || raw === undefined) return null;
  const text = cleanText(raw);
  switch (field) {
    case 'status': {
      if (!text) return null;
      const status = parseStatus(text);
      return status ? textValue(status) : { warning: `Status "${text}" is not one the app uses` };
    }
    case 'inScope': {
      if (!text) return null;
      const inScope = parseYesNo(text);
      return inScope ? textValue(inScope) : { warning: `In scope "${text}" is not Yes or No` };
    }
    case 'owner': {
      const [owner, ...others] = parsePeople(text);
      const value = peopleValue(owner ? [owner] : [], users);
      return others.length > 0
        ? { ...value, warning: `Names ${others.length + 1} owners; only ${owner.name} is used` }
        : value;
    }
    case 'stakeholders':
      return peopleValue(parsePeople(text), users);
    case 'implementationDescription':
      return textValue(cleanText(sanitizeInput(text)));
    case 'frameworks':
      return textValue(text && /800-53/.test(propertyName) ? `NIST 800-53: ${text}` : text);
    default:
      return textValue(text);
  }
};

const readLocal = (field, control, requirements, users) => {
  const userValue = (ids) => {
    const present = ids.filter((id) => id !== null && id !== undefined && id !== '');
    return {
      key: present.map(String).sort().join('|'),
      text: present
        .map((id) => users.find((user) => user.id === id) || { name: String(id) })
        .map(({ name, email }) => (email && email !== name ? `${name} <${email}>` : name))
        .join('; ')
    };
  };
  switch (field) {
    case 'inScope': {
      const inScope = requirements.filter((r) => r.inScope).length;
      if (inScope === requirements.length) return textValue('Yes');
      return textValue(inScope === 0 ? 'No' : 'Some requirements');
    }
    case 'owner':
      return userValue([control?.ownerId]);
    case 'stakeholders':
      return userValue(control?.stakeholderIds || []);
    case 'status':
      return textValue(control?.status || CONTROL_STATUSES[0]);
    default:
      return textValue(cleanText(control?.[field]));
  }
};

// The app fills these in on its own, so they don't count as something the user chose.
const APP_DEFAULTS = { status: CONTROL_STATUSES[0], inScope: 'Yes' };

const classify = (field, local, remote, rawFingerprint, baseline) => {
  if (!baseline) {
    const unset = local.key === (APP_DEFAULTS[field] ?? '');
    if (unset) return 'add';
    return remote.key === '' ? null : 'conflict';
  }
  const notionChanged = baseline.notion !== rawFingerprint;
  const appChanged = baseline.local !== fingerprint(local.key);
  if (notionChanged) return appChanged ? 'conflict' : 'update';
  return 'kept';
};

const groupBySubcategory = (requirements) => {
  const groups = new Map();
  requirements.filter(isCsfRequirement).forEach((r) => {
    if (!r.subcategoryId) return;
    groups.set(r.subcategoryId, [...(groups.get(r.subcategoryId) || []), r]);
  });
  return groups;
};

const linkKey = (pageId, subcategoryId) => `${pageId}|${subcategoryId}`;

const createControlFinder = (controls, groups) => {
  const byLink = new Map();
  const byId = new Map();
  const bySubcategory = new Map();
  controls.forEach((control) => {
    byId.set(control.controlId, control);
    const sync = control.notionSync;
    if (sync) byLink.set(linkKey(sync.pageId, sync.subcategoryId), control);

    // A control the user made to cover exactly one whole subcategory.
    const linked = new Set(control.linkedRequirementIds || []);
    if (control.seedSource || linked.size === 0) return;
    const [subcategoryId] = [...groups.keys()].filter(
      (id) => groups.get(id).length === linked.size && groups.get(id).every((r) => linked.has(r.id))
    );
    if (subcategoryId) bySubcategory.set(subcategoryId, [...(bySubcategory.get(subcategoryId) || []), control]);
  });
  return (pageId, subcategoryId) => {
    const covering = bySubcategory.get(subcategoryId) || [];
    return byLink.get(linkKey(pageId, subcategoryId))
      || byId.get(subcategoryId)
      || (covering.length === 1 ? covering[0] : null);
  };
};

export const changeKey = (item, change) => `${item.subcategoryId}|${change.field}|${change.kind}`;

/**
 * Compare Notion rows with the app.
 *
 * mapping: field key → Notion property name
 * Returns { items, unmatched, missing }, where items hold one entry per
 * matched subcategory with its changes (possibly none).
 */
export const buildSyncPlan = ({ rows, truncated, databaseId, mapping, controls, requirements, users }) => {
  const groups = groupBySubcategory(requirements);
  const knownIds = new Set(groups.keys());
  const findControl = createControlFinder(controls, groups);
  const unmatched = [];

  const parsed = rows.map((row) => {
    const cell = row.values[mapping.subcategoryId] || '';
    return { row, cell, ...parseSubcategoryId(cell, knownIds) };
  });
  const occurrences = new Map();
  parsed.forEach(({ id }) => id && occurrences.set(id, (occurrences.get(id) || 0) + 1));

  const items = [];
  parsed.forEach(({ row, cell, id, reason }) => {
    if (!id || occurrences.get(id) > 1) {
      unmatched.push({
        pageId: row.id,
        url: row.url,
        title: cell,
        reason: reason || `${id} appears in ${occurrences.get(id)} rows. Keep one and sync again.`
      });
      return;
    }

    const control = findControl(row.id, id);
    const groupRequirements = groups.get(id);
    const baselines = control?.notionSync?.pageId === row.id ? control.notionSync.fields : {};
    const changes = [];
    const warnings = [];
    const synced = {};

    VALUE_FIELDS.forEach(({ key: field, label }) => {
      const propertyName = mapping[field];
      if (!propertyName) return;
      const raw = row.values[propertyName];
      const remote = readRemote(field, raw, propertyName, users);
      if (!remote) return;
      if (remote.warning) warnings.push(remote.warning);
      if (remote.key === undefined) return;
      const local = readLocal(field, control, groupRequirements, users);
      const rawFingerprint = fingerprint(cleanText(raw));
      if (local.key === remote.key) {
        if (remote.key || baselines[field]) synced[field] = rawFingerprint;
        return;
      }
      const kind = classify(field, local, remote, rawFingerprint, baselines[field]);
      if (!kind) return;
      changes.push({ field, label, kind, before: local.text, after: remote.text, value: remote.value, rawFingerprint });
    });

    items.push({
      subcategoryId: id,
      description: groupRequirements[0].subcategoryDescription || '',
      requirementIds: groupRequirements.map((r) => r.id),
      controlId: control?.controlId || id,
      isNew: !control,
      isLinked: control?.notionSync?.pageId === row.id,
      pageId: row.id,
      pageUrl: row.url,
      changes,
      warnings,
      synced
    });
  });

  // Controls this database filled in before whose page is gone or now names a
  // different subcategory. The sync never deletes them.
  const idByPage = new Map(parsed.map(({ row, id }) => [row.id, id || null]));
  const missing = truncated
    ? []
    : controls
        .filter(({ notionSync: sync }) => sync?.databaseId === databaseId)
        .map(({ controlId, notionSync: sync }) => {
          if (!idByPage.has(sync.pageId)) return { controlId, reason: 'Its page is no longer in the Notion database' };
          const id = idByPage.get(sync.pageId);
          return id && id !== sync.subcategoryId
            ? { controlId, reason: `Its Notion page now has the ID ${id}` }
            : null;
        })
        .filter(Boolean);

  return { items, unmatched, missing };
};

/** Fingerprints to remember for an item once its approved changes are applied. */
export const buildSyncFields = ({ item, approved, control, requirements, users, previous }) => {
  const fields = { ...previous };
  const localFingerprint = (field) => fingerprint(readLocal(field, control, requirements, users).key);
  Object.entries(item.synced).forEach(([field, notion]) => {
    fields[field] = { notion, local: localFingerprint(field) };
  });
  item.changes.forEach((change) => {
    fields[change.field] = {
      notion: change.rawFingerprint,
      // null never equals a fingerprint, so a declined value stays "kept"
      // until Notion changes again.
      local: approved.includes(change) ? localFingerprint(change.field) : null
    };
  });
  return fields;
};
