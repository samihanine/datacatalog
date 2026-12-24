import type { Found, FoundDataset, FoundReport } from "@shared/import";
import { datasetUrl, linkUrl, parseDatasetLink, parseLink } from "@shared/links";
import { checkReport, draftRows } from "./check";
import type { Row } from "./excel";
import { fieldRows } from "./field-relations";
import { COLOR_PALETTE } from "./fields";
import type { Catalog, Entity } from "./model";
import {
  COLOR_COLUMN,
  DEFAULT_FLAG,
  DEFAULT_RELIABILITY,
  DEFAULT_STATUS,
  type ScopeId,
  type TableName,
} from "./schema";

export type Rows = Partial<Record<TableName, Row[]>>;

/** An Excel cell holds 32,767 characters. */
const CELL = 32_767;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The element of the catalog that already describes a report or a semantic model: by its address, else by its name. */
export function existing(catalog: Catalog, found: Found, name: string): Entity | undefined {
  const roots = catalog.roots[found.kind === "report" ? "usage" : "dictionary"];
  const idOf = (entity: Entity) =>
    found.kind === "report" ? parseLink(entity.url)?.report : parseDatasetLink(entity.url)?.dataset;
  const id = found.kind === "report" ? found.link.report : found.link.dataset;
  return roots.find((entity) => idOf(entity) === id) ?? roots.find((entity) => same(entity.name, name));
}

/** The first color no element of the scope has. */
const freeColor = (catalog: Catalog, scope: ScopeId) => {
  const taken = new Set(catalog.roots[scope].map((entity) => entity.color?.toUpperCase()));
  return (
    COLOR_PALETTE.find((color) => !taken.has(color.toUpperCase())) ??
    COLOR_PALETTE[catalog.roots[scope].length % COLOR_PALETTE.length] ??
    ""
  );
};

/**
 * The rows that describe what was found, their texts empty: names, addresses, folders and formulas come from Power BI,
 * the descriptions and the rules are for people to write. What the catalog already has is left out, so the same
 * address can be given again after a change in Power BI.
 */
export function importRows(catalog: Catalog, found: Found, name: string, withHidden = false): Rows {
  const known = existing(catalog, found, name);
  return found.kind === "report"
    ? reportRows(catalog, found, known, name, withHidden)
    : datasetRows(catalog, found, known, name, withHidden);
}

function reportRows(catalog: Catalog, found: FoundReport, known: Entity | undefined, name: string, hidden: boolean) {
  const report = known ?? { name: name.trim(), children: [] };
  const { pages } = checkReport(
    report,
    found.pages.filter((page) => hidden || !page.hidden),
  );
  const all = new Set(pages.flatMap((page) => [page.id, ...page.visuals.map((visual) => visual.id)]));
  const rows: Rows = draftRows(report, found.link, pages, all);
  const relations = fieldRows(catalog, report, found, rows).rows;
  if (relations.length) rows.relation = relations;
  if (known) return rows;
  const url = linkUrl({ ...found.link, page: undefined, visual: undefined });
  return { report: [draft({ report_name: report.name, url, [COLOR_COLUMN]: freeColor(catalog, "usage") })], ...rows };
}

function datasetRows(catalog: Catalog, found: FoundDataset, known: Entity | undefined, name: string, hidden: boolean) {
  const dataset_name = known?.name ?? name.trim();
  const has = (parent: Entity | undefined, table: TableName, childName: string) =>
    parent?.children.find((child) => child.table === table && same(child.name, childName));
  const shown = <T extends { hidden: boolean }>(items: T[]) => items.filter((item) => hidden || !item.hidden);
  const rows: Rows = {};
  const add = (table: TableName, row: Row) => {
    rows[table] = [...(rows[table] ?? []), draft({ dataset_name, ...row })];
  };
  if (!known) add("dataset", { url: datasetUrl(found.link), [COLOR_COLUMN]: freeColor(catalog, "dictionary") });
  for (const table of shown(found.tables)) {
    const columns = shown(table.columns);
    const entity = has(known, "table", table.name);
    // A table that only holds measures has nothing to describe: the measures are under the dataset.
    if (!entity && !columns.length) continue;
    const table_name = entity?.name ?? table.name;
    if (!entity) add("table", { table_name });
    for (const column of columns)
      if (!has(entity, "column", column.name)) add("column", { table_name, column_name: column.name });
  }
  for (const measure of shown(found.measures))
    if (!has(known, "measure", measure.name))
      add("measure", {
        measure_name: measure.name,
        folder_path: measure.folder,
        formula: measure.formula.slice(0, CELL),
      });
  return rows;
}

const draft = (row: Row): Row => ({
  status: DEFAULT_STATUS,
  reliability: DEFAULT_RELIABILITY,
  flag: DEFAULT_FLAG,
  ...row,
});
