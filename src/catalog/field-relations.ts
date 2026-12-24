import type { FieldRef, FieldUse } from "@shared/fields";
import type { ReportStructure } from "@shared/guide";
import { parseDatasetLink, parseLink } from "@shared/links";
import type { Row } from "./excel";
import { type Catalog, type Entity, pathString, roleOf } from "./model";
import { DEFAULT_FLAG, DEFAULT_STATUS, PATH_SEPARATOR, type TableName } from "./schema";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The column or the measure of the dictionary a field of Power BI is. */
export function findField(dataset: Entity, ref: FieldRef): Entity | undefined {
  const named = (list: Entity[], table: TableName, name: string) =>
    list.find((entity) => entity.table === table && same(entity.name, name));
  if (ref.measure) return named(dataset.children, "measure", ref.name);
  return named(named(dataset.children, "table", ref.table)?.children ?? [], "column", ref.name);
}

/**
 * The semantic model of the dictionary a report reads: the one Power BI names, else the one the catalog relates it to
 * (a copy of a model has its own address), else the one that has the most of its fields.
 */
export function datasetOf(catalog: Catalog, report: Entity | undefined, uses: FieldRef[], id?: string) {
  const { dictionary } = catalog.roots;
  const known = id && dictionary.find((dataset) => parseDatasetLink(dataset.url)?.dataset === id.toLowerCase());
  if (known) return known;
  const related = report && catalog.relations.get(report.key)?.find((other) => other.table === "dataset");
  if (related) return related;
  const counts = dictionary.map((dataset) => uses.filter((ref) => findField(dataset, ref)).length);
  const most = Math.max(0, ...counts);
  return most ? dictionary[counts.indexOf(most)] : undefined;
}

const everyUse = ({ pages, filters = [] }: ReportStructure) => [
  ...filters,
  ...pages.flatMap((page) => [...(page.filters ?? []), ...page.visuals.flatMap((visual) => visual.fields ?? [])]),
];

export interface FieldRows {
  rows: Row[];
  /** The model the fields were looked for in; none when the dictionary has none of them. */
  dataset?: Entity;
  /** Fields the dictionary does not have. */
  missing: string[];
}

/**
 * The relations between the visuals, the pages and the report and the fields they use, with their role. `added`: rows
 * about to be written with them (an element is known by its address). The relations already there are left out.
 */
export function fieldRows(
  catalog: Catalog,
  report: Pick<Entity, "name" | "children"> | Entity,
  structure: ReportStructure & { dataset?: string },
  added: Partial<Record<TableName, Row[]>> = {},
): FieldRows {
  const existing = "key" in report ? report : undefined;
  const dataset = datasetOf(catalog, existing, everyUse(structure), structure.dataset);
  const rows: Row[] = [];
  const missing = new Set<string>();
  const relate = (type: TableName, path: string, entity: Entity | undefined, target: Entity, role?: string) => {
    if (entity && catalog.relations.get(entity.key)?.includes(target)) return;
    rows.push({
      from_type: type,
      from_path: path,
      to_type: target.table,
      to_path: pathString(target),
      role: role ?? "",
      status: DEFAULT_STATUS,
      reliability: "high",
      flag: DEFAULT_FLAG,
    });
  };
  if (!dataset) return { rows, missing: [] };

  // Power BI's id → where the element is in the catalog. A visual explained in two sections is there twice.
  const places = new Map<string, { type: TableName; path: string; entity?: Entity }[]>();
  const place = (id: string | undefined, at: { type: TableName; path: string; entity?: Entity }) =>
    id && places.set(id, [...(places.get(id) ?? []), at]);
  for (const page of report.children) {
    place(parseLink(page.url)?.page, { type: "page", path: pathString(page), entity: page });
    for (const visual of page.children.flatMap((section) => section.children))
      place(parseLink(visual.url)?.visual, { type: "visual", path: pathString(visual), entity: visual });
  }
  const joined = (...names: (string | undefined)[]) => names.join(PATH_SEPARATOR);
  for (const row of added.page ?? [])
    place(parseLink(row.url)?.page, { type: "page", path: joined(row.report_name, row.page_name) });
  for (const row of added.visual ?? [])
    place(parseLink(row.url)?.visual, {
      type: "visual",
      path: joined(row.report_name, row.page_name, row.section_name, row.visual_name),
    });

  const relateAll = (at: { type: TableName; path: string; entity?: Entity }, uses: FieldUse[] = []) => {
    for (const use of uses) {
      const target = findField(dataset, use);
      if (target) relate(at.type, at.path, at.entity, target, use.roles.join(", "));
      else missing.add(use.measure ? use.name : `${use.table}[${use.name}]`);
    }
  };
  const whole = { type: "report" as const, path: report.name, entity: existing };
  relate("report", report.name, existing, dataset);
  relateAll(whole, structure.filters);
  for (const page of structure.pages) {
    for (const at of places.get(page.id) ?? []) relateAll(at, page.filters);
    for (const visual of page.visuals) for (const at of places.get(visual.id) ?? []) relateAll(at, visual.fields);
  }
  return { rows, dataset, missing: [...missing] };
}

export interface NewSynonyms {
  entity: Entity;
  names: string[];
}

/**
 * The names the visuals of a report give to the fields of the dictionary, to add to their synonyms. Left out: the ones
 * already there, and the name of another field of the model ("Sales" on a measure "Sales Last Week"), which would
 * lead a search to the wrong one.
 */
export function newSynonyms(
  catalog: Catalog,
  report: Entity | undefined,
  structure: ReportStructure & { dataset?: string },
): NewSynonyms[] {
  const uses = everyUse(structure);
  const dataset = datasetOf(catalog, report, uses, structure.dataset);
  if (!dataset) return [];
  const taken = new Set(
    dataset.children
      .flatMap((child) => (child.table === "measure" ? [child] : child.children))
      .map((field) => field.name.toLowerCase()),
  );
  const found = new Map<Entity, string[]>();
  for (const use of uses) {
    const entity = use.names && findField(dataset, use);
    if (!entity) continue;
    const names = found.get(entity) ?? [];
    for (const shown of use.names ?? []) {
      // The synonyms are separated by commas.
      const name = shown.replaceAll(",", " ").replace(/\s+/g, " ").trim();
      const known = [...names, ...entity.enSynonyms].some((other) => same(other, name));
      if (name && !known && !taken.has(name.toLowerCase())) names.push(name);
    }
    if (names.length) found.set(entity, names);
  }
  return [...found].map(([entity, names]) => ({ entity, names }));
}

/** The relations of an element whose role says how it uses a field, by role; and the others. */
export function splitRelations(catalog: Catalog, entity: Entity) {
  const related = catalog.relations.get(entity.key) ?? [];
  const isField = (other: Entity) => other.table === "column" || other.table === "measure";
  return {
    fields: related.filter(isField).map((other) => ({ entity: other, role: roleOf(catalog, entity, other) ?? "" })),
    others: related.filter((other) => !isField(other)),
  };
}
