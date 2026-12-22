// A child is addressed by its index in the drawing. Each frame records
// the bounds *after* inspecting the highlighted node.
export const seats = [
  { key: 8, x: 164, y: 24, left: 1, right: 2 },
  { key: 3, x: 82, y: 77, left: 3, right: 4 },
  { key: 10, x: 240, y: 77, left: null, right: 5 },
  { key: 1, x: 32, y: 130, left: null, right: null },
  { key: 6, x: 134, y: 130, left: 6, right: null },
  { key: 14, x: 286, y: 130, left: null, right: null },
  { key: 4, x: 90, y: 183, left: null, right: null }
];

export function neighborTrace(target) {
  let at = 0;
  let floor = null;
  let ceil = null;
  const steps = [{ at: null, floor, ceil, move: 'start' }];
  while (at !== null) {
    const node = seats[at];
    if (target === node.key) {
      steps.push({ at, floor: target, ceil: target, move: 'match' });
      return steps;
    }
    const move = target < node.key ? 'left' : 'right';
    if (move === 'left') ceil = node.key;
    else floor = node.key;
    steps.push({ at, floor, ceil, move });
    at = node[move];
  }
  steps.push({ at: null, floor, ceil, move: 'end' });
  return steps;
}
