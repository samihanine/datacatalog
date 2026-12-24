import type { VisualType } from "@shared/guide";
import { parseLink } from "@shared/links";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { ArrowUpRightIcon, MousePointerClickIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { type Entity, placeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { useSettings } from "@/catalog/settings";
import { inputClass } from "@/components/catalog/editor/inputs";
import { EntityIcon, entityStyle, KindBadge } from "@/components/catalog/entity-chip";
import { Bold, VisualTypeBadge } from "@/components/catalog/entity-detail";
import { Markdown } from "@/components/catalog/markdown";
import { type Clicked, ReportFrame } from "@/components/catalog/report-frame";
import { useServer } from "@/lib/server";

const route = getRouteApi("/report");

/** A report as in Power BI, and beside it what the catalog says of the visual that is clicked. */
export function ReportPage() {
  const { catalog } = useCatalog();
  const { reportPage } = useSettings();
  const server = useServer();
  const { name } = route.useSearch();
  const reports = (catalog?.roots.usage ?? []).filter((report) => parseLink(report.url));
  const report = reports.find((other) => other.name === name) ?? reports[0];

  if (!reportPage) return <Notice>The report page is switched off in the settings.</Notice>;
  if (!report?.url) return <Notice>No report of the catalog has a Power BI address yet.</Notice>;
  if (server.available === undefined) return null;
  if (!server.available)
    return (
      <Notice>
        The app is open without its server, which shows the reports. Start it with{" "}
        <code className="font-mono">bun run start</code>.
      </Notice>
    );
  if (!server.signedIn) return <Notice>Sign in to Microsoft to see the reports.</Notice>;
  return <Report key={report.key} report={report} reports={reports} url={report.url} />;
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <main className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm">
      <p>{children}</p>
      <Link to="/settings" search={{ tab: "power-bi" }} className="text-foreground underline underline-offset-4">
        Open the Power BI settings
      </Link>
    </main>
  );
}

function Report({ report, reports, url }: { report: Entity; reports: Entity[]; url: string }) {
  const navigate = useNavigate();
  const [clicked, setClicked] = useState<Clicked>({});
  const page = report.children.find((other) => parseLink(other.url)?.page === clicked.page?.id);
  // The same visual can be explained in several sections.
  const visuals = clicked.visual
    ? report.children
        .flatMap((other) => other.children)
        .flatMap((section) => section.children)
        .filter((visual) => parseLink(visual.url)?.visual === clicked.visual?.id)
    : [];

  return (
    <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <aside className="flex max-h-[45%] min-h-0 shrink-0 flex-col border-b lg:max-h-none lg:w-1/3 lg:border-r lg:border-b-0">
        <div className="border-b p-3">
          <select
            value={report.name}
            aria-label="Report"
            onChange={(event) => void navigate({ to: "/report", search: { name: event.target.value }, replace: true })}
            className={inputClass}
          >
            {reports.map((other) => (
              <option key={other.key}>{other.name}</option>
            ))}
          </select>
        </div>
        <div aria-live="polite" className="flex min-h-0 flex-1 scrollbar-thin flex-col gap-4 overflow-y-auto p-4">
          {visuals.map((visual) => (
            <Sheet key={visual.key} entity={visual} />
          ))}
          {clicked.visual && !visuals.length && (
            <p className="bg-muted/60 text-muted-foreground rounded-lg p-3 text-sm">
              <strong className="text-foreground font-medium">{clicked.visual.name}</strong> is not described in the
              catalog yet.
            </p>
          )}
          {!clicked.visual && (
            <p className="bg-muted/60 text-muted-foreground flex items-center gap-2 rounded-lg p-3 text-sm">
              <MousePointerClickIcon className="size-4 shrink-0" /> Click a visual of the report to read what it shows.
            </p>
          )}
          {!visuals.length && <Sheet entity={page ?? report} />}
          {!visuals.length && page && (
            <PageVisuals page={page} onPick={(visual) => setClicked({ ...clicked, visual })} />
          )}
        </div>
      </aside>
      <div className="min-h-0 min-w-0 flex-1">
        <ReportFrame url={url} onClicked={setClicked} />
      </div>
    </main>
  );
}

/** What the catalog says of an element, to read beside the report. */
function Sheet({ entity }: { entity: Entity }) {
  const { catalog } = useCatalog();
  const link = linkTo(entity);
  const related = catalog?.relations.get(entity.key) ?? [];
  const isVisual = entity.table === "visual";
  return (
    <article style={entityStyle(entity.color)} className="bg-card rounded-xl border p-4">
      <p className="text-muted-foreground text-xs">
        {placeOf(entity)
          .slice(isVisual ? -3 : 0, -1)
          .map((parent) => parent.name)
          .join(" › ")}
      </p>
      <div className="mt-1 flex items-start gap-2.5">
        <EntityIcon entity={entity} className="size-7" />
        <h1 className="min-w-0 flex-1 text-lg leading-7 font-semibold break-words">{entity.name}</h1>
        <Link
          to="/$scope"
          params={link.params}
          search={link.search}
          aria-label="Open in the catalog"
          title="Open in the catalog"
          className="text-muted-foreground hover:bg-muted hover:text-foreground grid size-7 shrink-0 place-items-center rounded-md"
        >
          <ArrowUpRightIcon className="size-4" />
        </Link>
      </div>
      {isVisual && (
        <div className="mt-1.5">
          <VisualTypeBadge type={entity.visualType as VisualType} />
        </div>
      )}
      {entity.description && (
        <div className="mt-3 text-sm">
          {isVisual || entity.table === "page" ? (
            <Markdown>{entity.description}</Markdown>
          ) : (
            <Bold text={entity.description} />
          )}
        </div>
      )}
      {entity.businessRules && (
        <div className="mt-4 border-t pt-3 text-sm">
          <h2 className="text-muted-foreground mb-1.5 text-xs font-medium tracking-wide uppercase">Business rules</h2>
          <Markdown>{entity.businessRules}</Markdown>
        </div>
      )}
      {related.length > 0 && (
        <div className="mt-4 border-t pt-3">
          <h2 className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">Relations</h2>
          <ul className="flex flex-col gap-1">
            {related.map((other) => {
              const to = linkTo(other);
              return (
                <li key={other.key}>
                  <Link
                    to="/$scope"
                    params={to.params}
                    search={to.search}
                    className="hover:bg-muted flex items-center gap-2 rounded-md px-1.5 py-1 text-sm"
                  >
                    <span className="min-w-0 flex-1 truncate">{other.name}</span>
                    <KindBadge entity={other} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </article>
  );
}

/** The visuals the catalog describes on the page shown, by section. */
function PageVisuals({ page, onPick }: { page: Entity; onPick: (visual: { id: string; name: string }) => void }) {
  return page.children.map((section) => (
    <section key={section.key}>
      <h2 className="text-muted-foreground mb-1 px-1 text-xs font-medium">{section.name}</h2>
      <ul className="flex flex-col">
        {section.children.map((visual) => {
          const id = parseLink(visual.url)?.visual;
          return (
            <li key={visual.key}>
              <button
                type="button"
                disabled={!id}
                onClick={() => id && onPick({ id, name: visual.name })}
                className="enabled:hover:bg-muted flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-sm"
              >
                <EntityIcon entity={visual} className="size-6" />
                <span className="min-w-0 flex-1 truncate">{visual.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}
