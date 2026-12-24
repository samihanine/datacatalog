/**
 * `bun run check:guides [folder]`: writes the three guides of the sample report without Power BI, and checks them.
 * Needs a browser (Edge or Chrome).
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import JSZip from "jszip";
import { closeBrowser, reportStructure } from "../server/capture";
import { buildSections, exportCatalog, exportGuide } from "../server/guide";
import { EXPORT_FORMATS, type ExportFormat, PPTX_SLIDES, type PptxSlide } from "../shared/guide";
import { parseLink } from "../shared/links";
import type { ViewerFile } from "../shared/viewer";
import type { CatalogData } from "../src/catalog/excel";
import { guideOf } from "../src/catalog/guide";
import { buildCatalog } from "../src/catalog/model";
import { SAMPLE_DATA } from "../src/catalog/sample-data";
import { aboutReport, viewerSource } from "../src/catalog/viewer";
import { standIn } from "./demo";

const expect = (what: string, ok: boolean) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) process.exitCode = 1;
};

standIn();
const folder = process.argv[2] ?? join(import.meta.dir, "..", ".local", "guides");
mkdirSync(folder, { recursive: true });
const catalog = buildCatalog(SAMPLE_DATA as CatalogData);
const report = catalog.roots.usage[0];
if (!report) throw new Error("The sample has no report");
const guide = guideOf(catalog, report);

const { sections, warnings } = await buildSections(guide, () => undefined);
expect(
  `every section is pictured (${sections.length})`,
  sections.every((s) => s.view),
);
expect(`no warning${warnings.length ? `: ${warnings.join(" | ")}` : ""}`, warnings.length === 0);
const filters = sections.find((s) => s.section.name === "Top filters")?.view;
expect("grouped slicers are found where they are drawn", filters?.zone.x === 8 && filters.zone.y === 68);
expect(
  "one frame per visual",
  sections.every((s) => s.view?.frames.length === s.section.visuals.length),
);

// A visual deleted in Power BI.
const broken = structuredClone(guide);
const page = broken.pages[0];
const lost = page?.sections[1]?.visuals[0];
if (page && lost) {
  lost.url = lost.url?.replace(/visual=.*/, "visual=gone");
}
broken.pages = broken.pages.slice(0, 1);
const said = (await buildSections(broken, () => undefined)).warnings.join("\n");
expect("a visual that is gone is said", said.includes("is no longer on the page"));

const link = parseLink(report.url);
const structure = link ? (await reportStructure(link)).pages : [];
expect(
  "the structure lists the page nobody described",
  structure.some((page) => page.name === "Stores"),
);

const trend = structure.flatMap((page) => page.visuals).find((visual) => visual.title === "Trend chart");
expect(
  "the structure says the fields of a visual, their role and the name they are given",
  trend?.fields?.map((field) => [field.name, field.roles.join(), field.names?.join() ?? ""].join("|")).join(" ") ===
    "commerce.order.ordered_at|axis| commerce.order.net_amount|value|Net amount commerce.order.unknown|tooltip|",
);

const writtenIn = (html: string) =>
  JSON.parse(/<script type="application\/json" id="datacatalog">(.*?)<\/script>/.exec(html)?.[1] ?? "{}") as ViewerFile;
const count = async (file: Buffer, pattern: RegExp) =>
  Object.keys((await JSZip.loadAsync(file)).files).filter((path) => pattern.test(path)).length;
for (const format of Object.keys(EXPORT_FORMATS) as ExportFormat[]) {
  const { file, extension } = await exportGuide(
    guide,
    format,
    undefined,
    viewerSource(SAMPLE_DATA as CatalogData, aboutReport(catalog, report)),
  );
  await Bun.write(join(folder, `${format}.${extension}`), file);
  if (format === "html") {
    const html = file.toString();
    expect("the page loads nothing from elsewhere", !/(?:src|href)="(?!data:|#)[^"]*\.(?:js|css|png|jpg)/.test(html));
    expect(
      "the page has every frame",
      (html.match(/class="frame"/g) ?? []).length === sections.flatMap((s) => s.section.visuals).length,
    );
    expect("the page has the comparison rules", html.includes('id="comparisons"') && html.includes('class="now"'));
  } else if (format === "html-app") {
    const html = file.toString();
    const written = writtenIn(html);
    expect(
      "the app in a file loads nothing from elsewhere",
      !/<(?:script|link)[^>]*(?:src|href)="(?!data:)/.test(html),
    );
    expect("it has every section", Object.keys(written.sections ?? {}).length === sections.length);
    expect("it only has its own report", written.data?.report?.length === 1);
  } else {
    const live = await count(file, /^ppt\/webextensions\/webextension\d+\.xml$/);
    const alive = sections.flatMap((s) => s.section.visuals).length - 3;
    if (live) {
      const slide = await (await JSZip.loadAsync(file)).file("ppt/slides/slide13.xml")?.async("string");
      const height = Number(/<p:graphicFrame>.*?<a:ext cx="\d+" cy="(\d+)"/s.exec(slide ?? "")?.[1]) / 914400;
      const real = (sections[1]?.view?.shot.visuals.find((v) => v.title === "Headline cards")?.h ?? 0) / 96;
      expect("a live visual is at least as tall as in Power BI", height >= real && real > 0);
    }
    const zip = await JSZip.loadAsync(file);
    const last = await zip
      .file(`ppt/slides/slide${await count(file, /^ppt\/slides\/slide\d+\.xml$/)}.xml`)
      ?.async("string");
    expect(`${format}: the comparison rules are the last slide`, /<a:tbl>.*rowSpan="3".*✔/s.test(last ?? ""));
    expect(`${format}: ${live} live visuals`, live === (format === "pptx" ? 0 : alive));
    expect(
      `${format}: one slide per section and more`,
      (await count(file, /^ppt\/slides\/slide\d+\.xml$/)) > sections.length,
    );
  }
}
// The slides one can do without: everything but the cover and the sections.
const short = await exportGuide(guide, "pptx", { without: Object.keys(PPTX_SLIDES) as PptxSlide[], numbers: "gold" });
const plain = sections.filter((s) => s.section.name !== "Top filters").length;
expect("the slides switched off are left out", (await count(short.file, /^ppt\/slides\/slide\d+\.xml$/)) === plain + 1);
const noTop = await exportGuide(guide, "pptx", { without: ["filterSections"], numbers: "type" });
const withTop = await exportGuide(guide, "pptx", { without: [], numbers: "type" });
expect(
  "only the filters at the top of the pages are left out when asked",
  (await count(withTop.file, /^ppt\/slides\/slide\d+\.xml$/)) -
    (await count(noTop.file, /^ppt\/slides\/slide\d+\.xml$/)) ===
    sections.length - plain,
);
// The whole catalog, with a report nobody can open.
const all = [...catalog.roots.usage, ...catalog.roots.glossary, ...catalog.roots.dictionary].map(({ key }) => key);
const guides = catalog.roots.usage.map((one) => guideOf(catalog, one));
const closed = guides.at(-1);
if (closed) closed.pages = broken.pages.map((one) => ({ ...one, url: undefined, sections: [] }));
const whole = await exportCatalog(guides, viewerSource(SAMPLE_DATA as CatalogData, new Set(all)), () => undefined);
await Bun.write(join(folder, "catalog.html"), whole.html);
const inside = writtenIn(whole.html);
expect("the whole catalog has every report", inside.data.report?.length === guides.length);
expect(
  "it has the pictures of several reports",
  new Set(Object.keys(inside.pages).map((key) => JSON.parse(key)[0])).size > 1,
);
expect(`it says which report has no picture (${whole.missing.join()})`, whole.missing.join() === closed?.report.name);
await closeBrowser();
console.log(`Files in ${folder}`);
