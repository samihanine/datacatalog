import { ImageOffIcon } from "lucide-react";
import { type ComponentProps, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/** Images come from public URLs or from the local images/ folder (served by the app): they load lazily and show their alt text if the URL is broken. */
function MarkdownImage({ src, alt }: ComponentProps<"img">) {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <span className="text-muted-foreground my-4 flex items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-sm">
        <ImageOffIcon className="size-4 shrink-0" />
        {alt || "Image could not be loaded"}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={alt ?? ""}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="my-4 h-auto max-w-full rounded-2xl border shadow-xs"
    />
  );
}

const components: Components = {
  img: MarkdownImage,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
};

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div
      className={cn(
        "prose prose-sm prose-neutral dark:prose-invert prose-headings:font-semibold prose-headings:tracking-tight prose-h1:text-2xl prose-h2:mt-8 prose-h2:text-lg prose-h3:text-sm first:prose-h1:mt-0 first:prose-h2:mt-0 prose-a:text-[var(--entity)] prose-blockquote:border-[var(--entity)] prose-code:rounded-md prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:font-medium prose-code:before:content-none prose-code:after:content-none prose-img:my-0 prose-table:text-sm max-w-none [&>:first-child]:mt-0",
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
