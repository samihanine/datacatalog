/**
 * Live visuals in a PowerPoint: Microsoft's own Power BI add-in (Insert › Power BI) written into the file, already set
 * on its visual. Each takes the place of a picture, which stays under it where the add-in cannot run (no licence, no
 * access, an old PowerPoint).
 */
import { randomUUID } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Box, GuidePage } from "@shared/guide";
import { linkUrl, type PowerBiLink } from "@shared/links";
import type JSZip from "jszip";
import { accessToken, tenant } from "./auth";
import type { PageShot, ShotVisual } from "./capture";

const API = "https://api.powerbi.com/v1.0/myorg";
interface ReportInfo {
  name?: string;
  datasetId?: string;
  embedUrl?: string;
}

/** Replaced by `bun run demo`. */
export const liveSource = {
  tenant,
  /** `body`: for a query, which Power BI takes as a POST. */
  async get<T>(path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw new Error(`Power BI answered ${response.status} to ${path}`);
    return (await response.json()) as T;
  },
};

/** The cluster a report is on, as its embed address gives it. The add-in does not start without it. */
const configOf = (url?: string) => {
  try {
    const config = new URL(url ?? "").searchParams.get("config");
    return config && JSON.parse(Buffer.from(config, "base64").toString()).clusterUrl ? config : undefined;
  } catch {
    return undefined;
  }
};

export interface LiveReport {
  link: PowerBiLink;
  info: ReportInfo;
  config: string;
  tenant?: string;
}

/** What the API says of a report, wherever it is; nothing when it is only shared for viewing. */
export async function reportInfo(link: PowerBiLink): Promise<ReportInfo> {
  const places = [
    ...(link.app ? [`/apps/${link.app}/reports/${link.report}`] : []),
    ...(link.group ? [`/groups/${link.group}/reports/${link.report}`] : []),
    `/reports/${link.report}`,
  ];
  for (const path of places) {
    const found = await liveSource.get<ReportInfo>(path).catch(() => undefined);
    if (found) return found;
  }
  return {};
}

/** What the add-ins of a report share. */
export async function liveReport(link: PowerBiLink): Promise<LiveReport> {
  const info = await reportInfo(link);
  let config = configOf(info.embedUrl);
  if (!config) {
    // A report the API does not read (shared for viewing only): any other one is on the same cluster.
    const { value = [] } = await liveSource.get<{ value?: ReportInfo[] }>("/reports").catch(() => ({ value: [] }));
    config = value.map((report) => configOf(report.embedUrl)).find(Boolean);
  }
  if (!config) throw new Error("Power BI did not say where this report is hosted: export the pictures instead.");
  return { link, info, config, tenant: await liveSource.tenant().catch(() => undefined) };
}

/** A bookmark state (base64 of gzipped JSON) with its Filters pane hidden. */
export function withoutFilterPane(state: string): string {
  try {
    const bookmark = JSON.parse(gunzipSync(Buffer.from(state, "base64")).toString("utf8"));
    const view = bookmark.explorationState ?? bookmark;
    if (!view || typeof view !== "object" || !("sections" in view || "activeSection" in view)) return state;
    const no = { expr: { Literal: { Value: "false" } } };
    const pane = [{ properties: { visible: no, expanded: no } }];
    view.objects = { ...view.objects, merge: { ...view.objects?.merge, outspacePane: pane } };
    return gzipSync(Buffer.from(JSON.stringify(bookmark))).toString("base64");
  } catch {
    return state;
  }
}

/** The settings of the add-in that shows one visual. */
export function liveVisual(report: LiveReport, shot: PageShot, visual: ShotVisual, page: GuidePage) {
  const { link, info, config, tenant: ctid } = report;
  const state = shot.state && withoutFilterPane(shot.state);
  const place: Record<string, string> = link.app ? { appId: link.app } : link.group ? { groupId: link.group } : {};
  const query = new URLSearchParams({ reportId: link.report, ...place, config, ...(ctid && { ctid }) });
  query.set("disableSensitivityBanner", "true");
  const url = linkUrl({ ...link, page: shot.page.id, visual: visual.id });
  return {
    reportUrl: ctid ? `${url}&ctid=${ctid}` : url,
    reportName: info.name ?? "Power BI",
    reportState: "CONNECTED",
    embedUrl: `/reportEmbed?${query}`,
    datasetId: info.datasetId,
    pageName: shot.page.id,
    pageDisplayName: page.name,
    visualName: visual.id,
    artifactName: visual.title || undefined,
    bookmark: state,
    initialStateBookmark: state,
    backgroundColor: "#FFFFFF",
    // As little of the add-in's own interface as it allows.
    isFooterCollapsed: true,
    isFiltersActionButtonVisible: false,
    isVisualContainerHeaderHidden: true,
    artifactViewState: "live",
    reportEmbeddedTime: new Date().toISOString(),
  };
}
export type LiveSettings = ReturnType<typeof liveVisual>;

const escapeXml = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
const WE = "http://schemas.microsoft.com/office/webextensions/webextension/2010/11";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function extension(settings: LiveSettings) {
  const properties = Object.entries(settings)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `<we:property name="${name}" value="${escapeXml(JSON.stringify(value))}"/>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<we:webextension xmlns:we="${WE}" id="{${randomUUID().toUpperCase()}}"><we:reference id="wa200003233" version="2.0.0.3" store="en-US" storeType="OMEX"/><we:alternateReferences><we:reference id="WA200003233" version="2.0.0.3" store="WA200003233" storeType="OMEX"/></we:alternateReferences><we:properties>${properties}</we:properties><we:bindings/><we:snapshot xmlns:r="${REL}" r:embed="rId1"/></we:webextension>`;
}

/** An add-in and its place on the slide, in inches: larger than its picture, which keeps its proportions. */
export interface LiveAddin {
  settings: LiveSettings;
  box: Box;
}

/** The name of the picture an add-in stands for. */
export const liveName = (n: number) => `Power BI live ${n}`;

const emu = (inches: number) => Math.round(inches * 914400);

/** Puts the add-ins in a PowerPoint. The picture that bears the name of one is only left where it cannot run. */
export async function withLive(zip: JSZip, live: LiveAddin[]) {
  if (!live.length) return;
  for (const path of Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))) {
    const relsPath = `${path.replace("slides/", "slides/_rels/")}.rels`;
    let slide = (await zip.file(path)?.async("string")) ?? "";
    let rels = (await zip.file(relsPath)?.async("string")) ?? "";
    slide = slide.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, (pic) => {
      const n = Number(/<p:cNvPr [^>]*name="Power BI live (\d+)"/.exec(pic)?.[1] ?? -1);
      const id = /<p:cNvPr id="(\d+)"/.exec(pic)?.[1];
      const media = /r:embed="([^"]+)"/.exec(pic)?.[1];
      const image = new RegExp(`<Relationship [^>]*Id="${media}"[^>]*>`).exec(rels)?.[0].match(/Target="([^"]+)"/)?.[1];
      const addin = live[n];
      if (!addin || !id || !image) return pic;
      const { settings, box } = addin;
      const place = `<a:off x="${emu(box.x)}" y="${emu(box.y)}"/><a:ext cx="${emu(box.w)}" cy="${emu(box.h)}"/>`;
      const part = `webextension${n + 1}.xml`;
      zip.file(`ppt/webextensions/${part}`, extension(settings));
      zip.file(
        `ppt/webextensions/_rels/${part}.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/image" Target="${image}"/></Relationships>`,
      );
      rels = rels.replace(
        "</Relationships>",
        `<Relationship Id="rIdLive${n}" Type="http://schemas.microsoft.com/office/2011/relationships/webextension" Target="../webextensions/${part}"/></Relationships>`,
      );
      return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:we="${WE}" xmlns:pca="http://schemas.microsoft.com/office/powerpoint/2013/contentapp" Requires="we pca"><p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${liveName(n)}" title="Microsoft Power BI"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm>${place}</p:xfrm><a:graphic><a:graphicData uri="${WE}"><we:webextensionref r:id="rIdLive${n}"/></a:graphicData></a:graphic></p:graphicFrame></mc:Choice><mc:Fallback>${pic}</mc:Fallback></mc:AlternateContent>`;
    });
    zip.file(path, slide);
    zip.file(relsPath, rels);
  }
  const types = "[Content_Types].xml";
  const parts = Object.keys(zip.files).filter((p) => /^ppt\/webextensions\/[^/]+\.xml$/.test(p));
  const overrides = parts.map(
    (p) => `<Override PartName="/${p}" ContentType="application/vnd.ms-office.webextension+xml"/>`,
  );
  zip.file(
    types,
    ((await zip.file(types)?.async("string")) ?? "").replace("</Types>", `${overrides.join("")}</Types>`),
  );
}
