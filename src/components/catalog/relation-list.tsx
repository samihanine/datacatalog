import type { FieldRef } from "@shared/fields";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, ColumnsIcon, SigmaIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Entity } from "@/catalog/model";
import { linkTo } from "@/catalog/navigation";
import { plainText } from "@/lib/utils";
import { EntityIcon } from "./entity-chip";

/** What a field is used for. */
export const RoleBadge = ({ role }: { role: string }) => (
  <span className="bg-muted text-muted-foreground shrink-0 rounded px-1.5 py-0.5 text-xs whitespace-nowrap">
    {role}
  </span>
);

export interface RelatedItem {
  key: string;
  /** Absent: a field of the report the dictionary does not have. */
  entity?: Entity;
  field?: FieldRef;
  /** Where it is, in grey. */
  place?: string;
  role?: string;
}

/** Elements to go to, each with its place and its role. A long list opens on demand. */
export function RelatedList(props: {
  items: RelatedItem[];
  limit?: number;
  action?: (item: RelatedItem) => ReactNode;
}) {
  const { items, limit = 30, action } = props;
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="flex flex-col">
        {(all ? items : items.slice(0, limit)).map((item) => (
          <li key={item.key} className="group hover:bg-muted flex items-center gap-1 rounded-md pr-1">
            <Item item={item} />
            {action?.(item)}
          </li>
        ))}
      </ul>
      {items.length > limit && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="text-muted-foreground hover:text-foreground mt-1 px-2 py-1 text-xs underline underline-offset-4"
        >
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </>
  );
}

function Item({ item: { entity, field, place, role } }: { item: RelatedItem }) {
  const text = (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate">{entity?.name ?? field?.name}</span>
      {place && <span className="text-muted-foreground truncate text-xs">{place}</span>}
    </span>
  );
  const className = "flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-sm";
  if (!entity)
    return (
      <span className={className} title="Not in the dictionary">
        <span className="bg-muted text-muted-foreground grid size-6 shrink-0 place-items-center rounded-md [&_svg]:size-[55%]">
          {field?.measure ? <SigmaIcon /> : <ColumnsIcon />}
        </span>
        {text}
        {role && <RoleBadge role={role} />}
      </span>
    );
  const link = linkTo(entity);
  return (
    <Link
      to="/$scope"
      params={link.params}
      search={link.search}
      title={plainText(entity.description)}
      className={className}
    >
      <EntityIcon entity={entity} className="size-6" />
      {text}
      {role && <RoleBadge role={role} />}
      <ArrowUpRightIcon className="text-muted-foreground size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
    </Link>
  );
}
