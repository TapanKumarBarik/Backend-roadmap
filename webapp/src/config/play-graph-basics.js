export const GRAPH = {
  routes: {
    label: 'Search from stop 1',
    variants: ['BFS', 'DFS'],
    legend: 'Solid circle = current stop. Colored arrows show first discoveries. Queue front is left. Stack top is right.'
  },
  grid: {
    label: 'Connected by',
    variants: ['Sides only', 'Sides + corners'],
    legend: 'Dots are water. Dashes are unmarked land. Matching numbers show one island. Coordinates start at zero.'
  }
};
