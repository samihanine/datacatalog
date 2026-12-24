/**
 * What a user guide holds, read from the catalog by the app and drawn by the server as a PowerPoint or a web page.
 * One section is one slide; one visual is one number and one frame.
 */

import type { FieldUse } from "./fields";
import { parseLink } from "./links";

export type VisualType = "important" | "default" | "danger";

/** The colors of the frames: what matters in green, the rest in brown, what can mislead in red. */
export const TYPE_COLORS: Record<VisualType, string> = {
  important: "#00A04A",
  default: "#A57C37",
  danger: "#D0021B",
};

/** What the browser needs to show a report. */
export interface ReportEmbed {
  id: string;
  embedUrl: string;
  token: string;
}

export interface GuideVisual {
  name: string;
  type: VisualType;
  /** Markdown: the description, then the business rules. */
  text: string;
  /** Its address in Power BI. */
  url?: string;
}

export interface GuideSection {
  name: string;
  /** Short text, then markdown. */
  description: string;
  rules: string;
  visuals: GuideVisual[];
  /** Names of the glossary terms and fields related to it. */
  terms: string[];
}

export interface GuidePage {
  name: string;
  description: string;
  rules: string;
  url?: string;
  sections: GuideSection[];
}

export interface GuideTerm {
  name: string;
  /** "KPI", "Column"… */
  kind: string;
  description: string;
  rules: string;
}

export interface GuideCollection {
  name: string;
  description: string;
  rules: string;
  contacts: string;
  access: string;
  support: string;
  /** The reports of the collection, this one included: the same list in each of their guides. */
  reports: { name: string; description: string; url: string }[];
  /** Other useful links. */
  resources: string;
  faq: string;
  /** The table of what growth is compared with, by KPI. */
  comparisons: string;
  versions: string;
}

export interface Guide {
  report: {
    name: string;
    description: string;
    rules: string;
    kpis: string;
    filterPane: string;
    url?: string;
    /** The `filters` column, as typed. */
    filters: string;
  };
  collection?: GuideCollection;
  pages: GuidePage[];
  terms: GuideTerm[];
  /** Pictures of the workbook, by name, as data addresses. */
  images: Record<string, string>;
  /** "December 2026" */
  date: string;
}

export type ExportFormat = "pptx" | "pptx-live" | "html" | "html-app";
export const EXPORT_FORMATS: Record<ExportFormat, { label: string; hint: string }> = {
  pptx: { label: "PowerPoint, pictures", hint: "Reads without a Power BI licence. Texts stay editable." },
  "pptx-live": {
    label: "PowerPoint, live Power BI",
    hint: "Visuals are live for readers with access to the report; slicers stay pictures.",
  },
  html: { label: "Web page, pictures", hint: "One HTML file: contents, search, clickable frames. No licence needed." },
  "html-app": {
    label: "Web page, like this app",
    hint: "One HTML file to browse as here: this report with its pictures, its dataset, the glossary. Read only.",
  },
};

/** The slides of the PowerPoint one can do without, in the order of the file. */
export const PPTX_SLIDES = {
  resources: {
    label: "Links to the reports",
    hint: "Every report of the collection, then its other links. The same slide in each guide.",
  },
  contacts: { label: "Contacts", hint: "Who to contact, how to get access, support." },
  versions: { label: "Versions", hint: "The table of versions." },
  agenda: { label: "Agenda", hint: "Before each page of the report." },
  pages: { label: "Overview of the pages", hint: "What each page is for." },
  rules: { label: "Key points", hint: "What to beware of, for the collection then for the report." },
  kpis: { label: "KPIs", hint: "The KPIs of the report." },
  filterPane: { label: "Filters pane", hint: "The slide of the panel on the side of the report, with its pictures." },
  filterSections: {
    label: "Top page filters",
    hint: "The slides of the filters at the top of each page: the sections that only hold slicers.",
  },
  faq: { label: "Questions and answers", hint: "The FAQ of the collection." },
  comparisons: { label: "Comparison rules", hint: "Week to week or date to date, by KPI: the last slide." },
} as const;
export type PptxSlide = keyof typeof PPTX_SLIDES;

export interface PptxOptions {
  /** The slides left out. */
  without: PptxSlide[];
  /** The numbers of the visuals: in the color of their type, or in gold like the first guides. */
  numbers: "type" | "gold";
}
export const PPTX_DEFAULTS: PptxOptions = { without: [], numbers: "type" };

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A frame of a section, in fractions of the section's picture. */
export interface PlacedFrame extends Box {
  number: number;
  type: VisualType;
  name: string;
  url: string;
}

/** What the server says of a section once its page is pictured. */
export interface SectionPreview {
  /** Its part of the report page, in page pixels. */
  zone: Box;
  frames: PlacedFrame[];
  /** Address of its picture on the server. */
  image: string;
  warnings: string[];
}

export interface PageStructure {
  id: string;
  name: string;
  hidden: boolean;
  /** The fields of its Filters pane. */
  filters?: FieldUse[];
  visuals: { id: string; title: string; type: string; hidden: boolean; fields?: FieldUse[] }[];
}
/** What Power BI publishes of a report. */
export interface ReportStructure {
  pages: PageStructure[];
  /** The fields of the Filters pane shown on every page. */
  filters?: FieldUse[];
}

const KIND_NAMES: Record<string, string> = {
  tableEx: "Table",
  pivotTable: "Matrix",
  cardVisual: "Card",
  multiRowCard: "Card",
  advancedSlicerVisual: "Slicer",
  listSlicer: "Slicer",
  textSlicer: "Slicer",
  kpi: "KPI",
};

/** What a visual is, from Power BI's name of its type: "lineChart" → "Line chart". */
export function visualKind(type: string): string {
  if (KIND_NAMES[type]) return KIND_NAMES[type];
  // One from the store is named after its author and an identifier.
  if (!/^[a-z]+$/i.test(type)) return "Custom visual";
  const words = type.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Kinds of visuals that only decorate or navigate: neither explained in a guide nor shown live. */
export const DECOR_TYPES = new Set([
  "group",
  "textbox",
  "shape",
  "basicShape",
  "image",
  "actionButton",
  "pageNavigator",
  "bookmarkNavigator",
]);
export const SLICER_TYPES = new Set(["slicer", "advancedSlicerVisual", "listSlicer", "textSlicer"]);

/** One "### Title" block of a markdown text: a card, a KPI family, a numbered point. */
export interface Block {
  title: string;
  body: string;
}

/**
 * Cuts a markdown text into its "### Title" blocks. What comes before the first one is a block without a title;
 * `heading` is the "## Heading" the text starts with, when it is the only one of its level: several are blocks too.
 */
export function splitBlocks(text: string): { heading?: string; blocks: Block[] } {
  let source = text.trim();
  const [, level, first] = /^(##?)\s+(.+)/.exec(source) ?? [];
  const alone = level && source.split("\n").filter((line) => line.startsWith(`${level} `)).length === 1;
  const heading = alone ? first?.trim() : undefined;
  if (heading) source = source.slice(source.indexOf("\n") < 0 ? source.length : source.indexOf("\n")).trim();
  const blocks: Block[] = [];
  let current: { title: string; lines: string[] } = { title: "", lines: [] };
  const close = () => {
    const body = current.lines.join("\n").trim();
    if (current.title || body) blocks.push({ title: current.title, body });
  };
  for (const line of source.split("\n")) {
    const title = /^#{1,4}\s+(.+)$/.exec(line)?.[1];
    if (title) {
      close();
      current = { title: title.replace(/^\*\*(.+?)\*\*:?$/, "$1").trim(), lines: [] };
    } else current.lines.push(line);
  }
  close();
  return { heading, blocks };
}

const PICTURE = /!\[[^\]]*\]\(\/?images\/([\w.-]+\.png)\)/gi;

/** The names of the local pictures of a text: `![](images/name.png)`. */
export const picturesOf = (text: string) => [...text.matchAll(PICTURE)].map(([, name]) => name ?? "");

/** The pictures of the filters pane every report shows, unless it has its own: filters.png, filters-1.png… */
export const isFilterPicture = (name: string) => /^filters(-\d+)?\.png$/i.test(name);

/** A frame on a picture of the filters pane, in fractions of that picture (the first is 1). */
export interface Zone extends Box {
  picture: number;
  type: VisualType;
}
const ZONE = /<!--\s*zone\s+(\d+)(?:\s+(important|default|danger))?\s*:([^>]*?)-->/gi;

/** The frames written in a text, as `<!-- zone 1: x, y, width, height -->`: comments, so nobody reads them. */
export function zonesOf(text: string): Zone[] {
  return [...text.matchAll(ZONE)].flatMap(([, picture, type, box]) => {
    const [x, y, w, h] = (box ?? "").split(",").map(Number);
    if ([x, y, w, h].some((n) => n === undefined || !Number.isFinite(n))) return [];
    return [
      {
        picture: Number(picture),
        type: (type?.toLowerCase() as VisualType | undefined) ?? "important",
        ...({ x, y, w, h } as Box),
      },
    ];
  });
}
/** A text without its pictures: they are shown apart. */
export const withoutPictures = (text: string) => text.replace(/!\[[^\]]*\]\([^)]*\)\s*/g, "").trim();
export const withoutComments = (text: string) => text.replace(/<!--[\s\S]*?-->/g, "").trim();

/** The smallest box around several. */
export function around(boxes: Box[]): Box | undefined {
  if (!boxes.length) return undefined;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  };
}

/** A cell of the comparison rules that says what does not exist yet. */
export const LATER = /^(?:to be|coming)\b/i;

/** The comparison rules: their table, and the remarks written around it. */
export function comparisonsOf(text: string) {
  const lines = text.split("\n");
  const inTable = (line: string) => line.trim().startsWith("|");
  return {
    table: lines.filter(inTable).join("\n"),
    notes: lines
      .filter((line) => !inTable(line))
      .join("\n")
      .trim(),
  };
}

/** The links of a collection: its reports, then its other pages, without those that lead to a report already there. */
export function linkCards({
  reports,
  resources,
}: Pick<GuideCollection, "reports" | "resources">): (Block & { url?: string })[] {
  const listed = new Set(reports.map(({ url }) => parseLink(url)?.report));
  return [
    // The first paragraph of a report says what it is for.
    ...reports.map(({ name, description, url }) => ({ title: name, body: description.split(/\n\s*\n/)[0] ?? "", url })),
    ...splitBlocks(resources).blocks.flatMap(({ title, body }) => {
      const link = /\[[^\]]+\]\((https?:[^)\s]+)\)/.exec(body);
      const report = parseLink(link?.[1])?.report;
      if (report && listed.has(report)) return [];
      return [{ title, body: link ? body.replace(link[0], "").trim() : body, url: link?.[1] }];
    }),
  ];
}
