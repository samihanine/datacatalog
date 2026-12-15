import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { motion } from "motion/react";
import type { Entity } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { cn } from "@/lib/utils";
import { ColorDot, entityStyle } from "./entity-chip";

interface NavColumnProps {
  title: string;
  level: number;
  items: Entity[];
  selected?: string;
  emptyLabel: string;
}

export function NavColumn({ title, level, items, selected, emptyLabel }: NavColumnProps) {
  return (
    <motion.section
      layout
      initial={{ opacity: 0, x: -16, width: 0 }}
      animate={{ opacity: 1, x: 0, width: "auto" }}
      exit={{ opacity: 0, x: -16, width: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 36 }}
      className="flex min-h-0 shrink-0 flex-col overflow-hidden"
    >
      <div className="bg-card flex min-h-0 w-52 flex-1 flex-col rounded-3xl border shadow-xs">
        <header className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 className="text-muted-foreground text-xs font-semibold tracking-[0.12em] uppercase">{title}</h2>
          <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs tabular-nums">
            {items.length}
          </span>
        </header>
        <ul className="flex min-h-0 flex-1 scrollbar-thin flex-col gap-1 overflow-y-auto px-2.5 pb-3">
          {items.length === 0 && <li className="text-muted-foreground px-3 py-6 text-center text-sm">{emptyLabel}</li>}
          {items.map((entity, i) => {
            const isSelected = entity.name === selected;
            const link = linkTo(entity);
            return (
              <motion.li
                key={entity.key}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.025, 0.3), duration: 0.25 }}
              >
                <Link
                  to="/$scope"
                  params={link.params}
                  search={link.search}
                  style={entityStyle(entity.color)}
                  className={cn(
                    "group focus-visible:ring-ring/50 relative flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors outline-none focus-visible:ring-3",
                    isSelected ? "text-background" : "hover:bg-muted",
                  )}
                >
                  {isSelected && (
                    <motion.span
                      layoutId={`nav-selected-${level}`}
                      className="bg-foreground absolute inset-0 rounded-2xl shadow-md"
                      transition={{ type: "spring", stiffness: 420, damping: 36 }}
                    />
                  )}
                  <ColorDot color={entity.color} className="relative" />
                  <span className="relative min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{entity.name}</span>
                    {entity.summary && (
                      <span
                        className={cn(
                          "mt-0.5 block truncate text-xs",
                          isSelected ? "text-background/60" : "text-muted-foreground",
                        )}
                      >
                        {entity.summary}
                      </span>
                    )}
                  </span>
                  {entity.level < 3 && (
                    <span
                      className={cn(
                        "relative flex items-center gap-0.5 text-xs tabular-nums",
                        isSelected ? "text-background/70" : "text-muted-foreground",
                      )}
                    >
                      {entity.children.length}
                      <ChevronRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  )}
                </Link>
              </motion.li>
            );
          })}
        </ul>
      </div>
    </motion.section>
  );
}
