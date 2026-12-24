import { type RawVisual, visualUses } from "@shared/fields";
import { describe, expect, it } from "vitest";
import { addEntities, addSynonyms } from "./edit";
import { createWorkbook, readCatalogData } from "./excel";
import { datasetOf, fieldRows, newSynonyms } from "./field-relations";
import { importRows } from "./import";
import { buildCatalog, roleOf } from "./model";

const REPORT = "11111111-1111-4111-8111-111111111111";
const field = (role: string, name: string, shown = name, measure = true) => ({
  role,
  target: measure ? { table: "Measures", measure: name } : { table: "Stores", column: name },
  name: shown,
});
const table: RawVisual = {
  fields: [
    field("Values", "City", "Town", false),
    field("Values", "Sales Weighted W-1", "Sales W-1"),
    field("Values", "Sales Last Week", "Sales"),
    field("Values", "Amount", "Sum of Amount", false),
  ],
  filters: [
    { target: { table: "Stores", column: "City" }, operator: "In", values: ["Paris"] },
    { target: { table: "Stores", column: "Amount" }, operator: "All", values: [] },
  ],
};

const found = {
  kind: "report" as const,
  name: "Stores",
  link: { report: REPORT },
  filters: [{ table: "Stores", name: "Region", measure: false, roles: ["filter"] }],
  pages: [
    {
      id: "p1",
      name: "Map",
      hidden: false,
      filters: [{ table: "Stores", name: "City", measure: false, roles: ["filter"] }],
      visuals: [{ id: "v1", title: "List", type: "tableEx", hidden: false, fields: visualUses(table, "tableEx") }],
    },
  ],
};

function workbook() {
  const wb = createWorkbook({ sampleData: false });
  const at = { dataset_name: "Model" };
  addEntities(wb, "dataset", [at, { dataset_name: "Other" }]);
  addEntities(wb, "table", [{ ...at, table_name: "Stores" }]);
  addEntities(
    wb,
    "column",
    ["City", "Amount"].map((column_name) => ({ ...at, table_name: "Stores", column_name })),
  );
  addEntities(
    wb,
    "measure",
    ["Sales", "Sales Last Week", "Sales Weighted W-1"].map((measure_name) => ({ ...at, measure_name })),
  );
  return wb;
}

describe("the fields of a report", () => {
  it("says what each is used for, and the names people gave", () => {
    expect(visualUses(table, "tableEx").map(({ name, roles, names }) => [name, roles.join(", "), names])).toEqual([
      ["City", "column, filter", ["Town"]],
      ["Sales Weighted W-1", "column", ["Sales W-1"]],
      ["Sales Last Week", "column", ["Sales"]],
      ["Amount", "column", undefined],
    ]);
    expect(visualUses({ fields: [field("Y2", "Sales")], filters: [] }, "lineChart")[0]?.roles).toEqual(["value"]);
    expect(visualUses({ fields: [field("Values", "Sales")], filters: [] }, "slicer")[0]?.roles).toEqual(["slicer"]);
  });

  it("becomes relations with a role, once", () => {
    const wb = workbook();
    const before = buildCatalog(readCatalogData(wb));
    expect(datasetOf(before, undefined, found.pages[0]?.visuals[0]?.fields ?? [])?.name).toBe("Model");
    for (const [name, rows] of Object.entries(importRows(before, found, "Stores")))
      addEntities(wb, name as "report", rows);
    const catalog = buildCatalog(readCatalogData(wb));
    expect(catalog.issues).toEqual([]);
    const [report] = catalog.roots.usage;
    const visual = report?.children[0]?.children[0]?.children[0];
    const city = [...catalog.byKey.values()].find((entity) => entity.name === "City");
    if (!report || !visual || !city) throw new Error("missing");
    expect(roleOf(catalog, visual, city)).toBe("column, filter");
    expect(roleOf(catalog, city, report.children[0] as typeof city)).toBe("filter");
    expect(fieldRows(catalog, report, found)).toMatchObject({ rows: [], missing: ["Stores[Region]"] });
  });

  it("adds the names given in the visuals to the synonyms, but not the name of another field", () => {
    const wb = workbook();
    const list = newSynonyms(buildCatalog(readCatalogData(wb)), undefined, found);
    expect(list.map(({ entity, names }) => [entity.name, names])).toEqual([
      ["City", ["Town"]],
      ["Sales Weighted W-1", ["Sales W-1"]],
    ]);
    addSynonyms(wb, list);
    addSynonyms(wb, list);
    const catalog = buildCatalog(readCatalogData(wb));
    expect(readCatalogData(wb).measure.find((row) => row.measure_name === "Sales Weighted W-1")).toMatchObject({
      fr_synonyms: "Sales W-1",
      en_synonyms: "Sales W-1",
    });
    expect(newSynonyms(catalog, undefined, found)).toEqual([]);
  });
});
