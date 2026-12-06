## Problem

The first verify round of #77 found defects in `check-labels.mjs` and in the new guidance text (report: https://github.com/Academic-Toolkit/academic-slides/issues/77#issuecomment-7458329781, rows 1–26). Among them: a deck whose front matter ends with `...` is discarded whole; a class written as an attribute value hides visible content while `::: notes` without braces is read; CRLF lines are missed; a directory given as the deck crashes with exit 1; a label's continuation lines are not compared and a repeat in a later sentence is marked; a heading's lookahead removes a bold word from a prose line and reaches into the next slide. The poster step says to apply whatever perspective-writer finds.

## Root Cause

The script reads lines with a few regular expressions that cover the shapes in the first fixtures only: classes are found by searching the raw attribute text, the front matter and fence rules accept one form each, a list item is one physical line, and the spec's "next line" for a heading did not say where the heading's text ends.

## Proposed Solution

State the reading rules in the spec and implement them: LF or CRLF lines; front matter ended by `---` or `...`; a fence closed only by a bare fence line; div classes read as `.`-prefixed tokens in braces or the bare word; item text including indented continuation lines, cut at the end of its first sentence; heading text stopping at the next heading, with a list item's marker and label removed but a prose line kept as it is; markup removed before the first content word; Unicode word rules; beamer optional arguments, overlays, one level of nested braces, verbatim environments and display math; a path that is not a file exits 2. Reword the poster step so the suggestions are reviewed and a missing skill is reported.

## Non-Goals

- Quarto indented code blocks (#79) and the same `::: notes` gap in `check-density.mjs` (#78).
- Any change to other checks or their exit codes.

## Success Criteria

Each new Example has a marked test that fails on the round-1 code and passes after the fix; the four existing marked tests assert what their Example states; `npm test` passes.

## Impact

- Affected specs: slide-label-check, slide-label-guidance
- Affected code:
  - Modified: plugins/academic-slides/skills/slide-qa/scripts/check-labels.mjs, tests/check-labels.test.mjs, tests/label-guidance.test.mjs, tests/fixtures/labels/deck.qmd, tests/fixtures/labels/deck.tex, plugins/academic-slides/skills/academic-slide-design/SKILL.md, plugins/academic-slides/skills/academic-slide-design/references/layout-rules.md, plugins/academic-slides/skills/slide-qa/SKILL.md, plugins/academic-slides/skills/slide-qa/references/fix-table.md, plugins/academic-slides/.claude-plugin/plugin.json, .claude-plugin/marketplace.json
  - New: tests/fixtures/labels/edge.qmd, tests/fixtures/labels/edge-divs.qmd, tests/fixtures/labels/edge-items.qmd, tests/fixtures/labels/edge-dots.qmd, tests/fixtures/labels/edge.tex
