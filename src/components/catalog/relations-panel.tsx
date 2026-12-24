import { Link } from "@tanstack/react-router";
import { CheckIcon, Loader2Icon, PlusIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { addRelations, removeRelation } from "@/catalog/edit";
import { type Catalog, type Entity, placeOf } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { ENTITY_TABLES, TABLE_BY_NAME, TABLE_LABELS, TABS, type TableName } from "@/catalog/schema";
import { normalize } from "@/catalog/search";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn, plainText } from "@/lib/utils";
import { IconAction } from "./editor/editor-actions";
import { inputClass } from "./editor/inputs";
import { EntityIcon, KindBadge } from "./entity-chip";
import { Panel } from "./panel";

const tableLabel = (table: TableName) => {
  if (!TABLE_BY_NAME[table].scope) return undefined;
  const tab = TABS.find(({ tables }) => tables.includes(table));
  return { singular: TABLE_LABELS[table].singular, scope: tab?.label };
};

const parentsOf = (entity: Entity) =>
  placeOf(entity)
    .slice(0, -1)
    .map((e) => e.name)
    .join(" / ");

/**
 * The relations of an element: its direct links to other elements, of any type and any hierarchy.
 * Relations connect elements; they never define the hierarchy.
 */
export function RelationsPanel({ catalog, entity }: { catalog: Catalog; entity: Entity }) {
  const { editor, mutate } = useCatalog();
  const [adding, setAdding] = useState(false);
  const related = catalog.relations.get(entity.key) ?? [];

  const groups = new Map<TableName, Entity[]>();
  for (const other of related) groups.set(other.table, [...(groups.get(other.table) ?? []), other]);

  const remove = (other: Entity) =>
    void mutate((wb) => removeRelation(wb, entity, other), `Relation with “${other.name}” removed`);

  return (
    <Panel
      title={`Relations · ${related.length}`}
      action={
        editor && (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            <PlusIcon />
            Add relation
          </Button>
        )
      }
    >
      {related.length === 0 ? (
        <p className="text-muted-foreground text-sm">No relation yet.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {[...groups].map(([table, items]) => (
            <div key={table}>
              <h3 className="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs">
                {tableLabel(table)?.singular}
                <span className="bg-muted rounded px-1 text-[10px]">{tableLabel(table)?.scope}</span>
              </h3>
              <ul className="flex flex-col">
                {items.map((item) => {
                  const link = linkTo(item);
                  return (
                    <li key={item.key} className="group hover:bg-muted flex items-center gap-2 rounded-md pr-1">
                      <Link
                        to="/$scope"
                        params={link.params}
                        search={link.search}
                        title={plainText(item.description)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-sm"
                      >
                        <EntityIcon entity={item} className="size-6" />
                        <span className="min-w-0 flex-1 truncate">{item.name}</span>
                        {item.termType && <KindBadge entity={item} />}
                        <span className="text-muted-foreground max-w-48 shrink-0 truncate text-xs">
                          {parentsOf(item)}
                        </span>
                      </Link>
                      {editor && (
                        <IconAction label={`Remove the relation with ${item.name}`} onClick={() => remove(item)} danger>
                          <XIcon />
                        </IconAction>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      <Modal
        open={adding}
        onOpenChange={setAdding}
        title="Add relations"
        description={`From ${entity.name}. Pick a type of element, then the ones to relate.`}
      >
        {adding && <AddRelationForm entity={entity} onClose={() => setAdding(false)} />}
      </Modal>
    </Panel>
  );
}

function AddRelationForm({ entity, onClose }: { entity: Entity; onClose: () => void }) {
  const { catalog, mutate } = useCatalog();
  const [type, setType] = useState<TableName>(ENTITY_TABLES[0]?.name ?? "domain");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Entity[]>([]);
  const [saving, setSaving] = useState(false);
  const already = useMemo(() => new Set(catalog?.relations.get(entity.key)?.map((e) => e.key)), [catalog, entity]);

  const candidates = useMemo(
    () =>
      [...(catalog?.byKey.values() ?? [])].filter((e) => {
        const tokens = normalize(query).split(/\s+/).filter(Boolean);
        if (e.table !== type || e === entity) return false;
        const text = normalize(
          placeOf(e)
            .map((p) => p.name)
            .join(" "),
        );
        return tokens.every((token) => text.includes(token));
      }),
    [catalog, type, entity, query],
  );

  const toggle = (candidate: Entity) =>
    setPicked((list) => (list.includes(candidate) ? list.filter((e) => e !== candidate) : [...list, candidate]));

  const save = async () => {
    setSaving(true);
    const ok = await mutate(
      (wb) => addRelations(wb, entity, picked),
      `${picked.length} relation${picked.length > 1 ? "s" : ""} added`,
    );
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 py-4">
        <select
          value={type}
          onChange={(event) => {
            setType(event.target.value as TableName);
            setPicked([]);
          }}
          className={inputClass}
          aria-label="Type of element"
        >
          {TABS.map((scope) => (
            <optgroup key={scope.id} label={scope.label}>
              {scope.tables.map((table) => (
                <option key={table} value={table}>
                  {TABLE_LABELS[table].singular}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name…"
          className={inputClass}
        />
        <ul className="max-h-[40vh] scrollbar-thin overflow-y-auto rounded-lg border p-1">
          {candidates.length === 0 && (
            <li className="text-muted-foreground px-3 py-6 text-center text-sm">Nothing matches.</li>
          )}
          {candidates.slice(0, 200).map((candidate) => {
            const done = already.has(candidate.key);
            const on = done || picked.includes(candidate);
            return (
              <li key={candidate.key}>
                <button
                  type="button"
                  disabled={done}
                  onClick={() => toggle(candidate)}
                  className="hover:bg-muted flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm disabled:opacity-60"
                >
                  <span
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded border",
                      on && "bg-primary border-primary text-primary-foreground",
                    )}
                  >
                    {on && <CheckIcon className="size-3" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{candidate.name}</span>
                  <span className="text-muted-foreground max-w-48 truncate text-xs">
                    {done ? "already related" : parentsOf(candidate)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-muted-foreground text-xs">{picked.length} selected</p>
      </div>
      <div className="flex justify-end gap-2 border-t px-5 py-3">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={saving || picked.length === 0} onClick={() => void save()}>
          {saving && <Loader2Icon className="animate-spin" />}
          Save to Excel
        </Button>
      </div>
    </>
  );
}
