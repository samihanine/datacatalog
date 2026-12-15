import { getRouteApi } from "@tanstack/react-router";
import { useCatalog } from "@/catalog/catalog-context";
import { rememberLocation } from "@/catalog/last-location";
import { type Entity, entityKey } from "@/catalog/model";
import { SCOPE_BY_ID, type ScopeId } from "@/catalog/schema";
import { EntityTabs } from "@/components/catalog/entity-tabs";
import { LevelSidebar } from "@/components/catalog/level-sidebar";
import { ScopeOverview } from "@/components/catalog/scope-overview";

const route = getRouteApi("/$scope");

export function ScopePage() {
  const { scope: scopeId } = route.useParams();
  const search = route.useSearch();
  const { catalog } = useCatalog();

  const scopeKey = scopeId as ScopeId;
  const { l1: s1, l2: s2, l3: s3 } = search;
  // Written while rendering so the header tabs, rendered next, already see it.
  if (s1) rememberLocation(scopeKey, { l1: s1, l2: s2, l3: s3 });

  if (!catalog) return null;

  const scope = SCOPE_BY_ID[scopeId as ScopeId];
  const [t1, t2, t3] = scope.levels;
  const find = (table: typeof t1, name: string | undefined, parent?: Entity) => {
    if (!name) return undefined;
    const entity = catalog.byKey.get(entityKey(table, name));
    return entity && (!parent || entity.parent === parent) ? entity : undefined;
  };
  // No explicit selection: open the first level-1 element.
  const l1 = find(t1, search.l1) ?? catalog.roots[scope.id][0];
  const l2 = l1 && find(t2, search.l2, l1);
  const l3 = l2 && find(t3, search.l3, l2);
  const selected = l3 ?? l2 ?? l1;

  const chain = [l1, l2, l3].filter((entity): entity is Entity => Boolean(entity));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <LevelSidebar key={scope.id} scope={scope} roots={catalog.roots[scope.id]} chain={chain} />

      <main className="min-w-0 flex-1 scrollbar-thin p-5 lg:overflow-y-auto">
        {selected ? (
          <div className="mx-auto max-w-4xl">
            <EntityTabs catalog={catalog} entity={selected} />
          </div>
        ) : (
          <ScopeOverview catalog={catalog} scope={scope} />
        )}
      </main>
    </div>
  );
}
