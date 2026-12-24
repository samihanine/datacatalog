import { DownloadIcon, Loader2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { guideOf } from "@/catalog/guide";
import { type Catalog, type Entity, topOf } from "@/catalog/model";
import { viewerSource } from "@/catalog/viewer";
import { Button } from "@/components/ui/button";
import { type ExportedCatalog, exportCatalog, useServer } from "@/lib/server";
import { downloadBlob } from "@/lib/utils";
import { ProgressBar, type Step, Warnings } from "./export-progress";

interface Group {
  /** Undefined: the elements stand on their own. */
  title?: string;
  items: Entity[];
}

/** The reports by collection, in the order of the sidebar. The ones without a collection come last. */
function reportGroups(catalog: Catalog): Group[] {
  const top = topOf(catalog, "usage");
  const collections = top.filter((entity) => entity.table === "collection");
  const alone = top.filter((entity) => entity.table === "report");
  return [
    ...collections.map((entity) => ({ title: entity.name, items: catalog.reportsOf.get(entity.key) ?? [] })),
    { title: collections.length ? "Without a collection" : undefined, items: alone },
  ].filter(({ items }) => items.length);
}

/** Exports the catalog as one HTML file: everything is ticked, to be left out one by one. */
export function ExportForm() {
  const { catalog, readRows } = useCatalog();
  const server = useServer();
  const [left, setLeft] = useState(new Set<string>());
  const [step, setStep] = useState<Step>();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ExportedCatalog>();
  const [error, setError] = useState<string>();
  // Closed before the end: nothing is downloaded behind the user's back.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  if (!catalog) return null;

  const lists: { title: string; groups: Group[] }[] = [
    { title: "Reports", groups: reportGroups(catalog) },
    { title: "Glossary domains", groups: [{ items: catalog.roots.glossary }] },
    { title: "Datasets", groups: [{ items: catalog.roots.dictionary }] },
  ].filter(({ groups }) => groups.some(({ items }) => items.length));
  const chosen = lists
    .flatMap(({ groups }) => groups.flatMap(({ items }) => items))
    .filter(({ key }) => !left.has(key));
  const reports = chosen.filter((entity) => entity.table === "report");
  const signInNeeded = reports.length > 0 && !server.signedIn;

  const tick = (items: Entity[], on: boolean) => {
    const next = new Set(left);
    for (const { key } of items) {
      if (on) next.delete(key);
      else next.add(key);
    }
    setLeft(next);
    setResult(undefined);
  };
  const run = async () => {
    const rows = readRows();
    if (!rows) return;
    setBusy(true);
    setError(undefined);
    setResult(undefined);
    try {
      // The pictures of the workbook are given once, with the rows.
      const guides = reports.map((report) => ({ ...guideOf(catalog, report), images: {} }));
      const source = viewerSource(rows, new Set(chosen.map(({ key }) => key)));
      const made = await exportCatalog(guides, source, setStep);
      if (!open.current) return;
      downloadBlob(made.blob, "Datacatalog.html");
      setResult(made);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
    setStep(undefined);
    setBusy(false);
  };

  return (
    <>
      <div className="flex min-h-0 scrollbar-thin flex-col gap-5 overflow-y-auto px-5 py-4 text-sm">
        {lists.map(({ title, groups }) => (
          <PickList key={title} title={title} groups={groups} left={left} disabled={busy} onTick={tick} />
        ))}
        {reports.length > 0 && (
          <p className="text-muted-foreground">
            The pictures show the figures <strong>you</strong> can see, to every reader of the file. Each report keeps
            its “Filters of the pictures”.
          </p>
        )}
      </div>
      <div className="flex scrollbar-thin flex-col gap-3 overflow-y-auto border-t px-5 py-3 text-sm empty:hidden">
        {step && <ProgressBar step={step} />}
        {error && <p className="text-destructive">{error}</p>}
        {result && (
          <div className="max-h-48 scrollbar-thin overflow-y-auto">
            <p className="font-medium">
              The file is downloaded
              {result.missing.length > 0 && `, without the pictures of ${result.missing.join(", ")}`}
              {result.warnings.length > 0 && `. ${result.warnings.length} to look at:`}
            </p>
            <Warnings warnings={result.warnings} />
          </div>
        )}
        <div className="flex items-center justify-end gap-3">
          <p className="text-muted-foreground min-w-0 flex-1">
            {signInNeeded
              ? "Sign in to Power BI (Settings › Power BI) to picture the reports, or leave them out."
              : busy
                ? "Keep this window open until the end."
                : chosen.length === 0 && "Tick what to export."}
          </p>
          <Button disabled={busy || signInNeeded || chosen.length === 0} onClick={() => void run()}>
            {busy ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />}
            Export
          </Button>
        </div>
      </div>
    </>
  );
}

function PickList({
  title,
  groups,
  left,
  disabled,
  onTick,
}: {
  title: string;
  groups: Group[];
  left: Set<string>;
  disabled: boolean;
  onTick: (items: Entity[], on: boolean) => void;
}) {
  const all = groups.flatMap(({ items }) => items);
  const ticked = (items: Entity[]) => items.filter(({ key }) => !left.has(key)).length;
  return (
    <fieldset disabled={disabled}>
      <legend className="sr-only">{title}</legend>
      <div className="mb-2 flex items-center gap-2">
        <span className="font-medium">{title}</span>
        <span className="text-muted-foreground flex-1 text-xs tabular-nums">
          {ticked(all)} of {all.length}
        </span>
        <Button variant="ghost" size="sm" aria-label={`All ${title}`} onClick={() => onTick(all, true)}>
          All
        </Button>
        <Button variant="ghost" size="sm" aria-label={`No ${title}`} onClick={() => onTick(all, false)}>
          None
        </Button>
      </div>
      <div className="max-h-64 scrollbar-thin overflow-y-auto rounded-lg border p-1.5">
        {groups.map(({ title: group, items }) => (
          <div key={group ?? ""}>
            {group && (
              <Tick
                label={group}
                strong
                checked={ticked(items) === items.length}
                some={ticked(items) > 0}
                onChange={(on) => onTick(items, on)}
              />
            )}
            <div className={group && "pl-6"}>
              {items.map((entity) => (
                <Tick
                  key={entity.key}
                  label={entity.name}
                  checked={!left.has(entity.key)}
                  onChange={(on) => onTick([entity], on)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

function Tick({
  label,
  strong,
  checked,
  some = false,
  onChange,
}: {
  label: string;
  strong?: boolean;
  checked: boolean;
  /** A group with only some of its elements ticked. */
  some?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="hover:bg-muted/60 flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5">
      <input
        type="checkbox"
        className="accent-foreground size-4 shrink-0"
        checked={checked}
        ref={(input) => {
          if (input) input.indeterminate = some && !checked;
        }}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={strong ? "font-medium" : undefined}>{label}</span>
    </label>
  );
}
