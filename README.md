# Datacatalog

A data catalog that reads everything from one local Excel file: a business **glossary**, report **usage** and a data
**dictionary**, linked together.

React + TypeScript + Vite + Tailwind + shadcn/ui (Base UI) + TanStack Router + Bun, based on `react-sandbox`.

## 1. Run it

```bash
bun install
bun dev
```

Open http://localhost:5173 in **Chrome or Edge**. They are the only browsers that let a web page write back to a
local file (File System Access API). In Firefox or Safari the app still works, but it reads a copy of the file and
structure changes can only be downloaded.

| Command              | What it does                                               |
| -------------------- | ---------------------------------------------------------- |
| `bun dev`            | Start the dev server at http://localhost:5173 (hot reload) |
| `bun run build:html` | Build everything into **one file**: `dist-html/index.html` |
| `bun run build`      | Classic build (several files) into `dist/`                 |
| `bun run test`       | Unit tests of the Excel engine (Vitest)                    |
| `bun run check`      | Typecheck + lint + tests + build, run it before sharing    |

## 2. How it works

1. On first launch, pick an `.xlsx` file (a new empty workbook is fine). The app remembers it; next time the browser
   only asks you to confirm access.
2. If the workbook is empty, choose **empty tables** or **sample data**. If some sheets or columns are missing, the app
   adds them. Setup never deletes or edits a row.
3. Edit the data in Excel and save: the app picks up the change within two seconds (or click **Reload**).

On every read the app also keeps the workbook tidy, and writes the file only when something changed:

- each sheet holds one Excel table starting in `A1`, with a light blue header and borders on every cell;
- `domain_name`, `report_name` and `dataset_name` cells are filled with the color of their `hexa_color_code`;
- every `*_name` column that points to another sheet has a dropdown list of that sheet's names.

If the file changed on disk between the read and the write (you saved in Excel at that moment), the app does not
write and reads the file again instead.

## 3. Excel schema

| Scope      | Level 1                            | Level 2                   | Level 3                                      |
| ---------- | ---------------------------------- | ------------------------- | -------------------------------------------- |
| Glossary   | `domain` (+ hexa_color_code)       | `category` (domain_name)  | `term` (domain_name, category_name)          |
| Usage      | `report` (+ hexa_color_code, url)  | `page` (report_name, url) | `section` (report_name, page_name, position) |
| Dictionary | `dataset` (+ hexa_color_code, url) | `table` (dataset_name)    | `field` (dataset_name, table_name, formula)  |

Every entity sheet has `<sheet>_name`, `summary` (one or two short sentences, plain text) and `description`
(Markdown). `term` and `field` also have `fr_synonyms`, `en_synonyms` and `examples`.

**Every sheet ends with six more columns**: `authors` (`Last First, Last First`, empty by default), `status`
(`draft` by default, then `to be validated`, `validated`, `deprecated`; a dropdown), `comment` (free text) and `links`
(urls separated by commas), `reliability` (`high`, `medium`, `low`; `medium` by default) and `flag` (where the content
comes from: `manual` by default, or `ai_generated`). The last two are dropdowns too. They are shown and edited on the
**Details** tab of each element.

**Relations.** The `relation` sheet links two elements, even from different hierarchies: `from_type`, `from_path`,
`to_type`, `to_path` (the type is the sheet name, `term`, `section`…, and the path lists the names from level 1,
separated by `>`, for example `Sales > Revenue > ARR`). Relations connect elements, they never define a hierarchy.
They show on the **Relations** tab of both elements.

| Column                       | Format                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| `url`                        | A public link starting with `http://` or `https://`                                     |
| `position`                   | `x,y,w,h`, for example `0,200,1000,400`. Used by the section **Preview** (see Settings) |
| `fr_synonyms`, `en_synonyms` | `word1, word2, ...`                                                                     |
| `examples`                   | Separated by `;` or a line break, so one example may contain commas                     |
| `hexa_color_code`            | `#RRGGBB`                                                                               |

`description` supports Markdown: headings, **bold**, _italic_, lists, tables, links and images
(`![alt](https://public-url/image.png)`). A broken image URL shows its alt text instead.

Names only have to be unique under the same parent: two tables can both have a `Sales` field if they are not in the
same dataset. That is why a level-3 sheet repeats its level-1 name (`dataset_name` in `field`, `report_name` in
`section`, `domain_name` in `term`). Older files without those columns still work while the name is unique. Problems
such as a duplicate name, a bad url or position, or a relation to a missing element are listed behind the warning
button in the header.

## 3b. Search

The **Search** tab looks in every sheet at once and ranks matches by where the words are found:
**name › synonym › summary › description** (formula and examples count as description). Every word of the query must
match, ignoring case and accents. `⌘K` / `Ctrl+K` opens a quick search from anywhere.

## 3c. Element page

An element opens as a header (name, type, summary) followed by tabs. **Overview** is always there: the **Description**
card first, then, for a page or a section and when the preview is on in Settings, a **Preview**, then the formula and the
examples. The other tabs: **Descendants** (levels 1 and 2), **Synonyms** (terms and fields: an English card and a
French card), **Relations** (the element's direct relations) and **Details** (authors, status, reliability, flag, comment and links, one
card each). Opening a scope selects its first element.

The level sidebar (light grey) starts with a filter box that finds elements of the scope by name (parents shown in grey). Below it is a tree: all level-1 items are always listed, and only the selected one shows its children (and the selected child its own), with a left guide line and a light background on the selected leaf.

## 3d. Editor mode

The **Editor** switch (in Settings, remembered by the browser) adds buttons to every screen:

- **+ Add …** rows in the sidebar, and **Add** on the children list, open a dialog with only the required fields (the
  name, the parent already chosen from where you are, and the color for a first-level element). _Add details_ reveals
  the rest (status starts at `draft`).
- A pencil in the header of an element edits its name, parent, summary, URL and color. Each card has its own pencil:
  description (markdown with a toolbar and preview), formula, examples and synonyms (chips), position (four numbers),
  authors, status, reliability, flag, comment and links (Details tab). The **Relations** tab has _Add relation_: pick a type of element,
  search by name, tick the ones to relate.
- The trash deletes an element after showing what goes with it (children, links).
- Every dialog has a button that writes the Excel file straight away. Renaming also rewrites the path stored in its
  descendants and in the relations that point to it.
- If the file was changed in Excel in the meantime, nothing is written, the latest version is loaded and you redo the
  change. For uploads and the demo (no write access) changes stay in memory: use _Download a copy_.

The header tabs also remember where you were in each scope.

## 3e. Settings

The gear in the header opens **Settings**: the editor switch, the Excel file (reload, download a copy, open another
file, close), the theme, and the **section preview**. The preview is off by default; when on, a section shows a
**Preview** card with an iframe of the section's own size (shrunk to fit the card):
`<preview server>/iframe/powerbi?report=<id>&page=<id>&x=&y=&w=&h=`. A page uses the same url without `x,y,w,h` (the whole page, shown at 1280×720). The server defaults to `http://localhost:3300` and
can be changed. The report id comes from the report `url` (`…/reports/<report id>`) and the page id from the page `url`
(`…/reports/<report id>/<page id>`).

## 4. Repo structure

```
src/
  catalog/
    schema.ts            The 10 sheets, their columns, scopes and levels
    excel.ts             Read, create, repair and format the workbook (ExcelJS)
    model.ts             Builds the tree and the cross-scope links (term ↔ section ↔ field)
    catalog-context.tsx  Open, remember, poll and write the file
    file-access.ts       File System Access API helpers
    search.ts            Ranked search across all entities
    sample-data.ts       Sample sales and finance catalog
  routes/                Root layout and the scope page (TanStack Router, hash history)
  components/catalog/    Header, navigation columns, detail view, relations, search, start screen
  components/ui/         shadcn/ui components
```
