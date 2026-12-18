// Mutants for the SDE Program's track 05, lecture 51 problems (scripts/dev/problem-sources/sde-05-07-strings-pattern-matching.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'smallest-prefix-string': [
    ['an equal letter is taken', 'a[i] < b[0]', 'a[i] <= b[0]'],
    ['a bigger letter is taken', 'a[i] < b[0]', 'a[i] > b[0]'],
    ['no letter of a is taken ever', 'while i < len(a) and a[i] < b[0]:', 'while False:'],
    ['the loop runs off the end of a', 'while i < len(a) and a[i] < b[0]:', 'while a[i % len(a)] < b[0]:'],
    ['the start is empty', 'i = 1', 'i = 0'],
    ['the whole of b is added', 'return a[:i] + b[0]', 'return a[:i] + b'],
  ],
  'closest-palindrome': [
    ['an even palindrome is accepted', 'return differ == 1 or (differ == 0 and n % 2 == 1)', 'return differ <= 1'],
    ['the middle of an odd palindrome is not used', 'return differ == 1 or (differ == 0 and n % 2 == 1)', 'return differ == 1'],
    ['two pairs are accepted', 'return differ == 1 or (differ == 0 and n % 2 == 1)', 'return differ <= 2 and differ != 0 or (differ == 0 and n % 2 == 1)'],
    ['an even length is used for the middle', 'differ == 0 and n % 2 == 1', 'differ == 0 and n % 2 == 0'],
    ['the walk stops early', 'for i in range(n // 2):', 'for i in range(n // 2 - 1):'],
    ['the pair is the wrong mirror', 's[n - 1 - i]', 's[n - i - 2]'],
  ],
  'make-string-palindrome': [
    ['no separator', 't = s + "#" + s[::-1]', 't = s + s[::-1]'],
    ['the reverse is not reversed', 't = s + "#" + s[::-1]', 't = s + "#" + s'],
    ['falls back only once', 'while k > 0 and t[i] != t[k]:', 'if k > 0 and t[i] != t[k]:'],
    ['falls back to zero', 'k = lps[k - 1]', 'k = 0'],
    ['the border length is returned', 'return len(s) - lps[-1]', 'return lps[-1]'],
    ['the length is not taken away', 'return len(s) - lps[-1]', 'return len(s) - lps[-1] + 1'],
    ['the border is not extended', 'k += 1', 'k += 0'],
  ],
  'counta': [
    ['the single letters are forgotten', 'return k * (k + 1) // 2', 'return k * (k - 1) // 2'],
    ['each pair is counted twice', 'return k * (k + 1) // 2', 'return k * k'],
    ['only the letters are counted', 'return k * (k + 1) // 2', 'return k'],
    ['another letter is counted', 's.count("a")', 's.count("b")'],
  ],
  'cyclic-permutations': [
    ['no separator', 's = a + "#" + b + b', 's = a + b + b'],
    ['b is written once', 's = a + "#" + b + b', 's = a + "#" + b'],
    ['the turn by n is counted too', 'for i in range(n):', 'for i in range(n + 1):'],
    ['the start place is off by one', 'z[n + 1 + i] == n', 'z[n + i] == n'],
    ['a half match counts', 'z[n + 1 + i] == n', 'z[n + 1 + i] >= 1'],
    ['the box is trusted past its end', 'k = min(r - i, z[i - l]) if i < r else 0', 'k = z[i - l] if i < r else 0'],
    ['the box is never used', 'k = min(r - i, z[i - l]) if i < r else 0', 'k = 0'],
    ['only one turn is ever counted', 'count += 1', 'count = 1'],
  ],
  'period-of-a-string': [
    ['the whole-blocks check is missing', 'return p if n % p == 0 else n', 'return p'],
    ['the border is not extended', 'k += 1', 'k += 0'],
    ['falls back only once', 'while k > 0 and s[i] != s[k]:', 'if k > 0 and s[i] != s[k]:'],
    ['falls back to zero', 'k = lps[k - 1]', 'k = 0'],
    ['the border is used as the period', 'p = n - lps[-1]', 'p = lps[-1] or n'],
    ['the loop starts at the first letter', 'for i in range(1, n):', 'for i in range(0, n):'],
    ['the whole string always answers', 'return p if n % p == 0 else n', 'return n'],
  ],
};
