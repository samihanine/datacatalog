import { openUrl, parseLink } from "@shared/links";
import type { ComponentProps } from "react";
import { useServer } from "@/lib/server";
import { viewer } from "@/lib/viewer";

/** A link that opens in a new tab. A report of an app goes through the server, which knows its address in the portal. */
export function OpenLink({ url, ...props }: { url: string } & Omit<ComponentProps<"a">, "href">) {
  const { signedIn } = useServer();
  const link = parseLink(url);
  // The links of an exported file were made to be opened.
  const href = viewer
    ? url
    : link?.app && signedIn
      ? `/api/open?url=${encodeURIComponent(url)}`
      : link
        ? openUrl(url)
        : url;
  return <a {...props} href={href} target="_blank" rel="noopener noreferrer" />;
}
