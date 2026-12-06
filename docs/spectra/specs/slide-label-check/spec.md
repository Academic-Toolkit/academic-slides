# slide-label-check Specification

## Purpose

The `slide-qa` skill offers an advisory check that lists bold lead-in labels and headings in a deck's source and marks those that repeat the first words of the text after them, so that an author can decide which to remove.

## Requirements

### Requirement: check-labels lists labels and headings and marks repeats

`plugins/academic-slides/skills/slide-qa/scripts/check-labels.mjs` SHALL read a Quarto deck's `.qmd` (by default the deck's main `.qmd`, found the same way as `check-density.mjs`; `--qmd <file>` names it) and, with `--tex <file>`, a beamer `.tex`. It SHALL list, one line per item in the form `<file>:<line>: <kind>: <text>`, every list item that opens with a bold label (`**X**`, or a bracketed span `[X]{.cls}` whose class is in `--label-classes`, default `k`; in `.tex`, `\item \textbf{X}`) with kind `label`, and every heading (`#` to `###` lines in `.qmd`; `\section{X}`, `\frametitle{X}` and the title argument of `\begin{frame}[...]{X}` in `.tex`) with kind `heading`. It SHALL skip YAML front matter, fenced code, and fenced divs whose class is in `--skip-classes` (default `notes,hidden`). A word is a run of Unicode letters (with apostrophes and hyphens inside it), so accented words stay whole. An item SHALL end with ` -- repeats: <word>` when the first content word of the label or heading (ignoring leading numbering such as `5.` and the stopwords a, an, the, of, and, or, to, in, on, for, with, by) equals, case-insensitively, one of the first 8 words of the text after it, or shares a prefix of at least 5 letters with one of them. When that first content word is written in Chinese, Japanese or Korean characters, which are not separated by spaces, the item SHALL end with ` -- repeats: <characters>` when the first 16 characters of the text after it contain the word's first two characters (or the whole word when it is one character); `<characters>` are those characters. For a label the text after it is the rest of its list item; for a heading it is the next line that is not empty, not a fence and not a heading. The last line SHALL be `<N> item(s), <M> repeat(s)`.

#### Scenario: Repeated bold label

- **WHEN** a `.qmd` holds the item `- **Rotation** Loadings are determined only up to rotation.`
- **THEN** the output has a `label: Rotation` line ending with `-- repeats: rotation`

##### Example: a bold label that repeats its sentence is marked

#### Scenario: Label the text refers back to

- **WHEN** a `.qmd` holds the item `- **(NC)** No cross-loading: each item loads on one factor.`
- **THEN** the output lists `label: (NC)` without a repeat mark

##### Example: a label that is a name is listed without a repeat mark

#### Scenario: Span label with a listed class

- **WHEN** a `.qmd` holds `- [Example]{.k} An example of one item.` and `- [Aside]{.other} Aside text.`
- **THEN** the output lists `label: Example` with `-- repeats: example` and does not list `Aside`

##### Example: span labels follow the label-classes option

#### Scenario: Heading that repeats

- **WHEN** a `.qmd` holds the heading `## Judgments` followed by the line `Judgments are left to the analyst.`
- **THEN** the output has a `heading: Judgments` line ending with `-- repeats: judgments`

##### Example: a heading that repeats its first sentence is marked

#### Scenario: Notes and code are skipped

- **WHEN** a bold label appears only inside a `::: {.notes}` block or a fenced code block
- **THEN** the output does not list it

##### Example: notes and fenced code are not read

#### Scenario: Beamer labels and titles

- **WHEN** `--tex` names a file holding `\frametitle{Setting}` and `\item \textbf{Setting} The setting of the study.`
- **THEN** the output lists `heading: Setting` and `label: Setting`, the label ending with `-- repeats: setting`

##### Example: beamer items and frame titles are read

#### Scenario: Beamer frame title written as an argument

- **WHEN** `--tex` names a file holding `\begin{frame}{Design}` followed by `\item \textbf{Design} The design has two arms.`
- **THEN** the output lists `heading: Design` ending with `-- repeats: design`

##### Example: beamer frame titles written as a frame argument are read

#### Scenario: Chinese label and accented word

- **WHEN** a `.qmd` holds `- **旋轉** 旋轉只決定到某個程度。` and `- **Économie** Économie is large.`
- **THEN** the output lists `label: 旋轉` ending with `-- repeats: 旋轉` and `label: Économie` ending with `-- repeats: économie`

##### Example: Chinese labels and accented words are compared

---
### Requirement: check-labels never fails a deck

`check-labels.mjs` SHALL exit with status 0 after reading the deck, whatever it lists. It SHALL exit with status 2 when a named file does not exist or an option is wrong, through the shared `options()` and `findDeckFile()` helpers of `_lib.mjs`, and print its usage with `--help`.

#### Scenario: Findings do not fail

- **WHEN** the deck has repeated labels
- **THEN** the script exits 0

##### Example: listing repeats exits 0

#### Scenario: Missing file

- **WHEN** `--qmd` names a file that does not exist
- **THEN** the script exits 2

##### Example: a missing deck file exits 2

---
### Requirement: slide-qa documents check-labels

`plugins/academic-slides/skills/slide-qa/SKILL.md` SHALL list `check-labels.mjs` in its checks table, its workflow and its task list, and say that the check is advisory. `plugins/academic-slides/skills/academic-slide-design/references/checklist.md` SHALL hold an item for reviewing its output.

#### Scenario: Documentation names the check

- **WHEN** a reader opens slide-qa's SKILL.md and the design checklist
- **THEN** both name check-labels.mjs, and SKILL.md calls it advisory

##### Example: slide-qa and the checklist document check-labels
