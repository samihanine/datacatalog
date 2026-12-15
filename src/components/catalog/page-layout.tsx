import { Link } from "@tanstack/react-router";
import { LayoutTemplateIcon } from "lucide-react";
import type { Entity } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { cn } from "@/lib/utils";
import { entityStyle } from "./entity-chip";

/** Sketch of a report page: every section that has a position is drawn where it sits on the page. */
export function PageLayout({ page, highlight }: { page: Entity; highlight?: Entity }) {
  const placed = page.children.filter((section) => section.position);
  if (placed.length === 0) return null;
  const width = Math.max(...placed.map((s) => (s.position?.x ?? 0) + (s.position?.w ?? 0)));
  const height = Math.max(...placed.map((s) => (s.position?.y ?? 0) + (s.position?.h ?? 0)));
  const pct = (value: number, total: number) => `${(value / total) * 100}%`;

  return (
    <section className="bg-card rounded-3xl border p-5 shadow-xs">
      <h2 className="text-muted-foreground flex items-center gap-2 px-2 pb-3 text-xs font-semibold tracking-[0.12em] uppercase">
        <LayoutTemplateIcon className="size-4" /> Page layout · {width} × {height}
      </h2>
      <div
        className="bg-muted/40 relative w-full overflow-hidden rounded-2xl border"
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
                "absolute box-border flex items-start overflow-hidden border p-1.5 text-xs font-medium transition-all hover:z-10 hover:shadow-lg",
                active
                  ? "text-foreground z-10 border-[var(--entity)] bg-[color-mix(in_oklch,var(--entity)_28%,var(--card))] shadow-md"
                  : "border-border bg-card text-muted-foreground hover:text-foreground hover:border-[var(--entity)]",
              )}
            >
              <span className="truncate">{section.name}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
