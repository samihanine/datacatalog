import type { FieldUse } from "./fields";
import type { PageStructure } from "./guide";
import type { DatasetLink, PowerBiLink } from "./links";

/** What Power BI says of a report or of a semantic model, before it becomes rows of the Excel file. */
export interface FoundReport {
  kind: "report";
  name: string;
  link: PowerBiLink;
  pages: PageStructure[];
  filters?: FieldUse[];
  /** The semantic model it reads, when Power BI says it. */
  dataset?: string;
}
export interface FoundColumn {
  name: string;
  hidden: boolean;
}
export interface FoundTable extends FoundColumn {
  columns: FoundColumn[];
}
export interface FoundMeasure extends FoundColumn {
  /** "Sales / Growth" */
  folder: string;
  /** Empty when the account may query the model but not change it. */
  formula: string;
}
export interface FoundDataset {
  kind: "dataset";
  name: string;
  link: DatasetLink;
  tables: FoundTable[];
  measures: FoundMeasure[];
}
export type Found = FoundReport | FoundDataset;
