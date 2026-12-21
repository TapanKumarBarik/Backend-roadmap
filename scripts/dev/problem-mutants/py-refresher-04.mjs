// Mutants for the Python Refresher, lesson 04 problems (scripts/dev/problem-sources/py-refresher-04-loops.py).
export default {
  'collatz-steps': [
    ['the loop stops one step early', 'while n != 1:', 'while n > 2:'],
    ['odd numbers are halved too', '            n = 3 * n + 1', '            n = n // 2'],
    ['3n instead of 3n + 1', 'n = 3 * n + 1', 'n = 3 * n'],
    ['3n + 2', 'n = 3 * n + 1', 'n = 3 * n + 2'],
    ['the steps are not counted for odd numbers', '        steps += 1', '        steps += 1 if n % 2 == 0 else 0'],
    ['even numbers are tested as odd', 'if n % 2 == 0:', 'if n % 2 == 1:'],
    ['the step starts at one', 'steps = 0', 'steps = 1'],
  ],
  'years-to-double': [
    ['equal to the target is not enough', 'while balance < target:', 'while balance <= target:'],
    ['stops one year late', 'while balance < target:', 'while balance < target - 1:'],
    ['the rate is added, not applied', 'balance * (100 + rate) / 100', 'balance + rate'],
    ['the rate is a fraction', 'balance * (100 + rate) / 100', 'balance * (1 + rate)'],
    ['the years start at one', 'years = 0', 'years = 1'],
    ['no growth', 'balance = balance * (100 + rate) / 100', 'balance = balance * (100 + rate) // 100'],
  ],
  'find-all-positions': [
    ['positions start at one', 'enumerate(items)', 'enumerate(items, 1)'],
    ['the item is added, not the position', 'positions.append(position)', 'positions.append(item)'],
    ['only the first is found', 'positions.append(position)', 'positions.append(position)\n            break'],
    ['not equal', 'if item == target:', 'if item != target:'],
    ['compared by identity', 'if item == target:', 'if item is target:'],
    ['the last position is left out', 'for position, item in enumerate(items):', 'for position, item in enumerate(items[:-1]):'],
  ],
};
