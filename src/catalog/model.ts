import { parseFilters } from "@shared/filters";
import { splitUrls } from "@shared/links";
import type { CatalogData, Row } from "./excel";
import {
  COLOR_COLUMN,
  DEFAULT_FLAG,
  DEFAULT_RELIABILITY,
  DEFAULT_STATUS,
  DEFAULT_TERM_TYPE,
  DEFAULT_VISUAL_TYPE,
  type Level,
  nameColumn,
  PATH_SEPARATOR,
  pathColumns,
  SCOPE_BY_ID,
  SCOPES,
  type ScopeId,
  TABLE_BY_NAME,
  type TableName,
  TEXT_COLUMNS,
  TYPES,
  tablesOf,
} from "./schema";

/** "mot1, mot2" → ["mot1", "mot2"] */
export const splitList = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

/** Synonyms are separated by commas; a semicolon, typed out of habit, does the same. */
export const splitSynonyms = (value: string | undefined) => splitList(value?.replaceAll(";", ","));

/** Examples are separated by a semicolon or a line break, so an example can contain commas. */
export const splitExamples = (value: string | undefined) =>
  (value ?? "")
    .split(/[;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

export const isHttpUrl = (value: string | undefined) => /^https?:\/\/\S+$/i.test(value ?? "");

export interface Entity {
  key: string;
  table: TableName;
  scope: ScopeId;
  level: Level;
  name: string;
  /** Reports: the name the sidebar shows, when they have one. */
  shortName: string;
  /** One or two short sentences. */
  description: string;
  /** Markdown. */
  businessRules: string;
  /** The other markdown texts of the element (KPIs, contacts…), by column: only the filled ones. */
  texts: Record<string, string>;
  url?: string;
  /** Visuals: what their frame says. */
  visualType: string;
  /** Terms: what they are (a business object, a KPI, reference data). Empty for the other elements. */
  termType: string;
  /** Measures: the folder they are in, "Sales / Growth". */
  folder: string;
  /** Reports: the collection they belong to. */
  collection?: Entity;
  frSynonyms: string[];
  enSynonyms: string[];
  formula: string;
  examples: string[];
  /** "Last First" names, in the order of the column. */
  authors: string[];
  status: string;
  reliability: string;
  flag: string;
  comment: string;
  links: string[];
  /** Own color for level 1, inherited from the level-1 ancestor otherwise. */
  color?: string;
  parent?: Entity;
  children: Entity[];
  row: Row;
}

export interface Issue {
  table: TableName;
  message: string;
}

export interface Catalog {
  byKey: Map<string, Entity>;
  roots: Record<ScopeId, Entity[]>;
  /** Entity key → its direct relations (both directions, the other side is given). */
  relations: Map<string, Entity[]>;
  /** What a field is used for by the other side of a relation (see `roleOf`). */
  roles: Map<string, string>;
  issues: Issue[];
  /** Collection key → its reports. */
  reportsOf: Map<string, Entity[]>;
  /** The pictures kept in the workbook, by name ("filters.png"), as data addresses. */
  images: Map<string, string>;
  counts: Record<TableName, number>;
}

const pairKey = (a: Entity, b: Entity) => `${a.key}|${b.key}`;
/** The role of the relation between two elements: "axis", "value, filter"… */
export const roleOf = (catalog: Catalog, a: Entity, b: Entity) => catalog.roles.get(pairKey(a, b));

/** Identity of an element: its table and the names along its path (names repeat under different parents). */
export const entityKey = (table: TableName, path: string[]) => `${table}:${path.join("\u241F")}`;

const normalizeColor = (value: string | undefined) => {
  const hex = value?.trim().replace(/^#/, "") ?? "";
  if (/^[0-9a-f]{3}$/i.test(hex)) return `#${[...hex].map((c) => c + c).join("")}`;
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex}` : undefined;
};

export function buildCatalog(data: CatalogData): Catalog {
  const byKey = new Map<string, Entity>();
  const byTable = new Map<TableName, Entity[]>();
  const issues: Issue[] = [];
  const roots = { glossary: [], collections: [], usage: [], dictionary: [] } as Record<ScopeId, Entity[]>;

  const reportsOf = new Map<string, Entity[]>();

  /**
   * The element of `table` a row points to. The row carries the names of the whole path; a blank ancestor
   * (older files only had the parent's name) is accepted when one element matches.
   */
  const resolve = (table: TableName, row: Row): { entity?: Entity; ambiguous: boolean } => {
    const columns = pathColumns(table);
    const values = columns.map((column) => row[column] ?? "");
    const matches = (byTable.get(table) ?? []).filter((candidate) =>
      pathOf(candidate).every((part, i) => !values[i] || part.name === values[i]),
    );
    return { entity: matches.length === 1 ? matches[0] : undefined, ambiguous: matches.length > 1 };
  };

  for (const scope of SCOPES) {
    for (const table of tablesOf(scope.id)) {
      const def = TABLE_BY_NAME[table];
      const level = def.level as Level;
      for (const row of data[table]) {
        const name = row[nameColumn(table)] ?? "";
        if (!name) {
          issues.push({ table, message: `A row in "${table}" has no ${nameColumn(table)}.` });
          continue;
        }
        if (splitUrls(row.url).length > 1) {
          issues.push({
            table,
            message: `"${name}" has several urls. Keep one per row: each visual has its own frame.`,
          });
        } else if (row.url && !isHttpUrl(row.url)) {
          issues.push({ table, message: `"${name}" has a url that does not start with http:// or https://.` });
        }
        const types = TYPES[table] ?? [];
        const type = types.find((known) => known.toLowerCase() === row.type?.trim().toLowerCase());
        if (row.type && types.length && !type) {
          issues.push({ table, message: `"${name}" has a type "${row.type}". Expected ${types.join(", ")}.` });
        }
        for (const line of table === "report" ? parseFilters(row.filters).errors : []) {
          issues.push({
            table,
            message: `"${name}" has a filter "${line}" that cannot be read. Expected Table[Column] = value, value.`,
          });
        }
        const collection =
          row.collection_name && table === "report"
            ? byKey.get(entityKey("collection", [row.collection_name]))
            : undefined;
        if (table === "report" && row.collection_name && !collection) {
          issues.push({
            table,
            message: `"${name}" points to collection "${row.collection_name}", which does not exist.`,
          });
        }
        let parent: Entity | undefined;
        if (level > 1) {
          const parentTable = def.parentColumn?.replace(/_name$/, "") as TableName;
          const parentName = row[def.parentColumn ?? ""] ?? "";
          const found = parentName ? resolve(parentTable, row) : { ambiguous: false, entity: undefined };
          parent = found.entity;
          if (!parent) {
            issues.push({
              table,
              message: !parentName
                ? `"${name}" has no ${def.parentColumn}.`
                : found.ambiguous
                  ? `"${name}" points to ${parentTable} "${parentName}", which exists several times: fill ${pathColumns(parentTable).slice(0, -1).join(", ")} too.`
                  : `"${name}" points to ${parentTable} "${parentName}", which does not exist.`,
            });
            continue;
          }
        }
        const path = [...(parent ? pathOf(parent).map((e) => e.name) : []), name];
        const key = entityKey(table, path);
        if (byKey.has(key)) {
          issues.push({
            table,
            message: `"${path.join(" / ")}" appears more than once in "${table}". Only the first row is used.`,
          });
          continue;
        }
        const entity: Entity = {
          key,
          table,
          scope: scope.id,
          level,
          name,
          shortName: (table === "report" && row.short_name?.trim()) || "",
          description: row.description ?? "",
          businessRules: row.business_rules ?? "",
          texts: Object.fromEntries(TEXT_COLUMNS.flatMap((column) => (row[column] ? [[column, row[column]]] : []))),
          color: level === 1 ? normalizeColor(row[COLOR_COLUMN]) : parent?.color,
          url: row.url || undefined,
          visualType: (table === "visual" && type) || DEFAULT_VISUAL_TYPE,
          termType: table === "term" ? (type ?? DEFAULT_TERM_TYPE) : "",
          folder: folderPath(row.folder_path),
          collection,
          frSynonyms: splitSynonyms(row.fr_synonyms),
          enSynonyms: splitSynonyms(row.en_synonyms),
          formula: row.formula ?? "",
          examples: splitExamples(row.examples),
          authors: splitList(row.authors),
          status: row.status?.trim() || DEFAULT_STATUS,
          reliability: row.reliability?.trim() || DEFAULT_RELIABILITY,
          flag: row.flag?.trim() || DEFAULT_FLAG,
          comment: row.comment ?? "",
          links: splitList(row.links),
          parent,
          children: [],
          row,
        };
        if (parent) parent.children.push(entity);
        else roots[scope.id].push(entity);
        byKey.set(key, entity);
        if (collection) reportsOf.set(collection.key, [...(reportsOf.get(collection.key) ?? []), entity]);
        const same = byTable.get(table);
        if (same) same.push(entity);
        else byTable.set(table, [entity]);
      }
    }
  }

  const relations = new Map<string, Entity[]>();
  const roles = new Map<string, string>();
  const connect = (a: Entity, b: Entity) => {
    const list = relations.get(a.key) ?? [];
    if (!list.includes(b)) relations.set(a.key, [...list, b]);
  };
  for (const row of data.relation) {
    const find = (type: string | undefined, path: string | undefined) =>
      type && path && type in TABLE_BY_NAME
        ? byKey.get(
            entityKey(
              type as TableName,
              path.split(PATH_SEPARATOR).map((part) => part.trim()),
            ),
          )
        : undefined;
    const from = find(row.from_type, row.from_path);
    const to = find(row.to_type, row.to_path);
    if (!from || !to) {
      issues.push({
        table: "relation",
        message: `Relation ${row.from_type} “${row.from_path}” → ${row.to_type} “${row.to_path}” points to something that does not exist.`,
      });
      continue;
    }
    connect(from, to);
    connect(to, from);
    if (row.role?.trim()) {
      roles.set(pairKey(from, to), row.role.trim());
      roles.set(pairKey(to, from), row.role.trim());
    }
  }

  const counts = Object.fromEntries(Object.entries(data).map(([table, rows]) => [table, rows.length])) as Record<
    TableName,
    number
  >;

  return { byKey, roots, relations, roles, issues, reportsOf, counts, images: readImages(data.image) };
}

/** "Sales\\Growth" and "Sales/Growth" are the same folder. */
const folderPath = (value: string | undefined) =>
  (value ?? "")
    .split(/[\\/]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" / ");

/** Each picture is cut in parts, one per row. */
function readImages(rows: Row[]) {
  const parts = new Map<string, { part: number; data: string }[]>();
  for (const { image_name: name, part, data } of rows) {
    if (!name || !data) continue;
    parts.set(name, [...(parts.get(name) ?? []), { part: Number(part) || 1, data }]);
  }
  return new Map(
    [...parts].map(([name, list]) => [
      name,
      `data:image/png;base64,${list
        .sort((a, b) => a.part - b.part)
        .map(({ data }) => data)
        .join("")}`,
    ]),
  );
}

/** Groups leaves under their level-1 ancestor, keeping the order of the catalog. */
export function groupByRoot(entities: Entity[]): { root: Entity | undefined; items: Entity[] }[] {
  const groups = new Map<string, { root: Entity | undefined; items: Entity[] }>();
  for (const entity of entities) {
    const root = pathOf(entity)[0];
    const id = root?.key ?? "";
    const group = groups.get(id) ?? { root, items: [] };
    group.items.push(entity);
    groups.set(id, group);
  }
  return [...groups.values()];
}

export function pathOf(entity: Entity): Entity[] {
  const path: Entity[] = [];
  let current: Entity | undefined = entity;
  while (current) {
    path.unshift(current);
    current = current.parent;
  }
  return path;
}

/** Where an element is shown: its path, under the collection of its report. */
export function placeOf(entity: Entity): Entity[] {
  const path = pathOf(entity);
  const collection = path[0]?.collection;
  return collection ? [collection, ...path] : path;
}

/** What is shown under an element: its children, or the reports of a collection. */
export const contentOf = (catalog: Catalog, entity: Entity) =>
  entity.table === "collection" ? (catalog.reportsOf.get(entity.key) ?? []) : entity.children;

/** The first level of a tab. In Usage: the collections, then the reports that have none. */
export const topOf = (catalog: Catalog, scope: ScopeId) =>
  scope === "usage"
    ? [...catalog.roots.collections, ...catalog.roots.usage.filter((report) => !report.collection)]
    : catalog.roots[scope];

/** The tab an element is in. */
export const scopeOf = (entity: Entity) => {
  const scope = SCOPE_BY_ID[entity.scope];
  return scope.within ? SCOPE_BY_ID[scope.within] : scope;
};

/** The path of an element as stored in the relation table: "Sales > Revenue > ARR". */
export const pathString = (entity: Entity) =>
  pathOf(entity)
    .map((e) => e.name)
    .join(PATH_SEPARATOR);

/** Where an element is, in a line: "Sales / Overview". */
export const parentsOf = (entity: Entity) =>
  placeOf(entity)
    .slice(0, -1)
    .map((e) => e.name)
    .join(" / ");
