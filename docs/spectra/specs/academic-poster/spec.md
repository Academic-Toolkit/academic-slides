# academic-poster Specification

## Purpose

Make a one-page conference poster from a Quarto HTML template and print it only when it fits, with tools that measure the printed type and check the PDF against its sources, so that an overflowing or stale poster is never sent to print.

## Requirements

### Requirement: Start a poster from the template

`new-poster.mjs` SHALL copy the poster template into a folder that does not exist or is empty, with the poster name, the paper (A0, A1, A2) and the orientation (portrait, landscape) filled into `<name>.qmd`, `poster.css`, `_quarto.yml` and `build.sh` in one substitution pass, and SHALL copy the print and check scripts into `tools/`, creating every file exclusively so that no existing file is overwritten. It SHALL exit 1 without writing when the folder is not empty, and 2 on a name outside letters of any script, digits, `_ - +` and inner dots, or on a paper that is not one of the three (including inherited property names such as `constructor`).

#### Scenario: A1 landscape poster

- **WHEN** a poster is started with `--paper A1 --orientation landscape`
- **THEN** the page size, the type scale and the build settings name A1 landscape, and no template placeholder remains

##### Example: New poster for A1 landscape
- **GIVEN** an existing empty target folder and the name `jscs2026-poster`
- **WHEN** `new-poster.mjs --out <folder> --name jscs2026-poster --paper A1 --orientation landscape` runs
- **THEN** `poster.css` has `@page { size: 841mm 594mm; margin: 0; }` and `--scale: 0.706;`, `build.sh` has `PAPER=A1`, `ORIENTATION=landscape` and quoted file names, and `tools/` holds the six scripts

---
### Requirement: Build success is the exit status

`build.sh` SHALL exit with the status of the step that failed — `quarto render` or the print step — and SHALL print that the PDF was not changed and does not reflect the current sources, whatever either step printed. Given `--help` or `-h`, it SHALL print the printer's options, render nothing, and exit 2.

#### Scenario: A step prints success and fails

- **WHEN** the print step prints a success line and exits non-zero
- **THEN** `build.sh` exits with that status and says the PDF was not changed

##### Example: A step that prints success and exits non-zero
- **GIVEN** a poster folder whose print step prints `✓ wrote demo.pdf` and exits 42, and an existing `demo.pdf`
- **WHEN** `sh build.sh` runs
- **THEN** it exits 42, prints `build failed (exit 42); demo.pdf was not changed`, and `demo.pdf` is unchanged

---
### Requirement: Print only a poster that fits

`print-poster.mjs` SHALL take a lock beside the output and exit 1 when another build of the same PDF holds it. It SHALL record the digest of the poster's sources, open the poster HTML at the paper size in print media, and wait for fonts, images and print-only resources. It SHALL refuse to write — print the reason, leave any existing PDF unchanged, and exit 1 — when the content runs past the bottom of `.poster`, any box reaches more than 0.5 mm outside the box that holds it (its parent, or the containing block of a positioned element) or outside the sheet, `.poster` is not the paper size or does not start at the page corner, or an image or other resource did not load. When the poster fits it SHALL print the free space above the footer, print into a fresh staging folder beside the output, run the PDF gate, make the PNG when asked, check that the sources did not change during the build, write the build record, and move the PNG, the record and the PDF into place with the PDF last; a failure before that move SHALL leave the old PDF unchanged and remove the staging folder.

#### Scenario: Overflow is refused

- **WHEN** the content is taller than the paper
- **THEN** no PDF is written and the old one is left as it was

##### Example: Overflow with an old PDF present
- **GIVEN** a poster whose content is 1300 mm tall on A0 portrait and a file `p.pdf` containing `OLD`
- **WHEN** `print-poster.mjs --html p.html --out p.pdf` runs
- **THEN** it exits 1, prints `✗ content is … mm too tall for A0 portrait` and that `p.pdf` was not changed, `p.pdf` still contains `OLD`, and no temporary file is left

#### Scenario: Overflow inside the sheet is refused

- **WHEN** a box spills into the next column, or the poster is moved off the page corner
- **THEN** no PDF is written

##### Example: A box wider than its column is refused
- **GIVEN** a 400 mm column holding a 450 mm figure, and separately a poster shifted 10 mm left
- **WHEN** `print-poster.mjs` runs on each
- **THEN** both exit 1, the first naming the figure and `by 50 mm`, the second `starts 10 mm away from the page corner`

#### Scenario: Missing image

- **WHEN** an image of the poster does not load
- **THEN** no PDF is written

##### Example: A missing image is refused
- **GIVEN** a poster with `<img src="missing.png">` and no such file
- **WHEN** `print-poster.mjs` runs
- **THEN** it exits 1 with `images that did not load: missing.png`

#### Scenario: A poster that fits

- **WHEN** the content fits
- **THEN** one A0 page is written with its build record, and no lock or staging folder is left

##### Example: A poster that fits is printed and recorded
- **GIVEN** a poster whose content is 1000 mm tall on A0 portrait, in a folder that also holds `poster.css`
- **WHEN** `print-poster.mjs --html p.html --out p.pdf` runs
- **THEN** it exits 0, prints the free space and `✓ wrote p.pdf`, and `p.build.json` records the paper, the SHA-256 of `poster.css` as the only source, the SHA-256 of `p.html` as the printed HTML and the SHA-256 of `p.pdf`

#### Scenario: Failure after the gate

- **WHEN** a step after the PDF gate fails
- **THEN** the old PDF is unchanged

##### Example: A failed PNG export leaves the old PDF
- **GIVEN** an existing `p.pdf` containing `OLD` and a `pdftoppm` that exits 1
- **WHEN** `print-poster.mjs --html p.html --out p.pdf --png 72` runs
- **THEN** it exits 1 with `pdftoppm failed`, `p.pdf` still contains `OLD`, and the folder holds only `p.html` and `p.pdf`

#### Scenario: Concurrent builds

- **WHEN** another build of the same PDF holds the lock
- **THEN** the second build exits 1 without writing

##### Example: A second build of the same PDF waits for none
- **GIVEN** a lock file `.p.pdf.lock` beside `p.pdf`
- **WHEN** `print-poster.mjs --html p.html --out p.pdf` runs
- **THEN** it exits 1 with `another build of p.pdf is running`

---
### Requirement: PDF gate and freshness check

`check-pdf.mjs` SHALL pass a PDF only when it has exactly one page, the page is the paper size within ±1 pt, the MediaBox starts at the origin (within 0.05 pt) with that size, the CropBox equals the MediaBox (within 0.05 pt), `pdffonts` lists the fonts successfully, every font is embedded, and each `--expect-font` name occurs in a listed font name. A failed listing SHALL fail the check; a successfully listed PDF without fonts passes that part. With `--fresh` it SHALL read only the expected fields of the build record, and SHALL require that the PDF's SHA-256 matches the record and that each source file in the PDF's folder — every file except the outputs, `*.log`, hidden entries, `node_modules`, `qa/` and `*_files`, with symbolic links recorded by their target text and not followed — still has its recorded hash, naming the files that changed; the printed HTML SHALL be compared only when it is present.

#### Scenario: Wrong pages are rejected

- **WHEN** the PDF is A4, has two pages, has a font that is not embedded, or has a MediaBox moved off the origin
- **THEN** the check exits 1 and names the problem

##### Example: The PDF gate rejects a wrong page
- **GIVEN** a one-page A0 PDF with embedded fonts, an A4 PDF, a two-page A0 PDF, an A0 PDF using Helvetica without embedding it, an A0 PDF without fonts, and an A0 PDF whose MediaBox starts at 0.5
- **WHEN** `check-pdf.mjs --pdf <file>` runs on each
- **THEN** the first and the fontless one pass; the others exit 1 with `the page is … pt, not 2383.9 × 3370.4 pt`, `the PDF has 2 pages, not 1`, `fonts not embedded: Helvetica`, and `MediaBox is [0.5 0 …`

#### Scenario: A stale PDF is not taken for current

- **WHEN** a source file changes after the PDF was built
- **THEN** `--fresh` fails and names the changed file, while a log written afterwards, a removed HTML or a changed link target does not count

##### Example: An old PDF is not taken for the current sources
- **GIVEN** a PDF built from `poster.qmd`, after which `build.log` was written, `p.html` removed and the target of a link changed, and then `poster.qmd` edited
- **WHEN** `check-pdf.mjs --pdf p.pdf --fresh` runs before and after the edit
- **THEN** it passes before the edit, and exits 1 with `the sources changed since this PDF was built: poster.qmd` after it, and also when the record's hash for `poster.qmd` was altered

---
### Requirement: Measure the printed type

`measure-type.mjs` SHALL report, per region of the poster, each type size in points and the number of characters set in it, measured in print media at the paper size, counting only text that prints (not text under a hidden ancestor, nor SVG `title`, `desc`, `defs`); text inside an SVG SHALL be converted from viewBox units to its printed height with the vertical scale of the element's screen transform.

#### Scenario: SVG text

- **WHEN** an SVG draws text in viewBox units at a scale
- **THEN** the reported size is the printed height

##### Example: SVG text is measured at its printed size
- **GIVEN** an SVG with viewBox width 100 drawn 200 mm wide with a text of font-size 5 and a `<title>`, a second SVG stretched only sideways (2 mm × 1 mm per unit) with a text of font-size 5, and a hidden span
- **WHEN** `measure-type.mjs --json` runs
- **THEN** the region `figure (SVG)` reports 28.35 pt (±0.2) for 6 characters, the stretched text 14.17 pt (±0.2), and the hidden words are not counted

---
### Requirement: List short last lines

`check-lines.mjs` SHALL list every paragraph, list item and table cell of two or more laid-out lines whose last line holds at most `--max` characters (default 4), counting only the block's own text (not a nested list), with its section heading, its line count, the characters on the last line and the height of that line in mm, and SHALL exit 1 when it lists any.

#### Scenario: Short last line

- **WHEN** a paragraph or a list item's own text ends with a line of two characters
- **THEN** it is listed, and a paragraph with a full last line is not

##### Example: Short last lines are listed
- **GIVEN** a section `2. Method` with a paragraph whose second line is `uv`, another whose second line is ten letters, and a list item whose own second line is `wx` above a nested list
- **WHEN** `check-lines.mjs --json` runs
- **THEN** exactly two blocks are listed, each with 2 characters on the last line, the first in section `2. Method` with 2 lines

---
### Requirement: Try sets of type sizes

`try-sizes.mjs` SHALL apply each `--set name=pt,…` as overrides of the `--fs-<name>` variables on the rendered HTML, measure fit the same way `print-poster.mjs` does, print for each set whether it fits with the free space or the reason it does not, write no file, and exit 2 when a named variable does not exist.

#### Scenario: Two sets

- **WHEN** one set fits and one does not
- **THEN** both are reported and no file is written

##### Example: Trial sizes report fit for each set
- **GIVEN** a poster of 40 lines of body text
- **WHEN** `try-sizes.mjs --set body=20 --set body=80` runs
- **THEN** the first line reports `fits, … mm free`, the second `✗ content is … mm too tall for A0 portrait`, and the folder holds only the HTML

---
### Requirement: Poster design guidance

`academic-slide-design/references/posters.md` SHALL give the poster type-size ranges marked as not yet measured at reading distance, the rule never to shrink type to fit, where to cut in order (short last lines, duplicate table rows, references last), and the order of enlarging (main table and body, captions and notes, references last).

#### Scenario: Guidance present

- **WHEN** the reference is read
- **THEN** it states those four points in that order

##### Example: The guidance states its four points
- **GIVEN** `references/posters.md`
- **WHEN** its text is checked
- **THEN** it contains `has not yet been measured`, the body row `26–32 pt`, the heading `Never shrink to fit`, the three cuts in order, and `Enlarge in this order: the main table and the body, then captions and notes, the references last`

---
### Requirement: Export a PNG beside the PDF

Given `--png <dpi>` with a whole number from 72 to 1200, `print-poster.mjs` SHALL make `<name>-<dpi>dpi.png` from the checked PDF in the staging folder with `pdftoppm`, record its name in the build record, and move it into place before the PDF; a failed export SHALL fail the build (exit 1) with the PDF unchanged, and a fractional value SHALL be a usage error (exit 2). The PNG is an output, never a source.

#### Scenario: PNG export

- **WHEN** the build is asked for a 72 dpi PNG
- **THEN** the PNG is written beside the PDF and the freshness check still passes

##### Example: PNG export beside the PDF
- **GIVEN** a poster that fits
- **WHEN** `print-poster.mjs --html p.html --out p.pdf --png 72` runs
- **THEN** `p-72dpi.png` exists, the record's `png` is `p-72dpi.png`, and `check-pdf.mjs --pdf p.pdf --fresh` exits 0

---
### Requirement: Dry run of a new poster

Given `--dry-run`, `new-poster.mjs` SHALL print the files it would write and write nothing, exiting 0.

#### Scenario: Dry run

- **WHEN** `--dry-run` is given
- **THEN** the list is printed and the folder is not created

##### Example: Dry run writes nothing
- **GIVEN** a folder path that does not exist
- **WHEN** `new-poster.mjs --out <path> --name demo --dry-run` runs
- **THEN** it exits 0, lists `demo.qmd`, prints `dry run: nothing written`, and the folder still does not exist
