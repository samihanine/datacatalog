import { type FieldUse, readVisual, visualUses } from "@shared/fields";
import { visualKind } from "@shared/guide";
import { linkUrl, parseLink } from "@shared/links";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon, ArrowUpRightIcon, MousePointerClickIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { datasetOf, findField, splitRelations } from "@/catalog/field-relations";
import { type Entity, parentsOf, placeOf, roleOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { useSettings } from "@/catalog/settings";
import { EntityIcon, entityStyle } from "@/components/catalog/entity-chip";
import { Bold } from "@/components/catalog/entity-detail";
import { Markdown } from "@/components/catalog/markdown";
import { VisualEmbed } from "@/components/catalog/power-bi-embed";
import { type RelatedItem, RelatedList, RoleBadge } from "@/components/catalog/relation-list";
import { type Clicked, ReportFrame } from "@/components/catalog/report-frame";
import { ReportPicker } from "@/components/catalog/report-picker";
import { SidePanel } from "@/components/catalog/side-panel";
import { Button } from "@/components/ui/button";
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
  const { catalog } = useCatalog();
  const navigate = useNavigate();
  const [clicked, setClicked] = useState<Clicked>({});
  const [embedded, setEmbedded] = useState<EmbeddedReport>();
  const page = report.children.find((other) => parseLink(other.url)?.page === clicked.page?.id);
  const subject = page ?? report;
  const panel = useRef<HTMLDivElement>(null);
  const shown = `${clicked.page?.id}/${clicked.visual?.id}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: what is shown changed, it is read from its start
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
  }, [shown]);

  return (
    <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <SidePanel
        header={
          <ReportPicker
            names={reports.map((other) => other.name)}
            value={report.name}
            onPick={(name) => void navigate({ to: "/report", search: { name }, replace: true })}
          />
        }
      >
        <div
          ref={panel}
          aria-live="polite"
          className="flex min-h-0 flex-1 scrollbar-thin flex-col gap-4 overflow-y-auto p-4"
        >
          {clicked.visual ? (
            <VisualPanel
              key={shown}
              report={report}
              url={url}
              pageId={clicked.page?.id}
              visual={clicked.visual}
              embedded={embedded}
              onBack={() => setClicked({ page: clicked.page })}
            />
          ) : (
            <>
              <p className="bg-muted/60 text-muted-foreground flex items-center gap-2 rounded-lg p-3 text-sm">
                <MousePointerClickIcon className="size-4 shrink-0" /> Click a visual of the report to read what it
                shows.
              </p>
              <Sheet entity={subject} />
              {page && <PageVisuals page={page} onPick={(visual) => setClicked({ ...clicked, visual })} />}
              {catalog && (
                <Card
                  title="Relations"
                  items={(catalog.relations.get(subject.key) ?? []).map((other) =>
                    itemOf(other, roleOf(catalog, subject, other)),
                  )}
                />
              )}
            </>
          )}
        </div>
      </SidePanel>
      <div className="min-h-0 min-w-0 flex-1">
        <ReportFrame url={url} onClicked={setClicked} onReport={setEmbedded} />
      </div>
    </main>
  );
}

const itemOf = (entity: Entity, role?: string, place = parentsOf(entity)): RelatedItem => ({
  key: entity.key,
  entity,
  role,
  place,
});

/** The visual that was clicked: itself alone as in the report, what the catalog says of it, its fields, what it is related to. */
function VisualPanel(props: {
  report: Entity;
  url: string;
  pageId?: string;
  visual: { id: string; name: string };
  embedded?: EmbeddedReport;
  onBack: () => void;
}) {
  const { report, url, pageId, visual, embedded, onBack } = props;
  const { catalog } = useCatalog();
  const [read, setRead] = useState<{ uses: FieldUse[]; type?: string; size?: { width: number; height: number } }>();
  useEffect(() => {
    if (!embedded) return;
    let current = true;
    const ask = async () => {
      const page = (await embedded.getPages()).find((p) => p.name === pageId);
      const found = (await page?.getVisuals())?.find((v) => v.name === visual.id);
      if (!found) return { uses: [] };
      const { width, height } = found.layout;
      const known = { type: found.type, size: { width, height } };
      // Its fields take longer to read: the visual is shown meanwhile.
      if (current) setRead({ uses: [], ...known });
      return { ...known, uses: visualUses(await readVisual(found), found.type) };
    };
    ask().then(
      (answer) => current && setRead(answer),
      () => current && setRead((now) => now ?? { uses: [] }),
    );
    return () => {
      current = false;
    };
  }, [embedded, pageId, visual.id]);
  if (!catalog) return null;

  // The same visual can be explained in several sections.
  const described = report.children
    .flatMap((page) => page.children)
    .flatMap((section) => section.children)
    .filter((other) => parseLink(other.url)?.visual === visual.id);
  const link = parseLink(url);

  // The fields as Power BI gives them now, then the ones only the catalog relates to the visual.
  const uses = read?.uses ?? [];
  const dataset = datasetOf(catalog, report, uses);
  const fields = new Map<string, RelatedItem>();
  for (const use of uses) {
    const entity = dataset && findField(dataset, use);
    const role = use.roles.join(", ");
    const key = entity?.key ?? `${use.table}[${use.name}]`;
    const place = [
      use.names?.length && `Shown as ${use.names.join(", ")}`,
      entity ? parentsOf(entity) : !use.measure && use.table,
    ]
      .filter(Boolean)
      .join(" · ");
    fields.set(key, { key, entity, field: use, role, place });
  }
  const related = new Map<string, RelatedItem>();
  for (const entity of described) {
    const split = splitRelations(catalog, entity);
    for (const { entity: field, role } of split.fields)
      if (!fields.has(field.key)) fields.set(field.key, itemOf(field, role));
    for (const other of split.others) related.set(other.key, itemOf(other));
  }
  // The words of the glossary its fields carry.
  for (const { entity } of fields.values())
    for (const term of (entity && catalog.relations.get(entity.key)) ?? [])
      if (term.table === "term" && !related.has(term.key))
        related.set(term.key, itemOf(term, undefined, `Through ${entity?.name}`));

  return (
    <>
      <div className="flex items-start gap-2">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Back to the page"
          title="Back to the page"
          onClick={onBack}
        >
          <ArrowLeftIcon />
        </Button>
        <h1 className="min-w-0 flex-1 text-lg leading-7 font-bold break-words">{described[0]?.name ?? visual.name}</h1>
        {read?.type && (
          <span className="mt-0.5">
            <RoleBadge role={visualKind(read.type)} />
          </span>
        )}
      </div>
      {link && pageId && read?.size && (
        <section className="bg-card shrink-0 overflow-hidden rounded-xl border">
          <VisualEmbed
            url={linkUrl({ ...link, page: pageId, visual: visual.id })}
            size={read.size}
            slicer={read.type === "slicer"}
          />
        </section>
      )}
      {described.map((entity) => (
        <Sheet key={entity.key} entity={entity} />
      ))}
      {!described.length && (
        <p className="bg-muted/60 text-muted-foreground rounded-lg p-3 text-sm">
          This visual is not described in the catalog yet.
        </p>
      )}
      <Card title="Fields" items={[...fields.values()]} />
      <Card title="Relations" items={[...related.values()]} />
    </>
  );
}

function Card({ title, items }: { title: string; items: RelatedItem[] }) {
  if (!items.length) return null;
  return (
    <section className="bg-card rounded-xl border p-4">
      <h2 className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
        {title} · {items.length}
      </h2>
      <div className="-mx-2">
        <RelatedList items={items} limit={15} />
      </div>
    </section>
  );
}

/** What the catalog says of an element, to read beside the report. */
function Sheet({ entity }: { entity: Entity }) {
  const link = linkTo(entity);
  const isVisual = entity.table === "visual";
  return (
    <article style={entityStyle(entity.color)} className="bg-card rounded-xl border p-4">
      <div className="flex items-start gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-muted-foreground text-xs">
            {placeOf(entity)
              .slice(isVisual ? -3 : 0, -1)
              .map((parent) => parent.name)
              .join(" › ")}
          </p>
          {!isVisual && (
            <h1 className="mt-1 flex items-center gap-2.5 text-lg leading-7 font-semibold break-words">
              <EntityIcon entity={entity} className="size-7" />
              {entity.name}
            </h1>
          )}
        </div>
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
