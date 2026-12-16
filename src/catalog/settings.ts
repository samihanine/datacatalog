import { useSyncExternalStore } from "react";

export interface Settings {
  /** Show the iframe preview card on sections. Off by default, even when the position column is filled. */
  preview: boolean;
  /** Where the preview server lives. The iframe loads `${previewUrl}/iframe/powerbi?...`. */
  previewUrl: string;
}

const KEY = "datacatalog:settings";
const DEFAULTS: Settings = { preview: false, previewUrl: "http://localhost:3300" };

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
