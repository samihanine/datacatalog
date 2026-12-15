import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <div className={cn("bg-foreground text-background grid size-7 shrink-0 place-items-center rounded-lg", className)}>
      <svg viewBox="0 0 32 32" className="size-4" aria-hidden="true">
        <path
          d="M16 6v20M7.3 11l17.4 10M7.3 21l17.4-10"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    </div>
  );
}
