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
  comparisonsOf,
  DECOR_TYPES,
  type Guide,
  type GuidePage,
  type GuideSection,
  isFilterPicture,
  LATER,
  linkCards,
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
import { parseLink } from "@shared/links";
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import type { ShotVisual } from "./capture";
import { type LiveAddin, type LiveReport, liveName, liveVisual, withLive } from "./live";
import { type Person, peopleOf } from "./people";
import { cutOut, type SectionView } from "./sections";
import {
  fitSize,
  heightOf,
  PARAGRAPH_GAP,
  type Paragraph,
  paragraphs,
  pictureOf,
  type Run,
  tableOf,
  widthOf,
} from "./text";

type Slide = PptxGenJS.Slide;

const W = 13.333;
const H = 7.5;
const FONT = "Futura Bk BT";
const GOLD = "B39251";
const BROWN = "A57C37";
const BEIGE = "F2E6D3";
const GREY = "F2F2F2";
/** A new one each time: pptxgenjs rewrites the values it is given. */
const shadow = (): PptxGenJS.ShadowProps => ({
  type: "outer",
  color: "000000",
  opacity: 0.3,
  blur: 5,
  offset: 2,
  angle: 45,
});
/** Sizes of the pictures of assets/template, in pixels. */
const PHOTOS = {
  cover: { w: 550, h: 655 },
  agenda: { w: 1600, h: 1058 },
  logo: { w: 1274, h: 472 },
};
const ASSETS = join(import.meta.dir, "..", "assets", "template");

/** The panel of the legend and the place of the view, on every section's slide. */
const PANEL: Box = { x: 0.25, y: 1, w: 3.95, h: 6.25 };
export const VIEW: Box = { x: 4.45, y: 1.25, w: 8.6, h: 5.8 };
/** The same on a slide with live visuals, which need more room: the add-in keeps some for its own interface. */
const LIVE_PANEL: Box = { ...PANEL, w: 3.3 };
const LIVE_VIEW: Box = { x: 3.8, y: 1.25, w: 9.28, h: 5.95 };
/** What the add-in shows beside a visual (its folded filters) and under it, in inches. */
const ADDIN = { w: 0.42, h: 0.36 };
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
  /** Height of a line, 1 being the font's own. */
  leading?: number;
}

/* ------------------------------ Elements ------------------------------ */

const runsOf = (texts: Paragraph[], style: TextStyle, size: number): PptxGenJS.TextProps[] =>
  texts.flatMap(({ runs, bullet }, p) =>
    runs.map((run, i) => ({
      text: run.text,
      options: {
        bold: style.bold || run.bold,
        italic: style.italic || run.italic,
        ...(run.url ? { hyperlink: { url: run.url }, color: BROWN } : {}),
        ...(i === 0 && bullet !== undefined
          ? { bullet: { characterCode: "2022", indent: size }, indentLevel: bullet }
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
  const { size, fits } = fitSize(texts, box.w, box.h, style.size, style.min ?? style.size * 0.55, style.leading);
  slide.addText(runsOf(texts, style, size), {
    ...box,
    fontFace: FONT,
    fontSize: size,
    color: style.color ?? "000000",
    align: style.align ?? "left",
    valign: style.valign ?? "top",
    margin: 0,
    ...(style.leading && { lineSpacingMultiple: style.leading }),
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

/** The generic drawings of the slides: Lucide's (ISC licence), as pictures. */
const icon = (slide: Slide, name: string, x: number, y: number, size: number) =>
  slide.addImage({ path: join(ASSETS, "icons", `${name}.png`), x, y, w: size, h: size });

const pngSize = (data: Uint8Array) => {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return { w: view.getUint32(16), h: view.getUint32(20) };
};

/** The header of every slide but the cover, the agendas and the end. */
function header(slide: Slide, title: string) {
  logo(slide, { x: 0.36, y: 0.43, w: 0.88, h: 0.4 });
  text(slide, title, { x: 3, y: 0.28, w: 10.03, h: 0.5 }, { size: 18, bold: true, align: "right", valign: "middle" });
  line(slide, 1.77, 0.82, 11.26);
  slide.slideNumber = {
    x: 12.43,
    y: 7.13,
    w: 0.6,
    h: 0.25,
    fontFace: FONT,
    fontSize: 9,
    color: "7F7F7F",
    align: "right",
  };
}

const chunks = <T>(items: T[], size: number): T[][] =>
  items.length ? [items.slice(0, size), ...chunks(items.slice(size), size)] : [];
/** Rows as even as possible: seven are four and three, never one alone. */
const evenly = <T>(items: T[], most: number) => chunks(items, Math.ceil(items.length / Math.ceil(items.length / most)));
const blockText = ({ title, body }: Block): Paragraph[] => [
  ...(title ? [{ runs: boldRuns(title) }] : []),
  ...paragraphs(body),
];
const plain = (title: string) =>
  boldRuns(title)
    .map((run) => run.text)
    .join("");
const boldRuns = (title: string): Run[] =>
  (paragraphs(title)[0]?.runs ?? [{ text: title }]).map((run) => ({ ...run, bold: true }));

/* ------------------------------ Slides ------------------------------ */

function coverSlide(pptx: PptxGenJS, guide: Guide) {
  const slide = pptx.addSlide();
  photo(slide, "cover.jpg", PHOTOS.cover, { x: 0, y: 0, w: 6.3, h: H });
  logo(slide, { x: 6.62, y: 4.72, w: 1.9, h: 0.72 });
  line(slide, 6.67, 5.65, 6.13);
  const box = { x: 6.67, w: 6.13 };
  const right = { align: "right", valign: "middle" } as const;
  text(slide, `${guide.report.name} - User Guide`, { ...box, y: 5.86, h: 0.42 }, { size: 20, bold: true, ...right });
  if (guide.collection)
    text(slide, guide.collection.name, { ...box, y: 6.28, h: 0.32 }, { size: 16, italic: true, ...right });
  text(slide, guide.date, { ...box, y: guide.collection ? 6.6 : 6.28, h: 0.26 }, { size: 12, ...right });
}

/** The links to every report of the collection: the same slide in each of their guides. */
function linksSlides(pptx: PptxGenJS, { collection }: Guide) {
  if (!collection) return;
  const cards = linkCards(collection).map((card) => ({ ...card, text: paragraphs(card.body) }));
  if (!cards.length) return;
  const centered = { align: "center", valign: "middle" } as const;
  for (const group of evenly(cards, 8)) {
    const slide = pptx.addSlide();
    header(slide, `${collection.name} reports`);
    const rows = evenly(group, 4);
    // With two rows of cards, the band starts higher.
    const band = rows.length > 1 ? 2.35 : 3.5;
    const box = { x: 2.2, w: 8.93 };
    text(
      slide,
      `Links to the ${collection.name} reports`,
      { ...box, y: band - 1.36, h: 0.45 },
      { size: 16, ...centered },
    );
    text(
      slide,
      "Click a report to open it in Power BI",
      { ...box, y: band - 0.9, h: 0.4 },
      { size: 16, italic: true, ...centered },
    );
    line(slide, 3.11, band - 0.36, 7.12, 1.5);
    rect(slide, { x: 0, y: band, w: W, h: H - band }, "F7F1E5");
    icon(slide, "guide", 0.38, band - 1.32, 1.3);
    const [w, h] = [2.55, 2.25];
    const gap = rows.some((row) => row.length > 3) ? 0.5 : 1.1;
    const space = (H - band - rows.length * h) / (rows.length + 1);
    // One size for the texts of the slide.
    const inner = { w: w - 0.24, h: 1.1 };
    const size = Math.min(...group.map((card) => fitSize(card.text, inner.w, inner.h, 11, 8).size));
    rows.forEach((row, r) => {
      const y = band + space + r * (h + space);
      const left = (W - row.length * w - (row.length - 1) * gap) / 2;
      row.forEach((card, i) => {
        const x = left + i * (w + gap);
        rect(slide, { x, y, w, h: 0.5 }, "E4CDAA");
        rect(slide, { x, y, w, h }, undefined, { color: BROWN, width: 1.5 });
        text(slide, card.title, { x: x + 0.08, y, w: w - 0.16, h: 0.5 }, { size: 11, ...centered });
        text(slide, card.text, { x: x + 0.12, y: y + 0.6, ...inner }, { size, min: size, italic: true });
        if (!card.url) return;
        icon(slide, "open", x - 0.4, y + 0.95, 0.34);
        const options = { hyperlink: { url: card.url }, underline: { style: "sng" as const } };
        slide.addText([{ text: parseLink(card.url) ? "Open the report" : "Click here", options }], {
          x,
          y: y + 1.78,
          w,
          h: 0.38,
          fontFace: FONT,
          fontSize: 14,
          color: BROWN,
          margin: 0,
          ...centered,
        });
      });
    });
  }
}

/** What a card of the contacts slide is about, for its drawing. */
const contactIcon = (title: string) =>
  /access|accès/i.test(title) ? "access" : /incident|problem|bug|issue|error/i.test(title) ? "incident" : "question";

async function contactSlides(pptx: PptxGenJS, guide: Guide) {
  if (!guide.collection) return;
  const { contacts, access, support } = guide.collection;
  const cards = [
    ...splitBlocks(access).blocks.map((b) => ({ ...b, title: b.title || "Get access" })),
    ...splitBlocks(support).blocks,
  ];
  if (!contacts.trim() && !cards.length) return;
  const { heading, blocks } = splitBlocks(contacts);
  const teams = blocks.map(({ title, body }) => ({
    title: title || heading || "Contacts",
    body,
    people: peopleOf(body),
  }));
  // Someone alone, the head of everyone, comes last and with their picture.
  const alone = teams.filter(({ people }) => people?.length === 1);
  const many = teams.filter((team) => !alone.includes(team));
  const groups = evenly(cards, 4);
  for (const group of groups.length ? groups : [[]]) {
    const slide = pptx.addSlide();
    header(slide, "Your key contact");
    const column = { x: 0.53, w: 3.86 };
    const title = { size: 14, bold: true, align: "center", valign: "middle" } as const;
    const ALONE = 1.55;
    const bottom = 6.75 - alone.length * ALONE;
    stack(many, { ...column, y: 1.3, h: bottom - 1.3 }, 0.12).forEach(
      ({ item: { title: name, body, people }, box }) => {
        text(slide, name, { ...column, y: box.y, h: 0.4 }, title);
        const frame = { ...column, y: box.y + 0.45, h: box.h - 0.45 };
        rect(slide, frame, "FFFFFF", { color: "D9D9D9", width: 1 });
        const inner = { x: frame.x + 0.1, y: frame.y + 0.08, w: frame.w - 0.2, h: frame.h - 0.16 };
        if (!people) {
          text(slide, paragraphs(withoutPictures(body)), inner, { size: 13 });
          return;
        }
        const rows = Math.ceil(people.length / 2);
        const [w, h] = [inner.w / 2, inner.h / rows];
        people.forEach((person, i) => {
          const place = { x: inner.x + (i % 2) * w, y: inner.y + Math.floor(i / 2) * h, w, h };
          personText(slide, person, place, 13);
        });
      },
    );
    for (const [i, { title: name, people }] of alone.entries()) {
      const [person] = people ?? [];
      if (!person) continue;
      const y = bottom + 0.1 + i * ALONE;
      const photoData = person.photo && (await localPicture(guide, person.photo));
      text(slide, name, { ...column, y, h: 0.34 }, title);
      if (photoData)
        slide.addImage({
          data: dataUrl(photoData),
          x: column.x + column.w / 2 - 0.31,
          y: y + 0.38,
          w: 0.62,
          h: 0.62,
          rounding: true,
        });
      personText(slide, person, { ...column, y: y + (photoData ? 1.02 : 0.36), h: 0.46 }, 12);
    }
    rect(slide, { x: 4.62, y: 1.36, w: 8.26, h: 5.36 }, "FFFFFF", { color: "DCC79F", width: 1, dashType: "dash" });
    text(slide, "Who to contact?", { x: 4.78, y: 1.42, w: 7.8, h: 0.4 }, { size: 16, bold: true, valign: "middle" });
    stack(group, { x: 4.84, y: 1.92, w: 7.82, h: 4.62 }, 0.24, 1.38).forEach(({ item, box }) => {
      slide.addShape("roundRect", {
        ...box,
        fill: { color: "F2E9DA" },
        line: { type: "none" },
        rectRadius: 0.16,
        shadow: shadow(),
      });
      icon(slide, contactIcon(item.title), box.x + 0.2, box.y + 0.09, 0.36);
      text(
        slide,
        item.title,
        { x: box.x + 0.68, y: box.y + 0.08, w: box.w - 0.85, h: 0.38 },
        { size: 14, bold: true, valign: "middle" },
      );
      text(
        slide,
        paragraphs(item.body).map(({ runs }) => ({ runs })),
        { x: box.x + 0.2, y: box.y + 0.52, w: box.w - 0.4, h: box.h - 0.6 },
        { size: 12, leading: 1.2 },
      );
    });
  }
}

const personText = (slide: Slide, { name, role }: Person, box: Box, size: number) =>
  text(
    slide,
    [
      { runs: [{ text: name, bold: true }] },
      ...role.map(({ runs }) => ({ runs: runs.map((run) => ({ ...run, italic: true })) })),
    ],
    box,
    { size, align: "center", valign: "middle" },
  );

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
  const w = 11.73;
  const columns = table[0]?.length ?? 1;
  const widths = columns === 3 ? [1.2, 2.2, 8.33] : Array.from({ length: columns }, () => w / columns);
  slide.addTable(
    table.map((row, r) =>
      row.map((runs, c) => ({
        text: runs.map((run) => run.text).join(""),
        options: {
          bold: r === 0 || c === 0,
          color: r === 0 ? "FFFFFF" : "000000",
          fill: { color: r === 0 ? BROWN : r % 2 ? "E1D7D0" : "F0ECE8" },
        },
      })),
    ),
    {
      x: 0.8,
      y: 1.72,
      w,
      colW: widths,
      fontFace: FONT,
      fontSize: 12,
      border: { type: "solid", pt: 1, color: "FFFFFF" },
      margin: 0.08,
      autoPage: true,
      autoPageRepeatHeader: true,
      autoPageSlideStartY: 1.3,
    },
  );
}

/** The colors of the comparison rules: what exists, what is to come. */
const NOW = { text: "00803B", fill: "E3F3E8" };
const SOON = { text: "B45309", fill: "FCEBD3" };

/** What growth is compared with, KPI by KPI: a table as large as the slide, the remarks in cards under it. */
function comparisonSlides(pptx: PptxGenJS, markdown: string) {
  const { table: source, notes } = comparisonsOf(markdown);
  const [head, ...rows] = tableOf(source) ?? [];
  if (!head) return;
  const [x, top, bottom, w, pad] = [0.5, 1.05, 7.05, 12.33, 0.06];
  const share = head.length === 5 ? [2, 2.75, 3.58, 2, 2] : head.map(() => w / head.length);
  const cards = splitBlocks(notes).blocks.map(blockText);
  const cardW = (w - 0.2 * (cards.length - 1)) / Math.max(1, cards.length);
  const cardH = cards.length
    ? Math.min(1.5, Math.max(...cards.map((card) => heightOf(card, 10, cardW - 0.3))) + 0.24)
    : 0;
  const cellOf = (runs: Run[]): Paragraph[] => (runs.some((run) => run.text.trim()) ? [{ runs }] : []);
  // A row whose first cell is empty continues the family above it: a family is never cut between two slides.
  const families = rows.reduce<Run[][][][]>((all, row) => {
    const last = all.at(-1);
    if (last && !cellOf(row[0] ?? []).length) last.push(row);
    else all.push([row]);
    return all;
  }, []);
  const rowH = (row: Run[][], size: number, from = 0) =>
    Math.max(
      (size * 1.2) / 72,
      ...row.slice(from).map((cell, c) => heightOf(cellOf(cell), size, (share[c + from] ?? 1) - 2 * pad - 0.08)),
    ) +
    2 * pad;
  const familyH = (family: Run[][][], size: number) =>
    Math.max(
      family.reduce((sum, row) => sum + rowH(row, size, 1), 0),
      heightOf(cellOf(family[0]?.[0] ?? []), size, (share[0] ?? 1) - 2 * pad - 0.1) + 2 * pad,
    );
  const total = (list: Run[][][][], size: number) =>
    rowH(head, size) + list.reduce((sum, family) => sum + familyH(family, size), 0);

  const room = bottom - top - (cardH ? cardH + 0.18 : 0);
  let size = 13;
  while (size > 8.5 && total(families, size) > room) size -= 0.25;
  const slides: Run[][][][][] = [[]];
  for (const family of families) {
    const last = slides.at(-1) ?? [];
    if (last.length && total([...last, family], size) > room) slides.push([family]);
    else last.push(family);
  }

  slides.forEach((group, s) => {
    const slide = pptx.addSlide();
    header(slide, `Comparison rules${slides.length > 1 ? ` (${s + 1}/${slides.length})` : ""}`);
    // The rows share the height that is left, so the table fills its slide.
    const count = group.reduce((sum, family) => sum + family.length, 1);
    const spare = Math.max(0, Math.min(0.12, (room - total(group, size)) / count));
    const drawn: PptxGenJS.TableRow[] = [
      head.map((cell, c) => ({
        text: runText(cell),
        options: { bold: true, color: "FFFFFF", fill: { color: BROWN }, align: c > 2 ? "center" : "left" },
      })),
    ];
    const heights = [rowH(head, size) + spare];
    group.forEach((family, f) => {
      const tall = familyH(family, size) / family.reduce((sum, row) => sum + rowH(row, size, 1), 0);
      family.forEach((row, r) => {
        const cells = row.slice(1).map((cell, c): PptxGenJS.TableCell => {
          const content = runText(cell);
          const state = /^[✔✓]/.test(content) ? NOW : LATER.test(content) ? SOON : undefined;
          return {
            text: content,
            options: {
              bold: c === 0 || Boolean(state),
              color: state?.text ?? "000000",
              fill: { color: state?.fill ?? (f % 2 ? "FFFFFF" : "FAF6EE") },
              align: c > 1 ? "center" : "left",
            },
          };
        });
        const name: PptxGenJS.TableCell = {
          text: runText(row[0] ?? []),
          options: { bold: true, fill: { color: BEIGE }, rowspan: family.length },
        };
        drawn.push(r ? cells : [name, ...cells]);
        heights.push(rowH(row, size, 1) * tall + spare);
      });
    });
    slide.addTable(drawn, {
      x,
      y: top,
      w,
      colW: share,
      rowH: heights,
      fontFace: FONT,
      fontSize: size,
      valign: "middle",
      margin: [pad, pad + 0.04, pad, pad + 0.04],
      border: { type: "solid", pt: 0.75, color: "D9CBB0" },
    });
    if (s < slides.length - 1) return;
    cards.forEach((card, c) => {
      const box = { x: x + c * (cardW + 0.2), y: bottom - cardH, w: cardW, h: cardH };
      rect(slide, box, GREY);
      rect(slide, { ...box, w: 0.06 }, GOLD);
      text(
        slide,
        card,
        { x: box.x + 0.2, y: box.y + 0.1, w: cardW - 0.3, h: cardH - 0.2 },
        { size: 10, min: 7.5, valign: "middle" },
      );
    });
  });
}

const runText = (runs: Run[]) =>
  runs
    .map((run) => run.text)
    .join("")
    .trim();

function agendaSlide(pptx: PptxGenJS, parts: string[], current: number) {
  const slide = pptx.addSlide();
  const right = 7.82;
  photo(slide, "agenda.jpg", PHOTOS.agenda, { x: right, y: 0, w: W - right, h: H });
  logo(slide, { x: 0.36, y: 0.43, w: 0.88, h: 0.4 });
  line(slide, 1.77, 0.82, 5.4);
  const [step, size] = [Math.min(0.57, 5.6 / parts.length), Math.min(0.4, 4.2 / parts.length)];
  const top = Math.max(1.3, 4.15 - (parts.length * step) / 2);
  slide.addText("Agenda", {
    // Read from bottom to top, along the edge of the slide.
    x: -0.7,
    y: top + (parts.length * step - 0.5) / 2,
    w: 2,
    h: 0.45,
    rotate: 270,
    fontFace: FONT,
    fontSize: 24,
    color: "BFBFBF",
    align: "center",
    valign: "middle",
    margin: 0,
  });
  parts.forEach((part, i) => {
    const box = { x: 1.33, y: top + i * step, w: right - 1.33, h: size };
    if (i === current) rect(slide, box, GREY);
    rect(slide, { ...box, w: size }, "A9B5A9");
    text(slide, String(i + 1), { ...box, w: size }, { size: 14, color: "FFFFFF", align: "center", valign: "middle" });
    text(slide, part, { ...box, x: box.x + size + 0.12, w: 5.7 }, { size: 14, bold: i === current, valign: "middle" });
  });
}

/** What each page is for: a column per page. */
function pagesSlides(pptx: PptxGenJS, guide: Guide) {
  const pages = guide.pages
    .map((page, i) => {
      const about = page.description && `**Objective:** ${page.description}`;
      return {
        title: `PART ${i + 1}: ${page.name}`,
        text: paragraphs([about, page.rules].filter(Boolean).join("\n\n")),
      };
    })
    .filter((page) => page.text.length);
  if (!pages.length) return;
  for (const group of evenly(pages, 4)) {
    const slide = pptx.addSlide();
    header(slide, "Overview of the report");
    const gap = 0.36;
    const w = group.length > 3 ? 2.74 : 3.74;
    const left = (W - group.length * w - (group.length - 1) * gap) / 2;
    const inside = { y: 2, w: w - 0.32, h: 4.85 };
    // One size for the slide, and lines as far apart as it leaves room for.
    const size = Math.min(...group.map((page) => fitSize(page.text, inside.w, inside.h, 12, 8).size));
    const leading = [1.5, 1.3, 1.15].find((leading) =>
      group.every((page) => heightOf(page.text, size, inside.w, leading) <= inside.h),
    );
    group.forEach((page, i) => {
      const x = left + i * (w + gap);
      rect(slide, { x, y: 1.3, w, h: 5.75 }, BEIGE);
      text(
        slide,
        page.title,
        { x: x + 0.1, y: 1.38, w: w - 0.2, h: 0.5 },
        { size: 12, bold: true, align: "center", valign: "middle" },
      );
      text(slide, page.text, { ...inside, x: x + 0.16 }, { size, min: size, leading });
    });
  }
}

/** Numbered key points: what to beware of, questions and answers. */
function pointsSlides(pptx: PptxGenJS, title: string, banner: string, markdown: string) {
  const { heading, blocks } = splitBlocks(pictureOf(markdown).text);
  if (!blocks.length) return;
  const PER_SLIDE = 5;
  chunks(blocks, PER_SLIDE).forEach((group, g) => {
    const slide = pptx.addSlide();
    header(slide, title);
    icon(slide, "beware", 0.86, 0.96, 0.8);
    const column = { x: 2.34, w: 10.06 };
    rect(slide, { ...column, y: 1.1, h: 0.47 }, GREY);
    text(
      slide,
      heading ?? banner,
      { ...column, y: 1.1, h: 0.47 },
      { size: 16, bold: true, color: "1F2A55", align: "center", valign: "middle" },
    );
    const texts = group.map(pointText);
    const [top, bottom, seal, least] = [1.85, 7, 0.52, 0.16];
    const heights = (size: number) => texts.map((point) => Math.max(seal, heightOf(point, size, column.w)));
    const total = (size: number) => heights(size).reduce((sum, h) => sum + h, 0) + least * (texts.length - 1);
    let size = 16;
    while (size > 8 && total(size) > bottom - top) size -= 0.25;
    const list = heights(size);
    const free = bottom - top - list.reduce((sum, h) => sum + h, 0);
    const gap = Math.max(0.04, Math.min(0.5, free / texts.length));
    let y = top + Math.min(0.2, gap / 2);
    texts.forEach((point, i) => {
      const h = list[i] ?? seal;
      slide.addText(String(g * PER_SLIDE + i + 1), {
        shape: "decagon",
        x: 1.46,
        y: y + Math.min(h - seal, 0.12) / 2,
        w: 0.56,
        h: seal,
        fill: { color: BROWN },
        line: { color: "7A5A25", width: 0.75 },
        fontFace: FONT,
        fontSize: 14,
        color: "FFFFFF",
        align: "center",
        valign: "middle",
        margin: 0,
      });
      const short = heightOf(point, size, column.w) < seal;
      text(slide, point, { ...column, y, h }, { size, min: size, valign: short ? "middle" : "top" });
      y += h + gap;
    });
  });
}

/** "**Title**: its text" on one line, unless the text is a list or the title a question. */
function pointText({ title, body }: Block): Paragraph[] {
  const [first, ...rest] = paragraphs(body);
  if (!title || !first || first.bullet !== undefined || title.trim().endsWith("?")) return blockText({ title, body });
  return [{ runs: [...boldRuns(title), { text: ": " }, ...first.runs] }, ...rest];
}

const KPI = { w: 9.6, inner: 8.98, top: 1.2, h: 5.8, label: 0.3, gap: 0.14 };

/** One size and one line height for the blocks of a slide; each takes the height of its text. */
function kpiSizes(group: Block[]) {
  const heights = (size: number, leading: number) =>
    group.map(
      ({ title, body }) => (title ? KPI.label + 0.38 : 0.24) + heightOf(paragraphs(body), size, KPI.inner, leading),
    );
  const free = (size: number, leading: number) =>
    KPI.h - heights(size, leading).reduce((sum, h) => sum + h, 0) - KPI.gap * (group.length - 1);
  let [size, leading] = [group.length > 3 ? 11 : 12, 1.6];
  while (free(size, leading) < 0 && leading > 1.05) leading -= 0.1;
  while (free(size, leading) < 0 && size > 7) size -= 0.25;
  const extra = Math.min(0.3, Math.max(0, free(size, leading)) / group.length);
  return { size, leading, heights: heights(size, leading).map((h) => h + extra) };
}

/** The families of KPIs: blocks in turn beige and grey, each with its name in white on a black label. */
function kpiSlides(pptx: PptxGenJS, guide: Guide) {
  const blocks = splitBlocks(guide.report.kpis).blocks;
  if (!blocks.length) return;
  // Four on a slide when they stay easy to read, else three.
  const four = evenly(blocks, 4);
  const groups = four.every((group) => kpiSizes(group).size >= 10.5) ? four : evenly(blocks, 3);
  for (const group of groups) {
    const slide = pptx.addSlide();
    header(slide, "Available KPIs");
    const { size, leading, heights } = kpiSizes(group);
    const x = (W - KPI.w) / 2;
    let y = KPI.top;
    group.forEach(({ title, body }, i) => {
      const h = heights[i] ?? 0;
      rect(slide, { x, y, w: KPI.w, h }, i % 2 ? GREY : BEIGE);
      if (title)
        slide.addText(plain(title), {
          shape: "rect",
          x: x + 0.36,
          y: y + 0.14,
          w: Math.min(KPI.inner, widthOf(plain(title)) * (13 / 72) * 1.05 + 0.5),
          h: KPI.label,
          fill: { color: "000000" },
          fontFace: FONT,
          fontSize: 13,
          bold: true,
          color: "FFFFFF",
          align: "center",
          valign: "middle",
          margin: 0,
        });
      const top = title ? KPI.label + 0.26 : 0.12;
      text(
        slide,
        paragraphs(body),
        { x: x + 0.36, y: y + top, w: KPI.inner, h: h - top - 0.06 },
        { size, min: size, leading },
      );
      y += h + KPI.gap;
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
  panel = PANEL,
) {
  slide.addShape("rect", {
    ...panel,
    fill: { color: "FFFFFF" },
    line: { color: "E7E7E7", width: 0.75 },
    shadow: shadow(),
  });
  const inside = { x: 0.36, w: panel.w - 0.23 };
  text(
    slide,
    subtitle,
    { ...inside, y: 1.06, h: 0.4 },
    { size: 11.5, min: 8, color: BROWN, bold: true, valign: "middle" },
  );
  const rows = [
    ...(before.trim() ? [{ text: paragraphs(before), color: undefined }] : []),
    ...items,
    ...(after.trim() ? [{ text: paragraphs(after), color: undefined }] : []),
  ];
  const [top, bottom] = [1.52, PANEL.y + PANEL.h - 0.1];
  const DOT = 0.32;
  const place = (row: (typeof rows)[number]) =>
    row.color ? { x: inside.x + DOT + 0.12, w: inside.w - DOT - 0.12 } : inside;
  const heights = (size: number) =>
    rows.map((row) => Math.max(row.color ? DOT : 0, heightOf(row.text, size, place(row).w)));
  const total = (list: number[]) => list.reduce((sum, h) => sum + h, 0);
  const MIN_GAP = 0.1;
  const room = bottom - top;
  let size = 12;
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
  slide.addText(String(number), {
    shape: "ellipse",
    ...box,
    fill: { color },
    line: { type: "none" },
    shadow: shadow(),
    fontFace: FONT,
    fontSize: Math.round(box.h * 40),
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
  header(slide, "Report filters");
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
export async function localPicture(guide: Pick<Guide, "images">, name: string): Promise<Uint8Array | undefined> {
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

/**
 * Where a section with live visuals goes on its slide. A live visual is drawn again by Power BI at the size it is
 * given, its texts at their real size: shrunk like a picture, it would be cut. So the section is spread over the room
 * there is, each side on its own, up to the real size of its smallest visual and what the add-in shows around it.
 */
export function livePlaces(zone: Box, alive: Box[]) {
  const spread = (at: "w" | "h") => {
    const smallest = Math.min(...alive.map((visual) => visual[at]));
    return Math.min(LIVE_VIEW[at] / zone[at], (1 + (ADDIN[at] * 96) / Math.max(1, smallest)) / 96);
  };
  const [kx, ky] = [spread("w"), spread("h")];
  const k = Math.min(kx, ky);
  const left = LIVE_VIEW.x + (LIVE_VIEW.w - zone.w * kx) / 2;
  const at = (b: Box) => ({ x: left + (b.x - zone.x) * kx, y: LIVE_VIEW.y + (b.y - zone.y) * ky });
  return {
    live: (b: Box): Box => ({ ...at(b), w: b.w * kx, h: b.h * ky }),
    /** A picture keeps its proportions: a slicer, or a live visual where the add-in cannot run. */
    picture: (b: Box): Box => ({ ...at(b), w: b.w * k, h: b.h * k }),
  };
}

async function sectionSlide(
  pptx: PptxGenJS,
  { page, section, view }: BuiltSection,
  title: string,
  live: { reports: Map<string, LiveReport>; addins: LiveAddin[] } | undefined,
  numberColor: (color: string) => string,
  warnings: string[],
) {
  const slide = pptx.addSlide();
  header(slide, title);
  const items = section.visuals.map((visual) => ({
    text: [{ runs: boldRuns(visual.name) }, ...paragraphs(visual.text)],
    color: numberColor(TYPE_COLORS[visual.type].slice(1)),
  }));
  const report = view && live?.reports.get(view.link.report);
  const alive = report ? view.shot.visuals.filter((visual) => isLive(visual, view.zone)) : [];
  const readable = legend(
    slide,
    `${page.name.toUpperCase()} – ${section.name}`,
    section.description,
    items,
    section.rules,
    alive.length ? LIVE_PANEL : PANEL,
  );
  if (!readable)
    warnings.push(`${page.name} › ${section.name}: the text is long, it is written very small on its slide.`);
  if (!view) return;
  const { shot, zone, frames } = view;
  let boxes: Box[];
  if (live && report && alive.length) {
    const places = livePlaces(zone, alive);
    // What is not live (slicers, cards of text) is a picture, drawn last: under a live visual it would disappear.
    const still = shot.visuals.filter(
      (visual) => !visual.hidden && !DECOR_TYPES.has(visual.type) && meets(visual, zone) && !alive.includes(visual),
    );
    const pictures = await cutOut(shot, [...alive, ...still]);
    alive.forEach((visual, i) => {
      const picture = pictures[i];
      if (!picture) return;
      slide.addImage({
        data: dataUrl(picture.data),
        ...places.picture(visual),
        objectName: liveName(live.addins.length),
      });
      live.addins.push({ settings: liveVisual(report, shot, visual, page), box: places.live(visual) });
    });
    still.forEach((visual, i) => {
      const picture = pictures[alive.length + i];
      if (picture) slide.addImage({ data: dataUrl(picture.data), ...places.picture(visual) });
    });
    boxes = frames.map((frame) => {
      const id = parseLink(section.visuals[frame.number - 1]?.url)?.visual;
      const box = {
        x: zone.x + frame.x * zone.w,
        y: zone.y + frame.y * zone.h,
        w: frame.w * zone.w,
        h: frame.h * zone.h,
      };
      return alive.some((visual) => visual.id === id) ? places.live(box) : places.picture(box);
    });
  } else {
    const k = scaleOf(zone) / 96;
    const box: Box = { x: VIEW.x + (VIEW.w - zone.w * k) / 2, y: VIEW.y, w: zone.w * k, h: zone.h * k };
    const [whole] = await cutOut(shot, [zone]);
    if (whole)
      slide.addImage({
        data: dataUrl(whole.data),
        ...box,
        hyperlink: { url: view.url },
        altText: `${page.name} – ${section.name}`,
      });
    boxes = frames.map((f) => ({ x: box.x + f.x * box.w, y: box.y + f.y * box.h, w: f.w * box.w, h: f.h * box.h }));
  }
  const placed = apart(boxes);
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

/** A section of filters: named so ("Top page filters – Product"), or one that only holds slicers and their buttons. */
const onlySlicers = ({ section, view }: BuiltSection) => {
  if (/^top (page )?filters\b/i.test(section.name)) return true;
  const types = section.visuals.map(({ url }) => {
    const id = parseLink(url)?.visual;
    return view?.shot.visuals.find((visual) => visual.id === id)?.type ?? "";
  });
  return (
    types.some((type) => SLICER_TYPES.has(type)) &&
    types.every((type) => SLICER_TYPES.has(type) || DECOR_TYPES.has(type))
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
  const numberColor = (color: string) => (options.numbers === "gold" ? BROWN : color);
  const sections = has("filterSections") ? built : built.filter((section) => !onlySlicers(section));
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "GUIDE", width: W, height: H });
  pptx.layout = "GUIDE";
  pptx.title = `${guide.report.name} – User Guide`;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  const warnings: string[] = [];
  const addins: LiveAddin[] = [];

  coverSlide(pptx, guide);
  if (has("resources")) linksSlides(pptx, guide);
  if (has("contacts")) await contactSlides(pptx, guide);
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
  if (collection && has("comparisons")) comparisonSlides(pptx, collection.comparisons);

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
