// Tests for the label and heading rule of academic-slide-design and its documentation (issue #77).
// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = path.join(ROOT, 'plugins/academic-slides/skills');
const CHECK = path.join(SKILLS, 'slide-qa/scripts/check-labels.mjs');
const read = (rel) => readFileSync(path.join(SKILLS, rel), 'utf8');

// spec-example: slide-label-guidance / layout rules state the label and heading rule with examples
test('layout rules state the label and heading rule with examples', () => {
  const rules = read('academic-slide-design/references/layout-rules.md');
  const row = rules.split('\n').find((l) => /lead-in label/i.test(l) && /heading/i.test(l) && l.startsWith('|'));
  assert.ok(row, 'no table row names lead-in labels and headings');
  assert.match(row, /refers back|names it again/i);
  // the reason column
  assert.match(row, /read twice/i);
  // the examples show the rule: check-labels marks the violating block and not the compliant one
  const block = (name) => rules.slice(rules.indexOf(name)).split('```markdown\n')[1].split('```')[0];
  const listed = (md) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'labels-ex-'));
    writeFileSync(path.join(dir, 'ex.qmd'), md);
    const r = spawnSync(process.execPath, [CHECK, '--qmd', 'ex.qmd'], { cwd: dir, encoding: 'utf8' });
    return Number(r.stdout.trim().split('\n').at(-1).match(/(\d+) repeat/)[1]);
  };
  assert.ok(listed(block('Violating example')) >= 3, 'the violating example does not repeat');
  assert.equal(listed(block('Compliant example')), 0, 'the compliant example repeats');
});

// spec-example: slide-label-guidance / the ten rules point to the label rule
test('the ten rules point to the label rule', () => {
  const skill = read('academic-slide-design/SKILL.md');
  const ten = skill.slice(skill.indexOf('## The ten rules'), skill.indexOf('## References'));
  const rule = ten.split('\n').find((l) => /lead-in label/i.test(l));
  assert.ok(rule, 'no rule among the ten names lead-in labels');
  assert.match(rule, /^6\. /);
  // the label keeps only for a reference back; the heading keeps only for saying what follows
  assert.match(rule, /lead-in label stays only when the text refers back to it/i);
  assert.match(rule, /heading or (a )?slide title stays only when it says what follows/i);
  assert.match(rule, /layout-rules\.md/);
});

// spec-example: slide-label-guidance / poster task list sends the text to perspective-writer
test('poster task list sends the text to perspective-writer', () => {
  const skill = read('academic-slide-design/SKILL.md');
  const tasks = skill.slice(skill.indexOf('## Step 0'));
  const step = tasks.split('\n').find((l) => /perspective-writer/.test(l) && /TaskCreate/.test(l));
  assert.ok(step, 'no task-list step calls perspective-writer');
  assert.match(step, /when the work is a poster/i);
  assert.match(step, /before the poster text is final/i);
  assert.match(step, /not the layout/i);
  assert.match(step, /a slide deck skips this step/i);
});

// spec-example: slide-label-guidance / poster step reviews suggestions and reports a missing skill
test('poster step reviews suggestions and reports a missing skill', () => {
  const skill = read('academic-slide-design/SKILL.md');
  const step = skill.slice(skill.indexOf('## Step 0')).split('\n').find((l) => /perspective-writer/.test(l) && /TaskCreate/.test(l));
  assert.ok(step, 'no task-list step calls perspective-writer');
  assert.doesNotMatch(step, /apply what it finds/i);
  assert.match(step, /review its suggestions/i);
  assert.match(step, /only the ones the author accepts/i);
  assert.match(step, /not installed[^"]*skipped/i);
});

// spec-example: slide-label-check / slide-qa and the checklist document check-labels
test('slide-qa and the checklist document check-labels', () => {
  const qa = read('slide-qa/SKILL.md');
  const table = qa.slice(qa.indexOf('## The checks'), qa.indexOf('## Handouts'));
  assert.match(table, /check-labels\.mjs[^\n]*advisory/i);
  assert.match(qa.slice(qa.indexOf('## Step 0')), /check-labels/);
  assert.match(qa.slice(qa.indexOf('## Workflow')), /check-labels\.mjs/);
  assert.match(read('slide-qa/references/fix-table.md'), /check-labels/);
  assert.match(read('academic-slide-design/references/checklist.md'), /check-labels\.mjs/);
});
