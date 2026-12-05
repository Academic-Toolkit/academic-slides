---
name: academic-poster
description: Make a conference poster (A0, A1 or A2, portrait or landscape) as one Quarto HTML page printed to a one-page PDF that is refused when the content does not fit — with the overflow or the free space reported in mm — plus the tools to tune it — type sizes measured per region (SVG text at its printed size), paragraphs whose last line holds only a few characters, trial sets of type sizes measured without editing files — and a PDF gate (one page, paper size ±1 pt, every font embedded, build record tying the PDF to its sources). Use when making or revising a poster, when a poster overflows or has empty space, when choosing poster type sizes, or before printing or committing a poster PDF (海報、ポスター、壁報).
---

# Academic poster

A poster is one page that must fit exactly. Every tool here measures the same thing — the rendered HTML in print media at the paper size, after its fonts and images have loaded — so "it fits" means the same in the trial, the check and the print. For what goes on the poster (sizes, order of enlarging, what to cut), read `academic-slide-design/references/posters.md`.

## Step 0: task list

Turn the steps below into a task list before starting. If the session provides `TaskCreate` and `TaskUpdate`, create one task per step, set it to in progress when you start it, and mark it completed as soon as it is done. If those tools are not available, write the same list in your reply and tick it off there. A step that failed or was skipped stays open and is reported.

```
TaskCreate(subject="Start the poster folder", description="new-poster.mjs --out <folder> --name <name> --paper A0 --orientation portrait")
TaskCreate(subject="Write the content", description="<name>.qmd: title area, sections, footer; replace every placeholder")
TaskCreate(subject="Build until it fits", description="sh build.sh; on 'too tall' use check-lines and the fit loop below; never shrink type to fit")
TaskCreate(subject="Tune the type sizes", description="measure-type.mjs, then try-sizes.mjs with candidate sets; copy the chosen set into poster.css; build again")
TaskCreate(subject="Check the PDF", description="check-pdf.mjs --fresh (with --expect-font for the CJK font); look at the PDF itself, section by section")
```

## Requirements

Quarto, Node 18 or later with Playwright and Chromium (`npm i -D playwright && npx playwright install chromium`, in the poster folder or globally), and poppler (`pdfinfo`, `pdffonts`; `pdftoppm` for `--png`). macOS: `brew install poppler`.

## Start a poster

```bash
node <this skill>/scripts/new-poster.mjs --out jscs2026-poster --name jscs2026-poster --paper A0 --orientation portrait
cd jscs2026-poster
sh build.sh        # quarto render, then tools/print-poster.mjs; exit 0 only when the PDF was written
```

The folder gets `<name>.qmd`, `poster.css`, `_quarto.yml`, `build.sh`, `.gitignore`, and the scripts in `tools/`, so it builds on its own and the build record covers the tools that made the PDF. `--paper` is A0 (default), A1 or A2; type and spacing scale with the sheet (`--scale` in `poster.css`: 1 on A0, 0.706 on A1, 0.499 on A2). The script writes only into a new or empty folder and never overwrites a file; `--dry-run` lists what it would write and writes nothing. Name the poster after what it is (`<venue><year>-<topic>`): letters of any script, digits, `_ - +` and inner dots.

**Trusted sources only.** Quarto runs the code in a project and the browser runs the scripts of the page, with your permissions. Build posters you or your co-authors wrote; do not build a poster folder received from someone you do not trust.

## Build: refuse to print what does not fit

`build.sh` runs `quarto render <name>.qmd`, then `node tools/print-poster.mjs --html <name>.html --out <name>.pdf --paper … --orientation …`, and exits with the status of the step that failed. Options after `sh build.sh` go to the printer, for example `sh build.sh --expect-font HiraMinProN --png 300`; `sh build.sh --help` prints them and builds nothing (exit 2).

`print-poster.mjs`:

1. takes a lock beside the PDF (`.<name>.pdf.lock`), so two builds of the same poster never interleave; a second build exits 1;
2. records the SHA-256 of the poster's sources (every file of the folder except outputs, logs, hidden files, `qa/`, `node_modules` and Quarto's `*_files`; links are recorded, not followed);
3. opens the HTML at the paper size in print media and waits for fonts, images and print-only resources; the paper size is injected as the `@page` size and as `--paper-w` / `--paper-h`, which size `.poster`;
4. prints each block's top and height in mm;
5. when the content runs past the bottom, a box reaches outside the box that holds it (a figure spilling into the next column), `.poster` is not the paper or does not start at the page corner, or an image or other resource did not load: prints `✗ content is N mm too tall for A0 portrait` (or the other reason), writes nothing, and exits 1; an existing PDF is left as it was and the message says it does not reflect the current sources;
6. otherwise prints `free space above the footer: N mm`, prints into a fresh staging folder beside the output, runs the PDF gate (below), makes the PNG if asked, checks the sources did not change during the build, and writes `<name>.build.json` (the source hashes, the hash of the HTML that was printed, the PDF's hash); then it moves the PNG, the record and, last, the PDF into place: `✓ wrote <name>.pdf`. A failure before that last move leaves the old PDF untouched.

Exit status: 0 written, 1 does not fit, a check failed or another build is running, 2 usage error, 3 a tool is missing or there is no `.poster`.

**Commit or send the PDF only on exit status 0, after the freshness check**: `if sh build.sh && node tools/check-pdf.mjs --pdf <name>.pdf --fresh; then git add <name>.pdf <name>.build.json; fi`. Never test for the `✓ wrote` line: a step can print it and still fail, and a failed build leaves the previous PDF in place. Writing the log into the folder (`sh build.sh > build.log 2>&1`) is fine: `*.log` files are not sources.

## The fit loop

When the build says it is too tall, do not shrink the body type or the margins. Do one of three things: write shorter, split, or change the layout.

1. **Remove short last lines first.** `node tools/check-lines.mjs --html <name>.html --paper A0 --orientation portrait` lists paragraphs (and list items, table cells) of two or more lines whose last line holds at most four characters (`--max`), with the height each would save. In Chinese and Japanese the line width is fixed, so cutting those few characters removes a whole line (13–16 mm at body size on A0); trimming a paragraph whose last line is full changes nothing.
2. **Merge table rows that say the same thing**, and widen a table column whose cells wrap needlessly (the dashes of the pipe table's separator line set the column widths).
3. **Shrink the references last**: they are read up close.

## Type sizes: measure, then try

Every measuring command takes the same `--paper` and `--orientation` as `build.sh` (A0 portrait is the default); on an A1 or landscape poster give them, or the tools measure the wrong sheet.

```bash
node tools/measure-type.mjs --html <name>.html --paper A0 --orientation portrait     # size (pt) and characters per region
node tools/try-sizes.mjs --html <name>.html --paper A0 --orientation portrait --set "body=26.5,table=25" --set "body=26.5,table=25.5" --set "body=27,table=25.5"
```

`measure-type.mjs` reports what is actually printed, per region (title, section heading, body, table, caption, note, figure, references, …; a block can name its own region with `data-region="…"`). Text inside an SVG is converted from viewBox units to its printed height (the vertical scale of the drawing); the raw `font-size` of an SVG `<text>` is not its size on paper. Text that does not print is not counted. Read the table for imbalance — for example the key table one step smaller than the body — before deciding what to enlarge.

`try-sizes.mjs` overrides the `--fs-*` variables of `poster.css` (the A0 sizes; the printed size is the value times `--scale`, so on A1 `body=26.5` prints at 18.7 pt) (`--fs-body`, `--fs-table`, `--fs-lead`, `--fs-caption`, `--fs-note`, `--fs-refs`, …) on the rendered HTML, one `--set` at a time, and prints for each whether it fits and the free space. It writes no file. Half a point can add a line to several paragraphs at once (3–4 cm on A0), so the height does not grow in proportion; try a few sets and copy the one you choose into `poster.css`, then build. Exit status: 0 at least one set fits, 1 none fits, 2 usage error (including an unknown variable).

## The PDF gate

`print-poster.mjs` runs it before replacing the PDF, and `check-pdf.mjs` runs it on any PDF:

```bash
node tools/check-pdf.mjs --pdf <name>.pdf --fresh --expect-font "Hiragino Mincho"
```

- exactly one page;
- the page is the paper size within ±1 pt (A0 portrait: 2383.94 × 3370.39 pt), MediaBox at the origin, CropBox equal to MediaBox;
- the fonts listed successfully (a failed `pdffonts` is a failure, never "no fonts") and every font embedded; each `--expect-font` present. The names are the PDF's PostScript names, which `pdffonts <name>.pdf` lists — for Hiragino Mincho ProN it is `HiraMinProN-W3`, so give `--expect-font HiraMinProN`. This shows the font is in the PDF; it does not show that every glyph used it;
- with `--fresh`: the PDF's SHA-256 matches `<name>.build.json`, and every source file still has the hash recorded there (the rendered HTML is compared only when it is present, so a clean checkout without it still verifies). A PDF left over from an earlier build fails, and the message names the files that changed. System fonts are recorded by name, not by hash.

`--png 300` on the printer also writes `<name>-300dpi.png` (a whole number of dpi) for print shops that do not take PDF; it is made in the staging folder, so a failed export leaves the old PDF and PNG in place.

## Template components

`<name>.qmd` shows each one with placeholder text:

| Component | Markup |
|---|---|
| title area: venue, title, subtitle, authors with superscript affiliations | `::: {.head}` with `.venue`, `.title`, `.subtitle`, `.authors`, `.affil` |
| framed section with a heading bar | `::: {.sec}` + `[1. Question]{.bar}` + `::: {.body}` |
| bullets with a bold label | `- [Premise]{.k}　text` |
| a table; column widths from the separator line's dashes | pipe table, `[Table 1. …]{.cap}`, `[…]{.note}` |
| inline SVG diagram coloured by class, text selectable | ```` ```{=html} <svg class="diagram"> ```` with `.d-step`, `.d-cell`, `.d-arrow`, … |
| two boxes side by side, ratio adjustable | `::: {.row}` (`grid-template-columns` in `poster.css`) |
| two columns inside a box | `::: {.body .c2}` |
| contact card at the bottom of its column | `::: {.col .withmail}` … `::: {.mail}` |
| footer: two-column references and the generative-AI disclosure | `::: {.foot}` with `.refs` and `.aiuse` |
| ruby over Han characters; Japanese and Traditional Chinese glyphs | `<ruby>漢<rt>かん</rt></ruby>`; `[…]{lang="ja"}`, `[…]{lang="zh-Hant"}` |

The poster is one top-to-bottom column of blocks inside `.poster`. The footer has `margin-top: auto`, so the free space is the gap above it, which is what `print-poster.mjs` reports.

## Looking at the PDF

The scripts check geometry, not meaning. Before sending, render the parts you changed at full size, not the whole sheet as a thumbnail: `pdftoppm -r 72 -x <px> -y <px> -W <px> -H <px> -png <name>.pdf qa/part` (at 72 dpi one point is one pixel; 1 mm ≈ 2.83 px). Check that a figure and the table that lists the same example put it in the same place.
