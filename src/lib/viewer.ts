import { VIEWER_ID, type ViewerFile } from "@shared/viewer";
import { type ScopeId, TABS } from "@/catalog/schema";

/**
 * The data written in this page when it is an exported file: the app then only reads. Undefined in the app itself.
 */
const text = document.getElementById(VIEWER_ID)?.textContent;
export const viewer = text ? (JSON.parse(text) as ViewerFile) : undefined;

/** The tabs of the header: an exported file only has those with something in them. */
export const shownTabs = viewer ? TABS.filter((tab) => tab.tables.some((table) => viewer.data[table]?.length)) : TABS;

/** Where an exported file opens: on its reports, or on what it has. */
export const firstScope: ScopeId = (shownTabs.find(({ id }) => id === "usage") ?? shownTabs[0])?.id ?? "glossary";
