import { Popover } from "@base-ui/react/popover";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChartColumnIcon, SearchIcon, SettingsIcon, TriangleAlertIcon } from "lucide-react";
import { motion } from "motion/react";
import { useCatalog } from "@/catalog/catalog-context";
import { SCOPE_ICONS } from "@/catalog/icons";
import { lastLocation } from "@/catalog/last-location";
import { ENTITY_TABLES } from "@/catalog/schema";
import { useSettings } from "@/catalog/settings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { shownTabs, viewer } from "@/lib/viewer";
import { BrandMark } from "./brand";

const tabClass = (active: boolean) =>
  cn(
    "focus-visible:text-foreground relative flex h-12 items-center gap-2 px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none",
    active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
  );

function Underline() {
  return (
    <motion.span
      layoutId="tab-underline"
      className="bg-foreground absolute inset-x-2 bottom-0 h-0.5 rounded-full"
      transition={{ type: "spring", stiffness: 500, damping: 38 }}
    />
  );
}

export function AppHeader({ onSearch }: { onSearch: () => void }) {
  const { catalog } = useCatalog();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // Re-render when the selection changes, so each tab links to the latest remembered location.
  useRouterState({ select: (state) => state.location.searchStr });

  return (
    <header className="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b px-4">
      <div className="flex items-center gap-2">
        <BrandMark />
        <span className="hidden text-sm font-semibold tracking-tight sm:block">Datacatalog</span>
      </div>

      <nav className="flex min-w-0 scrollbar-thin items-center justify-center overflow-x-auto">
        {shownTabs.map((scope) => {
          const Icon = SCOPE_ICONS[scope.id];
          const active = pathname === `/${scope.id}`;
          return (
            <Link
              key={scope.id}
              to="/$scope"
              params={{ scope: scope.id }}
              search={lastLocation(scope.id)}
              className={tabClass(active)}
            >
              <Icon className="size-4" />
              {scope.label}
              <span className="text-muted-foreground text-xs tabular-nums">
                {ENTITY_TABLES.filter(
                  (t) => t.scope === scope.id && t.level === Math.min(3, scope.levels.length),
                ).reduce((sum, table) => sum + (catalog?.counts[table.name] ?? 0), 0)}
              </span>
              {active && <Underline />}
            </Link>
          );
        })}
        <span className="bg-border mx-1 h-4 w-px" />
        <Link to="/search" search={{}} className={tabClass(pathname === "/search")}>
          <SearchIcon className="size-4" />
          Search
          {pathname === "/search" && <Underline />}
        </Link>
      </nav>

      <div className="flex items-center justify-end gap-1">
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground gap-2 px-2"
          onClick={onSearch}
          aria-label="Quick search"
        >
          <SearchIcon />
          <kbd className="bg-muted rounded border px-1 font-sans text-[10px]">⌘K</kbd>
        </Button>
        {!viewer && (
          <>
            <IssuesButton />
            <ReportLink />
            <SettingsLink />
          </>
        )}
      </div>
    </header>
  );
}

function IssuesButton() {
  const { catalog } = useCatalog();
  const issues = catalog?.issues ?? [];
  if (!issues.length) return null;
  return (
    <Popover.Root>
      <Popover.Trigger
        render={<Button variant="ghost" size="sm" className="gap-1.5 px-2 text-amber-600" aria-label="Data issues" />}
      >
        <TriangleAlertIcon />
        <span className="text-xs tabular-nums">{issues.length}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} align="end" className="z-50">
          <Popover.Popup className="bg-popover text-popover-foreground max-h-96 w-96 origin-[var(--transform-origin)] overflow-y-auto rounded-xl border p-4 transition-[transform,opacity] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            <Popover.Title className="text-sm font-semibold">Things to fix in the Excel file</Popover.Title>
            <Popover.Description className="text-muted-foreground mt-0.5 text-xs">
              These rows are skipped or only partly shown.
            </Popover.Description>
            <ul className="mt-3 flex flex-col gap-1.5">
              {issues.map((issue) => (
                <li key={`${issue.table}-${issue.message}`} className="bg-muted/60 rounded-lg p-2.5 text-sm">
                  <span className="text-muted-foreground mb-0.5 block font-mono text-xs">{issue.table}</span>
                  {issue.message}
                </li>
              ))}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The page that shows a report next to what the catalog says of it. */
function ReportLink() {
  const { reportPage } = useSettings();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (!reportPage) return null;
  return (
    <Link to="/report" aria-label="Report" title="Report" className={iconLinkClass(pathname === "/report")}>
      <ChartColumnIcon className="size-4" />
    </Link>
  );
}

const iconLinkClass = (active: boolean) =>
  cn(
    "hover:bg-muted relative grid size-8 place-items-center rounded-md transition-colors",
    active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
  );

function SettingsLink() {
  const { pendingDownload } = useCatalog();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <Link to="/settings" aria-label="Settings" title="Settings" className={iconLinkClass(pathname === "/settings")}>
      <SettingsIcon className="size-4" />
      {pendingDownload && <span className="absolute top-1 right-1 size-2 rounded-full bg-sky-500" />}
    </Link>
  );
}
