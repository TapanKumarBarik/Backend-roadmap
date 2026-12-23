// The words of the pieces in Graphs 4 (lecture 82). The frames come from lib/play/traces/graphsFour.js; nothing here is computed.
export const GRAPHS_FOUR = {
  knight: {
    label: 'Board',
    variants: ['3 × 3', '5 × 5', '8 × 8'],
    sizes: [3, 5, 8],
    legend: 'A number is the fewest jumps from the corner square. The filled squares are the newest layer. A blank square has not been reached.',
    unit: 'Layer',
    reached: (a, b) => `Reached ${a} of ${b}`,
    looks: (n) => `Looks ${n}`
  },
  deque: {
    label: 'Grid with walls',
    legend: 'A dark square is a wall: entering it costs 1. The number is the walls broken on the way there. The round filled square is the one taken now, and the squares with a thick outline wait in the deque.',
    unit: 'Step',
    front: 'Front',
    back: 'Back',
    empty: 'empty',
    taken: (n, f, b) => `Taken ${n} · pushed to the front ${f} · to the back ${b}`
  },
  kruskal: {
    label: 'Look at the bridges',
    variants: ['Cheapest first', 'Dearest first'],
    legend: 'Thick line: a bridge that was built. Dashed line: skipped, because both islands were already joined. Plain line: not looked at yet. The ringed line is the bridge looked at now.',
    unit: 'Bridge',
    total: (built, cost) => `Built ${built} of 4 · total cost ${cost}`
  }
};
