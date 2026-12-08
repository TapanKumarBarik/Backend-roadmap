// Mutants for the SDE Program's track 02, lecture 01 problems (scripts/dev/problem-sources/sde-02-01-problem-solving.py): the mistakes the lecture warns about.
export default {
  'smaller-and-greater': [
    ['the minimum and maximum are counted', 'if low < x < high)', 'if low <= x <= high)'],
    ['only one copy of the minimum and maximum is left out', 'return sum(1 for x in nums if low < x < high)', 'return max(0, len(nums) - 2)'],
    ['the maximum is counted', 'if low < x < high)', 'if low < x <= high)']
  ],
  'at-least-two-greater': [
    ['the old largest is lost', 'first, second = x, first', 'first = x'],
    ['the running values start at zero', 'first = second = float("-inf")', 'first = second = 0'],
    ['the answer comes back sorted', 'return [x for x in nums if x != first and x != second]', 'return sorted(x for x in nums if x != first and x != second)'],
    ['only the largest is left out', 'return [x for x in nums if x != first and x != second]', 'return [x for x in nums if x != first]']
  ],
  'minimum-picks': [
    ['the largest even starts at zero', 'largest_even = None', 'largest_even = 0'],
    ['the smallest odd starts at zero', 'smallest_odd = None', 'smallest_odd = 0'],
    ['the subtraction is the wrong way round', 'return largest_even - smallest_odd', 'return smallest_odd - largest_even'],
    ['zero is not even', 'if x % 2 == 0:', 'if x % 2 == 0 and x != 0:']
  ],
  'number-triangle-pattern': [
    ['each row stops one short', 'range(1, i + 1)))', 'range(1, i)))'],
    ['rows end with a space', '" ".join(str(j) for j in range(1, i + 1))', '"".join(str(j) + " " for j in range(1, i + 1))'],
    ['one row too few', 'for i in range(1, n + 1):', 'for i in range(1, n):']
  ],
  'count-factors': [
    ['a square root is counted twice', 'count += 1 if i * i == n else 2', 'count += 2'],
    ['the loop stops before the square root', 'while i * i <= n:', 'while i * i < n:'],
    ['every factor is counted once', 'count += 1 if i * i == n else 2', 'count += 1']
  ],
  'is-prime': [
    ['1 is prime', 'if n < 2:', 'if n < 1:'],
    ['the loop stops before the square root', 'while i * i <= n:', 'while i * i < n:'],
    ['only small factors are tried', 'while i * i <= n:', 'while i * i <= n and i < 1000:'],
    ['2 is not prime', 'if n < 4:\n        return True', 'if n < 4:\n        return n == 3']
  ]
};
