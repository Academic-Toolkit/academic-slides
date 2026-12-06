## 1. Tests first

- [ ] 1.1 Add tests/fixtures/labels/edge2.tex and tests/fixtures/labels/edge2.qmd and marked tests in tests/check-labels.test.mjs: spec-example: slide-label-check / a line break with spacing is not display math; spec-example: slide-label-check / a label followed directly by its text is listed; spec-example: slide-label-check / a starred verbatim environment ends at its own end tag. Tighten the tests of round-2 row 18 and remove temporary folders after each test (row 20). Run node --test tests/check-labels.test.mjs tests/label-guidance.test.mjs and see the new tests fail.

## 2. Script and documentation

- [ ] 2.1 Fix check-labels.mjs for round-2 rows 1–3, 5–17 and 21; restore the heading refer-back case in rule 6 of academic-slide-design SKILL.md (row 4) and reword the unmarked-label row of slide-qa's fix-table.md (row 19). All tests pass and npm test passes.
