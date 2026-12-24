import { isFilterPicture, picturesOf } from "@shared/guide";
import type { ViewerSource } from "@shared/viewer";
import type { CatalogData } from "./excel";
import { buildCatalog, type Catalog, type Entity, entityKey } from "./model";
import { ENTITY_TABLES, PATH_SEPARATOR, type TableName } from "./schema";

/** The dataset a report reads: the one it is related to, else those of the fields its visuals show. */
export function datasetsOf(catalog: Catalog, report: Entity): Entity[] {
  const related = (entity: Entity) =>
    (catalog.relations.get(entity.key) ?? []).filter((other) => other.scope === "dictionary");
  const own = related(report).filter((other) => other.table === "dataset");
  if (own.length) return own;
  const inside = (entity: Entity): Entity[] => [...related(entity), ...entity.children.flatMap(inside)];
  const root = (entity: Entity): Entity => (entity.parent ? root(entity.parent) : entity);
  return [...new Set(inside(report).map(root))];
}

/** The keys of what goes with one report: itself, its dataset and the whole glossary. */
export const aboutReport = (catalog: Catalog, report: Entity) =>
  new Set([report, ...catalog.roots.glossary, ...datasetsOf(catalog, report)].map((entity) => entity.key));

/**
 * What the exported app holds: the chosen reports, domains and datasets (their keys) with all that is in them, the
 * collections of these reports, and the relations between two elements of the file.
 */
export function viewerSource(data: CatalogData, chosen: Set<string>): ViewerSource {
  const catalog = buildCatalog(data);
  const kept = new Map<string, Entity>();
  const keep = (entity: Entity) => {
    kept.set(entity.key, entity);
    entity.children.forEach(keep);
  };
  for (const key of chosen) {
    const entity = catalog.byKey.get(key);
    if (!entity) continue;
    keep(entity);
    if (entity.collection) keep(entity.collection);
  }
  const rows = new Set([...kept.values()].map((entity) => entity.row));
  /** An end of a relation that is in the file. */
  const there = (type = "", path = "") =>
    kept.has(
      entityKey(
        type as TableName,
        path.split(PATH_SEPARATOR).map((part) => part.trim()),
      ),
    );
  const written: CatalogData = {
    ...data,
    ...Object.fromEntries(ENTITY_TABLES.map(({ name }) => [name, data[name].filter((row) => rows.has(row))])),
    relation: data.relation.filter((row) => there(row.from_type, row.from_path) && there(row.to_type, row.to_path)),
    // Given apart, and only the ones that are shown.
    image: [],
  };
  const named = new Set(
    Object.values(written).flatMap((table) => table.flatMap((row) => Object.values(row).flatMap(picturesOf))),
  );
  const shown = (name: string) => named.has(name) || (written.report.length > 0 && isFilterPicture(name));
  return { data: written, images: Object.fromEntries([...catalog.images].filter(([name]) => shown(name))) };
}
