# Recursion 3

<!-- hero: recursion -->
**Track 03: Problem Solving Foundations 2 · Lecture 24 of 182 · Day 25** · Prerequisites: [Recursion 2](../07-recursion-2/README.md) (lecture 23): peeling and halving, counting calls, the six shapes; [Recursion 1](../06-recursion-1/README.md) (lecture 22): the base case, the recursive case and the call stack; [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md) (lecture 6): binary and the lowest set bit

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/08-recursion-3.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Tower of Hanoi: move n − 1 out of the way, move one, move n − 1 back.** 3 disks take 7 moves, 10 take 1,023 and 64 take 18,446,744,073,709,551,615: always 2ⁿ − 1, and no solution is shorter.
> 2. **A recurrence is the cost of a recursion written as a rule.** Hanoi is T(n) = 2T(n − 1) + 1, binary search is T(n) = T(n / 2) + 1. Read the rule off the code before you try to solve it.
> 3. **Solve a rule by unrolling it.** Put the rule into itself k times until the base case shows: Hanoi becomes 2ᵏ T(n − k) + 2ᵏ − 1, and at k = n − 1 that is 2ⁿ − 1.
> 4. **Or add up the tree of calls, one level at a time.** A level costs (calls on it) × (work in each call): for 2T(n / 2) + n every level costs n, and n = 16 has 5 levels, so the total is 80.
> 5. **Only three kinds of tree.** The level costs shrink going down (the top pays: T(n / 2) + n is 31 for n = 16), stay level (every level pays: 80) or grow (the bottom pays: 2T(n / 2) + 1 is 31, and Hanoi's 65,535 for n = 16).

## Roadmap

Recursion 2 ended with a habit: count the calls before you trust a recursion, and match the count with one of six shapes. This lecture turns the habit into a method. It starts with the puzzle where counting matters most, the Tower of Hanoi, whose answer is a recursion of five lines and a cost of 2ⁿ − 1. Then it gives the rules for costs a name, recurrence relations, and two ways to solve them: unrolling the rule, and adding up the tree of calls level by level.

It ends with the other use of a recurrence: a sequence defined by a rule, such as f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n, and the three ways to compute one. Every number in this lecture that says "moves", "calls" or "steps" was counted by a program that ran, and the examples print it.

After this lecture you will be able to:

- solve the Tower of Hanoi with a recursion, and say why it needs exactly 2ⁿ − 1 moves
- say which disk moves at move number k from the bits of k, and solve Hanoi with a loop
- read a recurrence relation off a recursive function, from its calls, their sizes and the work outside them
- solve a recurrence by unrolling it, and check the answer by induction
- draw the tree of calls, add its levels, and say whether the top, every level or the bottom pays
- compute the nth term of a sequence defined by a recurrence in a loop, with a modulus

> [!key] The cost of a recursion is a recurrence relation: T(n) written in terms of T of smaller inputs. Read it from the code (how many calls, on what size, with how much work outside them), then solve it by unrolling or by adding up the levels of the tree of calls. Tower of Hanoi is T(n) = 2T(n − 1) + 1, which is 2ⁿ − 1, and a sequence defined by a recurrence is computed with a loop, not with the recursion it is written as.

## A story: the tower of Brahma

The French mathematician Édouard Lucas presented this puzzle in 1883, and a legend goes with it. In a temple in Benares, it says, priests are moving a tower of 64 golden disks from one needle to another, one disk at a time, and when they finish the world will end. (It is a legend: treat it as a story.) How worried should anyone be?

The rules are two. Only one disk moves at a time, and a disk never lies on a smaller one. The disks sit on three needles. To get the biggest disk off the first needle, all the other 63 must be somewhere else, and not on the needle it is going to, or the biggest disk would land on a smaller one. So all 63 are on the third needle. Getting them there is the same puzzle with one disk fewer, and then the biggest disk moves, and then the 63 have to be moved again, on top of it.

That is a recursion. The puzzle with 64 disks is two puzzles with 63 disks and one move, and the puzzle with 63 disks is two with 62 and one move. The code is short. What matters is the count, which the lecture works out, and it turns out the priests have a lot of time.

## The puzzle

There are three pegs, A, B and C, and n disks of different sizes on A, the biggest at the bottom. The goal is to move all of them to C. One disk moves at a time, the top disk of a peg, and a disk may never be put on a smaller one.

Small cases first. One disk: move it, 1 move. Two disks: the small disk to B, the big disk to C, the small disk onto it, 3 moves. Three disks: the two small ones go to B (3 moves, the two-disk solution aimed at B), the big disk goes to C, and the two small ones go from B to C (3 more), 7 moves in all. The pattern is the idea of the whole lecture:

1. Move the n − 1 smaller disks from the start peg to the spare peg.
2. Move the biggest disk from the start peg to the target peg.
3. Move the n − 1 smaller disks from the spare peg to the target peg.

Steps 1 and 3 are the same puzzle with n − 1 disks, and only the roles of the pegs change: in step 1 the target is B and the spare is C, in step 3 the start is B and the spare is A. Here are the moves for 3 disks as the tree of calls, with the single-disk moves numbered in the order they happen:

```mermaid
flowchart TD
  T3["move 3 disks<br>A to C"] --> T2a["move 2 disks<br>A to B"]
  T3 --> M4["move 4:<br>disk 3, A to C"]
  T3 --> T2b["move 2 disks<br>B to C"]
  T2a --> M1["move 1:<br>disk 1, A to C"]
  T2a --> M2["move 2:<br>disk 2, A to B"]
  T2a --> M3["move 3:<br>disk 1, C to B"]
  T2b --> M5["move 5:<br>disk 1, B to A"]
  T2b --> M6["move 6:<br>disk 2, B to C"]
  T2b --> M7["move 7:<br>disk 1, A to C"]
```

### Why it is a recursion

The function takes the number of disks and three pegs: where they start, where they must end, and the spare. The base case is zero disks: nothing to move. The recursive case is the three steps above, and it can trust the recursive calls, because they solve the same puzzle for fewer disks. It is also safe: the n − 1 smaller disks never stand in the way of the biggest one's move, because the biggest one only moves while they are all on the spare peg, and while it is down they may rest on it.

<!-- play: hanoi-moves -->
````carousel

```python
# Move n disks from peg src to peg dst, using via as the spare peg.
# The biggest disk is the only one that moves on its own, in the middle.
def hanoi(n, src, dst, via, moves):
    if n == 0:
        return
    hanoi(n - 1, src, via, dst, moves)
    moves.append((n, src, dst))
    hanoi(n - 1, via, dst, src, moves)


moves = []
hanoi(3, "A", "C", "B", moves)
for k, (disk, src, dst) in enumerate(moves, 1):
    print(k, "disk", disk, src, "->", dst)
print(len(moves), "moves")
```

```text
1 disk 1 A -> C
2 disk 2 A -> B
3 disk 1 C -> B
4 disk 3 A -> C
5 disk 1 B -> A
6 disk 2 B -> C
7 disk 1 A -> C
7 moves
```

<!-- slide -->

```javascript
// Move n disks from peg src to peg dst, using via as the spare peg.
// The biggest disk is the only one that moves on its own, in the middle.
function hanoi(n, src, dst, via, moves) {
  if (n === 0) return;
  hanoi(n - 1, src, via, dst, moves);
  moves.push([n, src, dst]);
  hanoi(n - 1, via, dst, src, moves);
}

const moves = [];
hanoi(3, "A", "C", "B", moves);
moves.forEach(([disk, src, dst], i) => {
  console.log(i + 1, "disk", disk, src, "->", dst);
});
console.log(moves.length, "moves");
```

```text
1 disk 1 A -> C
2 disk 2 A -> B
3 disk 1 C -> B
4 disk 3 A -> C
5 disk 1 B -> A
6 disk 2 B -> C
7 disk 1 A -> C
7 moves
```

````

The call `hanoi(n - 1, src, via, dst, moves)` swaps the roles of `dst` and `via`: the spare of the outer puzzle is the target of the inner one. The moves are appended in the order they happen, so the list is the whole solution. For 3 disks it has 7 moves, and moves 1, 3, 5 and 7 are the smallest disk.

## Counting: 2ⁿ − 1

How many moves does n disks take? Call it T(n). The solution makes T(n − 1) moves, then 1, then T(n − 1) again, so

T(n) = 2T(n − 1) + 1, and T(0) = 0.

The first values are 0, 1, 3, 7, 15, 31: each is one less than a power of 2, and T(n) = 2ⁿ − 1. The program below runs the recursion with counters and prints the moves, the calls and the depth for 1 to 10 disks, next to 2ⁿ − 1, and then does the arithmetic for the legend.

````carousel

```python
# Run the recursion with counters: the moves made, the calls made, and the
# most calls waiting at once (the depth). Nothing is stored.
def run(n):
    stats = {"moves": 0, "calls": 0, "waiting": 0, "deepest": 0}

    def go(n):
        stats["calls"] += 1
        stats["waiting"] += 1
        stats["deepest"] = max(stats["deepest"], stats["waiting"])
        if n > 0:
            go(n - 1)
            stats["moves"] += 1
            go(n - 1)
        stats["waiting"] -= 1

    go(n)
    return stats


print("disks  moves  2^n-1   calls  deepest")
for n in range(1, 11):
    s = run(n)
    print(f"{n:5} {s['moves']:6} {2**n - 1:6}", end=" ")
    print(f"{s['calls']:7} {s['deepest']:8}")

# The legend: 64 disks, one move a second.
moves = 2**64 - 1
years = moves / (365.25 * 24 * 3600)
print("64 disks:", f"{moves:,}", "moves")
print(f"at one move a second: {years / 1e9:.1f} billion years")
```

```text
disks  moves  2^n-1   calls  deepest
    1      1      1       3        2
    2      3      3       7        3
    3      7      7      15        4
    4     15     15      31        5
    5     31     31      63        6
    6     63     63     127        7
    7    127    127     255        8
    8    255    255     511        9
    9    511    511    1023       10
   10   1023   1023    2047       11
64 disks: 18,446,744,073,709,551,615 moves
at one move a second: 584.5 billion years
```

<!-- slide -->

```javascript
// Run the recursion with counters: the moves made, the calls made, and the
// most calls waiting at once (the depth). Nothing is stored.
function run(n) {
  const stats = { moves: 0, calls: 0, waiting: 0, deepest: 0 };

  function go(n) {
    stats.calls += 1;
    stats.waiting += 1;
    stats.deepest = Math.max(stats.deepest, stats.waiting);
    if (n > 0) {
      go(n - 1);
      stats.moves += 1;
      go(n - 1);
    }
    stats.waiting -= 1;
  }

  go(n);
  return stats;
}

console.log("disks  moves  2^n-1   calls  deepest");
for (let n = 1; n <= 10; n++) {
  const s = run(n);
  const cells = [n, s.moves, 2 ** n - 1, s.calls, s.deepest];
  const widths = [5, 6, 6, 7, 8];
  console.log(cells.map((c, i) => String(c).padStart(widths[i])).join(" "));
}

// The legend: 64 disks, one move a second.
const moves = 2n ** 64n - 1n;
const years = Number(moves) / (365.25 * 24 * 3600);
console.log("64 disks:", moves.toLocaleString("en-US"), "moves");
const billions = (years / 1e9).toFixed(1);
console.log(`at one move a second: ${billions} billion years`);
```

```text
disks  moves  2^n-1   calls  deepest
    1      1      1       3        2
    2      3      3       7        3
    3      7      7      15        4
    4     15     15      31        5
    5     31     31      63        6
    6     63     63     127        7
    7    127    127     255        8
    8    255    255     511        9
    9    511    511    1023       10
   10   1023   1023    2047       11
64 disks: 18,446,744,073,709,551,615 moves
at one move a second: 584.5 billion years
```

````

Three things in the table:

1. **The moves are 2ⁿ − 1 in every row.** Each extra disk doubles the work and adds one move.
2. **The calls are 2ⁿ⁺¹ − 1**, and **the depth is n + 1**: 10 disks make 2,047 calls, but only 11 are ever waiting. This is the lesson of the last lecture again. The time is exponential and the memory is tiny, so a Hanoi recursion never overflows the stack. It runs out of years first.
3. **For 64 disks the number is 18,446,744,073,709,551,615 moves**, and at one move a second that is about 584.5 billion years. Wikipedia's article on the puzzle gives the same figure, 585 billion years when rounded. The same article puts it at roughly 42 times the estimated age of the universe.

### Nothing shorter exists

The recursion is not only a solution, it is the best one. Look at the first moment the biggest disk moves. The n − 1 smaller disks must all be on the spare peg then: not on the start peg, where they would be on top of it, and not on the target peg, where it would land on them. Getting them there from the start took at least T(n − 1) moves, which is the same puzzle with one fewer disk. After the move they are on the spare peg and must get on top of it on the target peg, which takes at least T(n − 1) moves again. So any solution has T(n) ≥ 2T(n − 1) + 1, and the recursion meets that bound exactly. Wikipedia's article adds that the recursive solution is the only one with the minimum number of moves.

## Which disk moves when

Look at the disks moved in the example above: 1, 2, 1, 3, 1, 2, 1. The smallest disk moves every other time, the disk 2 every fourth time, starting from the second move, and the biggest disk once, in the middle. It is the pattern of the marks on a ruler. Move number k moves the disk 1 + (the number of zeros at the end of k in binary): k = 4 is 100, two zeros, disk 3. In code, `k & -k` keeps only the lowest 1 bit of k, and `bit_length` of that is the disk number. (This is the lowest-bit trick of [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md).)

````carousel

```python
# Move number k (counting from 1) moves disk 1 + (the number of 0 bits at
# the end of k in binary). k & -k keeps only the lowest 1 bit of k.
def disk_at(k):
    return (k & -k).bit_length()


print([disk_at(k) for k in range(1, 16)])


def hanoi(n, src, dst, via, moves):
    if n == 0:
        return
    hanoi(n - 1, src, via, dst, moves)
    moves.append((n, src, dst))
    hanoi(n - 1, via, dst, src, moves)


# Check the rule against the moves the recursion makes, for 1 to 12 disks.
ok = True
for n in range(1, 13):
    moves = []
    hanoi(n, "A", "C", "B", moves)
    for k, (disk, _, _) in enumerate(moves, 1):
        if disk != disk_at(k):
            ok = False
verdict = "yes" if ok else "no"
print("the rule matches every move for 1 to 12 disks:", verdict)
```

```text
[1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1]
the rule matches every move for 1 to 12 disks: yes
```

<!-- slide -->

```javascript
// Move number k (counting from 1) moves disk 1 + (the number of 0 bits at
// the end of k in binary). k & -k keeps only the lowest 1 bit of k.
function diskAt(k) {
  return 32 - Math.clz32(k & -k);
}

const first = [];
for (let k = 1; k < 16; k++) first.push(diskAt(k));
console.log("[" + first.join(", ") + "]");

function hanoi(n, src, dst, via, moves) {
  if (n === 0) return;
  hanoi(n - 1, src, via, dst, moves);
  moves.push([n, src, dst]);
  hanoi(n - 1, via, dst, src, moves);
}

// Check the rule against the moves the recursion makes, for 1 to 12 disks.
let ok = true;
for (let n = 1; n <= 12; n++) {
  const moves = [];
  hanoi(n, "A", "C", "B", moves);
  moves.forEach(([disk], i) => {
    if (disk !== diskAt(i + 1)) ok = false;
  });
}
const verdict = ok ? "yes" : "no";
console.log("the rule matches every move for 1 to 12 disks:", verdict);
```

```text
[1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1]
the rule matches every move for 1 to 12 disks: yes
```

````

The rule is checked against the recursion for every move of 1 to 12 disks. It is no accident, and it is the same fact as in the Gray code of the last lecture: in the reflected Gray code, the bit that changes from one number to the next is the lowest 1 bit of the step number, and in Hanoi, the disk that moves is the same bit. Wikipedia's article on the puzzle makes the connection: the bit that changes each move corresponds to the disk to move.

### Hanoi with no recursion

If you know which disk moves at each step, a loop can do it. There is an old rule that needs no binary at all. On odd-numbered moves, the smallest disk moves one peg along a fixed cycle: A, C, B when n is odd, so that its first move goes towards C, and A, B, C when n is even. On even-numbered moves, make the only legal move that does not involve the smallest disk. Wikipedia's article gives the same rule, with the direction of the cycle depending on whether the number of disks is odd or even. The code keeps the three pegs as lists, and compares its answer with the recursion for 1 to 10 disks.

````carousel

```python
# Hanoi with no recursion. On odd-numbered moves the smallest disk goes one
# peg along a fixed cycle; on even-numbered moves, the only legal move that
# does not touch it is made.
def hanoi_loop(n):
    pegs = {"A": list(range(n, 0, -1)), "B": [], "C": []}
    cycle = ["A", "C", "B"] if n % 2 == 1 else ["A", "B", "C"]
    where, moves = 0, []
    for k in range(1, 2**n):
        if k % 2 == 1:
            src, dst = cycle[where], cycle[(where + 1) % 3]
            where = (where + 1) % 3
        else:
            a, b = [p for p in "ABC" if p != cycle[where]]
            top_a = pegs[a][-1] if pegs[a] else n + 1
            top_b = pegs[b][-1] if pegs[b] else n + 1
            src, dst = (a, b) if top_a < top_b else (b, a)
        disk = pegs[src].pop()
        pegs[dst].append(disk)
        moves.append((disk, src, dst))
    return moves


def hanoi(n, src, dst, via, moves):
    if n == 0:
        return
    hanoi(n - 1, src, via, dst, moves)
    moves.append((n, src, dst))
    hanoi(n - 1, via, dst, src, moves)


for n in range(1, 11):
    by_recursion = []
    hanoi(n, "A", "C", "B", by_recursion)
    same = hanoi_loop(n) == by_recursion
    print(n, "disks:", len(by_recursion), "moves, same as the recursion:",
          "yes" if same else "NO")
```

```text
1 disks: 1 moves, same as the recursion: yes
2 disks: 3 moves, same as the recursion: yes
3 disks: 7 moves, same as the recursion: yes
4 disks: 15 moves, same as the recursion: yes
5 disks: 31 moves, same as the recursion: yes
6 disks: 63 moves, same as the recursion: yes
7 disks: 127 moves, same as the recursion: yes
8 disks: 255 moves, same as the recursion: yes
9 disks: 511 moves, same as the recursion: yes
10 disks: 1023 moves, same as the recursion: yes
```

<!-- slide -->

```javascript
// Hanoi with no recursion. On odd-numbered moves the smallest disk goes one
// peg along a fixed cycle; on even-numbered moves, the only legal move that
// does not touch it is made.
function hanoiLoop(n) {
  const pegs = { A: [], B: [], C: [] };
  for (let d = n; d >= 1; d--) pegs.A.push(d);
  const cycle = n % 2 === 1 ? ["A", "C", "B"] : ["A", "B", "C"];
  let where = 0;
  const moves = [];
  for (let k = 1; k < 2 ** n; k++) {
    let src, dst;
    if (k % 2 === 1) {
      src = cycle[where];
      dst = cycle[(where + 1) % 3];
      where = (where + 1) % 3;
    } else {
      const [a, b] = ["A", "B", "C"].filter((p) => p !== cycle[where]);
      const topA = pegs[a].length ? pegs[a][pegs[a].length - 1] : n + 1;
      const topB = pegs[b].length ? pegs[b][pegs[b].length - 1] : n + 1;
      [src, dst] = topA < topB ? [a, b] : [b, a];
    }
    const disk = pegs[src].pop();
    pegs[dst].push(disk);
    moves.push([disk, src, dst]);
  }
  return moves;
}

function hanoi(n, src, dst, via, moves) {
  if (n === 0) return;
  hanoi(n - 1, src, via, dst, moves);
  moves.push([n, src, dst]);
  hanoi(n - 1, via, dst, src, moves);
}

for (let n = 1; n <= 10; n++) {
  const byRecursion = [];
  hanoi(n, "A", "C", "B", byRecursion);
  const same = JSON.stringify(hanoiLoop(n)) === JSON.stringify(byRecursion);
  const verdict = same ? "yes" : "NO";
  const head = `${n} disks: ${byRecursion.length} moves,`;
  console.log(head, "same as the recursion:", verdict);
}
```

```text
1 disks: 1 moves, same as the recursion: yes
2 disks: 3 moves, same as the recursion: yes
3 disks: 7 moves, same as the recursion: yes
4 disks: 15 moves, same as the recursion: yes
5 disks: 31 moves, same as the recursion: yes
6 disks: 63 moves, same as the recursion: yes
7 disks: 127 moves, same as the recursion: yes
8 disks: 255 moves, same as the recursion: yes
9 disks: 511 moves, same as the recursion: yes
10 disks: 1023 moves, same as the recursion: yes
```

````

The loop needs no stack, which is its only advantage: it makes the same 2ⁿ − 1 moves. And it was harder to find. The recursion needed one idea, the loop needed a pattern, and the recursion is the one that can be written in a minute and checked at a glance. A good use of a loop is to check the recursion against, as here.

## Recurrence relations: the cost as a rule

The equation T(n) = 2T(n − 1) + 1 is a **recurrence relation**: an equation that gives each value of a function in terms of the earlier ones (Wikipedia's definition for a sequence). Used for the cost of a recursion, T(n) is the number of steps for an input of size n, and the equation says what a call costs in terms of what its own calls cost. Wikipedia's article on recurrence relations says that when an algorithm splits a problem into smaller subproblems, its running time is described by a recurrence relation.

To read the recurrence from a recursive function, ask three questions of its code:

1. **How many calls does it make?** One, two, or more.
2. **On what size?** n − 1, n − 2, n / 2.
3. **How many steps does it spend outside the calls?** 1, or a loop over n, or a copy of n items.

Then T(n) = (number of calls) × T(size) + (steps outside the calls), and a base case such as T(1) = 1. The last lecture measured six shapes. Here they are as rules, with two new ones, Hanoi and the naive Fibonacci tree. The program writes each rule as the recursion it describes, evaluates it for n = 16 and compares it with a closed form: a formula in n that needs no recursion.

````carousel

```python
from math import log2


# Each rule below is written as the recursion it describes: T(n) is the
# number of steps, and the function returns it. A call or a pass over n
# items counts as steps; T(1) = 1.
def peel(n):  # T(n) = T(n - 1) + 1
    return 1 if n <= 1 else peel(n - 1) + 1


def peel_scan(n):  # T(n) = T(n - 1) + n
    return 1 if n <= 1 else peel_scan(n - 1) + n


def halve(n):  # T(n) = T(n / 2) + 1
    return 1 if n <= 1 else halve(n // 2) + 1


def halve_scan(n):  # T(n) = T(n / 2) + n
    return 1 if n <= 1 else halve_scan(n // 2) + n


def split(n):  # T(n) = 2 T(n / 2) + 1
    return 1 if n <= 1 else 2 * split(n // 2) + 1


def merge(n):  # T(n) = 2 T(n / 2) + n
    return 1 if n <= 1 else 2 * merge(n // 2) + n


def hanoi(n):  # T(n) = 2 T(n - 1) + 1
    return 1 if n <= 1 else 2 * hanoi(n - 1) + 1


def twin(n):  # T(n) = T(n - 1) + T(n - 2) + 1
    return 1 if n <= 1 else twin(n - 1) + twin(n - 2) + 1


def fib(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a


rows = [
    ("T(n-1) + 1", peel, "n", lambda n: n),
    ("T(n-1) + n", peel_scan, "n(n+1)/2", lambda n: n * (n + 1) // 2),
    ("T(n/2) + 1", halve, "log2 n + 1", lambda n: int(log2(n)) + 1),
    ("T(n/2) + n", halve_scan, "2n - 1", lambda n: 2 * n - 1),
    ("2T(n/2) + 1", split, "2n - 1", lambda n: 2 * n - 1),
    ("2T(n/2) + n", merge, "n log2 n + n", lambda n: n * int(log2(n)) + n),
    ("2T(n-1) + 1", hanoi, "2^n - 1", lambda n: 2**n - 1),
    ("T(n-1)+T(n-2)+1", twin, "2 fib(n+1) - 1",
     lambda n: 2 * fib(n + 1) - 1),
]
print("rule              T(16)  closed form      value  same")
for rule, f, name, closed in rows:
    t, c = f(16), closed(16)
    print(f"{rule:16} {t:6}  {name:14} {c:7}  {'yes' if t == c else 'NO'}")
```

```text
rule              T(16)  closed form      value  same
T(n-1) + 1           16  n                   16  yes
T(n-1) + n          136  n(n+1)/2           136  yes
T(n/2) + 1            5  log2 n + 1           5  yes
T(n/2) + n           31  2n - 1              31  yes
2T(n/2) + 1          31  2n - 1              31  yes
2T(n/2) + n          80  n log2 n + n        80  yes
2T(n-1) + 1       65535  2^n - 1          65535  yes
T(n-1)+T(n-2)+1    3193  2 fib(n+1) - 1    3193  yes
```

<!-- slide -->

```javascript
// Each rule below is written as the recursion it describes: T(n) is the
// number of steps, and the function returns it. A call or a pass over n
// items counts as steps; T(1) = 1.
const half = (n) => Math.floor(n / 2);
// T(n) = T(n - 1) + 1
const peel = (n) => (n <= 1 ? 1 : peel(n - 1) + 1);
// T(n) = T(n - 1) + n
const peelScan = (n) => (n <= 1 ? 1 : peelScan(n - 1) + n);
// T(n) = T(n / 2) + 1
const halve = (n) => (n <= 1 ? 1 : halve(half(n)) + 1);
// T(n) = T(n / 2) + n
const halveScan = (n) => (n <= 1 ? 1 : halveScan(half(n)) + n);
// T(n) = 2 T(n / 2) + 1
const split = (n) => (n <= 1 ? 1 : 2 * split(half(n)) + 1);
// T(n) = 2 T(n / 2) + n
const merge = (n) => (n <= 1 ? 1 : 2 * merge(half(n)) + n);
// T(n) = 2 T(n - 1) + 1
const hanoi = (n) => (n <= 1 ? 1 : 2 * hanoi(n - 1) + 1);
// T(n) = T(n - 1) + T(n - 2) + 1
const twin = (n) => (n <= 1 ? 1 : twin(n - 1) + twin(n - 2) + 1);

function fib(n) {
  let [a, b] = [0, 1];
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}

const lg = (n) => Math.floor(Math.log2(n));
const rows = [
  ["T(n-1) + 1", peel, "n", (n) => n],
  ["T(n-1) + n", peelScan, "n(n+1)/2", (n) => (n * (n + 1)) / 2],
  ["T(n/2) + 1", halve, "log2 n + 1", (n) => lg(n) + 1],
  ["T(n/2) + n", halveScan, "2n - 1", (n) => 2 * n - 1],
  ["2T(n/2) + 1", split, "2n - 1", (n) => 2 * n - 1],
  ["2T(n/2) + n", merge, "n log2 n + n", (n) => n * lg(n) + n],
  ["2T(n-1) + 1", hanoi, "2^n - 1", (n) => 2 ** n - 1],
  ["T(n-1)+T(n-2)+1", twin, "2 fib(n+1) - 1", (n) => 2 * fib(n + 1) - 1],
];
console.log("rule              T(16)  closed form      value  same");
for (const [rule, f, name, closed] of rows) {
  const t = f(16);
  const c = closed(16);
  const left = rule.padEnd(16) + " " + String(t).padStart(6) + "  ";
  const right = name.padEnd(14) + " " + String(c).padStart(7);
  console.log(left + right + "  " + (t === c ? "yes" : "NO"));
}
```

```text
rule              T(16)  closed form      value  same
T(n-1) + 1           16  n                   16  yes
T(n-1) + n          136  n(n+1)/2           136  yes
T(n/2) + 1            5  log2 n + 1           5  yes
T(n/2) + n           31  2n - 1              31  yes
2T(n/2) + 1          31  2n - 1              31  yes
2T(n/2) + n          80  n log2 n + n        80  yes
2T(n-1) + 1       65535  2^n - 1          65535  yes
T(n-1)+T(n-2)+1    3193  2 fib(n+1) - 1    3193  yes
```

````

Read the table with the code in mind:

| Rule | Where it comes from | Cost for n = 16 |
|---|---|---|
| T(n − 1) + 1 | peel one item, constant work: summing a list by position | 16 |
| T(n − 1) + n | peel one item and copy the rest: summing with slices | 136 |
| T(n / 2) + 1 | halve, one call: binary search, the power function | 5 |
| T(n / 2) + n | halve, one call, and a pass over the input | 31 |
| 2T(n / 2) + 1 | cut in half, two calls, constant work: summing by halves | 31 |
| 2T(n / 2) + n | cut in half, two calls, and a pass to join: merge sort | 80 |
| 2T(n − 1) + 1 | two calls on n − 1: Tower of Hanoi | 65,535 |
| T(n − 1) + T(n − 2) + 1 | the Fibonacci recursion, one call per term | 3,193 |

Three of the eight stand out. Hanoi and the Fibonacci tree make two calls on a size that is one or two smaller, and they are exponential: 65,535 and 3,193 for an input as small as 16. The rule that copies the rest of the list at every call is quadratic: 136. The other five stay within a few times n, and merge sort's 80 is five times 16. Subtracting and dividing are not the same: whether the input shrinks by a step or by a factor decides the growth.

A recurrence also defines a sequence, which is the second use, at the end of this lecture: the same equation can say how a list of numbers continues, and the cost of the recursion is a sequence too.

## Solving a recurrence

A recurrence says what T(n) is in terms of T(n − 1); to use it you want T(n) without T. That is **solving** it: finding a closed form. There are three methods. Two are here, the third is the next section.

### Unrolling: put the rule into itself

Write T(n) with the rule, then replace the T on the right with the rule again, and keep going until the base case shows. For Hanoi:

T(n) = 2T(n − 1) + 1
  = 2(2T(n − 2) + 1) + 1 = 4T(n − 2) + 3
  = 4(2T(n − 3) + 1) + 3 = 8T(n − 3) + 7

After k substitutions T(n) = 2ᵏ T(n − k) + (2ᵏ − 1), and at k = n it is 2ⁿ T(0) + 2ⁿ − 1 = 2ⁿ − 1, since T(0) = 0. The program keeps the two numbers of the pattern, the multiplier and the constant, and prints them for k = 0 to 6. It then unrolls the rule for the merge shape, T(n) = 2T(n / 2) + n, for n = 16: each substitution doubles the number of copies, halves their size, and adds n steps, because the work outside the calls at that level is n in all.

````carousel

```python
# Unrolling T(n) = 2 T(n - 1) + 1, the Tower of Hanoi rule. After k
# substitutions it reads T(n) = a T(n - k) + b. One more substitution
# replaces T(m) by 2 T(m - 1) + 1: a doubles, and b grows by the old a.
a, b = 1, 0
print(" k    a     b   the rule after k substitutions")
for k in range(0, 7):
    print(f"{k:2} {a:4} {b:5}   T(n) = {a} T(n-{k}) + {b}")
    a, b = 2 * a, b + a

# Unrolling T(n) = 2 T(n / 2) + n for n = 16. After k substitutions there
# are 2^k copies of T(n / 2^k), and k * n steps were spent outside them.
n = 16
print()
print("k  copies  size  extra steps")
for k in range(5):
    print(f"{k}  {2**k:6}  {n // 2**k:4}  {k * n:11}")
# At k = 4 the size is 1: sixteen copies of T(1) = 1, and 4 * 16 extra.
print("T(16) =", 2**4 * 1 + 4 * 16)
```

```text
 k    a     b   the rule after k substitutions
 0    1     0   T(n) = 1 T(n-0) + 0
 1    2     1   T(n) = 2 T(n-1) + 1
 2    4     3   T(n) = 4 T(n-2) + 3
 3    8     7   T(n) = 8 T(n-3) + 7
 4   16    15   T(n) = 16 T(n-4) + 15
 5   32    31   T(n) = 32 T(n-5) + 31
 6   64    63   T(n) = 64 T(n-6) + 63

k  copies  size  extra steps
0       1    16            0
1       2     8           16
2       4     4           32
3       8     2           48
4      16     1           64
T(16) = 80
```

<!-- slide -->

```javascript
// Unrolling T(n) = 2 T(n - 1) + 1, the Tower of Hanoi rule. After k
// substitutions it reads T(n) = a T(n - k) + b. One more substitution
// replaces T(m) by 2 T(m - 1) + 1: a doubles, and b grows by the old a.
let a = 1;
let b = 0;
const pad = (x, width) => String(x).padStart(width);
console.log(" k    a     b   the rule after k substitutions");
for (let k = 0; k <= 6; k++) {
  const row = [pad(k, 2), pad(a, 4), pad(b, 5)].join(" ");
  console.log(row + `   T(n) = ${a} T(n-${k}) + ${b}`);
  [a, b] = [2 * a, b + a];
}

// Unrolling T(n) = 2 T(n / 2) + n for n = 16. After k substitutions there
// are 2^k copies of T(n / 2^k), and k * n steps were spent outside them.
const n = 16;
console.log();
console.log("k  copies  size  extra steps");
for (let k = 0; k < 5; k++) {
  const row = [pad(2 ** k, 6), pad(n / 2 ** k, 4), pad(k * n, 11)];
  console.log(`${k}  ` + row.join("  "));
}
// At k = 4 the size is 1: sixteen copies of T(1) = 1, and 4 * 16 extra.
console.log("T(16) =", 2 ** 4 * 1 + 4 * 16);
```

```text
 k    a     b   the rule after k substitutions
 0    1     0   T(n) = 1 T(n-0) + 0
 1    2     1   T(n) = 2 T(n-1) + 1
 2    4     3   T(n) = 4 T(n-2) + 3
 3    8     7   T(n) = 8 T(n-3) + 7
 4   16    15   T(n) = 16 T(n-4) + 15
 5   32    31   T(n) = 32 T(n-5) + 31
 6   64    63   T(n) = 64 T(n-6) + 63

k  copies  size  extra steps
0       1    16            0
1       2     8           16
2       4     4           32
3       8     2           48
4      16     1           64
T(16) = 80
```

````

The second table ends at 16 copies of T(1) and 4 levels of n steps each: 16 + 64 = 80, the number the last program printed for merge. The first table's pattern, a multiplier that doubles and a constant that is one less than it, is where the answer 2ⁿ − 1 comes from. The next paragraph proves it.

### Guess and check: induction

The other way is to guess the answer from the first values, and then prove it. The first values of Hanoi are 0, 1, 3, 7, 15, so the guess is T(n) = 2ⁿ − 1. To prove it: it is true for n = 0 (2⁰ − 1 = 0). If it is true for n − 1, then T(n) = 2T(n − 1) + 1 = 2(2ⁿ⁻¹ − 1) + 1 = 2ⁿ − 1, so it is true for n, and so for every n. The proof is the last step of the table above, written for any n. A guess without the proof is not an answer: check at least that the rule, put into the guess, gives the guess back.

A note on the numbers. The tables use n = 16, a power of 2, because halving then ends exactly at 1. For other n, `n // 2` rounds down and the totals move a little, but the growth is the same.

## Recursion trees: add up the levels

Unrolling is algebra. The same sum can be seen as a picture. Draw the **tree of calls**: the first call is the root, and each call has the calls it makes below it. Write on each box the work that call does outside its own calls. The total is the sum of every box, and it is easier to add a level at a time: the boxes on one level are the same size when the shrinking is regular, so a level costs (the calls on it) × (the work in each).

For T(n) = 2T(n / 2) + n and n = 8, the sizes on the tree are 8, then 4 and 4, then four 2s, then eight 1s:

```mermaid
flowchart TD
  r["8: work 8"] --> a["4: work 4"]
  r --> b["4: work 4"]
  a --> a1["2: work 2"]
  a --> a2["2: work 2"]
  b --> b1["2: work 2"]
  b --> b2["2: work 2"]
  a1 --> a11["1"]
  a1 --> a12["1"]
  a2 --> a21["1"]
  a2 --> a22["1"]
  b1 --> b11["1"]
  b1 --> b12["1"]
  b2 --> b21["1"]
  b2 --> b22["1"]
```

The levels cost 8, 2 × 4 = 8, 4 × 2 = 8 and 8 × 1 = 8. Every level costs n, and the tree has log₂ n + 1 levels (here 4), so the total is n (log₂ n + 1): 32 for n = 8. The program below writes the idea down for three rules at n = 16, with the number of calls and the size of each, a level at a time.

<!-- play: tree-levels -->
````carousel

```python
# The tree of calls, one level at a time. A level has `calls` calls, each
# of size `size`, and each does work(size) steps of its own.
def levels(n, branches, work):
    rows = []
    calls, size = 1, n
    while size >= 1:
        rows.append((calls, size, calls * work(size)))
        calls, size = calls * branches, size // 2
    return rows


shapes = [
    ("2T(n/2) + n", 2, lambda size: size),
    ("2T(n/2) + 1", 2, lambda size: 1),
    ("T(n/2) + n", 1, lambda size: size),
]
for name, branches, work in shapes:
    rows = levels(16, branches, work)
    print(name)
    for calls, size, total in rows:
        print(f"  {calls:2} call(s) of size {size:2}: {total:2} steps")
    print("  all levels:", sum(total for _, _, total in rows))
```

```text
2T(n/2) + n
   1 call(s) of size 16: 16 steps
   2 call(s) of size  8: 16 steps
   4 call(s) of size  4: 16 steps
   8 call(s) of size  2: 16 steps
  16 call(s) of size  1: 16 steps
  all levels: 80
2T(n/2) + 1
   1 call(s) of size 16:  1 steps
   2 call(s) of size  8:  2 steps
   4 call(s) of size  4:  4 steps
   8 call(s) of size  2:  8 steps
  16 call(s) of size  1: 16 steps
  all levels: 31
T(n/2) + n
   1 call(s) of size 16: 16 steps
   1 call(s) of size  8:  8 steps
   1 call(s) of size  4:  4 steps
   1 call(s) of size  2:  2 steps
   1 call(s) of size  1:  1 steps
  all levels: 31
```

<!-- slide -->

```javascript
// The tree of calls, one level at a time. A level has `calls` calls, each
// of size `size`, and each does work(size) steps of its own.
function levels(n, branches, work) {
  const rows = [];
  let calls = 1;
  let size = n;
  while (size >= 1) {
    rows.push([calls, size, calls * work(size)]);
    calls *= branches;
    size = Math.floor(size / 2);
  }
  return rows;
}

const shapes = [
  ["2T(n/2) + n", 2, (size) => size],
  ["2T(n/2) + 1", 2, () => 1],
  ["T(n/2) + n", 1, (size) => size],
];
for (const [name, branches, work] of shapes) {
  const rows = levels(16, branches, work);
  console.log(name);
  for (const [calls, size, total] of rows) {
    const pad = (x) => String(x).padStart(2);
    const [c, s, t] = [calls, size, total].map(pad);
    console.log(`  ${c} call(s) of size ${s}: ${t} steps`);
  }
  console.log("  all levels:", rows.reduce((sum, row) => sum + row[2], 0));
}
```

```text
2T(n/2) + n
   1 call(s) of size 16: 16 steps
   2 call(s) of size  8: 16 steps
   4 call(s) of size  4: 16 steps
   8 call(s) of size  2: 16 steps
  16 call(s) of size  1: 16 steps
  all levels: 80
2T(n/2) + 1
   1 call(s) of size 16:  1 steps
   2 call(s) of size  8:  2 steps
   4 call(s) of size  4:  4 steps
   8 call(s) of size  2:  8 steps
  16 call(s) of size  1: 16 steps
  all levels: 31
T(n/2) + n
   1 call(s) of size 16: 16 steps
   1 call(s) of size  8:  8 steps
   1 call(s) of size  4:  4 steps
   1 call(s) of size  2:  2 steps
   1 call(s) of size  1:  1 steps
  all levels: 31
```

````

The three trees are the three things that can happen to the levels:

| Level costs going down | Who pays | Example | Total for n = 16 |
|---|---|---|---|
| shrink (16, 8, 4, 2, 1) | the top | T(n / 2) + n | 31, about 2n |
| stay the same (16, 16, 16, 16, 16) | every level | 2T(n / 2) + n | 80, n log₂ n + n |
| grow (1, 2, 4, 8, 16) | the bottom | 2T(n / 2) + 1 | 31, about 2n |

In the first, the root's work is more than all the rest together, so the cost is about the root's. In the second, every level costs the same, and the cost is that times the number of levels. In the third, the bottom level, which is one call per item, costs as much as everything above it, so the cost is about the number of leaves. Hanoi is the third kind, and an extreme one: the levels cost 1, 2, 4, …, 2ⁿ⁻¹, and the bottom is about half the total.

These are the three cases of the **master theorem**, which solves rules of the form T(n) = aT(n / b) + f(n): a calls, each on a size n / b, and f(n) work outside. Wikipedia's article describes the first case as a recursion tree that is leaf-heavy, the last as root-heavy, and gives binary search (T(n / 2) + 1, O(log n)) and merge sort (2T(n / 2) + n, O(n log n)) as examples of the middle one. The theorem does not cover every recurrence (the article says that, and names a more general method). The tree method does cover them, if you can add the levels, and it shows why the answer is what it is.

## A sequence defined by a recurrence

The same equation can define a list of numbers. Take f(0) = 0, f(1) = 1, f(2) = 1, and for n ≥ 3

f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n.

So f(3) = 1 + 1 + 0 + 3 = 5, f(4) = 5 + 1 + 1 + 4 = 11, f(5) = 11 + 5 + 1 + 5 = 22. Computing f(n) straight from the rule is a recursion with three calls, and its own cost is a recurrence, T(n) = T(n − 1) + T(n − 2) + T(n − 3) + 1, the sibling of the Fibonacci one in the table. It grows by a factor of about 1.84 for each step of n. The loop keeps the three last terms and walks up: n steps and three numbers, and with a remainder at each step the numbers stay small, so n can be a million.

````carousel

```python
# A sequence given by a rule: f(0) = 0, f(1) = 1, f(2) = 1, and for n >= 3
#   f(n) = f(n - 1) + f(n - 2) + f(n - 3) + n
calls = 0


# Straight from the rule. `calls` counts how many times it runs.
def slow(n):
    global calls
    calls += 1
    if n <= 2:
        return [0, 1, 1][n]
    return slow(n - 1) + slow(n - 2) + slow(n - 3) + n


# The same rule with a loop: keep the last three terms, and walk up.
def fast(n, mod):
    if n <= 2:
        return [0, 1, 1][n] % mod
    a, b, c = 0, 1, 1
    for i in range(3, n + 1):
        a, b, c = b, c, (a + b + c + i) % mod
    return c


MOD = 1_000_000_007
print("  n   f(n)   calls by the rule   loop")
for n in (3, 4, 5, 10, 15, 20, 25):
    calls = 0
    value = slow(n)
    print(f"{n:3} {value:6} {calls:19} {fast(n, MOD):6}")

print("f(1000000) mod 1000000007 =", fast(1_000_000, MOD))
```

```text
  n   f(n)   calls by the rule   loop
  3      5                   4      5
  4     11                   7     11
  5     22                  13     22
 10    547                 289    547
 15  11642                6094  11642
 20 245239              128287 245239
 25 5162451             2700421 5162451
f(1000000) mod 1000000007 = 588894068
```

<!-- slide -->

```javascript
// A sequence given by a rule: f(0) = 0, f(1) = 1, f(2) = 1, and for n >= 3
//   f(n) = f(n - 1) + f(n - 2) + f(n - 3) + n
let calls = 0;

// Straight from the rule. `calls` counts how many times it runs.
function slow(n) {
  calls += 1;
  if (n <= 2) return [0, 1, 1][n];
  return slow(n - 1) + slow(n - 2) + slow(n - 3) + n;
}

// The same rule with a loop: keep the last three terms, and walk up.
function fast(n, mod) {
  if (n <= 2) return [0, 1, 1][n] % mod;
  let [a, b, c] = [0, 1, 1];
  for (let i = 3; i <= n; i++) [a, b, c] = [b, c, (a + b + c + i) % mod];
  return c;
}

const MOD = 1_000_000_007;
console.log("  n   f(n)   calls by the rule   loop");
for (const n of [3, 4, 5, 10, 15, 20, 25]) {
  calls = 0;
  const value = slow(n);
  const cells = [n, value, calls, fast(n, MOD)];
  const widths = [3, 6, 19, 6];
  console.log(cells.map((c, i) => String(c).padStart(widths[i])).join(" "));
}

console.log("f(1000000) mod 1000000007 =", fast(1_000_000, MOD));
```

```text
  n   f(n)   calls by the rule   loop
  3      5                   4      5
  4     11                   7     11
  5     22                  13     22
 10    547                 289    547
 15  11642                6094  11642
 20 245239              128287 245239
 25 5162451             2700421 5162451
f(1000000) mod 1000000007 = 588894068
```

````

The column of calls is the lesson. For n = 25 the rule makes 2,700,421 calls to get a number the loop finds in 23 steps. Each step of n multiplies the calls by about 1.84: 128,287 calls for n = 20 and 2,700,421 for n = 25 is a factor of 21 in 5 steps. A recursion written from a rule is the right way to understand it and the wrong way to compute it. You have two cures from Recursion 1 and this lecture: write the answers down as you find them (memoisation, which makes n calls), or walk up from the base with a loop (n steps, and the memory of the last three terms). The loop is the one to prefer when the rule only looks back a fixed number of terms.

## Which method?

| You have | Do this |
|---|---|
| a recursive function and you want its cost | read the three things off its code and write T(n) |
| T(n) = T(n − 1) + something | unroll: it is the sum of the somethings |
| T(n) = aT(n / b) + f(n) | draw the levels: a, b and f tell you which of the three trees it is |
| a guess for T(n) | put it into the rule and check; then prove it by induction |
| a sequence given by a rule | a loop that keeps the last few terms, with a remainder if the numbers are huge |
| the same call appears again and again in the tree | write the answers down (memoisation), or find a closed form |

## A recipe, extended

Recursion 2 added two things to the six steps of Recursion 1: choose how the input shrinks, and count with a counter. A third:

- **Write the recurrence before you run anything.** Three numbers: the calls, their size, and the work outside them. Then solve it, or add the levels, and check it against a counter on a small n. A recurrence that does not match the counter has a mistake in the code or in the rule, and both are worth knowing.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Reading a recurrence | Count the calls, their size and the work outside | Count the lines of code |
| Subtracting or dividing | n − 1 means a deep tree, n / 2 a shallow one | Treating them as the same |
| Two calls | Look at their sizes: two calls on n / 2 cost about n, two calls on n − 1 cost 2ⁿ | Assuming two calls always cost twice one |
| The base case | Write it with its cost: T(1) = 1 | Leaving it out: the totals are wrong by n, and the growth is right |
| Solving | Unroll, or add the levels, and check with a counter | Trusting a pattern from two values |
| Hanoi for large n | Say 2ⁿ − 1 and stop: nobody lists 2⁶⁴ moves | Printing the moves |
| A sequence defined by a rule | A loop with the last few terms | The recursion the rule is written as |
| A huge term | Take the remainder at each step | The whole number, which has millions of digits |
| Powers of two in the examples | n halves exactly, so the sums are clean | Assuming n is a power of two in your own code: floor it |

## Cheat sheet

| When you see | Think |
|---|---|
| "Move n things, one at a time, with a rule" | move n − 1 out of the way, move one, move n − 1 back: 2ⁿ − 1 |
| Cost T(n) = 2T(n − 1) + 1 | 2ⁿ − 1 |
| Cost T(n) = T(n − 1) + n | n(n + 1) / 2 |
| Cost T(n) = T(n / 2) + 1 | log₂ n + 1 |
| Cost T(n) = 2T(n / 2) + n | n log₂ n + n |
| Cost T(n) = 2T(n / 2) + 1, or T(n / 2) + n | about 2n |
| "The nth term of a sequence defined by …" | a loop over the last few terms, with a remainder |
| Which disk moves at move k | 1 + the number of zeros at the end of k in binary |

```mermaid
flowchart TD
  C["A recursive function"] --> Q["Write T(n):<br>calls, size, outside work"]
  Q --> W{"How does the<br>size shrink?"}
  W -->|"by a step: n - 1"| S["Unroll: sum the work,<br>or 2^n if two calls"]
  W -->|"by a factor: n / 2"| L["Add the levels of the tree"]
  L --> K{"Level costs<br>going down?"}
  K -->|"shrink"| R["The top pays"]
  K -->|"stay level"| E["Every level pays:<br>work x log n"]
  K -->|"grow"| B["The bottom pays:<br>about the leaves"]
  S --> V["Check with a counter<br>on a small n"]
  R --> V
  E --> V
  B --> V
```

## Real-world examples

- **Binary search and merge sort.** Wikipedia's article on the master theorem gives both as worked examples: binary search is T(n) = T(n / 2) + O(1), O(log n), and merge sort is T(n) = 2T(n / 2) + O(n), O(n log n). Algorithms that split a problem into parts are analysed with recurrences like these.
- **Counting the calls of a naive Fibonacci.** The recurrence T(n) = T(n − 1) + T(n − 2) + 1 is the reason the Fibonacci recursion of Recursion 1 needs memoisation: 3,193 calls for n = 16.
- **The Gray code.** The reflected Gray code of the last lecture and the Hanoi moves share one rule: the bit that changes, and the disk that moves, at step k are the lowest 1 bit of k. Position sensors that read a Gray code use the one-bit-at-a-time property.
- **Sequences with a rule.** Fibonacci numbers and their cousins, such as the sequence of this lecture, are defined by a recurrence, and a loop that keeps the last few terms is the usual way to compute them, with a remainder when the numbers are large.

## Practice

### 1. Count a small tower

How many moves, how many calls and how deep does `hanoi` go for 5 disks?

<details>
<summary>Answer</summary>

**31** moves (2⁵ − 1), **63** calls (2⁶ − 1) and a depth of **6** (n + 1). The table for 1 to 10 disks shows the same row.

</details>

### 2. Which disk?

Which disk moves on move number 12? On move 24? On move 40? What is the biggest disk of a 6-disk tower, and at which move does it move?

<details>
<summary>Answer</summary>

12 is 1100 in binary, with two zeros at the end: disk **3**. 24 is 11000, three zeros: disk **4**. 40 is 101000, three zeros: disk **4**. The biggest disk of 6 is disk 6, with five zeros: move number **32**, the middle one of the 63.

</details>

### 3. Read the recurrence

What is T(n), the number of steps, of these two functions? Name the shape.

```text
def f(n):                         def g(n):
    if n <= 1: return                 if n <= 1: return
    f(n // 2)                         g(n - 1)
    f(n // 2)                         for i in range(5): do_something()
    for i in range(n): do_something()
```

<details>
<summary>Answer</summary>

`f` makes 2 calls on n / 2 and does n steps outside them: **T(n) = 2T(n / 2) + n**, the merge shape, every level costs n, **n log₂ n** in all. `g` makes 1 call on n − 1 and does 5 steps outside it: **T(n) = T(n − 1) + 5**, which is 5 per call and n calls, about **5n**: linear.

</details>

### 4. Unroll by hand

Unroll T(n) = T(n − 1) + n, with T(1) = 1, and say what T(16) is.

<details>
<summary>Answer</summary>

T(n) = T(n − 1) + n = T(n − 2) + (n − 1) + n = … = 1 + 2 + … + n = **n(n + 1) / 2**. T(16) = 16 × 17 / 2 = **136**, as in the table. It is the shape of slicing the rest of a list at every call, and it is quadratic.

</details>

### 5. Add the levels

A recursion on n items makes 3 calls on n / 3 items and does n steps outside them. For n = 27 write the levels and the total.

<details>
<summary>Answer</summary>

The sizes are 27, 9, 3, 1, with 1, 3, 9 and 27 calls. Each level costs calls × size = 27, so the levels are 27, 27, 27, 27: **108** in all. It is the "every level pays" kind, with log₃ 27 + 1 = 4 levels, and its general form is n log₃ n + n.

</details>

### 6. Which kind of tree?

For each rule say whether the top, every level or the bottom pays: (a) T(n) = T(n / 2) + n, (b) T(n) = 2T(n / 2) + n, (c) T(n) = 2T(n / 2) + 1.

<details>
<summary>Answer</summary>

(a) The levels cost n, n / 2, n / 4 and so on: they shrink, so the **top pays**, about 2n. (b) Every level costs n: **every level pays**, n log₂ n. (c) The levels cost 1, 2, 4, …, n: they grow, so the **bottom pays**, about 2n.

</details>

### 7. The sequence

With f(0) = 0, f(1) = 1, f(2) = 1 and f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n, what is f(6)?

<details>
<summary>Answer</summary>

f(3) = 5, f(4) = 11, f(5) = 22, and f(6) = 22 + 11 + 5 + 6 = **44**. The loop gives the same value, and it takes 4 steps from f(2).

</details>

## Project: a recurrence lab

1. Write a function `cost(rule, n)` that takes a recurrence as a Python function (calls, size, outside work) and returns the sum of the levels of its tree. Test it on the eight rules of this lecture against the closed forms, for n = 2, 4, 8, 16 and 32.
2. Count the moves of Hanoi on a line: three pegs, but a disk may only move to a neighbouring peg (A to B, B to C, B to A, C to B). Write the recursion, count its moves for 1 to 8 disks, and find the closed form by looking at the numbers and then proving it by induction.
3. Make the iterative Hanoi print the pegs after every move for 4 disks, and compare the picture with the recursion's. Then check, for the first 100,000 steps, that the bit that changes between the Gray codes of k − 1 and k is the lowest set bit of k.
4. Write the sequence of this lecture three ways: the plain recursion, with a dictionary of answers, and with the loop. Measure the number of calls of each for n = 10, 20 and 25, and check that the three agree up to n = 30.
5. A sorting step splits n items around a pivot and looks at every item once. Write the recurrence for the worst split (one side empty) and for the best (two halves), draw both trees and add the levels: n(n + 1) / 2 against n log₂ n + n.
6. A challenge: with 4 pegs the shortest solution is shorter than 2ⁿ − 1. Find the shortest solutions for 1 to 6 disks by a breadth-first search over the states (the peg of each disk), and compare them with 2ⁿ − 1.

## Interview questions

> [!interview] "Solve the Tower of Hanoi, and say how many moves it takes."
> To move n disks from A to C using B: move n − 1 disks from A to B, move disk n from A to C, move n − 1 disks from B to C. The base case is zero disks. The moves satisfy T(n) = 2T(n − 1) + 1, which is 2ⁿ − 1, and that is the minimum: the biggest disk can only move when the other n − 1 are on the spare peg, which takes T(n − 1) moves before and T(n − 1) after. The recursion is n + 1 deep, so the memory is small and the time is exponential.

> [!interview] "What is a recurrence relation, and how do you solve one?"
> It is an equation for the cost of a recursion in terms of its cost on smaller inputs, such as T(n) = 2T(n / 2) + n. Read it from the code: the number of calls, their size and the work outside them. Solve it by unrolling (substitute the rule into itself until the base case), by drawing the tree and adding the levels, or by guessing and proving by induction. The master theorem gives the answer directly for T(n) = aT(n / b) + f(n).

> [!interview] "What is the time of merge sort, and why?"
> T(n) = 2T(n / 2) + n: two calls on halves and a merge that touches n items. The tree has log₂ n + 1 levels and every level costs n, so the total is n log₂ n + n, which is O(n log n). The extra memory is for the merge, and the stack is only log n deep.

> [!interview] "Why is the naive recursive Fibonacci slow, and what do you do?"
> T(n) = T(n − 1) + T(n − 2) + 1 makes about two calls per call and the same subproblems appear many times, so the number of calls grows exponentially: 3,193 for n = 16. Write the answers down (memoisation) so each is computed once, or walk up from the base with a loop that keeps the last two terms: n steps and constant memory.

> [!interview] "Find the nth term of a sequence defined by a recurrence of the last three terms, for a very large n."
> Do not recurse: the rule makes about 1.84ⁿ calls. Keep the last three terms in three variables and loop up to n, taking the remainder at each step, so it takes n steps and constant memory. For an n as large as 10¹⁸, write the step as a matrix and raise it to a power by halving the exponent, the idea of Recursion 2.

## Quiz

1. How many moves does the recursive Hanoi solution make for 5 disks?
   - A) 10
   - B) 25
   - C) 31
   - D) 32
2. Which disk moves on move number 12 of a Hanoi solution? (12 is 1100 in binary.)
   - A) disk 1
   - B) disk 2
   - C) disk 3
   - D) disk 4
3. Which recurrence gives the number of moves T(n) for n disks?
   - A) T(n) = T(n − 1) + 1
   - B) T(n) = 2T(n − 1) + 1
   - C) T(n) = 2T(n / 2) + 1
   - D) T(n) = T(n − 1) + T(n − 2)
4. A recursion makes two calls on half the input and does n steps outside them. For n = 16 its tree has 5 levels. What does it cost?
   - A) 16 steps on each level, 80 in all
   - B) 16, 8, 4, 2 and 1 steps: 31 in all
   - C) 1, 2, 4, 8 and 16 steps: 31 in all
   - D) 16 steps on each level, 256 in all
5. Which of these has a tree whose level costs grow going down, so that the bottom pays?
   - A) T(n) = T(n / 2) + n
   - B) T(n) = 2T(n / 2) + n
   - C) T(n) = 2T(n / 2) + 1
   - D) T(n) = T(n / 2) + 1
6. With f(0) = 0, f(1) = 1, f(2) = 1 and f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n, what is f(4)?
   - A) 5
   - B) 11
   - C) 10
   - D) 9

<details>
<summary>Show Answer Key</summary>

1. **C**: 2⁵ − 1 = 31. The recurrence is T(n) = 2T(n − 1) + 1.
2. **C**: 12 = 1100 has two zeros at the end, so disk 2 + 1 = 3.
3. **B**: the solution moves n − 1 disks, then one, then n − 1 disks again. A is a single peel, C is a halving, D is Fibonacci.
4. **A**: sizes 16, 8, 4, 2, 1 with 1, 2, 4, 8, 16 calls: every level costs 16, and 5 × 16 = 80.
5. **C**: its levels cost 1, 2, 4, 8, 16. A shrinks (the top pays), B stays level, D costs 1 on each of its levels.
6. **B**: f(3) = 1 + 1 + 0 + 3 = 5, and f(4) = 5 + 1 + 1 + 4 = 11.

</details>

For more practice, take the full quiz set [Recurrences, recursion trees and Tower of Hanoi](/practice/quiz/recurrences-recursion-trees-and-tower-of-hanoi/) (16 questions).

## Glossary

- **Tower of Hanoi:** the puzzle of moving n disks between three pegs, one at a time, never a disk onto a smaller one. The shortest solution has 2ⁿ − 1 moves and is unique.
- **Recurrence relation:** an equation that gives a value, or a cost, in terms of the values for smaller inputs, such as T(n) = 2T(n − 1) + 1.
- **Closed form:** a formula in n with no recursion, such as 2ⁿ − 1.
- **Solving a recurrence:** finding its closed form.
- **Unrolling (repeated substitution):** putting a recurrence into itself again and again until the base case shows, and reading off the pattern.
- **Induction:** proving a formula for every n by proving it for the first n and proving that, if it holds for n − 1, it holds for n.
- **Recursion tree:** the tree of calls, with the work each call does outside its own calls written on it. Its levels are added to give the total.
- **Level cost:** the number of calls on a level times the work in each.
- **Root-heavy, leaf-heavy:** a tree whose level costs shrink going down (the top pays) or grow (the bottom pays).
- **Master theorem:** the solution of T(n) = aT(n / b) + f(n) for the three cases of the level costs.
- **Lowest set bit:** the lowest 1 in the binary form of a number. `k & -k` keeps only it.

## Practice problems for this lecture

The problem map sets 2 coding problems for this lecture's day. Both are new on the site:

| Problem | Level | |
|---|---|---|
| Another Sequence Problem: the nth term of f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n, modulo 1,000,000,007 | Beginner | [Solve it now](/practice/code/another-sequence-problem/) |
| Tower of Hanoi: the moves for n disks | Intermediate | [Solve it now](/practice/code/tower-of-hanoi/) |

A judge cannot tell a recursion from a loop, so the tests check the answers only. For the sequence write the loop; for Hanoi write the recursion first, then check it against the rule for the disk that moves. For a practice quiz on recurrences and recursion trees, take [Recurrences, recursion trees and Tower of Hanoi](/practice/quiz/recurrences-recursion-trees-and-tower-of-hanoi/) (16 questions).

## Go deeper on the site

- [Recursion 1](../06-recursion-1/README.md): the base case, the call stack and the Fibonacci tree
- [Recursion 2](../07-recursion-2/README.md): peeling and halving, the six shapes, the Gray code
- [Subsets](../09-subsets/README.md): the next lecture of the track
- [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md): binary, and the lowest set bit
- [Time Complexity 2](../../02-problem-solving-foundations-1/05-time-complexity-2/README.md): the call stack as memory
- The [problem map](/practice/problem-map/#lecture-24): this lecture's place in the program

## Further reading & sources

- [Tower of Hanoi](https://en.wikipedia.org/wiki/Tower_of_Hanoi) (Wikipedia) - the puzzle, Lucas's presentation of it in 1883, the legend of the 64 disks and its 585 billion years at a move a second, the 2ⁿ − 1 minimum and the uniqueness of the shortest solution, and the link between the disk that moves and the bits of the move number and the Gray code.
- [Recurrence relation](https://en.wikipedia.org/wiki/Recurrence_relation) (Wikipedia) - the definition, the Fibonacci and factorial examples, the use of recurrences to describe the running time of an algorithm that splits a problem into subproblems, and what solving one means: a closed form.
- [Master theorem (analysis of algorithms)](https://en.wikipedia.org/wiki/Master_theorem_(analysis_of_algorithms)) (Wikipedia) - T(n) = aT(n / b) + f(n), the three cases (leaf-heavy, comparable, root-heavy), binary search and merge sort as examples, and the recurrences it does not cover.
- [Gray code](https://en.wikipedia.org/wiki/Gray_code) (Wikipedia) - the reflected binary code of the last lecture, which the Hanoi moves follow.

## Next
