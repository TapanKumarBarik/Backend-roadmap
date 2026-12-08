// Mutants for the SDE Program's track 02, lecture 08 problems (scripts/dev/problem-sources/sde-02-08-prefix-sums.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'equilibrium-index': [
    ['a[i] on the right side', 'if left == total - left - x:', 'if left == total - left:'],
    ['a[i] on the left side', '        if left == total - left - x: # the right side is what is left over\n            return i\n        left += x', '        left += x\n        if left == total - left: # the right side is what is left over\n            return i'],
    ['no answer is 0', '    return -1', '    return 0'],
    ['1-based answer', '            return i\n', '            return i + 1\n'],
    ['last answer, not first', '        if left == total - left - x: # the right side is what is left over\n            return i\n        left += x\n    return -1', '        if left == total - left - x: # the right side is what is left over\n            found = i\n        left += x\n    return found if "found" in dir() else -1'],
    ['total skips the first value', 'total = sum(nums)', 'total = sum(nums[1:])'],
  ],
  'continuous-sum-query': [
    ['1-based used as 0-based', 'diff[first - 1] += coins', 'diff[first] += coins'],
    ['ends one stall early', 'diff[last] -= coins', 'diff[last - 1] -= coins'],
    ['never ends', '        diff[last] -= coins          # stops after stall `last`\n', ''],
    ['n slots only', 'diff = [0] * (n + 1)', 'diff = [0] * n'],
    ['no running sum', 'running += diff[i]', 'running = diff[i]'],
  ],
  'closest-minmax': [
    ['elif for the maximum', 'if x == hi:', 'elif x == hi:'],
    ['distance, not length', 'abs(last_lo - last_hi) + 1', 'abs(last_lo - last_hi)'],
    ['no abs', 'abs(last_lo - last_hi) + 1', 'last_lo - last_hi + 1'],
    ['checks only at a minimum', '        if last_lo != -1 and last_hi != -1:', '        if x == lo and last_hi != -1:'],
    ['first copies, not last', '        if x == lo:\n            last_lo = i', '        if x == lo and last_lo == -1:\n            last_lo = i'],
    ['best starts at 0', 'best = len(nums)', 'best = 0'],
  ],
  'special-subsequences-ag': [
    ['G before A', 'if ch == "A":', 'if ch == "G":'],
    ['adds 1 per G', 'pairs += a_seen', 'pairs += 1 if a_seen else 0'],
    ['A count resets at G', 'pairs += a_seen          # this G pairs with every earlier A', 'pairs += a_seen\n            a_seen = 0'],
    ['counts every letter as G', 'elif ch == "G":', 'else:'],
  ],
  'right-aligned-triangle-pattern': [
    ['left-aligned', 'rows.append(" " * (n - i) + "*" * i)', 'rows.append("*" * i)'],
    ['one space too many', '" " * (n - i)', '" " * (n - i + 1)'],
    ['upside down', 'for i in range(1, n + 1):', 'for i in range(n, 0, -1):'],
    ['starts at 0', 'for i in range(1, n + 1):', 'for i in range(n):'],
    ['spaces on the right', 'rows.append(" " * (n - i) + "*" * i)', 'rows.append("*" * i + " " * (n - i))'],
  ],
  'arithmetic-progression': [
    ['no sort', 's = sorted(nums)', 's = list(nums)'],
    ['sorts nums in place', 's = sorted(nums)', 'nums.sort()\n    s = nums'],
    ['stops one pair early', 'for i in range(2, len(s)):', 'for i in range(2, len(s) - 1):'],
    ['only rejects bigger steps', 'if s[i] - s[i - 1] != step:', 'if s[i] - s[i - 1] > step:'],
    ['step from the last pair', 'step = s[1] - s[0]', 'step = s[-1] - s[-2]\n    s = s[:-1]'],
  ],
  'range-sum-queries': [
    ['misses the last item', 'P[r + 1] - P[l]', 'P[r] - P[l]'],
    ['misses the first item', 'P[r + 1] - P[l]', 'P[r + 1] - P[l + 1]'],
    ['no leading zero', 'P = [0]                          # P[k] = sum of the first k values\n    for x in nums:\n        P.append(P[-1] + x)', 'P = [nums[0]]\n    for x in nums[1:]:\n        P.append(P[-1] + x)\n    P.append(P[-1])'],
    ['answers sorted by query', 'for l, r in queries]', 'for l, r in sorted(queries)]'],
    ['ignores signs', 'P.append(P[-1] + x)', 'P.append(P[-1] + abs(x))'],
  ],
};
