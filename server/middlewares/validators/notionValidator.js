import { param, query } from "express-validator";

export const notionRowsValidation = [
  param("id")
    .matches(/^[0-9a-f]{8}-?([0-9a-f]{4}-?){3}[0-9a-f]{12}$/i)
    .withMessage("id must be a Notion database id"),

  query("properties")
    .toArray()
    .isArray({ min: 1, max: 20 })
    .withMessage("properties must name 1 to 20 Notion properties"),

  query("properties.*")
    .isString()
    .isLength({ min: 1, max: 500 })
    .withMessage("each property must be a property name")
];
