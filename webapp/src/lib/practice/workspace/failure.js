// What one failed test says, ready to show: the harness (public/runner/harness.py) writes "got X, expected Y" when an `assert a == b` fails, and any other
// message as it is. Pure, so the parsing and the highlighting of what differs are tested.

const GOT_EXPECTED = /^got ([\s\S]*), expected ([\s\S]*)$/;

/**
 * `{ got, expected }` when `message` is the harness's "got X, expected Y", else null. When the text of the values itself contains ", expected " the
 * split is made at the last one: the right-hand value is the one the test wrote, and it is the shorter.
 * @param {string} message
 * @returns {{ got: string, expected: string } | null}
 */
export function parseGotExpected(message) {
  if (typeof message !== 'string') return null;
  const found = GOT_EXPECTED.exec(message);
  return found ? { got: found[1], expected: found[2] } : null;
}

/**
 * The two texts cut into what they share at the start, what differs, and what they share at the end, so a screen can mark just the part that differs:
 * `{ same: boolean, left: [before, middle, after], right: [before, middle, after] }`. The shared start and end are cut back to a boundary between
 * tokens (a space, a comma, a bracket) so "[1, 2, 3]" against "[1, 2, 4]" marks the "3" and "4", not half of a number.
 * @param {string} a
 * @param {string} b
 */
export function diffParts(a, b) {
  if (a === b) return { same: true, left: [a, '', ''], right: [b, '', ''] };
  const limit = Math.min(a.length, b.length);
  let start = 0;
  while (start < limit && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < limit - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  const boundary = /[\s,:;()[\]{}'"]/;
  // pull the start back to just after a boundary, and the end forward to just before one, unless the whole of one text is the shared part
  if (start < limit) while (start > 0 && !boundary.test(a[start - 1])) start -= 1;
  if (end < limit - start) while (end > 0 && !boundary.test(a[a.length - end])) end -= 1;
  const cut = (text) => [text.slice(0, start), text.slice(start, text.length - end), text.slice(text.length - end)];
  return { same: false, left: cut(a), right: cut(b) };
}

/** The index of the first failed test in `results` ([{ ok }]), or -1. */
export const firstFailure = (results) => (Array.isArray(results) ? results.findIndex((r) => !r.ok) : -1);

/** How many passed, how many ran, and whether every one passed (and there was at least one). */
export function tally(results) {
  const list = Array.isArray(results) ? results : [];
  const passed = list.filter((r) => r.ok).length;
  return { passed, total: list.length, all: list.length > 0 && passed === list.length };
}
