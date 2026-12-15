import { describe, expect, it } from "vitest";
import type { CatalogData } from "./excel";
import { buildCatalog, parsePosition, splitExamples, splitList } from "./model";
import { SAMPLE_DATA } from "./sample-data";
import { highlightRanges, searchCatalog } from "./search";

const catalog = buildCatalog(SAMPLE_DATA as CatalogData);
const fieldsOf = (query: string) => searchCatalog(catalog, query).map((h) => [h.entity.name, h.field]);

describe("search", () => {
  it("ranks name, then synonym, then summary, then description", () => {
    const hits = searchCatalog(catalog, "revenue");
    const tiers = hits.map((h) => h.field);
    expect(tiers).toEqual(
      [...tiers].sort(
        (a, b) =>
          ["name", "synonym", "summary", "description"].indexOf(a) -
          ["name", "synonym", "summary", "description"].indexOf(b),
      ),
    );
    expect(hits[0]?.field).toBe("name");
    expect(new Set(tiers).size).toBeGreaterThan(2);
  });

  it("finds a term through its French or English synonym", () => {
    expect(fieldsOf("attrition")).toContainEqual(["Churn rate", "synonym"]);
    expect(fieldsOf("turnover")).toContainEqual(["Net sales", "synonym"]);
  });

  it("ignores case and accents", () => {
    expect(fieldsOf("CHIFFRE d'affaires").length).toBeGreaterThan(0);
    expect(fieldsOf("chiffre d affaires")).toEqual(fieldsOf("chiffre d affaires"));
  });

  it("requires every word of the query", () => {
    expect(fieldsOf("churn zzzzz")).toEqual([]);
  });

  it("highlights matches", () => {
    expect(highlightRanges("Net sales", ["sales"])).toEqual([[4, 9]]);
  });
});

describe("column parsing", () => {
  it("parses positions", () => {
    expect(parsePosition("0,200,1000,400")).toEqual({ x: 0, y: 200, w: 1000, h: 400 });
    expect(parsePosition("0, 200, 1000, 400")).toEqual({ x: 0, y: 200, w: 1000, h: 400 });
    expect(parsePosition("0,200,1000")).toBeUndefined();
    expect(parsePosition("a,b,c,d")).toBeUndefined();
  });

  it("splits synonyms and examples", () => {
    expect(splitList("voiture, char ,")).toEqual(["voiture", "char"]);
    expect(splitExamples("a, b; c\nd")).toEqual(["a, b", "c", "d"]);
  });

  it("reports malformed urls and positions", () => {
    const data = structuredClone(SAMPLE_DATA) as CatalogData;
    data.report[0] = { ...data.report[0], url: "not a url" } as never;
    data.section[0] = { ...data.section[0], position: "1,2" } as never;
    const messages = buildCatalog(data)
      .issues.map((i) => i.message)
      .join("\n");
    expect(messages).toContain("url");
    expect(messages).toContain("Expected x,y,w,h");
  });
});
