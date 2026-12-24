export interface Step {
  done: number;
  total: number;
  label: string;
}

/** Where the pictures are. */
export function ProgressBar({ step }: { step: Step }) {
  return (
    <div>
      <div className="bg-muted h-1.5 overflow-hidden rounded-full">
        <div
          className="bg-foreground h-full transition-[width]"
          style={{ width: `${(100 * step.done) / Math.max(1, step.total)}%` }}
        />
      </div>
      <p className="text-muted-foreground mt-2">
        {Math.min(step.done + 1, step.total)} of {step.total}: {step.label}
      </p>
    </div>
  );
}

/** What to look at after the pictures were taken. */
export function Warnings({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <ul className="mt-2 flex flex-col gap-1.5">
      {warnings.map((warning, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list, where a text can come twice
        <li key={i} className="bg-muted/60 rounded-md px-3 py-2">
          {warning}
        </li>
      ))}
    </ul>
  );
}
