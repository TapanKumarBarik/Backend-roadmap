# Python Refresher, lesson 04 (Decisions and loops): three problems on while, enumerate and a loop that must stop.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/py-refresher-04-loops.py
LECTURE = 'learn/00-python-refresher/04-decisions-and-loops/README.md'

PROBLEMS = [
P(
    slug='collatz-steps', title='Collatz Steps', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Count the steps a number takes to reach 1 when even numbers are halved and odd numbers become 3n + 1, with a while loop.',
    related=[
        {'slug': 'years-to-double', 'why': 'Another while loop where you cannot tell in advance how many rounds it takes.'},
        {'slug': 'find-all-positions', 'why': 'A for loop with positions.'},
    ],
    statement=r'''Start with a whole number `n >= 1`. One **step** is: if `n` is even, make it `n // 2`; if it is odd, make it `3 * n + 1`. Keep going until `n` is `1`.

Write `collatz_steps(n)` which returns **how many steps** it takes to reach 1. For `n = 1` it takes 0 steps.

- Nobody knows a formula for the number of steps, so you must run the loop.
- `1 <= n <= 1,000,000`; the longest run below that takes 524 steps.

**Examples**

```python
collatz_steps(1)     # 0
collatz_steps(6)     # 8   (6, 3, 10, 5, 16, 8, 4, 2, 1)
collatz_steps(27)    # 111
```''',
    starter=r'''def collatz_steps(n):
    """Return the number of steps for n to reach 1."""
    ...''',
    tests=r'''assert collatz_steps(1) == 0
assert collatz_steps(2) == 1
assert collatz_steps(3) == 7
assert collatz_steps(6) == 8
assert collatz_steps(7) == 16
assert collatz_steps(16) == 4
assert collatz_steps(27) == 111
assert collatz_steps(97) == 118
assert collatz_steps(837799) == 524


def slow(n):
    seq = [n]
    while seq[-1] != 1:
        x = seq[-1]
        seq.append(x // 2 if x % 2 == 0 else 3 * x + 1)
    return len(seq) - 1


for n in range(1, 400):
    assert collatz_steps(n) == slow(n), n
assert max(range(1, 1000), key=collatz_steps) == 871''',
    solution=r'''def collatz_steps(n):
    steps = 0
    while n != 1:
        if n % 2 == 0:
            n = n // 2
        else:
            n = 3 * n + 1
        steps += 1
    return steps''',
    explanation=r'''You cannot tell in advance how many rounds it takes, so this is a `while` loop: it keeps going while `n != 1`. Inside, the loop **changes `n`** in every round, which is what makes it end (the condition must move towards false). `steps` is the accumulator: set up before the loop, updated inside, used after it.

Use `//` for halving. `n / 2` would give a float, and `n` would never be exactly `1` in the same way.''',
    hints=[
        r'''Which loop do you use when you do not know in advance how many rounds there will be?''',
        r'''Inside the loop, `n` must change in every round. Use an `if` and an `else` for the even and the odd case.''',
        r'''Halve with `//`, not `/`, and add one to a counter in every round.''',
    ],
),
P(
    slug='years-to-double', title='Years to Double', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Count how many whole years a balance needs to reach a target when it grows by a fixed percent every year, with a while loop.',
    related=[
        {'slug': 'collatz-steps', 'why': 'Another while loop that runs until a condition is met.'},
        {'slug': 'find-all-positions', 'why': 'A for loop with positions.'},
    ],
    statement=r'''A savings account grows by `rate` percent at the end of every year. Write `years_to_reach(balance, target, rate)` which returns the **number of whole years** until the balance is **at least `target`**.

- Each year the balance is multiplied by `(100 + rate) / 100`.
- If the balance is already at least `target`, the answer is `0`.
- `balance > 0`, `rate > 0`, `target >= 0`. (Without growth the loop would never end.)

**Examples**

```python
years_to_reach(100, 200, 7)      # 11
years_to_reach(100, 100, 5)      # 0
years_to_reach(1000, 1100, 10)   # 1
```''',
    starter=r'''def years_to_reach(balance, target, rate):
    """Return the whole years until balance >= target, growing by rate percent a year."""
    ...''',
    tests=r'''assert years_to_reach(100, 200, 7) == 11
assert years_to_reach(100, 100, 5) == 0
assert years_to_reach(1000, 1100, 10) == 1
assert years_to_reach(1000, 1099, 10) == 1
assert years_to_reach(1000, 1101, 10) == 2
assert years_to_reach(100, 50, 3) == 0
assert years_to_reach(1, 1000, 100) == 10
assert years_to_reach(100, 1000, 1) == 232
assert years_to_reach(50, 0, 1) == 0
for balance in (1, 10, 100, 250):
    for target in (0, 1, 99, 100, 101, 500, 5000):
        for rate in (1, 5, 50, 200):
            years = 0
            b = balance
            while b < target:
                b = b * (100 + rate) / 100
                years += 1
            assert years_to_reach(balance, target, rate) == years, (balance, target, rate)''',
    solution=r'''def years_to_reach(balance, target, rate):
    years = 0
    while balance < target:
        balance = balance * (100 + rate) / 100
        years += 1
    return years''',
    explanation=r'''How many years it takes depends on the numbers, so this is a `while` loop with the condition `balance < target`. Inside, the balance grows by the rate every round, which moves the condition towards false, and a counter adds one. If the balance is already high enough the loop body never runs and the answer is 0.

The condition tests `<`, not `<=`, because the problem says "at least": a balance exactly equal to the target is already enough.''',
    hints=[
        r'''You do not know how many years it will take. Which loop fits?''',
        r'''Keep going while the balance is *less than* the target. What changes inside the loop to make it end?''',
        r'''Use `<`, not `<=`: equal to the target already counts as reached.''',
    ],
),
P(
    slug='find-all-positions', title='Find All Positions', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='List every position where a value appears in a list, using enumerate instead of counting by hand.',
    related=[
        {'slug': 'collatz-steps', 'why': 'A while loop for when you cannot count the rounds.'},
        {'slug': 'years-to-double', 'why': 'Another loop that builds up an answer.'},
    ],
    statement=r'''Write `find_all(items, target)` which returns a list of **all positions** (indexes, from 0) where `target` appears in `items`, from the first to the last.

- If it never appears, return an empty list. `items` can be a list or a string.
- Use `==` to compare. Do not change `items`.

**Examples**

```python
find_all([4, 7, 4, 9, 4], 4)     # [0, 2, 4]
find_all("banana", "a")          # [1, 3, 5]
find_all([1, 2, 3], 9)           # []
```''',
    starter=r'''def find_all(items, target):
    """Return every position where target appears in items."""
    ...''',
    tests=r'''assert find_all([4, 7, 4, 9, 4], 4) == [0, 2, 4]
assert find_all("banana", "a") == [1, 3, 5]
assert find_all([1, 2, 3], 9) == []
assert find_all([], 1) == []
assert find_all("", "a") == []
assert find_all([5], 5) == [0]
assert find_all([1, 1, 1], 1) == [0, 1, 2]
assert find_all([0, False, 0.0, "0"], 0) == [0, 1, 2]
assert find_all(["a", "b", "a"], "a") == [0, 2]
assert find_all((1, 2, 1), 1) == [0, 2]
data = [3, 3]
find_all(data, 3)
assert data == [3, 3]
big = [i % 7 for i in range(100000)]
got = find_all(big, 3)
assert len(got) == 14286 and got[:3] == [3, 10, 17] and got[-1] == 99998''',
    solution=r'''def find_all(items, target):
    positions = []
    for position, item in enumerate(items):
        if item == target:
            positions.append(position)
    return positions''',
    explanation=r'''`enumerate(items)` gives each item together with its position, so there is no counter to keep by hand and no `range(len(items))`. The loop is the accumulator pattern: start with an empty list, add a position when the item matches, return the list. A string works too, because a string is a sequence you can loop over.

A mistake to avoid: `items.index(target)` only finds the **first** position, and raises `ValueError` when there is none.''',
    hints=[
        r'''You need each item and its position. Which built-in gives both?''',
        r'''Start with an empty list and add the position, not the item, when it matches.''',
        r'''`list.index` finds only the first match, so a loop is needed.''',
    ],
),
]
