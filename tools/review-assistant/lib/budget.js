'use strict';
// Limits on what is sent to Claude. Checked before any call, so an oversized or unsafe
// input fails fast and costs nothing.

const fs = require('fs');
const path = require('path');

const MAX_FILES = 10;
const MAX_FILE_BYTES = 40 * 1024;
const MAX_TOTAL_BYTES = 120 * 1024;
const ALLOWED_EXTENSIONS = ['.ts', '.js', '.feature'];
// Files that may hold credentials are never sent.
const BLOCKED_NAME = /(^|\/)\.env(\..*)?$|secret|credential|\.pem$|\.key$/i;

// Rough estimate: about 4 characters per token for English and code. This is an estimate
// for budgeting, not a count. The real numbers come back from Claude Code after each call.
function estimateTokens(bytes) {
  return Math.ceil(bytes / 4);
}

// Reads and checks the input files. Returns { files, bytes, estimatedTokens }.
// `files` holds { path, content } with paths relative to `root`, using forward slashes.
function checkInputs(inputs, root) {
  if (!inputs || inputs.length === 0) {
    throw new Error('no files given');
  }
  if (inputs.length > MAX_FILES) {
    throw new Error(`${inputs.length} files given; the limit per run is ${MAX_FILES}`);
  }
  const files = [];
  let total = 0;
  for (const input of inputs) {
    const abs = path.resolve(root, input);
    const rel = path.relative(root, abs);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`${input} is outside the repository`);
    }
    const posix = rel.split(path.sep).join('/');
    if (BLOCKED_NAME.test(posix)) {
      throw new Error(`${posix} may hold credentials, so it is not sent to Claude`);
    }
    if (!ALLOWED_EXTENSIONS.includes(path.extname(posix))) {
      throw new Error(`${posix}: only ${ALLOWED_EXTENSIONS.join(', ')} files can be reviewed`);
    }
    if (!fs.existsSync(abs)) {
      throw new Error(`${posix} not found`);
    }
    const content = fs.readFileSync(abs, 'utf8');
    const bytes = Buffer.byteLength(content);
    if (bytes > MAX_FILE_BYTES) {
      throw new Error(`${posix} is ${bytes} bytes; the limit per file is ${MAX_FILE_BYTES}`);
    }
    total += bytes;
    files.push({ path: posix, content });
  }
  if (total > MAX_TOTAL_BYTES) {
    throw new Error(`inputs total ${total} bytes; the limit per run is ${MAX_TOTAL_BYTES}`);
  }
  return { files, bytes: total, estimatedTokens: estimateTokens(total) };
}

module.exports = { MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_BYTES, checkInputs, estimateTokens };
