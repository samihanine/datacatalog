import type { ExportFormat, Guide, PptxOptions, ReportEmbed, ReportStructure, SectionPreview } from "@shared/guide";
import type { Found } from "@shared/import";
import type { PowerBiLink } from "@shared/links";
import type { ViewerSource } from "@shared/viewer";
import { useSyncExternalStore } from "react";
import { viewer } from "./viewer";

/** The local server (`bun run start`). Opened as a single HTML file, or hosted elsewhere, the app works without it. */
export interface ServerState {
  /** Undefined until the first answer. */
  available?: boolean;
  signedIn: boolean;
  account?: string;
  name?: string;
  /** A sign-in waiting for its code to be typed on Microsoft's page. */
  signIn?: { userCode: string; verificationUri: string; expiresAt: number; error?: string };
  error?: string;
}

let state: ServerState = { signedIn: false };
const listeners = new Set<() => void>();
const set = (next: ServerState) => {
  state = next;
  for (const listener of listeners) listener();
};

async function request(path: string, body?: unknown): Promise<Response> {
  const response = await fetch(
    path,
    body === undefined
      ? undefined
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
  );
  if (response.ok) return response;
  const answer = (await response.json().catch(() => ({}))) as { error?: string };
  // The sign-in ended (password changed, session revoked): the app goes back to its links.
  if (response.status === 401) void refreshServer();
  throw new Error(answer.error ?? `The server answered ${response.status}`);
}
const call = async <T>(path: string, body?: unknown) => (await request(path, body)).json() as Promise<T>;

export async function refreshServer() {
  try {
    const status = await call<Omit<ServerState, "available">>("/api/status");
    set({ ...status, available: true });
  } catch {
    set({ available: false, signedIn: false });
  }
}

export async function signIn() {
  await call("/api/sign-in", {});
  await refreshServer();
}
export async function signOut() {
  await call("/api/sign-out", {});
  await refreshServer();
}

// An exported file has no server to look for.
let started = Boolean(viewer);
export function useServer(): ServerState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      if (!started) {
        started = true;
        void refreshServer();
      }
      return () => void listeners.delete(listener);
    },
    () => state,
  );
}

export interface PreviewRequest {
  pageUrl?: string;
  filters: string;
  visuals: { name: string; type: string; url?: string }[];
}

const previews = new Map<string, Promise<SectionPreview>>();

/** The picture of a section, kept while the app is open. */
export function preview(wanted: PreviewRequest, refresh = false): Promise<SectionPreview> {
  const key = JSON.stringify(wanted);
  const kept = previews.get(key);
  if (kept && !refresh) return kept;
  const asked = call<SectionPreview>("/api/preview", { ...wanted, refresh });
  previews.set(key, asked);
  asked.catch(() => previews.delete(key));
  return asked;
}
/** The kept picture was forgotten by the server (it restarted): asked again. */
export const forgetPreview = (wanted: PreviewRequest) => previews.delete(JSON.stringify(wanted));

export const reportStructure = (url: string) =>
  call<ReportStructure & { link: PowerBiLink }>("/api/structure", { url });

export const reportEmbed = (url: string) => call<ReportEmbed>("/api/embed", { url });

let library: Promise<void> | undefined;
/** Power BI's own library, given by the server and only loaded where a report is shown. */
export function loadPowerBi() {
  library ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/api/powerbi.js";
    script.onload = () => resolve();
    script.onerror = () => {
      library = undefined;
      script.remove();
      reject(new Error("Power BI's library could not be loaded."));
    };
    document.head.append(script);
  });
  return library;
}

/** What a report or a semantic model holds, from its address. */
export const readPowerBi = (url: string) => call<Found>("/api/import", { url });

export interface Prepared {
  warnings: string[];
  /** Sections with a picture, of all the sections. */
  pictured: number;
  sections: number;
}

type OnStep = (step: { done: number; total: number; label: string }) => void;

/** Takes every picture of a guide, saying where it is. */
export const prepareGuide = (guide: Guide, refresh: boolean, onStep: OnStep) =>
  follow<Prepared>("/api/guide/prepare", { guide, refresh }, onStep);

export interface ExportedCatalog {
  blob: Blob;
  warnings: string[];
  /** The reports that could not be pictured. */
  missing: string[];
}

/** The app as one file, with the pictures of several reports. */
export async function exportCatalog(guides: Guide[], source: ViewerSource, onStep: OnStep): Promise<ExportedCatalog> {
  const { id, ...said } = await follow<{ id: string; warnings: string[]; missing: string[] }>(
    "/api/catalog/export",
    { guides, source },
    onStep,
  );
  return { ...said, blob: await (await request(`/api/files/${id}`)).blob() };
}

/** Runs a long work of the server, which says where it is until its result. */
async function follow<T>(path: string, body: unknown, onStep: OnStep): Promise<T> {
  const response = await request(path, body);
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const part = await reader?.read();
    if (!part || part.done) throw new Error("The server stopped before the end.");
    rest += decoder.decode(part.value, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const message = JSON.parse(line) as {
        result?: T;
        error?: string;
        done?: number;
        total: number;
        label: string;
      };
      if (message.error) throw new Error(message.error);
      if (message.result) return message.result;
      if (message.done !== undefined) onStep({ done: message.done, total: message.total, label: message.label });
    }
  }
}

/** `source`: the rows, for the file that is the app itself. */
export async function exportGuide(guide: Guide, format: ExportFormat, options: PptxOptions, source?: ViewerSource) {
  const response = await request("/api/guide/export", { guide, format, options, source });
  return { blob: await response.blob(), extension: response.headers.get("X-Extension") ?? "bin" };
}
