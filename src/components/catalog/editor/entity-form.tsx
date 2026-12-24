import { parseFilters } from "@shared/filters";
import { picturesOf } from "@shared/guide";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRightIcon, Loader2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { addEntity, derivedColumns, saveImage, updateEntity } from "@/catalog/edit";
import type { Row } from "@/catalog/excel";
import {
  COLOR_PALETTE,
  editableColumns,
  FIELD_LABELS,
  type FieldKind,
  fieldKind,
  isHexColor,
  requiredColumns,
  TEXT_HINTS,
} from "@/catalog/fields";
import { type Entity, splitExamples, splitList, splitSynonyms } from "@/catalog/model";
import { selectionOf } from "@/catalog/navigation";
import {
  DEFAULT_FLAG,
  DEFAULT_RELIABILITY,
  DEFAULT_STATUS,
  DEFAULT_TERM_TYPE,
  DEFAULT_VISUAL_TYPE,
  FLAGS,
  nameColumn,
  RELIABILITIES,
  SCOPE_BY_ID,
  TABLE_BY_NAME,
  TABLE_LABELS,
  type TableName,
  TERM_TYPES,
  VISUAL_TYPES,
} from "@/catalog/schema";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  ChipsInput,
  ChoiceSelect,
  ColorInput,
  Field,
  inputClass,
  MarkdownInput,
  StatusSelect,
  SummaryInput,
  TextInput,
} from "./inputs";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  table: TableName;
  /** Present when editing. */
  entity?: Entity;
  /** The parent preselected when adding. */
  parent?: Entity;
  /** Only these columns are shown when editing, so a card edits just what it displays. */
  columns?: string[];
  title?: string;
}

export function EntityFormDialog({ open, onOpenChange, table, entity, parent, columns, title }: Props) {
  const label = TABLE_LABELS[table].singular;
  const heading = title ?? (entity ? `Edit ${label.toLowerCase()}` : `New ${label.toLowerCase()}`);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={heading} description={entity ? entity.name : undefined}>
      <EntityForm table={table} entity={entity} parent={parent} columns={columns} onClose={() => onOpenChange(false)} />
    </Modal>
  );
}

function EntityForm({
  table,
  entity,
  parent,
  columns,
  onClose,
}: Pick<Props, "table" | "entity" | "parent" | "columns"> & { onClose: () => void }) {
  const { catalog, mutate } = useCatalog();
  const navigate = useNavigate();
  const def = TABLE_BY_NAME[table];
  const scope = SCOPE_BY_ID[def.scope ?? "glossary"];
  const adding = !entity;

  const shown = columns ?? (adding ? requiredColumns(table) : editableColumns(table));
  const extra = adding ? editableColumns(table).filter((column) => !shown.includes(column)) : [];
  const [showExtra, setShowExtra] = useState(false);

  const [values, setValues] = useState<Row>(() => {
    const initial: Row = {};
    for (const column of editableColumns(table)) initial[column] = entity?.row[column] ?? "";
    // The parent is kept as the key of an element, since several parents can share a name.
    if (adding) {
      initial.status = DEFAULT_STATUS;
      initial.reliability = DEFAULT_RELIABILITY;
      initial.flag = DEFAULT_FLAG;
      if (table === "visual") initial.type = DEFAULT_VISUAL_TYPE;
      if (table === "report" && parent?.table === "collection") initial.collection_name = parent.name;
      if (table === "term") initial.type = DEFAULT_TERM_TYPE;
    }
    if (def.parentColumn) initial[def.parentColumn] = (adding ? parent : entity?.parent)?.key ?? "";
    if (adding) {
      if (def.level === 1)
        initial.hexa_color_code = COLOR_PALETTE[(catalog?.roots[scope.id].length ?? 0) % COLOR_PALETTE.length] ?? "";
    }
    return initial;
  });
  /** Pictures added to the texts, saved in the workbook with them. */
  const [images, setImages] = useState(new Map<string, string>());
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (column: string) => (value: string) => setValues((v) => ({ ...v, [column]: value }));

  const parents = useMemo(() => {
    if (!catalog || !def.level || def.level < 2) return [];
    const parentTable = def.parentColumn?.replace(/_name$/, "");
    return [...catalog.byKey.values()].filter((e) => e.table === parentTable);
  }, [catalog, def.level, def.parentColumn]);

  const errors = useMemo(() => {
    const found: Record<string, string> = {};
    if (!catalog) return found;
    for (const column of editableColumns(table)) {
      const value = (values[column] ?? "").trim();
      switch (fieldKind(table, column)) {
        case "name": {
          // Names only have to be unique under the same parent.
          const chosen = def.parentColumn ? catalog.byKey.get(values[def.parentColumn] ?? "") : undefined;
          const siblings = def.level === 1 ? catalog.roots[scope.id] : (chosen?.children ?? []);
          const taken = siblings.find((e) => e.name === value && e.table === table && e !== entity);
          if (!value) found[column] = "A name is required.";
          else if (taken)
            found[column] =
              `${chosen ? `“${chosen.name}”` : `This ${table}`} already has a ${table} called “${value}”.`;
          break;
        }
        case "parent":
          if (!value) found[column] = "Pick a parent.";
          break;
        case "color":
          if (value && !isHexColor(value)) found[column] = "Use a hex color such as #2563EB.";
          break;
        case "url":
          if (value && !/^https?:\/\/\S+$/i.test(value)) found[column] = "Start with http:// or https://.";
          break;
        case "filters": {
          const [line] = parseFilters(value).errors;
          if (line) found[column] = `“${line}” cannot be read. Write Table[Column] = value, value.`;
          break;
        }
        case "urls":
          if (splitList(value).some((link) => !/^https?:\/\/\S+$/i.test(link)))
            found[column] = "Every link must start with http:// or https://.";
          break;
      }
    }
    return found;
  }, [catalog, table, values, entity, def, scope.id]);

  const visible = (column: string) => shown.includes(column) || (showExtra && extra.includes(column));
  const blocking = Object.entries(errors).filter(([column]) => visible(column));

  const save = async () => {
    setSubmitted(true);
    if (blocking.length || !catalog) return;
    // Only the columns on screen are written when editing; adding writes every filled column.
    const written = adding ? editableColumns(table) : shown;
    let row: Row = {};
    for (const column of written) {
      const value = (values[column] ?? "").trim();
      row[column] = fieldKind(table, column) === "color" && value && !value.startsWith("#") ? `#${value}` : value;
    }
    // The parent column holds its name, and the grandparent's column follows (a term stores its domain too).
    const newParent =
      def.parentColumn && written.includes(def.parentColumn)
        ? catalog.byKey.get(values[def.parentColumn] ?? "")
        : undefined;
    if (newParent) row = { ...row, ...derivedColumns(newParent) };
    const name = row[nameColumn(table)] ?? entity?.name ?? "";
    setSaving(true);
    const ok = await mutate(
      (wb) => {
        for (const [image, base64] of images)
          if (Object.values(row).some((text) => picturesOf(text).includes(image))) saveImage(wb, image, base64);
        if (entity) updateEntity(wb, entity, row, newParent);
        else addEntity(wb, table, row);
      },
      entity ? `Saved “${name}”` : `Added “${name}”`,
    );
    setSaving(false);
    if (!ok) return;
    onClose();
    const finalParent = newParent ?? entity?.parent;
    if (adding || name !== entity?.name || finalParent !== entity?.parent) {
      // The address names the element, so open it again under its new name or parent.
      const names = [...(finalParent ? pathNames(finalParent) : []), name];
      void navigate({ to: "/$scope", params: { scope: scope.id }, search: selectionOf(names, table) });
    }
  };

  const render = (column: string) => {
    const kind = fieldKind(table, column) as FieldKind;
    const value = values[column] ?? "";
    const error = submitted || kind === "name" ? errors[column] : undefined;
    const labelText =
      FIELD_LABELS[column] ?? (kind === "name" ? `${TABLE_LABELS[table].singular} name` : parentLabel(column));
    switch (kind) {
      case "name":
        return (
          <Field key={column} label={labelText} error={value.trim() ? error : submitted ? error : undefined}>
            <TextInput
              value={value}
              onChange={(event) => set(column)(event.target.value)}
              aria-invalid={Boolean(error)}
              placeholder={column}
            />
          </Field>
        );
      case "parent":
        return (
          <Field key={column} label={labelText} error={error}>
            <ParentSelect
              parents={parents}
              value={value}
              onChange={set(column)}
              grouped={parents.some((p) => p.parent)}
            />
          </Field>
        );
      case "collection":
        return (
          <Field key={column} label={labelText} hint="Its contacts, access and support are part of the report's guide.">
            <select value={value} onChange={(event) => set(column)(event.target.value)} className={inputClass}>
              <option value="">None</option>
              {(catalog?.roots.collections ?? []).map((collection) => (
                <option key={collection.key} value={collection.name}>
                  {collection.name}
                </option>
              ))}
            </select>
          </Field>
        );
      case "text":
        return (
          <Field key={column} label={labelText} hint="Shown in the sidebar instead of the name. Optional.">
            <TextInput value={value} onChange={(event) => set(column)(event.target.value)} />
          </Field>
        );
      case "short":
        return (
          <Field key={column} label={labelText}>
            <SummaryInput value={value} onChange={set(column)} />
          </Field>
        );
      case "markdown":
        return (
          <Field key={column} label={labelText} hint={TEXT_HINTS[column]}>
            <MarkdownInput
              value={value}
              onChange={set(column)}
              images={images}
              onImage={(image, base64) => setImages((all) => new Map(all).set(image, base64))}
            />
          </Field>
        );
      case "color":
        return (
          <Field key={column} label={labelText} error={error} hint="Children inherit it in the app.">
            <ColorInput value={value} onChange={set(column)} />
          </Field>
        );
      case "url":
        return (
          <Field
            key={column}
            label={labelText}
            error={error}
            hint={table === "visual" ? "In Power BI: … › Share › Link to this visual. One link per visual." : undefined}
          >
            <TextInput
              type="url"
              value={value}
              onChange={(event) => set(column)(event.target.value)}
              placeholder={table === "visual" ? "https://app.powerbi.com/…" : "https://…"}
              aria-invalid={Boolean(error)}
            />
          </Field>
        );
      case "term_type":
        return (
          <Field
            key={column}
            label={labelText}
            hint="Business Object: a concept. KPI: something calculated. Ref Data: an attribute with a finite list of values."
          >
            <ChoiceSelect value={value} onChange={set(column)} options={TERM_TYPES} fallback={DEFAULT_TERM_TYPE} />
          </Field>
        );
      case "folder":
        return (
          <Field key={column} label={labelText} hint="Subfolders are separated by a slash: Sales/Growth.">
            <TextInput value={value} onChange={(event) => set(column)(event.target.value)} placeholder="Sales/Growth" />
          </Field>
        );
      case "visual_type":
        return (
          <Field
            key={column}
            label={labelText}
            hint="The color of its frame: important green, default brown, danger red."
          >
            <ChoiceSelect value={value} onChange={set(column)} options={VISUAL_TYPES} fallback={DEFAULT_VISUAL_TYPE} />
          </Field>
        );
      case "filters":
        return (
          <Field
            key={column}
            label={labelText}
            error={error}
            hint="Applied before the pictures of the previews and guides are taken. One per line."
          >
            <textarea
              value={value}
              rows={3}
              onChange={(event) => set(column)(event.target.value)}
              placeholder="Store[Region] = Europe, Asia"
              className={`${inputClass} font-mono`}
            />
          </Field>
        );
      case "code":
        return (
          <Field key={column} label={labelText}>
            <textarea
              value={value}
              rows={3}
              onChange={(event) => set(column)(event.target.value)}
              placeholder="SUM(order_total) - SUM(refund_total)"
              className={`${inputClass} font-mono`}
            />
          </Field>
        );
      case "list":
        return (
          <Field key={column} label={labelText} hint="Press Enter or comma after each word.">
            <ChipsInput
              items={column.endsWith("_synonyms") ? splitSynonyms(value) : splitList(value)}
              onChange={(items) => set(column)(items.join(", "))}
              separators={/,/}
              placeholder="Add a synonym"
            />
          </Field>
        );
      case "people":
        return (
          <Field
            key={column}
            label={labelText}
            hint="Last name then first name, for example “Doe John”. Press Enter after each person."
          >
            <ChipsInput
              items={column.endsWith("_synonyms") ? splitSynonyms(value) : splitList(value)}
              onChange={(items) => set(column)(items.join(", "))}
              separators={/,/}
              placeholder="Add an author"
            />
          </Field>
        );
      case "status":
        return (
          <Field key={column} label={labelText}>
            <StatusSelect value={value} onChange={set(column)} />
          </Field>
        );
      case "reliability":
        return (
          <Field key={column} label={labelText}>
            <ChoiceSelect value={value} onChange={set(column)} options={RELIABILITIES} fallback={DEFAULT_RELIABILITY} />
          </Field>
        );
      case "flag":
        return (
          <Field key={column} label={labelText}>
            <ChoiceSelect value={value} onChange={set(column)} options={FLAGS} fallback={DEFAULT_FLAG} />
          </Field>
        );
      case "comment":
        return (
          <Field key={column} label={labelText}>
            <textarea
              value={value}
              rows={3}
              onChange={(event) => set(column)(event.target.value)}
              className={inputClass}
            />
          </Field>
        );
      case "urls":
        return (
          <Field key={column} label={labelText} error={error} hint="Press Enter after each URL.">
            <ChipsInput
              items={column.endsWith("_synonyms") ? splitSynonyms(value) : splitList(value)}
              onChange={(items) => set(column)(items.join(", "))}
              separators={/,/}
              placeholder="https://…"
            />
          </Field>
        );
      case "examples":
        return (
          <Field key={column} label={labelText} hint="Press Enter after each example.">
            <ChipsInput
              items={splitExamples(value)}
              onChange={(items) => set(column)(items.join("; "))}
              separators={/[;\n]/}
              placeholder="Add an example"
            />
          </Field>
        );
    }
  };

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          void save();
        }
      }}
    >
      <div className="flex min-h-0 flex-1 scrollbar-thin flex-col gap-4 overflow-y-auto px-5 py-4">
        {shown.map(render)}
        {extra.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowExtra((on) => !on)}
              className="text-muted-foreground hover:text-foreground flex items-center gap-1 self-start text-sm"
            >
              <ChevronRightIcon className={`size-4 transition-transform ${showExtra ? "rotate-90" : ""}`} />
              {showExtra ? "Hide details" : "Add details (description, business rules…)"}
            </button>
            {showExtra && extra.map(render)}
          </>
        )}
      </div>
      <div className="flex items-center justify-end gap-2 border-t px-5 py-3">
        {submitted && blocking.length > 0 && (
          <span className="text-destructive mr-auto text-xs">Fix the highlighted fields.</span>
        )}
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Loader2Icon className="animate-spin" />}
          {adding ? "Add and save to Excel" : "Save to Excel"}
        </Button>
      </div>
    </form>
  );
}

const parentLabel = (column: string) => {
  const word = column.replace(/_name$/, "");
  return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
};

const pathNames = (entity: Entity): string[] => [...(entity.parent ? pathNames(entity.parent) : []), entity.name];

function ParentSelect({
  parents,
  value,
  onChange,
  grouped,
}: {
  parents: Entity[];
  value: string;
  onChange: (value: string) => void;
  grouped: boolean;
}) {
  const groups = new Map<string, Entity[]>();
  for (const parent of parents) {
    const group = grouped && parent.parent ? pathNames(parent.parent).join(" / ") : "";
    groups.set(group, [...(groups.get(group) ?? []), parent]);
  }
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
      <option value="">Select…</option>
      {[...groups].map(([group, items]) =>
        group ? (
          <optgroup key={group} label={group}>
            {items.map((item) => (
              <option key={item.key} value={item.key}>
                {item.name}
              </option>
            ))}
          </optgroup>
        ) : (
          items.map((item) => (
            <option key={item.key} value={item.key}>
              {item.name}
            </option>
          ))
        ),
      )}
    </select>
  );
}
