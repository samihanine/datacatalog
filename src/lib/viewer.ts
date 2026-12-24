import { VIEWER_ID, type ViewerFile } from "@shared/viewer";

/**
 * The data written in this page when it is an exported file: the app then only reads. Undefined in the app itself.
 */
const text = document.getElementById(VIEWER_ID)?.textContent;
export const viewer = text ? (JSON.parse(text) as ViewerFile) : undefined;
