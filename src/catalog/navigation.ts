import { type Entity, pathOf } from "./model";
import type { ScopeId } from "./schema";

export interface Selection {
  l1?: string;
  l2?: string;
  l3?: string;
}

export const validateSelection = (search: Record<string, unknown>): Selection => {
  const pick = (value: unknown) => (typeof value === "string" && value ? value : undefined);
  return { l1: pick(search.l1), l2: pick(search.l2), l3: pick(search.l3) };
};

/** Route params and search that open an entity. */
export function linkTo(entity: Entity): { params: { scope: ScopeId }; search: Selection } {
  const [l1, l2, l3] = pathOf(entity).map((e) => e.name);
  return { params: { scope: entity.scope }, search: { l1, l2, l3 } };
}
