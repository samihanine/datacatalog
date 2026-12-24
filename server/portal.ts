/**
 * The address that opens a report of an app in Power BI itself. Such a report has two ids: its own, which embeds use,
 * and the one of its copy in the app, the only one the portal opens. The app's list of reports gives both.
 */
import { directUrl, linkUrl, type PowerBiLink, parseLink } from "@shared/links";
import { liveSource } from "./live";

interface AppReport {
  id: string;
  originalReportId?: string;
}

/** For each app, id of a report → id of its copy. Kept a while: publishing an app again can change them. */
const apps = new Map<string, { at: number; ids: Promise<Map<string, string>> }>();
const KEPT = 10 * 60_000;

async function readApp(app: string) {
  const { value = [] } = await liveSource.get<{ value?: AppReport[] }>(`/apps/${app}/reports`);
  const ids = new Map<string, string>();
  for (const { id, originalReportId } of value) {
    if (originalReportId) ids.set(originalReportId.toLowerCase(), id.toLowerCase());
  }
  // Last, so that the id of a copy always stands for itself.
  for (const { id } of value) ids.set(id.toLowerCase(), id.toLowerCase());
  return ids;
}

function idsOf(app: string) {
  const known = apps.get(app);
  if (known && Date.now() - known.at < KEPT) return known.ids;
  const ids = readApp(app).catch(() => {
    // Asked again next time: the network or the sign-in may be back.
    apps.delete(app);
    return new Map<string, string>();
  });
  apps.set(app, { at: Date.now(), ids });
  return ids;
}

/** The address of a link in Power BI. A report the app does not list opens on its own, without the portal around it. */
export async function portalUrl(link: PowerBiLink): Promise<string> {
  if (!link.app) return linkUrl(link);
  const report = (await idsOf(link.app)).get(link.report);
  return report ? linkUrl({ ...link, report }) : directUrl(link);
}

/** The same for the addresses of a guide, read once and then given one by one. Any other address stays as it is. */
export async function portalUrls(urls: (string | undefined)[]) {
  const found = new Map<string, string>();
  await Promise.all(
    urls.map(async (url) => {
      const link = parseLink(url);
      if (url && link) found.set(url, await portalUrl(link));
    }),
  );
  return <T extends string | undefined>(url: T): T => ((url && found.get(url)) ?? url) as T;
}
