import { Loader2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { loadPowerBi, reportEmbed } from "@/lib/server";

/** What was clicked in the report: a page, or a visual of a page. */
export interface Clicked {
  page?: { id: string; name: string };
  visual?: { id: string; name: string };
}

/** The sign-in given to the report lasts about an hour. */
const TOKEN_EVERY = 30 * 60_000;

/** A Power BI report, as in Power BI, saying what is clicked in it. */
export function ReportFrame({ url, onClicked }: { url: string; onClicked: (clicked: Clicked) => void }) {
  const place = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "shown" | { error: string }>("loading");
  const told = useRef(onClicked);
  told.current = onClicked;

  useEffect(() => {
    const element = place.current;
    if (!element) return;
    let current = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    setState("loading");
    const fail = (error: unknown) =>
      current && setState({ error: error instanceof Error ? error.message : "The report could not be shown." });

    const show = async () => {
      const [{ id, embedUrl, token }] = await Promise.all([reportEmbed(url), loadPowerBi()]);
      if (!current) return;
      const report = window.powerbi.embed(element, {
        type: "report",
        id,
        embedUrl,
        accessToken: token,
        tokenType: 0, // Aad: the user's own token
        permissions: 0,
        viewMode: 0,
        settings: { panes: { filters: { visible: true, expanded: false }, pageNavigation: { visible: true } } },
      });
      const tell = ({ detail }: EmbedEvent) => {
        const page = detail?.newPage ?? detail?.page;
        const visual = detail?.visual;
        if (!current || !page) return;
        told.current({
          page: { id: page.name, name: page.displayName ?? page.name },
          visual: visual && { id: visual.name, name: visual.title || "This visual" },
        });
      };
      report.on("loaded", () => {
        if (!current) return;
        setState("shown");
        void report.getPages().then((pages) => {
          const page = pages.find((p) => p.isActive);
          if (page) tell({ detail: { page } });
        }, fail);
      });
      report.on("pageChanged", tell);
      // A click anywhere on a visual, then a click on its data: some visuals only say the second.
      report.on("visualClicked", tell);
      report.on("dataSelected", tell);
      report.on("error", ({ detail }) => {
        // A visual that cannot draw says so in its place; the page only speaks of a report that did not load.
        if (current)
          setState((now) =>
            now === "loading"
              ? { error: detail?.detailedMessage ?? detail?.message ?? "The report could not be shown." }
              : now,
          );
      });
      const renew = async () => {
        const fresh = await reportEmbed(url);
        if (current) await report.setAccessToken(fresh.token);
      };
      timer = setInterval(() => void renew().catch(() => undefined), TOKEN_EVERY);
    };
    show().catch(fail);
    return () => {
      current = false;
      clearInterval(timer);
      window.powerbi?.reset(element);
    };
  }, [url]);

  return (
    <div className="relative size-full bg-white">
      <div ref={place} className="size-full [&_iframe]:border-0" />
      {state !== "shown" && (
        <div className="bg-background text-muted-foreground absolute inset-0 flex items-center justify-center gap-2 p-6 text-center text-sm">
          {state === "loading" ? (
            <>
              <Loader2Icon className="size-4 animate-spin" /> Opening the report…
            </>
          ) : (
            state.error
          )}
        </div>
      )}
    </div>
  );
}
