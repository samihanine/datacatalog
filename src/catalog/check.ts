import { DECOR_TYPES, type PageStructure } from "@shared/guide";
import { linkUrl, type PowerBiLink, parseLink, splitUrls } from "@shared/links";
import type { Row } from "./excel";
import type { Entity } from "./model";
import { DEFAULT_FLAG, DEFAULT_RELIABILITY, DEFAULT_STATUS, DEFAULT_VISUAL_TYPE, type TableName } from "./schema";

/** Where the visuals added from the check go, until someone gives them their own section. */
export const NEW_SECTION = "To describe";

export interface NewVisual {
  id: string;
  title: string;
  type: string;
}
export interface CheckedPage {
  id: string;
  name: string;
  hidden: boolean;
  /** Absent for a page the catalog does not have. */
  entity?: Entity;
  visuals: NewVisual[];
}
export interface CheckResult {
  /** Pages of Power BI with something the catalog does not have. */
  pages: CheckedPage[];
  /** Pages and visuals of the catalog that Power BI no longer has. */
  removed: Entity[];
  /** Elements without a description. */
  undescribed: Entity[];
  /** Visuals (and pages) without an address: they cannot be checked, nor framed in a guide. */
  withoutUrl: Entity[];
}

const visualsOf = (page: Entity) => page.children.flatMap((section) => section.children);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Compares a report of the catalog with what Power BI publishes. Changes nothing. */
export function checkReport(report: Entity, structure: PageStructure[]): CheckResult {
  const pageId = (page: Entity) => parseLink(page.url)?.page;
  const find = (page: PageStructure) =>
    report.children.find((entity) => pageId(entity) === page.id) ??
    // A page typed by hand, without its address, is known by its name.
    report.children.find((entity) => !pageId(entity) && same(entity.name, page.name));
  const known = new Set<Entity>();
  const described = new Set(
    report.children.flatMap(visualsOf).flatMap((visual) => splitUrls(visual.url).map((url) => parseLink(url)?.visual)),
  );
  const pages = structure.flatMap((page): CheckedPage[] => {
    const entity = find(page);
    if (entity) known.add(entity);
    const visuals = page.visuals
      .filter((visual) => !visual.hidden && !DECOR_TYPES.has(visual.type) && !described.has(visual.id))
      .map(({ id, title, type }) => ({ id, title, type }));
    if (entity && !visuals.length) return [];
    return [{ id: page.id, name: page.name, hidden: page.hidden, entity, visuals }];
  });
  const published = new Set(structure.flatMap((page) => page.visuals.map((visual) => visual.id)));
  const removed: Entity[] = [];
  const undescribed: Entity[] = [];
  const withoutUrl: Entity[] = [];
  for (const page of report.children) {
    if (!known.has(page)) {
      removed.push(page);
      continue;
    }
    if (!page.url) withoutUrl.push(page);
    if (!page.description) undescribed.push(page);
    for (const visual of visualsOf(page)) {
      const ids = splitUrls(visual.url).flatMap((url) => parseLink(url)?.visual ?? []);
      if (!ids.length) withoutUrl.push(visual);
      else if (ids.some((id) => !published.has(id))) removed.push(visual);
      if (!visual.description) undescribed.push(visual);
    }
  }
  return { pages, removed, undescribed, withoutUrl };
}

/** The rows that add the ticked pages and visuals as drafts, with their address. `ticked`: page and visual ids. */
export function draftRows(report: Entity, link: PowerBiLink, pages: CheckedPage[], ticked: Set<string>) {
  const rows: Partial<Record<TableName, Row[]>> = {};
  const add = (table: TableName, row: Row) => {
    rows[table] = [
      ...(rows[table] ?? []),
      { status: DEFAULT_STATUS, reliability: DEFAULT_RELIABILITY, flag: DEFAULT_FLAG, ...row },
    ];
  };
  const at = { report: link.report, app: link.app, group: link.group };
  const pageNames = new Set(report.children.map((page) => page.name));
  for (const page of pages) {
    const visuals = page.visuals.filter((visual) => ticked.has(visual.id));
    if (!visuals.length && (page.entity || !ticked.has(page.id))) continue;
    let name = page.entity?.name;
    if (!name) {
      name = unique(page.name, pageNames);
      add("page", { report_name: report.name, page_name: name, url: linkUrl({ ...at, page: page.id }) });
    }
    if (!visuals.length) continue;
    const section = page.entity?.children.find((s) => s.name === NEW_SECTION);
    if (!section) add("section", { report_name: report.name, page_name: name, section_name: NEW_SECTION });
    const names = new Set(section?.children.map((visual) => visual.name));
    for (const visual of visuals) {
      add("visual", {
        report_name: report.name,
        page_name: name,
        section_name: NEW_SECTION,
        visual_name: unique(visual.title || visual.type, names),
        url: linkUrl({ ...at, page: page.id, visual: visual.id }),
        type: DEFAULT_VISUAL_TYPE,
      });
    }
  }
  return rows;
}

/** A name no other element beside it has: "Sales", "Sales 2"… */
function unique(name: string, taken: Set<string>) {
  let free = name;
  for (let n = 2; taken.has(free); n++) free = `${name} ${n}`;
  taken.add(free);
  return free;
}
