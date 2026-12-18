// Mutants for the SDE Program's track 05, lecture 52 problems (scripts/dev/problem-sources/sde-05-08-problems-on-strings-with-hash-maps.py).
// Left out on purpose: `abs(...) > 2` for `!= 1` in Boring substring (the difference between an even and an odd letter is odd, so it is never 2), and `if` for `while` in the window (a window that shrinks once per letter keeps its size and gives the same best length).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'boring-substring': [
    ['one block empty is not allowed', 'if not even or not odd:\n        return True', 'if not even or not odd:\n        return False'],
    ['two apart is a clash', 'if abs(ord(x) - ord(y)) != 1:', 'if abs(ord(x) - ord(y)) != 2:'],
    ['the kinds are split by the letter, not its number', 'even = {c for c in s if (ord(c) - 97) % 2 == 0}', 'even = {c for c in s if ord(c) % 2 == 0}'],
    ['the answer is always no after the loop', 'return False', 'return True'],
    ['only the first pair is looked at', 'if abs(ord(x) - ord(y)) != 1:\n                return True', 'return abs(ord(x) - ord(y)) != 1'],
    ['an empty block is looked at as a join', 'if not even or not odd:', 'if not even and not odd:'],
  ],
  'longest-substring-at-most-k-different': [
    ['k different are too many', 'while different > k:', 'while different >= k:'],
    ['the count of different never goes down', 'if count[d] == 0:\n                different -= 1', 'if count[d] < 0:\n                different -= 1'],
    ['the count of different never goes up', 'if count[c] == 1:\n            different += 1', 'if count[c] < 0:\n            different += 1'],
    ['the window is one short', 'best = max(best, right - left + 1)', 'best = max(best, right - left)'],
    ['the left end does not move', 'left += 1', 'left += 0'],
    ['the count of the letter let go is not lowered', 'count[d] -= 1', 'count[d] -= 0'],
  ],
};
