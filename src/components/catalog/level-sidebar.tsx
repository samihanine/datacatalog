import { Link } from "@tanstack/react-router";
import { ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { type Entity, pathOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import type { ScopeDef } from "@/catalog/schema";
import { normalize } from "@/catalog/search";
import { cn } from "@/lib/utils";
import { entityStyle } from "./entity-chip";

export const SIDEBAR_WIDTH = 240;
const INDENT = 14;

interface LevelSidebarProps {
  scope: ScopeDef;
  roots: Entity[];
  /** Selected entities for level 1, 2 and 3 (stops at the first level with no selection). */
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
      className="flex shrink-0 flex-col border-b lg:border-r lg:border-b-0"
    >
      <div className="px-2 pt-2 pb-1">
        <label className="bg-muted/50 focus-within:bg-muted flex h-8 items-center gap-2 rounded-md px-2 transition-colors">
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
              className="hover:bg-muted/60 flex items-start gap-2 rounded-md px-2 py-1.5 text-sm transition-colors"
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

function Levels({ scope, roots, chain }: LevelSidebarProps) {
  const openLevel = Math.min(chain.length, 2);
  const root = { params: { scope: scope.id }, search: {} };

  return (
    <>
      {scope.labels.map((label, level) => {
        const parent = level === 0 ? undefined : chain[level - 1];
        if (level > 0 && !parent) return null;
        const items = level === 0 ? roots : (parent?.children ?? []);
        const picked = chain[level];
        const isOpen = level === openLevel;
        // Folded levels link back to their parent selection, which reopens the list.
        const back = level === 0 ? root : linkTo(chain[level - 1] as Entity);

        return (
          <div
            key={label}
            style={{ marginLeft: 8 + level * INDENT }}
            className={cn("pr-2", level > 0 && "border-l pl-1.5")}
          >
            {isOpen ? (
              <div className="flex items-center gap-1.5 px-2 pt-2 pb-1">
                <ChevronDownIcon className="text-muted-foreground/70 size-3" />
                <span className="text-muted-foreground/80 text-[10px] font-medium tracking-wider uppercase">
                  {label}
                </span>
                <span className="text-muted-foreground/70 ml-auto text-[10px] tabular-nums">{items.length}</span>
              </div>
            ) : (
              <Link
                to="/$scope"
                params={back.params}
                search={back.search}
                title={`Change ${scope.singular[level]?.toLowerCase()}`}
                style={entityStyle(picked?.color)}
                className="hover:bg-muted/60 group flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors"
              >
                <span className="size-1.5 shrink-0 rounded-full bg-[var(--entity)]" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{picked?.name}</span>
                <span className="text-muted-foreground/70 text-[10px] tracking-wider uppercase">{label}</span>
              </Link>
            )}

            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.ul
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="overflow-hidden"
                >
                  {items.length === 0 && (
                    <li className="text-muted-foreground px-2 py-2 text-sm">No {label.toLowerCase()} yet</li>
                  )}
                  {items.map((entity) => {
                    const link = linkTo(entity);
                    const selected = entity === picked;
                    return (
                      <li key={entity.key}>
                        <Link
                          to="/$scope"
                          params={link.params}
                          search={link.search}
                          title={entity.summary || undefined}
                          style={entityStyle(entity.color)}
                          className={cn(
                            "focus-visible:ring-ring/50 relative flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors outline-none focus-visible:ring-2",
                            selected ? "bg-muted font-semibold" : "hover:bg-muted/60",
                          )}
                        >
                          {selected && (
                            <motion.span
                              layoutId={`level-bar-${level}`}
                              className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-[var(--entity)]"
                              transition={{ type: "spring", stiffness: 500, damping: 40 }}
                            />
                          )}
                          <span className="size-1.5 shrink-0 rounded-full bg-[var(--entity)]" />
                          <span className="min-w-0 flex-1 truncate">{entity.name}</span>
                          {entity.level < 3 && (
                            <span className="text-muted-foreground/70 text-xs tabular-nums">
                              {entity.children.length}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </>
  );
}
