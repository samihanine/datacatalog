import { createHashHistory, createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";
import { type Selection, validateSelection } from "@/catalog/navigation";
import { isScopeId } from "@/catalog/schema";
import { ReportPage } from "@/routes/report-page";
import { RootLayout } from "@/routes/root-layout";
import { ScopePage } from "@/routes/scope-page";
import { SearchPage } from "@/routes/search-page";
import { SettingsPage } from "@/routes/settings-page";

const rootRoute = createRootRoute({ component: RootLayout });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/$scope", params: { scope: "glossary" }, search: {} });
  },
});

export const scopeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "$scope",
  validateSearch: validateSelection,
  beforeLoad: ({ params, search }) => {
    // The address the collections had when they were a tab.
    if (params.scope === "collections")
      throw redirect({ to: "/$scope", params: { scope: "usage" }, search: { collection: (search as Selection).l1 } });
    if (!isScopeId(params.scope)) throw redirect({ to: "/$scope", params: { scope: "glossary" }, search: {} });
  },
  component: ScopePage,
});

export const searchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "search",
  validateSearch: (search: Record<string, unknown>): { q?: string } => ({
    q: typeof search.q === "string" && search.q ? search.q : undefined,
  }),
  component: SearchPage,
});

export const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "settings",
  validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
    tab: typeof search.tab === "string" ? search.tab : undefined,
  }),
  component: SettingsPage,
});

export const reportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "report",
  validateSearch: (search: Record<string, unknown>): { name?: string } => ({
    name: typeof search.name === "string" && search.name ? search.name : undefined,
  }),
  component: ReportPage,
});

const routeTree = rootRoute.addChildren([indexRoute, searchRoute, settingsRoute, reportRoute, scopeRoute]);

// Hash history keeps every view addressable even when the app is opened as a single HTML file.
export const router = createRouter({ routeTree, history: createHashHistory(), defaultPreload: false });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
