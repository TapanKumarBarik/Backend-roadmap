// The words of the pieces about arrays and maths (lecture 15). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

import { num } from '../lib/play/format.js';

export const PLAY_MATHS = {
  // lecture 15: Euclid's algorithm
  euclid: {
    presets: [[1071, 462], [4, 6], [21, 6], [5, 7], [12, 12]],
    max: 99999,
    a: 'a',
    b: 'b',
    choose: "The lecture's pairs",
    unit: 'Division',
    parts: (st) => ({ whole: `${num(st.a)}`, times: `${st.q} × ${num(st.b)}`, rest: `${num(st.r)}` }),
    start: (a, b) => `gcd(${num(a)}, ${num(b)}): divide a by b, keep the remainder, and replace the pair (a, b) by (b, remainder) until the remainder is 0. The last divisor is the answer.`,
    step: (st) => `${num(st.a)} = ${st.q} × ${num(st.b)} + ${num(st.r)}. ${st.r ? `Any number that divides ${num(st.a)} and ${num(st.b)} also divides ${num(st.r)}, so the pair becomes (${num(st.b)}, ${num(st.r)}).` : `The remainder is 0: ${num(st.b)} divides ${num(st.a)}, so ${num(st.b)} is the answer.`}`,
    done: (a, b, run) => ` gcd(${num(a)}, ${num(b)}) = ${num(run.gcd)}, in ${run.steps.length} division${run.steps.length === 1 ? '' : 's'}. And lcm = ${num(a)} / ${num(run.gcd)} × ${num(b)} = ${num(run.lcm)}: divide first, so nothing grows too big.`,
    gcd: 'gcd so far'
  },

  // lecture 15: spreadsheet columns, base 26 with no zero digit
  columns: {
    modes: [{ key: 'toNumber', label: 'Title → number' }, { key: 'toTitle', label: 'Number → title' }],
    presets: { toNumber: ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA', 'XFD'], toTitle: [1, 26, 27, 52, 53, 702, 703, 16384] },
    maxTitle: 4,
    maxNumber: 475254,
    choose: 'Direction',
    tryThese: 'Try one',
    own: { toNumber: 'Or type a title', toTitle: 'Or type a number' },
    unit: 'Step',
    letters: 'The letters, read left to right',
    n: 'n',
    found: 'The letters found, last one first',
    startNumber: (title) => `Read ${title} as base 26, with A to Z as the digits 1 to 26 and no zero digit: start with n = 0 and take the letters left to right, n = n × 26 + digit.`,
    letter: (st) => `${st.ch} is the digit ${st.digit}: n = ${num(st.before)} × 26 + ${st.digit} = ${num(st.after)}.`,
    doneNumber: (title, n) => ` ${title} is column ${num(n)}.`,
    startTitle: (n) => `Write ${num(n)} as a title. Take the last letter first, and subtract 1 before dividing by 26, so that the digits run 0 to 25 for A to Z and a column like 26 is Z, not "A0".`,
    peel: (st) => `n = ${num(st.n)}: ${num(st.n)} − 1 = ${num(st.shifted)}, and divmod(${num(st.shifted)}, 26) = (${num(st.quotient)}, ${st.digit}). The digit ${st.digit} is the letter ${st.letter}, and n becomes ${num(st.quotient)}.`,
    doneTitle: (n, title) => ` n is 0, so stop. The letters came out right to left, so column ${num(n)} is ${title}.`
  },

  // lecture 15: do two rectangles overlap
  rectangles: {
    size: 9,
    cases: [
      { label: 'Cross', a: [0, 0, 4, 3], b: [2, 1, 6, 5] },
      { label: 'Share an edge', a: [0, 0, 2, 2], b: [2, 0, 4, 2] },
      { label: 'Share a corner', a: [0, 0, 2, 2], b: [2, 2, 3, 3] },
      { label: 'One inside', a: [0, 0, 9, 9], b: [3, 3, 5, 4] },
      { label: 'Apart in x', a: [0, 0, 2, 2], b: [5, 0, 7, 2] },
      { label: 'Apart in y', a: [0, 0, 2, 2], b: [0, 5, 2, 7] }
    ],
    choose: 'Cases from the lecture',
    move: 'Rectangle B, as (x1, y1) and (x2, y2)',
    fields: ['x1', 'y1', 'x2', 'y2'],
    figure: 'Two rectangles with sides along the axes: A is shaded, B is outlined, and the part they share is solid.',
    bad: 'A rectangle needs x1 < x2 and y1 < y2: its bottom-left corner is the first pair and its top-right corner the second.',
    line: (a, b, r) => `x ranges: min(${a[2]}, ${b[2]}) − max(${a[0]}, ${b[0]}) = ${r.w}. y ranges: min(${a[3]}, ${b[3]}) − max(${a[1]}, ${b[1]}) = ${r.h}. Shared area: max(${r.w}, 0) × max(${r.h}, 0) = ${r.area}. ${r.overlap ? 'The area is positive, so they overlap.' : 'The area is 0, so they do not overlap: touching along an edge or at a corner does not count.'}`
  },

  // lecture 34: counting the pairs whose sum is divisible by m
  pairRemainders: {
    choose: 'The list',
    unit: 'Item',
    presets: [
      { label: "The lecture's list", values: [1, 2, 3, 4, 5, 6], m: 3 },
      { label: 'Half of M pairs with itself', values: [2, 6, 10, 14, 3, 1], m: 4 },
      { label: 'Remainder 0', values: [5, 10, 15, 20, 25], m: 5 }
    ],
    items: 'The items',
    counts: 'How many items so far had each remainder (the place is the remainder)',
    total: 'pairs so far',
    start: (m) => `A pair adds up to a multiple of ${m} exactly when the two remainders add up to 0 or ${m}. So carry how many items have had each remainder, and let every new item pair with the earlier items that complete it.`,
    step: (s, m, values) => `${values[s.i]} leaves the remainder ${s.r}, so it needs an earlier item with the remainder ${s.need}${s.need === s.r ? ` (the same one: ${s.r === 0 ? 'a multiple of ' + m + ' pairs with another multiple' : 'half of ' + m + ' pairs with itself'})` : ''}. ${s.earlier === 0 ? 'There is none yet.' : `There ${s.earlier === 1 ? 'is 1' : 'are ' + s.earlier}, so ${s.earlier === 1 ? 'one pair is' : s.earlier + ' pairs are'} added: ${s.total} in all.`} Then ${values[s.i]} is counted under the remainder ${s.r}.`,
    done: (n, total) => ` One pass over ${n} items found ${total} pair${total === 1 ? '' : 's'}; trying every pair would make ${(n * (n - 1)) / 2} comparisons.`
  },

  // lecture 35: delete one item to leave the biggest gcd
  gcdWithoutOne: {
    choose: 'The list',
    unit: 'Deleted item',
    presets: [
      { label: "The lecture's list", values: [24, 36, 12, 18] },
      { label: 'The odd one is first', values: [7, 12, 18, 30, 42] },
      { label: 'All equal', values: [6, 6, 6] }
    ],
    items: 'The items',
    prefix: 'gcd of the items before each place (0 for none)',
    suffix: 'gcd of the items from each place on (0 for none)',
    without: 'gcd without it',
    best: 'best so far',
    start: 'To leave the biggest gcd after deleting one item, the gcd of the others is needed for every item. Two rows carry the gcd of every part before a place and of every part from a place on, so each answer costs one gcd, not n.',
    step: (s, values) => `Delete ${values[s.i]} (index ${s.i}): what is left is the part before it, with gcd ${s.left}, and the part after it, with gcd ${s.right}. gcd(${s.left}, ${s.right}) = ${s.without}${s.left === 0 || s.right === 0 ? ` (a part with no items has gcd 0, and gcd(0, x) = x)` : ''}.${s.without > 0 && s.at === s.i && s.without === s.best ? ` That is the best so far.` : ` The best stays ${s.best}.`}`,
    done: (n, best, at, values) => ` Deleting ${values[at]} (index ${at}) leaves gcd ${best}. Two passes built the rows, then every deletion cost one gcd, instead of a pass over the other ${n - 1} items each time.`
  },

  // lecture 36: the sieve of Eratosthenes
  sieve: {
    choose: 'Up to',
    unit: 'Prime',
    presets: [30, 50, 100],
    grid: 'The numbers, ten to a row',
    crossings: 'crossings so far',
    start: (n) => `Write the numbers from 2 to ${n} (1 is neither prime nor composite). Take the first number that is not crossed out: it is a prime. Cross out its multiples, starting at p × p, because the smaller ones, such as 2p and 3p, have a smaller prime factor and are crossed out already.`,
    step: (st, list) => `${st.p} is not crossed out, so it is a prime. Its multiples from ${st.p} × ${st.p} = ${st.p * st.p} on: ${st.newly.length ? `${list(st.newly)} ${st.newly.length === 1 ? 'is' : 'are'} crossed out now` : 'none are new'}${st.already.length ? `, and ${list(st.already)} ${st.already.length === 1 ? 'was' : 'were'} already crossed out by a smaller prime` : ''}.`,
    done: (n, q, run) => ` The next number to try, ${q}, has ${q} × ${q} = ${q * q}, more than ${n}, and so does every number after it: nothing new can be crossed out. The ${run.primes.length} numbers still standing are the primes, found with ${run.visited} crossings.`
  },

  // lecture 36: factorizing with the smallest prime factor
  spfFactor: {
    choose: 'The number',
    unit: 'Division',
    presets: [60, 84, 96, 97, 99],
    grid: 'The smallest prime factor of each number from 0 to 99: the row is the tens, the column the units',
    rest: 'what is left',
    found: 'primes found',
    start: (x) => `Factorize ${x} by reading its smallest prime factor from the table, dividing it out and reading again, until 1 is left. A prime reads itself.`,
    step: (st) => `The table says that the smallest prime factor of ${st.x} is ${st.p}, and ${st.x} ÷ ${st.p} = ${st.rest}.${st.rest === 1 ? '' : ` Read ${st.rest} next.`}`,
    done: (x, run) => ` ${x} = ${run.found.join(' × ')}: ${run.found.length} division${run.found.length === 1 ? '' : 's'}. With the exponents, ${run.powers.map(([, e]) => `(${e} + 1)`).join(' × ')} = ${run.divisors} divisors${run.found.length === 1 ? ': a prime has 2' : ''}.`
  },

  // lecture 37: choosing r of n, with one row of Pascal's triangle
  pascalRow: {
    choose: 'The question',
    unit: 'Item',
    presets: [
      { label: 'C(6, 3)', n: 6, r: 3, m: 1000000007 },
      { label: 'C(10, 3) mod 7', n: 10, r: 3, m: 7 },
      { label: 'C(8, 4) mod 10', n: 8, r: 4, m: 10 }
    ],
    row: (r) => `The row: cell j holds the number of ways to choose j of the items so far (kept for j up to ${r})`,
    start: (n, r, m) => `C(${n}, ${r})${m < 1000000 ? ` mod ${m}` : ''}: choose ${r} of ${n} items. With no items there is one way to choose none, and no way to choose more. Add the items one at a time: the new item is either left out (a cell keeps its value) or taken (a cell adds the cell on its left). Work from the right, so the left cell still has its old value.`,
    step: (st, m, list) => `Item ${st.i}: ${st.changed.length === 1 ? `cell ${st.changed[0]} adds the cell on its left to its own value` : `cells ${list(st.changed)} each add the cell on their left to their own value`}${m < 1000000 ? `, mod ${m}` : ''}. The row is now ${st.row.join(', ')}.`,
    done: (n, r, m, value) => ` C(${n}, ${r})${m < 1000000 ? ` mod ${m}` : ''} = ${value}, from ${r + 1} numbers of memory and about ${n * r} additions.`
  },

  // lecture 37: the rank of a word among its permutations
  permRank: {
    choose: 'The word',
    unit: 'Position',
    presets: ['view', 'acb', 'dcba'],
    word: 'The letters (a letter after the position that is smaller than the letter at the position is lit)',
    rank: 'rank so far',
    start: (word) => `List the ${word.length}! permutations of ${word} in dictionary order and find the place of ${word}. Count how many come before it, one position at a time: a permutation comes before ${word} if it agrees up to some position and then has a smaller letter.`,
    step: (st, word) => {
      const rest = word.length - 1 - st.i;
      const many = st.smallerAt.length;
      const smaller = st.smallerAt.map((j) => word[j]).join(', ');
      const first = many
        ? `${many === 1 ? 'One letter after it is' : `${many} letters after it are`} smaller (${smaller}). Each could stand here instead, and the other ${rest} letter${rest === 1 ? '' : 's'} could then be in any order: ${rest}! = ${st.factor} ways. So ${many} × ${st.factor} = ${st.add} permutations come first.`
        : 'No letter after it is smaller, so nothing new comes first.';
      return `At position ${st.i} the letter is ${word[st.i]}. ${first} The rank is now ${st.rank}.`;
    },
    done: (word, rank) => ` ${word} stands at place ${rank} in dictionary order: 1 plus the number of permutations that come before it.`
  },

  // lecture 38: adding with XOR and AND
  carryAdd: {
    choose: 'The sum',
    unit: 'Round',
    width: 8,
    presets: [[11, 6], [5, 3], [7, 1], [45, 19]],
    grid: 'The pair, in binary (the column is the bit position)',
    rows: ['sum', 'carry'],
    start: (a, b) => `Add ${a} and ${b} without +. A sum is the sum with every carry forgotten (a ^ b) plus the carries (a & b, moved one place left, to where they are added in). So replace the pair by (a ^ b, the carries) and repeat until no carry is left.`,
    step: (st) => `Round ${st.round}: ${st.from[0]} ^ ${st.from[1]} = ${st.sum} (the carries forgotten), and ${st.from[0]} & ${st.from[1]} = ${st.both}, moved one place left, is ${st.carry}. The pair is now (${st.sum}, ${st.carry}).`,
    done: (a, b, run) => ` The carry is 0, so the sum is ${run.value}: ${a} + ${b} = ${run.value}, after ${run.steps.length - 1} round${run.steps.length === 2 ? '' : 's'}.`
  },

  // lecture 38: the bits that differ, over all pairs, one bit position at a time
  bitColumns: {
    choose: 'The list',
    unit: 'Step',
    width: 4,
    presets: [[1, 3, 5], [8, 1, 2, 15], [5, 5, 6]],
    grid: 'The numbers in binary (the column is the bit position)',
    ones: 'with a 1',
    zeros: 'with a 0',
    add: 'ordered pairs that differ here',
    total: 'total so far',
    start: (numbers) => `Take ${numbers.length} numbers. Two numbers differ in a bit position when exactly one has a 1 there. So go through the positions one at a time and count, in each, the pairs with a 1 and a 0.`,
    step: (st) => `Bit ${st.bit}: ${st.ones} number${st.ones === 1 ? ' has' : 's have'} a 1 and ${st.zeros} ${st.zeros === 1 ? 'has' : 'have'} a 0. Each 1 pairs with each 0, in both orders: 2 × ${st.ones} × ${st.zeros} = ${st.add}. The total is ${st.total}.`,
    done: (total) => ` All the positions are done: the numbers differ in ${total} places over all ordered pairs, counted without looking at any pair.`
  },

  // lecture 39: the 1 bits of 0 to A, by the cycle of each bit position
  bitCycles: {
    choose: 'Count up to',
    unit: 'Step',
    width: 4,
    presets: [6, 11, 13],
    grid: 'The numbers 0 to A in binary (the column is the bit position)',
    ones: 'ones in this column',
    total: 'ones in all so far',
    start: (a) => `Count the 1 bits of all the numbers from 0 to ${a}, one bit position at a time. Look at a column: bit b is 0 for 2^b numbers, then 1 for 2^b numbers, over and over, a cycle of 2^(b+1).`,
    step: (st, a) => {
      const half = st.period / 2;
      const extra = Math.max(0, st.rest - half);
      const s = (n) => (n === 1 ? '' : 's');
      return `Bit ${st.bit} repeats every ${st.period} numbers: ${half} zero${s(half)}, then ${half} one${s(half)}. Among the ${a + 1} numbers there ${st.cycles === 1 ? 'is' : 'are'} ${st.cycles} full cycle${s(st.cycles)}, ${st.cycles * half} one${s(st.cycles * half)} in all, and ${st.rest} number${s(st.rest)} left over, ${extra} of them past the zeros. That is ${st.ones} one${s(st.ones)}. In all so far: ${st.total}.`;
    },
    done: (total) => ` The columns add up to ${total} ones in all, without looking at any number's bits one by one.`
  },

  // lecture 39: binary long division
  longDivision: {
    choose: 'The division',
    unit: 'Step',
    presets: [[53, 5], [100, 7], [37, 6]],
    grid: 'The bits of the answer, from the highest (the column is the bit position)',
    left: 'left to divide',
    piece: 'the piece b shifted left by k',
    start: (a, b) => `Divide ${a} by ${b} without × or ÷. The answer is a sum of pieces ${b} × 2^k. Try the pieces from the biggest to the smallest: if a piece fits in what is left, take it away and the answer has that bit.`,
    step: (st, b) => `k = ${st.k}: the piece is ${b} × 2^${st.k} = ${st.piece}. ${st.fits ? `It fits in ${st.before}: take it away, ${st.rest} is left, and bit ${st.k} of the answer is 1.` : `It is more than ${st.before}, so it does not fit: bit ${st.k} of the answer is 0.`}`,
    done: (a, b, run) => ` The bits are set where a piece fitted: the answer is ${run.quotient}, and ${run.remainder} is left over: ${a} = ${b} × ${run.quotient} + ${run.remainder}.`
  },

  // lecture 40: Fibonacci by doubling
  fibDoubling: {
    choose: 'Find',
    unit: 'Level',
    presets: [10, 13, 25, 40],
    levels: 'The calls, from the top: n, then n // 2, ... down to 0',
    pair: 'the pair (F(n), F(n + 1))',
    start: (n) => `Find F(${n}) by halving n. The pair (F(k), F(k + 1)) for a number comes from the pair for half of it, so the calls go down by halving until n is 0, and the pairs are worked out on the way back up.`,
    base: 'n = 0: nothing is left to halve. The pair is (F(0), F(1)) = (0, 1).',
    step: (st) => {
      const [a, b] = st.from;
      const k = (st.n - (st.odd ? 1 : 0)) / 2;
      const rule = `F(${2 * k}) = ${a} × (2 × ${b} − ${a}) = ${st.c} and F(${2 * k + 1}) = ${a}² + ${b}² = ${st.d}`;
      return st.odd
        ? `n = ${st.n}: the pair for ${k} is (${a}, ${b}), so ${rule}. ${st.n} is odd, ${st.n} = 2 × ${k} + 1, so the pair for ${st.n} is (${st.d}, ${st.c} + ${st.d}) = (${st.pair[0]}, ${st.pair[1]}).`
        : `n = ${st.n}: the pair for ${k} is (${a}, ${b}), so ${rule}. ${st.n} is even, ${st.n} = 2 × ${k}, so the pair for ${st.n} is (${st.c}, ${st.d}).`;
    },
    done: (n, run) => ` F(${n}) = ${run.value}, after ${run.calls} call${run.calls === 1 ? '' : 's'}: about log2(n) of them, where adding one term at a time takes n.`
  },

  // lecture 41: the Gray code as i ^ (i >> 1)
  grayXor: {
    choose: 'Bits',
    unit: 'Number',
    presets: [3, 4],
    grid: 'i, i shifted right once, and their XOR (the column is the bit position)',
    rows: ['i', 'i >> 1', 'gray'],
    code: 'the Gray code of i',
    changed: 'bit that changed',
    start: (n) => `The Gray code of ${n} bits, for i from 0 to ${2 ** n - 1}: the code of i is i ^ (i >> 1), the number XOR itself shifted right once. Every code differs from the one before it in exactly one bit.`,
    first: 'i = 0: 0 ^ 0 = 0. The first code is 0.',
    step: (st, w) => `i = ${st.i.toString(2).padStart(w, '0')}, shifted right ${st.shifted.toString(2).padStart(w, '0')}, XOR ${st.gray.toString(2).padStart(w, '0')} = ${st.gray}. The code before it was ${st.prev.toString(2).padStart(w, '0')}: only bit ${st.bit} changed, and ${st.bit} is the number of zeros at the end of ${st.i} in binary.`,
    done: (n) => ` All ${2 ** n} codes are different, and each is one bit from the last: the same list as building it by reflection, with one formula for any i.`
  }
};
