import { motion } from "motion/react";
import { useState } from "react";
import type { Catalog, Entity } from "@/catalog/model";
import { childTables, TABLE_LABELS } from "@/catalog/schema";
import { cn } from "@/lib/utils";
import { entityStyle } from "./entity-chip";
import {
  BusinessRulesBlock,
  ChildrenBlock,
  childrenOf,
  DescriptionBlock,
  DetailsBlock,
  EntityHeader,
  ExamplesBlock,
  FiltersBlock,
  FormulaBlock,
  PreviewBlock,
  ReportsBlock,
  TextsBlock,
} from "./entity-detail";
import { RelationsPanel } from "./relations-panel";
import { SynonymCards } from "./synonym-cards";

interface Tab {
  id: string;
  label: string;
  count?: number;
}

/**
 * Detail of an entity: a header, then tabs. Overview always comes first; Children, Synonyms and the links to
 * the other scopes only appear when the entity has something to show for them.
 */
export function EntityTabs({ catalog, entity }: { catalog: Catalog; entity: Entity }) {
  // Synonyms exist for terms, columns and measures only; those always get the tab so a missing column is easy to spot.
  const hasSynonyms = ["term", "column", "measure"].includes(entity.table);

  const tabs: Tab[] = [
    { id: "overview", label: "Overview" },
    ...childTables(entity.table).map((table) => ({
      id: `children-${table}`,
      label: TABLE_LABELS[table].plural,
      count: childrenOf(entity, table).length,
    })),
    ...(hasSynonyms
      ? [{ id: "synonyms", label: "Synonyms", count: entity.enSynonyms.length + entity.frSynonyms.length }]
      : []),
    { id: "relations", label: "Relations", count: catalog.relations.get(entity.key)?.length ?? 0 },
    { id: "details", label: "Details" },
  ];

  // The chosen tab sticks while browsing siblings, and falls back to Overview when the new entity has no such tab.
  const [chosen, setChosen] = useState("overview");
  const current = tabs.some((tab) => tab.id === chosen) ? chosen : "overview";

  return (
    <article style={entityStyle(entity.color)} className="flex flex-col gap-4">
      <EntityHeader entity={entity} />
      <div role="tablist" className={cn("flex scrollbar-thin gap-1 overflow-x-auto border-b")}>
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
            <PreviewBlock entity={entity} />
            <DescriptionBlock entity={entity} />
            <BusinessRulesBlock entity={entity} />
            <ReportsBlock entity={entity} />
            <TextsBlock entity={entity} />
            <FiltersBlock entity={entity} />
            <FormulaBlock entity={entity} />
            <ExamplesBlock entity={entity} />
          </>
        )}
        {childTables(entity.table).map(
          (table) => current === `children-${table}` && <ChildrenBlock key={table} entity={entity} table={table} />,
        )}
        {current === "relations" && <RelationsPanel catalog={catalog} entity={entity} />}
        {current === "details" && <DetailsBlock entity={entity} />}
        {current === "synonyms" && <SynonymCards entity={entity} />}
      </motion.div>
    </article>
  );
}
