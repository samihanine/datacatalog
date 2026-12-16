import type { CatalogData, Row } from "./excel";
import {
  COLOR_COLUMN,
  type Level,
  nameColumn,
  pathColumns,
  SCOPE_BY_ID,
  SCOPES,
  type ScopeId,
  TABLE_BY_NAME,
  type TableName,
} from "./schema";

export interface Position {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** "mot1, mot2" → ["mot1", "mot2"] */
export const splitList = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

/** Examples are separated by a semicolon or a line break, so an example can contain commas. */
export const splitExamples = (value: string | undefined) =>
  (value ?? "")
    .split(/[;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

/** "x,y,w,h" with four non-negative numbers, otherwise undefined. */
export function parsePosition(value: string | undefined): Position | undefined {
  const parts = (value ?? "").split(",").map((part) => part.trim());
  if (parts.length !== 4 || parts.some((part) => !/^\d+(\.\d+)?$/.test(part))) return undefined;
  const [x, y, w, h] = parts.map(Number) as [number, number, number, number];
  return { x, y, w, h };
}

export const isHttpUrl = (value: string | undefined) => /^https?:\/\/\S+$/i.test(value ?? "");

export interface Entity {
  key: string;
  table: TableName;
  scope: ScopeId;
  level: Level;
  name: string;
  summary: string;
  description: string;
  url?: string;
  position?: Position;
  frSynonyms: string[];
  enSynonyms: string[];
  formula: string;
  examples: string[];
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
  /** Section key → linked term keys / field keys, and the reverse. */
  sectionTerms: Map<string, Set<string>>;
  sectionFields: Map<string, Set<string>>;
  termSections: Map<string, Set<string>>;
  fieldSections: Map<string, Set<string>>;
  issues: Issue[];
  counts: Record<TableName, number>;
}

/** Identity of an element: its table and the names along its path (names repeat under different parents). */
export const entityKey = (table: TableName, path: string[]) => `${table}:${path.join("\u241F")}`;

const normalizeColor = (value: string | undefined) => {
  const hex = value?.trim().replace(/^#/, "") ?? "";
  if (/^[0-9a-f]{3}$/i.test(hex)) return `#${[...hex].map((c) => c + c).join("")}`;
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex}` : undefined;
};

const addLink = (map: Map<string, Set<string>>, from: string, to: string) => {
  const set = map.get(from) ?? new Set<string>();
  set.add(to);
  map.set(from, set);
};

export function buildCatalog(data: CatalogData): Catalog {
  const byKey = new Map<string, Entity>();
  const byTable = new Map<TableName, Entity[]>();
  const issues: Issue[] = [];
  const roots = { glossary: [], usage: [], dictionary: [] } as Record<ScopeId, Entity[]>;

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
    scope.levels.forEach((table, index) => {
      const def = TABLE_BY_NAME[table];
      const level = (index + 1) as Level;
      for (const row of data[table]) {
        const name = row[nameColumn(table)] ?? "";
        if (!name) {
          issues.push({ table, message: `A row in "${table}" has no ${nameColumn(table)}.` });
          continue;
        }
        if (row.url && !isHttpUrl(row.url)) {
          issues.push({ table, message: `"${name}" has a url that does not start with http:// or https://.` });
        }
        if (row.position && !parsePosition(row.position)) {
          issues.push({
            table,
            message: `"${name}" has a position "${row.position}". Expected x,y,w,h, for example 0,200,1000,400.`,
          });
        }
        let parent: Entity | undefined;
        if (level > 1) {
          const parentTable = scope.levels[index - 1] as TableName;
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
          summary: row.summary ?? "",
          description: row.description ?? "",
          color: level === 1 ? normalizeColor(row[COLOR_COLUMN]) : parent?.color,
          url: row.url || undefined,
          position: parsePosition(row.position),
          frSynonyms: splitList(row.fr_synonyms),
          enSynonyms: splitList(row.en_synonyms),
          formula: row.formula ?? "",
          examples: splitExamples(row.examples),
          parent,
          children: [],
          row,
        };
        if (parent) parent.children.push(entity);
        else roots[scope.id].push(entity);
        byKey.set(key, entity);
        byTable.set(table, [...(byTable.get(table) ?? []), entity]);
      }
    });
  }

  const sectionTerms = new Map<string, Set<string>>();
  const termSections = new Map<string, Set<string>>();
  const sectionFields = new Map<string, Set<string>>();
  const fieldSections = new Map<string, Set<string>>();

  const link = (
    table: TableName,
    other: TableName,
    forward: Map<string, Set<string>>,
    backward: Map<string, Set<string>>,
  ) => {
    for (const row of data[table]) {
      const section = resolve("section", row).entity;
      const target = resolve(other, row).entity;
      if (!section || !target) {
        issues.push({
          table,
          message: `Link "${row.section_name}" → "${row[nameColumn(other)]}" points to something that does not exist, or that exists several times without its full path.`,
        });
        continue;
      }
      addLink(forward, section.key, target.key);
      addLink(backward, target.key, section.key);
    }
  };
  link("section_term", "term", sectionTerms, termSections);
  link("section_field", "field", sectionFields, fieldSections);

  const counts = Object.fromEntries(Object.entries(data).map(([table, rows]) => [table, rows.length])) as Record<
    TableName,
    number
  >;

  return { byKey, roots, sectionTerms, sectionFields, termSections, fieldSections, issues, counts };
}

/** The entity itself when it is a leaf, otherwise all its level-3 descendants. */
export function leaves(entity: Entity): Entity[] {
  if (entity.level === 3) return [entity];
  return entity.children.flatMap(leaves);
}

const collect = (catalog: Catalog, keys: Iterable<string>) => {
  const result: Entity[] = [];
  for (const key of new Set(keys)) {
    const entity = catalog.byKey.get(key);
    if (entity) result.push(entity);
  }
  return result;
};

const via = (map: Map<string, Set<string>>, keys: string[]) => keys.flatMap((key) => [...(map.get(key) ?? [])]);

/**
 * Leaves of the two other scopes linked to an entity, through all its descendants, without duplicates.
 * Every link goes through sections: term ↔ section ↔ field.
 */
export function relatedLeaves(catalog: Catalog, entity: Entity): Record<ScopeId, Entity[]> {
  const own = leaves(entity).map((e) => e.key);
  let sections: string[];
  if (entity.scope === "usage") sections = own;
  else if (entity.scope === "glossary") sections = via(catalog.termSections, own);
  else sections = via(catalog.fieldSections, own);

  return {
    usage: entity.scope === "usage" ? [] : collect(catalog, sections),
    glossary: entity.scope === "glossary" ? [] : collect(catalog, via(catalog.sectionTerms, sections)),
    dictionary: entity.scope === "dictionary" ? [] : collect(catalog, via(catalog.sectionFields, sections)),
  };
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

export const scopeOf = (entity: Entity) => SCOPE_BY_ID[entity.scope];
