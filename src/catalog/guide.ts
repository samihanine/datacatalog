import { type Guide, type GuideTerm, isFilterPicture, picturesOf, type VisualType } from "@shared/guide";
import { openUrl } from "@shared/links";
import { type Catalog, type Entity, roleOf } from "./model";
import { TABLE_LABELS } from "./schema";

const joined = (...texts: string[]) => texts.filter((text) => text.trim()).join("\n\n");

/** The user guide of a report, from the catalog: everything the exports draw. */
export function guideOf(catalog: Catalog, report: Entity, now = new Date()): Guide {
  const terms = new Map<string, GuideTerm>();
  const related = (entity: Entity) =>
    (catalog.relations.get(entity.key) ?? [])
      // A field read from Power BI has a role: it says how the report is made, not what its reader has to know.
      .filter((other) => !roleOf(catalog, entity, other))
      // The terms, columns and measures: a dataset or a table is documentation for its own readers.
      .filter((other) => (other.scope === "glossary" || other.scope === "dictionary") && other.level === 3)
      .map((other) => {
        terms.set(other.name, {
          name: other.name,
          kind: other.termType || TABLE_LABELS[other.table].singular,
          description: other.description,
          rules: other.businessRules,
        });
        return other.name;
      });
  related(report);
  const collection = report.collection;
  const text = (entity: Entity, column: string) => entity.texts[column] ?? "";
  return {
    report: {
      name: report.name,
      description: report.description,
      rules: report.businessRules,
      kpis: text(report, "kpis"),
      filterPane: text(report, "filter_pane"),
      url: report.url,
      filters: report.row.filters ?? "",
    },
    collection: collection && {
      name: collection.name,
      description: collection.description,
      rules: collection.businessRules,
      contacts: text(collection, "contacts"),
      access: text(collection, "access"),
      support: text(collection, "support"),
      reports: (catalog.reportsOf.get(collection.key) ?? []).flatMap(({ name, description, url }) => {
        const address = openUrl(url);
        return address ? [{ name, description, url: address }] : [];
      }),
      resources: text(collection, "resources"),
      faq: text(collection, "faq"),
      comparisons: text(collection, "comparison_rules"),
      versions: text(collection, "versions"),
    },
    pages: report.children.map((page) => {
      related(page);
      return {
        name: page.name,
        description: page.description,
        rules: page.businessRules,
        url: page.url,
        sections: page.children.map((section) => ({
          name: section.name,
          description: section.description,
          rules: section.businessRules,
          terms: [...new Set([section, ...section.children].flatMap(related))],
          visuals: section.children.map((visual) => ({
            name: visual.name,
            type: visual.visualType as VisualType,
            text: joined(visual.description, visual.businessRules),
            url: visual.url,
          })),
        })),
      };
    }),
    images: usedImages(catalog, report),
    terms: [...terms.values()].sort((a, b) => a.name.localeCompare(b.name)),
    date: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
  };
}

/** The pictures of the workbook the guide shows: those its texts name, and the default ones of the filters pane. */
function usedImages(catalog: Catalog, report: Entity) {
  const parts = [report, ...(report.collection ? [report.collection] : []), ...report.children];
  const named = new Set(parts.flatMap((part) => Object.values(part.row).flatMap(picturesOf)));
  return Object.fromEntries(
    [...catalog.images]
      .filter(([name]) => named.has(name) || isFilterPicture(name))
      .map(([name, data]) => [name, data]),
  );
}
