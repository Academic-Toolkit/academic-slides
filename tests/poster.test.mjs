// Tests for the academic-poster skill (issue #68). Run with: node --test tests/
// The browser tests use small static HTML fixtures, so they need Playwright's Chromium (they do not need Quarto);
// the PDF tests also need poppler (pdfinfo, pdffonts). Each group is skipped, with the reason, when its tools are
// missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = path.join(ROOT, 'plugins/academic-slides/skills/academic-poster');
const SCRIPTS = path.join(SKILL, 'scripts');
const run = (script, args, opts = {}) => spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { encoding: 'utf8', ...opts });
const tmp = (label) => mkdtempSync(path.join(tmpdir(), `poster-${label}-`));
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

const hasPoppler = !spawnSync('pdfinfo', ['-v']).error && !spawnSync('pdffonts', ['-v']).error;
let hasChromium = false;
try {   // probe the launch the scripts make, not the path of one binary
  const { chromium } = await import('playwright');
  const b = await chromium.launch();
  await b.close();
  hasChromium = true;
} catch { /* not installed */ }
const browserSkip = hasChromium ? false : 'Playwright Chromium cannot be launched';
const pdfSkip = !hasChromium ? 'Playwright Chromium cannot be launched' : !hasPoppler ? 'poppler (pdfinfo, pdffonts) not installed' : false;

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
const fakeBin = (dir, tools) => {   // a folder of stub commands to put first on PATH
  const bin = path.join(dir, 'bin');
  mkdirSync(bin, { recursive: true });
  for (const [name, body] of Object.entries(tools)) { writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`); chmodSync(path.join(bin, name), 0o755); }
  return { ...process.env, PATH: `${bin}:${process.env.PATH}` };
};

// ---- new-poster.mjs (no browser) ----

test('new-poster writes the template with the paper size filled in and the tools copied', () => {
  // spec-example: academic-poster / New poster for A1 landscape
  const dir = tmp('new');   // exists and is empty
  const r = run('new-poster.mjs', ['--out', dir, '--name', 'jscs2026-poster', '--paper', 'A1', '--orientation', 'landscape']);
  assert.equal(r.status, 0, r.stderr);
  const css = readFileSync(path.join(dir, 'poster.css'), 'utf8');
  assert.match(css, /@page \{ size: 841mm 594mm; margin: 0; \}/);
  assert.match(css, /--scale: 0\.706;/);
  const build = readFileSync(path.join(dir, 'build.sh'), 'utf8');
  assert.match(build, /^PAPER=A1$/m);
  assert.match(build, /^ORIENTATION=landscape$/m);
  assert.match(build, /--html "jscs2026-poster\.html" --out "jscs2026-poster\.pdf"/);
  assert.ok(existsSync(path.join(dir, 'jscs2026-poster.qmd')));
  assert.match(readFileSync(path.join(dir, '_quarto.yml'), 'utf8'), /- "jscs2026-poster\.qmd"/);
  for (const t of ['print-poster.mjs', 'check-pdf.mjs', 'measure-type.mjs', 'check-lines.mjs', 'try-sizes.mjs', '_poster.mjs']) {
    assert.ok(existsSync(path.join(dir, 'tools', t)), t);
  }
  for (const f of ['jscs2026-poster.qmd', 'poster.css', '_quarto.yml', 'build.sh', '.gitignore']) {
    assert.doesNotMatch(readFileSync(path.join(dir, f), 'utf8'), /__[A-Z_]+__/, `placeholder left in ${f}`);
  }
});

test('new-poster --dry-run lists the files and writes nothing', () => {
  // spec-example: academic-poster / Dry run writes nothing
  const dir = path.join(tmp('dry'), 'p');
  const r = run('new-poster.mjs', ['--out', dir, '--name', 'demo', '--dry-run']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /demo\.qmd/);
  assert.match(r.stdout, /dry run: nothing written/);
  assert.ok(!existsSync(dir));
});

test('new-poster refuses a folder that is not empty, unsafe names and unknown papers', () => {
  const dir = tmp('busy');
  writeFileSync(path.join(dir, 'keep.txt'), 'x');
  const r = run('new-poster.mjs', ['--out', dir, '--name', 'p']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not empty/);
  assert.equal(readFileSync(path.join(dir, 'keep.txt'), 'utf8'), 'x');
  for (const name of ['../escape', 'study(2026)', 'a__PAPER__b', 'x y']) {
    const bad = run('new-poster.mjs', ['--out', path.join(tmp('bad'), 'x'), '--name', name]);
    assert.equal(bad.status, 2, name);
  }
  for (const paper of ['B0', 'constructor', 'toString']) {
    const r2 = run('new-poster.mjs', ['--out', path.join(tmp('bad'), 'x'), '--name', 'p', '--paper', paper]);
    assert.equal(r2.status, 2, paper);
    assert.match(r2.stderr, /--paper must be one of/);
  }
});

// ---- build.sh trusts exit statuses, not messages ----

test('build.sh reports failure when the printer prints a success line and exits 42', () => {
  // spec-example: academic-poster / A step that prints success and exits non-zero
  const dir = path.join(tmp('build'), 'p');
  assert.equal(run('new-poster.mjs', ['--out', dir, '--name', 'demo']).status, 0);
  writeFileSync(path.join(dir, 'tools', 'print-poster.mjs'), "console.log('✓ wrote demo.pdf'); process.exit(42);\n");
  writeFileSync(path.join(dir, 'demo.pdf'), 'OLD');
  const env = fakeBin(path.dirname(dir), { quarto: 'exit 0' });
  const r = spawnSync('sh', [path.join(dir, 'build.sh')], { encoding: 'utf8', env });
  assert.match(r.stdout, /✓ wrote demo\.pdf/);
  assert.equal(r.status, 42);
  assert.match(r.stderr, /build failed \(exit 42\); demo\.pdf was not changed/);
  assert.equal(readFileSync(path.join(dir, 'demo.pdf'), 'utf8'), 'OLD');
});

test('build.sh keeps the exit status of a failed quarto render and does not print', () => {
  const dir = path.join(tmp('build'), 'p');
  assert.equal(run('new-poster.mjs', ['--out', dir, '--name', 'demo']).status, 0);
  writeFileSync(path.join(dir, 'tools', 'print-poster.mjs'), "require('fs').writeFileSync('printed', 'yes');\n");
  const env = fakeBin(path.dirname(dir), { quarto: 'exit 7' });
  const r = spawnSync('sh', [path.join(dir, 'build.sh')], { encoding: 'utf8', env });
  assert.equal(r.status, 7);
  assert.match(r.stderr, /quarto render failed \(exit 7\)/);
  assert.ok(!existsSync(path.join(dir, 'printed')));
});

test('build.sh --help prints the options and does not report a build', () => {
  const dir = path.join(tmp('build'), 'p');
  assert.equal(run('new-poster.mjs', ['--out', dir, '--name', 'demo']).status, 0);
  const env = fakeBin(path.dirname(dir), { quarto: 'touch rendered; exit 0' });
  const r = spawnSync('sh', [path.join(dir, 'build.sh'), '--help'], { encoding: 'utf8', env, cwd: dir });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /Usage: node print-poster\.mjs/);
  assert.ok(!existsSync(path.join(dir, 'rendered')));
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

test('print-poster refuses a box that spills into the next column, and a poster moved off the page corner', { skip: browserSkip }, () => {
  // spec-example: academic-poster / A box wider than its column is refused
  const dir = tmp('col');
  const html = writeFixture(dir, 'p.html', posterHtml(
    '<div class="row" style="display: grid; grid-template-columns: 400mm 400mm; gap: 10mm">'
    + '<div class="sec"><div class="fig" style="width: 450mm; height: 50mm; background: #ccc"></div></div><div class="sec">right</div></div>',
  ));
  const r = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf')]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /content wider than its box: div\.fig .*by 50 mm/);
  const shifted = writeFixture(dir, 's.html', posterHtml('<div>x</div>', '.poster { position: relative; left: -10mm; }'));
  const r2 = run('print-poster.mjs', ['--html', shifted, '--out', path.join(dir, 's.pdf')]);
  assert.equal(r2.status, 1);
  assert.match(r2.stderr, /starts 10 mm away from the page corner/);
  assert.ok(!existsSync(path.join(dir, 'p.pdf')) && !existsSync(path.join(dir, 's.pdf')));
});

test('print-poster refuses a poster with an image that did not load', { skip: browserSkip }, () => {
  // spec-example: academic-poster / A missing image is refused
  const dir = tmp('img');
  const html = writeFixture(dir, 'p.html', posterHtml('<img src="missing.png" style="width: 100mm; height: 50mm">'));
  const r = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf')]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /images that did not load: missing\.png/);
});

test('print-poster refuses a poster box that is not the paper size', { skip: browserSkip }, () => {
  const dir = tmp('box');
  const html = writeFixture(dir, 'p.html', posterHtml('<div>x</div>').replace('height: var(--paper-h)', 'height: 800mm'));
  const r = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf')]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /the \.poster box is 841 × 800 mm, not A0 portrait/);
  assert.ok(!existsSync(path.join(dir, 'p.pdf')));
});

test('print-poster writes one A0 page and a build record whose hashes are those of the files', { skip: pdfSkip }, () => {
  // spec-example: academic-poster / A poster that fits is printed and recorded
  const dir = tmp('fit');
  const html = writeFixture(dir, 'p.html', posterHtml('<div class="sec" style="height: 1000mm">body</div>'));
  writeFileSync(path.join(dir, 'poster.css'), '/* a source */');
  const r = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf')]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /free space above the footer: \d+(\.\d)? mm/);
  assert.match(r.stdout, /✓ wrote p\.pdf \(A0 portrait, 1 page/);
  const rec = JSON.parse(readFileSync(path.join(dir, 'p.build.json'), 'utf8'));
  assert.equal(rec.settings.paper, 'A0');
  assert.equal(rec.output_sha256, sha(path.join(dir, 'p.pdf')));
  assert.equal(rec.html.sha256, sha(html));
  assert.deepEqual(rec.sources, [['poster.css', sha(path.join(dir, 'poster.css'))]]);
  assert.deepEqual(readdirSync(dir).sort(), ['p.build.json', 'p.html', 'p.pdf', 'poster.css'], 'no lock or staging folder left');
  assert.equal(run('check-pdf.mjs', ['--pdf', path.join(dir, 'p.pdf'), '--fresh']).status, 0);
});

test('check-pdf --fresh fails when a source changed, ignores logs and a missing HTML, and does not follow links', { skip: pdfSkip }, () => {
  // spec-example: academic-poster / An old PDF is not taken for the current sources
  const dir = tmp('fresh');
  const html = writeFixture(dir, 'p.html', posterHtml('<div>body</div>'));
  writeFileSync(path.join(dir, 'poster.qmd'), 'source v1');
  const outside = path.join(tmp('outside'), 'font.txt');
  writeFileSync(outside, 'v1');
  symlinkSync(outside, path.join(dir, 'linked.txt'));
  assert.equal(run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf')]).status, 0);
  const pdf = path.join(dir, 'p.pdf');
  writeFileSync(path.join(dir, 'build.log'), 'a log written after the build');
  writeFileSync(outside, 'v2');   // the link target, outside the folder
  rmFile(html);                   // a clean checkout has no rendered HTML
  const ok = run('check-pdf.mjs', ['--pdf', pdf, '--fresh']);
  assert.equal(ok.status, 0, ok.stderr);
  writeFileSync(path.join(dir, 'poster.qmd'), 'source v2');
  const stale = run('check-pdf.mjs', ['--pdf', pdf, '--fresh']);
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /sources changed since this PDF was built: poster\.qmd/);
  // a record whose file list was edited but whose digest was not
  writeFileSync(path.join(dir, 'poster.qmd'), 'source v1');
  const recFile = path.join(dir, 'p.build.json');
  const rec = JSON.parse(readFileSync(recFile, 'utf8'));
  rec.sources = rec.sources.map(([f, h]) => [f, f === 'poster.qmd' ? '0'.repeat(64) : h]);
  writeFileSync(recFile, JSON.stringify(rec));
  const forged = run('check-pdf.mjs', ['--pdf', pdf, '--fresh']);
  assert.equal(forged.status, 1);
  assert.match(forged.stderr, /sources changed since this PDF was built: poster\.qmd/);
});

function rmFile(f) { spawnSync('rm', ['-f', f]); }

test('print-poster leaves the old PDF when a step after the PDF gate fails, and refuses a second concurrent build', { skip: pdfSkip }, () => {
  // spec-example: academic-poster / A failed PNG export leaves the old PDF
  const dir = tmp('late');
  const html = writeFixture(dir, 'p.html', posterHtml('<div>body</div>'));
  writeFileSync(path.join(dir, 'p.pdf'), 'OLD');
  const env = fakeBin(tmp('bin'), { pdftoppm: 'echo broken >&2; exit 1' });
  const r = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf'), '--png', '72'], { env });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /pdftoppm failed/);
  assert.equal(readFileSync(path.join(dir, 'p.pdf'), 'utf8'), 'OLD');
  assert.deepEqual(readdirSync(dir).sort(), ['p.html', 'p.pdf']);
  // spec-example: academic-poster / A second build of the same PDF waits for none
  writeFileSync(path.join(dir, '.p.pdf.lock'), '');
  const locked = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf')]);
  assert.equal(locked.status, 1);
  assert.match(locked.stderr, /another build of p\.pdf is running/);
  const frac = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf'), '--png', '300.5']);
  assert.equal(frac.status, 2);
});

test('print-poster writes the PNG beside the PDF when asked', { skip: pdfSkip }, () => {
  // spec-example: academic-poster / PNG export beside the PDF
  if (spawnSync('pdftoppm', ['-v']).error) return;
  const dir = tmp('png');
  const html = writeFixture(dir, 'p.html', posterHtml('<div>body</div>'));
  const r = run('print-poster.mjs', ['--html', html, '--out', path.join(dir, 'p.pdf'), '--png', '72']);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(path.join(dir, 'p-72dpi.png')));
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'p.build.json'), 'utf8')).png, 'p-72dpi.png');
  assert.equal(run('check-pdf.mjs', ['--pdf', path.join(dir, 'p.pdf'), '--fresh']).status, 0);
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

// A minimal one-page PDF with a hand-set MediaBox; with `font`, one Helvetica text run whose font is not embedded.
function handPdf(file, box, { font = false } = {}) {
  const stream = font ? 'BT /F1 24 Tf 100 100 Td (Hello) Tj ET' : '0 0 m 10 10 l S';
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [${box.join(' ')}] ${font ? '/Resources << /Font << /F1 5 0 R >> >> ' : ''}/Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    ...(font ? ['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'] : []),
  ];
  let body = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(body.length); body += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  writeFileSync(file, body, 'latin1');
}

test('check-pdf passes one embedded A0 page and rejects A4, two pages, an unembedded font and a moved MediaBox', { skip: pdfSkip }, async () => {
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
  handPdf(bare, [0, 0, 2383.94, 3370.39], { font: true });
  const rbare = run('check-pdf.mjs', ['--pdf', bare]);
  assert.equal(rbare.status, 1);
  assert.match(rbare.stderr, /fonts not embedded: Helvetica/);

  const noFonts = path.join(dir, 'nofonts.pdf');
  handPdf(noFonts, [0, 0, 2383.94, 3370.39]);
  assert.equal(run('check-pdf.mjs', ['--pdf', noFonts]).status, 0, 'a PDF without fonts is a valid empty list');
  const moved = path.join(dir, 'moved.pdf');
  handPdf(moved, [0.5, 0, 2384.44, 3370.39]);
  const rmoved = run('check-pdf.mjs', ['--pdf', moved]);
  assert.equal(rmoved.status, 1);
  assert.match(rmoved.stderr, /MediaBox is \[0\.5 0 /);
});

test('check-pdf fails when the fonts cannot be listed, and finds an expected font by its PDF name', { skip: pdfSkip }, async () => {
  const dir = tmp('fonts');
  const one = path.join(dir, 'one.pdf');
  await pdfFrom('<p style="font: 40pt Helvetica">A0</p>', one, { preferCSSPageSize: true });
  const env = fakeBin(dir, { pdffonts: 'case "$1" in -v) exit 0;; esac; exit 1' });
  const broken = run('check-pdf.mjs', ['--pdf', one], { env });
  assert.equal(broken.status, 1);
  assert.match(broken.stderr, /the fonts could not be listed/);
  const listed = spawnSync('pdffonts', [one], { encoding: 'utf8' }).stdout.split('\n').slice(2).find((l) => l.trim());
  const name = listed.trim().split(/\s+/)[0].replace(/^[A-Z]{6}\+/, '');
  assert.equal(run('check-pdf.mjs', ['--pdf', one, '--expect-font', name.slice(0, 6)]).status, 0);
  const want = run('check-pdf.mjs', ['--pdf', one, '--expect-font', 'NoSuchFont']);
  assert.equal(want.status, 1);
  assert.match(want.stderr, /expected font "NoSuchFont" is not in the PDF/);
});

// ---- measure-type.mjs ----

test('measure-type reports SVG text at its printed size and skips text that does not print', { skip: browserSkip }, () => {
  // spec-example: academic-poster / SVG text is measured at its printed size
  const dir = tmp('type');
  const html = writeFixture(dir, 'p.html', posterHtml(
    '<p>Body text.</p><table><tr><td>cell</td></tr></table>'
    + '<svg viewBox="0 0 100 10" style="width: 200mm; height: 20mm"><title>tooltip</title><text x="0" y="8" style="font-size: 5px">Figure</text></svg>'
    + '<svg viewBox="0 0 100 10" preserveAspectRatio="none" style="width: 200mm; height: 10mm"><text x="0" y="8" data-region="wide" style="font-size: 5px">Wide</text></svg>'
    + '<div style="display: none"><span>hidden words</span></div>',
    'table { font-size: 18pt; }',
  ));
  const r = run('measure-type.mjs', ['--html', html, '--json']);
  assert.equal(r.status, 0, r.stderr);
  const rows = JSON.parse(r.stdout);
  const svg = rows.find((x) => x.region === 'figure (SVG)');
  // 5 viewBox units × (200 mm / 100 units) = 10 mm = 28.35 pt
  assert.ok(Math.abs(svg.pt - 28.35) <= 0.2, `SVG text measured ${svg.pt} pt`);
  assert.equal(svg.chars, 6, 'the <title> is not counted');
  // stretched only sideways (x × 2, y × 1 mm per unit): the printed height is 5 mm = 14.17 pt
  const wide = rows.find((x) => x.region === 'wide');
  assert.ok(Math.abs(wide.pt - 14.17) <= 0.2, `stretched SVG text measured ${wide.pt} pt`);
  assert.deepEqual(rows.find((x) => x.region === 'table'), { region: 'table', pt: 18, chars: 4 });
  assert.equal(rows.find((x) => x.region === 'body' && x.chars === 9).pt, 20);
  assert.ok(!rows.some((x) => x.region === 'body' && x.chars === 11), 'hidden words are not counted');
});

// ---- check-lines.mjs ----

test('check-lines lists a paragraph whose last line has a few characters, including a list item\'s own text', { skip: browserSkip }, () => {
  // spec-example: academic-poster / Short last lines are listed
  const dir = tmp('lines');
  const html = writeFixture(dir, 'p.html', posterHtml(
    '<div class="sec"><span class="bar">2. Method</span><p>abcdefghij klmnopqrst<br>uv</p><p>abcdefghij<br>klmnopqrst</p>'
    + '<ul><li>abcdefghij<br>wx<ul><li>nested item text</li></ul></li></ul></div>',
  ));
  const r = run('check-lines.mjs', ['--html', html, '--json']);
  assert.equal(r.status, 1, r.stderr);
  const found = JSON.parse(r.stdout);
  assert.equal(found.length, 2);
  assert.deepEqual(found.map((f) => f.lastLineChars), [2, 2]);
  assert.equal(found[0].lines, 2);
  assert.equal(found[0].section, '2. Method');
  assert.match(found[1].start, /^abcdefghij/);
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

// ---- the design guidance ----

test('the poster guidance states the four points the spec requires', () => {
  // spec-example: academic-poster / The guidance states its four points
  const g = readFileSync(path.join(ROOT, 'plugins/academic-slides/skills/academic-slide-design/references/posters.md'), 'utf8');
  assert.match(g, /has not yet been measured/);
  assert.match(g, /\| Body and lead text \| 26–32 pt \|/);
  assert.match(g, /## Never shrink to fit/);
  const cut = g.slice(g.indexOf('Where to cut'));
  const order = ['Short last lines', 'Table rows that say almost the same thing', 'References'].map((s) => cut.indexOf(s));
  assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], `cut order ${order}`);
  assert.match(g, /Enlarge in this order: the main table and the body, then captions and notes, the references last/);
});
