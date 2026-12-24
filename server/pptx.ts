/**
 * The guide as a PowerPoint: the slides of the user guides (cover, links, contacts, agenda, key points, KPIs, one slide
 * per section…), all in native, editable text. A section's slide has its numbered legend in a panel on the left and its
 * view on the right, whether the view is a picture or live.
 */
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  type Block,
  type Box,
  DECOR_TYPES,
  type Guide,
  type GuidePage,
  type GuideSection,
  isFilterPicture,
  PPTX_DEFAULTS,
  type PptxOptions,
  type PptxSlide,
  picturesOf,
  SLICER_TYPES,
  splitBlocks,
  TYPE_COLORS,
  withoutComments,
  withoutPictures,
  zonesOf,
} from "@shared/guide";
import { linkUrl, parseLink } from "@shared/links";
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import type { ShotVisual } from "./capture";
import { type LiveReport, type LiveSettings, liveName, liveVisual, withLive } from "./live";
import { cutOut, type SectionView } from "./sections";
import { fitSize, heightOf, PARAGRAPH_GAP, type Paragraph, paragraphs, pictureOf, type Run, tableOf } from "./text";

type Slide = PptxGenJS.Slide;

const W = 13.333;
const H = 7.5;
const FONT = "Futura Bk BT";
const GOLD = "B39251";
const DARK_GOLD = "A07C3B";
const BEIGE = "F2E8DA";
/** Sizes of the pictures of assets/template, in pixels. */
const PHOTOS = {
  cover: { w: 550, h: 655 },
  agenda: { w: 1600, h: 1058 },
  end: { w: 2400, h: 1350 },
  logo: { w: 1274, h: 472 },
};
const ASSETS = join(import.meta.dir, "..", "assets", "template");

/** The panel of the legend and the place of the view, on every section's slide. */
const PANEL: Box = { x: 0.25, y: 1.3, w: 3.5, h: 5.85 };
export const VIEW: Box = { x: 3.95, y: 1.38, w: 9, h: 5.7 };
/** Under this share of its real size, a view is hard to read. */
const MIN_SCALE = 0.6;
/** Splitting a section is worth it when its height alone costs this much of the size its width allows. */
const TOO_TALL = 0.75;
const MAX_SCALE = 1.4;

/** How large a zone of a report page (in its pixels) is on a slide, 1 being its real size. */
export const scaleOf = (zone: { w: number; h: number }) =>
  Math.min(MAX_SCALE, VIEW.w / (zone.w / 96), VIEW.h / (zone.h / 96));

/** Whether two sections would be easier to read. A row as wide as its page is as large as it can be: nothing to say. */
export const tooTall = (zone: { w: number; h: number }) =>
  scaleOf(zone) < MIN_SCALE && VIEW.h / zone.h < (VIEW.w / zone.w) * TOO_TALL;

export interface BuiltSection {
  page: GuidePage;
  section: GuideSection;
  /** Absent when the section has no Power BI address, or could not be pictured. */
  view?: SectionView;
}

interface TextStyle {
  size: number;
  /** The smallest size a long text can shrink to. */
  min?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom";
}

/* ------------------------------ Elements ------------------------------ */

const runsOf = (texts: Paragraph[], style: TextStyle, size: number): PptxGenJS.TextProps[] =>
  texts.flatMap(({ runs, bullet }, p) =>
    runs.map((run, i) => ({
      text: run.text,
      options: {
        bold: style.bold || run.bold,
        italic: style.italic || run.italic,
        ...(run.url ? { hyperlink: { url: run.url }, color: DARK_GOLD } : {}),
        ...(i === 0 && bullet !== undefined
          ? { bullet: { characterCode: "25AA", indent: size }, indentLevel: bullet }
          : {}),
        paraSpaceAfter: p < texts.length - 1 ? size * PARAGRAPH_GAP : 0,
        breakLine: i === runs.length - 1 && p < texts.length - 1,
      },
    })),
  );

/** A text in its box, as large as asked, smaller when it is long. Returns false when it does not fit. */
function text(slide: Slide, content: string | Paragraph[], box: Box, style: TextStyle) {
  const texts = typeof content === "string" ? [{ runs: [{ text: content }] }] : content;
  if (!texts.length) return true;
  const { size, fits } = fitSize(texts, box.w, box.h, style.size, style.min ?? style.size * 0.55);
  slide.addText(runsOf(texts, style, size), {
    ...box,
    fontFace: FONT,
    fontSize: size,
    color: style.color ?? "000000",
    align: style.align ?? "left",
    valign: style.valign ?? "top",
    margin: 0,
  });
  return fits;
}

const rect = (slide: Slide, box: Box, fill?: string, line?: PptxGenJS.ShapeLineProps) =>
  slide.addShape("rect", { ...box, fill: fill ? { color: fill } : { type: "none" }, line: line ?? { type: "none" } });

const line = (slide: Slide, x: number, y: number, w: number, width = 1) =>
  slide.addShape("line", { x, y, w, h: 0, line: { color: GOLD, width } });

/** A photo of the template filling its box. `size` is the photo's own, in pixels. */
const photo = (slide: Slide, name: string, size: { w: number; h: number }, box: Box) =>
  slide.addImage({
    path: join(ASSETS, name),
    ...box,
    w: size.w / 100,
    h: size.h / 100,
    sizing: { type: "cover", w: box.w, h: box.h },
  });

const logo = (slide: Slide, box: Box) => {
  slide.addImage({ path: join(ASSETS, "logo.png"), ...inside(box, PHOTOS.logo) });
};

const pngSize = (data: Uint8Array) => {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return { w: view.getUint32(16), h: view.getUint32(20) };
};

/** The header of every slide but the cover, the agendas and the end. */
function header(slide: Slide, title: string, bold = false) {
  logo(slide, { x: 0.6, y: 0.42, w: 1.1, h: 0.42 });
  text(slide, title, { x: 2, y: 0.3, w: 10.73, h: 0.66 }, { size: 24, bold, align: "right", valign: "middle" });
  line(slide, 0.6, 1.1, 12.13);
  slide.slideNumber = {
    x: 12.2,
    y: 7.15,
    w: 0.75,
    h: 0.25,
    fontFace: FONT,
    fontSize: 9,
    color: "595959",
    align: "right",
  };
}

const chunks = <T>(items: T[], size: number): T[][] =>
  items.length ? [items.slice(0, size), ...chunks(items.slice(size), size)] : [];
const two = (n: number) => String(n).padStart(2, "0");
const blockText = ({ title, body }: Block): Paragraph[] => [
  ...(title ? [{ runs: boldRuns(title) }] : []),
  ...paragraphs(body),
];
const boldRuns = (title: string): Run[] =>
  (paragraphs(title)[0]?.runs ?? [{ text: title }]).map((run) => ({ ...run, bold: true }));

/* ------------------------------ Slides ------------------------------ */

function coverSlide(pptx: PptxGenJS, guide: Guide) {
  const slide = pptx.addSlide();
  photo(slide, "cover.jpg", PHOTOS.cover, { x: 0, y: 0, w: 6.2, h: H });
  logo(slide, { x: 7, y: 1, w: 1.6, h: 0.6 });
  text(slide, guide.report.name, { x: 7, y: 2.4, w: 5.7, h: 1.9 }, { size: 30, valign: "bottom" });
  line(slide, 7, 4.5, 5.7, 2);
  const subtitle = guide.collection ? `User Guide – ${guide.collection.name}` : "User Guide";
  text(slide, subtitle, { x: 7, y: 4.7, w: 5.7, h: 1 }, { size: 16, color: "595959", italic: true });
  text(slide, guide.date, { x: 7, y: 6.5, w: 5.7, h: 0.4 }, { size: 12, color: GOLD });
}

function linksSlides(pptx: PptxGenJS, guide: Guide) {
  const about = [
    ...paragraphs(`This is the User Guide dedicated to **${guide.report.name}**.`),
    ...paragraphs(guide.report.description),
    ...paragraphs("*Learn how to navigate the report and unlock its full potential with this tutorial*"),
  ];
  const cards = splitBlocks(guide.collection?.resources ?? "").blocks;
  const groups = chunks(cards, 3);
  for (const group of groups.length ? groups : [[]]) {
    const slide = pptx.addSlide();
    header(slide, `${guide.collection?.name ?? guide.report.name} User Guides overview`);
    text(slide, about, { x: 2.5, y: 1.5, w: 8.3, h: 2.2 }, { size: 20, align: "center", valign: "middle" });
    if (!group.length) continue;
    rect(slide, { x: 0, y: 3.95, w: W, h: 3.55 }, "F6F0E4");
    text(
      slide,
      `For more information on ${guide.collection?.name}:`,
      { x: 1, y: 4.05, w: 11.33, h: 0.5 },
      { size: 18, align: "center", valign: "middle" },
    );
    const gap = 0.6;
    const w = group.length > 2 ? 3.5 : 4.45;
    const left = (W - group.length * w - (group.length - 1) * gap) / 2;
    group.forEach((card, i) => {
      const x = left + i * (w + gap);
      rect(slide, { x, y: 4.7, w, h: 2.4 }, "FFFFFF", { color: GOLD, width: 1.5 });
      rect(slide, { x, y: 4.7, w, h: 0.1 }, GOLD);
      // The link of the card goes at its foot, apart from its text.
      const link = /\[([^\]]+)\]\((https?:[^)\s]+)\)/.exec(card.body);
      const body = link ? card.body.replace(link[0], "").trim() : card.body;
      const inside = { x: x + 0.22, w: w - 0.44 };
      text(slide, blockText({ title: card.title, body }), { ...inside, y: 4.9, h: 1.5 }, { size: 12 });
      if (link?.[1] && link[2])
        slide.addText([{ text: link[1], options: { hyperlink: { url: link[2] } } }], {
          ...inside,
          y: 6.5,
          h: 0.45,
          fontFace: FONT,
          fontSize: 11,
          color: DARK_GOLD,
          valign: "middle",
          margin: 0,
        });
    });
  }
}

function contactSlides(pptx: PptxGenJS, guide: Guide) {
  if (!guide.collection) return;
  const { contacts, access, support } = guide.collection;
  const cards = [
    ...splitBlocks(access).blocks.map((b) => ({ ...b, title: b.title || "Get access" })),
    ...splitBlocks(support).blocks,
  ];
  if (!contacts.trim() && !cards.length) return;
  const groups = chunks(cards, 4);
  for (const group of groups.length ? groups : [[]]) {
    const slide = pptx.addSlide();
    header(slide, "Your key contact", true);
    const people = splitBlocks(contacts);
    text(
      slide,
      people.heading ?? "Contacts",
      { x: 0.6, y: 1.5, w: 4.6, h: 0.5 },
      { size: 16, bold: true, align: "center", valign: "middle" },
    );
    rect(slide, { x: 0.6, y: 2.05, w: 4.6, h: 4.9 }, "FFFFFF", { color: "D0D0D0", width: 1 });
    text(slide, people.blocks.flatMap(blockText), { x: 0.8, y: 2.2, w: 4.2, h: 4.6 }, { size: 13 });
    rect(slide, { x: 5.5, y: 1.5, w: 7.23, h: 5.5 }, "FFFFFF", { color: "E3D0AE", width: 1.5, dashType: "dash" });
    text(slide, "Who to contact?", { x: 5.7, y: 1.55, w: 6.8, h: 0.5 }, { size: 18, bold: true, valign: "middle" });
    stack(group, { x: 5.7, y: 2.15, w: 6.83, h: 4.7 }, 0.2, 1.45).forEach(({ item, box }) => {
      rect(slide, box, BEIGE);
      text(slide, blockText(item), { x: box.x + 0.2, y: box.y + 0.1, w: box.w - 0.4, h: box.h - 0.2 }, { size: 12 });
    });
  }
}

/** Items one under the other, of equal heights (`most` at most). */
function stack<T>(items: T[], box: Box, gap: number, most = box.h) {
  const h = Math.min(most, (box.h - gap * (items.length - 1)) / Math.max(1, items.length));
  return items.map((item, i) => ({ item, box: { ...box, y: box.y + i * (h + gap), h } }));
}

function versionsSlide(pptx: PptxGenJS, guide: Guide) {
  const table = tableOf(guide.collection?.versions ?? "");
  if (!table) return;
  const slide = pptx.addSlide();
  header(slide, "User guides version");
  const columns = table[0]?.length ?? 1;
  const widths = columns === 3 ? [1.6, 2.4, 8.13] : Array.from({ length: columns }, () => 12.13 / columns);
  slide.addTable(
    table.map((row, r) =>
      row.map((runs) => ({
        text: runs.map((run) => run.text).join(""),
        options: {
          bold: r === 0,
          color: r === 0 ? "FFFFFF" : "000000",
          fill: { color: r === 0 ? "A57C37" : r % 2 ? "E2D7CB" : "F0EBE5" },
        },
      })),
    ),
    {
      x: 0.6,
      y: 1.6,
      w: 12.13,
      colW: widths,
      fontFace: FONT,
      fontSize: 12,
      border: { type: "solid", pt: 1, color: "FFFFFF" },
      margin: 0.08,
      autoPage: true,
      autoPageRepeatHeader: true,
      autoPageSlideStartY: 1.6,
    },
  );
}

function agendaSlide(pptx: PptxGenJS, parts: string[], current: number) {
  const slide = pptx.addSlide();
  photo(slide, "agenda.jpg", PHOTOS.agenda, { x: 7.82, y: 0, w: 5.513, h: H });
  logo(slide, { x: 0.6, y: 0.42, w: 1.1, h: 0.42 });
  line(slide, 1.76, 0.82, 5.4);
  text(slide, "Agenda", { x: 1.33, y: 1.3, w: 6, h: 0.5 }, { size: 20, color: GOLD });
  stack(parts, { x: 1.33, y: 2.6, w: 6.49, h: 4.5 }, 0.14, 0.645).forEach(({ item, box }, i) => {
    if (i === current) rect(slide, box, "F2F2F2");
    rect(slide, { ...box, w: 0.584 }, "A9B0A8");
    text(slide, two(i + 1), { ...box, w: 0.584 }, { size: 14, color: "FFFFFF", align: "center", valign: "middle" });
    text(slide, item, { ...box, x: box.x + 0.78, w: 5.5 }, { size: 16, bold: i === current, valign: "middle" });
  });
}

/** What each page is for: a column per page. */
function pagesSlides(pptx: PptxGenJS, guide: Guide) {
  const pages = guide.pages
    .map((page, i) => ({
      title: `Page ${i + 1}: ${page.name}`,
      text: [page.description, page.rules].filter(Boolean).join("\n\n"),
    }))
    .filter((page) => page.text);
  for (const group of chunks(pages, 3)) {
    const slide = pptx.addSlide();
    header(slide, "Overview of the report", true);
    const w = 3.8;
    const gap = 0.35;
    const left = (W - group.length * w - (group.length - 1) * gap) / 2;
    const size = Math.min(...group.map((page) => fitSize(paragraphs(page.text), w - 0.5, 4.6, 14, 8).size));
    group.forEach((page, i) => {
      const x = left + i * (w + gap);
      rect(slide, { x, y: 1.4, w, h: 5.6 }, BEIGE);
      text(
        slide,
        page.title,
        { x: x + 0.15, y: 1.5, w: w - 0.3, h: 0.6 },
        { size: 14, bold: true, align: "center", valign: "middle" },
      );
      text(slide, paragraphs(page.text), { x: x + 0.25, y: 2.25, w: w - 0.5, h: 4.6 }, { size, min: size });
    });
  }
}

/** Numbered key points: what to beware of, questions and answers. */
function pointsSlides(pptx: PptxGenJS, title: string, banner: string, markdown: string) {
  const { heading, blocks } = splitBlocks(pictureOf(markdown).text);
  chunks(blocks, 5).forEach((group, g) => {
    const slide = pptx.addSlide();
    header(slide, title);
    rect(slide, { x: 2.3, y: 1.35, w: 9.6, h: 0.5 }, "F2F2F2");
    text(
      slide,
      heading ?? banner,
      { x: 2.4, y: 1.35, w: 9.4, h: 0.5 },
      { size: 15, bold: true, color: "1C4358", align: "center", valign: "middle" },
    );
    stack(group, { x: 1.6, y: 2.05, w: 10.3, h: 5 }, 0.1).forEach(({ item, box }, i) => {
      rect(slide, { ...box, w: 0.04 }, DARK_GOLD);
      text(
        slide,
        two(g * 5 + i + 1),
        { ...box, x: 1.7, w: 0.72 },
        { size: 24, color: DARK_GOLD, align: "center", valign: "middle" },
      );
      text(slide, blockText(item), { ...box, x: 2.63, w: 9.27 }, { size: 12, valign: "middle" });
    });
  });
}

function kpiSlides(pptx: PptxGenJS, guide: Guide) {
  for (const group of chunks(splitBlocks(guide.report.kpis).blocks, 4)) {
    const slide = pptx.addSlide();
    header(slide, "Available KPIs", true);
    stack(group, { x: 2.3, y: 1.4, w: 8.8, h: 5.5 }, 0.2, 1.7).forEach(({ item, box }) => {
      rect(slide, box, "F2E6D6");
      text(
        slide,
        blockText(item),
        { x: box.x + 0.26, y: box.y + 0.08, w: box.w - 0.52, h: box.h - 0.16 },
        { size: 12, valign: "middle" },
      );
    });
  }
}

/** The panel on the left: a gold subtitle, then the numbered explanations. Returns false when the text is too long. */
function legend(
  slide: Slide,
  subtitle: string,
  before: string,
  items: { text: Paragraph[]; color: string }[],
  after = "",
) {
  rect(slide, PANEL, "FFFFFF", { color: "D0D0D0", width: 1 });
  const inside = { x: 0.4, w: 3.2 };
  text(
    slide,
    subtitle,
    { ...inside, y: 1.38, h: 0.42 },
    { size: 11, min: 8, color: GOLD, bold: true, valign: "middle" },
  );
  const rows = [
    ...(before.trim() ? [{ text: paragraphs(before), color: undefined }] : []),
    ...items,
    ...(after.trim() ? [{ text: paragraphs(after), color: undefined }] : []),
  ];
  const [top, bottom] = [1.92, PANEL.y + PANEL.h - 0.12];
  const DOT = 0.3;
  const place = (row: (typeof rows)[number]) =>
    row.color ? { x: inside.x + DOT + 0.12, w: inside.w - DOT - 0.12 } : inside;
  const heights = (size: number) =>
    rows.map((row) => Math.max(row.color ? DOT : 0, heightOf(row.text, size, place(row).w)));
  const total = (list: number[]) => list.reduce((sum, h) => sum + h, 0);
  const MIN_GAP = 0.1;
  const room = bottom - top;
  let size = 11;
  while (size > 6.5 && total(heights(size)) + MIN_GAP * (rows.length - 1) > room) size -= 0.25;
  const list = heights(size);
  const free = room - total(list);
  const gap = Math.max(0.02, Math.min(0.32, free / Math.max(1, rows.length - 1)));
  let y = top;
  let number = 0;
  rows.forEach((row, i) => {
    const h = list[i] ?? 0;
    if (row.color) {
      number++;
      dot(slide, number, row.color, { x: inside.x, y, w: DOT, h: DOT });
    }
    text(slide, row.text, { ...place(row), y: y + (row.color ? 0.04 : 0), h }, { size, min: size });
    y += h + gap;
  });
  return size >= 8;
}

const dot = (slide: Slide, number: number, color: string, box: Box) =>
  slide.addText(String(number).padStart(2, "0"), {
    shape: "ellipse",
    ...box,
    fill: { color },
    line: { color: "FFFFFF", width: 1 },
    fontFace: FONT,
    fontSize: 9,
    bold: true,
    color: "FFFFFF",
    align: "center",
    valign: "middle",
    margin: 0,
    wrap: false,
  });

async function filterSlide(pptx: PptxGenJS, guide: Guide, numberColor: (color: string) => string, warnings: string[]) {
  const markdown = withoutPictures(guide.report.filterPane);
  if (!markdown) return;
  const { pictures, missing } = await filterPictures(guide);
  for (const name of missing) warnings.push(`The picture of the filters pane was not found: images/${name}`);
  if (!pictures.length)
    return pointsSlides(pptx, "Report filters", `${guide.report.name} – All pages`, withoutComments(markdown));
  const { heading, blocks } = splitBlocks(markdown);
  const slide = pptx.addSlide();
  header(slide, "Report filters", true);
  const items = blocks.map((block) => {
    const zones = zonesOf(block.body);
    return { block, zones, color: TYPE_COLORS[zones[0]?.type ?? "default"].slice(1) };
  });
  legend(
    slide,
    heading ?? `${guide.report.name} – All pages`,
    "",
    items.map(({ block, color }) => ({
      text: blockText({ ...block, body: withoutComments(block.body) }),
      color: numberColor(color),
    })),
  );
  // The pictures side by side, at one height, as large as the place allows.
  const gap = 0.3;
  const sizes = pictures.map(({ data }) => pngSize(data));
  const wide = sizes.reduce((sum, size) => sum + size.w / size.h, 0);
  const h = Math.min(VIEW.h, (VIEW.w - gap * (sizes.length - 1)) / wide);
  let x = VIEW.x + (VIEW.w - wide * h - gap * (sizes.length - 1)) / 2;
  const boxes = sizes.map((size): Box => {
    const box = { x, y: VIEW.y, w: (h * size.w) / size.h, h };
    x += box.w + gap;
    return box;
  });
  pictures.forEach(({ data }, i) => {
    slide.addImage({ data: dataUrl(data), ...(boxes[i] as Box) });
  });
  items.forEach(({ zones, color }, i) => {
    for (const zone of zones) {
      const box = boxes[zone.picture - 1];
      if (!box) continue;
      const frame = { x: box.x + zone.x * box.w, y: box.y + zone.y * box.h, w: zone.w * box.w, h: zone.h * box.h };
      rect(slide, frame, undefined, { color, width: 2 });
      dot(slide, i + 1, numberColor(color), { x: frame.x - 0.14, y: frame.y - 0.14, w: 0.28, h: 0.28 });
    }
  });
}

/** The pictures of the filters pane: the report's own, else the default ones, of the workbook or of `images/`. */
export async function filterPictures(guide: Guide) {
  const own = picturesOf(guide.report.filterPane);
  const files = own.length ? [] : await readdir(IMAGES).catch(() => []);
  const names = own.length
    ? own
    : [...new Set([...Object.keys(guide.images), ...files])]
        .filter(isFilterPicture)
        .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const pictures: { name: string; data: Uint8Array }[] = [];
  const missing: string[] = [];
  for (const name of names) {
    const data = await localPicture(guide, name);
    if (data) pictures.push({ name, data });
    else missing.push(name);
  }
  return { pictures, missing };
}

/** The largest place of a picture in a box, in its middle. */
function inside(box: Box, size: { w: number; h: number }): Box {
  const k = Math.min(box.w / size.w, box.h / size.h);
  return { x: box.x + (box.w - size.w * k) / 2, y: box.y + (box.h - size.h * k) / 2, w: size.w * k, h: size.h * k };
}

const IMAGES = join(import.meta.dir, "..", "images");

/** A picture by its name: of the workbook, else of the `images/` folder, kept on this computer only. */
export async function localPicture(guide: Guide, name: string): Promise<Uint8Array | undefined> {
  if (!/^[\w.-]+\.png$/i.test(name)) return undefined;
  const kept = guide.images[name];
  const file = Bun.file(join(IMAGES, name));
  const data = kept
    ? new Uint8Array(Buffer.from(kept.slice(kept.indexOf(",") + 1), "base64"))
    : (await file.exists())
      ? await file.bytes()
      : undefined;
  // Only a real PNG: its size is read in its first bytes.
  return data && data.length > 24 && data[0] === 0x89 && data[1] === 0x50 ? data : undefined;
}

const dataUrl = (png: Uint8Array) => `data:image/png;base64,${Buffer.from(png).toString("base64")}`;

/** A visual shown live: one with data, entirely in the section. Slicers stay pictures: a live one would act on nothing. */
const isLive = (visual: ShotVisual, zone: Box) =>
  !visual.hidden &&
  !DECOR_TYPES.has(visual.type) &&
  !SLICER_TYPES.has(visual.type) &&
  visual.x >= zone.x - 2 &&
  visual.y >= zone.y - 2 &&
  visual.x + visual.w <= zone.x + zone.w + 2 &&
  visual.y + visual.h <= zone.y + zone.h + 2;

const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Frames that touch are drawn a little apart, so that each keeps its four sides. */
export function apart(frames: Box[], gap = 0.05): Box[] {
  const out = frames.map((frame) => ({ ...frame }));
  const push = (a: Box, b: Box, at: "x" | "y", size: "w" | "h") => {
    const between = b[at] - (a[at] + a[size]);
    // Really over one another (a slicer on a table): left as they are.
    if (between >= gap || between < -0.12) return;
    const half = (gap - between) / 2;
    a[size] -= half;
    b[at] += half;
    b[size] -= half;
  };
  for (const a of out)
    for (const b of out) {
      if (a === b) continue;
      const shared = (at: "x" | "y", size: "w" | "h") =>
        Math.min(a[at] + a[size], b[at] + b[size]) - Math.max(a[at], b[at]);
      if (a.x < b.x && a.x + a.w < b.x + b.w && shared("y", "h") > 0.12) push(a, b, "x", "w");
      if (a.y < b.y && a.y + a.h < b.y + b.h && shared("x", "w") > 0.12) push(a, b, "y", "h");
    }
  return out;
}

async function sectionSlide(
  pptx: PptxGenJS,
  { page, section, view }: BuiltSection,
  title: string,
  live: { reports: Map<string, LiveReport>; addins: LiveSettings[] } | undefined,
  numberColor: (color: string) => string,
  warnings: string[],
) {
  const slide = pptx.addSlide();
  header(slide, title);
  const items = section.visuals.map((visual) => ({
    text: [{ runs: boldRuns(visual.name) }, ...paragraphs(visual.text)],
    color: numberColor(TYPE_COLORS[visual.type].slice(1)),
  }));
  const readable = legend(
    slide,
    `${page.name.toUpperCase()} – ${section.name}`,
    section.description,
    items,
    section.rules,
  );
  if (!readable)
    warnings.push(`${page.name} › ${section.name}: the text is long, it is written very small on its slide.`);
  if (!view) return;
  const { shot, zone, frames, link } = view;
  const k = scaleOf(zone) / 96;
  const box: Box = { x: VIEW.x + (VIEW.w - zone.w * k) / 2, y: VIEW.y, w: zone.w * k, h: zone.h * k };
  const place = (b: Box): Box => ({
    x: box.x + (b.x - zone.x) * k,
    y: box.y + (b.y - zone.y) * k,
    w: b.w * k,
    h: b.h * k,
  });
  const report = live?.reports.get(link.report);
  const alive = report ? shot.visuals.filter((visual) => isLive(visual, zone)) : [];
  // A slicer drawn over a live visual would disappear under it: its picture is put back on top.
  const over = shot.visuals.filter(
    (visual) =>
      !visual.hidden && SLICER_TYPES.has(visual.type) && meets(visual, zone) && alive.some((v) => meets(v, visual)),
  );
  const [whole, ...parts] = await cutOut(shot, [zone, ...alive, ...over]);
  if (whole)
    slide.addImage({
      data: dataUrl(whole.data),
      ...box,
      hyperlink: { url: linkUrl(link) },
      altText: `${page.name} – ${section.name}`,
    });
  if (live && report)
    alive.forEach((visual, i) => {
      const picture = parts[i];
      if (!picture) return;
      slide.addImage({ data: dataUrl(picture.data), ...place(visual), objectName: liveName(live.addins.length) });
      live.addins.push(liveVisual(report, shot, visual, page));
    });
  over.forEach((visual, i) => {
    const picture = parts[alive.length + i];
    if (picture) slide.addImage({ data: dataUrl(picture.data), ...place(visual) });
  });
  const placed = apart(
    frames.map((f) => ({ x: box.x + f.x * box.w, y: box.y + f.y * box.h, w: f.w * box.w, h: f.h * box.h })),
  );
  // Small frames (a row of slicers) get small numbers.
  frames.forEach((frame, i) => {
    const b = placed[i] as Box;
    slide.addShape("rect", {
      ...b,
      fill: { type: "none" },
      line: { color: TYPE_COLORS[frame.type].slice(1), width: 2 },
      objectName: `Frame ${frame.number}`,
    });
  });
  frames.forEach((frame, i) => {
    const b = placed[i] as Box;
    const d = Math.min(0.28, Math.max(0.2, b.h * 0.6));
    dot(slide, frame.number, numberColor(TYPE_COLORS[frame.type].slice(1)), {
      x: b.x - d / 2,
      y: b.y - d / 2,
      w: d,
      h: d,
    });
  });
}

/** A section that only holds slicers. */
const onlySlicers = ({ section, view }: BuiltSection) =>
  section.visuals.length > 0 &&
  section.visuals.every(({ url }) => {
    const id = parseLink(url)?.visual;
    return SLICER_TYPES.has(view?.shot.visuals.find((visual) => visual.id === id)?.type ?? "");
  });

const endSlide = (pptx: PptxGenJS) => {
  const slide = pptx.addSlide();
  photo(slide, "end.jpg", PHOTOS.end, { x: 0, y: 0, w: W, h: H });
  text(
    slide,
    "Thank you",
    { x: 0.8, y: 3, w: 11.7, h: 1.4 },
    { size: 40, color: "FFFFFF", align: "center", valign: "middle" },
  );
};

/* ------------------------------ The file ------------------------------ */

/** The guide as a .pptx. `live`: what the add-ins need, by report id; absent, every view is a picture. */
export async function guidePptx(
  guide: Guide,
  built: BuiltSection[],
  live?: Map<string, LiveReport>,
  options: PptxOptions = PPTX_DEFAULTS,
) {
  const has = (slide: PptxSlide) => !options.without.includes(slide);
  const numberColor = (color: string) => (options.numbers === "gold" ? "A57C37" : color);
  const sections = has("filterSections") ? built : built.filter((section) => !onlySlicers(section));
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "GUIDE", width: W, height: H });
  pptx.layout = "GUIDE";
  pptx.title = `${guide.report.name} – User Guide`;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  const warnings: string[] = [];
  const addins: LiveSettings[] = [];

  coverSlide(pptx, guide);
  if (has("resources")) linksSlides(pptx, guide);
  if (has("contacts")) contactSlides(pptx, guide);
  if (has("versions")) versionsSlide(pptx, guide);
  const parts = ["Overview of the report", ...guide.pages.map((page, i) => `Page ${i + 1} : ${page.name}`)];
  if (has("agenda")) agendaSlide(pptx, parts, 0);
  if (has("pages")) pagesSlides(pptx, guide);
  const { collection, report } = guide;
  if (collection && has("rules"))
    pointsSlides(
      pptx,
      `${collection.name}: beware`,
      `Key points to consider with ${collection.name}`,
      collection.rules,
    );
  if (has("rules"))
    pointsSlides(pptx, `${report.name}: beware`, `Key points to consider when using ${report.name}`, report.rules);
  if (has("kpis")) kpiSlides(pptx, guide);
  if (has("filterPane")) await filterSlide(pptx, guide, numberColor, warnings);
  for (const [p, page] of guide.pages.entries()) {
    const mine = sections.filter((section) => section.page === page);
    if (!mine.length) continue;
    if (has("agenda")) agendaSlide(pptx, parts, p + 1);
    for (const [i, section] of mine.entries()) {
      const title = mine.length > 1 ? `${page.name} (${i + 1}/${mine.length})` : page.name;
      await sectionSlide(pptx, section, title, live && { reports: live, addins }, numberColor, warnings);
    }
  }
  if (collection && has("faq")) pointsSlides(pptx, "Questions and answers", "What readers often ask", collection.faq);
  if (has("end")) endSlide(pptx);

  const zip = await JSZip.loadAsync((await pptx.write({ outputType: "nodebuffer" })) as Buffer);
  await oneParagraphEach(zip);
  await withLive(zip, addins);
  return {
    file: await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }),
    warnings,
    live: addins.length,
  };
}

/**
 * pptxgenjs writes the settings of a paragraph again before each of its runs: a line with a bold word would lose its
 * bullet, and the file would not be valid. Only the first ones are kept.
 */
async function oneParagraphEach(zip: JSZip) {
  for (const path of Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))) {
    const xml = (await zip.file(path)?.async("string")) ?? "";
    zip.file(path, xml.replace(/(<\/a:r>)\s*<a:pPr(?:[^>]*\/>|[^>]*>[\s\S]*?<\/a:pPr>)/g, "$1"));
  }
}
