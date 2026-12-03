#!/usr/bin/env node
'use strict';
// MCP server for the Automation Review Assistant. It speaks the Model Context Protocol over
// stdio (newline-delimited JSON-RPC 2.0) and exposes one tool, `review_files`.
//
// Register it with Claude Code (run once, from the repo root):
//   claude mcp add review-assistant -- node tools/review-assistant/mcp-server.js
//
// The tool calls the same library as the command line, so the file limits, cost cap,
// retries and usage logging are identical.

const readline = require('readline');
const { reviewFiles, CODE } = require('./lib/review');

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'review-assistant', version: '1.0.0' };

const TOOLS = [
  {
    name: 'review_files',
    description:
      'Review test code files (.ts, .js, .feature) in this repository against the test-automation rules. ' +
      'Returns a summary and findings with file, line, severity, rule and suggestion. ' +
      'Set dry_run to check the inputs and size without calling Claude.',
    inputSchema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: 10,
          description: 'Repository-relative paths, for example src/pages/CartPage.ts',
        },
        max_cost_usd: { type: 'number', description: 'Stop retrying at this cost (default 0.25)' },
        model: { type: 'string', description: 'Claude model id (default claude-haiku-5-5)' },
        dry_run: { type: 'boolean', description: 'Only check inputs and size' },
      },
      required: ['files'],
      additionalProperties: false,
    },
  },
];

function send(message) {
  process.stdout.write(JSON.stringify(message) + '\n');
}

function reply(id, result) {
  send({ jsonrpc: '2.0', id, result });
}

function replyError(id, code, message) {
  send({ jsonrpc: '2.0', id, error: { code, message } });
}

// Runs a tool call. Failures come back as a tool result with isError, so the model sees
// the reason instead of a protocol error.
function callTool(name, args) {
  if (name !== 'review_files') {
    return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] };
  }
  if (!args || !Array.isArray(args.files) || args.files.length === 0 || !args.files.every((f) => typeof f === 'string')) {
    return { isError: true, content: [{ type: 'text', text: 'files must be a non-empty array of strings' }] };
  }
  const options = {};
  if (args.max_cost_usd !== undefined) options.maxCost = Number(args.max_cost_usd);
  if (args.model !== undefined) options.model = String(args.model);

  const result = reviewFiles(args.files, options, { dryRun: Boolean(args.dry_run), write: true });
  if (result.code !== CODE.ok) {
    return {
      isError: true,
      content: [{ type: 'text', text: JSON.stringify({ exitCode: result.code, error: result.error }, null, 2) }],
    };
  }
  const body = result.dryRun
    ? { dryRun: true, ...result.output }
    : { ...result.output, resultFile: result.outFile };
  return { content: [{ type: 'text', text: JSON.stringify(body, null, 2) }] };
}

function handle(line) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return replyError(null, -32700, 'Parse error');
  }
  const { id, method, params } = msg;
  const isNotification = id === undefined;

  switch (method) {
    case 'initialize':
      return reply(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      });
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return undefined;
    case 'ping':
      return isNotification ? undefined : reply(id, {});
    case 'tools/list':
      return reply(id, { tools: TOOLS });
    case 'tools/call':
      return reply(id, callTool(params?.name, params?.arguments));
    default:
      if (isNotification) return undefined;
      return replyError(id, -32601, `Method not found: ${method}`);
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  if (line.trim()) handle(line);
});
rl.on('close', () => process.exit(0));
