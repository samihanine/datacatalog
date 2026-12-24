import { MinusIcon, MoveHorizontalIcon, PlusIcon } from "lucide-react";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

const layout = (displayOption: number) => ({ layoutType: 1, customLayout: { displayOption } });
const FIT_PAGE = layout(0);
/** The page as wide as its place: a long page is read by scrolling. */
export const FIT_WIDTH = layout(1);

/** Relative to the fitted width. */
const STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3];

/** Smaller, larger, or as wide as its place (the 100 %, set when a page opens and when the place changes size). */
export function ReportZoom({ report, place }: { report: EmbeddedReport; place: RefObject<HTMLElement | null> }) {
  // Power BI's zoom is absolute, 1 being the page's real size. `base`: the one that fits the width.
  const [base, setBase] = useState(1);
  const [zoom, setZoom] = useState(1);
  const fitted = useRef(true);

  const read = useCallback(async () => {
    const now = await report.getZoom();
    if (!fitted.current) return;
    setBase(now);
    setZoom(now);
  }, [report]);
  const fitWidth = useCallback(async () => {
    fitted.current = true;
    try {
      // Power BI does not fit again when it thinks it already does: the layout is left, then set.
      await report.updateSettings(FIT_PAGE);
      await report.updateSettings(FIT_WIDTH);
      await read();
    } catch {
      // The report was closed meanwhile.
    }
  }, [report, read]);

  useEffect(() => {
    const again = () => void fitWidth();
    // The zoom is only right once the page is drawn.
    const drawn = () => void read().catch(() => undefined);
    again();
    report.on("pageChanged", again);
    report.on("rendered", drawn);
    let width = place.current?.clientWidth;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const next = entry?.target.clientWidth;
      if (!next || next === width) return;
      width = next;
      clearTimeout(timer);
      timer = setTimeout(again, 300);
    });
    if (place.current) observer.observe(place.current);
    return () => {
      report.off("pageChanged", again);
      report.off("rendered", drawn);
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [report, place, fitWidth, read]);

  const relative = zoom / base;
  const smaller = STEPS.findLast((step) => step < relative - 0.01);
  const larger = STEPS.find((step) => step > relative + 0.01);
  const go = async (step = 1) => {
    if (step === 1) return fitWidth();
    fitted.current = false;
    try {
      await report.setZoom(step * base);
      setZoom(step * base);
    } catch {
      // Power BI refused this zoom: the one shown stays.
    }
  };

  return (
    // Above the tabs of the pages, beside the folded filters.
    <div className="bg-card/95 absolute right-12 bottom-12 z-10 flex h-9 items-center gap-0.5 rounded-full border px-1 shadow-sm backdrop-blur">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Zoom out"
        title="Zoom out"
        disabled={!smaller}
        onClick={() => void go(smaller)}
      >
        <MinusIcon />
      </Button>
      <span className="w-11 text-center text-xs tabular-nums" aria-live="polite">
        {Math.round(relative * 100)}%
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Zoom in"
        title="Zoom in"
        disabled={!larger}
        onClick={() => void go(larger)}
      >
        <PlusIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Fit to the width"
        title="Fit to the width"
        onClick={() => void fitWidth()}
      >
        <MoveHorizontalIcon />
      </Button>
    </div>
  );
}
