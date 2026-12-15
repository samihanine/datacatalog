import { useNavigate } from "@tanstack/react-router";
import { CheckIcon, Link2Icon, Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { deleteEntity, deletionImpact, setLinks } from "@/catalog/edit";
import { type Entity, pathOf, scopeOf } from "@/catalog/model";
import { type ScopeDef, TABLE_BY_NAME, type TableName } from "@/catalog/schema";
import { normalize } from "@/catalog/search";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { EntityFormDialog } from "./entity-form";
import { inputClass } from "./inputs";

/** Small round-corner icon button used on cards. Renders nothing when the editor is off. */
function IconAction({
  label,
  onClick,
  children,
  danger,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "text-muted-foreground hover:bg-muted grid size-7 shrink-0 place-items-center rounded-md transition-colors [&_svg]:size-3.5",
        danger ? "hover:text-destructive" : "hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/** Pencil: edits the given columns of an element in a dialog. */
export function EditButton({ entity, columns, label }: { entity: Entity; columns?: string[]; label: string }) {
  const { editor } = useCatalog();
  const [open, setOpen] = useState(false);
  if (!editor) return null;
  return (
    <>
      <IconAction label={label} onClick={() => setOpen(true)}>
        <PencilIcon />
      </IconAction>
      <EntityFormDialog
        open={open}
        onOpenChange={setOpen}
        table={entity.table}
        entity={entity}
        columns={columns}
        title={label}
      />
    </>
  );
}

/** Opens the "new element" dialog for a table, with the parent already chosen. */
export function AddButton({
  table,
  parent,
  label,
  className,
}: {
  table: TableName;
  parent?: Entity;
  label: string;
  className?: string;
}) {
  const { editor } = useCatalog();
  const [open, setOpen] = useState(false);
  if (!editor) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "text-muted-foreground hover:bg-background/70 hover:text-foreground flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors",
          className,
        )}
      >
        <PlusIcon className="size-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </button>
      <EntityFormDialog open={open} onOpenChange={setOpen} table={table} parent={parent} />
    </>
  );
}

/** Same as AddButton but as a compact outlined button, for card headers. */
export function AddChildButton({ table, parent, label }: { table: TableName; parent?: Entity; label: string }) {
  const { editor } = useCatalog();
  const [open, setOpen] = useState(false);
  if (!editor) return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <PlusIcon />
        {label}
      </Button>
      <EntityFormDialog open={open} onOpenChange={setOpen} table={table} parent={parent} />
    </>
  );
}

export function DeleteButton({ entity }: { entity: Entity }) {
  const { editor } = useCatalog();
  const [open, setOpen] = useState(false);
  if (!editor) return null;
  return (
    <>
      <IconAction label={`Delete ${entity.name}`} onClick={() => setOpen(true)} danger>
        <Trash2Icon />
      </IconAction>
      <Modal open={open} onOpenChange={setOpen} title={`Delete “${entity.name}”?`}>
        {open && <DeleteForm entity={entity} onClose={() => setOpen(false)} />}
      </Modal>
    </>
  );
}

function DeleteForm({ entity, onClose }: { entity: Entity; onClose: () => void }) {
  const { catalog, mutate } = useCatalog();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const scope = scopeOf(entity);
  const impact = useMemo(
    () =>
      deletionImpact(entity, (leaf) => {
        if (!catalog) return 0;
        const maps =
          leaf.table === "section"
            ? [catalog.sectionTerms, catalog.sectionFields]
            : leaf.table === "term"
              ? [catalog.termSections]
              : [catalog.fieldSections];
        return maps.reduce((n, map) => n + (map.get(leaf.key)?.size ?? 0), 0);
      }),
    [catalog, entity],
  );

  const remove = async () => {
    setSaving(true);
    const ok = await mutate((wb) => deleteEntity(wb, entity), `Deleted “${entity.name}”`);
    setSaving(false);
    if (!ok) return;
    onClose();
    const [l1, l2] = pathOf(entity)
      .slice(0, -1)
      .map((e) => e.name);
    void navigate({ to: "/$scope", params: { scope: scope.id }, search: { l1, l2 } });
  };

  return (
    <>
      <div className="flex flex-col gap-2 px-5 py-4 text-sm">
        <p>
          This removes the {scope.singular[entity.level - 1]?.toLowerCase()} from the{" "}
          <code className="font-mono text-xs">{entity.table}</code> sheet of your Excel file.
        </p>
        {(impact.descendants > 0 || impact.links > 0) && (
          <ul className="bg-muted/60 text-muted-foreground list-disc rounded-lg py-2 pr-3 pl-7">
            {impact.descendants > 0 && <li>{impact.descendants} element(s) under it are deleted too.</li>}
            {impact.links > 0 && <li>{impact.links} link(s) to other scopes are removed.</li>}
          </ul>
        )}
        <p className="text-muted-foreground">
          You can undo it from Excel’s own history only if the file is open there.
        </p>
      </div>
      <div className="flex justify-end gap-2 border-t px-5 py-3">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="destructive" disabled={saving} onClick={() => void remove()}>
          {saving && <Loader2Icon className="animate-spin" />}
          Delete and save to Excel
        </Button>
      </div>
    </>
  );
}

/** The relation that links an element directly to the elements of another scope, if there is one. */
function directLink(entity: Entity, target: ScopeDef) {
  if (entity.level !== 3) return undefined;
  if (entity.table === "section") {
    return target.id === "glossary"
      ? { relation: "section_term" as const, other: "term" as TableName }
      : target.id === "dictionary"
        ? { relation: "section_field" as const, other: "field" as TableName }
        : undefined;
  }
  if (target.id !== "usage") return undefined;
  return {
    relation: entity.table === "term" ? ("section_term" as const) : ("section_field" as const),
    other: "section" as TableName,
  };
}

/** Edit the direct links of a term, field or section to the elements of another scope. */
export function LinksButton({ entity, target }: { entity: Entity; target: ScopeDef }) {
  const { editor } = useCatalog();
  const [open, setOpen] = useState(false);
  const link = directLink(entity, target);
  if (!editor || !link) return null;
  return (
    <>
      <IconAction label={`Edit linked ${target.label.toLowerCase()}`} onClick={() => setOpen(true)}>
        <Link2Icon />
      </IconAction>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={`Linked ${target.label.toLowerCase()}`}
        description={`${entity.name} → ${TABLE_BY_NAME[link.other].name}`}
      >
        {open && (
          <LinksForm entity={entity} relation={link.relation} other={link.other} onClose={() => setOpen(false)} />
        )}
      </Modal>
    </>
  );
}

function LinksForm({
  entity,
  relation,
  other,
  onClose,
}: {
  entity: Entity;
  relation: "section_term" | "section_field";
  other: TableName;
  onClose: () => void;
}) {
  const { catalog, mutate } = useCatalog();
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const candidates = useMemo(
    () => [...(catalog?.byKey.values() ?? [])].filter((e) => e.table === other),
    [catalog, other],
  );
  const current = useMemo(() => {
    if (!catalog) return new Set<string>();
    const map =
      entity.table === "section"
        ? relation === "section_term"
          ? catalog.sectionTerms
          : catalog.sectionFields
        : entity.table === "term"
          ? catalog.termSections
          : catalog.fieldSections;
    return new Set([...(map.get(entity.key) ?? [])]);
  }, [catalog, entity, relation]);
  const [picked, setPicked] = useState(current);

  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  const shown = candidates.filter((e) => {
    const text = normalize(
      `${e.name} ${pathOf(e)
        .map((p) => p.name)
        .join(" ")}`,
    );
    return tokens.every((token) => text.includes(token));
  });
  const toggle = (key: string) =>
    setPicked((set) => {
      const next = new Set(set);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const save = async () => {
    setSaving(true);
    const names = candidates.filter((e) => picked.has(e.key)).map((e) => e.name);
    const ok = await mutate(
      (wb) => setLinks(wb, relation, { table: entity.table, name: entity.name }, other, names),
      `Links of “${entity.name}” saved`,
    );
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-2 px-5 py-4">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter…"
          className={inputClass}
        />
        <ul className="max-h-[44vh] scrollbar-thin overflow-y-auto rounded-lg border p-1">
          {shown.length === 0 && (
            <li className="text-muted-foreground px-3 py-6 text-center text-sm">Nothing matches.</li>
          )}
          {shown.map((candidate) => {
            const on = picked.has(candidate.key);
            return (
              <li key={candidate.key}>
                <button
                  type="button"
                  onClick={() => toggle(candidate.key)}
                  className="hover:bg-muted flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm"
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
                  <span className="text-muted-foreground max-w-40 truncate text-xs">
                    {pathOf(candidate)
                      .slice(0, -1)
                      .map((p) => p.name)
                      .join(" / ")}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-muted-foreground text-xs">{picked.size} selected</p>
      </div>
      <div className="flex justify-end gap-2 border-t px-5 py-3">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={saving} onClick={() => void save()}>
          {saving && <Loader2Icon className="animate-spin" />}
          Save to Excel
        </Button>
      </div>
    </>
  );
}
