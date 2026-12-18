// Mutants for the SDE Program's track 05, lecture 46 problems (scripts/dev/problem-sources/sde-05-02-binary-search-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: `lo = mid + 1` changed to `lo = mid` (the loop never ends where the range cannot shrink, and the harness would wait for 30 s), the smallest price as the start in
// KthPrice (a start below the smallest price is still a no, so the answer is the same), and `min(b, c)` for `max(b, c)` in the upper end of the magical number (a longer range, the same answer).
export default {
  'special-integer': [
    ['the answer is the first yes', 'return lo - 1', 'return lo'],
    ['the whole list is never allowed', 'lo, hi = 1, n + 1', 'lo, hi = 1, n'],
    ['a window equal to the limit is too big', ') > b', ') >= b'],
    ['windows one number too long are looked at', 'zip(prefix[k:], prefix)', 'zip(prefix[k + 1:], prefix)'],
    ['a length that is too big is thrown away', 'hi = mid\n', 'hi = mid - 1\n'],
    ['the prefix sums are not running totals', 'prefix.append(prefix[-1] + x)', 'prefix.append(x)'],
  ],
  'ath-magical-number': [
    ['the multiples of both are counted twice', 'mid // b + mid // c - mid // lcm >= a', 'mid // b + mid // c >= a'],
    ['the lcm is the product', 'lcm = b * c // gcd(b, c)', 'lcm = b * c'],
    ['no modulus', 'return lo % (10**9 + 7)', 'return lo'],
    ['exactly a numbers are not enough', 'mid // lcm >= a:', 'mid // lcm > a:'],
    ['the upper end is too small', 'lo, hi = 1, a * min(b, c)', 'lo, hi = 1, a'],
    ['the search starts at 2', 'lo, hi = 1, a * min(b, c)', 'lo, hi = 2, a * min(b, c)'],
  ],
  kthprice: [
    ['exactly k prices are not enough', 'if count >= k:', 'if count > k:'],
    ['the biggest price is never the answer', 'lo, hi = min(prices), max(prices)', 'lo, hi = min(prices), max(prices) - 1'],
    ['a price equal to mid is not counted', 'if p <= mid:', 'if p < mid:'],
    ['the list is sorted in place', 'lo, hi = min(prices), max(prices)', 'prices.sort()\n    lo, hi = min(prices), max(prices)'],
    ['a count that is enough is thrown away', 'hi = mid\n', 'hi = mid - 1\n'],
  ],
  'matrix-median': [
    ['the middle is one place early', 'want = (len(matrix) * len(matrix[0]) + 1) // 2', 'want = len(matrix) * len(matrix[0]) // 2'],
    ['the numbers below x are counted', 'if row[mid] > x:', 'if row[mid] >= x:'],
    ['the smallest comes from the first row', 'lo = min(row[0] for row in matrix)', 'lo = matrix[0][0]'],
    ['the biggest comes from the last row', 'hi = max(row[-1] for row in matrix)', 'hi = matrix[-1][-1]'],
    ['exactly the wanted count is not enough', 'if at_most(mid) >= want:', 'if at_most(mid) > want:'],
    ['the last place of a row is never counted', 'lo, hi = 0, len(row)', 'lo, hi = 0, len(row) - 1'],
  ],
  'search-in-bitonic-array': [
    ['the falling part is not searched', '((0, top, True), (top + 1, n - 1, False))', '((0, top, True),)'],
    ['the falling part is searched as rising', '(top + 1, n - 1, False)', '(top + 1, n - 1, True)'],
    ['the top is left out of the rising part', '(0, top, True)', '(0, top - 1, True)'],
    ['the rising part is searched as falling', '(0, top, True)', '(0, top, False)'],
    ['the top is found the wrong way', 'if nums[mid] < nums[mid + 1]:', 'if nums[mid] > nums[mid + 1]:'],
    ['the last place of the falling part is left out', '(top + 1, n - 1, False)', '(top + 1, n - 2, False)'],
  ],
};
