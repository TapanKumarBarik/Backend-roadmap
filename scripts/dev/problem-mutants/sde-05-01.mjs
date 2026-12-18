// Mutants for the SDE Program's track 05, lecture 45 problems (scripts/dev/problem-sources/sde-05-01-binary-search-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: `lo = mid + 1` changed to `lo = mid` (the loop never ends where the range cannot shrink, and the harness would wait for 30 s) and `<=` in place of `<` in the peak search
// (a flat stretch is still a peak under "not smaller than its neighbours", so every answer it gives is right).
export default {
  'sorted-insert-position': [
    ['the end cannot be the answer', 'lo, hi = 0, len(nums)', 'lo, hi = 0, len(nums) - 1'],
    ['an equal item is passed', 'if nums[mid] >= target:', 'if nums[mid] > target:'],
    ['a place that may be the answer is thrown away', 'hi = mid\n', 'hi = mid - 1\n'],
    ['one past the answer', 'return lo', 'return lo + 1'],
    ['the middle is rounded the other way', 'mid = (lo + hi) // 2', 'mid = (lo + hi + 1) // 2'],
  ],
  'search-for-a-range': [
    ['the range ends one place late', 'first_bigger(target) - 1]', 'first_bigger(target)]'],
    ['no check that the target is there', 'if first == len(nums) or nums[first] != target:', 'if first == len(nums):'],
    ['no check for the end of the list', 'if first == len(nums) or nums[first] != target:', 'if nums[first] != target:'],
    ['the second search stops at an equal item', 'if nums[mid] > x:', 'if nums[mid] >= x:'],
    ['the first search passes an equal item', 'if nums[mid] >= x:', 'if nums[mid] > x:'],
    ['a missing target gives one place', 'return [-1, -1]', 'return [-1]'],
    ['the first place is returned twice', 'return [first, first_bigger(target) - 1]', 'return [first, first]'],
  ],
  'single-element-in-sorted-array': [
    ['the wrong partner', 'nums[2 * mid] == nums[2 * mid + 1]', 'nums[2 * mid] == nums[2 * mid - 1]'],
    ['the second item of the pair', 'return nums[2 * lo]', 'return nums[2 * lo + 1]'],
    ['the last pair cannot be reached', '0, (len(nums) - 1) // 2', '0, (len(nums) - 1) // 2 - 1'],
    ['the pair with the single item is thrown away', 'hi = mid\n', 'hi = mid - 1\n'],
    ['the halving is on places, not on pairs', 'return nums[2 * lo]', 'return nums[lo]'],
    ['a match goes the wrong way', 'if nums[2 * mid] == nums[2 * mid + 1]:', 'if nums[2 * mid] != nums[2 * mid + 1]:'],
  ],
  'find-a-peak-element': [
    ['the wrong neighbour', 'if nums[mid] < nums[mid + 1]:', 'if nums[mid] < nums[mid - 1]:'],
    ['it climbs the wrong way', 'if nums[mid] < nums[mid + 1]:', 'if nums[mid] > nums[mid + 1]:'],
    ['the last place is never a peak', 'lo, hi = 0, len(nums) - 1', 'lo, hi = 0, len(nums) - 2'],
    ['the middle is thrown away', 'hi = mid\n', 'hi = mid - 1\n'],
    ['the other end of the range', 'return lo', 'return hi + 1'],
  ],
  'matrix-search': [
    ['the row and the column swapped', 'matrix[mid // m][mid % m]', 'matrix[mid % m][mid // m]'],
    ['the last cell is never looked at', 'lo, hi = 0, n * m - 1', 'lo, hi = 0, n * m - 2'],
    ['a single cell is never looked at', 'while lo <= hi:', 'while lo < hi:'],
    ['the rows for the columns', 'n, m = len(matrix), len(matrix[0])', 'n, m = len(matrix), len(matrix)'],
    ['it searches the wrong way', 'if x < target:', 'if x > target:'],
    ['a found target is not reported', 'return True', 'return False'],
  ],
};
