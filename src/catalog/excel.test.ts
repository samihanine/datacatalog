import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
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
import { SAMPLE_DATA } from "./sample-data";
import { TABLES } from "./schema";

const roundTrip = async (wb: ExcelJS.Workbook) => loadWorkbook(await saveWorkbook(wb));

describe("excel workbook", () => {
  it("detects an empty workbook", () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("Sheet1");
    const report = analyzeWorkbook(wb);
    expect(report.isEmpty).toBe(true);
    expect(report.missingSheets).toHaveLength(12);
  });

  it("creates the 12 sheets with sample data and drops the blank default sheet", async () => {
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
    expect(new Set(keys.map((k) => k.replace(/\d+.*/, "")))).toEqual(new Set(["A", "B", "J", "M", "N"]));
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
});
