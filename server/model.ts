/**
 * What a semantic model holds: its tables, columns and measures. Read with DAX (INFO.VIEW functions), which only needs
 * the Build permission and works with a Power BI Pro licence. No data is read.
 */
import type { FoundDataset, FoundTable } from "@shared/import";
import type { DatasetLink } from "@shared/links";
import { liveSource } from "./live";

type Value = string | number | boolean | null | undefined;
type Row = Record<string, Value>;

/** Tables Power BI makes by itself for the dates of a model. */
const AUTO_DATE = /^(LocalDateTable|DateTableTemplate)_/;
const text = (value: Value) => (value === null || value === undefined ? "" : String(value));

export async function readDataset(link: DatasetLink): Promise<FoundDataset> {
  const place = `${link.group ? `/groups/${link.group}` : ""}/datasets/${link.dataset}`;
  const view = async (name: string) => {
    const answer = await liveSource.get<{ results?: { tables?: { rows?: Row[] }[] }[] }>(`${place}/executeQueries`, {
      queries: [{ query: `EVALUATE INFO.VIEW.${name}()` }],
      serializerSettings: { includeNulls: true },
    });
    // The columns come as "[Name]".
    return (answer.results?.[0]?.tables?.[0]?.rows ?? []).map(
      (row): Row =>
        Object.fromEntries(Object.entries(row).map(([key, value]) => [key.replace(/^.*\[(.*)\]$/, "$1"), value])),
    );
  };
  const info = await liveSource.get<{ name?: string }>(place).catch(() => ({ name: undefined }));
  const [tables, columns, measures] = await Promise.all([view("TABLES"), view("COLUMNS"), view("MEASURES")]).catch(
    (error: unknown) => {
      throw new Error(
        `This semantic model cannot be read: the account needs the Build permission on it. (${error instanceof Error ? error.message : error})`,
      );
    },
  );
  const byName = new Map<string, FoundTable>();
  for (const table of tables) {
    const name = text(table.Name);
    if (name && !AUTO_DATE.test(name)) byName.set(name, { name, hidden: table.IsHidden === true, columns: [] });
  }
  for (const column of columns) {
    const name = text(column.Name);
    if (name && !name.startsWith("RowNumber-"))
      byName.get(text(column.Table))?.columns.push({ name, hidden: column.IsHidden === true });
  }
  return {
    kind: "dataset",
    name: info.name ?? "",
    link,
    tables: [...byName.values()],
    measures: measures
      .filter((measure) => text(measure.Name))
      .map((measure) => ({
        name: text(measure.Name),
        hidden: measure.IsHidden === true,
        // Power BI writes "Sales\Growth", and "A;B" for a measure shown in two folders.
        folder: (text(measure.DisplayFolder).split(";")[0] ?? "").split("\\").filter(Boolean).join(" / "),
        formula: text(measure.Expression).trim(),
      })),
  };
}
