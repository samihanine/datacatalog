import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, FolderIcon, SearchIcon, SigmaIcon, XIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useMemo, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { iconOf, KIND_COLORS, TERM_ICONS } from "@/catalog/icons";
import { type Catalog, contentOf, type Entity, placeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { childTables, type ScopeDef, TABLE_LABELS, type TableName, TERM_TYPES } from "@/catalog/schema";
import { normalize } from "@/catalog/search";
import { cn, plainText } from "@/lib/utils";
import { AddButton } from "./editor/editor-actions";
import { colorOf, entityStyle } from "./entity-chip";
import { groupsOf } from "./entity-detail";

export const SIDEBAR_WIDTH = 240;

interface LevelSidebarProps {
  scope: ScopeDef;
  roots: Entity[];
  /** Selected entities, from the first level down (stops at the first level with no selection). */
  chain: Entity[];
}

/**
 * One column, one block per level. Levels already chosen fold into a single line showing the chosen name;
 * the current level is open. Each level is indented a little more than its parent, and a level's label stays
 * smaller and quieter than the names it holds.
 */
export function LevelSidebar({ scope, roots, chain }: LevelSidebarProps) {
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;
  /** Glossary: only the terms of this type; empty, all of them. */
  const [termType, setTermType] = useState("");

  return (
    <nav
      aria-label={`${scope.label} hierarchy`}
      style={{ width: SIDEBAR_WIDTH }}
      className="bg-muted/40 flex shrink-0 flex-col border-b lg:border-r lg:border-b-0"
    >
      <div className="px-2 pt-2 pb-1">
        <label className="bg-background focus-within:border-foreground/30 flex h-8 items-center gap-2 rounded-md border px-2 transition-colors">
          <SearchIcon className="text-muted-foreground size-3.5 shrink-0" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setQuery("")}
            placeholder={`Filter ${scope.label.toLowerCase()}…`}
            aria-label={`Filter ${scope.label.toLowerCase()} by name`}
            className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
          {searching && (
            <button
              type="button"
              aria-label="Clear filter"
              onClick={() => setQuery("")}
              className="text-muted-foreground"
            >
              <XIcon className="size-3.5" />
            </button>
          )}
        </label>
      </div>
      {scope.id === "glossary" && <TermTypes value={termType} onChange={setTermType} />}
      <div className="min-h-0 flex-1 scrollbar-thin overflow-y-auto pb-2">
        {searching ? (
          <FilterResults roots={roots} query={query} termType={termType} onPick={() => setQuery("")} />
        ) : (
          <Levels scope={scope} roots={roots} chain={chain} termType={termType} />
        )}
      </div>
    </nav>
  );
}

/** One pill per type of term. The chosen one hides the terms of the others. */
function TermTypes({ value, onChange }: { value: string; onChange: (type: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1 px-2 pb-2">
      {TERM_TYPES.map((type) => {
        const Icon = TERM_ICONS[type];
        const on = value === type;
        return (
          <button
            key={type}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? "" : type)}
            style={entityStyle(KIND_COLORS[type])}
            className={cn(
              "flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs text-[var(--entity)] transition-colors",
              on ? "border-[var(--entity)] bg-[color-mix(in_oklch,var(--entity)_12%,transparent)]" : "bg-background",
            )}
          >
            {Icon && <Icon className="size-3" />}
            {type}
          </button>
        );
      })}
    </div>
  );
}

const flatten = (catalog: Catalog, entities: Entity[]): Entity[] =>
  entities.flatMap((entity) => [entity, ...flatten(catalog, contentOf(catalog, entity))]);

/** Every element of the scope whose name contains the query, with its parents shown in grey. */
function FilterResults(props: { roots: Entity[]; query: string; termType: string; onPick: () => void }) {
  const { roots, query, termType, onPick } = props;
  const { catalog } = useCatalog();
  const all = useMemo(() => (catalog ? flatten(catalog, roots) : []), [catalog, roots]);
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  const matches = all.filter((entity) => {
    if (termType && entity.termType !== termType) return false;
    const name = normalize(`${entity.shortName} ${entity.name}`);
    return tokens.every((token) => name.includes(token));
  });

  if (matches.length === 0) {
    return <p className="text-muted-foreground px-4 py-3 text-sm">No name matches “{query.trim()}”.</p>;
  }
  return (
    <ul className="px-2">
      {matches.slice(0, 100).map((entity) => {
        const link = linkTo(entity);
        const parents = placeOf(entity)
          .slice(0, -1)
          .map((e) => e.name)
          .join(" / ");
        return (
          <li key={entity.key}>
            <Link
              to="/$scope"
              params={link.params}
              search={link.search}
              onClick={onPick}
              style={entityStyle(entity.color)}
              className="hover:bg-background flex items-start gap-2 rounded-md px-2 py-1.5 text-sm transition-colors"
            >
              <KindIcon entity={entity} className="mt-0.5" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{entity.shortName || entity.name}</span>
                {parents && <span className="text-muted-foreground block truncate text-xs">{parents}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * One tree for the whole scope. Every first-level element is always listed; only the selected one shows its children,
 * and the selected child shows its own.
 */
function Levels({ scope, roots, chain, termType }: LevelSidebarProps & { termType: string }) {
  return (
    <ul className="flex flex-col gap-0.5 px-2">
      {roots.map((entity) => (
        <TreeNode key={entity.key} entity={entity} chain={chain} termType={termType} />
      ))}
      {[...(scope.id === "usage" ? (["collection"] as const) : []), scope.levels[0]].map((table) => (
        <li key={table}>
          <AddButton table={table} label={`Add ${TABLE_LABELS[table].singular.toLowerCase()}`} />
        </li>
      ))}
    </ul>
  );
}

/** The icon of an element: in the color of its kind when the level mixes several (terms, columns, measures). */
function KindIcon({ entity, className }: { entity: Entity; className?: string }) {
  const Icon = iconOf(entity);
  const color = KIND_COLORS[entity.termType || entity.table];
  if (!Icon) return null;
  return (
    <Icon
      style={color ? { color } : undefined}
      className={cn(
        "shrink-0",
        entity.level === 1 ? "size-4 text-[var(--entity)]" : "text-muted-foreground size-3.5",
        className,
      )}
    />
  );
}

interface NodeProps {
  entity: Entity;
  chain: Entity[];
  termType: string;
}

function TreeNode({ entity, chain, termType }: NodeProps) {
  const { catalog } = useCatalog();
  const content = catalog ? contentOf(catalog, entity) : [];
  const link = linkTo(entity);
  const inChain = chain.includes(entity);
  const isLast = chain[chain.length - 1] === entity;
  const below: TableName[] = entity.table === "collection" ? ["report"] : childTables(entity.table);
  const isLeaf = below.length === 0;
  const isOpen = inChain && !isLeaf;
  const measures = content.filter((child) => child.table === "measure");
  const others = content.filter(
    (child) => child.table !== "measure" && (!termType || !child.termType || child.termType === termType),
  );

  return (
    <li>
      <Link
        to="/$scope"
        params={link.params}
        search={link.search}
        title={[entity.shortName && entity.name, plainText(entity.description)].filter(Boolean).join("\n") || undefined}
        style={entityStyle(entity.level === 1 ? entity.color : colorOf(entity))}
        className={cn(
          "focus-visible:ring-ring/50 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors outline-none focus-visible:ring-2",
          isLast ? "bg-background font-semibold shadow-[inset_0_0_0_1px_var(--border)]" : "hover:bg-background/70",
          inChain && !isLast && "font-semibold",
          !inChain && entity.level === 1 && "font-medium",
        )}
      >
        <KindIcon entity={entity} />
        <span className="min-w-0 flex-1 truncate">{entity.shortName || entity.name}</span>
        {!isLeaf && (
          <ChevronRightIcon
            className={cn("text-muted-foreground size-4 shrink-0 transition-transform", isOpen && "rotate-90")}
          />
        )}
      </Link>
      <Branch open={isOpen}>
        {below.includes("measure") && (
          <Folder
            label="Measures"
            icon={<SigmaIcon className="size-3.5 shrink-0" style={{ color: KIND_COLORS.measure }} />}
            count={measures.length}
            holds={measures.some((measure) => chain.includes(measure))}
          >
            {groupsOf(measures).map(([folder, list]) => (
              <Folder
                key={folder}
                label={folder}
                icon={<FolderIcon className="text-muted-foreground size-3.5 shrink-0" />}
                count={list.length}
                holds={list.some((measure) => chain.includes(measure))}
              >
                {list.map((measure) => (
                  <TreeNode key={measure.key} entity={measure} chain={chain} termType={termType} />
                ))}
              </Folder>
            ))}
            <li>
              <AddButton table="measure" parent={entity} label="Add measure" />
            </li>
          </Folder>
        )}
        {others.length === 0 && <li className="text-muted-foreground px-2 py-1.5 text-sm">Nothing here yet</li>}
        {others.map((child) => (
          <TreeNode key={child.key} entity={child} chain={chain} termType={termType} />
        ))}
        {below[0] && (
          <li>
            <AddButton
              table={below[0]}
              parent={entity}
              label={`Add ${TABLE_LABELS[below[0]].singular.toLowerCase()}`}
            />
          </li>
        )}
      </Branch>
    </li>
  );
}

function Branch({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.ul
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="border-border mt-0.5 ml-4 flex flex-col gap-0.5 overflow-hidden border-l pl-1.5"
        >
          {children}
        </motion.ul>
      )}
    </AnimatePresence>
  );
}

/** The measures of a dataset, then each of their folders. Open when it holds the selected measure. */
function Folder(props: { label: string; icon: ReactNode; count: number; holds: boolean; children: ReactNode }) {
  const { label, icon, count, holds, children } = props;
  const [toggled, setToggled] = useState<boolean>();
  const open = toggled ?? holds;
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        title={label}
        onClick={() => setToggled(!open)}
        className="hover:bg-background/70 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors"
      >
        {icon}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-muted-foreground text-xs tabular-nums">{count}</span>
        <ChevronRightIcon
          className={cn("text-muted-foreground size-4 shrink-0 transition-transform", open && "rotate-90")}
        />
      </button>
      <Branch open={open}>{children}</Branch>
    </li>
  );
}
