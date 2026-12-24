/** The fields a visual shows and the filters set on it, as Power BI gives them, in the words of the catalog. */

/** What a field does in a visual, a page or a report: the `role` of a relation. Several are separated by commas. */
export const FIELD_ROLES = ["value", "column", "row", "axis", "legend", "tooltip", "slicer", "filter"];

/** A column or a measure of the semantic model. A measure's table only says where it is stored. */
export interface FieldRef {
  table: string;
  name: string;
  /** Measures are found by their name alone. */
  measure: boolean;
}
export interface FieldUse extends FieldRef {
  roles: string[];
  /** The names the visual gives it, when they are not its own ("Net sales" for "Net sales amount"). */
  names?: string[];
}

/** A field as the embedding library describes it. */
export interface RawTarget {
  table?: string;
  column?: string;
  measure?: string;
  hierarchy?: string;
  hierarchyLevel?: string;
}
export interface RawFilter {
  target?: RawTarget | RawTarget[];
  operator?: string;
  values?: unknown[];
  conditions?: unknown[];
  hierarchyData?: unknown[];
  filterType?: number;
}
/** What a visual says of itself. */
export interface RawVisual {
  /** `name`: how the visual shows the field. */
  fields: { role: string; target: RawTarget; name?: string }[];
  filters: RawFilter[];
}

/** The part of a visual this file reads: `getCapabilities` and `getDataFields` come from Microsoft's authoring library. */
export interface ReadableVisual {
  getFilters(): Promise<RawFilter[]>;
  getCapabilities?(): Promise<{ dataRoles?: { name: string }[] }>;
  getDataFields?(role: string): Promise<RawTarget[]>;
  getDataFieldDisplayName?(role: string, index: number): Promise<string>;
}

/**
 * Asks a visual for its fields and its filters. It also runs in the headless page, sent there as text: it uses nothing
 * from outside itself. A custom visual that does not answer has no field.
 */
export async function readVisual(visual: ReadableVisual): Promise<RawVisual> {
  const filters = visual.getFilters().catch(() => []);
  const known = await visual.getCapabilities?.().catch(() => undefined);
  const lists = await Promise.all(
    (known?.dataRoles ?? []).map(async ({ name }) => {
      const targets = (await visual.getDataFields?.(name).catch(() => [])) ?? [];
      return Promise.all(
        targets.map(async (target, i) => ({
          role: name,
          target,
          name: await visual.getDataFieldDisplayName?.(name, i).catch(() => undefined),
        })),
      );
    }),
  );
  return { fields: lists.flat(), filters: await filters };
}

function refOf(target: RawTarget): FieldRef | undefined {
  if (!target.table) return undefined;
  const name = target.measure ?? target.column ?? target.hierarchyLevel ?? target.hierarchy;
  return name ? { table: target.table, name, measure: Boolean(target.measure) } : undefined;
}

/** Whether a filter keeps something out: Power BI lists one per field of a visual, most of them on "All". */
const isSet = (filter: RawFilter) =>
  Boolean(filter.values?.length || filter.conditions?.length || filter.hierarchyData?.length) ||
  // Relative dates, top N, relative times.
  [4, 5, 7].includes(filter.filterType ?? -1);

/** Power BI's own name of a place in a visual ("Y2", "Category") → what it means to a reader. */
function roleOf(role: string, type: string) {
  if (/slicer/i.test(type)) return "slicer";
  if (/^tooltips?$/i.test(role)) return "tooltip";
  if (/^(rows?)$/i.test(role)) return "row";
  if (/^(columns?)$/i.test(role)) return "column";
  if (/^(category|x|axis|location|breakdown)$/i.test(role)) return "axis";
  if (/^(series|legend|details?)$/i.test(role)) return "legend";
  // The values of a flat table are its columns.
  return /^(tableEx|table)$/.test(type) ? "column" : "value";
}

/** "Sum of Amount", "Somme de Amount": the name Power BI gives by itself to a column it adds up. */
const isAutomatic = (shown: string, name: string) =>
  /^(sum|average|count|min(imum)?|max(imum)?|first|last|earliest|latest|median|variance|standard deviation|somme|moyenne|nombre|premier|première|dernier|dernière|médiane)\b/i.test(
    shown,
  ) && shown.toLowerCase().endsWith(name.toLowerCase());

/** The name a visual gives a field, when someone chose it. */
function renamed(shown: string | undefined, ref: FieldRef) {
  const name = shown?.replace(/\s+/g, " ").trim();
  return name && name.toLowerCase() !== ref.name.toLowerCase() && !isAutomatic(name, ref.name) ? name : undefined;
}

function gather(uses: { ref?: FieldRef; role: string; name?: string }[]): FieldUse[] {
  const found = new Map<string, FieldUse>();
  for (const { ref, role, name: shown } of uses) {
    if (!ref) continue;
    const key = JSON.stringify([ref.measure ? "" : ref.table, ref.name]);
    const use = found.get(key) ?? { ...ref, roles: [] };
    if (!use.roles.includes(role)) use.roles.push(role);
    const name = renamed(shown, ref);
    if (name && !use.names?.includes(name)) use.names = [...(use.names ?? []), name];
    found.set(key, use);
  }
  return [...found.values()];
}

const filterUses = (filters: RawFilter[]) =>
  filters.flatMap(({ target }) => [target ?? []].flat().map((one) => ({ ref: refOf(one), role: "filter" })));

/** The fields of a visual, with what each is used for. */
export const visualUses = ({ fields, filters }: RawVisual, type: string): FieldUse[] =>
  gather([
    ...fields.map(({ role, target, name }) => ({ ref: refOf(target), role: roleOf(role, type), name })),
    ...filterUses(filters.filter(isSet)),
  ]);

/** The fields of the Filters pane of a page or of a report: all of them, a reader can use the ones left on "All". */
export const paneUses = (filters: RawFilter[]): FieldUse[] => gather(filterUses(filters));
