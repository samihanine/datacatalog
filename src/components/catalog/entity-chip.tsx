import type { CSSProperties } from "react";
import { iconOf, KIND_COLORS } from "@/catalog/icons";
import type { Entity } from "@/catalog/model";
import { TABLE_LABELS } from "@/catalog/schema";
import { cn } from "@/lib/utils";

export const NEUTRAL = "#737373";

export const entityStyle = (color?: string) => ({ "--entity": color ?? NEUTRAL }) as CSSProperties;

/** Terms by type, columns and measures have a color of their own; the others keep the one of their hierarchy. */
export const colorOf = (entity: Entity) => KIND_COLORS[entity.termType || entity.table] ?? entity.color;

/** What an element is, in a word: a KPI, a measure, a section… */
export const kindLabel = (entity: Entity) => entity.termType || TABLE_LABELS[entity.table].singular;

export function KindBadge({ entity, className }: { entity: Entity; className?: string }) {
  const Icon = iconOf(entity);
  return (
    <span
      style={entityStyle(colorOf(entity))}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded bg-[color-mix(in_oklch,var(--entity)_12%,transparent)] px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-[var(--entity)]",
        className,
      )}
    >
      {Icon && <Icon className="size-3" />}
      {kindLabel(entity)}
    </span>
  );
}

/** Small rounded square in the entity color, holding the icon of its table. */
export function EntityIcon({ entity, className }: { entity: Entity; className?: string }) {
  const Icon = iconOf(entity);
  return (
    <span
      style={entityStyle(colorOf(entity))}
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-md bg-[color-mix(in_oklch,var(--entity)_12%,transparent)] text-[var(--entity)]",
        className,
      )}
    >
      {Icon && <Icon className="size-[55%]" />}
    </span>
  );
}

export function ColorDot({ color, className }: { color?: string; className?: string }) {
  return (
    <span
      style={entityStyle(color)}
      className={cn("inline-block size-2 shrink-0 rounded-full bg-[var(--entity)]", className)}
    />
  );
}
