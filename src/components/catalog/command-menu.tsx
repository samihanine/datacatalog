import { Dialog } from "@base-ui/react/dialog";
import { useNavigate } from "@tanstack/react-router";
import { CornerDownLeftIcon, SearchIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { SCOPE_ICONS } from "@/catalog/icons";
import { type Entity, pathOf, scopeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { searchCatalog } from "@/catalog/search";
import { cn } from "@/lib/utils";
import { EntityIcon } from "./entity-chip";

const MAX_RESULTS = 40;

export function CommandMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { catalog } = useCatalog();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const hits = useMemo(() => (catalog ? searchCatalog(catalog, query, MAX_RESULTS) : []), [catalog, query]);
  const results = useMemo(
    () =>
      query.trim()
        ? hits.map((hit) => hit.entity)
        : [...(catalog?.byKey.values() ?? [])].filter((e) => e.level === 1).slice(0, MAX_RESULTS),
    [catalog, hits, query],
  );

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
    }
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (entity: Entity | undefined) => {
    if (!entity) return;
    const link = linkTo(entity);
    void navigate({ to: "/$scope", params: link.params, search: link.search });
    onOpenChange(false);
  };

  const showAll = () => {
    void navigate({ to: "/search", search: { q: query.trim() || undefined } });
    onOpenChange(false);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (event.metaKey || event.ctrlKey) showAll();
      else go(results[active]);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="bg-popover text-popover-foreground fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 flex-col overflow-hidden rounded-3xl border shadow-2xl transition-[transform,opacity] duration-200 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
          <Dialog.Title className="sr-only">Search the catalog</Dialog.Title>
          <div className="flex items-center gap-3 border-b px-5">
            <SearchIcon className="text-muted-foreground size-5" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Search terms, reports, fields…"
              className="placeholder:text-muted-foreground h-16 flex-1 bg-transparent text-lg outline-none"
            />
            <kbd className="bg-muted text-muted-foreground rounded-md border px-1.5 text-xs">Esc</kbd>
          </div>
          <ul ref={listRef} className="flex-1 scrollbar-thin overflow-y-auto p-2">
            {results.length === 0 && (
              <li className="text-muted-foreground px-4 py-10 text-center text-sm">Nothing matches “{query}”.</li>
            )}
            {results.map((entity, index) => {
              const scope = scopeOf(entity);
              const ScopeIcon = SCOPE_ICONS[scope.id];
              const path = pathOf(entity)
                .slice(0, -1)
                .map((e) => e.name)
                .join(" / ");
              return (
                <li key={entity.key} data-index={index}>
                  <button
                    type="button"
                    onMouseMove={() => setActive(index)}
                    onClick={() => go(entity)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left",
                      index === active && "bg-muted",
                    )}
                  >
                    <EntityIcon entity={entity} className="size-9" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">{entity.name}</span>
                        {path && <span className="text-muted-foreground truncate text-xs">{path}</span>}
                      </span>
                      <span className="text-muted-foreground block truncate text-sm">{entity.summary}</span>
                    </span>
                    <span className="bg-muted text-muted-foreground flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs">
                      <ScopeIcon className="size-3.5" />
                      {scope.singular[entity.level - 1]}
                    </span>
                    {index === active && <CornerDownLeftIcon className="text-muted-foreground size-4" />}
                  </button>
                </li>
              );
            })}
          </ul>
          {query.trim() && (
            <button
              type="button"
              onClick={showAll}
              className="text-muted-foreground hover:bg-muted flex items-center justify-between border-t px-5 py-3 text-sm"
            >
              <span>Show all results, ranked by name, synonym, summary, description</span>
              <kbd className="bg-muted rounded-md border px-1.5 text-xs">⌘↵</kbd>
            </button>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
