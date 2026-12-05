// Shared helpers for the academic-poster scripts (issue #68): paper sizes, option parsing, loading Playwright,
// opening a rendered poster in print media, measuring whether it fits, and inspecting a PDF with poppler.
// Every script that measures goes through openPoster() and measure(), so the fit check, the trial sizes and the
// print all see the same page: print media, the paper size injected from one place, fonts and images loaded.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PAPERS = { A0: [841, 1189], A1: [594, 841], A2: [420, 594] };
export const MM_PER_PT = 25.4 / 72;
const PX_PER_MM = 96 / 25.4;

export function paperSize(paper, orientation) {
  const p = PAPERS[paper];
  if (!p) throw new UsageError(`--paper must be one of ${Object.keys(PAPERS).join(', ')} (got "${paper}")`);
  if (orientation !== 'portrait' && orientation !== 'landscape') {
    throw new UsageError(`--orientation must be portrait or landscape (got "${orientation}")`);
  }
  const [short, long] = p;
  return orientation === 'portrait' ? { w: short, h: long } : { w: long, h: short };
}

export const round1 = (x) => Math.round(x * 10) / 10;

export class UsageError extends Error {}

// Options are read in order against a spec: name → 'text' | 'flag' | 'list' (repeatable, collected) | number rule.
// An unknown option, a missing value, a repeated non-list option, or a bad number is a usage error (exit 2).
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
      if (!Number.isFinite(v) || v < kind.min || (kind.max !== undefined && v > kind.max)) {
        throw new UsageError(`${token} must be a number from ${kind.min} to ${kind.max ?? '∞'} (got "${raw}")`);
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
export async function openPoster(browser, htmlPath, { w, h }, extraCss = '') {
  const page = await browser.newPage({ viewport: { width: Math.round(w * PX_PER_MM), height: Math.round(h * PX_PER_MM) } });
  await page.goto(pathToFileURL(path.resolve(htmlPath)).href, { waitUntil: 'load' });
  await page.emulateMedia({ media: 'print' });
  await page.addStyleTag({
    content: `@page { size: ${w}mm ${h}mm; margin: 0; }\n:root { --paper-w: ${w}mm; --paper-h: ${h}mm; }\n${extraCss}`,
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : img.decode().catch(() => null))));
  });
  return page;
}

// What fits and what does not. Lengths in mm. `over` is how far the content runs past the bottom of .poster;
// `free` is the gap above the footer (.foot), or below the last block when there is no footer.
export async function measure(page) {
  return page.evaluate(() => {
    const mm = (px) => (px / 96) * 25.4;
    const poster = document.querySelector('.poster');
    if (!poster) return { missing: true };
    const pr = poster.getBoundingClientRect();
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
    // The lowest box anywhere inside the poster: catches content pushed past the bottom even where .poster's own
    // scrollHeight does not show it (a block allowed to shrink, an absolutely placed label).
    let lowest = pr.top;
    for (const e of poster.querySelectorAll('*')) {
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.bottom > lowest) lowest = r.bottom;
    }
    const over = Math.max(mm(poster.scrollHeight - poster.clientHeight), mm(document.documentElement.scrollHeight - pr.bottom), mm(lowest - pr.bottom), 0);
    const wide = [...poster.querySelectorAll('.sec, .msg, .box, .row, table, svg, img, pre')]
      .filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > pr.right + 1)
      .map((e) => (e.querySelector('.bar')?.textContent || e.className?.baseVal || e.className || e.tagName).toString().trim().slice(0, 28));
    return { missing: false, posterW: mm(pr.width), posterH: mm(pr.height), kids, free, over, wide };
  });
}

// Did it fit? Returns a list of problems (empty when it fits). Sub-millimetre slack is allowed for rounding.
export function fitProblems(m, paper, { w, h }, orientation) {
  const out = [];
  if (Math.abs(m.posterW - w) > 0.5 || Math.abs(m.posterH - h) > 0.5) {
    out.push(`the .poster box is ${round1(m.posterW)} × ${round1(m.posterH)} mm, not ${paper} ${orientation} (${w} × ${h} mm); size it with var(--paper-w) and var(--paper-h)`);
  }
  const tooTall = Math.max(m.over, -m.free);
  if (m.over > 0.5 || m.free < -0.5) out.push(`content is ${round1(tooTall)} mm too tall for ${paper} ${orientation}`);
  if (m.wide.length) out.push(`content wider than its box: ${m.wide.join(', ')}`);
  return out;
}

export function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

// The inputs of a build: every file in the poster folder except the outputs, hidden folders, node_modules, qa/
// and Quarto's *_files folders, each with its SHA-256, plus the settings of the build. Fonts are recorded from the
// PDF itself (see checkPdf), because system fonts live outside the folder.
export function inputDigest(root, exclude, settings) {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      if (name.startsWith('.') || name === 'node_modules' || name === 'qa' || name.endsWith('_files')) continue;
      const full = path.join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (st.isFile() && !exclude.has(path.resolve(full))) files.push([path.relative(root, full).split(path.sep).join('/'), sha256File(full)]);
    }
  };
  walk(root);
  const digest = createHash('sha256').update(JSON.stringify({ files, settings })).digest('hex');
  return { digest, files };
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
// MediaBox, every font embedded, and each expected font name present. Returns { ok, problems, info }.
export function checkPdf(file, { w, h }, expectFonts = []) {
  need('pdfinfo');
  need('pdffonts');
  const problems = [];
  const info = spawnSync('pdfinfo', ['-box', file], { encoding: 'utf8' });
  if (info.status !== 0) return { ok: false, problems: [`pdfinfo could not read ${path.basename(file)}: ${(info.stderr || '').trim()}`], info: {} };
  const field = (k) => (info.stdout.match(new RegExp(`^${k}:\\s*(.+)$`, 'm')) || [])[1];
  const pages = Number(field('Pages'));
  const wantW = (w / 25.4) * 72;
  const wantH = (h / 25.4) * 72;
  const [sw, sh] = (field('Page size') || '').match(/[\d.]+/g)?.map(Number) || [NaN, NaN];
  const box = (k) => (field(k) || '').trim().split(/\s+/).map(Number);
  const media = box('MediaBox');
  const crop = box('CropBox');
  if (pages !== 1) problems.push(`the PDF has ${Number.isNaN(pages) ? 'an unreadable number of' : pages} pages, not 1`);
  if (!(Math.abs(sw - wantW) <= 1 && Math.abs(sh - wantH) <= 1)) {
    problems.push(`the page is ${round1(sw)} × ${round1(sh)} pt, not ${round1(wantW)} × ${round1(wantH)} pt (±1 pt)`);
  }
  if (media.length !== 4 || Math.abs(media[0]) > 1 || Math.abs(media[1]) > 1 || Math.abs(media[2] - media[0] - wantW) > 1 || Math.abs(media[3] - media[1] - wantH) > 1) {
    problems.push(`MediaBox is [${media.join(' ')}], not [0 0 ${round1(wantW)} ${round1(wantH)}]`);
  }
  if (crop.length !== 4 || crop.some((v, i) => Math.abs(v - media[i]) > 1)) problems.push(`CropBox [${crop.join(' ')}] differs from MediaBox [${media.join(' ')}]`);
  const fonts = listFonts(file);
  const unembedded = fonts.filter((f) => !f.embedded).map((f) => f.name);
  if (unembedded.length) problems.push(`fonts not embedded: ${unembedded.join(', ')}`);
  for (const want of expectFonts) {
    if (!fonts.some((f) => f.name.toLowerCase().includes(want.toLowerCase()))) {
      problems.push(`expected font "${want}" is not in the PDF (fonts: ${fonts.map((f) => f.name).join(', ') || 'none'})`);
    }
  }
  return { ok: problems.length === 0, problems, info: { pages, widthPt: sw, heightPt: sh, fonts } };
}

export function listFonts(file) {
  const r = spawnSync('pdffonts', [file], { encoding: 'utf8' });
  if (r.status !== 0) return [];
  const lines = r.stdout.split('\n');
  const start = lines.findIndex((l) => /^-{5,}/.test(l));
  if (start < 0) return [];
  // Read each row from the right, where the columns are fixed: … emb sub uni object generation. A long font name
  // pushes the other columns right, so the dashed header line cannot give the column positions.
  const fonts = [];
  for (const line of lines.slice(start + 1)) {
    const t = line.trim().split(/\s+/);
    if (t.length < 7 || !/^\d+$/.test(t.at(-1)) || !/^\d+$/.test(t.at(-2))) continue;
    fonts.push({ name: t[0].replace(/^[A-Z]{6}\+/, ''), embedded: t.at(-5) === 'yes' });
  }
  return fonts;
}

// The files a build writes, which are outputs and never part of the input digest: the PDF, its build record, and
// any <name>-<dpi>dpi.png exported beside it.
export function outputFiles(pdfPath) {
  const dir = path.dirname(pdfPath);
  const base = path.basename(pdfPath).replace(/\.pdf$/i, '');
  const pngs = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.startsWith(`${base}-`) && /-\d+dpi\.png$/.test(f)).map((f) => path.join(dir, f))
    : [];
  return new Set([pdfPath, recordPath(pdfPath), ...pngs].map((f) => path.resolve(f)));
}

export function recordPath(pdfPath) {
  return pdfPath.replace(/\.pdf$/i, '') + '.build.json';
}

export function readRecord(pdfPath) {
  const p = recordPath(pdfPath);
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}
