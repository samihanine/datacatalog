# Datacatalog

A data catalog that reads everything from one local Excel file: a business **glossary**, report **usage** (down to each
visual) and a data **dictionary**, linked together. From the same file it makes the **user guides** of the Power BI
reports, as PowerPoint or as a web page.

The Excel file is the only thing to edit. The guides are made from it: to change one, change the file and export again.

React + TypeScript + Vite + Tailwind + shadcn/ui (Base UI) + TanStack Router + Bun, based on `react-sandbox`.

## 1. Run it

```bash
bun install
bun run start
```

Open http://localhost:4180 in **Chrome or Edge**. They are the only browsers that let a web page write back to a
local file (File System Access API). In Firefox or Safari the app still works, but it reads a copy of the file and
structure changes can only be downloaded.

| Command                | What it does                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `bun run start`        | Build the app and serve it with its server at http://localhost:4180 (`PORT` to change it)  |
| `bun run dev`          | The same with hot reload, at http://localhost:5173                                         |
| `bun run demo`         | The app with a stand-in for Power BI: previews, check and guides of the sample, no account |
| `bun run build:html`   | Build the app into **one file**, `dist-html/index.html` (no server: links only)            |
| `bun run test`         | Unit tests (Vitest)                                                                        |
| `bun run check`        | Typecheck + lint + tests + build, run it before sharing                                    |
| `bun run check:guides` | Writes the three guides of the sample report without Power BI, and checks them             |

Behind a company proxy that inspects TLS, put its certificate at the root of the repository as `ca.crt`.

## 2. How it works

1. On first launch, pick an `.xlsx` file (a new empty workbook is fine). The app remembers it; next time the browser
   only asks you to confirm access.
2. If the workbook is empty, choose **empty tables** or **sample data**. If some sheets or columns are missing, the app
   adds them. Setup never deletes or edits a row. A workbook of the first version is converted: its `summary` columns
   become `description`, its `description` columns become `business_rules`, and a copy of the file as it was is
   downloaded first.
3. Edit the data in Excel and save: the app picks up the change within two seconds (or click **Reload**).

On every read the app also keeps the workbook tidy, and writes the file only when something changed:

- each sheet holds one Excel table starting in `A1`, with a light blue header and borders on every cell;
- `domain_name`, `report_name` and `dataset_name` cells are filled with the color of their `hexa_color_code`;
- every `*_name` column that points to another sheet has a dropdown list of that sheet's names.

If the file changed on disk between the read and the write (you saved in Excel at that moment), the app does not
write and reads the file again instead.

## 3. Excel schema

| Scope      | Level 1   | Level 2    | Level 3   | Level 4  |
| ---------- | --------- | ---------- | --------- | -------- |
| Glossary   | `domain`  | `category` | `term`    |          |
| Usage      | `report`  | `page`     | `section` | `visual` |
| Dictionary | `dataset` | `table`    | `column`  |          |
|            |           | `measure`  |           |          |

A `collection` groups the reports: the app shows it above them in Usage, and a report without one after them.
A `measure` is directly under its dataset, with a `folder_path` (`Sales / Growth`); the app shows it beside the columns, with
its own icon. The two other sheets are `relation` and `image`: 14 in all.

Every entity sheet has `<sheet>_name`, `description` (one or two short sentences) and `business_rules` (Markdown), and
the names of its parents. `term`, `column` and `measure` also have `fr_synonyms`, `en_synonyms` and
`examples`; `measure` has its `formula`.

- A **term** has a `type`: `Business Object` (a concept), `KPI` (something calculated) or `Ref Data` (an attribute with a
  finite list of values). Each has its color and icon, and the glossary filters on them.

- A **collection** holds what several reports share, written once and used by each of their guides: `contacts`,
  `access`, `support`, `resources`, `faq`, `comparison_rules`, `versions` (Markdown). A report belongs to one with `collection_name`.
  In `contacts`, a line `**Name** – role` is a person, and a picture on the line before (`![](images/name.png)`) theirs;
  someone alone under their `## Title` is set apart. `resources` are links other than the reports of the collection,
  which the guides list by themselves.
  `comparison_rules` is a table, `Family | KPI | Comment | Week to week | Date to date`: what growth is compared with. A
  cell that starts with `✔` is drawn in green, `To be added` in orange, and an empty first cell continues the family above.
- A **report** also has `kpis`, `filter_pane` (Markdown), `filters` (see below) and an optional `short_name`, which the sidebar
  shows instead of its name. It is edited in the **Details** tab.
- A **section** is one slide of the guide. A **visual** is one number and one frame on that slide. Its `url` holds one
  address: two visuals are two rows. Its `type` is the color of the frame: `important` (green), `default` (brown) or
  `danger` (red).
- An **image** is a picture in base64, cut in several rows because a cell holds 32,767 characters. The app writes them.

In the Markdown columns, one `### Title` makes one block of the guide: a card, a KPI family, a numbered point.

**Every sheet ends with six more columns**: `authors` (`Last First, Last First`, empty by default), `status`
(`draft` by default, then `to be validated`, `validated`, `deprecated`; a dropdown), `comment` (free text) and `links`
(urls separated by commas), `reliability` (`high`, `medium`, `low`; `medium` by default) and `flag` (where the content
comes from: `manual` by default, or `ai_generated`). The last two are dropdowns too. They are shown and edited on the
**Details** tab of each element.

A `report`, a `page` and a `visual` have one more, the last: `report_id`, `page_id`, `visual_id`, their identifier in Power
BI. The app fills it from the `url` when it is empty.

**Relations.** The `relation` sheet links two elements, even from different hierarchies: `from_type`, `from_path`,
`to_type`, `to_path` (the type is the sheet name, `term`, `section`…, and the path lists the names from level 1,
separated by `>`, for example `Sales > Revenue > ARR`). Relations connect elements, they never define a hierarchy.
They show on the **Relations** tab of both elements. `role` says what a column or a measure is used for in a visual, a
page or a report: `value`, `column`, `row`, `axis`, `legend`, `tooltip`, `slicer` or `filter`, several separated by commas.
These relations are read from Power BI when a report is added by its address or checked (_Check against Power BI_), as
long as its semantic model is in the dictionary. A page and a report are related to the fields of their Filters pane.
The name a visual gives to a field (`Net sales` for `Net sales amount`) is added to the synonyms of the field, in both languages,
unless another field of the model has that name.

| Column                       | Format                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| `url`                        | The address copied from Power BI. For a visual: … › Share › Link to this visual            |
| `filters`                    | One per line: `Table[Column] = value, value` (also `<>`, `>`, `>=`, `<`, `<=`, `contains`) |
| `fr_synonyms`, `en_synonyms` | `word1, word2, ...`                                                                        |
| `examples`                   | Separated by `;` or a line break, so one example may contain commas                        |
| `hexa_color_code`            | `#RRGGBB`                                                                                  |

The Markdown columns support headings, **bold**, _italic_, lists, tables, links and images. A picture is
added from the app (Settings › Images, or the button of the text editor), kept in the `image` sheet and written
`![alt](images/name.png)`. A PNG in the `images/` folder of this repository (never committed) works too.

In `filter_pane`, the pictures named `filters-1.png`, `filters-2.png`… are used for every report that has none of its own.
`<!-- zone 1 important: 0.1, 0.2, 0.3, 0.05 -->` in a block draws its numbered frame on a picture (picture, type, then x,
y, width and height as fractions of the picture).

Names only have to be unique under the same parent: two datasets can both have a `Sales` table. That is why every sheet repeats the names of all its ancestors. Older files without those columns still work while the name is unique. Problems
such as a duplicate name, a bad url, type or filter, or a relation to a missing element are listed behind the warning
button in the header.

## 3b. Search

The **Search** tab looks in every sheet at once and ranks matches by where the words are found:
**name › synonym › description › business rules** (the other texts count as business rules). Every word of the query must
match, ignoring case and accents. `⌘K` / `Ctrl+K` opens a quick search from anywhere.

## 3c. Element page

An element opens as a header (name, type, description, link to Power BI) followed by tabs. **Overview** is always
there: the page or the visual live, as in Power BI, or the picture of the section (signed in only), the business rules, then the other texts it has.
The other tabs: its children, **Synonyms** (terms, columns and measures), **Relations** (direct relations) and **Details**
(authors, status, reliability, flag, comment and links). Opening a scope selects its first element.

The level sidebar (light grey) starts with a filter box that finds elements of the scope by name (parents shown in grey). Below it is a tree: all level-1 items are always listed, and only the selected one shows its children (and the selected child its own), with a left guide line and a light background on the selected leaf.

## 3d. Editor mode

The **Editor** switch (in Settings, remembered by the browser) adds buttons to every screen:

- **+ Add …** rows in the sidebar, and **Add** on the children list, open a dialog with only the required fields (the
  name, the parent already chosen from where you are, and the color for a first-level element). _Add details_ reveals
  the rest (status starts at `draft`).
- A pencil in the header of an element edits its name, parent, description, URL and color. Each card has its own pencil:
  Markdown texts (with a toolbar and preview), formula, examples and synonyms (chips), filters, authors, status, reliability, flag, comment and links (Details tab). The **Relations** tab has _Add relation_: pick a type of element,
  search by name, tick the ones to relate.
- The trash deletes an element after showing what goes with it (children, links).
- Every dialog has a button that writes the Excel file straight away. Renaming also rewrites the path stored in its
  descendants and in the relations that point to it.
- If the file is open in Excel, it is locked: nothing is written and the app asks to close it there first.
- If the file was changed in Excel in the meantime, nothing is written, the latest version is loaded and you redo the
  change. For uploads and the demo (no write access) changes stay in memory: use _Download a copy_.

The header tabs also remember where you were in each scope.

## 3e. Settings

The gear in the header opens **Settings**, in tabs:

- **General**: the editor switch, the Excel file and the theme.
- **Power BI**: the Microsoft sign-in, and **Add a report or a semantic model**. Paste its address: its pages and visuals,
  or its tables, columns and measures, become draft rows with empty texts. Pasted again, only what is new is added. A
  semantic model needs the Build permission; no data is read.
- **Exports**: the whole catalog as one HTML file (choose its reports, domains and datasets, all ticked at first), and the
  files a report's "User guide" button offers (PowerPoint with pictures, PowerPoint with live Power BI, web page, web page
  like the app, or none).
- **PowerPoint export**: the slides to leave out (filters pane, top page filters, agenda…) and the color of the numbers. The
  two about filters are in the "User guide" window too.
- **Images**: the pictures kept in the Excel file.
- **AI prompt**: the instructions to give an AI with the Excel file: what each sheet holds, what is shown in the guides,
  how to write each cell. The sheets and columns come from `src/catalog/schema.ts`.

## 4. Power BI

Sign in from Settings: Microsoft gives a code to type on its page. It uses Microsoft Office's public application, so
there is nothing to register, and the app sees what you see. The sign-in is kept in `.local/`, on this computer only.
Without it the app has no picture, but every "Open in Power BI" button works.

A report of an app has two ids: its own, which previews use, and the one of its copy in the app, which the portal wants.
Either can be in the `url` cells: signed in, the app and the guides open the right one. Otherwise, the report opens on its
own, without the portal around it.

- **Previews**: a page, a section (its numbered frames) or a visual, pictured by a headless Edge or Chrome. The places
  of the frames are read in Power BI: a visual that moves is followed, nothing is typed.
- **Report page** (the chart button next to the settings): the report itself, and beside it what the catalog says of the
  visual you click, under the visual itself, scaled down from its size in the report. The panel is resized by its edge
  or folded; the report opens at the width there is, and has its zoom. It can be switched off in the settings.
- **Check against Power BI** (on a report): the pages and visuals Power BI has and the catalog does not, those that no
  longer exist, those without a description or a url. Tick what to add as drafts; nothing is deleted for you.
- **User guide** (on a report): takes the pictures, says what to look at (a visual not found, a section too tall to
  be read…), then gives the files:

| File                    | For                                                                                                                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PowerPoint, pictures    | Everyone. Texts, frames and numbers are native and editable                                                                                                                                          |
| PowerPoint, live        | Readers with access to the report: each visual is Microsoft's Power BI add-in, over a picture                                                                                                        |
| Web page                | Everyone. One HTML file: contents, search, clickable frames, glossary terms                                                                                                                          |
| Web page, like this app | Everyone. The app itself in one HTML file, read only: this report with its collection and its pictures, the dataset it is related to, the whole glossary. No editor, settings, report page or export |

The dataset of a report comes from the `relation` sheet: the one the report is related to, else those of the fields its
visuals show. The whole catalog (Settings › Exports) is the same file with several reports: one that cannot be pictured is
named, and the others are there. In both, an empty tab is not shown and relations to what is left out are removed.

In the live PowerPoint, the visuals are larger than in the other one: the add-in keeps a strip on the right for its folded
filters, and draws a visual again at the size it has instead of shrinking it.

**Pictures show the figures you can see to every reader of the file.** Fill the report's `filters` to choose the scope.

A guide has, in this order: cover, links to the reports of the collection, contacts, versions, agenda, pages, key points (collection, then report),
KPIs, Filters pane, one slide per section (the numbered legend on the left, the view on the right), FAQ, comparison rules. A slide
with nothing to say is left out. Its look is in `server/pptx.ts` and `assets/template/` (its icons are Lucide's, ISC).

## 5. Repo structure

```
src/                     The app (React)
  catalog/               The Excel schema, reading and writing it, the model, the search, the check, the guide's content
  components/, routes/   The screens
server/                  The local server (Bun), only reachable from this computer
  auth.ts                Microsoft sign-in
  capture.ts             Report pages pictured by a headless browser
  model.ts               What a semantic model holds, read with DAX
  sections.ts            A section cut out of its page, with its frames
  pptx.ts, live.ts       The PowerPoint, and its live visuals
  html.ts                The web page
  viewer.ts              The app as one file to read, built by Vite when its code changed
shared/                  What both use: Power BI links, filters, the content of a guide
scripts/                 dev, demo (a stand-in for Power BI), check-guides
assets/template/         The pictures of the slides
```
