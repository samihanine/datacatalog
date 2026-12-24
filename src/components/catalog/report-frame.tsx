import { DECOR_TYPES } from "@shared/guide";
import { EmbedPlace, usePowerBi } from "./power-bi-embed";

/** What was clicked in the report: a page, or a visual of a page. */
export interface Clicked {
  page?: { id: string; name: string };
  visual?: { id: string; name: string };
}

const WHOLE = JSON.stringify({
  type: "report",
  settings: { panes: { filters: { visible: true, expanded: false }, pageNavigation: { visible: true } } },
});

/** A Power BI report, as in Power BI, saying what is clicked in it. */
export function ReportFrame(props: {
  url: string;
  onClicked: (clicked: Clicked) => void;
  onReport: (report: EmbeddedReport) => void;
}) {
  const embed = usePowerBi(props.url, WHOLE, (report) => {
    const tell = ({ detail }: EmbedEvent) => {
      const page = detail?.newPage ?? detail?.page;
      // A shape or a button has nothing to say: the panel goes back to the page.
      const visual = detail?.visual && !DECOR_TYPES.has(detail.visual.type ?? "") ? detail.visual : undefined;
      if (!page) return;
      props.onClicked({
        page: { id: page.name, name: page.displayName ?? page.name },
        visual: visual && { id: visual.name, name: visual.title || "This visual" },
      });
    };
    props.onReport(report);
    void report.getPages().then(
      (pages) => {
        const page = pages.find((p) => p.isActive);
        if (page) tell({ detail: { page } });
      },
      () => undefined,
    );
    report.on("pageChanged", tell);
    // A click anywhere on a visual, then a click on its data: some visuals only say the second.
    report.on("visualClicked", tell);
    report.on("dataSelected", tell);
  });
  return <EmbedPlace {...embed} waiting="Opening the report…" className="size-full" />;
}
