/**
 * The guide as one HTML file: styles, script and pictures inside, nothing loaded from elsewhere. It opens from a mail
 * or a shared folder, without a server and without a Power BI licence.
 */
import {
  comparisonsOf,
  type Guide,
  type GuideCollection,
  type GuideTerm,
  LATER,
  linkCards,
  picturesOf,
  splitBlocks,
  TYPE_COLORS,
  withoutComments,
  withoutPictures,
  zonesOf,
} from "@shared/guide";
import { parseLink } from "@shared/links";
import { Marked } from "marked";
import { type BuiltSection, filterPictures, localPicture } from "./pptx";
import { cutOut } from "./sections";

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
const safeUrl = (url: string | undefined) => (url && /^(https?:|mailto:)/i.test(url) ? escapeHtml(url) : undefined);

/** Markdown as HTML. Raw HTML typed in the workbook is shown as text, and only web and mail links are kept. */
const markdown = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    // A title typed in a text is never larger than the title of the block it is in.
    heading({ tokens }) {
      return `<h4>${this.parser.parseInline(tokens)}</h4>`;
    },
    link({ href, tokens }) {
      const inner = this.parser.parseInline(tokens);
      const url = safeUrl(href);
      return url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${inner}</a>` : inner;
    },
    image: ({ href, text }) => {
      const picture = pictures.get(href.replace(/^\/?images\//, ""));
      return picture ? `<img src="${picture}" alt="${escapeHtml(text)}">` : escapeHtml(text);
    },
  },
});
/** The local pictures of the texts, read before the page is written. */
const pictures = new Map<string, string>();
const md = (text: string) => markdown.parse(withoutComments(text), { async: false });

const slug = (...parts: (string | number)[]) =>
  parts
    .join("-")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, "-");

const asset = async (name: string, type: string) =>
  `data:${type};base64,${Buffer.from(await Bun.file(new URL(`../assets/template/${name}`, import.meta.url)).arrayBuffer()).toString("base64")}`;

const powerBi = (url: string | undefined, label: string) => {
  const safe = safeUrl(url);
  return safe
    ? `<a class="open" href="${safe}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} ↗</a>`
    : "";
};

const card = (id: string, title: string, body: string) =>
  body ? `<section class="block" id="${id}"><h2>${escapeHtml(title)}</h2>${body}</section>` : "";

/** "### Title" blocks side by side, or a plain text when it has none. */
function cards(text: string) {
  const { heading, blocks } = splitBlocks(text);
  const head = heading ? `<h3>${escapeHtml(heading)}</h3>` : "";
  if (!blocks.some((block) => block.title))
    return text.trim() ? `${head}${blocks.map((b) => md(b.body)).join("")}` : "";
  const items = blocks.map(
    (b) => `<div class="card">${b.title ? `<h3>${escapeHtml(b.title)}</h3>` : ""}${md(b.body)}</div>`,
  );
  return `${head}<div class="cards">${items.join("")}</div>`;
}

/** The links to the reports of the collection, then its other ones. */
const linksHtml = (collection: GuideCollection) => {
  const items = linkCards(collection).map(
    ({ title, body, url }) =>
      `<div class="card"><h3>${escapeHtml(title)}</h3>${md(body)}${powerBi(url, parseLink(url) ? "Open the report" : "Open")}</div>`,
  );
  return items.length ? `<div class="cards">${items.join("")}</div>` : "";
};

/** What growth is compared with: the table, each answer in the color of its state, then the remarks. */
const comparisonsHtml = (text: string) => {
  const { table, notes } = comparisonsOf(text);
  const drawn = md(table)
    .replace(/<td([^>]*)>(?=\s*[✔✓])/g, '<td$1 class="now">')
    .replace(new RegExp(`<td([^>]*)>(?=\\s*${LATER.source.slice(1)})`, "gi"), '<td$1 class="later">');
  return table || notes ? `<div class="wide">${drawn}</div>${cards(notes)}` : "";
};

const pngUrl = (png: Uint8Array) => `data:image/png;base64,${Buffer.from(png).toString("base64")}`;

/** The pictures of the filters pane with their frames, then what each number says. */
async function filterPane(guide: Guide) {
  const text = withoutPictures(guide.report.filterPane);
  if (!text) return "";
  const { pictures: shown } = await filterPictures(guide);
  if (!shown.length) return cards(text);
  const { heading, blocks } = splitBlocks(text);
  const items = blocks.map((block, i) => ({ block, n: `filter-${i + 1}`, i, zones: zonesOf(block.body) }));
  const colorOf = ({ zones }: (typeof items)[number]) => TYPE_COLORS[zones[0]?.type ?? "default"];
  const images = shown.map(({ data }, p) => {
    const frames = items.flatMap((item) =>
      item.zones
        .filter((zone) => zone.picture === p + 1)
        .map((zone) => {
          const place = [zone.x, zone.y, zone.w, zone.h].map((n) => `${(n * 100).toFixed(2)}%`);
          return `<a class="frame" data-n="${item.n}" href="#${item.n}" title="${escapeHtml(item.block.title)}" style="left:${place[0]};top:${place[1]};width:${place[2]};height:${place[3]};--c:${colorOf(item)}"><b>${item.i + 1}</b></a>`;
        }),
    );
    return `<div class="view"><img src="${pngUrl(data)}" alt="Filters pane">${frames.join("")}</div>`;
  });
  const legend = items.map(
    (item) =>
      `<li id="${item.n}" data-n="${item.n}" style="--c:${colorOf(item)}"><b class="dot">${item.i + 1}</b><div><h4>${escapeHtml(item.block.title)}</h4>${md(item.block.body)}</div></li>`,
  );
  return `${heading ? `<h3>${escapeHtml(heading)}</h3>` : ""}<div class="split"><ol class="legend">${legend.join("")}</ol><div class="panes">${images.join("")}</div></div>`;
}

const termHtml = (term: GuideTerm) =>
  `<div class="card" id="${slug("term", term.name)}"><h3>${escapeHtml(term.name)} <small>${escapeHtml(term.kind)}</small></h3>${md(term.description)}${md(term.rules)}</div>`;

async function sectionHtml({ page, section, view }: BuiltSection, p: number, s: number) {
  const id = slug("s", p, s, section.name);
  let picture = "";
  if (view) {
    const [image] = await cutOut(view.shot, [view.zone], "image/webp");
    const frames = view.frames.map((frame) => {
      const place = [frame.x, frame.y, frame.w, frame.h].map((n) => `${(n * 100).toFixed(3)}%`);
      return `<a class="frame" data-n="${id}-${frame.number}" href="#${id}-${frame.number}" title="${escapeHtml(frame.name)}" style="left:${place[0]};top:${place[1]};width:${place[2]};height:${place[3]};--c:${TYPE_COLORS[frame.type]}"><b>${frame.number}</b></a>`;
    });
    if (image)
      picture = `<div class="view" style="max-width:${Math.round(view.zone.w * 1.25)}px"><img loading="lazy" src="data:image/webp;base64,${image.data.toString("base64")}" alt="${escapeHtml(`${page.name} – ${section.name}`)}">${frames.join("")}</div>`;
  }
  const items = section.visuals.map((visual, i) => {
    const frame = view?.frames.find((f) => f.number === i + 1);
    return `<li id="${id}-${i + 1}" data-n="${id}-${i + 1}" style="--c:${TYPE_COLORS[visual.type]}"><b class="dot">${i + 1}</b><div><h4>${escapeHtml(visual.name)}</h4>${md(visual.text)}${powerBi(frame?.url, "Open in Power BI")}</div></li>`;
  });
  const terms = section.terms.map((name) => `<a class="chip" href="#${slug("term", name)}">${escapeHtml(name)}</a>`);
  return `<section class="section" id="${id}"><h3>${escapeHtml(section.name)} ${powerBi(view?.url, "Open in Power BI")}</h3>
${md(section.description)}<div class="split"><ol class="legend">${items.join("")}</ol>${picture}</div>${md(section.rules)}${terms.length ? `<p class="chips">Related: ${terms.join(" ")}</p>` : ""}</section>`;
}

export async function guideHtml(guide: Guide, sections: BuiltSection[]): Promise<string> {
  const { report, collection } = guide;
  pictures.clear();
  const texts = [report, ...(collection ? [collection] : []), ...guide.pages].flatMap((part) => Object.values(part));
  for (const text of texts) {
    if (typeof text !== "string") continue;
    for (const name of picturesOf(text)) {
      const file = await localPicture(guide, name);
      if (file) pictures.set(name, pngUrl(file));
    }
  }
  const [logo, cover] = await Promise.all([asset("logo.png", "image/png"), asset("cover.jpg", "image/jpeg")]);

  const overview = [
    card("rules", "Key points", cards(report.rules)),
    card("kpis", "KPIs", cards(report.kpis)),
    card("filters", "Filters", await filterPane(guide)),
  ];
  const shared = collection
    ? [
        card("collection", collection.name, `${md(collection.description)}${cards(collection.rules)}`),
        card("contacts", "Contacts", cards(collection.contacts)),
        card("access", "Get access", cards(collection.access)),
        card("support", "Support", cards(collection.support)),
        card("reports", "Reports", linksHtml(collection)),
        card("faq", "FAQ", cards(collection.faq)),
        card("versions", "Versions", md(collection.versions)),
        card("comparisons", "Comparison rules", comparisonsHtml(collection.comparisons)),
      ]
    : [];
  const pages = await Promise.all(
    guide.pages.map(async (page, p) => {
      const mine = sections.filter((section) => section.page === page);
      const body = await Promise.all(mine.map((section, s) => sectionHtml(section, p, s)));
      return `<article class="page" id="${slug("p", p, page.name)}"><header><small>Page ${p + 1}</small><h2>${escapeHtml(page.name)} ${powerBi(page.url, "Open in Power BI")}</h2></header>${md(page.description)}${md(page.rules)}${body.join("")}</article>`;
    }),
  );
  const nav = guide.pages.map((page, p) => {
    const mine = sections.filter((section) => section.page === page);
    const inner = mine.map(
      (b, s) => `<li><a href="#${slug("s", p, s, b.section.name)}">${escapeHtml(b.section.name)}</a></li>`,
    );
    return `<li><a href="#${slug("p", p, page.name)}">${escapeHtml(page.name)}</a><ul>${inner.join("")}</ul></li>`;
  });
  const links = [
    ...overview,
    ...shared,
    guide.terms.length ? '<section class="block" id="terms"><h2>Glossary</h2>' : "",
  ]
    .map((html) => /id="([^"]+)"><h2>([^<]+)</.exec(html))
    .map((found) => (found ? `<li><a href="#${found[1]}">${found[2]}</a></li>` : ""));
  const split = overview.filter(Boolean).length;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(report.name)} – User Guide</title><style>${CSS}</style></head><body>
<nav><img class="logo" src="${logo}" alt=""><input id="q" type="search" placeholder="Search the guide…" aria-label="Search the guide"><p id="none" hidden>Nothing matches.</p>
<ul>${links.filter(Boolean).slice(0, split).join("")}</ul><h6>Pages</h6><ul>${nav.join("")}</ul><h6>More</h6><ul>${links.filter(Boolean).slice(split).join("")}</ul></nav>
<main><header class="cover"><img src="${cover}" alt=""><div><h1>${escapeHtml(report.name)}</h1><p>${escapeHtml(collection ? `User Guide – ${collection.name}` : "User Guide")}</p><small>${escapeHtml(guide.date)}</small>${md(report.description)}${powerBi(report.url, "Open the report")}</div></header>
${overview.join("")}${pages.join("")}${shared.join("")}
${guide.terms.length ? card("terms", "Glossary", `<div class="cards">${guide.terms.map(termHtml).join("")}</div>`) : ""}</main>
<script>${SCRIPT}</script></body></html>`;
}

const CSS = `
:root{--gold:#a57c37;--beige:#f6f0e4;--line:#e6dfd2}*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:16px}
body{margin:0;display:grid;grid-template-columns:270px minmax(0,1fr);font:15px/1.55 "Futura Bk BT","Futura PT",Futura,"Century Gothic","Segoe UI",sans-serif;color:#1c1c1c;background:#fff}
nav{position:sticky;top:0;height:100vh;overflow:auto;padding:24px 18px;border-right:1px solid var(--line);font-size:14px}.logo{width:92px;display:block;margin:0 0 20px}
nav input{width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:6px;font:inherit;margin-bottom:14px}nav h6{margin:18px 0 4px;font-size:12px;color:var(--gold)}
nav ul{list-style:none;margin:0;padding:0}nav ul ul{padding-left:12px;border-left:1px solid var(--line);margin:2px 0 6px 4px}nav a{display:block;padding:3px 6px;color:inherit;text-decoration:none;border-radius:4px}nav a:hover,nav a.on{background:var(--beige)}
main{padding:0 40px 80px;max-width:1500px}.cover{display:grid;grid-template-columns:220px 1fr;gap:32px;align-items:center;padding:32px 0;border-bottom:2px solid var(--gold)}.cover img{width:220px;height:240px;object-fit:cover}
h1{font-size:34px;font-weight:400;margin:0;line-height:1.2}.cover p{margin:6px 0}.cover small,.page>header small,.card small{color:var(--gold)}h2{font-size:24px;font-weight:600;margin:0 0 12px}h3{font-size:17px;margin:0 0 8px}h4{font-size:15px;margin:0 0 2px}
.block{padding:32px 0 0}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px}.card{background:var(--beige);padding:14px 16px;border-radius:4px}.card>:last-child,li>div>:last-child{margin-bottom:0}
.page{margin-top:44px;border-top:1px solid var(--gold);padding-top:20px}.page>header h2{margin-top:2px}.section{padding:22px 0;border-bottom:1px solid var(--line)}
.split{display:grid;grid-template-columns:minmax(250px,340px) minmax(0,1fr);gap:24px;align-items:start}.legend{list-style:none;margin:0;padding:0;border:1px solid #d0d0d0}.legend li{display:grid;grid-template-columns:28px 1fr;gap:10px;padding:12px;border-left:3px solid transparent;cursor:default}.legend li.on{border-left-color:var(--c);background:#faf8f4}.legend p,.legend ul{margin:4px 0}.legend ul{padding-left:18px}.legend ul li{display:list-item;padding:0;border:0}
.dot,.frame b{background:var(--c);color:#fff;border-radius:50%;width:26px;height:26px;display:grid;place-items:center;font-size:13px;font-weight:600}
.view{position:relative;margin-top:12px}.view img{display:block;width:100%;border:1px solid var(--line)}.frame{position:absolute;border:2px solid var(--c);transition:box-shadow .15s}.frame b{position:absolute;left:-13px;top:-13px;box-shadow:0 0 0 2px #fff}.frame.on,.frame:hover,.frame:focus-visible{box-shadow:0 0 0 4px color-mix(in srgb,var(--c) 30%,transparent);outline:0}
.panes{display:flex;flex-wrap:wrap;gap:22px;align-items:flex-start}.panes .view{max-width:280px}
.open{font-size:13px;font-weight:400;color:var(--gold);white-space:nowrap}a{color:var(--gold)}.chip{display:inline-block;border:1px solid var(--line);border-radius:4px;padding:2px 8px;font-size:13px;text-decoration:none}
table{border-collapse:collapse}th{background:var(--gold);color:#fff;text-align:left}th,td{padding:6px 12px;border:1px solid var(--line)}.wide{overflow:auto;margin-bottom:14px}.wide table{width:100%}.now{color:#00803b;font-weight:600}.later{color:#b45309;font-weight:600}img{max-width:100%}#contacts img{width:64px;height:64px;border-radius:50%;object-fit:cover;object-position:top}[hidden]{display:none!important}
@media(max-width:1000px){body{display:block}nav{position:static;height:auto;border:0}main{padding:0 18px 60px}.split,.cover{grid-template-columns:1fr}}
@media print{nav,.open{display:none}body{display:block}.section{break-inside:avoid}}`;

const SCRIPT = `
const all=(s)=>[...document.querySelectorAll(s)];
for(const el of all("[data-n]")){const on=(v)=>()=>all('[data-n="'+el.dataset.n+'"]').forEach(e=>e.classList.toggle("on",v));
el.addEventListener("mouseenter",on(true));el.addEventListener("mouseleave",on(false));el.addEventListener("focus",on(true));el.addEventListener("blur",on(false))}
const plain=(t)=>t.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"");
const parts=all(".block .card,.section,.block").map(el=>({el,text:plain(el.textContent)}));
document.getElementById("q").addEventListener("input",(e)=>{const words=plain(e.target.value).split(/\\s+/).filter(Boolean);let found=!words.length;
for(const {el,text} of parts){const ok=words.every(w=>text.includes(w));el.hidden=!ok;found=found||ok}
for(const p of all(".page"))p.hidden=words.length>0&&!p.querySelector(".section:not([hidden])");
for(const li of all("nav li")){const t=document.getElementById(li.firstElementChild.hash.slice(1));li.hidden=!!t&&t.hidden}
document.getElementById("none").hidden=found});
const links=new Map(all("nav a").map(a=>[a.hash.slice(1),a]));
const seen=new IntersectionObserver(list=>{for(const i of list)if(i.isIntersecting){all("nav a.on").forEach(a=>a.classList.remove("on"));links.get(i.target.id)?.classList.add("on")}},{rootMargin:"0px 0px -75% 0px"});
for(const id of links.keys()){const el=document.getElementById(id);if(el)seen.observe(el)}`;
