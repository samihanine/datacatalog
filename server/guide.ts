/** From the guide the app sends to its files: pictures first, one page of the report at a time, then the export. */
import { parseFilters } from "@shared/filters";
import { type ExportFormat, type Guide, PPTX_DEFAULTS, type PptxOptions } from "@shared/guide";
import { type PowerBiLink, parseLink } from "@shared/links";
import { guideHtml } from "./html";
import { type LiveReport, liveReport } from "./live";
import { type BuiltSection, guidePptx, scaleOf, tooTall } from "./pptx";
import { refreshReport, sectionPage, sectionView } from "./sections";

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export interface BuiltGuide {
  sections: BuiltSection[];
  warnings: string[];
}

/** Pictures every section. What goes wrong with one is told, and does not stop the others. */
export async function buildSections(
  guide: Guide,
  onStep: (done: number, total: number, label: string) => void,
): Promise<BuiltGuide> {
  const all = guide.pages.flatMap((page) => page.sections.map((section) => ({ page, section })));
  const warnings = parseFilters(guide.report.filters).errors.map((line) => `This filter cannot be read: ${line}`);
  const sections: BuiltSection[] = [];
  const failed = new Map<string, string>();
  for (const [i, { page, section }] of all.entries()) {
    onStep(i, all.length, `${page.name} › ${section.name}`);
    const say = (text: string) => warnings.push(`${page.name} › ${section.name}: ${text}`);
    const request = { pageUrl: page.url, filters: guide.report.filters, visuals: section.visuals };
    const link = sectionPage(request);
    const key = link ? `${link.report}/${link.page}` : "";
    if (!link) {
      say("no Power BI address, its slide has no picture.");
      sections.push({ page, section });
    } else if (failed.has(key)) {
      sections.push({ page, section });
    } else {
      try {
        const view = await sectionView(request);
        view.warnings.forEach(say);
        if (!section.visuals.length) say("no visual is described: the whole page is shown.");
        if (tooTall(view.zone)) {
          const scale = Math.round(scaleOf(view.zone) * 100);
          say(`too tall, shown at ${scale} % of its real size. Split it into two sections to read it better.`);
        }
        sections.push({ page, section, view });
      } catch (error) {
        // Said once for the page: its other sections would fail the same way.
        failed.set(key, errorText(error));
        warnings.push(`${page.name}: could not be pictured. ${errorText(error)}`);
        sections.push({ page, section });
      }
    }
  }
  onStep(all.length, all.length, "");
  return { sections, warnings };
}

const linksOf = (sections: BuiltSection[]) => {
  const links = new Map<string, PowerBiLink>();
  for (const { view } of sections) if (view) links.set(view.link.report, view.link);
  return links;
};

export async function refreshGuide(guide: Guide) {
  const urls = [
    guide.report.url,
    ...guide.pages.flatMap((p) => [p.url, ...p.sections.flatMap((s) => s.visuals.map((v) => v.url))]),
  ];
  const links = new Map(
    urls.flatMap((url) => {
      const link = parseLink(url);
      return link ? [[link.report, link] as const] : [];
    }),
  );
  await Promise.all([...links.values()].map(refreshReport));
}

export async function exportGuide(guide: Guide, format: ExportFormat, options: PptxOptions = PPTX_DEFAULTS) {
  const { sections, warnings } = await buildSections(guide, () => undefined);
  if (guide.pages.some((p) => p.sections.length) && !sections.some((s) => s.view))
    throw new Error(warnings.find((w) => w.includes("could not be pictured")) ?? "No section could be pictured.");
  if (format === "html") {
    return { file: Buffer.from(await guideHtml(guide, sections)), type: "text/html; charset=utf-8", extension: "html" };
  }
  let live: Map<string, LiveReport> | undefined;
  if (format === "pptx-live") {
    live = new Map();
    for (const [id, link] of linksOf(sections)) live.set(id, await liveReport(link));
  }
  const { file } = await guidePptx(guide, sections, live, options);
  return {
    file,
    type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extension: "pptx",
  };
}
