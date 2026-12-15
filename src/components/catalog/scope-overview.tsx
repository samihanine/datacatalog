import { Link } from "@tanstack/react-router";
import { ArrowRightIcon } from "lucide-react";
import { motion } from "motion/react";
import { SCOPE_ICONS, TABLE_ICONS } from "@/catalog/icons";
import { type Catalog, leaves } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import type { ScopeDef } from "@/catalog/schema";
import { formatNumber } from "@/lib/utils";
import { entityStyle } from "./entity-chip";

const count = (n: number, singular: string, plural: string) => `${n} ${(n === 1 ? singular : plural).toLowerCase()}`;

export function ScopeOverview({ catalog, scope }: { catalog: Catalog; scope: ScopeDef }) {
  const Icon = SCOPE_ICONS[scope.id];
  const roots = catalog.roots[scope.id];

  return (
    <motion.div
      key={scope.id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-5"
    >
      <section className="bg-card relative overflow-hidden rounded-3xl border p-7 shadow-xs">
        <div className="pointer-events-none absolute -top-32 -right-16 size-80 rounded-full bg-gradient-to-br from-sky-400/25 via-violet-400/20 to-amber-300/20 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <span className="bg-foreground text-background grid size-14 place-items-center rounded-2xl shadow-md">
            <Icon className="size-7" />
          </span>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{scope.label}</h1>
            <p className="text-muted-foreground mt-1">{scope.tagline}</p>
          </div>
        </div>
        <div className="relative mt-7 grid grid-cols-3 gap-3">
          {scope.levels.map((table, i) => {
            const LevelIcon = TABLE_ICONS[table];
            return (
              <div key={table} className="bg-muted/60 rounded-2xl p-4">
                <div className="text-muted-foreground flex items-center gap-2 text-sm">
                  {LevelIcon && <LevelIcon className="size-4" />}
                  {scope.labels[i]}
                </div>
                <div className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
                  {formatNumber(catalog.counts[table])}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {roots.map((root, i) => {
          const link = linkTo(root);
          const RootIcon = TABLE_ICONS[root.table];
          return (
            <motion.div
              key={root.key}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.05 }}
            >
              <Link
                to="/$scope"
                params={link.params}
                search={link.search}
                style={entityStyle(root.color)}
                className="group bg-card relative flex h-full flex-col overflow-hidden rounded-3xl border p-6 shadow-xs transition-all hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="pointer-events-none absolute -top-16 -right-16 size-40 rounded-full bg-[var(--entity)] opacity-15 blur-2xl transition-opacity group-hover:opacity-30" />
                <span className="relative grid size-11 place-items-center rounded-xl bg-[var(--entity)] text-white shadow-sm">
                  {RootIcon && <RootIcon className="size-5" />}
                </span>
                <h2 className="relative mt-4 text-xl font-semibold tracking-tight">{root.name}</h2>
                <p className="text-muted-foreground relative mt-1 line-clamp-2 flex-1 text-sm">{root.summary}</p>
                <div className="text-muted-foreground relative mt-5 flex items-center gap-3 text-sm">
                  <span>{count(root.children.length, scope.singular[1], scope.labels[1])}</span>
                  <span className="bg-muted-foreground/40 size-1 rounded-full" />
                  <span>{count(leaves(root).length, scope.singular[2], scope.labels[2])}</span>
                  <ArrowRightIcon className="ml-auto size-4 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            </motion.div>
          );
        })}
        {roots.length === 0 && (
          <div className="text-muted-foreground rounded-3xl border border-dashed p-10 text-center md:col-span-2">
            No {scope.labels[0]?.toLowerCase()} yet. Add rows to the{" "}
            <code className="font-mono">{scope.levels[0]}</code> sheet of your Excel file.
          </div>
        )}
      </div>
    </motion.div>
  );
}
