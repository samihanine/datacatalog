import type { PageStructure } from "@shared/guide";
import { parseLink } from "@shared/links";
import { describe, expect, it } from "vitest";
import { checkReport, draftRows, NEW_SECTION } from "./check";
import { addEntities } from "./edit";
import { type CatalogData, createWorkbook, readCatalogData } from "./excel";
import { guideOf } from "./guide";
import { buildCatalog } from "./model";
import { SAMPLE_DATA } from "./sample-data";
import type { TableName } from "./schema";

const catalog = buildCatalog(SAMPLE_DATA as CatalogData);
const report = catalog.roots.usage[0];
if (!report) throw new Error("no sample report");
const link = parseLink(report.url);
if (!link) throw new Error("no address");

/** The report exactly as the catalog describes it. */
const published = (): PageStructure[] =>
  report.children.map((page) => ({
    id: parseLink(page.url)?.page ?? "",
    name: page.name,
    hidden: false,
    visuals: page.children
      .flatMap((section) => section.children)
      .map((visual) => ({ id: parseLink(visual.url)?.visual ?? "", title: visual.name, type: "table", hidden: false })),
  }));

describe("checking a report", () => {
  it("finds nothing when both agree", () => {
    expect(checkReport(report, published())).toEqual({ pages: [], removed: [], undescribed: [], withoutUrl: [] });
  });

  it("finds what is new and what is gone, and leaves decoration out", () => {
    const pages = published();
    const [first] = pages;
    if (!first) throw new Error("no page");
    const gone = first.visuals.shift();
    first.visuals.push(
      { id: "new", title: "Top stores", type: "table", hidden: false },
      { id: "deco", title: "", type: "shape", hidden: false },
      { id: "off", title: "Old", type: "table", hidden: true },
    );
    pages.push({ id: "p9", name: "Stores", hidden: false, visuals: [] });
    const result = checkReport(report, pages);
    expect(result.pages.map((page) => [page.name, page.visuals.map((v) => v.id)])).toEqual([
      [first.name, ["new"]],
      ["Stores", []],
    ]);
    expect(result.removed.map((entity) => entity.name)).toEqual([gone?.title]);
  });

  it("adds what is ticked as drafts the catalog can read", () => {
    const pages = published();
    pages[0]?.visuals.push({ id: "a", title: "Same", type: "table", hidden: false });
    pages[0]?.visuals.push({ id: "b", title: "Same", type: "table", hidden: false });
    pages.push({ id: "p9", name: "Stores", hidden: false, visuals: [] });
    const found = checkReport(report, pages);
    const wb = createWorkbook({ sampleData: true });
    const rows = draftRows(report, link, found.pages, new Set(["a", "b", "p9"]));
    for (const [table, list] of Object.entries(rows)) addEntities(wb, table as TableName, list);
    const next = buildCatalog(readCatalogData(wb));
    expect(next.issues).toEqual([]);
    const now = next.roots.usage[0];
    if (!now) throw new Error("report lost");
    const section = now.children[0]?.children.find((s) => s.name === NEW_SECTION);
    expect(section?.children.map((visual) => visual.name)).toEqual(["Same", "Same 2"]);
    expect(checkReport(now, pages).pages).toEqual([]);
  });
});

describe("the guide of a report", () => {
  it("holds its pages, its collection and the glossary terms it uses", () => {
    const guide = guideOf(catalog, report, new Date(2026, 0, 15));
    expect(guide.date).toBe("January 2026");
    expect(guide.collection?.name).toBe(report.collection?.name);
    expect(guide.pages.map((page) => page.sections.length)).toEqual(report.children.map((p) => p.children.length));
    expect(guide.pages.flatMap((p) => p.sections.flatMap((s) => s.visuals)).every((v) => v.urls.length)).toBe(true);
    const used = guide.pages.flatMap((page) => page.sections.flatMap((section) => section.terms));
    for (const name of used) expect(guide.terms.map((term) => term.name)).toContain(name);
  });
});
