import {
  BookOpenTextIcon,
  BoxIcon,
  Columns3Icon,
  DatabaseIcon,
  FileTextIcon,
  FolderTreeIcon,
  FrameIcon,
  GaugeIcon,
  GlobeIcon,
  LayoutDashboardIcon,
  LibraryIcon,
  ListIcon,
  type LucideIcon,
  PanelsTopLeftIcon,
  SigmaIcon,
  Table2Icon,
  TagIcon,
} from "lucide-react";
import type { ScopeId, TableName } from "./schema";

export const SCOPE_ICONS: Record<ScopeId, LucideIcon> = {
  glossary: BookOpenTextIcon,
  collections: LibraryIcon,
  usage: LayoutDashboardIcon,
  dictionary: DatabaseIcon,
};

export const TABLE_ICONS: Partial<Record<TableName, LucideIcon>> = {
  domain: GlobeIcon,
  category: FolderTreeIcon,
  term: TagIcon,
  collection: LibraryIcon,
  report: LayoutDashboardIcon,
  page: FileTextIcon,
  section: PanelsTopLeftIcon,
  visual: FrameIcon,
  dataset: DatabaseIcon,
  table: Table2Icon,
  column: Columns3Icon,
  measure: SigmaIcon,
};

/** Each type of term has its own icon and color, everywhere it is listed. */
export const TERM_ICONS: Record<string, LucideIcon> = {
  "Business Object": BoxIcon,
  KPI: GaugeIcon,
  "Ref Data": ListIcon,
};

export const iconOf = (entity: { table: TableName; termType: string }) =>
  TERM_ICONS[entity.termType] ?? TABLE_ICONS[entity.table];

/** What sets apart two kinds of elements found at the same level. */
export const KIND_COLORS: Record<string, string> = {
  "Business Object": "#2563EB",
  KPI: "#B45309",
  "Ref Data": "#0F766E",
  column: "#475569",
  measure: "#7C3AED",
};
