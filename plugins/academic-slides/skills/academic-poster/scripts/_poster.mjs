// Shared helpers for the academic-poster scripts (issue #68): paper sizes, option parsing, loading Playwright,
// opening a rendered poster in print media, measuring whether it fits, the source digest, and inspecting a PDF
// with poppler. Every script that measures goes through openPoster() and measure(), so the fit check, the trial
// sizes and the print all see the same page: print media, the paper size injected from one place, fonts and
// images loaded.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PAPERS = { A0: [841, 1189], A1: [594, 841], A2: [420, 594] };
const PX_PER_MM = 96 / 25.4;

export function paperSize(paper, orientation) {
  if (!Object.hasOwn(PAPERS, paper)) throw new UsageError(`--paper must be one of ${Object.keys(PAPERS).join(', ')} (got "${paper}")`);
  if (orientation !== 'portrait' && orientation !== 'landscape') {
    throw new UsageError(`--orientation must be portrait or landscape (got "${orientation}")`);
  }
  const [short, long] = PAPERS[paper];
  return orientation === 'portrait' ? { w: short, h: long } : { w: long, h: short };
}

export const round1 = (x) => Math.round(x * 10) / 10;

export class UsageError extends Error {}

// Options are read in order against a spec: name → 'text' | 'flag' | 'list' (repeatable, collected) | number rule
// { min, max, integer }. An unknown option, a missing value, a repeated non-list option, or a bad number is a
// usage error (exit 2).
export function parseOptions(argv, spec) {
  const given = new Map();
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) throw new UsageError(`unexpected argument "${token}" (see --help)`);
    const name = token.slice(2);
    if (!Object.hasOwn(spec, name)) throw new UsageError(`unknown option ${token} (see --help)`);
    const kind = spec[name];
    if (kind === 'flag') {
      if (given.has(name)) throw new UsageError(`${token} is given more than once`);
      given.set(name, true);
      continue;
    }
    const raw = argv[i + 1];
    if (raw === undefined || raw.startsWith('--') || raw.trim() === '') throw new UsageError(`${token} needs a value`);
    i++;
    if (kind === 'list') {
      given.set(name, [...(given.get(name) || []), raw]);
      continue;
    }
    if (given.has(name)) throw new UsageError(`${token} is given more than once`);
    if (typeof kind === 'object') {
      const v = Number(raw);
      if (!Number.isFinite(v) || v < kind.min || (kind.max !== undefined && v > kind.max) || (kind.integer && !Number.isInteger(v))) {
        throw new UsageError(`${token} must be ${kind.integer ? 'a whole number' : 'a number'} from ${kind.min} to ${kind.max ?? '∞'} (got "${raw}")`);
      }
      given.set(name, v);
    } else {
      given.set(name, raw);
    }
  }
  return { get: (n, d) => (given.has(n) ? given.get(n) : d), has: (n) => given.has(n) };
}

export function options(help, spec) {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(help);
    process.exit(0);
  }
  try {
    return parseOptions(argv, spec);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(e.message);
    process.exit(2);
  }
}

// Playwright is looked up next to the script, then in the current folder, then in the global node_modules,
// so a poster folder made by new-poster.mjs works with `npm i -D playwright` in that folder or a global install.
export async function chromium() {
  const tries = [
    () => import('playwright'),
    () => import(pathToFileURL(createRequire(path.join(process.cwd(), 'noop.js')).resolve('playwright')).href),
    () => {
      const root = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
      return import(pathToFileURL(createRequire(path.join(root, 'noop.js')).resolve('playwright')).href);
    },
  ];
  for (const t of tries) {
    try {
      const m = await t();
      return (m.chromium || m.default.chromium);
    } catch { /* next */ }
  }
  console.error('Playwright not found. Install with: npm i -D playwright && npx playwright install chromium');
  process.exit(3);
}

// Open the poster HTML at the paper size, in print media, with the paper size injected as the @page size and as
// the --paper-w / --paper-h variables that poster.css sizes .poster with. `extraCss` is applied last (trial sizes).
// Requests that fail (a missing image, a print-only background) are recorded on page.posterFailed; the wait
// after switching to print media lets print-only resources load before anything is measured.
export async function openPoster(browser, htmlPath, { w, h }, extraCss = '') {
  const page = await browser.newPage({ viewport: { width: Math.round(w * PX_PER_MM), height: Math.round(h * PX_PER_MM) } });
  page.posterFailed = [];
  page.on('requestfailed', (r) => page.posterFailed.push(r.url()));
  page.on('response', (r) => { if (r.status() >= 400) page.posterFailed.push(r.url()); });
  await page.goto(pathToFileURL(path.resolve(htmlPath)).href, { waitUntil: 'load' });
  await page.emulateMedia({ media: 'print' });
  await page.addStyleTag({
    content: `@page { size: ${w}mm ${h}mm; margin: 0; }\n:root { --paper-w: ${w}mm; --paper-h: ${h}mm; }\n${extraCss}`,
  });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode().catch(() => null)));
  });
  return page;
}

// What fits and what does not. Lengths in mm. `over` is how far the content runs past the bottom of .poster;
// `free` is the gap above the footer (.foot), or below the last block when there is no footer; `offset` is how
// far .poster sits from the page origin; `wide` lists boxes that reach outside the box that contains them (a
// figure spilling into the next column, a table wider than its section); `broken` lists images that did not load.
export async function measure(page) {
  const m = await page.evaluate(() => {
    const mm = (px) => (px / 96) * 25.4;
    const poster = document.querySelector('.poster');
    if (!poster) return { missing: true };
    const pr = poster.getBoundingClientRect();
    const labelOf = (e) => {
      const sec = e.closest('.sec, .msg, .head, .foot');
      const where = sec?.querySelector('.bar')?.textContent || sec?.className || '';
      const what = e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? `.${e.className.split(/\s+/)[0]}` : '');
      return `${what}${where ? ` in "${where.trim().replace(/\s+/g, ' ').slice(0, 28)}"` : ''}`;
    };
    const kids = [...poster.children].map((e) => {
      const r = e.getBoundingClientRect();
      const label = (e.querySelector('.bar')?.textContent || e.className || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 28);
      return { label, top: mm(r.top - pr.top), height: mm(r.height) };
    });
    const foot = poster.querySelector(':scope > .foot');
    let free;
    if (foot && foot.previousElementSibling) {
      free = mm(foot.getBoundingClientRect().top - foot.previousElementSibling.getBoundingClientRect().bottom);
    } else {
      const last = poster.lastElementChild;
      free = last ? mm(pr.bottom - last.getBoundingClientRect().bottom) : mm(pr.height);
    }
    const TOL = (0.5 / 25.4) * 96;   // half a millimetre, in px
    let lowest = pr.top;
    const wide = [];
    for (const e of poster.querySelectorAll('*')) {
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.bottom > lowest) lowest = r.bottom;
      // Boxes only: inline text runs, ruby text, and the inside of an SVG are laid out by their own rules.
      if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue;
      const cs = getComputedStyle(e);
      if (cs.display === 'inline' || cs.display === 'none' || e.closest('rt, ruby')) continue;
      // The box that holds it: the parent, or for a positioned element its containing block (offsetParent).
      const parent = cs.position === 'absolute' || cs.position === 'fixed' ? (e.offsetParent || poster) : e.parentElement;
      if (!parent || getComputedStyle(parent).display === 'inline') continue;
      const p = parent.getBoundingClientRect();
      const outside = Math.max(r.right - p.right, p.left - r.left, r.right - pr.right, pr.left - r.left);
      if (r.width > 0 && outside > TOL) wide.push(`${labelOf(e)} by ${Math.round(mm(outside) * 10) / 10} mm`);
    }
    const over = Math.max(mm(poster.scrollHeight - poster.clientHeight), mm(document.documentElement.scrollHeight - pr.bottom), mm(lowest - pr.bottom), 0);
    const broken = [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute('src') || '(no src)');
    return {
      missing: false, posterW: mm(pr.width), posterH: mm(pr.height), offset: Math.max(Math.abs(mm(pr.left)), Math.abs(mm(pr.top))),
      kids, free, over, wide: [...new Set(wide)], broken,
    };
  });
  if (!m.missing) m.failed = [...new Set(page.posterFailed || [])];
  return m;
}

// Did it fit? Returns a list of problems (empty when it fits). Half a millimetre of slack is allowed for rounding.
export function fitProblems(m, paper, { w, h }, orientation) {
  const out = [];
  if (Math.abs(m.posterW - w) > 0.5 || Math.abs(m.posterH - h) > 0.5) {
    out.push(`the .poster box is ${round1(m.posterW)} × ${round1(m.posterH)} mm, not ${paper} ${orientation} (${w} × ${h} mm); size it with var(--paper-w) and var(--paper-h)`);
  }
  if (m.offset > 0.5) out.push(`the .poster box starts ${round1(m.offset)} mm away from the page corner; it must start at the top left of the page`);
  const tooTall = Math.max(m.over, -m.free);
  if (m.over > 0.5 || m.free < -0.5) out.push(`content is ${round1(tooTall)} mm too tall for ${paper} ${orientation}`);
  if (m.wide.length) out.push(`content wider than its box: ${m.wide.slice(0, 6).join('; ')}${m.wide.length > 6 ? '; …' : ''}`);
  if (m.broken.length) out.push(`images that did not load: ${m.broken.join(', ')}`);
  const failed = (m.failed || []).filter((u) => !m.broken.some((b) => u.endsWith(b)));
  if (failed.length) out.push(`resources that did not load: ${failed.join(', ')}`);
  return out;
}

export function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

// The sources of a build: every file in the poster folder except the outputs (the PDF, its record, PNG exports,
// the rendered HTML, which is recorded on its own), logs (*.log), hidden entries, node_modules, qa/ and Quarto's
// *_files folders. Symbolic links are not followed: a link is recorded by its target text. The digest also covers
// the build settings. Fonts come from the system, outside the folder, and are recorded by name from the PDF.
export function sourceDigest(root, exclude, settings) {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      if (name.startsWith('.') || name === 'node_modules' || name === 'qa' || name.endsWith('_files') || name.endsWith('.log')) continue;
      const full = path.join(dir, name);
      if (exclude.has(path.resolve(full))) continue;
      const st = lstatSync(full);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (st.isSymbolicLink()) files.push([rel, `link:${readlinkSync(full)}`]);
      else if (st.isDirectory()) walk(full);
      else if (st.isFile()) files.push([rel, sha256File(full)]);
    }
  };
  walk(root);
  const digest = createHash('sha256').update(JSON.stringify({ files, settings })).digest('hex');
  return { digest, files };
}

export function changedFiles(before, now) {
  const a = new Map(before);
  const b = new Map(now);
  return [...new Set([...a.keys(), ...b.keys()])].sort().filter((f) => a.get(f) !== b.get(f));
}

function need(tool) {
  const r = spawnSync(tool, ['-v'], { encoding: 'utf8' });
  if (r.error) {
    const err = new Error(`${tool} not found; install poppler (macOS: brew install poppler; Debian/Ubuntu: apt install poppler-utils)`);
    err.code = 'NO_POPPLER';
    throw err;
  }
}

// The PDF gate: one page, the paper size within 1 pt, MediaBox at the origin with that size, CropBox equal to the
// MediaBox, fonts listed successfully and every one embedded, and each expected font name present.
export function checkPdf(file, { w, h }, expectFonts = []) {
  need('pdfinfo');
  need('pdffonts');
  const problems = [];
  const info = spawnSync('pdfinfo', ['-box', file], { encoding: 'utf8' });
  if (info.status !== 0) return { ok: false, problems: [`pdfinfo could not read ${path.basename(file)}: ${(info.stderr || '').trim()}`], info: { fonts: [] } };
  const field = (k) => (info.stdout.match(new RegExp(`^${k}:\\s*(.+)$`, 'm')) || [])[1];
  const pages = Number(field('Pages'));
  const wantW = (w / 25.4) * 72;
  const wantH = (h / 25.4) * 72;
  const [sw, sh] = (field('Page size') || '').match(/[\d.]+/g)?.map(Number) || [NaN, NaN];
  const box = (k) => (field(k) || '').trim().split(/\s+/).map(Number);
  const media = box('MediaBox');
  const crop = box('CropBox');
  const EXACT = 0.05;
  if (pages !== 1) problems.push(`the PDF has ${Number.isNaN(pages) ? 'an unreadable number of' : pages} pages, not 1`);
  if (!(Math.abs(sw - wantW) <= 1 && Math.abs(sh - wantH) <= 1)) {
    problems.push(`the page is ${round1(sw)} × ${round1(sh)} pt, not ${round1(wantW)} × ${round1(wantH)} pt (±1 pt)`);
  }
  if (media.length !== 4 || media.some((v) => !Number.isFinite(v)) || Math.abs(media[0]) > EXACT || Math.abs(media[1]) > EXACT
      || Math.abs(media[2] - wantW) > 1 || Math.abs(media[3] - wantH) > 1) {
    problems.push(`MediaBox is [${media.join(' ')}], not [0 0 ${round1(wantW)} ${round1(wantH)}]`);
  }
  if (crop.length !== 4 || crop.some((v, i) => !Number.isFinite(v) || Math.abs(v - media[i]) > EXACT)) problems.push(`CropBox [${crop.join(' ')}] differs from MediaBox [${media.join(' ')}]`);
  const listed = listFonts(file);
  if (!listed.ok) problems.push(`the fonts could not be listed (${listed.reason}); embedding was not verified`);
  const fonts = listed.fonts;
  const unembedded = fonts.filter((f) => !f.embedded).map((f) => f.name);
  if (unembedded.length) problems.push(`fonts not embedded: ${unembedded.join(', ')}`);
  for (const want of expectFonts) {
    if (!fonts.some((f) => f.name.toLowerCase().includes(want.toLowerCase()))) {
      problems.push(`expected font "${want}" is not in the PDF (fonts: ${fonts.map((f) => f.name).join(', ') || 'none'})`);
    }
  }
  return { ok: problems.length === 0, problems, info: { pages, widthPt: sw, heightPt: sh, fonts } };
}

// Lists the fonts with pdffonts. A failed run, or output without the table header, is a failed listing — never
// the same as a PDF that has no fonts.
export function listFonts(file) {
  const r = spawnSync('pdffonts', [file], { encoding: 'utf8' });
  if (r.error || r.status !== 0) return { ok: false, reason: `pdffonts exited ${r.status ?? r.error?.code}`, fonts: [] };
  const lines = r.stdout.split('\n');
  const start = lines.findIndex((l) => /^-{5,}/.test(l));
  if (start < 0 || !/^name\s+type/.test(lines[start - 1] || '')) return { ok: false, reason: 'pdffonts printed no font table', fonts: [] };
  // Read each row from the right, where the columns are fixed: … emb sub uni object generation. A long font name
  // pushes the other columns right, so the dashed header line cannot give the column positions.
  const fonts = [];
  for (const line of lines.slice(start + 1)) {
    if (!line.trim()) continue;
    const t = line.trim().split(/\s+/);
    if (t.length < 7 || !/^\d+$/.test(t.at(-1)) || !/^\d+$/.test(t.at(-2)) || !/^(yes|no)$/.test(t.at(-5))) {
      return { ok: false, reason: `unreadable pdffonts row "${line.trim()}"`, fonts: [] };
    }
    fonts.push({ name: t[0].replace(/^[A-Z]{6}\+/, ''), embedded: t.at(-5) === 'yes' });
  }
  return { ok: true, fonts };
}

export function recordPath(pdfPath) {
  return pdfPath.replace(/\.pdf$/i, '') + '.build.json';
}

export function lockPath(pdfPath) {
  return path.join(path.dirname(pdfPath), `.${path.basename(pdfPath)}.lock`);
}

// The files a build writes, which are outputs and never sources: the PDF, its build record, and any
// <name>-<dpi>dpi.png exported beside it. (The lock and the staging folder are hidden, so never sources either.)
export function outputFiles(pdfPath) {
  const dir = path.dirname(pdfPath);
  const base = path.basename(pdfPath).replace(/\.pdf$/i, '');
  const pngs = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.startsWith(`${base}-`) && /-\d+dpi\.png$/.test(f)).map((f) => path.join(dir, f))
    : [];
  return new Set([pdfPath, recordPath(pdfPath), ...pngs].map((f) => path.resolve(f)));
}
