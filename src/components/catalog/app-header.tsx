import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { Link, useParams, useRouterState } from "@tanstack/react-router";
import {
  DownloadIcon,
  FileSpreadsheetIcon,
  FolderOpenIcon,
  LogOutIcon,
  RefreshCwIcon,
  SearchIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useCatalog } from "@/catalog/catalog-context";
import { SCOPE_ICONS } from "@/catalog/icons";
import { SCOPES, type ScopeId } from "@/catalog/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn, formatNumber } from "@/lib/utils";
import { BrandMark } from "./brand";

export function AppHeader({ onSearch }: { onSearch: () => void }) {
  const params = useParams({ strict: false }) as { scope?: ScopeId };
  const { catalog } = useCatalog();
  const onSearchPage = useRouterState({ select: (state) => state.location.pathname === "/search" });
  const active = onSearchPage ? undefined : (params.scope ?? "glossary");

  return (
    <header className="flex flex-col gap-4 border-b px-5 py-4 lg:flex-row lg:items-center lg:gap-6 lg:px-7">
      <div className="flex min-w-0 items-center gap-3">
        <BrandMark />
        <div className="flex min-w-0 items-baseline gap-3">
          <span className="text-xl font-semibold tracking-tight">Datacatalog</span>
          <span className="bg-muted-foreground/40 hidden size-1.5 rounded-full max-lg:sm:block 2xl:block" />
          <FileStatus />
        </div>
      </div>

      <nav className="-mx-1 flex scrollbar-thin items-center gap-1.5 overflow-x-auto px-1 lg:mx-auto">
        {SCOPES.map((scope) => {
          const Icon = SCOPE_ICONS[scope.id];
          const isActive = scope.id === active;
          const count = catalog?.counts[scope.levels[2]] ?? 0;
          return (
            <Link
              key={scope.id}
              to="/$scope"
              params={{ scope: scope.id }}
              search={{}}
              className={cn(
                "focus-visible:ring-ring/50 relative flex h-11 items-center gap-2.5 rounded-full px-5 text-[15px] font-medium transition-colors outline-none focus-visible:ring-3",
                isActive ? "text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="scope-pill"
                  className="bg-foreground absolute inset-0 rounded-full shadow-md"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <Icon className="relative size-[18px]" />
              <span className="relative">{scope.label}</span>
              <span
                className={cn(
                  "relative rounded-full px-2 py-0.5 text-xs tabular-nums",
                  isActive ? "bg-background/15" : "bg-muted",
                )}
              >
                {formatNumber(count)}
              </span>
            </Link>
          );
        })}
        <Link
          to="/search"
          search={{}}
          className={cn(
            "focus-visible:ring-ring/50 relative flex h-11 items-center gap-2.5 rounded-full px-5 text-[15px] font-medium transition-colors outline-none focus-visible:ring-3",
            onSearchPage ? "text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {onSearchPage && (
            <motion.span
              layoutId="scope-pill"
              className="bg-foreground absolute inset-0 rounded-full shadow-md"
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            />
          )}
          <SearchIcon className="relative size-[18px]" />
          <span className="relative">Search</span>
        </Link>
      </nav>

      <div className="flex items-center gap-2 lg:ml-0">
        <Button
          variant="outline"
          className="h-11 flex-1 justify-start rounded-full lg:w-11 lg:flex-none lg:justify-center lg:px-0 xl:w-56 xl:justify-start xl:px-4"
          onClick={onSearch}
          aria-label="Search"
        >
          <SearchIcon />
          <span className="text-muted-foreground lg:hidden xl:inline">Search…</span>
          <kbd className="bg-muted text-muted-foreground ml-auto rounded-md border px-1.5 font-sans text-[11px] lg:hidden xl:inline">
            ⌘K
          </kbd>
        </Button>
        <IssuesButton />
        <FileMenu />
        <ThemeToggle />
      </div>
    </header>
  );
}

function FileStatus() {
  const { fileName, syncedAt, canWrite, kind } = useCatalog();
  return (
    <span className="text-muted-foreground hidden min-w-0 items-center gap-2 text-sm max-lg:flex 2xl:flex">
      <span className="max-w-48 truncate">{fileName}</span>
      {syncedAt && (
        <span
          className="bg-muted flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs whitespace-nowrap"
          title={`Last read at ${syncedAt.toLocaleTimeString()}`}
        >
          <span className={cn("size-1.5 rounded-full", canWrite ? "animate-pulse bg-emerald-500" : "bg-amber-500")} />
          {canWrite ? "Live" : kind === "demo" ? "Sample" : "Read-only copy"}
        </span>
      )}
    </span>
  );
}

function IssuesButton() {
  const { catalog } = useCatalog();
  const issues = catalog?.issues ?? [];
  if (!issues.length) return null;
  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <Button variant="outline" size="icon-lg" className="relative size-11 rounded-full" aria-label="Data issues" />
        }
      >
        <TriangleAlertIcon className="text-amber-500" />
        <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[11px] font-semibold text-white">
          {issues.length}
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align="end" className="z-50">
          <Popover.Popup className="bg-popover text-popover-foreground max-h-96 w-96 origin-[var(--transform-origin)] overflow-y-auto rounded-2xl border p-4 shadow-xl transition-[transform,opacity] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            <Popover.Title className="font-semibold">Things to fix in the Excel file</Popover.Title>
            <Popover.Description className="text-muted-foreground mt-1 text-sm">
              These rows are skipped or only partly shown.
            </Popover.Description>
            <ul className="mt-3 flex flex-col gap-2">
              {issues.map((issue) => (
                <li key={`${issue.table}-${issue.message}`} className="bg-muted/60 rounded-xl p-3 text-sm">
                  <span className="text-muted-foreground mb-1 block font-mono text-xs font-medium">{issue.table}</span>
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

const itemClass =
  "flex cursor-default items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none select-none data-[highlighted]:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground";

function FileMenu() {
  const { reload, pickFile, close, download, canWrite, pendingDownload } = useCatalog();
  return (
    <Menu.Root>
      <Menu.Trigger
        render={<Button variant="outline" size="icon-lg" className="relative size-11 rounded-full" aria-label="File" />}
      >
        <FileSpreadsheetIcon />
        {pendingDownload && (
          <span className="ring-background absolute top-0 right-0 size-2.5 rounded-full bg-sky-500 ring-2" />
        )}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-50">
          <Menu.Popup className="bg-popover text-popover-foreground w-60 origin-[var(--transform-origin)] rounded-2xl border p-1.5 shadow-xl transition-[transform,opacity] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            {canWrite && (
              <Menu.Item className={itemClass} onClick={() => void reload()}>
                <RefreshCwIcon /> Reload from Excel
              </Menu.Item>
            )}
            <Menu.Item className={itemClass} onClick={() => void download()}>
              <DownloadIcon /> Download a copy
              {pendingDownload && <span className="ml-auto size-2 rounded-full bg-sky-500" />}
            </Menu.Item>
            <Menu.Item className={itemClass} onClick={() => void pickFile()}>
              <FolderOpenIcon /> Open another file
            </Menu.Item>
            <Menu.Separator className="bg-border my-1.5 h-px" />
            <Menu.Item className={itemClass} onClick={() => void close()}>
              <LogOutIcon /> Close file
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
