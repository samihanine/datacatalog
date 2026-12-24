import { withoutComments } from "@shared/guide";
import { ImageOffIcon } from "lucide-react";
import { type ComponentProps, createContext, useContext, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useCatalog } from "@/catalog/catalog-context";
import { cn } from "@/lib/utils";

/** Pictures added in the form being filled, not in the workbook yet: name → base64. */
const NONE = new Map<string, string>();
const NewImages = createContext(NONE);

/**
 * Images come from the workbook, from the local images/ folder (served by the app) or from public URLs: they load
 * lazily and show their alt text if the URL is broken.
 */
function MarkdownImage({ src: address, alt }: ComponentProps<"img">) {
  const { catalog } = useCatalog();
  const added = useContext(NewImages);
  const [failed, setFailed] = useState(false);
  const name = /^\/?images\/(.+)$/.exec(String(address ?? ""))?.[1] ?? "";
  const fresh = added.get(name);
  const src = fresh ? `data:image/png;base64,${fresh}` : (catalog?.images.get(name) ?? address);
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

export function Markdown({
  children,
  className,
  images,
}: {
  children: string;
  className?: string;
  images?: Map<string, string>;
}) {
  return (
    <div
      className={cn(
        "prose prose-sm prose-neutral dark:prose-invert prose-headings:font-semibold prose-headings:tracking-tight prose-h1:text-2xl prose-h2:mt-8 prose-h2:text-lg prose-h3:text-sm first:prose-h1:mt-0 first:prose-h2:mt-0 prose-a:text-[var(--entity)] prose-blockquote:border-[var(--entity)] prose-code:rounded-md prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:font-medium prose-code:before:content-none prose-code:after:content-none prose-img:my-0 prose-table:text-sm max-w-none [&>:first-child]:mt-0",
        className,
      )}
    >
      <NewImages value={images ?? NONE}>
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {withoutComments(children)}
        </ReactMarkdown>
      </NewImages>
    </div>
  );
}
