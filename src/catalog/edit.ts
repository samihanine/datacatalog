import type ExcelJS from "exceljs";
import { findSheet, type Row, readSheet, tableHeaders, writeTable } from "./excel";
import { type Entity, pathOf } from "./model";
import { pathColumns, SCOPE_BY_ID, TABLE_BY_NAME, type TableName } from "./schema";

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

const namesOf = (entity: Entity) => pathOf(entity).map((e) => e.name);

/** The columns that hold a path: [dataset_name, table_name, field_name] → the three names. */
const pathValues = (table: TableName, path: string[]): Row =>
  Object.fromEntries(pathColumns(table).map((column, i) => [column, path[i] ?? ""]));

/** The row describes the element at `path`. Ancestors may be blank in files written before paths were stored. */
const matchPath = (row: Row, columns: string[], path: string[]) =>
  columns.length > 0 &&
  columns.every((column, i) =>
    i < columns.length - 1 ? !row[column] || row[column] === path[i] : row[column] === path[i],
  );

/** Appends many rows to a table in one pass. */
export function addEntities(wb: ExcelJS.Workbook, table: TableName, rows: Row[]) {
  if (rows.length) editTable(wb, table, { append: rows });
}

/** Appends a row. Columns missing from `values` stay empty. */
export function addEntity(wb: ExcelJS.Workbook, table: TableName, values: Row) {
  editTable(wb, table, { append: [values] });
}

/** The path columns of a new element: its parent's whole path. */
export const derivedColumns = (parent?: Entity): Row => {
  if (!parent) return {};
  return pathValues(parent.table, namesOf(parent));
};

/**
 * Updates an element. `values` holds the edited columns; `newParent` is given when it moves.
 * Renaming or moving it also rewrites the path stored in its descendants and in the links that point to it.
 */
export function updateEntity(wb: ExcelJS.Workbook, entity: Entity, values: Row, newParent?: Entity) {
  const columns = pathColumns(entity.table);
  const oldPath = namesOf(entity);
  const ownColumn = columns[columns.length - 1] as string;
  const newName = values[ownColumn] ?? entity.name;
  const newPath = [...(newParent ? namesOf(newParent) : oldPath.slice(0, -1)), newName];

  let done = false; // duplicated rows: only the first one is the element the catalog shows
  editTable(wb, entity.table, {
    update: {
      where: (row) => {
        if (done || !matchPath(row, columns, oldPath)) return false;
        done = true;
        return true;
      },
      set: () => ({ ...values, ...pathValues(entity.table, newPath) }),
    },
  });

  if (newPath.join("\u241F") === oldPath.join("\u241F")) return;
  const scope = SCOPE_BY_ID[entity.scope];
  const lower = scope.levels.filter((_, i) => i + 1 > entity.level);
  const links = (["section_term", "section_field"] as const).filter((relation) =>
    columns.every((column) => TABLE_BY_NAME[relation].columns.includes(column)),
  );
  for (const table of [...lower, ...links]) {
    editTable(wb, table, {
      update: {
        where: (row) => matchPath(row, columns, oldPath),
        set: () => pathValues(entity.table, newPath),
      },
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
    links: all.filter((e) => e.level === 3).reduce((n, e) => n + linkCount(e), 0),
  };
}

/** Deletes an element, everything under it and every link that points to any of them. */
export function deleteEntity(wb: ExcelJS.Workbook, entity: Entity) {
  const all = descendants(entity);
  const gone = (table: TableName) => (row: Row) =>
    all.some((e) => {
      const columns = pathColumns(e.table);
      const isRelation = TABLE_BY_NAME[table].level === undefined;
      const applies = isRelation ? columns.every((c) => TABLE_BY_NAME[table].columns.includes(c)) : e.table === table;
      return applies && matchPath(row, columns, namesOf(e));
    });
  for (const table of new Set(all.map((e) => e.table))) editTable(wb, table, { remove: gone(table) });
  for (const relation of ["section_term", "section_field"] as const) {
    editTable(wb, relation, { remove: gone(relation) });
  }
}

/** Makes the links between `fixed` (a section, a term or a field) and the elements of `other` equal to `targets`. */
export function setLinks(
  wb: ExcelJS.Workbook,
  relation: "section_term" | "section_field",
  fixed: Entity,
  other: TableName,
  targets: Entity[],
) {
  const fixedColumns = pathColumns(fixed.table);
  const otherColumns = pathColumns(other);
  const fixedPath = namesOf(fixed);
  const ws = findSheet(wb, relation);
  if (!ws) throw new Error(`The "${relation}" sheet is missing.`);
  const mine = readSheet(ws).rows.filter((row) => matchPath(row, fixedColumns, fixedPath));
  const wanted = (row: Row) => targets.some((t) => matchPath(row, otherColumns, namesOf(t)));
  editTable(wb, relation, {
    remove: (row) => matchPath(row, fixedColumns, fixedPath) && !wanted(row),
    append: targets
      .filter((t) => !mine.some((row) => matchPath(row, otherColumns, namesOf(t))))
      .map((t) => ({ ...pathValues(fixed.table, fixedPath), ...pathValues(other, namesOf(t)) })),
  });
}
