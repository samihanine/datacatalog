import { isFilterPicture, picturesOf } from "@shared/guide";
import type { ViewerSource } from "@shared/viewer";
import type { CatalogData } from "./excel";
import { buildCatalog, type Entity, entityKey } from "./model";
import { PATH_SEPARATOR, type TableName } from "./schema";

const USAGE: TableName[] = ["collection", "report", "page", "section", "visual"];

/** What the exported app holds: one report with its collection, the whole glossary and the whole dictionary. */
export function viewerSource(data: CatalogData, report: Entity): ViewerSource {
  const catalog = buildCatalog(data);
  const mine = catalog.byKey.get(report.key);
  const kept = new Map<string, Entity>();
  const keep = (entity: Entity | undefined) => {
    if (!entity) return;
    kept.set(entity.key, entity);
    entity.children.forEach(keep);
  };
  keep(mine);
  keep(mine?.collection);
  const rows = new Set([...kept.values()].map((entity) => entity.row));
  /** An end of a relation that is in the file. */
  const there = (type = "", path = "") =>
    !USAGE.includes(type as TableName) ||
    kept.has(
      entityKey(
        type as TableName,
        path.split(PATH_SEPARATOR).map((part) => part.trim()),
      ),
    );
  const chosen: CatalogData = {
    ...data,
    ...Object.fromEntries(USAGE.map((table) => [table, data[table].filter((row) => rows.has(row))])),
    relation: data.relation.filter((row) => there(row.from_type, row.from_path) && there(row.to_type, row.to_path)),
    // Given apart, and only the ones that are shown.
    image: [],
  };
  const named = new Set(
    Object.values(chosen).flatMap((table) => table.flatMap((row) => Object.values(row).flatMap(picturesOf))),
  );
  return {
    name: report.name,
    data: chosen,
    images: Object.fromEntries([...catalog.images].filter(([name]) => named.has(name) || isFilterPicture(name))),
  };
}
