import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const KEY = "datacatalog:report-panel";
const NARROWEST = 260;
/** The report keeps at least this share of the width. */
const WIDEST = 0.7;

interface Shape {
  /** In px; nothing: a third of the page. */
  width?: number;
  folded?: boolean;
}
const kept = (): Shape => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Shape;
  } catch {
    return {};
  }
};

/** The panel on the left of a report: as wide as wanted, or folded. Its shape is kept for the next time. */
export function SidePanel({ header, children }: { header: ReactNode; children: ReactNode }) {
  const panel = useRef<HTMLElement>(null);
  const [shape, setShape] = useState(kept);
  const [dragging, setDragging] = useState(false);
  const change = (next: Shape) => {
    setShape(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Private mode: kept until the page is closed.
    }
  };
  const widen = (width: number) => {
    const whole = panel.current?.parentElement?.clientWidth ?? window.innerWidth;
    change({ width: Math.round(Math.min(whole * WIDEST, Math.max(NARROWEST, width))) });
  };
  const now = () => panel.current?.offsetWidth ?? 0;
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -24, ArrowRight: 24 }[event.key];
    if (!step) return;
    event.preventDefault();
    widen(now() + step);
  };

  const { folded, width } = shape;
  return (
    <aside
      ref={panel}
      style={{ "--panel": width ? `${width}px` : "33.333%" } as CSSProperties}
      className={cn(
        "relative flex min-h-0 shrink-0 flex-col border-b lg:border-r lg:border-b-0",
        folded ? "lg:w-11" : "max-h-[45%] lg:max-h-none lg:w-(--panel) lg:max-w-[70%]",
      )}
    >
      {folded ? (
        <div className="p-2">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Open the panel"
            title="Open the panel"
            aria-expanded={false}
            onClick={() => change({ width })}
          >
            <PanelLeftOpenIcon />
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2 border-b p-3">
          <div className="min-w-0 flex-1">{header}</div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Fold the panel"
            title="Fold the panel"
            onClick={() => change({ width, folded: true })}
          >
            <PanelLeftCloseIcon />
          </Button>
        </div>
      )}
      <div className={cn("flex min-h-0 flex-1 flex-col", folded && "hidden")}>{children}</div>
      {!folded && (
        // biome-ignore lint/a11y/useSemanticElements: a separator that is moved, not a line between two texts
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Width of the panel"
          aria-valuemin={NARROWEST}
          aria-valuenow={width ?? NARROWEST}
          tabIndex={0}
          title="Drag to resize, double-click to reset"
          onKeyDown={onKeyDown}
          onDoubleClick={() => change({})}
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }}
          onPointerMove={(event) => {
            if (dragging) widen(event.clientX - (panel.current?.getBoundingClientRect().left ?? 0));
          }}
          onLostPointerCapture={() => setDragging(false)}
          className={cn(
            "hover:bg-primary/30 focus-visible:bg-primary/40 absolute inset-y-0 -right-1 z-20 hidden w-2 cursor-col-resize touch-none outline-none lg:block",
            dragging && "bg-primary/40",
          )}
        />
      )}
      {/* The report is another document: it would take the pointer while the panel is resized. */}
      {dragging && <div className="fixed inset-0 z-10 cursor-col-resize" />}
    </aside>
  );
}
