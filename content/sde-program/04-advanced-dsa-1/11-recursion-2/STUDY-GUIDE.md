# Recursion 2
*the Tower of Hanoi, the Gray code and the kth symbol: each a recursion that is the idea, then a formula from the bits of the index*

> [!oneline] Three problems with the same shape: a doubling structure that a recursion builds from a smaller copy of itself, and an index whose binary form unrolls the recursion into a formula. The Tower of Hanoi needs 2^n − 1 moves (a search over all 3^n positions confirms it), which the recursion finds by moving n − 1 disks aside, the biggest disk, and n − 1 disks back, and the disk moved at move k is one more than the number of zeros at the end of k in binary, the bit length of k & −k. The reflected Gray code of n bits is the code of n − 1 bits followed by its mirror image with a leading 1, and the code of i is the single expression i xor (i shifted right once), where the bit that changes from i − 1 to i is again the number of zeros at the end of i. The kth symbol of the rows that replace 0 by 01 and 1 by 10 is found by asking the place (k + 1) div 2 above, kept when k is odd and flipped when k is even, in n calls, and unrolled it is the parity of the number of 1 bits of k − 1, with no recursion and no n. Every section below goes in the same order: the slow way and its cost, the recursion that is the idea, and the formula last.

## Tower of Hanoi

The task: three pegs, n disks numbered from 1 (the smallest) to n, all on peg 1; a move takes the top disk of a peg to another peg, never onto a smaller disk. Return the shortest list of moves (disk, from, to) that carries the disks to peg 3, for n up to 12.

The slow way searches every position. A position says on which peg each disk is, so there are 3^n of them, and a breadth-first search from the start finds the goal in the fewest moves: 1, 3, 7, 15, 31, ... which is 2^n − 1, after looking at all the positions (6,561 for 8 disks, 3,486,784,401 for 20):

```pseudo
function hanoi_search(n)                        // 3^n positions
    start = every disk on peg 1
    goal = every disk on peg 3
    queue = [(start, 0)]
    seen = {start}
    while queue is not empty
        (position, moves) = take the first of queue
        if position == goal: return moves
        for each disk that has no smaller disk on its peg
            for each other peg with no smaller disk on it
                after = position with the disk moved to that peg
                if after not in seen: add it to seen and to queue with moves + 1
```

To move k disks, the biggest disk must move once, with nothing on it and nothing on its target. So move the k − 1 smaller disks onto the spare peg, move the biggest, and move the k − 1 back on top. The base case is 0 disks:

```pseudo
function hanoi(n, source, target, spare)        // 2^n - 1 moves, 2^(n + 1) - 1 calls
    if n == 0
        return empty list
    moves = hanoi(n - 1, source, spare, target)
    append (n, source, target) to moves
    append hanoi(n - 1, spare, target, source) to moves
    return moves
```

For 4 disks the disks moved are 1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1, the marks of a ruler. Move k moves disk 1 + the number of zeros at the end of k in binary, and k & −k keeps only the lowest 1 bit of k, so its bit length is the disk:

```pseudo
function disk_at(k)                             // O(1), for any k up to 2^n - 1
    return bit_length(k and (-k))
```

> [!worked] Three disks
> The moves are (1, 1, 3), (2, 1, 2), (1, 3, 2), (3, 1, 3), (1, 2, 1), (2, 2, 3), (1, 1, 3): 7 = 2³ − 1, in 15 calls. Move 1,000,000 of 20 disks: 1,000,000 ends in 6 zeros in binary, so disk 7 moves. The biggest of 20 disks moves once, at move 2^19 = 524,288.

> [!mistakes]
> - The same roles of the pegs in both recursive calls.
> - Counting the calls as 2^n − 1: that is the number of moves; the calls include the 0-disk calls.
> - Using k & (k − 1), which removes the lowest 1 bit, instead of k & −k.

## Gray code

The task: the reflected Gray code of n bits, a list of the numbers 0 to 2^n − 1 starting at 0 in which each number differs from the one before in exactly one bit.

The slow way tries every order of the other numbers: for 3 bits 18 of the 5,040 orders work, and for 4 bits there are 15! = 1,307,674,368,000 orders. Many orders work, and the problem asks for one of them:

```pseudo
function gray_search(n)                         // (2^n - 1)! orders
    count = 0
    for each order of the numbers 1 .. 2^n - 1
        if 0 followed by the order changes one bit at each step
            count = count + 1
    return count
```

Reflect: the code of n − 1 bits, then the same list backwards with 2^(n − 1) added to each number of the second half (a leading 1). Inside each half the neighbours differ in one bit as before, and at the join the two neighbours are the same number, with a leading 0 and a leading 1. The base case is 0 bits, the list [0]:

```pseudo
function gray(n)                                // 2^n numbers
    if n == 0
        return [0]
    before = gray(n - 1)
    return before followed by (x + 2^(n - 1) for each x in reverse(before))
```

The reflection copies the bits of i backwards in the second half and puts a 1 in front, so the code of i has the same top bit as i, and every other bit of the code is a bit of i xor the bit above it: i xor (i shifted right once). No list at all:

```pseudo
function gray_of(i)                             // O(1)
    return i xor (i shift right 1)
```

> [!worked] Three bits
> 2 bits: 00, 01, 11, 10. Reflected with a leading 0 and 1: 000, 001, 011, 010, 110, 111, 101, 100, which is 0, 1, 3, 2, 6, 7, 5, 4. By formula: i = 5 = 101, i >> 1 = 010, XOR 111 = 7, the entry of the list at i = 5. The bit that changes between the codes of i − 1 and i is the number of zeros at the end of i: 0, 1, 0, 2, 0, 1, 0, 3, ...

> [!mistakes]
> - Repeating the same list instead of the reversed one: the join is the same number twice.
> - Using i xor (i shifted left): it adds a bit and is not the reflected code.
> - Forgetting the leading 1 on the mirror image.

## Kth Symbol

The task: row 1 is 0, and in each next row every 0 becomes 01 and every 1 becomes 10. Find the symbol at place k of row n (places count from 1), for n up to 500.

The slow way builds the rows: row n has 2^(n − 1) symbols, 524,288 for row 20, and for row 500 more than the atoms in the universe:

```pseudo
function kth_symbol_rows(n, k)                  // 2^(n - 1) symbols
    row = "0"
    repeat n - 1 times
        row = row with each 0 replaced by 01 and each 1 by 10
    return the symbol at place k of row
```

Every symbol has two children in the row below it: place p of row n − 1 becomes the places 2p − 1 and 2p of row n. The first child is the symbol itself and the second is its opposite. So place k of row n is the place (k + 1) div 2 of row n − 1, kept when k is odd and flipped when k is even. The base case is row 1, which is 0. One call for each row:

```pseudo
function kth_symbol(n, k)                       // n calls, whatever k is
    if n == 1
        return 0
    above = kth_symbol(n - 1, (k + 1) div 2)
    if k is odd
        return above
    return 1 - above
```

Count the places from 0: write k − 1. The place above has the number (k − 1) div 2, which is k − 1 shifted right by one bit, and the symbol is flipped exactly when k is even, when the lowest bit of k − 1 is 1. So going up flips the symbol once for each 1 bit of k − 1, and the answer is 0 flipped that many times: the parity of the number of 1 bits of k − 1. It does not depend on n (this is the Thue–Morse sequence):

```pseudo
function kth_symbol_fast(k)                     // O(log k)
    return (number of 1 bits of k - 1) mod 2
```

> [!worked] Place 6 of row 4
> The places go 6, 3, 2, 1: row 1 gives 0, place 2 is flipped to 1, place 3 is kept as 1, and place 6 is flipped to 0. By bits: k − 1 = 5 = 101 has two 1 bits, so 0. The first 16 symbols are 0 1 1 0 1 0 0 1 1 0 0 1 0 1 1 0.

> [!mistakes]
> - Using the bits of k: the places count from 1, so it is k − 1.
> - Building the row for a big n: 2^499 symbols.
> - Plain numbers in JavaScript for k near 2^499.

## A recipe

1. **Write the slow way and count what it looks at:** all the positions, all the orders, a whole row.
2. **Write the recursion that is the idea:** a call on a smaller case, with the pieces joined (aside, biggest, back; code, mirror; the place above).
3. **Look at the index in binary.** Which part of the recursion depends on a bit of the index (odd or even, the top bit, the lowest 1 bit)?
4. **Unroll the recursion** into a formula: a count of 1 bits, a shift and an XOR, a count of trailing zeros.
5. **Check the formula against the recursion** for every small case.
6. **Keep the recursion for the problem that asks for the whole list** (Hanoi, Gray Code), since the list is what is wanted.

```mermaid
flowchart TD
  Q["A recursion over<br>a doubling structure"] --> R["Write the recursion<br>on the smaller case"]
  R --> B{"Does the index decide<br>what is kept or flipped?"}
  B -->|"yes"| U["Read the index in binary<br>and unroll"]
  B -->|"no"| K["Keep the recursion"]
  U --> F["A formula: count of 1 bits,<br>shift and XOR, trailing zeros"]
```
Figure: When a recursion over a doubling structure can be replaced by a formula.

> [!model] A mirror held up to a list. The Gray code doubles by laying the list in front of a mirror: the mirror image starts where the list ended, so the join has no jump. The Tower of Hanoi doubles by carrying the smaller tower aside and back. The symbol rows double by writing each symbol and its opposite. In each, the place of an item in the doubled structure is a binary number, and each level of the recursion reads one bit of it, so the recursion can be replaced by looking at the bits.

> [!say] "For the Tower of Hanoi I move n minus 1 disks to the spare peg, the biggest disk, and n minus 1 back, which is 2 to the n minus 1 moves, and the disk moved at step k is the bit length of k and minus k. The Gray code of n bits is the code of n minus 1 bits and its mirror with a leading 1, and the code of i is i xor i shifted right once. For the kth symbol I ask the place above, kept when k is odd and flipped when even, which unrolls to the parity of the 1 bits of k minus 1."

## Key terms

- **Tower of Hanoi:** a puzzle of n disks on three pegs, moved one at a time, never onto a smaller disk; the shortest solution has 2^n − 1 moves.
- **Ruler function:** the sequence 1, 2, 1, 3, 1, 2, 1, 4, ... of the disks moved in the Tower of Hanoi: 1 + the number of zeros at the end of the move number in binary.
- **Gray code:** an order of the numbers 0 to 2^n − 1 in which successive values differ in one bit.
- **Reflected binary code:** the Gray code made from the code of n − 1 bits, then its mirror image, with a leading 0 on the first half and a leading 1 on the second.
- **Thue–Morse sequence:** 0, 1, 1, 0, 1, 0, 0, 1, ...: the parity of the number of 1 bits of the index, or the rows of 0 → 01, 1 → 10.
- **Unrolling a recursion:** replacing the calls by the formula they work out, here a count of bits.
- **Parity:** whether a count is even (0) or odd (1).

## Interview questions

### Solve the Tower of Hanoi and say how many moves it takes. {basic}

To move k disks from A to C with the spare B: move k − 1 disks from A to B, move the biggest disk from A to C, move k − 1 disks from B to C. The base case is 0 disks. The moves satisfy T(k) = 2 T(k − 1) + 1, which is 2^k − 1, and it is the minimum: the biggest disk must move, with all the others on the spare peg.

### Which disk moves at step k of the Tower of Hanoi? {tricky}

The one with the number of trailing zeros of k, plus 1: the lowest 1 bit of k, k & −k, has a bit length that equals the disk. The smallest disk moves on the odd steps, the next one every fourth step starting at 2, and so on, like the marks of a ruler.

### Generate an n-bit Gray code. {basic}

Recursively: the list for n − 1 bits, then the same list reversed with a leading 1 added. Or directly: the code of i is i xor (i shifted right once). Successive codes differ in one bit, and the bit that changes at step i is the number of trailing zeros of i.

### Row 1 is 0 and each row replaces 0 by 01 and 1 by 10. Find the kth symbol of row n for n up to 10^9. {tricky}

The symbol at place k of row n comes from the place (k + 1) div 2 of row n − 1, kept when k is odd and flipped when k is even. Unrolled, it is the parity of the number of 1 bits of k − 1, so n does not matter. O(log k).

### How do you turn a recursion into a formula? {scenario}

Write it for small cases and see which part depends on the bits of the index (odd or even, the top bit, the lowest 1 bit). Then unroll the calls: each level looks at one bit, so a loop over the bits, or a count of bits, replaces the recursion. Check the formula against the recursion for every small case.

> [!cheat]
> - Hanoi: aside, biggest, back; 2^n − 1 moves, 2^(n + 1) − 1 calls; disk at move k = bit_length(k & −k).
> - Gray: gray(n) = gray(n − 1) + reversed with a leading 1; code of i = i ^ (i >> 1); the bit that changes at i = trailing zeros of i.
> - Kth symbol: place k comes from place (k + 1) // 2 above, flipped if k is even; answer = parity of the 1 bits of k − 1.
> - Recipe: slow way, recursion, index in binary, unroll, check.

**Further reading:** Wikipedia, "Tower of Hanoi" · Wikipedia, "Gray code" · Wikipedia, "Thue–Morse sequence"
