import { TYPE_COLORS, type VisualType } from "@shared/guide";
import { openUrl } from "@shared/links";
import { Link } from "@tanstack/react-router";
import {
  ChevronRightIcon,
  CircleDotIcon,
  ExternalLinkIcon,
  FilterIcon,
  FlagIcon,
  FunctionSquareIcon,
  LightbulbIcon,
  LinkIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "lucide-react";
import { useCatalog } from "@/catalog/catalog-context";
import { DETAIL_COLUMNS, FIELD_LABELS, TEXT_HINTS } from "@/catalog/fields";
import { type Entity, pathOf, scopeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { depthOf, TABLE_BY_NAME, type TableName, TEXT_COLUMNS } from "@/catalog/schema";
import { useSettings } from "@/catalog/settings";
import { useServer } from "@/lib/server";
import { AddChildButton, DeleteButton, EditButton } from "./editor/editor-actions";
import { EntityIcon } from "./entity-chip";
import { Markdown } from "./markdown";
import { Panel } from "./panel";
import { PowerBiPreview } from "./power-bi-preview";
import { ReportActions } from "./report-actions";

/**
 * The building blocks of an entity page. Each block renders nothing when the entity has no data for it,
 * so every layout can list the same blocks and still adapt to the level and to the kind of entity.
 */

export function Breadcrumb({ entity }: { entity: Entity }) {
  const scope = scopeOf(entity);
  return (
    <nav className="text-muted-foreground flex flex-wrap items-center gap-0.5 text-xs">
      <span>{scope.label}</span>
      {pathOf(entity)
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
  TABLE_BY_NAME[entity.table].columns.filter((column) => !LONG_COLUMNS.has(column));

const LONG_COLUMNS = new Set([
  "business_rules",
  "formula",
  "fr_synonyms",
  "en_synonyms",
  "examples",
  "filters",
  ...TEXT_COLUMNS,
  ...DETAIL_COLUMNS,
]);

export function EntityHeader({ entity }: { entity: Entity }) {
  const scope = scopeOf(entity);
  const url = openUrl(entity.url);
  return (
    <header>
      <Breadcrumb entity={entity} />
      <div className="mt-3 flex items-start gap-3">
        <EntityIcon entity={entity} className="size-9" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <h1 className="text-2xl font-semibold tracking-tight break-words">{entity.name}</h1>
            <span className="rounded bg-[color-mix(in_oklch,var(--entity)_12%,transparent)] px-1.5 py-0.5 text-xs font-medium text-[var(--entity)]">
              {scope.singular[entity.level - 1]}
            </span>
            {entity.table === "visual" && <VisualTypeBadge type={entity.visualType as VisualType} />}
          </div>
          {entity.collection && <CollectionLink collection={entity.collection} />}
          {entity.description && entity.table !== "visual" && (
            <p className="text-muted-foreground mt-1">{entity.description}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <EditButton entity={entity} label={`Edit ${entity.name}`} columns={headerColumns(entity)} />
          <DeleteButton entity={entity} />
        </div>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:bg-muted inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-sm transition-colors"
          >
            {/powerbi\.com/i.test(url) ? "Open in Power BI" : "Open"} <ExternalLinkIcon className="size-3.5" />
          </a>
        )}
      </div>
      {entity.table === "report" && <ReportActions report={entity} />}
    </header>
  );
}

/** The color a visual's frame has in the guides. */
function VisualTypeBadge({ type }: { type: VisualType }) {
  return (
    <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <span className="ring-border size-2.5 rounded-full ring-1" style={{ background: TYPE_COLORS[type] }} />
      {type}
    </span>
  );
}

function CollectionLink({ collection }: { collection: Entity }) {
  const link = linkTo(collection);
  return (
    <Link
      to="/$scope"
      params={link.params}
      search={link.search}
      className="text-muted-foreground hover:text-foreground text-sm underline underline-offset-4"
    >
      {collection.name}
    </Link>
  );
}

export function FormulaBlock({ entity }: { entity: Entity }) {
  const { editor } = useCatalog();
  if (!entity.formula && !(editor && entity.table === "field")) return null;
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
  if (!preview || !server.signedIn || !["page", "section", "visual"].includes(entity.table)) return null;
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

/** A markdown column in a card. Empty, it only shows in the editor, unless `always`. */
function TextPanel(props: { entity: Entity; column: string; text: string; always?: boolean }) {
  const { entity, column, text, always } = props;
  const { editor } = useCatalog();
  if (!text && !always && !editor) return null;
  const label = FIELD_LABELS[column] ?? column;
  return (
    <Panel
      tight
      title={label}
      action={<EditButton entity={entity} columns={[column]} label={`Edit ${label.toLowerCase()}`} />}
    >
      {text ? (
        <Markdown>{text}</Markdown>
      ) : (
        <p className="text-muted-foreground text-sm">
          Nothing yet. {editor && TEXT_HINTS[column]} It is the <code className="font-mono">{column}</code> column of
          the <code className="font-mono">{entity.table}</code> sheet.
        </p>
      )}
    </Panel>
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
    <Panel title={`Reports · ${reports.length}`}>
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
  const editable = editor && (entity.table === "term" || entity.table === "field");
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
                <span className="text-muted-foreground line-clamp-1 block text-xs">{entity.description}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** One card per column of the Details tab: authors, status, reliability, flag, comment and links. */
export function DetailsBlock({ entity }: { entity: Entity }) {
  const none = <p className="text-muted-foreground text-sm">Nothing yet.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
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
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:bg-muted flex items-center gap-2 rounded-md px-2 py-1 text-sm break-all"
                >
                  <ExternalLinkIcon className="text-muted-foreground size-3.5 shrink-0" />
                  {link}
                </a>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export function ChildrenBlock({ entity }: { entity: Entity }) {
  if (entity.level >= depthOf(entity.scope)) return null;
  const scope = scopeOf(entity);
  return (
    <Panel
      title={`${scope.labels[entity.level]} · ${entity.children.length}`}
      action={
        <AddChildButton
          table={(scope.levels as readonly TableName[])[entity.level] as TableName}
          parent={entity}
          label={`Add ${(scope.singular as readonly string[])[entity.level]?.toLowerCase()}`}
        />
      }
    >
      {entity.children.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nothing here yet.</p>
      ) : (
        <EntityList entities={entity.children} />
      )}
    </Panel>
  );
}
