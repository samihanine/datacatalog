import { expect, test } from "vitest";
import { openHistory } from "./history";

test("the address is kept in memory where the browser refuses to change it", () => {
  const history = openHistory({
    history: {
      state: null,
      replaceState() {
        throw new DOMException("A history state object cannot be created", "SecurityError");
      },
    } as unknown as History,
    location: { hash: "" } as Location,
  });
  history.push("/usage?l1=Sales");
  expect(history.location.pathname).toBe("/usage");
  expect(history.createHref("/glossary")).toBe("#/glossary");
  history.back();
  expect(history.location.pathname).toBe("/");
});
