#!/usr/bin/env node
// Advisory check for bold lead-in labels and headings (issue #77). Lists every list item that opens with a
// bold label and every heading of a Quarto deck (and, with --tex, its beamer mirror), and marks an item
// "repeats" when the first content word of its label or heading reappears among the first 8 words of the text
// after it. A label that only repeats its sentence can usually go; one the text refers back to, such as an
// assumption tag, stays. Deciding is the author's job, so this script never fails a deck: it exits 0 after
// reading it, whatever it lists.
import { readFileSync, existsSync } from 'fs';
import { options, findDeckFile, printable } from './_lib.mjs';

const HELP = `Usage: node check-labels.mjs [--qmd <deck>.qmd] [--tex beamer/<deck>.tex] [--label-classes k]
                             [--skip-classes notes,hidden]
  --qmd            Quarto deck (default: the deck's main .qmd in the current folder)
  --tex            beamer mirror; its \\item \\textbf{...} labels, \\section and \\frametitle titles are listed too
  --label-classes  classes of a bracketed span [Label]{.class} that counts as a bold label (default k)
  --skip-classes   fenced-div classes whose content is not read (default notes,hidden)
Output: one line per item, <file>:<line>: <label|heading>: <text>, ending with " -- repeats: <word>" when the
first content word of the label or heading reappears among the first 8 words of the text after it; then
"<N> item(s), <M> repeat(s)".
Exit status: 0 after reading the deck, whatever it lists (advisory: it never fails a deck); 2 file not found, the
             deck's .qmd not found in the current folder when --qmd is not given, its Quarto settings cannot be read,
             or an option error (an option without a value, an unknown option, an argument that belongs to no option,
             an option given twice).`;

const { get } = options(HELP, { qmd: 'file', tex: 'text', 'label-classes': 'list', 'skip-classes': 'list' });
const QMD = findDeckFile(get('qmd'), '.qmd', 'qmd');
const TEX = get('tex', null);
const LABEL_CLASSES = get('label-classes', 'k').split(',').filter(Boolean);
const SKIP = get('skip-classes', 'notes,hidden').split(',').filter(Boolean);

for (const [name, file] of [['qmd', QMD], ['tex', TEX]]) {
  if (file !== null && !existsSync(file)) { console.error(`${name} not found: ${printable(file)}`); process.exit(2); }
}

// A word is a run of Unicode letters, so accented words stay whole; Chinese, Japanese and Korean text has no
// spaces, so a run of those characters is compared by its first characters instead (see repeatOf).
const WORD = /\p{L}[\p{L}'\-]*/gu;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const STOPWORDS = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'to', 'in', 'on', 'for', 'with', 'by']);
const words = (s) => (s.match(WORD) || []).map((w) => w.toLowerCase());
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// First content word of a label or heading: leading numbering ("5.", "2.1") and stopwords do not count.
function firstContentWord(text) {
  const rest = text.replace(/^\s*\d+(\.\d+)*\.?\s*/, '');
  return words(rest).find((w) => !STOPWORDS.has(w)) ?? null;
}

const sharedPrefix = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };

// The word of the text's first 8 words that repeats `key`: the same word, or one sharing 5 or more first letters.
// For a word in Chinese, Japanese or Korean characters: its first two characters (or the one character) found among
// the first 16 characters of the text.
function repeatOf(key, after) {
  if (!key) return null;
  if (CJK.test(key)) {
    const head = [...key].slice(0, 2).join('');
    return [...after.trim()].slice(0, 16).join('').includes(head) ? head : null;
  }
  return words(after).slice(0, 8).find((w) => w === key || sharedPrefix(w, key) >= 5) ?? null;
}

// Markdown markup that is not words: emphasis marks, spans' attributes, links' targets, inline math and code.
function plainMd(s) {
  return s.replace(/\$\$[^$]*\$\$/g, ' ').replace(/\$[^$]*\$/g, ' ').replace(/\\\[.*?\\\]|\\\(.*?\\\)/g, ' ').replace(/`[^`]*`/g, ' ').replace(/\]\([^)]*\)/g, ']')
    .replace(/\{[^}]*\}/g, ' ').replace(/[*_[\]]/g, ' ');
}

// One label at the start of a list item's text: **X** or a [X]{.class} span with a listed class.
const spanLabel = new RegExp(`^\\[([^\\]]+)\\]\\{[^}]*\\.(?:${LABEL_CLASSES.map(esc).join('|') || '(?!)'})(?![\\w-])[^}]*\\}\\s*(.*)$`);
function labelOf(text) {
  const bold = text.match(/^\*\*(.+?)\*\*[:.]?\s*(.*)$/);
  if (bold) return { label: bold[1].trim(), rest: bold[2] };
  const span = text.match(spanLabel);
  if (span) return { label: span[1].trim(), rest: span[2] };
  return null;
}

// The lines of a .qmd that are read: no front matter, no fenced code, no fenced div with a skipped class.
function qmdLines(file) {
  const all = readFileSync(file, 'utf8').split('\n');
  const out = [];
  let i = 0;
  if (all[0]?.trim() === '---') {
    i = 1;
    while (i < all.length && all[i].trim() !== '---') i++;
    i++;
  }
  let code = null, skip = 0, depth = 0;
  for (; i < all.length; i++) {
    const line = all[i];
    const fence = line.match(/^\s*(`{3,}|~{3,})/);
    if (code) { if (fence && fence[1][0] === code[0] && fence[1].length >= code.length) code = null; continue; }
    if (fence) { code = fence[1]; continue; }
    const div = line.match(/^(:{3,})\s*(\{[^}]*\}|\S+)?\s*$/);
    if (div && div[2]) {
      if (skip) { depth++; continue; }
      if (SKIP.some((c) => new RegExp(`\\.${esc(c)}(?![\\w-])`).test(div[2]))) { skip = 1; depth = 1; continue; }
    } else if (div && !div[2]) {
      if (skip) { depth--; if (depth === 0) skip = 0; continue; }
    }
    if (!skip) out.push({ no: i + 1, text: line });
  }
  return out;
}

function parseQmd(file) {
  const lines = qmdLines(file);
  const items = [];
  lines.forEach(({ no, text }, k) => {
    const heading = text.match(/^(#{1,3})\s+(.*?)\s*(\{[^}]*\})?\s*$/);
    if (heading) {
      const next = lines.slice(k + 1).find((l) => l.text.trim() && !/^\s*:{3,}/.test(l.text) && !/^#{1,6}\s/.test(l.text));
      let after = next ? next.text.replace(/^\s*([-*+]|\d+\.)\s+/, '') : '';
      const nextLabel = labelOf(after);
      if (nextLabel) after = nextLabel.rest;
      items.push({ no, kind: 'heading', text: heading[2], after: plainMd(after) });
      return;
    }
    const item = text.match(/^\s*([-*+]|\d+\.)\s+(.*)$/);
    if (!item) return;
    const found = labelOf(item[2]);
    if (found) items.push({ no, kind: 'label', text: found.label, after: plainMd(found.rest) });
  });
  return items;
}

const ENV = /\\(?:begin|end)\{[^}]*\}(\{[^}]*\})?/g;
const plainTex = (s) => s.replace(ENV, ' ').replace(/\\\[.*?\\\]|\\\(.*?\\\)/g, ' ').replace(/\$[^$]*\$/g, ' ').replace(/\\[A-Za-z@]+\*?(\[[^\]]*\])?/g, ' ').replace(/[{}]/g, ' ');

function parseTex(file) {
  const lines = readFileSync(file, 'utf8').split('\n').map((t, i) => ({ no: i + 1, text: t.replace(/(?<!\\)%.*/, '') }));
  const items = [];
  const itemText = (t) => {
    const m = t.match(/^\s*\\item\s*\\textbf\{([^{}]*)\}\s*(.*)$/);
    return m ? { label: m[1].trim(), rest: m[2] } : null;
  };
  lines.forEach(({ no, text }, k) => {
    // \section{X}, \frametitle{X}, or the title argument of \begin{frame}[options]{X}, as the beamer template writes it
    const title = text.match(/\\(?:section\*?|frametitle)\{([^{}]*)\}|\\begin\{frame\}(?:\[[^\]]*\])?\{([^{}]*)\}/);
    if (title) {
      // environment names (itemize, block) are markup, not the text after the title
      const next = lines.slice(k + 1).find((l) => plainTex(l.text.replace(/\\item\b/, '').replace(ENV, ' ')).trim()
        && !/\\(?:section|frametitle)\b|\\begin\{frame\}/.test(l.text));
      let after = '';
      if (next) { const lab = itemText(next.text); after = lab ? lab.rest : next.text; }
      items.push({ no, kind: 'heading', text: (title[1] ?? title[2]).trim(), after: plainTex(after) });
      return;
    }
    const lab = itemText(text);
    if (lab) items.push({ no, kind: 'label', text: lab.label, after: plainTex(lab.rest) });
  });
  return items;
}

let total = 0, repeats = 0;
function report(file, items) {
  for (const it of items) {
    const word = repeatOf(firstContentWord(it.text), it.after);
    total++;
    if (word) repeats++;
    // names and text come from the deck folder: printable (#51)
    console.log(`${printable(file)}:${it.no}: ${it.kind}: ${printable(it.text)}${word ? ` -- repeats: ${word}` : ''}`);
  }
}

report(QMD, parseQmd(QMD));
if (TEX !== null) report(TEX, parseTex(TEX));
console.log(`${total} item(s), ${repeats} repeat(s)`);
process.exit(0);
