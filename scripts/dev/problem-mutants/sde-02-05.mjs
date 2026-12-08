// Mutants for the SDE Program's track 02, lecture 05 problems (scripts/dev/problem-sources/sde-02-05-time-complexity-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'adjacent-differences-array': [
    ['subtracts the wrong way round', 'nums[i + 1] - nums[i]', 'nums[i] - nums[i + 1]'],
    ['one pair short', 'range(len(nums) - 1)', 'range(len(nums) - 2)'],
    ['reads past the end', 'range(len(nums) - 1)', 'range(len(nums))'],
    ['changes the input', 'return [nums[i + 1] - nums[i] for i in range(len(nums) - 1)]', 'nums[:] = [nums[i + 1] - nums[i] for i in range(len(nums) - 1)]\n    return nums'],
  ],
  'array-with-consecutive-elements': [
    ['checks only the width', 'return spans_n and distinct', 'return spans_n'],
    ['checks only for repeats', 'return spans_n and distinct', 'return distinct'],
    ['width off by one', 'max(nums) - min(nums) + 1 == n', 'max(nums) - min(nums) == n'],
    ['or instead of and', 'spans_n and distinct', 'spans_n or distinct'],
  ],
  'count-duplicates': [
    ['counts every value', 'if c > 1', 'if c >= 1'],
    ['counts the extra copies', 'sum(1 for c in counts.values() if c > 1)', 'sum(c - 1 for c in counts.values() if c > 1)'],
    ['needs three copies', 'if c > 1', 'if c > 2'],
    ['counts every element that has a twin', 'sum(1 for c in', 'sum(c for c in'],
  ],
  'even-odd-elements': [
    ['keeps the smaller group', 'min(evens, odds)', 'max(evens, odds)'],
    ['0 is not even', 'if x % 2 == 0)', 'if x % 2 == 0 and x != 0)'],
    ['counts every value as odd', 'odds = len(nums) - evens', 'odds = len(nums)'],
  ],
  'lower-triangular-matrix': [
    ['checks the diagonal too', 'range(i + 1, n)', 'range(i, n)'],
    ['checks below the diagonal instead', 'if matrix[i][j] != 0', 'if matrix[j][i] != 0'],
    ['skips the cells next to the diagonal', 'range(i + 1, n)', 'range(i + 2, n)'],
    ['never says no', 'return False', 'return True'],
  ],
  'is-it-identity-matrix': [
    ['checks only the upper half', 'for j in range(n):', 'for j in range(i, n):'],
    ['checks only the diagonal', 'expected = 1 if i == j else 0', 'expected = 1 if i == j else matrix[i][j]'],
    ['checks only off the diagonal', 'expected = 1 if i == j else 0', 'expected = matrix[i][j] if i == j else 0'],
    ['uses the other diagonal', 'i == j', 'i + j == n - 1'],
  ],
  'remove-adjacent-pairs': [
    ['compares with the bottom of the stack', 'stack[-1] == ch', 'stack[0] == ch'],
    ['returns it reversed', 'return "".join(stack)', 'return "".join(reversed(stack))'],
    ['never cancels', 'stack.pop()', 'stack.append(ch)'],
    ['drops the new letter but keeps the old one', 'stack.pop()', 'pass'],
  ],
};
