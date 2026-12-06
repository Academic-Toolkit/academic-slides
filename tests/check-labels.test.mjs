// Tests for check-labels.mjs (issue #77): it lists bold lead-in labels and headings in a deck's source,
// marks those whose first content word repeats in the text after them, and never fails a deck.
// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
  assert.match(lines(r.out).at(-1), /^\d+ item\(s\), \d+ repeat\(s\)$/);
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
