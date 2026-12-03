'use strict';
// Builds the review prompt: the rules, one worked example (few-shot), the output shape,
// and the files with line numbers so findings can cite exact lines.

const { RULES } = require('./findings');

const RULE_GUIDE = `
Rules to check (these are this repository's own standards):
- fixed-wait: waitForTimeout or sleep. Wait for a specific condition instead.
- css-class-locator: a CSS class or deep DOM path used as a locator where a role or visible text would do.
- weak-assertion: an action with no expect() after it, or an assertion that cannot fail (for example expect(true)).
- shared-state: a scenario that depends on state another scenario left behind, and does not set its own state first.
- hardcoded-secret: a password, token or key written into code.
- unclear-name: a step, method or variable whose name does not say what it does.
- other: any other clear best-practice problem. Explain it in the message.
Report only real problems you can point to on a specific line. Do not report style preferences.`;

const EXAMPLE = `
Example of one finding (for format only, not a real finding):
{"file":"src/pages/CartPage.ts","line":12,"severity":"medium","rule":"fixed-wait","message":"waitForTimeout(2000) makes the test slow and still flaky.","suggestion":"Wait for the cart badge to show the expected count instead."}`;

const OUTPUT_SHAPE = `
Reply with one JSON object and nothing else, in this exact shape:
{"summary":"one sentence","findings":[{"file":"<one of the file paths given>","line":<positive integer>,"severity":"high|medium|low","rule":"<one of: ${RULES.join(', ')}>","message":"<at most 300 characters>","suggestion":"<short fix>"}]}
If there are no problems, return "findings":[].`;

// `files` is [{ path, content }]. Each line is prefixed with its number, e.g. "12| text".
function buildPrompt(files) {
  const body = files
    .map((f) => {
      const numbered = f.content
        .split('\n')
        .map((line, i) => `${i + 1}| ${line}`)
        .join('\n');
      return `--- FILE: ${f.path} ---\n${numbered}`;
    })
    .join('\n\n');
  return [
    'You are reviewing automated test code (Cucumber steps, Playwright page objects, API helpers).',
    RULE_GUIDE,
    EXAMPLE,
    OUTPUT_SHAPE,
    '',
    'Files to review. The numbers before | are line numbers; do not include them in your output text.',
    '',
    body,
  ].join('\n');
}

// Short note appended on a retry, telling the model what was wrong with its last reply.
function retryNote(errors) {
  return `\nYour previous reply was rejected:\n- ${errors.slice(0, 5).join('\n- ')}\nReply again with only the corrected JSON object.`;
}

module.exports = { buildPrompt, retryNote };
