// The runs behind the interactive pieces of Strings (lecture 21). Each is the real algorithm, run once, with every state it passes through written down, so a piece only draws
// what it is told and can never show something the code would not do. The lecture prints the same numbers and strings.test.js holds them together.

/**
 * What the characters of a text are as ASCII codes, and what flipping the bit worth 32 does to each. Only the printable ASCII characters (codes 32 to 126) are kept, at most `limit`.
 * With `flipEvery` false only a letter is flipped (the right way to change case); with it true every character is (the mistake: a digit becomes a control code).
 *
 * @param {string} text
 * @param {boolean} flipEvery
 * @param {number} [limit]
 */
export function charTable(text, flipEvery, limit = 12) {
  const chars = [...text].filter((c) => {
    const code = c.charCodeAt(0);
    return code >= 32 && code <= 126;
  }).slice(0, limit);
  return chars.map((ch) => {
    const code = ch.charCodeAt(0);
    const kind = code >= 65 && code <= 90 ? 'capital' : code >= 97 && code <= 122 ? 'small' : code >= 48 && code <= 57 ? 'digit' : code === 32 ? 'space' : 'other';
    const letter = kind === 'capital' || kind === 'small';
    const flipped = letter || flipEvery ? code ^ 32 : code;
    const printable = flipped >= 32 && flipped <= 126;
    return { ch, code, bits: code.toString(2).padStart(8, '0'), kind, flipped, flippedCh: printable ? String.fromCharCode(flipped) : null, changed: flipped !== code, damaged: flipped !== code && !letter };
  });
}

/**
 * Reversing a text with two pointers on a list of its characters: swap the two ends, move both inward, stop when they meet. One step for every swap.
 *
 * @param {string} text
 */
export function reverseSwaps(text) {
  const chars = [...text];
  let left = 0;
  let right = chars.length - 1;
  /** @type {Array<{ kind: 'start' | 'swap' | 'done', left: number, right: number, chars: string[], swaps: number }>} */
  const steps = [{ kind: 'start', left, right, chars: chars.slice(), swaps: 0 }];
  let swaps = 0;
  while (left < right) {
    const step = { kind: /** @type {const} */ ('swap'), left, right, chars: chars.slice(), swaps: swaps + 1 };
    [chars[left], chars[right]] = [chars[right], chars[left]];
    swaps += 1;
    step.chars = chars.slice();
    steps.push(step);
    left += 1;
    right -= 1;
  }
  steps.push({ kind: 'done', left, right, chars: chars.slice(), swaps });
  return { steps, swaps, result: chars.join('') };
}

/**
 * The longest palindromic substring by growing outward from each of the 2n - 1 centres (a character, then the gap after it, and so on). The best is replaced only by a STRICTLY longer
 * palindrome, so of equal ones the first is kept. `checks` counts the times two characters are compared, the failing comparison included.
 *
 * @param {string} text
 */
export function expandCentres(text) {
  const chars = [...text];
  const n = chars.length;
  /** @type {Array<{ kind: 'start' | 'centre' | 'done', centre?: number, from?: [number, number], left?: number, right?: number, length?: number, stop?: [number, number] | null, checks: number, total: number, better?: boolean, best: [number, number] }>} */
  const steps = [{ kind: 'start', checks: 0, total: 0, best: [0, 0] }];
  let total = 0;
  let bestStart = 0;
  let bestLength = 0;
  for (let centre = 0; centre < 2 * n - 1; centre += 1) {
    // even numbers are the characters, odd numbers the gaps after them
    const first = Math.floor(centre / 2);
    const from = /** @type {[number, number]} */ (centre % 2 === 0 ? [first, first] : [first, first + 1]);
    let [left, right] = from;
    let checks = 0;
    /** @type {[number, number] | null} */
    let stop = null;
    while (left >= 0 && right < n) {
      checks += 1;
      if (chars[left] !== chars[right]) {
        stop = [left, right];
        break;
      }
      left -= 1;
      right += 1;
    }
    total += checks;
    const length = right - left - 1;
    const better = length > bestLength;
    if (better) {
      bestStart = left + 1;
      bestLength = length;
    }
    steps.push({ kind: 'centre', centre, from, left: left + 1, right: right - 1, length, stop, checks, total, better, best: [bestStart, bestLength] });
  }
  steps.push({ kind: 'done', checks: 0, total, best: [bestStart, bestLength] });
  return { chars, steps, best: chars.slice(bestStart, bestStart + bestLength).join(''), bestStart, bestLength, checks: total, centres: Math.max(0, 2 * n - 1) };
}
