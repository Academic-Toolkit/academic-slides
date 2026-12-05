#!/usr/bin/env node
// Print a rendered poster HTML as a one-page PDF, only if it fits (issue #68).
// 1. Opens the HTML at the paper size in print media, after fonts and images have loaded.
// 2. Measures every block; when the content is taller than the paper, or a box is wider than its column, prints
//    "✗ content is N mm too tall …", writes nothing, and exits 1. The previous PDF is left as it was.
// 3. Otherwise prints to a temporary file beside the output, checks it (one page, paper size ±1 pt, MediaBox and
//    CropBox, every font embedded), writes the build record (input digest and output SHA-256), and only then
//    renames the PDF into place. A failed check removes the temporary file and exits 1.
import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  options, paperSize, chromium, openPoster, measure, fitProblems, checkPdf, sha256File, inputDigest,
  recordPath, outputFiles, round1, UsageError,
} from './_poster.mjs';

const HELP = `Usage: node print-poster.mjs --html poster.html --out poster.pdf [--paper A0] [--orientation portrait]
                             [--expect-font NAME]... [--png DPI] [--root DIR]

Prints the poster as one page only when it fits; otherwise writes nothing and exits 1.
  --html          the rendered poster (Quarto with embed-resources: true)
  --out           the PDF to write (replaced only after every check passes)
  --paper         A0 (default), A1 or A2
  --orientation   portrait (default) or landscape
  --expect-font   a font name that must be embedded (repeatable), e.g. "Hiragino Mincho"
  --png           also write <out>-<DPI>dpi.png with pdftoppm (for printers that do not take PDF)
  --root          the folder whose files make up the input digest (default: the folder of --html)
Exit status: 0 written, 1 does not fit or the PDF check failed (nothing replaced), 2 usage error,
3 a tool is missing or the poster could not be measured.`;

const opt = options(HELP, {
  html: 'text', out: 'text', paper: 'text', orientation: 'text', 'expect-font': 'list', png: { min: 72, max: 1200 }, root: 'text',
});
if (!opt.has('html') || !opt.has('out')) { console.error('--html and --out are required (see --help)'); process.exit(2); }
const paper = opt.get('paper', 'A0');
const orientation = opt.get('orientation', 'portrait');
let size;
try { size = paperSize(paper, orientation); } catch (e) { if (e instanceof UsageError) { console.error(e.message); process.exit(2); } throw e; }
const html = path.resolve(opt.get('html'));
const out = path.resolve(opt.get('out'));
const record = recordPath(out);
const pngOut = opt.has('png') ? out.replace(/\.pdf$/i, '') + `-${opt.get('png')}dpi.png` : null;
if (!existsSync(html)) { console.error(`HTML not found: ${html} (run quarto render first)`); process.exit(3); }
const stale = () => existsSync(out) && console.error(`  ${path.basename(out)} was not changed; it is not the product of the current sources.`);

const browser = await (await chromium()).launch();
let code = 0;
try {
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
      const tmp = path.join(path.dirname(out), `.${path.basename(out)}.tmp-${process.pid}.pdf`);
      try {
        await page.pdf({ path: tmp, printBackground: true, preferCSSPageSize: true, width: `${size.w}mm`, height: `${size.h}mm` });
        const gate = checkPdf(tmp, size, opt.get('expect-font', []));
        if (!gate.ok) {
          for (const p of gate.problems) console.error(`✗ ${p}`);
          stale();
          code = 1;
        } else {
          const root = path.resolve(opt.get('root', path.dirname(html)));
          const settings = { paper, orientation, w: size.w, h: size.h, expectFonts: opt.get('expect-font', []), html: path.relative(root, html) };
          const { digest, files } = inputDigest(root, new Set([...outputFiles(out), tmp, ...(pngOut ? [path.resolve(pngOut)] : [])]), settings);
          const rec = {
            tool: 'academic-poster/print-poster', root: path.relative(path.dirname(out), root) || '.', settings, input_digest: digest, inputs: files,
            fonts: gate.info.fonts.map((f) => f.name), output: path.basename(out), output_sha256: sha256File(tmp),
          };
          const recTmp = `${tmp}.json`;
          writeFileSync(recTmp, JSON.stringify(rec, null, 2) + '\n');
          renameSync(tmp, out);
          renameSync(recTmp, record);
          console.log(`✓ wrote ${path.basename(out)} (${paper} ${orientation}, 1 page, ${gate.info.fonts.length} fonts embedded)`);
          if (pngOut) {
            const r = spawnSync('pdftoppm', ['-r', String(opt.get('png')), '-png', '-singlefile', out, pngOut.replace(/\.png$/, '')], { encoding: 'utf8' });
            if (r.status === 0) console.log(`✓ wrote ${path.basename(pngOut)}`);
            else { console.error(`✗ pdftoppm failed: ${(r.stderr || r.error?.message || '').trim()}`); code = 1; }
          }
        }
      } catch (e) {
        if (e.code === 'NO_POPPLER') { console.error(`✗ ${e.message}`); stale(); code = 3; } else throw e;
      } finally {
        rmSync(tmp, { force: true });
        rmSync(`${tmp}.json`, { force: true });
      }
    }
  }
} finally {
  await browser.close();
}
process.exit(code);
