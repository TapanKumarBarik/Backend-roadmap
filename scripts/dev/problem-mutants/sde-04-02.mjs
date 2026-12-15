// Mutants for the SDE Program's track 04, lecture 32 problems (scripts/dev/problem-sources/sde-04-02-arrays-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose (equivalent to the solution): `best >= 0` for Flip (the best sum is at least 1 when there is a 0 and exactly -1 when there is none, never 0).
export default {
  'flip': [
    ['a 1 counts as a gain', 'gain = 1 if bits[i] == "0" else -1', 'gain = 1 if bits[i] == "1" else -1'],
    ['the first character counts the wrong way', 'best = here = 1 if bits[0] == "0" else -1', 'best = here = 1 if bits[0] == "1" else -1'],
    ['the last of equal stretches wins', 'if here > best:', 'if here >= best:'],
    ['a stretch starts again at a sum of zero', 'if here < 0:', 'if here <= 0:'],
    ['a stretch never starts again', 'if here < 0:', 'if False:'],
    ['the positions are numbered from 0', 'return [lo + 1, hi + 1] if best > 0 else []', 'return [lo, hi] if best > 0 else []'],
    ['the end is numbered from 0', 'return [lo + 1, hi + 1] if best > 0 else []', 'return [lo + 1, hi] if best > 0 else []'],
    ['the start is numbered from 0', 'return [lo + 1, hi + 1] if best > 0 else []', 'return [lo, hi + 1] if best > 0 else []'],
    ['a stretch is returned when nothing improves', 'if best > 0 else []', 'if True else []'],
    ['the start of a new stretch is not recorded', 'here, start = gain, i', 'here = gain'],
    ['the start of a new stretch is one too late', 'here, start = gain, i', 'here, start = gain, i + 1'],
    ['the best is never updated', 'best, lo, hi = here, start, i', 'pass'],
    ['the last character is left out', 'for i in range(1, len(bits)):', 'for i in range(1, len(bits) - 1):'],
  ],
  'pick-from-both-sides': [
    ['the back item is one place too early', 'a[n - (b - k)] - a[k]', 'a[n - (b - k) - 1] - a[k]'],
    ['the front item let go is the wrong one', 'a[n - (b - k)] - a[k]', 'a[n - (b - k)] - a[k - 1]'],
    ['the choice of all from the front is not counted', 'best = total\n    for k', 'best = -10**18\n    for k'],
    ['the choice of all from the back is not counted', 'for k in range(b - 1, -1, -1):', 'for k in range(b - 1, 0, -1):'],
    ['the best starts at 0', 'best = total\n    for k', 'best = 0\n    for k'],
    ['the total is rebuilt from two items each time', 'total += a[n - (b - k)] - a[k]', 'total = a[n - (b - k)] - a[k]'],
    ['the move has the wrong sign', 'total += a[n - (b - k)] - a[k]', 'total += a[k] - a[n - (b - k)]'],
    ['the smallest is kept', 'if total > best:', 'if total < best:'],
    ['the first total is one item short', 'total = sum(a[:b])', 'total = sum(a[:b - 1])'],
    ['the last total is returned', 'return best', 'return total'],
    ['an item is taken twice', 'total += a[n - (b - k)] - a[k]', 'total += a[n - (b - k)]'],
  ],
};
