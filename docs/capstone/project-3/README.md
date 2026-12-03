# Project 3: Reusable AI-Powered QE Utility

Builds one reusable utility: the Automation Review Assistant. It reviews test code with Claude, using Claude Code and MCP tool calling, with structured output, token and cost limits, and error handling.

## Status

| Brief item | Where | Status |
|---|---|---|
| One reusable utility | [tools/review-assistant/](../../../tools/review-assistant/) | Built |
| MCP and tool calling | [mcp-server.js](../../../tools/review-assistant/mcp-server.js), tool `review_files` | Built. Called from Claude Code. |
| Context engineering, structured outputs | [lib/prompt.js](../../../tools/review-assistant/lib/prompt.js), [lib/findings.js](../../../tools/review-assistant/lib/findings.js) | Built. Numbered lines, one worked example, validated JSON reply |
| Token tracking and cost awareness | [lib/budget.js](../../../tools/review-assistant/lib/budget.js), [docs/ai-usage/usage-log.csv](../../ai-usage/usage-log.csv) | Built. Input limits, cost cap, dry run, every call logged |
| Error handling | [lib/claude.js](../../../tools/review-assistant/lib/claude.js), [review.js](../../../tools/review-assistant/review.js) | Built. Distinct exit codes; a forced timeout was tested |
| README, example usage, token-management notes | [tools/review-assistant/README.md](../../../tools/review-assistant/README.md) | Written |
| Code quality and modularity | [lib/](../../../tools/review-assistant/lib/), [test/](../../../tools/review-assistant/test/) | Split into five modules; 12 offline tests pass |
| Mentor acceptance (exit checkpoint) | Not yet done | Needs a mentor review against the Definition of Done |

## Definition of Done, as checked

- **Runs from the command line:** `node tools/review-assistant/review.js <file>`, with `--dry-run` for a free check.
- **Runs as an MCP tool:** registered with `claude mcp add`, and one call from Claude Code returned the expected result.
- **Token use is logged:** each call's tokens and cost go to the shared usage log, including failed calls.
- **Limits are documented:** 10 files, 40 KB per file, 120 KB per run, $0.25 cost cap, one retry for an invalid reply.
- **Failures are visible:** each failure has its own exit code and a reason, and nothing invalid is written.

## Measured so far

- One live review of `src/pages/CartPage.ts`: one valid finding, $0.0105.
- MCP call from Claude Code (dry run): returned the file size, $0.0059.
- Forced timeout: exit code 2, logged as a failed call.
- Offline tests: 12 of 12 pass.

The usage log covers scripted calls only. The MCP test was run directly through Claude Code and is not in the log.

## Where the code lives

- [tools/review-assistant/](../../../tools/review-assistant/)
- [docs/features/review-assistant.md](../../features/review-assistant.md): feature page with the flow
