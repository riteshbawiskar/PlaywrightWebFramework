import { Then } from '@cucumber/cucumber';
import * as fs from 'fs';
import * as path from 'path';

// Demo only: a run counter that makes the scenario above flaky.
// CI runners start with an empty test-output/, so the counter would always be
// on run 1 there and the check would always fail. Skip the flake on CI.
const COUNTER = path.join(process.cwd(), 'test-output', 'demo-flaky-counter.txt');

Then('the demo flaky check should pass', function () {
  if (process.env.CI) return;
  fs.mkdirSync(path.dirname(COUNTER), { recursive: true });
  const previous = fs.existsSync(COUNTER) ? Number(fs.readFileSync(COUNTER, 'utf8')) : 0;
  const run = previous + 1;
  fs.writeFileSync(COUNTER, String(run));
  if (run % 2 === 1) {
    throw new Error(`Demo flaky check failed on run ${run} (odd runs fail)`);
  }
});
