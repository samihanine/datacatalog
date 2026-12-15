import { Link } from "@tanstack/react-router";
import { Link2Icon } from "lucide-react";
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
    <div className={cn("flex flex-col gap-5", className)}>
      {others.map((scope, index) => {
        const items = related[scope.id];
        const Icon = SCOPE_ICONS[scope.id];
        return (
          <motion.section
            key={`${entity.key}-${scope.id}`}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.08 + index * 0.08, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="bg-card rounded-3xl border p-5 shadow-xs"
          >
            <header className="flex items-center gap-3 px-1 pb-4">
              <span className="bg-muted grid size-9 place-items-center rounded-xl">
                <Icon className="size-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">Linked {scope.label.toLowerCase()}</h2>
                <p className="text-muted-foreground text-xs">
                  {items.length} {(items.length === 1 ? scope.singular[2] : scope.labels[2]).toLowerCase()}
                  {entity.level < 3 && " across all children"}
                </p>
              </div>
            </header>
            {items.length === 0 ? (
              <div className="text-muted-foreground flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-8 text-center text-sm">
                <Link2Icon className="size-5" />
                No link yet. Add rows to{" "}
                <code className="font-mono text-xs">{scope.id === "glossary" ? "section_term" : "section_field"}</code>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {groupByRoot(items).map(({ root, items: group }) => (
                  <div key={root?.key ?? "orphans"} style={entityStyle(root?.color)}>
                    <div className="text-muted-foreground flex items-center gap-2 px-1 pb-1.5 text-xs font-medium tracking-wider uppercase">
                      <ColorDot color={root?.color} className="size-2" />
                      {root?.name ?? "Unlinked"}
                    </div>
                    <ul className="flex flex-col gap-1">
                      {group.map((item) => {
                        const link = linkTo(item);
                        return (
                          <li key={item.key}>
                            <Link
                              to="/$scope"
                              params={link.params}
                              search={link.search}
                              className="group bg-muted/40 hover:bg-muted flex flex-col rounded-xl border-l-2 border-[var(--entity)] px-3 py-2 transition-colors"
                            >
                              <span className="flex items-center gap-2">
                                <span className="truncate text-sm font-medium">{item.name}</span>
                                {item.parent && (
                                  <span className="text-muted-foreground ml-auto shrink-0 truncate text-xs">
                                    {item.parent.name}
                                  </span>
                                )}
                              </span>
                              {item.summary && (
                                <span className="text-muted-foreground mt-0.5 line-clamp-1 text-xs">
                                  {item.summary}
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
