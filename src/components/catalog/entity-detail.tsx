import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, ExternalLinkIcon, FunctionSquareIcon, LightbulbIcon } from "lucide-react";
import { useCatalog } from "@/catalog/catalog-context";
import { type Entity, pathOf, scopeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { TABLE_BY_NAME, type TableName } from "@/catalog/schema";
import { AddChildButton, DeleteButton, EditButton } from "./editor/editor-actions";
import { EntityIcon } from "./entity-chip";
import { Markdown } from "./markdown";
import { PageLayout } from "./page-layout";
import { Panel } from "./panel";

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
  TABLE_BY_NAME[entity.table].columns.filter((column) => column !== "description" && !LONG_COLUMNS.has(column));

const LONG_COLUMNS = new Set(["formula", "fr_synonyms", "en_synonyms", "examples", "position"]);

export function EntityHeader({ entity }: { entity: Entity }) {
  const scope = scopeOf(entity);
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
          </div>
          {entity.summary && <p className="text-muted-foreground mt-1">{entity.summary}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <EditButton entity={entity} label={`Edit ${entity.name}`} columns={headerColumns(entity)} />
          <DeleteButton entity={entity} />
        </div>
        {entity.url && (
          <a
            href={entity.url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:bg-muted inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-sm transition-colors"
          >
            Open <ExternalLinkIcon className="size-3.5" />
          </a>
        )}
      </div>
    </header>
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

/** A section drawn where it sits on its page, under the title "Preview". */
export function PreviewBlock({ entity }: { entity: Entity }) {
  const { editor } = useCatalog();
  if (entity.table !== "section" || !entity.parent) return null;
  const action = <EditButton entity={entity} columns={["position"]} label="Edit position" />;
  if (!entity.position) {
    if (!editor) return null;
    return (
      <Panel title="Preview" action={action}>
        <p className="text-muted-foreground text-sm">No position yet.</p>
      </Panel>
    );
  }
  return <PageLayout page={entity.parent} highlight={entity} action={action} />;
}

export function DescriptionBlock({ entity }: { entity: Entity }) {
  return (
    <Panel
      tight
      title="Description"
      action={<EditButton entity={entity} columns={["description"]} label="Edit description" />}
    >
      {entity.description ? (
        <Markdown>{entity.description}</Markdown>
      ) : (
        <p className="text-muted-foreground text-sm">
          No description yet. Add one in the <code className="font-mono">description</code> column of the{" "}
          <code className="font-mono">{entity.table}</code> sheet.
        </p>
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

/** A grid of elements: icon, name and summary. Used for children and for the first level of a scope. */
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
                <span className="text-muted-foreground line-clamp-1 block text-xs">{entity.summary}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function ChildrenBlock({ entity }: { entity: Entity }) {
  if (entity.level >= 3) return null;
  const scope = scopeOf(entity);
  const label = (scope.labels as readonly string[])[entity.level] ?? "";
  return (
    <Panel
      title={`${label} · ${entity.children.length}`}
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
