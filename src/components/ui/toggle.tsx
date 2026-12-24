import { Switch } from "@base-ui/react/switch";

/** A setting switched on or off, with its label and what it does. */
export function Toggle(props: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  const { label, hint, checked, onChange } = props;
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is the control
    <label className="flex cursor-pointer items-center gap-4">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="text-muted-foreground block text-sm">{hint}</span>}
      </span>
      <Switch.Root
        checked={checked}
        onCheckedChange={onChange}
        aria-label={label}
        className="data-[checked]:bg-foreground bg-input focus-visible:ring-ring/50 relative h-5 w-9 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-2"
      >
        <Switch.Thumb className="bg-background absolute top-0.5 left-0.5 size-4 rounded-full shadow-sm transition-transform data-[checked]:translate-x-4" />
      </Switch.Root>
    </label>
  );
}
