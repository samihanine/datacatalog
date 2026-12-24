/** Power BI links → ids, and back. Used by the app and by the server; nothing here makes a request. */

const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** What a Power BI address points to: a report, and maybe one of its pages and one of its visuals. */
export interface PowerBiLink {
  report: string;
  /** The app the report was opened from, when it was. */
  app?: string;
  /** The workspace of the report (none for "My workspace" and for an app). */
  group?: string;
  page?: string;
  visual?: string;
}

const pick = (url: string, ...patterns: RegExp[]) => {
  for (const pattern of patterns) {
    const found = pattern.exec(url)?.[1];
    if (found) return decodeURIComponent(found);
  }
  return undefined;
};

/** Reads an address copied from the browser, "Copy link to this visual", or an embed address. */
export function parseLink(url: string | undefined): PowerBiLink | undefined {
  if (!url || !/^https:\/\/([\w-]+\.)*powerbi\.com\//i.test(url.trim())) return undefined;
  const text = url.trim();
  const report = pick(
    text,
    new RegExp(`/(?:reports|rdlreports)/(${ID})`, "i"),
    new RegExp(`[?&]reportId=(${ID})`, "i"),
  )?.toLowerCase();
  if (!report) return undefined;
  const path = new RegExp(`/(?:reports|rdlreports)/${ID}/([^/?#]+)(?:/([^/?#]+))?`, "i").exec(text);
  return {
    report,
    app: pick(text, new RegExp(`/apps/(${ID})`, "i"), new RegExp(`[?&]appId=(${ID})`, "i"))?.toLowerCase(),
    group: pick(text, new RegExp(`/groups/(${ID})`, "i"), new RegExp(`[?&]groupId=(${ID})`, "i"))?.toLowerCase(),
    page: pick(text, /[?&]pageName=([^&#]+)/i) ?? (path?.[1] ? decodeURIComponent(path[1]) : undefined),
    visual: pick(text, /[?&]visual=([^&#]+)/i) ?? (path?.[2] ? decodeURIComponent(path[2]) : undefined),
  };
}

/** The address that opens a report, one of its pages, or one of its visuals. */
export function linkUrl(link: PowerBiLink): string {
  const place = link.app ? `me/apps/${link.app}` : (link.group ?? "me");
  const base = `https://app.powerbi.com/groups/${place}/reports/${link.report}`;
  if (!link.page) return base;
  const page = `${base}/${encodeURIComponent(link.page)}`;
  return link.visual ? `${page}?pbi_source=shareVisual&visual=${encodeURIComponent(link.visual)}` : page;
}

/** The address of a report on its own, without the portal around it. It takes the same id as an embed. */
export function directUrl(link: PowerBiLink): string {
  const query = new URLSearchParams({ reportId: link.report });
  if (link.app) query.set("appId", link.app);
  else if (link.group) query.set("groupId", link.group);
  if (link.page) query.set("pageName", link.page);
  query.set("autoAuth", "true");
  return `https://app.powerbi.com/reportEmbed?${query}`;
}

/** A cell with one address or several (separated by commas, spaces or line breaks). */
export const splitUrls = (value: string | undefined) => (value ?? "").split(/[\s,]+/).filter(Boolean);

/**
 * The address to open for a cell: a visual's in the form Power BI understands, any other as it was typed. In an app the
 * portal wants another id than the embeds, which only the server can ask for (`server/portal.ts`): the report on its own.
 */
export function openUrl(value: string | undefined): string | undefined {
  const first = splitUrls(value)[0];
  if (!first || !/^https?:\/\//i.test(first)) return undefined;
  const link = parseLink(first);
  if (link?.app) return directUrl(link);
  return link?.visual ? linkUrl(link) : first;
}

/** A semantic model, in its workspace. */
export interface DatasetLink {
  dataset: string;
  group?: string;
}

/** Reads the address of a semantic model: its details page, its lineage, its model view, its settings. */
export function parseDatasetLink(url: string | undefined): DatasetLink | undefined {
  const text = url?.trim() ?? "";
  if (!/^https:\/\/([\w-]+\.)*powerbi\.com\//i.test(text) || parseLink(text)) return undefined;
  const dataset = pick(
    text,
    new RegExp(`/(?:datasets|semanticmodels|dataset|modeling)/(${ID})`, "i"),
    new RegExp(`[?&](?:datasetId|semanticModelId)=(${ID})`, "i"),
  )?.toLowerCase();
  if (!dataset) return undefined;
  return {
    dataset,
    group: pick(text, new RegExp(`/groups/(${ID})`, "i"), new RegExp(`[?&]groupId=(${ID})`, "i"))?.toLowerCase(),
  };
}

export const datasetUrl = ({ dataset, group }: DatasetLink) =>
  `https://app.powerbi.com/groups/${group ?? "me"}/datasets/${dataset}/details`;
