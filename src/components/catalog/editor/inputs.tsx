import { BoldIcon, HeadingIcon, ImageIcon, ItalicIcon, LinkIcon, XIcon } from "lucide-react";
import { type KeyboardEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { useCatalog } from "@/catalog/catalog-context";
import { COLOR_PALETTE, isHexColor } from "@/catalog/fields";
import { DEFAULT_STATUS, STATUSES } from "@/catalog/schema";
import { pickImage, readImage } from "@/lib/images";
import { cn } from "@/lib/utils";
import { Markdown } from "../markdown";

export const inputClass =
  "bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/40 aria-invalid:border-destructive w-full rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-3";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the control is the child */}
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{label}</span>
        {children}
      </label>
      {error ? (
        <p className="text-destructive text-xs">{error}</p>
      ) : (
        hint && <p className="text-muted-foreground text-xs">{hint}</p>
      )}
    </div>
  );
}

export function TextInput(props: React.ComponentProps<"input">) {
  return <input {...props} className={cn(inputClass, props.className)} />;
}

/** Short plain text, with a counter: the description is one or two sentences. */
export function SummaryInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative">
      <textarea
        value={value}
        rows={2}
        onChange={(event) => onChange(event.target.value)}
        placeholder="One or two short sentences, no markdown"
        className={cn(inputClass, "resize-none pb-5")}
      />
      <span
        className={cn(
          "pointer-events-none absolute right-3 bottom-1.5 text-[10px] tabular-nums",
          value.length > 200 ? "text-amber-600" : "text-muted-foreground",
        )}
      >
        {value.length}
      </span>
    </div>
  );
}

/** Words as chips: Enter or comma adds one, Backspace removes the last, pasting a list splits it. */
export function ChipsInput({
  items,
  onChange,
  separators,
  placeholder,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  separators: RegExp;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState("");
  const add = (text: string) => {
    const words = text
      .split(separators)
      .map((word) => word.trim())
      .filter((word) => word && !items.includes(word));
    if (words.length) onChange([...items, ...words]);
    setDraft("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      add(draft);
    } else if (event.key === "Backspace" && !draft && items.length) {
      onChange(items.slice(0, -1));
    }
  };
  return (
    <div className="bg-background focus-within:border-ring focus-within:ring-ring/40 flex flex-wrap gap-1.5 rounded-lg border p-1.5 focus-within:ring-3">
      {items.map((item) => (
        <span key={item} className="bg-muted flex items-center gap-1 rounded-md py-0.5 pr-1 pl-2 text-sm">
          {item}
          <button
            type="button"
            aria-label={`Remove ${item}`}
            onClick={() => onChange(items.filter((other) => other !== item))}
            className="text-muted-foreground hover:text-foreground rounded p-0.5"
          >
            <XIcon className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(event) =>
          separators.test(event.target.value) ? add(event.target.value) : setDraft(event.target.value)
        }
        onKeyDown={onKeyDown}
        onBlur={() => add(draft)}
        placeholder={items.length ? "" : placeholder}
        className="min-w-24 flex-1 bg-transparent px-1.5 py-0.5 text-sm outline-none"
      />
    </div>
  );
}

/** Native color picker, a hex box and the palette in use, kept in sync. */
export function ColorInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const valid = isHexColor(value);
  const hex = valid ? `#${value.trim().replace(/^#/, "")}` : "#737373";
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="color"
        value={full}
        onChange={(event) => onChange(event.target.value.toUpperCase())}
        className="h-9 w-11 cursor-pointer rounded-lg border bg-transparent p-1"
        aria-label="Pick a color"
      />
      <TextInput
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="#2563EB"
        aria-invalid={value !== "" && !valid}
        className="w-28 font-mono"
      />
      <div className="flex gap-1">
        {COLOR_PALETTE.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={color}
            onClick={() => onChange(color)}
            style={{ backgroundColor: color }}
            className={cn(
              "size-5 rounded-full ring-offset-2 ring-offset-[var(--popover)] transition-transform hover:scale-110",
              value.toUpperCase() === color && "ring-foreground ring-2",
            )}
          />
        ))}
      </div>
    </div>
  );
}

/** Markdown with a few formatting buttons and a preview. */
export function MarkdownInput({
  value,
  onChange,
  images,
  onImage,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Pictures already added, not saved yet: name → base64. */
  images: Map<string, string>;
  onImage: (name: string, base64: string) => void;
}) {
  const { catalog } = useCatalog();
  const [preview, setPreview] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  const wrap = (before: string, after = before, fallback = "text") => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end } = el;
    const selected = value.slice(start, end) || fallback;
    onChange(`${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };
  const addImage = async () => {
    const file = await pickImage();
    if (!file) return;
    try {
      const taken = (name: string) => images.has(name) || Boolean(catalog?.images.has(name));
      const { name, base64 } = await readImage(file, taken);
      onImage(name, base64);
      const at = ref.current?.selectionStart ?? value.length;
      onChange(`${value.slice(0, at)}![](images/${name})${value.slice(at)}`);
    } catch (error) {
      toast.error("Could not add the picture", { description: error instanceof Error ? error.message : undefined });
    }
  };
  const heading = () => {
    const el = ref.current;
    if (!el) return;
    const lineStart = value.lastIndexOf("\n", el.selectionStart - 1) + 1;
    onChange(`${value.slice(0, lineStart)}## ${value.slice(lineStart)}`);
    requestAnimationFrame(() => el.focus());
  };

  const tool = "text-muted-foreground hover:bg-muted hover:text-foreground rounded-md p-1.5";
  return (
    <div className="bg-background focus-within:border-ring focus-within:ring-ring/40 overflow-hidden rounded-lg border focus-within:ring-3">
      <div className="flex items-center gap-0.5 border-b px-1.5 py-1">
        <button type="button" aria-label="Heading" className={tool} onClick={heading}>
          <HeadingIcon className="size-4" />
        </button>
        <button type="button" aria-label="Bold" className={tool} onClick={() => wrap("**")}>
          <BoldIcon className="size-4" />
        </button>
        <button type="button" aria-label="Italic" className={tool} onClick={() => wrap("*")}>
          <ItalicIcon className="size-4" />
        </button>
        <button type="button" aria-label="Link" className={tool} onClick={() => wrap("[", "](https://)", "link")}>
          <LinkIcon className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Add a picture"
          title="Add a picture: it is kept in the Excel file"
          className={tool}
          onClick={() => void addImage()}
        >
          <ImageIcon className="size-4" />
        </button>
        <div className="bg-muted ml-auto flex rounded-md p-0.5 text-xs">
          {[false, true].map((isPreview) => (
            <button
              key={String(isPreview)}
              type="button"
              onClick={() => setPreview(isPreview)}
              className={cn(
                "rounded px-2 py-0.5",
                preview === isPreview ? "bg-background font-medium shadow-xs" : "text-muted-foreground",
              )}
            >
              {isPreview ? "Preview" : "Write"}
            </button>
          ))}
        </div>
      </div>
      {preview ? (
        <div className="min-h-44 p-3">
          {value.trim() ? (
            <Markdown images={images}>{value}</Markdown>
          ) : (
            <p className="text-muted-foreground text-sm">Nothing to preview.</p>
          )}
        </div>
      ) : (
        <textarea
          ref={ref}
          value={value}
          rows={9}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Markdown: headings, **bold**, *italic*, lists, a picture with the button above…"
          className="block min-h-44 w-full resize-y bg-transparent p-3 font-mono text-sm outline-none"
        />
      )}
    </div>
  );
}

/** A select over a fixed list, keeping an unknown current value selectable. */
export function ChoiceSelect({
  value,
  onChange,
  options,
  fallback,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  fallback: string;
}) {
  const all = !value || options.includes(value) ? options : [...options, value];
  return (
    <select value={value || fallback} onChange={(event) => onChange(event.target.value)} className={inputClass}>
      {all.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

/** The usual statuses, plus the current value if the file holds another one. */
export function StatusSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const options = STATUSES.includes(value) || !value ? STATUSES : [...STATUSES, value];
  return (
    <select value={value || DEFAULT_STATUS} onChange={(event) => onChange(event.target.value)} className={inputClass}>
      {options.map((status) => (
        <option key={status} value={status}>
          {status}
        </option>
      ))}
    </select>
  );
}
