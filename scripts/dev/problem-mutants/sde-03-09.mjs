// Mutants for the SDE Program's track 03, lecture 25 problems (scripts/dev/problem-sources/sde-03-09-subsets.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: a mask loop that skips mask 1 or the masks with the top bit, and the largest-bit version of the lowest-bit trick: each still finds the best split, because a
// group and its complement have the same difference, so they are not mistakes.
export default {
  'maximum-difference': [
    ['only the biggest group', 'return max(abs(2 * smallest - total), abs(2 * biggest - total))', 'return abs(2 * biggest - total)'],
    ['only the smallest group', 'return max(abs(2 * smallest - total), abs(2 * biggest - total))', 'return abs(2 * smallest - total)'],
    ['the biggest group forgets the 2', 'abs(2 * biggest - total)', 'abs(biggest - total)'],
    ['the smallest group forgets the 2', 'abs(2 * smallest - total)', 'abs(smallest - total)'],
    ['the biggest group is one number short', 's[-b:]', 's[-b + 1:]'],
    ['the smallest group is one number too big', 's[:b]', 's[:b + 1]'],
    ['no sorting', 's = sorted(a)', 's = list(a)'],
    ['the group is half the numbers', 's[:b]', 's[:len(s) // 2]'],
    ['the difference of the two ends', 'abs(2 * smallest - total)', 'abs(smallest - biggest)'],
    ['the total of one number fewer', 'total = sum(s)', 'total = sum(s[1:])'],
    ['the larger becomes the smaller', 'return max(abs(2 * smallest - total), abs(2 * biggest - total))', 'return min(abs(2 * smallest - total), abs(2 * biggest - total))'],
  ],
  'optimal-partitioning': [
    ['the difference is not doubled', 'abs(total - 2 * sums[mask])', 'abs(total - sums[mask])'],
    ['no absolute value', 'abs(total - 2 * sums[mask])', '(total - 2 * sums[mask])'],
    ['the best starts at 0', 'best = total', 'best = 0'],
    ['the largest difference, not the smallest', 'best = min(best, abs(total - 2 * sums[mask]))', 'best = max(best, abs(total - 2 * sums[mask]))'],
    ['the item is one too far along', 'a[low.bit_length() - 1]', 'a[low.bit_length()]'],
    ['the sum does not build on a smaller mask', 'sums[mask ^ low] + a[low.bit_length() - 1]', 'sums[mask] + a[low.bit_length() - 1]'],
    ['the total leaves out the first number', 'total = sum(a)', 'total = sum(a[1:])'],
    ['returns the other group', 'return best', 'return total - best'],
    ['the group is the item itself', 'sums[mask ^ low] + a[low.bit_length() - 1]', 'a[low.bit_length() - 1]'],
  ],
};
