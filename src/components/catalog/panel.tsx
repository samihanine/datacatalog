import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A card. `action` (the editor's buttons) sits in its top-right corner. */
export function Panel({
  title,
  icon,
  action,
  tight,
  children,
}: {
  title?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  /** Less room between the title and the content. */
  tight?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="bg-card @container relative rounded-xl border p-5">
      {action && <div className="absolute top-3 right-3 flex items-center gap-0.5">{action}</div>}
      {title && (
        <h2
          className={cn(
            "text-muted-foreground flex items-center gap-2 text-xs font-medium tracking-wide uppercase [&_svg]:size-3.5",
            tight ? "mb-1.5" : "mb-3",
            action && "pr-8",
          )}
        >
          {icon}
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}
