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

| Scope       | Level 1      | Level 2    | Level 3   | Level 4  |
| ----------- | ------------ | ---------- | --------- | -------- |
| Glossary    | `domain`     | `category` | `term`    |          |
| Collections | `collection` |            |           |          |
| Usage       | `report`     | `page`     | `section` | `visual` |
| Dictionary  | `dataset`    | `table`    | `field`   |          |

Every entity sheet has `<sheet>_name`, `description` (one or two short sentences) and `business_rules` (Markdown), and
the names of its parents. `term` and `field` also have `fr_synonyms`, `en_synonyms` and `examples`.

- A **collection** holds what several reports share, written once and used by each of their guides: `contacts`,
  `access`, `support`, `resources`, `faq`, `versions` (Markdown). A report belongs to one with `collection_name`.
- A **report** also has `kpis`, `filter_pane` (Markdown) and `filters` (see below).
- A **section** is one slide of the guide. A **visual** is one number and one frame on that slide. Its `url` cell can
  hold several addresses (one per line) when several visuals share the number. Its `type` is the color of the frame:
  `important` (green), `default` (black) or `danger` (red).

In the Markdown columns, one `### Title` makes one block of the guide: a card, a KPI family, a numbered point.

**Every sheet ends with six more columns**: `authors` (`Last First, Last First`, empty by default), `status`
(`draft` by default, then `to be validated`, `validated`, `deprecated`; a dropdown), `comment` (free text) and `links`
(urls separated by commas), `reliability` (`high`, `medium`, `low`; `medium` by default) and `flag` (where the content
comes from: `manual` by default, or `ai_generated`). The last two are dropdowns too. They are shown and edited on the
**Details** tab of each element.

**Relations.** The `relation` sheet links two elements, even from different hierarchies: `from_type`, `from_path`,
`to_type`, `to_path` (the type is the sheet name, `term`, `section`…, and the path lists the names from level 1,
separated by `>`, for example `Sales > Revenue > ARR`). Relations connect elements, they never define a hierarchy.
They show on the **Relations** tab of both elements.

| Column                       | Format                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| `url`                        | The address copied from Power BI. For a visual: … › Share › Link to this visual            |
| `filters`                    | One per line: `Table[Column] = value, value` (also `<>`, `>`, `>=`, `<`, `<=`, `contains`) |
| `fr_synonyms`, `en_synonyms` | `word1, word2, ...`                                                                        |
| `examples`                   | Separated by `;` or a line break, so one example may contain commas                        |
| `hexa_color_code`            | `#RRGGBB`                                                                                  |

The Markdown columns support headings, **bold**, _italic_, lists, tables, links and images. A picture that must stay on
this computer goes in the `images/` folder (never committed) and is written `![alt](images/name.png)`; in a guide only
these PNG pictures are used.

Names only have to be unique under the same parent: two tables can both have a `Sales` field if they are not in the
same dataset. That is why every sheet repeats the names of all its ancestors. Older files without those columns still work while the name is unique. Problems
such as a duplicate name, a bad url, type or filter, or a relation to a missing element are listed behind the warning
button in the header.

## 3b. Search

The **Search** tab looks in every sheet at once and ranks matches by where the words are found:
**name › synonym › description › business rules** (the other texts count as business rules). Every word of the query must
match, ignoring case and accents. `⌘K` / `Ctrl+K` opens a quick search from anywhere.

## 3c. Element page

An element opens as a header (name, type, description, link to Power BI) followed by tabs. **Overview** is always
there: the picture of the page, section or visual (signed in only), the business rules, then the other texts it has.
The other tabs: its children, **Synonyms** (terms and fields), **Relations** (direct relations) and **Details**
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

The gear in the header opens **Settings**: the editor switch, the **Microsoft sign-in**, the guides offered (PowerPoint
with pictures, PowerPoint with live Power BI, web page, or none), the Excel file and the theme.

## 4. Power BI

Sign in from Settings: Microsoft gives a code to type on its page. It uses Microsoft Office's public application, so
there is nothing to register, and the app sees what you see. The sign-in is kept in `.local/`, on this computer only.
Without it the app has no picture, but every "Open in Power BI" button works.

- **Previews**: a page, a section (its numbered frames) or a visual, pictured by a headless Edge or Chrome. The places
  of the frames are read in Power BI: a visual that moves is followed, nothing is typed.
- **Check against Power BI** (on a report): the pages and visuals Power BI has and the catalog does not, those that no
  longer exist, those without a description or a url. Tick what to add as drafts; nothing is deleted for you.
- **User guide** (on a report): takes the pictures, says what to look at (a visual not found, a view shown under 60 %
  of its real size and hard to read…), then gives the files:

| File                 | For                                                                                           |
| -------------------- | --------------------------------------------------------------------------------------------- |
| PowerPoint, pictures | Everyone. Texts, frames and numbers are native and editable                                   |
| PowerPoint, live     | Readers with access to the report: each visual is Microsoft's Power BI add-in, over a picture |
| Web page             | Everyone. One HTML file: contents, search, clickable frames, glossary terms                   |

**Pictures show the figures you can see to every reader of the file.** Fill the report's `filters` to choose the scope.

A guide has, in this order: cover, links, contacts, versions, agenda, pages, key points (collection, then report),
KPIs, Filters pane, one slide per section (the numbered legend on the left, the view on the right), FAQ, end. A slide
with nothing to say is left out. Its look is in `server/pptx.ts` and `assets/template/`.

## 5. Repo structure

```
src/                     The app (React)
  catalog/               The Excel schema, reading and writing it, the model, the search, the check, the guide's content
  components/, routes/   The screens
server/                  The local server (Bun), only reachable from this computer
  auth.ts                Microsoft sign-in
  capture.ts             Report pages pictured by a headless browser
  sections.ts            A section cut out of its page, with its frames
  pptx.ts, live.ts       The PowerPoint, and its live visuals
  html.ts                The web page
shared/                  What both use: Power BI links, filters, the content of a guide
scripts/                 dev, demo (a stand-in for Power BI), check-guides
assets/template/         The pictures of the slides
```
