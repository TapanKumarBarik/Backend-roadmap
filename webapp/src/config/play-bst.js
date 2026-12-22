export const BST = {
  targets: [5, 8, 0, 20, 11],
  choose: 'Requested seat',
  title: 'Find the closest seats on either side',
  unit: 'Step',
  empty: 'none',
  result: (floor, ceil) => `Floor  ${floor}     ·     Ceil  ${ceil}`,
  start: (x) => `Look for seat ${x}. Begin at the root, with neither candidate set.`,
  match: (x) => `Seat ${x} is available. It is both the floor and the ceil.`,
  left: (x, key) => `${x} is below ${key}. Keep ${key} as the ceil and go left.`,
  right: (x, key) => `${x} is above ${key}. Keep ${key} as the floor and go right.`,
  end: (x) => `The next link is empty. Seat ${x} is missing. The saved neighbors are final.`
};
