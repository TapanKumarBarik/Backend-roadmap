# SDE Program, track 04, lecture 40 (Recursion 1). The problem map sets seven coding problems for this lecture's day (Day 41): six are on the site already (Implement Power Function, Sum of Digits!, Is magic?,
# Another sequence problem, Find Factorial! and Print reverse string, taught in lectures 22 to 24 and rebuilt here as ladders). One is built here from the map's one-line description: Find Fibonacci - II,
# the Nth Fibonacci number by recursion, with N up to 10^18 modulo 10^9 + 7 so that the recursion must halve N (fast doubling).
# The answer is checked against walking up from F(0) on small inputs, and for the huge inputs against Cassini's identity, which does not use the doubling formulas.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-10-recursion-1.py
LECTURE = 'sde-program/04-advanced-dsa-1/10-recursion-1/README.md'

PROBLEMS = [
P(
    slug='find-fibonacci-ii', title='Find Fibonacci - II', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Find the Nth Fibonacci number modulo 10^9 + 7 for N up to 10^18, with a recursion that returns the pair (F(n), F(n + 1)) and halves n with the doubling identities.',
    related=[
        {'slug': 'another-sequence-problem', 'why': 'Another rule that calls itself, walked up from its first terms.'},
        {'slug': 'implement-power-function', 'why': 'The same halving of an exponent, for a power.'},
        {'slug': 'find-factorial', 'why': 'Another number defined by a recursion.'},
    ],
    statement=r'''The Fibonacci numbers are `F(0) = 0`, `F(1) = 1` and `F(n) = F(n - 1) + F(n - 2)` for `n >= 2`: 0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, ...

Write `fibonacci(n)` that returns `F(n)` **modulo `10**9 + 7`**.

- `0 <= n <= 10**18`.
- The rule as it stands makes about 1.6ⁿ calls, and walking up from `F(0)` takes `n` steps, which is 10¹⁸ for the largest input. Write a recursion that **halves `n`**.
- If the pair `(a, b) = (F(k), F(k + 1))` is known, then `F(2k) = a * (2b - a)` and `F(2k + 1) = a * a + b * b`. The pair for `n` comes from the pair for `n // 2`.

**Examples**

```python
fibonacci(10)      # 55
fibonacci(90)      # 210345902    (F(90) = 2880067194370816120)
fibonacci(0)       # 0
fibonacci(10**18)  # 209783453
```''',
    starter=r'''def fibonacci(n):
    """F(n) modulo 10**9 + 7, with a recursion that halves n."""
    ...''',
    tests=r'''P = 10**9 + 7
assert fibonacci(10) == 55
assert fibonacci(90) == 210345902
assert fibonacci(0) == 0
assert fibonacci(1) == 1
assert fibonacci(2) == 1
assert fibonacci(3) == 2
assert fibonacci(500) == 550656477
assert fibonacci(10**6) == 918091266
assert fibonacci(10**18) == 209783453
assert fibonacci(92) == 7540113804746346429 % P, "F(92) is the biggest Fibonacci number below 2**63"

a, b = 0, 1
for n in range(0, 800):
    assert fibonacci(n) == a, f"F({n})"
    a, b = b, (a + b) % P

a, b = 0, 1
for n in range(100001):
    if n in (10**4, 12345, 99999, 100000):
        assert fibonacci(n) == a, f"F({n})"
    a, b = b, (a + b) % P

# Cassini's identity, F(n - 1) * F(n + 1) - F(n) ** 2 = (-1) ** n, does not use the formulas of the doubling
for n in (10**9, 10**9 + 1, 2 * 10**17 + 3, 10**18 - 1, 10**18):
    left = (fibonacci(n - 1) * fibonacci(n + 1) - fibonacci(n) ** 2) % P
    assert left == (-1) ** n % P, f"Cassini at {n}"
    assert fibonacci(n + 2) == (fibonacci(n + 1) + fibonacci(n)) % P, f"the rule at {n}"''',
    solution=r'''def fibonacci(n):
    mod = 10**9 + 7

    def pair(k):
        if k == 0:
            return 0, 1
        a, b = pair(k // 2)
        c = a * (2 * b - a) % mod
        d = (a * a + b * b) % mod
        if k % 2 == 0:
            return c, d
        return d, (c + d) % mod

    return pair(n)[0]''',
    explanation=r'''**The idea.** The rule `F(n) = F(n - 1) + F(n - 2)` written as a recursion makes about 1.6ⁿ calls. Let the recursion return the **pair** `(F(n), F(n + 1))`: the pair for `n` comes from the pair for `n - 1` with one addition, so there is one call for each `n`. That is fine for small `n`, but for `n = 10**18` it is 10¹⁸ calls and a stack as deep.

**Halve `n`.** If `(a, b) = (F(k), F(k + 1))` is known, then `F(2k) = a * (2b - a)` and `F(2k + 1) = a * a + b * b` (Wikipedia gives `F(2k) = F(k) * (F(k + 1) + F(k - 1))` and `F(2k - 1) = F(k)² + F(k - 1)²`, and `F(k - 1) = F(k + 1) - F(k)`). So the pair for `2k` is `(F(2k), F(2k + 1))`, and the pair for `2k + 1` is one more addition. The pair for `n` comes from the pair for `n // 2`: about `log2(n)` calls, 61 for `10**18`, with the same halving as the power function.

**The remainders.** Everything is taken modulo `10**9 + 7`. In Python `2 * b - a` may be negative, and `%` of the product brings it back to `0 .. mod - 1`; in a language where `%` can be negative, move it up first.

**Checking it.** The tests compare with walking up from `F(0)` for every `n` below 800 and for four larger values up to 100,000, and for the huge values they check **Cassini's identity**, `F(n - 1) * F(n + 1) - F(n)**2 = (-1)**n`, and the rule `F(n + 2) = F(n + 1) + F(n)`, neither of which uses the doubling formulas.

**Complexity.** O(log n) calls and arithmetic operations, O(log n) stack. Mistakes to avoid: returning only `F(n)` (the doubling needs the pair), forgetting the remainder, and using the rule as it stands.''',
    hints=[
        r'''Write F(0) to F(10) by hand. How many calls does the rule F(n) = F(n - 1) + F(n - 2) make for n = 25? And how many steps would walking up take for n = 10**18?''',
        r'''Let the recursion return the pair (F(n), F(n + 1)). If you know the pair for k, can you write F(2k) and F(2k + 1) with a and b = F(k + 1)? Wikipedia has F(2k) = F(k) * (F(k + 1) + F(k - 1)).''',
        r'''With (a, b) = (F(k), F(k + 1)): F(2k) = a * (2b - a) and F(2k + 1) = a*a + b*b. For n = 2k return (F(2k), F(2k + 1)); for n = 2k + 1 return (F(2k + 1), F(2k) + F(2k + 1)). Take every result modulo 10**9 + 7 and recurse on n // 2.''',
    ],
),
]
