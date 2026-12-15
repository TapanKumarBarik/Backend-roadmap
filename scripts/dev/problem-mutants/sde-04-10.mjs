// Mutants for the SDE Program's track 04, lecture 40 problem (scripts/dev/problem-sources/sde-04-10-recursion-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: a mutant that removes a remainder (the numbers would grow without end for n = 10**18, and hang), and `d + c` left unreduced (equivalent: the next level reduces it).
export default {
  'find-fibonacci-ii': [
    ['the base pair is (1, 1)', 'return 0, 1', 'return 1, 1'],
    ['2b + a instead of 2b - a', 'c = a * (2 * b - a) % mod', 'c = a * (2 * b + a) % mod'],
    ['a difference of squares', 'd = (a * a + b * b) % mod', 'd = (a * a - b * b) % mod'],
    ['the odd case returns the even pair', 'return d, (c + d) % mod', 'return c, d'],
    ['the odd case adds the wrong numbers', 'return d, (c + d) % mod', 'return d, (c + 1) % mod'],
    ['the even test is reversed', 'if k % 2 == 0:', 'if k % 2 == 1:'],
    ['the recursion walks one step at a time', 'a, b = pair(k // 2)', 'a, b = pair(k - 1)'],
    ['the answer is the second of the pair', 'return pair(n)[0]', 'return pair(n)[1]'],
    ['the wrong modulus', 'mod = 10**9 + 7', 'mod = 10**9 + 9'],
  ],
};
