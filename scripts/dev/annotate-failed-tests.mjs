// Usage: node scripts/dev/annotate-failed-tests.mjs <log of `node --test` output>
// Prints one GitHub `::error` annotation per failed test, so a failed run says which tests failed to anyone, not only to the repository's admins
// (see scripts/lib/failedTests.mjs). Prints nothing when no test failed, and always exits 0: the step that runs the tests keeps their exit code.
import fs from 'node:fs';
import { annotationsFor } from '../lib/failedTests.mjs';

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error('usage: node scripts/dev/annotate-failed-tests.mjs <test log>');
  process.exit(0);
}
for (const command of annotationsFor(fs.readFileSync(file, 'utf8'))) console.log(command);
