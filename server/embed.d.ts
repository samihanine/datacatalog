/** The parts of Power BI's embedding library used in the headless page and in the app, and what the page itself keeps. */

interface EmbedEvent {
  detail?: {
    name?: string;
    message?: string;
    detailedMessage?: string;
    /** On a click: the visual, and its page. */
    visual?: { name: string; title?: string; type?: string };
    page?: { name: string; displayName?: string };
    newPage?: { name: string; displayName?: string };
  };
}

interface EmbeddedVisual {
  name: string;
  type: string;
  title?: string;
  getFilters(): Promise<import("@shared/fields").RawFilter[]>;
  /** From Microsoft's authoring library. */
  getCapabilities?(): Promise<{ dataRoles?: { name: string }[] }>;
  getDataFields?(role: string): Promise<import("@shared/fields").RawTarget[]>;
  getDataFieldDisplayName?(role: string, index: number): Promise<string>;
  layout: { x: number; y: number; width: number; height: number; displayState?: { mode?: number } };
}
interface EmbeddedPage {
  name: string;
  displayName: string;
  isActive: boolean;
  visibility?: number;
  defaultSize?: { width: number; height: number };
  setActive(): Promise<void>;
  getVisuals(): Promise<EmbeddedVisual[]>;
  getFilters(): Promise<import("@shared/fields").RawFilter[]>;
}
interface EmbeddedReport {
  on(event: string, handler: (event: EmbedEvent) => void): void;
  off(event: string, handler?: () => void): void;
  getPages(): Promise<EmbeddedPage[]>;
  getFilters(): Promise<import("@shared/fields").RawFilter[]>;
  /** A visual embedded alone: what it is. */
  getVisualDescriptor?(): Promise<EmbeddedVisual>;
  updateFilters(operation: number, filters: unknown[]): Promise<void>;
  setAccessToken(token: string): Promise<void>;
  updateSettings(settings: { layoutType?: number; customLayout?: { displayOption: number } }): Promise<void>;
  /** 1: the page at its real size. */
  getZoom(): Promise<number>;
  setZoom(zoom: number): Promise<void>;
  bookmarksManager: { capture(): Promise<{ state: string }>; applyState(state: string): Promise<void> };
}

interface Window {
  powerbi: { reset(element: HTMLElement): void; embed(element: HTMLElement, config: unknown): EmbeddedReport };
  report: EmbeddedReport;
  /** Names of the visuals that have drawn since the last change. */
  drawn: Set<string>;
  visualErrors: string[];
  /** The report as published, to come back to after filters. */
  initialState?: string;
}
