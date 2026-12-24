import type ExcelJS from "exceljs";
import { findSheet, type Row, readSheet, tableHeaders, writeTable } from "./excel";
import { type Entity, pathOf, pathString, splitSynonyms } from "./model";
import {
  DEFAULT_FLAG,
  DEFAULT_RELIABILITY,
  DEFAULT_STATUS,
  PATH_SEPARATOR,
  pathColumns,
  TABLE_BY_NAME,
  type TableName,
  tablesOf,
} from "./schema";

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

/** The columns that hold a path: [dataset_name, table_name, column_name] → the three names. */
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
  editTable(wb, table, {
    append: [{ status: DEFAULT_STATUS, reliability: DEFAULT_RELIABILITY, flag: DEFAULT_FLAG, ...values }],
  });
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
  const { idColumn } = TABLE_BY_NAME[entity.table];
  // The identifier follows a new address: left empty, it is read again from it (see `formatWorkbook`).
  const moved = idColumn && values.url !== undefined && values.url !== (entity.row.url ?? "") ? { [idColumn]: "" } : {};
  const newPath = [...(newParent ? namesOf(newParent) : oldPath.slice(0, -1)), newName];

  let done = false; // duplicated rows: only the first one is the element the catalog shows
  editTable(wb, entity.table, {
    update: {
      where: (row) => {
        if (done || !matchPath(row, columns, oldPath)) return false;
        done = true;
        return true;
      },
      set: () => ({ ...values, ...moved, ...pathValues(entity.table, newPath) }),
    },
  });

  if (newPath.join("\u241F") === oldPath.join("\u241F")) return;
  if (entity.table === "collection") setCollection(wb, entity.name, newName);
  const lower = tablesOf(entity.scope).filter((table) => (TABLE_BY_NAME[table].level ?? 0) > entity.level);
  for (const table of lower) {
    editTable(wb, table, {
      update: {
        where: (row) => matchPath(row, columns, oldPath),
        set: () => pathValues(entity.table, newPath),
      },
    });
  }

  // Relations point to elements by type and path: rewrite the path of this element and of everything under it.
  const oldString = oldPath.join(PATH_SEPARATOR);
  const newString = newPath.join(PATH_SEPARATOR);
  const lowerTables = new Set<string>([entity.table, ...lower]);
  const rewrite = (type: string, path: string) => {
    if (!lowerTables.has(type)) return path;
    if (type === entity.table && path === oldString) return newString;
    return path.startsWith(`${oldString}${PATH_SEPARATOR}`) ? `${newString}${path.slice(oldString.length)}` : path;
  };
  editTable(wb, "relation", {
    update: {
      where: (row) =>
        rewrite(row.from_type ?? "", row.from_path ?? "") !== row.from_path ||
        rewrite(row.to_type ?? "", row.to_path ?? "") !== row.to_path,
      set: (row) => ({
        from_path: rewrite(row.from_type ?? "", row.from_path ?? ""),
        to_path: rewrite(row.to_type ?? "", row.to_path ?? ""),
      }),
    },
  });
}

/** The reports of a collection follow its new name, or lose it. */
const setCollection = (wb: ExcelJS.Workbook, from: string, to: string) =>
  editTable(wb, "report", {
    update: { where: (row) => row.collection_name === from, set: () => ({ collection_name: to }) },
  });

const descendants = (entity: Entity): Entity[] => [entity, ...entity.children.flatMap(descendants)];

/** What deleting an element removes, to tell the user before they confirm. */
export function deletionImpact(entity: Entity, linkCount: (leaf: Entity) => number) {
  const all = descendants(entity);
  return {
    elements: all.length,
    descendants: all.length - 1,
    links: all.reduce((n, e) => n + linkCount(e), 0),
  };
}

/** Deletes an element, everything under it and every relation that points to any of them. */
export function deleteEntity(wb: ExcelJS.Workbook, entity: Entity) {
  const all = descendants(entity);
  const gone = (table: TableName) => (row: Row) =>
    all.some((e) => e.table === table && matchPath(row, pathColumns(e.table), namesOf(e)));
  for (const table of new Set(all.map((e) => e.table))) editTable(wb, table, { remove: gone(table) });
  if (entity.table === "collection") setCollection(wb, entity.name, "");
  const ids = new Set(all.map((e) => `${e.table}|${pathString(e)}`));
  editTable(wb, "relation", {
    remove: (row) => ids.has(`${row.from_type}|${row.from_path}`) || ids.has(`${row.to_type}|${row.to_path}`),
  });
}

const sideOf = (e: Entity) => ({ type: e.table, path: pathString(e) });

/** Adds relations from one element to others, skipping the ones that already exist (in either direction). */
export function addRelations(wb: ExcelJS.Workbook, from: Entity, targets: Entity[], role = "") {
  const ws = findSheet(wb, "relation");
  if (!ws) throw new Error('The "relation" sheet is missing.');
  const rows = readSheet(ws).rows;
  const a = sideOf(from);
  const exists = (b: ReturnType<typeof sideOf>) =>
    rows.some(
      (r) =>
        (r.from_type === a.type && r.from_path === a.path && r.to_type === b.type && r.to_path === b.path) ||
        (r.to_type === a.type && r.to_path === a.path && r.from_type === b.type && r.from_path === b.path),
    );
  const append = targets
    .map(sideOf)
    .filter((b) => !exists(b))
    .map((b) => ({
      from_type: a.type,
      from_path: a.path,
      to_type: b.type,
      to_path: b.path,
      role,
      status: DEFAULT_STATUS,
      reliability: DEFAULT_RELIABILITY,
      flag: DEFAULT_FLAG,
    }));
  if (append.length) editTable(wb, "relation", { append });
}

/** Adds names to the synonyms of columns and measures, in both languages: they are the words of the reports. */
export function addSynonyms(wb: ExcelJS.Workbook, list: { entity: Entity; names: string[] }[]) {
  const keyOf = (table: TableName, row: Row) => JSON.stringify(pathColumns(table).map((column) => row[column] ?? ""));
  for (const table of ["column", "measure"] as const) {
    const names = new Map(
      list
        .filter(({ entity }) => entity.table === table)
        .map((item) => [keyOf(table, pathValues(table, namesOf(item.entity))), item.names]),
    );
    if (!names.size) continue;
    const add = (text: string | undefined, more: string[]) => {
      const known = splitSynonyms(text);
      const fresh = more.filter((name) => !known.some((word) => word.toLowerCase() === name.toLowerCase()));
      return [...known, ...fresh].join(", ");
    };
    editTable(wb, table, {
      update: {
        where: (row) => names.has(keyOf(table, row)),
        set: (row) => {
          const more = names.get(keyOf(table, row)) ?? [];
          return { fr_synonyms: add(row.fr_synonyms, more), en_synonyms: add(row.en_synonyms, more) };
        },
      },
    });
  }
}

/** Removes the relation between two elements, whichever way it was written. */
export function removeRelation(wb: ExcelJS.Workbook, one: Entity, other: Entity) {
  const a = sideOf(one);
  const b = sideOf(other);
  editTable(wb, "relation", {
    remove: (r) =>
      (r.from_type === a.type && r.from_path === a.path && r.to_type === b.type && r.to_path === b.path) ||
      (r.to_type === a.type && r.to_path === a.path && r.from_type === b.type && r.from_path === b.path),
  });
}

/** A cell of Excel holds 32,767 characters at most. */
const IMAGE_PART = 30_000;

/** The picture of that name leaves the workbook. */
export const deleteImage = (wb: ExcelJS.Workbook, name: string) => saveImage(wb, name, "");

/** Keeps a picture (a PNG, in base64) in the workbook, in the place of the one with the same name. */
export function saveImage(wb: ExcelJS.Workbook, name: string, base64: string) {
  const parts = base64.match(new RegExp(`.{1,${IMAGE_PART}}`, "g")) ?? [];
  editTable(wb, "image", {
    remove: (row) => row.image_name === name,
    append: parts.map((data, i) => ({ image_name: name, part: String(i + 1), data })),
  });
}
