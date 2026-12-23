// The words of the Graphs 5 pieces (lecture 83). Loaded with the piece, never from the first-page bundle.
export const GRAPHS_FIVE = {
  mst: {
    label: 'Grow the cheapest network by',
    variants: ['Kruskal: cheapest cable', 'Prim: cheapest from the tree'],
    legend: 'Numbers on a cable are its price. Thick = taken. Dashed grey = skipped, it would close a cycle. Dashed colour = a cable that leaves the tree.',
    groups: 'Groups',
    tree: 'Tree',
    total: 'Total',
    unit: 'Step'
  },
  floyd: {
    label: 'Floyd-Warshall on five towns',
    unit: 'Round',
    grid: 'Cheapest cost between every pair of towns',
    legend: 'Row and column of the new stopover are tinted. A cell that just got cheaper is marked. A dash means no route yet.',
    stopover: (k) => (k ? 'Stopover allowed up to town ' + k : 'No stopover yet')
  },
  maze: {
    label: 'Choose the next stop by',
    variants: ['Cells rolled (heap)', 'Number of rolls (queue)'],
    legend: 'S = start, G = goal. Dark squares are walls. Numbers are the value of each settled stop. Arrows are the rolls of the current stop.',
    unit: 'Stop',
    settled: 'Settled stops',
    current: 'Current stop'
  }
};
