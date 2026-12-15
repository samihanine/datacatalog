import {
  ArrowRightIcon,
  CircleAlertIcon,
  FileSpreadsheetIcon,
  FolderOpenIcon,
  Loader2Icon,
  RefreshCwIcon,
  SparklesIcon,
  Table2Icon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { canWriteFiles } from "@/catalog/file-access";
import { SCOPE_ICONS } from "@/catalog/icons";
import { SCOPES } from "@/catalog/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand";

export function StartScreen() {
  const { status } = useCatalog();
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden p-4">
      <div className="pointer-events-none absolute -top-40 -left-40 size-[520px] rounded-full bg-sky-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-40 -bottom-40 size-[520px] rounded-full bg-violet-400/20 blur-3xl" />
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={status}
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="bg-background relative w-full max-w-xl rounded-[32px] border p-8 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.25)] sm:p-10"
        >
          {status === "starting" || status === "loading" ? <Loading /> : null}
          {status === "welcome" && <Welcome />}
          {status === "reconnect" && <Reconnect />}
          {status === "setup" && <Setup />}
          {status === "error" && <ErrorState />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Title({ children, subtitle }: { children: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-5">
      <BrandMark className="size-12 rounded-2xl" />
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{children}</h1>
        {subtitle && <p className="text-muted-foreground mt-2 leading-relaxed">{subtitle}</p>}
      </div>
    </div>
  );
}

function Loading() {
  const { fileName } = useCatalog();
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <Loader2Icon className="text-muted-foreground size-8 animate-spin" />
      <p className="text-muted-foreground">{fileName ? `Reading ${fileName}…` : "Starting…"}</p>
    </div>
  );
}

function Welcome() {
  const { pickFile, openDemo } = useCatalog();
  return (
    <>
      <Title subtitle="Your glossary, report usage and data dictionary, all read from one Excel file you keep editing.">
        Welcome to Datacatalog
      </Title>
      <div className="mt-8 grid grid-cols-3 gap-2">
        {SCOPES.map((scope) => {
          const Icon = SCOPE_ICONS[scope.id];
          return (
            <div key={scope.id} className="bg-muted/60 rounded-2xl p-3.5">
              <Icon className="size-5" />
              <div className="mt-2 text-sm font-medium">{scope.label}</div>
              <div className="text-muted-foreground text-xs">{scope.labels.join(" › ")}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-8 flex flex-col gap-2.5">
        <Button size="lg" className="h-14 rounded-full text-base" onClick={() => void pickFile()}>
          <FolderOpenIcon /> Open an Excel file
        </Button>
        <Button variant="ghost" size="lg" className="rounded-full" onClick={openDemo}>
          <SparklesIcon /> Explore with sample data
        </Button>
      </div>
      <p className="text-muted-foreground mt-6 text-center text-xs leading-relaxed">
        {canWriteFiles
          ? "Pick an existing workbook or a new empty one. The app sets up the sheets, then only reads your rows."
          : "This browser cannot save to your file, so changes to the structure can only be downloaded. Use Chrome or Edge for live editing."}
      </p>
    </>
  );
}

function Reconnect() {
  const { reconnect, pickFile, fileName } = useCatalog();
  return (
    <>
      <Title subtitle="For your security, the browser asks again before the app can read and update the file.">
        Welcome back
      </Title>
      <div className="bg-muted/40 mt-8 flex items-center gap-3 rounded-2xl border p-4">
        <span className="grid size-11 place-items-center rounded-xl bg-emerald-600 text-white">
          <FileSpreadsheetIcon className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="truncate font-medium">{fileName}</div>
          <div className="text-muted-foreground text-sm">Last opened file</div>
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-2.5">
        <Button size="lg" className="h-14 rounded-full text-base" onClick={() => void reconnect()}>
          Reopen {fileName} <ArrowRightIcon data-icon="inline-end" />
        </Button>
        <Button variant="ghost" size="lg" className="rounded-full" onClick={() => void pickFile()}>
          Choose another file
        </Button>
      </div>
    </>
  );
}

function Setup() {
  const { report, runSetup, fileName, pickFile } = useCatalog();
  const [running, setRunning] = useState<"empty" | "sample" | null>(null);
  if (!report) return null;

  const run = async (sampleData: boolean) => {
    setRunning(sampleData ? "sample" : "empty");
    try {
      await runSetup({ sampleData });
    } finally {
      setRunning(null);
    }
  };

  if (report.isEmpty) {
    return (
      <>
        <Title subtitle={`${fileName} is empty. Create the 11 catalog sheets to get started.`}>
          Set up your catalog
        </Title>
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <Choice
            icon={<Table2Icon className="size-5" />}
            title="Empty tables"
            text="Headers, colors and dropdowns, ready for your own data."
            busy={running === "empty"}
            disabled={running !== null}
            onClick={() => void run(false)}
          />
          <Choice
            icon={<SparklesIcon className="size-5" />}
            title="Sample data"
            text="A small sales and finance catalog to see how it all fits."
            busy={running === "sample"}
            disabled={running !== null}
            onClick={() => void run(true)}
            highlight
          />
        </div>
      </>
    );
  }

  return (
    <>
      <Title subtitle={`${fileName} is missing a few things. They will be added; nothing is removed or changed.`}>
        Complete your workbook
      </Title>
      <ul className="mt-6 flex max-h-64 scrollbar-thin flex-col gap-2 overflow-y-auto">
        {report.missingSheets.map((sheet) => (
          <li key={sheet} className="bg-muted/60 flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm">
            <span className="rounded-md bg-emerald-600/10 px-1.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              New sheet
            </span>
            <code className="font-mono">{sheet}</code>
          </li>
        ))}
        {report.missingColumns.map(({ table, columns }) => (
          <li key={table} className="bg-muted/60 flex flex-wrap items-center gap-2 rounded-xl px-4 py-2.5 text-sm">
            <span className="rounded-md bg-sky-600/10 px-1.5 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-400">
              New columns
            </span>
            <code className="font-mono">{table}</code>
            <span className="text-muted-foreground">{columns.join(", ")}</span>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-col gap-2.5">
        <Button
          size="lg"
          className="h-14 rounded-full text-base"
          disabled={running !== null}
          onClick={() => void run(false)}
        >
          {running ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />} Add what is missing
        </Button>
        <Button variant="ghost" size="lg" className="rounded-full" onClick={() => void pickFile()}>
          Choose another file
        </Button>
      </div>
    </>
  );
}

function Choice(props: {
  icon: ReactNode;
  title: string;
  text: string;
  onClick: () => void;
  busy: boolean;
  disabled: boolean;
  highlight?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      className={cn(
        "group flex flex-col items-start gap-3 rounded-3xl border p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-lg disabled:pointer-events-none disabled:opacity-60",
        props.highlight ? "bg-foreground text-background" : "bg-card",
      )}
    >
      <span
        className={cn("grid size-10 place-items-center rounded-xl", props.highlight ? "bg-background/15" : "bg-muted")}
      >
        {props.busy ? <Loader2Icon className="size-5 animate-spin" /> : props.icon}
      </span>
      <span className="font-semibold">{props.title}</span>
      <span className={cn("text-sm", props.highlight ? "text-background/70" : "text-muted-foreground")}>
        {props.text}
      </span>
    </button>
  );
}

function ErrorState() {
  const { error, pickFile, reload } = useCatalog();
  return (
    <>
      <Title subtitle={error}>This file could not be opened</Title>
      <div className="bg-destructive/10 text-destructive mt-6 flex items-center gap-3 rounded-2xl p-4 text-sm">
        <CircleAlertIcon className="size-5 shrink-0" />
        Make sure it is an .xlsx workbook and that it is not open and locked by another program.
      </div>
      <div className="mt-6 flex flex-col gap-2.5">
        <Button size="lg" className="h-14 rounded-full text-base" onClick={() => void reload()}>
          <RefreshCwIcon /> Try again
        </Button>
        <Button variant="ghost" size="lg" className="rounded-full" onClick={() => void pickFile()}>
          Choose another file
        </Button>
      </div>
    </>
  );
}
