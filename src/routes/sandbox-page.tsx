import { useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { TABLE_ICONS } from "@/catalog/icons";
import { type Catalog, type Entity, entityKey, relatedLeaves } from "@/catalog/model";
import { SCOPES, type TableName } from "@/catalog/schema";
import { entityStyle } from "@/components/catalog/entity-chip";
import {
  ChildrenBlock,
  DescriptionBlock,
  EntityDetail,
  EntityHeader,
  ExamplesBlock,
  FactsBlock,
  FormulaBlock,
  facts,
  LayoutBlock,
  SynonymsBlock,
} from "@/components/catalog/entity-detail";
import { LinkedPanel, otherScopes } from "@/components/catalog/related-panels";
import { cn } from "@/lib/utils";

interface LayoutProps {
  catalog: Catalog;
  entity: Entity;
}

const Linked = ({ catalog, entity }: LayoutProps) => {
  const related = relatedLeaves(catalog, entity);
  return (
    <>
      {otherScopes(entity).map((scope) => (
        <LinkedPanel key={scope.id} catalog={catalog} entity={entity} scope={scope} related={related} />
      ))}
    </>
  );
};

// 0. What the app shows today, for comparison.
function CurrentLayout({ catalog, entity }: LayoutProps) {
  return (
    <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
      <EntityDetail entity={entity} />
      <div className="flex flex-col gap-4">
        <Linked catalog={catalog} entity={entity} />
      </div>
    </div>
  );
}

// 1. Main + aside: content on the left, facts and links on the right. Same two columns at every level.
function AsideLayout({ catalog, entity }: LayoutProps) {
  return (
    <div className="flex flex-col gap-4">
      <EntityHeader entity={entity} />
      <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <LayoutBlock entity={entity} />
          <FormulaBlock entity={entity} />
          <DescriptionBlock entity={entity} />
          <ExamplesBlock entity={entity} />
          <ChildrenBlock entity={entity} />
        </div>
        <aside className="flex flex-col gap-4">
          <FactsBlock entity={entity} />
          <SynonymsBlock entity={entity} />
          <Linked catalog={catalog} entity={entity} />
        </aside>
      </div>
    </div>
  );
}

// 2. Facts strip: the attributes become a single line under the title, then a 3/2 split.
function StripLayout({ catalog, entity }: LayoutProps) {
  return (
    <div className="flex flex-col gap-4">
      <EntityHeader entity={entity} showSynonyms={false} />
      <dl className="flex flex-wrap divide-x rounded-xl border text-sm">
        {facts(entity).map((fact) => (
          <div key={fact.label} className="flex min-w-0 flex-col gap-0.5 px-4 py-2.5">
            <dt className="text-muted-foreground text-xs">{fact.label}</dt>
            <dd className="truncate">{fact.value}</dd>
          </div>
        ))}
        {(entity.enSynonyms.length > 0 || entity.frSynonyms.length > 0) && (
          <div className="flex min-w-0 flex-col gap-0.5 px-4 py-2.5">
            <dt className="text-muted-foreground text-xs">Also called</dt>
            <dd className="truncate">{[...entity.enSynonyms, ...entity.frSynonyms].join(", ")}</dd>
          </div>
        )}
      </dl>
      <div className="grid items-start gap-4 @4xl:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-4 @4xl:col-span-3">
          <DescriptionBlock entity={entity} />
          <FormulaBlock entity={entity} />
          <ExamplesBlock entity={entity} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 @4xl:col-span-2">
          <LayoutBlock entity={entity} />
          <ChildrenBlock entity={entity} />
          <Linked catalog={catalog} entity={entity} />
        </div>
      </div>
    </div>
  );
}

// 3. Tabs: one column, the secondary information moves behind tabs. Tabs with nothing in them disappear.
function TabsLayout({ catalog, entity }: LayoutProps) {
  const related = relatedLeaves(catalog, entity);
  const linkedCount = otherScopes(entity).reduce((sum, scope) => sum + related[scope.id].length, 0);
  const tabs = [
    { id: "overview", label: "Overview" },
    ...(entity.level < 3 ? [{ id: "children", label: `Children · ${entity.children.length}` }] : []),
    { id: "linked", label: `Linked · ${linkedCount}` },
    { id: "details", label: "Details" },
  ];
  const [tab, setTab] = useState("overview");
  const current = tabs.some((t) => t.id === tab) ? tab : "overview";
  return (
    <div className="flex flex-col gap-4">
      <EntityHeader entity={entity} showSynonyms={false} />
      <div className="flex gap-1 border-b">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm transition-colors",
              t.id === current
                ? "border-foreground font-medium"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {current === "overview" && (
        <div className="flex max-w-3xl flex-col gap-4">
          <FormulaBlock entity={entity} />
          <LayoutBlock entity={entity} />
          <DescriptionBlock entity={entity} />
          <ExamplesBlock entity={entity} />
        </div>
      )}
      {current === "children" && <ChildrenBlock entity={entity} />}
      {current === "linked" && (
        <div className="grid items-start gap-4 @3xl:grid-cols-2">
          <Linked catalog={catalog} entity={entity} />
        </div>
      )}
      {current === "details" && (
        <div className="grid items-start gap-4 @3xl:grid-cols-2">
          <FactsBlock entity={entity} />
          <SynonymsBlock entity={entity} />
        </div>
      )}
    </div>
  );
}

// 4. Grid of cards: every block is a card on a 12-column grid. Wide content spans more, small facts span less.
function GridLayout({ catalog, entity }: LayoutProps) {
  const scopes = otherScopes(entity);
  const related = relatedLeaves(catalog, entity);
  return (
    <div className="flex flex-col gap-4">
      <EntityHeader entity={entity} />
      <div className="grid items-start gap-4 @4xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 @4xl:col-span-8">
          <FormulaBlock entity={entity} />
          <DescriptionBlock entity={entity} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 @4xl:col-span-4">
          <FactsBlock entity={entity} />
          <SynonymsBlock entity={entity} />
          <ExamplesBlock entity={entity} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 empty:hidden @4xl:col-span-12">
          <LayoutBlock entity={entity} />
          <ChildrenBlock entity={entity} />
        </div>
        {scopes.map((scope) => (
          <div key={scope.id} className="min-w-0 @4xl:col-span-6">
            <LinkedPanel catalog={catalog} entity={entity} scope={scope} related={related} />
          </div>
        ))}
      </div>
    </div>
  );
}

const PROPOSALS: { id: string; title: string; text: string; Component: (props: LayoutProps) => React.ReactNode }[] = [
  {
    id: "0",
    title: "Current",
    text: "A single column of blocks, with the links to the other scopes on the right. Shown for comparison.",
    Component: CurrentLayout,
  },
  {
    id: "1",
    title: "Main and aside",
    text: "Two columns at every level: the content on the left (layout, formula, description, examples, children), the facts, synonyms and links on the right.",
    Component: AsideLayout,
  },
  {
    id: "2",
    title: "Facts strip",
    text: "The attributes fit in one line under the title, so the page is a clean 3/2 split: reading on the left, structure and links on the right.",
    Component: StripLayout,
  },
  {
    id: "3",
    title: "Tabs",
    text: "One narrow column. Children, links and details sit behind tabs, so a long description is never pushed down.",
    Component: TabsLayout,
  },
  {
    id: "4",
    title: "Cards grid",
    text: "A 12-column grid: description wide, facts narrow, children full width, and each linked scope on half a row.",
    Component: GridLayout,
  },
];

/** A representative entity for each table, preferring one with a lot of attributes. */
const PREFERRED: Partial<Record<TableName, string>> = {
  term: "Net sales",
  field: "crm.account.segment",
  report: "Sales Performance",
  page: "Pipeline",
  section: "Win rate by rep",
  dataset: "CRM",
  table: "crm.account",
  domain: "Sales",
  category: "Orders",
};

function sampleFor(catalog: Catalog, table: TableName): Entity | undefined {
  const preferred = PREFERRED[table];
  const found = preferred ? catalog.byKey.get(entityKey(table, preferred)) : undefined;
  return found ?? [...catalog.byKey.values()].find((entity) => entity.table === table);
}

export function SandboxPage() {
  const { catalog } = useCatalog();
  const [table, setTable] = useState<TableName>("term");
  if (!catalog) return null;
  const entity = sampleFor(catalog, table) ?? sampleFor(catalog, "domain");

  return (
    <div className="min-h-0 flex-1 scrollbar-thin overflow-y-auto p-5">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <header className="flex flex-col gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Sandbox</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Layouts for the detail of an element. Each one uses the same blocks at every level and shows only the
              blocks the element has data for. Pick a type to see how each layout adapts. Nothing here changes the app.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {SCOPES.map((scope) => (
              <div key={scope.id} className="flex items-center gap-1">
                <span className="text-muted-foreground mr-1 text-xs">{scope.label}</span>
                {scope.levels.map((level, i) => {
                  const Icon = TABLE_ICONS[level];
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setTable(level)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm transition-colors",
                        table === level ? "bg-foreground text-background border-foreground" : "hover:bg-muted",
                      )}
                    >
                      {Icon && <Icon className="size-3.5" />}
                      {scope.singular[i]}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </header>

        {entity &&
          PROPOSALS.map(({ id, title, text, Component }) => (
            <section key={`${id}-${entity.key}`} className="flex flex-col gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-medium">
                  <span className="bg-foreground text-background grid size-5 place-items-center rounded text-xs">
                    {id}
                  </span>
                  {title}
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">{text}</p>
              </div>
              <div style={entityStyle(entity.color)} className="@container rounded-xl border p-5">
                <Component catalog={catalog} entity={entity} />
              </div>
            </section>
          ))}
      </div>
    </div>
  );
}
