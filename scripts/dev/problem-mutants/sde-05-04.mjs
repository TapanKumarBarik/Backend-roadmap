// Mutants for the SDE Program's track 05, lecture 48 problems (scripts/dev/problem-sources/sde-05-04-two-pointers.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: a hit that moves one pointer and not both in Count of pairs (the numbers are different, so the next look is too big and moves the other one: the same count), an exact hit that does not end the 3Sum search or the closest pair (the search goes on and keeps the same best, so the answer is the same), and `key <= best` for `key < best`
// (equal keys are the same pair).
export default {
  'count-of-pairs-with-the-given-sum': [
    ['a hit is not counted', 'count += 1', 'count += 0'],
    ['a number pairs with itself', 'while left < right:', 'while left <= right:'],
    ['the loop stops a place early', 'while left < right:', 'while left < right - 1:'],
    ['the biggest number is not looked at', 'left, right = 0, len(nums) - 1', 'left, right = 0, len(nums) - 2'],
    ['too little and too much swapped', 'if total < target:', 'if total > target:'],
  ],
  'pairs-with-given-sum-ii': [
    ['no modulus', 'return count % (10**9 + 7)', 'return count'],
    ['the runs are added, not multiplied', 'count += run_a * run_b', 'count += run_a + run_b'],
    ['the pairs inside a run are counted twice', 'count += m * (m - 1) // 2', 'count += m * (m - 1)'],
    ['the pairs inside a run: m * m', 'count += m * (m - 1) // 2', 'count += m * m // 2'],
    ['the run of the left value is not skipped', 'while nums[left] == a:', 'while nums[left] == a and run_a < 1:'],
    ['the run at the right is one short', 'm = right - left + 1', 'm = right - left'],
    ['the search goes on after a run of one value', 'count += m * (m - 1) // 2\n            break', 'count += m * (m - 1) // 2\n            left += 1'],
  ],
  'pairs-with-given-difference': [
    ['k = 0 is treated like the others', 'if k == 0:', 'if k == -1:'],
    ['the repeated values are not removed', 'values = sorted(set(nums))', 'values = sorted(nums)'],
    ['a pair is counted twice', 'count += 1', 'count += 2'],
    ['a gap that is too big moves the far pointer', 'elif gap > k:\n            i += 1\n            if i == j:\n                j += 1', 'elif gap > k:\n            j += 1'],
    ['a gap that is too small moves the near pointer', 'if gap < k:\n            j += 1', 'if gap < k:\n            i += 1'],
    ['the values that occur once are counted for k = 0', 'if c >= 2', 'if c >= 1'],
  ],
  'three-sum-closest': [
    ['the bigger sum wins a tie', 'gap == best_gap and total < best', 'gap == best_gap and total > best'],
    ['the best starts at 0', 'best = nums[0] + nums[1] + nums[2]', 'best = 0'],
    ['the last triple is never tried', 'for i in range(len(nums) - 2):', 'for i in range(len(nums) - 3):'],
    ['the pointer moves the wrong way', 'if total < target:', 'if total > target:'],
    ['a sum that is not closer is taken', 'if gap < best_gap or', 'if gap <= best_gap or'],
    ['the numbers are not sorted', 'nums = sorted(nums)', 'nums = list(nums)'],
  ],
  'closest-pair-from-sorted-arrays': [
    ['the tie goes by y first', 'key = (abs(total - c), a[i], b[j])', 'key = (abs(total - c), b[j], a[i])'],
    ['no tie rule', 'key = (abs(total - c), a[i], b[j])', 'key = (abs(total - c),)'],
    ['the last number of the first list is never used', 'while i < len(a) and j >= 0:', 'while i < len(a) - 1 and j >= 0:'],
    ['the biggest number of the second list is skipped', 'i, j = 0, len(b) - 1', 'i, j = 0, len(b) - 2'],
    ['the pointers move the wrong way', 'if total < c:', 'if total > c:'],
    ['the first number of the second list is never used', 'while i < len(a) and j >= 0:', 'while i < len(a) and j > 0:'],
  ],
  'array-3-pointers': [
    ['the biggest number moves on', 'items.index(min(items))', 'items.index(max(items))'],
    ['the spread is not the biggest difference', 'spread = max(items) - min(items)', 'spread = max(items) - sorted(items)[1]'],
    ['the best is only set once', 'if best is None or spread < best:', 'if best is None:'],
    ['only the first list is checked', 'while all(at[k] < len(lists[k]) for k in range(3)):', 'while at[0] < len(a):'],
    ['the biggest spread is kept', 'if best is None or spread < best:', 'if best is None or spread > best:'],
  ],
  'another-count-rectangles': [
    ['an area equal to the limit is allowed', 'sides[i] * sides[j] >= limit', 'sides[i] * sides[j] > limit'],
    ['one place short', 'count += j + 1', 'count += j'],
    ['no modulus', 'return count % (10**9 + 7)', 'return count'],
    ['the last place is not the first width', 'j = len(sides) - 1', 'j = len(sides) - 2'],
    ['the last length is never tried', 'for i in range(len(sides)):', 'for i in range(len(sides) - 1):'],
  ],
};
