// Mutants for the SDE Program's track 04, lecture 42 problems (scripts/dev/problem-sources/sde-04-12-sorting-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: `range(1, ...)` to `range(0, ...)` in the windows (equivalent: the first window is only computed twice), and a slower way that sorts more than once.
export default {
  'kth-smallest-element': [
    ['place k instead of k - 1', 'return ordered[k - 1]', 'return ordered[k]'],
    ['place k - 2', 'return ordered[k - 1]', 'return ordered[k - 2]'],
    ['the kth largest', 'return ordered[k - 1]', 'return ordered[-k]'],
    ['the middle value', 'return ordered[k - 1]', 'return ordered[len(ordered) // 2]'],
    ['descending order', 'sorted(nums)', 'sorted(nums, reverse=True)'],
    ['repeated values counted once', 'sorted(nums)', 'sorted(set(nums))'],
    ["the caller's list is sorted in place", 'ordered = sorted(nums)', 'nums.sort()\n    ordered = nums'],
  ],
  'chocolate-distribution': [
    ['m = n counts as impossible', 'if m > n:', 'if m >= n:'],
    ['no answer is 0', 'return -1', 'return 0'],
    ['the list is not sorted', 'ordered = sorted(packets)', 'ordered = list(packets)'],
    ['descending order', 'sorted(packets)', 'sorted(packets, reverse=True)'],
    ['the first window is one too wide', 'best = ordered[m - 1] - ordered[0]', 'best = ordered[m] - ordered[0]'],
    ['the first window is not counted', 'best = ordered[m - 1] - ordered[0]', 'best = ordered[-1] - ordered[0]'],
    ['every window is one too wide', 'ordered[i + m - 1] - ordered[i]', 'ordered[i + m] - ordered[i]'],
    ['the last window is skipped', 'range(1, n - m + 1)', 'range(1, n - m)'],
    ['the second window is skipped', 'range(1, n - m + 1)', 'range(2, n - m + 1)'],
    ['the biggest gap', 'min(best,', 'max(best,'],
  ],
  maxmod: [
    ['the old top is forgotten', 'second = top', 'second = 0'],
    ['the top is never replaced', 'top = x', 'top = top'],
    ['a value equal to the top counts', 'elif second < x < top:', 'elif second < x <= top:'],
    ['the second can go down', 'elif second < x < top:', 'elif x < top:'],
    ['an equal value pushes the top down', 'if x > top:', 'if x >= top:'],
    ['the biggest value is returned', 'return second', 'return top'],
  ],
};
