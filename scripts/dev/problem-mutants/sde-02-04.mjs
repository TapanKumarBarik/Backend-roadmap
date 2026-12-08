// Mutants for the SDE Program's track 02, lecture 04 problems (scripts/dev/problem-sources/sde-02-04-time-complexity-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'range-sum': [
    ['float division', '(a + b) * count // 2', 'int((a + b) * count / 2)'],
    ['counts one number too few', 'count = b - a + 1', 'count = b - a'],
    ['wrong pair sum', '(a + b) * count', '(b - a) * count'],
    ['divides before multiplying', '(a + b) * count // 2', '(a + b) // 2 * count'],
    ['returns a float', 'return (a + b) * count // 2', 'return (a + b) * count / 2'],
  ],
  'count-multiples-in-range': [
    ['forgets a itself', '(a - 1) // k', 'a // k'],
    ['rounds towards zero, like C', '(a - 1) // k', 'int((a - 1) / k)'],
    ['one short at the top', 'b // k', '(b - 1) // k'],
    ['float division', 'b // k - (a - 1) // k', 'int(b / k) - (a - 1) // k'],
  ],
  'first-bad-build': [
    ['skips mid when it is bad', 'hi = mid ', 'hi = mid - 1 '],
    ['never moves past mid', 'lo = mid + 1', 'lo = mid'],
    ['loops while lo <= hi', 'while lo < hi', 'while lo <= hi'],
    ['starts at build 0', 'lo, hi = 1, n', 'lo, hi = 0, n'],
    ['checks one build at a time', 'mid = (lo + hi) // 2', 'mid = lo'],
    ['returns hi + 1', 'return lo', 'return hi + 1'],
  ],
  'count-close-pairs': [
    ['drops pairs exactly k apart', 'nums[j] - nums[i] > k', 'nums[j] - nums[i] >= k'],
    ['pairs j with itself', 'count += j - i', 'count += j - i + 1'],
    ['i starts at 1', 'i = 0 ', 'i = 1 '],
    ['subtracts the wrong way round', 'nums[j] - nums[i] > k', 'nums[i] - nums[j] > k'],
    ['moves i one step too far', 'i += 1', 'i += 2'],
  ],
};
