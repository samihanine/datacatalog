import { describe, expect, it } from "vitest";
import { addEntity, deleteEntity, derivedColumns, setLinks, updateEntity } from "./edit";
import { createWorkbook, formatWorkbook, loadWorkbook, readCatalogData, saveWorkbook } from "./excel";
import { buildCatalog } from "./model";

const fresh = async () => {
  const wb = await loadWorkbook(await saveWorkbook(createWorkbook({ sampleData: true })));
  return wb;
};
const catalogOf = (wb: Awaited<ReturnType<typeof fresh>>) => buildCatalog(readCatalogData(wb));
const reload = async (wb: Awaited<ReturnType<typeof fresh>>) => {
  formatWorkbook(wb);
  return loadWorkbook(await saveWorkbook(wb));
};

describe("editing rows", () => {
  it("adds, renames and deletes with cascades, and the file stays valid", async () => {
    let wb = await fresh();
    const before = catalogOf(wb);
    expect(before.issues).toEqual([]);
    const report = before.roots.usage[0];
    if (!report) throw new Error("no sample report");

    addEntity(wb, "report", { report_name: "Ops", summary: "Operations", hexa_color_code: "#112233" });
    wb = await reload(wb);
    expect(catalogOf(wb).byKey.has("report:Ops")).toBe(true);

    updateEntity(wb, report, { report_name: "Renamed", summary: "New summary" });
    wb = await reload(wb);
    let catalog = catalogOf(wb);
    const renamed = catalog.byKey.get("report:Renamed");
    expect(renamed?.summary).toBe("New summary");
    expect(renamed?.children.length).toBe(report.children.length);
    expect(catalog.issues).toEqual([]);

    if (!renamed) throw new Error("renamed report missing");
    deleteEntity(wb, renamed);
    wb = await reload(wb);
    catalog = catalogOf(wb);
    expect(catalog.byKey.has("report:Renamed")).toBe(false);
    expect(catalog.byKey.has("report:Ops")).toBe(true);
    expect(catalog.issues).toEqual([]);
  });

  it("moves a category and keeps its terms' domain in step, and sets links", async () => {
    let wb = await fresh();
    const catalog = catalogOf(wb);
    const [d1, d2] = catalog.roots.glossary;
    const category = d1?.children[0];
    if (!d1 || !d2 || !category) throw new Error("sample data too small");
    updateEntity(wb, category, { category_name: category.name, ...derivedColumns(d2) }, d2);
    wb = await reload(wb);
    expect(catalogOf(wb).issues).toEqual([]);
    expect(d2.name).toBe(
      catalogOf(wb).roots.glossary.find((d) => d.children.some((c) => c.name === category.name))?.name,
    );

    const moved = catalogOf(wb);
    const section = [...moved.byKey.values()].find((e) => e.table === "section");
    const term = [...moved.byKey.values()].find((e) => e.table === "term");
    if (!section || !term) throw new Error("missing sample");
    setLinks(wb, "section_term", section, "term", [term]);
    wb = await reload(wb);
    const next = catalogOf(wb);
    expect([...(next.sectionTerms.get(section.key) ?? [])]).toEqual([term.key]);
    expect(next.issues).toEqual([]);
  });

  it("allows the same name under different parents and keeps them apart", async () => {
    let wb = await fresh();
    const catalog = catalogOf(wb);
    const [r1, r2] = catalog.roots.usage;
    if (!r1 || !r2) throw new Error("sample data too small");
    addEntity(wb, "page", { report_name: r1.name, page_name: "Twin", summary: "one" });
    addEntity(wb, "page", { report_name: r2.name, page_name: "Twin", summary: "two" });
    addEntity(wb, "section", {
      report_name: r1.name,
      page_name: "Twin",
      section_name: "Main",
      position: "0,0,10,10",
    });
    addEntity(wb, "section", {
      report_name: r2.name,
      page_name: "Twin",
      section_name: "Main",
      position: "0,0,20,20",
    });
    wb = await reload(wb);
    let next = catalogOf(wb);
    expect(next.issues).toEqual([]);
    const pageOf = (report: string) =>
      next.roots.usage.find((r) => r.name === report)?.children.find((p) => p.name === "Twin");
    expect(pageOf(r1.name)?.summary).toBe("one");
    expect(pageOf(r2.name)?.children[0]?.position?.w).toBe(20);

    // Renaming one page leaves the other, and its section, untouched.
    const first = pageOf(r1.name);
    if (!first) throw new Error("page missing");
    updateEntity(wb, first, { page_name: "Start" });
    wb = await reload(wb);
    next = catalogOf(wb);
    expect(next.issues).toEqual([]);
    expect(pageOf(r1.name)).toBeUndefined();
    expect(pageOf(r2.name)?.children.map((c) => c.name)).toEqual(["Main"]);
    expect(
      next.roots.usage.find((r) => r.name === r1.name)?.children.find((p) => p.name === "Start")?.children[0]?.name,
    ).toBe("Main");

    // Deleting one of them keeps the other.
    const second = pageOf(r2.name);
    if (!second) throw new Error("page missing");
    deleteEntity(wb, second);
    wb = await reload(wb);
    next = catalogOf(wb);
    expect(pageOf(r2.name)).toBeUndefined();
    expect(next.roots.usage.find((r) => r.name === r1.name)?.children.some((p) => p.name === "Start")).toBe(true);
    expect(next.issues).toEqual([]);
  });
});
