import { LanguagesIcon } from "lucide-react";
import type { Entity } from "@/catalog/model";
import { EditButton } from "./editor/editor-actions";
import { Panel } from "./panel";

function SynonymCard({
  language,
  code,
  words,
  column,
  entity,
}: {
  entity: Entity;
  language: string;
  code: string;
  words: string[];
  column: string;
}) {
  return (
    <Panel
      action={<EditButton entity={entity} columns={[column]} label={`Edit ${language} synonyms`} />}
      title={
        <>
          <span className="bg-muted rounded px-1 text-[10px] font-semibold tracking-normal">{code}</span>
          {language}
          <span className="ml-auto tabular-nums">{words.length}</span>
        </>
      }
    >
      {words.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          None yet. Add words in the <code className="font-mono text-xs">{column}</code> column.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {words.map((word) => (
            <li key={word} className="bg-muted/60 rounded-md px-2.5 py-1 text-sm">
              {word}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Two cards side by side: English and French synonyms. */
export function SynonymCards({ entity }: { entity: Entity }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <LanguagesIcon className="size-3.5" />
        Other names people use for this {entity.table}. Search finds the element through them.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <SynonymCard entity={entity} language="English" code="EN" words={entity.enSynonyms} column="en_synonyms" />
        <SynonymCard entity={entity} language="Français" code="FR" words={entity.frSynonyms} column="fr_synonyms" />
      </div>
    </div>
  );
}
