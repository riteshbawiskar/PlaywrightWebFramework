'use strict';
// Parses and validates the JSON that Claude returns. Claude's output is untrusted:
// anything that does not match the shape below is rejected, never written as a result.

const RULES = [
  'fixed-wait',
  'css-class-locator',
  'weak-assertion',
  'shared-state',
  'hardcoded-secret',
  'unclear-name',
  'other',
];
const SEVERITIES = ['high', 'medium', 'low'];
const MAX_MESSAGE_CHARS = 300;

// Pulls the first JSON object out of the model's text. Accepts a fenced ```json block
// or bare JSON with surrounding prose.
function extractJson(text) {
  const fenced = String(text).match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : String(text);
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end < start) {
    throw new Error('no JSON object found in the response');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

// Returns { ok, errors }. `knownFiles` is the list of files that were sent, so a finding
// cannot point at a file the model made up.
function validateFindings(obj, knownFiles) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['response must be a JSON object'] };
  }
  if (typeof obj.summary !== 'string') errors.push('"summary" must be a string');
  if (!Array.isArray(obj.findings)) {
    errors.push('"findings" must be an array');
    return { ok: false, errors };
  }
  obj.findings.forEach((f, i) => {
    const at = `findings[${i}]`;
    if (!f || typeof f !== 'object') {
      errors.push(`${at} must be an object`);
      return;
    }
    if (!knownFiles.includes(f.file)) errors.push(`${at}.file must be one of the reviewed files`);
    if (!Number.isInteger(f.line) || f.line < 1) errors.push(`${at}.line must be a positive integer`);
    if (!SEVERITIES.includes(f.severity)) errors.push(`${at}.severity must be one of ${SEVERITIES.join(', ')}`);
    if (!RULES.includes(f.rule)) errors.push(`${at}.rule must be one of ${RULES.join(', ')}`);
    if (typeof f.message !== 'string' || !f.message.trim()) {
      errors.push(`${at}.message must be a non-empty string`);
    } else if (f.message.length > MAX_MESSAGE_CHARS) {
      errors.push(`${at}.message must be ${MAX_MESSAGE_CHARS} characters or fewer`);
    }
    if (typeof f.suggestion !== 'string') errors.push(`${at}.suggestion must be a string`);
  });
  return { ok: errors.length === 0, errors };
}

module.exports = { RULES, SEVERITIES, extractJson, validateFindings };
