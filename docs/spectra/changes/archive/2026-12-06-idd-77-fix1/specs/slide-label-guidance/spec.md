## MODIFIED Requirements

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
