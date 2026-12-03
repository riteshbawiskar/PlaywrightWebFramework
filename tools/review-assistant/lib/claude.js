'use strict';
// One Claude Code call, with every failure mode turned into a result the caller can read.
// Nothing here throws for a normal failure: the caller decides what to do.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const usageLog = path.join(repoRoot, 'docs', 'ai-usage', 'usage-log.csv');
const USAGE_HEADER = [
  'timestamp', 'task', 'model', 'input_tokens', 'output_tokens',
  'cache_read_tokens', 'cache_creation_tokens', 'cost_usd', 'duration_ms', 'is_error',
];

// Runs `claude -p <prompt>` and returns:
//   { ok, text, costUsd, usage, durationMs, error }
// `command` can be overridden in tests.
function callClaude({ prompt, model, timeoutMs, command = 'claude' }) {
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  const r = spawnSync(command, ['-p', prompt, '--model', model, '--output-format', 'json'], {
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 20 * 1024 * 1024,
  });

  const fail = (error) => ({ ok: false, text: '', costUsd: 0, usage: {}, durationMs: elapsed(), error });

  if (r.error) {
    if (r.error.code === 'ENOENT') return fail(`Claude Code CLI not found ("${command}"). Install it and check PATH.`);
    if (r.error.code === 'ETIMEDOUT') return fail(`Claude Code did not answer within ${timeoutMs} ms.`);
    return fail(`Claude Code call failed: ${r.error.message}`);
  }
  if (r.signal) return fail(`Claude Code was stopped by signal ${r.signal}.`);
  if (r.status !== 0) {
    const detail = String(r.stderr || '').trim().slice(0, 300);
    return fail(`Claude Code exited with code ${r.status}${detail ? `: ${detail}` : ''}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(r.stdout);
  } catch {
    return fail('Claude Code did not return JSON, so the output cannot be checked.');
  }
  const usage = parsed.usage ?? {};
  const base = {
    text: String(parsed.result ?? ''),
    costUsd: Number(parsed.total_cost_usd ?? 0),
    usage,
    durationMs: Number(parsed.duration_ms ?? elapsed()),
  };
  if (parsed.is_error) {
    return { ...base, ok: false, error: `Claude returned an error: ${base.text.slice(0, 300)}` };
  }
  return { ...base, ok: true, error: null };
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Appends one row to the shared usage log, the same file scripts/ai-usage.js writes.
// Failed calls are logged too, so the log never hides them. The prompt is not stored.
function recordUsage({ task, model, result }) {
  const u = result.usage ?? {};
  const row = [
    new Date().toISOString(),
    task,
    model,
    u.input_tokens ?? 0,
    u.output_tokens ?? 0,
    u.cache_read_input_tokens ?? 0,
    u.cache_creation_input_tokens ?? 0,
    result.costUsd ?? 0,
    result.durationMs ?? 0,
    result.ok ? 'no' : 'yes',
  ];
  fs.mkdirSync(path.dirname(usageLog), { recursive: true });
  if (!fs.existsSync(usageLog)) fs.writeFileSync(usageLog, USAGE_HEADER.join(',') + '\n');
  fs.appendFileSync(usageLog, row.map(csvCell).join(',') + '\n');
  return row;
}

module.exports = { callClaude, recordUsage, repoRoot };
