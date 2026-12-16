import { LayoutTemplateIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Entity } from "@/catalog/model";
import { useSettings } from "@/catalog/settings";
import { Panel } from "./panel";

/** Power BI ids live in the urls: .../reports/<report id> on the report, .../reports/<report id>/<page id> on the page. */
export function powerBiIds(section: Entity): { report?: string; page?: string } {
  const page = section.parent;
  const report = page?.parent;
  const report_ = /\/reports\/([^/?#]+)/.exec(report?.url ?? "")?.[1];
  const page_ = /\/reports\/[^/?#]+\/([^/?#]+)/.exec(page?.url ?? "")?.[1];
  return { report: report_, page: page_ };
}

export function previewSrc(base: string, section: Entity): string | undefined {
  const { report, page } = powerBiIds(section);
  const p = section.position;
  if (!report || !page || !p) return undefined;
  const query = new URLSearchParams({
    report,
    page,
    x: String(p.x),
    y: String(p.y),
    w: String(p.w),
    h: String(p.h),
  });
  return `${base.replace(/\/+$/, "")}/iframe/powerbi?${query}`;
}

/** An iframe of the section's own size, shrunk to fit the card when the card is narrower. */
function ScaledFrame({ src, width, height, title }: { src: string; width: number; height: number; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setAvailable(el.clientWidth));
    observer.observe(el);
    setAvailable(el.clientWidth);
    return () => observer.disconnect();
  }, []);
  const scale = available > 0 ? Math.min(1, available / width) : 1;
  return (
    <div ref={box} className="w-full">
      <div style={{ width: width * scale, height: height * scale }} className="overflow-hidden rounded-lg border">
        <iframe
          src={src}
          title={title}
          width={width}
          height={height}
          style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left", border: 0 }}
          loading="lazy"
        />
      </div>
    </div>
  );
}

/** The section as it looks in Power BI, from the preview server. Only when the preview is switched on in Settings. */
export function SectionPreview({ section, action }: { section: Entity; action?: ReactNode }) {
  const { previewUrl } = useSettings();
  const position = section.position;
  const src = previewSrc(previewUrl, section);
  return (
    <Panel title="Preview" icon={<LayoutTemplateIcon />} action={action}>
      {!position ? (
        <p className="text-muted-foreground text-sm">
          No position yet. Fill <code className="font-mono text-xs">position</code> (x,y,w,h) for this section.
        </p>
      ) : !src ? (
        <p className="text-muted-foreground text-sm">
          The report and the page need a Power BI <code className="font-mono text-xs">url</code> (…/reports/&lt;id&gt;
          and …/reports/&lt;id&gt;/&lt;page id&gt;) to build the preview.
        </p>
      ) : (
        <ScaledFrame src={src} width={position.w} height={position.h} title={`Preview of ${section.name}`} />
      )}
    </Panel>
  );
}
