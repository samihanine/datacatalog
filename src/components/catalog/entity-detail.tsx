import { isFilterPicture, picturesOf, TYPE_COLORS, type VisualType } from "@shared/guide";
import { parseLink, splitUrls } from "@shared/links";
import { Link } from "@tanstack/react-router";
import {
  ChevronRightIcon,
  CircleDotIcon,
  ExternalLinkIcon,
  FilterIcon,
  FlagIcon,
  FolderIcon,
  FunctionSquareIcon,
  HashIcon,
  ImageIcon,
  LightbulbIcon,
  LinkIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  TagIcon,
  UsersIcon,
} from "lucide-react";
import { useCatalog } from "@/catalog/catalog-context";
import { DETAIL_COLUMNS, FIELD_LABELS, TEXT_HINTS } from "@/catalog/fields";
import { type Entity, pathOf, placeOf, scopeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { TABLE_BY_NAME, TABLE_LABELS, type TableName, TERM_TYPES, TEXT_COLUMNS } from "@/catalog/schema";
import { useSettings } from "@/catalog/settings";
import { buttonVariants } from "@/components/ui/button";
import { useServer } from "@/lib/server";
import { cn, plainText } from "@/lib/utils";
import { viewer } from "@/lib/viewer";
import { AddChildButton, DeleteButton, EditButton } from "./editor/editor-actions";
import { EntityIcon, KindBadge } from "./entity-chip";
import { Markdown } from "./markdown";
import { OpenLink } from "./open-link";
import { Panel } from "./panel";
import { PageEmbed, VisualEmbed } from "./power-bi-embed";
import { PowerBiPreview } from "./power-bi-preview";
import { ReportActions } from "./report-actions";
import { ViewerPicture } from "./viewer-picture";

/**
 * The building blocks of an entity page. Each block renders nothing when the entity has no data for it,
 * so every layout can list the same blocks and still adapt to the level and to the kind of entity.
 */

export function Breadcrumb({ entity }: { entity: Entity }) {
  const scope = scopeOf(entity);
  return (
    <nav className="text-muted-foreground flex flex-wrap items-center gap-0.5 text-xs">
      <span>{scope.label}</span>
      {placeOf(entity)
        .slice(0, -1)
        .map((ancestor) => {
          const link = linkTo(ancestor);
          return (
            <span key={ancestor.key} className="flex items-center gap-0.5">
              <ChevronRightIcon className="size-3" />
              <Link
                to="/$scope"
                params={link.params}
                search={link.search}
                className="hover:text-foreground rounded px-0.5"
              >
                {ancestor.name}
              </Link>
            </span>
          );
        })}
    </nav>
  );
}

/** Columns the header's pencil edits: the identity of the element, not its long texts. */
const headerColumns = (entity: Entity) =>
  TABLE_BY_NAME[entity.table].columns.filter(
    (column) => !LONG_COLUMNS.has(column) && column !== TABLE_BY_NAME[entity.table].idColumn,
  );

const LONG_COLUMNS = new Set([
  "business_rules",
  "formula",
  "fr_synonyms",
  "en_synonyms",
  "examples",
  "filters",
  "short_name",
  ...TEXT_COLUMNS,
  ...DETAIL_COLUMNS,
]);

export function EntityHeader({ entity }: { entity: Entity }) {
  const url = splitUrls(entity.url).find((address) => /^https?:/i.test(address));
  return (
    <header>
      <Breadcrumb entity={entity} />
      <div className="mt-3 flex items-start gap-3">
        <EntityIcon entity={entity} className="size-9" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <h1 className="text-2xl font-semibold tracking-tight break-words">{entity.name}</h1>
            <KindBadge entity={entity} />
            {entity.folder && (
              <span className="text-muted-foreground flex items-center gap-1 text-xs">
                <FolderIcon className="size-3.5" />
                {entity.folder}
              </span>
            )}
            {entity.table === "visual" && <VisualTypeBadge type={entity.visualType as VisualType} />}
          </div>
          {entity.description && entity.table !== "visual" && (
            <p className="text-muted-foreground mt-1 text-sm">
              <Bold text={entity.description} />
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <EditButton entity={entity} label={`Edit ${entity.name}`} columns={headerColumns(entity)} />
          <DeleteButton entity={entity} />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
        {entity.table === "report" && <ReportActions report={entity} />}
        {url && (
          <OpenLink url={url} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            <ExternalLinkIcon /> {/powerbi\.com/i.test(url) ? "Open in Power BI" : "Open"}
          </OpenLink>
        )}
      </div>
    </header>
  );
}

/** The color a visual's frame has in the guides. */
export function VisualTypeBadge({ type }: { type: VisualType }) {
  return (
    <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <span className="ring-border size-2.5 rounded-full ring-1" style={{ background: TYPE_COLORS[type] }} />
      {type}
    </span>
  );
}

export function FormulaBlock({ entity }: { entity: Entity }) {
  const { editor } = useCatalog();
  if (!entity.formula && !(editor && entity.table === "measure")) return null;
  return (
    <Panel
      title="Formula"
      icon={<FunctionSquareIcon />}
      action={<EditButton entity={entity} columns={["formula"]} label="Edit formula" />}
    >
      {entity.formula ? (
        <pre className="bg-muted/60 rounded-lg p-3 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">
          {entity.formula}
        </pre>
      ) : (
        <p className="text-muted-foreground text-sm">No formula yet.</p>
      )}
    </Panel>
  );
}

/** A page, a section or a visual as it is in Power BI. Without the server or the sign-in, only the links remain. */
export function PreviewBlock({ entity }: { entity: Entity }) {
  const { preview } = useSettings();
  const server = useServer();
  if (viewer) return <ViewerPicture entity={entity} />;
  if (!preview || !server.signedIn || !["page", "section", "visual"].includes(entity.table)) return null;
  const link = parseLink(entity.url);
  const filters = pathOf(entity)[0]?.row.filters ?? "";
  // A page and a visual are live; a section is a picture, with the numbered frames of its slide.
  if (entity.url && entity.table === "page" && link?.page)
    return (
      <Panel title="Power BI" icon={<ImageIcon />}>
        <PageEmbed key={entity.key} url={entity.url} filters={filters} />
      </Panel>
    );
  if (entity.url && entity.table === "visual" && link?.page && link.visual)
    return (
      <Panel title="Power BI" icon={<ImageIcon />}>
        <VisualEmbed key={entity.key} url={entity.url} filters={filters} />
      </Panel>
    );
  if (entity.table !== "section") return null;
  return <PowerBiPreview key={entity.key} entity={entity} />;
}

/** The text of a visual: what its number says in the guides. */
export function DescriptionBlock({ entity }: { entity: Entity }) {
  if (entity.table !== "visual") return null;
  return <TextPanel entity={entity} column="description" text={entity.description} always />;
}

export const BusinessRulesBlock = ({ entity }: { entity: Entity }) => (
  <TextPanel entity={entity} column="business_rules" text={entity.businessRules} always={entity.table !== "visual"} />
);

/** The other texts of a report or of a collection: KPIs, contacts, FAQ… */
export function TextsBlock({ entity }: { entity: Entity }) {
  return TABLE_BY_NAME[entity.table].columns
    .filter((column) => TEXT_COLUMNS.includes(column))
    .map((column) => <TextPanel key={column} entity={entity} column={column} text={entity.texts[column] ?? ""} />);
}

/** One contact per line, as written, and a small round photo whatever the size of the picture. */
const CONTACTS =
  "[&_p]:whitespace-pre-line [&_img]:inline-block [&_img]:my-1 [&_img]:size-16 [&_img]:rounded-full [&_img]:object-cover [&_img]:object-top";

/** A markdown column in a card. Empty, it only shows in the editor, unless `always`. */
function TextPanel(props: { entity: Entity; column: string; text: string; always?: boolean }) {
  const { entity, column, text, always } = props;
  const { editor } = useCatalog();
  if (!text && (viewer || (!always && !editor))) return null;
  const label = FIELD_LABELS[column] ?? column;
  return (
    <Panel
      tight
      title={label}
      action={<EditButton entity={entity} columns={[column]} label={`Edit ${label.toLowerCase()}`} />}
    >
      {text ? (
        <>
          <Markdown className={column === "contacts" ? CONTACTS : undefined}>{text}</Markdown>
          {column === "filter_pane" && !picturesOf(text).length && <FilterPictures />}
        </>
      ) : (
        <p className="text-muted-foreground text-sm">
          Nothing yet. {editor && TEXT_HINTS[column]} It is the <code className="font-mono">{column}</code> column of
          the <code className="font-mono">{entity.table}</code> sheet.
        </p>
      )}
    </Panel>
  );
}

/** The pictures of the filters pane shared by every report that has none of its own. */
function FilterPictures() {
  const { catalog } = useCatalog();
  const pictures = [...(catalog?.images ?? [])].filter(([name]) => isFilterPicture(name));
  if (!pictures.length) return null;
  return (
    <div className="mt-4 border-t pt-4">
      <p className="text-muted-foreground mb-2 text-xs">Shown with this text in the guides, as for every report:</p>
      <div className="flex flex-wrap items-start gap-3">
        {pictures.map(([name, src]) => (
          <img key={name} src={src} alt={name} className="max-h-72 rounded border" />
        ))}
      </div>
    </div>
  );
}

/** The filters set on a report before its pictures are taken. */
export function FiltersBlock({ entity }: { entity: Entity }) {
  const { editor } = useCatalog();
  const filters = entity.row.filters;
  if (entity.table !== "report" || (!filters && !editor)) return null;
  return (
    <Panel
      title="Filters of the pictures"
      icon={<FilterIcon />}
      action={<EditButton entity={entity} columns={["filters"]} label="Edit the filters of the pictures" />}
    >
      {filters ? (
        <pre className="bg-muted/60 rounded-lg p-3 font-mono text-sm break-words whitespace-pre-wrap">{filters}</pre>
      ) : (
        <p className="text-muted-foreground text-sm">
          None: the previews and the guides show the report as published, with your own access.
        </p>
      )}
    </Panel>
  );
}

/** The reports of a collection. */
export function ReportsBlock({ entity }: { entity: Entity }) {
  const { catalog } = useCatalog();
  if (entity.table !== "collection") return null;
  const reports = catalog?.reportsOf.get(entity.key) ?? [];
  return (
    <Panel
      title={`Reports · ${reports.length}`}
      action={<AddChildButton table="report" parent={entity} label="Add report" />}
    >
      {reports.length ? (
        <EntityList entities={reports} />
      ) : (
        <p className="text-muted-foreground text-sm">No report yet. Choose this collection on a report.</p>
      )}
    </Panel>
  );
}

export function ExamplesBlock({ entity }: { entity: Entity }) {
  const { editor } = useCatalog();
  const editable = editor && ["term", "column", "measure"].includes(entity.table);
  if (entity.examples.length === 0 && !editable) return null;
  return (
    <Panel
      title="Examples"
      icon={<LightbulbIcon />}
      action={<EditButton entity={entity} columns={["examples"]} label="Edit examples" />}
    >
      {entity.examples.length === 0 && <p className="text-muted-foreground text-sm">No examples yet.</p>}
      <ul className="flex flex-wrap gap-1.5">
        {entity.examples.map((example) => (
          <li key={example} className="bg-muted/60 rounded-md px-2.5 py-1 font-mono text-sm">
            {example}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** A grid of elements: icon, name and description. Used for children and for the first level of a scope. */
export function EntityList({ entities }: { entities: Entity[] }) {
  return (
    <ul className="grid gap-1 @lg:grid-cols-2">
      {entities.map((entity) => {
        const link = linkTo(entity);
        return (
          <li key={entity.key}>
            <Link
              to="/$scope"
              params={link.params}
              search={link.search}
              className="hover:bg-muted flex items-start gap-2.5 rounded-lg p-2.5 transition-colors"
            >
              <EntityIcon entity={entity} className="size-7" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{entity.name}</span>
                <span className="text-muted-foreground line-clamp-1 block text-xs">
                  {plainText(entity.description)}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** One card per column of the Details tab: short name and id if any, authors, status, reliability, flag, comment, links. */
export function DetailsBlock({ entity }: { entity: Entity }) {
  const none = <p className="text-muted-foreground text-sm">Nothing yet.</p>;
  const id = entity.row[TABLE_BY_NAME[entity.table].idColumn ?? ""];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {entity.table === "report" && (
        <Panel
          title="Short name"
          icon={<TagIcon />}
          action={<EditButton entity={entity} columns={["short_name"]} label="Edit short name" />}
        >
          {entity.shortName ? <p className="text-sm">{entity.shortName}</p> : none}
        </Panel>
      )}
      {id && (
        <Panel title="Power BI id" icon={<HashIcon />}>
          <p className="font-mono text-sm break-all select-all">{id}</p>
        </Panel>
      )}
      <Panel
        title="Authors"
        icon={<UsersIcon />}
        action={<EditButton entity={entity} columns={["authors"]} label="Edit authors" />}
      >
        {entity.authors.length === 0 ? (
          none
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {entity.authors.map((author) => (
              <li key={author} className="bg-muted/60 rounded-md px-2.5 py-1 text-sm">
                {author}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel
        title="Status"
        icon={<CircleDotIcon />}
        action={<EditButton entity={entity} columns={["status"]} label="Edit status" />}
      >
        <span className="inline-flex items-center gap-1.5 rounded-md bg-[color-mix(in_oklch,var(--entity)_12%,transparent)] px-2.5 py-1 text-sm font-medium text-[var(--entity)]">
          {entity.status}
        </span>
      </Panel>
      <Panel
        title="Reliability"
        icon={<ShieldCheckIcon />}
        action={<EditButton entity={entity} columns={["reliability"]} label="Edit reliability" />}
      >
        <span className="bg-muted/60 inline-flex rounded-md px-2.5 py-1 text-sm font-medium">{entity.reliability}</span>
      </Panel>
      <Panel
        title="Flag"
        icon={<FlagIcon />}
        action={<EditButton entity={entity} columns={["flag"]} label="Edit flag" />}
      >
        <span className="bg-muted/60 inline-flex rounded-md px-2.5 py-1 font-mono text-sm">{entity.flag}</span>
      </Panel>
      <Panel
        title="Comment"
        icon={<MessageSquareIcon />}
        action={<EditButton entity={entity} columns={["comment"]} label="Edit comment" />}
      >
        {entity.comment ? <p className="text-sm whitespace-pre-wrap">{entity.comment}</p> : none}
      </Panel>
      <Panel
        title="Links"
        icon={<LinkIcon />}
        action={<EditButton entity={entity} columns={["links"]} label="Edit links" />}
      >
        {entity.links.length === 0 ? (
          none
        ) : (
          <ul className="flex flex-col gap-1">
            {entity.links.map((link) => (
              <li key={link}>
                <OpenLink
                  url={link}
                  className="hover:bg-muted flex items-center gap-2 rounded-md px-2 py-1 text-sm break-all"
                >
                  <ExternalLinkIcon className="text-muted-foreground size-3.5 shrink-0" />
                  {link}
                </OpenLink>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

/** Elements under a heading each: the terms by type, the measures by folder. In one block, without heading, otherwise. */
export function groupsOf(entities: Entity[]): [string, Entity[]][] {
  const groups = new Map<string, Entity[]>();
  for (const entity of entities) {
    const group = entity.termType || (entity.table === "measure" ? entity.folder || "No folder" : "");
    groups.set(group, [...(groups.get(group) ?? []), entity]);
  }
  const order = (group: string) => (TERM_TYPES.includes(group) ? TERM_TYPES.indexOf(group) : TERM_TYPES.length);
  return [...groups].sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b));
}

export const childrenOf = (entity: Entity, table: TableName) =>
  entity.children.filter((child) => child.table === table);

export function ChildrenBlock({ entity, table }: { entity: Entity; table: TableName }) {
  const children = childrenOf(entity, table);
  const { singular, plural } = TABLE_LABELS[table];
  return (
    <Panel
      title={`${plural} · ${children.length}`}
      action={<AddChildButton table={table} parent={entity} label={`Add ${singular.toLowerCase()}`} />}
    >
      {children.length === 0 && <p className="text-muted-foreground text-sm">Nothing here yet.</p>}
      <div className="flex flex-col gap-5">
        {groupsOf(children).map(([group, entities]) => (
          <div key={group}>
            {group && (
              <h3 className="text-muted-foreground mb-1 px-2.5 text-xs">
                {group} · {entities.length}
              </h3>
            )}
            <EntityList entities={entities} />
          </div>
        ))}
      </div>
    </Panel>
  );
}

/** A short text can stress a word or two: its **bold** is the only mark it takes. */
export const Bold = ({ text }: { text: string }) =>
  text
    .split(/\*\*(.+?)\*\*/g)
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one text never move
    .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : plainText(part)));
