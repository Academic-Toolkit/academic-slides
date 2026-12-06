## Problem

The second verify round of #77 (https://github.com/Academic-Toolkit/academic-slides/issues/77#issuecomment-7458600782) re-ran three defects that hide or drop deck content: a LaTeX line break with spacing (`\\[2pt]`) is read as display math and the rest of the beamer file is skipped; a bold label followed by text without a space, as Chinese is written, is not listed; `\begin{verbatim*}` is never closed. Rows 5–21 of the same report are smaller reading errors, and rule 6 lost the refer-back case for headings.

## Root Cause

The display-math opener matched `\[` without checking for a preceding backslash; the bold-label pattern required a space after the closing delimiter; the verbatim end tag dropped the star. The other rows are similar gaps in single regular expressions.

## Proposed Solution

Add three Examples to the existing requirement, test them first, and fix the script for rows 1–3 and 5–17, 21. Restore the heading refer-back case in rule 6, reword the fix table, tighten the four tests of row 18 and clean up temporary folders.

## Non-Goals

- Block-level reading (#79, #80).

## Success Criteria

The three new Examples have marked tests that fail before the fix and pass after; `npm test` passes.

## Impact

- Affected specs: slide-label-check
- Affected code:
  - Modified: plugins/academic-slides/skills/slide-qa/scripts/check-labels.mjs, tests/check-labels.test.mjs, tests/label-guidance.test.mjs, tests/fixtures/labels/edge-dots.qmd, plugins/academic-slides/skills/academic-slide-design/SKILL.md, plugins/academic-slides/skills/slide-qa/references/fix-table.md
  - New: tests/fixtures/labels/edge2.tex, tests/fixtures/labels/edge2.qmd
