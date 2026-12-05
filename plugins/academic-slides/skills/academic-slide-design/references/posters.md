# Posters

A poster is read standing, from one to two metres, by someone who chose to stop. It has one page, so every rule
about fitting is a rule about what to leave out. The `academic-poster` skill has the template and the tools that
measure what is said here.

## Type sizes

The ranges below are general guidance for A0 that **has not yet been measured** at reading distance in front of a
printed poster. Treat them as a starting point and adjust after the first print. On A1 multiply by about 0.7.

| Text | A0 size | Notes |
|---|---|---|
| Title | 85–110 pt | one or two lines |
| Authors | 36–44 pt | affiliations about 28 pt |
| Section heading | 30–36 pt | |
| Body and lead text | 26–32 pt | lead (the question, the conclusion) one step above the body |
| Tables | body − 1 pt or more | the main result table should not be smaller than the body |
| Figure text, captions | at least 22 pt | measure SVG text at its printed size |
| References | 12–16 pt | read up close |

Measure before deciding (`measure-type.mjs`): the problem is often not "everything is too small" but one region —
typically the main table — set a step below the body.

## Never shrink to fit

When the content does not fit, do one of three things: write shorter, split, or change the layout. Do not shrink the
body type, the table type or the margins to make it fit; a poster that fits only at 22 pt body is a poster with too
much on it.

Where to cut, in order of what it buys:

1. **Short last lines.** In Chinese and Japanese the line width is fixed: two or three extra characters cost a whole
   line, 13–16 mm at body size on A0. Cutting those characters removes the line; cutting a paragraph from two and a
   half lines to two and a bit changes nothing. `check-lines.mjs` lists them.
2. **Table rows that say almost the same thing.** Merge them, and widen a column whose cells wrap needlessly.
3. **References.** Shrink them last; they are for the reader who leans in.

## Enlarging

Enlarge in this order: the main table and the body, then captions and notes, the references last. Half a point can
add a line to several paragraphs at once, so the height grows in steps, not in proportion. Try a few sets with
`try-sizes.mjs` and keep the largest that fits.

## Structure

- Title area, then sections top to bottom, then the footer (references and the generative-AI disclosure). The footer
  sits at the bottom, so the space left is the gap above it.
- Each section opens with its question or its conclusion in one sentence, labelled (premise, problem, aim; method,
  result).
- An example that appears in a figure and in a table sits in the same category in both.
- One colour family (the template uses blue, black and white); colour marks structure, not decoration.
