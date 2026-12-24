import { linkCards } from "@shared/guide";
import { describe, expect, it } from "vitest";
import { buildCatalog, contentOf, placeOf, topOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { SAMPLE_DATA } from "@/catalog/sample-data";
import { peopleOf } from "./people";

const ID = "11111111-2222-4333-8444-555555555555";
const url = `https://app.powerbi.com/groups/me/reports/${ID}`;

describe("the slides of a collection", () => {
  it("links to every report once, then to the other pages", () => {
    const cards = linkCards({
      reports: [{ name: "Sales", description: "What we sell.\n\n- details", url }],
      resources: `### Sales guide\n[Open](${url}/page1)\n\n### Data overview\nRefresh times.\n[Open](https://example.com)`,
    });
    expect(cards).toEqual([
      { title: "Sales", body: "What we sell.", url },
      { title: "Data overview", body: "Refresh times.", url: "https://example.com" },
    ]);
  });

  it("reads people, their role and their picture", () => {
    const people = peopleOf("![](images/ada.png)\n**Ada** – Head\n- **Bob**: Europe");
    expect(people?.map(({ name, photo }) => [name, photo])).toEqual([
      ["Ada", "ada.png"],
      ["Bob", undefined],
    ]);
    expect(people?.[1]?.role[0]?.runs[0]?.text).toBe("Europe");
    expect(peopleOf("Write to the data team.")).toBeUndefined();
  });
});

describe("the collections in Usage", () => {
  const catalog = buildCatalog(SAMPLE_DATA);
  it("hold their reports, and the reports without one come after", () => {
    const top = topOf(catalog, "usage");
    const [collection] = catalog.roots.collections;
    if (!collection) throw new Error("no collection in the sample");
    expect(top[0]).toBe(collection);
    expect(top.slice(1).every((report) => report.table === "report" && !report.collection)).toBe(true);
    const [report] = contentOf(catalog, collection);
    expect(report && placeOf(report)).toEqual([collection, report]);
    expect(linkTo(collection)).toEqual({ params: { scope: "usage" }, search: { collection: collection.name } });
  });
});
