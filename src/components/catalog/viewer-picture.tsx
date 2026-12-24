import type { Box } from "@shared/guide";
import { placeKey } from "@shared/viewer";
import { ImageIcon } from "lucide-react";
import { type Entity, pathOf } from "@/catalog/model";
import { viewer } from "@/lib/viewer";
import { Panel } from "./panel";
import { Frames } from "./power-bi-preview";

/** In an exported file: the page, the section or the visual, cut out of the one picture of its page. */
export function ViewerPicture({ entity }: { entity: Entity }) {
  const [report, page, section] = pathOf(entity).map(({ name }) => name);
  if (!viewer || !report || !page) return null;
  const picture = viewer.pages[placeKey(report, page)];
  if (!picture) return null;
  const whole: Box = { x: 0, y: 0, w: picture.w, h: picture.h };
  const place = section ? viewer.sections[placeKey(report, page, section)] : undefined;
  const frame = place?.frames.find(({ number }) => entity.parent?.children[number - 1] === entity);
  const box =
    entity.table === "page"
      ? whole
      : entity.table === "section"
        ? place?.zone
        : place &&
          frame && {
            x: place.zone.x + frame.x * place.zone.w,
            y: place.zone.y + frame.y * place.zone.h,
            w: frame.w * place.zone.w,
            h: frame.h * place.zone.h,
          };
  if (!box) return null;
  return (
    <Panel title="Power BI" icon={<ImageIcon />}>
      <div className="relative mt-2 ml-2" style={{ maxWidth: box.w }}>
        <div className="relative overflow-hidden rounded border" style={{ aspectRatio: `${box.w} / ${box.h}` }}>
          <img
            src={picture.image}
            alt={`${entity.name} in Power BI`}
            className="absolute max-w-none"
            style={{
              width: `${(100 * whole.w) / box.w}%`,
              left: `${(-100 * box.x) / box.w}%`,
              top: `${(-100 * box.y) / box.h}%`,
            }}
          />
        </div>
        {entity.table === "section" && place && <Frames frames={place.frames} />}
      </div>
    </Panel>
  );
}
