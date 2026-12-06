# slide-label-check Specification

## Purpose

The `slide-qa` skill offers an advisory check that lists bold lead-in labels and headings in a deck's source and marks those that repeat the first words of the text after them, so that an author can decide which to remove.

## Requirements

### Requirement: check-labels lists labels and headings and marks repeats

`plugins/academic-slides/skills/slide-qa/scripts/check-labels.mjs` SHALL read a Quarto deck's `.qmd` (by default the deck's main `.qmd`, found the same way as `check-density.mjs`; `--qmd <file>` names it) and, with `--tex <file>`, a beamer `.tex`, accepting LF and CRLF line endings. It SHALL list, one line per item in the form `<file>:<line>: <kind>: <text>`, with kind `label`: every list item (marker `-`, `*`, `+`, `1.` or `1)`) that opens with a bold label (`**X**` whose delimiters touch the label text, or a bracketed span `[X]{...}` with a class in `--label-classes`, default `k`) and, in `.tex`, every `\item` (with optional overlay and optional argument) that opens with `\textbf{X}`; with kind `heading`: every `#` to `###` line in `.qmd`, closing hashes dropped, and in `.tex` every `\section` (with optional short title), `\frametitle` and the title argument of `\begin{frame}`, where the title may hold one level of nested braces. It SHALL skip YAML front matter ended by `---` or `...`, fenced code (a fence closes only on a line of fence characters alone), and fenced divs, indented or not, whose classes include one in `--skip-classes` (default `notes,hidden`); a div's classes are the `.`-prefixed tokens in its braces, or its bare word when it has no braces, never text inside an attribute value. In `.tex` it SHALL skip `verbatim`, `lstlisting` and `minted` environments and display math. A word is a run of Unicode letters, with combining marks, apostrophes (`'` or `’`) and hyphens inside it; words are compared after NFKC normalization and lowercasing, and a prefix is counted in letters. The first content word of a label or heading is taken after its markup is removed (emphasis, link targets, math, code, attributes; in `.tex`, commands and the arguments of `\cite`, `\ref`, `\eqref`, `\label`, `\url`, `\href`'s target and `\includegraphics`), ignoring leading numbering such as `5.` and the stopwords a, an, the, of, and, or, to, in, on, for, with, by. An item SHALL end with ` -- repeats: <word>` when that word equals one of the first 8 words of the text after it, or shares a prefix of at least 5 letters with one of them. When the word's first two characters include a Chinese, Japanese or Korean character, the item SHALL end with ` -- repeats: <characters>` when the first 16 characters of the text after it contain those two characters (or the whole word when it is one character). For a label, the text after it is the rest of its list item, including continuation lines indented under it, up to the end of its first sentence (`.`, `!` or `?` followed by a space or the line end, or `。`, `！`, `？`). For a heading, it is the next line that is not empty and not a fence, unless another heading comes first, in which case it is empty; when that line is a list item its marker and any lead-in label are removed, and a prose line is used as it is. The last line SHALL be `<N> item(s), <M> repeat(s)`.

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

#### Scenario: Front matter ended by three dots

- **WHEN** a `.qmd` opens with front matter that ends with a `...` line and holds `- **Rotation** Rotation matters.` after it
- **THEN** the output lists `label: Rotation`

##### Example: front matter closed with three dots is skipped

#### Scenario: Windows line endings

- **WHEN** a `.qmd` with CRLF line endings holds `- **Rotation** Rotation matters.`
- **THEN** the output lists `label: Rotation` ending with `-- repeats: rotation`

##### Example: Windows line endings are read

#### Scenario: Div classes in either form

- **WHEN** a `.qmd` holds a `::: notes` div with `- **Hidden** Hidden text.` and a `::: {data-x=".notes"}` div with `- **Shown** Shown text.`, and the item `- [Rotation]{data-y=".k"} Rotation text.`
- **THEN** the output lists `label: Shown`, and lists neither `Hidden` nor `Rotation`

##### Example: a notes div without braces is skipped and an attribute value is not a class

#### Scenario: Continuation line and later sentence

- **WHEN** a `.qmd` holds `- **Rotation** Loadings are fixed` with the indented next line `  only up to rotation.`, and `- **Model** Short. Model fit is good.`
- **THEN** `label: Rotation` ends with `-- repeats: rotation` and `label: Model` has no repeat mark

##### Example: a label's text runs over continuation lines and stops at its first sentence

#### Scenario: Heading text boundaries

- **WHEN** a `.qmd` holds `## Rotation` followed by the prose line `**Rotation** is fixed only up to a transformation.`, and `## Empty slide` followed directly by `## Next slide` and the line `Empty words here.`
- **THEN** `heading: Rotation` ends with `-- repeats: rotation` and `heading: Empty slide` has no repeat mark

##### Example: a heading's text keeps a bold word in prose and stops at the next heading

#### Scenario: Fences, numbering and closing hashes

- **WHEN** a `.qmd` holds a code block whose inner line is ```` ``` not a close ```` followed by `- **Inside** Inside code.` before the closing fence, the item `1) **Order** Order matters.`, and the heading `## Title ##` followed by `Title words.`
- **THEN** the output does not list `Inside`, lists `label: Order` with `-- repeats: order`, and lists `heading: Title` with `-- repeats: title`

##### Example: fences, parenthesised numbers and closing hashes are read as Markdown does

#### Scenario: Markup before the first word

- **WHEN** a `.qmd` holds `- **[On](rotation.html)** Rotation is fixed.` and `- **$x$ Weights** Weights correct selection.`
- **THEN** `label: [On](rotation.html)` has no repeat mark and `label: $x$ Weights` ends with `-- repeats: weights`

##### Example: markup is removed before the first content word

#### Scenario: Beamer forms

- **WHEN** `--tex` names a file holding `\section[Short]{Long section}` followed by `Long text here.`, `\begin{frame}[t]{The $\hat{d}$ distance}` followed by `\begin{itemize}[<+->]` and `\item<2>[a] \textbf{Distance} The distance is small \cite{distance2020}.`, and a `verbatim` environment holding `\item \textbf{Code} Code text.`
- **THEN** the output lists `heading: Long section` with `-- repeats: long`, `heading: The $\hat{d}$ distance` with `-- repeats: distance`, `label: Distance` with `-- repeats: distance`, and does not list `Code`

##### Example: beamer optional arguments, overlays, nested titles and verbatim are handled

#### Scenario: Line break with spacing

- **WHEN** `--tex` names a file holding `\frametitle{Setting}`, the line `First line \\[2pt]`, and later `\item \textbf{Setting} Setting matters.`
- **THEN** the output lists `label: Setting` ending with `-- repeats: setting`

##### Example: a line break with spacing is not display math

#### Scenario: Label followed by text without a space

- **WHEN** a `.qmd` holds `- **旋轉**旋轉只決定到某個程度。` and `- **Rotation**—rotation is fixed.`
- **THEN** the output lists `label: 旋轉` ending with `-- repeats: 旋轉` and `label: Rotation` ending with `-- repeats: rotation`

##### Example: a label followed directly by its text is listed

#### Scenario: Starred verbatim

- **WHEN** `--tex` names a file holding a `verbatim*` environment followed by `\frametitle{Fit}` and the line `Fit matters.`
- **THEN** the output lists `heading: Fit` ending with `-- repeats: fit`

##### Example: a starred verbatim environment ends at its own end tag

---
### Requirement: check-labels never fails a deck

`check-labels.mjs` SHALL exit with status 0 after reading the deck, whatever it lists, and SHALL not end the process before its output is written. It SHALL exit with status 2 when a named path does not exist, is not a regular file or cannot be read, or an option is wrong, through the shared `options()` and `findDeckFile()` helpers of `_lib.mjs` for options, and print its usage with `--help`.

#### Scenario: Findings do not fail

- **WHEN** the deck has repeated labels
- **THEN** the script exits 0

##### Example: listing repeats exits 0

#### Scenario: Missing file

- **WHEN** `--qmd` names a file that does not exist
- **THEN** the script exits 2

##### Example: a missing deck file exits 2

#### Scenario: Directory given as the deck

- **WHEN** `--qmd` names a directory
- **THEN** the script exits 2 and prints a message naming the path

##### Example: a directory given as the deck exits 2

---
### Requirement: slide-qa documents check-labels

`plugins/academic-slides/skills/slide-qa/SKILL.md` SHALL list `check-labels.mjs` in its checks table, its workflow and its task list, and say that the check is advisory. `plugins/academic-slides/skills/academic-slide-design/references/checklist.md` SHALL hold an item for reviewing its output.

#### Scenario: Documentation names the check

- **WHEN** a reader opens slide-qa's SKILL.md and the design checklist
- **THEN** both name check-labels.mjs, and SKILL.md calls it advisory

##### Example: slide-qa and the checklist document check-labels
