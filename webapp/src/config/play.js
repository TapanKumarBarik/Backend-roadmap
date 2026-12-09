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
  }
};
