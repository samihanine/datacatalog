import { Switch } from "@base-ui/react/switch";
import {
  EXPORT_FORMATS,
  type ExportFormat,
  isFilterPicture,
  PPTX_DEFAULTS,
  PPTX_SLIDES,
  type PptxOptions,
  type PptxSlide,
  picturesOf,
  TYPE_COLORS,
} from "@shared/guide";
import { getRouteApi, Link } from "@tanstack/react-router";
import {
  BookOpenIcon,
  BotIcon,
  ChartColumnIcon,
  CopyIcon,
  DownloadIcon,
  FolderOpenIcon,
  ImageIcon,
  ImagePlusIcon,
  Loader2Icon,
  LogOutIcon,
  MoonIcon,
  PresentationIcon,
  RefreshCwIcon,
  SlidersHorizontalIcon,
  SunIcon,
  Trash2Icon,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useCatalog } from "@/catalog/catalog-context";
import { deleteImage, saveImage } from "@/catalog/edit";
import { aiPrompt } from "@/catalog/prompt";
import { updateSettings, useSettings } from "@/catalog/settings";
import { ExportForm } from "@/components/catalog/export-form";
import { ImportForm } from "@/components/catalog/import-form";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { pickImage, readImage } from "@/lib/images";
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
  const { preview, reportPage } = useSettings();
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
          <Toggle
            label="Report page"
            hint="The button next to the settings: a report, and what the catalog says of the visual you click."
            checked={reportPage}
            onChange={(on) => updateSettings({ reportPage: on })}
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

function PowerBiTab() {
  const { signedIn } = useServer();
  return (
    <>
      <PowerBiSection />
      <Section
        title="Add a report or a semantic model"
        description="Paste its Power BI address: its pages and visuals, or its tables, columns and measures, are added to the Excel file as drafts. Descriptions and business rules stay empty, to be written. Paste it again later to add only what is new."
      >
        {signedIn ? <ImportForm /> : <p className="text-muted-foreground text-sm">Sign in to Microsoft first.</p>}
      </Section>
    </>
  );
}

const TABS = {
  general: { label: "General", icon: SlidersHorizontalIcon, content: GeneralTab },
  "power-bi": { label: "Power BI", icon: ChartColumnIcon, content: PowerBiTab },
  guides: { label: "Exports", icon: BookOpenIcon, content: GuidesTab },
  powerpoint: { label: "PowerPoint export", icon: PresentationIcon, content: PowerPointTab },
  images: { label: "Images", icon: ImageIcon, content: ImagesTab },
  ai: { label: "AI prompt", icon: BotIcon, content: AiTab },
};
type TabId = keyof typeof TABS;

const route = getRouteApi("/settings");

export function SettingsPage() {
  const tab = (route.useSearch().tab ?? "general") as TabId;
  const Content = (TABS[tab] ?? TABS.general).content;

  return (
    <main className="min-h-0 flex-1 scrollbar-thin overflow-y-auto p-5">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <div className="mt-5 flex flex-col gap-5 md:flex-row">
          <nav aria-label="Settings" className="flex shrink-0 gap-0.5 overflow-x-auto md:w-48 md:flex-col">
            {Object.entries(TABS).map(([id, { label, icon: Icon }]) => (
              <Link
                key={id}
                to="/settings"
                search={{ tab: id }}
                replace
                aria-current={id === tab ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors",
                  id === tab ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <Content />
          </div>
        </div>
      </div>
    </main>
  );
}

function GeneralTab() {
  const { editor, setEditor, fileName, canWrite, kind, reload, download, pickFile, close, pendingDownload } =
    useCatalog();
  const { theme } = useTheme();
  return (
    <>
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
    </>
  );
}

const FORMATS = Object.keys(EXPORT_FORMATS) as ExportFormat[];

function GuidesTab() {
  const { exports } = useSettings();
  const server = useServer();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Section
        title="Whole catalog"
        description="One HTML file to browse like this app, read only: the reports with their pictures, the domains and the datasets you choose."
      >
        {server.available === false ? (
          <p className="bg-muted/60 text-muted-foreground rounded-lg p-3 text-sm">
            The app is open without its server, which writes the file. Start it with{" "}
            <code className="font-mono">bun run start</code>.
          </p>
        ) : (
          <Button variant="outline" className="w-fit" onClick={() => setOpen(true)}>
            <DownloadIcon /> Export the catalog
          </Button>
        )}
        <Modal
          open={open}
          onOpenChange={setOpen}
          title="Export the catalog"
          description="One HTML file, read only. Untick what to leave out."
        >
          <ExportForm />
        </Modal>
      </Section>
      <Section
        title="User guides"
        description="The files offered by the “User guide” button of a report. With none, the button is hidden."
      >
        {FORMATS.map((format) => (
          <Toggle
            key={format}
            label={EXPORT_FORMATS[format].label}
            hint={EXPORT_FORMATS[format].hint}
            checked={exports.includes(format)}
            // Kept in one order, whichever was switched on last.
            onChange={(on) =>
              updateSettings({ exports: FORMATS.filter((other) => (other === format ? on : exports.includes(other))) })
            }
          />
        ))}
      </Section>
    </>
  );
}

const NUMBERS = [
  { id: "type", label: "By importance", hint: "Green, brown or red: the type of each visual.", colors: TYPE_COLORS },
  {
    id: "gold",
    label: "Brown",
    hint: "One color. The frames keep the color of their type.",
    colors: { important: "#A57C37", default: "#A57C37", danger: "#A57C37" },
  },
] as const;

function PowerPointTab() {
  const { pptx } = useSettings();
  const set = (patch: Partial<PptxOptions>) => updateSettings({ pptx: { ...pptx, ...patch } });
  return (
    <>
      <Section
        title="Slides"
        description="What the PowerPoint guides hold, picture and live alike. The cover and the sections of the report are always there; a slide without content is left out."
      >
        {(Object.entries(PPTX_SLIDES) as [PptxSlide, { label: string; hint: string }][]).map(
          ([id, { label, hint }]) => (
            <Toggle
              key={id}
              label={label}
              hint={hint}
              checked={!pptx.without.includes(id)}
              onChange={(on) =>
                set({ without: on ? pptx.without.filter((other) => other !== id) : [...pptx.without, id] })
              }
            />
          ),
        )}
      </Section>
      <Section title="Numbers of the visuals" description="The same number is on the frame and in the legend.">
        <div className="grid gap-2 sm:grid-cols-2">
          {NUMBERS.map(({ id, label, hint, colors }) => (
            <button
              key={id}
              type="button"
              aria-pressed={pptx.numbers === id}
              onClick={() => set({ numbers: id })}
              className={cn(
                "hover:bg-muted/60 rounded-lg border p-3 text-left transition-colors",
                pptx.numbers === id && "border-foreground ring-foreground ring-1",
              )}
            >
              <span className="flex gap-1.5">
                {Object.values(colors).map((color, i) => (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: three fixed samples, which can share a color
                    key={i}
                    className="grid size-6 place-items-center rounded-full text-[10px] font-semibold text-white"
                    style={{ background: color }}
                  >
                    0{i + 1}
                  </span>
                ))}
              </span>
              <span className="mt-2 block text-sm font-medium">{label}</span>
              <span className="text-muted-foreground block text-sm">{hint}</span>
            </button>
          ))}
        </div>
      </Section>
      <Button variant="ghost" className="w-fit" onClick={() => updateSettings({ pptx: PPTX_DEFAULTS })}>
        Back to the default options
      </Button>
    </>
  );
}

/** The pictures kept in the Excel file. */
function ImagesTab() {
  const { catalog, mutate } = useCatalog();
  const images = [...(catalog?.images ?? [])].sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }));
  const used = useMemo(
    () => new Set([...(catalog?.byKey.values() ?? [])].flatMap((e) => Object.values(e.row).flatMap(picturesOf))),
    [catalog],
  );

  const add = async (replaced?: string) => {
    const file = await pickImage();
    if (!file) return;
    try {
      const { name, base64 } = await readImage(file, (other) => !replaced && Boolean(catalog?.images.has(other)));
      const saved = replaced ?? name;
      await mutate((wb) => saveImage(wb, saved, base64), `Picture “${saved}” saved`);
    } catch (error) {
      toast.error("Could not add the picture", { description: error instanceof Error ? error.message : undefined });
    }
  };

  return (
    <Section
      title="Images"
      description="Kept in the image sheet of the Excel file. A text shows one with ![](images/name.png). Those named filters-1.png, filters-2.png… illustrate the filters pane of every report that has no picture of its own."
    >
      {images.length === 0 && <p className="text-muted-foreground text-sm">No picture yet.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {images.map(([name, src]) => (
          <li key={name} className="flex flex-col rounded-lg border">
            <div className="bg-muted/40 grid h-40 place-items-center overflow-hidden rounded-t-lg p-2">
              <img src={src} alt={name} className="max-h-36 max-w-full object-contain" />
            </div>
            <div className="flex items-center gap-1 border-t px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-sm">{name}</span>
                <span className="text-muted-foreground block text-xs">
                  {used.has(name)
                    ? "Used in a text"
                    : isFilterPicture(name)
                      ? "Filters pane of every report"
                      : "Not used"}
                </span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => void add(name)}>
                Replace
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Delete ${name}`}
                onClick={() => void mutate((wb) => deleteImage(wb, name), `Picture “${name}” deleted`)}
              >
                <Trash2Icon />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Button variant="outline" className="w-fit" onClick={() => void add()}>
        <ImagePlusIcon /> Add a picture
      </Button>
    </Section>
  );
}

/** The instructions to give an AI with the Excel file. */
function AiTab() {
  const prompt = useMemo(aiPrompt, []);
  const copy = () =>
    navigator.clipboard.writeText(prompt).then(
      () => toast.success("Prompt copied", { description: "Paste it in your AI with the Excel file." }),
      () => toast.error("The browser refused the copy: select the text instead."),
    );
  return (
    <Section
      title="AI prompt"
      description="Give it to an AI together with the Excel file, then write your request at the end. It says what each sheet holds, what is shown in the guides, and how to write each cell."
    >
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void copy()}>
          <CopyIcon /> Copy the prompt
        </Button>
        <DownloadCopy />
      </div>
      <pre className="bg-muted/40 max-h-[28rem] scrollbar-thin overflow-auto rounded-lg border p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
        {prompt}
      </pre>
    </Section>
  );
}

function DownloadCopy() {
  const { download } = useCatalog();
  return (
    <Button variant="outline" onClick={() => void download()}>
      <DownloadIcon /> Download the Excel file
    </Button>
  );
}
