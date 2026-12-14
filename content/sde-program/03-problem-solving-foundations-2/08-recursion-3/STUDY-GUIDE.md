# Recursion 3
*Tower of Hanoi, the cost of a recursion written as a rule, and how to solve it*

> [!oneline] The cost of a recursion is a recurrence relation: T(n) in terms of T of smaller inputs, read off the code as the number of calls, their size and the work outside them. Solve it by unrolling it or by adding up the levels of the tree of calls. Tower of Hanoi is T(n) = 2T(n − 1) + 1, which is 2ⁿ − 1, and a sequence given by a recurrence is computed with a loop.

## The Tower of Hanoi

Three pegs, A, B and C, and n disks of different sizes on A, the biggest at the bottom. The task is to move all of them to C, one disk at a time, always the top disk of a peg, and never putting a disk on a smaller one.

Try small towers first. One disk: move it, 1 move. Two disks: the small one to B, the big one to C, the small one onto it, 3 moves. Three disks: to free the biggest disk the two smaller ones must be somewhere else. They cannot stay on A, where they would be on top of it, and they cannot go to C, where the biggest disk would land on them. So they go to B. Moving them there is the two-disk puzzle again, 3 moves, then the biggest disk moves, then the two disks go from B onto it, 3 more moves: 7 moves.

That is the whole idea, and it works for any number of disks. The biggest disk can only move while every other disk is on the spare peg, so a tower of n disks is solved by three steps:

```pseudo
function hanoi(n, start, target, spare)
    if n is 0 then return                           // base case: nothing to move
    hanoi(n - 1, start, spare, target)              // the smaller disks out of the way
    move disk n from start to target                // the biggest disk, on its own
    hanoi(n - 1, spare, target, start)              // the smaller disks back on top
```

The two inner calls are the same puzzle with one disk fewer, and only the roles of the pegs change. In the first one the target is the outer spare; in the second one the start is the outer spare. It is easy to write the pegs in the wrong order, so check a call against the picture: the first inner call moves the tower **away from** the target, the second moves it **onto** it.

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

> [!worked] Four disks, in two halves
> The first 7 moves take the top three disks to B: the disks moved are 1, 2, 1, 3, 1, 2, 1. Move 8 is disk 4, from A to C. The last 7 moves take the three disks from B onto C, and the disks moved are 1, 2, 1, 3, 1, 2, 1 again. The whole list is **1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1**, 15 moves: the list for four disks is the list for three, the biggest disk, and the list for three again.

> [!mistakes]
> - Passing the pegs in the same order to both inner calls. The first inner call needs the spare as its target and the second needs it as its start; with the same order the tower never reaches C.
> - Recording the move of the biggest disk before the first inner call, or after the second. It goes **between** them.
> - A base case of one disk that forgets to record its move. With zero disks as the base case, a single disk is just two empty calls and one move.
> - Thinking the recursion is 2ⁿ deep. It is n + 1 deep; it is the number of calls that is 2ⁿ⁺¹ − 1.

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
| 20 | 1,048,575 | 2,097,151 | 21 |

The moves are 2ⁿ − 1, the calls are 2ⁿ⁺¹ − 1 and the depth is only n + 1. So the time is exponential and the memory is tiny: a Hanoi recursion never overflows the stack, it runs out of time. Twenty disks take about 12.1 days at one move a second, and for 64 disks the number is 18,446,744,073,709,551,615 moves, which is about 584.5 billion years.

**No solution is shorter.** The argument has four steps:

1. When the biggest disk moves, it goes from one peg to another. The other n − 1 disks cannot be on either of those pegs: on the first they would be on top of it, on the second it would land on them.
2. So at that moment all n − 1 smaller disks are on the third peg.
3. To get them there from the start, the smaller disks had to move from a stack on the start peg to a stack on the third peg, which is the same puzzle with n − 1 disks: at least T(n − 1) moves.
4. After the biggest disk has moved, they must get from the third peg onto it, another T(n − 1) moves at least.

So T(n) is at least 2T(n − 1) + 1, and the recursion meets that bound exactly. The shortest solution is also the only one of its length, so a program that has to print the moves has nothing to choose.

> [!worked] Calls and depth for five disks
> The moves are 2⁵ − 1 = **31**. Each call with disks to move makes two calls, so the calls are 1 + 2 + 4 + 8 + 16 + 32 = **63** (the 32 at the bottom are calls on zero disks). The calls waiting at once are the chain from the first call down to a call on zero disks: 5, 4, 3, 2, 1 and 0 disks, which is **6**.

> [!mistakes]
> - Mixing up moves, calls and depth. Moves are 2ⁿ − 1, calls 2ⁿ⁺¹ − 1, depth n + 1.
> - Saying a faster algorithm must exist. The proof above shows none does; only the way of finding the moves can differ (a loop, below).
> - Trying to print the moves for a large n. 2⁶⁴ − 1 lines is not a program, it is a calendar.

## Which disk moves when

Write the disks moved, in order: 1, 2, 1, 3, 1, 2, 1 for three disks, 1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1 for four. It is the marks on a ruler. **Move number k moves the disk 1 + (the number of zeros at the end of k in binary).**

```pseudo
function disk_at(k)
    return the bit length of (k and negative k)      // keeps only the lowest 1 bit of k
```

> [!worked] Moves 12, 24 and 32
> 12 is 1100 in binary: two zeros at the end, so disk 2 + 1 = **3**. 24 is 11000: three zeros, disk **4**. 32 is 100000: five zeros, disk **6**, the biggest disk of a 6-disk tower, in the middle of its 63 moves.

The rule is the Gray code in disguise: in the reflected Gray code the bit that changes at step k is the lowest 1 bit of k, and that bit is the disk that moves. It also lets you solve the puzzle **without recursion**. On odd-numbered moves the smallest disk goes one peg along a fixed cycle: A, C, B for an odd number of disks, A, B, C for an even number. On even-numbered moves, make the only legal move that does not touch the smallest disk.

> [!worked] Three disks by the rule
> The cycle is A, C, B. Move 1: disk 1, A to C. Move 2: the only legal move that does not touch disk 1 is disk 2, A to B. Move 3: disk 1, C to B. Move 4: disk 3, A to C. Move 5: disk 1, B to A. Move 6: disk 2, B to C. Move 7: disk 1, A to C. These are exactly the seven moves of the recursion.

A loop needs no stack, but you had to find the pattern, while the recursion needed one idea. A good use of the loop is to check the recursion against.

## Recurrence relations

A **recurrence relation** is an equation that gives a value in terms of earlier values. Used for the cost of a recursion, T(n) is the number of steps for an input of size n. To write it, ask three questions of the code:

1. How many calls does it make?
2. On what size?
3. How many steps does it spend outside the calls?

Then T(n) = (calls) × T(size) + (steps outside the calls), with a base case such as T(1) = 1.

> [!worked] Reading three functions
> `f(n)`: if n ≤ 1 stop; call f(n / 2) twice; then loop over n items. Two calls, size n / 2, a loop of n outside: **T(n) = 2T(n / 2) + n**. `g(n)`: if n ≤ 1 stop; call g(n − 1) once; then do 5 steps. One call, size n − 1, 5 outside: **T(n) = T(n − 1) + 5**, which is about 5n. `h(n)`: if n ≤ 1 stop; call h(n / 3) three times; then loop over n items. **T(n) = 3T(n / 3) + n**.

Here are the shapes met so far, as rules, with the cost for n = 16:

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

Whether the input shrinks by a step or by a factor decides the growth: two calls on n − 1 give 2ⁿ, two calls on n / 2 give about n. The same equation can also define a sequence of numbers, which is the last section.

> [!mistakes]
> - Counting lines of code instead of calls. A function that is ten lines long but makes one call on n / 2 is cheap.
> - Forgetting the work outside the calls. T(n) = 2T(n / 2) is not a cost; the merge shape is 2T(n / 2) + n, and the + n is what makes it n log n.
> - Treating n − 1 and n / 2 alike. One is a deep tree and one is a shallow tree.
> - Leaving out the base case. T(1) = 1 or T(1) = 0 moves every total by about n, and the growth is the same either way, but an exact check needs the right one.

## Solving a recurrence

To **solve** a recurrence is to find a closed form: a formula in n with no recursion.

**Unrolling.** Put the rule into itself, again and again, until the base case shows. For Hanoi:

> T(n) = 2T(n − 1) + 1 = 4T(n − 2) + 3 = 8T(n − 3) + 7 = … = 2ᵏ T(n − k) + (2ᵏ − 1)

At k = n this is 2ⁿ T(0) + 2ⁿ − 1 = 2ⁿ − 1. The multiplier doubles at each substitution and the constant is always one less than it.

> [!worked] T(n) = T(n − 1) + n
> T(n) = T(n − 1) + n = T(n − 2) + (n − 1) + n = … = 1 + 2 + … + n = **n(n + 1) / 2**. For n = 16 that is 136, for n = 100 it is 5,050. This is the cost of slicing off the rest of a list at every call.

> [!worked] T(n) = T(n / 2) + 1
> Each substitution halves the size and adds 1. The size is 1 after log₂ n halvings, so T(n) = log₂ n + 1: for n = 1,024 it is **11**, and for n = 1,000,000 it is **20** (rounding down at each halving). This is binary search.

> [!worked] Unrolling the merge shape for n = 16
> T(n) = 2T(n / 2) + n. After 1 substitution there are 2 copies of T(8) and 16 steps outside them; after 2, there are 4 copies of T(4) and 32 steps; after 3, 8 copies of T(2) and 48 steps; after 4, 16 copies of T(1) and 64 steps. With T(1) = 1, T(16) = 16 + 64 = **80**, which is n log₂ n + n.

**Guess and check.** Guess from the first values, then prove by induction. For Hanoi: T(0) = 0 = 2⁰ − 1. If T(n − 1) = 2ⁿ⁻¹ − 1, then T(n) = 2(2ⁿ⁻¹ − 1) + 1 = 2ⁿ − 2 + 1 = 2ⁿ − 1. The base case and the step together prove it for every n. A guess without the proof is not an answer: at least put it into the rule and see that it gives itself back.

> [!mistakes]
> - Guessing from two values. 1, 3 could be 2ⁿ − 1, or 2n − 1, or n² − n + 1; the fourth value, 7, tells them apart.
> - Assuming n is a power of 2 in your own code. The tables use n = 16 so halving ends exactly at 1; for other n the answers move a little but the growth is the same.
> - Stopping at the recurrence. T(n) = 2T(n − 1) + 1 says nothing about how big the cost is until it is solved.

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

In the first, the root's work is more than all the rest together. In the second, every level costs the same and the cost is that times the number of levels. In the third, the bottom level costs as much as everything above it. Hanoi is the third kind, extremely: its levels cost 1, 2, 4, …, 2ⁿ⁻¹.

> [!worked] Four calls on halves: T(n) = 4T(n / 2) + n
> For n = 16 the sizes are 16, 8, 4, 2, 1 and the calls on the levels are 1, 4, 16, 64, 256. The level costs are 16, 32, 64, 128 and 256, and the total is **496**. The costs grow, the bottom level (256) is more than half of the total, and the total is about 2n² − n: with four calls on halves, the leaves outnumber everything.

> [!worked] Three calls on thirds: T(n) = 3T(n / 3) + n
> For n = 27 the sizes are 27, 9, 3, 1 with 1, 3, 9 and 27 calls. Every level costs calls × size = 27, there are 4 levels, and the total is **108**: every level pays, and the total is n log₃ n + n.

These are the three cases of the **master theorem** for T(n) = aT(n / b) + f(n): the tree is leaf-heavy, comparable, or root-heavy. With f(n) = n, compare the number of calls a with the shrink factor b: a smaller than b (one call on half) is root-heavy, a equal to b (two calls on halves, three on thirds) is level, and a bigger than b (four calls on halves) is leaf-heavy. The theorem does not cover every recurrence, but adding the levels does, whenever you can add them.

```mermaid
flowchart TD
  C["A recursive function"]:::blue --> Q["Write T(n):|calls, size, outside work"]:::orange
  Q --> W{"How does the|size shrink?"}
  W -->|"by a step: n - 1"| S["Unroll: sum the work,|or 2^n if two calls"]:::green
  W -->|"by a factor: n / 2"| L["Add the levels of the tree"]:::green
  L --> K{"Level costs|going down?"}
  K -->|"shrink"| R["The top pays"]:::pink
  K -->|"stay level"| E["Every level pays:|work x log n"]:::pink
  K -->|"grow"| B["The bottom pays:|about the leaves"]:::pink
```
Figure: From a function to its cost. The size either shrinks by a step, which is unrolled, or by a factor, which is a tree whose levels are added.

> [!mistakes]
> - Adding only the top level, or only the leaves. Write every level's cost down before deciding who pays.
> - Forgetting that the leaves have work too. With T(1) = 1 there are n leaves costing 1 each, which is what makes the last level of the merge shape 16 and not 0.
> - Using a tree for a rule with different sizes in the calls (n − 1 and n − 2, as in Fibonacci) as if the levels were equal. They are not, so unroll or count the calls directly.

## A sequence defined by a recurrence

The same kind of equation can define a list of numbers: f(0) = 0, f(1) = 1, f(2) = 1 and f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n for n ≥ 3. Written as a recursion it makes three calls per call, and its own cost, T(n) = T(n − 1) + T(n − 2) + T(n − 3) + 1, grows by a factor of about 1.84 per step of n. Walk up with a loop instead, keeping only the last three terms:

```pseudo
function f(n, m)                                    // the answer modulo m
    if n is 0, 1 or 2 then return 0, 1 or 1 modulo m
    a = 0, b = 1, c = 1                             // f(0), f(1), f(2)
    for i from 3 to n
        a, b, c = b, c, (a + b + c + i) mod m       // keep only the last three terms
    return c
```

> [!worked] The first terms and the cost of the recursion
> f(3) = 1 + 1 + 0 + 3 = 5, f(4) = 5 + 1 + 1 + 4 = 11, f(5) = 11 + 5 + 1 + 5 = 22 and f(6) = 22 + 11 + 5 + 6 = 44. Computed from the rule with plain recursion, f(25) = 5,162,451 takes 2,700,421 calls; the loop takes 23 steps. The loop takes n steps and three numbers of memory, and the remainder keeps every number below m, so n can be a million.

For an n of 10¹⁸ even the loop is too slow, and the step is written as a matrix and raised to a power by halving the exponent, the idea of Recursion 2.

> [!mistakes]
> - Taking the remainder only at the end. The numbers have hundreds of thousands of digits long before that.
> - A loop that starts at 2 or stops at n − 1. Check f(3) = 5 and f(n) for n = the last term you can do by hand.
> - Moving the three variables in the wrong order. Write the new term on the right of one assignment so all three change together.
> - Writing the answers in a dictionary and recursing. It removes the repeated calls but the recursion is still n frames deep, which fails for n = 1,000,000.

## A recipe

1. Say what the function takes and returns; write the base case.
2. Choose how the input shrinks, and write the recursive case on trust.
3. **Write the recurrence:** the calls, their size, the work outside them.
4. Solve it by unrolling, or draw the tree and add the levels; say which kind of tree it is.
5. Check the formula against a counter on a small input.

> [!model] Moving a stack of books from one shelf to another, one book at a time, with a big book never on a small one. To free the bottom book you must first move everything above it to the spare shelf, which is the same job with one book fewer, and afterwards you must move that stack again. Each extra book doubles the work.

> [!say] "Tower of Hanoi is move n − 1 out of the way, move one, move n − 1 back, so T(n) = 2T(n − 1) + 1, which is 2ⁿ − 1, and it is the minimum. To get the cost of any recursion I write its recurrence from the code, then unroll it or add the levels of its tree and see whether the top, every level or the bottom pays. A sequence defined by a rule I compute with a loop."

## Key terms

- **Tower of Hanoi:** n disks, three pegs, one disk at a time, never a disk on a smaller one; the shortest solution has 2ⁿ − 1 moves and is the only one of that length.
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

### Prove that 2ⁿ − 1 moves are necessary. {tricky}

When the biggest disk moves, it leaves one peg and lands on another, so all the other disks must be on the third. Getting them there is the same puzzle for n − 1 disks, so it took at least T(n − 1) moves; after the move they have to be put on top of it, which takes at least T(n − 1) again. So T(n) ≥ 2T(n − 1) + 1, with T(0) = 0, and by induction T(n) ≥ 2ⁿ − 1. The recursion makes exactly that many.

### What is a recurrence relation, and how do you solve one? {basic}

It is an equation for the cost of a recursion in terms of its cost on smaller inputs, such as T(n) = 2T(n / 2) + n. Read it from the code: the number of calls, their size, and the work outside them. Solve it by unrolling it until the base case, by drawing the tree and adding the levels, or by guessing and proving by induction. The master theorem gives the answer directly for T(n) = aT(n / b) + f(n).

### What is the time of merge sort, and why? {basic}

T(n) = 2T(n / 2) + n: two calls on halves and a merge that touches n items. The tree has log₂ n + 1 levels and every level costs n, so the total is n log₂ n + n, which is O(n log n). The stack is only log n deep; the merge needs extra memory.

### A function calls itself 4 times on n / 2 and does a pass over n items. What is its time? {tricky}

T(n) = 4T(n / 2) + n. The levels have 1, 4, 16, … calls on sizes n, n / 2, n / 4, …, so they cost n, 2n, 4n, …: they grow, the bottom pays, and the total is about n². For n = 16 the levels cost 16, 32, 64, 128 and 256: 496, which is 2n² − n.

### Why is the naive recursive Fibonacci slow, and what do you do? {tricky}

T(n) = T(n − 1) + T(n − 2) + 1 makes about two calls per call and the same subproblems appear again and again, so the number of calls grows exponentially: 3,193 for n = 16. Write the answers down so each is computed once, or walk up from the base with a loop that keeps the last two terms: n steps and constant memory.

### Which disk moves on move number k? {tricky}

The disk is 1 plus the number of zeros at the end of k in binary, which is the bit length of k and −k. Move 12 (1100) moves disk 3, and the biggest disk of n disks moves once, at move 2ⁿ⁻¹. It is the same bit that changes in the Gray code at step k.

### A recursive function is too slow at n = 40. How do you tell whether it is the number of calls or the depth? {scenario}

Count both with a counter. The calls give the time: two calls on n − 1 would be about 2⁴⁰ calls, over a trillion, which explains a slow run. The depth gives the memory and the crash risk: it is at most n for peeling and log n for halving, so 40 is nothing. A slow function that never crashes has too many calls, not too deep a stack, and the fix is to write down answers, find a closed form, or change how the input shrinks.

### A sequence is defined by f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n and you need f(10⁶) modulo a prime. How? {scenario}

I would not recurse: the rule makes about 1.84ⁿ calls. I would keep the last three terms in three variables and loop from 3 up to n, taking the remainder at each step, which is n steps and constant memory. If n were 10¹⁸, I would write the step as a matrix and raise it to a power by halving the exponent.

> [!cheat]
> - Hanoi: move n − 1 out of the way, move one, move n − 1 back; 2ⁿ − 1 moves, 2ⁿ⁺¹ − 1 calls, depth n + 1; no solution is shorter. Move k moves disk 1 + (zeros at the end of k).
> - Read T(n) from the code: calls × T(size) + work outside the calls.
> - Unroll: put the rule into itself until the base case shows. Hanoi: 2ᵏ T(n − k) + 2ᵏ − 1.
> - Tree: level cost = calls × work; shrink: the top pays (T(n / 2) + n, 31); level: every level pays (2T(n / 2) + n, 80); grow: the bottom pays (2T(n / 2) + 1, 31; 4T(n / 2) + n, 496).
> - T(n − 1) + n is n(n + 1) / 2; T(n / 2) + 1 is log₂ n + 1; 2T(n − 1) + 1 is 2ⁿ − 1; T(n − 1) + T(n − 2) + 1 is 3,193 at n = 16.
> - A sequence given by a rule: a loop over the last few terms, with a remainder if the numbers are huge.

**Further reading:** Wikipedia, "Tower of Hanoi", "Recurrence relation", "Master theorem (analysis of algorithms)" and "Gray code"
