/**
 * The filters applied to a report before its pictures are taken, one per line in the `filters` column:
 *   Zone[Zone Description] = Europe, Asia
 *   Calendar[Date] >= 2026-01-01
 */
export interface ReportFilter {
  table: string;
  column: string;
  operator: "=" | "<>" | ">" | ">=" | "<" | "<=" | "contains";
  values: (string | number | boolean)[];
}

const LINE = /^'?([^'[\]]+)'?\s*\[([^\]]+)\]\s*(>=|<=|<>|!=|=|>|<|contains\b)\s*(.+)$/i;

const readValue = (text: string) => {
  const value = text.trim();
  if (/^".*"$/.test(value)) return value.slice(1, -1);
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (/^(true|false)$/i.test(value)) return value.toLowerCase() === "true";
  return value;
};

/** The filters of a cell, and the lines that could not be read. */
export function parseFilters(text: string | undefined): { filters: ReportFilter[]; errors: string[] } {
  const filters: ReportFilter[] = [];
  const errors: string[] = [];
  for (const raw of (text ?? "").split(/\r?\n/)) {
    const line = raw.trim().replace(/^[-*]\s+/, "");
    if (!line) continue;
    const [, table, column, sign, rest] = LINE.exec(line) ?? [];
    if (!table || !column || !sign || !rest) {
      errors.push(line);
      continue;
    }
    const operator = (sign === "!=" ? "<>" : sign.toLowerCase()) as ReportFilter["operator"];
    // Only a list of equal values can hold several: a comma inside quotes belongs to the value.
    const many = operator === "=" || operator === "<>";
    const parts = many ? (rest.match(/\s*"[^"]*"\s*(?=,|$)|[^,]+/g) ?? []) : [rest];
    const values = parts.map(readValue).filter((value) => value !== "");
    if (values.length) filters.push({ table: table.trim(), column: column.trim(), operator, values });
    else errors.push(line);
  }
  return { filters, errors };
}

const OPERATORS = {
  ">": "GreaterThan",
  ">=": "GreaterThanOrEqual",
  "<": "LessThan",
  "<=": "LessThanOrEqual",
  contains: "Contains",
} as const;

/** The same filters as Power BI's embedding library takes them. */
export function powerBiFilters(filters: ReportFilter[]): unknown[] {
  return filters.map(({ table, column, operator, values }) =>
    operator === "=" || operator === "<>"
      ? {
          $schema: "http://powerbi.com/product/schema#basic",
          target: { table, column },
          operator: operator === "=" ? "In" : "NotIn",
          values,
          filterType: 1,
        }
      : {
          $schema: "http://powerbi.com/product/schema#advanced",
          target: { table, column },
          logicalOperator: "And",
          conditions: [{ operator: OPERATORS[operator], value: values[0] }],
          filterType: 0,
        },
  );
}
