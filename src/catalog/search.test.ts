import { describe, expect, it } from "vitest";
import type { CatalogData } from "./excel";
import { buildCatalog, splitExamples, splitList } from "./model";
import { SAMPLE_DATA } from "./sample-data";
import { highlightRanges, searchCatalog } from "./search";

const catalog = buildCatalog(SAMPLE_DATA as CatalogData);
const fieldsOf = (query: string) => searchCatalog(catalog, query).map((h) => [h.entity.name, h.field]);

describe("search", () => {
  it("ranks name, then synonym, then description, then business_rules", () => {
    const hits = searchCatalog(catalog, "revenue");
    const tiers = hits.map((h) => h.field);
    expect(tiers).toEqual(
      [...tiers].sort(
        (a, b) =>
          ["name", "synonym", "description", "business_rules"].indexOf(a) -
          ["name", "synonym", "description", "business_rules"].indexOf(b),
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
  it("splits synonyms and examples", () => {
    expect(splitList("voiture, char ,")).toEqual(["voiture", "char"]);
    expect(splitExamples("a, b; c\nd")).toEqual(["a, b", "c", "d"]);
  });

  it("reports malformed urls, types, filters and collections", () => {
    const data = structuredClone(SAMPLE_DATA) as CatalogData;
    data.report[0] = { ...data.report[0], url: "not a url" } as never;
    data.report[1] = { ...data.report[1], filters: "Region Europe", collection_name: "Nowhere" } as never;
    data.visual[0] = { ...data.visual[0], type: "urgent" } as never;
    data.visual[1] = { ...data.visual[1], url: "https://example.com/a\nhttps://example.com/b" } as never;
    data.term[0] = { ...data.term[0], type: "danger" } as never;
    const messages = buildCatalog(data)
      .issues.map((i) => i.message)
      .join("\n");
    expect(messages).toContain("url");
    expect(messages).toContain("several urls");
    expect(messages).toContain("Expected Business Object, KPI, Ref Data");
    expect(messages).toContain("Expected Table[Column]");
    expect(messages).toContain('collection "Nowhere"');
    expect(messages).toContain("Expected important, default, danger");
  });
});
