import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, ChevronRightIcon } from "lucide-react";
import { motion } from "motion/react";
import { type Entity, pathOf, scopeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { EntityIcon, entityStyle } from "./entity-chip";
import { Markdown } from "./markdown";

export function EntityDetail({ entity }: { entity: Entity }) {
  const scope = scopeOf(entity);
  const path = pathOf(entity);
  const childLabel = (scope.labels as readonly string[])[entity.level] ?? "";

  return (
    <motion.article
      key={entity.key}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      style={entityStyle(entity.color)}
      className="flex flex-col gap-5"
    >
      <section className="bg-card relative overflow-hidden rounded-3xl border p-7 shadow-xs">
        <div className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-[var(--entity)] opacity-[0.12] blur-3xl" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[var(--entity)]" />
        <nav className="text-muted-foreground relative flex flex-wrap items-center gap-1 text-sm">
          <span>{scope.label}</span>
          {path.slice(0, -1).map((ancestor) => {
            const link = linkTo(ancestor);
            return (
              <span key={ancestor.key} className="flex items-center gap-1">
                <ChevronRightIcon className="size-3.5" />
                <Link
                  to="/$scope"
                  params={link.params}
                  search={link.search}
                  className="hover:bg-muted hover:text-foreground rounded-md px-1"
                >
                  {ancestor.name}
                </Link>
              </span>
            );
          })}
        </nav>
        <div className="relative mt-5 flex items-start gap-4">
          <EntityIcon entity={entity} className="size-14 rounded-2xl" />
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center rounded-full bg-[color-mix(in_oklch,var(--entity)_12%,transparent)] px-2.5 py-0.5 text-xs font-medium text-[var(--entity)]">
              {scope.singular[entity.level - 1]}
            </span>
            <h1 className="mt-1.5 text-3xl font-semibold tracking-tight break-words">{entity.name}</h1>
            {entity.summary && <p className="text-muted-foreground mt-2 text-lg leading-relaxed">{entity.summary}</p>}
          </div>
        </div>
      </section>

      <section className="bg-card rounded-3xl border p-7 shadow-xs">
        {entity.description ? (
          <Markdown>{entity.description}</Markdown>
        ) : (
          <p className="text-muted-foreground text-sm">
            No description yet. Add one in the <code className="font-mono">description</code> column of the{" "}
            <code className="font-mono">{entity.table}</code> sheet.
          </p>
        )}
      </section>

      {entity.level < 3 && (
        <section className="bg-card rounded-3xl border p-5 shadow-xs">
          <h2 className="text-muted-foreground px-2 pb-3 text-xs font-semibold tracking-[0.12em] uppercase">
            {childLabel} · {entity.children.length}
          </h2>
          {entity.children.length === 0 ? (
            <p className="text-muted-foreground px-2 pb-2 text-sm">Nothing here yet.</p>
          ) : (
            <div className="grid gap-2 @lg:grid-cols-2">
              {entity.children.map((child, i) => {
                const link = linkTo(child);
                return (
                  <motion.div
                    key={child.key}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + i * 0.03 }}
                  >
                    <Link
                      to="/$scope"
                      params={link.params}
                      search={link.search}
                      className="group bg-muted/50 hover:border-border hover:bg-card flex h-full items-start gap-3 rounded-2xl border border-transparent p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <EntityIcon entity={child} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{child.name}</span>
                        <span className="text-muted-foreground mt-0.5 line-clamp-2 block text-sm">{child.summary}</span>
                      </span>
                      <ArrowUpRightIcon className="text-muted-foreground size-4 opacity-0 transition-opacity group-hover:opacity-100" />
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </motion.article>
  );
}
