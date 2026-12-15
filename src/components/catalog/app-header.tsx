import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { Switch } from "@base-ui/react/switch";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  DownloadIcon,
  FileSpreadsheetIcon,
  FolderOpenIcon,
  LogOutIcon,
  PencilIcon,
  RefreshCwIcon,
  SearchIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useCatalog } from "@/catalog/catalog-context";
import { SCOPE_ICONS } from "@/catalog/icons";
import { lastLocation } from "@/catalog/last-location";
import { SCOPES } from "@/catalog/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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
        {SCOPES.map((scope) => {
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
                {catalog?.counts[scope.levels[2]] ?? 0}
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
        <EditorSwitch />
        <IssuesButton />
        <FileMenu />
        <ThemeToggle />
      </div>
    </header>
  );
}

function EditorSwitch() {
  const { editor, setEditor } = useCatalog();
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is the control
    <label className="text-muted-foreground hover:text-foreground flex cursor-pointer items-center gap-2 px-2 text-sm select-none">
      <PencilIcon className="size-3.5" />
      <span className="hidden md:inline">Editor</span>
      <Switch.Root
        checked={editor}
        onCheckedChange={setEditor}
        aria-label="Editor mode"
        className="data-[checked]:bg-foreground bg-input focus-visible:ring-ring/50 relative h-4.5 w-8 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-2"
      >
        <Switch.Thumb className="bg-background absolute top-0.5 left-0.5 size-3.5 rounded-full shadow-sm transition-transform data-[checked]:translate-x-3.5" />
      </Switch.Root>
    </label>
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

const itemClass =
  "flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm outline-none select-none data-[highlighted]:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground";

function FileMenu() {
  const { reload, pickFile, close, download, canWrite, pendingDownload } = useCatalog();
  return (
    <Menu.Root>
      <Menu.Trigger render={<Button variant="ghost" size="icon-sm" className="relative size-8" aria-label="File" />}>
        <FileSpreadsheetIcon />
        {pendingDownload && <span className="absolute top-1 right-1 size-2 rounded-full bg-sky-500" />}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50">
          <Menu.Popup className="bg-popover text-popover-foreground w-56 origin-[var(--transform-origin)] rounded-xl border p-1 transition-[transform,opacity] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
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
            <Menu.Separator className="bg-border my-1 h-px" />
            <Menu.Item className={itemClass} onClick={() => void close()}>
              <LogOutIcon /> Close file
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
