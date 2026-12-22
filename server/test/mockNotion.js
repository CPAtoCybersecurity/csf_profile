/**
 * In-memory stand-in for the Notion API, for tests and local development.
 *
 * Implements only what services/notionClient.js calls, following the shapes
 * and rules in Notion's reference for version 2026-12-01: bearer auth, cursor
 * pagination, title-only rows without filter_properties, and Retry-After.
 *
 * Run `npm run mock:notion` to serve the repository's Notion template on
 * port 4010, then start the backend with
 * NOTION_API_BASE_URL=http://localhost:4010 NOTION_TOKEN=mock-token
 * NOTION_ACCESS_KEY=try-the-notion-import, and enter that key in the app.
 */

import { readFileSync } from "node:fs";
import http from "node:http";
import { fileURLToPath } from "node:url";

export const MOCK_TOKEN = "mock-token";
const NOTION_VERSION = "2026-12-01";

export const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const text = (value) => ({
  type: "rich_text",
  rich_text: value ? [{ type: "text", plain_text: value }] : []
});
export const title = (value) => ({
  type: "title",
  title: value ? [{ type: "text", plain_text: value }] : []
});
export const select = (value) => ({ type: "select", select: value ? { name: value } : null });

/** rows: [{ id, url, properties: { [name]: property } }] */
export const database = ({ id, name, rows }) => ({ id, name, rows });

const schemaOf = (rows) =>
  Object.fromEntries(
    Object.entries(rows[0]?.properties || {}).map(([name, property], index) => [
      name,
      { id: property.type === "title" ? "title" : `p%3A${index}`, name, type: property.type }
    ])
  );

const readBody = async (req) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
};

/**
 * failures: responses to send before real ones, in order, e.g.
 * { status: 429, retryAfter: 0 }. Tests push to it.
 */
export const createMockNotion = ({ databases }) => {
  const requests = [];
  const failures = [];

  const server = http.createServer(async (req, res) => {
    const send = (status, payload, headers = {}) => {
      res.writeHead(status, { "Content-Type": "application/json", ...headers });
      res.end(JSON.stringify(payload));
    };
    const fail = (status, code, extra = {}) => send(status, { object: "error", status, code, message: code, ...extra });

    const url = new URL(req.url, "http://mock");
    const body = await readBody(req);

    // Test control, not part of Notion: change one property as a Notion user would.
    if (url.pathname === "/__mock/edit") {
      const row = databases.flatMap((db) => db.rows).find((r) => r.id === body.id);
      if (!row) return fail(404, "object_not_found");
      row.properties[body.name] = body.property;
      return send(200, { ok: true });
    }

    // Port scanners and editors probe new ports; those aren't calls from the app.
    if (!url.pathname.startsWith("/v1/")) return fail(400, "invalid_request_url");

    requests.push({ method: req.method, path: url.pathname, params: url.searchParams, body });

    if (req.headers.authorization !== `Bearer ${MOCK_TOKEN}`) return fail(401, "unauthorized");
    if (req.headers["notion-version"] !== NOTION_VERSION) return fail(400, "missing_version");

    const failure = failures.shift();
    if (failure) {
      return send(
        failure.status,
        { object: "error", status: failure.status, code: "error", additional_data: failure.additionalData },
        failure.retryAfter === undefined ? {} : { "Retry-After": String(failure.retryAfter) }
      );
    }

    const paginated = (items) => {
      const start = body.start_cursor ? Number(body.start_cursor.replace("cursor-", "")) : 0;
      const end = start + Math.min(body.page_size || 100, 100);
      const hasMore = end < items.length;
      return {
        object: "list",
        results: items.slice(start, end),
        has_more: hasMore,
        next_cursor: hasMore ? `cursor-${end}` : null
      };
    };

    if (req.method === "GET" && url.pathname === "/v1/users/me") {
      return send(200, { object: "user", type: "bot", name: "CSF Profile", bot: { workspace_name: "Mock workspace" } });
    }

    if (req.method === "POST" && url.pathname === "/v1/search") {
      return send(200, paginated(databases.map((db) => ({
        object: "data_source",
        id: db.id,
        url: `https://app.notion.com/p/${db.id.replaceAll("-", "")}`,
        title: [{ plain_text: db.name }],
        in_trash: false,
        properties: schemaOf(db.rows)
      }))));
    }

    const query = url.pathname.match(/^\/v1\/data_sources\/([^/]+)\/query$/);
    if (req.method === "POST" && query) {
      const db = databases.find((d) => d.id === query[1]);
      if (!db) return fail(404, "object_not_found");
      const schema = schemaOf(db.rows);
      const wanted = url.searchParams.getAll("filter_properties");
      if (wanted.some((name) => !schema[name])) return fail(400, "validation_error");
      return send(200, paginated(db.rows.map((row) => ({
        object: "page",
        id: row.id,
        url: row.url,
        in_trash: false,
        properties: Object.fromEntries(
          Object.entries(row.properties)
            .filter(([name, property]) => (wanted.length ? wanted.includes(name) : property.type === "title"))
            .map(([name, property]) => [name, { id: schema[name].id, ...property }])
        )
      }))));
    }

    return fail(400, "invalid_request_url");
  });

  return { server, requests, failures };
};

const parseCsv = (csv) => {
  const rows = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < csv.length; i += 1) {
    const char = csv[i];
    if (quoted) {
      if (char === '"' && csv[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { rows.at(-1).push(cell); cell = ""; }
    else if (char === "\n") { rows.at(-1).push(cell); cell = ""; rows.push([]); }
    else if (char !== "\r") cell += char;
  }
  const [header, ...records] = rows.filter((row) => row.length > 1);
  return records.map((record) => Object.fromEntries(header.map((name, i) => [name, record[i] ?? ""])));
};

const RELATIONS = new Set(["Category", "Function"]);
const NUMBER = /^(Score|Target Score|Minimum Target|Q\d (Actual|Target) Score)$/;
const SELECT = /^(In Scope\?|Q\d (Testing Status|Examine|Interview|Test))$/;

/** The template's subcategories table, typed the way its README sets it up. */
export const templateDatabase = () => {
  const csv = readFileSync(new URL("../../GET_THE_NOTION_TEMPLATE/subcategories.csv", import.meta.url), "utf8");
  const property = (name, value) => {
    if (name === "ID") return title(value);
    if (RELATIONS.has(name)) return { type: "relation", relation: value ? [{ id: uuid(9000) }] : [], has_more: false };
    if (NUMBER.test(name)) return { type: "number", number: value === "" ? null : Number(value) };
    if (SELECT.test(name)) return select(value);
    return text(value);
  };
  const rows = parseCsv(csv).map((record, index) => ({
    id: uuid(index + 1),
    url: `https://app.notion.com/p/${record.ID.replace(".", "-")}-${uuid(index + 1).replaceAll("-", "")}`,
    properties: Object.fromEntries(Object.entries(record).map(([name, value]) => [name, property(name, value)]))
  }));
  return database({ id: uuid(1000), name: "subcategories", rows });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const template = templateDatabase();
  // Two rows the import can't match, so the unmatched report has content.
  template.rows.push(
    { ...template.rows[0], id: uuid(201), properties: { ...template.rows[0].properties, ID: title("ID.BE-01") } },
    { ...template.rows[0], id: uuid(202), properties: { ...template.rows[0].properties, ID: title("Meeting notes") } }
  );
  const policies = database({
    id: uuid(1001),
    name: "Policies",
    rows: [{ id: uuid(301), url: "https://app.notion.com/p/policy", properties: { Name: title("Encryption policy"), Owner: text("") } }]
  });
  const { server, failures } = createMockNotion({ databases: [template, policies] });
  failures.push({ status: 429, retryAfter: 1 });
  const port = Number(process.env.MOCK_NOTION_PORT) || 4010;
  server.listen(port, "127.0.0.1", () => {
    console.log(`Mock Notion API on http://localhost:${port} (token: ${MOCK_TOKEN})`);
  });
}
