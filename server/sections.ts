/**
 * The pictures of a guide: each report page is taken once, and every section on it is cut out of that picture, around
 * its visuals. The places of the frames come from Power BI, never from the Excel file.
 */
import { createHash } from "node:crypto";
import { parseFilters } from "@shared/filters";
import { around, type Box, type GuideVisual, type PlacedFrame, type SectionPreview } from "@shared/guide";
import { linkUrl, type PowerBiLink, parseLink } from "@shared/links";
import { capturePage, cropPicture, forgetReport, type PageShot } from "./capture";

const TTL = 30 * 60_000;
/** Room left around the visuals of a section, in page pixels: the frames and their numbers need it. */
const MARGIN = 12;

const shots = new Map<string, { at: number; shot: Promise<PageShot> }>();
const cuts = new Map<string, Buffer>();
const MAX_CUTS = 300;

export interface SectionRequest {
  /** Address of the report page: used when no visual gives it. */
  pageUrl?: string;
  /** The report's `filters` column. */
  filters: string;
  /** No visual: the whole page. */
  visuals: Pick<GuideVisual, "name" | "type" | "url">[];
  /** Takes the picture again, on the latest version of the report. */
  refresh?: boolean;
}

export interface SectionView {
  link: PowerBiLink;
  /** What opens its page. */
  url: string;
  shot: PageShot;
  zone: Box;
  frames: PlacedFrame[];
  warnings: string[];
}

/** A page's picture, kept half an hour. A picture taken before some visuals had drawn is not kept. */
function pageShot(link: PowerBiLink, filters: string) {
  const key = JSON.stringify([link.report, link.app, link.group, link.page, filters]);
  const hit = shots.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.shot;
  // The old ones are heavy, and would be taken again anyway.
  for (const [old, { at }] of shots) if (Date.now() - at > TTL) shots.delete(old);
  const shot = capturePage(link, parseFilters(filters).filters);
  shots.set(key, { at: Date.now(), shot });
  const forget = () => {
    if (shots.get(key)?.shot === shot) shots.delete(key);
  };
  shot.then((s) => s.notDrawn.length && setTimeout(forget, 60_000).unref(), forget);
  return shot;
}

/** The next pictures of a report are taken again, on its latest version. */
export async function refreshReport(link: PowerBiLink) {
  for (const key of shots.keys()) if (key.includes(link.report)) shots.delete(key);
  await forgetReport(link);
}

/** The page a section is on: its visuals' own, else the page's address. */
export function sectionPage(request: SectionRequest): PowerBiLink | undefined {
  for (const { url } of request.visuals) {
    const link = parseLink(url);
    if (link?.page) return { ...link, visual: undefined };
  }
  const page = parseLink(request.pageUrl);
  return page?.page ? { ...page, visual: undefined } : undefined;
}

/** A section as pictured: its zone on the page, its frames, and what is wrong with it. */
export async function sectionView(request: SectionRequest): Promise<SectionView> {
  const link = sectionPage(request);
  if (!link) throw new Error("No Power BI address: fill the url of the page or of its visuals.");
  const shot = await pageShot(link, request.filters);
  const warnings: string[] = [];
  const found = request.visuals.map((visual, i) => {
    const place = (): Box | undefined => {
      if (!visual.url) return void warnings.push(`“${visual.name}” has no url: it has no frame.`);
      const target = parseLink(visual.url);
      if (!target?.visual)
        return void warnings.push(
          `“${visual.name}”: this address is not the one of a visual (${visual.url.slice(0, 80)}).`,
        );
      if (target.report !== link.report || (target.page && target.page !== link.page))
        return void warnings.push(`“${visual.name}” is on another page than the rest of the section: it has no frame.`);
      const known = shot.visuals.find((v) => v.id === target.visual);
      if (!known) return void warnings.push(`“${visual.name}” is no longer on the page.`);
      if (known.hidden) return void warnings.push(`“${visual.name}” is hidden on the page.`);
      return known;
    };
    return { visual, number: i + 1, box: place() };
  });
  const placed = found.flatMap(({ box }) => (box ? [box] : []));
  const page = { x: 0, y: 0, ...shot.size };
  const tight = around(placed);
  const zone = tight ? clip(tight, page) : page;
  if (request.visuals.length && !tight) warnings.push("None of its visuals was found: the whole page is shown.");
  if (shot.notDrawn.length) warnings.push(`Not drawn yet in Power BI: ${shot.notDrawn.join(", ")}.`);
  warnings.push(...shot.errors.map((error) => `Power BI: ${error}`));
  const frames = found.flatMap(({ visual, number, box }): PlacedFrame[] => {
    if (!box) return [];
    const target = parseLink(visual.url);
    return [
      {
        number,
        type: visual.type,
        name: visual.name,
        url: target ? linkUrl(target) : linkUrl(link),
        x: (box.x - zone.x) / zone.w,
        y: (box.y - zone.y) / zone.h,
        w: box.w / zone.w,
        h: box.h / zone.h,
      },
    ];
  });
  return { link, url: linkUrl(link), shot, zone, frames, warnings };
}

function clip(box: Box, page: Box): Box {
  const x = Math.max(0, box.x - MARGIN);
  const y = Math.max(0, box.y - MARGIN);
  return {
    x,
    y,
    w: Math.min(page.w, box.x + box.w + MARGIN) - x,
    h: Math.min(page.h, box.y + box.h + MARGIN) - y,
  };
}

/** A box in page pixels as fractions of the page. */
export const partOf = (box: Box, size: { w: number; h: number }): Box => ({
  x: box.x / size.w,
  y: box.y / size.h,
  w: box.w / size.w,
  h: box.h / size.h,
});

/** The pictures of parts of a page (page pixels), kept for the next exports. */
export async function cutOut(shot: PageShot, boxes: Box[], type: "image/png" | "image/webp" = "image/png") {
  const page = createHash("sha256").update(shot.png).digest("hex").slice(0, 32);
  const keys = boxes.map((box) =>
    createHash("sha256")
      .update(JSON.stringify([page, box.x, box.y, box.w, box.h, type]))
      .digest("hex")
      .slice(0, 32),
  );
  const missing = boxes.flatMap((box, i) => (cuts.has(keys[i] ?? "") ? [] : [{ box, key: keys[i] ?? "" }]));
  const made = await cropPicture(
    shot.png,
    missing.map(({ box }) => partOf(box, shot.size)),
    type,
  );
  const images = new Map(made.map((data, i) => [missing[i]?.key ?? "", data]));
  const out = keys.map((id) => ({ id, data: images.get(id) ?? (cuts.get(id) as Buffer) }));
  for (const { id, data } of out) cuts.set(id, data);
  for (const key of [...cuts.keys()].slice(0, Math.max(0, cuts.size - MAX_CUTS))) cuts.delete(key);
  return out;
}
export const keptPicture = (id: string) => cuts.get(id);

/** What the app shows of a section, or of a whole page. */
export async function preview(request: SectionRequest): Promise<SectionPreview> {
  const link = request.refresh && sectionPage(request);
  if (link) await refreshReport(link);
  const { shot, zone, frames, warnings } = await sectionView(request);
  const [image] = await cutOut(shot, [zone]);
  return { zone, frames, warnings, image: `/api/pictures/${image?.id}.png` };
}
