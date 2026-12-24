import { parseFilters, powerBiFilters } from "@shared/filters";
import { splitBlocks } from "@shared/guide";
import { linkUrl, openUrl, parseLink, splitUrls } from "@shared/links";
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
