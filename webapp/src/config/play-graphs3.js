// The words of the Graphs 3 pieces (lecture 81). Loaded with the widgets, never with the first page.
export const GRAPHS3 = {
  topo: {
    label: 'Free jobs wait in',
    unit: 'Step',
    variants: ['A queue', 'A heap', 'A heap, plus the road 1 → 3'],
    kinds: ['queue', 'heap', 'loop'],
    legend: 'The number beside a job is how many jobs still wait in front of it. Filled = placed. Outlined = free. Dashed = the extra road.',
    free: { queue: 'Free (oldest first)', heap: 'Free (smallest first)', loop: 'Free (smallest first)' },
    placed: 'Placed',
    reads: 'Road reads',
    none: 'none'
  },
  dijkstra: {
    label: 'Search',
    unit: 'Step',
    variants: ['Dijkstra with a heap', 'BFS adding minutes'],
    kinds: ['heap', 'bfs'],
    legend: 'Minutes are on the roads. Filled = final. Outlined = found, not final. The number under a stop is its time so far.',
    heap: 'Heap (smallest first)',
    queue: 'Queue',
    times: 'Times, stops 1 to 6',
    empty: 'empty',
    unknown: '–'
  },
  union: {
    label: 'Questions walk',
    unit: 'Step',
    variants: ['Up the whole path', 'Up the path, halving it'],
    halves: [false, true],
    legend: 'An arrow points from a stop to its parent. A filled stop is a root. Roads 1 to 7 join groups; the last four steps ask about stop 1.',
    parent: 'Parent of 1 to 8',
    size: 'Size of 1 to 8',
    groups: 'Groups',
    steps: 'Steps walked'
  }
};
