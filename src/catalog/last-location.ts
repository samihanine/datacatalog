import type { Selection } from "./navigation";
import type { ScopeId } from "./schema";

const KEY = "datacatalog:last-location";

const read = (): Partial<Record<ScopeId, Selection>> => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Partial<Record<ScopeId, Selection>>;
  } catch {
    return {};
  }
};

let last = read();

/** Where the user was in each scope, so the header tabs bring them back to it. */
export const lastLocation = (scope: ScopeId): Selection => last[scope] ?? {};

export function rememberLocation(scope: ScopeId, selection: Selection) {
  last = { ...last, [scope]: selection };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(last));
  } catch {
    // Private mode: the memory still works for this page load.
  }
}
