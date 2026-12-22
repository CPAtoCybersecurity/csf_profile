/**
 * Read-only Notion API client.
 *
 * SECURITY:
 * - NOTION_TOKEN is read from the server environment only and leaves this
 *   process only as the Authorization header of a request to Notion.
 * - Errors carry our own messages, never Notion's raw text or the request.
 *
 * Every call here reads. Search and query are POST endpoints in Notion's API,
 * but neither changes anything, so all of them are safe to retry.
 */

import { flattenProperty, plainText } from "../utils/notionProperties.js";

const DEFAULT_BASE_URL = "https://api.notion.com";

// Pinned on purpose. From this version, queries return only the title unless
// filter_properties names the properties, which queryRows always does.
const NOTION_VERSION = "2026-12-01";

const PAGE_SIZE = 100;
const MAX_ROW_PAGES = 20; // 2,000 rows; the full CSF 2.0 has 106 subcategories
const MAX_DATABASE_PAGES = 5;
const MAX_ATTEMPTS = 4;
const REQUEST_TIMEOUT_MS = 30_000;
// Past this, tell the user how long to wait instead of holding the request open.
const MAX_RETRY_WAIT_SECONDS = 20;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504, 529]);

export class NotionError extends Error {
  constructor(status, code, message, retryAfter = null) {
    super(message);
    this.name = "NotionError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export const isNotionConfigured = () => Boolean(process.env.NOTION_TOKEN?.trim());

const getBaseUrl = () => {
  const url = new URL(process.env.NOTION_API_BASE_URL || DEFAULT_BASE_URL);
  const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !isLoopback) {
    throw new NotionError(500, "notion_bad_base_url", "NOTION_API_BASE_URL must use https.");
  }
  return url.origin;
};

const toNotionError = (status, blocked, retryAfter) => {
  if (status === 401) {
    return new NotionError(502, "notion_unauthorized", "Notion rejected the token. Check NOTION_TOKEN on the server and restart it.");
  }
  if (status === 403) {
    return new NotionError(403, "notion_forbidden", "The Notion connection is not allowed to read this. Give it the read content capability.");
  }
  if (status === 404) {
    return new NotionError(404, "notion_not_found", "Notion can't find that database. Share it with your connection, then reload the list.");
  }
  if (blocked) {
    return new NotionError(403, "notion_blocked", "Notion has restricted this connection's API access. Contact Notion support.");
  }
  if (status === 429) {
    const wait = retryAfter ? `Try again in ${retryAfter} seconds.` : "Try again in a minute.";
    return new NotionError(429, "notion_rate_limited", `Notion is rate limiting this connection. ${wait}`, retryAfter);
  }
  if (status === 400) {
    return new NotionError(400, "notion_bad_request", "Notion rejected the request. If the database's properties changed, reload the list and try again.");
  }
  return new NotionError(502, "notion_unavailable", "Notion is unavailable right now. Try again shortly.");
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const request = async (method, path, body) => {
  if (!isNotionConfigured()) {
    throw new NotionError(503, "notion_not_configured", "NOTION_TOKEN is not set on the server.");
  }
  const url = `${getBaseUrl()}${path}`;

  for (let attempt = 1; ; attempt += 1) {
    let response;
    let payload;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${process.env.NOTION_TOKEN.trim()}`,
          "Notion-Version": NOTION_VERSION,
          "Content-Type": "application/json"
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
      payload = await response.json().catch(() => null);
    } catch (err) {
      if (err.name === "TimeoutError") {
        throw new NotionError(504, "notion_timeout", "Notion took too long to answer. Try again.");
      }
      throw new NotionError(502, "notion_unreachable", "The server could not reach Notion. Check its internet connection.");
    }

    if (response.ok && payload) return payload;

    const retryAfterHeader = Number.parseInt(response.headers.get("retry-after"), 10);
    const retryAfter = Number.isFinite(retryAfterHeader) ? retryAfterHeader : null;
    const waitSeconds = retryAfter ?? 2 ** (attempt - 1);
    const blocked = payload?.additional_data?.rate_limit_reason === "public_api_request_blocked";
    const canRetry = RETRYABLE_STATUSES.has(response.status) && !blocked
      && attempt < MAX_ATTEMPTS && waitSeconds <= MAX_RETRY_WAIT_SECONDS;

    if (!canRetry) throw toNotionError(response.status, blocked, retryAfter);
    await wait(waitSeconds * 1000 + Math.random() * 250);
  }
};

/**
 * Follow next_cursor up to maxPages. `truncated` is true when results were
 * left behind, by our cap or by Notion's own 10,000-result limit.
 */
const paginate = async (path, body, maxPages) => {
  const results = [];
  let cursor;
  for (let page = 1; ; page += 1) {
    const data = await request("POST", path, {
      ...body,
      page_size: PAGE_SIZE,
      ...(cursor ? { start_cursor: cursor } : {})
    });
    results.push(...(data.results || []));
    if (data.request_status?.type === "incomplete") return { results, truncated: true };
    if (!data.has_more || !data.next_cursor) return { results, truncated: false };
    if (page >= maxPages) return { results, truncated: true };
    cursor = data.next_cursor;
  }
};

/** Verify the token. Returns the workspace name when Notion provides one. */
export const getConnection = async () => {
  const me = await request("GET", "/v1/users/me");
  return { workspace: me.bot?.workspace_name || null };
};

/**
 * List the databases shared with the connection. Notion calls each table in a
 * database a "data source"; those are what hold properties and rows, so each
 * one is an entry here.
 */
export const listDatabases = async () => {
  const { results, truncated } = await paginate(
    "/v1/search",
    { filter: { property: "object", value: "data_source" } },
    MAX_DATABASE_PAGES
  );
  const databases = results
    .filter((item) => item.object === "data_source" && !item.in_trash)
    .map((item) => ({
      id: item.id,
      title: plainText(item.title) || "Untitled database",
      url: item.url || null,
      properties: Object.entries(item.properties || {}).map(([name, property]) => ({
        id: property.id,
        name,
        type: property.type
      }))
    }));
  return { databases, truncated };
};

/** Read every row, fetching only the named properties. */
export const queryRows = async (databaseId, propertyNames) => {
  const params = new URLSearchParams(propertyNames.map((name) => ["filter_properties", name]));
  const { results, truncated } = await paginate(
    `/v1/data_sources/${encodeURIComponent(databaseId)}/query?${params}`,
    { result_type: "page" },
    MAX_ROW_PAGES
  );
  const rows = results
    .filter((item) => item.object === "page" && !item.in_trash)
    .map((page) => ({
      id: page.id,
      url: page.url || null,
      values: Object.fromEntries(
        Object.entries(page.properties || {}).map(([name, property]) => [name, flattenProperty(property)])
      )
    }));
  return { rows, truncated };
};
