import { getRouteApi } from "@tanstack/react-router";
import { AnimatePresence } from "motion/react";
import { useCatalog } from "@/catalog/catalog-context";
import { type Entity, entityKey } from "@/catalog/model";
import { SCOPE_BY_ID, type ScopeId } from "@/catalog/schema";
import { EntityDetail } from "@/components/catalog/entity-detail";
import { NavColumn } from "@/components/catalog/nav-column";
import { RelatedPanels } from "@/components/catalog/related-panels";
import { ScopeOverview } from "@/components/catalog/scope-overview";

const route = getRouteApi("/$scope");

export function ScopePage() {
  const { scope: scopeId } = route.useParams();
  const search = route.useSearch();
  const { catalog } = useCatalog();
  if (!catalog) return null;

  const scope = SCOPE_BY_ID[scopeId as ScopeId];
  const [t1, t2, t3] = scope.levels;
  const find = (table: typeof t1, name: string | undefined, parent?: Entity) => {
    if (!name) return undefined;
    const entity = catalog.byKey.get(entityKey(table, name));
    return entity && (!parent || entity.parent === parent) ? entity : undefined;
  };
  const l1 = find(t1, search.l1);
  const l2 = l1 && find(t2, search.l2, l1);
  const l3 = l2 && find(t3, search.l3, l2);
  const selected = l3 ?? l2 ?? l1;

  const depth = l2 ? 3 : l1 ? 2 : 1;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="flex max-h-[60vh] shrink-0 overflow-x-auto border-b lg:max-h-none lg:border-b-0">
        <NavColumn
          title={scope.labels[0]}
          level={1}
          items={catalog.roots[scope.id]}
          selected={l1?.name}
          detailed={depth === 1}
          emptyLabel={`No ${scope.labels[0].toLowerCase()} yet`}
        />
        <AnimatePresence initial={false} mode="popLayout">
          {l1 && (
            <NavColumn
              key={`l2-${l1.key}`}
              title={scope.labels[1]}
              level={2}
              items={l1.children}
              selected={l2?.name}
              detailed={depth === 2}
              emptyLabel={`No ${scope.labels[1].toLowerCase()} in ${l1.name}`}
            />
          )}
          {l2 && (
            <NavColumn
              key={`l3-${l2.key}`}
              title={scope.labels[2]}
              level={3}
              items={l2.children}
              selected={l3?.name}
              detailed
              emptyLabel={`No ${scope.labels[2].toLowerCase()} in ${l2.name}`}
            />
          )}
        </AnimatePresence>
      </div>

      <main className="min-w-0 flex-1 scrollbar-thin p-5 lg:overflow-y-auto">
        {selected ? (
          <div className="mx-auto flex max-w-6xl flex-col gap-4 2xl:flex-row 2xl:items-start">
            <div className="min-w-0 flex-1">
              <EntityDetail entity={selected} />
            </div>
            <RelatedPanels catalog={catalog} entity={selected} className="2xl:sticky 2xl:top-0 2xl:w-80 2xl:shrink-0" />
          </div>
        ) : (
          <ScopeOverview catalog={catalog} scope={scope} />
        )}
      </main>
    </div>
  );
}
