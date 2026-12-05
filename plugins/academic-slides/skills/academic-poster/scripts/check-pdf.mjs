#!/usr/bin/env node
// Check a poster PDF before sending it to print or committing it (issue #68): one page, the paper size within
// ±1 pt, MediaBox at the origin, CropBox equal to MediaBox, fonts listed and every one embedded, each
// --expect-font present. With --fresh, also check that the PDF is the product of the current sources: its SHA-256
// must match the build record written by print-poster.mjs, and every source file in the poster folder must still
// have the hash recorded there. The rendered HTML is checked only when it is present (it is a build output that a
// clean checkout does not have).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  options, paperSize, checkPdf, recordPath, sha256File, sourceDigest, changedFiles, outputFiles, UsageError,
} from './_poster.mjs';

const HELP = `Usage: node check-pdf.mjs --pdf poster.pdf [--paper A0] [--orientation portrait] [--expect-font NAME]... [--fresh]
  --fresh   also require that <name>.build.json matches this PDF and the current files of the poster folder
            (the paper, orientation and expected fonts then default to the ones recorded)
Exit status: 0 passes, 1 a check failed, 2 usage error, 3 the PDF or poppler is missing.`;

const opt = options(HELP, { pdf: 'text', paper: 'text', orientation: 'text', 'expect-font': 'list', fresh: 'flag' });
if (!opt.has('pdf')) { console.error('--pdf is required (see --help)'); process.exit(2); }
const pdf = path.resolve(opt.get('pdf'));
if (!existsSync(pdf)) { console.error(`PDF not found: ${pdf}`); process.exit(3); }
const problems = [];

// The record is data written by a build, possibly by someone else: read only the fields used, check their types.
let rec = null;
if (opt.has('fresh')) {
  const p = recordPath(pdf);
  if (!existsSync(p)) {
    problems.push(`no build record ${path.basename(p)}: this PDF was not written by print-poster.mjs, or the record was removed`);
  } else {
    try {
      const r = JSON.parse(readFileSync(p, 'utf8'));
      const pairs = Array.isArray(r.sources) && r.sources.every((x) => Array.isArray(x) && x.length === 2 && typeof x[0] === 'string' && typeof x[1] === 'string');
      if (!pairs || typeof r.output_sha256 !== 'string' || typeof r.sources_digest !== 'string' || typeof r.settings !== 'object' || !r.settings) {
        throw new Error('fields missing or of the wrong type');
      }
      rec = r;
    } catch (e) {
      problems.push(`the build record ${path.basename(p)} is not readable: ${e.message}`);
    }
  }
}

const paper = opt.get('paper', rec?.settings?.paper || 'A0');
const orientation = opt.get('orientation', rec?.settings?.orientation || 'portrait');
let size;
try { size = paperSize(paper, orientation); } catch (e) { if (e instanceof UsageError) { console.error(e.message); process.exit(2); } throw e; }

let gate;
try {
  const recorded = Array.isArray(rec?.settings?.expectFonts) ? rec.settings.expectFonts.filter((x) => typeof x === 'string') : [];
  gate = checkPdf(pdf, size, opt.get('expect-font', recorded));
} catch (e) {
  if (e.code === 'NO_POPPLER') { console.error(`✗ ${e.message}`); process.exit(3); }
  throw e;
}
problems.push(...gate.problems);

if (rec) {
  if (rec.output_sha256 !== sha256File(pdf)) problems.push('the PDF is not the one the build record describes (SHA-256 differs)');
  const dir = path.dirname(pdf);
  const htmlName = typeof rec.html?.file === 'string' ? path.basename(rec.html.file) : null;
  const exclude = new Set([...outputFiles(pdf), ...(htmlName ? [path.join(dir, htmlName)] : [])]);
  const now = sourceDigest(dir, exclude, rec.settings);
  const changed = changedFiles(rec.sources, now.files);
  if (changed.length) problems.push(`the sources changed since this PDF was built: ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? ', …' : ''}`);
  else if (now.digest !== rec.sources_digest) problems.push('the build record is inconsistent: its file list does not give its digest');
  if (htmlName && existsSync(path.join(dir, htmlName)) && sha256File(path.join(dir, htmlName)) !== rec.html.sha256) {
    problems.push(`${htmlName} differs from the HTML that was printed; render and build again`);
  }
}

if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log(`✓ ${path.basename(pdf)}: 1 page, ${paper} ${orientation}, ${gate.info.fonts.length} fonts embedded${rec ? ', matches the current sources' : ''}`);
