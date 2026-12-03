#!/usr/bin/env node
'use strict';
// Automation Review Assistant, command line.
//
// Usage:
//   node tools/review-assistant/review.js src/pages/CartPage.ts src/steps/ui.steps.ts
//   node tools/review-assistant/review.js --dry-run src/steps/api.steps.ts
//   node tools/review-assistant/review.js --model claude-sonnet-5-5 --max-cost 0.50 src/flows/shoppingFlows.ts
//
// Options:
//   --model <id>      default: claude-haiku-5-5 (or AI_MODEL)
//   --max-cost <usd>  stop retrying once the run's cost reaches this (default 0.25)
//   --retries <n>     retries after an invalid reply (default 1)
//   --timeout <s>     seconds to wait for each call (default 180)
//   --out <file>      where to write the result (default test-output/review/review-<time>.json)
//   --dry-run         check the inputs and show the size, without calling Claude
//
// Exit codes:
//   0 reviewed and written     1 bad input or usage     2 Claude call failed
//   3 reply not valid after retries     4 cost limit reached before a valid reply

const { reviewFiles, CODE } = require('./lib/review');

function parseArgs(argv) {
  const opts = { files: [], options: {}, outFile: null, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`${arg} needs a value`);
      return argv[++i];
    };
    if (arg === '--model') opts.options.model = next();
    else if (arg === '--max-cost') opts.options.maxCost = Number(next());
    else if (arg === '--retries') opts.options.retries = Number(next());
    else if (arg === '--timeout') opts.options.timeoutS = Number(next());
    else if (arg === '--out') opts.outFile = next();
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg.startsWith('--')) throw new Error(`unknown option ${arg}`);
    else opts.files.push(arg);
  }
  return opts;
}

function printFindings(findings) {
  if (findings.length === 0) {
    console.log('No findings.');
    return;
  }
  for (const f of findings) {
    console.log(`  ${f.file}:${f.line} [${f.severity}] ${f.rule} - ${f.message}`);
  }
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    console.error('Usage: node tools/review-assistant/review.js [options] <file> [file...]');
    return CODE.input;
  }
  if (args.files.length === 0) {
    console.error('Usage: node tools/review-assistant/review.js [options] <file> [file...]');
    return CODE.input;
  }

  const result = reviewFiles(args.files, args.options, {
    dryRun: args.dryRun,
    outFile: args.outFile,
  });

  if (result.code !== CODE.ok) {
    console.error(result.error);
    return result.code;
  }
  if (result.dryRun) {
    const o = result.output;
    console.log(`Files: ${o.files.join(', ')}`);
    console.log(`Size: ${o.bytes} bytes, about ${o.estimatedInputTokens} input tokens (estimate)`);
    console.log(`Dry run: prompt is ${o.promptCharacters} characters (about ${o.estimatedPromptTokens} tokens). Nothing sent.`);
    return CODE.ok;
  }
  console.log(`Summary: ${result.output.summary}`);
  printFindings(result.output.findings);
  console.log(`Cost this run: $${result.output.costUsd.toFixed(4)} over ${result.output.attempts.length} attempt(s)`);
  console.log(`Result written to ${result.outFile}`);
  return CODE.ok;
}

module.exports = { parseArgs };
if (require.main === module) process.exitCode = main();
