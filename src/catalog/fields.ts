import { COLOR_COLUMN, nameColumn, TABLE_BY_NAME, type TableName } from "./schema";

/** How a column is edited. */
export type FieldKind =
  | "name"
  | "parent"
  | "summary"
  | "markdown"
  | "color"
  | "url"
  | "position"
  | "code"
  | "list"
  | "examples";

export const COLOR_PALETTE = ["#2563EB", "#059669", "#D97706", "#DC2626", "#7C3AED", "#0891B2", "#DB2777", "#65A30D"];

export function fieldKind(table: TableName, column: string): FieldKind | undefined {
  const def = TABLE_BY_NAME[table];
  if (column === nameColumn(table)) return "name";
  if (column === def.parentColumn) return "parent";
  switch (column) {
    case "summary":
      return "summary";
    case "description":
      return "markdown";
    case COLOR_COLUMN:
      return "color";
    case "url":
      return "url";
    case "position":
      return "position";
    case "formula":
      return "code";
    case "fr_synonyms":
    case "en_synonyms":
      return "list";
    case "examples":
      return "examples";
    default:
      // Other *_name columns (a term's domain) follow the parent and are never typed.
      return undefined;
  }
}

export const FIELD_LABELS: Record<string, string> = {
  summary: "Summary",
  description: "Description",
  [COLOR_COLUMN]: "Color",
  url: "URL",
  position: "Position on the page",
  formula: "Formula",
  fr_synonyms: "French synonyms",
  en_synonyms: "English synonyms",
  examples: "Examples",
};

/** Editable columns of a table, in sheet order. */
export const editableColumns = (table: TableName) =>
  TABLE_BY_NAME[table].columns.filter((column) => fieldKind(table, column));

/** What an element needs to exist: its name, its parent and, for level 1, its color. */
export const requiredColumns = (table: TableName) =>
  editableColumns(table).filter((column) => {
    const kind = fieldKind(table, column);
    return kind === "name" || kind === "parent" || kind === "color";
  });

export const isHexColor = (value: string) => /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
