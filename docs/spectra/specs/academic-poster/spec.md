# academic-poster Specification

## Purpose

Make a one-page conference poster from a Quarto HTML template and print it only when it fits, with tools that measure the printed type and check the PDF against its sources, so that an overflowing or stale poster is never sent to print.

## Requirements

### Requirement: Start a poster from the template

`new-poster.mjs` SHALL copy the poster template into a folder that does not exist or is empty, with the poster name, the paper (A0, A1, A2) and the orientation (portrait, landscape) filled into `<name>.qmd`, `poster.css`, `_quarto.yml` and `build.sh`, and SHALL copy the print and check scripts into `tools/`. It SHALL exit 1 without writing when the folder is not empty and 2 on an unsafe name or an unknown paper.

#### Scenario: A1 landscape poster

- **WHEN** a poster is started with `--paper A1 --orientation landscape`
- **THEN** the page size, the type scale and the build settings name A1 landscape, and no template placeholder remains

##### Example: New poster for A1 landscape
- **GIVEN** an empty target folder and the name `jscs2026-poster`
- **WHEN** `new-poster.mjs --out p --name jscs2026-poster --paper A1 --orientation landscape` runs
- **THEN** `poster.css` has `@page { size: 841mm 594mm; margin: 0; }` and `--scale: 0.706;`, `build.sh` has `PAPER=A1` and `ORIENTATION=landscape`, and `tools/` holds the six scripts

---
### Requirement: Build success is the exit status

`build.sh` SHALL exit with the status of the failing step and SHALL print that the PDF was not changed and does not reflect the current sources whenever `quarto render` or the print step fails, whatever either step printed.

#### Scenario: A step prints success and fails

- **WHEN** the print step prints a success line and exits non-zero
- **THEN** `build.sh` exits with that status and says the PDF was not changed

##### Example: A step that prints success and exits non-zero
- **GIVEN** a poster folder whose print step prints `✓ wrote demo.pdf` and exits 42, and an existing `demo.pdf`
- **WHEN** `sh build.sh` runs
- **THEN** it exits 42, prints `build failed (exit 42); demo.pdf was not changed`, and `demo.pdf` is unchanged

---
### Requirement: Print only a poster that fits

`print-poster.mjs` SHALL open the poster HTML at the paper size in print media after fonts and images have loaded, and SHALL refuse to write when the content runs past the bottom of `.poster`, a box is wider than its column, or `.poster` is not the paper size: it SHALL print the reason (`content is N mm too tall for <paper> <orientation>`), leave any existing PDF unchanged, and exit 1. When the poster fits it SHALL print the free space above the footer, print to a temporary file, run the PDF gate on it, write the build record, and only then rename the PDF into place.

#### Scenario: Overflow is refused

- **WHEN** the content is taller than the paper
- **THEN** no PDF is written and the old one is left as it was

##### Example: Overflow with an old PDF present
- **GIVEN** a poster whose content is 1300 mm tall on A0 portrait and a file `p.pdf` containing `OLD`
- **WHEN** `print-poster.mjs --html p.html --out p.pdf` runs
- **THEN** it exits 1, prints `✗ content is … mm too tall for A0 portrait` and that `p.pdf` was not changed, `p.pdf` still contains `OLD`, and no temporary file is left

#### Scenario: A poster that fits

- **WHEN** the content fits
- **THEN** one A0 page is written with its build record

##### Example: A poster that fits is printed and recorded
- **GIVEN** a poster whose content is 1000 mm tall on A0 portrait
- **WHEN** `print-poster.mjs --html p.html --out p.pdf` runs
- **THEN** it exits 0, prints the free space and `✓ wrote p.pdf`, and `p.build.json` records the paper, the SHA-256 of `p.html` and of `p.pdf`

---
### Requirement: PDF gate and freshness check

`check-pdf.mjs` SHALL pass a PDF only when it has exactly one page, the page is the paper size within ±1 pt, the MediaBox starts at the origin with that size, the CropBox equals the MediaBox, every font is embedded, and each `--expect-font` name is present. With `--fresh` it SHALL also require that the PDF's SHA-256 matches the build record and that every input file still has its recorded hash, and SHALL name the files that changed.

#### Scenario: Wrong pages are rejected

- **WHEN** the PDF is A4, has two pages, or has a font that is not embedded
- **THEN** the check exits 1 and names the problem

##### Example: The PDF gate rejects a wrong page
- **GIVEN** a one-page A0 PDF with embedded fonts, an A4 PDF, a two-page A0 PDF, and an A0 PDF using Helvetica without embedding it
- **WHEN** `check-pdf.mjs --pdf <file>` runs on each
- **THEN** the first passes; the others exit 1 with `the page is … pt, not 2383.9 × 3370.4 pt`, `the PDF has 2 pages, not 1`, and `fonts not embedded: Helvetica`

#### Scenario: A stale PDF is not taken for current

- **WHEN** a source file changes after the PDF was built
- **THEN** `--fresh` fails and names the changed file

##### Example: An old PDF is not taken for the current sources
- **GIVEN** a PDF built from `p.html`, after which `p.html` was edited
- **WHEN** `check-pdf.mjs --pdf p.pdf --fresh` runs
- **THEN** it exits 1 with `the sources changed since this PDF was built: p.html`

---
### Requirement: Measure the printed type

`measure-type.mjs` SHALL report, per region of the poster, each type size in points and the number of characters set in it, measured in print media at the paper size; text inside an SVG SHALL be converted from viewBox units to its printed size with the element's screen transform.

#### Scenario: SVG text

- **WHEN** an SVG draws text in viewBox units at a scale
- **THEN** the reported size is the printed size

##### Example: SVG text is measured at its printed size
- **GIVEN** an SVG with viewBox width 100 drawn 200 mm wide and a text with font-size 5
- **WHEN** `measure-type.mjs --json` runs
- **THEN** the region `figure (SVG)` reports 28.35 pt (±0.2) for its 6 characters

---
### Requirement: List short last lines

`check-lines.mjs` SHALL list every paragraph, list item and table cell whose last laid-out line holds at most `--max` characters (default 4), with its section heading, its line count, the characters on the last line and the height of that line in mm, and SHALL exit 1 when it lists any.

#### Scenario: Short last line

- **WHEN** a paragraph ends with a line of two characters
- **THEN** it is listed, and a paragraph with a full last line is not

##### Example: Short last lines are listed
- **GIVEN** a section `2. Method` with a paragraph whose second line is `uv` and another whose second line is ten letters
- **WHEN** `check-lines.mjs --json` runs
- **THEN** exactly one paragraph is listed, with section `2. Method`, 2 lines and 2 characters on the last line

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

`academic-slide-design/references/posters.md` SHALL give the poster type-size ranges marked as not yet measured at reading distance, the rule never to shrink type to fit, where to cut in order (short last lines, duplicate table rows, references last), and the order of enlarging.

#### Scenario: Guidance present

- **WHEN** the reference is read
- **THEN** it states those four points

No executable check: this requirement is prose guidance; its content is reviewed, not run.
