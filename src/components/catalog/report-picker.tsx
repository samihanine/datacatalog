import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, SearchIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputClass } from "./editor/inputs";

/** The report shown, and the field to find another one: typing filters their names. */
export function ReportPicker(props: { names: string[]; value: string; onPick: (name: string) => void }) {
  return (
    <Combobox.Root
      items={props.names}
      value={props.value}
      onValueChange={(name) => name && props.onPick(name)}
      autoHighlight
    >
      <div className="relative">
        <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Combobox.Input
          aria-label="Report"
          placeholder="Search a report…"
          onFocus={(event) => event.currentTarget.select()}
          className={cn(inputClass, "pl-9")}
        />
      </div>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} className="z-50 outline-none">
          <Combobox.Popup className="bg-popover text-popover-foreground max-h-[min(24rem,var(--available-height))] w-[var(--anchor-width)] scrollbar-thin overflow-y-auto rounded-lg border p-1 shadow-md">
            <Combobox.Empty className="text-muted-foreground text-sm not-empty:px-3 not-empty:py-4">
              No report has this name.
            </Combobox.Empty>
            <Combobox.List>
              {(name: string) => (
                <Combobox.Item
                  key={name}
                  value={name}
                  className="data-highlighted:bg-muted flex cursor-default items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none"
                >
                  <span className="min-w-0 flex-1">{name}</span>
                  <Combobox.ItemIndicator>
                    <CheckIcon className="size-4" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
