import type { ReactNode } from "react";

export function Panel({ title, icon, children }: { title?: ReactNode; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="bg-card @container rounded-xl border p-5">
      {title && (
        <h2 className="text-muted-foreground mb-3 flex items-center gap-2 text-xs font-medium tracking-wide uppercase [&_svg]:size-3.5">
          {icon}
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}
