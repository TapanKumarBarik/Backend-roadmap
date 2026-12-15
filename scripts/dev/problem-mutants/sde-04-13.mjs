// Mutants for the SDE Program's track 04, lecture 43 problems (scripts/dev/problem-sources/sde-04-13-sorting-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: a middle of 1 in the merge sort (still right, only slow, and it overflows the stack on the big lists), and a pointer that restarts at 0 for each y in Reverse pairs
// (still right, only quadratic), and the guard `last is not None` rewritten to compare with x - 1 (equivalent: with no last item the test is false either way).
export default {
  'inversion-count-in-an-array': [
    ['a tie counts as an inversion', 'if left[i] <= right[j]:', 'if left[i] < right[j]:'],
    ['one inversion for each right item', 'between += len(left) - i', 'between += 1'],
    ['one item too few', 'between += len(left) - i', 'between += len(left) - i - 1'],
    ['the halves are not added', 'return out, inside_left + inside_right + between', 'return out, between'],
    ['the right half is not counted inside', 'return out, inside_left + inside_right + between', 'return out, inside_left + between'],
    ['a descending merge', 'if left[i] <= right[j]:', 'if left[i] >= right[j]:'],
    ['the rest of the left half is lost', 'out += left[i:] + right[j:]', 'out += right[j:]'],
  ],
  'unique-elements': [
    ['an equal value is not raised', 'x <= last', 'x < last'],
    ['one move for each raise', 'moves += last + 1 - x', 'moves += 1'],
    ['the raise is one short', 'moves += last + 1 - x', 'moves += last - x'],
    ['last does not move up', 'last += 1', 'last = x'],
    ['the list is not sorted', 'sorted(nums)', 'nums'],
    ['descending order', 'sorted(nums)', 'sorted(nums, reverse=True)'],
    ['zero is the first last', 'last = None', 'last = 0'],
  ],
  'reverse-pairs': [
    ['the equal case counts', 'left[k] <= 2 * y', 'left[k] < 2 * y'],
    ['not doubled', 'left[k] <= 2 * y', 'left[k] <= y'],
    ['tripled', 'left[k] <= 2 * y', 'left[k] <= 3 * y'],
    ['one item too few', 'between += len(left) - k', 'between += len(left) - k - 1'],
    ['the pointer starts at 1', 'k = 0', 'k = 1'],
    ['the halves are not added', 'return out, inside_left + inside_right + between', 'return out, between'],
    ['a descending merge', 'if left[i] <= right[j]:', 'if left[i] >= right[j]:'],
  ],
  'b-closest-points-to-origin': [
    ['no tie-break', '(p[0] * p[0] + p[1] * p[1], p[0], p[1])', '(p[0] * p[0] + p[1] * p[1],)'],
    ['the tie-break by y first', ', p[0], p[1])', ', p[1], p[0])'],
    ['the taxicab distance', 'p[0] * p[0] + p[1] * p[1]', 'abs(p[0]) + abs(p[1])'],
    ['x only', 'p[0] * p[0] + p[1] * p[1]', 'p[0] * p[0]'],
    ['one point too few', 'ordered[:b]', 'ordered[:b - 1]'],
    ['the farthest points', 'ordered[:b]', 'ordered[-b:]'],
    ['the farthest first', 'sorted(points,', 'sorted(points, reverse=True,'],
  ],
};
