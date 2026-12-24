import { EXPORT_FORMATS, type ExportFormat, PPTX_DEFAULTS, type PptxOptions, type PptxSlide } from "@shared/guide";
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
  exports: Object.keys(EXPORT_FORMATS) as ExportFormat[],
  pptx: PPTX_DEFAULTS,
};

/** `known`: the formats there were when the settings were saved. */
type Saved = Settings & { known: ExportFormat[] };
const FIRST: ExportFormat[] = ["pptx", "pptx-live", "html"];

const read = (): Settings => {
  try {
    const { known = FIRST, ...saved } = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>;
    // A format added since the choice was made is offered, until it is switched off.
    const exports = DEFAULTS.exports.filter(
      (format) => (saved.exports ?? DEFAULTS.exports).includes(format) || !known.includes(format),
    );
    return { ...DEFAULTS, ...saved, exports };
  } catch {
    return DEFAULTS;
  }
};

let current = read();
const listeners = new Set<() => void>();

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...current, known: DEFAULTS.exports } satisfies Saved));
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

/** Adds a slide to the PowerPoint guides, or leaves it out. */
export const showSlide = (id: PptxSlide, on: boolean) => {
  const without = current.pptx.without.filter((other) => other !== id);
  updateSettings({ pptx: { ...current.pptx, without: on ? without : [...without, id] } });
};
