import type { ExportFormat } from "@shared/guide";
import { useSyncExternalStore } from "react";

export interface Settings {
  /** Show pages, sections and visuals as they are in Power BI (needs the Microsoft sign-in). */
  preview: boolean;
  /** The guides offered on a report; none hides the button. */
  exports: ExportFormat[];
}

const KEY = "datacatalog:settings";
const DEFAULTS: Settings = { preview: true, exports: ["pptx", "pptx-live", "html"] };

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
