// The run behind the bracket stack piece (lecture 56): the same rules as the lecture's programs for a string of brackets, one character at a time, with the stack of brackets still open.

const OPENER = { ')': '(', ']': '[', '}': '{' };

/**
 * Reads `text` one character at a time. Every step carries `stack` (the open brackets, the most recent last), the counts `pushes` and `pops`, and `deepest`, the most brackets open at once.
 * Kinds: 'start', 'push' (an opening bracket), 'match' (a closing bracket that closes the top of the stack, with `opener`), 'wrong' (a closing bracket against a different top, with `opener`),
 * 'stray' (a closing bracket with nothing open), then one last step: 'balanced' (nothing is left open) or 'open' (brackets were never closed). A 'wrong' or 'stray' step is the last one: the
 * answer is already no.
 *
 * @param {string} text
 */
export function bracketRun(text) {
  /** @type {string[]} */
  const stack = [];
  let pushes = 0;
  let pops = 0;
  let deepest = 0;
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  const snap = (kind, extra = {}) => steps.push({ kind, stack: stack.slice(), pushes, pops, deepest, ...extra });
  snap('start', { i: -1 });
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!(ch in OPENER)) {
      stack.push(ch);
      pushes++;
      deepest = Math.max(deepest, stack.length);
      snap('push', { i, ch });
    } else if (stack.length === 0) {
      snap('stray', { i, ch });
      return { steps, balanced: false, pushes, pops, deepest };
    } else {
      const opener = /** @type {string} */ (stack.pop());
      pops++;
      if (opener === OPENER[ch]) {
        snap('match', { i, ch, opener });
      } else {
        snap('wrong', { i, ch, opener });
        return { steps, balanced: false, pushes, pops, deepest };
      }
    }
  }
  const balanced = stack.length === 0;
  snap(balanced ? 'balanced' : 'open', { i: text.length });
  return { steps, balanced, pushes, pops, deepest };
}
