#!/usr/bin/env node
// Measure the type sizes actually printed on the poster, by region (issue #68). Walks every text node inside
// .poster in print media and reports, per region, each size in pt and how many characters are set in it.
// Text inside an SVG is converted from viewBox units to its printed size with the vertical scale of the element's
// screen transform: a font-size of 8.4 in a viewBox 800 units wide drawn 700 mm wide (uniform scale) prints at
// 8.4 × (700 mm / 800) — the raw computed value is not the printed size. Text that does not print (hidden by an
// ancestor, SVG <title>, <desc>, <defs>) is not counted.
import { existsSync } from 'node:fs';
import { options, paperSize, chromium, openPoster, UsageError } from './_poster.mjs';

const HELP = `Usage: node measure-type.mjs --html poster.html [--paper A0] [--orientation portrait] [--json]
Regions: venue, title, subtitle, authors, affiliation, section heading, body, table, caption, note, figure (SVG),
references, contact, ruby; a block can name its own region with data-region="…".
Exit status: 0 measured, 2 usage error, 3 the HTML or Playwright is missing, or no .poster element.`;

const opt = options(HELP, { html: 'text', paper: 'text', orientation: 'text', json: 'flag' });
if (!opt.has('html')) { console.error('--html is required (see --help)'); process.exit(2); }
let size;
try { size = paperSize(opt.get('paper', 'A0'), opt.get('orientation', 'portrait')); } catch (e) { if (e instanceof UsageError) { console.error(e.message); process.exit(2); } throw e; }
if (!existsSync(opt.get('html'))) { console.error(`HTML not found: ${opt.get('html')}`); process.exit(3); }

const browser = await (await chromium()).launch();
let rows;
try {
  const page = await openPoster(browser, opt.get('html'), size);
  rows = await page.evaluate(() => {
    const poster = document.querySelector('.poster');
    if (!poster) return null;
    const REGIONS = [
      ['[data-region]', (e) => e.dataset.region],
      ['rt', () => 'ruby'],
      ['.head .title', () => 'title'], ['.head .subtitle', () => 'subtitle'], ['.head .authors', () => 'authors'],
      ['.head .affil', () => 'affiliation'], ['.head .venue', () => 'venue'], ['.head', () => 'title area'],
      ['.foot .refs', () => 'references'], ['.foot', () => 'footer'], ['.mail', () => 'contact'],
      ['svg', () => 'figure (SVG)'], ['.bar', () => 'section heading'], ['.cap, figcaption, caption', () => 'caption'],
      ['.note', () => 'note'], ['table', () => 'table'],
    ];
    const regionOf = (el) => {
      let best = null;
      for (const [sel, name] of REGIONS) {
        const hit = el.closest(sel);
        if (hit && poster.contains(hit) && (!best || best.hit.contains(hit) && best.hit !== hit)) best = { hit, name: name(hit) };
      }
      return best ? best.name : 'body';
    };
    // SVG text: the printed size is the font-size times the vertical scale of the element's screen transform
    // (the length of the transformed y axis), so a drawing stretched only sideways keeps its type size.
    const printedPx = (el) => {
      const px = parseFloat(getComputedStyle(el).fontSize);
      if (el instanceof SVGElement && el.getScreenCTM) {
        const m = el.getScreenCTM();
        if (m) return px * Math.hypot(m.c, m.d);
      }
      return px;
    };
    const printed = (el) => !el.closest('title, desc, defs, metadata, style, script')
      && (el.checkVisibility ? el.checkVisibility({ checkVisibilityCSS: true }) : getComputedStyle(el).visibility !== 'hidden');
    const acc = new Map();
    const walker = document.createTreeWalker(poster, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const chars = [...n.textContent.replace(/\s+/g, '')].length;
      if (!chars) continue;
      const el = n.parentElement;
      if (!printed(el)) continue;
      const pt = Math.round(printedPx(el) * 0.75 * 10) / 10;
      const region = regionOf(el);
      const key = `${region}\u0000${pt}`;
      acc.set(key, { region, pt, chars: (acc.get(key)?.chars || 0) + chars });
    }
    return [...acc.values()];
  });
} finally {
  await browser.close();
}
if (!rows) { console.error('no .poster element in the HTML'); process.exit(3); }
rows.sort((a, b) => b.pt - a.pt || a.region.localeCompare(b.region));
if (opt.has('json')) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  console.log('| region | size (pt) | characters |\n|---|---:|---:|');
  for (const r of rows) console.log(`| ${r.region} | ${r.pt} | ${r.chars} |`);
}
