// Mutants for the SDE Program's track 03, lecture 29 problems (scripts/dev/problem-sources/sde-03-13-problem-solving-3.py): the fixed code, broken again in the ways a learner's attempt breaks it.
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: starting the running totals at 1 in fix-range-sum. Every total is then one too big, and the differences that a query takes are the same.
export default {
  'fix-top-words': [
    ['ties in the order of appearance (the bug)', 'key=lambda w: (-counts[w], w)', 'key=counts.get, reverse=True'],
    ['ties in reverse alphabetical order', 'key=lambda w: (-counts[w], w)', 'key=lambda w: (counts[w], w), reverse=True'],
    ['the least frequent first', '(-counts[w], w)', '(counts[w], w)'],
    ['one word too many', 'ranked[:k]', 'ranked[:k + 1]'],
    ['one word too few', 'ranked[:k]', 'ranked[:k - 1]'],
    ['split on one space', 'text.split()', 'text.split(" ")'],
    ['every word counted once', 'counts[word] = counts.get(word, 0) + 1', 'counts[word] = 1'],
    ['the longest words first', '(-counts[w], w)', '(-len(w), w)'],
  ],
  'fix-insert-position': [
    ['the end is out of reach (the bug)', 'lo, hi = 0, len(a)', 'lo, hi = 0, len(a) - 1'],
    ['after the equal numbers (the bug)', 'a[mid] < target', 'a[mid] <= target'],
    ['the wrong way round', 'a[mid] < target', 'a[mid] > target'],
    ['the upper half is cut short', 'hi = mid', 'hi = mid - 1'],
    ['the first place is out of reach', 'lo, hi = 0, len(a)', 'lo, hi = 1, len(a)'],
  ],
  'fix-range-sum': [
    ['the last number is left out', 'self.prefix[r + 1] - self.prefix[l]', 'self.prefix[r] - self.prefix[l]'],
    ['one number too many at the start', 'self.prefix[r + 1] - self.prefix[l]', 'self.prefix[r + 1] - self.prefix[l - 1]'],
    ['the first number is left out', 'self.prefix[r + 1] - self.prefix[l]', 'self.prefix[r + 1] - self.prefix[l + 1]'],
    ['no 0 at the front', 'self.prefix = [0]', 'self.prefix = []'],
    ['negative numbers counted as positive', 'self.prefix[-1] + x', 'self.prefix[-1] + abs(x)'],
    ['each number one too big', 'self.prefix[-1] + x', 'self.prefix[-1] + x + 1'],
  ],
  'fix-combinations': [
    ['no copy (the bug)', 'found.append(list(taken))', 'found.append(taken)'],
    ['no undo (the bug)', 'taken.pop()', 'pass'],
    ['n is left out', 'range(start, n + 1)', 'range(start, n)'],
    ['a number may repeat', 'build(x + 1)', 'build(x)'],
    ['starts at 0', 'build(1)', 'build(0)'],
    ['one number short', 'len(taken) == k', 'len(taken) == k - 1'],
  ],
  'fix-longest-run': [
    ['the last run is not compared (the bug)', 'best = max(best, run)', 'best = run'],
    ['the empty list has a run', 'return 0', 'return 1'],
    ['no run to begin with', 'best = 1', 'best = 0'],
    ['a run grows by two', 'run += 1', 'run += 2'],
    ['neighbours that differ', 'if items[i] == items[i - 1]:', 'if items[i] != items[i - 1]:'],
    ['a run starts at 0', 'else:\n            run = 1', 'else:\n            run = 0'],
    ['the last item is not looked at', 'range(1, len(items))', 'range(1, len(items) - 1)'],
    ['one item is not a run', 'if not items:', 'if len(items) < 2:'],
  ],
};
