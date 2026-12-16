import { Switch } from "@base-ui/react/switch";
import { DownloadIcon, FolderOpenIcon, LogOutIcon, MoonIcon, RefreshCwIcon, SunIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { updateSettings, useSettings } from "@/catalog/settings";
import { inputClass } from "@/components/catalog/editor/inputs";
import { Button } from "@/components/ui/button";
import { setTheme, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="bg-card rounded-xl border p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {description && <p className="text-muted-foreground mt-0.5 text-sm">{description}</p>}
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is the control
    <label className="flex cursor-pointer items-center gap-4">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="text-muted-foreground block text-sm">{hint}</span>}
      </span>
      <Switch.Root
        checked={checked}
        onCheckedChange={onChange}
        aria-label={label}
        className="data-[checked]:bg-foreground bg-input focus-visible:ring-ring/50 relative h-5 w-9 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-2"
      >
        <Switch.Thumb className="bg-background absolute top-0.5 left-0.5 size-4 rounded-full shadow-sm transition-transform data-[checked]:translate-x-4" />
      </Switch.Root>
    </label>
  );
}

export function SettingsPage() {
  const { editor, setEditor, fileName, canWrite, kind, reload, download, pickFile, close, pendingDownload } =
    useCatalog();
  const settings = useSettings();
  const { theme } = useTheme();

  return (
    <main className="min-h-0 flex-1 scrollbar-thin overflow-y-auto p-5">
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>

        <Section
          title="Editor"
          description="Add, edit and delete elements from the app. Every change is saved to the Excel file."
        >
          <Toggle
            label="Editor mode"
            hint="Shows the add, edit and delete buttons."
            checked={editor}
            onChange={setEditor}
          />
        </Section>

        <Section
          title="Preview"
          description="Shows each section as it looks in Power BI, in an iframe of the section's size."
        >
          <Toggle
            label="Section preview"
            hint="Off by default: the card does not appear, even when the position column is filled."
            checked={settings.preview}
            onChange={(preview) => updateSettings({ preview })}
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Preview server</span>
            <input
              value={settings.previewUrl}
              onChange={(event) => updateSettings({ previewUrl: event.target.value })}
              placeholder="http://localhost:3300"
              className={cn(inputClass, "font-mono")}
            />
            <span className="text-muted-foreground text-xs">
              Loads{" "}
              <code className="font-mono">/iframe/powerbi?report=…&amp;page=…&amp;x=…&amp;y=…&amp;w=…&amp;h=…</code>{" "}
              from this address.
            </span>
          </label>
        </Section>

        <Section
          title="Excel file"
          description={fileName ? `${fileName}${kind === "demo" ? " (demo, kept in memory)" : ""}` : undefined}
        >
          {!canWrite && (
            <p className="bg-muted/60 text-muted-foreground rounded-lg p-3 text-sm">
              This file cannot be written by the browser: changes stay in memory until you download a copy.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {canWrite && (
              <Button variant="outline" onClick={() => void reload()}>
                <RefreshCwIcon /> Reload from Excel
              </Button>
            )}
            <Button variant="outline" onClick={() => void download()}>
              <DownloadIcon /> Download a copy
              {pendingDownload && <span className="size-2 rounded-full bg-sky-500" />}
            </Button>
            <Button variant="outline" onClick={() => void pickFile()}>
              <FolderOpenIcon /> Open another file
            </Button>
            <Button variant="ghost" onClick={() => void close()}>
              <LogOutIcon /> Close file
            </Button>
          </div>
        </Section>

        <Section title="Theme">
          <div className="bg-muted flex w-fit rounded-lg p-0.5">
            {(
              [
                ["light", "Light", SunIcon],
                ["dark", "Dark", MoonIcon],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTheme(value)}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors",
                  theme === value ? "bg-background font-medium shadow-xs" : "text-muted-foreground",
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            ))}
          </div>
        </Section>
      </div>
    </main>
  );
}
