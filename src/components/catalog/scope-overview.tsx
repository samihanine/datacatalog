import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { SCOPE_ICONS, TABLE_ICONS } from "@/catalog/icons";
import { type Catalog, leaves } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import type { ScopeDef } from "@/catalog/schema";
import { entityStyle } from "./entity-chip";

const count = (n: number, singular: string, plural: string) => `${n} ${(n === 1 ? singular : plural).toLowerCase()}`;

export function ScopeOverview({ catalog, scope }: { catalog: Catalog; scope: ScopeDef }) {
  const Icon = SCOPE_ICONS[scope.id];
  const roots = catalog.roots[scope.id];

  return (
    <motion.div
      key={scope.id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex flex-col gap-6"
    >
      <header className="flex items-start gap-3">
        <span className="bg-muted grid size-9 place-items-center rounded-md">
          <Icon className="size-[18px]" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{scope.label}</h1>
          <p className="text-muted-foreground mt-1">{scope.tagline}</p>
          <p className="text-muted-foreground mt-2 text-sm tabular-nums">
            {scope.levels
              .map((table, i) => count(catalog.counts[table], scope.singular[i] ?? "", scope.labels[i] ?? ""))
              .join(" · ")}
          </p>
        </div>
      </header>

      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {roots.map((root, i) => {
          const link = linkTo(root);
          const RootIcon = TABLE_ICONS[root.table];
          return (
            <motion.div
              key={root.key}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03, duration: 0.2 }}
            >
              <Link
                to="/$scope"
                params={link.params}
                search={link.search}
                style={entityStyle(root.color)}
                className="group bg-card hover:bg-muted/50 flex h-full flex-col rounded-xl border border-l-2 border-l-[var(--entity)] p-4 transition-colors"
              >
                <span className="flex items-center gap-2 font-medium">
                  {RootIcon && <RootIcon className="size-4 text-[var(--entity)]" />}
                  {root.name}
                </span>
                <span className="text-muted-foreground mt-1 line-clamp-2 flex-1 text-sm">{root.summary}</span>
                <span className="text-muted-foreground mt-3 text-xs tabular-nums">
                  {count(root.children.length, scope.singular[1] ?? "", scope.labels[1] ?? "")} ·{" "}
                  {count(leaves(root).length, scope.singular[2] ?? "", scope.labels[2] ?? "")}
                </span>
              </Link>
            </motion.div>
          );
        })}
        {roots.length === 0 && (
          <div className="text-muted-foreground rounded-xl border border-dashed p-10 text-center md:col-span-2">
            No {scope.labels[0]?.toLowerCase()} yet. Add rows to the{" "}
            <code className="font-mono">{scope.levels[0]}</code> sheet of your Excel file.
          </div>
        )}
      </div>
    </motion.div>
  );
}
