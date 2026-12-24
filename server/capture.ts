/**
 * Pictures of report pages, taken by a headless browser (the Edge or Chrome already installed) that embeds the report
 * with the user's own sign-in. It works with a Power BI Pro licence and on reports the user can only view. A report
 * stays open between two pictures: the first takes a while, the next ones a few seconds.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { paneUses, readVisual, visualUses } from "@shared/fields";
import { powerBiFilters, type ReportFilter } from "@shared/filters";
import { type Box, DECOR_TYPES, type ReportStructure } from "@shared/guide";
import type { PowerBiLink } from "@shared/links";
import type { Browser, Page } from "playwright-core";
import { accessToken } from "./auth";
import { type DrawnBox, matchPlaces } from "./places";

/** Where the library and the token come from: `bun run demo` replaces them to draw made-up reports. */
export const engine = {
  token: accessToken,
  /** Microsoft's embedding library, then the one that adds to it reading the fields of a visual. */
  library: async () => {
    const file = (path: string) => Bun.file(join(import.meta.dir, "..", "node_modules", path)).text();
    const parts = [
      "powerbi-client/dist/powerbi.min.js",
      "powerbi-report-authoring/dist/powerbi-report-authoring.min.js",
    ];
    return (await Promise.all(parts.map(file))).join("\n;\n");
  },
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/* ------------------------------ Browser ------------------------------ */

let browser: Promise<Browser> | undefined;

async function launch(): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy;
  const options = {
    headless: true,
    // Chromium refuses to start sandboxed as root (a container); on a computer the sandbox stays on.
    args: ["--disable-dev-shm-usage", ...(process.getuid?.() === 0 ? ["--no-sandbox"] : [])],
    ...(proxy && { proxy: { server: proxy, bypass: process.env.NO_PROXY ?? "localhost,127.0.0.1" } }),
  };
  const local = process.env.BROWSER_PATH ?? "/opt/pw-browsers/chromium";
  const attempts = [
    ...(existsSync(local) ? [() => chromium.launch({ ...options, executablePath: local })] : []),
    () => chromium.launch({ ...options, channel: "msedge" }),
    () => chromium.launch({ ...options, channel: "chrome" }),
    () => chromium.launch(options),
  ];
  let last: unknown;
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (error) {
      last = error;
    }
  }
  throw new Error(`No browser to take pictures with. Install Edge or Chrome. (${errorText(last).split("\n")[0]})`);
}

async function newPage(): Promise<Page> {
  browser ??= launch().catch((error) => {
    browser = undefined;
    throw error;
  });
  const open = await browser;
  if (!open.isConnected()) {
    browser = undefined;
    return newPage();
  }
  // Twice the resolution: a part of the page cut out of the picture stays sharp on a slide.
  const context = await open.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  return context.newPage();
}
const closePage = (page: Page) => page.context().close();

export async function closeBrowser() {
  const open = browser;
  browser = undefined;
  reports.clear();
  await (await open?.catch(() => undefined))?.close();
}

/* ------------------------------ Reports ------------------------------ */

interface OpenReport {
  page: Page;
  usedAt: number;
  tokenAt: number;
  size: string;
  /** The filters applied now, as JSON. */
  filters: string;
  /** Pictures of one report are taken one at a time: they change its page and its size. */
  lock: Promise<unknown>;
}
const reports = new Map<string, Promise<OpenReport>>();
const MAX_OPEN = 4;

export const embedUrl = (link: PowerBiLink) => {
  const place = link.app ? `&appId=${link.app}` : link.group ? `&groupId=${link.group}` : "";
  return `https://app.powerbi.com/reportEmbed?reportId=${link.report}${place}`;
};
const keyOf = (link: PowerBiLink) => `${link.report}|${link.app ?? ""}|${link.group ?? ""}`;

/** The report itself did not open: none of its pages can be pictured. */
export class NotOpened extends Error {}

async function openReport(link: PowerBiLink): Promise<OpenReport> {
  const [token, library] = await Promise.all([engine.token(), engine.library()]);
  const page = await newPage();
  try {
    await page.setContent(
      '<!doctype html><html><body style="margin:0;background:#fff"><div id="report" style="width:1280px;height:720px"></div></body></html>',
    );
    await page.addScriptTag({ content: library });
    await page.evaluate(loadReport, { id: link.report, url: embedUrl(link), token });
    return {
      page,
      usedAt: Date.now(),
      tokenAt: Date.now(),
      size: "1280x720",
      filters: "[]",
      lock: Promise.resolve(),
    };
  } catch (error) {
    await closePage(page).catch(() => undefined);
    throw new NotOpened(errorText(error));
  }
}

/** Runs in the headless page: embeds the report and waits until its first page has drawn. */
function loadReport({ id, url, token }: { id: string; url: string; token: string }) {
  return new Promise<void>((resolve, reject) => {
    const element = document.getElementById("report") as HTMLElement;
    const report = window.powerbi.embed(element, {
      type: "report",
      id,
      embedUrl: url,
      accessToken: token,
      tokenType: 0, // Aad: the user's own token
      permissions: 0,
      viewMode: 0,
      settings: {
        visualRenderedEvents: true,
        panes: { filters: { visible: false }, pageNavigation: { visible: false } },
        background: 0,
        layoutType: 1, // Custom, the page fitted to the frame
        customLayout: { displayOption: 0 },
      },
    });
    window.report = report;
    window.drawn = new Set();
    window.visualErrors = [];
    let finished = false;
    const finish = (error?: Error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => finish(new Error("The report did not load in 90 seconds")), 90_000);
    report.on("visualRendered", (event) => {
      if (event.detail?.name) window.drawn.add(event.detail.name);
    });
    report.on("rendered", () => finish());
    report.on("loaded", async () => {
      // One slow visual does not stop the others from being pictured.
      setTimeout(() => finish(), 20_000);
      window.initialState = (await report.bookmarksManager.capture().catch(() => undefined))?.state;
    });
    report.on("error", (event) => {
      const text = `${event.detail?.message ?? ""} ${event.detail?.detailedMessage ?? ""}`.trim();
      // A visual that cannot draw is reported with the picture; only a failed load stops everything.
      if (/visual|query/i.test(text) && !/LoadReport/i.test(text)) window.visualErrors.push(text.slice(0, 300));
      else finish(new Error(event.detail?.detailedMessage ?? event.detail?.message ?? "The report could not load"));
    });
  });
}

/** Runs `use` alone on the open report, with a fresh token. A report that was closed meanwhile is opened again once. */
async function withReport<T>(link: PowerBiLink, use: (report: OpenReport) => Promise<T>, retry = true): Promise<T> {
  const key = keyOf(link);
  let opening = reports.get(key);
  if (!opening) {
    opening = openReport(link);
    reports.set(key, opening);
    opening.catch(() => reports.delete(key));
    await closeOldest(key);
  }
  const report = await opening;
  const run = report.lock.then(async () => {
    if (Date.now() - report.tokenAt > 40 * 60_000) {
      const token = await engine.token();
      await report.page.evaluate((t) => window.report.setAccessToken(t), token);
      report.tokenAt = Date.now();
    }
    report.usedAt = Date.now();
    return use(report);
  });
  report.lock = run.catch(() => undefined);
  try {
    return await run;
  } catch (error) {
    if (!report.page.isClosed()) throw error;
    if (reports.get(key) === opening) reports.delete(key);
    if (!retry) throw error;
    return withReport(link, use, false);
  }
}

async function closeOldest(except: string) {
  if (reports.size <= MAX_OPEN) return;
  const open = await Promise.all(
    [...reports]
      .filter(([key]) => key !== except)
      .map(async ([key, r]) => ({ key, r: await r.catch(() => undefined) })),
  );
  const oldest = open.sort((a, b) => (a.r?.usedAt ?? 0) - (b.r?.usedAt ?? 0))[0];
  if (!oldest) return;
  reports.delete(oldest.key);
  const { r } = oldest;
  if (r) void r.lock.then(() => closePage(r.page)).catch(() => undefined);
}

/** Closes a report: the next picture loads its latest published version. */
export async function forgetReport(link: PowerBiLink) {
  const key = keyOf(link);
  const report = await reports.get(key)?.catch(() => undefined);
  reports.delete(key);
  if (report) void report.lock.then(() => closePage(report.page)).catch(() => undefined);
}

/* ------------------------------ Structure ------------------------------ */

/** The pages of a report and their visuals, as published, with the fields and the filters of each. */
export const reportStructure = (link: PowerBiLink): Promise<ReportStructure> =>
  withReport(link, async ({ page }) => {
    const raw = await page.evaluate(async (read) => {
      const readVisual = new Function(`return (${read})`)() as typeof import("@shared/fields").readVisual;
      const { report } = window;
      const pages = [];
      // One page after the other: a large report has hundreds of visuals, each asked several times.
      for (const p of await report.getPages())
        pages.push({
          id: p.name,
          name: p.displayName,
          hidden: p.visibility === 1,
          filters: await p.getFilters().catch(() => []),
          visuals: await Promise.all(
            (await p.getVisuals()).map(async (v) => ({
              id: v.name,
              title: v.title ?? "",
              type: v.type,
              hidden: v.layout.displayState?.mode === 1,
              raw: await readVisual(v).catch(() => ({ fields: [], filters: [] })),
            })),
          ),
        });
      return { pages, filters: await report.getFilters().catch(() => []) };
    }, readVisual.toString());
    return {
      filters: paneUses(raw.filters),
      pages: raw.pages.map((p) => ({
        ...p,
        filters: paneUses(p.filters),
        visuals: p.visuals.map(({ raw: read, ...v }) => ({ ...v, fields: visualUses(read, v.type) })),
      })),
    };
  });

/* ------------------------------ Pictures ------------------------------ */

export interface ShotVisual extends Box {
  id: string;
  title: string;
  type: string;
  hidden: boolean;
}
export interface PageShot {
  png: Buffer;
  /** Size of the page in its own pixels: the unit of the visuals' places. */
  size: { w: number; h: number };
  page: { id: string; name: string };
  visuals: ShotVisual[];
  /** Visuals that had not finished drawing. */
  notDrawn: string[];
  errors: string[];
  /** The filtered view, for live visuals to open on (only when there are filters). */
  state?: string;
}

/** The frame a page is drawn in: its own proportions, 1600 px wide at most. */
const frameOf = (size: { w: number; h: number }) => {
  const scale = Math.min(1.6, 1600 / Math.max(1, size.w));
  return { width: Math.round(size.w * scale), height: Math.round(size.h * scale) };
};

/** A whole page of a report, sharp, with where each visual is. The page is found by its id or by its name. */
export const capturePage = (link: PowerBiLink, filters: ReportFilter[]): Promise<PageShot> =>
  withReport(link, async (report) => {
    const { page } = report;
    const wanted = JSON.stringify(filters);
    const change = wanted !== report.filters;
    const restore = change && report.filters !== "[]";
    // Until the change is done the view is unknown: a failure makes the next picture start from the published report.
    if (change) report.filters = "?";
    const shown = await page.evaluate(showPage, {
      name: link.page,
      filters: change ? powerBiFilters(filters) : undefined,
      restore,
    });
    report.filters = wanted;
    const frame = frameOf(shown.size);
    const size = `${frame.width}x${frame.height}`;
    if (report.size !== size) {
      await page.setViewportSize(frame);
      await page.evaluate(resizeReport, frame);
      report.size = size;
    }
    const view = await page.evaluate(waitForVisuals, { decor: [...DECOR_TYPES], patience: 45_000 });
    await untilStill(page, frame);
    const [places, png] = [await placesOf(page, view.visuals, shown.size), await picture(page, frame)];
    const state = filters.length
      ? await page.evaluate(async () => (await window.report.bookmarksManager.capture()).state)
      : undefined;
    return {
      png,
      size: shown.size,
      page: shown.page,
      visuals: view.visuals.map((v) => ({ ...v, ...places.get(v.id) })),
      notDrawn: view.notDrawn,
      errors: view.errors,
      state,
    };
  });

const picture = (page: Page, frame: { width: number; height: number }) =>
  page.screenshot({ type: "png", clip: { x: 0, y: 0, ...frame } });

/** Runs in the headless page: goes to the page with the filters asked, and nothing left from an earlier picture. */
async function showPage({ name, filters, restore }: { name?: string; filters?: unknown[]; restore: boolean }) {
  const { report } = window;
  const change = (apply: () => Promise<void>) =>
    new Promise<void>((resolve, reject) => {
      window.drawn = new Set();
      window.visualErrors = [];
      const done = () => {
        clearTimeout(timer);
        report.off("rendered", done);
        resolve();
      };
      // A change that draws nothing new sends no event: not waited for long.
      const timer = setTimeout(done, 8_000);
      report.on("rendered", done);
      apply().catch((error: { message?: string; detailedMessage?: string }) => {
        done();
        reject(new Error(error?.detailedMessage ?? error?.message ?? "Power BI refused the change"));
      });
    });
  if (restore && window.initialState) await change(() => report.bookmarksManager.applyState(window.initialState ?? ""));
  const pages = await report.getPages();
  const same = (text: string) => text.toLowerCase() === (name ?? "").toLowerCase();
  const active = pages.find((p) => p.isActive) ?? pages[0];
  const target = name ? (pages.find((p) => p.name === name) ?? pages.find((p) => same(p.displayName))) : active;
  if (!target) throw new Error(`The report has no page "${name}" any more`);
  if (target.name !== active?.name) await change(() => target.setActive());
  // 3: replaces the filter on the same column, keeps the report's other ones.
  if (filters?.length) await change(() => report.updateFilters(3, filters));
  const { width, height } = target.defaultSize ?? { width: 1280, height: 720 };
  return { size: { w: width, h: height }, page: { id: target.name, name: target.displayName } };
}

/** Runs in the headless page: Power BI lays the page out again in its new frame. */
function resizeReport({ width, height }: { width: number; height: number }) {
  const element = document.getElementById("report") as HTMLElement;
  element.style.width = `${width}px`;
  element.style.height = `${height}px`;
  return new Promise<void>((resolve) => {
    const started = Date.now();
    const done = () => {
      window.report.off("rendered", done);
      setTimeout(resolve, Math.max(0, 1_000 - (Date.now() - started)));
    };
    window.report.on("rendered", done);
    setTimeout(done, 4_000);
  });
}

/** Runs in the headless page: gives the visuals time to draw, and says which did not. */
async function waitForVisuals({ decor, patience }: { decor: string[]; patience: number }) {
  const page = (await window.report.getPages()).find((p) => p.isActive);
  const visuals = (await page?.getVisuals()) ?? [];
  const late = () =>
    visuals.filter((v) => v.layout.displayState?.mode !== 1 && !decor.includes(v.type) && !window.drawn.has(v.name));
  for (let waited = 0; late().length && waited < patience; waited += 500) await new Promise((r) => setTimeout(r, 500));
  return {
    visuals: visuals.map((v) => ({
      id: v.name,
      title: v.title ?? "",
      type: v.type,
      hidden: v.layout.displayState?.mode === 1,
      x: v.layout.x,
      y: v.layout.y,
      w: v.layout.width,
      h: v.layout.height,
    })),
    notDrawn: late().map((v) => v.title || v.type),
    errors: [...new Set(window.visualErrors)],
  };
}

/** A visual queried again is drawn pale, then for good, after Power BI said it was done: two same pictures in a row. */
async function untilStill(page: Page, frame: { width: number; height: number }) {
  const end = Date.now() + 15_000;
  let before: Buffer | undefined;
  let same = 0;
  while (Date.now() < end && same < 2) {
    await page.waitForTimeout(400);
    const now = await page.screenshot({ type: "png", clip: { x: 0, y: 0, ...frame }, scale: "css" });
    same = before?.equals(now) ? same + 1 : 0;
    before = now;
  }
}

/** Where the visuals are on the page, read in the drawing (see places.ts). */
async function placesOf(page: Page, visuals: ShotVisual[], size: { w: number; h: number }): Promise<Map<string, Box>> {
  const known = visuals.filter((v) => !v.hidden);
  const frame = page.frames().find((f) => /reportEmbed/i.test(f.url()));
  if (!frame) return new Map();
  const scale = frameOf(size).width / size.w;
  for (let attempt = 0; ; attempt++) {
    const drawn: DrawnBox[] = await frame.evaluate((k) => {
      return [...document.querySelectorAll("visual-container")].flatMap((host) => {
        const inner = host.querySelector(".visualContainer") ?? host.firstElementChild;
        if (!inner) return [];
        const r = inner.getBoundingClientRect();
        const h = host.getBoundingClientRect();
        if (!r.width || !r.height) return [];
        return [{ x: r.x / k, y: r.y / k, w: r.width / k, h: r.height / k, hx: h.x / k, hy: h.y / k }];
      });
    }, scale);
    const found = matchPlaces(known, drawn);
    if (!found.missing || attempt >= 8) return found.places;
    await page.waitForTimeout(400);
  }
}

/** Parts of a picture (fractions of its size). */
export async function cropPicture(
  png: Uint8Array,
  parts: Box[],
  type: "image/png" | "image/webp" = "image/png",
): Promise<Buffer[]> {
  if (!parts.length) return [];
  const page = await newPage();
  try {
    const cut = await page.evaluate(
      async ({ data, parts, type }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const { naturalWidth: W, naturalHeight: H } = image;
        return parts.map((part) => {
          const x = Math.max(0, Math.round(part.x * W));
          const y = Math.max(0, Math.round(part.y * H));
          const width = Math.max(1, Math.min(W - x, Math.round(part.w * W)));
          const height = Math.max(1, Math.min(H - y, Math.round(part.h * H)));
          const canvas = Object.assign(document.createElement("canvas"), { width, height });
          canvas.getContext("2d")?.drawImage(image, x, y, width, height, 0, 0, width, height);
          return canvas.toDataURL(type, 0.92).split(",")[1] ?? "";
        });
      },
      { data: Buffer.from(png).toString("base64"), parts, type },
    );
    return cut.map((data) => Buffer.from(data, "base64"));
  } finally {
    await closePage(page).catch(() => undefined);
  }
}
