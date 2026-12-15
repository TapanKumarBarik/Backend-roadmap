// Mutants for the SDE Program's track 04, lecture 38 problems (scripts/dev/problem-sources/sde-04-08-bit-manipulation-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose (equivalent, because the answer does not change): an extra bit position in Different Bits Sum Pairwise (the numbers are below 2**30, so position 30 adds 0).
export default {
  'interesting-array': [
    ['the XOR is replaced by a sum', 'total ^= x', 'total += x'],
    ['the answer is negated', 'return total == 0', 'return total != 0'],
    ['the first item is skipped', 'for x in nums:', 'for x in nums[1:]:'],
    ['the last item is skipped', 'for x in nums:', 'for x in nums[:-1]:'],
    ['the start is 1', 'total = 0', 'total = 1'],
    ['an AND instead of an XOR', 'total ^= x', 'total &= x'],
    ['an OR instead of an XOR', 'total ^= x', 'total |= x'],
  ],
  'min-xor-value': [
    ['the list is not sorted', 'ordered = sorted(nums)', 'ordered = list(nums)'],
    ['the largest instead of the smallest', 'best = min(best, ordered[i] ^ ordered[i + 1])', 'best = max(best, ordered[i] ^ ordered[i + 1])'],
    ['the last neighbours are skipped', 'for i in range(1, len(ordered) - 1):', 'for i in range(1, len(ordered) - 2):'],
    ['the first pair is not the start', 'best = ordered[0] ^ ordered[1]', 'best = 2**31'],
    ['a difference instead of an XOR', 'best = min(best, ordered[i] ^ ordered[i + 1])', 'best = min(best, ordered[i + 1] - ordered[i])'],
    ['an AND instead of an XOR', 'best = min(best, ordered[i] ^ ordered[i + 1])', 'best = min(best, ordered[i] & ordered[i + 1])'],
    ['the first neighbours are skipped', 'for i in range(1, len(ordered) - 1):', 'for i in range(2, len(ordered) - 1):'],
  ],
  'different-bits-sum-pairwise': [
    ['each pair counted once', 'total += 2 * ones * (n - ones)', 'total += ones * (n - ones)'],
    ['the top bit position is missed', 'for b in range(30):', 'for b in range(29):'],
    ['no remainder', 'return total % MOD', 'return total'],
    ['the wrong modulus', 'return total % MOD', 'return total % (10**9 + 9)'],
    ['the value is counted, not the bit', 'ones = sum(1 for x in nums if x >> b & 1)', 'ones = sum(1 for x in nums if x >> b)'],
    ['the ones and zeros are swapped in the product', 'total += 2 * ones * (n - ones)', 'total += 2 * ones * ones'],
  ],
};
