#!/usr/bin/env node
// Advisory check for bold lead-in labels and headings (issue #77). Lists every list item that opens with a
// bold label and every heading of a Quarto deck (and, with --tex, its beamer mirror), and marks an item
// "repeats" when the first content word of its label or heading reappears among the first 8 words of the text
// after it. A label that only repeats its sentence can usually go; one the text refers back to, such as an
// assumption tag, stays. Deciding is the author's job, so this script never fails a deck: it exits 0 after
// reading it, whatever it lists.
import { readFileSync, statSync } from 'fs';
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
Exit status: 0 after reading the deck, whatever it lists (advisory: it never fails a deck); 2 a named path that
             does not exist, is not a regular file or cannot be read, the deck's .qmd not found in the current
             folder when --qmd is not given, its Quarto settings cannot be read, or an option error (an option
             without a value, an unknown option, an argument that belongs to no option, an option given twice).`;

const { get } = options(HELP, { qmd: 'file', tex: 'text', 'label-classes': 'list', 'skip-classes': 'list' });
const QMD = findDeckFile(get('qmd'), '.qmd', 'qmd');
const TEX = get('tex', null);
const LABEL_CLASSES = new Set(get('label-classes', 'k').split(',').filter(Boolean));
const SKIP = new Set(get('skip-classes', 'notes,hidden').split(',').filter(Boolean));

// ---------------------------------------------------------------------------------------------------------
// Words. A word is a run of Unicode letters with combining marks, and apostrophes or hyphens inside it, so
// accented words and "don't" stay whole. Words are compared after NFKC normalization and case folding.
// Chinese, Japanese and Korean text has no spaces, so such a key is compared by its first characters.
const WORD = /\p{L}[\p{L}\p{M}]*(?:['’-][\p{L}\p{M}]+)*/gu;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const STOPWORDS = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'to', 'in', 'on', 'for', 'with', 'by']);
const fold = (w) => w.normalize('NFKC').toLowerCase();
const words = (s) => (s.normalize('NFKC').match(WORD) || []).map(fold);

// First content word of a label or heading, from its plain text: leading numbering ("5.", "2.1", "3)") and
// stopwords do not count.
function firstContentWord(plain) {
  return words(plain.replace(/^\s*\d+(?:\.\d+)*[.)]?\s+/, '')).find((w) => !STOPWORDS.has(w)) ?? null;
}

// Letters shared at the start of two words; a hyphen, apostrophe or combining mark is not counted.
const LETTER = /\p{L}/u;
const sharedPrefix = (a, b) => {
  const x = [...a], y = [...b];
  let i = 0, letters = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) { if (LETTER.test(x[i])) letters++; i++; }
  return letters;
};

// The word of the text's first 8 words that repeats `key`: the same word, or one sharing 5 or more first
// letters. For a key whose first two characters include a Chinese, Japanese or Korean character: those two
// characters (or the one character) found among the first 16 characters of the text.
function repeatOf(key, after) {
  if (!key) return null;
  const head = [...key].slice(0, 2).join('');
  if (CJK.test(head)) {
    return [...fold(after).trim()].slice(0, 16).join('').includes(head) ? head : null;
  }
  return words(after).slice(0, 8).find((w) => w === key || sharedPrefix(w, key) >= 5) ?? null;
}

// The first sentence of a text: up to `.`, `!` or `?` followed by a space or the end, or `。`, `！`, `？`.
function firstSentence(s) {
  const m = s.match(/[.!?](?=\s|$)|[。！？]/);
  return m ? s.slice(0, m.index + m[0].length) : s;
}

// ---------------------------------------------------------------------------------------------------------
// Reading files. A path that is not a regular file, or cannot be read, is an input error (exit 2), reported
// before anything is listed.
function readLines(name, file) {
  let st;
  try { st = statSync(file); } catch { return { error: `${name} not found: ${printable(file)}` }; }
  if (!st.isFile()) return { error: `${name} is not a regular file: ${printable(file)}` };
  try { return { lines: readFileSync(file, 'utf8').split(/\r?\n/) }; } catch {
    return { error: `${name} cannot be read: ${printable(file)}` };
  }
}

// ---------------------------------------------------------------------------------------------------------
// Quarto.
// An attribute block {...}; a quoted value may hold "}".
const ATTR = String.raw`\{((?:"[^"]*"|'[^']*'|[^}"'])*)\}`;
// Markdown markup that is not words: inline code, math, link and image targets, spans' and headings'
// attributes, HTML tags, emphasis marks.
function plainMd(s) {
  return s
    .replace(/(`+)[\s\S]*?(?<!`)\1(?!`)/g, ' ')
    .replace(/<!--.*?(?:-->|$)/g, ' ')
    .replace(/\$\$.*?\$\$/g, ' ').replace(/(?<!\\)\$(?=\S)(?:\\.|[^$\\])*?(?<=\S)\$/g, ' ')
    .replace(/\\\(.*?\\\)|\\\[.*?\\\]/g, ' ')
    .replace(/!?\[([^\]]*)\]\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '$1')
    .replace(/!?\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(new RegExp(String.raw`\[([^\]]*)\]` + ATTR, 'g'), '$1')
    .replace(new RegExp(ATTR, 'g'), ' ')
    .replace(/<\/?(?:a|b|i|u|s|em|strong|span|div|p|br|hr|img|sup|sub|small|code|kbd|mark|font|del|ins)\b[^<>]*>/gi, ' ')
    .replace(/[*~^]/g, '')                      // emphasis marks join, so *旋*轉 stays 旋轉
    .replace(/(?<![\p{L}\p{N}_])_+|_+(?![\p{L}\p{N}_])/gu, '')  // _emphasis_ at a word edge
    .replace(/_/g, ' ')                         // p_value: an underscore inside a word separates words
    .replace(/\\?[[\]]/g, ' ');
}

// The classes of an attribute block: its `.`-prefixed tokens, never text inside a quoted attribute value.
function classesOf(attrs) {
  return attrs.replace(/"[^"]*"|'[^']*'/g, '""').split(/\s+/).filter((t) => t.startsWith('.')).map((t) => t.slice(1));
}

// A fenced div line: `::: {...}` or `::: word` opens, a bare `:::` closes. Indented fences count too.
function divFence(line) {
  const t = line.trim();
  if (!t.startsWith(':::')) return null;
  const rest = t.replace(/^:+/, '').replace(/:+$/, '').trim();
  if (!rest) return { close: true };
  const brace = rest.match(new RegExp('^' + ATTR));
  return { classes: brace ? classesOf(brace[1]) : [rest.split(/\s+/)[0]] };
}

// The lines of a .qmd that are read: no front matter, no fenced code, no fenced div with a skipped class.
function qmdLines(all) {
  let i = 0;
  if (all[0]?.trim() === '---') {
    let j = 1;
    while (j < all.length && !/^(---|\.\.\.)\s*$/.test(all[j])) j++;
    if (j < all.length) i = j + 1;            // no closing line: not front matter, read it all
  }
  const out = [];
  let code = null, skipDepth = 0;
  for (; i < all.length; i++) {
    const line = all[i];
    if (code) {
      const close = line.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === code[0] && close[1].length >= code.length) code = null;
      continue;
    }
    const open = line.match(/^\s*(?:(?:[-*+]|\d{1,9}[.)])\s+)?(`{3,}(?!.*`)|~{3,})/);
    if (open) { code = open[1]; continue; }
    const div = divFence(line);
    if (div) {
      if (skipDepth) { skipDepth += div.close ? -1 : 1; continue; }
      if (!div.close && div.classes.some((c) => SKIP.has(c))) { skipDepth = 1; continue; }
    }
    if (!skipDepth) out.push({ no: i + 1, text: line });
  }
  return out;
}

// The column after a line's leading characters, a tab moving to the next multiple of 4.
const width = (lead) => { let c = 0; for (const ch of lead) c = ch === '\t' ? c + 4 - (c % 4) : c + 1; return c; };
const QMD_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(.*)$/;
const QMD_HEADING = /^ {0,3}(#{1,3})(?:\s+(.*?))?\s*$/;
const ANY_HEADING = /^ {0,3}#{1,6}(\s|$)/;

// One label at the start of a list item's text: **X** with its delimiters touching X, or a [X]{...} span
// with a class in --label-classes.
function labelOf(text) {
  // bold-italic ***X***, or bold **X** whose text may open with an italic *x*
  const bold = text.match(/^(\*{3})(?![\s*])(.+?)(?<![\s\\])\*{3}(?!\*)[:.：]?\s*(.*)$/)
    || text.match(/^(\*{2})(?!\s|\*\s|\*\*)(.+?)(?<![\s\\])\*{2}(?!\*)[:.：]?\s*(.*)$/);  // not "*** p < .001"
  if (bold && /[^*\s]/.test(bold[2])) return { label: bold[2], rest: bold[3] };
  const span = text.match(new RegExp(String.raw`^\[((?:\\.|[^\]\\])+)\]` + ATTR + String.raw`\s*(.*)$`));
  if (span && classesOf(span[2]).some((c) => LABEL_CLASSES.has(c))) return { label: span[1].trim(), rest: span[3] };
  return null;
}

function headingText(raw) {
  return raw.replace(new RegExp(String.raw`\s*` + ATTR + String.raw`\s*$`), '').replace(/(?:^|\s+)#+\s*$/, '').trim();
}

// A list item's text after its label: the rest of its first line and the lines indented under it, up to a
// blank line, a nested item, a heading or a less indented line; then its first sentence.
function itemRest(lines, k, indent, column, rest) {
  const parts = [rest];
  let blank = false;
  for (let j = k + 1; j < lines.length; j++) {
    const t = lines[j].text;
    if (!t.trim()) { blank = true; continue; }   // after a blank line the next paragraph must reach the content column
    if (QMD_ITEM.test(t) || ANY_HEADING.test(t) || divFence(t)) break;
    const lead = width(t.match(/^[ \t]*/)[0]);
    if (lead <= indent || (blank && lead < column)) break;
    blank = false;                                 // later lines of that paragraph may be lazy
    parts.push(t.trim());
  }
  return firstSentence(plainMd(parts.join(' ')));
}

function parseQmd(all) {
  const lines = qmdLines(all);
  const items = [];
  lines.forEach(({ no, text }, k) => {
    const heading = text.match(QMD_HEADING);
    if (heading) {
      const shown = headingText(heading[2] ?? '');   // may be empty: an untitled slide is listed too
      // The text after a heading: the next line that is not empty and not a div fence, unless another
      // heading comes first. A list item loses its marker and lead-in label; a prose line is used as it is.
      let after = '';
      for (let j = k + 1; j < lines.length; j++) {
        const t = lines[j].text;
        if (!t.trim() || divFence(t) || /^\s*<!--.*-->\s*$/.test(t)) continue;
        if (ANY_HEADING.test(t)) break;
        const it = t.match(QMD_ITEM);
        after = it ? (labelOf(it[4])?.rest ?? it[4]) : t;
        break;
      }
      items.push({ no, kind: 'heading', text: shown, plain: plainMd(shown), after: plainMd(after) });
      return;
    }
    const item = text.match(QMD_ITEM);
    if (!item) return;
    const found = labelOf(item[4]);
    if (found) {
      items.push({ no, kind: 'label', text: found.label.trim(), plain: plainMd(found.label),
        after: itemRest(lines, k, width(item[1]), width(item[1] + item[2] + item[3]), found.rest) });
    }
  });
  return items;
}

// ---------------------------------------------------------------------------------------------------------
// Beamer.
const VERBATIM = /\\begin\{((?:verbatim|Verbatim|lstlisting|minted|comment)\*?)\}/;
const MATH_OPEN = /(?<!\\)\\\[|(?<!\\)\$\$|\\begin\{(equation|align|alignat|gather|multline|eqnarray|displaymath|flalign)(\*?)\}/;

// The lines of a .tex that are read: comments removed, verbatim environments and display math (on one line
// or over several) replaced by nothing.
function texLines(all) {
  const out = [];
  let verb = null, math = null;
  all.forEach((raw, i) => {
    // inline verbatim first: its text may hold %, \\section or braces
    let rest = raw.replace(/\\verb\*?([^A-Za-z\s])[^\n]*?\1/g, ' ').replace(/(^|[^\\])((?:\\\\)*)%.*/, '$1$2');
    let keep = '';
    while (rest) {
      if (verb) {
        const j = rest.indexOf(`\\end{${verb}}`);
        if (j < 0) { rest = ''; break; }
        rest = rest.slice(j + verb.length + 6); verb = null; continue;
      }
      if (math) {
        const j = rest.indexOf(math);
        if (j < 0) { rest = ''; break; }
        rest = rest.slice(j + math.length); math = null; continue;
      }
      const v = rest.match(VERBATIM), m = rest.match(MATH_OPEN);
      const first = [v, m].filter(Boolean).sort((a, b) => a.index - b.index)[0];
      if (!first) { keep += rest; break; }
      keep += rest.slice(0, first.index) + ' ';
      if (first === v) verb = v[1];
      else math = m[0] === '\\[' ? '\\]' : m[0] === '$$' ? '$$' : `\\end{${m[1]}${m[2]}}`;
      rest = rest.slice(first.index + first[0].length);
    }
    out.push({ no: i + 1, text: keep, blank: !raw.trim() });
  });
  return out;
}

// The balanced {...} group starting at s[i] (skipping spaces), or null.
function group(s, i) {
  while (s[i] === ' ' || s[i] === '\t') i++;
  if (s[i] !== '{') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth === 0) return { text: s.slice(i + 1, j), end: j + 1 };
  }
  return null;
}

// Optional <overlay> and [option] arguments after a command, starting at s[i]; returns the index after them.
function skipOptions(s, i) {
  for (;;) {
    let j = i;
    while (s[j] === ' ' || s[j] === '\t') j++;
    if (s[j] === '<') { const e = s.indexOf('>', j); if (e < 0) return i; i = e + 1; continue; }
    if (s[j] !== '[') return i;
    let depth = 0, e = -1;
    for (let k = j + 1; k < s.length; k++) {
      if (s[k] === '\\') { k++; continue; }
      if (s[k] === '{') depth++;
      else if (s[k] === '}') depth--;
      else if (s[k] === ']' && depth <= 0) { e = k; break; }
    }
    if (e < 0) return i;
    i = e + 1;
  }
}

const TITLE_CMD = /\\(?:section\*?|frametitle|begin\{frame\})/g;
function titleOf(t) {
  for (const m of t.matchAll(TITLE_CMD)) {
    const g = group(t, skipOptions(t, m.index + m[0].length));
    if (g) return g.text.trim();
  }
  return null;
}

// An \item, with its optional overlay and argument, that opens with \textbf{X}.
function texItem(t) {
  const m = t.match(/^\s*\\item\b/);
  if (!m) return null;
  const i = skipOptions(t, m[0].length);
  const b = t.slice(i).match(/^\s*\\textbf/);
  if (!b) return { label: null, rest: t.slice(i) };
  const g = group(t, i + b[0].length);
  return g ? { label: g.text.trim(), rest: t.slice(g.end) } : { label: null, rest: t.slice(i) };
}

// LaTeX markup that is not words: arguments that are keys or targets, environments, inline math, commands
// with their overlay and option arguments, escaped characters, braces.
function plainTex(s) {
  return s
    .replace(/\\(?:cite[a-zA-Z]*|[a-zA-Z]*ref|eqref|label|url|includegraphics|input|include)\*?\s*(?:(?:<[^>]*>|\[[^\]]*\])\s*)*\{[^{}]*\}/g, ' ')
    .replace(/\\href\s*\{[^{}]*\}/g, ' ')
    .replace(/\\(?:begin|end)\{[^}]*\}(?:<[^>]*>|\[[^\]]*\]|\{[^}]*\})*/g, ' ')
    .replace(/\\\\\*?(?:\[[^\]]*\])?/g, ' ')
    .replace(/\\\(.*?\\\)|(?<!\\)\\\[.*?\\\]/g, ' ')
    .replace(/(?<!\\)\$(?:\\.|[^$\\])*\$/g, ' ')
    .replace(/\\[A-Za-z@]+\*?(?:<[^>]*>|\[[^\]]*\])*/g, ' ')
    .replace(/\\./g, ' ')
    .replace(/[{}~]/g, ' ');
}

// A line that ends the text after a title: another title, or a frame boundary.
const TEX_BOUNDARY = /\\(?:section|frametitle)\b|\\(?:begin|end)\{frame\}/;

function parseTex(all) {
  const lines = texLines(all);
  const items = [];
  lines.forEach(({ no, text }, k) => {
    const title = titleOf(text);
    if (title !== null) {
      let after = '';
      for (let j = k + 1; j < lines.length; j++) {
        const t = lines[j].text;
        if (TEX_BOUNDARY.test(t)) break;
        const it = texItem(t);
        const candidate = it ? it.rest : t;
        if (plainTex(candidate).trim()) { after = candidate; break; }
      }
      items.push({ no, kind: 'heading', text: title, plain: plainTex(title), after: plainTex(after) });
      return;
    }
    const it = texItem(text);
    if (!it || it.label === null) return;
    // the item's text: the rest of its line and the next lines up to another item, an environment or a title
    const parts = [it.rest];
    for (let j = k + 1; j < lines.length; j++) {
      const { text: t, blank } = lines[j];
      if (/\\item\b|\\(?:begin|end)\{/.test(t) || TEX_BOUNDARY.test(t)) break;
      if (blank) continue;                          // a paragraph break stays inside the item
      if (t.trim()) parts.push(t.trim());           // a comment-only or display-math-only line is passed over
    }
    items.push({ no, kind: 'label', text: it.label, plain: plainTex(it.label),
      after: firstSentence(plainTex(parts.join(' ')).replace(/\s+/g, ' ').trim()) });
  });
  return items;
}

// ---------------------------------------------------------------------------------------------------------
function main() {
  const decks = [['qmd', QMD, parseQmd]];
  if (TEX !== null) decks.push(['tex', TEX, parseTex]);
  const read = decks.map(([name, file, parse]) => ({ file, parse, ...readLines(name, file) }));
  const bad = read.find((r) => r.error);
  if (bad) {
    // set the status and return, so the message is written before the process ends
    console.error(bad.error);
    process.exitCode = 2;
    return;
  }
  let total = 0, repeats = 0;
  for (const { file, parse, lines } of read) {
    for (const it of parse(lines)) {
      const word = repeatOf(firstContentWord(it.plain), it.after);
      total++;
      if (word) repeats++;
      // names and text come from the deck folder: printable (#51)
      console.log(`${printable(file)}:${it.no}: ${it.kind}: ${printable(it.text)}${word ? ` -- repeats: ${word}` : ''}`);
    }
  }
  console.log(`${total} item(s), ${repeats} repeat(s)`);
  // no process.exit here: an explicit exit can cut off output still being written to a pipe
}

main();
