import { parseFilters, powerBiFilters } from "@shared/filters";
import { isFilterPicture, picturesOf, splitBlocks, withoutComments, zonesOf } from "@shared/guide";
import { datasetUrl, linkUrl, openUrl, parseDatasetLink, parseLink, splitUrls } from "@shared/links";
import { describe, expect, it } from "vitest";
import { matchPlaces } from "../server/places";
import { fitSize, paragraphs, tableOf } from "../server/text";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";

describe("Power BI addresses", () => {
  it("reads the forms Power BI gives, and writes one that opens the visual", () => {
    expect(parseLink(`https://app.powerbi.com/groups/me/apps/${A}/reports/${B}/p1?experience=power-bi`)).toMatchObject({
      app: A,
      report: B,
      page: "p1",
    });
    const shared = `https://app.powerbi.com/groups/${A}/reports/${B}/p1?pbi_source=shareVisual&visual=v1&height=10`;
    expect(parseLink(shared)).toMatchObject({ group: A, report: B, page: "p1", visual: "v1" });
    expect(openUrl(shared)).toBe(
      `https://app.powerbi.com/groups/${A}/reports/${B}/p1?pbi_source=shareVisual&visual=v1`,
    );
    expect(parseLink(linkUrl({ report: B, page: "p1", visual: "v1" }))).toMatchObject({ report: B, visual: "v1" });
  });
  it("tells a semantic model from a report", () => {
    const link = { dataset: B, group: A };
    expect(parseDatasetLink(datasetUrl(link))).toEqual(link);
    expect(parseDatasetLink(`https://app.powerbi.com/groups/me/datasets/${B}/details?x=1`)).toEqual({ dataset: B });
    expect(parseLink(datasetUrl(link))).toBeUndefined();
    expect(parseDatasetLink(linkUrl({ report: B, group: A }))).toBeUndefined();
    expect(parseDatasetLink(`https://example.org/datasets/${B}`)).toBeUndefined();
  });
  it("refuses another site, and splits a cell with several", () => {
    expect(parseLink(`https://powerbi.com.example.org/reports/${B}`)).toBeUndefined();
    expect(openUrl("javascript:alert(1)")).toBeUndefined();
    expect(splitUrls("https://a.com/1\nhttps://a.com/2, https://a.com/3")).toHaveLength(3);
  });
});

describe("filters", () => {
  it("reads lists, comparisons and quoted values", () => {
    const { filters, errors } = parseFilters('Zone[Name] = Europe, "Asia, Pacific"\nSales[Year] >= 2025\nnonsense');
    expect(filters.map((f) => [f.operator, f.values])).toEqual([
      ["=", ["Europe", "Asia, Pacific"]],
      [">=", [2025]],
    ]);
    expect(errors).toEqual(["nonsense"]);
    expect(powerBiFilters(filters)[0]).toMatchObject({ operator: "In", target: { table: "Zone", column: "Name" } });
  });
});

describe("texts of the guides", () => {
  it("cuts a text into titled blocks", () => {
    expect(splitBlocks("## Heads\n**Ann** – Europe")).toEqual({
      heading: "Heads",
      blocks: [{ title: "", body: "**Ann** – Europe" }],
    });
    // Several titles of the same level: none is the heading of the others.
    const { heading, blocks } = splitBlocks("## One\na\n## Two\nb");
    expect(heading).toBeUndefined();
    expect(blocks.map((block) => block.title)).toEqual(["One", "Two"]);
  });
  it("turns markdown into runs, lists and tables", () => {
    const [first, item] = paragraphs("A **bold** [link](https://a.com)\n\n- one\n  - two");
    expect(first?.runs.map((run) => [run.text, run.bold, run.url])).toEqual([
      ["A ", undefined, undefined],
      ["bold", true, undefined],
      [" ", undefined, undefined],
      ["link", undefined, "https://a.com"],
    ]);
    expect(item?.bullet).toBe(0);
    expect(paragraphs("[x](javascript:alert(1))")[0]?.runs[0]?.url).toBeUndefined();
    expect(tableOf("| V | D |\n|---|---|\n| 1 | 2 |")).toHaveLength(2);
  });
  it("shrinks a long text, and says when it cannot fit", () => {
    const long = paragraphs("word ".repeat(400));
    expect(fitSize(paragraphs("short"), 3, 1, 12, 6)).toEqual({ size: 12, fits: true });
    expect(fitSize(long, 3, 1, 12, 6)).toEqual({ size: 6, fits: false });
  });
});

describe("places of the visuals", () => {
  it("finds a grouped visual where it is drawn, not where Power BI says within its group", () => {
    const known = [{ id: "a", x: 0, y: 0, w: 100, h: 50 }];
    const { places, missing } = matchPlaces(known, [{ x: 300, y: 200, w: 100, h: 50, hx: 300, hy: 200 }]);
    expect(missing).toBe(0);
    expect(places.get("a")).toMatchObject({ x: 300, y: 200, w: 100, h: 50 });
  });
});

describe("the filters pane", () => {
  it("reads the frames written as comments, and hides them", () => {
    const text = "Choose a zone.\n<!-- zone 2 danger: 0.1, 0.2, 0.5, 0.25 -->\n<!-- zone 1: a, b -->";
    expect(zonesOf(text)).toEqual([{ picture: 2, type: "danger", x: 0.1, y: 0.2, w: 0.5, h: 0.25 }]);
    expect(withoutComments(text)).toBe("Choose a zone.");
  });

  it("knows the local pictures of a text and the default ones", () => {
    expect(picturesOf("![a](images/one.png) ![b](https://example.com/two.png)")).toEqual(["one.png"]);
    expect(["filters.png", "filters-2.png", "my-filters.png"].map(isFilterPicture)).toEqual([true, true, false]);
  });
});
