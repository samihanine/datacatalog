import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import type { Entity } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { cn } from "@/lib/utils";
import { entityStyle } from "./entity-chip";

export const NAV_WIDTH = 184;

interface NavColumnProps {
  title: string;
  level: number;
  items: Entity[];
  selected?: string;
  /** True for the last visible column. Parent columns show names only. */
  detailed: boolean;
  emptyLabel: string;
}

/** One level of the hierarchy. Fixed width; the deepest column shows a summary line, its parents do not. */
export function NavColumn({ title, level, items, selected, detailed, emptyLabel }: NavColumnProps) {
  return (
    <motion.section
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -12 }}
      transition={{ duration: 0.2 }}
      style={{ width: NAV_WIDTH }}
      className="flex min-h-0 shrink-0 flex-col border-r"
    >
      <header className="text-muted-foreground flex items-center justify-between px-4 pt-4 pb-2 text-xs font-medium tracking-wide uppercase">
        {title}
        <span className="tabular-nums">{items.length}</span>
      </header>
      <ul className="flex min-h-0 flex-1 scrollbar-thin flex-col gap-px overflow-y-auto px-2 pb-3">
        {items.length === 0 && <li className="text-muted-foreground px-2 py-4 text-sm">{emptyLabel}</li>}
        {items.map((entity) => {
          const isSelected = entity.name === selected;
          const link = linkTo(entity);
          return (
            <li key={entity.key}>
              <Link
                to="/$scope"
                params={link.params}
                search={link.search}
                style={entityStyle(entity.color)}
                title={entity.summary ? `${entity.name}: ${entity.summary}` : entity.name}
                className={cn(
                  "focus-visible:ring-ring/50 relative flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors outline-none focus-visible:ring-2",
                  isSelected ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {isSelected && (
                  <motion.span
                    layoutId={`nav-bar-${level}`}
                    className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-[var(--entity)]"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  />
                )}
                <span className="size-1.5 shrink-0 rounded-full bg-[var(--entity)]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{entity.name}</span>
                  {detailed && entity.summary && (
                    <span className="text-muted-foreground block truncate text-xs font-normal">{entity.summary}</span>
                  )}
                </span>
                {entity.level < 3 && (
                  <span className="text-muted-foreground text-xs tabular-nums">{entity.children.length}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
