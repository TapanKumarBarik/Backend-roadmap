// The words of the interactive pieces inside the lectures (lib/play). Nothing in the pieces says anything that is not here, so the wording is changed in one place.

export const PLAY = {
  // the bar under a step-through
  step: {
    back: 'Back', next: 'Next', play: 'Auto-play', pause: 'Pause', again: 'Play again',
    position: (unit, at, total) => `${unit} ${at} of ${total}`,
    stage: 'Use the left and right arrow keys to step, Home for the start and End for the finish.'
  },

  bits: {
    rowA: 'A', rowB: 'B', result: 'Result',
    bit: (row, place, value, on) => `${row}, the bit worth ${value} (place ${place}): ${on ? 'on' : 'off'}`,
    switches: (row) => `${row}: eight switches, the highest first`,
    ops: 'Operation',
    equals: (decimal, hex) => `= ${decimal}  (${hex})`,
    reads: { unsigned: 'Unsigned', signed: 'Signed', binary: 'Binary', hex: 'Hex', octal: 'Octal' },
    useResult: 'Use the result as A', reset: 'Reset',
    notes: {
      and: 'AND keeps a 1 only where both A and B have one: B is a mask that picks which bits of A survive.',
      or: 'OR makes a bit 1 where either has one: B says which bits of A to switch on.',
      xor: 'XOR makes a bit 1 where they differ: B says which bits of A to flip. Do it twice and A comes back.',
      not: 'NOT flips every bit. In eight bits, ~A is 255 − A; read as signed, it is −A − 1.',
      shl: 'A left shift moves every bit up one place, which doubles A. The top bit falls off the end.',
      shr: 'A right shift moves every bit down one place, which halves A and rounds down. The lowest bit falls off.'
    },
    changed: 'The bits outlined in the result are the ones that are not what they were in A.'
  },

  convert: {
    number: 'Number', base: 'Base', bases: { 2: 'Binary (2)', 8: 'Octal (8)', 16: 'Hex (16)' },
    unit: 'Step',
    division: (value, base, quotient, remainder, digit) => `${value} ÷ ${base} = ${quotient}, remainder ${remainder}${digit !== String(remainder) ? ` (the digit ${digit})` : ''}`,
    keep: 'Keep the remainder',
    start: (n, base) => `Write ${n} in base ${base}: divide by ${base}, keep the remainder, and go on with the quotient until it is 0.`,
    stop: 'The quotient is 0, so stop.',
    last: (n, base, digits) => `Read the remainders from the last to the first: ${n} in base ${base} is ${digits}.`,
    inOrder: 'Remainders in the order found',
    backwards: 'Read backwards'
  },

  xor: {
    unit: 'Number', shuffle: 'New list',
    before: 'Running XOR', value: 'Next number', after: 'New running XOR',
    start: 'Every number appears twice except one. XOR them from the left, one at a time, starting from 0.',
    step: (value, before, after, cancelled) => `${before} ^ ${value} = ${after}.${cancelled ? ' The outlined bits were on in both, so they cancel to 0.' : ' No bit is on in both, so nothing cancels yet.'}`,
    last: (single) => `${single} is the number without a partner: every other number switched its bits on once and off once.`,
    list: 'The list, in order'
  },

  clock: {
    m: 'm (positions on the clock)', a: 'a (steps)', b: 'b (steps)',
    laps: (a, laps, m, at) => `${a} = ${laps} × ${m} + ${at}, so ${a} mod ${m} = ${at}`,
    handNote: (laps) => `${laps} full lap${laps === 1 ? '' : 's'}, then the rest`,
    add: 'Add, then reduce', addReduced: 'Reduce each, add, reduce', mul: 'Multiply, then reduce', mulReduced: 'Reduce each, multiply, reduce',
    same: 'the same',
    face: (m, at) => `A clock with ${m} positions; the hand is at ${at}`
  },

  circle: {
    unit: 'Round', people: 'People', every: 'Every',
    everyOf: (k) => `${k}${k === 2 ? 'nd' : k === 3 ? 'rd' : 'th'}`,
    start: (n, k) => `${n} people stand in a circle. Count ${Array.from({ length: k }, (_, i) => i + 1).join(', ')} from person 1: the ${k}${k === 2 ? 'nd' : k === 3 ? 'rd' : 'th'} person leaves, and the count starts again with the next person.`,
    step: (counted, out, round, total, left) => `Count ${counted.slice(0, 6).join(', ')}${counted.length > 6 ? ', …' : ''}: person ${out} leaves (${round} of ${total}). ${left} ${left === 1 ? 'is' : 'are'} left.`,
    last: (survivor) => `Person ${survivor} is the one left.`,
    formula: (n, power, rest, survivor) => ` Check: ${n} = ${power} + ${rest}, so the survivor is 2 × ${rest} + 1 = ${survivor}.`,
    person: (p, state) => `Person ${p}: ${state}`,
    states: { in: 'still in the circle', counted: 'being counted', out: 'leaves now', gone: 'left earlier', last: 'is the one left' },
    centre: 'left',
    face: (n, k) => `${n} people in a circle, every ${k}${k === 2 ? 'nd' : k === 3 ? 'rd' : 'th'} one leaves`
  },

  doors: {
    unit: 'Pass',
    start: 'All 100 doors are shut. On pass p, flip every p-th door: pass 1 flips every door, pass 2 every second one, and so on.',
    step: (pass, flipped, open) => `Pass ${pass}: flip ${flipped.length === 1 ? 'door ' + flipped[0] : `${flipped.length} doors (${flipped.slice(0, 4).join(', ')}${flipped.length > 4 ? ', …' : ''})`}. ${open} ${open === 1 ? 'door is' : 'doors are'} open.`,
    last: (open) => `Open at the end: ${open.join(', ')}. These are the perfect squares: a door is flipped once for each of its divisors, and only a square has an odd number of them.`,
    door: (d, times, divisors) => `Door ${d} is flipped ${times} time${times === 1 ? '' : 's'}, on passes ${divisors.join(', ')}.`,
    hint: 'Point at a door to see which passes flip it.',
    grid: 'The 100 doors'
  },

  // lecture 4
  budget: {
    size: 'Size of the input, n',
    speed: 'A plain loop does about 10⁸ simple steps a second, so a second of budget is 10⁸ steps.',
    presets: [{ e: 5, label: 'n = 10⁵ values' }, { e: 12, label: "Riya's n = 10¹²" }, { e: 18, label: 'n = 10¹⁸' }],
    ways: { log: 'halve the problem each step', sqrt: 'loop up to √n', n: 'one pass', nlogn: 'sort once', n2: 'compare every pair' },
    fits: 'fits', slow: 'too slow', limit: '1 second',
    axis: 'steps, on a log scale',
    row: (label, way, steps, time, fits) => `${label} (${way}): ${steps} steps, about ${time}: ${fits ? 'fits' : 'too slow'}`,
    line: (n, loop, root) => `With n = ${n}, a loop over every number takes about ${loop}; a loop up to √n takes about ${root}.`
  },

  factors: {
    unit: 'Step', number: 'Number n', tryThese: 'Try',
    start: (n) => `Count the factors of ${n}. Try i = 1, 2, 3, … while i × i ≤ ${n}. Every i that divides ${n} gives two factors, i and ${n} ÷ i.`,
    divides: (n, s) => (s.square
      ? `${s.i} × ${s.i} = ${n}: ${s.i} divides ${n} and is paired with itself, so it counts once.`
      : `${s.i} × ${s.other} = ${n}: ${s.i} divides ${n}, so ${s.i} and ${s.other} are both factors.`),
    skips: (n, s) => `${n} % ${s.i} = ${n % s.i}, not 0: ${s.i} does not divide ${n}.`,
    stop: (n, next, count, steps, slow) => `The next i would be ${next}, and ${next} × ${next} is more than ${n}, so stop. ${n} has ${count} factors, found in ${steps} steps; a loop over 1 to ${n} takes ${slow}.`,
    tried: 'i, tried while i × i ≤ n', pairs: 'Pairs found', factors: 'Factors so far', none: 'none yet',
    tally: (steps, slow) => `Steps so far: ${steps}. A loop over every number from 1 to n would take ${slow}.`,
    cell: (i, state) => `i = ${i}: ${state}`, states: { now: 'trying now', yes: 'divides n', no: 'does not divide n', later: 'not tried yet' }
  },

  prime: {
    unit: 'Step', number: 'Number n', tryThese: 'Try', easy: 'Easy cases', checks: { below: 'n < 2', small: 'n is 2 or 3', even: 'n is even' }, tried: 'Odd i, tried while i × i ≤ n and until one divides n',
    start: (n) => `Is ${n} prime? Check the easy cases first, then try the odd i from 3 while i × i ≤ ${n}, and stop at the first i that divides ${n}.`,
    skips: (n, i) => `${n} % ${i} = ${n % i}, not 0: ${i} does not divide ${n}. On to the next odd number.`,
    divides: (n, i) => `${n} % ${i} = 0: ${i} divides ${n}, so ${n} = ${i} × ${n / i}.`,
    verdict: {
      below: (n) => `${n} is below 2, so it is not prime. (0, 1 and negative numbers never are.)`,
      small: (n) => `${n} is 2 or 3, so it is prime.`,
      even: (n) => `${n} is even and more than 2, so 2 divides it: not prime.`,
      factor: (n, f) => `Not prime: ${n} = ${f} × ${n / f}, and the loop stopped at the first factor.`,
      none: (n, last) => (last ? `No odd i up to ${last} divided ${n}, and the next i would have i × i > ${n}: ${n} is prime.` : `Even the first odd i, 3, has 3 × 3 > ${n}, so there is nothing to try: ${n} is prime.`)
    },
    cell: (i, state) => `i = ${i}: ${state}`, states: { now: 'trying now', yes: 'divides n', no: 'does not divide n', later: 'not tried' }
  },

  // lecture 6
  lowest: {
    rows: { n: 'n', minusOne: 'n − 1', cleared: 'n & (n − 1)', negated: '−n', isolated: 'n & −n' },
    presets: [180, 96, 128, 255, 0], preset: 'Try', flip: 'Flip the bits of n, or try:',
    notes: {
      minusOne: 'n − 1 turns the lowest 1 into 0 and every 0 below it into 1.',
      cleared: 'So n & (n − 1) keeps everything above the lowest 1 and wipes out the rest: the lowest 1 is cleared.',
      negated: '−n is "flip every bit, add 1": it matches n up to the lowest 1, and is flipped above it.',
      isolated: 'So n & −n keeps only the lowest 1 bit.'
    },
    zero: '0 has no 1 bit, so there is nothing to clear and nothing to keep.',
    reads: (n, cleared, isolated) => `n = ${n}: n & (n − 1) = ${cleared} and n & −n = ${isolated}.`,
    changed: 'The ringed bit is the lowest 1 of n. Outlined bits are the ones that differ from n.'
  },

  kernighan: {
    unit: 'Step', number: 'Number n', rows: { before: 'n', minusOne: 'n − 1', after: 'n & (n − 1)' }, ones: 'Ones counted', shifting: 'Shifting would take',
    start: (n) => `Count the 1 bits of ${n}: set n = n & (n − 1) and add 1 to the count, until n is 0. Each step clears one 1 bit.`,
    zero: (n) => `${n} has no 1 bits, so the loop does not run: 0 ones, 0 steps.`,
    step: (s) => `n − 1 = ${s.minusOne}, and n & (n − 1) = ${s.after}: one 1 bit cleared, ${s.count} counted.`,
    done: (ones, shift) => ` n is 0: stop. ${ones} one${ones === 1 ? '' : 's'}, in ${ones} step${ones === 1 ? '' : 's'}; shifting through every bit takes ${shift}.`
  },

  subsets: {
    unit: 'Mask', items: ['ham', 'olives', 'peppers', 'onions'], count: 'Items',
    step: (bits, mask, chosen) => `Mask ${bits} (${mask}): ${chosen.length ? `the 1 bits pick ${chosen.join(', ')}.` : 'no bit is on, so no item is picked: the empty subset.'}`,
    done: (n) => ` That is all ${2 ** n} masks: every subset of ${n} items, once each.`,
    all: 'Every mask', bit: (name) => `Bit for ${name}`, lowest: 'The lowest bit is the first item.'
  }
};
