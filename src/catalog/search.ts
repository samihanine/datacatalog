import { plainText } from "@/lib/utils";
import type { Catalog, Entity } from "./model";

/** Where a match was found, from the strongest to the weakest. */
export type MatchField = "name" | "synonym" | "description" | "business_rules";
export const MATCH_FIELDS: MatchField[] = ["name", "synonym", "description", "business_rules"];

export const MATCH_LABELS: Record<MatchField, string> = {
  name: "Name",
  synonym: "Synonym",
  description: "Description",
  business_rules: "Business rules",
};

export interface SearchHit {
  entity: Entity;
  field: MatchField;
  /** The synonym that matched, or the text around the match. */
  snippet: string;
  /** Position of the match in `snippet`, for highlighting. */
  ranges: [number, number][];
}

export const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const tokensOf = (query: string) => normalize(query).split(/\s+/).filter(Boolean);

const hasAll = (text: string, tokens: string[]) => {
  const haystack = normalize(text);
  return tokens.every((token) => haystack.includes(token));
};

/** Ranges of every token in the text. Normalizing keeps string length for Latin text, so indexes line up. */
export function highlightRanges(text: string, tokens: string[]): [number, number][] {
  const haystack = normalize(text);
  if (haystack.length !== text.length) return [];
  const ranges: [number, number][] = [];
  for (const token of tokens) {
    let from = 0;
    for (;;) {
      const index = haystack.indexOf(token, from);
      if (index < 0) break;
      ranges.push([index, index + token.length]);
      from = index + token.length;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  return merged;
}

const stripMarkdown = (text: string) =>
  text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** About 120 characters around the first match, so long texts stay readable. */
function excerpt(text: string, tokens: string[]): string {
  const clean = stripMarkdown(text);
  const haystack = normalize(clean);
  const first = Math.min(...tokens.map((t) => haystack.indexOf(t)).filter((i) => i >= 0));
  if (!Number.isFinite(first)) return clean.slice(0, 120);
  const start = Math.max(0, first - 40);
  const end = Math.min(clean.length, start + 140);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end)}${end < clean.length ? "…" : ""}`;
}

function hitFor(entity: Entity, tokens: string[]): SearchHit | undefined {
  if (hasAll(entity.name, tokens)) {
    return { entity, field: "name", snippet: entity.name, ranges: highlightRanges(entity.name, tokens) };
  }
  const synonym = [entity.shortName, ...entity.enSynonyms, ...entity.frSynonyms].find((word) => hasAll(word, tokens));
  if (synonym) return { entity, field: "synonym", snippet: synonym, ranges: highlightRanges(synonym, tokens) };
  const description = plainText(entity.description);
  if (hasAll(description, tokens)) {
    return {
      entity,
      field: "description",
      snippet: description,
      ranges: highlightRanges(description, tokens),
    };
  }
  // Formulas and examples are part of the content, so they count with the business rules; so do the other texts
  // of an element (KPIs, contacts, access…).
  const content = [
    entity.businessRules,
    entity.formula,
    entity.folder,
    entity.termType,
    entity.examples.join(" "),
    ...Object.values(entity.texts),
  ].join(" ");
  if (hasAll(content, tokens)) {
    const snippet = excerpt(hasAll(entity.businessRules, tokens) ? entity.businessRules : content, tokens);
    return { entity, field: "business_rules", snippet, ranges: highlightRanges(snippet, tokens) };
  }
  return undefined;
}

/** Within a tier: exact name, then name starting with the query, then the shallowest level, then alphabetical. */
function withinTier(hit: SearchHit, query: string) {
  const name = normalize(hit.entity.name);
  const q = normalize(query.trim());
  const closeness = name === q ? 0 : name.startsWith(q) ? 1 : 2;
  return closeness * 10 + hit.entity.level;
}

export function searchCatalog(catalog: Catalog, query: string, limit = Number.POSITIVE_INFINITY): SearchHit[] {
  const tokens = tokensOf(query);
  if (tokens.length === 0) return [];
  const hits: SearchHit[] = [];
  for (const entity of catalog.byKey.values()) {
    const hit = hitFor(entity, tokens);
    if (hit) hits.push(hit);
  }
  hits.sort(
    (a, b) =>
      MATCH_FIELDS.indexOf(a.field) - MATCH_FIELDS.indexOf(b.field) ||
      withinTier(a, query) - withinTier(b, query) ||
      a.entity.name.localeCompare(b.entity.name),
  );
  return hits.slice(0, limit);
}
