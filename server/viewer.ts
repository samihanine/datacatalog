/**
 * The app itself as one HTML file to read: the interface of the catalog, the chosen reports with their pictures, no server. The
 * empty app is built once by Vite, then the data are written in it.
 */
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { type Guide, picturesOf } from "@shared/guide";
import { placeKey, VIEWER_ID, type ViewerFile, type ViewerSource } from "@shared/viewer";
import type { PageShot } from "./capture";
import { portalUrls } from "./portal";
import { type BuiltSection, localPicture } from "./pptx";
import { cutOut, sectionView } from "./sections";

const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, ".local", "viewer");

const changedAt = (path: string) =>
  stat(path).then(
    (file) => file.mtimeMs,
    () => 0,
  );

async function build() {
  const page = join(OUT, "index.html");
  const sources = ["index.html", "vite.config.ts", "package.json"];
  for (const folder of ["src", "shared"])
    for await (const file of new Bun.Glob(`${folder}/**/*`).scan(ROOT)) sources.push(file);
  const latest = Math.max(...(await Promise.all(sources.map((file) => changedAt(join(ROOT, file))))));
  if ((await changedAt(page)) < latest) {
    const vite = Bun.spawn(
      [process.execPath, "--bun", "vite", "build", "--mode", "html", "--outDir", OUT, "--emptyOutDir"],
      { cwd: ROOT, env: { ...process.env, NODE_ENV: "production" }, stdout: "ignore", stderr: "pipe" },
    );
    const said = await new Response(vite.stderr).text();
    if (await vite.exited) throw new Error(`The app could not be built for the file. ${said.slice(-500)}`);
  }
  return Bun.file(page).text();
}

let building: Promise<string> | undefined;
/** The empty app in one file, built again when its code changed. */
function emptyApp() {
  building ??= build().finally(() => {
    building = undefined;
  });
  return building;
}

/** The data in the page, before the place of the app. `<` is escaped: no text can close the element. */
export function withData(html: string, file: ViewerFile) {
  const json = JSON.stringify(file).replace(/</g, "\\u003c");
  // The last one: the code of the app is above, and could hold the same words.
  const at = html.lastIndexOf('<div id="root">');
  if (at < 0) throw new Error("The app built for the file has no place for its data.");
  return `${html.slice(0, at)}<script type="application/json" id="${VIEWER_ID}">${json}</script>\n    ${html.slice(at)}`;
}

type Pictures = Pick<ViewerFile, "pages" | "sections">;

/** The pictures of a report's pages, and where its sections are on them. */
export async function reportPictures(guide: Guide, sections: BuiltSection[]): Promise<Pictures> {
  const made: Pictures = { pages: {}, sections: {} };
  const report = guide.report.name;
  const shots = new Map<string, PageShot>();
  for (const { page, section, view } of sections) {
    if (!view) continue;
    shots.set(placeKey(report, page.name), view.shot);
    made.sections[placeKey(report, page.name, section.name)] = { zone: view.zone, frames: view.frames };
  }
  // A page without sections has its picture too.
  for (const page of guide.pages) {
    const key = placeKey(report, page.name);
    if (page.sections.length || !page.url) continue;
    const view = await sectionView({ pageUrl: page.url, filters: guide.report.filters, visuals: [] }).catch(
      () => undefined,
    );
    if (view) shots.set(key, view.shot);
  }
  for (const [key, shot] of shots) {
    const { w, h } = shot.size;
    const [whole] = await cutOut(shot, [{ x: 0, y: 0, w, h }], "image/webp");
    if (whole) made.pages[key] = { image: `data:image/webp;base64,${whole.data.toString("base64")}`, w, h };
  }
  return made;
}

/** The file, from its rows and the pictures of each of its reports. */
export async function viewerHtml(source: ViewerSource, pictures: Pictures[]) {
  const file: ViewerFile = {
    images: { ...source.images },
    pages: Object.assign({}, ...pictures.map(({ pages }) => pages)),
    sections: Object.assign({}, ...pictures.map(({ sections }) => sections)),
    data: {},
  };
  // The links the readers can open, and the pictures of the `images/` folder, which they do not have.
  const rows = Object.values(source.data).flat();
  const open = await portalUrls(rows.map((row) => row.url));
  file.data = Object.fromEntries(
    Object.entries(source.data).map(([table, list]) => [
      table,
      list.map((row) => (row.url ? { ...row, url: open(row.url) } : row)),
    ]),
  );
  for (const name of new Set(rows.flatMap((row) => Object.values(row).flatMap(picturesOf)))) {
    if (file.images[name]) continue;
    const data = await localPicture({ images: {} }, name);
    if (data) file.images[name] = `data:image/png;base64,${Buffer.from(data).toString("base64")}`;
  }
  return withData(await emptyApp(), file);
}
