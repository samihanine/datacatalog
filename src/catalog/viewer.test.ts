import { describe, expect, it } from "vitest";
import type { CatalogData } from "./excel";
import { buildCatalog } from "./model";
import { SAMPLE_DATA } from "./sample-data";
import { aboutReport, viewerSource } from "./viewer";

const sample = SAMPLE_DATA as CatalogData;
const name = "Sales Performance";
const [dataset = "", ...otherDatasets] = sample.dataset.map((row) => row.dataset_name ?? "");
/** The sample, its report related to the first dataset only. */
const data: CatalogData = {
  ...sample,
  relation: [
    ...sample.relation.filter((row) => row.from_type !== "report" || row.to_type !== "dataset"),
    { from_type: "report", from_path: name, to_type: "dataset", to_path: dataset },
  ],
};
const catalog = buildCatalog(data);
const report = catalog.roots.usage.find((entity) => entity.name === name);
if (!report) throw new Error("no sample report");
const read = (keys: Set<string>) => buildCatalog(viewerSource(data, keys).data as CatalogData);
const names = (entities: { name: string }[]) => entities.map((entity) => entity.name);

describe("the app exported for one report", () => {
  const file = read(aboutReport(catalog, report));

  it("has the report and its collection, not the other reports", () => {
    expect(names(file.roots.usage)).toEqual([name]);
    expect(file.roots.usage[0]?.collection?.name).toBe(report.collection?.name);
    expect(file.roots.usage[0]?.children.length).toBe(report.children.length);
  });

  it("has the whole glossary, and only the dataset of the report", () => {
    expect(names(file.roots.glossary)).toEqual(names(catalog.roots.glossary));
    expect(file.counts.term).toBe(catalog.counts.term);
    expect(otherDatasets.length).toBeGreaterThan(0);
    expect(names(file.roots.dictionary)).toEqual([dataset]);
  });

  it("has no relation to what is left out", () => {
    expect(file.issues).toEqual([]);
  });
});

describe("the whole catalog exported", () => {
  const roots = [...catalog.roots.usage, ...catalog.roots.glossary, ...catalog.roots.dictionary];

  it("has everything when everything is chosen", () => {
    expect(read(new Set(roots.map(({ key }) => key))).counts).toEqual(catalog.counts);
  });

  it("leaves out what is not chosen, without broken relations", () => {
    const file = read(new Set(catalog.roots.dictionary.map(({ key }) => key)));
    expect([file.roots.usage, file.roots.glossary, file.issues]).toEqual([[], [], []]);
    expect(names(file.roots.dictionary)).toEqual(names(catalog.roots.dictionary));
  });
});
