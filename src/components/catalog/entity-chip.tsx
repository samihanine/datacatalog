import type { CSSProperties } from "react";
import { TABLE_ICONS } from "@/catalog/icons";
import type { Entity } from "@/catalog/model";
import { cn } from "@/lib/utils";

export const NEUTRAL = "#737373";

export const entityStyle = (color?: string) => ({ "--entity": color ?? NEUTRAL }) as CSSProperties;

/** Small rounded square in the entity color, holding the icon of its table. */
export function EntityIcon({ entity, className }: { entity: Entity; className?: string }) {
  const Icon = TABLE_ICONS[entity.table];
  return (
    <span
      style={entityStyle(entity.color)}
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg bg-[color-mix(in_oklch,var(--entity)_14%,transparent)] text-[var(--entity)]",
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
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full bg-[var(--entity)] ring-2 ring-[color-mix(in_oklch,var(--entity)_25%,transparent)]",
        className,
      )}
    />
  );
}
