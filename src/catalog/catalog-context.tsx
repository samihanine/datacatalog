import type ExcelJS from "exceljs";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { baseName, downloadBlob } from "@/lib/utils";
import { viewer } from "@/lib/viewer";
import {
  analyzeWorkbook,
  type CatalogData,
  createWorkbook,
  formatWorkbook,
  loadWorkbook,
  readCatalogData,
  type StructureReport,
  saveWorkbook,
  setupWorkbook,
} from "./excel";
import {
  canWriteFiles,
  forgetHandle,
  hasPermission,
  pickExcelFile,
  rememberHandle,
  storedHandle,
  writeFile,
} from "./file-access";
import { buildCatalog, type Catalog } from "./model";

type Source = { kind: "file"; handle: FileSystemFileHandle } | { kind: "upload"; file: File } | { kind: "demo" };

export type Status = "starting" | "welcome" | "reconnect" | "loading" | "setup" | "ready" | "error";

interface CatalogState {
  status: Status;
  fileName?: string;
  /** False for uploads and the demo: changes stay in memory and can be downloaded. */
  canWrite: boolean;
  kind?: Source["kind"];
  catalog?: Catalog;
  report?: StructureReport;
  error?: string;
  syncedAt?: Date;
  /** True when the in-memory workbook holds structure or formatting not yet saved anywhere. */
  pendingDownload: boolean;
}

interface CatalogApi extends CatalogState {
  /** The rows of the workbook as they are now. */
  readRows: () => CatalogData | undefined;
  pickFile: () => Promise<void>;
  reconnect: () => Promise<void>;
  openUpload: (file: File) => Promise<void>;
  openDemo: () => void;
  runSetup: (options: { sampleData: boolean }) => Promise<void>;
  reload: () => Promise<void>;
  close: () => Promise<void>;
  download: () => Promise<void>;
  /** Editor mode: every element gets edit, add and delete buttons. */
  editor: boolean;
  setEditor: (on: boolean) => void;
  /**
   * Applies row edits to the workbook and saves it. Resolves true once saved (or kept in memory for uploads and the
   * demo), false when nothing was changed, for example because the file changed on disk in the meantime.
   */
  mutate: (edit: (wb: ExcelJS.Workbook) => void, message: string) => Promise<boolean>;
}

const CatalogContext = createContext<CatalogApi | null>(null);

const EDITOR_KEY = "datacatalog:editor";
const POLL_MS = 2000;
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const DEMO_NAME = "datacatalog-sample.xlsx";

/** An exported file opens on its own rows; the app looks for the last workbook. */
const opened = (): CatalogState => ({
  status: viewer ? "ready" : "starting",
  catalog: viewer && {
    ...buildCatalog(viewer.data as CatalogData),
    images: new Map(Object.entries(viewer.images)),
  },
  canWrite: false,
  pendingDownload: false,
});

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CatalogState>(opened);
  const source = useRef<Source | undefined>(undefined);
  const workbook = useRef<ExcelJS.Workbook | undefined>(undefined);
  /** The file as it was read: given back as a copy before its columns are renamed. */
  const original = useRef<ArrayBuffer | undefined>(undefined);
  const lastModified = useRef(0);
  const busy = useRef(false);
  const [editor, setEditorState] = useState(() => !viewer && localStorage.getItem(EDITOR_KEY) === "1");
  const setEditor = useCallback((on: boolean) => {
    setEditorState(on);
    localStorage.setItem(EDITOR_KEY, on ? "1" : "0");
  }, []);

  const patch = useCallback((next: Partial<CatalogState>) => setState((s) => ({ ...s, ...next })), []);

  const show = useCallback(
    (wb: ExcelJS.Workbook, extra: Partial<CatalogState> = {}) => {
      workbook.current = wb;
      patch({
        status: "ready",
        catalog: buildCatalog(readCatalogData(wb)),
        report: undefined,
        error: undefined,
        syncedAt: new Date(),
        ...extra,
      });
    },
    [patch],
  );

  /** Writes the workbook back, unless the file changed on disk since it was read (someone saved it in Excel). */
  const persist = useCallback(async (wb: ExcelJS.Workbook): Promise<"saved" | "stale" | "failed" | "readonly"> => {
    const src = source.current;
    if (src?.kind !== "file") return "readonly";
    try {
      const onDisk = await src.handle.getFile();
      if (onDisk.lastModified !== lastModified.current) return "stale";
      await writeFile(src.handle, await saveWorkbook(wb));
      lastModified.current = (await src.handle.getFile()).lastModified;
      return "saved";
    } catch (error) {
      toast.warning("Could not update the Excel file", {
        id: "write-failed",
        description: "It is probably open in Excel. Close it there, then save again: nothing was changed.",
      });
      console.warn(error);
      return "failed";
    }
  }, []);

  const load = useCallback(
    async (src: Source, options: { silent?: boolean } = {}) => {
      if (busy.current) return;
      busy.current = true;
      source.current = src;
      const canWrite = src.kind === "file";
      if (!options.silent) patch({ status: "loading", canWrite, kind: src.kind, error: undefined });
      try {
        let wb: ExcelJS.Workbook;
        let fileName = DEMO_NAME;
        if (src.kind === "demo") {
          wb = createWorkbook({ sampleData: true });
        } else {
          const file = src.kind === "file" ? await src.handle.getFile() : src.file;
          fileName = file.name;
          lastModified.current = file.lastModified;
          original.current = await file.arrayBuffer();
          wb = await loadWorkbook(original.current);
        }
        const report = analyzeWorkbook(wb);
        if (report.needsSetup) {
          workbook.current = wb;
          patch({ status: "setup", report, fileName, canWrite, catalog: undefined });
          return;
        }
        const changed = formatWorkbook(wb);
        const result = changed ? await persist(wb) : "saved";
        show(wb, { fileName, canWrite, pendingDownload: src.kind === "demo" || result === "readonly" });
      } catch (error) {
        console.error(error);
        if (options.silent) {
          // Probably read while Excel was still saving: keep the last good version, the next save retries.
          toast.warning("Could not read the latest version of the file", {
            id: "reload-failed",
            description: error instanceof Error ? error.message : undefined,
          });
          return;
        }
        patch({
          status: "error",
          error: error instanceof Error ? error.message : "This file could not be read as an Excel workbook.",
        });
      } finally {
        busy.current = false;
      }
    },
    [patch, persist, show],
  );

  // On start, reopen the last file if the browser still allows it.
  useEffect(() => {
    if (viewer) return;
    void (async () => {
      const handle = await storedHandle();
      if (!handle) return patch({ status: "welcome" });
      if (await hasPermission(handle).catch(() => false)) return load({ kind: "file", handle });
      source.current = { kind: "file", handle };
      patch({ status: "reconnect", fileName: handle.name });
    })();
  }, [load, patch]);

  // Pick up changes saved from Excel: poll while the tab is visible, and check again on focus.
  useEffect(() => {
    if (state.status !== "ready" || !state.canWrite) return;
    const check = async () => {
      const src = source.current;
      if (src?.kind !== "file" || busy.current || document.visibilityState !== "visible") return;
      try {
        const file = await src.handle.getFile();
        if (file.lastModified !== lastModified.current) await load(src, { silent: true });
      } catch {
        // The file was moved or deleted: keep showing the last version.
      }
    };
    const id = setInterval(check, POLL_MS);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", check);
    };
  }, [state.status, state.canWrite, load]);

  const mutate = useCallback(
    async (edit: (wb: ExcelJS.Workbook) => void, message: string) => {
      const wb = workbook.current;
      const src = source.current;
      if (!wb || busy.current) return false;
      busy.current = true;
      try {
        if (src?.kind === "file") {
          const onDisk = await src.handle.getFile();
          if (onDisk.lastModified !== lastModified.current) {
            toast.warning("The file changed in Excel, so nothing was saved", {
              description: "The latest version was loaded. Make your change again.",
            });
            busy.current = false;
            await load(src, { silent: true });
            return false;
          }
        }
        try {
          edit(wb);
          formatWorkbook(wb);
        } catch (error) {
          toast.error("Could not apply the change", {
            description: error instanceof Error ? error.message : undefined,
          });
          if (src?.kind === "file") {
            busy.current = false;
            await load(src, { silent: true });
          }
          return false;
        }
        const result = await persist(wb);
        if (result === "failed" || result === "stale") {
          if (result === "stale") toast.warning("The file changed in Excel, so nothing was saved");
          if (src?.kind === "file") {
            busy.current = false;
            await load(src, { silent: true });
          }
          return false;
        }
        show(wb, { pendingDownload: result !== "saved" });
        toast.success(message, {
          description: result === "readonly" ? "Kept in memory: download a copy to keep it." : "Excel file updated.",
        });
        return true;
      } finally {
        busy.current = false;
      }
    },
    [load, persist, show],
  );

  const api = useMemo<CatalogApi>(
    () => ({
      ...state,
      editor,
      setEditor,
      mutate,
      readRows: () => workbook.current && readCatalogData(workbook.current),
      pickFile: async () => {
        if (!canWriteFiles) {
          // Firefox and Safari: read the file once, changes can only be downloaded.
          const input = Object.assign(document.createElement("input"), { type: "file", accept: ".xlsx" });
          input.onchange = () => {
            const file = input.files?.[0];
            if (file) void load({ kind: "upload", file });
          };
          input.click();
          return;
        }
        try {
          const handle = await pickExcelFile();
          if (!handle) return;
          if (!(await hasPermission(handle, true))) {
            toast.error("Write access was refused", { description: "The app needs it to set up and color the file." });
            return;
          }
          await rememberHandle(handle);
          await load({ kind: "file", handle });
        } catch (error) {
          toast.error("Could not open the file", { description: error instanceof Error ? error.message : undefined });
        }
      },
      reconnect: async () => {
        const src = source.current;
        if (src?.kind !== "file") return;
        if (await hasPermission(src.handle, true).catch(() => false)) await load(src);
        else toast.error("Access to the file was refused");
      },
      openUpload: (file) => load({ kind: "upload", file }),
      openDemo: () => void load({ kind: "demo" }),
      runSetup: async ({ sampleData }) => {
        const wb = workbook.current;
        if (!wb) return;
        const old = state.report?.oldSheets.length ? original.current : undefined;
        if (old)
          downloadBlob(new Blob([old], { type: XLSX }), `${baseName(state.fileName ?? DEMO_NAME)} (backup).xlsx`);
        setupWorkbook(wb, { sampleData });
        formatWorkbook(wb);
        const result = await persist(wb);
        if (result === "stale" && source.current) {
          // The file changed while the dialog was open: start again from what is on disk.
          toast.info("The file changed in the meantime, reloading it");
          return load(source.current);
        }
        show(wb, { pendingDownload: result !== "saved" });
        toast.success(old ? "Workbook converted" : sampleData ? "Sample catalog created" : "Catalog sheets created", {
          description: old ? "A copy of the file as it was is in your downloads." : undefined,
        });
      },
      reload: async () => {
        if (source.current) await load(source.current);
      },
      close: async () => {
        await forgetHandle();
        source.current = undefined;
        workbook.current = undefined;
        setState({ status: "welcome", canWrite: false, pendingDownload: false });
      },
      download: async () => {
        const wb = workbook.current;
        if (!wb) return;
        const blob = new Blob([await saveWorkbook(wb)], { type: XLSX });
        downloadBlob(blob, state.fileName ?? DEMO_NAME);
        patch({ pendingDownload: false });
      },
    }),
    [state, editor, setEditor, mutate, load, persist, show, patch],
  );

  return <CatalogContext.Provider value={api}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const api = useContext(CatalogContext);
  if (!api) throw new Error("useCatalog must be used inside CatalogProvider");
  return api;
}
