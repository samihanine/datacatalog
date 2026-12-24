/** Markdown for the slides: paragraphs of runs, how much room they take, and the size at which they fit a box. */
import { marked, type Token, type Tokens } from "marked";

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  url?: string;
}
export interface Paragraph {
  runs: Run[];
  /** Depth of a list item, from 0. */
  bullet?: number;
}

const decode = (text: string) =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

function inline(tokens: Token[] | undefined, style: Omit<Run, "text">): Run[] {
  return (tokens ?? []).flatMap((token): Run[] => {
    if (token.type === "strong") return inline((token as Tokens.Strong).tokens, { ...style, bold: true });
    if (token.type === "em") return inline((token as Tokens.Em).tokens, { ...style, italic: true });
    if (token.type === "link") {
      const { href, tokens: inner } = token as Tokens.Link;
      return inline(inner, /^(https?:|mailto:)/i.test(href) ? { ...style, url: href } : style);
    }
    if (token.type === "image") return [];
    if (token.type === "br") return [{ ...style, text: "\n" }];
    if ("tokens" in token && token.tokens) return inline(token.tokens, style);
    return [{ ...style, text: decode("text" in token ? String(token.text) : token.raw).replace(/\n/g, " ") }];
  });
}

/** Markdown → paragraphs. Headings become bold lines; tables are drawn apart (see tableOf). */
export function paragraphs(markdown: string): Paragraph[] {
  const out: Paragraph[] = [];
  const add = (runs: Run[], bullet?: number) => {
    // A line break typed in the text starts a new line of the slide.
    let line: Run[] = [];
    const push = () => {
      if (line.some((run) => run.text.trim())) out.push({ runs: line, bullet });
      line = [];
    };
    for (const run of runs) {
      if (run.text === "\n") push();
      else line.push(run);
    }
    push();
  };
  const walk = (tokens: Token[], depth: number) => {
    for (const token of tokens) {
      if (token.type === "list") {
        for (const item of (token as Tokens.List).items) {
          for (const inner of item.tokens) {
            if (inner.type === "list") walk([inner], depth + 1);
            else add(inline("tokens" in inner && inner.tokens ? inner.tokens : [inner], {}), depth);
          }
        }
      } else if (token.type === "heading") add(inline((token as Tokens.Heading).tokens, { bold: true }));
      else if (token.type === "blockquote") walk((token as Tokens.Blockquote).tokens, depth);
      else if (token.type === "code") add([{ text: (token as Tokens.Code).text }]);
      else if (token.type === "paragraph" || token.type === "text")
        add(inline("tokens" in token && token.tokens ? token.tokens : [token], {}));
    }
  };
  walk(marked.lexer(markdown, { gfm: true, breaks: true }), 0);
  return out;
}

/** The first table of a text: its rows of cells, the header first. */
export function tableOf(markdown: string): Run[][][] | undefined {
  const table = marked.lexer(markdown).find((token): token is Tokens.Table => token.type === "table");
  return table && [table.header, ...table.rows].map((row) => row.map((cell) => inline(cell.tokens, {})));
}

/** The first picture of a text, and the text without its pictures. */
export function pictureOf(markdown: string): { src?: string; text: string } {
  const src = /!\[[^\]]*\]\(([^)\s]+)[^)]*\)/.exec(markdown)?.[1];
  return { src, text: markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, "").trim() };
}

/** Width of a text in em, by kind of letter, for a wide sans-serif: an estimate on the large side. */
export function widthOf(text: string) {
  let width = 0;
  for (const char of text) {
    if (/[ .,;:'’!|ijl]/.test(char)) width += 0.28;
    else if (/[frtI()[\]\-/"“”•]/.test(char)) width += 0.37;
    else if (/[mwMW%@—…]/.test(char)) width += 0.9;
    else width += /[A-ZÀ-Þ&]/.test(char) ? 0.71 : 0.57;
  }
  return width;
}

function lineCount(text: string, width: number) {
  let lines = 1;
  let at = 0;
  for (const word of text.split(/(?<=\s)/)) {
    const bare = widthOf(word.trimEnd());
    if (at && at + bare > width) {
      lines++;
      at = 0;
    }
    if (bare > width) lines += Math.floor(bare / width);
    at += bare > width ? bare % width : widthOf(word);
  }
  return lines;
}

/** Space after a paragraph, in em. */
export const PARAGRAPH_GAP = 0.35;

/** Height in inches of paragraphs in a box this wide. `leading`: the height of a line, 1 being the font's own. */
export function heightOf(texts: Paragraph[], size: number, width: number, leading = 1) {
  const em = size / 72;
  let height = 0;
  for (const { runs, bullet } of texts) {
    const indent = bullet === undefined ? 0 : em * 1.2 * (bullet + 1);
    const text = runs.map((run) => run.text).join("");
    const wide = runs.every((run) => run.bold) ? 1.09 : 1.03;
    height += (lineCount(text, Math.max(0.2, width - indent) / (em * wide)) * 1.2 * leading + PARAGRAPH_GAP) * em;
  }
  return Math.max(0, height - PARAGRAPH_GAP * em);
}

/** The largest size, between two, at which paragraphs fit; `fits` is false when even the smallest is too large. */
export function fitSize(texts: Paragraph[], width: number, height: number, max: number, min: number, leading = 1) {
  let size = max;
  while (size > min && heightOf(texts, size, width, leading) > height) size -= 0.25;
  return { size: Math.max(min, size), fits: heightOf(texts, size, width, leading) <= height * 1.03 };
}
