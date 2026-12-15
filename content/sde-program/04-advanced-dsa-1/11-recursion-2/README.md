# Recursion 2

<!-- hero: recursion -->
**Track 04: Advanced DSA 1 · Lecture 41 of 182 · Day 42** · Prerequisites: [Recursion 1](../10-recursion-1/README.md) (lecture 40): counting the calls and halving; [Recursion 3](../../03-problem-solving-foundations-2/08-recursion-3/README.md) (lecture 24): the Tower of Hanoi and its recurrence; [Recursion 2](../../03-problem-solving-foundations-2/07-recursion-2/README.md) (lecture 23): the Gray code and the kth symbol; [Bit Manipulation 1](../08-bit-manipulation-1/README.md) (lecture 38): XOR and shifts, and `d & -d` from [lecture 6](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md)

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/11-recursion-2.pdf) (6 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Tower of Hanoi:** the fewest moves for n disks is `2^n - 1` (a search over all `3^n` positions confirms it for n up to 8), and the recursion that finds them is one line of idea: move n − 1 disks aside, move the biggest, move n − 1 back. It makes `2^(n+1) - 1` calls.
> 2. **The disk that moves at move k** is `1 +` the number of zeros at the end of k in binary, the bit length of `k & -k`. Move 1,000,000 of 20 disks moves disk 7, found without the other 999,999 moves.
> 3. **Gray code:** of the 5,040 orders of 0 to 7, 18 change one bit at a time. The reflected one is the code of n − 1 bits, then the same list backwards with a leading 1: `2^n` numbers. The code of i is the single formula `i ^ (i >> 1)`, and the bit that changes from i − 1 to i is again the number of zeros at the end of i.
> 4. **Kth symbol:** place k of row n is the place `(k + 1) // 2` of row n − 1, kept when k is odd and flipped when k is even. That is n calls for any k; unrolled, it is the **parity of the number of 1 bits of k − 1**, with no loop and no n.
> 5. **One pattern:** write the recursion, look at which part of it depends on the bits of the index, and unroll it. All three problems of the day end in the same ruler of zeros at the end of a number.

## Roadmap

Lectures 23 and 24 taught these three problems as recursions, and mentioned the bit tricks at the end. This lecture turns it around. Each problem starts from the slow way (a search over all positions, all orders, a whole row of symbols), then the **recursion** that is the idea of the problem, then **a formula** that follows from looking at the bits of the index: which disk moves, which Gray code comes at i, which symbol is at place k. The same small fact, the number of zeros at the end of a number, turns up in the first two.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

All three problems of the day are on the site already: [Tower of Hanoi](/practice/code/tower-of-hanoi/), [Gray Code](/practice/code/gray-code/) and [Kth Symbol](/practice/code/kth-symbol/). The map gives a one-line description of each and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- write the Tower of Hanoi recursion, count its moves and calls, and say which disk moves at move k without making the others
- build the reflected Gray code by recursion, and write the code of i as `i ^ (i >> 1)`
- find the kth symbol of a row that is far too long to build, by asking the place above, and then by counting 1 bits
- say what each of these costs, and what removes the waste

> [!key] Hanoi needs `2^n - 1` moves, and the disk of move k is the bit length of `k & -k`. The reflected Gray code of n bits is the code of n − 1 bits followed by its mirror image with a leading 1, and the code of i is `i ^ (i >> 1)`. Place k of a row is the place `(k + 1) // 2` above it, flipped when k is even, which unrolls to the parity of the 1 bits of k − 1. In each, the recursion is the idea, and the bits of the index unroll it into a formula.

## A puzzle: the combination lock

A lock has three wheels, each showing 0 or 1, so it has 8 settings, 000 to 111. You want to **try every setting**, turning **one wheel at a time** (turning two wheels at once could pass through a setting you did not mean to test). Starting at 000, in which order do you try the settings, and which wheel do you turn at each step?

One way: 000, 001, 011, 010, 110, 111, 101, 100. Turn the right wheel, then the middle one, then the right one again, then the left one, then the right, the middle, the right. The wheel to turn goes **1, 2, 1, 3, 1, 2, 1**, counting from the right. That list is the same one that the Tower of Hanoi moves its disks in, and the order of the settings is a **Gray code**. The two problems, and the third one of the day, are the same pattern seen three times.

## Tower of Hanoi

[Tower of Hanoi](/practice/code/tower-of-hanoi/) has three pegs and n disks of different sizes, numbered from 1 (the smallest) to n. All the disks start on peg 1, the biggest at the bottom. A move takes the top disk of one peg to another peg, never onto a smaller disk. The problem asks for the shortest list of moves, each `(disk, from_peg, to_peg)`, that carries the disks to peg 3, for n up to 12.

### By hand

Move 2 disks from peg 1 to peg 3. What are the moves? And for 3 disks, how many?

<details>
<summary>Answer</summary>

For 2 disks: **(1, 1, 2), (2, 1, 3), (1, 2, 3)**: the small disk aside, the big one across, the small one back on top. For 3 disks there are **7** moves: (1, 1, 3), (2, 1, 2), (1, 3, 2), (3, 1, 3), (1, 2, 1), (2, 2, 3), (1, 1, 3).

</details>

### Step 1: search every position

A position says on which peg each disk is, so there are 3ⁿ of them. A breadth-first search from the start, one move at a time, finds the goal in the fewest moves.

````carousel

```python
# Step 1, the slow way: Tower of Hanoi. n disks on three pegs, a move takes
# the top disk of one peg to another peg, never onto a smaller disk.
# What is the fewest moves from peg 1 to peg 3? Search every position:
# a position says on which peg each disk is, and a breadth-first search
# from the start finds the goal in the fewest moves. We count the
# positions seen (there are 3^n of them).
from collections import deque


def hanoi_search(n):
    start, goal = (0,) * n, (2,) * n
    seen = {start}
    queue = deque([(start, 0)])
    while queue:
        state, moves = queue.popleft()
        if state == goal:
            return moves, len(seen)
        for disk in range(n):
            if any(state[s] == state[disk] for s in range(disk)):
                continue
            for peg in range(3):
                if peg == state[disk]:
                    continue
                if any(state[s] == peg for s in range(disk)):
                    continue
                after = state[:disk] + (peg,) + state[disk + 1:]
                if after not in seen:
                    seen.add(after)
                    queue.append((after, moves + 1))


for n in range(1, 9):
    print(f"n = {n}: {hanoi_search(n)}")
print("n = 20: 3^20 = 3486784401 positions")
```

```text
n = 1: (1, 3)
n = 2: (3, 9)
n = 3: (7, 27)
n = 4: (15, 81)
n = 5: (31, 243)
n = 6: (63, 729)
n = 7: (127, 2187)
n = 8: (255, 6561)
n = 20: 3^20 = 3486784401 positions
```

<!-- slide -->

```javascript
// Step 1, the slow way: Tower of Hanoi. n disks on three pegs, a move takes
// the top disk of one peg to another peg, never onto a smaller disk.
// What is the fewest moves from peg 1 to peg 3? Search every position:
// a position says on which peg each disk is, and a breadth-first search
// from the start finds the goal in the fewest moves. We count the
// positions seen (there are 3^n of them).
function hanoiSearch(n) {
  const start = new Array(n).fill(0).join("");
  const goal = new Array(n).fill(2).join("");
  const seen = new Set([start]);
  const queue = [[start, 0]];
  for (let head = 0; head < queue.length; head++) {
    const [state, moves] = queue[head];
    if (state === goal) return `(${moves}, ${seen.size})`;
    for (let disk = 0; disk < n; disk++) {
      const on = state[disk];
      if (state.slice(0, disk).includes(on)) continue;
      for (let peg = 0; peg < 3; peg++) {
        if (String(peg) === on) continue;
        if (state.slice(0, disk).includes(String(peg))) continue;
        const after = state.slice(0, disk) + peg + state.slice(disk + 1);
        if (!seen.has(after)) {
          seen.add(after);
          queue.push([after, moves + 1]);
        }
      }
    }
  }
}

for (let n = 1; n <= 8; n++) console.log(`n = ${n}: ${hanoiSearch(n)}`);
console.log("n = 20: 3^20 = 3486784401 positions");
```

```text
n = 1: (1, 3)
n = 2: (3, 9)
n = 3: (7, 27)
n = 4: (15, 81)
n = 5: (31, 243)
n = 6: (63, 729)
n = 7: (127, 2187)
n = 8: (255, 6561)
n = 20: 3^20 = 3486784401 positions
```

````

It is right, and it shows two numbers: the fewest moves are 1, 3, 7, 15, 31, ... which is **2ⁿ − 1** (Wikipedia states that this is the minimum), and the search has to look at all 3ⁿ positions: 6,561 for 8 disks and 3,486,784,401 for 20.

### Step 2: the recursion

To move k disks from a peg to another, the biggest disk has to move once, with nothing on it and nothing on the peg it goes to. So move the k − 1 smaller disks out of the way onto the **spare** peg, move the biggest, and move the k − 1 disks back on top. The **base case** is 0 disks: there is nothing to do. The roles of the pegs change in the two recursive calls.

<!-- play: hanoi-moves -->
````carousel

```python
# Step 2: the recursion. To move k disks from a peg to another, move the
# k - 1 smaller disks out of the way onto the spare peg, move the biggest
# disk, and move the k - 1 disks back on top. The base case is 0 disks:
# nothing to do. A move is (disk, from, to), the disks numbered from 1
# (the smallest) and the pegs 1, 2 and 3. We count the moves and the
# calls. Step 1 is the check: the fewest moves, and every move legal.
calls = 0


def hanoi(n, source=1, target=3, spare=2, moves=None):
    global calls
    calls += 1
    if moves is None:
        moves = []
    if n == 0:
        return moves
    hanoi(n - 1, source, spare, target, moves)
    moves.append((n, source, target))
    hanoi(n - 1, spare, target, source, moves)
    return moves


def replay(n, moves):
    pegs = {1: list(range(n, 0, -1)), 2: [], 3: []}
    for disk, source, target in moves:
        assert pegs[source] and pegs[source][-1] == disk, "not the top disk"
        assert not pegs[target] or pegs[target][-1] > disk, "onto a smaller"
        pegs[target].append(pegs[source].pop())
    return pegs[3] == list(range(n, 0, -1)) and not pegs[1] and not pegs[2]


print("3 disks:", hanoi(3))
for n in (1, 2, 5, 10):
    calls = 0
    moves = hanoi(n)
    print(f"n = {n}: {len(moves)} moves, {calls} calls")
print("n = 30: 1073741823 moves, and so a billion lines to print")
print("all moves legal and the goal reached, n up to 12:",
      all(replay(n, hanoi(n)) for n in range(1, 13)))
print("moves = 2^n - 1 for n up to 12:",
      all(len(hanoi(n)) == 2**n - 1 for n in range(1, 13)))
```

```text
3 disks: [(1, 1, 3), (2, 1, 2), (1, 3, 2), (3, 1, 3), (1, 2, 1), (2, 2, 3), (1, 1, 3)]
n = 1: 1 moves, 3 calls
n = 2: 3 moves, 7 calls
n = 5: 31 moves, 63 calls
n = 10: 1023 moves, 2047 calls
n = 30: 1073741823 moves, and so a billion lines to print
all moves legal and the goal reached, n up to 12: True
moves = 2^n - 1 for n up to 12: True
```

<!-- slide -->

```javascript
// Step 2: the recursion. To move k disks from a peg to another, move the
// k - 1 smaller disks out of the way onto the spare peg, move the biggest
// disk, and move the k - 1 disks back on top. The base case is 0 disks:
// nothing to do. A move is (disk, from, to), the disks numbered from 1
// (the smallest) and the pegs 1, 2 and 3. We count the moves and the
// calls. Step 1 is the check: the fewest moves, and every move legal.
let calls = 0;

function hanoi(n, source = 1, target = 3, spare = 2, moves = []) {
  calls += 1;
  if (n === 0) return moves;
  hanoi(n - 1, source, spare, target, moves);
  moves.push([n, source, target]);
  hanoi(n - 1, spare, target, source, moves);
  return moves;
}

function replay(n, moves) {
  const pegs = { 1: [], 2: [], 3: [] };
  for (let d = n; d >= 1; d--) pegs[1].push(d);
  for (const [disk, source, target] of moves) {
    const top = pegs[source][pegs[source].length - 1];
    if (top !== disk) throw new Error("not the top disk");
    const onto = pegs[target][pegs[target].length - 1];
    if (onto !== undefined && onto < disk) {
      throw new Error("onto a smaller");
    }
    pegs[target].push(pegs[source].pop());
  }
  const all = Array.from({ length: n }, (_, i) => n - i).join();
  return pegs[3].join() === all && !pegs[1].length && !pegs[2].length;
}

const one = (m) => `(${m.join(", ")})`;
const text = (moves) => "[" + moves.map(one).join(", ") + "]";
console.log("3 disks:", text(hanoi(3)));
for (const n of [1, 2, 5, 10]) {
  calls = 0;
  const moves = hanoi(n);
  console.log(`n = ${n}: ${moves.length} moves, ${calls} calls`);
}
console.log("n = 30: 1073741823 moves, and so a billion lines to print");
const yes = (flag) => (flag ? "True" : "False");
let legal = true;
let counted = true;
for (let n = 1; n <= 12; n++) {
  legal = legal && replay(n, hanoi(n));
  counted = counted && hanoi(n).length === 2 ** n - 1;
}
console.log("all moves legal and the goal reached, n up to 12:",
  yes(legal));
console.log("moves = 2^n - 1 for n up to 12:", yes(counted));
```

```text
3 disks: [(1, 1, 3), (2, 1, 2), (1, 3, 2), (3, 1, 3), (1, 2, 1), (2, 2, 3), (1, 1, 3)]
n = 1: 1 moves, 3 calls
n = 2: 3 moves, 7 calls
n = 5: 31 moves, 63 calls
n = 10: 1023 moves, 2047 calls
n = 30: 1073741823 moves, and so a billion lines to print
all moves legal and the goal reached, n up to 12: True
moves = 2^n - 1 for n up to 12: True
```

````

The 3-disk list is the one found by hand. The moves are 2ⁿ − 1 and the calls are **2^(n+1) − 1** (2,047 for 10 disks, and 1,023 moves). The check is step 1: the fewest moves are the same number, and a replay of every move for n up to 12 finds every disk on top and never on a smaller one, with all the disks on peg 3 at the end. For 30 disks there are over a billion moves, so there is nothing to print: the problem stops at 12.

### Step 3: which disk moves at move k

For 4 disks the disks moved are 1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1. The smallest disk moves at every odd move, disk 2 at the moves 2, 6, 10, ..., disk 3 at 4, 12, ..., and the biggest at the middle one: the marks of a ruler. (Wikipedia calls it the ruler function: one more than the power of 2 in the move number, and says that every odd move involves the smallest disk.) Move number k moves disk **1 + the number of zeros at the end of k in binary**: k = 4 is 100, two zeros, disk 3. In code `k & -k` keeps only the lowest 1 bit of k (the trick of [lecture 6](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md)), and its bit length is the disk.

````carousel

```python
# Step 3, the finished version: which disk moves at move number k, with no
# recursion at all. Look at the disks moved for 4 disks: 1 2 1 3 1 2 1 4 1
# 2 1 3 1 2 1. The smallest disk moves at every odd move, disk 2 at the
# moves 2, 6, 10, ..., disk 3 at 4, 12, ...: the marks of a ruler. Move k
# moves disk 1 + (the number of zeros at the end of k in binary), and
# k & -k keeps only the lowest 1 bit of k, so its bit length is that disk.
# Step 2 is the check, for every move of every n up to 12.
def disk_at(k):
    return (k & -k).bit_length()


def hanoi(n, source=1, target=3, spare=2, moves=None):
    if moves is None:
        moves = []
    if n == 0:
        return moves
    hanoi(n - 1, source, spare, target, moves)
    moves.append((n, source, target))
    hanoi(n - 1, spare, target, source, moves)
    return moves


print("disks for n = 4:", [disk_at(k) for k in range(1, 16)])
for k in (4, 12, 2**19, 1000000):
    print(f"move {k}: disk {disk_at(k)}, {k:b} ends in "
          f"{disk_at(k) - 1} zeros")
print("with 20 disks the biggest disk moves once, at move 2^19 =", 2**19)
wrong = 0
for n in range(1, 13):
    moves = hanoi(n)
    wrong += [m[0] for m in moves] != [disk_at(k) for k in range(1, 2**n)]
print("every move of every n up to 12 against step 2:", wrong, "wrong")
```

```text
disks for n = 4: [1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1]
move 4: disk 3, 100 ends in 2 zeros
move 12: disk 3, 1100 ends in 2 zeros
move 524288: disk 20, 10000000000000000000 ends in 19 zeros
move 1000000: disk 7, 11110100001001000000 ends in 6 zeros
with 20 disks the biggest disk moves once, at move 2^19 = 524288
every move of every n up to 12 against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: which disk moves at move number k, with no
// recursion at all. Look at the disks moved for 4 disks: 1 2 1 3 1 2 1 4 1
// 2 1 3 1 2 1. The smallest disk moves at every odd move, disk 2 at the
// moves 2, 6, 10, ..., disk 3 at 4, 12, ...: the marks of a ruler. Move k
// moves disk 1 + (the number of zeros at the end of k in binary), and
// k & -k keeps only the lowest 1 bit of k, so its bit length is that disk.
// Step 2 is the check, for every move of every n up to 12.
const diskAt = (k) => 32 - Math.clz32(k & -k);

function hanoi(n, source = 1, target = 3, spare = 2, moves = []) {
  if (n === 0) return moves;
  hanoi(n - 1, source, spare, target, moves);
  moves.push([n, source, target]);
  hanoi(n - 1, spare, target, source, moves);
  return moves;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const disks = [];
for (let k = 1; k < 16; k++) disks.push(diskAt(k));
console.log("disks for n = 4:", show(disks));
for (const k of [4, 12, 2 ** 19, 1000000]) {
  console.log(`move ${k}: disk ${diskAt(k)}, ${k.toString(2)} ends in ` +
    `${diskAt(k) - 1} zeros`);
}
console.log("with 20 disks the biggest disk moves once, at move 2^19 =",
  2 ** 19);
let wrong = 0;
for (let n = 1; n <= 12; n++) {
  const moves = hanoi(n);
  moves.forEach((move, i) => {
    if (move[0] !== diskAt(i + 1)) wrong++;
  });
}
console.log("every move of every n up to 12 against step 2:", wrong,
  "wrong");
```

```text
disks for n = 4: [1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1]
move 4: disk 3, 100 ends in 2 zeros
move 12: disk 3, 1100 ends in 2 zeros
move 524288: disk 20, 10000000000000000000 ends in 19 zeros
move 1000000: disk 7, 11110100001001000000 ends in 6 zeros
with 20 disks the biggest disk moves once, at move 2^19 = 524288
every move of every n up to 12 against step 2: 0 wrong
```

````

Move 1,000,000 of 20 disks moves disk 7 (1,000,000 in binary ends in 6 zeros), found without the other 999,999 moves; the biggest disk of 20 moves once, at move 2¹⁹ = 524,288. The check is step 2, for every move of every n up to 12. (The pegs, and not only the disk, can be found in the same way from the bits of k; it is in the project.)

## Gray code

[Gray Code](/practice/code/gray-code/) asks for the **reflected** Gray code of n bits: a list of all the numbers from 0 to 2ⁿ − 1, starting at 0, in an order where each number differs from the one before in **exactly one bit**, built by the rule the lecture below gives. For n = 0 the list is [0], and n goes up to 16.

### By hand

Write a Gray code for 2 bits, and then for 3 bits by reflecting it. What is the list for 3 bits?

<details>
<summary>Answer</summary>

For 2 bits: 00, 01, 11, 10 (0, 1, 3, 2). Reflect: write the list backwards, 10, 11, 01, 00 (2, 3, 1, 0), and put a leading 0 on the first list and a leading 1 on the mirror image: 000, 001, 011, 010, 110, 111, 101, 100. That is **0, 1, 3, 2, 6, 7, 5, 4**.

</details>

### Step 1: try every order

Wikipedia defines a Gray code as an ordering in which two successive values differ in only one bit, and says that it is not unique. Try every order of the other numbers, and count the orders that work.

````carousel

```python
# Step 1, the slow way: Gray code. A Gray code of n bits lists all the
# numbers from 0 to 2^n - 1, starting at 0, in an order where each number
# differs from the one before in exactly one bit. Try every order of the
# other 2^n - 1 numbers and count the ones that work.
from itertools import permutations


def is_gray(order):
    return all(bin(a ^ b).count("1") == 1 for a, b in zip(order, order[1:]))


def search(n):
    valid = []
    tried = 0
    for rest in permutations(range(1, 2**n)):
        tried += 1
        order = (0,) + rest
        if is_gray(order):
            valid.append(list(order))
    return valid, tried


for n in (1, 2, 3):
    valid, tried = search(n)
    print(f"n = {n}: {tried} orders tried, {len(valid)} work, "
          f"the first is {valid[0]}")
print("n = 4: 15! = 1307674368000 orders")
```

```text
n = 1: 1 orders tried, 1 work, the first is [0, 1]
n = 2: 6 orders tried, 2 work, the first is [0, 1, 3, 2]
n = 3: 5040 orders tried, 18 work, the first is [0, 1, 3, 2, 6, 4, 5, 7]
n = 4: 15! = 1307674368000 orders
```

<!-- slide -->

```javascript
// Step 1, the slow way: Gray code. A Gray code of n bits lists all the
// numbers from 0 to 2^n - 1, starting at 0, in an order where each number
// differs from the one before in exactly one bit. Try every order of the
// other 2^n - 1 numbers and count the ones that work.
const isGray = (order) => order.slice(1).every((x, i) => {
  const diff = x ^ order[i];
  return diff !== 0 && (diff & (diff - 1)) === 0;
});

function search(n) {
  const valid = [];
  let tried = 0;
  const rest = [];
  const used = new Array(2 ** n).fill(false);
  function build() {
    if (rest.length === 2 ** n - 1) {
      tried += 1;
      const order = [0, ...rest];
      if (isGray(order)) valid.push(order);
      return;
    }
    for (let x = 1; x < 2 ** n; x++) {
      if (used[x]) continue;
      used[x] = true;
      rest.push(x);
      build();
      rest.pop();
      used[x] = false;
    }
  }
  build();
  return [valid, tried];
}

for (const n of [1, 2, 3]) {
  const [valid, tried] = search(n);
  console.log(`n = ${n}: ${tried} orders tried, ${valid.length} work, ` +
    `the first is [${valid[0].join(", ")}]`);
}
console.log("n = 4: 15! = 1307674368000 orders");
```

```text
n = 1: 1 orders tried, 1 work, the first is [0, 1]
n = 2: 6 orders tried, 2 work, the first is [0, 1, 3, 2]
n = 3: 5040 orders tried, 18 work, the first is [0, 1, 3, 2, 6, 4, 5, 7]
n = 4: 15! = 1307674368000 orders
```

````

For 2 bits two of the 6 orders work, and for 3 bits **18 of the 5,040** work (the first one found is 0, 1, 3, 2, 6, 4, 5, 7). For 4 bits there are 15! = 1,307,674,368,000 orders to try. Many orders work, and the problem asks for **one** of them, the reflected one.

### Step 2: reflect

Take the code of n − 1 bits, then the same list **backwards**, with 2ⁿ⁻¹ added to each number of the second half (a leading 1 bit). Inside each half the neighbours differ in one bit as before; at the join the two neighbours are the **same number** (the mirror image of the last one is the last one again), with a leading 0 and with a leading 1: one bit apart. The base case is 0 bits: the list [0]. Wikipedia describes the same construction: reflect the list, prefix the original with 0 and the reflected one with 1.

<!-- play: gray-reflect -->
````carousel

```python
# Step 2: the recursion. Take the code of n - 1 bits, then the same list
# backwards, with 2^(n - 1) added to each number of the second half (a
# leading 1 bit). Inside each half the neighbours differ in one bit as
# before, and at the join the two neighbours are the same number, in the
# mirror, with the leading 0 and the leading 1: one bit apart. The base
# case is 0 bits: the list [0]. We count the numbers made. Step 1 is the
# check: the result is a valid Gray code, and it is one of those it found.
from itertools import permutations


def gray(n):
    if n == 0:
        return [0]
    before = gray(n - 1)
    return before + [x + 2 ** (n - 1) for x in reversed(before)]


def is_gray(order):
    return all(bin(a ^ b).count("1") == 1 for a, b in zip(order, order[1:]))


print("n = 1:", gray(1))
print("n = 2:", gray(2))
print("n = 3:", gray(3))
print("n = 3 in binary:", [f"{x:03b}" for x in gray(3)])
print("n = 4:", gray(4))
print("the list of n = 20 has", len(gray(20)), "numbers")
print("all different and one bit apart, n up to 12:",
      all(sorted(gray(n)) == list(range(2**n)) and is_gray(gray(n))
          for n in range(1, 13)))
found = [list((0,) + rest) for rest in permutations(range(1, 8))
         if is_gray((0,) + rest)]
print("gray(3) is one of the 18 orders found by step 1:", gray(3) in found,
      len(found))
```

```text
n = 1: [0, 1]
n = 2: [0, 1, 3, 2]
n = 3: [0, 1, 3, 2, 6, 7, 5, 4]
n = 3 in binary: ['000', '001', '011', '010', '110', '111', '101', '100']
n = 4: [0, 1, 3, 2, 6, 7, 5, 4, 12, 13, 15, 14, 10, 11, 9, 8]
the list of n = 20 has 1048576 numbers
all different and one bit apart, n up to 12: True
gray(3) is one of the 18 orders found by step 1: True 18
```

<!-- slide -->

```javascript
// Step 2: the recursion. Take the code of n - 1 bits, then the same list
// backwards, with 2^(n - 1) added to each number of the second half (a
// leading 1 bit). Inside each half the neighbours differ in one bit as
// before, and at the join the two neighbours are the same number, in the
// mirror, with the leading 0 and the leading 1: one bit apart. The base
// case is 0 bits: the list [0]. We count the numbers made. Step 1 is the
// check: the result is a valid Gray code, and it is one of those it found.
const show = (xs) => "[" + xs.join(", ") + "]";

function gray(n) {
  if (n === 0) return [0];
  const before = gray(n - 1);
  const mirror = [...before].reverse().map((x) => x + 2 ** (n - 1));
  return [...before, ...mirror];
}

const oneBit = (a, b) => {
  const diff = a ^ b;
  return diff !== 0 && (diff & (diff - 1)) === 0;
};
const isGray = (order) =>
  order.slice(1).every((x, i) => oneBit(x, order[i]));

console.log("n = 1:", show(gray(1)));
console.log("n = 2:", show(gray(2)));
console.log("n = 3:", show(gray(3)));
console.log("n = 3 in binary:",
  show(gray(3).map((x) => `'${x.toString(2).padStart(3, "0")}'`)));
console.log("n = 4:", show(gray(4)));
console.log("the list of n = 20 has", gray(20).length, "numbers");
let all = true;
for (let n = 1; n <= 12; n++) {
  const sorted = [...gray(n)].sort((a, b) => a - b);
  all = all && sorted.every((x, i) => x === i) && isGray(gray(n));
}
console.log("all different and one bit apart, n up to 12:",
  all ? "True" : "False");
let count = 0;
let found = false;
const target = show(gray(3));
const used = new Array(8).fill(false);
const rest = [];
function build() {
  if (rest.length === 7) {
    const order = [0, ...rest];
    if (isGray(order)) {
      count += 1;
      if (show(order) === target) found = true;
    }
    return;
  }
  for (let x = 1; x < 8; x++) {
    if (used[x]) continue;
    used[x] = true;
    rest.push(x);
    build();
    rest.pop();
    used[x] = false;
  }
}
build();
console.log("gray(3) is one of the 18 orders found by step 1:",
  found ? "True" : "False", count);
```

```text
n = 1: [0, 1]
n = 2: [0, 1, 3, 2]
n = 3: [0, 1, 3, 2, 6, 7, 5, 4]
n = 3 in binary: ['000', '001', '011', '010', '110', '111', '101', '100']
n = 4: [0, 1, 3, 2, 6, 7, 5, 4, 12, 13, 15, 14, 10, 11, 9, 8]
the list of n = 20 has 1048576 numbers
all different and one bit apart, n up to 12: True
gray(3) is one of the 18 orders found by step 1: True 18
```

````

The lists for 1, 2, 3 and 4 bits are the ones above. The check is step 1: the result for every n up to 12 is a valid Gray code with all the numbers different, and the 3-bit list is one of the 18 that step 1 found.

### Step 3: a formula for the code of i

The reflection copies the bits of i **backwards** in the second half, and puts a 1 in front. Look at what it does to the bits: the code of i has the same top bit as i, and every other bit of the code is a bit of i **XOR the bit above it**. Bit b of the code is bit b of i XOR bit b + 1 of i, and that is `i ^ (i >> 1)`: the number XOR itself shifted right once. Wikipedia gives the conversion as exactly that expression. No list at all.

<!-- play: gray-xor -->
````carousel

```python
# Step 3, the finished version: a formula for the code of i, with no list.
# The reflection copies the bits of i below the top one backwards, so the
# code of i has the same top bit as i, and every other bit of the code is
# a bit of i XOR the bit above it: bit b of the code is bit b of i XOR
# bit b + 1 of i. That is i XOR (i shifted right once): i ^ (i >> 1).
# Step 2 is the check, for every i of every n up to 14.
def gray_of(i):
    return i ^ (i >> 1)


def gray(n):
    if n == 0:
        return [0]
    before = gray(n - 1)
    return before + [x + 2 ** (n - 1) for x in reversed(before)]


print("  i   bits   i >> 1   code")
for i in range(8):
    print(f"{i:3d}   {i:03b}    {i >> 1:03b}     {gray_of(i):03b}")
print("code of 10^9:", gray_of(10**9), "and of 2^30 - 1:",
      gray_of(2**30 - 1))
print("the bit that changes from i - 1 to i is the number of zeros at",
      "the end of i:")
print(" ", [(gray_of(i) ^ gray_of(i - 1)).bit_length() - 1
            for i in range(1, 16)])
wrong = 0
for n in range(1, 15):
    wrong += gray(n) != [gray_of(i) for i in range(2**n)]
print("every n up to 14 against step 2:", wrong, "wrong")
```

```text
  i   bits   i >> 1   code
  0   000    000     000
  1   001    000     001
  2   010    001     011
  3   011    001     010
  4   100    010     110
  5   101    010     111
  6   110    011     101
  7   111    011     100
code of 10^9: 643280640 and of 2^30 - 1: 536870912
the bit that changes from i - 1 to i is the number of zeros at the end of i:
  [0, 1, 0, 2, 0, 1, 0, 3, 0, 1, 0, 2, 0, 1, 0]
every n up to 14 against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: a formula for the code of i, with no list.
// The reflection copies the bits of i below the top one backwards, so the
// code of i has the same top bit as i, and every other bit of the code is
// a bit of i XOR the bit above it: bit b of the code is bit b of i XOR
// bit b + 1 of i. That is i XOR (i shifted right once): i ^ (i >> 1).
// Step 2 is the check, for every i of every n up to 14.
const grayOf = (i) => i ^ (i >> 1);
const bits = (x) => x.toString(2).padStart(3, "0");

function gray(n) {
  if (n === 0) return [0];
  const before = gray(n - 1);
  const mirror = [...before].reverse().map((x) => x + 2 ** (n - 1));
  return [...before, ...mirror];
}

console.log("  i   bits   i >> 1   code");
for (let i = 0; i < 8; i++) {
  console.log(`${String(i).padStart(3)}   ${bits(i)}    ` +
    `${bits(i >> 1)}     ${bits(grayOf(i))}`);
}
console.log("code of 10^9:", grayOf(1e9), "and of 2^30 - 1:",
  grayOf(2 ** 30 - 1));
console.log("the bit that changes from i - 1 to i is the number of zeros " +
  "at the end of i:");
const changed = [];
for (let i = 1; i < 16; i++) {
  changed.push(31 - Math.clz32(grayOf(i) ^ grayOf(i - 1)));
}
console.log(" ", "[" + changed.join(", ") + "]");
let wrong = 0;
for (let n = 1; n <= 14; n++) {
  const list = gray(n);
  for (let i = 0; i < 2 ** n; i++) if (list[i] !== grayOf(i)) wrong++;
}
console.log("every n up to 14 against step 2:", wrong, "wrong");
```

```text
  i   bits   i >> 1   code
  0   000    000     000
  1   001    000     001
  2   010    001     011
  3   011    001     010
  4   100    010     110
  5   101    010     111
  6   110    011     101
  7   111    011     100
code of 10^9: 643280640 and of 2^30 - 1: 536870912
the bit that changes from i - 1 to i is the number of zeros at the end of i:
  [0, 1, 0, 2, 0, 1, 0, 3, 0, 1, 0, 2, 0, 1, 0]
every n up to 14 against step 2: 0 wrong
```

````

The table shows i, i >> 1 and their XOR for the numbers 0 to 7: 000, 001, 011, 010, 110, 111, 101, 100. The code of 10⁹ is 643,280,640, found in one step. And the **bit that changes** from the code of i − 1 to the code of i is the number of zeros at the end of i: 0, 1, 0, 2, 0, 1, 0, 3, ...: the ruler of the Tower of Hanoi again, and the wheels of the lock in the puzzle. The check is step 2, for every n up to 14.

## Kth Symbol

[Kth Symbol](/practice/code/kth-symbol/): row 1 is `0`. In each next row every `0` becomes `01` and every `1` becomes `10`. The problem asks for the symbol at place k of row n (places count from 1), with n up to 500, so a row has up to 2⁴⁹⁹ symbols.

### By hand

Write rows 1 to 4. What is the symbol at place 6 of row 4?

<details>
<summary>Answer</summary>

Row 1: 0. Row 2: 01. Row 3: 0110. Row 4: 01101001. The 6th symbol of row 4 is **0** (0, 1, 1, 0, 1, **0**, 0, 1).

</details>

### Step 1: build the rows

Build the rows one after the other, and read the place.

````carousel

```python
# Step 1, the slow way: Kth symbol. Row 1 is 0. In each next row every 0
# becomes 01 and every 1 becomes 10. What is the symbol at place k of row
# n (places count from 1)? Build the rows one after the other, and read
# the place. We print the rows and count the symbols made.
def kth_symbol_rows(n, k):
    row = "0"
    made = 1
    for _ in range(n - 1):
        row = "".join("01" if ch == "0" else "10" for ch in row)
        made += len(row)
    return int(row[k - 1]), made


row = "0"
for n in range(1, 5):
    print(f"row {n}: {row}")
    row = "".join("01" if ch == "0" else "10" for ch in row)
print("(4, 6) ->", kth_symbol_rows(4, 6))
print("(4, 5) ->", kth_symbol_rows(4, 5))
for n in (10, 16, 20):
    print(f"n = {n}: row {n} has {2 ** (n - 1)} symbols, "
          f"{kth_symbol_rows(n, 1)[1]} made in all")
print("n = 500: 2^499 symbols, more than the atoms in the universe")
```

```text
row 1: 0
row 2: 01
row 3: 0110
row 4: 01101001
(4, 6) -> (0, 15)
(4, 5) -> (1, 15)
n = 10: row 10 has 512 symbols, 1023 made in all
n = 16: row 16 has 32768 symbols, 65535 made in all
n = 20: row 20 has 524288 symbols, 1048575 made in all
n = 500: 2^499 symbols, more than the atoms in the universe
```

<!-- slide -->

```javascript
// Step 1, the slow way: Kth symbol. Row 1 is 0. In each next row every 0
// becomes 01 and every 1 becomes 10. What is the symbol at place k of row
// n (places count from 1)? Build the rows one after the other, and read
// the place. We print the rows and count the symbols made.
const swap = (ch) => (ch === "0" ? "01" : "10");
const next = (row) => [...row].map(swap).join("");

function kthSymbolRows(n, k) {
  let row = "0";
  let made = 1;
  for (let i = 0; i < n - 1; i++) {
    row = next(row);
    made += row.length;
  }
  return `(${row[k - 1]}, ${made})`;
}

let row = "0";
for (let n = 1; n <= 4; n++) {
  console.log(`row ${n}: ${row}`);
  row = next(row);
}
console.log("(4, 6) ->", kthSymbolRows(4, 6));
console.log("(4, 5) ->", kthSymbolRows(4, 5));
for (const n of [10, 16, 20]) {
  const made = kthSymbolRows(n, 1).split(", ")[1].slice(0, -1);
  console.log(`n = ${n}: row ${n} has ${2 ** (n - 1)} symbols, ` +
    `${made} made in all`);
}
console.log("n = 500: 2^499 symbols, more than the atoms in the universe");
```

```text
row 1: 0
row 2: 01
row 3: 0110
row 4: 01101001
(4, 6) -> (0, 15)
(4, 5) -> (1, 15)
n = 10: row 10 has 512 symbols, 1023 made in all
n = 16: row 16 has 32768 symbols, 65535 made in all
n = 20: row 20 has 524288 symbols, 1048575 made in all
n = 500: 2^499 symbols, more than the atoms in the universe
```

````

It is right, and the rows have 2ⁿ⁻¹ symbols: 524,288 for row 20, and for row 500 there are more symbols than atoms in the universe.

### Step 2: ask the place above

Every symbol of a row has two children in the row below it: place p of row n − 1 becomes the places 2p − 1 and 2p of row n. The first child is the symbol itself (0 becomes 01, 1 becomes 10) and the second child is its **opposite**. So place k of row n is the place **(k + 1) // 2** of row n − 1, **kept** when k is odd and **flipped** when k is even. The **base case** is row 1, which is 0. One call for each row, so n calls, whatever k is.

<!-- play: kth-path -->
````carousel

```python
# Step 2: ask the place above. Every symbol of a row has two children in
# the row below it: place p of row n - 1 becomes the places 2p - 1 and 2p
# of row n. The first child is the symbol itself (0 becomes 01, 1 becomes
# 10), and the second child is its opposite. So place k of row n is the
# place (k + 1) // 2 of row n - 1, kept when k is odd and flipped when k is
# even. The base case is row 1, which is 0. One call for each row, so n
# calls, whatever k is. The trace is for (4, 6). Step 1 is the check.
def kth_symbol(n, k, show=False):
    if n == 1:
        if show:
            print(f"  row 1, place {k}: 0")
        return 0
    above = kth_symbol(n - 1, (k + 1) // 2, show)
    result = above if k % 2 == 1 else 1 - above
    if show:
        word = "kept" if k % 2 == 1 else "flipped"
        print(f"  row {n}, place {k}: the place above is {above}, {word}: "
              f"{result}")
    return result


def kth_symbol_rows(n, k):
    row = "0"
    for _ in range(n - 1):
        row = "".join("01" if ch == "0" else "10" for ch in row)
    return int(row[k - 1])


print("row 4, place 6:")
print("  =", kth_symbol(4, 6, show=True))
print("(4, 5) ->", kth_symbol(4, 5))
print("(300, 2^299) ->", kth_symbol(300, 2**299))
print("(300, 3 * 2^297 + 1) ->", kth_symbol(300, 3 * 2**297 + 1))
wrong = 0
for n in range(1, 13):
    for k in range(1, 2 ** (n - 1) + 1):
        wrong += kth_symbol(n, k) != kth_symbol_rows(n, k)
print("every place of every row up to 12 against step 1:", wrong, "wrong")
```

```text
row 4, place 6:
  row 1, place 1: 0
  row 2, place 2: the place above is 0, flipped: 1
  row 3, place 3: the place above is 1, kept: 1
  row 4, place 6: the place above is 1, flipped: 0
  = 0
(4, 5) -> 1
(300, 2^299) -> 1
(300, 3 * 2^297 + 1) -> 0
every place of every row up to 12 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: ask the place above. Every symbol of a row has two children in
// the row below it: place p of row n - 1 becomes the places 2p - 1 and 2p
// of row n. The first child is the symbol itself (0 becomes 01, 1 becomes
// 10), and the second child is its opposite. So place k of row n is the
// place (k + 1) // 2 of row n - 1, kept when k is odd and flipped when k is
// even. The base case is row 1, which is 0. One call for each row, so n
// calls, whatever k is. The trace is for (4, 6). Step 1 is the check.
// (BigInt: k reaches 2^299.)
function kthSymbol(n, k, trace = false) {
  if (n === 1) {
    if (trace) console.log(`  row 1, place ${k}: 0`);
    return 0;
  }
  const above = kthSymbol(n - 1, (k + 1n) / 2n, trace);
  const odd = k % 2n === 1n;
  const result = odd ? above : 1 - above;
  if (trace) {
    console.log(`  row ${n}, place ${k}: the place above is ${above}, ` +
      `${odd ? "kept" : "flipped"}: ${result}`);
  }
  return result;
}

function kthSymbolRows(n, k) {
  let row = "0";
  for (let i = 0; i < n - 1; i++) {
    row = [...row].map((ch) => (ch === "0" ? "01" : "10")).join("");
  }
  return Number(row[Number(k) - 1]);
}

console.log("row 4, place 6:");
console.log("  =", kthSymbol(4, 6n, true));
console.log("(4, 5) ->", kthSymbol(4, 5n));
console.log("(300, 2^299) ->", kthSymbol(300, 2n ** 299n));
const odd = 3n * 2n ** 297n + 1n;
console.log("(300, 3 * 2^297 + 1) ->", kthSymbol(300, odd));
let wrong = 0;
for (let n = 1; n <= 12; n++) {
  for (let k = 1n; k <= 2n ** BigInt(n - 1); k++) {
    if (kthSymbol(n, k) !== kthSymbolRows(n, k)) wrong++;
  }
}
console.log("every place of every row up to 12 against step 1:", wrong,
  "wrong");
```

```text
row 4, place 6:
  row 1, place 1: 0
  row 2, place 2: the place above is 0, flipped: 1
  row 3, place 3: the place above is 1, kept: 1
  row 4, place 6: the place above is 1, flipped: 0
  = 0
(4, 5) -> 1
(300, 2^299) -> 1
(300, 3 * 2^297 + 1) -> 0
every place of every row up to 12 against step 1: 0 wrong
```

````

The trace for place 6 of row 4 goes up through the places 6, 3, 2 and 1, and the answers come back down: 0, then flipped to 1 (place 2), kept 1 (place 3), flipped to 0 (place 6). For row 300 and the place 2²⁹⁹ the program makes 300 calls on numbers with 91 digits (the problem goes up to row 500, which the same recursion handles in Python; the engine behind the Run button allows fewer nested calls, so the example stops at 300). The check is step 1, for every place of every row up to 12.

### Step 3: unroll the recursion

Count the places from 0: write k − 1. The place above has the number (k − 1) // 2, which is k − 1 shifted right by one bit, and the symbol is **flipped exactly when k is even**, that is when the lowest bit of k − 1 is 1. So going up row by row flips the symbol once for every 1 bit of k − 1, and the answer is 0 flipped that many times: **the parity of the number of 1 bits of k − 1**. Wikipedia describes the same sequence, the Thue–Morse sequence, as the parity of the number of 1s in the binary expansion of n, built by replacing 0 by 01 and 1 by 10. It does not depend on n at all: the row only has to be long enough to hold the place.

````carousel

```python
# Step 3, the finished version: unroll the recursion. Write the place k as
# k - 1 counted from 0. The place above has the number (k - 1) // 2, which
# is k - 1 shifted right by one bit, and the symbol is flipped exactly
# when the place is even, that is when the lowest bit of k - 1 is 1. So
# going up row by row flips the symbol once for every 1 bit of k - 1, and
# the answer is 0 flipped that many times: the parity of the number of 1
# bits of k - 1. It does not depend on n at all (the row only has to be
# long enough for k). Step 2 is the check.
def kth_symbol(n, k):
    return bin(k - 1).count("1") % 2


def kth_symbol_up(n, k):
    if n == 1:
        return 0
    above = kth_symbol_up(n - 1, (k + 1) // 2)
    return above if k % 2 == 1 else 1 - above


print("the first 16 symbols:", [kth_symbol(5, k) for k in range(1, 17)])
print("the ones in k - 1 for k = 1 to 8:",
      [bin(k - 1).count("1") for k in range(1, 9)])
print("(4, 6) ->", kth_symbol(4, 6), "since 5 =", bin(5)[2:],
      "has two 1 bits")
print("(500, 2^499) ->", kth_symbol(500, 2**499))
print("(500, 3 * 2^497 + 1) ->", kth_symbol(500, 3 * 2**497 + 1))
print("n = 10^9, k = 10^18:", kth_symbol(10**9, 10**18))
wrong = 0
for n in range(1, 15):
    for k in range(1, 2 ** (n - 1) + 1):
        wrong += kth_symbol(n, k) != kth_symbol_up(n, k)
print("every place of every row up to 14 against step 2:", wrong, "wrong")
```

```text
the first 16 symbols: [0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0]
the ones in k - 1 for k = 1 to 8: [0, 1, 1, 2, 1, 2, 2, 3]
(4, 6) -> 0 since 5 = 101 has two 1 bits
(500, 2^499) -> 1
(500, 3 * 2^497 + 1) -> 0
n = 10^9, k = 10^18: 1
every place of every row up to 14 against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: unroll the recursion. Write the place k as
// k - 1 counted from 0. The place above has the number (k - 1) // 2, which
// is k - 1 shifted right by one bit, and the symbol is flipped exactly
// when the place is even, that is when the lowest bit of k - 1 is 1. So
// going up row by row flips the symbol once for every 1 bit of k - 1, and
// the answer is 0 flipped that many times: the parity of the number of 1
// bits of k - 1. It does not depend on n at all (the row only has to be
// long enough for k). Step 2 is the check. (BigInt: k reaches 10^18.)
const ones = (x) => x.toString(2).split("1").length - 1;
const kthSymbol = (n, k) => ones(k - 1n) % 2;

function kthSymbolUp(n, k) {
  if (n === 1) return 0;
  const above = kthSymbolUp(n - 1, (k + 1n) / 2n);
  return k % 2n === 1n ? above : 1 - above;
}

const first = [];
for (let k = 1n; k <= 16n; k++) first.push(kthSymbol(5, k));
console.log("the first 16 symbols: [" + first.join(", ") + "]");
const counts = [];
for (let k = 1n; k <= 8n; k++) counts.push(ones(k - 1n));
console.log("the ones in k - 1 for k = 1 to 8:",
  "[" + counts.join(", ") + "]");
console.log("(4, 6) ->", kthSymbol(4, 6n), "since 5 =", (5).toString(2),
  "has two 1 bits");
console.log("(500, 2^499) ->", kthSymbol(500, 2n ** 499n));
const odd = 3n * 2n ** 497n + 1n;
console.log("(500, 3 * 2^497 + 1) ->", kthSymbol(500, odd));
console.log("n = 10^9, k = 10^18:", kthSymbol(1e9, 10n ** 18n));
let wrong = 0;
for (let n = 1; n <= 14; n++) {
  for (let k = 1n; k <= 2n ** BigInt(n - 1); k++) {
    if (kthSymbol(n, k) !== kthSymbolUp(n, k)) wrong++;
  }
}
console.log("every place of every row up to 14 against step 2:", wrong,
  "wrong");
```

```text
the first 16 symbols: [0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0]
the ones in k - 1 for k = 1 to 8: [0, 1, 1, 2, 1, 2, 2, 3]
(4, 6) -> 0 since 5 = 101 has two 1 bits
(500, 2^499) -> 1
(500, 3 * 2^497 + 1) -> 0
n = 10^9, k = 10^18: 1
every place of every row up to 14 against step 2: 0 wrong
```

````

The first 16 symbols are 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, and the number of 1s in k − 1 for k from 1 to 8 is 0, 1, 1, 2, 1, 2, 2, 3. For (4, 6) the number k − 1 = 5 is 101: two 1s, so 0. For n = 10⁹ and k = 10¹⁸ the answer is 1, from one count of bits. The check is step 2, for every place of every row up to 14.

## The day's problems

- **Tower of Hanoi**: the shortest list of moves, by the recursion; on the site already. [Solve it](/practice/code/tower-of-hanoi/).
- **Gray Code**: the reflected code of n bits, by the recursion; on the site already. [Solve it](/practice/code/gray-code/).
- **Kth Symbol**: the symbol at place k of row n, by asking the place above; on the site already. [Solve it](/practice/code/kth-symbol/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| the moves of the Tower of Hanoi | move n − 1 aside, the biggest, n − 1 back | 2ⁿ − 1 moves, 2^(n+1) − 1 calls |
| the disk at move k of Hanoi | `(k & -k).bit_length()` | O(1) |
| the Gray code list | reflect: the code of n − 1 bits, then its mirror with a leading 1 | 2ⁿ numbers |
| the Gray code of i | `i ^ (i >> 1)` | O(1) |
| the symbol at place k of a doubling row | the place `(k + 1) // 2` above, flipped for even k | n calls |
| the same, for any n | the parity of the 1 bits of k − 1 | O(log k) |

## A recipe

1. **Write the slow way and count what it looks at:** all the positions, all the orders, a whole row.
2. **Write the recursion that is the idea:** a call on a smaller case, with the pieces joined (aside, biggest, back; code, mirror; the place above).
3. **Look at the index in binary.** Which part of the recursion depends on a bit of the index (odd or even, the top bit, the lowest 1 bit)?
4. **Unroll the recursion** into a formula: a count of 1 bits, a shift and an XOR, a count of trailing zeros.
5. **Check the formula against the recursion** for every small case.
6. **Keep the recursion for the problem that asks for the whole list** (Hanoi, Gray Code), since the list is what is wanted.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The pegs in the Hanoi calls | swap the roles: source, spare, target, then spare, target, source | the same roles in both calls |
| The Hanoi base case | 0 disks: nothing to do | 1 disk as the only base case, with a missing move |
| The number of Hanoi calls | 2^(n+1) − 1, with the calls for 0 disks | 2ⁿ − 1: that is the number of moves |
| `k & -k` | the lowest 1 bit | `k & (k - 1)`: that **removes** the lowest 1 bit |
| The disk of move k | its bit length (1 for the lowest bit) | the number of zeros alone: it is off by one |
| The reflected half | the list reversed, with 2ⁿ⁻¹ added | the same list again: the seam is the same number twice |
| Gray code of i | `i ^ (i >> 1)` | `i ^ (i << 1)`: that adds a bit and is not the reflected code |
| The kth symbol, places | k counts from 1: use k − 1 for the bits | the bits of k: place 1 would give 1 instead of 0 |
| The kth symbol, the answer | the parity of the 1 bits of k − 1 | the parity of the 1 bits of k |
| A row of 500 doubles | the recursion, or the count of bits | building it: 2⁴⁹⁹ symbols |
| Big numbers in JavaScript | `BigInt` for k near 2⁴⁹⁹ | plain numbers: they lose exactness above 2⁵³ |

## Cheat sheet

| When you see | Think |
|---|---|
| "move disks between pegs" | the recursion: aside, biggest, back; `2ⁿ − 1` |
| "which disk moves at step k" | `(k & -k).bit_length()` |
| "list the numbers changing one bit at a time" | reflect, or `i ^ (i >> 1)` |
| "a string that doubles by a rule" | the place above: `(k + 1) // 2`, kept or flipped |
| "0 becomes 01, 1 becomes 10" | the parity of the 1 bits of k − 1 |

```mermaid
flowchart TD
  Q["A recursion over<br>a doubling structure"] --> R["Write the recursion<br>on the smaller case"]
  R --> B{"Does the index decide<br>what is kept or flipped?"}
  B -->|"yes"| U["Read the index in binary<br>and unroll"]
  B -->|"no"| K["Keep the recursion"]
  U --> F["A formula: count of 1 bits,<br>shift and XOR, trailing zeros"]
```

## Real-world examples

- **Rotary encoders.** A position sensor that reports a wheel's angle as a binary number can be read wrongly while two bits change at once; a Gray code changes one bit at a time, so a reading is at most one step off. The combination lock of the puzzle is the same idea.
- **Backup rotation.** The ruler pattern of the Tower of Hanoi, the smallest item used at every second step, the next at every fourth, and so on, is the idea of a backup rotation scheme named after the puzzle, and of any schedule that reuses items at doubling intervals.
- **Karnaugh maps.** A Gray code is how the rows and columns of a Karnaugh map are labelled, so that neighbouring cells differ in one variable, which makes the groups of ones easy to see.
- **Fair sequences.** The Thue–Morse sequence, the kth symbol of this lecture, is used to take turns fairly (the first player does not always get the better pick), because it never repeats a block three times in a row, and the parity of the 1 bits of the index gives the next turn without keeping the list.
- **Recursive generators.** A program that generates the moves of a puzzle, or a list of states, with a recursion and nothing else, can be replaced by a formula for the kth item when it is asked for random access: the formulas of this lecture are examples.

## Practice

### 1. Hanoi by hand

Write the moves for 3 disks, and say how many calls the recursion makes.

<details>
<summary>Answer</summary>

(1, 1, 3), (2, 1, 2), (1, 3, 2), (3, 1, 3), (1, 2, 1), (2, 2, 3), (1, 1, 3): **7** moves. The calls are 2⁴ − 1 = **15**: one for each move and one for each of the 8 calls with 0 disks.

</details>

### 2. Which disk

With 5 disks, which disk moves at move 12, and which at move 16?

<details>
<summary>Answer</summary>

12 = 1100 has two zeros at the end: disk **3**. 16 = 10000 has four: disk **5**, the biggest, which moves once, at the middle move 16 of 31.

</details>

### 3. A Gray code by formula

What is the Gray code of i = 11 for 4 bits?

<details>
<summary>Answer</summary>

11 = 1011 and 11 >> 1 = 0101. XOR: 1011 ^ 0101 = **1110** = 14. (It is the 12th entry of the 4-bit list: 0, 1, 3, 2, 6, 7, 5, 4, 12, 13, 15, 14.)

</details>

### 4. The bit that changes

Which bit changes between the code of 11 and the code of 12?

<details>
<summary>Answer</summary>

The code of 12 is 1100 ^ 0110 = 1010 = 10, and the code of 11 is 1110. They differ in bit 2: 1110 ^ 1010 = 0100. And 12 = 1100 ends in **two** zeros: bit 2.

</details>

### 5. The kth symbol by bits

What is the symbol at place 11 of row 5?

<details>
<summary>Answer</summary>

k − 1 = 10 = 1010, which has two 1 bits: even, so **0**. (Row 5 is 0110100110010110: the 11th symbol is 0.)

</details>

### 6. How long is the row

How many symbols does row 20 have, and how many calls does step 2 make for any place of it?

<details>
<summary>Answer</summary>

2¹⁹ = **524,288** symbols. The recursion makes **20** calls, one for each row from 20 down to 1, whichever place is asked for.

</details>

### 7. The seam

Why is the reflected Gray code of n bits still a Gray code at the point where the list turns around?

<details>
<summary>Answer</summary>

The last number of the first half and the first number of the second half are the **same** number in the mirror image: the second half is the first half backwards, so it starts where the first half ended. One has the leading 0 and the other the leading 1, and nothing else differs: **one bit apart**.

</details>

### 8. Find the bug

A kth-symbol program returns `bin(k).count("1") % 2`, using k and not k − 1. What does it return for place 1 of row 1, and for which places is it wrong?

<details>
<summary>Answer</summary>

For k = 1 it returns **1**, but row 1 is 0: wrong. Going from k − 1 to k changes the number of 1 bits by 1 minus the number of zeros at the end of k, so the parity is wrong exactly when k has an **even** number of zeros at the end: k = 1, 3, 4, 5, 7, ... The places count from 1, so the bits are those of **k − 1**.

</details>

## Project: a Hanoi and Gray lab

1. Write `hanoi_move(n, k)`, the kth move `(disk, from, to)` of the n-disk solution, from the bits of k, and check it against the recursion for n up to 12 (the disk is `(k & -k).bit_length()`; find the pegs by experiment, or from the rule that the smallest disk moves in a cycle).
2. Write `gray_to_binary(g)`, the inverse of `i ^ (i >> 1)`, and check that the two are inverses for every i below 2¹⁶.
3. Draw the 4-bit Gray code as a path on the corners of a 4-dimensional cube, and check that every step crosses one edge.
4. Write the **Thue–Morse** sequence in three ways (the substitution, the complement, the parity of 1 bits) and check that they agree for the first 1,000 symbols.
5. Count how many times each disk moves in the n-disk solution: it is 2ⁿ⁻ᵈ for disk d. Check it for n up to 12.
6. A challenge: the kth symbol for a rule that turns 0 into 012 and 1 into 120 and 2 into 201: what is the formula in terms of the digits of k − 1 in base 3?
7. A challenge: a Gray code in which the wheels have 3 positions each, not 2 (a reflected ternary code), and a formula for the code of i.

## Interview questions

> [!interview] "Solve the Tower of Hanoi and say how many moves it takes."
> To move k disks from A to C with the spare B: move k − 1 disks from A to B, move the biggest disk from A to C, move k − 1 disks from B to C. The base case is 0 disks. The moves satisfy `T(k) = 2 T(k − 1) + 1`, which is `2^k − 1`, and it is the minimum: the biggest disk must move, with all the others on the spare peg.

> [!interview] "Which disk moves at step k of the Tower of Hanoi?"
> The one with the number of trailing zeros of k, plus 1: the lowest 1 bit of k, `k & -k`, has a bit length that equals the disk. The smallest disk moves on the odd steps, the next one every fourth step starting at 2, and so on, like the marks of a ruler.

> [!interview] "Generate an n-bit Gray code."
> Recursively: the list for n − 1 bits, then the same list reversed with a leading 1 added. Or directly: the code of i is `i ^ (i >> 1)`. Successive codes differ in one bit, and the bit that changes at step i is the number of trailing zeros of i.

> [!interview] "Row 1 is 0 and each row replaces 0 by 01 and 1 by 10. Find the kth symbol of row n for n up to 10⁹."
> The symbol at place k of row n comes from the place `(k + 1) // 2` of row n − 1, kept when k is odd and flipped when k is even. Unrolled, it is the parity of the number of 1 bits of k − 1, so n does not matter. O(log k).

> [!interview] "How do you turn a recursion into a formula?"
> Write it for small cases and see which part depends on the bits of the index (odd or even, the top bit, the lowest 1 bit). Then unroll the calls: each level looks at one bit, so a loop over the bits, or a count of bits, replaces the recursion. Check the formula against the recursion for every small case.

## Quiz

1. How many moves does the Tower of Hanoi take for 4 disks?
   - A) 8
   - B) 15
   - C) 16
   - D) 31
2. Which disk moves at move 6?
   - A) 1
   - B) 2
   - C) 3
   - D) 6
3. What is the Gray code of 5?
   - A) 7
   - B) 4
   - C) 6
   - D) 5
4. Why is the Gray code of n bits, built by reflection, still one bit apart where the list turns around?
   - A) The two neighbours are the same number, with a leading 0 and a leading 1
   - B) The list is sorted at that point
   - C) A bit is added at the end
   - D) The first half is repeated
5. What is the symbol at place 3 of row 3, whose row is 0110?
   - A) 0
   - B) It depends on n
   - C) 1
   - D) It is not defined
6. How many calls does the place-above recursion make for place k of row n?
   - A) k
   - B) 2^n
   - C) log k
   - D) n

<details>
<summary>Show Answer Key</summary>

1. **B**: 2⁴ − 1 = 15.
2. **B**: 6 = 110 has one zero at the end: disk 2.
3. **A**: 5 = 101 and 5 >> 1 = 010, so 101 ^ 010 = 111 = 7.
4. **A**: the second half is the first half backwards, so the neighbours at the seam are the same number, one with each leading bit.
5. **C**: row 3 is 0110 and the 3rd symbol is 1. (k − 1 = 2 = 10, one 1 bit: odd.)
6. **D**: one call for each row from n down to 1.

</details>

For more practice, take the full quiz set [Recursion over bits: Hanoi, Gray codes and the kth symbol](/practice/quiz/recursion-over-bits-hanoi-gray-codes-and-the-kth-symbol/) (16 questions).

## Glossary

- **Tower of Hanoi:** a puzzle of n disks on three pegs, moved one at a time, never onto a smaller disk; the shortest solution has 2ⁿ − 1 moves.
- **Ruler function:** the sequence 1, 2, 1, 3, 1, 2, 1, 4, ... of the disks moved in the Tower of Hanoi: 1 + the number of zeros at the end of the move number in binary.
- **Gray code:** an order of the numbers 0 to 2ⁿ − 1 in which successive values differ in one bit.
- **Reflected binary code:** the Gray code made from the code of n − 1 bits, then its mirror image, with a leading 0 on the first half and a leading 1 on the second.
- **Thue–Morse sequence:** 0, 1, 1, 0, 1, 0, 0, 1, ...: the parity of the number of 1 bits of the index, or the rows of 0 → 01, 1 → 10.
- **Unrolling a recursion:** replacing the calls by the formula they work out, here a count of bits.
- **Parity:** whether a count is even (0) or odd (1).

## Practice problems for this lecture

The problem map sets 3 coding problems for this lecture's day, all on the site already:

| Problem | Level | |
|---|---|---|
| Tower of Hanoi: the shortest list of moves | Intermediate | [Solve it now](/practice/code/tower-of-hanoi/) |
| Gray Code: the reflected code of n bits | Intermediate | [Solve it now](/practice/code/gray-code/) |
| Kth Symbol: the symbol at place k of row n | Intermediate | [Solve it now](/practice/code/kth-symbol/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Recursion over bits: Hanoi, Gray codes and the kth symbol](/practice/quiz/recursion-over-bits-hanoi-gray-codes-and-the-kth-symbol/) (16 questions).

## Go deeper on the site

- [Recursion 3](../../03-problem-solving-foundations-2/08-recursion-3/README.md): the puzzle of the Tower of Hanoi, recurrences and recursion trees
- [Recursion 2](../../03-problem-solving-foundations-2/07-recursion-2/README.md): the Gray code, the kth symbol and the cost of a recursion
- [Recursion 1](../10-recursion-1/README.md): halving, a closed form for a chain, and Fibonacci by doubling
- [Bit Manipulation 2](../09-bit-manipulation-2/README.md): going over bits from the top, and `d & -d`
- The [problem map](/practice/problem-map/#lecture-41): this lecture's place in the program

## Further reading & sources

- [Tower of Hanoi](https://en.wikipedia.org/wiki/Tower_of_Hanoi) (Wikipedia) - the minimum number of moves for n disks is 2ⁿ − 1; the largest disk moves once, after the smaller ones have gone to the spare peg and before they come back; every odd move involves the smallest disk; the disk moved at each step is the ruler function of the move number.
- [Gray code](https://en.wikipedia.org/wiki/Gray_code) (Wikipedia) - an ordering of the binary numbers in which two successive values differ in only one bit; the reflected code is built by reflecting the list for n − 1 bits and prefixing 0 to the original and 1 to the reflection; the conversion from binary is `num ^ (num >> 1)`; Gray codes are not unique.
- [Thue–Morse sequence](https://en.wikipedia.org/wiki/Thue%E2%80%93Morse_sequence) (Wikipedia) - t_n is the parity of the number of 1s in the binary expansion of n; it is built by appending the complement of what is there (0, 01, 0110, 01101001), or by replacing every 0 with 01 and every 1 with 10.

## Next
