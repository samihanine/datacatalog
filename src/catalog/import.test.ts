import type { FoundDataset, FoundReport } from "@shared/import";
import { describe, expect, it } from "vitest";
import { addEntities } from "./edit";
import { type CatalogData, createWorkbook, readCatalogData } from "./excel";
import { importRows } from "./import";
import { buildCatalog } from "./model";
import { aiPrompt } from "./prompt";
import { SAMPLE_DATA } from "./sample-data";
import { TABLES, type TableName } from "./schema";

const catalog = buildCatalog(SAMPLE_DATA as CatalogData);
const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "aaaaaaaa-0000-4000-8000-000000000002";

const report: FoundReport = {
  kind: "report",
  name: "Stores",
  link: { report: A, group: B },
  pages: [
    {
      id: "p1",
      name: "Map",
      hidden: false,
      visuals: [
        { id: "v1", title: "Top stores", type: "tableEx", hidden: false },
        { id: "v2", title: "Top stores", type: "map", hidden: false },
        { id: "v3", title: "", type: "shape", hidden: false },
      ],
    },
    { id: "p2", name: "Tooltip", hidden: true, visuals: [] },
  ],
};
const dataset: FoundDataset = {
  kind: "dataset",
  name: "Network",
  link: { dataset: A, group: B },
  tables: [
    {
      name: "Stores",
      hidden: false,
      columns: [
        { name: "Store", hidden: false },
        { name: "Key", hidden: true },
      ],
    },
    { name: "Measures", hidden: false, columns: [{ name: "Empty", hidden: true }] },
  ],
  measures: [{ name: "Open stores", hidden: false, folder: "Network / Size", formula: "COUNTROWS ( Stores )" }],
};

/** The catalog once the rows are in the Excel file. */
const withRows = (rows: ReturnType<typeof importRows>) => {
  const wb = createWorkbook({ sampleData: true });
  for (const [table, list] of Object.entries(rows)) addEntities(wb, table as TableName, list);
  return buildCatalog(readCatalogData(wb));
};

describe("adding from a Power BI address", () => {
  it("adds a report, its texts empty and one address per visual", () => {
    const rows = importRows(catalog, report, "Stores");
    expect(rows.report).toHaveLength(1);
    expect(rows.page?.map((row) => row.page_name)).toEqual(["Map"]);
    expect(rows.visual?.map((row) => row.visual_name)).toEqual(["Top stores", "Top stores 2"]);
    expect(rows.visual?.every((row) => row.url?.includes("visual=v") && !row.description)).toBe(true);
    const next = withRows(rows);
    expect(next.issues).toEqual(catalog.issues);
    // A second time, under any name: nothing more, the report is known by its address.
    expect(importRows(next, report, "Other name")).toEqual({});
    expect(importRows(next, report, "Stores", true).page?.map((row) => row.page_name)).toEqual(["Tooltip"]);
  });

  it("adds a semantic model, then only what is new in it", () => {
    const rows = importRows(catalog, dataset, "Network");
    expect(rows.table?.map((row) => row.table_name)).toEqual(["Stores"]);
    expect(rows.column?.map((row) => row.column_name)).toEqual(["Store"]);
    expect(rows.measure?.[0]).toMatchObject({ folder_path: "Network / Size", formula: "COUNTROWS ( Stores )" });
    const next = withRows(rows);
    expect(next.issues).toEqual(catalog.issues);
    expect(importRows(next, dataset, "Network")).toEqual({});
    const table = dataset.tables[0];
    if (!table) throw new Error("no table");
    const more = { ...dataset, tables: [{ ...table, columns: [...table.columns, { name: "City", hidden: false }] }] };
    expect(importRows(next, more, "Network")).toMatchObject({
      column: [{ table_name: "Stores", column_name: "City" }],
    });
  });
});

it("describes every sheet and column in the prompt for an AI", () => {
  const prompt = aiPrompt();
  for (const { name, columns } of TABLES) {
    expect(prompt).toContain(`**${name}**`);
    for (const column of columns) expect(prompt).toContain(`\`${column}\``);
  }
});
