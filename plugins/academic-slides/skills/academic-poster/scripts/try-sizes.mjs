#!/usr/bin/env node
// Try several sets of type sizes and report, for each, whether the poster still fits (issue #68).
// Enlarging a region by half a point often adds a line to several paragraphs at once, so the height does not grow
// in proportion and has to be tried. Each --set overrides the template's size variables (--fs-body, --fs-table, …)
// on the rendered HTML and measures it the same way print-poster.mjs does. No file is written; copy the set you
// choose into poster.css and run the build.
import { existsSync } from 'node:fs';
import { options, paperSize, chromium, openPoster, measure, fitProblems, round1, UsageError } from './_poster.mjs';

const HELP = `Usage: node try-sizes.mjs --html poster.html [--paper A0] [--orientation portrait] --set "body=26.5,table=25" [--set …]
  --set   comma-separated name=pt pairs; each name is a size variable of poster.css without the --fs- prefix
          (body, lead, table, caption, note, refs, …). Give --set once per combination to try.
Prints one line per set: the free space above the footer, or how far it runs over.
Exit status: 0 at least one set fits, 1 none fits, 2 usage error (including an unknown variable),
3 the HTML or Playwright is missing.`;

const opt = options(HELP, { html: 'text', paper: 'text', orientation: 'text', set: 'list' });
if (!opt.has('html') || !opt.has('set')) { console.error('--html and at least one --set are required (see --help)'); process.exit(2); }
const paper = opt.get('paper', 'A0');
const orientation = opt.get('orientation', 'portrait');
let size;
try { size = paperSize(paper, orientation); } catch (e) { if (e instanceof UsageError) { console.error(e.message); process.exit(2); } throw e; }
if (!existsSync(opt.get('html'))) { console.error(`HTML not found: ${opt.get('html')}`); process.exit(3); }

const sets = opt.get('set').map((raw) => {
  const pairs = raw.split(',').map((s) => s.trim()).filter(Boolean).map((p) => {
    const m = p.match(/^([a-z][a-z0-9-]*)=(\d+(?:\.\d+)?)$/);
    if (!m) { console.error(`--set "${raw}": "${p}" is not name=points (for example body=26.5)`); process.exit(2); }
    const pt = Number(m[2]);
    if (pt < 4 || pt > 400) { console.error(`--set "${raw}": ${m[1]}=${m[2]} is outside 4–400 pt`); process.exit(2); }
    return [m[1], pt];
  });
  if (!pairs.length) { console.error(`--set "${raw}" names no size`); process.exit(2); }
  return { raw, pairs };
});

const browser = await (await chromium()).launch();
let anyFits = false;
try {
  const page0 = await openPoster(browser, opt.get('html'), size);
  const known = await page0.evaluate((names) => names.filter((n) => getComputedStyle(document.documentElement).getPropertyValue(`--fs-${n}`).trim() === ''),
    [...new Set(sets.flatMap((s) => s.pairs.map(([n]) => n)))]);
  await page0.close();
  if (known.length) {
    console.error(`unknown size variable(s): ${known.map((n) => `--fs-${n}`).join(', ')} (poster.css defines the --fs-* variables in :root)`);
    process.exit(2);
  }
  for (const s of sets) {
    const css = `:root { ${s.pairs.map(([n, pt]) => `--fs-${n}: ${pt}pt !important;`).join(' ')} }`;
    const page = await openPoster(browser, opt.get('html'), size, css);
    const m = await measure(page);
    await page.close();
    if (m.missing) { console.error('no .poster element in the HTML'); process.exit(3); }
    const label = s.pairs.map(([n, pt]) => `${n} ${pt}`).join('  ');
    const problems = fitProblems(m, paper, size, orientation);
    if (problems.length) console.log(`${label.padEnd(40)} → ✗ ${problems.join('; ')}`);
    else { anyFits = true; console.log(`${label.padEnd(40)} → fits, ${round1(m.free)} mm free`); }
  }
} finally {
  await browser.close();
}
process.exit(anyFits ? 0 : 1);
