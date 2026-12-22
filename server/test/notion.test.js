import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
import net from "node:net";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";
import express from "express";
import notionRoutes from "../routes/notion.js";
import { flattenProperty } from "../utils/notionProperties.js";
import { notionKeyLimiter, notionLimiter } from "../utils/rateLimiter.js";
import { MOCK_TOKEN, createMockNotion, database, select, templateDatabase, text, title, uuid } from "./mockNotion.js";

const LARGE_DB = uuid(500);
const ACCESS_KEY = "test-access-key-0123456789";
const KEY_HEADER = "X-Notion-Access-Key";
const listen = (server) => new Promise((resolve) => {
  server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`));
});

const largeRows = Array.from({ length: 250 }, (_, i) => ({
  id: uuid(i + 2000),
  url: `https://app.notion.com/p/${i}`,
  properties: { Name: title(`Row ${i}`), Owner: text(`Owner ${i}`), Secret: text("not requested") }
}));

let mock;
let api;
let apiServer;
let logged;
const originalConsoleError = console.error;

const get = async (path, headers = {}) => {
  const response = await fetch(`${api}${path}`, { headers: { [KEY_HEADER]: ACCESS_KEY, ...headers } });
  return { status: response.status, headers: response.headers, body: await response.json() };
};
const rowsPath = (id, ...names) =>
  `/api/notion/databases/${id}/rows?${new URLSearchParams(names.map((name) => ["properties", name]))}`;

// Sends exactly these headers. fetch() does not let a caller set Host.
const rawGet = (headers, { path = "/api/notion/status", port = new URL(api).port } = {}) =>
  new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path, headers, agent: false }, async (res) => {
      let body = "";
      for await (const chunk of res) body += chunk;
      resolve({ status: res.statusCode, body: JSON.parse(body) });
    }).on("error", reject);
  });

before(async () => {
  mock = createMockNotion({
    databases: [templateDatabase(), database({ id: LARGE_DB, name: "Large", rows: largeRows })]
  });
  process.env.NOTION_API_BASE_URL = await listen(mock.server);
});

beforeEach(async () => {
  process.env.NOTION_TOKEN = MOCK_TOKEN;
  process.env.NOTION_ACCESS_KEY = ACCESS_KEY;
  delete process.env.NOTION_ALLOW_REMOTE;
  mock.requests.length = 0;
  mock.failures.length = 0;
  logged = [];
  console.error = (...args) => logged.push(JSON.stringify(args));

  notionLimiter.resetKey("127.0.0.1");
  notionKeyLimiter.resetKey("127.0.0.1");
  const app = express();
  app.use("/api/notion", notionRoutes);
  apiServer = http.createServer(app);
  api = await listen(apiServer);
});

afterEach(() => {
  console.error = originalConsoleError;
  apiServer.close();
  apiServer.closeAllConnections();
});

after(() => {
  mock.server.close();
  mock.server.closeAllConnections();
});

describe("status", () => {
  test("reports a missing token without calling Notion", async () => {
    delete process.env.NOTION_TOKEN;
    const { status, body } = await get("/api/notion/status");
    assert.equal(status, 200);
    assert.deepEqual(body, { configured: false, connected: false, workspace: null });
    assert.equal(mock.requests.length, 0);
  });

  test("reports the workspace when Notion accepts the token", async () => {
    const { body } = await get("/api/notion/status");
    assert.deepEqual(body, { configured: true, connected: true, workspace: "Mock workspace" });
  });

  test("a rejected token never appears in the response or the logs", async () => {
    process.env.NOTION_TOKEN = "ntn_canary_secret";
    const status = await get("/api/notion/status");
    assert.equal(status.body.connected, false);
    assert.match(status.body.error, /rejected the token/);
    const list = await get("/api/notion/databases");
    assert.equal(list.status, 502);
    assert.equal(list.body.code, "notion_unauthorized");
    assert.doesNotMatch(JSON.stringify([status.body, list.body, logged]), /canary/);
  });
});

describe("databases", () => {
  test("lists shared databases with their property schema", async () => {
    const { body } = await get("/api/notion/databases");
    assert.deepEqual(body.databases.map((db) => db.title), ["subcategories", "Large"]);
    const id = body.databases[0].properties.find((p) => p.name === "ID");
    assert.deepEqual(id, { id: "title", name: "ID", type: "title" });
    assert.equal(mock.requests[0].body.filter.value, "data_source");
  });
});

describe("rows", () => {
  test("follows pagination to the end", async () => {
    const { body } = await get(rowsPath(LARGE_DB, "Name", "Owner"));
    assert.equal(body.rows.length, 250);
    assert.equal(new Set(body.rows.map((row) => row.id)).size, 250);
    assert.equal(body.truncated, false);
    assert.deepEqual(mock.requests.map((r) => r.body.start_cursor), [undefined, "cursor-100", "cursor-200"]);
  });

  test("requests only the named properties", async () => {
    const { body } = await get(rowsPath(LARGE_DB, "Name", "Owner"));
    assert.deepEqual(body.rows[0].values, { Name: "Row 0", Owner: "Owner 0" });
  });

  test("handles property names with reserved characters", async () => {
    const { body } = await get(rowsPath(uuid(1000), "ID", "In Scope?", "NIST 800-53 Control Ref"));
    assert.equal(body.rows.length, 106);
    assert.deepEqual(body.rows[0].values, {
      ID: "DE.AE-02",
      "In Scope?": "Yes",
      "NIST 800-53 Control Ref": "AU-06,CA-07,IR-04,SI-04"
    });
  });

  test("waits and retries when Notion rate limits or is overloaded", async () => {
    mock.failures.push({ status: 429, retryAfter: 0 }, { status: 529, retryAfter: 0 });
    const { status, body } = await get(rowsPath(LARGE_DB, "Name"));
    assert.equal(status, 200);
    assert.equal(body.rows.length, 250);
    assert.equal(mock.requests.length, 5);
  });

  test("gives up on a long rate limit and says how long to wait", async () => {
    mock.failures.push({ status: 429, retryAfter: 600 });
    const { status, headers, body } = await get(rowsPath(LARGE_DB, "Name"));
    assert.equal(status, 429);
    assert.equal(headers.get("retry-after"), "600");
    assert.match(body.error, /600 seconds/);
    assert.equal(mock.requests.length, 1);
  });

  test("stops retrying after the attempt limit", async () => {
    mock.failures.push(...Array(10).fill({ status: 503, retryAfter: 0 }));
    const { status, body } = await get(rowsPath(LARGE_DB, "Name"));
    assert.equal(status, 502);
    assert.equal(body.code, "notion_unavailable");
    assert.equal(mock.requests.length, 4);
  });

  test("does not retry a blocked connection", async () => {
    mock.failures.push({ status: 429, retryAfter: 0, additionalData: { rate_limit_reason: "public_api_request_blocked" } });
    const { status, body } = await get(rowsPath(LARGE_DB, "Name"));
    assert.equal(status, 403);
    assert.equal(body.code, "notion_blocked");
    assert.equal(mock.requests.length, 1);
  });

  test("explains a database that is not shared", async () => {
    const { status, body } = await get(rowsPath(uuid(999), "Name"));
    assert.equal(status, 404);
    assert.match(body.error, /Share it with your connection/);
  });

  test("rejects malformed input before calling Notion", async () => {
    assert.equal((await get(rowsPath("not-an-id", "Name"))).status, 400);
    assert.equal((await get(rowsPath(LARGE_DB))).status, 400);
    assert.equal(mock.requests.length, 0);
  });
});

describe("read-only", () => {
  test("only identity, search and query endpoints are called", async () => {
    await get("/api/notion/status");
    await get("/api/notion/databases");
    await get(rowsPath(LARGE_DB, "Name"));
    const calls = new Set(mock.requests.map((r) => `${r.method} ${r.path}`));
    assert.deepEqual([...calls], [
      "GET /v1/users/me",
      "POST /v1/search",
      `POST /v1/data_sources/${LARGE_DB}/query`
    ]);
  });
});

describe("access", () => {
  // What a backend sees behind "proxy_pass http://localhost:4000;" with no
  // other nginx settings: a loopback socket, a local Host, no forwarding header.
  const DEFAULT_NGINX = { Host: "localhost:4000", Connection: "close" };

  test("refuses a request that looks local but has no access key", async () => {
    for (const path of ["/api/notion/status", "/api/notion/databases", rowsPath(LARGE_DB, "Name")]) {
      const { status, body } = await rawGet(DEFAULT_NGINX, { path });
      assert.equal(status, 401, path);
      assert.deepEqual(Object.keys(body), ["error", "code"]);
      assert.equal(body.code, "access_key_required");
    }
    assert.equal(mock.requests.length, 0);
  });

  test("accepts only the exact key", async () => {
    for (const key of ["", "wrong", ACCESS_KEY.slice(0, -1), `${ACCESS_KEY}x`, ACCESS_KEY.toUpperCase(), MOCK_TOKEN]) {
      assert.equal((await rawGet({ ...DEFAULT_NGINX, [KEY_HEADER]: key })).status, 401, key);
    }
    assert.equal(mock.requests.length, 0);
    assert.equal((await rawGet({ ...DEFAULT_NGINX, [KEY_HEADER]: ACCESS_KEY })).status, 200);
  });

  test("stays closed when the key is missing, short, or the Notion token", async () => {
    process.env.NOTION_TOKEN = "ntn_a_token_long_enough_to_be_a_key";
    for (const configured of [undefined, "", "   ", "too-short", process.env.NOTION_TOKEN]) {
      if (configured === undefined) delete process.env.NOTION_ACCESS_KEY;
      else process.env.NOTION_ACCESS_KEY = configured;
      const { status, body } = await rawGet({ ...DEFAULT_NGINX, [KEY_HEADER]: configured?.trim() || "" });
      assert.equal(status, 503, configured);
      assert.equal(body.code, "access_key_not_configured");
    }
    assert.equal(mock.requests.length, 0);
  });

  test("the README's demo key works only with the mock's token", async () => {
    process.env.NOTION_ACCESS_KEY = "try-the-notion-import";
    const headers = { ...DEFAULT_NGINX, [KEY_HEADER]: "try-the-notion-import" };
    assert.equal((await rawGet(headers)).status, 200);
    process.env.NOTION_TOKEN = "ntn_real_token";
    const { status, body } = await rawGet(headers);
    assert.equal(status, 503);
    assert.equal(body.code, "access_key_not_configured");
  });

  test("limits failed attempts without locking out the right key", async () => {
    const failures = [];
    for (let i = 0; i < 32; i += 1) {
      failures.push(await rawGet({ ...DEFAULT_NGINX, ...(i % 2 ? { [KEY_HEADER]: `guess-${i}` } : {}) }));
    }
    assert.deepEqual(failures.map(({ status }) => status), [...Array(30).fill(401), 429, 429]);
    // The page shows its key form on this code, so a new tab can still sign in.
    assert.ok(failures.every(({ body }) => body.code === "access_key_required"));
    assert.equal((await rawGet({ ...DEFAULT_NGINX, [KEY_HEADER]: ACCESS_KEY })).status, 200);
  });

  test("requests with the right key have their own limit", async () => {
    const statuses = [];
    for (let i = 0; i < 31; i += 1) statuses.push((await rawGet({ ...DEFAULT_NGINX, [KEY_HEADER]: ACCESS_KEY })).status);
    assert.deepEqual(statuses, [...Array(30).fill(200), 429]);
    assert.equal((await rawGet(DEFAULT_NGINX)).status, 401);
  });

  test("refuses proxied requests and unknown hosts, even with the key", async () => {
    const proxyHeaders = [
      "X-Forwarded-For", "X-Forwarded-Host", "X-Forwarded-Proto", "X-Forwarded-Port", "X-Forwarded-Server",
      "X-Real-IP", "Forwarded", "Via"
    ];
    for (const name of proxyHeaders) {
      const { status, body } = await get("/api/notion/status", { [name]: "203.0.113.7" });
      assert.equal(status, 403, name);
      assert.equal(body.code, "local_only");
    }
    assert.equal((await rawGet({ Host: "attacker.example", [KEY_HEADER]: ACCESS_KEY })).status, 403);
    assert.equal(mock.requests.length, 0);
  });

  test("NOTION_ALLOW_REMOTE lifts the locality checks but not the key", async () => {
    process.env.NOTION_ALLOW_REMOTE = "true";
    const remote = { Host: "csf.example.com", "X-Forwarded-For": "203.0.113.7" };
    assert.equal((await rawGet(remote)).status, 401);
    assert.equal((await rawGet({ ...remote, [KEY_HEADER]: ACCESS_KEY })).status, 200);
  });

  test("the real server refuses a default same-host proxy and lets the app send the key", async () => {
    const probe = net.createServer();
    const port = new URL(await listen(probe)).port;
    await new Promise((resolve) => { probe.close(resolve); });
    const child = spawn(process.execPath, ["index.js"], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, PORT: port, ALLOWED_ORIGINS: "http://localhost:3000", NOTION_ALLOW_REMOTE: "" },
      stdio: ["ignore", "pipe", "inherit"]
    });
    // Forwards like nginx's defaults: upstream Host, nothing added.
    const proxy = http.createServer((req, res) => {
      const headers = { ...req.headers, host: `localhost:${port}`, connection: "close" };
      req.pipe(http.request({ host: "127.0.0.1", port, path: req.url, method: req.method, headers }, (upstream) => {
        res.writeHead(upstream.statusCode, upstream.headers);
        upstream.pipe(res);
      }));
    });
    try {
      await new Promise((resolve, reject) => {
        child.stdout.on("data", (chunk) => { if (String(chunk).includes("Server is running")) resolve(); });
        child.on("exit", () => reject(new Error("server exited before it was ready")));
      });
      const proxyPort = new URL(await listen(proxy)).port;
      const viaProxy = await rawGet({ Host: "csf.example.com" }, { port: proxyPort, path: rowsPath(LARGE_DB, "Name") });
      assert.equal(viaProxy.status, 401);
      assert.equal(mock.requests.length, 0);

      const preflight = await fetch(`http://127.0.0.1:${port}/api/notion/status`, {
        method: "OPTIONS",
        headers: {
          Origin: "http://localhost:3000",
          "Access-Control-Request-Method": "GET",
          "Access-Control-Request-Headers": KEY_HEADER.toLowerCase()
        }
      });
      assert.match(preflight.headers.get("access-control-allow-headers"), new RegExp(KEY_HEADER, "i"));

      // Use up both the failed-attempt limit and the limit shared by all of /api.
      const flood = async (path) => {
        let last;
        for (let i = 0; i < 55; i += 1) last = await fetch(`http://127.0.0.1:${port}${path}`);
        return last.status;
      };
      assert.equal(await flood("/api/notion/status"), 429);
      assert.equal(await flood("/api/ai/status"), 429);
      assert.equal((await rawGet({ Host: `localhost:${port}`, [KEY_HEADER]: ACCESS_KEY }, { port })).status, 200);
    } finally {
      child.kill();
      proxy.close();
      proxy.closeAllConnections();
    }
  });
});

describe("base URL", () => {
  test("never sends the token over plain http to another machine", async () => {
    const original = process.env.NOTION_API_BASE_URL;
    process.env.NOTION_API_BASE_URL = "http://proxy.example";
    try {
      const { body } = await get("/api/notion/status");
      assert.equal(body.connected, false);
      assert.match(body.error, /must use https/);
    } finally {
      process.env.NOTION_API_BASE_URL = original;
    }
  });
});

describe("flattenProperty", () => {
  const person = { object: "user", name: "Nadia Khan", person: { email: "nadia@example.com" } };

  const cases = [
    ["joins rich text", { type: "rich_text", rich_text: [{ plain_text: "a" }, { plain_text: "b" }] }, "ab"],
    ["empty select", select(""), ""],
    ["status", { type: "status", status: { name: "Done" } }, "Done"],
    ["multi-select", { type: "multi_select", multi_select: [{ name: "A" }, { name: "B" }] }, "A; B"],
    ["person with email", { type: "people", people: [person] }, "Nadia Khan <nadia@example.com>"],
    ["person without a name", { type: "people", people: [{ name: null, person: { email: "x@example.com" } }] }, "x@example.com"],
    ["checkbox", { type: "checkbox", checkbox: false }, "No"],
    ["zero is not empty", { type: "number", number: 0 }, "0"],
    ["date range", { type: "date", date: { start: "2026-01-01", end: "2026-01-31" } }, "2026-01-01 to 2026-01-31"],
    ["formula", { type: "formula", formula: { type: "boolean", boolean: true } }, "Yes"],
    ["unsupported formula", { type: "formula", formula: { type: "unsupported", unsupported: {} } }, null],
    ["rollup array", { type: "rollup", rollup: { type: "array", array: [title("GV.OC-01")] } }, "GV.OC-01"],
    ["relation has no readable text", { type: "relation", relation: [{ id: uuid(1) }] }, null]
  ];
  cases.forEach(([name, property, expected]) => {
    test(name, () => assert.equal(flattenProperty(property), expected));
  });
});
