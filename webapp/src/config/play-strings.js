// The words of the pieces of Strings (lecture 21). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

const list = (items) => items.join(', ');
const shown = (ch) => (ch === ' ' ? 'space' : ch);

export const PLAY_STRINGS = {
  // a playground: each character of a text as its ASCII code, in binary, and what flipping the bit worth 32 does to it
  codes: {
    presets: [
      { label: 'Hello, 42!', text: 'Hello, 42!' },
      { label: 'Cat', text: 'Cat' },
      { label: 'a1Z', text: 'a1Z' }
    ],
    choose: 'A text',
    text: 'Type up to 12 characters',
    flip: 'Flip the bit worth 32 of',
    modes: { letters: 'the letters only', every: 'every character' },
    columns: ['Character', 'Code', 'Binary', 'Kind', 'After the flip'],
    kinds: { capital: 'capital', small: 'small letter', digit: 'digit', space: 'space', other: 'other' },
    unchanged: 'unchanged',
    control: 'a control code, not printable',
    empty: 'Type some letters, digits or punctuation (ASCII only).',
    bitNote: 'The highlighted bit is the one worth 32: on in a small letter, off in a capital.',
    summary: (rows, every) => {
      const letters = rows.filter((r) => r.kind === 'capital' || r.kind === 'small').length;
      const damaged = rows.filter((r) => r.damaged).length;
      if (damaged) return `${damaged === 1 ? 'A character that is not a letter was' : `${damaged} characters that are not letters were`} changed: that is the damage of flipping every character. Flip only the letters (${letters}).`;
      return every
        ? `Every character was flipped, and here that changed only the ${letters} letter${letters === 1 ? '' : 's'}, because there is no digit or punctuation to damage.`
        : `${letters} of ${rows.length} characters are letters, and only those changed case.`;
    }
  },

  // a step-through: reversing a text with two pointers and swaps
  reverse: {
    presets: [
      { label: 'stressed', text: 'stressed' },
      { label: 'level', text: 'level' },
      { label: 'algorithm', text: 'algorithm' },
      { label: 'ab', text: 'ab' }
    ],
    choose: 'A text',
    text: 'Type up to 9 letters or digits',
    unit: 'Swap',
    row: 'The characters, in a list',
    meters: { swaps: 'swaps so far', total: 'swaps in all (length div 2)' },
    keys: { now: 'the two being swapped', done: 'already in place' },
    start: (n) => (n < 2
      ? `${n === 0 ? 'Nothing' : 'One character'} to reverse: the pointers never get to swap anything.`
      : `${n} characters in a list. left starts at the first, right at the last. Swap them, move both inward, and stop when they meet.`),
    swap: (s, n) => `Swap place ${s.left} and place ${s.right}: ${s.chars[s.right]} and ${s.chars[s.left]} change places. That is swap ${s.swaps} of ${Math.floor(n / 2)}.`,
    done: (run, text) => ` The pointers have met${text.length % 2 === 1 ? `, on the middle character ${text[(text.length - 1) / 2]}, which has no partner and stays` : ''}. ${text} reversed is ${run.result}: ${run.swaps} swap${run.swaps === 1 ? '' : 's'}.`
  },

  // a step-through: the longest palindromic substring, grown outward from each centre
  centres: {
    presets: [
      { label: 'abacdc', text: 'abacdc' },
      { label: 'xabbay', text: 'xabbay' },
      { label: 'cbbd', text: 'cbbd' },
      { label: 'aaaaaa', text: 'aaaaaa' }
    ],
    choose: 'A text',
    text: 'Type up to 9 letters or digits',
    unit: 'Centre',
    row: 'The text',
    meters: { checks: 'comparisons so far', best: 'longest so far', all: 'substrings a brute force would check' },
    keys: { now: 'the two that ended the growth', range: 'the palindrome from this centre', hit: 'the longest so far' },
    start: (n) => (n === 0
      ? 'An empty text has no centre and no palindrome.'
      : `${n} character${n === 1 ? '' : 's'} have ${2 * n - 1} centres: each character, and each gap between two. From each centre, grow outward while the two characters on either side are equal.`),
    centre: (s, chars) => {
      const [a, b] = s.from;
      const where = a === b ? `the character ${chars[a]} at place ${a}` : `the gap between ${chars[a]} (place ${a}) and ${chars[b]} (place ${b})`;
      const growth = s.length > 0
        ? `It grows to ${chars.slice(s.left, s.right + 1).join('')} (${s.length} character${s.length === 1 ? '' : 's'})${s.stop ? `, then ${chars[s.stop[0]]} and ${chars[s.stop[1]]} differ and it stops` : ', then it reaches the end of the text'}.`
        : `${chars[s.stop[0]]} and ${chars[s.stop[1]]} differ at once: no palindrome here.`;
      const verdict = s.better ? ' The longest so far.' : s.length > 0 ? ' Not longer than the best.' : '';
      return `Centre ${s.centre + 1} of ${2 * chars.length - 1}: ${where}. ${growth} ${s.checks} comparison${s.checks === 1 ? '' : 's'}.${verdict}`;
    },
    done: (run) => (run.chars.length === 0
      ? ''
      : ` All ${run.centres} centres tried with ${run.checks} comparisons. The longest palindromic substring is ${list([run.best])}, ${run.bestLength} character${run.bestLength === 1 ? '' : 's'}; checking every substring would look at ${(run.chars.length * (run.chars.length + 1)) / 2} of them.`),
    shown
  }
};
