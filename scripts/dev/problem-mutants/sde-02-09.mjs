// Mutants for the SDE Program's track 02, lecture 09 problems (scripts/dev/problem-sources/sde-02-09-prefix-sums-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'special-index': [
    ['no parity swap after i', 'new_even = even[i] + (odd[n] - odd[i + 1])', 'new_even = even[i] + (even[n] - even[i + 1])'],
    ['no parity swap, odd side', 'new_odd = odd[i] + (even[n] - even[i + 1])', 'new_odd = odd[i] + (odd[n] - odd[i + 1])'],
    ['removed item counted after i', 'new_even = even[i] + (odd[n] - odd[i + 1])', 'new_even = even[i] + (odd[n] - odd[i])'],
    ['removed item counted before i', 'new_odd = odd[i] + (even[n] - even[i + 1])', 'new_odd = odd[i + 1] + (even[n] - even[i + 1])'],
    ['parities mixed up', 'even[i + 1] = even[i] + (x if i % 2 == 0 else 0)', 'even[i + 1] = even[i] + (x if i % 2 == 1 else 0)'],
    ['stops one index early', 'for i in range(n):', 'for i in range(n - 1):'],
    ['answers yes or no', '    return count', '    return 1 if count else 0'],
  ],
  'xor-queries': [
    ['drops bits[r]', 'px[r + 1] ^ px[l]', 'px[r] ^ px[l]'],
    ['drops bits[l]', 'px[r + 1] ^ px[l]', 'px[r + 1] ^ px[l + 1]'],
    ['subtracts XOR prefixes', 'px[r + 1] ^ px[l]', 'px[r + 1] - px[l]'],
    ['counts the ones', 'zeros[i + 1] = zeros[i] + (1 - b)', 'zeros[i + 1] = zeros[i] + b'],
    ['zeros from l + 1', 'zeros[r + 1] - zeros[l]', 'zeros[r + 1] - zeros[l + 1]'],
    ['OR, not XOR', 'px[i + 1] = px[i] ^ b', 'px[i + 1] = px[i] | b'],
  ],
  'subarray-with-least-average': [
    ['ties keep the last', 'if window < best:', 'if window <= best:'],
    ['removes the wrong value', 'nums[i] - nums[i - k]', 'nums[i] - nums[i - k + 1]'],
    ['start off by one', 'best, best_start = window, i - k + 1', 'best, best_start = window, i - k'],
    ['end, not start', 'best, best_start = window, i - k + 1', 'best, best_start = window, i'],
    ['misses the last window', 'for i in range(k, len(nums)):', 'for i in range(k, len(nums) - 1):'],
    ['best starts at 0', 'best, best_start = window, 0', 'best, best_start = 0, 0'],
    ['greatest, not least', 'if window < best:', 'if window > best:'],
  ],
  'minimum-absolute-difference': [
    ['no sort', 's = sorted(nums)', 's = list(nums)'],
    ['sorts the given list', 's = sorted(nums)', 'nums.sort()\n    s = nums'],
    ['misses the last pair', 'for i in range(2, len(s)):', 'for i in range(2, len(s) - 1):'],
    ['misses the first pair', 'best = s[1] - s[0]', 'best = s[2] - s[1] if len(s) > 2 else s[1] - s[0]'],
    ['best starts at 0', 'best = s[1] - s[0]', 'best = 0'],
    ['gap to the first value', 'best = min(best, s[i] - s[i - 1])', 'best = min(best, s[i] - s[0])'],
  ],
  'divisible-subarray-sums': [
    ['no empty prefix', '    seen[0] = 1                   # the empty prefix P[0] = 0\n', ''],
    ['pairs a prefix with itself', '        count += seen[r]          # pair with each earlier prefix like it\n        seen[r] += 1', '        seen[r] += 1\n        count += seen[r]'],
    ['abs of the prefix', 'r = prefix % k', 'r = abs(prefix) % k'],
    ['no running sum', 'prefix += x', 'prefix = x'],
    ['counts groups, not pairs', 'count += seen[r]', 'count += 1 if seen[r] else 0'],
  ],
};
