// Notion Routes (read-only)
import express from "express";
import { getNotionDatabases, getNotionRows, getNotionStatus } from "../controllers/notionController.js";
import { localOnly, requireAccessKey } from "../middlewares/notionAccess.js";
import { notionRowsValidation } from "../middlewares/validators/notionValidator.js";
import { validateRequest } from "../middlewares/validators/validateRequest.js";
import { notionLimiter } from "../utils/rateLimiter.js";

const router = express.Router();

router.use(localOnly, requireAccessKey, notionLimiter);

// GET /api/notion/status — configured/connected flags and workspace name; no token material
router.get("/status", getNotionStatus);

// GET /api/notion/databases — databases shared with the connection, with their properties
router.get("/databases", getNotionDatabases);

// GET /api/notion/databases/:id/rows?properties=ID&properties=Owner
router.get("/databases/:id/rows", notionRowsValidation, validateRequest, getNotionRows);

export default router;
