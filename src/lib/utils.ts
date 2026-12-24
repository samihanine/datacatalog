import { type ClassValue, clsx } from "clsx";
import { useEffect, useState } from "react";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function useDebounce<T>(value: T, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const formatNumber = (n: number) => n.toLocaleString("en-US");

export const baseName = (fileName: string) => fileName.replace(/\.[^.]+$/, "");

/** A short text without its bold and italic marks, where it is listed on one line. */
export const plainText = (text: string) =>
  text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/(^|\s)[_*](\S(?:.*?\S)?)[_*](?=$|[\s.,;:!?)])/g, "$1$2");
