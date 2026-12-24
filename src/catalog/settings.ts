import { type ExportFormat, PPTX_DEFAULTS, type PptxOptions } from "@shared/guide";
import { useSyncExternalStore } from "react";

export interface Settings {
  /** Show pages, sections and visuals as they are in Power BI (needs the Microsoft sign-in). */
  preview: boolean;
  /** The page that shows a report next to what the catalog says of it. */
  reportPage: boolean;
  /** The guides offered on a report; none hides the button. */
  exports: ExportFormat[];
  /** What the PowerPoint guides hold. */
  pptx: PptxOptions;
}

const KEY = "datacatalog:settings";
const DEFAULTS: Settings = {
  preview: true,
  reportPage: true,
  exports: ["pptx", "pptx-live", "html"],
  pptx: PPTX_DEFAULTS,
};

const read = (): Settings => {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
};

let current = read();
const listeners = new Set<() => void>();

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode: the setting lasts until the page is closed.
  }
  for (const listener of listeners) listener();
}

export function useSettings() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => current,
  );
}
