/**
 * Access control for the Notion routes, which return workspace content from a
 * backend that has no sign-in and listens on every network interface.
 *
 * requireAccessKey is the real control. A request can't prove it started on
 * this computer: a proxy or port forwarder running here connects from
 * 127.0.0.1, and nginx by default sends "Host: localhost:4000" and no
 * forwarding header.
 *
 * localOnly is a second layer. It refuses what is clearly not local, and stops
 * a web page that points its own domain at 127.0.0.1 (DNS rebinding), which
 * CORS does not catch.
 */

import { createHash, timingSafeEqual } from "node:crypto";
import { notionKeyLimiter } from "../utils/rateLimiter.js";

export const ACCESS_KEY_HEADER = "X-Notion-Access-Key";

const VALID_KEY = /^[\x21-\x7e]{20,}$/;
// The README publishes this pair for trying the import against the mock.
const DEMO_KEY = "try-the-notion-import";
const DEMO_TOKEN = "mock-token";
const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const PROXY_HEADER = /^(forwarded|via|x-real-ip|x-forwarded-.+)$/;

const hostnameOf = (hostHeader) => {
  try {
    return new URL(`http://${hostHeader}`).hostname;
  } catch {
    return null;
  }
};

export const localOnly = (req, res, next) => {
  if (process.env.NOTION_ALLOW_REMOTE === "true") return next();

  const isLocal =
    LOOPBACK_ADDRESSES.has(req.socket.remoteAddress) &&
    LOOPBACK_HOSTS.has(hostnameOf(req.headers.host)) &&
    !Object.keys(req.headers).some((name) => PROXY_HEADER.test(name));
  if (isLocal) return next();

  return res.status(403).json({
    error: "The Notion import only accepts requests from the computer running the server. See NOTION_ALLOW_REMOTE in .env.example.",
    code: "local_only"
  });
};

// Equal-length digests let timingSafeEqual compare keys of any length.
const digest = (value) => createHash("sha256").update(value).digest();

// The access key is typed into the browser, where the Notion token must never go.
const isUsableKey = (key, token) =>
  VALID_KEY.test(key) && key !== token && (key !== DEMO_KEY || token === DEMO_TOKEN);

export const requireAccessKey = (req, res, next) => {
  const expected = process.env.NOTION_ACCESS_KEY?.trim() || "";
  if (!isUsableKey(expected, process.env.NOTION_TOKEN?.trim())) {
    return res.status(503).json({
      error: "Set NOTION_ACCESS_KEY in .env to a random value of at least 20 characters that isn't your Notion token or the README's demo key, then restart the backend.",
      code: "access_key_not_configured"
    });
  }

  if (timingSafeEqual(digest(req.get(ACCESS_KEY_HEADER) || ""), digest(expected))) return next();

  return notionKeyLimiter(req, res, () => res.status(401).json({
    error: "Enter the access key from NOTION_ACCESS_KEY in the backend's .env file.",
    code: "access_key_required"
  }));
};
