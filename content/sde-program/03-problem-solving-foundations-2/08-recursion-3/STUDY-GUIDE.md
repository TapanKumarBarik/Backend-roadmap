# Recursion 3
*Tower of Hanoi, the cost of a recursion written as a rule, and how to solve it*

> [!oneline] The cost of a recursion is a recurrence relation: T(n) in terms of T of smaller inputs, read off the code as the number of calls, their size and the work outside them. Solve it by unrolling it or by adding up the levels of the tree of calls. Tower of Hanoi is T(n) = 2T(n − 1) + 1, which is 2ⁿ − 1, and a sequence given by a recurrence is computed with a loop.

## The Tower of Hanoi

Three pegs, A, B and C, and n disks of different sizes on A, the biggest at the bottom. Move all of them to C, one disk at a time, the top disk of a peg, and never put a disk on a smaller one.

The biggest disk can only move while every other disk sits on the spare peg: not on the start peg, where they would be on top of it, and not on the target peg, where it would land on them. That gives the whole solution:

```pseudo
function hanoi(n, start, target, spare)
    if n is 0 then return                           // base case: nothing to move
    hanoi(n - 1, start, spare, target)              // the smaller disks out of the way
    move disk n from start to target                // the biggest disk, on its own
    hanoi(n - 1, spare, target, start)              // the smaller disks back on top
```

The two inner calls are the same puzzle with one disk fewer, and only the roles of the pegs change: the spare of the outer puzzle is the target of the first inner one, and the start of the second.

```mermaid
flowchart TD
  A["3 disks|A to C"]:::blue --> B["2 disks|A to B"]:::orange
  A --> M["move 4: disk 3|A to C"]:::pink
  A --> C["2 disks|B to C"]:::orange
  B --> B1["move 1: disk 1|A to C"]:::green
  B --> B2["move 2: disk 2|A to B"]:::green
  B --> B3["move 3: disk 1|C to B"]:::green
  C --> C1["move 5: disk 1|B to A"]:::green
  C --> C2["move 6: disk 2|B to C"]:::green
  C --> C3["move 7: disk 1|A to C"]:::green
```
Figure: Three disks take 7 moves. The middle move, number 4, is the biggest disk, and the moves on either side of it are two copies of the two-disk puzzle.

> [!worked] Three disks, move by move
> Call hanoi(3, A, C, B). It first calls hanoi(2, A, B, C): that moves disk 1 to C, disk 2 to B and disk 1 to B, which is moves 1 to 3. Then disk 3 goes from A to C: move 4. Then hanoi(2, B, C, A) moves disk 1 to A, disk 2 to C and disk 1 to C: moves 5 to 7. The disks moved, in order, are **1, 2, 1, 3, 1, 2, 1**: 7 moves.

## How many moves

Let T(n) be the number of moves for n disks. The solution makes T(n − 1) moves, one move, and T(n − 1) moves again:

> T(n) = 2T(n − 1) + 1, with T(0) = 0.

The values are 0, 1, 3, 7, 15, 31: each one less than a power of 2, so **T(n) = 2ⁿ − 1**. Counting what the recursion does gives a table:

| Disks | Moves | Calls | Calls waiting at once |
|---|---|---|---|
| 1 | 1 | 3 | 2 |
| 3 | 7 | 15 | 4 |
| 5 | 31 | 63 | 6 |
| 10 | 1,023 | 2,047 | 11 |

The moves are 2ⁿ − 1, the calls are 2ⁿ⁺¹ − 1 and the depth is only n + 1. So the time is exponential and the memory is tiny: a Hanoi recursion never overflows the stack, it runs out of time. For 64 disks the number is 18,446,744,073,709,551,615 moves, which at one move a second is about 584.5 billion years.

**No solution is shorter.** At the first moment the biggest disk moves, the other n − 1 disks must all be on the spare peg, and getting them there from the start took at least T(n − 1) moves. After the move they must be moved again, onto the target peg, which takes at least T(n − 1) moves. So T(n) is at least 2T(n − 1) + 1, and the recursion meets that bound exactly. The shortest solution is also the only one of its length.

## Which disk moves when

The disks moved for 3 disks were 1, 2, 1, 3, 1, 2, 1; for 4 disks they are 1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1, like the marks on a ruler. Move number k moves the disk 1 + (the number of zeros at the end of k in binary).

```pseudo
function disk_at(k)
    return the bit length of (k and negative k)      // keeps only the lowest 1 bit of k
```

> [!worked] Move number 12
> 12 is 1100 in binary: two zeros at the end, so disk 2 + 1 = **3**. Move 24 is 11000, three zeros: disk **4**. Move 32 is 100000, five zeros: disk **6**, the biggest disk of a 6-disk tower, in the middle of its 63 moves.

The rule is the Gray code in disguise: in the reflected Gray code the bit that changes at step k is the lowest 1 bit of k, and that bit is the disk that moves. And since the pattern is known, a loop can solve the puzzle with no recursion: on odd-numbered moves the smallest disk goes one peg along a fixed cycle (A, C, B for an odd number of disks, A, B, C for an even number), and on even-numbered moves the only legal move that does not touch it is made. The loop makes the same moves as the recursion, which is how to check it.

## Recurrence relations

A **recurrence relation** is an equation that gives a value in terms of earlier values. Used for the cost of a recursion, T(n) is the number of steps for an input of size n. To write it, ask three questions of the code:

1. How many calls does it make?
2. On what size?
3. How many steps does it spend outside the calls?

Then T(n) = (calls) × T(size) + (steps outside the calls), with a base case such as T(1) = 1.

| Rule | What the code does | T(16) |
|---|---|---|
| T(n − 1) + 1 | one call on n − 1, constant work | 16 |
| T(n − 1) + n | one call on n − 1, a pass or a copy of n items | 136 |
| T(n / 2) + 1 | one call on half, constant work | 5 |
| T(n / 2) + n | one call on half, a pass over n items | 31 |
| 2T(n / 2) + 1 | two calls on halves, constant work | 31 |
| 2T(n / 2) + n | two calls on halves, a pass to join them | 80 |
| 2T(n − 1) + 1 | two calls on n − 1, constant work (Hanoi) | 65,535 |
| T(n − 1) + T(n − 2) + 1 | two calls on n − 1 and n − 2 (naive Fibonacci) | 3,193 |

Whether the input shrinks by a step or by a factor decides the growth: two calls on n − 1 give 2ⁿ, two calls on n / 2 give about n.

## Solving a recurrence

To **solve** a recurrence is to find a closed form: a formula in n with no recursion.

**Unrolling.** Put the rule into itself, again and again, until the base case shows. For Hanoi:

> T(n) = 2T(n − 1) + 1 = 4T(n − 2) + 3 = 8T(n − 3) + 7 = … = 2ᵏ T(n − k) + (2ᵏ − 1)

At k = n this is 2ⁿ T(0) + 2ⁿ − 1 = 2ⁿ − 1.

**Guess and check.** Guess from the first values, then prove by induction. T(0) = 0 = 2⁰ − 1. If T(n − 1) = 2ⁿ⁻¹ − 1, then T(n) = 2(2ⁿ⁻¹ − 1) + 1 = 2ⁿ − 1.

> [!worked] Unrolling the merge shape for n = 16
> T(n) = 2T(n / 2) + n. After 1 substitution there are 2 copies of T(8) and 16 steps outside them; after 2, there are 4 copies of T(4) and 32 steps; after 3, 8 copies of T(2) and 48 steps; after 4, 16 copies of T(1) and 64 steps. With T(1) = 1, T(16) = 16 + 64 = **80**.

## Recursion trees: add the levels

Draw the tree of calls and write on each box the work that call does outside its own calls. The total is the sum of the boxes, and it is easier to add a level at a time: a level costs (the calls on it) × (the work in each call).

```mermaid
flowchart TD
  r["size 8|work 8"]:::blue --> a["size 4|work 4"]:::orange
  r --> b["size 4|work 4"]:::orange
  a --> a1["size 2|work 2"]:::green
  a --> a2["size 2|work 2"]:::green
  b --> b1["size 2|work 2"]:::green
  b --> b2["size 2|work 2"]:::green
```
Figure: The top of the tree of T(n) = 2T(n / 2) + n for n = 8. The levels cost 8, then 2 × 4, then 4 × 2, then 8 × 1 for the eight leaves below: 8 on every level.

For n = 16 the three kinds of tree look like this:

| Rule | Level costs going down | Who pays | Total |
|---|---|---|---|
| T(n / 2) + n | 16, 8, 4, 2, 1 (shrink) | the top | 31, about 2n |
| 2T(n / 2) + n | 16, 16, 16, 16, 16 (level) | every level | 80, n log₂ n + n |
| 2T(n / 2) + 1 | 1, 2, 4, 8, 16 (grow) | the bottom | 31, about 2n |

Hanoi is the third kind, extremely: its levels cost 1, 2, 4, …, 2ⁿ⁻¹, and the bottom level is about half of the total. These are the three cases of the master theorem for T(n) = aT(n / b) + f(n): the tree is leaf-heavy, comparable, or root-heavy. The theorem does not cover every recurrence; adding the levels does, when you can add them.

## A sequence defined by a recurrence

The same kind of equation can define a list of numbers: f(0) = 0, f(1) = 1, f(2) = 1 and f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n for n ≥ 3. So f(3) = 5, f(4) = 11, f(5) = 22, f(6) = 44. Written as a recursion it makes three calls per call, and its own cost grows by a factor of about 1.84 per step of n: 2,700,421 calls for n = 25. Walk up with a loop instead:

```pseudo
function f(n, m)                                    // the answer modulo m
    if n is 0, 1 or 2 then return 0, 1 or 1 modulo m
    a = 0, b = 1, c = 1                             // f(0), f(1), f(2)
    for i from 3 to n
        a, b, c = b, c, (a + b + c + i) mod m       // keep only the last three terms
    return c
```

It takes n steps and three numbers of memory, and the remainder keeps every number below m, so n can be a million. For an n of 10¹⁸ the step is written as a matrix and raised to a power by halving the exponent.

## A recipe

1. Say what the function takes and returns; write the base case.
2. Choose how the input shrinks, and write the recursive case on trust.
3. **Write the recurrence:** the calls, their size, the work outside them.
4. Solve it by unrolling, or draw the tree and add the levels; say which kind of tree it is.
5. Check the formula against a counter on a small input.

> [!model] Moving a stack of books from one shelf to another, one book at a time, with a big book never on a small one. To free the bottom book you must first move everything above it to the spare shelf, which is the same job with one book fewer, and afterwards you must move that stack again. Each extra book doubles the work.

> [!say] "Tower of Hanoi is move n − 1 out of the way, move one, move n − 1 back, so T(n) = 2T(n − 1) + 1, which is 2ⁿ − 1, and it is the minimum. To get the cost of any recursion I write its recurrence from the code, then unroll it or add the levels of its tree and see whether the top, every level or the bottom pays. A sequence defined by a rule I compute with a loop."

## Key terms

- **Tower of Hanoi:** n disks, three pegs, one disk at a time, never a disk on a smaller one; the shortest solution has 2ⁿ − 1 moves.
- **Recurrence relation:** an equation giving a value or a cost in terms of values for smaller inputs.
- **Closed form:** a formula in n with no recursion in it.
- **Unrolling:** putting a recurrence into itself until the base case shows.
- **Induction:** proving a formula for the first n, then that it holding for n − 1 makes it hold for n.
- **Recursion tree:** the tree of calls with the work of each call written on it.
- **Level cost:** the number of calls on a level times the work in each.
- **Root-heavy, leaf-heavy:** level costs that shrink (the top pays) or grow (the bottom pays) going down.
- **Master theorem:** the solutions of T(n) = aT(n / b) + f(n) for the three kinds of tree.
- **Lowest set bit:** the lowest 1 in a number's binary form; k and −k keeps only it.

## Interview questions

### Solve the Tower of Hanoi and say how many moves it takes. {basic}

To move n disks from A to C using B: move n − 1 disks from A to B, move disk n from A to C, move n − 1 disks from B to C. The base case is zero disks. The moves satisfy T(n) = 2T(n − 1) + 1, which is 2ⁿ − 1, and that is the minimum: the biggest disk moves only when the other n − 1 are on the spare peg, which takes T(n − 1) moves before and T(n − 1) after. The depth is n + 1, so the memory is small and the time is exponential.

### What is a recurrence relation, and how do you solve one? {basic}

It is an equation for the cost of a recursion in terms of its cost on smaller inputs, such as T(n) = 2T(n / 2) + n. Read it from the code: the number of calls, their size, and the work outside them. Solve it by unrolling it until the base case, by drawing the tree and adding the levels, or by guessing and proving by induction. The master theorem gives the answer directly for T(n) = aT(n / b) + f(n).

### What is the time of merge sort, and why? {tricky}

T(n) = 2T(n / 2) + n: two calls on halves and a merge that touches n items. The tree has log₂ n + 1 levels and every level costs n, so the total is n log₂ n + n, which is O(n log n). The stack is only log n deep; the merge needs extra memory.

### Why is the naive recursive Fibonacci slow, and what do you do? {tricky}

T(n) = T(n − 1) + T(n − 2) + 1 makes about two calls per call and the same subproblems appear again and again, so the number of calls grows exponentially: 3,193 for n = 16. Write the answers down so each is computed once, or walk up from the base with a loop that keeps the last two terms: n steps and constant memory.

### A sequence is defined by f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n and you need f(10⁶) modulo a prime. How? {scenario}

I would not recurse: the rule makes about 1.84ⁿ calls. I would keep the last three terms in three variables and loop from 3 up to n, taking the remainder at each step, which is n steps and constant memory. If n were 10¹⁸, I would write the step as a matrix and raise it to a power by halving the exponent.

> [!cheat]
> - Hanoi: move n − 1 out of the way, move one, move n − 1 back; 2ⁿ − 1 moves, 2ⁿ⁺¹ − 1 calls, depth n + 1; no solution is shorter. Move k moves disk 1 + (zeros at the end of k).
> - Read T(n) from the code: calls × T(size) + work outside the calls.
> - Unroll: put the rule into itself until the base case shows. Hanoi: 2ᵏ T(n − k) + 2ᵏ − 1.
> - Tree: level cost = calls × work; shrink: the top pays (T(n / 2) + n, 31); level: every level pays (2T(n / 2) + n, 80); grow: the bottom pays (2T(n / 2) + 1, 31).
> - T(n − 1) + n is n(n + 1) / 2; T(n / 2) + 1 is log₂ n + 1; 2T(n − 1) + 1 is 2ⁿ − 1; T(n − 1) + T(n − 2) + 1 is 3,193 at n = 16.
> - A sequence given by a rule: a loop over the last few terms, with a remainder if the numbers are huge.

**Further reading:** Wikipedia, "Tower of Hanoi", "Recurrence relation", "Master theorem (analysis of algorithms)" and "Gray code"
