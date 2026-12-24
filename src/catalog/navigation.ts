import { type Entity, pathOf } from "./model";
import type { ScopeId, TableName } from "./schema";

export interface Selection {
  /** Usage: a collection itself, rather than one of its reports. */
  collection?: string;
  l1?: string;
  l2?: string;
  l3?: string;
  l4?: string;
  /** "measure" when `l2` names a measure: a table of the dataset can have the same name. */
  kind?: "measure";
}

export const validateSelection = (search: Record<string, unknown>): Selection => {
  const pick = (value: unknown) => (typeof value === "string" && value ? value : undefined);
  return {
    collection: pick(search.collection),
    l1: pick(search.l1),
    l2: pick(search.l2),
    l3: pick(search.l3),
    l4: pick(search.l4),
    kind: search.kind === "measure" ? "measure" : undefined,
  };
};

/** Names from level 1 down → the address that selects them. `table`: what the last one is. */
export const selectionOf = ([l1, l2, l3, l4]: string[], table?: TableName): Selection => ({
  l1,
  l2,
  l3,
  l4,
  kind: table === "measure" ? "measure" : undefined,
});

/** Route params and search that open an entity. */
export function linkTo(entity: Entity): { params: { scope: ScopeId }; search: Selection } {
  if (entity.table === "collection") return { params: { scope: "usage" }, search: { collection: entity.name } };
  return {
    params: { scope: entity.scope },
    search: selectionOf(
      pathOf(entity).map((e) => e.name),
      entity.table,
    ),
  };
}
