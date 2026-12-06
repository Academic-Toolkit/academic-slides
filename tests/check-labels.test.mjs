// Tests for check-labels.mjs (issue #77): it lists bold lead-in labels and headings in a deck's source,
// marks those whose first content word repeats in the text after them, and never fails a deck.
// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'plugins/academic-slides/skills/slide-qa/scripts/check-labels.mjs');
const FIX = path.join(ROOT, 'tests/fixtures/labels');

function run(args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: FIX, encoding: 'utf8', timeout: 60000 });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const lines = (out) => out.split('\n').filter(Boolean);
const find = (out, kind, text) => lines(out).find((l) => l.includes(`: ${kind}: ${text}`));

// spec-example: slide-label-check / a bold label that repeats its sentence is marked
test('a bold label that repeats its sentence is marked', () => {
  const r = run(['--qmd', 'deck.qmd']);
  const l = find(r.out, 'label', 'Rotation');
  assert.ok(l, r.out + r.err);
  assert.match(l, /-- repeats: rotation$/);
});

// spec-example: slide-label-check / a label that is a name is listed without a repeat mark
test('a label that is a name is listed without a repeat mark', () => {
  const r = run(['--qmd', 'deck.qmd']);
  const l = find(r.out, 'label', '(NC)');
  assert.ok(l, r.out + r.err);
  assert.doesNotMatch(l, /repeats/);
});

// spec-example: slide-label-check / span labels follow the label-classes option
test('span labels follow the label-classes option', () => {
  const r = run(['--qmd', 'deck.qmd']);
  const l = find(r.out, 'label', 'Example');
  assert.ok(l, r.out + r.err);
  assert.match(l, /-- repeats: example$/);
  assert.equal(find(r.out, 'label', 'Aside'), undefined);
  const other = run(['--qmd', 'deck.qmd', '--label-classes', 'other']);
  assert.ok(find(other.out, 'label', 'Aside'), other.out + other.err);
  assert.equal(find(other.out, 'label', 'Example'), undefined);
});

// spec-example: slide-label-check / a heading that repeats its first sentence is marked
test('a heading that repeats its first sentence is marked', () => {
  const r = run(['--qmd', 'deck.qmd']);
  const l = find(r.out, 'heading', 'Judgments');
  assert.ok(l, r.out + r.err);
  assert.match(l, /-- repeats: judgments$/);
  const n = find(r.out, 'heading', '5. Results on the tests');
  assert.ok(n, r.out + r.err);
  assert.doesNotMatch(n, /repeats/);
});

// spec-example: slide-label-check / notes and fenced code are not read
test('notes and fenced code are not read', () => {
  const r = run(['--qmd', 'deck.qmd']);
  assert.ok(find(r.out, 'label', 'Rotation'), 'the deck was not read: ' + r.out + r.err);
  assert.equal(find(r.out, 'label', 'Hidden'), undefined);
  assert.equal(find(r.out, 'label', 'Code'), undefined);
});

// spec-example: slide-label-check / beamer items and frame titles are read
test('beamer items and frame titles are read', () => {
  const r = run(['--qmd', 'deck.qmd', '--tex', 'deck.tex']);
  assert.ok(find(r.out, 'heading', 'Setting'), r.out + r.err);
  const l = lines(r.out).find((x) => x.startsWith('deck.tex:') && x.includes(': label: Setting'));
  assert.ok(l, r.out + r.err);
  assert.match(l, /-- repeats: setting$/);
  const a = lines(r.out).find((x) => x.startsWith('deck.tex:') && x.includes(': label: (A)'));
  assert.ok(a, r.out + r.err);
  assert.doesNotMatch(a, /repeats/);
});

// spec-example: slide-label-check / listing repeats exits 0
test('listing repeats exits 0', () => {
  const r = run(['--qmd', 'deck.qmd']);
  assert.equal(r.code, 0, r.out + r.err);
  assert.ok(lines(r.out).some((l) => / -- repeats: /.test(l)), 'no repeat was listed: ' + r.out);
  const m = lines(r.out).at(-1).match(/^(\d+) item\(s\), (\d+) repeat\(s\)$/);
  assert.ok(m && Number(m[2]) > 0, r.out);
});

// spec-example: slide-label-check / a missing deck file exits 2
test('a missing deck file exits 2', () => {
  const r = run(['--qmd', 'no-such-deck.qmd']);
  assert.equal(r.code, 2, r.out + r.err);
});

// spec-example: slide-label-check / beamer frame titles written as a frame argument are read
test('beamer frame titles written as a frame argument are read', () => {
  const r = run(['--qmd', 'deck.qmd', '--tex', 'deck.tex']);
  const l = lines(r.out).find((x) => x.startsWith('deck.tex:') && x.includes(': heading: Design'));
  assert.ok(l, r.out + r.err);
  assert.match(l, /-- repeats: design$/);
});

// spec-example: slide-label-check / Chinese labels and accented words are compared
test('Chinese labels and accented words are compared', () => {
  const r = run(['--qmd', 'deck.qmd']);
  const zh = find(r.out, 'label', '旋轉');
  assert.ok(zh, r.out + r.err);
  assert.match(zh, /-- repeats: 旋轉$/);
  const fr = find(r.out, 'label', 'Économie');
  assert.ok(fr, r.out + r.err);
  assert.match(fr, /-- repeats: économie$/);
});

const tex = (out, kind, text) => lines(out).find((x) => x.startsWith('edge.tex:') && x.includes(`: ${kind}: ${text}`));
const mark = (l) => (l && l.includes(' -- repeats: ') ? l.split(' -- repeats: ')[1] : null);

// spec-example: slide-label-check / front matter closed with three dots is skipped
test('front matter closed with three dots is skipped', () => {
  const r = run(['--qmd', 'edge-dots.qmd']);
  assert.ok(find(r.out, 'label', 'Rotation'), r.out + r.err);
});

// spec-example: slide-label-check / Windows line endings are read
test('Windows line endings are read', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'labels-crlf-'));
  const file = path.join(dir, 'crlf.qmd');
  writeFileSync(file, '- **Rotation** Rotation matters.\r\n');
  const r = run(['--qmd', file]);
  assert.equal(mark(find(r.out, 'label', 'Rotation')), 'rotation', r.out + r.err);
});

// spec-example: slide-label-check / a notes div without braces is skipped and an attribute value is not a class
test('a notes div without braces is skipped and an attribute value is not a class', () => {
  const r = run(['--qmd', 'edge-divs.qmd']);
  assert.ok(find(r.out, 'label', 'Shown'), r.out + r.err);
  assert.equal(find(r.out, 'label', 'Hidden'), undefined, r.out);
  assert.equal(find(r.out, 'label', 'Rotation'), undefined, r.out);
});

// spec-example: slide-label-check / a label's text runs over continuation lines and stops at its first sentence
test("a label's text runs over continuation lines and stops at its first sentence", () => {
  const r = run(['--qmd', 'edge-items.qmd']);
  assert.equal(mark(find(r.out, 'label', 'Rotation')), 'rotation', r.out + r.err);
  const m = find(r.out, 'label', 'Model');
  assert.ok(m, r.out + r.err);
  assert.equal(mark(m), null, m);
});

// spec-example: slide-label-check / a heading's text keeps a bold word in prose and stops at the next heading
test("a heading's text keeps a bold word in prose and stops at the next heading", () => {
  const r = run(['--qmd', 'edge.qmd']);
  assert.equal(mark(find(r.out, 'heading', 'Rotation')), 'rotation', r.out + r.err);
  const e = find(r.out, 'heading', 'Empty slide');
  assert.ok(e, r.out + r.err);
  assert.equal(mark(e), null, e);
});

// spec-example: slide-label-check / fences, parenthesised numbers and closing hashes are read as Markdown does
test('fences, parenthesised numbers and closing hashes are read as Markdown does', () => {
  const r = run(['--qmd', 'edge.qmd']);
  assert.equal(find(r.out, 'label', 'Inside'), undefined, r.out);
  assert.equal(mark(find(r.out, 'label', 'Order')), 'order', r.out + r.err);
  assert.ok(lines(r.out).some((l) => /: heading: Title -- repeats: title$/.test(l)), r.out);
});

// spec-example: slide-label-check / markup is removed before the first content word
test('markup is removed before the first content word', () => {
  const r = run(['--qmd', 'edge.qmd']);
  const on = find(r.out, 'label', '[On](rotation.html)');
  assert.ok(on, r.out + r.err);
  assert.equal(mark(on), null, on);
  assert.equal(mark(find(r.out, 'label', '$x$ Weights')), 'weights', r.out);
});

// spec-example: slide-label-check / beamer optional arguments, overlays, nested titles and verbatim are handled
test('beamer optional arguments, overlays, nested titles and verbatim are handled', () => {
  const r = run(['--qmd', 'edge-items.qmd', '--tex', 'edge.tex']);
  assert.equal(mark(tex(r.out, 'heading', 'Long section')), 'long', r.out + r.err);
  assert.equal(mark(tex(r.out, 'heading', 'The $\\hat{d}$ distance')), 'distance', r.out);
  assert.equal(mark(tex(r.out, 'label', 'Distance')), 'distance', r.out);
  assert.equal(tex(r.out, 'label', 'Code'), undefined, r.out);
  // not in the Example, but in the requirement: a citation key and display math are not words of the text
  const b = tex(r.out, 'label', 'Bound');
  assert.ok(b, r.out);
  assert.equal(mark(b), null, b);
  assert.equal(mark(tex(r.out, 'heading', 'Weights')), 'weights', r.out);
});

// spec-example: slide-label-check / a directory given as the deck exits 2
test('a directory given as the deck exits 2', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'labels-dir-'));
  const r = run(['--qmd', dir]);
  assert.equal(r.code, 2, r.out + r.err);
  assert.ok(r.err.includes(path.basename(dir)), r.err);
});
