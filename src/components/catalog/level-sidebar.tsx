import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, SearchIcon, XIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { TABLE_ICONS } from "@/catalog/icons";
import { type Entity, pathOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import type { ScopeDef, TableName } from "@/catalog/schema";
import { normalize } from "@/catalog/search";
import { cn } from "@/lib/utils";
import { AddButton } from "./editor/editor-actions";
import { entityStyle } from "./entity-chip";

export const SIDEBAR_WIDTH = 240;

interface LevelSidebarProps {
  scope: ScopeDef;
  roots: Entity[];
  /** Selected entities, from level 1 down (stops at the first level with no selection). */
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
      <div className="min-h-0 flex-1 scrollbar-thin overflow-y-auto pb-2">
        {searching ? (
          <FilterResults roots={roots} query={query} onPick={() => setQuery("")} />
        ) : (
          <Levels scope={scope} roots={roots} chain={chain} />
        )}
      </div>
    </nav>
  );
}

const flatten = (entities: Entity[]): Entity[] => entities.flatMap((entity) => [entity, ...flatten(entity.children)]);

/** Every element of the scope whose name contains the query, with its parents shown in grey. */
function FilterResults({ roots, query, onPick }: { roots: Entity[]; query: string; onPick: () => void }) {
  const all = useMemo(() => flatten(roots), [roots]);
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  const matches = all.filter((entity) => {
    const name = normalize(entity.name);
    return tokens.every((token) => name.includes(token));
  });

  if (matches.length === 0) {
    return <p className="text-muted-foreground px-4 py-3 text-sm">No name matches “{query.trim()}”.</p>;
  }
  return (
    <ul className="px-2">
      {matches.slice(0, 100).map((entity) => {
        const link = linkTo(entity);
        const parents = pathOf(entity)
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
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--entity)]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{entity.name}</span>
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
function Levels({ scope, roots, chain }: LevelSidebarProps) {
  return (
    <ul className="flex flex-col gap-0.5 px-2">
      {roots.map((entity) => (
        <TreeNode key={entity.key} entity={entity} chain={chain} scope={scope} />
      ))}
      <li>
        <AddButton table={scope.levels[0]} label={`Add ${scope.singular[0]?.toLowerCase()}`} />
      </li>
    </ul>
  );
}

function TreeNode({ entity, chain, scope }: { entity: Entity; chain: Entity[]; scope: ScopeDef }) {
  const link = linkTo(entity);
  const inChain = chain.includes(entity);
  const isLast = chain[chain.length - 1] === entity;
  const isLeaf = entity.level >= scope.levels.length;
  const isOpen = inChain && !isLeaf;
  const Icon = TABLE_ICONS[entity.table];

  return (
    <li>
      <Link
        to="/$scope"
        params={link.params}
        search={link.search}
        title={entity.description || undefined}
        style={entityStyle(entity.color)}
        className={cn(
          "focus-visible:ring-ring/50 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors outline-none focus-visible:ring-2",
          isLast ? "bg-background font-semibold shadow-[inset_0_0_0_1px_var(--border)]" : "hover:bg-background/70",
          inChain && !isLast && "font-semibold",
          !inChain && entity.level === 1 && "font-medium",
        )}
      >
        {Icon && (
          <Icon
            className={cn(
              "shrink-0",
              entity.level === 1 ? "size-4 text-[var(--entity)]" : "text-muted-foreground size-3.5",
            )}
          />
        )}
        <span className="min-w-0 flex-1 truncate">{entity.name}</span>
        {!isLeaf && (
          <ChevronRightIcon
            className={cn("text-muted-foreground size-4 shrink-0 transition-transform", isOpen && "rotate-90")}
          />
        )}
      </Link>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="border-border mt-0.5 ml-4 flex flex-col gap-0.5 overflow-hidden border-l pl-1.5"
          >
            {entity.children.length === 0 && (
              <li className="text-muted-foreground px-2 py-1.5 text-sm">Nothing here yet</li>
            )}
            {entity.children.map((child) => (
              <TreeNode key={child.key} entity={child} chain={chain} scope={scope} />
            ))}
            <li>
              <AddButton
                table={(scope.levels as readonly TableName[])[entity.level] as TableName}
                parent={entity}
                label={`Add ${(scope.singular as readonly string[])[entity.level]?.toLowerCase()}`}
              />
            </li>
          </motion.ul>
        )}
      </AnimatePresence>
    </li>
  );
}
