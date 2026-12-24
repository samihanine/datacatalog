import { COLOR_COLUMN, nameColumn, TABLE_BY_NAME, type TableName, TEXT_COLUMNS } from "./schema";

/** How a column is edited. */
export type FieldKind =
  | "name"
  | "parent"
  | "collection"
  | "short"
  | "text"
  | "markdown"
  | "color"
  | "url"
  | "visual_type"
  | "term_type"
  | "folder"
  | "filters"
  | "code"
  | "list"
  | "examples"
  | "people"
  | "status"
  | "comment"
  | "urls"
  | "reliability"
  | "flag";

export const COLOR_PALETTE = ["#2563EB", "#059669", "#D97706", "#DC2626", "#7C3AED", "#0891B2", "#DB2777", "#65A30D"];

export function fieldKind(table: TableName, column: string): FieldKind | undefined {
  const def = TABLE_BY_NAME[table];
  if (column === nameColumn(table)) return "name";
  if (column === def.parentColumn) return "parent";
  if (TEXT_COLUMNS.includes(column)) return "markdown";
  switch (column) {
    case "collection_name":
      return "collection";
    case "description":
      // The text of a visual is what its number says in the guides: it can hold a list or a bold word.
      return table === "visual" ? "markdown" : "short";
    case "short_name":
      return "text";
    case "business_rules":
      return "markdown";
    case "type":
      return table === "term" ? "term_type" : "visual_type";
    case "folder_path":
      return "folder";
    case "filters":
      return "filters";
    case COLOR_COLUMN:
      return "color";
    case "url":
      return "url";
    case "formula":
      return "code";
    case "fr_synonyms":
    case "en_synonyms":
      return "list";
    case "examples":
      return "examples";
    case "authors":
      return "people";
    case "status":
      return "status";
    case "comment":
      return "comment";
    case "links":
      return "urls";
    case "reliability":
      return "reliability";
    case "flag":
      return "flag";
    default:
      // Other *_name columns (a term's domain) follow the parent and are never typed.
      return undefined;
  }
}

export const FIELD_LABELS: Record<string, string> = {
  collection_name: "Collection",
  short_name: "Short name",
  description: "Description",
  business_rules: "Business rules",
  kpis: "KPIs",
  filters: "Filters of the pictures",
  filter_pane: "Filters pane",
  contacts: "Contacts",
  access: "Get access",
  support: "Support",
  resources: "Resources",
  faq: "FAQ",
  comparison_rules: "Comparison rules",
  versions: "Versions",
  type: "Type",
  folder_path: "Folder",
  [COLOR_COLUMN]: "Color",
  url: "URL",
  formula: "Formula",
  fr_synonyms: "French synonyms",
  en_synonyms: "English synonyms",
  examples: "Examples",
  authors: "Authors",
  status: "Status",
  comment: "Comment",
  links: "Links",
  reliability: "Reliability",
  flag: "Flag",
};

/** Editable columns of a table, in sheet order. */
export const editableColumns = (table: TableName) =>
  TABLE_BY_NAME[table].columns.filter((column) => fieldKind(table, column));

/** What the long texts are for, said under their field and on their empty card. */
export const TEXT_HINTS: Record<string, string> = {
  business_rules: "One “### Title” per rule: each becomes a numbered point of the guide.",
  kpis: "One “### Family” per block, then its KPIs as a list.",
  filter_pane:
    "The filters of the report's Filters pane: one “### Filter” each. Without a picture, those named filters-1.png, filters-2.png… are used.",
  contacts: "“## Heading”, then one person per line: **First LAST** – Region.",
  access: "How to ask for access: one “### Title” per card.",
  support: "Incidents, questions, suggestions: one “### Title” per card.",
  resources:
    "Useful pages besides the reports of the collection, which are listed by themselves: “### Title”, a sentence, then [Open](https://…).",
  faq: "One “### Question” each, then its answer.",
  comparison_rules:
    "A table: Family | KPI | Comment | Week to week | Date to date, with ✔ or “To be added” in the last two. An empty first cell continues the family above. Then one “### Note” per remark. The last slide of the guides.",
  versions: "A table: Version | Date | Comment.",
};

/** What an element needs to exist: its name, its parent and, for level 1, its color. */
/** Columns shown on the Details tab: who owns the element and where it stands. */
export const DETAIL_COLUMNS = ["authors", "status", "reliability", "flag", "comment", "links"];

export const requiredColumns = (table: TableName) =>
  editableColumns(table).filter((column) => {
    const kind = fieldKind(table, column);
    return kind === "name" || kind === "parent" || kind === "color";
  });

export const isHexColor = (value: string) => /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
