/**
 * The local server: the app itself, and what a web page cannot do alone — sign in to Microsoft, take pictures of
 * Power BI reports, write the guides. It only answers this computer, and only pages it served.
 */
import { join, normalize } from "node:path";
import type { ExportFormat, Guide, PptxOptions, ReportEmbed } from "@shared/guide";
import type { Found } from "@shared/import";
import { parseDatasetLink, parseLink } from "@shared/links";
import type { ViewerSource } from "@shared/viewer";
import { authStatus, SignInRequired, signIn, signOut } from "./auth";
import { embedUrl, engine, reportStructure } from "./capture";
import { buildSections, exportCatalog, exportGuide, refreshGuide } from "./guide";
import { reportInfo } from "./live";
import { readDataset } from "./model";
import { portalUrl } from "./portal";
import { keptPicture, preview, type SectionRequest } from "./sections";

const DIST = join(import.meta.dir, "..", "dist");
const IMAGES = join(import.meta.dir, "..", "images");

/** Replaced by `bun run demo`, which needs no account. */
export const auth = { status: authStatus, signIn, signOut };

const failure = (error: unknown) =>
  Response.json(
    { error: error instanceof Error ? error.message : String(error) },
    { status: error instanceof SignInRequired ? 401 : 500 },
  );

/**
 * Another web site open in the same browser must not be able to use the signed-in account: the request has to name
 * this computer (no DNS tricks), and come from a page of this computer.
 */
function allowed(request: Request) {
  const local = (host: string | null | undefined) => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "");
  if (!local(request.headers.get("host"))) return false;
  const origin = request.headers.get("origin");
  if (origin) return local(origin.replace(/^http:\/\//, ""));
  const site = request.headers.get("sec-fetch-site");
  return !site || site === "same-origin" || site === "none";
}

/** Sends the steps of a long work as lines of JSON, then its result. */
function steps<T>(work: (step: (done: number, total: number, label: string) => void) => Promise<T>) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      async start(controller) {
        const send = (value: unknown) => {
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
          } catch {
            // The window was closed: the pictures taken are kept for next time.
          }
        };
        // Something is sent every few seconds: a report takes long to open, and a silent connection is cut.
        const alive = setInterval(() => send({ alive: true }), 5_000);
        try {
          send({ result: await work((done, total, label) => send({ done, total, label })) });
        } catch (error) {
          send({ error: error instanceof Error ? error.message : String(error) });
        }
        clearInterval(alive);
        try {
          controller.close();
        } catch {}
      },
    }),
    { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } },
  );
}

/** The last file written by a long work: too large for its lines of JSON, it is asked for apart, once. */
const written = new Map<string, string>();

async function api(request: Request, path: string): Promise<Response> {
  const route = `${request.method} ${path}`;
  const picture = /^GET \/api\/pictures\/([0-9a-f]+)\.png$/.exec(route)?.[1];
  if (picture) {
    const data = keptPicture(picture);
    return data
      ? new Response(new Uint8Array(data), {
          headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" },
        })
      : new Response("Not found", { status: 404 });
  }
  const file = /^GET \/api\/files\/([0-9a-f-]+)$/.exec(route)?.[1];
  if (file) {
    const html = written.get(file);
    written.delete(file);
    return html === undefined
      ? Response.json({ error: "This file is no longer there. Export it again." }, { status: 404 })
      : new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }
  switch (route) {
    // A plain link of the app: it always leads somewhere, and only to Power BI.
    case "GET /api/open": {
      const link = parseLink(new URL(request.url).searchParams.get("url") ?? "");
      if (!link) return new Response("This is not the address of a Power BI report.", { status: 400 });
      const headers = { Location: await portalUrl(link), "Cache-Control": "no-store" };
      return new Response(null, { status: 302, headers });
    }
    case "GET /api/status":
      return Response.json(await auth.status());
    case "POST /api/sign-in":
      return Response.json(await auth.signIn());
    case "POST /api/sign-out":
      auth.signOut();
      return Response.json({});
    case "POST /api/preview":
      return Response.json(await preview((await request.json()) as SectionRequest));
    case "POST /api/structure": {
      const { url } = (await request.json()) as { url?: string };
      const link = parseLink(url);
      if (!link) throw new Error("The report has no Power BI address.");
      return Response.json({ link, ...(await reportStructure({ ...link, page: undefined, visual: undefined })) });
    }
    case "GET /api/powerbi.js":
      return new Response(await engine.library(), {
        headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" },
      });
    case "POST /api/embed": {
      // The report page embeds the report itself: the one place where the browser is given the token of the user.
      const { url } = (await request.json()) as { url?: string };
      const link = parseLink(url);
      if (!link) throw new Error("The report has no Power BI address.");
      const embed = { id: link.report, embedUrl: embedUrl(link), token: await engine.token() };
      return Response.json(embed satisfies ReportEmbed, { headers: { "Cache-Control": "no-store" } });
    }
    case "POST /api/import": {
      const { url } = (await request.json()) as { url?: string };
      const link = parseLink(url);
      const dataset = parseDatasetLink(url);
      if (link) {
        const whole = { ...link, page: undefined, visual: undefined };
        const [info, structure] = await Promise.all([reportInfo(whole), reportStructure(whole)]);
        const found = {
          kind: "report",
          name: info.name ?? "",
          link: whole,
          dataset: info.datasetId,
          ...structure,
        } as const;
        return Response.json(found satisfies Found);
      }
      if (dataset) return Response.json((await readDataset(dataset)) satisfies Found);
      throw new Error("This is not the address of a Power BI report or semantic model.");
    }
    case "POST /api/guide/prepare": {
      const { guide, refresh } = (await request.json()) as { guide: Guide; refresh?: boolean };
      return steps(async (step) => {
        if (refresh) await refreshGuide(guide);
        const { sections, warnings } = await buildSections(guide, step);
        return { warnings, pictured: sections.filter((s) => s.view).length, sections: sections.length };
      });
    }
    case "POST /api/catalog/export": {
      const { guides, source } = (await request.json()) as { guides: Guide[]; source: ViewerSource };
      return steps(async (step) => {
        const { html, ...said } = await exportCatalog(guides, source, step);
        const id = crypto.randomUUID();
        written.clear();
        written.set(id, html);
        return { id, ...said };
      });
    }
    case "POST /api/guide/export": {
      const { guide, format, options, source } = (await request.json()) as {
        guide: Guide;
        format: ExportFormat;
        options?: PptxOptions;
        source?: ViewerSource;
      };
      const { file, type, extension } = await exportGuide(guide, format, options, source);
      return new Response(new Uint8Array(file), { headers: { "Content-Type": type, "X-Extension": extension } });
    }
  }
  return Response.json({ error: "Not found" }, { status: 404 });
}

/** A file of a folder, never outside it. */
async function fileIn(folder: string, path: string) {
  const full = normalize(join(folder, decodeURIComponent(path)));
  const file = full.startsWith(folder) ? Bun.file(full) : undefined;
  return file && (await file.exists()) ? file : undefined;
}

export function startServer(port = Number(process.env.PORT ?? 4180)) {
  return Bun.serve({
    port,
    hostname: "127.0.0.1",
    idleTimeout: 255,
    async fetch(request) {
      if (!allowed(request)) return new Response("Forbidden", { status: 403 });
      const { pathname } = new URL(request.url);
      if (pathname.startsWith("/api/")) return api(request, pathname).catch(failure);
      if (pathname.startsWith("/images/")) {
        const image = await fileIn(IMAGES, pathname.slice("/images/".length)).catch(() => undefined);
        return image ? new Response(image) : new Response("Not found", { status: 404 });
      }
      const file = await fileIn(DIST, pathname === "/" ? "index.html" : pathname).catch(() => undefined);
      return file ? new Response(file) : new Response("Not found. Build the app first: bun run build", { status: 404 });
    },
  });
}
