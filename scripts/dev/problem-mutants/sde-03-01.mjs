// Mutants for the SDE Program's track 03, lecture 17 problems (scripts/dev/problem-sources/sde-03-01-introduction-to-sorting.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'largest-number': [
    ['sorted by value', 'texts.sort(key=cmp_to_key(before))', 'texts.sort(key=int, reverse=True)'],
    ['sorted by text', 'texts.sort(key=cmp_to_key(before))', 'texts.sort(reverse=True)'],
    ['sorted by length, then text', 'texts.sort(key=cmp_to_key(before))', 'texts.sort(key=lambda t: (len(t), t), reverse=True)'],
    ['the smallest number', 'if a + b > b + a:', 'if a + b < b + a:'],
    ['compares the numbers, not the joined texts', 'if a + b > b + a:', 'if a > b:'],
    ['a row of zeros', 'return "0" if result[0] == "0" else result', 'return result'],
    ['an integer, not a string', 'return "0" if result[0] == "0" else result', 'return int(result)'],
    ['strips every leading zero', 'return "0" if result[0] == "0" else result', 'return result.lstrip("0")'],
    ['changes the list it was given', 'texts = [str(x) for x in nums]', 'nums.sort(key=str, reverse=True)\n    texts = [str(x) for x in nums]'],
  ],
  'elements-removal': [
    ['smallest first', 'sorted(A, reverse=True)', 'sorted(A)'],
    ['not sorted', 'sorted(A, reverse=True)', 'list(A)'],
    ['forgets the element itself', '(i + 1) * v', 'i * v'],
    ['counts from the other end', '(i + 1) * v', '(len(A) - i) * v'],
    ['one weight too many', '(i + 1) * v', '(i + 2) * v'],
    ['just the sum', 'return sum((i + 1) * v for i, v in enumerate(ordered))', 'return sum(A)'],
    ['changes the list it was given', 'ordered = sorted(A, reverse=True)', 'A.sort(reverse=True)\n    ordered = A'],
  ],
  'smallest-gap-pairs': [
    ['only the first pair', 'if b - a == smallest]', 'if b - a == smallest][:1]'],
    ['the largest gap', 'smallest = min(', 'smallest = max('],
    ['not sorted', 'ordered = sorted(values)', 'ordered = list(values)'],
    ['sorts the list it was given', 'ordered = sorted(values)', 'values.sort()\n    ordered = values'],
    ['pairs the wrong way round', '[[a, b] for', '[[b, a] for'],
    ['misses the last pair', 'if b - a == smallest]', 'if b - a == smallest and b != ordered[-1]]'],
    ['the first gap only', 'smallest = min(b - a for a, b in zip(ordered, ordered[1:]))', 'smallest = ordered[1] - ordered[0]'],
    ['gaps a little above the smallest', 'if b - a == smallest]', 'if b - a <= smallest + 1]'],
  ],
};
