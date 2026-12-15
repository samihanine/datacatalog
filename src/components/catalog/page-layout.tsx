import { Link } from "@tanstack/react-router";
import { LayoutTemplateIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Entity } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { cn } from "@/lib/utils";
import { entityStyle } from "./entity-chip";
import { Panel } from "./panel";

/** Sketch of a report page: every section that has a position is drawn where it sits on the page. */
export function PageLayout({ page, highlight, action }: { page: Entity; highlight?: Entity; action?: ReactNode }) {
  const placed = page.children.filter((section) => section.position);
  if (placed.length === 0) return null;
  const width = Math.max(...placed.map((s) => (s.position?.x ?? 0) + (s.position?.w ?? 0)));
  const height = Math.max(...placed.map((s) => (s.position?.y ?? 0) + (s.position?.h ?? 0)));
  const pct = (value: number, total: number) => `${(value / total) * 100}%`;

  return (
    <Panel title={`Page layout · ${width} × ${height}`} icon={<LayoutTemplateIcon />} action={action}>
      <div
        className="bg-muted/40 relative w-full max-w-xl overflow-hidden rounded-lg border"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {placed.map((section) => {
          const position = section.position;
          if (!position) return null;
          const link = linkTo(section);
          const active = highlight?.key === section.key;
          return (
            <Link
              key={section.key}
              to="/$scope"
              params={link.params}
              search={link.search}
              title={`${section.name} (${position.x},${position.y},${position.w},${position.h})`}
              style={{
                ...entityStyle(section.color),
                left: pct(position.x, width),
                top: pct(position.y, height),
                width: pct(position.w, width),
                height: pct(position.h, height),
              }}
              className={cn(
                "absolute box-border flex items-start overflow-hidden border p-1.5 text-xs transition-colors",
                active
                  ? "text-foreground z-10 border-[var(--entity)] bg-[color-mix(in_oklch,var(--entity)_16%,var(--card))] font-medium"
                  : "bg-card text-muted-foreground hover:text-foreground hover:border-[var(--entity)]",
              )}
            >
              <span className="truncate">{section.name}</span>
            </Link>
          );
        })}
      </div>
    </Panel>
  );
}
