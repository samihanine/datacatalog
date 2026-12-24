import { useNavigate } from "@tanstack/react-router";
import { Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { deleteEntity, deletionImpact } from "@/catalog/edit";
import { type Entity, pathOf, scopeOf } from "@/catalog/model";
import { selectionOf } from "@/catalog/navigation";
import { TABLE_LABELS, type TableName } from "@/catalog/schema";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { EntityFormDialog } from "./entity-form";

/** Small round-corner icon button used on cards. Renders nothing when the editor is off. */
export function IconAction({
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
        return catalog.relations.get(leaf.key)?.length ?? 0;
      }),
    [catalog, entity],
  );

  const remove = async () => {
    setSaving(true);
    const ok = await mutate((wb) => deleteEntity(wb, entity), `Deleted “${entity.name}”`);
    setSaving(false);
    if (!ok) return;
    onClose();
    const parents = pathOf(entity)
      .slice(0, -1)
      .map((e) => e.name);
    void navigate({ to: "/$scope", params: { scope: scope.id }, search: selectionOf(parents) });
  };

  return (
    <>
      <div className="flex flex-col gap-2 px-5 py-4 text-sm">
        <p>
          This removes the {TABLE_LABELS[entity.table].singular.toLowerCase()} from the{" "}
          <code className="font-mono text-xs">{entity.table}</code> sheet of your Excel file.
        </p>
        {(impact.descendants > 0 || impact.links > 0) && (
          <ul className="bg-muted/60 text-muted-foreground list-disc rounded-lg py-2 pr-3 pl-7">
            {impact.descendants > 0 && <li>{impact.descendants} element(s) under it are deleted too.</li>}
            {impact.links > 0 && <li>{impact.links} relation(s) are removed.</li>}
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
