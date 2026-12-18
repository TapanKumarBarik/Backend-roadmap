// The runs behind the two-pointer pieces (lecture 48): the same loops as the lecture's programs, run on the list the reader picks, with every look recorded.

/**
 * Pairs that add up to a target in a sorted list of different numbers, with a pointer at each end (the first ladder of the lecture). Every step is the two places (`left`, `right`),
 * their sum, what it said (`outcome`: 'low' moves left on, 'high' moves right in, 'hit' counts a pair and moves both), the number of pairs found so far and the looks so far (`found` of the whole run
 * lists the pairs of places). The last step is kind 'done'. `slow` is the looks of trying every pair.
 *
 * @param {number[]} values  sorted, all different
 * @param {number} target
 */
export function pairRun(values, target) {
  const steps = [];
  let left = 0;
  let right = values.length - 1;
  let pairs = 0;
  let looks = 0;
  /** @type {number[][]} */
  const found = [];
  steps.push({ kind: 'start', left, right, pairs, looks });
  while (left < right) {
    looks++;
    const sum = values[left] + values[right];
    const outcome = sum < target ? 'low' : sum > target ? 'high' : 'hit';
    const before = { left, right };
    if (outcome === 'hit') { pairs++; found.push([left, right]); left++; right--; } else if (outcome === 'low') left++; else right--;
    steps.push({ kind: 'look', ...before, sum, a: values[before.left], b: values[before.right], outcome, pairs, looks, nextLeft: left, nextRight: right });
  }
  const n = values.length;
  steps.push({ kind: 'done', left, right, pairs, looks, slow: (n * (n - 1)) / 2 });
  return { steps, pairs, looks, found, slow: (n * (n - 1)) / 2 };
}

/**
 * Container With Most Water by two pointers (lecture 48): the two outer walls first, then the pointer of the shorter wall moves in. Every step is the two walls (`left`, `right`), the
 * water between them (`area`), the best so far, and which pointer moves (`moves`: 'left' or 'right'); the last step is kind 'done'.
 *
 * @param {number[]} heights
 */
export function waterRun(heights) {
  const steps = [];
  let left = 0;
  let right = heights.length - 1;
  let best = 0;
  let looks = 0;
  steps.push({ kind: 'start', left, right, best, looks });
  while (left < right) {
    looks++;
    const width = right - left;
    const low = Math.min(heights[left], heights[right]);
    const area = low * width;
    best = Math.max(best, area);
    const moves = heights[left] < heights[right] ? 'left' : 'right';
    const before = { left, right };
    if (moves === 'left') left++; else right--;
    steps.push({ kind: 'look', ...before, width, low, area, best, moves, looks, nextLeft: left, nextRight: right });
  }
  const n = heights.length;
  steps.push({ kind: 'done', left, right, best, looks, slow: (n * (n - 1)) / 2 });
  return { steps, best, looks, slow: (n * (n - 1)) / 2 };
}
