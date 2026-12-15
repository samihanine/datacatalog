import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl bg-neutral-900 text-white shadow-sm ring-1 ring-black/5 dark:bg-white dark:text-neutral-900",
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="size-6" aria-hidden="true">
        <path
          d="M16 6v20M7.3 11l17.4 10M7.3 21l17.4-10"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    </div>
  );
}
