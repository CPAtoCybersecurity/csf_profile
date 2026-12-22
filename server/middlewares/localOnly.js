/**
 * Limit a route to requests from this computer.
 *
 * The backend has no sign-in and listens on every network interface. The
 * Notion routes return workspace content, so without this check anyone on the
 * same network could read it. The Host check stops a web page that points its
 * own domain at 127.0.0.1 (DNS rebinding), which CORS does not catch.
 *
 * Set NOTION_ALLOW_REMOTE=true only behind a proxy that authenticates users.
 */

const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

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
    !req.headers["x-forwarded-for"];
  if (isLocal) return next();

  return res.status(403).json({
    error: "The Notion import only accepts requests from the computer running the server. See NOTION_ALLOW_REMOTE in .env.example.",
    code: "local_only"
  });
};
