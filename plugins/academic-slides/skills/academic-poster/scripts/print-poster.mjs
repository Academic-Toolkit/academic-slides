#!/usr/bin/env node
// Print a rendered poster HTML as a one-page PDF, only if it fits (issue #68).
// 1. Takes a lock beside the output, so two builds of the same poster cannot interleave.
// 2. Records the digest of the poster's sources, then opens the HTML at the paper size in print media, after
//    fonts and images have loaded.
// 3. Measures every block; when the content is taller than the paper, a box reaches outside the box that holds it,
//    an image did not load, or .poster is not the paper, prints "✗ content is N mm too tall …" (or the reason),
//    writes nothing, and exits 1. The previous PDF is left as it was.
// 4. Otherwise prints into a fresh staging folder beside the output, runs the PDF gate, makes the PNG if asked,
//    checks the sources did not change during the build, writes the build record, and then moves the PNG, the
//    record and — last — the PDF into place. Any failure before that last move leaves the old PDF untouched.
import { closeSync, existsSync, mkdtempSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  options, paperSize, chromium, openPoster, measure, fitProblems, checkPdf, sha256File, sourceDigest, changedFiles,
  recordPath, lockPath, outputFiles, round1, UsageError,
} from './_poster.mjs';

const HELP = `Usage: node print-poster.mjs --html poster.html --out poster.pdf [--paper A0] [--orientation portrait]
                             [--expect-font NAME]... [--png DPI]

Prints the poster as one page only when it fits; otherwise writes nothing and exits 1.
  --html          the rendered poster (Quarto with embed-resources: true), in the poster folder
  --out           the PDF to write, in the same folder (replaced only after every check passes)
  --paper         A0 (default), A1 or A2
  --orientation   portrait (default) or landscape
  --expect-font   part of a font name that must be embedded (repeatable); pdffonts shows the names,
                  e.g. HiraMinProN for Hiragino Mincho ProN
  --png           also write <out>-<DPI>dpi.png with pdftoppm, a whole number of dots per inch (72–1200)
Exit status: 0 written, 1 does not fit, a check failed, or another build of the same PDF is running (nothing
replaced), 2 usage error, 3 a tool is missing or the poster could not be measured.`;

const opt = options(HELP, {
  html: 'text', out: 'text', paper: 'text', orientation: 'text', 'expect-font': 'list', png: { min: 72, max: 1200, integer: true },
});
if (!opt.has('html') || !opt.has('out')) { console.error('--html and --out are required (see --help)'); process.exit(2); }
const paper = opt.get('paper', 'A0');
const orientation = opt.get('orientation', 'portrait');
let size;
try { size = paperSize(paper, orientation); } catch (e) { if (e instanceof UsageError) { console.error(e.message); process.exit(2); } throw e; }
const html = path.resolve(opt.get('html'));
const out = path.resolve(opt.get('out'));
const dir = path.dirname(out);
if (path.dirname(html) !== dir) { console.error('--html and --out must be in the same folder (the poster folder)'); process.exit(2); }
if (!existsSync(html)) { console.error(`HTML not found: ${html} (run quarto render first)`); process.exit(3); }
const record = recordPath(out);
const base = path.basename(out).replace(/\.pdf$/i, '');
const dpi = opt.get('png');
const pngName = dpi ? `${base}-${dpi}dpi.png` : null;
const expectFonts = opt.get('expect-font', []);
const stale = () => existsSync(out) && console.error(`  ${path.basename(out)} was not changed; it is not the product of the current sources.`);

let lock;
try {
  lock = openSync(lockPath(out), 'wx');
} catch (e) {
  if (e.code !== 'EEXIST') throw e;
  console.error(`✗ another build of ${path.basename(out)} is running (lock ${path.basename(lockPath(out))}); if none is, delete that file`);
  process.exit(1);
}

const settings = { paper, orientation, w: size.w, h: size.h, expectFonts, png: dpi || null, html: path.basename(html) };
const excluded = () => new Set([...outputFiles(out), html]);
const before = sourceDigest(dir, excluded(), settings);
const htmlBefore = sha256File(html);

let code = 0;
let stage = null;
let browser = null;
try {
  browser = await (await chromium()).launch();
  const page = await openPoster(browser, html, size);
  const m = await measure(page);
  if (m.missing) {
    console.error('✗ no .poster element in the HTML; the template wraps the whole poster in ::: {.poster}');
    stale();
    code = 3;
  } else {
    for (const k of m.kids) console.log(`${String(round1(k.top)).padStart(8)} mm ${String(round1(k.height)).padStart(7)} mm  ${k.label}`);
    const problems = fitProblems(m, paper, size, orientation);
    if (problems.length) {
      for (const p of problems) console.error(`✗ ${p}`);
      stale();
      code = 1;
    } else {
      console.log(`free space above the footer: ${round1(m.free)} mm`);
      stage = mkdtempSync(path.join(dir, `.${base}.staging-`));
      const pdfTmp = path.join(stage, `${base}.pdf`);
      await page.pdf({ path: pdfTmp, printBackground: true, preferCSSPageSize: true, width: `${size.w}mm`, height: `${size.h}mm` });
      await browser.close();
      browser = null;
      const gate = checkPdf(pdfTmp, size, expectFonts);
      const fail = [...gate.problems];
      if (!fail.length && pngName) {
        const r = spawnSync('pdftoppm', ['-r', String(dpi), '-png', '-singlefile', pdfTmp, path.join(stage, pngName.replace(/\.png$/, ''))], { encoding: 'utf8' });
        if (r.status !== 0) fail.push(`pdftoppm failed: ${(r.stderr || r.error?.message || `exit ${r.status}`).trim()}`);
      }
      if (!fail.length) {
        const after = sourceDigest(dir, excluded(), settings);
        const changed = changedFiles(before.files, after.files);
        if (sha256File(html) !== htmlBefore) changed.push(path.basename(html));
        if (changed.length) fail.push(`the sources changed during the build: ${changed.join(', ')}; build again`);
      }
      if (fail.length) {
        for (const p of fail) console.error(`✗ ${p}`);
        stale();
        code = 1;
      } else {
        const rec = {
          tool: 'academic-poster/print-poster', settings, sources_digest: before.digest, sources: before.files,
          html: { file: path.basename(html), sha256: htmlBefore }, fonts: gate.info.fonts.map((f) => f.name),
          output: path.basename(out), output_sha256: sha256File(pdfTmp), png: pngName,
        };
        writeFileSync(path.join(stage, 'record.json'), JSON.stringify(rec, null, 2) + '\n');
        // Publication: everything is ready in the staging folder; the PDF moves last, so a failure here leaves
        // either the old PDF with a record that does not match it (check-pdf --fresh fails) or the new pair.
        if (pngName) renameSync(path.join(stage, pngName), path.join(dir, pngName));
        renameSync(path.join(stage, 'record.json'), record);
        renameSync(pdfTmp, out);
        console.log(`✓ wrote ${path.basename(out)} (${paper} ${orientation}, 1 page, ${gate.info.fonts.length} fonts embedded)`);
        if (pngName) console.log(`✓ wrote ${pngName}`);
      }
    }
  }
} catch (e) {
  if (e.code === 'NO_POPPLER') { console.error(`✗ ${e.message}`); stale(); code = 3; } else { console.error(`✗ ${e.message}`); stale(); code = 1; }
} finally {
  if (browser) await browser.close();
  if (stage) rmSync(stage, { recursive: true, force: true });
  closeSync(lock);
  rmSync(lockPath(out), { force: true });
}
process.exit(code);
