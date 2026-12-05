#!/usr/bin/env node
// Start a poster folder from the academic-poster template (issue #68). Copies the template with the paper size
// filled in, and copies the print and check tools into tools/, so the folder builds on its own and the build
// record covers the tools that made the PDF. Writes only into a folder that does not exist or is empty.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { options, paperSize, PAPERS, UsageError } from './_poster.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.join(HERE, '..', 'templates', 'poster');
const HELP = `Usage: node new-poster.mjs --out <folder> --name <name> [--paper A0] [--orientation portrait] [--dry-run]
  --out           a folder that does not exist yet, or is empty
  --name          the poster's file name without extension (<name>.qmd → <name>.html → <name>.pdf),
                  for example jscs2026-poster; letters of any script, digits, _ - + ( ) and inner dots
  --paper         A0 (default), A1 or A2; type and spacing scale with the sheet (A1 = 0.707 × A0)
  --orientation   portrait (default) or landscape
Exit status: 0 written, 1 refused (folder not empty), 2 usage error.`;

const opt = options(HELP, { out: 'text', name: 'text', paper: 'text', orientation: 'text', 'dry-run': 'flag' });
if (!opt.has('out') || !opt.has('name')) { console.error('--out and --name are required (see --help)'); process.exit(2); }
const name = opt.get('name').replace(/\.qmd$/, '');
if (!/^[\p{L}\p{N}_][\p{L}\p{N}_+()@.-]*$/u.test(name) || name.endsWith('.') || Buffer.byteLength(name) > 200) {
  console.error(`--name "${name}" is not a safe file name: use letters, digits, _ - + ( ) @ and inner dots, starting with a letter, digit or _`);
  process.exit(2);
}
const paper = opt.get('paper', 'A0');
const orientation = opt.get('orientation', 'portrait');
let size;
try { size = paperSize(paper, orientation); } catch (e) { if (e instanceof UsageError) { console.error(e.message); process.exit(2); } throw e; }
const scale = Math.round((PAPERS[paper][0] / PAPERS.A0[0]) * 1000) / 1000;

const out = path.resolve(opt.get('out'));
if (existsSync(out) && readdirSync(out).length) { console.error(`✗ ${out} is not empty; give a new or empty folder`); process.exit(1); }

const fill = (text) => text.replaceAll('__NAME__', name).replaceAll('__PAPER__', paper).replaceAll('__ORIENTATION__', orientation)
  .replaceAll('__PAPER_W__', String(size.w)).replaceAll('__PAPER_H__', String(size.h)).replaceAll('__SCALE__', String(scale));
const plan = [
  ['poster.qmd', `${name}.qmd`], ['poster.css', 'poster.css'], ['_quarto.yml', '_quarto.yml'], ['build.sh', 'build.sh'], ['gitignore', '.gitignore'],
];
const tools = readdirSync(HERE).filter((f) => f.endsWith('.mjs') && f !== 'new-poster.mjs').sort();

console.log(`poster ${name}: ${paper} ${orientation} (${size.w} × ${size.h} mm), scale ${scale}`);
for (const [, to] of plan) console.log(`  ${path.join(out, to)}`);
for (const t of tools) console.log(`  ${path.join(out, 'tools', t)}`);
if (opt.has('dry-run')) { console.log('(dry run: nothing written)'); process.exit(0); }

mkdirSync(path.join(out, 'tools'), { recursive: true });
for (const [from, to] of plan) writeFileSync(path.join(out, to), fill(readFileSync(path.join(TEMPLATE, from), 'utf8')));
chmodSync(path.join(out, 'build.sh'), 0o755);
for (const t of tools) cpSync(path.join(HERE, t), path.join(out, 'tools', t));
console.log(`✓ next: cd ${opt.get('out')} && sh build.sh`);
