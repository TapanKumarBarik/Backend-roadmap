# Day 76. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='fibonacci-number',
        title='Fibonacci Number',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/01-dynamic-programming-1/README.md',
        difficulty='beginner',
        description='Compute the Nth Fibonacci number with DP or memoisation.',
        statement=r'''Write `fib(n)`. Return the exact Fibonacci number at index n. Index zero is 0 and index one is 1. Each later value is the sum of its two predecessors. 0 ≤ n ≤ 1000.

**Examples**

```python
fib(6)  # 8
fib(0)  # 0
```''',
        starter=r'''def fib(n):
    ...''',
        tests=r'''assert fib(6) == 8
assert fib(0) == 0
assert fib(1) == 1
assert fib(2) == 1
assert fib(10) == 55
assert fib(50) == 12586269025
assert fib(100) == 354224848179261915075''',
        solution=r'''def fib(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a+b
    return a''',
        hints=['What must two consecutive values remember?', 'Start at indices zero and one.', 'Update both using the old pair.'],
        explanation='Before iteration i the pair holds F(i) and F(i+1). Replacing it by the second value and the sum advances the invariant once. O(n) additions and two live integers. Exact values grow in bit length.',
    ),
    P(
        slug='stairs',
        title='Stairs',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/01-dynamic-programming-1/README.md',
        difficulty='beginner',
        description='Count the ways to climb A stairs taking 1 or 2 steps at a time.',
        statement=r'''Write `stairs(n)`. Count ordered ways to reach stair n from ground level with steps of length 1 or 2. Staying at ground counts as one way. Return the exact integer for 0 ≤ n ≤ 500.

**Examples**

```python
stairs(4)  # 5
stairs(0)  # 1
```''',
        starter=r'''def stairs(n):
    ...''',
        tests=r'''assert stairs(4) == 5
assert stairs(0) == 1
assert stairs(1) == 1
assert stairs(2) == 2
assert stairs(3) == 3
assert stairs(7) == 21
assert stairs(45) == 1836311903
assert stairs(80) == 37889062373143906''',
        solution=r'''def stairs(n):
    a, b = 1, 1
    for _ in range(n):
        a, b = b, a+b
    return a''',
        hints=['Split paths by their final jump.', 'A last jump of two comes from n−2.', 'There is one empty climb.'],
        explanation='Every positive climb ends in exactly one of the two jump lengths. Stripping that last jump leaves a smaller climb. Both S(0) and S(1) are one. Use O(n) additions and two live counts.',
    ),
    P(
        slug='dice-throw',
        title='Dice throw',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/01-dynamic-programming-1/README.md',
        difficulty='intermediate',
        description='Count the ways to get sum A by throwing a six-sided die any number of times, modulo 1e9+7.',
        statement=r'''Write `dice_ways(target)`. Roll a standard six-sided die any number of times. Count ordered sequences with sum exactly target, modulo 1,000,000,007. The empty sequence scores zero. 0 ≤ target ≤ 100000.

**Examples**

```python
dice_ways(3)  # 4
dice_ways(6)  # 32
```''',
        starter=r'''def dice_ways(target):
    ...''',
        tests=r'''assert dice_ways(3) == 4
assert dice_ways(6) == 32
assert dice_ways(7) == 63
assert dice_ways(0) == 1
assert dice_ways(1) == 1
assert dice_ways(2) == 2
assert dice_ways(12) == 1936
assert dice_ways(45) == 125156805''',
        solution=r'''def dice_ways(target):
    ways = [1] + [0]*target
    for s in range(1, target+1):
        ways[s] = sum(ways[s-f] for f in range(1, min(s, 6)+1)) % 1_000_000_007
    return ways[target]''',
        hints=['Fix the last face.', 'Sum only reachable predecessor totals.', 'Keep the empty sequence at sum zero.'],
        explanation='Remove the final face f to get a sequence worth s−f. The six cases are disjoint. The base count of one makes a single roll possible. O(6n) time and O(n) space.',
    ),
    P(
        slug='let-s-party',
        title="Let's Party",
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/01-dynamic-programming-1/README.md',
        difficulty='intermediate',
        description='Each of A people can attend alone or pair with one other; count the arrangements (DP).',
        statement=r'''Write `parties(n)`. Split n distinct people into singles and unordered pairs. The order of groups does not matter. Return the number of arrangements modulo 10003. The empty group has one arrangement. 0 ≤ n ≤ 100000.

**Examples**

```python
parties(3)  # 4
parties(4)  # 10
```''',
        starter=r'''def parties(n):
    ...''',
        tests=r'''assert parties(3) == 4
assert parties(4) == 10
assert parties(0) == 1
assert parties(1) == 1
assert parties(2) == 2
assert parties(6) == 76
assert parties(12) == 110
assert parties(20) == 8637''',
        solution=r'''def parties(n):
    a, b = 1, 1
    for i in range(2, n+1):
        a, b = b, (b + (i-1)*a) % 10003
    return b''',
        hints=['Focus on the last guest.', 'Count choices of partner separately.', 'The last guest has i−1 possible partners among i guests.'],
        explanation='Guest i can arrive alone with any grouping of i−1 others, or with one of i−1 partners and a grouping of the remaining i−2. No pair is ordered. O(n) time and O(1) space.',
    ),
    P(
        slug='minimum-number-of-squares',
        title='Minimum Number of Squares',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/01-dynamic-programming-1/README.md',
        difficulty='intermediate',
        description='Find the minimum count of perfect squares that sum to A.',
        statement=r'''Write `fewest_squares(n)`. Return the smallest number of positive perfect squares summing to n. Repetitions are allowed. Return 0 for zero. 0 ≤ n ≤ 10000.

**Examples**

```python
fewest_squares(12)  # 3
fewest_squares(13)  # 2
```''',
        starter=r'''def fewest_squares(n):
    ...''',
        tests=r'''assert fewest_squares(12) == 3
assert fewest_squares(13) == 2
assert fewest_squares(0) == 0
assert fewest_squares(1) == 1
assert fewest_squares(2) == 2
assert fewest_squares(3) == 3
assert fewest_squares(7) == 4
assert fewest_squares(16) == 1
assert fewest_squares(43) == 3''',
        solution=r'''def fewest_squares(n):
    from math import isqrt
    dp = [0]
    for s in range(1, n+1):
        dp.append(1 + min(dp[s-k*k] for k in range(1, isqrt(s)+1)))
    return dp[n]''',
        hints=['Choose the final square.', 'A remainder of zero needs no terms.', 'Try every square no larger than the current total.'],
        explanation='Each candidate removes one square and leaves an optimally solved remainder. Ones always give a feasible upper bound. O(n√n) time, O(n) space.',
    ),
    P(
        slug='max-sum-without-adjacent-elements',
        title='Max Sum Without Adjacent Elements',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/01-dynamic-programming-1/README.md',
        difficulty='intermediate',
        description='Maximize a two-row selection with no horizontal, vertical or diagonal neighbors.',
        statement=r'''Write `best_columns(grid)`. Choose cells in a two-row grid. No two selected cells may touch horizontally, vertically or diagonally. Maximize the sum. Choosing no cells is allowed. Two equal-length rows of up to 100000 integers, each in [-10^6,10^6].

**Examples**

```python
best_columns([[1,2,3],[2,3,4]])  # 6
best_columns([[8,1],[1,9]])  # 9
```''',
        starter=r'''def best_columns(grid):
    ...''',
        tests=r'''assert best_columns([[1,2,3],[2,3,4]]) == 6
assert best_columns([[8,1],[1,9]]) == 9
assert best_columns([[],[]]) == 0
assert best_columns([[-3],[-4]]) == 0
assert best_columns([[1],[12]]) == 12
assert best_columns([[8,9,8],[0,0,0]]) == 16
assert best_columns([[4,1,1,9],[1,9,1,0]]) == 18''',
        solution=r'''def best_columns(grid):
    prev2 = prev = 0
    for x, y in zip(*grid):
        prev2, prev = prev, max(prev, prev2 + max(x, y))
    return prev''',
        hints=['Can two chosen cells share a column?', 'Only the larger cell of each column can help.', 'Choose a column or skip it.'],
        explanation='A chosen cell blocks its entire column and both neighboring columns. Either skip the column or take its better value plus the optimum two columns back. O(n) time and O(1) space.',
    ),
    P(
        slug='ways-to-decode',
        title='Ways to Decode',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/01-dynamic-programming-1/README.md',
        difficulty='intermediate',
        description="Count the ways to decode a digit string where 'A' = 1 ... 'Z' = 26.",
        statement=r'''Write `decodings(text)`. Count ways to split a digit string into codes 1 through 26, with no leading zero in any code. Return the count modulo 1,000,000,007. Length 1 to 100000.

**Examples**

```python
decodings('226')  # 3
decodings('10')  # 1
```''',
        starter=r'''def decodings(text):
    ...''',
        tests=r'''assert decodings('226') == 3
assert decodings('10') == 1
assert decodings('0') == 0
assert decodings('06') == 0
assert decodings('100') == 0
assert decodings('101') == 1
assert decodings('27') == 1
assert decodings('26') == 2
assert decodings('11106') == 2
assert decodings('1'*55) == 851432142''',
        solution=r'''def decodings(text):
    older, prev = 0, 1
    for i, ch in enumerate(text):
        current = prev if ch != '0' else 0
        if i and '10' <= text[i-1:i+1] <= '26':
            current += older
        older, prev = prev, current % 1_000_000_007
    return prev''',
        hints=['A zero cannot stand alone.', 'A pair is legal only from 10 to 26.', 'Sum counts from one and two characters back.'],
        explanation='A final nonzero digit extends every valid shorter prefix. A legal final pair extends the prefix two places back. Those groups cannot overlap. The empty prefix contributes one. O(n) time and O(1) space.',
    ),
    P(
        slug='ways-to-have-fun',
        title='Ways to have fun',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/01-dynamic-programming-1/README.md',
        difficulty='intermediate',
        description='Count evening plans with rest, games and films under repeat restrictions.',
        statement=r'''Write `fun_plans(n)`. BackendRoadmap original variant. Plan n evenings. Each evening choose a game, a film or a rest. Games cannot occur on consecutive evenings and neither can films. Rest may repeat. Count schedules modulo 1,000,000,007. The empty plan counts once. 0 ≤ n ≤ 100000.

**Examples**

```python
fun_plans(2)  # 7
fun_plans(3)  # 17
```''',
        starter=r'''def fun_plans(n):
    ...''',
        tests=r'''assert fun_plans(2) == 7
assert fun_plans(3) == 17
assert fun_plans(0) == 1
assert fun_plans(1) == 3
assert fun_plans(4) == 41
assert fun_plans(10) == 8119
assert fun_plans(40) == 114655050''',
        solution=r'''def fun_plans(n):
    game, film, rest = 0, 0, 1
    mod = 1_000_000_007
    for _ in range(n):
        game, film, rest = (film+rest) % mod, (game+rest) % mod, (game+film+rest) % mod
    return (game+film+rest) % mod''',
        hints=['Does the next choice depend on the entire history?', 'Track the final activity.', 'Rest can follow any previous ending.'],
        explanation='A plan ending in a game extends one ending in film or rest. Film follows game or rest. Rest follows all three endings. Seed the empty plan as a rest so all first choices work. O(n) time and O(1) space.',
    ),
]
