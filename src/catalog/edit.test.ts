import { describe, expect, it } from "vitest";
import { addEntity, deleteEntity, setLinks, updateEntity, withDerived } from "./edit";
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
    updateEntity(wb, category, { category_name: category.name, domain_name: d2.name });
    wb = await reload(wb);
    expect(catalogOf(wb).issues).toEqual([]);
    expect(catalogOf(wb).byKey.get(`category:${category.name}`)?.parent?.name).toBe(d2.name);

    const section = [...catalog.byKey.values()].find((e) => e.table === "section");
    const term = [...catalog.byKey.values()].find((e) => e.table === "term");
    if (!section || !term) throw new Error("missing sample");
    setLinks(wb, "section_term", { table: "section", name: section.name }, "term", [term.name]);
    wb = await reload(wb);
    const next = catalogOf(wb);
    expect([...(next.sectionTerms.get(section.key) ?? [])]).toEqual([term.key]);
    expect(next.issues).toEqual([]);
  });

  it("derives a term's domain from its category", () => {
    const catalog = catalogOf(createWorkbook({ sampleData: true }));
    const category = [...catalog.byKey.values()].find((e) => e.table === "category");
    const values = withDerived("term", { term_name: "X", category_name: category?.name ?? "" }, (t, n) =>
      catalog.byKey.get(`${t}:${n}`),
    );
    expect(values.domain_name).toBe(category?.parent?.name);
  });
});
