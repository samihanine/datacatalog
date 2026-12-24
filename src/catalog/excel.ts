import { FIELD_ROLES } from "@shared/fields";
import { parseLink } from "@shared/links";
import ExcelJS from "exceljs";
import { SAMPLE_DATA } from "./sample-data";
import {
  COLOR_COLUMN,
  COLORED_COLUMNS,
  ENTITY_TABLES,
  FLAGS,
  nameColumn,
  PATH_SEPARATOR,
  RELIABILITIES,
  referencedTable,
  STATUSES,
  TABLE_BY_NAME,
  TABLES,
  type TableDef,
  type TableName,
  TEXT_COLUMNS,
  TYPES,
} from "./schema";

export type Row = Record<string, string>;
export type CatalogData = Record<TableName, Row[]>;

/** Rows covered by list validation, so new rows typed below the data still get a dropdown. */
const VALIDATION_ROWS = 2000;
const HEADER_FILL = "FFDDEBF7";
const BORDER_COLOR = "FFBFBFBF";

interface ValidationStore {
  model: Record<string, ExcelJS.DataValidation | undefined>;
  add(address: string, validation: ExcelJS.DataValidation): void;
}

/** ExcelJS has worksheet-level validations at runtime but not in its typings. */
export const validations = (ws: ExcelJS.Worksheet) =>
  (ws as unknown as { dataValidations: ValidationStore }).dataValidations;

export const excelTableName = (table: TableName) => `tbl_${table}`;

// ─── Reading ──────────────────────────────────────────────────────────────────

export function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("richText" in value)
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
    if ("text" in value && typeof value.text === "string") return value.text.trim();
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("error" in value) return "";
  }
  return String(value).trim();
}

interface SheetContent {
  headers: string[];
  rows: Row[];
  /** Sheet row number (1-based) of each entry of `rows`. */
  numbers: number[];
  /** Last row (1-based) holding a value, 1 when only the header is filled. */
  lastRow: number;
}

export function readSheet(ws: ExcelJS.Worksheet): SheetContent {
  const headerRow = ws.getRow(1);
  const headers: string[] = [];
  for (let col = 1; col <= Math.max(headerRow.cellCount, ws.columnCount); col++) {
    headers.push(cellText(headerRow.getCell(col).value));
  }
  while (headers.length && !headers[headers.length - 1]) headers.pop();

  const rows: Row[] = [];
  const numbers: number[] = [];
  let lastRow = 1;
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const record: Row = {};
    let filled = false;
    headers.forEach((header, i) => {
      if (!header) return;
      const text = cellText(row.getCell(i + 1).value);
      record[header] = text;
      if (text) filled = true;
    });
    if (filled) {
      rows.push(record);
      numbers.push(r);
      lastRow = r;
    }
  }
  return { headers, rows, numbers, lastRow };
}

export const findSheet = (wb: ExcelJS.Workbook, name: string) =>
  wb.worksheets.find((ws) => ws.name.toLowerCase() === name.toLowerCase());

export function readCatalogData(wb: ExcelJS.Workbook): CatalogData {
  const data = {} as CatalogData;
  for (const def of TABLES) {
    const ws = findSheet(wb, def.name);
    data[def.name] = ws ? readSheet(ws).rows : [];
  }
  return data;
}

// ─── Structure ────────────────────────────────────────────────────────────────

export interface StructureReport {
  /** No sheet holds any value: offer empty tables or sample data. */
  isEmpty: boolean;
  missingSheets: TableName[];
  missingColumns: { table: TableName; columns: string[] }[];
  /**
   * Sheets of an earlier version: their `summary` and `description` become `description` and `business_rules`, and the
   * rows of `field` go to `column` and `measure`.
   */
  oldSheets: string[];
  needsSetup: boolean;
}

const sheetIsBlank = (ws: ExcelJS.Worksheet) => {
  let blank = true;
  ws.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (cellText(cell.value)) blank = false;
    });
  });
  return blank;
};

const isOldSheet = (headers: string[]) => headers.includes("summary") && !headers.includes("business_rules");
const RENAMED: Record<string, string> = { description: "business_rules", summary: "description" };

export function analyzeWorkbook(wb: ExcelJS.Workbook): StructureReport {
  const isEmpty = wb.worksheets.every(sheetIsBlank);
  const missingSheets: TableName[] = [];
  const missingColumns: StructureReport["missingColumns"] = [];
  const oldSheets: string[] = findSheet(wb, "field") ? ["field"] : [];
  for (const def of TABLES) {
    const ws = findSheet(wb, def.name);
    if (!ws) {
      missingSheets.push(def.name);
      continue;
    }
    let { headers } = readSheet(ws);
    if (isOldSheet(headers)) {
      oldSheets.push(def.name);
      headers = headers.map((header) => RENAMED[header] ?? header);
    }
    const missing = def.columns.filter((c) => !headers.includes(c));
    if (missing.length) missingColumns.push({ table: def.name, columns: missing });
  }
  return {
    isEmpty,
    missingSheets,
    missingColumns,
    oldSheets,
    needsSetup: missingSheets.length + missingColumns.length + oldSheets.length > 0,
  };
}

/**
 * Renames the columns of a workbook of the first version. The texts keep their place: only the headers change. Then
 * the `field` sheet, which held columns and measures together, is cut in two.
 */
export function convertWorkbook(wb: ExcelJS.Workbook) {
  splitFields(wb);
  for (const def of TABLES) {
    const ws = findSheet(wb, def.name);
    if (!ws) continue;
    const { headers, lastRow } = readSheet(ws);
    if (!isOldSheet(headers)) continue;
    const range = tableRange(ws);
    headers.forEach((header, i) => {
      if (RENAMED[header]) ws.getCell(1, i + 1).value = RENAMED[header];
    });
    writeTable(ws, def, tableHeaders(readSheet(ws).headers), Math.max(lastRow, range?.lastRow ?? 0));
  }
}

/** A field with a formula was a measure: it leaves its table, whose name becomes its folder. The others are columns. */
function splitFields(wb: ExcelJS.Workbook) {
  const old = findSheet(wb, "field");
  if (!old) return;
  const { headers, rows } = readSheet(old);
  const renamed = isOldSheet(headers) ? RENAMED : {};
  const measures: Row[] = [];
  const columns: Row[] = [];
  const paths = new Map<string, { type: string; path: string }>();
  for (const { field_name = "", formula, ...rest } of rows) {
    const row = Object.fromEntries(Object.entries(rest).map(([key, value]) => [renamed[key] ?? key, value]));
    const path = [row.dataset_name, row.table_name, field_name].join(PATH_SEPARATOR);
    if (formula) {
      const { table_name: folder_path = "", ...measure } = row;
      measures.push({ ...measure, measure_name: field_name, folder_path, formula });
      paths.set(path, { type: "measure", path: [row.dataset_name, field_name].join(PATH_SEPARATOR) });
    } else {
      columns.push({ ...row, column_name: field_name });
      paths.set(path, { type: "column", path });
    }
  }
  for (const [name, list] of [
    ["column", columns],
    ["measure", measures],
  ] as const) {
    const def = TABLE_BY_NAME[name];
    const ws = findSheet(wb, name) ?? wb.addWorksheet(name);
    const before = readSheet(ws);
    const extra = [...new Set(list.flatMap((row) => Object.keys(row)))].filter((key) => !def.columns.includes(key));
    const known = tableHeaders(before.headers);
    const all = [...known, ...[...def.columns, ...extra].filter((key) => !known.includes(key))];
    writeTable(ws, def, all, 1, [...before.rows, ...list]);
  }
  const relation = findSheet(wb, "relation");
  const at = relation ? readSheet(relation).headers : [];
  relation?.eachRow((row) => {
    for (const side of ["from", "to"]) {
      const [type, path] = [row.getCell(at.indexOf(`${side}_type`) + 1), row.getCell(at.indexOf(`${side}_path`) + 1)];
      if (cellText(type.value) !== "field") continue;
      const next = paths.get(cellText(path.value));
      type.value = next?.type ?? "column";
      if (next) path.value = next.path;
    }
  });
  wb.removeWorksheet(old.id);
}

/** Columns whose cells take one of a fixed list of values. */
const LITERAL_LISTS: Record<string, string[]> = {
  status: STATUSES,
  reliability: RELIABILITIES,
  flag: FLAGS,
  from_type: ENTITY_TABLES.map((t) => t.name),
  to_type: ENTITY_TABLES.map((t) => t.name),
  role: FIELD_ROLES,
};

const COLUMN_WIDTHS: Record<string, number> = {
  description: 48,
  business_rules: 72,
  ...Object.fromEntries(TEXT_COLUMNS.map((column) => [column, 60])),
  short_name: 28,
  url: 40,
  report_id: 38,
  page_id: 38,
  visual_id: 38,
  [COLOR_COLUMN]: 18,
  authors: 28,
  status: 16,
  reliability: 14,
  flag: 14,
  comment: 40,
  links: 40,
  folder_path: 28,
  from_path: 44,
  to_path: 44,
  role: 18,
};

/**
 * Declares the sheet's data as one Excel table in A1, covering every row up to `lastRow`.
 * Existing cells keep their exact value and position: the table is written over the same values.
 * `sampleRows` is only used for a brand-new sheet.
 */
export function writeTable(
  ws: ExcelJS.Worksheet,
  def: TableDef,
  headers: string[],
  lastRow: number,
  sampleRows?: Row[],
) {
  for (const table of ws.getTables() as unknown as { table?: { name?: string } }[]) {
    const name = table.table?.name;
    if (name) ws.removeTable(name);
  }
  let values: ExcelJS.CellValue[][];
  if (sampleRows?.length) {
    values = sampleRows.map((row) => headers.map((h) => row[h] ?? null));
  } else {
    values = [];
    for (let r = 2; r <= Math.max(lastRow, 2); r++) {
      values.push(headers.map((_, i) => ws.getCell(r, i + 1).value ?? null));
    }
  }
  ws.addTable({
    name: excelTableName(def.name),
    ref: "A1",
    headerRow: true,
    style: { theme: "TableStyleLight1", showRowStripes: false },
    columns: headers.map((name) => ({ name, filterButton: true })),
    rows: values,
  });
  headers.forEach((header, i) => {
    const column = ws.getColumn(i + 1);
    if (!column.width || column.width < 12) column.width = COLUMN_WIDTHS[header] ?? 28;
  });
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

/** Header names by position; a blank header inside the table gets a placeholder name, as Excel does. */
export const tableHeaders = (headers: string[]) => {
  const used = new Set<string>();
  return headers.map((header, i) => {
    let name = header || `Column${i + 1}`;
    while (used.has(name.toLowerCase())) name = `${name}_${i + 1}`;
    used.add(name.toLowerCase());
    return name;
  });
};

function tableRange(ws: ExcelJS.Worksheet): { lastRow: number; lastCol: number } | undefined {
  const table = ws.getTables()[0] as unknown as { table?: { tableRef?: string; ref?: string } } | undefined;
  const ref = table?.table?.tableRef;
  if (!ref) return undefined;
  const end = ref.split(":")[1];
  if (!end) return undefined;
  const match = /^([A-Z]+)(\d+)$/.exec(end);
  if (!match?.[1] || !match[2]) return undefined;
  const lastCol = [...match[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  return { lastRow: Number(match[2]), lastCol };
}

/**
 * Adds missing sheets and columns, after renaming those of the first version. Nothing is ever removed: existing columns and rows are kept, in place.
 * Sample rows are only written into an empty workbook.
 */
export function setupWorkbook(wb: ExcelJS.Workbook, options: { sampleData: boolean }) {
  const wasEmpty = analyzeWorkbook(wb).isEmpty;
  convertWorkbook(wb);
  for (const def of TABLES) {
    let ws = findSheet(wb, def.name);
    if (!ws) ws = wb.addWorksheet(def.name);
    const content = readSheet(ws);
    const fresh = content.headers.length === 0 && content.rows.length === 0;
    const headers = tableHeaders(content.headers);
    for (const column of def.columns) if (!headers.includes(column)) headers.push(column);
    const range = tableRange(ws);
    const lastRow = Math.max(content.lastRow, range?.lastRow ?? 0);
    const tableOk = range && range.lastCol === headers.length && range.lastRow >= content.lastRow;
    const sample = fresh && wasEmpty && options.sampleData ? SAMPLE_DATA[def.name] : undefined;
    if (!tableOk || headers.length !== content.headers.length || sample) writeTable(ws, def, headers, lastRow, sample);
  }
  if (wasEmpty) {
    // Drop the blank default sheet ("Sheet1") a new Excel file comes with.
    for (const ws of [...wb.worksheets]) {
      if (!(ws.name.toLowerCase() in TABLE_BY_NAME) && sheetIsBlank(ws)) wb.removeWorksheet(ws.id);
    }
  }
  // Put the catalog sheets first, in schema order.
  const order = new Map(TABLES.map((t, i) => [t.name, i]));
  const sorted = [...wb.worksheets].sort(
    (a, b) =>
      (order.get(a.name.toLowerCase() as TableName) ?? 99) - (order.get(b.name.toLowerCase() as TableName) ?? 99),
  );
  sorted.forEach((ws, i) => {
    (ws as unknown as { orderNo: number }).orderNo = i;
  });
}

/** Fixes tables that no longer cover all the rows typed below them. Values are untouched. */
function repairTableRanges(wb: ExcelJS.Workbook): boolean {
  let changed = false;
  for (const def of TABLES) {
    const ws = findSheet(wb, def.name);
    if (!ws) continue;
    const content = readSheet(ws);
    const range = tableRange(ws);
    if (!range || range.lastRow < content.lastRow || range.lastCol !== content.headers.length) {
      if (def.columns.every((c) => content.headers.includes(c))) {
        writeTable(ws, def, tableHeaders(content.headers), Math.max(content.lastRow, range?.lastRow ?? 0));
        changed = true;
      }
    }
  }
  return changed;
}

// ─── Formatting ───────────────────────────────────────────────────────────────

const normalizeHex = (hex: string) => {
  const clean = hex.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(clean))
    return [...clean]
      .map((c) => c + c)
      .join("")
      .toUpperCase();
  return /^[0-9a-f]{6}$/i.test(clean) ? clean.toUpperCase() : undefined;
};

export const isDarkColor = (hex: string) => {
  const n = Number.parseInt(hex, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b < 150;
};

/** Level-1 colors: table → name → RRGGBB. */
function colorMaps(data: CatalogData) {
  const maps: Record<string, Map<string, string>> = {};
  for (const table of Object.values(COLORED_COLUMNS)) {
    const map = new Map<string, string>();
    for (const row of data[table]) {
      const hex = normalizeHex(row[COLOR_COLUMN] ?? "");
      const name = row[nameColumn(table)];
      if (hex && name) map.set(name, hex);
    }
    maps[table] = map;
  }
  return maps;
}

const thin = { style: "thin", color: { argb: BORDER_COLOR } } as const;
const BORDER: Partial<ExcelJS.Borders> = { top: thin, left: thin, bottom: thin, right: thin };
const NO_FILL: ExcelJS.Fill = { type: "pattern", pattern: "none" };
const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

const fillKey = (fill?: ExcelJS.Fill) => {
  if (fill?.type !== "pattern" || fill.pattern === "none") return "none";
  return `${fill.pattern}:${(fill.fgColor as { argb?: string } | undefined)?.argb ?? "?"}`;
};
const borderKey = (border?: Partial<ExcelJS.Borders>) =>
  (["top", "left", "bottom", "right"] as const)
    .map((side) => `${border?.[side]?.style ?? ""}:${(border?.[side]?.color as { argb?: string })?.argb ?? ""}`)
    .join("|");
const fontKey = (font?: Partial<ExcelJS.Font>) =>
  `${font?.bold ? "b" : ""}:${(font?.color as { argb?: string } | undefined)?.argb ?? ""}`;

/** Applies a style only when it differs, on a fresh style object (ExcelJS shares style objects between cells). */
function styleCell(cell: ExcelJS.Cell, fill: ExcelJS.Fill, font: Partial<ExcelJS.Font>): boolean {
  const current = cell.style ?? {};
  if (
    fillKey(current.fill) === fillKey(fill) &&
    borderKey(current.border) === borderKey(BORDER) &&
    fontKey(current.font) === fontKey(font) &&
    current.alignment?.vertical === "top"
  ) {
    return false;
  }
  const { color: _color, bold: _bold, ...restFont } = current.font ?? {};
  cell.style = {
    ...current,
    fill,
    border: BORDER,
    font: { ...restFont, ...font },
    alignment: { ...current.alignment, vertical: "top" },
  };
  return true;
}

const columnLetter = (index: number) => {
  let n = index;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
};

/** The identifier Power BI gives a report, a page or a visual, read in the url. One already there is kept. */
function fillIds(wb: ExcelJS.Workbook): boolean {
  let changed = false;
  for (const { name, idColumn } of TABLES) {
    const ws = idColumn ? findSheet(wb, name) : undefined;
    if (!ws || !idColumn) continue;
    const { headers, rows, numbers } = readSheet(ws);
    const col = headers.indexOf(idColumn) + 1;
    if (!col) continue;
    rows.forEach((row, i) => {
      const id = !row[idColumn] && parseLink(row.url)?.[name as "report" | "page" | "visual"];
      if (!id) return;
      ws.getCell(numbers[i] as number, col).value = id;
      changed = true;
    });
  }
  return changed;
}

/**
 * Header in light blue, borders on every cell, level-1 names filled with their color,
 * and a dropdown list on every `*_name` column that points to another sheet.
 * Returns true when anything changed, so the file is only written when needed.
 */
export function formatWorkbook(wb: ExcelJS.Workbook): boolean {
  let changed = repairTableRanges(wb);
  if (fillIds(wb)) changed = true;
  const data = readCatalogData(wb);
  const colors = colorMaps(data);

  for (const def of TABLES) {
    const ws = findSheet(wb, def.name);
    if (!ws) continue;
    const { headers } = readSheet(ws);
    const lastRow = Math.max(tableRange(ws)?.lastRow ?? 1, 2);

    headers.forEach((header, i) => {
      const col = i + 1;
      if (styleCell(ws.getCell(1, col), solid(HEADER_FILL), { bold: true })) changed = true;

      const colorTable = header === COLOR_COLUMN ? def.name : COLORED_COLUMNS[header];
      for (let r = 2; r <= lastRow; r++) {
        const cell = ws.getCell(r, col);
        const text = cellText(cell.value);
        const hex = colorTable
          ? header === COLOR_COLUMN
            ? normalizeHex(text)
            : colors[colorTable]?.get(text)
          : undefined;
        const fill = hex ? solid(`FF${hex}`) : NO_FILL;
        const font = hex ? { color: { argb: isDarkColor(hex) ? "FFFFFFFF" : "FF000000" } } : {};
        if (styleCell(cell, fill, font)) changed = true;
      }

      // Dropdown lists: fixed values for status and relation types, the other sheet's names for references.
      const ownLetter = columnLetter(col);
      const address = `${ownLetter}2:${ownLetter}${VALIDATION_ROWS}`;
      const literal = header === "type" ? TYPES[def.name] : LITERAL_LISTS[header];
      const target = referencedTable(header);
      let formula: string | undefined;
      let message = "";
      if (literal) {
        formula = `"${literal.join(",")}"`;
        message = `Pick one of: ${literal.join(", ")}.`;
      } else if (target && target !== def.name) {
        const targetSheet = findSheet(wb, target);
        const targetIndex = targetSheet ? readSheet(targetSheet).headers.indexOf(nameColumn(target)) : -1;
        if (targetSheet && targetIndex >= 0) {
          const letter = columnLetter(targetIndex + 1);
          formula = `'${targetSheet.name}'!$${letter}$2:$${letter}$${VALIDATION_ROWS}`;
          message = `Pick a value from the ${target} sheet.`;
        }
      }
      if (!formula) return;
      const model = validations(ws).model;
      const existing = model[`${ownLetter}2`] ?? model[address];
      if (existing?.type === "list" && existing.formulae?.[0]?.replace(/^=/, "") === formula) return;
      // Drop the per-cell entries ExcelJS expanded on load for this column, then add one range.
      for (const key of Object.keys(model)) {
        const match = /^([A-Z]+)(\d+)(?::|$)/.exec(key);
        if (match?.[1] === ownLetter) delete model[key];
      }
      validations(ws).add(address, {
        type: "list",
        allowBlank: true,
        formulae: [formula],
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "Unknown value",
        error: message,
      });
      changed = true;
    });
  }
  return changed;
}

// ─── I/O ─────────────────────────────────────────────────────────────────────

export async function loadWorkbook(buffer: ArrayBuffer): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  if (buffer.byteLength > 0) await wb.xlsx.load(buffer);
  return wb;
}

/**
 * ExcelJS expands every validation range to single cells on load, and its writer can then emit
 * overlapping ranges (it sorts "A10" before "A2"), which Excel reports as a corrupted file.
 * Merge them back into one range per column run before writing.
 */
function collapseValidations(ws: ExcelJS.Worksheet) {
  const model = validations(ws).model;
  const groups = new Map<string, { col: string; rows: number[]; validation: ExcelJS.DataValidation }>();
  const ranges: Record<string, ExcelJS.DataValidation> = {};
  for (const [key, validation] of Object.entries(model)) {
    if (!validation) continue;
    const match = /^([A-Z]+)(\d+)$/.exec(key);
    if (!match?.[1] || !match[2]) {
      ranges[key] = validation;
      continue;
    }
    const id = `${match[1]}|${JSON.stringify(validation)}`;
    const group = groups.get(id) ?? { col: match[1], rows: [], validation };
    group.rows.push(Number(match[2]));
    groups.set(id, group);
  }
  for (const { col, rows, validation } of groups.values()) {
    rows.sort((a, b) => a - b);
    let start = rows[0] ?? 0;
    let prev = start;
    for (const row of [...rows.slice(1), Number.NaN]) {
      if (row === prev + 1) {
        prev = row;
        continue;
      }
      ranges[start === prev ? `${col}${start}` : `${col}${start}:${col}${prev}`] = validation;
      start = row;
      prev = row;
    }
  }
  validations(ws).model = ranges;
}

export async function saveWorkbook(wb: ExcelJS.Workbook): Promise<ArrayBuffer> {
  for (const ws of wb.worksheets) collapseValidations(ws);
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export function createWorkbook(options: { sampleData: boolean }): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Datacatalog";
  setupWorkbook(wb, options);
  formatWorkbook(wb);
  return wb;
}
