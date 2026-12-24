import { EXPORT_FORMATS, type ExportFormat, PPTX_SLIDES, type ReportStructure } from "@shared/guide";
import { Link, useNavigate } from "@tanstack/react-router";
import { BookOpenIcon, DownloadIcon, ListChecksIcon, Loader2Icon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { type CheckedPage, type CheckResult, checkReport, draftRows, NEW_SECTION } from "@/catalog/check";
import { addEntities, addSynonyms } from "@/catalog/edit";
import type { Row } from "@/catalog/excel";
import { fieldRows, newSynonyms } from "@/catalog/field-relations";
import { guideOf } from "@/catalog/guide";
import { type Entity, pathOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import type { TableName } from "@/catalog/schema";
import { showSlide, useSettings } from "@/catalog/settings";
import { aboutReport, viewerSource } from "@/catalog/viewer";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Toggle } from "@/components/ui/toggle";
import { exportGuide, type Prepared, prepareGuide, reportStructure, useServer } from "@/lib/server";
import { downloadBlob } from "@/lib/utils";

import { ProgressBar, type Step, Warnings } from "./export-progress";

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** What the server can do with a report: its user guide, and the check of its description. */
export function ReportActions({ report }: { report: Entity }) {
  const server = useServer();
  const { exports } = useSettings();
  const [open, setOpen] = useState<"guide" | "check">();
  if (!server.signedIn) return null;
  const close = (on: boolean) => !on && setOpen(undefined);
  return (
    <>
      {exports.length > 0 && (
        <Button variant="outline" size="sm" onClick={() => setOpen("guide")}>
          <BookOpenIcon /> User guide
        </Button>
      )}
      {report.url && (
        <Button variant="outline" size="sm" onClick={() => setOpen("check")}>
          <ListChecksIcon /> Check against Power BI
        </Button>
      )}
      <Modal
        open={open === "guide"}
        onOpenChange={close}
        title={`User guide of ${report.name}`}
        description="Made from the Excel file. To change it, change the file and export again."
      >
        <GuideForm report={report} />
      </Modal>
      <Modal
        open={open === "check"}
        onOpenChange={close}
        title={`Check ${report.name}`}
        description="What Power BI has that the catalog does not, and the other way round."
      >
        <CheckForm report={report} onClose={() => setOpen(undefined)} />
      </Modal>
    </>
  );
}

const FILE_NAMES: Record<ExportFormat, string> = {
  pptx: "User Guide",
  "pptx-live": "User Guide (live)",
  html: "User Guide",
  "html-app": "Datacatalog",
};

function GuideForm({ report }: { report: Entity }) {
  const { catalog, readRows } = useCatalog();
  const { exports, pptx } = useSettings();
  const guide = useMemo(() => catalog && guideOf(catalog, report), [catalog, report]);
  const [step, setStep] = useState<Step>();
  const [prepared, setPrepared] = useState<Prepared>();
  const [busy, setBusy] = useState<ExportFormat | "prepare">();
  const [error, setError] = useState<string>();
  if (!catalog || !guide) return null;
  const filters = report.row.filters;

  const prepare = async (refresh: boolean) => {
    setBusy("prepare");
    setError(undefined);
    setPrepared(undefined);
    try {
      setPrepared(await prepareGuide(guide, refresh, setStep));
    } catch (reason) {
      setError(errorText(reason));
    }
    setStep(undefined);
    setBusy(undefined);
  };
  const download = async (format: ExportFormat) => {
    setBusy(format);
    setError(undefined);
    try {
      const rows = format === "html-app" ? readRows() : undefined;
      const { blob, extension } = await exportGuide(
        guide,
        format,
        pptx,
        rows && viewerSource(rows, aboutReport(catalog, report)),
      );
      downloadBlob(blob, `${report.name.replace(/[\\/:*?"<>|]+/g, "-")} - ${FILE_NAMES[format]}.${extension}`);
    } catch (reason) {
      setError(errorText(reason));
    }
    setBusy(undefined);
  };

  return (
    <>
      <div className="flex min-h-0 scrollbar-thin flex-col gap-4 overflow-y-auto px-5 py-4 text-sm">
        <div className="bg-muted/60 rounded-lg p-3">
          <p>
            The pictures show the figures <strong>you</strong> can see, to every reader of the file.
          </p>
          {filters ? (
            <>
              <p className="text-muted-foreground mt-2">They are taken with these filters:</p>
              <pre className="mt-1 font-mono text-xs whitespace-pre-wrap">{filters}</pre>
            </>
          ) : (
            <p className="text-muted-foreground mt-2">
              No filter is set on this report. Fill its “Filters of the pictures” to show a chosen scope.
            </p>
          )}
        </div>

        {exports.some((format) => format.startsWith("pptx")) && (
          <fieldset className="flex flex-col gap-3 rounded-lg border p-3" disabled={Boolean(busy)}>
            <legend className="px-1 font-medium">In the PowerPoint</legend>
            {(["filterPane", "filterSections"] as const).map((id) => (
              <Toggle
                key={id}
                {...PPTX_SLIDES[id]}
                checked={!pptx.without.includes(id)}
                onChange={(on) => showSlide(id, on)}
              />
            ))}
            <p className="text-muted-foreground">
              The other slides are in{" "}
              <Link to="/settings" search={{ tab: "powerpoint" }} className="underline underline-offset-4">
                Settings › PowerPoint export
              </Link>
              .
            </p>
          </fieldset>
        )}

        {step && <ProgressBar step={step} />}
        {error && <p className="text-destructive">{error}</p>}
        {prepared && (
          <div>
            <p className="font-medium">
              {prepared.pictured} of {prepared.sections} sections pictured
              {prepared.warnings.length ? `, ${prepared.warnings.length} to look at` : ""}
            </p>
            <Warnings warnings={prepared.warnings} />
          </div>
        )}
        {prepared && (
          <div className="flex flex-col gap-2">
            {exports.map((format) => (
              <button
                key={format}
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void download(format)}
                className="hover:bg-muted flex items-center gap-3 rounded-lg border p-3 text-left transition-colors disabled:opacity-60"
              >
                {busy === format ? (
                  <Loader2Icon className="size-4 shrink-0 animate-spin" />
                ) : (
                  <DownloadIcon className="size-4 shrink-0" />
                )}
                <span>
                  <span className="block font-medium">{EXPORT_FORMATS[format].label}</span>
                  <span className="text-muted-foreground block">{EXPORT_FORMATS[format].hint}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t px-5 py-3">
        {prepared ? (
          <Button variant="ghost" disabled={Boolean(busy)} onClick={() => void prepare(true)}>
            Take the pictures again
          </Button>
        ) : (
          <Button disabled={Boolean(busy)} onClick={() => void prepare(false)}>
            {busy && <Loader2Icon className="animate-spin" />}
            Take the pictures
          </Button>
        )}
      </div>
    </>
  );
}

function CheckForm({ report, onClose }: { report: Entity; onClose: () => void }) {
  const { catalog, mutate } = useCatalog();
  const [found, setFound] = useState<{
    result: CheckResult;
    link: Parameters<typeof draftRows>[1];
    structure: ReportStructure;
  }>();
  const [error, setError] = useState<string>();
  const [ticked, setTicked] = useState(new Set<string>());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    reportStructure(report.url ?? "")
      .then(
        ({ link, ...structure }) =>
          current && setFound({ link, structure, result: checkReport(report, structure.pages) }),
      )
      .catch((reason: unknown) => current && setError(errorText(reason)));
    return () => {
      current = false;
    };
  }, [report]);

  if (error) return <p className="text-destructive px-5 py-4 text-sm">{error}</p>;
  if (!found || !catalog)
    return (
      <p className="text-muted-foreground flex items-center gap-2 px-5 py-10 text-sm">
        <Loader2Icon className="size-4 animate-spin" /> Reading the report in Power BI…
      </p>
    );

  const { pages, removed, undescribed, withoutUrl } = found.result;
  const tick = (ids: string[], on: boolean) =>
    setTicked((before) => {
      const next = new Set(before);
      for (const id of ids) on ? next.add(id) : next.delete(id);
      return next;
    });
  const rows = draftRows(report, found.link, pages, ticked);
  const drafts = (rows.page?.length ?? 0) + (rows.visual?.length ?? 0);
  // The fields of the visuals, and the names they show them under: what the catalog misses is always added.
  const { rows: relations } = fieldRows(catalog, report, found.structure, rows);
  const synonyms = newSynonyms(catalog, report, found.structure);
  const plural = (n: number, word: string) => (n ? [`${n} ${word}${n > 1 ? "s" : ""}`] : []);
  const summary = [
    ...plural(drafts, "draft"),
    ...plural(relations.length, "relation"),
    ...plural(synonyms.length, "renamed field"),
  ].join(", ");
  const save = async () => {
    setSaving(true);
    const ok = await mutate((wb) => {
      for (const [table, list] of Object.entries(rows) as [TableName, Row[]][]) addEntities(wb, table, list);
      addEntities(wb, "relation", relations);
      addSynonyms(wb, synonyms);
    }, `Added ${summary}`);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <>
      <div className="flex min-h-0 scrollbar-thin flex-col gap-5 overflow-y-auto px-5 py-4 text-sm">
        {!pages.length && !removed.length && !undescribed.length && !withoutUrl.length && !summary && (
          <p>The catalog describes everything this report has.</p>
        )}
        {pages.length > 0 && (
          <section>
            <h3 className="font-medium">New in Power BI</h3>
            <p className="text-muted-foreground mb-2">
              Tick what to add as a draft. The visuals go in a section named “{NEW_SECTION}”.
            </p>
            <ul className="flex flex-col gap-3">
              {pages.map((page) => (
                <NewPage key={page.id} page={page} ticked={ticked} tick={tick} />
              ))}
            </ul>
          </section>
        )}
        {relations.length + synonyms.length > 0 && (
          <section>
            <h3 className="font-medium">Fields used</h3>
            <p className="text-muted-foreground">
              Added with the rest:{" "}
              {plural(relations.length, "relation").concat(plural(synonyms.length, "renamed field")).join(" and ")}. A
              relation says which column or measure a visual, a page or the report uses, and how; a name given in a
              visual becomes a synonym.
            </p>
          </section>
        )}
        <Elements
          title="No longer in Power BI"
          hint="Nothing is deleted for you: correct their url, or delete them."
          entities={removed}
          onOpen={onClose}
        />
        <Elements title="Without a description" entities={undescribed} onOpen={onClose} />
        <Elements
          title="Without a url"
          hint="They cannot be checked nor framed in the guides."
          entities={withoutUrl}
          onOpen={onClose}
        />
      </div>
      <div className="flex justify-end gap-2 border-t px-5 py-3">
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
        {(pages.length > 0 || summary) && (
          <Button disabled={!summary || saving} onClick={() => void save()}>
            {saving && <Loader2Icon className="animate-spin" />}
            Add to Excel
          </Button>
        )}
      </div>
    </>
  );
}

function NewPage(props: { page: CheckedPage; ticked: Set<string>; tick: (ids: string[], on: boolean) => void }) {
  const { page, ticked, tick } = props;
  const ids = [...(page.entity ? [] : [page.id]), ...page.visuals.map((visual) => visual.id)];
  const box = "accent-foreground size-4 shrink-0";
  return (
    <li>
      <label className="flex items-center gap-2.5 font-medium">
        <input
          type="checkbox"
          className={box}
          checked={ids.every((id) => ticked.has(id))}
          onChange={(event) => tick(ids, event.target.checked)}
        />
        {page.name}
        <span className="text-muted-foreground text-xs font-normal">
          {[!page.entity && "new page", page.hidden && "hidden"].filter(Boolean).join(", ")}
        </span>
      </label>
      <ul className="mt-1 ml-6.5 flex flex-col gap-1">
        {page.visuals.map((visual) => (
          <li key={visual.id}>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                className={box}
                checked={ticked.has(visual.id)}
                onChange={(event) => tick([visual.id], event.target.checked)}
              />
              {visual.title || "No title"}
              <span className="text-muted-foreground font-mono text-xs">{visual.type}</span>
            </label>
          </li>
        ))}
      </ul>
    </li>
  );
}

function Elements(props: { title: string; hint?: string; entities: Entity[]; onOpen: () => void }) {
  const navigate = useNavigate();
  if (!props.entities.length) return null;
  return (
    <section>
      <h3 className="font-medium">
        {props.title} · {props.entities.length}
      </h3>
      {props.hint && <p className="text-muted-foreground">{props.hint}</p>}
      <ul className="mt-1">
        {props.entities.map((entity) => (
          <li key={entity.key}>
            <button
              type="button"
              className="hover:bg-muted w-full rounded-md px-2 py-1 text-left"
              onClick={() => {
                const link = linkTo(entity);
                props.onOpen();
                void navigate({ to: "/$scope", params: link.params, search: link.search });
              }}
            >
              {pathOf(entity)
                .slice(1)
                .map((part) => part.name)
                .join(" › ")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
