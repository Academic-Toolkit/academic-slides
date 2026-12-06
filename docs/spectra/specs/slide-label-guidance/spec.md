# slide-label-guidance Specification

## Purpose

The `academic-slide-design` skill tells authors when a bold lead-in label, a section heading or a slide title earns its place, so that slides and posters do not repeat the first words of a sentence in bold before the sentence. It also routes poster text through the `perspective-writer` skill before the text is final.

## Requirements

### Requirement: Labels and headings stay only when the reader needs them

The file `plugins/academic-slides/skills/academic-slide-design/references/layout-rules.md` SHALL contain a rule, with a one-line reason, stating that a bold lead-in label on a list item, a section heading or a slide title is kept only when the reader needs it to understand the text: when the text names it again later (an assumption tag such as (NC), a numbered step), or when the heading says what follows. The rule SHALL state that a label or heading that only repeats the first words of its text is removed and the item opens with a full sentence. The rule SHALL give one violating example and one compliant example, both constructed and not taken from a real talk. The ten rules in `plugins/academic-slides/skills/academic-slide-design/SKILL.md` SHALL point to this rule.

#### Scenario: Rule and examples present

- **WHEN** a reader opens references/layout-rules.md
- **THEN** a row states the lead-in label and heading rule, its reason, a violating example whose label repeats the sentence's first words, and a compliant example that opens with a full sentence

##### Example: layout rules state the label and heading rule with examples

#### Scenario: Ten rules point to the rule

- **WHEN** a reader reads the ten rules in SKILL.md
- **THEN** one of them names lead-in labels and headings and points to references/layout-rules.md

##### Example: the ten rules point to the label rule

---
### Requirement: Poster text goes to perspective-writer before it is final

The task list in `plugins/academic-slides/skills/academic-slide-design/SKILL.md` SHALL contain a step that applies only when the work is a poster: before the poster text is final, send the text, not the layout, to the `perspective-writer` skill, review its suggestions and apply only the ones the author accepts. The step SHALL state that a slide deck does not take this step, and that when `perspective-writer` is not installed the step is reported as skipped rather than left out silently.

#### Scenario: Poster-only step in the task list

- **WHEN** the skill is used for a poster
- **THEN** its task list holds a step that calls perspective-writer with the poster text before the text is final, and the step says decks skip it

##### Example: poster task list sends the text to perspective-writer

#### Scenario: Suggestions reviewed, missing skill reported

- **WHEN** a reader reads the poster step
- **THEN** it says the suggestions are reviewed and only accepted ones applied, and that a missing perspective-writer is reported as a skipped step

##### Example: poster step reviews suggestions and reports a missing skill
