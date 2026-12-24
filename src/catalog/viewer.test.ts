import { describe, expect, it } from "vitest";
import type { CatalogData } from "./excel";
import { buildCatalog } from "./model";
import { SAMPLE_DATA } from "./sample-data";
import { viewerSource } from "./viewer";

const data = SAMPLE_DATA as CatalogData;
const report = buildCatalog(data).roots.usage[0];
if (!report) throw new Error("no sample report");

describe("the app exported for one report", () => {
  const other = { report_name: "Another report", collection_name: report.collection?.name ?? "" };
  const source = viewerSource(
    {
      ...data,
      report: [...data.report, other],
      relation: [
        ...data.relation,
        { from_type: "report", from_path: "Another report", to_type: "report", to_path: report.name },
      ],
    },
    report,
  );
  const catalog = buildCatalog(source.data as CatalogData);

  it("has the report and its collection, not the other reports", () => {
    expect(catalog.roots.usage.map(({ name }) => name)).toEqual([report.name]);
    expect(catalog.roots.usage[0]?.collection?.name).toBe(report.collection?.name);
    expect(catalog.roots.usage[0]?.children.length).toBe(report.children.length);
  });

  it("has the whole glossary and dictionary, and no relation to what is left out", () => {
    expect(source.data.term).toEqual(data.term);
    expect(source.data.column).toEqual(data.column);
    expect(catalog.issues).toEqual([]);
  });
});
