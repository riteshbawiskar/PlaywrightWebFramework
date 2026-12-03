# Automation Review Assistant

An AI-powered reviewer for this repository's test code. It reads Cucumber steps, Playwright page objects, and API helpers, checks them against test-automation rules, and returns structured findings: file, line, severity, rule, message, and a suggested fix.

It runs as a command-line tool, and as an MCP server that Claude Code can call as a tool.

## Setup

1. Install and sign in to Claude Code (the `claude` command). No API key is stored in this repository.
2. From the repository root, nothing else is needed: the tool uses only Node.js built-in modules.

## Command-line use

```bash
# Review one or more files
node tools/review-assistant/review.js src/pages/CartPage.ts src/steps/ui.steps.ts

# Check the inputs and size without calling Claude (free)
node tools/review-assistant/review.js --dry-run src/steps/api.steps.ts

# Choose a model and a cost cap for this run
node tools/review-assistant/review.js --model claude-sonnet-5-5 --max-cost 0.50 src/flows/shoppingFlows.ts

# Run the offline tests (no Claude call)
node --test tools/review-assistant/test/review.test.js
```

Example output:

```
Summary: One CSS class-based locator in CartPage.ts; no fixed waits, unasserted actions, or hardcoded secrets found.
  src/pages/CartPage.ts:4 [medium] css-class-locator - '.cartSection h3' depends on a CSS class and DOM path ...
Cost this run: $0.0105 over 1 attempt(s)
Result written to test-output/review/review-<timestamp>.json
```

Options:

| Option | Default | Meaning |
|---|---|---|
| `--model <id>` | `claude-haiku-5-5` (or `AI_MODEL`) | Model for the review |
| `--max-cost <usd>` | `0.25` | Stop retrying once the run's cost reaches this |
| `--retries <n>` | `1` | Retries after a reply that fails validation |
| `--timeout <s>` | `180` | Seconds to wait for each call |
| `--out <file>` | `test-output/review/review-<time>.json` | Where the result is written |
| `--dry-run` | off | Check inputs and show the size, send nothing |

## Use as an MCP tool

Register it once from the repository root:

```bash
claude mcp add review-assistant -- node tools/review-assistant/mcp-server.js
```

Claude Code then has one tool, `review_files`, with arguments `files` (required, up to 10 repository paths), `max_cost_usd`, `model`, and `dry_run`. The tool calls the same code as the command line, so the limits and logging are the same.

The server speaks MCP over stdio (JSON-RPC 2.0, newline-delimited) and implements `initialize`, `tools/list`, and `tools/call`.

## Structured output

Every successful run writes one JSON file:

```json
{
  "reviewedAt": "2026-12-03T05:49:32.548Z",
  "model": "claude-haiku-5-5",
  "files": ["src/pages/CartPage.ts"],
  "summary": "One CSS class-based locator ...",
  "findings": [
    {
      "file": "src/pages/CartPage.ts",
      "line": 4,
      "severity": "medium",
      "rule": "css-class-locator",
      "message": "...",
      "suggestion": "..."
    }
  ],
  "costUsd": 0.0105,
  "attempts": [{ "attempt": 1, "ok": true, "costUsd": 0.0105, "error": null }]
}
```

Allowed values:
- `severity`: `high`, `medium`, `low`
- `rule`: `fixed-wait`, `css-class-locator`, `weak-assertion`, `shared-state`, `hardcoded-secret`, `unclear-name`, `other`

Claude's reply is not trusted. The reply must be one JSON object, every finding must point to a file that was sent, the line must be a positive integer, and the message must be 300 characters or fewer. A reply that fails any check is sent back once with the reasons (`--retries`). If it still fails, nothing is written.

## Error handling

| Situation | What happens | Exit code |
|---|---|---|
| Bad option, missing file, file outside the repo | Refused before any call | 1 |
| File may hold credentials (`.env`, names with `secret`, `credential`, `.pem`, `.key`) | Refused before any call | 1 |
| Claude CLI not installed | Reported as a failed call | 2 |
| Call times out (`--timeout`) | Reported as a failed call | 2 |
| Claude exits with an error, or returns an error result | Reported as a failed call | 2 |
| Reply is not JSON, or fails validation, after all retries | Nothing written | 3 |
| Cost cap reached before a valid reply | Stops retrying | 4 |

Every failure prints a reason. A failed call is still written to the usage log, so the log shows failures as well as successes.

## Token and cost management

- **Input limits, checked before any call:** at most 10 files, 40 KB per file, and 120 KB per run. That is about 30,000 input tokens at most (estimated at 4 characters per token).
- **Cost cap:** `--max-cost` (default $0.25). The tool never retries once the run's cost reaches the cap.
- **Retries:** one by default, and only for a reply that fails validation. A timeout or a CLI error is not retried.
- **Cheap default model:** `claude-haiku-5-5`. Pick a stronger model per run with `--model`.
- **Dry run:** `--dry-run` shows the size and the prompt length before any spending.
- **Usage log:** each call is appended to [docs/ai-usage/usage-log.csv](../../docs/ai-usage/usage-log.csv), with tokens, cost, duration, and whether it failed. The prompt is not stored, because it contains test code. `node scripts/ai-usage.js summary` shows the totals.
- **Cost per run:** a typical single-file review on Haiku costs about $0.01 (measured on `CartPage.ts`).

The token count before a call is an estimate. The real numbers come from Claude Code after each call.

## Structure

| File | Role |
|---|---|
| [review.js](review.js) | Command-line entry point and exit codes |
| [mcp-server.js](mcp-server.js) | MCP server exposing `review_files` |
| [lib/review.js](lib/review.js) | The review: calls, retries, cost cap, output (shared by both) |
| [lib/prompt.js](lib/prompt.js) | Rules, a worked example, output shape, numbered lines |
| [lib/findings.js](lib/findings.js) | Parses and validates Claude's reply |
| [lib/budget.js](lib/budget.js) | Input limits and the secrets-file block |
| [lib/claude.js](lib/claude.js) | One Claude Code call, every failure mode, usage logging |
| [test/review.test.js](test/review.test.js) | 12 offline tests |

## Limits

- The review is a second opinion. It can miss problems and can flag things that are fine, so a person decides what changes.
- It sends only the files you name. It does not read the rest of the repository.
- Findings are checked for shape, not for truth. A finding can name a real file and line and still be wrong about the problem.
- The cost figure is from one measured run. Larger reviews cost more.
- The MCP server has been tested over stdio with test messages. Test it in Claude Code with `claude mcp list` before relying on it.
