// Which script draws which piece: the name a lecture writes in `<!-- play: name -->` (lib/play/registry.js) and the chunk that is loaded when the piece is about to be
// seen. One place to add a line when a piece is added; pieces.test.js fails when a name is in the registry and not here (or the other way round), or when a script
// does not export what mount.js calls. No styles and no page in this file, so a test can load it in plain Node.

const divisors = () => import('./widgets/divisorScan.js');

export const PIECES = {
  'bit-toggler': () => import('./widgets/bitToggler.js'),
  'base-converter': () => import('./widgets/baseConverter.js'),
  'xor-cancel': () => import('./widgets/xorCancel.js'),
  'mod-clock': () => import('./widgets/modClock.js'),
  josephus: () => import('./widgets/josephus.js'),
  doors: () => import('./widgets/doors.js'),
  'work-budget': () => import('./widgets/workBudget.js'),
  'factor-pairs': () => divisors().then((m) => ({ mount: m.mountFactors })),
  'prime-test': () => divisors().then((m) => ({ mount: m.mountPrime })),
  'lowest-bit': () => import('./widgets/lowestBit.js'),
  'bit-counter': () => import('./widgets/kernighan.js'),
  'subset-masks': () => import('./widgets/subsetMasks.js')
};
