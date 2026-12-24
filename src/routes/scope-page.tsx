import { getRouteApi } from "@tanstack/react-router";
import { useCatalog } from "@/catalog/catalog-context";
import { rememberLocation } from "@/catalog/last-location";
import { type Entity, topOf } from "@/catalog/model";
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
  const { collection, l1: s1, l2: s2, l3: s3, l4: s4, kind } = search;
  // Written while rendering so the header tabs, rendered next, already see it.
  if (s1 || collection) rememberLocation(scopeKey, { collection, l1: s1, l2: s2, l3: s3, l4: s4, kind });

  if (!catalog) return null;

  const scope = SCOPE_BY_ID[scopeId as ScopeId];
  // Names repeat under different parents, so each level is looked up among the children of the one above.
  const top = topOf(catalog, scope.id);
  const named = catalog.roots[scope.id].find((e) => e.name === s1);
  const root = named ?? top.find((e) => e.table === "collection" && e.name === collection) ?? top[0];
  // A collection stands above the four levels of its reports.
  const above = root?.table === "collection" ? root : root?.collection;
  const l1 = root === above ? undefined : root;
  const l2 = l1?.children.find((e) => e.name === search.l2 && (e.table === "measure") === (kind === "measure"));
  const l3 = l2?.children.find((e) => e.name === search.l3);
  const l4 = l3?.children.find((e) => e.name === search.l4);
  const selected = l4 ?? l3 ?? l2 ?? l1 ?? above;

  const chain = [above, l1, l2, l3, l4].filter((entity): entity is Entity => Boolean(entity));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <LevelSidebar key={scope.id} scope={scope} roots={top} chain={chain} />

      <main className="min-w-0 flex-1 scrollbar-thin p-5 lg:overflow-y-auto">
        <div className="mx-auto max-w-7xl">
          {selected ? (
            <EntityTabs catalog={catalog} entity={selected} />
          ) : (
            <ScopeOverview catalog={catalog} scope={scope} />
          )}
        </div>
      </main>
    </div>
  );
}
