'use strict';
// The review itself, with no console output and no process exit. The CLI and the MCP
// server both call this, so the rules, limits and logging are the same in each.

const fs = require('fs');
const path = require('path');
const { checkInputs, estimateTokens } = require('./budget');
const { callClaude, recordUsage, repoRoot } = require('./claude');
const { extractJson, validateFindings } = require('./findings');
const { buildPrompt, retryNote } = require('./prompt');

const CODE = { ok: 0, input: 1, call: 2, invalid: 3, budget: 4 };

const DEFAULTS = {
  model: 'claude-haiku-5-5',
  maxCost: 0.25,
  retries: 1,
  timeoutS: 180,
};

// Runs one review. Returns { code, error, output, outFile, dryRun }:
//   code 0 with `output` (and `outFile` if one was written), or a non-zero code with `error`.
// `write` = false keeps the result in memory only. `dryRun` = true sends nothing.
function reviewFiles(files, options = {}, { dryRun = false, write = true, outFile = null } = {}) {
  const opts = { ...DEFAULTS, model: process.env.AI_MODEL || DEFAULTS.model, ...options };
  if (!(opts.maxCost > 0)) return { code: CODE.input, error: 'maxCost must be a positive number' };
  if (!(opts.retries >= 0 && Number.isInteger(opts.retries))) {
    return { code: CODE.input, error: 'retries must be 0 or more' };
  }
  if (!(opts.timeoutS > 0)) return { code: CODE.input, error: 'timeoutS must be a positive number' };

  let input;
  try {
    input = checkInputs(files, repoRoot);
  } catch (err) {
    return { code: CODE.input, error: `Input rejected: ${err.message}` };
  }

  const basePrompt = buildPrompt(input.files);
  const summaryInfo = {
    files: input.files.map((f) => f.path),
    bytes: input.bytes,
    estimatedInputTokens: input.estimatedTokens,
  };
  if (dryRun) {
    return {
      code: CODE.ok,
      dryRun: true,
      output: { ...summaryInfo, promptCharacters: basePrompt.length, estimatedPromptTokens: estimateTokens(basePrompt.length) },
    };
  }

  const knownFiles = summaryInfo.files;
  const task = `review: ${knownFiles.join(' ')}`.slice(0, 200);
  let prompt = basePrompt;
  let totalCost = 0;
  const attempts = [];
  const maxAttempts = 1 + opts.retries;
  let lastProblems = [];

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = callClaude({ prompt, model: opts.model, timeoutMs: opts.timeoutS * 1000 });
    recordUsage({ task, model: opts.model, result });
    totalCost += result.costUsd;
    attempts.push({ attempt, ok: result.ok, costUsd: result.costUsd, error: result.error });

    if (!result.ok) {
      return { code: CODE.call, error: `Claude call failed (attempt ${attempt}): ${result.error}`, attempts, costUsd: totalCost };
    }

    let problems;
    try {
      const parsed = extractJson(result.text);
      const check = validateFindings(parsed, knownFiles);
      problems = check.errors;
      if (check.ok) {
        const output = {
          reviewedAt: new Date().toISOString(),
          model: opts.model,
          files: knownFiles,
          summary: parsed.summary,
          findings: parsed.findings,
          costUsd: totalCost,
          attempts,
        };
        let written = null;
        if (write) {
          written = outFile ? path.resolve(outFile) : defaultOutPath();
          fs.mkdirSync(path.dirname(written), { recursive: true });
          fs.writeFileSync(written, JSON.stringify(output, null, 2) + '\n');
        }
        return { code: CODE.ok, output, outFile: written };
      }
    } catch (err) {
      problems = [`not valid JSON: ${err.message}`];
    }

    lastProblems = problems;
    if (attempt === maxAttempts) break;
    if (totalCost >= opts.maxCost) {
      return {
        code: CODE.budget,
        error: `Cost limit reached ($${totalCost.toFixed(4)} of $${opts.maxCost.toFixed(2)}). Not retrying. Last problems: ${problems.slice(0, 3).join('; ')}`,
        attempts,
        costUsd: totalCost,
      };
    }
    prompt = basePrompt + retryNote(problems);
  }

  return {
    code: CODE.invalid,
    error: `No valid reply after ${attempts.length} attempt(s). Last problems: ${lastProblems.slice(0, 3).join('; ')}`,
    attempts,
    costUsd: totalCost,
  };
}

function defaultOutPath() {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return path.join(repoRoot, 'test-output', 'review', `review-${stamp}.json`);
}

module.exports = { reviewFiles, CODE, DEFAULTS };
