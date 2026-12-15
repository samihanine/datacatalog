import type { CatalogData, Row } from "./excel";
import {
  COLOR_COLUMN,
  type Level,
  nameColumn,
  SCOPE_BY_ID,
  SCOPES,
  type ScopeId,
  TABLE_BY_NAME,
  type TableName,
} from "./schema";

export interface Entity {
  key: string;
  table: TableName;
  scope: ScopeId;
  level: Level;
  name: string;
  summary: string;
  description: string;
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

export const entityKey = (table: TableName, name: string) => `${table}:${name}`;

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
  const issues: Issue[] = [];
  const roots = { glossary: [], usage: [], dictionary: [] } as Record<ScopeId, Entity[]>;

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
        const key = entityKey(table, name);
        if (byKey.has(key)) {
          issues.push({
            table,
            message: `"${name}" appears more than once in "${table}". Only the first row is used.`,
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
          color: level === 1 ? normalizeColor(row[COLOR_COLUMN]) : undefined,
          children: [],
          row,
        };
        if (level === 1) {
          roots[scope.id].push(entity);
        } else {
          const parentTable = scope.levels[index - 1] as TableName;
          const parentName = row[def.parentColumn ?? ""] ?? "";
          const parent = byKey.get(entityKey(parentTable, parentName));
          if (!parent) {
            issues.push({
              table,
              message: parentName
                ? `"${name}" points to ${parentTable} "${parentName}", which does not exist.`
                : `"${name}" has no ${def.parentColumn}.`,
            });
          } else {
            entity.parent = parent;
            entity.color = parent.color;
            parent.children.push(entity);
          }
        }
        byKey.set(key, entity);
      }
    });
  }

  // A term's domain_name must match the domain of its category.
  for (const row of data.term) {
    const term = byKey.get(entityKey("term", row.term_name ?? ""));
    const domain = term?.parent?.parent;
    if (term && domain && row.domain_name && row.domain_name !== domain.name) {
      issues.push({
        table: "term",
        message: `"${term.name}" says domain "${row.domain_name}" but its category belongs to "${domain.name}".`,
      });
    }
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
      const section = entityKey("section", row.section_name ?? "");
      const target = entityKey(other, row[nameColumn(other)] ?? "");
      if (!byKey.has(section) || !byKey.has(target)) {
        issues.push({
          table,
          message: `Link "${row.section_name}" → "${row[nameColumn(other)]}" points to something that does not exist.`,
        });
        continue;
      }
      addLink(forward, section, target);
      addLink(backward, target, section);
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
