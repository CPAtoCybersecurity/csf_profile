/**
 * Flatten Notion property values to plain strings.
 *
 * '' means the property is empty in Notion. null means it has no readable
 * value (an unsupported type, or a formula Notion could not compute), so the
 * app must not treat it as cleared.
 */

export const plainText = (richText) =>
  (Array.isArray(richText) ? richText : []).map((part) => part?.plain_text ?? "").join("").trim();

const flattenPerson = (person) => {
  const name = person?.name?.trim() || "";
  const email = person?.person?.email?.trim() || "";
  if (name && email) return `${name} <${email}>`;
  return name || email;
};

const flattenDate = (date) => {
  if (!date?.start) return "";
  return date.end ? `${date.start} to ${date.end}` : date.start;
};

const scalar = (value) => (value === null || value === undefined ? "" : String(value));

const flattenFormula = (formula) => {
  switch (formula?.type) {
    case "string":
    case "number":
      return scalar(formula[formula.type]).trim();
    case "boolean":
      return formula.boolean ? "Yes" : "No";
    case "date":
      return flattenDate(formula.date);
    default:
      return null;
  }
};

const flattenRollup = (rollup) => {
  switch (rollup?.type) {
    case "number":
      return scalar(rollup.number);
    case "date":
      return flattenDate(rollup.date);
    case "array": {
      const values = (rollup.array || []).map(flattenProperty);
      if (values.includes(null)) return null;
      return values.filter(Boolean).join("; ");
    }
    default:
      return null;
  }
};

export function flattenProperty(property) {
  const value = property?.[property?.type];
  switch (property?.type) {
    case "title":
    case "rich_text":
      return plainText(value);
    case "number":
    case "url":
    case "email":
    case "phone_number":
      return scalar(value).trim();
    case "select":
    case "status":
      return value?.name || "";
    case "multi_select":
      return (value || []).map((option) => option.name).join("; ");
    case "people":
      return (value || []).map(flattenPerson).filter(Boolean).join("; ");
    case "checkbox":
      return value ? "Yes" : "No";
    case "date":
      return flattenDate(value);
    case "unique_id":
      return value?.number == null ? "" : `${value.prefix ? `${value.prefix}-` : ""}${value.number}`;
    case "formula":
      return flattenFormula(value);
    case "rollup":
      return flattenRollup(value);
    default:
      return null;
  }
}
