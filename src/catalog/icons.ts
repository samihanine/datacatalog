import {
  BookOpenTextIcon,
  Columns3Icon,
  DatabaseIcon,
  FileTextIcon,
  FolderTreeIcon,
  GlobeIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  PanelsTopLeftIcon,
  Table2Icon,
  TagIcon,
} from "lucide-react";
import type { ScopeId, TableName } from "./schema";

export const SCOPE_ICONS: Record<ScopeId, LucideIcon> = {
  glossary: BookOpenTextIcon,
  usage: LayoutDashboardIcon,
  dictionary: DatabaseIcon,
};

export const TABLE_ICONS: Partial<Record<TableName, LucideIcon>> = {
  domain: GlobeIcon,
  category: FolderTreeIcon,
  term: TagIcon,
  report: LayoutDashboardIcon,
  page: FileTextIcon,
  section: PanelsTopLeftIcon,
  dataset: DatabaseIcon,
  table: Table2Icon,
  field: Columns3Icon,
};
