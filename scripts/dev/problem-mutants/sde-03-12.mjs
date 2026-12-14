// Mutants for the SDE Program's track 03, lecture 28 problems (scripts/dev/problem-sources/sde-03-12-problem-solving-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: the skip the opposite way round in unique-permutations (`and used[i - 1]`). It gives the right lists, using equal numbers in reverse order, and only explores more dead branches.
export default {
  'generate-parentheses': [
    ['a close without an open', 'if closes < opens:', 'if closes < n:'],
    ['one open too few', 'if opens < n:', 'if opens < n - 1:'],
    ['one open too many', 'if opens < n:', 'if opens <= n:'],
    ['a close when none is open', 'if closes < opens:', 'if closes <= opens:'],
    ['closes are not counted', 'build(text + ")", opens, closes + 1)', 'build(text + ")", opens, closes)'],
    ['strings of half the length', 'len(text) == 2 * n', 'len(text) == n'],
    ['closing first', 'if opens < n:\n            build(text + "(", opens + 1, closes)\n        if closes < opens:\n            build(text + ")", opens, closes + 1)', 'if closes < opens:\n            build(text + ")", opens, closes + 1)\n        if opens < n:\n            build(text + "(", opens + 1, closes)'],
  ],
  'letter-combinations': [
    ['an empty string for no digits', 'return []', 'return [""]'],
    ['stops one digit early', 'if i == len(digits):', 'if i == len(digits) - 1:'],
    ['letters in reverse', 'for letter in KEYS[digits[i]]:', 'for letter in reversed(KEYS[digits[i]]):'],
    ['the first letter of each key only', 'for letter in KEYS[digits[i]]:', 'for letter in KEYS[digits[i]][:1]:'],
    ['always the key of the first digit', 'KEYS[digits[i]]', 'KEYS[digits[0]]'],
    ['the letter is forgotten', 'build(i + 1, text + letter)', 'build(i + 1, text)'],
    ['the last letter of each key is dropped', 'KEYS[digits[i]]', 'KEYS[digits[i]][:-1]'],
    ['the digit is never passed on', 'build(i + 1, text + letter)', 'build(i, text + letter)'],
  ],
  'unique-permutations': [
    ['no sorting', 'items = sorted(a)', 'items = list(a)'],
    ['no skip', 'if i > 0 and items[i] == items[i - 1] and not used[i - 1]:', 'if False:'],
    ['the skip ignores equality', 'and items[i] == items[i - 1] and not', 'and not'],
    ['used is never cleared', 'used[i] = False', 'pass'],
    ['the number is never taken off', 'taken.pop()', 'pass'],
    ['no copy', 'found.append(list(taken))', 'found.append(taken)'],
    ['lists one number short', 'if len(taken) == n:', 'if len(taken) == n - 1:'],
  ],
  'palindrome-partitioning': [
    ['every piece is accepted', 'if piece == piece[::-1]:', 'if True:'],
    ['only pieces that are not palindromes', 'piece == piece[::-1]', 'piece != piece[::-1]'],
    ['the last end is missed', 'range(start + 1, len(s) + 1)', 'range(start + 1, len(s))'],
    ['longest piece first', 'for end in range(start + 1, len(s) + 1):', 'for end in reversed(range(start + 1, len(s) + 1)):'],
    ['no copy', 'found.append(list(pieces))', 'found.append(pieces)'],
    ['the piece is never taken off', 'pieces.pop()', 'pass'],
    ['single letters only', 'range(start + 1, len(s) + 1)', 'range(start + 1, start + 2)'],
    ['the search does not move on', 'build(end, pieces)', 'build(start + 1, pieces)'],
  ],
  'count-queens': [
    ['columns only', 'c != c2 and abs(c - c2) != r - r2', 'c != c2'],
    ['diagonals only', 'c != c2 and abs(c - c2) != r - r2', 'abs(c - c2) != r - r2'],
    ['one diagonal only', 'abs(c - c2) != r - r2', 'c - c2 != r - r2'],
    ['only the next row is checked', 'abs(c - c2) != r - r2', 'abs(c - c2) != 1'],
    ['the queen is never taken off', 'cols.pop()', 'pass'],
    ['the queen is never added', 'cols.append(c)', 'pass'],
    ['the last column is never tried', 'for c in range(n):', 'for c in range(n - 1):'],
    ['each solution counts twice', 'count += 1', 'count += 2'],
    ['starts at one', 'count = 0', 'count = 1'],
  ],
};
