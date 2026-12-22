/**
 * Links from a company's CSF subcategories to the controls, documents and tests
 * kept in another GRC tool. Pure logic (no store, no React).
 *
 *   { id, subcategoryId, type: 'control' | 'document' | 'test', title, url, note }
 *
 * Links sit on the company profile, not on a quarter's entry, so they carry
 * across quarters and survive a change of selected subcategory.
 *
 * URLs are plain web addresses and are never fetched. Unlike the evaluation
 * links in externalLinks.js, an unsafe URL is rejected everywhere, including on
 * restore, instead of being stored and shown as text. So is a URL carrying a
 * user name or password, which would end up readable in browser storage and in
 * every backup.
 */
import Papa from 'papaparse';
import { v4 as uuidv4 } from 'uuid';
import { EXTERNAL_URL_MAX_LENGTH, sanitizeExternalUrl } from './externalLinks';
import CSF_CORE from '../data/csfCore.json';

export const LINK_TYPES = [
  { id: 'control', label: 'Control', plural: 'controls' },
  { id: 'document', label: 'Document', plural: 'documents' },
  { id: 'test', label: 'Test', plural: 'tests' }
];

export const TITLE_MAX_LENGTH = 200;
export const NOTE_MAX_LENGTH = 1000;
export const MAX_IMPORT_ROWS = 2000;

const SUBCATEGORY_IDS = new Set(
  CSF_CORE.flatMap((fn) => fn.categories.flatMap((c) => c.subcategories.map(({ id }) => id)))
);

const TYPE_BY_NAME = new Map(
  LINK_TYPES.flatMap((type) => [
    [type.id, type.id],
    [type.plural, type.id]
  ])
);

export const linkTypeLabel = (type) => LINK_TYPES.find(({ id }) => id === type)?.label || '';

const asText = (value) => (typeof value === 'string' ? value.trim() : '');
const safeUrl = (value) => {
  const url = sanitizeExternalUrl(value);
  return url && url.length <= EXTERNAL_URL_MAX_LENGTH ? url : null;
};
const hasCredentials = (url) => {
  const { username, password } = new URL(url);
  return Boolean(username || password);
};
const identity = ({ subcategoryId, type, url }) => `${subcategoryId} ${type} ${url}`;

/** Links for one subcategory. A profile saved before links existed has none. */
export const linksFor = (profile, subcategoryId) =>
  (profile.links || []).filter((link) => link.subcategoryId === subcategoryId);

/** Counts for the types that are present, in display order. */
export const countByType = (links) =>
  LINK_TYPES.map((type) => ({ ...type, count: links.filter((link) => link.type === type.id).length }))
    .filter(({ count }) => count > 0);

export const describeCounts = (links) =>
  countByType(links)
    .map(({ count, plural, id }) => `${count} ${count === 1 ? id : plural}`)
    .join(', ');

/**
 * Check one link as entered. Returns { link } with cleaned values, or
 * { field, error } naming the first thing to fix.
 */
export const checkLink = (input) => {
  const subcategoryId = asText(input.subcategoryId).toUpperCase();
  const type = TYPE_BY_NAME.get(asText(input.type).toLowerCase());
  const title = asText(input.title).replace(/\s+/g, ' ');
  const note = asText(input.note);
  const url = safeUrl(input.url);

  if (!subcategoryId) return { field: 'subcategoryId', error: 'Subcategory ID is missing' };
  if (!SUBCATEGORY_IDS.has(subcategoryId)) return { field: 'subcategoryId', error: 'Not a CSF 2.0 subcategory ID' };
  if (!type) return { field: 'type', error: 'Type must be Control, Document or Test' };
  if (!title) return { field: 'title', error: 'Enter a title' };
  if (title.length > TITLE_MAX_LENGTH) {
    return { field: 'title', error: `Title is longer than ${TITLE_MAX_LENGTH} characters` };
  }
  if (!asText(input.url)) return { field: 'url', error: 'Enter a URL' };
  if (asText(input.url).length > EXTERNAL_URL_MAX_LENGTH) {
    return { field: 'url', error: `URL is longer than ${EXTERNAL_URL_MAX_LENGTH} characters` };
  }
  if (!url) return { field: 'url', error: 'Use a full web address starting with https:// or http://' };
  if (hasCredentials(url)) return { field: 'url', error: 'Remove the user name and password from the URL' };
  if (note.length > NOTE_MAX_LENGTH) {
    return { field: 'note', error: `Note is longer than ${NOTE_MAX_LENGTH} characters` };
  }
  return { link: { subcategoryId, type, title, url, note } };
};

/** The existing link with the same subcategory, type and URL, if there is one. */
export const findDuplicate = (links, link, exceptId = null) =>
  links.find((other) => other.id !== exceptId && identity(other) === identity(link));

/**
 * Links from a backup or any untrusted source. Records without a real
 * subcategory, a known type or a safe web URL are dropped, and so are repeats and URLs that
 * carry a user name or password.
 */
export const normalizeLinks = (value) => {
  const seenIds = new Set();
  const seen = new Set();
  return (Array.isArray(value) ? value : []).flatMap((raw) => {
    const url = safeUrl(raw?.url);
    if (!url) return [];
    const { link } = checkLink({
      ...raw,
      title: (asText(raw.title) || new URL(url).host).slice(0, TITLE_MAX_LENGTH),
      note: asText(raw.note).slice(0, NOTE_MAX_LENGTH)
    });
    if (!link || seen.has(identity(link))) return [];
    seen.add(identity(link));
    const id = typeof raw.id === 'string' && raw.id && !seenIds.has(raw.id) ? raw.id : uuidv4();
    seenIds.add(id);
    return [{ id, ...link }];
  });
};

// --- bulk import -------------------------------------------------------------

export const ROW_STATUS = { READY: 'ready', DUPLICATE: 'duplicate', REJECTED: 'rejected' };

const FIELDS = ['subcategoryId', 'type', 'title', 'url', 'note'];
const HEADER_NAMES = {
  subcategoryId: ['subcategoryid', 'subcategory', 'csfsubcategory', 'csfsubcategoryid', 'csfid', 'id'],
  type: ['type', 'linktype'],
  title: ['title', 'name'],
  url: ['url', 'link'],
  note: ['note', 'notes']
};
const FIELD_LABELS = { subcategoryId: 'subcategory ID', type: 'type', title: 'title', url: 'URL' };

const readHeader = (cells) => {
  const names = cells.map((cell) => cell.toLowerCase().replace(/[^a-z]/g, ''));
  const columns = Object.fromEntries(
    FIELDS.map((field) => [field, names.findIndex((name) => HEADER_NAMES[field].includes(name))])
  );
  return FIELDS.filter((field) => columns[field] >= 0).length >= 2 ? columns : null;
};

// Rows copied from a spreadsheet arrive separated by tabs.
const findDelimiter = (text) => {
  const line = text.split(/\r?\n/).find((l) => l.trim()) || '';
  if (line.includes('\t')) return '\t';
  return line.includes(';') && !line.includes(',') ? ';' : ',';
};

/**
 * Read pasted or uploaded rows of subcategory ID, type, title, URL and an
 * optional note, in that order or under a header row. Nothing is saved.
 *
 * Returns { error, rows }, where each row is { row, status, reason, values,
 * link } and `row` is its number in the source, as a spreadsheet shows it.
 */
export const parseLinks = (text, existing = []) => {
  const source = text.replace(/^\uFEFF/, '');
  if (!source.trim()) return { error: null, rows: [] };

  const { data, errors } = Papa.parse(source, { delimiter: findDelimiter(source) });
  const badQuotes = new Set(errors.filter(({ type }) => type === 'Quotes').map(({ row }) => row));
  let records = data
    .map((cells, index) => ({ row: index + 1, cells: cells.map(asText), hasBadQuotes: badQuotes.has(index) }))
    .filter(({ cells }) => cells.some(Boolean));

  let columns = Object.fromEntries(FIELDS.map((field, index) => [field, index]));
  const header = readHeader(records[0]?.cells || []);
  if (header) {
    const missing = Object.keys(FIELD_LABELS).filter((field) => header[field] < 0);
    if (missing.length > 0) {
      return { error: `The header row has no ${missing.map((f) => FIELD_LABELS[f]).join(' or ')} column.`, rows: [] };
    }
    columns = header;
    records = records.slice(1);
  }
  if (records.length > MAX_IMPORT_ROWS) {
    return { error: `That is ${records.length} rows. Import up to ${MAX_IMPORT_ROWS} at a time.`, rows: [] };
  }

  const existingKeys = new Set(existing.map(identity));
  const firstRow = new Map();
  const rows = records.map(({ row, cells, hasBadQuotes }) => {
    const values = Object.fromEntries(FIELDS.map((field) => [field, cells[columns[field]] || '']));
    const rejected = (reason) => ({ row, values, status: ROW_STATUS.REJECTED, reason });
    if (hasBadQuotes) return rejected('Check the quotation marks');
    const { link, error } = checkLink(values);
    if (error) return rejected(error);
    const key = identity(link);
    if (existingKeys.has(key)) return { row, values, status: ROW_STATUS.DUPLICATE, reason: 'Already linked' };
    if (firstRow.has(key)) {
      return { row, values, status: ROW_STATUS.DUPLICATE, reason: `Repeats row ${firstRow.get(key)}` };
    }
    firstRow.set(key, row);
    return { row, values, status: ROW_STATUS.READY, reason: null, link };
  });
  return { error: null, rows };
};
