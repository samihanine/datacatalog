/**
 * `bun run demo`: the app with the sample catalog's reports drawn by a stand-in for Power BI. Nothing is sent to
 * Microsoft: it serves to try the previews, the check and the guides, and to test them.
 */
import { auth, startServer } from "../server/app";
import { engine } from "../server/capture";
import { liveSource } from "../server/live";
import { parseLink } from "../shared/links";
import { SAMPLE_DATA } from "../src/catalog/sample-data";

export interface DemoVisual {
  name: string;
  title: string;
  type: string;
  /** Place on the page, or within its group. */
  x: number;
  y: number;
  w: number;
  h: number;
  group?: { x: number; y: number };
  /** By place in the visual; `as`: the name it is shown under. */
  fields?: Record<string, { table: string; column?: string; measure?: string; as?: string }[]>;
}
export interface DemoPage {
  name: string;
  displayName: string;
  size: { width: number; height: number };
  visuals: DemoVisual[];
}

/** The id of the report's copy in any app. */
const DEMO_COPY = "00000000-0000-4000-8000-0000000000aa";

/** The fields of the visuals of the sample, one of them renamed. */
const FIELDS: Record<string, DemoVisual["fields"]> = {
  "Headline cards": {
    Data: [{ table: "commerce.order", measure: "commerce.order.net_amount", as: "Net sales" }],
  },
  "Trend chart": {
    Category: [{ table: "commerce.order", column: "commerce.order.ordered_at" }],
    Y: [{ table: "commerce.order", measure: "commerce.order.net_amount", as: "Net amount" }],
    Tooltips: [{ table: "commerce.order", column: "commerce.order.unknown" }],
  },
};

const typeOf = (name: string) => {
  if (/^(region|period|unit)$/i.test(name)) return "slicer";
  if (/table/i.test(name)) return "tableEx";
  return /cards/i.test(name) ? "cardVisual" : "columnChart";
};

/** Each report of the sample, its sections one under the other, plus a page and a visual nobody has described. */
function demoReports() {
  const reports: Record<string, DemoPage[]> = {};
  for (const report of SAMPLE_DATA.report) {
    const id = parseLink(report.url)?.report;
    if (!id) continue;
    const pages = SAMPLE_DATA.page
      .filter((page) => page.report_name === report.report_name)
      .map((page): DemoPage => {
        const visuals: DemoVisual[] = [];
        let y = 80;
        for (const section of SAMPLE_DATA.section.filter((s) => s.page_name === page.page_name)) {
          const mine = SAMPLE_DATA.visual.filter((v) => v.section_name === section.section_name);
          const slicers = mine.every((v) => typeOf(v.visual_name ?? "") === "slicer");
          const h = slicers ? 60 : /cards/i.test(mine[0]?.visual_name ?? "") ? 110 : 300;
          const w = Math.round((1240 - 10 * (mine.length - 1)) / mine.length);
          mine.forEach((visual, i) => {
            const x = i * (w + 10);
            const name = parseLink(visual.url)?.visual ?? "";
            const at = {
              name,
              title: visual.visual_name ?? "",
              type: typeOf(visual.visual_name ?? ""),
              w,
              h,
              fields: FIELDS[visual.visual_name ?? ""],
            };
            // The slicers are in a group, as in many real reports: Power BI gives their place within it.
            visuals.push(slicers ? { ...at, x, y: 0, group: { x: 20, y } } : { ...at, x: 20 + x, y });
          });
          y += h + 14;
        }
        if (page.page_name === "Overview")
          visuals.push({ name: "best-stores", title: "Best stores", type: "tableEx", x: 20, y, w: 1240, h: 200 });
        return {
          name: parseLink(page.url)?.page ?? "",
          displayName: page.page_name ?? "",
          size: { width: 1280, height: Math.max(720, y + 220) },
          visuals,
        };
      });
    if (report.report_name === "Sales Performance")
      pages.push({
        name: "stores",
        displayName: "Stores",
        size: { width: 1280, height: 720 },
        visuals: [{ name: "store-map", title: "Store map", type: "map", x: 20, y: 80, w: 1240, h: 600 }],
      });
    reports[id] = pages;
  }
  return reports;
}

/** Runs in the headless page, in the place of Power BI's library. */
function fakeLibrary(reports: Record<string, DemoPage[]>) {
  window.powerbi = {
    reset() {},
    embed(element, options) {
      const { id, pageName, visualName, settings } = options as {
        id: string;
        pageName?: string;
        visualName?: string;
        settings?: { customLayout?: { displayOption: number } };
      };
      let wide = settings?.customLayout?.displayOption === 1;
      // One visual asked for: a page as large as its place, with nothing else on it.
      const alone = (page: DemoPage): DemoPage => ({
        ...page,
        size: { width: element.clientWidth, height: element.clientHeight },
        visuals: page.visuals
          .filter((visual) => visual.name === visualName)
          .map((visual) => ({
            ...visual,
            x: 0,
            y: 0,
            w: element.clientWidth,
            h: element.clientHeight,
            group: undefined,
          })),
      });
      const pages = visualName ? reports[id]?.filter((page) => page.name === pageName).map(alone) : reports[id];
      const handlers: Record<string, ((event: EmbedEvent) => void)[]> = {};
      const emit = (name: string, detail?: EmbedEvent["detail"]) => {
        for (const handler of [...(handlers[name] ?? [])]) handler({ detail });
      };
      let active = Math.max(0, pages?.findIndex((page) => page.name === pageName) ?? 0);
      let filters: unknown[] = [];
      let zoom = 0; // 0: as wide as the place
      const fitting = () => element.clientWidth / (pages?.[active]?.size.width ?? 1);
      const frame = document.createElement("iframe");
      frame.style.cssText = "border:0;width:100%;height:100%;display:block";
      frame.src = "about:blank#reportEmbed";
      element.replaceChildren(frame);
      const draw = () => {
        const page = pages?.[active];
        const body = frame.contentDocument?.body;
        if (!page || !body) return;
        const whole = Math.min(fitting(), element.clientHeight / page.size.height);
        const k = visualName || !wide ? whole : zoom || fitting();
        body.style.cssText = `margin:0;background:#fff;font-family:sans-serif;overflow:${wide ? "auto" : "hidden"}`;
        body.innerHTML = visualName
          ? "<i></i>"
          : `<div style="position:absolute;left:${20 * k}px;top:${20 * k}px;font-size:${24 * k}px">${page.displayName}${filters.length ? ` <small style="color:#888">(${filters.length} filter)</small>` : ""}</div>`;
        // The title of the page goes to the next one, as the tabs of a real report would.
        (body.firstElementChild as HTMLElement).onclick = () => {
          active = (active + 1) % (pages?.length ?? 1);
          emit("pageChanged", { newPage: pages?.[active] });
          draw();
        };
        for (const visual of page.visuals) {
          const host = document.createElement("visual-container");
          host.style.cssText = `position:absolute;left:${(visual.group?.x ?? 0) * k}px;top:${(visual.group?.y ?? 0) * k}px`;
          const bars = Array.from({ length: 24 }, (_, i) => 25 + ((i * 37 + visual.name.length * 11) % 70));
          const plot = /table/i.test(visual.type)
            ? bars
                .slice(0, 9)
                .map(
                  (n, i) =>
                    `<div style="display:flex;justify-content:space-between;border-bottom:1px solid #eee;padding:${3 * k}px">Row ${i + 1}<span>${n * 131}</span></div>`,
                )
                .join("")
            : visual.type === "slicer"
              ? `<div style="border:1px solid #bbb;padding:${4 * k}px">All</div>`
              : visual.type === "cardVisual"
                ? `<div style="font-size:${34 * k}px">25.6M &nbsp; 73.2M &nbsp; 512.1M</div>`
                : `<div style="display:flex;align-items:flex-end;gap:${4 * k}px;height:80%">${bars.map((n) => `<i style="flex:1;height:${n}%;background:#4a7fb5"></i>`).join("")}</div>`;
          host.innerHTML = `<div class="visualContainer" style="position:absolute;box-sizing:border-box;overflow:hidden;left:${visual.x * k}px;top:${visual.y * k}px;width:${visual.w * k}px;height:${visual.h * k}px;border:1px solid #ddd;padding:${6 * k}px;font-size:${13 * k}px"><b>${visual.title}</b>${plot}</div>`;
          host.onclick = () => emit("visualClicked", { visual, page });
          body.append(host);
        }
        setTimeout(() => {
          for (const visual of page.visuals) emit("visualRendered", { name: visual.name });
          emit("rendered");
        }, 60);
      };
      new ResizeObserver(draw).observe(element);
      setTimeout(() => {
        if (!pages) return emit("error", { message: "LoadReportFailed" });
        emit("loaded");
        draw();
      }, 50);
      return {
        on(name, handler) {
          handlers[name] = [...(handlers[name] ?? []), handler];
        },
        off(name, handler) {
          handlers[name] = handler ? (handlers[name] ?? []).filter((h) => h !== handler) : [];
        },
        getPages: async () =>
          (pages ?? []).map((page, i) => ({
            name: page.name,
            displayName: page.displayName,
            isActive: i === active,
            defaultSize: page.size,
            async setActive() {
              active = i;
              draw();
            },
            getVisuals: async () =>
              page.visuals.map(({ name, title, type, x, y, w, h, fields = {} }) => ({
                name,
                title,
                type,
                layout: { x, y, width: w, height: h },
                getFilters: async () => [],
                getCapabilities: async () => ({ dataRoles: Object.keys(fields).map((role) => ({ name: role })) }),
                getDataFields: async (role: string) => (fields[role] ?? []).map(({ as: _as, ...target }) => target),
                getDataFieldDisplayName: async (role: string, i: number) => {
                  const field = fields[role]?.[i];
                  return field?.as ?? field?.measure ?? field?.column ?? "";
                },
              })),
            getFilters: async () => (i ? [] : [{ target: { table: "crm.account", column: "crm.account.churned_at" } }]),
          })),
        getFilters: async () => [{ target: { table: "crm.opportunity", column: "crm.opportunity.owner" } }],
        async updateFilters(_operation, next) {
          filters = next;
          draw();
        },
        async updateSettings(next) {
          wide = next.customLayout?.displayOption === 1;
          zoom = 0;
          draw();
        },
        getZoom: async () => zoom || fitting(),
        async setZoom(next) {
          zoom = next;
          draw();
        },
        async setAccessToken() {},
        bookmarksManager: {
          capture: async () => ({ state: `demo:${active}` }),
          async applyState() {
            filters = [];
            draw();
          },
        },
      };
    },
  };
}

/** The same small semantic model for every address, as DAX describes it. */
function demoModel(query: string) {
  if (query.includes("TABLES"))
    return [
      { "[Name]": "Stores", "[IsHidden]": false },
      { "[Name]": "Measures", "[IsHidden]": false },
      { "[Name]": "Bridge", "[IsHidden]": true },
      { "[Name]": "LocalDateTable_1", "[IsHidden]": true },
    ];
  if (query.includes("COLUMNS"))
    return [
      { "[Table]": "Stores", "[Name]": "Store", "[IsHidden]": false },
      { "[Table]": "Stores", "[Name]": "City", "[IsHidden]": false },
      { "[Table]": "Stores", "[Name]": "Store key", "[IsHidden]": true },
      { "[Table]": "Stores", "[Name]": "RowNumber-1", "[IsHidden]": true },
      { "[Table]": "Bridge", "[Name]": "Store key", "[IsHidden]": true },
    ];
  return [
    {
      "[Table]": "Measures",
      "[Name]": "Open stores",
      "[DisplayFolder]": "Network\\Size",
      "[Expression]": "COUNTROWS ( Stores )",
      "[IsHidden]": false,
    },
  ];
}

/** Puts the stand-in in the place of Power BI. `reports`: the pages it draws, by report id. */
export function standIn(reports: Record<string, DemoPage[]> = demoReports()) {
  engine.token = async () => "demo";
  engine.library = async () => `(${fakeLibrary.toString()})(${JSON.stringify(reports)})`;
  const user = { signedIn: true, account: "demo@example.com", name: "Demo" };
  auth.status = async () => user;
  auth.signIn = async () => ({ userCode: "DEMO", verificationUri: "https://example.com", expiresAt: Date.now() });
  auth.signOut = () => undefined;
  liveSource.tenant = async () => "00000000-0000-4000-8000-00000000000f";
  const config = Buffer.from(JSON.stringify({ clusterUrl: "https://example.com" })).toString("base64");
  liveSource.get = async <T>(path: string, body?: unknown) =>
    (path.endsWith("/executeQueries")
      ? { results: [{ tables: [{ rows: demoModel(JSON.stringify(body)) }] }] }
      : path.endsWith("/reports") && path.startsWith("/apps/")
        ? { value: [{ id: DEMO_COPY, originalReportId: "00000000-0000-4000-8000-000000000001" }] }
        : { name: "Demo", embedUrl: `https://example.com/?config=${config}` }) as T;
}

if (import.meta.main) {
  standIn();
  const server = startServer();
  console.log(`Datacatalog (demo, without Power BI): http://localhost:${server.port}`);
}
