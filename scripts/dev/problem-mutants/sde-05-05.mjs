// Mutants for the SDE Program's track 05, lecture 49 problems (scripts/dev/problem-sources/sde-05-05-hashing-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
export default {
  'sort-array-in-given-order': [
    ['a number of b is written once', 'out += [x] * count[x]\n            del count[x]', 'out.append(x)\n            del count[x]'],
    ['the numbers of b are not deleted', 'del count[x]', 'pass'],
    ['the rest is not sorted', 'for x in sorted(count):', 'for x in count:'],
    ['the rest is sorted downwards', 'for x in sorted(count):', 'for x in sorted(count, reverse=True):'],
    ['b is walked in sorted order', 'for x in b:', 'for x in sorted(b):'],
    ['the rest is dropped', 'for x in sorted(count):\n        out += [x] * count[x]', 'pass'],
    ['the rest is written once each', 'for x in sorted(count):\n        out += [x] * count[x]', 'for x in sorted(count):\n        out.append(x)'],
  ],
  'longest-equal-zeros-and-ones': [
    ['the total 0 is not there at the start', 'first = {0: -1}', 'first = {}'],
    ['a 0 counts as nothing', 'total += 1 if b == 1 else -1', 'total += 1 if b == 1 else 0'],
    ['a later place overwrites the first', 'if total in first:\n            best = max(best, i - first[total])\n        else:\n            first[total] = i', 'if total in first:\n            best = max(best, i - first[total])\n        first[total] = i'],
    ['the length is one short', 'best = max(best, i - first[total])', 'best = max(best, i - first[total] - 1)'],
    ['the last run, not the longest', 'best = max(best, i - first[total])', 'best = i - first[total]'],
    ['the start is place 0', 'first = {0: -1}', 'first = {0: 0}'],
  ],
}
