// Mutants for the SDE Program's track 04, lecture 44 problems (scripts/dev/problem-sources/sde-04-14-sorting-3.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: the pivot at `a[lo]` and a partition into two parts in QuickSort (right, only quadratic on the sorted and equal lists, and the harness would wait for 30 s), the
// larger side first (right, only a bigger stack), `ordered[-1 - k] - ordered[k]` for the smallest total (equivalent: it sums the same odd-indexed items minus the even-indexed ones), and the modulus on the smallest total of Maximum & Minimum Magic (equivalent: that total never passes 10**9).
export default {
  quicksort: [
    ['descending order', 'if a[i] < pivot:', 'if a[i] > pivot:'],
    ['the last item is not looked at', 'lt, i, gt = lo, lo, hi', 'lt, i, gt = lo, lo, hi - 1'],
    ['an item is skipped', 'gt -= 1', 'gt -= 2'],
    ['a smaller value is lost', 'a[lt], a[i] = a[i], a[lt]', 'a[lt] = a[i]'],
    ['the list of the caller is sorted', 'a = list(nums)', 'a = nums'],
    ['the unsorted list is returned', 'return a', 'return list(nums)'],
    ['the smaller part is not sorted', 'ranges.append((gt + 1, hi))', 'ranges.append((hi, hi))'],
    ['the bigger part is not sorted', 'ranges.append((lo, lt - 1))', 'ranges.append((lo, lo))'],
  ],
  'maximum-unsorted-subarray': [
    ['an equal value is out of place', 'if nums[i] < biggest:', 'if nums[i] <= biggest:'],
    ['an equal value is out of place from the right', 'if nums[i] > smallest:', 'if nums[i] >= smallest:'],
    ['the end is one too early', 'end = i', 'end = i - 1'],
    ['the start is one too late', 'start = i', 'start = i + 1'],
    ['the smallest starts at the first item', 'smallest = nums[n - 1]', 'smallest = nums[0]'],
    ['the biggest starts at the last item', 'biggest = nums[0]', 'biggest = nums[n - 1]'],
    ['a sorted list gives an empty answer', 'return [-1]', 'return []'],
    ['the biggest so far is never updated', 'biggest = nums[i]', 'pass'],
  ],
  'maximum-minimum-magic': [
    ['the halves the wrong way round', 'sum(ordered[half:]) - sum(ordered[:half])', 'sum(ordered[:half]) - sum(ordered[half:])'],
    ['the wrong half', 'half = len(ordered) // 2', 'half = len(ordered) // 2 + 1'],
    ['neighbours from the second place', 'range(0, len(ordered), 2)', 'range(1, len(ordered) - 1, 2)'],
    ['a sum instead of a difference', 'ordered[k + 1] - ordered[k]', 'ordered[k + 1] + ordered[k]'],
    ['the smallest pairs the ends of the list', 'for k in range(0, len(ordered), 2)', 'for k in range(0, 1)'],
    ['no modulus on the biggest', 'biggest % (10**9 + 7)', 'biggest'],
    ['the answers swapped', 'return [biggest % (10**9 + 7), smallest % (10**9 + 7)]', 'return [smallest % (10**9 + 7), biggest % (10**9 + 7)]'],
    ['the list is not sorted', 'ordered = sorted(nums)', 'ordered = list(nums)'],
  ],
};
