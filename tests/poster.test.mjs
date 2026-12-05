// Tests for the academic-poster skill (issue #68). Run with: node --test tests/
// The browser tests use small static HTML fixtures, so they need Playwright's Chromium and poppler (pdfinfo,
// pdffonts) but not Quarto; they are skipped, with the reason, when either is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPTS = path.join(ROOT, 'plugins/academic-slides/skills/academic-poster/scripts');
const run = (script, args, opts = {}) => spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { encoding: 'utf8', ...opts });
const tmp = (label) => mkdtempSync(path.join(tmpdir(), `poster-${label}-`));

const hasPoppler = !spawnSync('pdfinfo', ['-v']).error && !spawnSync('pdffonts', ['-v']).error;
let hasChromium = false;
try {
  const { chromium } = await import('playwright');
  hasChromium = existsSync(chromium.executablePath());
} catch { /* not installed */ }
const browserSkip = !hasChromium ? 'Playwright Chromium not installed' : !hasPoppler ? 'poppler (pdfinfo, pdffonts) not installed' : false;

// A poster sized the way the template sizes it: the paper comes in through --paper-w / --paper-h.
const posterHtml = (inner, css = '') => `<!doctype html><html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; } html, body { margin: 0; }
  :root { --fs-body: 20pt; }
  body { width: var(--paper-w); font-family: Helvetica, Arial, sans-serif; font-size: var(--fs-body); }
  .poster { width: var(--paper-w); height: var(--paper-h); overflow: hidden; display: flex; flex-direction: column; }
  .poster > * { flex-shrink: 0; }
  .foot { margin-top: auto; font-size: 12pt; }
  ${css}
</style></head><body><div class="poster">${inner}<div class="foot">References.</div></div></body></html>`;

const writeFixture = (dir, name, html) => { const f = path.join(dir, name); writeFileSync(f, html); return f; };

// ---- new-poster.mjs (no browser) ----

test('new-poster writes the template with the paper size filled in and the tools copied', () => {
  // spec-example: academic-poster / New poster for A1 landscape
  const dir = path.join(tmp('new'), 'p');
  const r = run('new-poster.mjs', ['--out', dir, '--name', 'jscs2026-poster', '--paper', 'A1', '--orientation', 'landscape']);
  assert.equal(r.status, 0, r.stderr);
  const css = readFileSync(path.join(dir, 'poster.css'), 'utf8');
  assert.match(css, /@page \{ size: 841mm 594mm; margin: 0; \}/);
  assert.match(css, /--scale: 0\.706;/);
  const build = readFileSync(path.join(dir, 'build.sh'), 'utf8');
  assert.match(build, /^PAPER=A1$/m);
  assert.match(build, /^ORIENTATION=landscape$/m);
  assert.match(build, /--html jscs2026-poster\.html --out jscs2026-poster\.pdf/);
  assert.ok(existsSync(path.join(dir, 'jscs2026-poster.qmd')));
  assert.match(readFileSync(path.join(dir, '_quarto.yml'), 'utf8'), /- "jscs2026-poster\.qmd"/);
  for (const t of ['print-poster.mjs', 'check-pdf.mjs', 'measure-type.mjs', 'check-lines.mjs', 'try-sizes.mjs', '_poster.mjs']) {
    assert.ok(existsSync(path.join(dir, 'tools', t)), t);
  }
  for (const f of ['jscs2026-poster.qmd', 'poster.css', '_quarto.yml', 'build.sh', '.gitignore']) {
    assert.doesNotMatch(readFileSync(path.join(dir, f), 'utf8'), /__[A-Z_]+__/, `placeholder left in ${f}`);
  }
});

test('new-poster refuses a folder that is not empty and an unsafe name', () => {
  const dir = tmp('busy');
  writeFileSync(path.join(dir, 'keep.txt'), 'x');
  const r = run('new-poster.mjs', ['--out', dir, '--name', 'p']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not empty/);
  assert.equal(readFileSync(path.join(dir, 'keep.txt'), 'utf8'), 'x');
  const bad = run('new-poster.mjs', ['--out', path.join(tmp('bad'), 'x'), '--name', '../escape']);
  assert.equal(bad.status, 2);
  const paper = run('new-poster.mjs', ['--out', path.join(tmp('bad'), 'x'), '--name', 'p', '--paper', 'B0']);
  assert.equal(paper.status, 2);
  assert.match(paper.stderr, /--paper must be one of/);
});

// ---- build.sh trusts exit statuses, not messages ----

test('build.sh reports failure when the printer prints a success line and exits 42', () => {
  // spec-example: academic-poster / A step that prints success and exits non-zero
  const dir = path.join(tmp('build'), 'p');
  assert.equal(run('new-poster.mjs', ['--out', dir, '--name', 'demo']).status, 0);
  writeFileSync(path.join(dir, 'tools', 'print-poster.mjs'), "console.log('✓ wrote demo.pdf'); process.exit(42);\n");
  writeFileSync(path.join(dir, 'demo.pdf'), 'OLD');
  const bin = path.join(dir, '..', 'bin');
  mkdirSync(bin);
  writeFileSync(path.join(bin, 'quarto'), '#!/bin/sh\nexit 0\n');
  chmodSync(path.join(bin, 'quarto'), 0o755);
  const r = spawnSync('sh', [path.join(dir, 'build.sh')], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  assert.match(r.stdout, /✓ wrote demo\.pdf/);
  assert.equal(r.status, 42);
  assert.match(r.stderr, /build failed \(exit 42\); demo\.pdf was not changed/);
  assert.equal(readFileSync(path.join(dir, 'demo.pdf'), 'utf8'), 'OLD');
});

test('build.sh stops before printing when quarto render fails', () => {
  const dir = path.join(tmp('build'), 'p');
  assert.equal(run('new-poster.mjs', ['--out', dir, '--name', 'demo']).status, 0);
  const bin = path.join(dir, '..', 'bin');
  mkdirSync(bin);
  writeFileSync(path.join(bin, 'quarto'), '#!/bin/sh\nexit 1\n');
  chmodSync(path.join(bin, 'quarto'), 0o755);
  const r = spawnSync('sh', [path.join(dir, 'build.sh')], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /quarto render failed/);
});

// ---- print-poster.mjs ----

test('print-poster refuses an overflowing poster and leaves the old PDF untouched', { skip: browserSkip }, () => {
  // spec-example: academic-poster / Overflow with an old PDF present
  const dir = tmp('over');
  const html = writeFixture(dir, 'p.html', posterHtml('<div class="sec" style="height: 1300mm">tall</div>'));
  writeFileSync(path.join(dir, 'p.pdf'), 'OLD');
  const r = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf')]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /✗ content is \d+(\.\d)? mm too tall for A0 portrait/);
  assert.match(r.stderr, /p\.pdf was not changed/);
  assert.doesNotMatch(r.stdout, /✓ wrote/);
  assert.equal(readFileSync(path.join(dir, 'p.pdf'), 'utf8'), 'OLD');
  assert.deepEqual(readdirSync(dir).sort(), ['p.html', 'p.pdf']);
});

test('print-poster writes one A0 page, a build record, and reports the free space', { skip: browserSkip }, () => {
  // spec-example: academic-poster / A poster that fits is printed and recorded
  const dir = tmp('fit');
  const html = writeFixture(dir, 'p.html', posterHtml('<div class="sec" style="height: 1000mm">body</div>'));
  const r = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf')]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /free space above the footer: \d+(\.\d)? mm/);
  assert.match(r.stdout, /✓ wrote p\.pdf \(A0 portrait, 1 page/);
  const rec = JSON.parse(readFileSync(path.join(dir, 'p.build.json'), 'utf8'));
  assert.equal(rec.settings.paper, 'A0');
  assert.match(rec.output_sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(rec.inputs.map(([f]) => f), ['p.html']);
  const fresh = run('check-pdf.mjs', ['--pdf', path.join(dir, 'p.pdf'), '--fresh']);
  assert.equal(fresh.status, 0, fresh.stderr);
  // spec-example: academic-poster / An old PDF is not taken for the current sources
  writeFileSync(html, posterHtml('<div class="sec" style="height: 900mm">changed</div>'));
  const stale = run('check-pdf.mjs', ['--pdf', path.join(dir, 'p.pdf'), '--fresh']);
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /sources changed since this PDF was built: p\.html/);
});

test('print-poster refuses a poster box that is not the paper size', { skip: browserSkip }, () => {
  const dir = tmp('box');
  const html = writeFixture(dir, 'p.html', posterHtml('<div>x</div>').replace('height: var(--paper-h)', 'height: 800mm'));
  const r = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf')]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /the \.poster box is 841 × 800 mm, not A0 portrait/);
  assert.ok(!existsSync(path.join(dir, 'p.pdf')));
});

// ---- check-pdf.mjs ----

async function pdfFrom(html, file, pdfOptions) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html);
    if (pdfOptions.preferCSSPageSize) await page.addStyleTag({ content: '@page { size: 841mm 1189mm; margin: 0; }' });
    await page.pdf({ path: file, printBackground: true, ...pdfOptions });
  } finally {
    await browser.close();
  }
}

// A minimal PDF whose one font (Helvetica, a standard 14 font) is not embedded.
function unembeddedPdf(file, wPt, hPt) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [3 0 R] /Count 1 >>`,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const stream = 'BT /F1 24 Tf 100 100 Td (Hello) Tj ET';
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let body = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(body.length); body += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  writeFileSync(file, body, 'latin1');
}

test('check-pdf passes one embedded A0 page and rejects A4, two pages, and an unembedded font', { skip: browserSkip }, async () => {
  // spec-example: academic-poster / The PDF gate rejects a wrong page
  const dir = tmp('gate');
  const one = path.join(dir, 'one.pdf');
  await pdfFrom('<p style="font: 40pt Helvetica">A0</p>', one, { preferCSSPageSize: true });
  assert.equal(run('check-pdf.mjs', ['--pdf', one]).status, 0);

  const a4 = path.join(dir, 'a4.pdf');
  await pdfFrom('<p>A4</p>', a4, { format: 'A4' });
  const ra4 = run('check-pdf.mjs', ['--pdf', a4]);
  assert.equal(ra4.status, 1);
  assert.match(ra4.stderr, /the page is 59\d(\.\d)? × 84\d(\.\d)? pt, not 2383\.9 × 3370\.4 pt/);

  const two = path.join(dir, 'two.pdf');
  await pdfFrom('<p>one</p><p style="break-before: page">two</p>', two, { preferCSSPageSize: true });
  const rtwo = run('check-pdf.mjs', ['--pdf', two]);
  assert.equal(rtwo.status, 1);
  assert.match(rtwo.stderr, /the PDF has 2 pages, not 1/);

  const bare = path.join(dir, 'bare.pdf');
  unembeddedPdf(bare, 2383.94, 3370.39);
  const rbare = run('check-pdf.mjs', ['--pdf', bare]);
  assert.equal(rbare.status, 1);
  assert.match(rbare.stderr, /fonts not embedded: Helvetica/);

  const want = run('check-pdf.mjs', ['--pdf', one, '--expect-font', 'NoSuchFont']);
  assert.equal(want.status, 1);
  assert.match(want.stderr, /expected font "NoSuchFont" is not in the PDF/);
});

// ---- measure-type.mjs ----

test('measure-type reports SVG text at its printed size, not in viewBox units', { skip: browserSkip }, () => {
  // spec-example: academic-poster / SVG text is measured at its printed size
  const dir = tmp('type');
  const html = writeFixture(dir, 'p.html', posterHtml(
    '<p>Body text.</p><table><tr><td>cell</td></tr></table>'
    + '<svg viewBox="0 0 100 10" style="width: 200mm; height: 20mm"><text x="0" y="8" style="font-size: 5px">Figure</text></svg>',
    'table { font-size: 18pt; }',
  ));
  const r = run('measure-type.mjs', ['--html', html, '--json']);
  assert.equal(r.status, 0, r.stderr);
  const rows = JSON.parse(r.stdout);
  const svg = rows.find((x) => x.region === 'figure (SVG)');
  // 5 viewBox units × (200 mm / 100 units) = 10 mm = 28.35 pt
  assert.ok(Math.abs(svg.pt - 28.35) <= 0.2, `SVG text measured ${svg.pt} pt`);
  assert.equal(svg.chars, 6);
  assert.deepEqual(rows.find((x) => x.region === 'table'), { region: 'table', pt: 18, chars: 4 });
  assert.equal(rows.find((x) => x.region === 'body' && x.chars === 9).pt, 20);
});

// ---- check-lines.mjs ----

test('check-lines lists a paragraph whose last line has a few characters and passes a full one', { skip: browserSkip }, () => {
  // spec-example: academic-poster / Short last lines are listed
  const dir = tmp('lines');
  const html = writeFixture(dir, 'p.html', posterHtml(
    '<div class="sec"><span class="bar">2. Method</span><p>abcdefghij klmnopqrst<br>uv</p><p>abcdefghij<br>klmnopqrst</p></div>',
  ));
  const r = run('check-lines.mjs', ['--html', html, '--json']);
  assert.equal(r.status, 1, r.stderr);
  const found = JSON.parse(r.stdout);
  assert.equal(found.length, 1);
  assert.equal(found[0].lastLineChars, 2);
  assert.equal(found[0].lines, 2);
  assert.equal(found[0].section, '2. Method');
  assert.ok(found[0].lineMm > 5 && found[0].lineMm < 15, `line height ${found[0].lineMm} mm`);
  const none = run('check-lines.mjs', ['--html', html, '--max', '1']);
  assert.equal(none.status, 0);
});

// ---- try-sizes.mjs ----

test('try-sizes reports which size sets fit without writing files', { skip: browserSkip }, () => {
  // spec-example: academic-poster / Trial sizes report fit for each set
  const dir = tmp('try');
  // 40 lines of body text: 40 × 20 pt × 1.2 ≈ 339 mm; at 80 pt ≈ 1355 mm, taller than A0.
  const lines = Array.from({ length: 40 }, (_, i) => `line ${i}`).join('<br>');
  const html = writeFixture(dir, 'p.html', posterHtml(`<div style="line-height: 1.2">${lines}</div>`));
  const r = run('try-sizes.mjs', ['--html', html, '--set', 'body=20', '--set', 'body=80']);
  assert.equal(r.status, 0, r.stderr);
  const [small, big] = r.stdout.trim().split('\n');
  assert.match(small, /^body 20 .*→ fits, \d+(\.\d)? mm free$/);
  assert.match(big, /^body 80 .*→ ✗ content is \d+(\.\d)? mm too tall for A0 portrait$/);
  assert.deepEqual(readdirSync(dir), ['p.html']);
  const unknown = run('try-sizes.mjs', ['--html', html, '--set', 'nosuch=20']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown size variable\(s\): --fs-nosuch/);
});
