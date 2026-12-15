import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, ExternalLinkIcon, FunctionSquareIcon, LightbulbIcon } from "lucide-react";
import { motion } from "motion/react";
import { type Entity, pathOf, scopeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { EntityIcon, entityStyle } from "./entity-chip";
import { Markdown } from "./markdown";
import { PageLayout } from "./page-layout";
import { Panel } from "./panel";

export function EntityDetail({ entity }: { entity: Entity }) {
  const scope = scopeOf(entity);
  const path = pathOf(entity);
  const childLabel = (scope.labels as readonly string[])[entity.level] ?? "";

  return (
    <motion.article
      key={entity.key}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      style={entityStyle(entity.color)}
      className="flex flex-col gap-4"
    >
      <header>
        <nav className="text-muted-foreground flex flex-wrap items-center gap-0.5 text-xs">
          <span>{scope.label}</span>
          {path.slice(0, -1).map((ancestor) => {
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
            <Synonyms entity={entity} />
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

      {entity.formula && (
        <Panel title="Formula" icon={<FunctionSquareIcon />}>
          <pre className="bg-muted/60 rounded-lg p-3 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">
            {entity.formula}
          </pre>
        </Panel>
      )}

      {entity.table === "page" && <PageLayout page={entity} />}
      {entity.table === "section" && entity.parent && <PageLayout page={entity.parent} highlight={entity} />}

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

      {entity.examples.length > 0 && (
        <Panel title="Examples" icon={<LightbulbIcon />}>
          <ul className="flex flex-wrap gap-1.5">
            {entity.examples.map((example) => (
              <li key={example} className="bg-muted/60 rounded-md px-2.5 py-1 font-mono text-sm">
                {example}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {entity.level < 3 && (
        <Panel title={`${childLabel} · ${entity.children.length}`}>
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
      )}
    </motion.article>
  );
}

function Synonyms({ entity }: { entity: Entity }) {
  if (!entity.enSynonyms.length && !entity.frSynonyms.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1">
      <span className="text-muted-foreground mr-1 text-xs">Also called</span>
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
