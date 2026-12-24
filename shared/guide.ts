/**
 * What a user guide holds, read from the catalog by the app and drawn by the server as a PowerPoint or a web page.
 * One section is one slide; one visual row is one number and one frame.
 */

export type VisualType = "important" | "default" | "danger";

/** The colors of the frames: what matters in green, the rest in black, what can mislead in red. */
export const TYPE_COLORS: Record<VisualType, string> = {
  important: "#00A04A",
  default: "#000000",
  danger: "#D0021B",
};

export interface GuideVisual {
  name: string;
  type: VisualType;
  /** Markdown: the description, then the business rules. */
  text: string;
  /** Its addresses in Power BI: several visuals can share one number. */
  urls: string[];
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
  /** "Term", "Field"… */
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
  resources: string;
  faq: string;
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
  /** "December 2026" */
  date: string;
}

export type ExportFormat = "pptx" | "pptx-live" | "html";
export const EXPORT_FORMATS: Record<ExportFormat, { label: string; hint: string }> = {
  pptx: { label: "PowerPoint, pictures", hint: "Reads without a Power BI licence. Texts stay editable." },
  "pptx-live": {
    label: "PowerPoint, live Power BI",
    hint: "Visuals are live for readers with access to the report; slicers stay pictures.",
  },
  html: { label: "Web page, pictures", hint: "One HTML file: contents, search, clickable frames. No licence needed." },
};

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
  visuals: { id: string; title: string; type: string; hidden: boolean }[];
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
