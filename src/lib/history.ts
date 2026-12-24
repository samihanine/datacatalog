import { createHashHistory, createMemoryHistory, type RouterHistory } from "@tanstack/react-router";

/**
 * The hash history keeps every view addressable, even when the app is opened as a single HTML file. Shown inside another
 * page (the preview of a file in SharePoint), the browser refuses any change of the address: it is then kept in memory.
 */
export function openHistory(win: Pick<Window, "history" | "location"> = window): RouterHistory {
  try {
    // Changes nothing, and throws where the address cannot change.
    win.history.replaceState(win.history.state, "", win.location.hash || "#/");
    return createHashHistory();
  } catch {
    return Object.assign(createMemoryHistory({ initialEntries: ["/"] }), { createHref: (path: string) => `#${path}` });
  }
}
