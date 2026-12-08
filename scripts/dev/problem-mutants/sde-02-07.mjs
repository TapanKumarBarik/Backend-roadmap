// Mutants for the SDE Program's track 02, lecture 07 problems (scripts/dev/problem-sources/sde-02-07-subarrays.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'all-subarrays': [
    ['misses the last item', 'for j in range(i, n):', 'for j in range(i, n - 1):'],
    ['includes empty slices', 'for j in range(i, n):', 'for j in range(n):'],
    ['ordered by length', '    for i in range(n):               # start\n        for j in range(i, n):        # end, from the start onwards\n            out.append(nums[i:j + 1])', '    for length in range(1, n + 1):\n        for i in range(n - length + 1):\n            out.append(nums[i:i + length])'],
    ['the whole list is not copied', '            out.append(nums[i:j + 1])', '            out.append(nums if i == 0 and j == n - 1 else nums[i:j + 1])'],
    ['slices one short', 'nums[i:j + 1]', 'nums[i:j]'],
  ],
  'longest-increasing-subarray': [
    ['equal values continue', 'nums[i] > nums[i - 1]', 'nums[i] >= nums[i - 1]'],
    ['resets to 0', 'run = run + 1 if nums[i] > nums[i - 1] else 1', 'run = run + 1 if nums[i] > nums[i - 1] else 0'],
    ['best only when a run breaks', '        run = run + 1 if nums[i] > nums[i - 1] else 1\n        best = max(best, run)', '        if nums[i] > nums[i - 1]:\n            run += 1\n        else:\n            best = max(best, run)\n            run = 1'],
    ['empty list is 1', '    if not nums:\n        return 0', '    if not nums:\n        return 1'],
    ['compares with the first value', 'nums[i] > nums[i - 1]', 'nums[i] > nums[0]'],
  ],
  'sum-of-all-subarrays': [
    ['one start short', 'x * (i + 1) * (n - i)', 'x * i * (n - i)'],
    ['one end short', 'x * (i + 1) * (n - i)', 'x * (i + 1) * (n - i - 1)'],
    ['positives only', 'total += x * (i + 1) * (n - i)', 'total += max(x, 0) * (i + 1) * (n - i)'],
    ['counts each value once', 'total += x * (i + 1) * (n - i)', 'total += x'],
  ],
  'xor-of-all-subarrays': [
    ['ignores the length', '(i + 1) * (n - i) % 2 == 1', 'i % 2 == 0'],
    ['odd indexes', '(i + 1) * (n - i) % 2 == 1', 'i % 2 == 1'],
    ['off-by-one count', '(i + 1) * (n - i) % 2 == 1', 'i * (n - i) % 2 == 1'],
    ['adds instead of XOR', 'result ^= x', 'result += x'],
    ['XORs everything', '        if (i + 1) * (n - i) % 2 == 1:   # in an odd number of subarrays\n            result ^= x', '        result ^= x'],
  ],
  'max-sum-contiguous-subarray': [
    ['empty subarray allowed', 'here = best = nums[0]', 'here = best = 0\n    nums = [0] + nums'],
    ['best starts at 0', 'here = best = nums[0]', 'here = nums[0]\n    best = max(0, here)'],
    ['never starts fresh', 'here = x if here < 0 else here + x', 'here = here + x'],
    ['always starts fresh', 'here = x if here < 0 else here + x', 'here = x'],
    ['best one step behind', '        here = x if here < 0 else here + x\n        best = max(best, here)', '        best = max(best, here)\n        here = x if here < 0 else here + x'],
  ],
  'even-sum-subarrays': [
    ['forgets the one-item subarray', 'even, odd = even + 1, odd', 'even, odd = even, odd'],
    ['swaps on even values', 'even, odd = even + 1, odd', 'even, odd = odd + 1, even'],
    ['counts the odd sums', 'total += even', 'total += odd'],
    ['odd value starts even', 'even, odd = odd, even + 1', 'even, odd = odd + 1, even'],
    ['C-style odd test', 'if x % 2 == 0:', 'if x % 2 != 1 and x % 2 != -1 and abs(x) % 2 != 1 or x < 0:'],
  ],
};
