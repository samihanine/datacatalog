import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { type Catalog, type Entity, relatedLeaves, scopeOf } from "@/catalog/model";
import { cn } from "@/lib/utils";
import { entityStyle } from "./entity-chip";
import {
  ChildrenBlock,
  DescriptionBlock,
  EntityHeader,
  ExamplesBlock,
  FormulaBlock,
  LayoutBlock,
} from "./entity-detail";
import { LinkedPanel, otherScopes } from "./related-panels";
import { SynonymCards } from "./synonym-cards";

interface Tab {
  id: string;
  label: string;
  count?: number;
}

/**
 * Detail of an entity: a header, then tabs. Overview always comes first; Layout, Children, Synonyms and the links to
 * the other scopes only appear when the entity has something to show for them.
 */
export function EntityTabs({ catalog, entity }: { catalog: Catalog; entity: Entity }) {
  const related = useMemo(() => relatedLeaves(catalog, entity), [catalog, entity]);
  const scope = scopeOf(entity);
  const hasLayout =
    entity.table === "page"
      ? entity.children.some((section) => section.position)
      : entity.table === "section" && Boolean(entity.position);

  // Synonyms exist for terms and fields only; those always get the tab so a missing column is easy to spot.
  const hasSynonyms = entity.table === "term" || entity.table === "field";

  const tabs: Tab[] = [
    { id: "overview", label: "Overview" },
    ...(hasLayout ? [{ id: "layout", label: "Layout" }] : []),
    ...(entity.level === 2
      ? [
          {
            id: "children",
            label: (scope.labels as readonly string[])[entity.level] ?? "Children",
            count: entity.children.length,
          },
        ]
      : []),
    ...(hasSynonyms
      ? [{ id: "synonyms", label: "Synonyms", count: entity.enSynonyms.length + entity.frSynonyms.length }]
      : []),
    // Links go through sections, so only the deepest level shows them.
    ...(entity.level === 3
      ? otherScopes(entity).map((s) => ({ id: `linked-${s.id}`, label: s.label, count: related[s.id].length }))
      : []),
  ];

  // The chosen tab sticks while browsing siblings, and falls back to Overview when the new entity has no such tab.
  const [chosen, setChosen] = useState("overview");
  const current = tabs.some((tab) => tab.id === chosen) ? chosen : "overview";

  return (
    <article style={entityStyle(entity.color)} className="flex flex-col gap-4">
      <EntityHeader entity={entity} />
      <div
        role="tablist"
        className={cn("flex scrollbar-thin gap-1 overflow-x-auto border-b", tabs.length < 2 && "hidden")}
      >
        {tabs.map((tab) => {
          const active = tab.id === current;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setChosen(tab.id)}
              className={cn(
                "relative flex items-center gap-1.5 px-3 py-2 text-sm whitespace-nowrap transition-colors",
                active ? "font-medium" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span className="text-muted-foreground text-xs tabular-nums">{tab.count}</span>
              )}
              {active && (
                <motion.span
                  layoutId="detail-tab"
                  className="bg-foreground absolute inset-x-2 -bottom-px h-0.5 rounded-full"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
            </button>
          );
        })}
      </div>

      <motion.div
        key={`${entity.key}-${current}`}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.15 }}
        className="flex max-w-3xl flex-col gap-4"
      >
        {current === "overview" && (
          <>
            <FormulaBlock entity={entity} />
            <DescriptionBlock entity={entity} />
            <ExamplesBlock entity={entity} />
            {entity.level === 1 && <ChildrenBlock entity={entity} />}
          </>
        )}
        {current === "layout" && <LayoutBlock entity={entity} />}
        {current === "children" && <ChildrenBlock entity={entity} />}
        {current.startsWith("linked-") &&
          otherScopes(entity)
            .filter((s) => `linked-${s.id}` === current)
            .map((s) => <LinkedPanel key={s.id} catalog={catalog} entity={entity} scope={s} related={related} />)}
        {current === "synonyms" && <SynonymCards entity={entity} />}
      </motion.div>
    </article>
  );
}
