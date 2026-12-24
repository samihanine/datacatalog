/**
 * The Excel schema: 12 sheets, one table per sheet, starting in A1.
 * Every reference column is named `<table>_name` and points to the `<table>_name` column of its sheet.
 */

export type ScopeId = "glossary" | "collections" | "usage" | "dictionary";
export type Level = 1 | 2 | 3 | 4;

export type TableName =
  | "domain"
  | "category"
  | "term"
  | "collection"
  | "report"
  | "page"
  | "section"
  | "visual"
  | "dataset"
  | "table"
  | "field"
  | "relation";

export interface TableDef {
  name: TableName;
  columns: string[];
  /** Entity tables belong to a scope and a level. Relation tables have neither. */
  scope?: ScopeId;
  level?: Level;
  /** The column holding the parent's name (every level but the first). */
  parentColumn?: string;
}

export const nameColumn = (table: string) => `${table}_name`;
export const COLOR_COLUMN = "hexa_color_code";

/** Long markdown texts some elements have besides their business rules, shown as cards in this order. */
export const TEXT_COLUMNS = ["kpis", "filter_pane", "contacts", "access", "support", "resources", "faq", "versions"];

/** What the frame of a visual says, and its color in the guides (green, black, red). */
export const VISUAL_TYPES = ["important", "default", "danger"];
export const DEFAULT_VISUAL_TYPE = "default";

/** Columns every table ends with. */
export const COMMON_COLUMNS = ["authors", "status", "comment", "links", "reliability", "flag"];
export const STATUSES = ["draft", "to be validated", "validated", "deprecated"];
export const DEFAULT_STATUS = "draft";
export const RELIABILITIES = ["high", "medium", "low"];
export const DEFAULT_RELIABILITY = "medium";
/** Where the content comes from. */
export const FLAGS = ["manual", "ai_generated"];
export const DEFAULT_FLAG = "manual";
/** Separates the names of a path in the relation table: "Sales > Revenue > ARR". */
export const PATH_SEPARATOR = " > ";

const BASE_TABLES: TableDef[] = [
  {
    name: "domain",
    scope: "glossary",
    level: 1,
    columns: ["domain_name", "description", "business_rules", COLOR_COLUMN],
  },
  {
    name: "category",
    scope: "glossary",
    level: 2,
    parentColumn: "domain_name",
    columns: ["domain_name", "category_name", "description", "business_rules"],
  },
  {
    name: "term",
    scope: "glossary",
    level: 3,
    parentColumn: "category_name",
    columns: [
      "domain_name",
      "category_name",
      "term_name",
      "description",
      "business_rules",
      "fr_synonyms",
      "en_synonyms",
      "examples",
    ],
  },
  {
    // What several reports share (their contacts, how to get access…): said once, used by each of their guides.
    name: "collection",
    scope: "collections",
    level: 1,
    columns: [
      "collection_name",
      "description",
      "business_rules",
      COLOR_COLUMN,
      "contacts",
      "access",
      "support",
      "resources",
      "faq",
      "versions",
    ],
  },
  {
    name: "report",
    scope: "usage",
    level: 1,
    columns: [
      "report_name",
      "collection_name",
      "description",
      "business_rules",
      "kpis",
      COLOR_COLUMN,
      "url",
      "filters",
      "filter_pane",
    ],
  },
  {
    name: "page",
    scope: "usage",
    level: 2,
    parentColumn: "report_name",
    columns: ["report_name", "page_name", "description", "business_rules", "url"],
  },
  {
    name: "section",
    scope: "usage",
    level: 3,
    parentColumn: "page_name",
    columns: ["report_name", "page_name", "section_name", "description", "business_rules"],
  },
  {
    // One numbered frame of a section: a visual, or several under one number.
    name: "visual",
    scope: "usage",
    level: 4,
    parentColumn: "section_name",
    columns: [
      "report_name",
      "page_name",
      "section_name",
      "visual_name",
      "description",
      "business_rules",
      "url",
      "type",
    ],
  },
  {
    name: "dataset",
    scope: "dictionary",
    level: 1,
    columns: ["dataset_name", "description", "business_rules", COLOR_COLUMN, "url"],
  },
  {
    name: "table",
    scope: "dictionary",
    level: 2,
    parentColumn: "dataset_name",
    columns: ["dataset_name", "table_name", "description", "business_rules"],
  },
  {
    name: "field",
    scope: "dictionary",
    level: 3,
    parentColumn: "table_name",
    columns: [
      "dataset_name",
      "table_name",
      "field_name",
      "description",
      "business_rules",
      "formula",
      "fr_synonyms",
      "en_synonyms",
      "examples",
    ],
  },
  {
    // Links two elements, possibly of different hierarchies. It never defines a hierarchy.
    name: "relation",
    columns: ["from_type", "from_path", "to_type", "to_path"],
  },
];

export const TABLES: TableDef[] = BASE_TABLES.map((table) => ({
  ...table,
  columns: [...table.columns, ...COMMON_COLUMNS],
}));

/** Tables that are elements of a hierarchy (everything but the relation table). */
export const ENTITY_TABLES = TABLES.filter((t) => t.scope);

/**
 * Names are unique among siblings only, so an element is identified by its path. Every table holds the whole path of
 * the element it describes: a field has dataset_name, table_name and field_name. Relation tables hold the path of both
 * sides. This returns those columns, from level 1 down to the element itself.
 */
export function pathColumns(table: TableName): string[] {
  const def = TABLES.find((t) => t.name === table);
  const scope = SCOPES.find((sc) => sc.levels.includes(table));
  if (!def?.level || !scope) return [];
  return scope.levels.slice(0, def.level).map(nameColumn);
}

export const TABLE_BY_NAME = Object.fromEntries(TABLES.map((t) => [t.name, t])) as Record<TableName, TableDef>;

/** Columns ending in `_name` that reference another table, mapped to that table. */
export function referencedTable(column: string): TableName | undefined {
  if (!column.endsWith("_name")) return undefined;
  const table = column.slice(0, -"_name".length);
  return table in TABLE_BY_NAME ? (table as TableName) : undefined;
}

/** Columns whose cells take the color of the level-1 entity they name. */
export const COLORED_COLUMNS: Record<string, TableName> = {
  domain_name: "domain",
  report_name: "report",
  dataset_name: "dataset",
  collection_name: "collection",
};

export interface ScopeDef {
  id: ScopeId;
  label: string;
  tagline: string;
  /** Tables from level 1 down (four levels at most). */
  levels: [TableName, ...TableName[]];
  /** Plural labels, by level. */
  labels: [string, ...string[]];
  /** Singular labels, by level. */
  singular: [string, ...string[]];
}

export const SCOPES: ScopeDef[] = [
  {
    id: "glossary",
    label: "Glossary",
    tagline: "Business vocabulary, organised by domain and category.",
    levels: ["domain", "category", "term"],
    labels: ["Domains", "Categories", "Terms"],
    singular: ["Domain", "Category", "Term"],
  },
  {
    id: "collections",
    label: "Collections",
    tagline: "Families of reports: contacts, access, support and everything they share.",
    levels: ["collection"],
    labels: ["Collections"],
    singular: ["Collection"],
  },
  {
    id: "usage",
    label: "Usage",
    tagline: "Reports, their pages, their sections and the visuals each one explains.",
    levels: ["report", "page", "section", "visual"],
    labels: ["Reports", "Pages", "Sections", "Visuals"],
    singular: ["Report", "Page", "Section", "Visual"],
  },
  {
    id: "dictionary",
    label: "Dictionary",
    tagline: "Physical data: datasets, tables and fields.",
    levels: ["dataset", "table", "field"],
    labels: ["Datasets", "Tables", "Fields"],
    singular: ["Dataset", "Table", "Field"],
  },
];

/** How many levels a hierarchy has. */
export const depthOf = (scope: ScopeId) => SCOPE_BY_ID[scope].levels.length;

export const SCOPE_BY_ID = Object.fromEntries(SCOPES.map((s) => [s.id, s])) as Record<ScopeId, ScopeDef>;

export const isScopeId = (value: string): value is ScopeId => value in SCOPE_BY_ID;
