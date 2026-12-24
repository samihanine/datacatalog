import { type SectionPreview, TYPE_COLORS } from "@shared/guide";
import { splitUrls } from "@shared/links";
import { ImageIcon, Loader2Icon, RefreshCwIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { type Entity, pathOf } from "@/catalog/model";
import { forgetPreview, type PreviewRequest, preview } from "@/lib/server";
import { IconAction } from "./editor/editor-actions";
import { Panel } from "./panel";

/** What to picture for a page (whole), a section (its visuals) or one visual. */
function requestOf(entity: Entity): PreviewRequest {
  const [report, page] = pathOf(entity);
  const visuals = entity.table === "section" ? entity.children : entity.table === "visual" ? [entity] : [];
  return {
    pageUrl: page?.url,
    filters: report?.row.filters ?? "",
    visuals: visuals.map((visual) => ({ name: visual.name, type: visual.visualType, urls: splitUrls(visual.url) })),
  };
}

export function PowerBiPreview({ entity }: { entity: Entity }) {
  const request = requestOf(entity);
  const key = JSON.stringify(request);
  const [shown, setShown] = useState<SectionPreview>();
  const [error, setError] = useState<string>();
  const [turn, setTurn] = useState({ n: 0, refresh: false });

  useEffect(() => {
    let current = true;
    setShown(undefined);
    setError(undefined);
    preview(JSON.parse(key) as PreviewRequest, turn.refresh)
      .then((picture) => current && setShown(picture))
      .catch((reason: unknown) => current && setError(reason instanceof Error ? reason.message : String(reason)));
    return () => {
      current = false;
    };
  }, [key, turn]);

  const again = (refresh: boolean) => setTurn(({ n }) => ({ n: n + 1, refresh }));

  return (
    <Panel
      title="Power BI"
      icon={<ImageIcon />}
      action={
        <IconAction label="Take the picture again" onClick={() => again(true)}>
          <RefreshCwIcon />
        </IconAction>
      }
    >
      {error && <p className="text-muted-foreground text-sm">{error}</p>}
      {!shown && !error && (
        <p className="text-muted-foreground flex items-center gap-2 py-8 text-sm">
          <Loader2Icon className="size-4 animate-spin" /> Taking the picture. The first one of a report takes a while.
        </p>
      )}
      {shown && (
        <div className="relative mt-2 ml-2" style={{ maxWidth: shown.zone.w }}>
          <img
            src={shown.image}
            alt={`${entity.name} in Power BI`}
            className="w-full rounded border"
            onError={() => {
              // One retry: the server restarted and no longer has this picture.
              forgetPreview(request);
              if (turn.n === 0) again(false);
              else setError("The picture could not be loaded. Take it again.");
            }}
          />
          {shown.frames.map((frame) => (
            <a
              key={frame.number}
              href={frame.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`${frame.name}: open in Power BI`}
              className="hover:bg-foreground/5 absolute border-2"
              style={{
                left: `${frame.x * 100}%`,
                top: `${frame.y * 100}%`,
                width: `${frame.w * 100}%`,
                height: `${frame.h * 100}%`,
                borderColor: TYPE_COLORS[frame.type],
              }}
            >
              {entity.table === "section" && (
                <span
                  className="absolute -top-3 -left-3 grid size-6 place-items-center rounded-full text-xs font-semibold text-white ring-2 ring-white"
                  style={{ background: TYPE_COLORS[frame.type] }}
                >
                  {frame.number}
                </span>
              )}
            </a>
          ))}
        </div>
      )}
      {shown && shown.warnings.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-sm text-amber-700 dark:text-amber-400">
          {shown.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
