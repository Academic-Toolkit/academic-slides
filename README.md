# academic-slides

A Claude Code plugin for research-talk and lecture slides that a seminar audience can read. It has four skills:

| Skill | What it gives the agent |
|---|---|
| `academic-slide-design` | Principles: what a result slide must show, readable mathematics with colored braces, layout and typography rules (each with its reason), table highlighting, simulation and evidence slides, speaker notes, and a pre-delivery checklist. |
| `slide-deck-scaffold` | Four Quarto revealjs templates on one shared theme — research talk, short talk, results report (Traditional Chinese), lecture (Traditional Chinese) — with palette variables, theorem/takeaway/notation/outline/setting-pair components, booktabs table rules, and sparse-slide scaling and centring; a scaffold script that merges personal and project settings; and a beamer mirror of the research talk. |
| `academic-poster` | A one-page conference poster (A0, A1, A2; portrait or landscape) from a Quarto HTML template, printed to PDF only when it fits — otherwise the build reports how many mm it is too tall and writes nothing — plus type sizes measured per region, short last lines to cut, trial sets of type sizes, and a PDF gate (one page, paper size, embedded fonts, a build record that ties the PDF to its sources). |
| `slide-qa` | Node + Playwright checks: content cut or hidden by the footer (on screen and in the PDF print view), equations or tables past the right edge, titles on two lines, sparse slides, words and bullets per slide, MathJax errors (including undefined macros), Quarto–beamer title correspondence, and PDF export. |

## Install

This repository is private. Installing requires GitHub access to `Academic-Toolkit/academic-slides` (for example through `gh auth login`).

```
/plugin marketplace add Academic-Toolkit/academic-slides
/plugin install academic-slides@academic-slides
```

## Requirements

| Tool | Needed for | Tested version |
|---|---|---|
| Quarto | rendering the revealjs deck | 1.10.19 |
| Node | the scaffold and `slide-qa` scripts | 26.3 (18 or later should work) |
| Playwright + Chromium | the `slide-qa` scripts: `npm i -D playwright && npx playwright install chromium` | 1.59.1 |
| XeLaTeX + metropolis | the optional beamer mirror | TeX Live 2026 |
| XeLaTeX + poppler (`pdfinfo`, `pdftoppm`) | `slide-qa/handout.mjs` A4 handouts, and looking at PDF pages | TeX Live 2026; poppler 26.06 |

## Quick start

```bash
SKILLS=~/.claude/plugins/marketplaces/academic-slides/plugins/academic-slides/skills   # or this repo's plugins/academic-slides/skills
node $SKILLS/slide-deck-scaffold/scripts/scaffold.mjs --out jscs2026 --name jscs2026-imputation --template research-talk
cd jscs2026 && quarto render    # → jscs2026-imputation.html

node $SKILLS/slide-qa/scripts/check-layout.mjs --shots        # screenshots in qa/
node $SKILLS/slide-qa/scripts/check-mathjax.mjs
node $SKILLS/slide-qa/scripts/check-density.mjs
node $SKILLS/slide-qa/scripts/check-fill.mjs
node $SKILLS/slide-qa/scripts/export-pdf.mjs
node $SKILLS/slide-qa/scripts/handout.mjs                    # A4 handout: 2 × 2; --portrait for 3 rows × 2 columns
node $SKILLS/academic-poster/scripts/new-poster.mjs --out jscs2026-poster --name jscs2026-poster --paper A0   # then: cd jscs2026-poster && sh build.sh
```

`--name` names the deck's main file (`<name>.qmd`): name it after the deck's content. The slide-qa scripts run in the deck folder and find the deck's file there, so they need no file name.

In practice you rarely run these by hand. Ask the agent to start a deck, review a slide, or check the deck before a talk, and the matching skill loads.

## Templates and settings

The templates live in `plugins/academic-slides/skills/slide-deck-scaffold/templates/`, which the repository root links as `templates/` so you can browse them (the link only helps when reading the repository; the installed plugin reads its own folder):

| Template | Language | For |
|---|---|---|
| `research-talk` | English | methods talk with models, a theorem, a simulation, a backup proof (default) |
| `short-talk` | English | 10–15 minute conference talk |
| `results-report` | Traditional Chinese | results in tables, no mathematics |
| `lecture` | Traditional Chinese | a class: objectives, definition, worked example, in-class question, recap |

`templates/quarto/_theme/deck.scss` is the only stylesheet, and `_theme/frame.html` places the footer, slide number and menu button on the page (the slide is shown as a 16:9 page with margins on a dark window; `margin` in `_quarto.yml` sets the margins on screen and in the PDF); a template folder holds just `_quarto.yml` and `talk.qmd` (written into a new deck as `<name>.qmd`).

`scaffold.mjs` merges three layers field by field — project over personal over official:

- **personal**: `~/.claude/.academic-slides/` with `local.json` (`template`, `lang`, `author`, `affiliation`, `footer`), `theme.scss` (theme overrides: palette, fonts, sizes, and your own components; every `scss:defaults` value of the official theme can be overridden; write values with `!default` so that project beats personal), and `templates/<name>/` (your own templates);
- **project**: the nearest `.claude/.academic-slides/` above the deck folder, for one project's exceptions (`"author": null` removes the author line). Its template and `theme.scss` are used only with `--trust-project`, because that folder may come from a repository you did not write.

Details, including what a personal template must contain, are in `slide-deck-scaffold/SKILL.md`.

## Layout of this repository

```
.claude-plugin/marketplace.json
plugins/academic-slides/
├── .claude-plugin/plugin.json
└── skills/
    ├── academic-slide-design/   SKILL.md, references/
    ├── slide-deck-scaffold/     SKILL.md, scripts/scaffold.mjs,
    │                            templates/quarto/{_theme,research-talk,short-talk,results-report,lecture}/,
    │                            templates/beamer/
    ├── slide-qa/                SKILL.md, scripts/, references/fix-table.md
    └── academic-poster/         SKILL.md, scripts/ (new-poster, print-poster, check-pdf, measure-type,
                                 check-lines, try-sizes), templates/poster/
templates -> plugins/academic-slides/skills/slide-deck-scaffold/templates
tests/                           scaffold tests and template render tests (not shipped)
package.json                     development dependency (Playwright) for the tests
docs/spectra/                    planning artifacts (Spectra)
```

## Development

```bash
npm install                 # Playwright for the render tests
npm test                    # scaffold tests (node:test)
npm run test:render         # scaffold, render, and check every template (needs Quarto)
```

## Where this came from

The rules and scripts were distilled from preparing a 2026 statistics job talk through many review rounds. Design ideas also draw on Jesse M. Shapiro's "How to Give an Applied Micro Talk" and Simon Mongey's quantitative macroeconomics lecture slides. The density checker was ported from a Python script; on the original talk it produces line-for-line identical output. No talk content, data, or figures are included.
