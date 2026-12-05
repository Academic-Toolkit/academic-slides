#!/usr/bin/env node
// List the paragraphs of two or more lines whose last line holds only a few characters (issue #68). In Chinese and Japanese the line
// width is fixed, so two or three extra characters cost a whole line (13–16 mm at body size on A0). Shortening
// such a paragraph by those few characters removes the line; shortening a paragraph whose last line is full
// changes nothing. This list says where a cut buys height.
//
// Lines are found from the boxes the browser actually laid out (Range.getClientRects), character by character,
// in print media at the paper size. Ruby text (rt) and SVG text are not counted.
import { existsSync } from 'node:fs';
import { options, paperSize, chromium, openPoster, round1, UsageError } from './_poster.mjs';

const HELP = `Usage: node check-lines.mjs --html poster.html [--paper A0] [--orientation portrait] [--max 4] [--json]
  --max   report a paragraph when its last line has at most this many characters (default 4)
Exit status: 0 none found, 1 at least one found, 2 usage error, 3 the HTML or Playwright is missing.`;

const opt = options(HELP, { html: 'text', paper: 'text', orientation: 'text', max: { min: 1, max: 100 }, json: 'flag' });
if (!opt.has('html')) { console.error('--html is required (see --help)'); process.exit(2); }
let size;
try { size = paperSize(opt.get('paper', 'A0'), opt.get('orientation', 'portrait')); } catch (e) { if (e instanceof UsageError) { console.error(e.message); process.exit(2); } throw e; }
if (!existsSync(opt.get('html'))) { console.error(`HTML not found: ${opt.get('html')}`); process.exit(3); }
const max = opt.get('max', 4);

const browser = await (await chromium()).launch();
let found;
try {
  const page = await openPoster(browser, opt.get('html'), size);
  found = await page.evaluate((maxChars) => {
    const poster = document.querySelector('.poster');
    if (!poster) return null;
    const mm = (px) => (px / 96) * 25.4;
    const SEL = 'p, li, td, th, figcaption, dd, blockquote, .note, .key';
    // Every block, counting only its own text: a list item's own words, not those of a list nested in it.
    const blocks = [...poster.querySelectorAll(SEL)].filter((b) => !b.closest('svg'));
    const out = [];
    for (const b of blocks) {
      const lines = [];
      const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (n.parentElement.closest('rt, svg') || n.parentElement.closest(SEL) !== b ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
      const range = document.createRange();
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent;
        for (let i = 0; i < text.length; i++) {
          if (/\s/.test(text[i])) continue;
          const isHigh = text.charCodeAt(i) >= 0xd800 && text.charCodeAt(i) <= 0xdbff;
          range.setStart(n, i);
          range.setEnd(n, i + (isHigh ? 2 : 1));
          const r = range.getClientRects()[0];
          if (isHigh) i++;
          if (!r || r.width === 0) continue;
          // Same line = the boxes overlap vertically by more than half a line and continue to the right; text
          // that moves back to the left at the same height is the next column.
          const last = lines.at(-1);
          const same = last && r.top < last.bottom - last.height / 2 && r.bottom > last.top + last.height / 2 && r.left >= last.left - 1;
          if (same) { last.chars++; last.bottom = Math.max(last.bottom, r.bottom); last.left = r.left; }
          else lines.push({ top: r.top, bottom: r.bottom, height: r.height, left: r.left, chars: 1 });
        }
      }
      if (lines.length >= 2 && lines.at(-1).chars <= maxChars) {
        const sec = b.closest('.sec')?.querySelector('.bar')?.textContent.trim() || '';
        out.push({
          section: sec.slice(0, 30), start: b.textContent.trim().replace(/\s+/g, ' ').slice(0, 24),
          lines: lines.length, lastLineChars: lines.at(-1).chars,
          lineMm: mm(lines.at(-1).top > lines.at(-2).top ? lines.at(-1).bottom - lines.at(-2).bottom : lines.at(-1).bottom - lines.at(-1).top),
        });
      }
    }
    return out;
  }, max);
} finally {
  await browser.close();
}
if (!found) { console.error('no .poster element in the HTML'); process.exit(3); }
if (opt.has('json')) console.log(JSON.stringify(found, null, 2));
else if (!found.length) console.log(`✓ no paragraph ends with a line of ${max} characters or fewer`);
else {
  console.log(`${found.length} paragraph(s) end with a short line; cutting that many characters saves the line height:`);
  console.log('| section | starts with | lines | last line | saves |\n|---|---|---:|---:|---:|');
  for (const f of found) console.log(`| ${f.section} | ${f.start}… | ${f.lines} | ${f.lastLineChars} chars | ${round1(f.lineMm)} mm |`);
}
process.exit(found.length ? 1 : 0);
