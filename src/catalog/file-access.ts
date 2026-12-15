import { del, get, set } from "idb-keyval";

const HANDLE_KEY = "datacatalog:file-handle";
const XLSX_TYPES: FilePickerAcceptType[] = [
  {
    description: "Excel workbook",
    accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] },
  },
];

/** Opening a file and writing back to it needs the File System Access API (Chrome, Edge). */
export const canWriteFiles = typeof window !== "undefined" && typeof window.showOpenFilePicker === "function";

export async function pickExcelFile(): Promise<FileSystemFileHandle | undefined> {
  if (!window.showOpenFilePicker) return undefined;
  try {
    const [handle] = await window.showOpenFilePicker({ id: "datacatalog", types: XLSX_TYPES, multiple: false });
    return handle;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return undefined;
    throw error;
  }
}

export async function rememberHandle(handle: FileSystemFileHandle) {
  try {
    await set(HANDLE_KEY, handle);
  } catch {
    // Private windows may refuse IndexedDB: the file is simply not remembered.
  }
}

export async function forgetHandle() {
  try {
    await del(HANDLE_KEY);
  } catch {}
}

export async function storedHandle(): Promise<FileSystemFileHandle | undefined> {
  try {
    return (await get<FileSystemFileHandle>(HANDLE_KEY)) ?? undefined;
  } catch {
    return undefined;
  }
}

export async function hasPermission(handle: FileSystemFileHandle, request = false): Promise<boolean> {
  const descriptor = { mode: "readwrite" } as const;
  if ((await handle.queryPermission?.(descriptor)) === "granted") return true;
  if (!request) return false;
  return (await handle.requestPermission?.(descriptor)) === "granted";
}

export async function writeFile(handle: FileSystemFileHandle, data: ArrayBuffer) {
  const writable = await handle.createWritable();
  await writable.write(data);
  await writable.close();
}
