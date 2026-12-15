import { Link } from "@tanstack/react-router";
import {
  ChevronRightIcon,
  ExternalLinkIcon,
  FunctionSquareIcon,
  LightbulbIcon,
  LinkIcon,
  MapPinIcon,
  PaletteIcon,
  ShapesIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { type Entity, pathOf, scopeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { EntityIcon, entityStyle } from "./entity-chip";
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

export function Synonyms({ entity }: { entity: Entity }) {
  if (!entity.enSynonyms.length && !entity.frSynonyms.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {entity.enSynonyms.map((word) => (
        <span key={`en-${word}`} className="bg-muted rounded px-1.5 py-0.5 text-xs">
          <span className="text-muted-foreground mr-1 text-[10px] font-semibold">EN</span>
          {word}
        </span>
      ))}
      {entity.frSynonyms.map((word) => (
        <span key={`fr-${word}`} className="bg-muted rounded px-1.5 py-0.5 text-xs">
          <span className="text-muted-foreground mr-1 text-[10px] font-semibold">FR</span>
          {word}
        </span>
      ))}
    </div>
  );
}

export function EntityHeader({ entity, showSynonyms = true }: { entity: Entity; showSynonyms?: boolean }) {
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
          {showSynonyms && (
            <div className="mt-2 empty:hidden">
              <Synonyms entity={entity} />
            </div>
          )}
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
  if (!entity.formula) return null;
  return (
    <Panel title="Formula" icon={<FunctionSquareIcon />}>
      <pre className="bg-muted/60 rounded-lg p-3 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">
        {entity.formula}
      </pre>
    </Panel>
  );
}

/** Where a page or a section sits on its report page. */
export function LayoutBlock({ entity }: { entity: Entity }) {
  if (entity.table === "page") return <PageLayout page={entity} />;
  if (entity.table === "section" && entity.parent) return <PageLayout page={entity.parent} highlight={entity} />;
  return null;
}

export function DescriptionBlock({ entity }: { entity: Entity }) {
  return (
    <Panel>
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
  if (entity.examples.length === 0) return null;
  return (
    <Panel title="Examples" icon={<LightbulbIcon />}>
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

export function ChildrenBlock({ entity }: { entity: Entity }) {
  if (entity.level >= 3) return null;
  const scope = scopeOf(entity);
  const label = (scope.labels as readonly string[])[entity.level] ?? "";
  return (
    <Panel title={`${label} · ${entity.children.length}`}>
      {entity.children.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nothing here yet.</p>
      ) : (
        <ul className="grid gap-1 @lg:grid-cols-2">
          {entity.children.map((child) => {
            const link = linkTo(child);
            return (
              <li key={child.key}>
                <Link
                  to="/$scope"
                  params={link.params}
                  search={link.search}
                  className="hover:bg-muted flex items-start gap-2.5 rounded-lg p-2.5 transition-colors"
                >
                  <EntityIcon entity={child} className="size-7" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{child.name}</span>
                    <span className="text-muted-foreground line-clamp-1 block text-xs">{child.summary}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** Key facts, only the ones this kind of entity has. */
export function facts(entity: Entity): { icon: React.ReactNode; label: string; value: React.ReactNode }[] {
  const scope = scopeOf(entity);
  const list: { icon: React.ReactNode; label: string; value: React.ReactNode }[] = [
    { icon: <ShapesIcon />, label: "Type", value: `${scope.singular[entity.level - 1]} · level ${entity.level}` },
  ];
  if (entity.level < 3) {
    list.push({
      icon: <ShapesIcon />,
      label: (scope.labels as readonly string[])[entity.level] ?? "Children",
      value: String(entity.children.length),
    });
  }
  if (entity.level === 1 && entity.color) {
    list.push({
      icon: <PaletteIcon />,
      label: "Color",
      value: (
        <span className="flex items-center gap-1.5">
          <span style={{ background: entity.color }} className="size-3 rounded-sm border" />
          <span className="font-mono">{entity.color}</span>
        </span>
      ),
    });
  }
  if (entity.url) {
    list.push({
      icon: <LinkIcon />,
      label: "URL",
      value: (
        <a href={entity.url} target="_blank" rel="noopener noreferrer" className="text-[var(--entity)] hover:underline">
          {entity.url.replace(/^https?:\/\//, "")}
        </a>
      ),
    });
  }
  if (entity.position) {
    const { x, y, w, h } = entity.position;
    list.push({
      icon: <MapPinIcon />,
      label: "Position",
      value: <span className="font-mono">{`${x}, ${y}, ${w}, ${h}`}</span>,
    });
  }
  return list;
}

export function FactsBlock({ entity, title = "Details" }: { entity: Entity; title?: string }) {
  return (
    <Panel title={title}>
      <dl className="flex flex-col gap-2 text-sm">
        {facts(entity).map((fact) => (
          <div key={fact.label} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground shrink-0">{fact.label}</dt>
            <dd className="min-w-0 truncate text-right">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function SynonymsBlock({ entity }: { entity: Entity }) {
  if (!entity.enSynonyms.length && !entity.frSynonyms.length) return null;
  return (
    <Panel title="Also called">
      <Synonyms entity={entity} />
    </Panel>
  );
}

/** The layout used by the app today. */
export function EntityDetail({ entity }: { entity: Entity }) {
  return (
    <motion.article
      key={entity.key}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      style={entityStyle(entity.color)}
      className="flex flex-col gap-4"
    >
      <EntityHeader entity={entity} />
      <FormulaBlock entity={entity} />
      <LayoutBlock entity={entity} />
      <DescriptionBlock entity={entity} />
      <ExamplesBlock entity={entity} />
      <ChildrenBlock entity={entity} />
    </motion.article>
  );
}
