import { ArrowLeftIcon, ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useMemo, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { type Catalog, type Entity, entityKey } from "@/catalog/model";
import { SCOPES, type ScopeDef } from "@/catalog/schema";
import { entityStyle } from "@/components/catalog/entity-chip";
import { cn } from "@/lib/utils";

/** Local selection for every proposal: names of the selected level 1, 2 and 3 entities. */
type Path = string[];

interface SidebarProps {
  catalog: Catalog;
  scope: ScopeDef;
  path: Path;
  /** Selects `entity` and drops everything deeper than it. */
  select: (entity: Entity) => void;
  /** Goes up to `depth` levels (0 clears the selection). */
  up: (depth: number) => void;
}

/** The selected entities for each level, stopping at the first level with no selection. */
function chainOf(catalog: Catalog, scope: ScopeDef, path: Path): Entity[] {
  const chain: Entity[] = [];
  for (const [i, name] of path.entries()) {
    const table = scope.levels[i];
    const entity = table && catalog.byKey.get(entityKey(table, name));
    if (!entity) break;
    chain.push(entity);
  }
  return chain;
}

const rowClass = (selected: boolean) =>
  cn(
    "relative flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
    selected ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
  );

function Dot({ entity }: { entity: Entity }) {
  return <span style={entityStyle(entity.color)} className="size-1.5 shrink-0 rounded-full bg-[var(--entity)]" />;
}

function Count({ entity }: { entity: Entity }) {
  return entity.level < 3 ? (
    <span className="text-muted-foreground ml-auto text-xs tabular-nums">{entity.children.length}</span>
  ) : null;
}

// A. Columns, compact: one fixed-width column per level; only the deepest one shows summaries.
function ColumnsSidebar({ catalog, scope, path, select }: SidebarProps) {
  const chain = chainOf(catalog, scope, path);
  const columns: { title: string; items: Entity[]; selected?: string }[] = [
    { title: scope.labels[0], items: catalog.roots[scope.id], selected: chain[0]?.name },
  ];
  if (chain[0]) columns.push({ title: scope.labels[1], items: chain[0].children, selected: chain[1]?.name });
  if (chain[1]) columns.push({ title: scope.labels[2], items: chain[1].children, selected: chain[2]?.name });
  return (
    <div className="flex h-full">
      {columns.map((column, index) => (
        <div key={column.title} className="flex w-44 shrink-0 flex-col border-r">
          <div className="text-muted-foreground px-3 pt-3 pb-1.5 text-xs font-medium tracking-wide uppercase">
            {column.title}
          </div>
          <ul className="flex-1 scrollbar-thin overflow-y-auto px-2 pb-2">
            {column.items.map((entity) => (
              <li key={entity.key}>
                <button
                  type="button"
                  onClick={() => select(entity)}
                  className={rowClass(entity.name === column.selected)}
                >
                  <Dot entity={entity} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{entity.name}</span>
                    {index === columns.length - 1 && (
                      <span className="text-muted-foreground block truncate text-xs font-normal">{entity.summary}</span>
                    )}
                  </span>
                  <Count entity={entity} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// B. Tree: a single column, levels indented, branches open and close.
function TreeSidebar({ catalog, scope, path, select }: SidebarProps) {
  const chain = chainOf(catalog, scope, path);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setClosed((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const renderNode = (entity: Entity): ReactNode => {
    const isOpen = entity.level < 3 && chain.includes(entity) && !closed.has(entity.key);
    const isSelected = chain[chain.length - 1] === entity;
    return (
      <li key={entity.key}>
        <div className="flex items-center">
          <button
            type="button"
            aria-label={isOpen ? "Collapse" : "Expand"}
            onClick={() => (chain.includes(entity) ? toggle(entity.key) : select(entity))}
            className={cn("text-muted-foreground grid size-5 place-items-center", entity.level === 3 && "invisible")}
          >
            <ChevronRightIcon className={cn("size-3.5 transition-transform", isOpen && "rotate-90")} />
          </button>
          <button type="button" onClick={() => select(entity)} className={cn(rowClass(isSelected), "flex-1 py-1")}>
            <Dot entity={entity} />
            <span className="truncate">{entity.name}</span>
          </button>
        </div>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.ul
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="ml-2.5 overflow-hidden border-l pl-1.5"
            >
              {entity.children.map(renderNode)}
            </motion.ul>
          )}
        </AnimatePresence>
      </li>
    );
  };

  return (
    <div className="h-full w-56 scrollbar-thin overflow-y-auto border-r p-2">
      <ul>{catalog.roots[scope.id].map(renderNode)}</ul>
    </div>
  );
}

// C. Rails: parent levels shrink to a slim rail with the color and initial; the deepest level stays open.
function RailsSidebar({ catalog, scope, path, select, up }: SidebarProps) {
  const chain = chainOf(catalog, scope, path);
  const depth = Math.min(chain.length, 2);
  const lists: Entity[][] = [catalog.roots[scope.id], chain[0]?.children ?? [], chain[1]?.children ?? []];
  const open = lists[depth] ?? [];
  const title = scope.labels[depth] ?? "";
  return (
    <div className="flex h-full">
      {chain.slice(0, depth).map((entity, level) => (
        <button
          key={entity.key}
          type="button"
          onClick={() => up(level)}
          title={entity.name}
          style={entityStyle(entity.color)}
          className="hover:bg-muted/60 flex w-9 shrink-0 flex-col items-center gap-3 border-r py-3 transition-colors"
        >
          <span className="size-2 rounded-full bg-[var(--entity)]" />
          <span className="text-muted-foreground max-h-40 truncate text-xs font-medium [writing-mode:vertical-rl]">
            {entity.name}
          </span>
        </button>
      ))}
      <div className="flex w-48 shrink-0 flex-col border-r">
        <div className="text-muted-foreground px-3 pt-3 pb-1.5 text-xs font-medium tracking-wide uppercase">
          {title}
        </div>
        <ul className="flex-1 scrollbar-thin overflow-y-auto px-2 pb-2">
          {open.map((entity) => (
            <li key={entity.key}>
              <button type="button" onClick={() => select(entity)} className={rowClass(chain.includes(entity))}>
                <Dot entity={entity} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{entity.name}</span>
                  <span className="text-muted-foreground block truncate text-xs font-normal">{entity.summary}</span>
                </span>
                <Count entity={entity} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// D. Drill-down: one list; picking an item opens its children, a breadcrumb goes back.
function DrillSidebar({ catalog, scope, path, select, up }: SidebarProps) {
  const chain = chainOf(catalog, scope, path);
  const parent = chain.length >= 3 ? chain[1] : chain[chain.length - 1];
  const items = chain.length === 0 ? catalog.roots[scope.id] : (parent?.children ?? []);
  const crumbs = chain.slice(0, chain.length >= 3 ? 2 : chain.length);
  return (
    <div className="flex h-full w-56 flex-col border-r">
      <div className="flex min-h-9 items-center gap-1 border-b px-2 text-xs">
        {crumbs.length === 0 ? (
          <span className="text-muted-foreground px-1 font-medium tracking-wide uppercase">{scope.labels[0]}</span>
        ) : (
          <>
            <button
              type="button"
              aria-label="Back"
              onClick={() => up(crumbs.length - 1)}
              className="hover:bg-muted grid size-6 place-items-center rounded"
            >
              <ArrowLeftIcon className="size-3.5" />
            </button>
            <span className="text-muted-foreground flex min-w-0 items-center gap-0.5 truncate">
              {crumbs.map((crumb, i) => (
                <span key={crumb.key} className="flex items-center gap-0.5 truncate">
                  {i > 0 && <ChevronRightIcon className="size-3 shrink-0" />}
                  <button
                    type="button"
                    onClick={() => up(i + 1)}
                    className={cn("truncate hover:underline", i === crumbs.length - 1 && "text-foreground font-medium")}
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
            </span>
          </>
        )}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.ul
          key={parent?.key ?? "root"}
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -8 }}
          transition={{ duration: 0.12 }}
          className="flex-1 scrollbar-thin overflow-y-auto p-2"
        >
          {items.map((entity) => (
            <li key={entity.key}>
              <button type="button" onClick={() => select(entity)} className={rowClass(chain.includes(entity))}>
                <Dot entity={entity} />
                <span className="truncate">{entity.name}</span>
                <Count entity={entity} />
                {entity.level < 3 && <ChevronRightIcon className="text-muted-foreground size-3.5" />}
              </button>
            </li>
          ))}
        </motion.ul>
      </AnimatePresence>
    </div>
  );
}

// E. Stack: all levels in one column; finished levels fold into a single line, the current one is open.
function StackSidebar({ catalog, scope, path, select, up }: SidebarProps) {
  const chain = chainOf(catalog, scope, path);
  const openLevel = Math.min(chain.length, 2);
  return (
    <div className="h-full w-56 scrollbar-thin overflow-y-auto border-r">
      {scope.labels.map((label, level) => {
        const parent = level === 0 ? undefined : chain[level - 1];
        if (level > 0 && !parent) return null;
        const items = level === 0 ? catalog.roots[scope.id] : (parent?.children ?? []);
        const picked = chain[level];
        const isOpen = level === openLevel;
        return (
          <div key={label} className="border-b last:border-b-0">
            <button
              type="button"
              onClick={() => up(level)}
              disabled={isOpen}
              className="flex w-full items-center gap-2 px-3 py-2 text-left disabled:cursor-default"
            >
              <ChevronDownIcon
                className={cn("text-muted-foreground size-3.5 transition-transform", !isOpen && "-rotate-90")}
              />
              <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</span>
              {!isOpen && picked && (
                <span
                  style={entityStyle(picked.color)}
                  className="ml-auto flex min-w-0 items-center gap-1.5 text-sm font-medium"
                >
                  <span className="size-1.5 shrink-0 rounded-full bg-[var(--entity)]" />
                  <span className="truncate">{picked.name}</span>
                </span>
              )}
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.ul
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="overflow-hidden px-2 pb-2"
                >
                  {items.map((entity) => (
                    <li key={entity.key}>
                      <button type="button" onClick={() => select(entity)} className={rowClass(entity === picked)}>
                        <Dot entity={entity} />
                        <span className="truncate">{entity.name}</span>
                        <Count entity={entity} />
                      </button>
                    </li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

const PROPOSALS: {
  id: string;
  title: string;
  text: string;
  width: string;
  Component: (props: SidebarProps) => ReactNode;
}[] = [
  {
    id: "A",
    title: "Columns, compact",
    text: "One fixed 176px column per level. Only the deepest column shows summaries, parents show names. This is the version used in the app.",
    width: "176 px per level",
    Component: ColumnsSidebar,
  },
  {
    id: "B",
    title: "Tree",
    text: "A single 224px column. Levels are nested and branches fold. Always the same width, however deep you go.",
    width: "224 px total",
    Component: TreeSidebar,
  },
  {
    id: "C",
    title: "Rails",
    text: "Finished levels shrink to a 36px rail (color and vertical name). Click a rail to go back up. Only the deepest level is wide.",
    width: "192 px + 36 px per parent",
    Component: RailsSidebar,
  },
  {
    id: "D",
    title: "Drill-down",
    text: "A single 224px list. Picking an item shows its children; the breadcrumb and the back arrow go up.",
    width: "224 px total",
    Component: DrillSidebar,
  },
  {
    id: "E",
    title: "Stack",
    text: "One 224px column with a block per level. Finished levels fold into one line with the chosen name, the current level is open.",
    width: "224 px total",
    Component: StackSidebar,
  },
];

export function SandboxPage() {
  const { catalog } = useCatalog();
  const [scopeId, setScopeId] = useState(SCOPES[0]?.id ?? "glossary");
  const [path, setPath] = useState<Path>([]);
  const scope = SCOPES.find((s) => s.id === scopeId) ?? (SCOPES[0] as ScopeDef);

  const api = useMemo(
    () => ({
      select: (entity: Entity) => {
        const names: string[] = [];
        for (let current: Entity | undefined = entity; current; current = current.parent) names.unshift(current.name);
        setPath(names);
      },
      up: (depth: number) => setPath((current) => current.slice(0, depth)),
    }),
    [],
  );

  if (!catalog) return null;
  const chain = chainOf(catalog, scope, path);

  return (
    <div className="min-h-0 flex-1 scrollbar-thin overflow-y-auto p-5">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Sandbox</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Five ways to show the three levels. They all work with your data; nothing here changes the app.
            </p>
          </div>
          <div className="bg-muted flex rounded-lg p-0.5">
            {SCOPES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setScopeId(s.id);
                  setPath([]);
                }}
                className={cn(
                  "rounded-md px-3 py-1 text-sm transition-colors",
                  s.id === scope.id ? "bg-background font-medium" : "text-muted-foreground",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </header>

        <div className="grid gap-6 xl:grid-cols-2">
          {PROPOSALS.map(({ id, title, text, width, Component }) => (
            <section key={id} className="flex flex-col gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-medium">
                  <span className="bg-foreground text-background grid size-5 place-items-center rounded text-xs">
                    {id}
                  </span>
                  {title}
                  <span className="text-muted-foreground ml-auto text-xs font-normal">{width}</span>
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">{text}</p>
              </div>
              <div className="bg-card flex h-[360px] overflow-hidden rounded-xl border">
                <Component catalog={catalog} scope={scope} path={path} select={api.select} up={api.up} />
                <div className="text-muted-foreground flex min-w-0 flex-1 flex-col items-start justify-center gap-1 p-5 text-sm">
                  {chain.length === 0 ? (
                    "Nothing selected"
                  ) : (
                    <>
                      <span className="text-xs">{scope.singular[chain.length - 1]}</span>
                      <span className="text-foreground truncate text-lg font-medium">
                        {chain[chain.length - 1]?.name}
                      </span>
                      <span className="line-clamp-3">{chain[chain.length - 1]?.summary}</span>
                    </>
                  )}
                </div>
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
