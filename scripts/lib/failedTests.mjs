// The tests that failed in the output of `node --test` (the TAP format it prints when nobody is watching a terminal), as GitHub annotations.
//
// Why: the log of a workflow run can be read only by people with admin rights on the repository, but an annotation is public. A deploy that
// stops in the browser tests used to say "Process completed with exit code 1" and nothing else, so nobody could tell which test it was.
// .github/actions/verify/action.yml runs scripts/dev/annotate-failed-tests.mjs after the browser tests; each failed test then shows up on the run's page.

/** Longest message GitHub shows well in one annotation; the rest of the error is in the log for whoever can open it. */
const MAX_MESSAGE = 480;

/** The text of a workflow command's message: percent, carriage return and newline are escaped, as GitHub asks. */
export function escapeAnnotation(text) {
  return String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

/**
 * Every failed test in a TAP log: { name, error } where error is the first lines of what the runner printed for it.
 * A failure looks like `not ok 4 - the name`, then an indented block that holds `error: 'one line'` or `error: |-` followed by the lines.
 */
export function failedTests(tap) {
  const lines = String(tap).split(/\r?\n/);
  const failed = [];
  for (let i = 0; i < lines.length; i += 1) {
    const head = /^not ok \d+ - (.*)$/.exec(lines[i]);
    if (!head) continue;
    const name = head[1].replace(/ # (SKIP|TODO).*$/, '').trim();
    let error = '';
    for (let j = i + 1; j < lines.length && !/^(not ok|ok|# Subtest)/.test(lines[j]); j += 1) {
      const field = /^\s+error:\s*(.*)$/.exec(lines[j]);
      if (!field) continue;
      const inline = field[1].trim();
      if (inline && !/^[|>][+-]?$/.test(inline)) {
        error = inline.replace(/^'(.*)'$/s, '$1');
      } else {
        // The lines of the error are indented deeper than the fields (`code:`, `stack:`); blank lines inside it are skipped.
        const taken = [];
        for (let k = j + 1; k < lines.length && taken.length < 4; k += 1) {
          if (!lines[k].trim()) continue;
          if (!/^\s{4,}\S/.test(lines[k])) break;
          taken.push(lines[k].trim());
        }
        error = taken.join(' / ');
      }
      break;
    }
    failed.push({ name, error });
  }
  return failed;
}

/** One `::error` workflow command per failed test (the first `limit`, GitHub shows few anyway), then one that counts the rest. */
export function annotationsFor(tap, limit = 10) {
  const failed = failedTests(tap);
  const commands = failed.slice(0, limit).map(({ name, error }) => {
    const message = `${name}${error ? ' -- ' + error : ''}`;
    return `::error title=Browser test failed::${escapeAnnotation(message.length > MAX_MESSAGE ? message.slice(0, MAX_MESSAGE - 1) + '…' : message)}`;
  });
  if (failed.length > limit) commands.push(`::error title=Browser test failed::${failed.length - limit} more failed tests, not listed here`);
  return commands;
}
