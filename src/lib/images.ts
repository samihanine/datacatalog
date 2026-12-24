const MAX_SIZE = 1600;

/** Asks for a picture. Undefined when the dialog is closed without one. */
export const pickImage = () =>
  new Promise<File | undefined>((resolve) => {
    const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
    input.onchange = () => resolve(input.files?.[0]);
    input.oncancel = () => resolve(undefined);
    input.click();
  });

/** "Filtres (2).JPG" → "filtres-2" */
const slug = (name: string) =>
  name
    .replace(/\.[^.]+$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "picture";

/** Any picture as a PNG, made smaller when it is very large: the Excel file holds it. `taken`: names not to reuse. */
export async function readImage(file: File, taken: (name: string) => boolean = () => false) {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This file is not a picture the browser can read.");
  });
  const k = Math.min(1, MAX_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const base64 = canvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
  const base = slug(file.name);
  let name = `${base}.png`;
  for (let n = 2; taken(name); n++) name = `${base}-${n}.png`;
  return { name, base64 };
}
