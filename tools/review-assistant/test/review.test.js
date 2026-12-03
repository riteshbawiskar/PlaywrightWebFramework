'use strict';
// Offline tests: no Claude call is made. Run with:
//   node --test tools/review-assistant/test/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { extractJson, validateFindings } = require('../lib/findings');
const { checkInputs, MAX_FILE_BYTES, MAX_FILES } = require('../lib/budget');
const { buildPrompt } = require('../lib/prompt');
const { callClaude } = require('../lib/claude');

const KNOWN = ['src/pages/CartPage.ts'];
const goodFinding = {
  file: 'src/pages/CartPage.ts',
  line: 12,
  severity: 'medium',
  rule: 'fixed-wait',
  message: 'waitForTimeout makes the test slow.',
  suggestion: 'Wait for the badge text instead.',
};

test('a well-formed reply passes validation', () => {
  const r = validateFindings({ summary: 'ok', findings: [goodFinding] }, KNOWN);
  assert.equal(r.ok, true);
  assert.deepEqual(r.errors, []);
});

test('an empty findings list is valid', () => {
  assert.equal(validateFindings({ summary: 'clean', findings: [] }, KNOWN).ok, true);
});

test('a finding that names a file that was not sent is rejected', () => {
  const r = validateFindings({ summary: 'x', findings: [{ ...goodFinding, file: 'src/other.ts' }] }, KNOWN);
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /reviewed files/);
});

test('an unknown rule, bad line, and bad severity are each rejected', () => {
  const r = validateFindings(
    { summary: 'x', findings: [{ ...goodFinding, rule: 'made-up', line: 0, severity: 'urgent' }] },
    KNOWN,
  );
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 3);
});

test('an over-long message is rejected', () => {
  const r = validateFindings({ summary: 'x', findings: [{ ...goodFinding, message: 'a'.repeat(301) }] }, KNOWN);
  assert.equal(r.ok, false);
});

test('a reply without a findings array is rejected', () => {
  assert.equal(validateFindings({ summary: 'x' }, KNOWN).ok, false);
  assert.equal(validateFindings(['not', 'an', 'object'], KNOWN).ok, false);
});

test('extractJson reads a fenced block and bare JSON with prose around it', () => {
  assert.deepEqual(extractJson('Here:\n```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('Result: {"a":2} done'), { a: 2 });
});

test('extractJson throws when there is no JSON', () => {
  assert.throws(() => extractJson('no json here'), /no JSON object/);
});

test('checkInputs rejects paths outside the repo, secrets files, and other extensions', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'review-test-'));
  fs.writeFileSync(path.join(root, 'ok.ts'), 'const a = 1;\n');
  fs.writeFileSync(path.join(root, '.env'), 'TEST_USER_PASSWORD=x\n');
  fs.writeFileSync(path.join(root, 'notes.md'), '# notes\n');
  assert.throws(() => checkInputs(['../outside.ts'], root), /outside the repository/);
  assert.throws(() => checkInputs(['.env'], root), /credentials/);
  assert.throws(() => checkInputs(['notes.md'], root), /only .ts, .js, .feature/);
  assert.throws(() => checkInputs(['missing.ts'], root), /not found/);
  const ok = checkInputs(['ok.ts'], root);
  assert.equal(ok.files[0].path, 'ok.ts');
  assert.equal(ok.bytes, Buffer.byteLength('const a = 1;\n'));
});

test('checkInputs enforces the per-file and per-run limits', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'review-test-'));
  fs.writeFileSync(path.join(root, 'big.ts'), 'x'.repeat(MAX_FILE_BYTES + 1));
  assert.throws(() => checkInputs(['big.ts'], root), /limit per file/);
  const many = Array.from({ length: MAX_FILES + 1 }, (_, i) => `f${i}.ts`);
  assert.throws(() => checkInputs(many, root), /limit per run/);
});

test('buildPrompt numbers each line so findings can cite it', () => {
  const p = buildPrompt([{ path: 'src/a.ts', content: 'first\nsecond' }]);
  assert.match(p, /1\| first/);
  assert.match(p, /2\| second/);
  assert.match(p, /--- FILE: src\/a\.ts ---/);
});

test('callClaude reports a missing CLI as a failed result, not a crash', () => {
  const r = callClaude({
    prompt: 'hi',
    model: 'claude-haiku-5-5',
    timeoutMs: 5000,
    command: 'definitely-not-a-real-claude-binary',
  });
  assert.equal(r.ok, false);
  assert.match(r.error, /not found/);
});
