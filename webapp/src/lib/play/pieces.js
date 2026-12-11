// Which script draws which piece: the name a lecture writes in `<!-- play: name -->` (lib/play/registry.js) and the chunk that is loaded when the piece is about to be
// seen. One place to add a line when a piece is added; pieces.test.js fails when a name is in the registry and not here (or the other way round), or when a script
// does not export what mount.js calls. No styles and no page in this file, so a test can load it in plain Node.

const divisors = () => import('./widgets/divisorScan.js');

// The groups of styles a piece can ask for (`export const SHEET`), one file per group of lectures; mount.js has the files, pieces.test.js checks the two lists agree.
export const SHEET_NAMES = ['complexity', 'arrays', 'prefix', 'matrix', 'maths', 'sorting', 'approach', 'hashing', 'strings'];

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
  'subset-masks': () => import('./widgets/subsetMasks.js'),
  'term-share': () => import('./widgets/termShare.js'),
  halving: () => import('./widgets/halving.js'),
  'loop-shapes': () => import('./widgets/loopShapes.js'),
  'call-stack': () => import('./widgets/callStack.js'),
  'pair-set': () => import('./widgets/pairSet.js'),
  'append-costs': () => import('./widgets/appendCosts.js'),
  'array-growth': () => import('./widgets/arrayGrowth.js'),
  'reverse-rotate': () => import('./widgets/reverseRotate.js'),
  aliases: () => import('./widgets/aliases.js'),
  contribution: () => import('./widgets/contribution.js'),
  kadane: () => import('./widgets/kadane.js'),
  'prefix-range': () => import('./widgets/prefixRange.js'),
  'difference-array': () => import('./widgets/differenceArray.js'),
  'carry-forward': () => import('./widgets/carryForward.js'),
  leaders: () => import('./widgets/leaders.js'),
  'sliding-window': () => import('./widgets/slidingWindow.js'),
  'prefix-pairs': () => import('./widgets/prefixPairs.js'),
  'spiral-walk': () => import('./widgets/spiralWalk.js'),
  'rotate-90': () => import('./widgets/quarterTurn.js'),
  'line-through': () => import('./widgets/lineThrough.js'),
  staircase: () => import('./widgets/staircase.js'),
  'ring-rotate': () => import('./widgets/ringRotate.js'),
  'rain-water': () => import('./widgets/rainWater.js'),
  euclid: () => import('./widgets/euclid.js'),
  'column-titles': () => import('./widgets/columnTitles.js'),
  rectangles: () => import('./widgets/rectangles.js'),
  'sort-lab': () => import('./widgets/sortLab.js'),
  'comparator-lab': () => import('./widgets/comparatorLab.js'),
  'dutch-flag': () => import('./widgets/dutchFlag.js'),
  'pair-scan': () => import('./widgets/pairScan.js'),
  'median-lab': () => import('./widgets/medianLab.js'),
  'subset-roles': () => import('./widgets/subsetRoles.js'),
  'hash-table': () => import('./widgets/hashTable.js'),
  'pair-lookup': () => import('./widgets/pairLookup.js'),
  'total-twice': () => import('./widgets/totalTwice.js'),
  'prefix-count': () => import('./widgets/prefixCount.js'),
  'run-starts': () => import('./widgets/runStarts.js'),
  'window-counts': () => import('./widgets/windowCounts.js'),
  'char-codes': () => import('./widgets/charCodes.js'),
  'reverse-swaps': () => import('./widgets/reverseSwaps.js'),
  'palindrome-centres': () => import('./widgets/palindromeCentres.js')
};
