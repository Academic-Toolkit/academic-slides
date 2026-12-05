---
name: slide-deck-scaffold
description: Start a new deck from one of four Quarto revealjs templates on one shared theme — a research talk, a 10–15 minute short talk, a Traditional Chinese results report, or a Traditional Chinese lecture (16:9, palette variables, MathJax colour macros, theorem/takeaway/notation/outline/setting-pair components, booktabs table rules, sparse-slide scaling and centring) — with personal and project settings (author, affiliation, language, footer, default template, palette, own templates) merged field by field, and a beamer mirror of the research talk. Use when creating a new slide deck, converting a talk to Quarto, choosing a template, setting a default author or palette, adding a personal template, adding a beamer version, or recolouring a deck for another institution.
---

# Slide deck scaffold

## Templates

| Template | Language | For |
|---|---|---|
| `research-talk` | English | methods talk: models, a theorem, a simulation setting and result, a backup proof (the default) |
| `short-talk` | English | 10–15 minutes: the question with the answer up front, one approach slide, two results, a conclusion |
| `results-report` | Traditional Chinese | results built on tables, no mathematics: data and rating method, main result, agreement, limits, next steps |
| `lecture` | Traditional Chinese | outline, learning objectives, a definition, a worked example, an in-class question, a recap |

`templates/quarto/_theme/deck.scss` is the only stylesheet. Each template folder holds just `_quarto.yml` and `talk.qmd` (written into a new deck as `<name>.qmd`, see [Name the deck](#name-the-deck)); the scaffold copies the current theme into every new deck, so a fix to the theme reaches every template. `templates/beamer/talk.tex` mirrors `research-talk`. The repository root has a `templates` link to this skill's `templates/` folder for browsing.

For a poster rather than a deck, use the `academic-poster` skill.

The demo content is neutral (textbook models, made-up placeholders such as `x.xx`). Replace it, and keep a pattern's structure only where the talk needs it. For the reasoning behind the patterns, see the `academic-slide-design` skill.

## Step 0: task list

Turn the steps below into a task list before starting. If the session provides `TaskCreate` and `TaskUpdate`, create one task per step, set it to in progress when you start it, and mark it completed as soon as it is done. If those tools are not available, write the same list in your reply and tick it off there. A step that failed or was skipped is never marked completed; it stays open and is reported. When the deck has no beamer mirror, leave that task out rather than marking it completed.

```
TaskCreate(subject="Choose the template", description="scaffold.mjs --list; --dry-run shows what would be written")
TaskCreate(subject="Name the deck", description="the main file is <name>.qmd: the name the user gave; else one that follows from the title, venue, or course with only one spelling; else ask the user")
TaskCreate(subject="Scaffold the deck", description="scaffold.mjs --out <folder> --name <name>, exit 0; quarto render produces <name>.html")
TaskCreate(subject="Front matter", description="After scaffolding, item 1: title, subtitle, author, institute, date, footer")
TaskCreate(subject="Palette", description="After scaffolding, item 2: the five $deck-* values in the right layer")
TaskCreate(subject="Macros", description="After scaffolding, item 3: every macro in the MathJax block and, with a mirror, the beamer preamble")
TaskCreate(subject="Slide structure and timing", description="After scaffolding, item 4: one ## per slide, # Backup at the end; minutes fit the slot minus a buffer")
TaskCreate(subject="Beamer mirror", description="only with a mirror: titles match in order, XeLaTeX twice, 0 errors and 0 overfull boxes")
TaskCreate(subject="Run slide-qa", description="the slide-qa skill, with its own task list")
```

## Name the deck

The deck's main file is `<name>.qmd`, and it renders to `<name>.html`; the PDF, the handout, and the screenshots take the same name. Name it after what the deck is, so that two decks in a downloads folder, a cloud drive, or an email never share a name:

1. The name the user gave, if they gave one.
2. Otherwise a name that follows from the title, the venue, or the course **and has only one reasonable spelling**: `jscs2026-imputation` for a JSCS 2026 talk on imputation, `W07_記憶` for week 7 of a course whose decks are already named that way.
3. Otherwise ask the user. Two plausible names (the venue or the topic first, an English or a romanised form) count as not knowing; do not pick one.

Use the name as given (a trailing `.qmd` may be included or left out). A name may use letters of any script, digits, `_ - + ( ) @`, full-width parentheses `（ ）`, the middle dots `・ ·`, and dots inside the name, starting with a letter, a digit, or `_` (`W07_記憶`, `W07・記憶（上）`, `JSCS2026-imputation`). Everything else is refused, because it is unsafe in a file name or changes the meaning of `_quarto.yml` (`# , [ ] & ' "` among others): spaces, path separators, a leading `-` or `.`, a trailing dot, Windows device names such as `CON` or `NUL`, and names over 200 bytes. `scaffold.mjs` also refuses to run without `--name` (exit 2) rather than fall back to a default. A refused name's message says which characters were refused; show the user a corrected name and ask before using it. Decks made earlier keep their `talk.*` files and need no renaming; the slide-qa scripts find them the same way.

## Start a deck

```bash
node <this skill>/scripts/scaffold.mjs --out jscs2026 --name jscs2026-imputation             # your default template (research-talk if none)
node <this skill>/scripts/scaffold.mjs --out w03 --name w03-reliability --template lecture --title "第 3 講：信度"
node <this skill>/scripts/scaffold.mjs --out jscs2026 --name jscs2026-imputation --dry-run   # print what would be written; write nothing
node <this skill>/scripts/scaffold.mjs --list                                                # every template and the layer it comes from
cd jscs2026 && quarto render                                                                 # → jscs2026-imputation.html
```

A wrong option exits 2 and names it, before anything is written: an unknown option, one given twice, or a valued option given last, followed by another option, or given a blank value. `--help` or `-h` anywhere prints the usage.

The beamer mirror of `research-talk` is not copied by the script; add it by hand when you want one:

```bash
mkdir jscs2026/beamer && cp <this skill>/templates/beamer/talk.tex jscs2026/beamer/jscs2026-imputation.tex
```

The script prints the main file, which settings files it read, each field's value and the layer it came from, and the theme list. It writes only into a folder that does not exist or is empty, and needs only Node. Exit status: 0 done, 1 refused (settings, template, or folder problem), 2 usage error (including a missing or invalid `--name`).

## Settings: official, personal, project

| Layer | Where | Holds |
|---|---|---|
| official | the chosen template | its own front matter and `_quarto.yml` |
| personal | `~/.claude/.academic-slides/` | `local.json`, `theme.scss`, `templates/<name>/` |
| project | the nearest `.claude/.academic-slides/` above the deck folder, not counting the one in your home folder | the same three |

Fields merge one by one: project over personal over official, with `--template` and `--title` over all three. Only the nearest project folder is read. `local.json` accepts exactly these fields, each a string or `null` (`null` removes the field from the deck); any other field is reported and ignored:

| Field | Becomes |
|---|---|
| `template` | the template to start from |
| `lang` | `lang:` in the main file `<name>.qmd` (`en`, `zh-TW`, …) |
| `author` | `author:` |
| `affiliation` | `institute:` |
| `footer` | `footer:` in `_quarto.yml` |

```jsonc
// ~/.claude/.academic-slides/local.json — your defaults
{ "author": "A. Person", "affiliation": "Some Institute", "lang": "zh-TW", "template": "research-talk" }

// <project>/.claude/.academic-slides/local.json — this project's exceptions
{ "template": "results-report", "author": null, "affiliation": null }
```

Settings values are plain text: `<`, `{`, `[`, `]`, `&`, backslashes, backticks, and control characters (U+0000–U+001F, U+007F) are refused, and `lang` must be a language tag such as `en` or `zh-TW` (Quarto looks it up as a file name), because Quarto reads these values as markdown (links and images would fetch remote addresses; braces would run shortcodes such as `{{< env … >}}`; character references such as `&#123;` and backslash escapes are decoded after the check, so they would rebuild a refused character).

### Theme overrides

A layer's `theme.scss` is copied into the deck as `theme/personal.scss` or `theme/project.scss` and listed after `_theme/deck.scss`. Every variable `deck.scss` sets in `scss:defaults` is `!default` — the five palette colours, the background, body, link and heading colours, the font family, the root and heading sizes, and the heading weight — so an override only names what it changes. Write each value with `!default` too:

```scss
/*-- scss:defaults --*/
$deck-primary: #8b0000 !default;
$font-family-sans-serif: "Noto Serif TC", serif !default;
$presentation-font-size-root: 30px !default;

/*-- scss:rules --*/
.reveal h2 { letter-spacing: .01em; }
.reveal .eyebrow { color: $deck-accent; }
```

Why `!default` in a layer: Quarto compiles the `scss:defaults` of the theme list in reverse, so `theme/project.scss` comes first, then `theme/personal.scss`, then `_theme/deck.scss`. With `!default` the first value set wins, which gives project over personal over official. With a plain assignment the last one wins, so a personal value would silently beat the project's (measured with Quarto 1.10.19, issue #14). `scss:rules` run the other way round, in list order, so a project rule already comes after a personal one and wins.

Inside `scss:defaults` an override cannot refer to a `$deck-*` variable (write `#8b0000`, not `$deck-primary`): Quarto compiles a later file's defaults before `deck.scss` defines them. It rarely needs to: the body, link and heading colours are derived from the palette in `deck.scss`, so changing `$deck-primary` moves them too. In `scss:rules`, which comes after every file's defaults, `$deck-*` can be used freely, as in the `.eyebrow` rule above. A deck's own components (classes the official theme does not have) belong in that `scss:rules` section, so the layer holds only what differs from the official theme.

Mathematics takes the palette too: `\cB`, `\cO`, `\cG`, and `\cP` wrap a term in the classes `deck-b`, `deck-o`, `deck-g`, and `deck-p`, which `deck.scss` colours with `$deck-primary`, `$deck-accent`, `$deck-green`, and `$deck-purple` (issue #14). The beamer mirror has no stylesheet: a layer's palette does not reach it (issue #21), so recolour its four `\definecolor{deck?}{RGB}{…}` lines by hand.

Never copy the whole `deck.scss` into a template or a layer. A template's own `deck.scss` or `_theme/` is ignored with a warning.

### Personal and project templates

`templates/<name>/` in a layer adds a template, or replaces an official one of the same name: project over personal over official, and the script says what it shadowed. Names are lower-case letters, digits, and hyphens. A template needs `talk.qmd` (written into the deck as `<name>.qmd`; a `project.render` entry naming `talk.qmd` is changed to match) and a `_quarto.yml` with one-line `theme:` and `footer:` entries, written in block style as the official templates are: when `project`, `format`, `revealjs`, `render`, or `output-file` is written another way (a flow mapping such as `project: {render: [talk.qmd]}`, a quoted key, an anchor or alias, an escape, or a render value with a comma, such as `- my, talk.qmd`), or a merge key is used, or a file that `metadata-files` lists sets `render` or `output-file` or is not kept beside `_quarto.yml` in the template, or a profile file `_quarto-<name>.yml` in the template sets them (or uses `metadata-files` or a merge key), the script stops with status 1 before writing anything and names the file and line (text inside `|` and `>` block scalars does not count); a template made by copying a finished deck is also stopped with status 1 when it still carries that deck's name (issue #53): a `project.render` entry for a file the template does not have or for a path outside the deck (list `talk.qmd`, files kept in the template, or a glob inside the deck), an `output-file` for the deck's HTML (at the top level, under `format: revealjs:`, or under an extension format such as `clean-revealjs`) other than `talk` or `talk.html` (the scaffold renames those to the deck's name), an `output-file` under an extension format in a profile file or a file `metadata-files` lists (they are copied unchanged), a render list without `talk.qmd`, a glob, or `.` (the main file would never be rendered), an `output-file` for the deck's HTML, `metadata-files`, or a merge key in any YAML block of `talk.qmd`, or an output name, `metadata-files`, or a merge key in a `_metadata.yml` beside it (`output-ext`, `output-dir`, and a project type there are fine); keep `title`, `author`, `institute`, and `lang` on one line each in the front matter, because the script rewrites those lines. Symbolic links inside a template are skipped, and so is a template file on a path the scaffold writes itself (`theme/personal.scss`, `theme/project.scss`, anything under `_theme`) or on a case variant of one (`Theme/Personal.scss` is the same file on a macOS disk), with a warning — for example a template made by copying a finished deck.

### Trust

The project layer is found by walking up from the deck folder, so it can come from a repository you did not write, and rendering a template runs whatever it contains. A project layer's template and `theme.scss` are therefore used only with `--trust-project`. **An agent never passes this flag on its own judgment**: show the user the files the script names, and pass the flag only after the user approves. Reading a template is not a reason to trust it — the text you would be judging was written by whoever wrote the repository. Its `local.json` needs no flag. A project settings folder that belongs to another user is refused, and where the system cannot report ownership, the whole project layer needs `--trust-project`. A `local.json` or `theme.scss` that is itself a symbolic link is refused, as is a template's `talk.qmd` or `_quarto.yml`, and a template folder must resolve inside its layer's `templates/` folder. Links in the folders above those files are followed, so a `.claude/.academic-slides` that is a link is read where it points (only the plain-text settings come through without the flag). Personal and official templates need no flag.

## After scaffolding

1. **Front matter**: `title`, `subtitle`, `author`, `institute`, `date` in `<name>.qmd`; `footer` in `_quarto.yml`. The settings above fill the ones you set; edit the rest by hand. In the beamer file: `\title`, `\author`, `\date`, and the `frame footer`.
2. **Palette**: for every deck, put the five `$deck-*` values in your personal `theme.scss`; for one deck, edit the deck's `theme/personal.scss` (or `theme/project.scss`) when it has one, because a layer override wins over `deck.scss`; otherwise change the five values at the top of the deck's own `_theme/deck.scss` (that copy belongs to the deck). Formulas follow the palette through the colour macros; only the beamer file needs its four `\definecolor{deck?}{RGB}{…}` lines changed to the same RGB values.
3. **Macros**: add any macro the talk uses to the hidden MathJax block and to the beamer preamble under the same name. Never write `#hex` inside a `\newcommand` body; `#` is the parameter character, and every formula that uses the macro breaks.
4. **Slides**: one `##` per slide, `#` for section dividers, and a final `# Backup` section. Everything after `# Backup` (Quarto) or `\appendix` (beamer) is excluded from the density limits and the title comparison. Keep that divider in English in Chinese decks too: `check-density` recognises only `Backup` (issue #9).

## Page, margins and cover

On screen the slide is a page on a dark window. The page is the slide × (1 + `margin`), where `margin` is the revealjs setting in `_quarto.yml` (0.18 in every template): width and height grow by the same factor, so the page stays 16:9 and each side gets about 7.6 % of the page. The PDF page is the same size, so the screen and the PDF have the same margins. The content area is still 1280 by 720, so page heights and font sizes are measured as before (issue #23).

- `_theme/frame.html`, copied by the scaffold like `deck.scss` and included with `include-after-body`, reads the margin and puts the footer, the slide number and the menu button in the page's bottom margin, aligned with the content area. Keep `menu: true`: the menu button opens the deck's slide list.
- To change the margins, change `margin` in `_quarto.yml`; the page, the footer and the PDF follow it. revealjs's own default, 0.1, leaves about 4.5 %.
- The window colour is `$deck-frame-bg` (default `#161616`), which a layer can set in `scss:defaults`; the page takes `$body-bg`.
- A `{.vc}` slide centres its body between the title and the slide's bottom edge, keeping the same 1.1em at the bottom as every other slide; the footer no longer sits on the slide.
- **Cover.** Quarto's title slide, built from `title`, `subtitle`, `author` and `date`, stays as it is. When the first slide must hold something the title slide cannot, such as a version line or a download button, write it yourself and put the page title in `pagetitle:` instead of `title:`, so that Quarto adds no title slide of its own:

  ```markdown
  ## Talk title {.cover}

  [Series · Session]{.eyebrow}

  [Speaker　Institution]{.sub}

  [One sentence on the question this talk answers.]{.lead}
  ```

  The block is centred vertically and left aligned, the eyebrow line moves above the title, and the title size is `$deck-cover-title-size` (default 2.4em).

## Components (Quarto class → beamer counterpart)

| Quarto | beamer | Use |
|---|---|---|
| `::: {.theorem}` + `[Title]{.thm-title}` | `block` | definition, assumption, theorem |
| `::: {.takeaway}` | `\takeaway{}` | one-sentence finding under a result |
| `::: {.punchline}` | `\punchline{}` | section-level conclusion |
| `::: {.algo}` with `<br/>` and `&emsp;` | `\algobox{}` | algorithm |
| `::: {.notation}` + table | `tabular` | symbols with "How it is obtained" |
| `::: {.source}` | `\sourceline{}` | citations only, never file paths |
| `::: {.outline}` + `[1]{.onum}` | `tabular` | outline, section titles only |
| `:::: {.columns .setting-pair}` | two `column`s | design table next to methods-compared table |
| `[x]{.hl-key}` `[x]{.hl-good}` `[x]{.hl-bad}` | `\hlkey` `\hlgood` `\hlbad` | highlight only the numbers you discuss |
| `\cB{}` `\cO{}` `\cG{}` `\cP{}` | same | one colour per object, in formula and notation table |
| `{.roomy-1}` `{.roomy-2}` `{.roomy-3}` on a slide title | `\large` on the frame | sparse slide: body scaled 1.06, 1.12, or 1.18 times |
| `{.vc}` on a slide title | `\vfill` around the body | centre a sparse body between title and footer |

Choose `roomy` and `vc` from the numbers `check-fill.mjs` reports (skill `slide-qa`), not by eye.

## Speaker notes

Every main-body slide carries a notes block with a Purpose and a Script; the Cue is optional:

```markdown
::: {.notes}
**Purpose**: what this slide must achieve. (about 1 min)

**Script**: "the sentences you will say, in your own voice."

**Cue**: what to point at or click; how to answer the likely question.
:::
```

The minutes across all slides should add up to the time slot minus a buffer (for example 45 minutes minus 2). Press `s` in the browser to open the speaker view. You can use other headings, as long as the deck uses one set throughout; the Chinese templates use 目的／講／操作.

## Keeping the beamer mirror in sync

- Quarto is the content master. Edit the deck's `<name>.qmd` (built from `research-talk`) first, then mirror the change in the beamer file.
- Main-body titles must match one to one in order. `check-density.mjs --tex beamer/<name>.tex`, run in the deck folder, reports the first mismatch.
- Compile with XeLaTeX twice (the second run fixes page numbers). Require 0 errors and 0 overfull boxes. Fix overfull frames with `\small`, `\footnotesize`, or `\resizebox{\linewidth}{!}{…}` on tables, never by deleting content that the Quarto deck has.
- If the project lives in a cloud-synced folder (Dropbox, iCloud), copy it to a local temporary folder, compile there, and copy the PDF back. Sync clients can corrupt auxiliary files mid-compile.
- The beamer template uses the metropolis theme. If it is not installed, `\usetheme{metropolis}` fails; install it (`tlmgr install beamertheme-metropolis`) or switch to another theme and keep the macros.

## After every round of edits

Run the checks in the `slide-qa` skill: layout, MathJax, density with the title comparison, and fill. Then look at the screenshots.

## A deck made earlier

A deck keeps the copy of the theme it was created with: `_theme/deck.scss`, or `theme/deck.scss` in a deck made before version 0.2.0. A later fix to the plugin's theme (the PDF print rules from issue #5, the table bottom rule and `.vc` centring from issue #8, the overridable defaults, formula colour classes and `.vc` table margins from issue #14, the page, the cover and `_theme/frame.html` from issue #23) does not reach it. A deck made before 0.4.0 has no `_theme/frame.html` and no `margin` line; copying the new `deck.scss` alone draws a page while the footer stays against the window, so copy `frame.html` and add the `margin` and `include-after-body` lines from a template's `_quarto.yml` as well. A deck made before 0.3.0 keeps its `\definecolor` macros, which still work; if you copy the new `\class` macros into such a deck, copy the `.deck-b` … `.deck-p` rules from the theme too, or the formulas lose their colour without any error; copy the rules from this skill's `templates/quarto/_theme/deck.scss`. Issue #10 tracks a command that does this.
