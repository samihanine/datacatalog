import type { Found } from "@shared/import";
import { parseDatasetLink, parseLink } from "@shared/links";
import { Link } from "@tanstack/react-router";
import { ArrowRightIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
import { useCatalog } from "@/catalog/catalog-context";
import { addEntities, addSynonyms } from "@/catalog/edit";
import type { Row } from "@/catalog/excel";
import { fieldRows, newSynonyms } from "@/catalog/field-relations";
import { existing, importRows } from "@/catalog/import";
import { linkTo } from "@/catalog/navigation";
import { TABLE_LABELS, TABLES, type TableName } from "@/catalog/schema";
import { Button } from "@/components/ui/button";
import { readPowerBi } from "@/lib/server";
import { formatNumber } from "@/lib/utils";

const FIELD =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 min-w-0 flex-1 rounded-lg border bg-transparent px-3 text-sm outline-none focus-visible:ring-2";

const counted = (table: TableName, n: number) => {
  const { singular, plural } = TABLE_LABELS[table] ?? {
    singular: "Relation to a field",
    plural: "Relations to fields",
  };
  return `${formatNumber(n)} ${(n === 1 ? singular : plural).toLowerCase()}`;
};

/** A Power BI address → the rows that describe it in the Excel file, texts left empty. */
export function ImportForm() {
  const { catalog, mutate } = useCatalog();
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [hidden, setHidden] = useState(false);
  const [found, setFound] = useState<Found>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!catalog) return null;

  const valid = Boolean(parseLink(url) ?? parseDatasetLink(url));
  const known = found && existing(catalog, found, name);
  const rows = found ? importRows(catalog, found, name, hidden) : {};
  const counts = TABLES.flatMap(({ name: table }): [TableName, Row[]][] => (rows[table] ? [[table, rows[table]]] : []));
  const synonyms = found?.kind === "report" ? newSynonyms(catalog, known, found) : [];
  const summary = [
    ...counts.map(([table, list]) => counted(table, list.length)),
    ...(synonyms.length ? [`${formatNumber(synonyms.length)} renamed field${synonyms.length > 1 ? "s" : ""}`] : []),
  ].join(", ");
  const fields = found?.kind === "report" ? fieldRows(catalog, known ?? { name, children: [] }, found) : undefined;

  const read = async () => {
    setBusy(true);
    setError(undefined);
    setFound(undefined);
    try {
      const answer = await readPowerBi(url.trim());
      setFound(answer);
      setName(answer.name);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
    setBusy(false);
  };
  const add = async () => {
    setBusy(true);
    await mutate((wb) => {
      for (const [table, list] of counts) addEntities(wb, table, list);
      addSynonyms(wb, synonyms);
    }, `Added ${summary}`);
    setBusy(false);
  };

  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid && !busy) void read();
        }}
      >
        <input
          type="url"
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setFound(undefined);
            setError(undefined);
          }}
          aria-label="Power BI address"
          placeholder="https://app.powerbi.com/groups/…"
          className={FIELD}
        />
        <Button type="submit" variant="outline" disabled={!valid || busy}>
          {busy && !found && <Loader2Icon className="animate-spin" />}
          Read
        </Button>
      </form>
      {url.trim() && !valid && (
        <p className="text-muted-foreground text-sm">Paste the address of a report or of a semantic model.</p>
      )}
      {error && <p className="text-destructive text-sm">{error}</p>}
      {found && (
        <div className="bg-muted/40 flex flex-col gap-3 rounded-lg border p-4 text-sm">
          {known ? (
            <Link
              to="/$scope"
              {...linkTo(known)}
              className="flex w-fit items-center gap-1.5 font-medium hover:underline"
            >
              {known.name} <ArrowRightIcon className="size-3.5" />
            </Link>
          ) : (
            <label className="flex items-center gap-3">
              <span className="font-medium">Name</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={`${FIELD} bg-background`}
              />
            </label>
          )}
          <label className="flex w-fit items-center gap-2.5">
            <input
              type="checkbox"
              className="accent-foreground size-4"
              checked={hidden}
              onChange={(event) => setHidden(event.target.checked)}
            />
            {found.kind === "report" ? "With the hidden pages" : "With the hidden tables, columns and measures"}
          </label>
          <p className="text-muted-foreground">
            {summary
              ? `${known ? "Already in the catalog. Missing: " : "To add: "}${summary}.`
              : "The catalog already has everything Power BI shows."}
          </p>
          {fields && !fields.dataset && (
            <p className="text-muted-foreground">
              Its semantic model is not in the catalog: the fields of the visuals are left out. Add the model, then
              paste this address again.
            </p>
          )}
          {fields && fields.missing.length > 0 && (
            <p className="text-muted-foreground">
              Not in “{fields.dataset?.name}”, left out: {fields.missing.slice(0, 5).join(", ")}
              {fields.missing.length > 5 && ` and ${formatNumber(fields.missing.length - 5)} more`}.
            </p>
          )}
          {summary && (
            <Button className="w-fit" disabled={busy || !(known || name.trim())} onClick={() => void add()}>
              {busy && <Loader2Icon className="animate-spin" />}
              Add to Excel
            </Button>
          )}
        </div>
      )}
    </>
  );
}
