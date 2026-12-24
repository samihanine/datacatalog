import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { saveImage, updateEntity } from "./edit";
import {
  analyzeWorkbook,
  createWorkbook,
  formatWorkbook,
  loadWorkbook,
  readCatalogData,
  saveWorkbook,
  setupWorkbook,
  validations,
} from "./excel";
import { buildCatalog, type Entity } from "./model";
import { SAMPLE_DATA } from "./sample-data";
import { TABLE_BY_NAME, TABLES } from "./schema";

const roundTrip = async (wb: ExcelJS.Workbook) => loadWorkbook(await saveWorkbook(wb));

describe("excel workbook", () => {
  it("detects an empty workbook", () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("Sheet1");
    const report = analyzeWorkbook(wb);
    expect(report.isEmpty).toBe(true);
    expect(report.missingSheets).toHaveLength(14);
  });

  it("creates the 14 sheets with sample data and drops the blank default sheet", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("Sheet1");
    setupWorkbook(wb, { sampleData: true });
    formatWorkbook(wb);
    const loaded = await roundTrip(wb);
    expect(loaded.worksheets.map((ws) => ws.name)).toEqual(TABLES.map((t) => t.name));
    const data = readCatalogData(loaded);
    for (const def of TABLES) expect(data[def.name]).toHaveLength(SAMPLE_DATA[def.name].length);
    expect(analyzeWorkbook(loaded).needsSetup).toBe(false);
  });

  it("creates empty tables", async () => {
    const loaded = await roundTrip(createWorkbook({ sampleData: false }));
    const data = readCatalogData(loaded);
    for (const def of TABLES) expect(data[def.name]).toHaveLength(0);
    expect(loaded.getWorksheet("term")?.getCell("A1").value).toBe("domain_name");
  });

  it("adds missing sheets and columns without removing anything", async () => {
    const wb = new ExcelJS.Workbook();
    const domain = wb.addWorksheet("domain");
    domain.addRow(["domain_name", "owner"]);
    domain.addRow(["Sales", "Alice"]);
    const notes = wb.addWorksheet("notes");
    notes.addRow(["keep me"]);

    const report = analyzeWorkbook(wb);
    expect(report.isEmpty).toBe(false);
    expect(report.missingColumns).toEqual([
      {
        table: "domain",
        columns: [
          "description",
          "business_rules",
          "hexa_color_code",
          "authors",
          "status",
          "comment",
          "links",
          "reliability",
          "flag",
        ],
      },
    ]);

    setupWorkbook(wb, { sampleData: true });
    formatWorkbook(wb);
    const loaded = await roundTrip(wb);
    const sheet = loaded.getWorksheet("domain");
    expect(sheet?.getRow(1).values).toEqual([
      undefined,
      "domain_name",
      "owner",
      "description",
      "business_rules",
      "hexa_color_code",
      "authors",
      "status",
      "comment",
      "links",
      "reliability",
      "flag",
    ]);
    expect(sheet?.getCell("B2").value).toBe("Alice");
    expect(loaded.getWorksheet("notes")?.getCell("A1").value).toBe("keep me");
    // Sample data is never mixed into a workbook that already has content.
    expect(readCatalogData(loaded).term).toHaveLength(0);
  });

  it("colors level-1 names and only reports changes once", async () => {
    const loaded = await roundTrip(createWorkbook({ sampleData: true }));
    expect(formatWorkbook(loaded)).toBe(false);
    const term = loaded.getWorksheet("term");
    const fill = term?.getCell("A2").fill as ExcelJS.FillPattern;
    expect(fill.fgColor?.argb).toBe("FF2563EB");

    // Changing a domain color is picked up on the next format.
    const domain = loaded.getWorksheet("domain");
    if (domain) domain.getCell("D2").value = "#000000";
    expect(formatWorkbook(loaded)).toBe(true);
    expect((term?.getCell("A2").fill as ExcelJS.FillPattern | undefined)?.fgColor?.argb).toBe("FF000000");
  });

  it("writes one validation range per column after a round trip", async () => {
    const once = await roundTrip(createWorkbook({ sampleData: true }));
    const twice = await roundTrip(once);
    const model = validations(twice.getWorksheet("term") as ExcelJS.Worksheet).model;
    const keys = Object.keys(model).filter((k) => model[k]);
    expect(new Set(keys.map((k) => k.replace(/\d+.*/, "")))).toEqual(new Set(["A", "B", "D", "K", "N", "O"]));
    expect(model.A2?.formulae?.[0]).toBe("'domain'!$A$2:$A$2000");
  });

  it("extends the table over rows typed below it without moving or duplicating anything", async () => {
    const wb = await roundTrip(createWorkbook({ sampleData: false }));
    const category = wb.getWorksheet("category");
    // Row 2 is the blank placeholder row of the empty table, row 3 is typed below the table.
    if (category) category.getRow(3).values = ["Legal", "Contracts", "Signed agreements.", "Body"];
    expect(formatWorkbook(wb)).toBe(true);
    const loaded = await roundTrip(wb);
    const sheet = loaded.getWorksheet("category");
    expect(sheet?.getCell("A2").value ?? null).toBe(null);
    expect(sheet?.getCell("B3").value).toBe("Contracts");
    expect(sheet?.getCell("B4").value ?? null).toBe(null);
    expect(readCatalogData(loaded).category).toEqual([
      {
        domain_name: "Legal",
        category_name: "Contracts",
        description: "Signed agreements.",
        business_rules: "Body",
        authors: "",
        status: "",
        comment: "",
        links: "",
        reliability: "",
        flag: "",
      },
    ]);
  });

  it("keeps numbers and formulas as they are", async () => {
    const wb = new ExcelJS.Workbook();
    const domain = wb.addWorksheet("domain");
    domain.addRow(["domain_name", "", "rank"]);
    domain.addRow(["Sales", "x", 3]);
    domain.getCell("C3").value = { formula: "C2+1", result: 4 };
    setupWorkbook(wb, { sampleData: false });
    formatWorkbook(wb);
    const loaded = await roundTrip(wb);
    const sheet = loaded.getWorksheet("domain");
    expect(sheet?.getRow(1).values).toEqual([
      undefined,
      "domain_name",
      "Column2",
      "rank",
      "description",
      "business_rules",
      "hexa_color_code",
      "authors",
      "status",
      "comment",
      "links",
      "reliability",
      "flag",
    ]);
    expect(sheet?.getCell("B2").value).toBe("x");
    expect(sheet?.getCell("C2").value).toBe(3);
    expect((sheet?.getCell("C3").value as ExcelJS.CellFormulaValue | undefined)?.formula).toBe("C2+1");
  });

  it("converts a workbook of the first version, keeping every text", async () => {
    const wb = new ExcelJS.Workbook();
    const report = wb.addWorksheet("report");
    report.addRow(["report_name", "summary", "description", "url"]);
    report.addRow(["Sales", "Short", "Long **text**", "https://example.com"]);
    expect(analyzeWorkbook(wb)).toMatchObject({ oldSheets: ["report"], needsSetup: true });

    setupWorkbook(wb, { sampleData: false });
    formatWorkbook(wb);
    const loaded = await roundTrip(wb);
    expect(readCatalogData(loaded).report[0]).toMatchObject({
      report_name: "Sales",
      description: "Short",
      business_rules: "Long **text**",
      url: "https://example.com",
    });
    expect(analyzeWorkbook(loaded)).toMatchObject({ oldSheets: [], needsSetup: false });
  });

  it("cuts the former field sheet in columns and measures, with their relations", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("dataset").addRows([["dataset_name"], ["Sales"]]);
    wb.addWorksheet("table").addRows([
      ["dataset_name", "table_name"],
      ["Sales", "Orders"],
    ]);
    wb.addWorksheet("domain").addRows([["domain_name"], ["Trade"]]);
    wb.addWorksheet("field").addRows([
      ["dataset_name", "table_name", "field_name", "description", "business_rules", "formula", "owner"],
      ["Sales", "Orders", "amount", "An amount", "", "", "Alice"],
      ["Sales", "Orders", "Total", "The total", "Rule", "SUM(Orders[amount])", "Bob"],
    ]);
    wb.addWorksheet("relation").addRows([
      ["from_type", "from_path", "to_type", "to_path"],
      ["domain", "Trade", "field", "Sales > Orders > Total"],
      ["field", "Sales > Orders > amount", "domain", "Trade"],
    ]);
    expect(analyzeWorkbook(wb).oldSheets).toEqual(["field"]);
    setupWorkbook(wb, { sampleData: false });
    formatWorkbook(wb);
    const loaded = await roundTrip(wb);
    expect(loaded.getWorksheet("field")).toBeUndefined();
    const data = readCatalogData(loaded);
    expect(data.column).toMatchObject([{ table_name: "Orders", column_name: "amount", owner: "Alice" }]);
    expect(data.measure).toMatchObject([
      { dataset_name: "Sales", measure_name: "Total", folder_path: "Orders", formula: "SUM(Orders[amount])" },
    ]);
    const catalog = buildCatalog(data);
    expect(catalog.issues).toEqual([]);
    expect(catalog.roots.dictionary[0]?.children.map((e) => e.table)).toEqual(["table", "measure"]);
    expect([...catalog.relations.values()].map((list) => list.length).sort()).toEqual([1, 1, 2]);
  });

  it("keeps a picture larger than a cell, and gives it back whole", async () => {
    const wb = createWorkbook({ sampleData: false });
    const base64 = "abcd".repeat(20_000);
    saveImage(wb, "filters-1.png", "old");
    saveImage(wb, "filters-1.png", base64);
    formatWorkbook(wb);
    const data = readCatalogData(await roundTrip(wb));
    expect(data.image).toHaveLength(3);
    expect(buildCatalog(data).images.get("filters-1.png")).toBe(`data:image/png;base64,${base64}`);
  });
});

describe("Power BI ids", () => {
  const reportId = "00000000-0000-4000-8000-000000000001";
  it("are the last column, read from the url when empty", () => {
    const wb = createWorkbook({ sampleData: true });
    const { report, page, visual } = readCatalogData(wb);
    expect(report[0]?.report_id).toBe(reportId);
    expect(page.every((row) => !row.url || row.page_id)).toBe(true);
    expect(visual[0]?.url?.endsWith(`visual=${visual[0].visual_id}`)).toBe(true);
    for (const table of ["report", "page", "visual"] as const)
      expect(TABLE_BY_NAME[table].columns.at(-1)).toBe(`${table}_id`);
  });
  it("follow a new url, and nothing else", () => {
    const wb = createWorkbook({ sampleData: true });
    const other = "00000000-0000-4000-8000-0000000000ff";
    const find = () => buildCatalog(readCatalogData(wb)).roots.usage[0] as Entity;
    updateEntity(wb, find(), { report_name: find().name, short_name: "Short" });
    formatWorkbook(wb);
    expect([find().shortName, find().row.report_id]).toEqual(["Short", reportId]);
    updateEntity(wb, find(), { report_name: find().name, url: `https://app.powerbi.com/groups/me/reports/${other}` });
    formatWorkbook(wb);
    expect(find().row.report_id).toBe(other);
  });
});
