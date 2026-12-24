import { Switch } from "@base-ui/react/switch";
import { EXPORT_FORMATS, type ExportFormat } from "@shared/guide";
import { DownloadIcon, FolderOpenIcon, Loader2Icon, LogOutIcon, MoonIcon, RefreshCwIcon, SunIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { useCatalog } from "@/catalog/catalog-context";
import { updateSettings, useSettings } from "@/catalog/settings";
import { Button } from "@/components/ui/button";
import { refreshServer, signIn, signOut, useServer } from "@/lib/server";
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

/** The Microsoft sign-in, which the pictures and the check need. The links work without it. */
function PowerBiSection() {
  const server = useServer();
  const { preview } = useSettings();
  const [busy, setBusy] = useState(false);
  const waiting = server.signIn && !server.signIn.error;

  // Microsoft tells the server, not this page, when the code was typed.
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => void refreshServer(), 3000);
    return () => clearInterval(id);
  }, [waiting]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    await action().catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : "The sign-in could not start"),
    );
    setBusy(false);
  };

  return (
    <Section
      title="Power BI"
      description="Sign in to see pages and visuals in the app, check reports and make user guides. The sign-in stays on this computer."
    >
      {server.available === false && (
        <p className="bg-muted/60 text-muted-foreground rounded-lg p-3 text-sm">
          The app is open without its server: only the links to Power BI work. Start it with{" "}
          <code className="font-mono">bun run start</code>.
        </p>
      )}
      {server.signedIn && (
        <>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 text-sm">
              <div className="font-medium">{server.name ?? "Signed in"}</div>
              <div className="text-muted-foreground truncate">{server.account}</div>
            </div>
            <Button variant="outline" disabled={busy} onClick={() => void run(signOut)}>
              Sign out
            </Button>
          </div>
          <Toggle
            label="Previews"
            hint="Shows pages, sections and visuals as they are in Power BI."
            checked={preview}
            onChange={(on) => updateSettings({ preview: on })}
          />
        </>
      )}
      {server.available && !server.signedIn && (
        <>
          {server.signIn && waiting ? (
            <div className="bg-muted/60 rounded-lg p-4 text-sm">
              <p>
                Open{" "}
                <a
                  href={server.signIn.verificationUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline underline-offset-4"
                >
                  {server.signIn.verificationUri}
                </a>{" "}
                and type this code:
              </p>
              <p className="my-3 font-mono text-2xl font-semibold tracking-wider select-all">
                {server.signIn.userCode}
              </p>
              <p className="text-muted-foreground flex items-center gap-2">
                <Loader2Icon className="size-3.5 animate-spin" /> Waiting for Microsoft…
              </p>
            </div>
          ) : (
            <Button className="w-fit" disabled={busy} onClick={() => void run(signIn)}>
              Sign in to Microsoft
            </Button>
          )}
          {(server.signIn?.error ?? server.error) && (
            <p className="text-destructive text-sm">{server.signIn?.error ?? server.error}</p>
          )}
        </>
      )}
    </Section>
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

        <PowerBiSection />

        <Section
          title="User guides"
          description="The files offered by the “User guide” button of a report. With none, the button is hidden."
        >
          {(Object.keys(EXPORT_FORMATS) as ExportFormat[]).map((format) => (
            <Toggle
              key={format}
              label={EXPORT_FORMATS[format].label}
              hint={EXPORT_FORMATS[format].hint}
              checked={settings.exports.includes(format)}
              onChange={(on) =>
                updateSettings({
                  // Kept in one order, whichever was switched on last.
                  exports: (Object.keys(EXPORT_FORMATS) as ExportFormat[]).filter((other) =>
                    other === format ? on : settings.exports.includes(other),
                  ),
                })
              }
            />
          ))}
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
