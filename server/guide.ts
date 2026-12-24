/** From the guide the app sends to its files: pictures first, one page of the report at a time, then the export. */
import { parseFilters } from "@shared/filters";
import { type ExportFormat, type Guide, PPTX_DEFAULTS, type PptxOptions } from "@shared/guide";
import { type PowerBiLink, parseLink } from "@shared/links";
import type { ViewerSource } from "@shared/viewer";
import { NotOpened } from "./capture";
import { guideHtml } from "./html";
import { type LiveReport, liveReport } from "./live";
import { portalUrls } from "./portal";
import { type BuiltSection, guidePptx, scaleOf, tooTall } from "./pptx";
import { refreshReport, sectionPage, sectionView } from "./sections";
import { reportPictures, viewerHtml } from "./viewer";

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export interface BuiltGuide {
  sections: BuiltSection[];
  warnings: string[];
}

/** Pictures every section. What goes wrong with one is told, and does not stop the others. */
export async function buildSections(
  guide: Guide,
  onStep: (done: number, total: number, label: string) => void,
  /** What only matters on a slide is said too. */
  slides = true,
): Promise<BuiltGuide> {
  const all = guide.pages.flatMap((page) => page.sections.map((section) => ({ page, section })));
  const warnings = parseFilters(guide.report.filters).errors.map((line) => `This filter cannot be read: ${line}`);
  const sections: BuiltSection[] = [];
  const failed = new Set<string>();
  for (const [i, { page, section }] of all.entries()) {
    onStep(i, all.length, `${page.name} › ${section.name}`);
    const say = (text: string) => warnings.push(`${page.name} › ${section.name}: ${text}`);
    const request = { pageUrl: page.url, filters: guide.report.filters, visuals: section.visuals };
    const link = sectionPage(request);
    const key = link ? `${link.report}/${link.page}` : "";
    if (!link) {
      say("no Power BI address, it has no picture.");
      sections.push({ page, section });
    } else if (failed.has(key) || failed.has(link.report)) {
      sections.push({ page, section });
    } else {
      try {
        const view = await sectionView(request);
        view.warnings.forEach(say);
        if (slides && !section.visuals.length) say("no visual is described: the whole page is shown.");
        if (slides && tooTall(view.zone)) {
          const scale = Math.round(scaleOf(view.zone) * 100);
          say(`too tall, shown at ${scale} % of its real size. Split it into two sections to read it better.`);
        }
        sections.push({ page, section, view });
      } catch (error) {
        // Said once for the page, or for the report that does not open: the rest would fail the same way.
        const whole = error instanceof NotOpened;
        failed.add(whole ? link.report : key);
        warnings.push(`${whole ? "The report" : page.name}: could not be pictured. ${errorText(error)}`);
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

/** The same guide, its links the ones that open in Power BI. */
async function withPortal(guide: Guide, sections: BuiltSection[]) {
  const open = await portalUrls([
    guide.report.url,
    ...guide.pages.map((page) => page.url),
    ...(guide.collection?.reports.map((report) => report.url) ?? []),
    ...sections.flatMap(({ view }) => (view ? [view.url, ...view.frames.map((frame) => frame.url)] : [])),
  ]);
  const pages = new Map(guide.pages.map((page) => [page, { ...page, url: open(page.url) }]));
  const opened: Guide = {
    ...guide,
    report: { ...guide.report, url: open(guide.report.url) },
    pages: [...pages.values()],
    collection: guide.collection && {
      ...guide.collection,
      reports: guide.collection.reports.map((report) => ({ ...report, url: open(report.url) })),
    },
  };
  const placed = sections.map(
    ({ page, section, view }): BuiltSection => ({
      page: pages.get(page) ?? page,
      section,
      view: view && {
        ...view,
        url: open(view.url),
        frames: view.frames.map((frame) => ({ ...frame, url: open(frame.url) })),
      },
    }),
  );
  return { guide: opened, sections: placed };
}

export async function exportGuide(
  asked: Guide,
  format: ExportFormat,
  options: PptxOptions = PPTX_DEFAULTS,
  source?: ViewerSource,
) {
  const { sections: built, warnings } = await buildSections(asked, () => undefined);
  const { guide, sections } = await withPortal(asked, built);
  if (guide.pages.some((p) => p.sections.length) && !sections.some((s) => s.view))
    throw new Error(warnings.find((w) => w.includes("could not be pictured")) ?? "No section could be pictured.");
  if (format === "html") {
    return { file: Buffer.from(await guideHtml(guide, sections)), type: "text/html; charset=utf-8", extension: "html" };
  }
  if (format === "html-app") {
    if (!source) throw new Error("The rows of the catalog are missing.");
    const html = await viewerHtml(source, [await reportPictures(guide, sections)]);
    return { file: Buffer.from(html), type: "text/html; charset=utf-8", extension: "html" };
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

/** The app as one file, with the pictures of several reports. A report that fails is told, and the others are there. */
export async function exportCatalog(
  guides: Guide[],
  source: ViewerSource,
  onStep: (done: number, total: number, label: string) => void,
) {
  const sizes = guides.map((guide) => guide.pages.reduce((sum, page) => sum + page.sections.length, 0));
  const total = sizes.reduce((sum, size) => sum + size, 0) + 1;
  const [warnings, missing, pictures]: [string[], string[], Awaited<ReturnType<typeof reportPictures>>[]] = [
    [],
    [],
    [],
  ];
  let before = 0;
  for (const [i, asked] of guides.entries()) {
    const { name } = asked.report;
    try {
      const step = (done: number, _: number, label: string) =>
        label && onStep(before + done, total, `${name} › ${label}`);
      const built = await buildSections(asked, step, false);
      warnings.push(...built.warnings.map((warning) => `${name} › ${warning}`));
      const { guide, sections } = await withPortal(asked, built.sections);
      const made = await reportPictures(guide, sections);
      if (guide.pages.length && !Object.keys(made.pages).length) missing.push(name);
      pictures.push(made);
    } catch (error) {
      missing.push(name);
      warnings.push(`${name}: could not be pictured. ${errorText(error)}`);
    }
    before += sizes[i] ?? 0;
  }
  onStep(total - 1, total, "Writing the file");
  return { html: await viewerHtml(source, pictures), warnings, missing };
}
