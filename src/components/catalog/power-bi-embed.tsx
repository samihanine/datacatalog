import { parseFilters, powerBiFilters } from "@shared/filters";
import { parseLink } from "@shared/links";
import { Loader2Icon } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { loadPowerBi, reportEmbed } from "@/lib/server";
import { cn } from "@/lib/utils";

/** The sign-in given to a report lasts about an hour. */
const TOKEN_EVERY = 30 * 60_000;
const NO_PANES = { filters: { visible: false }, pageNavigation: { visible: false } };

const failure = (error: unknown) => (error instanceof Error ? error.message : "Power BI could not show it.");

/**
 * Shows something of a report in the element `place`, live, with the sign-in of the user. `config` is what to show, as
 * JSON (nothing: not yet); `onReport` is given the report when it is there.
 */
export function usePowerBi(url: string, config: string | undefined, onReport?: (report: EmbeddedReport) => void) {
  const place = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "shown" | { error: string }>("loading");
  const told = useRef(onReport);
  told.current = onReport;

  useEffect(() => {
    const element = place.current;
    if (!element || !config) return;
    let current = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    setState("loading");

    const show = async () => {
      const [{ id, embedUrl, token }] = await Promise.all([reportEmbed(url), loadPowerBi()]);
      if (!current) return;
      const report = window.powerbi.embed(element, {
        id,
        embedUrl,
        accessToken: token,
        tokenType: 0, // Aad: the user's own token
        permissions: 0,
        viewMode: 0,
        ...(JSON.parse(config) as object),
      });
      report.on("loaded", () => {
        if (!current) return;
        setState("shown");
        told.current?.(report);
      });
      report.on("error", ({ detail }) => {
        // A visual that cannot draw says so in its place; this only speaks of what did not load.
        if (current)
          setState((now) =>
            now === "loading"
              ? { error: detail?.detailedMessage ?? detail?.message ?? "Power BI could not show it." }
              : now,
          );
      });
      const renew = async () => {
        const fresh = await reportEmbed(url);
        if (current) await report.setAccessToken(fresh.token);
      };
      timer = setInterval(() => void renew().catch(() => undefined), TOKEN_EVERY);
    };
    show().catch((error: unknown) => current && setState({ error: failure(error) }));
    return () => {
      current = false;
      clearInterval(timer);
      window.powerbi?.reset(element);
    };
  }, [url, config]);

  return { place, state };
}

type EmbedPlaceProps = ReturnType<typeof usePowerBi> & { waiting: string; className?: string; style?: CSSProperties };

/** The place of an embed, with what to wait for or what went wrong over it. */
export function EmbedPlace({ place, state, waiting, className, style }: EmbedPlaceProps) {
  return (
    <div className={cn("relative bg-white", className)} style={style}>
      <div ref={place} className="size-full [&_iframe]:border-0" />
      <EmbedState state={state} waiting={waiting} />
    </div>
  );
}

function EmbedState({ state, waiting }: Pick<EmbedPlaceProps, "state" | "waiting">) {
  if (state === "shown") return null;
  return (
    <div className="bg-background text-muted-foreground absolute inset-0 flex items-center justify-center gap-2 overflow-auto p-2 text-center text-sm">
      {state === "loading" ? (
        <>
          <Loader2Icon className="size-4 animate-spin" /> {waiting}
        </>
      ) : (
        state.error
      )}
    </div>
  );
}

/** The report's own `filters` column, set when the report opens: the figures are the ones of the guides. */
const filtersOf = (text: string) => {
  const { filters } = parseFilters(text);
  // 3: replaces the filter on the same column, keeps the report's other ones.
  return filters.length ? { filters: { allPages: { operation: 3, filters: powerBiFilters(filters) } } } : {};
};

/** Room for the list of a slicer to open, and the most a preview takes of the height (px on screen). */
const [SLICER_ROOM, HIGHEST] = [260, 640];

/**
 * One visual, alone and live. `size`: its size on its page, when it is known: the visual is drawn at that size, then
 * scaled down to the width there is, so it keeps the look it has in the report (nothing cut, the texts in proportion).
 */
export function VisualEmbed(props: {
  url: string;
  size?: { width: number; height: number };
  slicer?: boolean;
  filters?: string;
}) {
  const { url, size, slicer, filters = "" } = props;
  const link = parseLink(url);
  const outer = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  // Without its size, the visual takes the width it is given first.
  const [first, setFirst] = useState(0);
  useEffect(() => {
    const element = outer.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const width = element.clientWidth;
      // A folded panel has no width: the visual keeps what it had.
      if (!width) return;
      setRoom(width);
      setFirst((now) => now || width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const width = Math.round(size?.width || first);
  const height = Math.round(size ? Math.max(size.height, slicer ? SLICER_ROOM : 0) : 400);
  const scale = size && width ? Math.min(1, room / width, HIGHEST / height) : 1;
  const config = room
    ? JSON.stringify({
        type: "visual",
        pageName: link?.page,
        visualName: link?.visual,
        width,
        height,
        settings: { panes: NO_PANES, background: 1 },
        ...filtersOf(filters),
      })
    : undefined;
  const embed = usePowerBi(url, config);
  return (
    <div ref={outer} className="relative overflow-hidden" style={{ height: height * scale }}>
      <EmbedPlace
        place={embed.place}
        // What is waited for is said over the visual, not scaled with it.
        state="shown"
        waiting=""
        className="absolute top-0 origin-top-left"
        style={{
          width: size ? width : "100%",
          height,
          left: size ? Math.max(0, (room - width * scale) / 2) : 0,
          transform: scale < 1 ? `scale(${scale})` : undefined,
        }}
      />
      <EmbedState state={embed.state} waiting="Opening the visual…" />
    </div>
  );
}

/** One page, whole and live, in its own proportions. */
export function PageEmbed({ url, filters }: { url: string; filters: string }) {
  const [size, setSize] = useState({ width: 1280, height: 720 });
  const config = JSON.stringify({
    type: "report",
    pageName: parseLink(url)?.page,
    // Custom layout, the page fitted to its place.
    settings: { panes: NO_PANES, background: 1, layoutType: 1, customLayout: { displayOption: 0 } },
    ...filtersOf(filters),
  });
  const embed = usePowerBi(url, config, (report) => {
    const measure = async () => {
      const page = (await report.getPages()).find((p) => p.isActive);
      if (page?.defaultSize?.width && page.defaultSize.height) setSize(page.defaultSize);
    };
    void measure().catch(() => undefined);
    // A button of the page can lead to another one.
    report.on("pageChanged", () => void measure().catch(() => undefined));
  });
  return (
    <div style={{ aspectRatio: `${size.width} / ${size.height}` }}>
      <EmbedPlace {...embed} waiting="Opening the page…" className="size-full" />
    </div>
  );
}
