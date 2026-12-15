# Bit Manipulation 2

<!-- hero: bits -->
**Track 04: Advanced DSA 1 · Lecture 39 of 182 · Day 40** · Prerequisites: [Bit Manipulation 1](../08-bit-manipulation-1/README.md) (lecture 38): XOR cancelling, one bit position at a time, and adding with XOR and AND; [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md) (lecture 6): the lowest 1 bit (`d & -d`), reversing bits and Smallest XOR; [Number Systems and Bit Manipulation](../../02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md) (lecture 5): shifts and two's complement

> [!sixty]
> 1. **Two single values among pairs (Single Number III):** XOR everything to get `x ^ y`, take its lowest 1 bit `d & -d` (a place where x and y differ), and split the list by that bit: equal values land in the same group, so each group XORs to one of the two. Three passes, O(1) memory.
> 2. **Counting all the 1 bits of 1 to A:** bit b of the numbers repeats every `2^(b+1)`: `2^b` zeros then `2^b` ones. In 0..A there are `(A + 1) // 2^(b+1)` full cycles of `2^b` ones, plus `max(0, (A + 1) % 2^(b+1) - 2^b)` from the last partial one. 31 columns instead of A numbers: 14,846,928,141 ones up to 10⁹.
> 3. **Strange Equality:** `A + X == A ^ X` exactly when there is no carry, that is `A & X == 0`. With L the number of bits of A, the largest such X below A is `(2^L - 1) ^ A` and the smallest such Y above A is `2^L`: for A = 5, X = 2 and Y = 8, and `X ^ Y` is 10.
> 4. **Dividing with shifts:** the answer is a sum of pieces `b * 2^k`. Taking b away one at a time costs the answer (2,147,483,647 subtractions); going over k from 31 down to 0 and taking `b << k` away when it fits costs 32 steps, and the bits set are the bits of the answer (binary long division).
> 5. **The three tools of the lecture:** look at the position where two values differ, count a bit column by its cycle, and decide the answer bit by bit from the top.

## Roadmap

[Bit Manipulation 1](../08-bit-manipulation-1/README.md) treated a list of numbers with XOR, and counted pairs by bit position. This lecture goes further in three directions. It finds **two** values without a partner, by splitting the list at a bit where they differ. It counts the 1 bits of **all the numbers up to A** without visiting them, by the cycle of each bit position. And it turns two arithmetic questions into bit questions: when does `A + X` equal `A ^ X` (Strange Equality), and how to divide with shifts and subtractions (Divide Integers).

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The day has six problems in the problem map. Three are on the site already: [Single Number III](/practice/code/single-number-iii/), [Smallest XOR](/practice/code/smallest-xor/) and [Reverse Bits](/practice/code/reverse-bits/); the last two were taught in [lecture 6](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md). Three are new: Count Total Set Bits, Strange Equality and Divide Integers. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own. Single Number III is built up here, from the slow way, since lecture 6 gave only the finished version.

After this lecture you will be able to:

- find two values that appear once among pairs, by XOR and a bit where they differ
- count the 1 bits of all the numbers from 1 to A in 31 steps, from the cycle of each bit position
- say when `A + X` equals `A ^ X`, and find the nearest such numbers above and below A
- divide two integers with shifts and subtractions, with the sign and the overflow case right
- say what each of these costs, and what removes the waste

> [!key] After XOR over the list, `x ^ y` has a 1 exactly where the two single values differ, and the lowest one splits the list into two groups, one for each value. The bit b of the numbers 0, 1, 2, ... is `2^b` zeros then `2^b` ones, repeating, which counts its 1s up to A in O(1). `A + X == A ^ X` exactly when `A & X == 0`. And a quotient is found by trying `b << k` from the biggest k down, taking it away when it fits, in 32 steps.

## A puzzle: the two odd socks

A drawer holds socks in pairs, except for two socks that have no partner, and you may only compare them by colour, **one number each**. A friend says: "Add up the colours in a clever way and the pairs disappear." You compute the XOR of all the colours and get 6, which is 110 in binary. Now there are two socks, x and y, and x ^ y = 6. What can you say about them?

The XOR is 6, not 0, so x and y are **different**, and wherever the XOR has a 1, one of them has a 1 and the other a 0. The lowest 1 of 6 is the bit worth 2: one of the two numbers has that bit set and the other does not. So split the socks into two heaps by that bit. A pair of equal socks always goes into the **same** heap, so each heap is a heap of pairs and one odd sock: a problem you already know how to solve. That is Single Number III, and the first section builds it up.

## Single Number III: two values without a partner

[Single Number III](/practice/code/single-number-iii/) gives a list in which every value appears twice, except two values that appear once each. It asks for the two, smaller first.

### By hand

What are the two single values in [1, 2, 1, 3, 2, 5]?

<details>
<summary>Answer</summary>

The 1s pair up and the 2s pair up. The values with no partner are **3 and 5**.

</details>

### Step 1: count each value

Keep a counter for each value that has been seen, and return the two whose count is 1.

````carousel

```python
# Step 1, the slow way: Single Number III. Every value appears twice,
# except two values that appear once each. Find both. Count each value
# with a dictionary, and return the two whose count is 1, smaller first.
# We report how many counters were kept.
def single_number_iii_counts(nums):
    counts = {}
    for x in nums:
        counts[x] = counts.get(x, 0) + 1
    found = sorted(v for v, times in counts.items() if times == 1)
    return found, len(counts)


for nums in ([1, 2, 1, 3, 2, 5], [7, 9], [-4, 6, -4, 8, 6, 1],
             [10**9, 5, 10**9, 6]):
    print(f"{str(nums):26s} -> {single_number_iii_counts(nums)}")
print("n = 999,998 items: about 500,000 counters")
```

```text
[1, 2, 1, 3, 2, 5]         -> ([3, 5], 4)
[7, 9]                     -> ([7, 9], 2)
[-4, 6, -4, 8, 6, 1]       -> ([1, 8], 4)
[1000000000, 5, 1000000000, 6] -> ([5, 6], 3)
n = 999,998 items: about 500,000 counters
```

<!-- slide -->

```javascript
// Step 1, the slow way: Single Number III. Every value appears twice,
// except two values that appear once each. Find both. Count each value
// with a dictionary, and return the two whose count is 1, smaller first.
// We report how many counters were kept.
const byValue = (x, y) => x - y;
const show = (xs) => "[" + xs.join(", ") + "]";

function singleNumberIIIcounts(nums) {
  const counts = new Map();
  for (const x of nums) counts.set(x, (counts.get(x) || 0) + 1);
  const found = [...counts].filter(([, times]) => times === 1)
    .map(([value]) => value).sort(byValue);
  return `(${show(found)}, ${counts.size})`;
}

const cases = [[1, 2, 1, 3, 2, 5], [7, 9], [-4, 6, -4, 8, 6, 1],
  [1e9, 5, 1e9, 6]];
for (const nums of cases) {
  console.log(`${show(nums).padEnd(26)} -> ${singleNumberIIIcounts(nums)}`);
}
console.log("n = 999,998 items: about 500,000 counters");
```

```text
[1, 2, 1, 3, 2, 5]         -> ([3, 5], 4)
[7, 9]                     -> ([7, 9], 2)
[-4, 6, -4, 8, 6, 1]       -> ([1, 8], 4)
[1000000000, 5, 1000000000, 6] -> ([5, 6], 3)
n = 999,998 items: about 500,000 counters
```

````

It is right, and it keeps a counter for every different value: for a million items, about 500,000.

### Step 2: split at a bit where they differ

The XOR of the whole list is `x ^ y`: the pairs cancel, and only the two singles are left. It is not 0, since x and y are different, so it has a 1 somewhere, and a 1 in `x ^ y` means that exactly one of x and y has that bit. Take the **lowest** 1 bit of `x ^ y`, which is `d & -d` (the trick of [lecture 6](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md): in two's complement, negating flips all the bits above the lowest 1 and keeps it). Split the list by that bit: the numbers that have it, and those that do not. The two copies of any value are equal, so they have the same bit and go to the **same** group; and x and y go to different groups. XOR each group: the pairs cancel, and what is left in each group is one of the two singles.

````carousel

```python
# Step 2, the finished version: XOR the whole list. The pairs cancel, and
# what is left is x ^ y, where x and y are the two single values. It has
# a 1 exactly where x and y differ. Take the lowest such bit: x has it and
# y does not, or the other way round. Split the list by that bit: the two
# copies of any other value fall in the same group (they are equal), so
# each group is a Single Number problem, with x in one and y in the other.
# XOR each group. Step 1 is the check.
def single_number_iii(nums, show=False):
    both = 0
    for x in nums:
        both ^= x
    low = both & -both
    first = second = 0
    for x in nums:
        if x & low:
            first ^= x
        else:
            second ^= x
    if show:
        print(f"  x ^ y = {both:04b}, the lowest 1 bit is {low:04b}")
        print(f"  with the bit: {first}, without it: {second}")
    return sorted([first, second])


def single_number_iii_counts(nums):
    counts = {}
    for x in nums:
        counts[x] = counts.get(x, 0) + 1
    return sorted(v for v, times in counts.items() if times == 1)


print("[1, 2, 1, 3, 2, 5]:")
print("  singles", single_number_iii([1, 2, 1, 3, 2, 5], show=True))
for nums in ([7, 9], [-4, 6, -4, 8, 6, 1], [10**9, 5, 10**9, 6]):
    print(f"{str(nums):26s} -> {single_number_iii(nums)}")
seed = 7
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    pairs = seed % 6
    values = []
    while len(values) < pairs + 2:
        seed = (seed * 75 + 74) % 65537
        if seed % 201 - 100 not in values:
            values.append(seed % 201 - 100)
    items = values[2:] * 2 + values[:2]
    for i in range(len(items) - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed % (i + 1)
        items[i], items[j] = items[j], items[i]
    wrong += single_number_iii(items) != single_number_iii_counts(items)
print("500 random lists against step 1:", wrong, "wrong")
```

```text
[1, 2, 1, 3, 2, 5]:
  x ^ y = 0110, the lowest 1 bit is 0010
  with the bit: 3, without it: 5
  singles [3, 5]
[7, 9]                     -> [7, 9]
[-4, 6, -4, 8, 6, 1]       -> [1, 8]
[1000000000, 5, 1000000000, 6] -> [5, 6]
500 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: XOR the whole list. The pairs cancel, and
// what is left is x ^ y, where x and y are the two single values. It has
// a 1 exactly where x and y differ. Take the lowest such bit: x has it and
// y does not, or the other way round. Split the list by that bit: the two
// copies of any other value fall in the same group (they are equal), so
// each group is a Single Number problem, with x in one and y in the other.
// XOR each group. Step 1 is the check.
const byValue = (x, y) => x - y;
const show = (xs) => "[" + xs.join(", ") + "]";
const bits = (x) => x.toString(2).padStart(4, "0");

function singleNumberIII(nums, trace = false) {
  let both = 0;
  for (const x of nums) both ^= x;
  const low = both & -both;
  let first = 0;
  let second = 0;
  for (const x of nums) {
    if (x & low) first ^= x;
    else second ^= x;
  }
  if (trace) {
    console.log(`  x ^ y = ${bits(both)}, ` +
      `the lowest 1 bit is ${bits(low)}`);
    console.log(`  with the bit: ${first}, without it: ${second}`);
  }
  return [first, second].sort(byValue);
}

function singleNumberIIIcounts(nums) {
  const counts = new Map();
  for (const x of nums) counts.set(x, (counts.get(x) || 0) + 1);
  return [...counts].filter(([, times]) => times === 1)
    .map(([value]) => value).sort(byValue);
}

console.log("[1, 2, 1, 3, 2, 5]:");
console.log("  singles", show(singleNumberIII([1, 2, 1, 3, 2, 5], true)));
for (const nums of [[7, 9], [-4, 6, -4, 8, 6, 1], [1e9, 5, 1e9, 6]]) {
  console.log(`${show(nums).padEnd(26)} -> ${show(singleNumberIII(nums))}`);
}
let seed = 7;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const pairs = seed % 6;
  const values = [];
  while (values.length < pairs + 2) {
    seed = (seed * 75 + 74) % 65537;
    const v = (seed % 201) - 100;
    if (!values.includes(v)) values.push(v);
  }
  const rest = values.slice(2);
  const items = [...rest, ...rest, values[0], values[1]];
  for (let i = items.length - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = seed % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  if (show(singleNumberIII(items)) !== show(singleNumberIIIcounts(items))) {
    wrong++;
  }
}
console.log("500 random lists against step 1:", wrong, "wrong");
```

```text
[1, 2, 1, 3, 2, 5]:
  x ^ y = 0110, the lowest 1 bit is 0010
  with the bit: 3, without it: 5
  singles [3, 5]
[7, 9]                     -> [7, 9]
[-4, 6, -4, 8, 6, 1]       -> [1, 8]
[1000000000, 5, 1000000000, 6] -> [5, 6]
500 random lists against step 1: 0 wrong
```

````

For [1, 2, 1, 3, 2, 5] the XOR is 3 ^ 5 = 110, the lowest 1 bit is 010, the group with that bit holds 2, 2 and 3 (XOR 3), and the other holds 1, 1 and 5 (XOR 5). Three passes and three numbers of memory. The check is step 1 on 500 random lists, negative values included.

## Count Total Set Bits: the 1 bits of 1 to A

[Count Total Set Bits](/practice/code/count-total-set-bits/) asks for the total number of 1 bits in the binary forms of all the numbers from 1 to A, modulo 10⁹ + 7, for A up to 10⁹.

### By hand

How many 1 bits do the numbers from 1 to 6 have, all together?

<details>
<summary>Answer</summary>

1 = 1 bit, 2 = 1, 3 = 11 (2), 4 = 1, 5 = 101 (2), 6 = 110 (2): 1 + 1 + 2 + 1 + 2 + 2 = **9**.

</details>

### Step 1: count the bits of each number

For each number from 1 to A, count its 1 bits with the trick `x & (x - 1)`, which removes the lowest 1 bit ([lecture 6](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md)), and add them up.

````carousel

```python
# Step 1, the slow way: Count Total Set Bits. How many 1 bits are there
# in the binary forms of all the numbers from 1 to A together? Count the
# 1 bits of each number, one at a time (n & (n - 1) removes the lowest 1
# bit), and add them up. We count the numbers looked at.
def total_set_bits_each(a):
    total = 0
    for x in range(1, a + 1):
        while x:
            x &= x - 1
            total += 1
    return total, a


for a in (1, 3, 6, 13, 100, 10**5):
    print(f"A = {a}: {total_set_bits_each(a)}")
print("A = 10^9: a billion numbers, and 14.8 billion 1 bits in all")
```

```text
A = 1: (1, 1)
A = 3: (4, 3)
A = 6: (9, 6)
A = 13: (25, 13)
A = 100: (319, 100)
A = 100000: (815030, 100000)
A = 10^9: a billion numbers, and 14.8 billion 1 bits in all
```

<!-- slide -->

```javascript
// Step 1, the slow way: Count Total Set Bits. How many 1 bits are there
// in the binary forms of all the numbers from 1 to A together? Count the
// 1 bits of each number, one at a time (n & (n - 1) removes the lowest 1
// bit), and add them up. We count the numbers looked at.
function totalSetBitsEach(a) {
  let total = 0;
  for (let x = 1; x <= a; x++) {
    for (let y = x; y; y &= y - 1) total += 1;
  }
  return `(${total}, ${a})`;
}

for (const a of [1, 3, 6, 13, 100, 1e5]) {
  console.log(`A = ${a}: ${totalSetBitsEach(a)}`);
}
console.log("A = 10^9: a billion numbers, and 14.8 billion 1 bits in all");
```

```text
A = 1: (1, 1)
A = 3: (4, 3)
A = 6: (9, 6)
A = 13: (25, 13)
A = 100: (319, 100)
A = 100000: (815030, 100000)
A = 10^9: a billion numbers, and 14.8 billion 1 bits in all
```

````

It is right: 9 for A = 6, 25 for A = 13, 319 for A = 100. It looks at every number, so for A = 10⁹ it looks at a billion numbers, and 14.8 billion 1 bits.

### Step 2: count by bit position

Write the numbers 0 to 15 in binary and read the **columns** instead of the rows. Bit 0 goes 0 1 0 1 ..., bit 1 goes 0 0 1 1 0 0 1 1 ..., bit 2 goes 0 0 0 0 1 1 1 1 ... Each column is a **cycle** that repeats: bit b is 0 for `2^b` numbers, then 1 for `2^b` numbers, over and over. The total is the sum of the 1s of the columns, and the program below finds them by walking down each column. It does the same number of steps as step 1 (31 columns of A numbers), but the pattern is now in front of you.

````carousel

```python
# Step 2: count by bit position instead of by number. Write the numbers 0
# to 15 in binary, and read the columns: bit 0 goes 0 1 0 1 ..., bit 1
# goes 0 0 1 1 0 0 1 1 ..., bit 2 goes 0 0 0 0 1 1 1 1 ... Each column
# repeats: bit b is 0 for 2^b numbers, then 1 for 2^b numbers, over and
# over. Count the 1s of each column among 1..A by walking down it. It is
# the same number of steps as step 1, but the pattern is now visible.
def total_set_bits_columns(a):
    total = 0
    for bit in range(31):
        for x in range(1, a + 1):
            total += x >> bit & 1
    return total


print("bit 3 2 1 0")
for x in range(16):
    print(f"  {x:2d}: {x:04b}")
for bit in range(4):
    column = "".join(str(x >> bit & 1) for x in range(32))
    print(f"column {bit}: {column}")
for a in (1, 3, 6, 13, 100):
    print(f"A = {a}: {total_set_bits_columns(a)}")
```

```text
bit 3 2 1 0
   0: 0000
   1: 0001
   2: 0010
   3: 0011
   4: 0100
   5: 0101
   6: 0110
   7: 0111
   8: 1000
   9: 1001
  10: 1010
  11: 1011
  12: 1100
  13: 1101
  14: 1110
  15: 1111
column 0: 01010101010101010101010101010101
column 1: 00110011001100110011001100110011
column 2: 00001111000011110000111100001111
column 3: 00000000111111110000000011111111
A = 1: 1
A = 3: 4
A = 6: 9
A = 13: 25
A = 100: 319
```

<!-- slide -->

```javascript
// Step 2: count by bit position instead of by number. Write the numbers 0
// to 15 in binary, and read the columns: bit 0 goes 0 1 0 1 ..., bit 1
// goes 0 0 1 1 0 0 1 1 ..., bit 2 goes 0 0 0 0 1 1 1 1 ... Each column
// repeats: bit b is 0 for 2^b numbers, then 1 for 2^b numbers, over and
// over. Count the 1s of each column among 1..A by walking down it. It is
// the same number of steps as step 1, but the pattern is now visible.
function totalSetBitsColumns(a) {
  let total = 0;
  for (let bit = 0; bit < 31; bit++) {
    for (let x = 1; x <= a; x++) total += (x >> bit) & 1;
  }
  return total;
}

console.log("bit 3 2 1 0");
for (let x = 0; x < 16; x++) {
  const binary = x.toString(2).padStart(4, "0");
  console.log(`  ${String(x).padStart(2)}: ${binary}`);
}
for (let bit = 0; bit < 4; bit++) {
  let column = "";
  for (let x = 0; x < 32; x++) column += (x >> bit) & 1;
  console.log(`column ${bit}: ${column}`);
}
for (const a of [1, 3, 6, 13, 100]) {
  console.log(`A = ${a}: ${totalSetBitsColumns(a)}`);
}
```

```text
bit 3 2 1 0
   0: 0000
   1: 0001
   2: 0010
   3: 0011
   4: 0100
   5: 0101
   6: 0110
   7: 0111
   8: 1000
   9: 1001
  10: 1010
  11: 1011
  12: 1100
  13: 1101
  14: 1110
  15: 1111
column 0: 01010101010101010101010101010101
column 1: 00110011001100110011001100110011
column 2: 00001111000011110000111100001111
column 3: 00000000111111110000000011111111
A = 1: 1
A = 3: 4
A = 6: 9
A = 13: 25
A = 100: 319
```

````

### Step 3: count a column by its cycles

Bit b repeats every `2^(b+1)` numbers, and each full cycle holds `2^b` ones. Among the numbers 0 to A (there are A + 1 of them) there are `(A + 1) // 2^(b+1)` full cycles. The last, **partial** cycle has `(A + 1) % 2^(b+1)` numbers, and only the ones after the first `2^b` zeros count: `max(0, that - 2^b)`. So a column costs O(1), and the whole answer costs 31 columns, whatever A is. (Zero adds no 1 bits, so starting at 0 or at 1 gives the same total.)

<!-- play: bit-cycles -->
````carousel

```python
# Step 3, the finished version: count a column by its cycles. Bit b of the
# numbers 0 to A (there are A + 1 of them) repeats every 2^(b+1) numbers:
# 2^b zeros, then 2^b ones. A full cycle holds 2^b ones, and there are
# (A + 1) // 2^(b+1) full cycles. The last, partial cycle has
# (A + 1) % 2^(b+1) numbers, and only those after the first 2^b zeros are
# ones: max(0, that - 2^b). Add the columns. 31 columns, no loop over the
# numbers. Step 2 is kept as the check.
def total_set_bits(a, show=False):
    total = 0
    for bit in range(31):
        period = 1 << (bit + 1)
        cycles, rest = divmod(a + 1, period)
        ones = cycles * (period // 2) + max(0, rest - period // 2)
        if show and bit < 4:
            print(f"  bit {bit}: {cycles} cycles of {period}, "
                  f"{rest} left over: {ones} ones")
        total += ones
    return total


def total_set_bits_columns(a):
    return sum(x >> bit & 1 for bit in range(31) for x in range(1, a + 1))


print("A = 13:")
print("  total", total_set_bits(13, show=True))
for a in (1, 3, 6, 100, 10**5):
    print(f"A = {a}: {total_set_bits(a)}")
print("A = 10^9:", total_set_bits(10**9))
print("A = 2^30 - 1:", total_set_bits(2**30 - 1), "= 30 * 2^29")
wrong = 0
for a in range(0, 700):
    wrong += total_set_bits(a) != total_set_bits_columns(a)
print("every A below 700 against step 2:", wrong, "wrong")
```

```text
A = 13:
  bit 0: 7 cycles of 2, 0 left over: 7 ones
  bit 1: 3 cycles of 4, 2 left over: 6 ones
  bit 2: 1 cycles of 8, 6 left over: 6 ones
  bit 3: 0 cycles of 16, 14 left over: 6 ones
  total 25
A = 1: 1
A = 3: 4
A = 6: 9
A = 100: 319
A = 100000: 815030
A = 10^9: 14846928141
A = 2^30 - 1: 16106127360 = 30 * 2^29
every A below 700 against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: count a column by its cycles. Bit b of the
// numbers 0 to A (there are A + 1 of them) repeats every 2^(b+1) numbers:
// 2^b zeros, then 2^b ones. A full cycle holds 2^b ones, and there are
// (A + 1) // 2^(b+1) full cycles. The last, partial cycle has
// (A + 1) % 2^(b+1) numbers, and only those after the first 2^b zeros are
// ones: max(0, that - 2^b). Add the columns. 31 columns, no loop over the
// numbers. Step 2 is kept as the check.
function totalSetBits(a, trace = false) {
  let total = 0;
  for (let bit = 0; bit < 31; bit++) {
    const period = 2 ** (bit + 1);
    const cycles = Math.floor((a + 1) / period);
    const rest = (a + 1) % period;
    const ones = cycles * (period / 2) + Math.max(0, rest - period / 2);
    if (trace && bit < 4) {
      console.log(`  bit ${bit}: ${cycles} cycles of ${period}, ` +
        `${rest} left over: ${ones} ones`);
    }
    total += ones;
  }
  return total;
}

function totalSetBitsColumns(a) {
  let total = 0;
  for (let bit = 0; bit < 31; bit++) {
    for (let x = 1; x <= a; x++) total += (x >> bit) & 1;
  }
  return total;
}

console.log("A = 13:");
console.log("  total", totalSetBits(13, true));
for (const a of [1, 3, 6, 100, 1e5]) {
  console.log(`A = ${a}: ${totalSetBits(a)}`);
}
console.log("A = 10^9:", totalSetBits(1e9));
console.log("A = 2^30 - 1:", totalSetBits(2 ** 30 - 1), "= 30 * 2^29");
let wrong = 0;
for (let a = 0; a < 700; a++) {
  if (totalSetBits(a) !== totalSetBitsColumns(a)) wrong++;
}
console.log("every A below 700 against step 2:", wrong, "wrong");
```

```text
A = 13:
  bit 0: 7 cycles of 2, 0 left over: 7 ones
  bit 1: 3 cycles of 4, 2 left over: 6 ones
  bit 2: 1 cycles of 8, 6 left over: 6 ones
  bit 3: 0 cycles of 16, 14 left over: 6 ones
  total 25
A = 1: 1
A = 3: 4
A = 6: 9
A = 100: 319
A = 100000: 815030
A = 10^9: 14846928141
A = 2^30 - 1: 16106127360 = 30 * 2^29
every A below 700 against step 2: 0 wrong
```

````

For A = 13 the columns hold 7, 6, 6 and 6 ones, 25 in all, as step 1 counted. For A = 10⁹ the total is **14,846,928,141**, which is 846,928,043 modulo 10⁹ + 7, and `2^30 - 1` gives `30 * 2^29` (every one of its 30 columns is half ones). The check is step 2 for every A below 700.

## Strange Equality: when does the sum have no carry?

[Strange Equality](/practice/code/strange-equality/) gives a number A, and defines X as the **largest** number below A with `A + X == A ^ X`, and Y as the **smallest** number above A with `A + Y == A ^ Y`. It asks for `X ^ Y`.

### By hand

For A = 5, which numbers X below 16 have `5 + X == 5 ^ X`? What are X, Y and the answer?

<details>
<summary>Answer</summary>

Trying 0 to 15: `5 + X == 5 ^ X` holds for **0, 2, 8 and 10**. The largest below 5 is **X = 2** (5 + 2 = 7 and 5 ^ 2 = 7). The smallest above 5 is **Y = 8** (5 + 8 = 13 and 5 ^ 8 = 13). The answer is 2 ^ 8 = **10**.

</details>

### Step 1: search

Start at A − 1 and go down until the equality holds, and at A + 1 and go up. We count the tries.

````carousel

```python
# Step 1, the slow way: Strange Equality. For a number A, let X be the
# largest number below A with A + X == A ^ X, and Y the smallest number
# above A with A + Y == A ^ Y. Return X ^ Y. Search: X from A - 1 down,
# Y from A + 1 up, and stop at the first that works. We count the tries,
# and print which numbers below 16 work for A = 5.
def strange_equality_search(a):
    x = a - 1
    tries = 1
    while a + x != a ^ x:
        x -= 1
        tries += 1
    y = a + 1
    tries += 1
    while a + y != a ^ y:
        y += 1
        tries += 1
    return x, y, x ^ y, tries


print("which numbers X have 5 + X == 5 ^ X:",
      [x for x in range(16) if 5 + x == 5 ^ x])
for a in (1, 5, 8, 12, 100, 1023, 1024):
    print(f"A = {a}: {strange_equality_search(a)}")
print("A = 10^9: the search for Y alone takes 73,741,824 steps")
```

```text
which numbers X have 5 + X == 5 ^ X: [0, 2, 8, 10]
A = 1: (0, 2, 2, 2)
A = 5: (2, 8, 10, 6)
A = 8: (7, 16, 23, 9)
A = 12: (3, 16, 19, 13)
A = 100: (27, 128, 155, 101)
A = 1023: (0, 1024, 1024, 1024)
A = 1024: (1023, 2048, 3071, 1025)
A = 10^9: the search for Y alone takes 73,741,824 steps
```

<!-- slide -->

```javascript
// Step 1, the slow way: Strange Equality. For a number A, let X be the
// largest number below A with A + X == A ^ X, and Y the smallest number
// above A with A + Y == A ^ Y. Return X ^ Y. Search: X from A - 1 down,
// Y from A + 1 up, and stop at the first that works. We count the tries,
// and print which numbers below 16 work for A = 5.
function strangeEqualitySearch(a) {
  let x = a - 1;
  let tries = 1;
  while (a + x !== (a ^ x)) {
    x -= 1;
    tries += 1;
  }
  let y = a + 1;
  tries += 1;
  while (a + y !== (a ^ y)) {
    y += 1;
    tries += 1;
  }
  return `(${x}, ${y}, ${x ^ y}, ${tries})`;
}

const works = [];
for (let x = 0; x < 16; x++) if (5 + x === (5 ^ x)) works.push(x);
console.log("which numbers X have 5 + X == 5 ^ X:",
  "[" + works.join(", ") + "]");
for (const a of [1, 5, 8, 12, 100, 1023, 1024]) {
  console.log(`A = ${a}: ${strangeEqualitySearch(a)}`);
}
console.log("A = 10^9: the search for Y alone takes 73,741,824 steps");
```

```text
which numbers X have 5 + X == 5 ^ X: [0, 2, 8, 10]
A = 1: (0, 2, 2, 2)
A = 5: (2, 8, 10, 6)
A = 8: (7, 16, 23, 9)
A = 12: (3, 16, 19, 13)
A = 100: (27, 128, 155, 101)
A = 1023: (0, 1024, 1024, 1024)
A = 1024: (1023, 2048, 3071, 1025)
A = 10^9: the search for Y alone takes 73,741,824 steps
```

````

It is right, and the cost is the distance to the answer: 101 tries for A = 100, and for A = 10⁹ the search for Y alone is 73,741,824 steps.

### Step 2: no carry means no common bit

In [lecture 38](../08-bit-manipulation-1/README.md) the XOR of two numbers was their sum **with every carry forgotten**, and a carry is made in a position where **both** have a 1. So `A + X == A ^ X` exactly when there is no carry, that is, when **A and X have no 1 bit in common**: `A & X == 0`. Look at the numbers that work for A = 5 (101): 0, 2, 8, 10, all of them without the bits 0 and 2.

Let L be the number of bits of A, so the top 1 bit of A is bit L − 1. For **X below A**: X can have a 1 in every position where A has a 0, and the best choice below A is exactly that, `X = (2^L - 1) ^ A` (all the zeros of A under its top bit turned to ones; it is below A, because X has a 0 where A has its top 1). For **Y above A**: Y cannot have the top bit of A, and a number with the same number of bits would need it, so Y has more bits than A, and the smallest such number with no common bit is `Y = 2^L`. Then `X ^ Y = X + 2^L`, since Y is a single bit above all of X.

````carousel

```python
# Step 2, the finished version: when is A + X == A ^ X? A ^ X is A + X
# with every carry forgotten (lecture 38), so they are equal exactly when
# there is no carry: no bit position where both A and X have a 1, that is
# A & X == 0. Let L be the number of bits of A (its top bit is bit L - 1).
# X < A with no bit in common: the best X has a 0 where A has its top 1,
# and a 1 in every position where A has a 0: X = (2^L - 1) ^ A. Y > A with
# no bit in common cannot have the top bit of A, so it needs a bit higher
# up, and the smallest such number is Y = 2^L. Then X ^ Y = X + 2^L.
# Step 1 is the check.
def strange_equality(a):
    length = a.bit_length()
    x = (1 << length) - 1 ^ a
    y = 1 << length
    return x, y, x ^ y


def strange_equality_search(a):
    x = a - 1
    while a + x != a ^ x:
        x -= 1
    y = a + 1
    while a + y != a ^ y:
        y += 1
    return x, y, x ^ y


for a in (1, 5, 8, 12, 100, 1023, 1024):
    print(f"A = {a}: {strange_equality(a)}")
print("A = 10^9:", strange_equality(10**9))
print("A = 5: X = (8 - 1) ^ 5 =", 7 ^ 5, "and Y = 8")
wrong = sum(strange_equality(a) != strange_equality_search(a)
            for a in range(1, 3000))
print("every A below 3000 against step 1:", wrong, "wrong")
```

```text
A = 1: (0, 2, 2)
A = 5: (2, 8, 10)
A = 8: (7, 16, 23)
A = 12: (3, 16, 19)
A = 100: (27, 128, 155)
A = 1023: (0, 1024, 1024)
A = 1024: (1023, 2048, 3071)
A = 10^9: (73741823, 1073741824, 1147483647)
A = 5: X = (8 - 1) ^ 5 = 2 and Y = 8
every A below 3000 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: when is A + X == A ^ X? A ^ X is A + X
// with every carry forgotten (lecture 38), so they are equal exactly when
// there is no carry: no bit position where both A and X have a 1, that is
// A & X == 0. Let L be the number of bits of A (its top bit is bit L - 1).
// X < A with no bit in common: the best X has a 0 where A has its top 1,
// and a 1 in every position where A has a 0: X = (2^L - 1) ^ A. Y > A with
// no bit in common cannot have the top bit of A, so it needs a bit higher
// up, and the smallest such number is Y = 2^L. Then X ^ Y = X + 2^L.
// Step 1 is the check.
function strangeEquality(a) {
  const length = 32 - Math.clz32(a);
  const x = (2 ** length - 1) ^ a;
  const y = 2 ** length;
  return [x, y, x ^ y];
}

function strangeEqualitySearch(a) {
  let x = a - 1;
  while (a + x !== (a ^ x)) x -= 1;
  let y = a + 1;
  while (a + y !== (a ^ y)) y += 1;
  return [x, y, x ^ y];
}

const text = (xs) => `(${xs.join(", ")})`;
for (const a of [1, 5, 8, 12, 100, 1023, 1024]) {
  console.log(`A = ${a}: ${text(strangeEquality(a))}`);
}
console.log("A = 10^9:", text(strangeEquality(1e9)));
console.log("A = 5: X = (8 - 1) ^ 5 =", 7 ^ 5, "and Y = 8");
let wrong = 0;
for (let a = 1; a < 3000; a++) {
  if (text(strangeEquality(a)) !== text(strangeEqualitySearch(a))) wrong++;
}
console.log("every A below 3000 against step 1:", wrong, "wrong");
```

```text
A = 1: (0, 2, 2)
A = 5: (2, 8, 10)
A = 8: (7, 16, 23)
A = 12: (3, 16, 19)
A = 100: (27, 128, 155)
A = 1023: (0, 1024, 1024)
A = 1024: (1023, 2048, 3071)
A = 10^9: (73741823, 1073741824, 1147483647)
A = 5: X = (8 - 1) ^ 5 = 2 and Y = 8
every A below 3000 against step 1: 0 wrong
```

````

For A = 5, L = 3, X = 7 ^ 5 = 2 and Y = 8. For A = 10⁹ the answer is 1,147,483,647: X = 73,741,823 and Y = 1,073,741,824 (`2^30`). The check is step 1 for every A below 3,000. Note A = 1023 (all ones): X = 0, since no number below 1023 works but 0.

## Divide Integers: dividing with shifts

[Divide Integers](/practice/code/divide-integers/) gives two 32-bit signed integers, a dividend and a divisor that is not 0. It asks for the quotient, with the fraction dropped **toward zero**, **without** using multiplication, division or the remainder operator. If the quotient does not fit in 32 bits (it can only be 2³¹, for −2³¹ divided by −1), it returns 2³¹ − 1.

### By hand

What is 53 divided by 5? What are −7 / 2 and 10 / −3?

<details>
<summary>Answer</summary>

53 / 5 = **10**, with 3 left over (5 × 10 = 50). −7 / 2 is −3.5, dropped toward zero: **−3** (not −4). 10 / −3 is −3.33: **−3**.

</details>

### Step 1: take the divisor away, again and again

Work with the sizes (the absolute values), count how many times the divisor can be taken away, and put the sign on at the end: negative when the two signs differ.

````carousel

```python
# Step 1, the slow way: Divide Integers. Divide a by b (32-bit signed
# integers, b not 0) and drop the fraction towards zero, without the
# operators *, / and %. Take b away from a, as often as it fits, and
# count how often. The sign is positive when a and b have the same sign.
# If the answer does not fit in 32 bits (only -2^31 / -1), return
# 2^31 - 1. We count the subtractions.
LIMIT = 2**31 - 1


def divide_subtract(a, b):
    negative = (a < 0) != (b < 0)
    a, b = abs(a), abs(b)
    quotient = 0
    while a >= b:
        a -= b
        quotient += 1
    if negative:
        return -quotient, quotient
    return min(quotient, LIMIT), quotient


for a, b in [(7, 2), (-7, 2), (10, -3), (-9, -3), (1, 5), (100, 1)]:
    print(f"{a} / {b} = {divide_subtract(a, b)}")
print("2^31 - 1 divided by 1: 2147483647 subtractions")
print("-2^31 divided by -1: 2147483648 subtractions, too big: 2^31 - 1")
```

```text
7 / 2 = (3, 3)
-7 / 2 = (-3, 3)
10 / -3 = (-3, 3)
-9 / -3 = (3, 3)
1 / 5 = (0, 0)
100 / 1 = (100, 100)
2^31 - 1 divided by 1: 2147483647 subtractions
-2^31 divided by -1: 2147483648 subtractions, too big: 2^31 - 1
```

<!-- slide -->

```javascript
// Step 1, the slow way: Divide Integers. Divide a by b (32-bit signed
// integers, b not 0) and drop the fraction towards zero, without the
// operators *, / and %. Take b away from a, as often as it fits, and
// count how often. The sign is positive when a and b have the same sign.
// If the answer does not fit in 32 bits (only -2^31 / -1), return
// 2^31 - 1. We count the subtractions. (BigInt keeps 2^31 exact.)
const LIMIT = 2n ** 31n - 1n;
const abs = (x) => (x < 0n ? -x : x);

function divideSubtract(a, b) {
  const negative = a < 0n !== b < 0n;
  let rest = abs(a);
  const step = abs(b);
  let quotient = 0n;
  while (rest >= step) {
    rest -= step;
    quotient += 1n;
  }
  if (negative) return `(${-quotient}, ${quotient})`;
  return `(${quotient < LIMIT ? quotient : LIMIT}, ${quotient})`;
}

const cases = [[7, 2], [-7, 2], [10, -3], [-9, -3], [1, 5], [100, 1]];
for (const [a, b] of cases) {
  console.log(`${a} / ${b} = ${divideSubtract(BigInt(a), BigInt(b))}`);
}
console.log("2^31 - 1 divided by 1: 2147483647 subtractions");
console.log("-2^31 divided by -1: 2147483648 subtractions, too big:",
  "2^31 - 1");
```

```text
7 / 2 = (3, 3)
-7 / 2 = (-3, 3)
10 / -3 = (-3, 3)
-9 / -3 = (3, 3)
1 / 5 = (0, 0)
100 / 1 = (100, 100)
2^31 - 1 divided by 1: 2147483647 subtractions
-2^31 divided by -1: 2147483648 subtractions, too big: 2^31 - 1
```

````

It is right, and its cost is the answer: 2,147,483,647 subtractions for 2³¹ − 1 divided by 1. Wikipedia calls repeated subtraction the simplest division method and says it takes a number of steps proportional to the quotient, so it is exponentially slower than long division.

### Step 2: take away bigger pieces

Instead of the divisor b, take away b, 2b, 4b, 8b, ..., the biggest piece that still fits: double the piece while twice the piece fits in what is left. A piece `b << k` is b doubled k times, so no multiplication is used. Take that piece away, add `1 << k` (how many b it was) to the answer, and start again with what is left.

````carousel

```python
# Step 2: subtract bigger pieces. Instead of b, take away b, 2b, 4b, 8b,
# ... as long as the piece fits: double the piece while twice the piece
# still fits in what is left, take the biggest away, and add how many b it
# was (1, 2, 4, 8, ...) to the answer. Doubling is a left shift, so there
# is still no multiplication. Then start again with what is left. We count
# the pieces taken away. Step 1 is the check.
LIMIT = 2**31 - 1


def divide_doubling(a, b):
    negative = (a < 0) != (b < 0)
    a, b = abs(a), abs(b)
    quotient = 0
    pieces = 0
    while a >= b:
        piece, copies = b, 1
        while a >= piece << 1:
            piece <<= 1
            copies <<= 1
        a -= piece
        quotient += copies
        pieces += 1
    if negative:
        return -quotient, pieces
    return min(quotient, LIMIT), pieces


def divide_subtract(a, b):
    negative = (a < 0) != (b < 0)
    a, b = abs(a), abs(b)
    quotient = 0
    while a >= b:
        a -= b
        quotient += 1
    return -quotient if negative else min(quotient, LIMIT)


print("53 / 5: pieces 40 (8 copies), 10 (2 copies), then 3 left")
for a, b in [(53, 5), (7, 2), (-7, 2), (10, -3), (1, 5), (-2**31, -1),
             (2**31 - 1, 1), (2**31 - 1, 2), (-2**31, 3)]:
    print(f"{a} / {b} = {divide_doubling(a, b)}")
wrong = 0
for a in range(-60, 61):
    for b in range(-12, 13):
        if b:
            wrong += divide_doubling(a, b)[0] != divide_subtract(a, b)
print("a in -60..60, b in -12..12 against step 1:", wrong, "wrong")
```

```text
53 / 5: pieces 40 (8 copies), 10 (2 copies), then 3 left
53 / 5 = (10, 2)
7 / 2 = (3, 2)
-7 / 2 = (-3, 2)
10 / -3 = (-3, 2)
1 / 5 = (0, 0)
-2147483648 / -1 = (2147483647, 1)
2147483647 / 1 = (2147483647, 31)
2147483647 / 2 = (1073741823, 30)
-2147483648 / 3 = (-715827882, 15)
a in -60..60, b in -12..12 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: subtract bigger pieces. Instead of b, take away b, 2b, 4b, 8b,
// ... as long as the piece fits: double the piece while twice the piece
// still fits in what is left, take the biggest away, and add how many b it
// was (1, 2, 4, 8, ...) to the answer. Doubling is a left shift, so there
// is still no multiplication. Then start again with what is left. We count
// the pieces taken away. Step 1 is the check. (BigInt keeps 2^31 exact.)
const LIMIT = 2n ** 31n - 1n;
const abs = (x) => (x < 0n ? -x : x);

function divideDoubling(a, b) {
  const negative = a < 0n !== b < 0n;
  let rest = abs(a);
  const step = abs(b);
  let quotient = 0n;
  let pieces = 0;
  while (rest >= step) {
    let piece = step;
    let copies = 1n;
    while (rest >= piece << 1n) {
      piece <<= 1n;
      copies <<= 1n;
    }
    rest -= piece;
    quotient += copies;
    pieces += 1;
  }
  const capped = quotient < LIMIT ? quotient : LIMIT;
  return [negative ? -quotient : capped, pieces];
}

function divideSubtract(a, b) {
  const negative = a < 0n !== b < 0n;
  let rest = abs(a);
  let quotient = 0n;
  while (rest >= abs(b)) {
    rest -= abs(b);
    quotient += 1n;
  }
  const capped = quotient < LIMIT ? quotient : LIMIT;
  return negative ? -quotient : capped;
}

const text = ([answer, pieces]) => `(${answer}, ${pieces})`;
console.log("53 / 5: pieces 40 (8 copies), 10 (2 copies), then 3 left");
const cases = [[53, 5], [7, 2], [-7, 2], [10, -3], [1, 5], [-(2 ** 31), -1],
  [2 ** 31 - 1, 1], [2 ** 31 - 1, 2], [-(2 ** 31), 3]];
for (const [a, b] of cases) {
  const result = divideDoubling(BigInt(a), BigInt(b));
  console.log(`${a} / ${b} = ${text(result)}`);
}
let wrong = 0;
for (let a = -60; a <= 60; a++) {
  for (let b = -12; b <= 12; b++) {
    if (b === 0) continue;
    const fast = divideDoubling(BigInt(a), BigInt(b))[0];
    if (fast !== divideSubtract(BigInt(a), BigInt(b))) wrong++;
  }
}
console.log("a in -60..60, b in -12..12 against step 1:", wrong,
  "wrong");
```

```text
53 / 5: pieces 40 (8 copies), 10 (2 copies), then 3 left
53 / 5 = (10, 2)
7 / 2 = (3, 2)
-7 / 2 = (-3, 2)
10 / -3 = (-3, 2)
1 / 5 = (0, 0)
-2147483648 / -1 = (2147483647, 1)
2147483647 / 1 = (2147483647, 31)
2147483647 / 2 = (1073741823, 30)
-2147483648 / 3 = (-715827882, 15)
a in -60..60, b in -12..12 against step 1: 0 wrong
```

````

For 53 / 5 the pieces are 40 (that is 8 copies of 5) and then 10 (2 copies): 10 in all, with 3 left over, as by hand. 2³¹ − 1 divided by 1 now takes 31 pieces instead of two billion, and −2³¹ / −1 takes one, clamped to 2³¹ − 1. The check is step 1 for every a from −60 to 60 and every b from −12 to 12.

### Step 3: from the biggest piece down, once

Step 2 builds the piece from the bottom for every piece, and starts over. Wikipedia describes long division as subtracting, at each stage, the largest possible multiple of the divisor, and its binary pseudocode goes over the bit positions from the most significant down to zero. Do that: for k from 31 **down to 0**, if `b << k` fits in what is left, take it away and set bit k of the answer. What is left is always less than the piece just tried, so each bit of the answer is decided exactly once, in 32 steps.

<!-- play: long-division -->
````carousel

```python
# Step 3, the finished version: schoolbook long division in binary. Step 2
# builds the pieces from the bottom, by doubling, and starts over after
# each piece. Instead go through the possible pieces once, from the
# biggest to the smallest: for k = 31 down to 0, if b << k fits in what is
# left, take it away and set bit k of the answer. What is left is always
# less than the piece just tried, so each bit is decided once, in 32
# steps, however big the numbers are. Step 2 is kept as the check.
LIMIT = 2**31 - 1


def divide_bits(a, b, show=False):
    negative = (a < 0) != (b < 0)
    a, b = abs(a), abs(b)
    quotient = 0
    for k in range(31, -1, -1):
        if a >= b << k:
            a -= b << k
            quotient |= 1 << k
            if show:
                print(f"  k = {k}: {b << k} fits, {a} is left")
    if negative:
        return -quotient
    return min(quotient, LIMIT)


def divide_doubling(a, b):
    negative = (a < 0) != (b < 0)
    a, b = abs(a), abs(b)
    quotient = 0
    while a >= b:
        piece, copies = b, 1
        while a >= piece << 1:
            piece <<= 1
            copies <<= 1
        a -= piece
        quotient += copies
    return -quotient if negative else min(quotient, LIMIT)


print("53 / 5:")
print("  =", divide_bits(53, 5, show=True), "(bits 8 and 2: 1010)")
for a, b in [(7, 2), (-7, 2), (10, -3), (1, 5), (-2**31, -1),
             (2**31 - 1, 1), (-2**31, 1), (123456789, 1000)]:
    print(f"{a} / {b} = {divide_bits(a, b)}")
wrong = 0
for a in range(-60, 61):
    for b in range(-12, 13):
        if b:
            wrong += divide_bits(a, b) != divide_doubling(a, b)
seed = 9
for _ in range(2000):
    seed = (seed * 75 + 74) % 65537
    a = seed * 32771 % 2**32 - 2**31
    seed = (seed * 75 + 74) % 65537
    b = seed * 40009 % 2**32 - 2**31 or 1
    wrong += divide_bits(a, b) != divide_doubling(a, b)
print("small pairs and 2000 random 32-bit pairs against step 2:",
      wrong, "wrong")
```

```text
53 / 5:
  k = 3: 40 fits, 13 is left
  k = 1: 10 fits, 3 is left
  = 10 (bits 8 and 2: 1010)
7 / 2 = 3
-7 / 2 = -3
10 / -3 = -3
1 / 5 = 0
-2147483648 / -1 = 2147483647
2147483647 / 1 = 2147483647
-2147483648 / 1 = -2147483648
123456789 / 1000 = 123456
small pairs and 2000 random 32-bit pairs against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: schoolbook long division in binary. Step 2
// builds the pieces from the bottom, by doubling, and starts over after
// each piece. Instead go through the possible pieces once, from the
// biggest to the smallest: for k = 31 down to 0, if b << k fits in what is
// left, take it away and set bit k of the answer. What is left is always
// less than the piece just tried, so each bit is decided once, in 32
// steps, however big the numbers are. Step 2 is kept as the check.
// (BigInt keeps 2^31 and the shifts exact.)
const LIMIT = 2n ** 31n - 1n;
const abs = (x) => (x < 0n ? -x : x);

function divideBits(a, b, trace = false) {
  const negative = a < 0n !== b < 0n;
  let rest = abs(a);
  const step = abs(b);
  let quotient = 0n;
  for (let k = 31n; k >= 0n; k--) {
    if (rest >= step << k) {
      rest -= step << k;
      quotient |= 1n << k;
      if (trace) {
        console.log(`  k = ${k}: ${step << k} fits, ${rest} is left`);
      }
    }
  }
  if (negative) return -quotient;
  return quotient < LIMIT ? quotient : LIMIT;
}

function divideDoubling(a, b) {
  const negative = a < 0n !== b < 0n;
  let rest = abs(a);
  const step = abs(b);
  let quotient = 0n;
  while (rest >= step) {
    let piece = step;
    let copies = 1n;
    while (rest >= piece << 1n) {
      piece <<= 1n;
      copies <<= 1n;
    }
    rest -= piece;
    quotient += copies;
  }
  if (negative) return -quotient;
  return quotient < LIMIT ? quotient : LIMIT;
}

console.log("53 / 5:");
console.log("  =", String(divideBits(53n, 5n, true)),
  "(bits 8 and 2: 1010)");
const cases = [[7, 2], [-7, 2], [10, -3], [1, 5], [-(2 ** 31), -1],
  [2 ** 31 - 1, 1], [-(2 ** 31), 1], [123456789, 1000]];
for (const [a, b] of cases) {
  console.log(`${a} / ${b} = ${divideBits(BigInt(a), BigInt(b))}`);
}
let wrong = 0;
for (let a = -60; a <= 60; a++) {
  for (let b = -12; b <= 12; b++) {
    if (b === 0) continue;
    if (divideBits(BigInt(a), BigInt(b)) !==
      divideDoubling(BigInt(a), BigInt(b))) wrong++;
  }
}
let seed = 9;
for (let t = 0; t < 2000; t++) {
  seed = (seed * 75 + 74) % 65537;
  const a = BigInt((seed * 32771) % 2 ** 32 - 2 ** 31);
  seed = (seed * 75 + 74) % 65537;
  const b = BigInt((seed * 40009) % 2 ** 32 - 2 ** 31 || 1);
  if (divideBits(a, b) !== divideDoubling(a, b)) wrong++;
}
console.log("small pairs and 2000 random 32-bit pairs against step 2:",
  wrong, "wrong");
```

```text
53 / 5:
  k = 3: 40 fits, 13 is left
  k = 1: 10 fits, 3 is left
  = 10 (bits 8 and 2: 1010)
7 / 2 = 3
-7 / 2 = -3
10 / -3 = -3
1 / 5 = 0
-2147483648 / -1 = 2147483647
2147483647 / 1 = 2147483647
-2147483648 / 1 = -2147483648
123456789 / 1000 = 123456
small pairs and 2000 random 32-bit pairs against step 2: 0 wrong
```

````

For 53 / 5 the pieces that fit are `5 << 3 = 40` (13 is left) and `5 << 1 = 10` (3 is left), so the bits set are 3 and 1, 1010, which is 10. The check is step 2 for the small pairs and for 2,000 random 32-bit pairs. The shifts reach `b << 31`, up to 2⁶² when b is 2³¹: JavaScript's `<<` works on 32 bits, so the program uses `BigInt`.

## The day's problems

- **Single Number III**: two values without a partner, by the XOR and a splitting bit; on the site already. [Solve it](/practice/code/single-number-iii/).
- **Count Total Set Bits** (new): the 1 bits of 1 to A, by the cycle of each bit position. [Solve it](/practice/code/count-total-set-bits/).
- **Strange Equality** (new): the nearest numbers with no common bit, below and above A. [Solve it](/practice/code/strange-equality/).
- **Divide Integers** (new): the quotient by shifts and subtractions. [Solve it](/practice/code/divide-integers/).
- **Smallest XOR**: a greedy choice from the top bit; on the site already, from lecture 6. [Solve it](/practice/code/smallest-xor/).
- **Reverse Bits**: the bits of a 32-bit number in the opposite order; on the site already, from lecture 6. [Solve it](/practice/code/reverse-bits/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| two values appear once, the rest twice | XOR all, split by the lowest 1 bit of `x ^ y`, XOR each group | O(n), O(1) memory |
| the 1 bits of all the numbers up to A | each bit position as a cycle of `2^(b+1)` | O(31) |
| `A + X == A ^ X` | no common bit: `A & X == 0` | O(1) |
| the nearest numbers with no common bit with A | `(2^L - 1) ^ A` below and `2^L` above | O(1) |
| divide without `*`, `/`, `%` | `b << k` from k = 31 down to 0 | O(32) |
| the lowest 1 bit | `d & -d` | O(1) |

## A recipe

1. **Write the slow way and count what it tries:** a counter per value, a pass over every number up to A, a search away from A, or a subtraction per unit of the answer.
2. **Find where two values differ**, and let that bit split the problem into two easy ones.
3. **Look at each bit position as a column** and ask whether it has a period you can count.
4. **Turn the arithmetic into a bit question** when a sum and an XOR meet: they are equal exactly when there is no carry.
5. **Decide an answer bit by bit from the top**, once each, when the answer is a sum of powers of two times something.
6. **Check against the slow way** on many small inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The two singles of Single Number III | split at a bit that is set in `x ^ y` | splitting at any bit: it may be the same in both |
| The lowest 1 bit | `d & -d` | `d & (d - 1)`: that **removes** the lowest 1 bit |
| Counting 1s in a column | `(A + 1)` numbers: 0 to A | counting A numbers: the cycle starts at 0 |
| The partial cycle | `max(0, rest - 2^b)` | `rest`: the first `2^b` numbers of the cycle are zeros |
| The total set bits | take the remainder at the end, or use 64-bit numbers | a 32-bit sum: it reaches 1.6 × 10¹⁰ |
| `X` of Strange Equality | `(2^L - 1) ^ A`, with L the number of bits of A | `~A`: it flips the bits above the top one too |
| The Y of Strange Equality | `2^L`: one bit above A's top bit | `A + 1`, or the next number with a zero: it shares a bit with A |
| The quotient's sign | negative when the signs differ, and drop the fraction toward zero | Python's `//`: it rounds down, so `-7 // 2` is −4 |
| The size of −2³¹ | `abs` needs 33 bits: use a wider type | `abs(-2**31)` in a 32-bit type: it stays negative |
| The pieces `b << k` | up to 2⁶²: 64-bit numbers or `BigInt` | 32-bit shifts: they overflow |
| −2³¹ / −1 | return 2³¹ − 1 | returning 2³¹: it does not fit in 32 bits |

## Cheat sheet

| When you see | Think |
|---|---|
| "two elements appear once, others twice" | XOR, then split by a bit of the XOR |
| "total number of set bits from 1 to N" | the cycle of each bit position |
| "`A + X == A ^ X`" | no carries: `A & X == 0` |
| "without using `*`, `/` or `%`" | shift-and-subtract from the top bit |
| "isolate the lowest set bit" | `d & -d` |

```mermaid
flowchart TD
  Q["A question about<br>bits and arithmetic"] --> W{"What is asked?"}
  W -->|"two odd ones out"| S["XOR all, split by a bit of x ^ y,<br>XOR each group"]
  W -->|"1 bits of 1 to A"| C["Each bit position is a cycle:<br>full cycles plus the partial one"]
  W -->|"sum equals XOR"| N["No carry: A & X == 0"]
  W -->|"divide without / and *"| D["b << k from k = 31 down,<br>take away when it fits"]
```

## Real-world examples

- **Finding two corrupted or missing items.** A checksum that XORs all the items shows `x ^ y` for two that went missing; splitting the items by a bit where they differ finds each one, in the same way as the first section.
- **Counting set bits in a range.** The cycles of a bit position make the total number of 1 bits in 1 to A a 31-step computation, and the same cycle is why bit b of a binary counter flips every `2^b` counts.
- **Hardware and small-chip dividers.** Simple dividers, in circuits and in software for small processors, use shift-and-subtract; Wikipedia's binary pseudocode for restoring division goes over the bit positions from the most significant down to zero, trying a shifted divisor at each.
- **Carry-less operations.** A sum and an XOR agree when no carry is made, which is the idea behind checks on whether two bit sets can be combined without overlapping, such as masks of permission bits or of free slots.
- **Binary counters and odometers.** The bit b of a counter that goes 0, 1, 2, ... is the zeros and ones of the cycle in the third section, and counting its 1s up to A is how many times that bit was on.

## Practice

### 1. Two singles

What are the two single values in [2, 3, 2, 7, 3, 9]? Give the XOR, the lowest 1 bit and the two groups.

<details>
<summary>Answer</summary>

The XOR of the whole list is 7 ^ 9 = 0111 ^ 1001 = **1110** (14). The lowest 1 bit is **0010** (2). The numbers with that bit: 2, 3, 2, 7, 3 (XOR 7); the numbers without it: 9. The singles are **7 and 9**.

</details>

### 2. Counting by columns

How many 1 bits do the numbers from 1 to 7 have in all? Count by the columns.

<details>
<summary>Answer</summary>

There are 8 numbers, 0 to 7. Bit 0: 4 cycles of 2, 1 one each: 4. Bit 1: 2 cycles of 4, 2 ones each: 4. Bit 2: 1 cycle of 8, 4 ones: 4. The total is **12**. (Check: 1 + 1 + 2 + 1 + 2 + 2 + 3 = 12.)

</details>

### 3. A partial cycle

How many of the numbers 0 to 20 have bit 2 set?

<details>
<summary>Answer</summary>

There are 21 numbers and bit 2 has the cycle 8: 4 zeros then 4 ones. 21 // 8 = 2 full cycles, 8 ones; the last partial cycle has 21 % 8 = 5 numbers, and 5 − 4 = 1 is past the zeros. **9** numbers: 4, 5, 6, 7, 12, 13, 14, 15 and 20.

</details>

### 4. Strange Equality

What is the answer for A = 12?

<details>
<summary>Answer</summary>

12 = 1100, so L = 4. X = (2⁴ − 1) ^ 12 = 15 ^ 12 = **3** (12 + 3 = 15 = 12 ^ 3). Y = 2⁴ = **16** (12 + 16 = 28 = 12 ^ 16). The answer is 3 ^ 16 = **19**.

</details>

### 5. Dividing by shifts

Divide 17 by 5 with the pieces `5 << k`, and then give −17 / 5.

<details>
<summary>Answer</summary>

17: k = 1: 10 fits, 7 is left, bit 1 set. k = 0: 5 fits, 2 is left, bit 0 set. The bits are 11 = **3**, with 2 left over. For −17 / 5, divide the sizes and put the sign on: **−3** (the fraction is dropped toward zero; Python's `-17 // 5` would give −4).

</details>

### 6. The overflow

What does −2³¹ / −1 return, and why is it special?

<details>
<summary>Answer</summary>

The quotient is +2³¹, which is one more than the largest 32-bit signed integer, 2³¹ − 1, so the problem asks for **2³¹ − 1 = 2,147,483,647**. (Wikipedia notes that in two's complement the most negative number has no positive counterpart.)

</details>

### 7. Find the bug

A division program goes over k from 0 up to 31, taking `b << k` away when it fits. What does it give for 53 / 5?

<details>
<summary>Answer</summary>

k = 0: 5 fits, 48 left, answer 1. k = 1: 10 fits, 38 left, answer 3. k = 2: 20 fits, 18 left, answer 7. k = 3: 40 does not fit. The result is **7**, not 10: taking the **small** pieces first wastes what a bigger piece would have used. The pieces must go from the biggest to the smallest.

</details>

### 8. The splitting bit

Why does it not matter which 1 bit of `x ^ y` is used to split the list in Single Number III, but the bit must be one of them?

<details>
<summary>Answer</summary>

A 1 in `x ^ y` means that exactly one of x and y has that bit, so they land in different groups, and any such bit does the job (the lowest one is just the easiest to get, with `d & -d`). A bit where `x ^ y` has a 0 is the same in x and y, so they would land in the same group, and that group would XOR to `x ^ y` and not to one of them.

</details>

## Project: a bit toolkit

1. Write `single_number_iii` and `single_number_k` for the values that appear k times except one, and check them against a dictionary.
2. Write `count_set_bits_up_to(a)` and `count_set_bits_range(l, r)` with the cycles, and check them against adding the popcounts for every pair below 200.
3. Write `count_numbers_with_bit(a, b)`, the numbers from 0 to A with bit b set, and check that the sum of `2^b * count_numbers_with_bit(a, b)` over the bit positions is `a * (a + 1) / 2`, the sum of 0 to A.
4. Write `divide(a, b)` for 32-bit signed numbers in a language with 32-bit integers only (no `BigInt`), taking care of `-2**31`.
5. Write `modulo(a, b)` with the same shifts, and check `a == b * divide(a, b) + modulo(a, b)` for random pairs.
6. A challenge: the numbers from 1 to A that have **no** two adjacent 1 bits, by the same column-by-column counting.
7. A challenge: how many numbers X from 0 to A have `A & X == 0`? It is 2 to the power of the number of zeros of A under its top bit: check it against counting for every A below 500.

## Interview questions

> [!interview] "Two numbers appear once, all the others twice. Find them in O(n) time and O(1) memory."
> XOR everything to get `x ^ y`, which is not 0. Take its lowest 1 bit with `d & -d`: x and y differ there. Split the list by that bit and XOR each group: equal values stay together, and each group has one single, so it gives x and y. Three passes.

> [!interview] "Count the set bits in all the numbers from 1 to N."
> Treat each bit position as a column with the cycle `2^b` zeros, `2^b` ones, period `2^(b+1)`. In 0..N there are `(N + 1) // period` full cycles, each with `2^b` ones, plus `max(0, (N + 1) % period - 2^b)` from the last partial cycle. O(log N) against O(N log N) for counting each number.

> [!interview] "When does `a + x == a ^ x`?"
> `a ^ x` is the sum without the carries, so they are equal exactly when no carry is made: when `a` and `x` have no 1 bit in common, `a & x == 0`.

> [!interview] "Divide two integers without `*`, `/` or `%`."
> Work with the absolute values in a wide type. For k from 31 down to 0, if `b << k` is at most what is left, subtract it and set bit k of the answer. 32 steps. Put the sign on (negative when the signs differ, fraction dropped toward zero), and return `2^31 - 1` for `-2^31 / -1`. Repeated subtraction takes a number of steps equal to the quotient.

> [!interview] "How does `x & -x` work?"
> In two's complement, negating is flipping every bit and adding 1. The flip turns the trailing zeros into ones, and the +1 carries through them and stops at the lowest 1 bit, which is 1 in both. Every bit above is flipped, so the AND keeps only the lowest 1 bit.

## Quiz

1. In Single Number III, the XOR of the whole list is 12 (1100). Which of these bits is a safe one to split the list by?
   - A) bit 0
   - B) bit 1
   - C) bit 2
   - D) bit 4
2. How many of the numbers 0 to 15 have bit 1 set?
   - A) 8
   - B) 4
   - C) 12
   - D) 16
3. How many 1 bits do the numbers from 1 to 5 have in all?
   - A) 5
   - B) 8
   - C) 10
   - D) 7
4. What is the answer of Strange Equality for A = 10?
   - A) 22
   - B) 21
   - C) 15
   - D) 26
5. What is `-9 / 2` with the fraction dropped toward zero?
   - A) -5
   - B) 4
   - C) -4
   - D) -3
6. Why must the pieces of the binary long division be tried from the biggest to the smallest?
   - A) A smaller piece taken first can use up what a bigger piece needed
   - B) Bigger pieces are cheaper to compute
   - C) Shifts only go left
   - D) The answer is written from the left

<details>
<summary>Show Answer Key</summary>

1. **C**: 12 = 1100 has the bits 2 and 3 set, so the two singles differ there, and bit 2 is the lowest. Bits 0, 1 and 4 are 0 in the XOR, so the two singles are equal at those bits and would not be split.
2. **A**: bit 1 has the cycle 0 0 1 1, so 8 of the 16 numbers have it.
3. **D**: 1 (1 bit) + 2 (1) + 3 (2) + 4 (1) + 5 (2) = 7.
4. **B**: 10 = 1010, L = 4. X = 15 ^ 10 = 5 and Y = 16, so the answer is 5 ^ 16 = 21.
5. **C**: −9 / 2 = −4.5, dropped toward zero: −4. (Rounding down would give −5.)
6. **A**: for 53 / 5, trying k = 0, 1, 2 first takes 5, 10 and 20 away, leaves 18, and the piece 40 no longer fits: the answer comes out as 7 and not 10.

</details>

For more practice, take the full quiz set [Bits across a range: splits, cycles and shifts](/practice/quiz/bits-across-a-range-splits-cycles-and-shifts/) (16 questions).

## Glossary

- **Lowest set bit:** the lowest 1 bit of a number, isolated by `d & -d`.
- **Cycle of a bit position:** bit b of 0, 1, 2, ... repeats every `2^(b+1)` numbers: `2^b` zeros and then `2^b` ones.
- **Population count (popcount):** the number of 1 bits of a number.
- **Carry:** a 1 moved to the next position when two 1s are added; `A + X` equals `A ^ X` exactly when there are none.
- **Binary long division:** dividing by taking away shifted copies of the divisor from the biggest to the smallest and setting the answer's bit for each one that fits.
- **Truncation toward zero:** dropping the fraction of a quotient, so −4.5 becomes −4.

## Practice problems for this lecture

The problem map sets 6 coding problems for this lecture's day. Three are on the site already and three are new:

| Problem | Level | |
|---|---|---|
| Single Number III: two values without a partner | Intermediate | [Solve it now](/practice/code/single-number-iii/) |
| Count Total Set Bits: the 1 bits of 1 to A | Intermediate | [Solve it now](/practice/code/count-total-set-bits/) |
| Strange Equality: the sum equals the XOR | Intermediate | [Solve it now](/practice/code/strange-equality/) |
| Divide Integers: the quotient by shifts | Beginner | [Solve it now](/practice/code/divide-integers/) |
| Smallest XOR: a greedy choice from the top | Beginner | [Solve it now](/practice/code/smallest-xor/) |
| Reverse Bits: the bits in the opposite order | Intermediate | [Solve it now](/practice/code/reverse-bits/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Bits across a range: splits, cycles and shifts](/practice/quiz/bits-across-a-range-splits-cycles-and-shifts/) (16 questions).

## Go deeper on the site

- [Bit Manipulation 1](../08-bit-manipulation-1/README.md): XOR over a list, bit counts, adding with XOR and AND, and counting pairs by bit position
- [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md): the lowest 1 bit, Kernighan's count, reversing bits and Smallest XOR
- [Number Systems and Bit Manipulation](../../02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md): shifts and two's complement
- [Maths: GCD](../05-maths-gcd/README.md): another algorithm that replaces many subtractions by few steps
- The [problem map](/practice/problem-map/#lecture-39): this lecture's place in the program

## Further reading & sources

- [Division algorithm](https://en.wikipedia.org/wiki/Division_algorithm) (Wikipedia) - repeated subtraction is the simplest method and takes a number of steps proportional to the quotient; long division subtracts the largest possible multiple of the divisor at each stage, and in binary it is the basis for unsigned integer division, with a loop over the bit positions from the most significant down to zero.
- [Two's complement](https://en.wikipedia.org/wiki/Two%27s_complement) (Wikipedia) - negation inverts every bit and adds one; an N-bit signed integer ranges from −2^(N−1) to 2^(N−1) − 1, and the most negative number has no positive counterpart.
- [Exclusive or](https://en.wikipedia.org/wiki/Exclusive_or) (Wikipedia) - the bitwise XOR of two integers is equivalent to addition without carry.

## Next
