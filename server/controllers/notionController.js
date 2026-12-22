/**
 * Notion Proxy Controller (read-only)
 *
 * SECURITY:
 * - The Notion token is stored server-side only (env variable) and is never
 *   part of a response
 * - There is no endpoint that writes to Notion
 */

import { matchedData } from "express-validator";
import {
  NotionError,
  getConnection,
  isNotionConfigured,
  listDatabases,
  queryRows
} from "../services/notionClient.js";
import { getErrorStatus, sanitizeErrorResponse } from "../utils/errorUtils.js";

const sendError = (res, err) => {
  if (err instanceof NotionError) {
    if (err.retryAfter) res.set("Retry-After", String(err.retryAfter));
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  return res.status(getErrorStatus(err)).json(sanitizeErrorResponse(err, "Notion proxy"));
};

// GET /api/notion/status — whether a token is set and Notion accepts it.
export const getNotionStatus = async (req, res) => {
  if (!isNotionConfigured()) {
    return res.json({ configured: false, connected: false, workspace: null });
  }
  try {
    const { workspace } = await getConnection();
    return res.json({ configured: true, connected: true, workspace });
  } catch (err) {
    if (err instanceof NotionError) {
      return res.json({ configured: true, connected: false, workspace: null, error: err.message });
    }
    return sendError(res, err);
  }
};

export const getNotionDatabases = async (req, res) => {
  try {
    return res.json(await listDatabases());
  } catch (err) {
    return sendError(res, err);
  }
};

export const getNotionRows = async (req, res) => {
  try {
    const { id, properties } = matchedData(req);
    return res.json(await queryRows(id, properties));
  } catch (err) {
    return sendError(res, err);
  }
};
