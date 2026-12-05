#!/usr/bin/env node
// Check a poster PDF before sending it to print or committing it (issue #68): one page, the paper size within
// ±1 pt, MediaBox at the origin, CropBox equal to MediaBox, every font embedded, each --expect-font present.
// With --fresh, also check that the PDF is the product of the current sources: its SHA-256 must match the build
// record written by print-poster.mjs, and the record's input digest must match the files as they are now.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { options, paperSize, checkPdf, readRecord, recordPath, sha256File, inputDigest, outputFiles, UsageError } from './_poster.mjs';

const HELP = `Usage: node check-pdf.mjs --pdf poster.pdf [--paper A0] [--orientation portrait] [--expect-font NAME]... [--fresh]
  --fresh   also require that poster.build.json matches this PDF and the current files of the poster folder
Exit status: 0 passes, 1 a check failed, 2 usage error, 3 the PDF or poppler is missing.`;

const opt = options(HELP, { pdf: 'text', paper: 'text', orientation: 'text', 'expect-font': 'list', fresh: 'flag' });
if (!opt.has('pdf')) { console.error('--pdf is required (see --help)'); process.exit(2); }
const pdf = path.resolve(opt.get('pdf'));
if (!existsSync(pdf)) { console.error(`PDF not found: ${pdf}`); process.exit(3); }

let rec = null;
if (opt.has('fresh')) rec = readRecord(pdf);
const paper = opt.get('paper', rec?.settings?.paper || 'A0');
const orientation = opt.get('orientation', rec?.settings?.orientation || 'portrait');
let size;
try { size = paperSize(paper, orientation); } catch (e) { if (e instanceof UsageError) { console.error(e.message); process.exit(2); } throw e; }

let gate;
try {
  gate = checkPdf(pdf, size, opt.get('expect-font', rec?.settings?.expectFonts || []));
} catch (e) {
  if (e.code === 'NO_POPPLER') { console.error(`✗ ${e.message}`); process.exit(3); }
  throw e;
}
const problems = [...gate.problems];

if (opt.has('fresh')) {
  if (!rec) {
    problems.push(`no build record ${path.basename(recordPath(pdf))}: this PDF was not written by print-poster.mjs, or the record was removed`);
  } else {
    if (rec.output_sha256 !== sha256File(pdf)) problems.push('the PDF is not the one the build record describes (SHA-256 differs)');
    const root = path.resolve(path.dirname(pdf), rec.root || '.');
    const { digest, files } = inputDigest(root, outputFiles(pdf), rec.settings);
    if (digest !== rec.input_digest) {
      const before = new Map(rec.inputs || []);
      const now = new Map(files);
      const changed = [...new Set([...before.keys(), ...now.keys()])].filter((f) => before.get(f) !== now.get(f));
      problems.push(`the sources changed since this PDF was built${changed.length ? `: ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? ', …' : ''}` : ' (build settings differ)'}`);
    }
  }
}

if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log(`✓ ${path.basename(pdf)}: 1 page, ${paper} ${orientation}, ${gate.info.fonts.length} fonts embedded${opt.has('fresh') ? ', matches the current sources' : ''}`);
