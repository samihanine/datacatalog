import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useMemo } from "react";
import { SCOPE_ICONS } from "@/catalog/icons";
import { type Catalog, type Entity, groupByRoot, relatedLeaves } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { SCOPES } from "@/catalog/schema";
import { cn } from "@/lib/utils";
import { ColorDot, entityStyle } from "./entity-chip";

export function RelatedPanels({
  catalog,
  entity,
  className,
}: {
  catalog: Catalog;
  entity: Entity;
  className?: string;
}) {
  const related = useMemo(() => relatedLeaves(catalog, entity), [catalog, entity]);
  const others = SCOPES.filter((s) => s.id !== entity.scope);

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {others.map((scope, index) => {
        const items = related[scope.id];
        const Icon = SCOPE_ICONS[scope.id];
        return (
          <motion.section
            key={`${entity.key}-${scope.id}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05, duration: 0.2 }}
            className="bg-card rounded-xl border p-4"
          >
            <h2 className="text-muted-foreground mb-3 flex items-center gap-2 text-xs font-medium tracking-wide uppercase">
              <Icon className="size-3.5" />
              Linked {scope.label.toLowerCase()}
              <span className="ml-auto tabular-nums">{items.length}</span>
            </h2>
            {items.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No link yet. Add rows to{" "}
                <code className="font-mono text-xs">{scope.id === "glossary" ? "section_term" : "section_field"}</code>.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {groupByRoot(items).map(({ root, items: group }) => (
                  <div key={root?.key ?? "orphans"} style={entityStyle(root?.color)}>
                    <div className="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs">
                      <ColorDot color={root?.color} />
                      {root?.name ?? "Unlinked"}
                    </div>
                    <ul className="flex flex-col">
                      {group.map((item) => {
                        const link = linkTo(item);
                        return (
                          <li key={item.key}>
                            <Link
                              to="/$scope"
                              params={link.params}
                              search={link.search}
                              title={item.summary}
                              className="hover:bg-muted flex items-baseline gap-2 rounded-md border-l-2 border-[var(--entity)] px-2.5 py-1 text-sm transition-colors"
                            >
                              <span className="min-w-0 flex-1 truncate">{item.name}</span>
                              {item.parent && (
                                <span className="text-muted-foreground max-w-24 shrink-0 truncate text-xs">
                                  {item.parent.name}
                                </span>
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        );
      })}
    </div>
  );
}
