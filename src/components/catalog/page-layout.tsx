import { LayoutTemplateIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Entity } from "@/catalog/model";
import { entityStyle } from "./entity-chip";
import { Panel } from "./panel";

/** A report page drawn to scale, sized by its sections, with only the highlighted section on it. */
export function PageLayout({ page, highlight, action }: { page: Entity; highlight?: Entity; action?: ReactNode }) {
  const placed = page.children.filter((section) => section.position);
  if (placed.length === 0) return null;
  const width = Math.max(...placed.map((s) => (s.position?.x ?? 0) + (s.position?.w ?? 0)));
  const height = Math.max(...placed.map((s) => (s.position?.y ?? 0) + (s.position?.h ?? 0)));
  const pct = (value: number, total: number) => `${(value / total) * 100}%`;

  return (
    <Panel title="Preview" icon={<LayoutTemplateIcon />} action={action}>
      <div
        className="bg-muted/40 relative w-full max-w-xl overflow-hidden rounded-lg border"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {(() => {
          const position = highlight?.position;
          if (!highlight || !position) return null;
          return (
            <div
              title={`${highlight.name} (${position.x},${position.y},${position.w},${position.h})`}
              style={{
                ...entityStyle(highlight.color),
                left: pct(position.x, width),
                top: pct(position.y, height),
                width: pct(position.w, width),
                height: pct(position.h, height),
              }}
              className="absolute box-border flex items-start overflow-hidden border border-[var(--entity)] bg-[color-mix(in_srgb,var(--entity)_16%,var(--card))] p-1.5 text-xs font-medium"
            >
              <span className="truncate">{highlight.name}</span>
            </div>
          );
        })()}
      </div>
    </Panel>
  );
}
