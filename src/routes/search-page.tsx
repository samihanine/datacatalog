import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { SearchIcon, SearchXIcon } from "lucide-react";
import { motion } from "motion/react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { SCOPE_ICONS } from "@/catalog/icons";
import { pathOf, scopeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { MATCH_FIELDS, MATCH_LABELS, type SearchHit, searchCatalog } from "@/catalog/search";
import { EntityIcon, entityStyle } from "@/components/catalog/entity-chip";
import { useDebounce } from "@/lib/utils";

const route = getRouteApi("/search");

function Highlighted({ text, ranges }: { text: string; ranges: [number, number][] }) {
  if (ranges.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const [from, to] of ranges) {
    if (from > cursor) parts.push(<Fragment key={`t${cursor}`}>{text.slice(cursor, from)}</Fragment>);
    parts.push(
      <mark key={`m${from}`} className="rounded bg-amber-300/60 px-0.5 text-inherit dark:bg-amber-400/40">
        {text.slice(from, to)}
      </mark>,
    );
    cursor = to;
  }
  if (cursor < text.length) parts.push(<Fragment key={`t${cursor}`}>{text.slice(cursor)}</Fragment>);
  return <>{parts}</>;
}

export function SearchPage() {
  const { catalog } = useCatalog();
  const { q = "" } = route.useSearch();
  const navigate = useNavigate();
  const [input, setInput] = useState(q);
  const debounced = useDebounce(input, 150);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Keep the URL in step with the query, so a search can be shared.
  useEffect(() => {
    if (debounced !== q) void navigate({ to: "/search", search: { q: debounced || undefined }, replace: true });
  }, [debounced, q, navigate]);

  const hits = useMemo(() => (catalog ? searchCatalog(catalog, debounced) : []), [catalog, debounced]);
  const groups = MATCH_FIELDS.map((field) => ({ field, hits: hits.filter((hit) => hit.field === field) })).filter(
    (group) => group.hits.length > 0,
  );

  return (
    <div className="flex min-h-0 flex-1 scrollbar-thin flex-col gap-5 overflow-y-auto p-5 lg:p-6">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
        <div className="bg-card focus-within:ring-ring/30 flex items-center gap-4 rounded-xl border px-4 focus-within:ring-3">
          <SearchIcon className="text-muted-foreground size-5" />
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Search names, synonyms, descriptions and business rules…"
            className="placeholder:text-muted-foreground h-12 flex-1 bg-transparent outline-none"
          />
          {debounced && (
            <span className="bg-muted text-muted-foreground rounded-full px-3 py-1 text-sm tabular-nums">
              {hits.length} {hits.length === 1 ? "result" : "results"}
            </span>
          )}
        </div>

        {!debounced.trim() && (
          <div className="text-muted-foreground flex flex-col items-center gap-3 py-20 text-center">
            <SearchIcon className="size-8" />
            <p>
              Results are ranked by where the words are found:
              <br />
              <strong className="text-foreground">name</strong> › <strong className="text-foreground">synonym</strong> ›{" "}
              <strong className="text-foreground">description</strong> ›{" "}
              <strong className="text-foreground">business rules</strong>
            </p>
          </div>
        )}

        {debounced.trim() && hits.length === 0 && (
          <div className="text-muted-foreground flex flex-col items-center gap-3 py-20 text-center">
            <SearchXIcon className="size-8" />
            Nothing matches “{debounced}”.
          </div>
        )}

        {groups.map((group, index) => (
          <motion.section
            key={group.field}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
          >
            <h2 className="text-muted-foreground flex items-center gap-3 px-2 pb-2 text-xs font-semibold tracking-[0.12em] uppercase">
              <span className="bg-foreground text-background grid size-5 place-items-center rounded-full text-[11px]">
                {MATCH_FIELDS.indexOf(group.field) + 1}
              </span>
              Found in {MATCH_LABELS[group.field].toLowerCase()}
              <span className="bg-muted rounded-full px-2 py-0.5 tabular-nums">{group.hits.length}</span>
            </h2>
            <ul className="bg-card flex flex-col rounded-xl border p-1">
              {group.hits.slice(0, 100).map((hit) => (
                <HitRow key={hit.entity.key} hit={hit} />
              ))}
            </ul>
          </motion.section>
        ))}
      </div>
    </div>
  );
}

function HitRow({ hit }: { hit: SearchHit }) {
  const { entity } = hit;
  const scope = scopeOf(entity);
  const ScopeIcon = SCOPE_ICONS[scope.id];
  const link = linkTo(entity);
  const path = pathOf(entity)
    .slice(0, -1)
    .map((e) => e.name)
    .join(" / ");

  return (
    <li>
      <Link
        to="/$scope"
        params={link.params}
        search={link.search}
        style={entityStyle(entity.color)}
        className="hover:bg-muted flex items-start gap-4 rounded-lg px-3 py-2.5 transition-colors"
      >
        <EntityIcon entity={entity} className="mt-0.5 size-8" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">
              {hit.field === "name" ? <Highlighted text={entity.name} ranges={hit.ranges} /> : entity.name}
            </span>
            {path && <span className="text-muted-foreground truncate text-xs">{path}</span>}
          </span>
          {hit.field === "name" ? (
            entity.description && (
              <span className="text-muted-foreground block truncate text-sm">{entity.description}</span>
            )
          ) : (
            <span className="text-muted-foreground mt-0.5 block text-sm">
              {hit.field === "synonym" && <span className="mr-1.5 text-xs uppercase">also called</span>}
              <Highlighted text={hit.snippet} ranges={hit.ranges} />
            </span>
          )}
        </span>
        <span className="bg-muted text-muted-foreground flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs">
          <ScopeIcon className="size-3.5" />
          {scope.singular[entity.level - 1]}
        </span>
      </Link>
    </li>
  );
}
