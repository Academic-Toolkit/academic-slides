// Tests for the label and heading rule of academic-slide-design and its documentation (issue #77).
// Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = path.join(ROOT, 'plugins/academic-slides/skills');
const read = (rel) => readFileSync(path.join(SKILLS, rel), 'utf8');

// spec-example: slide-label-guidance / layout rules state the label and heading rule with examples
test('layout rules state the label and heading rule with examples', () => {
  const rules = read('academic-slide-design/references/layout-rules.md');
  const row = rules.split('\n').find((l) => /lead-in label/i.test(l) && /heading/i.test(l) && l.startsWith('|'));
  assert.ok(row, 'no table row names lead-in labels and headings');
  assert.match(row, /refers back|names it again/i);
  assert.match(rules, /Violating example/);
  assert.match(rules, /Compliant example/);
});

// spec-example: slide-label-guidance / the ten rules point to the label rule
test('the ten rules point to the label rule', () => {
  const skill = read('academic-slide-design/SKILL.md');
  const ten = skill.slice(skill.indexOf('## The ten rules'), skill.indexOf('## References'));
  const rule = ten.split('\n').find((l) => /lead-in label/i.test(l));
  assert.ok(rule, 'no rule among the ten names lead-in labels');
  assert.match(rule, /heading/i);
  assert.match(rule, /layout-rules\.md/);
});

// spec-example: slide-label-guidance / poster task list sends the text to perspective-writer
test('poster task list sends the text to perspective-writer', () => {
  const skill = read('academic-slide-design/SKILL.md');
  const tasks = skill.slice(skill.indexOf('## Step 0'));
  const step = tasks.split('\n').find((l) => /perspective-writer/.test(l) && /TaskCreate/.test(l));
  assert.ok(step, 'no task-list step calls perspective-writer');
  assert.match(step, /poster/i);
  assert.match(step, /not the layout/i);
  assert.match(step, /deck/i);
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
