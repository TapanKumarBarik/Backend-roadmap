// What each interactive piece is, in one sentence, for the readers who never get the piece: a crawler, a browser with scripts off
// (the frame drawn by lib/markdown/lecturePlay.js shows it until the piece mounts). Data only, one line per piece of registry.js. The browser bundle leaves this file
// out (a browser that runs the bundle has scripts, so it gets the piece); the pre-render step runs in plain Node and keeps it. pieces.test.js fails if a piece has no
// sentence here, or a sentence has no piece.
export const BLURBS = {
  'bit-toggler': 'Eight switches make one number. Flip them, then apply AND, OR, XOR, NOT or a shift, and watch every bit move.',
  'base-converter': 'Divide by the base again and again, keep each remainder, and read the remainders backwards: that is the number in the new base.',
  'xor-cancel': 'XOR a list of numbers one at a time. Every number that has a partner switches its bits on and off again, and only the single one is left.',
  'mod-clock': 'a mod m is where a hand lands after a steps round a clock with m positions. Move a, m and b, and see why you can reduce before you add.',
  josephus: 'People stand in a circle and every k-th one leaves. Step through who goes, in order, and see who is left.',
  doors: 'On pass p, flip every p-th door. After the last pass, only the perfect squares are open. Step through the passes and see why.',
  'work-budget': 'Pick the size of the input, and see how many steps a loop over n, a sort, every pair or a loop to the square root takes, and which of them fit in a second.',
  'factor-pairs': 'Try i from 1 while i times i is at most n. Every i that divides n gives two factors, i and n divided by i, so a number is done in about the square root of n steps.',
  'prime-test': 'Trial division: check the easy cases, then try the odd i from 3 while i times i is at most n, and stop at the first that divides n.',
  'lowest-bit': 'Flip the bits of n and watch n minus 1, n and (n minus 1), minus n, and n and minus n. One clears the lowest 1 bit, the other keeps only that bit.',
  'bit-counter': 'Set n to n and (n minus 1) until it is 0. Every step clears one 1 bit, so the loop runs once for each 1 bit and not once for each bit.',
  'subset-masks': 'Count a mask from 0 to 2 to the n minus 1. Bit i says whether item i is in, so every number is a different subset and none is missed.'
};
