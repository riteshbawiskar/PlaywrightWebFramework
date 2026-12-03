# Automation Review Assistant

## Why we added it

Test code drifts from the team's own rules: a fixed wait sneaks in, a CSS class becomes a locator, an assertion never runs. A person can catch these in review, but only when someone has time. The assistant applies the same rules to any named file, in seconds, and returns findings a person can act on. It is also the first reusable AI tool in this repository, so other teams can run it without reading our code.

## Purpose

- **Command line** (`tools/review-assistant/review.js`): reviews one or more files and writes a JSON result.
- **MCP tool** (`tools/review-assistant/mcp-server.js`): the same review as a `review_files` tool in Claude Code.
- **Structured output:** each finding has a file, line, severity, rule, message, and suggestion. Every reply is checked against that shape before anything is written.
- **Limits and cost:** input size limits, a cost cap, and a dry run that sends nothing.

```mermaid
flowchart TD
    A[Named test files] --> B{Inside the repo, allowed type, not a secrets file?}
    B -- no --> X[Refused before any call]
    B -- yes --> C{Within size limits?}
    C -- no --> X
    C -- yes --> D[Claude reviews the numbered lines]
    D --> E{Reply is valid JSON in the agreed shape?}
    E -- no, retries left --> D
    E -- no, no retries or cap reached --> Y[Nothing written; reason and exit code shown]
    E -- yes --> F[Findings written to test-output/review/]
    D --> G[Each call logged to docs/ai-usage/usage-log.csv]
```

## What we achieved after adding this feature: Automation Review Assistant

- **Works from two entry points:** the command line and a Claude Code tool. The MCP tool was called from Claude Code and returned the expected result.
- **One real review measured:** `src/pages/CartPage.ts` was reviewed for $0.0105 and produced one valid finding.
- **Errors are visible:** a forced timeout returned exit code 2 and was recorded as a failed call in the usage log.
- **Tested offline:** 12 tests cover validation, input limits, the secrets block, and the missing-CLI path. They run without a Claude call.

## Trade-offs

- **A second opinion, not a verdict.** The assistant can miss problems or flag things that are fine. A person decides what changes.
- **It sees only the files named.** It does not read the rest of the repository, so a rule that depends on other files cannot be checked.
- **Shape is checked, not truth.** A finding can name a real file and line and still describe the wrong problem.
- **Cost is measured per run,** and only for the runs we have made. A larger review costs more.

## Where the code lives

- [tools/review-assistant/review.js](../../tools/review-assistant/review.js): command line
- [tools/review-assistant/mcp-server.js](../../tools/review-assistant/mcp-server.js): MCP server
- [tools/review-assistant/lib/](../../tools/review-assistant/lib/): review, prompt, validation, limits, and the Claude call
- [tools/review-assistant/test/review.test.js](../../tools/review-assistant/test/review.test.js): offline tests
- [tools/review-assistant/README.md](../../tools/review-assistant/README.md): setup, options, exit codes, and limits
