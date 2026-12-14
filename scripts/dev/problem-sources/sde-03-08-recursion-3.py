# SDE Program, track 03, lecture 24 (Recursion 3). The problem map sets two coding problems for this lecture's day (Day 25): a sequence given by a recurrence, and the Tower of
# Hanoi. Both are our own versions. The sequence is checked against an exact integer calculation for the first 300 terms and against values worked out with a matrix power
# (a different algorithm) for the large ones; the Hanoi tests check that the moves are legal, that the tower ends on peg 3 in 2^n - 1 moves, and that the disks follow the lowest-bit rule, which fixes the
# list, since the shortest solution is the only one of its length.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-08-recursion-3.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/08-recursion-3/README.md'

PROBLEMS = [
P(
    slug='another-sequence-problem', title='Another sequence problem', topic='graphs-and-backtracking', difficulty='beginner', module=LECTURE,
    description='Find the nth term of a sequence defined by a recurrence on its last three terms, modulo 1,000,000,007, for an n of up to a million.',
    related=[
        {'slug': 'find-fibonacci-i', 'why': 'The same kind of rule with two terms instead of three.'},
        {'slug': 'a-b-and-modulo', 'why': 'Remainders: why taking them at every step keeps the numbers small.'},
        {'slug': 'implement-power-function', 'why': 'Another number far too large to write down, answered modulo d.'},
    ],
    statement=r'''A sequence starts with `f(0) = 0`, `f(1) = 1` and `f(2) = 1`, and for every `n >= 3` each term is the sum of the three terms before it, plus `n`:

```
f(n) = f(n - 1) + f(n - 2) + f(n - 3) + n
```

Write `nth_term(n)` that returns `f(n)` **modulo 1,000,000,007**.

- `0 <= n <= 10**6`.
- The terms grow by a factor of about 1.84 at every step, so `f(10**6)` has hundreds of thousands of digits: take the remainder as you go.
- Written straight from the rule, the recursion makes about `1.84 ** n` calls (2,700,421 for `n = 25`), and for a million it cannot finish and would be a million calls deep. Walk up from the first terms instead.

**Examples**

```python
nth_term(3)    # 5: 1 + 1 + 0 + 3
nth_term(4)    # 11: 5 + 1 + 1 + 4
nth_term(5)    # 22: 11 + 5 + 1 + 5
nth_term(10)   # 547
nth_term(0)    # 0
```

Each term needs only the last three, so you need to keep only three numbers.''',
    starter=r'''MOD = 1_000_000_007


def nth_term(n):
    """Return f(n) modulo 1,000,000,007."""
    ...''',
    tests=r'''P = 1_000_000_007
assert nth_term(0) == 0
assert nth_term(1) == 1
assert nth_term(2) == 1
assert nth_term(3) == 5
assert nth_term(4) == 11
assert nth_term(5) == 22
assert nth_term(6) == 44
assert nth_term(10) == 547
assert nth_term(25) == 5162451
exact = [0, 1, 1]
for i in range(3, 301):
    exact.append(exact[-1] + exact[-2] + exact[-3] + i)
for n in range(301):
    assert nth_term(n) == exact[n] % P, f"nth_term({n})"
assert exact[300] > P, "the exact values do pass the modulus"
assert nth_term(100000) == 72969348
assert nth_term(987654) == 583052475
assert nth_term(999999) == 24816467
assert nth_term(10 ** 6) == 588894068
assert isinstance(nth_term(7), int)''',
    hints=[
        r'''Work out `f(3)`, `f(4)` and `f(5)` by hand from the rule. Which earlier terms does each one need, and which can you forget once it is worked out?''',
        r'''Keep the last three terms in three variables `a`, `b`, `c` (they start as `f(0)`, `f(1)`, `f(2)`). For each `i` from 3 to `n`, the new term is `a + b + c + i`; then the three variables move along by one.''',
        r'''Take `% MOD` when you make each new term, not at the end. `n <= 2` is answered from the first three values, and the loop must reach `n` itself.''',
    ],
    solution=r'''MOD = 1_000_000_007


def nth_term(n):
    if n <= 2:
        return [0, 1, 1][n]
    a, b, c = 0, 1, 1
    for i in range(3, n + 1):
        a, b, c = b, c, (a + b + c + i) % MOD
    return c''',
    explanation=r'''**The idea.** The rule needs only the last three terms, so keep three numbers and walk up from `f(2)` to `f(n)`. That is `n` steps and a constant amount of memory.

**Why not the recursion.** Written straight from the rule, `f(n)` makes three calls, and its own cost obeys `T(n) = T(n - 1) + T(n - 2) + T(n - 3) + 1`, which grows by a factor of about 1.84 per step: 2,700,421 calls for n = 25, and for n = 10**6 more calls than there are atoms to count them, and a stack a million frames deep. Writing the answers down (memoisation) would make it n calls, but a loop is simpler when the rule only looks back a fixed number of terms.

**The remainder.** `(a + b + c + i) % MOD` is taken at every step, so no number is ever above about 4 * 10**9. The remainder of a sum is the remainder of the sum of the remainders, so taking it early gives the same answer as taking it at the end. The tests check the first 300 terms against exact integers, and the large ones against values worked out with a matrix power, which is a different algorithm.

**Complexity.** O(n) time and O(1) memory. For an n of 10**18 the step can be written as a 5 by 5 matrix and raised to a power by halving the exponent, as in the last lecture.

**Mistakes to avoid.** Starting the loop at 2, or stopping at `n - 1`. Adding `1` or `n` where the rule says the current index `i`. Taking the remainder only at the end, which builds huge numbers. Returning `b` instead of `c`. Moving the three variables in the wrong order.''',
),
P(
    slug='tower-of-hanoi', title='Tower of Hanoi', topic='graphs-and-backtracking', difficulty='intermediate', module=LECTURE,
    description='Return the moves that carry n disks from peg 1 to peg 3 using peg 2, one disk at a time and never a disk on a smaller one: the shortest solution, 2**n - 1 moves.',
    related=[
        {'slug': 'gray-code', 'why': 'The disk that moves at step k is the bit that changes in the Gray code at step k.'},
        {'slug': 'kth-symbol', 'why': 'Another recursion whose answer has a short rule behind it.'},
        {'slug': 'implement-power-function', 'why': 'Another recursion where counting the calls matters.'},
    ],
    statement=r'''There are three pegs, numbered 1, 2 and 3, and `n` disks of different sizes, numbered 1 (the smallest) to `n` (the biggest). At the start all the disks are on peg 1 with the biggest at the bottom.

A move takes the **top** disk of one peg and puts it on another peg. A disk may never be put on a smaller disk.

Write `hanoi(n)` that returns the **shortest** list of moves that carries all the disks from peg 1 to peg 3, using peg 2 as the spare. A move is a tuple `(disk, from_peg, to_peg)`.

- `1 <= n <= 12`.
- The shortest solution is the only one of its length, so the list is fully decided: there is nothing to choose.
- Write it as a **recursion**: to move `k` disks, move `k - 1` of them out of the way, move the biggest, and move the `k - 1` back on top.

**Examples**

```python
hanoi(1)  # [(1, 1, 3)]
hanoi(2)  # [(1, 1, 2), (2, 1, 3), (1, 2, 3)]
len(hanoi(10))  # 1023
```

For 3 disks the disks that move, in order, are 1, 2, 1, 3, 1, 2, 1: seven moves, and the biggest disk moves once, in the middle.''',
    starter=r'''def hanoi(n):
    """Return the moves (disk, from_peg, to_peg) from peg 1 to peg 3."""
    ...''',
    tests=r'''assert [tuple(m) for m in hanoi(1)] == [(1, 1, 3)]
assert [tuple(m) for m in hanoi(2)] == [(1, 1, 2), (2, 1, 3), (1, 2, 3)]
assert [tuple(m) for m in hanoi(3)] == [
    (1, 1, 3), (2, 1, 2), (1, 3, 2), (3, 1, 3), (1, 2, 1), (2, 2, 3), (1, 1, 3)
]


def reference(k, source, target, spare, out):
    if k == 0:
        return
    reference(k - 1, source, spare, target, out)
    out.append((k, source, target))
    reference(k - 1, spare, target, source, out)


for n in range(1, 13):
    moves = [tuple(m) for m in hanoi(n)]
    assert len(moves) == 2 ** n - 1, f"{n} disks need 2**{n} - 1 moves"
    pegs = {1: list(range(n, 0, -1)), 2: [], 3: []}
    for k, (disk, source, target) in enumerate(moves, 1):
        assert source in pegs and target in pegs and source != target, f"move {k}"
        assert pegs[source] and pegs[source][-1] == disk, f"move {k}: disk {disk} is not on top of peg {source}"
        assert not pegs[target] or pegs[target][-1] > disk, f"move {k}: a disk is put on a smaller one"
        pegs[target].append(pegs[source].pop())
        assert disk == (k & -k).bit_length(), f"move {k} moves disk {(k & -k).bit_length()}"
    assert pegs == {1: [], 2: [], 3: list(range(n, 0, -1))}, f"{n} disks do not end on peg 3"
    expected = []
    reference(n, 1, 3, 2, expected)
    assert moves == expected, f"{n} disks"
assert isinstance(hanoi(2), list)''',
    hints=[
        r'''Solve 1 disk, then 2, then 3 on paper. To free the biggest disk, where must all the other disks be, and what does it take to get them there?''',
        r'''Write a helper `move(k, source, target, spare)` for `k` disks. The base case is `k == 0`: nothing to do. Otherwise: move `k - 1` disks from the source to the spare, record the move of disk `k` from the source to the target, then move the `k - 1` disks from the spare to the target.''',
        r'''The two inner calls have different pegs: the first is `(k - 1, source, spare, target)` and the second is `(k - 1, spare, target, source)`. Record the biggest disk's move **between** the two calls, and collect the moves in one list.''',
    ],
    solution=r'''def hanoi(n):
    moves = []

    def move(k, source, target, spare):
        if k == 0:
            return
        move(k - 1, source, spare, target)
        moves.append((k, source, target))
        move(k - 1, spare, target, source)

    move(n, 1, 3, 2)
    return moves''',
    explanation=r'''**The idea.** The biggest disk can only move while all the other disks are on the spare peg. So the solution for `k` disks is: move `k - 1` disks to the spare peg, move the biggest disk, move the `k - 1` disks on top of it. The two inner jobs are the same puzzle for fewer disks, with the roles of the pegs changed.

**The count.** `T(k) = 2 * T(k - 1) + 1` with `T(0) = 0`, which is `2**k - 1`. It cannot be shorter: when the biggest disk moves, the others must be on the spare peg, which took at least `T(k - 1)` moves, and they must then be moved again. The recursion is only `n + 1` calls deep, so the memory is tiny and the time is exponential.

**A check on the answer.** Move number `k` moves the disk `1 + (the zeros at the end of k in binary)`, which is `(k & -k).bit_length()`. The tests simulate the pegs, check every move is legal, the tower ends on peg 3 and the disks follow that rule, which is why the list is exactly the one the recursion makes.

**Complexity.** O(2**n) time and output, O(n) memory for the frames.

**Mistakes to avoid.** Recording the biggest disk's move before the first inner call or after the second. Swapping the spare and the target in an inner call. A base case of one disk that forgets to record its move. Moving `k - 1` as the disk number.''',
),
]
