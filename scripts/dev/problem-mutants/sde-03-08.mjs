// Mutants for the SDE Program's track 03, lecture 24 problems (scripts/dev/problem-sources/sde-03-08-recursion-3.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
export default {
  'another-sequence-problem': [
    ['f(2) is 2', 'return [0, 1, 1][n]', 'return [0, 1, 2][n]'],
    ['f(0) is 1', 'return [0, 1, 1][n]', 'return [1, 1, 1][n]'],
    ['small n returns n', 'return [0, 1, 1][n]', 'return n'],
    ['the loop starts at 2', 'for i in range(3, n + 1):', 'for i in range(2, n + 1):'],
    ['the loop stops one early', 'for i in range(3, n + 1):', 'for i in range(3, n):'],
    ['adds 1 where the rule says i', '(a + b + c + i) % MOD', '(a + b + c + 1) % MOD'],
    ['forgets the index', '(a + b + c + i) % MOD', '(a + b + c) % MOD'],
    ['only two terms are added', '(a + b + c + i) % MOD', '(b + c + i) % MOD'],
    ['returns the middle term', 'return c', 'return b'],
    ['the terms move along wrongly', 'a, b, c = b, c, (a + b + c + i) % MOD', 'a, b, c = a, c, (a + b + c + i) % MOD'],
    ['the wrong modulus', 'MOD = 1_000_000_007', 'MOD = 998_244_353'],
  ],
  'tower-of-hanoi': [
    ['the biggest disk moves first', 'move(k - 1, source, spare, target)\n        moves.append((k, source, target))', 'moves.append((k, source, target))\n        move(k - 1, source, spare, target)'],
    ['the biggest disk moves last', 'moves.append((k, source, target))\n        move(k - 1, spare, target, source)', 'move(k - 1, spare, target, source)\n        moves.append((k, source, target))'],
    ['the first call goes to the target peg', 'move(k - 1, source, spare, target)', 'move(k - 1, source, target, spare)'],
    ['the second call starts from the wrong peg', 'move(k - 1, spare, target, source)', 'move(k - 1, source, target, spare)'],
    ['no first call', 'move(k - 1, source, spare, target)', 'pass'],
    ['no second call', 'move(k - 1, spare, target, source)', 'pass'],
    ['the base case is one disk and records nothing', 'if k == 0:', 'if k == 1:'],
    ['the disk is numbered k - 1', 'moves.append((k, source, target))', 'moves.append((k - 1, source, target))'],
    ['the pegs are numbered from 0', 'move(n, 1, 3, 2)', 'move(n, 0, 2, 1)'],
    ['the tower ends on peg 2', 'move(n, 1, 3, 2)', 'move(n, 1, 2, 3)'],
    ['the list comes back reversed', 'return moves', 'return moves[::-1]'],
    ['the move records the wrong pegs', 'moves.append((k, source, target))', 'moves.append((k, source, spare))'],
  ],
};
