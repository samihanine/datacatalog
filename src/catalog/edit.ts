import type ExcelJS from "exceljs";
import { findSheet, type Row, readSheet, tableHeaders, writeTable } from "./excel";
import type { Entity } from "./model";
import { nameColumn, TABLE_BY_NAME, type TableName } from "./schema";

/**
 * Row-level edits of the workbook, used by the editor. Structure and formatting are left to `formatWorkbook`,
 * which the caller runs afterwards (colors follow the new data, the table ranges are repaired).
 */

interface RowEdits {
  /** Replace these columns of every row the predicate accepts. */
  update?: { where: (row: Row) => boolean; set: (row: Row) => Row };
  remove?: (row: Row) => boolean;
  append?: Row[];
}

function editTable(wb: ExcelJS.Workbook, table: TableName, edits: RowEdits): number {
  const ws = findSheet(wb, table);
  if (!ws) throw new Error(`The "${table}" sheet is missing.`);
  const content = readSheet(ws);
  const headers = tableHeaders(content.headers);
  let touched = 0;

  // Excel tables are declared again at the end, once the rows are final.
  for (const t of ws.getTables() as unknown as { table?: { name?: string } }[]) {
    if (t.table?.name) ws.removeTable(t.table.name);
  }

  const write = (r: number, values: Row) => {
    headers.forEach((header, i) => {
      if (header in values) ws.getCell(r, i + 1).value = values[header] ? values[header] : null;
    });
  };

  const removals: number[] = [];
  content.rows.forEach((row, i) => {
    const r = content.numbers[i] as number;
    if (edits.remove?.(row)) {
      removals.push(r);
    } else if (edits.update?.where(row)) {
      write(r, edits.update.set(row));
      touched++;
    }
  });
  for (const r of removals.sort((a, b) => b - a)) ws.spliceRows(r, 1);
  touched += removals.length;

  let lastRow = readSheet(ws).lastRow;
  for (const row of edits.append ?? []) {
    lastRow++;
    write(lastRow, row);
    touched++;
  }
  writeTable(ws, TABLE_BY_NAME[table], headers, lastRow);
  return touched;
}

const keyOf = (table: TableName, row: Row) => row[nameColumn(table)] ?? "";

/** Appends a row. Columns missing from `values` stay empty. */
export function addEntity(wb: ExcelJS.Workbook, table: TableName, values: Row) {
  editTable(wb, table, { append: [values] });
}

/** Appends many rows to a table in one pass. */
export function addEntities(wb: ExcelJS.Workbook, table: TableName, rows: Row[]) {
  if (rows.length) editTable(wb, table, { append: rows });
}

/**
 * Updates an element. Renaming it also renames every reference to it (children, links),
 * and moving a category or a table under another parent keeps its children's level-1 column in step.
 */
export function updateEntity(wb: ExcelJS.Workbook, entity: Entity, values: Row) {
  const column = nameColumn(entity.table);
  const oldName = entity.name;
  const newName = values[column] ?? oldName;

  let done = false; // duplicated names: only the first row is the one the catalog shows
  editTable(wb, entity.table, {
    update: {
      where: (row) => {
        if (done || keyOf(entity.table, row) !== oldName) return false;
        done = true;
        return true;
      },
      set: () => values,
    },
  });

  if (newName !== oldName) {
    for (const def of Object.values(TABLE_BY_NAME)) {
      if (def.name === entity.table || !def.columns.includes(column)) continue;
      editTable(wb, def.name, {
        update: { where: (row) => row[column] === oldName, set: () => ({ [column]: newName }) },
      });
    }
  }

  // A term stores its domain next to its category: keep it in step when a category moves.
  const moved = values.domain_name;
  if (entity.table === "category" && moved && moved !== entity.parent?.name) {
    editTable(wb, "term", {
      update: { where: (row) => row.category_name === newName, set: () => ({ domain_name: moved }) },
    });
  }
}

const descendants = (entity: Entity): Entity[] => [entity, ...entity.children.flatMap(descendants)];

/** What deleting an element removes, to tell the user before they confirm. */
export function deletionImpact(entity: Entity, linkCount: (leaf: Entity) => number) {
  const all = descendants(entity);
  return {
    elements: all.length,
    descendants: all.length - 1,
    links: all.filter((e) => e.level === 3 || e.table === "section").reduce((n, e) => n + linkCount(e), 0),
  };
}

/** Deletes an element, everything under it and every link that points to any of them. */
export function deleteEntity(wb: ExcelJS.Workbook, entity: Entity) {
  const byTable = new Map<TableName, Set<string>>();
  for (const e of descendants(entity)) {
    const names = byTable.get(e.table) ?? new Set<string>();
    names.add(e.name);
    byTable.set(e.table, names);
  }
  for (const [table, names] of byTable) {
    editTable(wb, table, { remove: (row) => names.has(keyOf(table, row)) });
  }
  for (const relation of ["section_term", "section_field"] as const) {
    editTable(wb, relation, {
      remove: (row) =>
        [...byTable].some(([table, names]) => {
          const column = nameColumn(table);
          return TABLE_BY_NAME[relation].columns.includes(column) && names.has(row[column] ?? "");
        }),
    });
  }
}

/** Makes the links of `fixed` (a section, a term or a field) to the `other` table equal to `names`. */
export function setLinks(
  wb: ExcelJS.Workbook,
  relation: "section_term" | "section_field",
  fixed: { table: TableName; name: string },
  other: TableName,
  names: string[],
) {
  const fixedColumn = nameColumn(fixed.table);
  const otherColumn = nameColumn(other);
  const wanted = new Set(names);
  const ws = findSheet(wb, relation);
  if (!ws) throw new Error(`The "${relation}" sheet is missing.`);
  const existing = new Set(
    readSheet(ws)
      .rows.filter((row) => row[fixedColumn] === fixed.name)
      .map((row) => row[otherColumn] ?? ""),
  );
  editTable(wb, relation, {
    remove: (row) => row[fixedColumn] === fixed.name && !wanted.has(row[otherColumn] ?? ""),
    append: names
      .filter((name) => !existing.has(name))
      .map((name) => ({ [fixedColumn]: fixed.name, [otherColumn]: name })),
  });
}

/** Values that are derived from the parent rather than typed: a term's domain follows its category. */
export function withDerived(
  table: TableName,
  values: Row,
  parentOf: (table: TableName, name: string) => Entity | undefined,
): Row {
  if (table !== "term") return values;
  const category = parentOf("category", values.category_name ?? "");
  return { ...values, domain_name: category?.parent?.name ?? values.domain_name ?? "" };
}
