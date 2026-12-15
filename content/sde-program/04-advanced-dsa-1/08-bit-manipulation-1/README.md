# Bit Manipulation 1

<!-- hero: bits -->
**Track 04: Advanced DSA 1 · Lecture 38 of 182 · Day 39** · Prerequisites: [Number Systems and Bit Manipulation](../../02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md) (lecture 5): the bitwise operators, XOR cancelling and adding binary numbers on paper; [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md) (lecture 6): the lowest 1 bit, counting bits and Single Number II and III by a different route; [Maths: GCD](../05-maths-gcd/README.md) (lecture 35): checking a fast program against a slow one

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/08-bit-manipulation-1.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **XOR cancels:** `x ^ x = 0`, `x ^ 0 = x`, and the order does not matter. So XOR of a list in which every value appears twice except one is that one: no dictionary, one number of memory (Single Number).
> 2. **When three copies do not cancel, count each bit position:** the number of values with bit b set is a multiple of 3 plus the single value's bit, so `count % 3` is the bit b of the answer (Single Number II): 32 counters whatever the length.
> 3. **Adding without `+`:** `a ^ b` is the sum with every carry forgotten and `(a & b) << 1` is the carries, so `a + b = (a ^ b) + ((a & b) << 1)`. Repeat until the carry is 0: 4 rounds for 11 + 6, and 31 for `2^30 - 1` plus 1.
> 4. **An invariant ends a search:** a move that replaces two items by their XOR never changes the XOR of the whole list, so the last item is that XOR and the answer is a single pass. Trying every order visits as many lists as the Bell number (115,975 for just 10 items).
> 5. **Pairs of bits are counted by position:** the pair with the smallest XOR is two neighbours after sorting (99,999 XORs, not 5 billion pairs), and the bits that differ over all ordered pairs are `sum over positions of 2 * ones * zeros`: 30 passes, not 10¹⁰ pairs.

## Roadmap

[Number Systems and Bit Manipulation](../../02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md) taught the operators, and showed XOR finding the single number and a carry loop adding two binary strings. [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md) taught the tricks on one number. This lecture is about **many numbers at once**: what XOR does to a whole list, what one bit position says about a whole list, and what a neighbour in sorted order says about a pair. The lecture goes through Single Number and Single Number II, adding with bit operations, an array that is reduced by XOR moves, the smallest XOR of a pair, and the bits that differ over all pairs.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The day has seven problems in the problem map. Four are on the site already: [Single Number](/practice/code/single-number/), [Single Number II](/practice/code/single-number-ii/), [Number of 1 Bits](/practice/code/number-of-1-bits/) (counting the 1 bits with `n & (n - 1)`, in lecture 6) and [Add Binary Strings](/practice/code/add-binary-strings/) (the carry loop of lecture 5, and the third section here). Three are new: Interesting Array, Min XOR value and Different Bits Sum Pairwise. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- say why XOR cancels pairs, and use it to find the value without a partner
- find the single value among triples by counting each bit position mod 3
- add two numbers with XOR, AND and a shift, and say how many rounds it takes
- use an invariant (a quantity a move cannot change) to answer a question that looks like a search
- find the smallest XOR of a pair from sorted neighbours, and say why that is enough
- count the bits that differ over all pairs from the ones and zeros of each position

> [!key] `x ^ x = 0`, `x ^ 0 = x` and XOR does not care about order, so a list with every value twice except one XORs to that one. Three copies do not cancel, but the count of each bit position mod 3 gives the single value's bits. `a + b = (a ^ b) + ((a & b) << 1)` adds with no plus. A move that replaces two items by their XOR keeps the XOR of the whole list, so only the XOR matters. The smallest XOR of a pair is between two neighbours of the sorted list, and the bits that differ over all ordered pairs are `2 * ones * zeros` summed over the bit positions.

## A puzzle: the six lamps

Six lamps stand in a row, all off, with a switch for each that flips its lamp: on becomes off, off becomes on. You press the switches for the lamps **3, 1, 3, 2, 1**, in that order. Which lamps are on at the end?

Lamp 3 was flipped twice, so it is off again. Lamp 1 was flipped twice: off. Lamp 2 was flipped once: **on**. So only lamp 2 is on, and the order of the presses did not matter, only how many times each lamp was pressed, and only whether that is odd. That is **XOR**: a flip that undoes itself. The lamps are the bits of a number, and "press a switch" is `x ^= (1 << lamp)`. The rest of the lecture is about what that cancelling can do for a whole list of numbers.

## Single Number: the value without a partner

[Single Number](/practice/code/single-number/) gives a list in which every value appears **twice**, except one value that appears once, and asks for that value.

### By hand

What is the single number in [4, 1, 2, 1, 2]?

<details>
<summary>Answer</summary>

**4**: the 1s pair up and the 2s pair up, and the 4 has no partner.

</details>

### Step 1: count each value

Keep a counter for each value that has been seen, and return the value whose count is 1.

````carousel

```python
# Step 1, the slow way: every value of the list appears twice, except one
# value that appears once. Count how many times each value appears, and
# return the value whose count is 1. We also report how many counters
# the program had to keep.
def single_number_counts(nums):
    counts = {}
    for x in nums:
        counts[x] = counts.get(x, 0) + 1
    for value, times in counts.items():
        if times == 1:
            return value, len(counts)


for nums in ([2, 2, 1], [4, 1, 2, 1, 2], [7], [-3, 5, -3]):
    print(f"{str(nums):16s} -> {single_number_counts(nums)}")
print("n = 999,999 items: 500,000 counters, and so much memory")
```

```text
[2, 2, 1]        -> (1, 2)
[4, 1, 2, 1, 2]  -> (4, 3)
[7]              -> (7, 1)
[-3, 5, -3]      -> (5, 2)
n = 999,999 items: 500,000 counters, and so much memory
```

<!-- slide -->

```javascript
// Step 1, the slow way: every value of the list appears twice, except one
// value that appears once. Count how many times each value appears, and
// return the value whose count is 1. We also report how many counters
// the program had to keep.
function singleNumberCounts(nums) {
  const counts = new Map();
  for (const x of nums) counts.set(x, (counts.get(x) || 0) + 1);
  for (const [value, times] of counts) {
    if (times === 1) return `(${value}, ${counts.size})`;
  }
}

for (const nums of [[2, 2, 1], [4, 1, 2, 1, 2], [7], [-3, 5, -3]]) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(16)} -> ${singleNumberCounts(nums)}`);
}
console.log("n = 999,999 items: 500,000 counters, and so much memory");
```

```text
[2, 2, 1]        -> (1, 2)
[4, 1, 2, 1, 2]  -> (4, 3)
[7]              -> (7, 1)
[-3, 5, -3]      -> (5, 2)
n = 999,999 items: 500,000 counters, and so much memory
```

````

It is right, and it keeps a counter for every different value: for a million items, about 500,000 of them.

### Step 2: XOR everything

Wikipedia lists the properties that make this work: XOR is commutative and associative, and it works like addition modulo 2, with every bit position separate. Two copies of a value XOR to 0 (`x ^ x = 0`) and XOR with 0 changes nothing (`x ^ 0 = x`). So XOR the whole list: wherever the two copies of a value are, they cancel, and what is left is the single value.

````carousel

```python
# Step 2, the finished version: XOR the whole list. x ^ x = 0, x ^ 0 = x,
# and the order does not matter, so every pair cancels wherever it is and
# what is left is the value without a partner. One number of memory.
# Step 1 is kept as the check, on 500 random lists.
def single_number(nums, show=False):
    result = 0
    for x in nums:
        result ^= x
        if show:
            print(f"  xor {x}: {result:03b}")
    return result


def single_number_counts(nums):
    counts = {}
    for x in nums:
        counts[x] = counts.get(x, 0) + 1
    return [v for v, times in counts.items() if times == 1][0]


print("[4, 1, 2, 1, 2]:")
print("  single number", single_number([4, 1, 2, 1, 2], show=True))
for nums in ([2, 2, 1], [7], [-3, 5, -3], [10**9, 5, 10**9]):
    print(f"{str(nums):18s} -> {single_number(nums)}")
seed = 7
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    pairs = 1 + seed % 6
    values = []
    while len(values) < pairs + 1:
        seed = (seed * 75 + 74) % 65537
        if seed % 101 - 50 not in values:
            values.append(seed % 101 - 50)
    items = values[1:] * 2 + [values[0]]
    for i in range(len(items) - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed % (i + 1)
        items[i], items[j] = items[j], items[i]
    wrong += single_number(items) != single_number_counts(items)
print("500 random lists against step 1:", wrong, "wrong")
```

```text
[4, 1, 2, 1, 2]:
  xor 4: 100
  xor 1: 101
  xor 2: 111
  xor 1: 110
  xor 2: 100
  single number 4
[2, 2, 1]          -> 1
[7]                -> 7
[-3, 5, -3]        -> 5
[1000000000, 5, 1000000000] -> 5
500 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: XOR the whole list. x ^ x = 0, x ^ 0 = x,
// and the order does not matter, so every pair cancels wherever it is and
// what is left is the value without a partner. One number of memory.
// Step 1 is kept as the check, on 500 random lists.
function singleNumber(nums, trace = false) {
  let result = 0;
  for (const x of nums) {
    result ^= x;
    if (trace) {
      console.log(`  xor ${x}: ${result.toString(2).padStart(3, "0")}`);
    }
  }
  return result;
}

function singleNumberCounts(nums) {
  const counts = new Map();
  for (const x of nums) counts.set(x, (counts.get(x) || 0) + 1);
  return [...counts].filter(([, times]) => times === 1)[0][0];
}

console.log("[4, 1, 2, 1, 2]:");
console.log("  single number", singleNumber([4, 1, 2, 1, 2], true));
for (const nums of [[2, 2, 1], [7], [-3, 5, -3], [1e9, 5, 1e9]]) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(18)} -> ${singleNumber(nums)}`);
}
let seed = 7;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const pairs = 1 + (seed % 6);
  const values = [];
  while (values.length < pairs + 1) {
    seed = (seed * 75 + 74) % 65537;
    if (!values.includes((seed % 101) - 50)) values.push((seed % 101) - 50);
  }
  const items = [...values.slice(1), ...values.slice(1), values[0]];
  for (let i = items.length - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = seed % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  if (singleNumber(items) !== singleNumberCounts(items)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
```

```text
[4, 1, 2, 1, 2]:
  xor 4: 100
  xor 1: 101
  xor 2: 111
  xor 1: 110
  xor 2: 100
  single number 4
[2, 2, 1]          -> 1
[7]                -> 7
[-3, 5, -3]        -> 5
[1000000000, 5, 1000000000] -> 5
500 random lists against step 1: 0 wrong
```

````

The trace shows the running XOR of [4, 1, 2, 1, 2] in binary: 100, 101, 111, 110, 100: the 1s and the 2s toggle bits on and off again, and 4 is what remains. One number of memory. The check is step 1 on 500 random lists, with negative values too.

## Single Number II: three copies

[Single Number II](/practice/code/single-number-ii/) gives a list in which every value appears **three** times, except one value that appears once. The values are 32-bit signed integers.

### By hand

What is the single number in [5, 3, 5, 5]? Count how many numbers have each bit set.

<details>
<summary>Answer</summary>

5 = 101 and 3 = 011. Bit 0 is set in 5, 3, 5, 5: **4** numbers. Bit 1 is set in 3 only: **1** number. Bit 2 is set in the three 5s: **3** numbers. The counts mod 3 are 1, 1, 0, so the answer has the bits 011: **3**.

</details>

### Step 1: count each value

````carousel

```python
# Step 1, the slow way: Single Number II. Every value appears three
# times, except one value that appears once (32-bit signed values).
# XOR no longer helps: three copies do not cancel. Count each value with
# a dictionary, as before, and report how many counters are kept.
def single_number_ii_counts(nums):
    counts = {}
    for x in nums:
        counts[x] = counts.get(x, 0) + 1
    for value, times in counts.items():
        if times == 1:
            return value, len(counts)


for nums in ([5, 3, 5, 5], [2, 2, 3, 2], [-2, 7, 7, -2, 7, -2, -9]):
    print(f"{str(nums):24s} -> {single_number_ii_counts(nums)}")
print("[2, 2, 3, 2] with XOR:", 2 ^ 2 ^ 3 ^ 2, "(not 3)")
print("n = 29,999 items: 10,000 counters")
```

```text
[5, 3, 5, 5]             -> (3, 2)
[2, 2, 3, 2]             -> (3, 2)
[-2, 7, 7, -2, 7, -2, -9] -> (-9, 3)
[2, 2, 3, 2] with XOR: 1 (not 3)
n = 29,999 items: 10,000 counters
```

<!-- slide -->

```javascript
// Step 1, the slow way: Single Number II. Every value appears three
// times, except one value that appears once (32-bit signed values).
// XOR no longer helps: three copies do not cancel. Count each value with
// a dictionary, as before, and report how many counters are kept.
function singleNumberIIcounts(nums) {
  const counts = new Map();
  for (const x of nums) counts.set(x, (counts.get(x) || 0) + 1);
  for (const [value, times] of counts) {
    if (times === 1) return `(${value}, ${counts.size})`;
  }
}

const cases = [[5, 3, 5, 5], [2, 2, 3, 2], [-2, 7, 7, -2, 7, -2, -9]];
for (const nums of cases) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(24)} -> ${singleNumberIIcounts(nums)}`);
}
console.log("[2, 2, 3, 2] with XOR:", 2 ^ 2 ^ 3 ^ 2, "(not 3)");
console.log("n = 29,999 items: 10,000 counters");
```

```text
[5, 3, 5, 5]             -> (3, 2)
[2, 2, 3, 2]             -> (3, 2)
[-2, 7, 7, -2, 7, -2, -9] -> (-9, 3)
[2, 2, 3, 2] with XOR: 1 (not 3)
n = 29,999 items: 10,000 counters
```

````

It is right and costs a counter for each different value (10,000 for a list of 29,999). XOR does not help: `2 ^ 2 ^ 3 ^ 2` is 1, because three copies of 2 leave one 2 and not nothing.

### Step 2: one bit position at a time

Look at one bit position b. Each of the values that appear three times has the bit set in either all three copies or none: a multiple of 3 numbers. Only the single value adds 0 or 1 more. So **the number of values with bit b set, taken mod 3, is the bit b of the answer**. Do that for the 32 bit positions, and put the bits together.

````carousel

```python
# Step 2, the finished version: look at one bit position at a time. In a
# list where every value appears three times except one, the number of
# values that have bit b set is a multiple of 3 plus the single value's
# bit b (0 or 1). So the count of bit b, mod 3, is the bit b of the
# answer. Do that for the 32 bits, and turn the result back into a signed
# number. 32 counters, whatever the length. Step 1 is the check.
def single_number_ii(nums, show=False):
    result = 0
    for b in range(32):
        ones = sum(x >> b & 1 for x in nums)
        if show and b < 3:
            print(f"  bit {b}: {ones} ones, {ones} % 3 = {ones % 3}")
        result |= (ones % 3) << b
    return result - (1 << 32) if result >= 1 << 31 else result


def single_number_ii_counts(nums):
    counts = {}
    for x in nums:
        counts[x] = counts.get(x, 0) + 1
    return [v for v, times in counts.items() if times == 1][0]


print("[5, 3, 5, 5]:")
print("  single number", single_number_ii([5, 3, 5, 5], show=True))
for nums in ([2, 2, 3, 2], [-2, 7, 7, -2, 7, -2, -9], [-2**31, 4, 4, 4]):
    print(f"{str(nums):26s} -> {single_number_ii(nums)}")
seed = 5
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    triples = 1 + seed % 5
    values = []
    while len(values) < triples + 1:
        seed = (seed * 75 + 74) % 65537
        if seed * 40009 % 2**32 - 2**31 not in values:
            values.append(seed * 40009 % 2**32 - 2**31)
    items = values[1:] * 3 + [values[0]]
    for i in range(len(items) - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed % (i + 1)
        items[i], items[j] = items[j], items[i]
    wrong += single_number_ii(items) != single_number_ii_counts(items)
print("500 random lists of 32-bit values against step 1:", wrong, "wrong")
```

```text
[5, 3, 5, 5]:
  bit 0: 4 ones, 4 % 3 = 1
  bit 1: 1 ones, 1 % 3 = 1
  bit 2: 3 ones, 3 % 3 = 0
  single number 3
[2, 2, 3, 2]               -> 3
[-2, 7, 7, -2, 7, -2, -9]  -> -9
[-2147483648, 4, 4, 4]     -> -2147483648
500 random lists of 32-bit values against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: look at one bit position at a time. In a
// list where every value appears three times except one, the number of
// values that have bit b set is a multiple of 3 plus the single value's
// bit b (0 or 1). So the count of bit b, mod 3, is the bit b of the
// answer. Do that for the 32 bits, and turn the result back into a signed
// number. 32 counters, whatever the length. Step 1 is the check.
function singleNumberII(nums, trace = false) {
  let result = 0;
  for (let b = 0; b < 32; b++) {
    let ones = 0;
    for (const x of nums) ones += (x >> b) & 1;
    if (trace && b < 3) {
      console.log(`  bit ${b}: ${ones} ones, ${ones} % 3 = ${ones % 3}`);
    }
    result |= (ones % 3) << b;
  }
  return result;
}

function singleNumberIIcounts(nums) {
  const counts = new Map();
  for (const x of nums) counts.set(x, (counts.get(x) || 0) + 1);
  return [...counts].filter(([, times]) => times === 1)[0][0];
}

console.log("[5, 3, 5, 5]:");
console.log("  single number", singleNumberII([5, 3, 5, 5], true));
for (const nums of [[2, 2, 3, 2], [-2, 7, 7, -2, 7, -2, -9],
  [-(2 ** 31), 4, 4, 4]]) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(26)} -> ${singleNumberII(nums)}`);
}
let seed = 5;
let wrong = 0;
const wide = (s) => ((s * 40009) % 2 ** 32) - 2 ** 31;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const triples = 1 + (seed % 5);
  const values = [];
  while (values.length < triples + 1) {
    seed = (seed * 75 + 74) % 65537;
    if (!values.includes(wide(seed))) values.push(wide(seed));
  }
  const rest = values.slice(1);
  const items = [...rest, ...rest, ...rest, values[0]];
  for (let i = items.length - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = seed % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  if (singleNumberII(items) !== singleNumberIIcounts(items)) wrong++;
}
console.log("500 random lists of 32-bit values against step 1:", wrong,
  "wrong");
```

```text
[5, 3, 5, 5]:
  bit 0: 4 ones, 4 % 3 = 1
  bit 1: 1 ones, 1 % 3 = 1
  bit 2: 3 ones, 3 % 3 = 0
  single number 3
[2, 2, 3, 2]               -> 3
[-2, 7, 7, -2, 7, -2, -9]  -> -9
[-2147483648, 4, 4, 4]     -> -2147483648
500 random lists of 32-bit values against step 1: 0 wrong
```

````

The trace for [5, 3, 5, 5] shows 4 ones in bit 0 (1 mod 3 = 1), 1 one in bit 1, and 3 in bit 2 (0). There are 32 counters whatever the length. A 32-bit result is turned back into a signed number: the last example, `-2**31`, has only bit 31 set. [Lecture 6](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md) gave this method in a few lines; here it is built from the dictionary. (A version that keeps two numbers, `ones` and `twos`, and counts every bit mod 3 at once with bit operations, is in the project.) The check is step 1 on 500 random lists of 32-bit values.

## Adding with bit operations

[Add Binary Strings](/practice/code/add-binary-strings/) adds two numbers written as strings, and lecture 5 did it as on paper, from the right with a carry. The same idea on the **bits of an integer** gives a way to add without the `+` operator, and with it the idea of the next sections: handle all the bits at once.

### By hand

Add 11 and 6 in binary, 1011 and 0110, column by column. What is the sum?

<details>
<summary>Answer</summary>

From the right: 1 + 0 = 1; 1 + 1 = 10, write 0, carry 1; 0 + 1 + 1 = 10, write 0, carry 1; 1 + 0 + 1 = 10, write 0, carry 1; the last carry is the leading 1. The sum is **10001**, which is **17**.

</details>

### Step 1: one bit position at a time

This is what an adder circuit does for each position: the sum bit is `a ^ b ^ carry`, and the carry into the next position is 1 when at least two of the three bits are 1. Wikipedia describes the half adder as an XOR gate for the sum and an AND gate for the carry, and the full adder as taking a third bit, the carry in.

````carousel

```python
# Step 1, the slow way: add two numbers without the + operator, the way
# a circuit does: one bit position at a time, from the lowest. At each
# position the sum bit is a ^ b ^ carry, and the carry into the next
# position is 1 when at least two of the three bits are 1. We count the
# bit positions looked at (30 bits hold numbers below 2^30).
def add_bit_by_bit(a, b, show=False):
    total, carry = 0, 0
    for i in range(30):
        x, y = a >> i & 1, b >> i & 1
        bit = x ^ y ^ carry
        carry = (x & y) | (x & carry) | (y & carry)
        total |= bit << i
        if show and i < 4:
            print(f"  bit {i}: {x} + {y} + carry gives {bit}, "
                  f"carry {carry}")
    return total | carry << 30, 30


print("11 + 6:")
print("  =", add_bit_by_bit(11, 6, show=True))
for a, b in [(5, 3), (1, 1), (0, 0), (2**30 - 1, 1), (12345, 6789)]:
    print(f"{a} + {b} = {add_bit_by_bit(a, b)}")
```

```text
11 + 6:
  bit 0: 1 + 0 + carry gives 1, carry 0
  bit 1: 1 + 1 + carry gives 0, carry 1
  bit 2: 0 + 1 + carry gives 0, carry 1
  bit 3: 1 + 0 + carry gives 0, carry 1
  = (17, 30)
5 + 3 = (8, 30)
1 + 1 = (2, 30)
0 + 0 = (0, 30)
1073741823 + 1 = (1073741824, 30)
12345 + 6789 = (19134, 30)
```

<!-- slide -->

```javascript
// Step 1, the slow way: add two numbers without the + operator, the way
// a circuit does: one bit position at a time, from the lowest. At each
// position the sum bit is a ^ b ^ carry, and the carry into the next
// position is 1 when at least two of the three bits are 1. We count the
// bit positions looked at (30 bits hold numbers below 2^30).
function addBitByBit(a, b, trace = false) {
  let total = 0;
  let carry = 0;
  for (let i = 0; i < 30; i++) {
    const x = (a >> i) & 1;
    const y = (b >> i) & 1;
    const bit = x ^ y ^ carry;
    carry = (x & y) | (x & carry) | (y & carry);
    total |= bit << i;
    if (trace && i < 4) {
      console.log(`  bit ${i}: ${x} + ${y} + carry gives ${bit}, ` +
        `carry ${carry}`);
    }
  }
  return `(${total + carry * 2 ** 30}, 30)`;
}

console.log("11 + 6:");
console.log("  =", addBitByBit(11, 6, true));
for (const [a, b] of [[5, 3], [1, 1], [0, 0], [2 ** 30 - 1, 1],
  [12345, 6789]]) {
  console.log(`${a} + ${b} = ${addBitByBit(a, b)}`);
}
```

```text
11 + 6:
  bit 0: 1 + 0 + carry gives 1, carry 0
  bit 1: 1 + 1 + carry gives 0, carry 1
  bit 2: 0 + 1 + carry gives 0, carry 1
  bit 3: 1 + 0 + carry gives 0, carry 1
  = (17, 30)
5 + 3 = (8, 30)
1 + 1 = (2, 30)
0 + 0 = (0, 30)
1073741823 + 1 = (1073741824, 30)
12345 + 6789 = (19134, 30)
```

````

It is right: 11 + 6 is 17, and so on. Every addition looks at all 30 positions, even when the numbers are small.

### Step 2: all the bits at once

Look at the **sum with every carry forgotten**: it is `a ^ b` (a position is 1 when exactly one of the two has a 1 there). Wikipedia says the XOR of two integers is addition without carry. What was forgotten is the carries: a carry is made where **both** have a 1, which is `a & b`, and it is added in the place to the left, so `(a & b) << 1`. So `a + b = (a ^ b) + ((a & b) << 1)`. That is again a sum of two numbers, but the second one, the carries, is a different number: apply the same rule to it. Repeat until the carry is 0, and then the sum is the first number.

<!-- play: carry-add -->
````carousel

```python
# Step 2, the finished version: all the bits at once. a ^ b is the sum
# with every carry forgotten, and (a & b) << 1 is exactly the carries,
# moved to the place they are added in. So
# a + b = (a ^ b) + ((a & b) << 1): the same kind of sum, with a carry
# that is smaller. Repeat until there is no carry. We count the rounds.
# Step 1 is the check.
def add_xor_carry(a, b, show=False):
    rounds = 0
    while b:
        a, b = a ^ b, (a & b) << 1
        rounds += 1
        if show:
            print(f"  round {rounds}: sum {a:05b}, carry {b:05b}")
    return a, rounds


def add_bit_by_bit(a, b):
    total, carry = 0, 0
    for i in range(31):
        x, y = a >> i & 1, b >> i & 1
        total |= (x ^ y ^ carry) << i
        carry = (x & y) | (x & carry) | (y & carry)
    return total


print("11 + 6:")
print("  =", add_xor_carry(11, 6, show=True))
for a, b in [(5, 3), (1, 1), (0, 0), (2**30 - 1, 1), (12345, 6789)]:
    print(f"{a} + {b} = {add_xor_carry(a, b)}")
wrong = 0
for a in range(0, 130):
    for b in range(0, 130):
        wrong += add_xor_carry(a, b)[0] != add_bit_by_bit(a, b)
print("every a, b below 130 against step 1:", wrong, "wrong")
```

```text
11 + 6:
  round 1: sum 01101, carry 00100
  round 2: sum 01001, carry 01000
  round 3: sum 00001, carry 10000
  round 4: sum 10001, carry 00000
  = (17, 4)
5 + 3 = (8, 4)
1 + 1 = (2, 2)
0 + 0 = (0, 0)
1073741823 + 1 = (1073741824, 31)
12345 + 6789 = (19134, 3)
every a, b below 130 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: all the bits at once. a ^ b is the sum
// with every carry forgotten, and (a & b) << 1 is exactly the carries,
// moved to the place they are added in. So
// a + b = (a ^ b) + ((a & b) << 1): the same kind of sum, with a carry
// that is smaller. Repeat until there is no carry. We count the rounds.
// Step 1 is the check.
function addXorCarry(a, b, trace = false) {
  let rounds = 0;
  while (b) {
    [a, b] = [a ^ b, (a & b) << 1];
    rounds += 1;
    if (trace) {
      const sum = a.toString(2).padStart(5, "0");
      const carry = b.toString(2).padStart(5, "0");
      console.log(`  round ${rounds}: sum ${sum}, carry ${carry}`);
    }
  }
  return `(${a}, ${rounds})`;
}

function addBitByBit(a, b) {
  let total = 0;
  let carry = 0;
  for (let i = 0; i < 31; i++) {
    const x = (a >> i) & 1;
    const y = (b >> i) & 1;
    total |= (x ^ y ^ carry) << i;
    carry = (x & y) | (x & carry) | (y & carry);
  }
  return total;
}

console.log("11 + 6:");
console.log("  =", addXorCarry(11, 6, true));
for (const [a, b] of [[5, 3], [1, 1], [0, 0], [2 ** 30 - 1, 1],
  [12345, 6789]]) {
  console.log(`${a} + ${b} = ${addXorCarry(a, b)}`);
}
let wrong = 0;
for (let a = 0; a < 130; a++) {
  for (let b = 0; b < 130; b++) {
    if (!addXorCarry(a, b).startsWith(`(${addBitByBit(a, b)},`)) wrong++;
  }
}
console.log("every a, b below 130 against step 1:", wrong, "wrong");
```

```text
11 + 6:
  round 1: sum 01101, carry 00100
  round 2: sum 01001, carry 01000
  round 3: sum 00001, carry 10000
  round 4: sum 10001, carry 00000
  = (17, 4)
5 + 3 = (8, 4)
1 + 1 = (2, 2)
0 + 0 = (0, 0)
1073741823 + 1 = (1073741824, 31)
12345 + 6789 = (19134, 3)
every a, b below 130 against step 1: 0 wrong
```

````

For 11 + 6 the rounds are: sum 01101, carry 00100; sum 01001, carry 01000; sum 00001, carry 10000; sum 10001, carry 0. Four rounds, and 10001 is 17. 1 + 1 takes 2 rounds, 0 + 0 none, and `2^30 - 1` plus 1 takes **31** rounds, because the carry has to ripple through every bit (as it does in a ripple-carry adder, which Wikipedia says is slow for that reason). The check is step 1 for every pair below 130. One warning for later: in Python this loop does not stop for negative numbers, whose bits go on for ever to the left; a program that must add negatives masks the numbers to 32 bits.

## Interesting Array: a quantity that cannot change

Interesting Array is a puzzle about a list of non-negative numbers. One **move** picks any two items, removes them and puts their XOR in their place, so the list gets one item shorter. The question: can the moves leave the single item **0**? (This is the statement on the site; the problem map only says "reduce by XOR".)

### By hand

Can [1, 2, 3] be reduced to [0]? And [1, 2, 4]?

<details>
<summary>Answer</summary>

[1, 2, 3]: take 1 and 2, replace them by 1 ^ 2 = 3: [3, 3]; take the two 3s: 3 ^ 3 = 0: **yes**. [1, 2, 4]: the pairs give 3, 5 or 6, and then [3, 4] gives 7, [5, 2] gives 7 and [6, 1] gives 7: always 7, never 0: **no**.

</details>

### Step 1: try every move

Search: from a list, try every pair, and look at the lists that result; remember the lists already seen.

````carousel

```python
# Step 1, the slow way: Interesting Array. Take a list of non-negative
# numbers. One move picks any two items, removes both and puts their XOR
# in their place, so the list gets one shorter. Can the moves leave the
# single item 0? Try every choice of pairs, remembering the lists
# already seen (as sorted tuples), and count the lists seen.
def can_reach_zero(nums):
    seen = set()
    stack = [tuple(sorted(nums))]
    while stack:
        state = stack.pop()
        if state in seen:
            continue
        seen.add(state)
        if len(state) == 1:
            if state[0] == 0:
                return True, len(seen)
            continue
        for i in range(len(state)):
            for j in range(i + 1, len(state)):
                rest = [x for k, x in enumerate(state) if k not in (i, j)]
                stack.append(tuple(sorted(rest + [state[i] ^ state[j]])))
    return False, len(seen)


for nums in ([1, 2, 3], [1, 2, 4], [5], [0], [6, 6]):
    print(f"{str(nums):10s} -> {can_reach_zero(nums)}")
print("1, 2, 4, 8, ... never reach 0 (XOR is not 0): lists seen")
for n in range(1, 11):
    print(f"  n = {n:2d}: {can_reach_zero([1 << k for k in range(n)])[1]}")
```

```text
[1, 2, 3]  -> (True, 3)
[1, 2, 4]  -> (False, 5)
[5]        -> (False, 1)
[0]        -> (True, 1)
[6, 6]     -> (True, 2)
1, 2, 4, 8, ... never reach 0 (XOR is not 0): lists seen
  n =  1: 1
  n =  2: 2
  n =  3: 5
  n =  4: 15
  n =  5: 52
  n =  6: 203
  n =  7: 877
  n =  8: 4140
  n =  9: 21147
  n = 10: 115975
```

<!-- slide -->

```javascript
// Step 1, the slow way: Interesting Array. Take a list of non-negative
// numbers. One move picks any two items, removes both and puts their XOR
// in their place, so the list gets one shorter. Can the moves leave the
// single item 0? Try every choice of pairs, remembering the lists
// already seen (as sorted lists), and count the lists seen.
const byValue = (x, y) => x - y;

function canReachZero(nums) {
  const seen = new Set();
  const stack = [[...nums].sort(byValue)];
  while (stack.length) {
    const state = stack.pop();
    const key = state.join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    if (state.length === 1) {
      if (state[0] === 0) return [true, seen.size];
      continue;
    }
    for (let i = 0; i < state.length; i++) {
      for (let j = i + 1; j < state.length; j++) {
        const rest = state.filter((_, k) => k !== i && k !== j);
        stack.push([...rest, state[i] ^ state[j]].sort(byValue));
      }
    }
  }
  return [false, seen.size];
}

const text = ([ok, size]) => `(${ok ? "True" : "False"}, ${size})`;
for (const nums of [[1, 2, 3], [1, 2, 4], [5], [0], [6, 6]]) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(10)} -> ${text(canReachZero(nums))}`);
}
console.log("1, 2, 4, 8, ... never reach 0 (XOR is not 0): lists seen");
for (let n = 1; n <= 10; n++) {
  const powers = Array.from({ length: n }, (_, k) => 1 << k);
  const seen = canReachZero(powers)[1];
  console.log(`  n = ${String(n).padStart(2)}: ${seen}`);
}
```

```text
[1, 2, 3]  -> (True, 3)
[1, 2, 4]  -> (False, 5)
[5]        -> (False, 1)
[0]        -> (True, 1)
[6, 6]     -> (True, 2)
1, 2, 4, 8, ... never reach 0 (XOR is not 0): lists seen
  n =  1: 1
  n =  2: 2
  n =  3: 5
  n =  4: 15
  n =  5: 52
  n =  6: 203
  n =  7: 877
  n =  8: 4140
  n =  9: 21147
  n = 10: 115975
```

````

It is right, and the table shows what the search costs: for the numbers 1, 2, 4, 8, ... (whose XOR is never 0) it has to see every list, and the number of lists is 1, 2, 5, 15, 52, 203, ..., **115,975** for 10 items, the Bell numbers (the ways to split the items into groups, each group's XOR being one item). For 20 items it is over 5 × 10¹³.

### Step 2: the XOR of the list does not change

A move replaces x and y by `x ^ y`. The XOR of the whole list is `x ^ y ^ (the rest)` before and `(x ^ y) ^ (the rest)` after: the same, since XOR is associative. A quantity that a move cannot change is an **invariant**. At the end the list has one item, so that item is the XOR of the original list, **whatever order the moves are made in**. So the answer is yes exactly when the XOR of the list is 0.

````carousel

```python
# Step 2, the finished version: a move replaces x and y by x ^ y, and the
# XOR of the whole list does not change: x ^ y ^ (the rest) is the same
# as (x ^ y) ^ (the rest). The last item is therefore the XOR of the
# whole list, whatever order the moves are made in. So the answer is yes
# exactly when the XOR of the list is 0: one pass. Step 1 is the check.
def can_reach_zero_fast(nums, show=False):
    total = 0
    for x in nums:
        total ^= x
        if show:
            print(f"  xor {x}: {total}")
    return total == 0


def can_reach_zero(nums):
    seen = set()
    stack = [tuple(sorted(nums))]
    while stack:
        state = stack.pop()
        if state in seen:
            continue
        seen.add(state)
        if len(state) == 1:
            if state[0] == 0:
                return True
            continue
        for i in range(len(state)):
            for j in range(i + 1, len(state)):
                rest = [x for k, x in enumerate(state) if k not in (i, j)]
                stack.append(tuple(sorted(rest + [state[i] ^ state[j]])))
    return False


print("[1, 2, 3]:", can_reach_zero_fast([1, 2, 3], show=True))
for nums in ([1, 2, 4], [5], [0], [6, 6], [10**9, 10**9, 7, 7]):
    print(f"{str(nums):22s} -> {can_reach_zero_fast(nums)}")
seed = 3
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 7):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 8)
    wrong += can_reach_zero_fast(items) != can_reach_zero(items)
print("300 random lists of up to 7 items against step 1:", wrong, "wrong")
```

```text
  xor 1: 1
  xor 2: 3
  xor 3: 0
[1, 2, 3]: True
[1, 2, 4]              -> False
[5]                    -> False
[0]                    -> True
[6, 6]                 -> True
[1000000000, 1000000000, 7, 7] -> True
300 random lists of up to 7 items against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: a move replaces x and y by x ^ y, and the
// XOR of the whole list does not change: x ^ y ^ (the rest) is the same
// as (x ^ y) ^ (the rest). The last item is therefore the XOR of the
// whole list, whatever order the moves are made in. So the answer is yes
// exactly when the XOR of the list is 0: one pass. Step 1 is the check.
const byValue = (x, y) => x - y;

function canReachZeroFast(nums, trace = false) {
  let total = 0;
  for (const x of nums) {
    total ^= x;
    if (trace) console.log(`  xor ${x}: ${total}`);
  }
  return total === 0;
}

function canReachZero(nums) {
  const seen = new Set();
  const stack = [[...nums].sort(byValue)];
  while (stack.length) {
    const state = stack.pop();
    const key = state.join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    if (state.length === 1) {
      if (state[0] === 0) return true;
      continue;
    }
    for (let i = 0; i < state.length; i++) {
      for (let j = i + 1; j < state.length; j++) {
        const rest = state.filter((_, k) => k !== i && k !== j);
        stack.push([...rest, state[i] ^ state[j]].sort(byValue));
      }
    }
  }
  return false;
}

const yes = (flag) => (flag ? "True" : "False");
console.log("[1, 2, 3]:", yes(canReachZeroFast([1, 2, 3], true)));
for (const nums of [[1, 2, 4], [5], [0], [6, 6], [1e9, 1e9, 7, 7]]) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(22)} -> ${yes(canReachZeroFast(nums))}`);
}
let seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 7);
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 8);
  }
  if (canReachZeroFast(items) !== canReachZero(items)) wrong++;
}
console.log("300 random lists of up to 7 items against step 1:", wrong,
  "wrong");
```

```text
  xor 1: 1
  xor 2: 3
  xor 3: 0
[1, 2, 3]: True
[1, 2, 4]              -> False
[5]                    -> False
[0]                    -> True
[6, 6]                 -> True
[1000000000, 1000000000, 7, 7] -> True
300 random lists of up to 7 items against step 1: 0 wrong
```

````

One pass, and the trace for [1, 2, 3] shows the running XOR 1, 3, 0. The check is step 1 on 300 random lists. For one item, the list [5] is already the single item and it is not 0, and [0] is: the same rule covers it.

## Min XOR value: the closest pair

[Min XOR value](/practice/code/min-xor-value/) gives a list of at least two numbers and asks for the smallest `a ^ b` over all pairs of different places.

### By hand

What is the smallest XOR of a pair in [0, 2, 5, 7]?

<details>
<summary>Answer</summary>

The pairs: 0^2 = 2, 0^5 = 5, 0^7 = 7, 2^5 = 7, 2^7 = 5, 5^7 = 2. The smallest is **2**, reached twice: by 0 and 2, and by 5 and 7.

</details>

### Step 1: try every pair

````carousel

```python
# Step 1, the slow way: Min XOR value. Given a list of at least two
# numbers, find the smallest a ^ b over every pair of different places.
# Try every pair, and count the pairs.
def min_xor_pairs(nums):
    best = None
    pairs = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            pairs += 1
            value = nums[i] ^ nums[j]
            if best is None or value < best:
                best = value
    return best, pairs


for nums in ([0, 2, 5, 7], [0, 4, 7, 9], [3, 3], [8, 1, 2, 15], [1, 2]):
    print(f"{str(nums):14s} -> {min_xor_pairs(nums)}")
n = 100000
print(f"n = {n}: {n * (n - 1) // 2} pairs")
```

```text
[0, 2, 5, 7]   -> (2, 6)
[0, 4, 7, 9]   -> (3, 6)
[3, 3]         -> (0, 1)
[8, 1, 2, 15]  -> (3, 6)
[1, 2]         -> (3, 1)
n = 100000: 4999950000 pairs
```

<!-- slide -->

```javascript
// Step 1, the slow way: Min XOR value. Given a list of at least two
// numbers, find the smallest a ^ b over every pair of different places.
// Try every pair, and count the pairs.
function minXorPairs(nums) {
  let best = null;
  let pairs = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      pairs += 1;
      const value = nums[i] ^ nums[j];
      if (best === null || value < best) best = value;
    }
  }
  return `(${best}, ${pairs})`;
}

for (const nums of [[0, 2, 5, 7], [0, 4, 7, 9], [3, 3], [8, 1, 2, 15],
  [1, 2]]) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${minXorPairs(nums)}`);
}
const n = 100000;
console.log(`n = ${n}: ${(n * (n - 1)) / 2} pairs`);
```

```text
[0, 2, 5, 7]   -> (2, 6)
[0, 4, 7, 9]   -> (3, 6)
[3, 3]         -> (0, 1)
[8, 1, 2, 15]  -> (3, 6)
[1, 2]         -> (3, 1)
n = 100000: 4999950000 pairs
```

````

It is right, and it looks at n(n − 1) / 2 pairs: 4,999,950,000 for n = 100,000. (Equal numbers give 0, the smallest possible.)

### Step 2: sort, and compare the neighbours

Wikipedia gives the Hamming distance of two binary strings as the popcount of their XOR; here the XOR is read as a **number**, so the smallest XOR is the pair that agrees in the most high bits. Take a < b < c in sorted order and look at the highest bit where a and c differ: a has 0 there, c has 1, and above it a, b and c all agree. If b has 0 at that bit, then `a ^ b` is below 2^bit while `a ^ c` is at least 2^bit; if b has 1, then `b ^ c` is below 2^bit. Either way `a ^ c` is **not** the smallest: a number between two others always makes a better pair with one of them. So the best pair is two **neighbours** of the sorted list.

````carousel

```python
# Step 2, the finished version: the best pair is two neighbours once the
# list is sorted. Take a < b < c. Look at the highest bit where a and c
# differ: a has 0 there and c has 1, and above it a and c agree, and so
# does b. If b has 0 at that bit, then a ^ b is below 2^bit, while a ^ c
# is at least 2^bit; if b has 1, then b ^ c is below 2^bit. Either way a
# ^ c is not the smallest. So sort, and compare only the neighbours.
# We count the XORs. Step 1 is the check, on 500 random lists.
def min_xor(nums, show=False):
    nums = sorted(nums)
    best = None
    for i in range(len(nums) - 1):
        value = nums[i] ^ nums[i + 1]
        if show:
            print(f"  {nums[i]:>2} ^ {nums[i + 1]:>2} = {value}")
        if best is None or value < best:
            best = value
    return best, len(nums) - 1


def min_xor_pairs(nums):
    return min(nums[i] ^ nums[j] for i in range(len(nums))
               for j in range(i + 1, len(nums)))


print("[8, 1, 2, 15, 0]:")
print("  min xor", min_xor([8, 1, 2, 15, 0], show=True))
for nums in ([0, 2, 5, 7], [0, 4, 7, 9], [3, 3], [1, 2]):
    print(f"{str(nums):14s} -> {min_xor(nums)}")
print("n = 100000:", 99999, "XORs after sorting")
seed = 2
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(2 + seed % 8):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 64)
    wrong += min_xor(items)[0] != min_xor_pairs(items)
print("500 random lists against step 1:", wrong, "wrong")
```

```text
[8, 1, 2, 15, 0]:
   0 ^  1 = 1
   1 ^  2 = 3
   2 ^  8 = 10
   8 ^ 15 = 7
  min xor (1, 4)
[0, 2, 5, 7]   -> (2, 3)
[0, 4, 7, 9]   -> (3, 3)
[3, 3]         -> (0, 1)
[1, 2]         -> (3, 1)
n = 100000: 99999 XORs after sorting
500 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the best pair is two neighbours once the
// list is sorted. Take a < b < c. Look at the highest bit where a and c
// differ: a has 0 there and c has 1, and above it a and c agree, and so
// does b. If b has 0 at that bit, then a ^ b is below 2^bit, while a ^ c
// is at least 2^bit; if b has 1, then b ^ c is below 2^bit. Either way a
// ^ c is not the smallest. So sort, and compare only the neighbours.
// We count the XORs. Step 1 is the check, on 500 random lists.
const byValue = (x, y) => x - y;

function minXor(nums, trace = false) {
  const sorted = [...nums].sort(byValue);
  let best = null;
  for (let i = 0; i < sorted.length - 1; i++) {
    const value = sorted[i] ^ sorted[i + 1];
    if (trace) {
      const pair = `${String(sorted[i]).padStart(2)} ^ ` +
        `${String(sorted[i + 1]).padStart(2)}`;
      console.log(`  ${pair} = ${value}`);
    }
    if (best === null || value < best) best = value;
  }
  return [best, sorted.length - 1];
}

function minXorPairs(nums) {
  let best = Infinity;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      best = Math.min(best, nums[i] ^ nums[j]);
    }
  }
  return best;
}

const text = ([best, count]) => `(${best}, ${count})`;
console.log("[8, 1, 2, 15, 0]:");
console.log("  min xor", text(minXor([8, 1, 2, 15, 0], true)));
for (const nums of [[0, 2, 5, 7], [0, 4, 7, 9], [3, 3], [1, 2]]) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${text(minXor(nums))}`);
}
console.log("n = 100000:", 99999, "XORs after sorting");
let seed = 2;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 2 + (seed % 8);
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 64);
  }
  if (minXor(items)[0] !== minXorPairs(items)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
```

```text
[8, 1, 2, 15, 0]:
   0 ^  1 = 1
   1 ^  2 = 3
   2 ^  8 = 10
   8 ^ 15 = 7
  min xor (1, 4)
[0, 2, 5, 7]   -> (2, 3)
[0, 4, 7, 9]   -> (3, 3)
[3, 3]         -> (0, 1)
[1, 2]         -> (3, 1)
n = 100000: 99999 XORs after sorting
500 random lists against step 1: 0 wrong
```

````

The trace sorts [8, 1, 2, 15, 0] to 0, 1, 2, 8, 15 and compares the four neighbours: 1, 3, 10 and 7, so the smallest is 1. The cost is the sort and n − 1 XORs: 99,999 XORs for n = 100,000. The check is step 1 on 500 random lists.

## Different Bits Sum Pairwise: the bits that differ

[Different Bits Sum Pairwise](/practice/code/different-bits-sum-pairwise/) gives a list of n numbers and asks for the sum, over **all ordered pairs** (i, j) of the list, of the number of bit positions in which the two numbers differ. The answer is asked modulo 10⁹ + 7.

### By hand

What is the answer for [1, 3, 5]?

<details>
<summary>Answer</summary>

1 = 001, 3 = 011, 5 = 101. The pairs differ in: (1, 3) one bit, (1, 5) one bit, (3, 5) two bits: 4 in all over the three unordered pairs, and the ordered pairs count each twice: **8**. (A pair with itself differs in no bit.)

</details>

### Step 1: popcount of every XOR

The number of positions in which a and b differ is the popcount of `a ^ b` (Wikipedia: the Hamming distance of binary strings). Add that up over every ordered pair.

````carousel

```python
# Step 1, the slow way: Different Bits Sum Pairwise. Two numbers differ in
# a bit position when exactly one of them has a 1 there. How many bit
# positions do a and b differ in? popcount(a ^ b). Add that up over every
# ordered pair (i, j) of the list, i = j included (it adds 0). We count
# the pairs.
MOD = 10**9 + 7


def different_bits_pairs(nums):
    total = 0
    for a in nums:
        for b in nums:
            total += bin(a ^ b).count("1")
    return total % MOD, len(nums) ** 2


for nums in ([1, 3, 5], [0, 7], [5, 5], [8, 1, 2, 15], [6]):
    print(f"{str(nums):14s} -> {different_bits_pairs(nums)}")
n = 100000
print(f"n = {n}: {n * n} pairs, each with a 30-bit count")
```

```text
[1, 3, 5]      -> (8, 9)
[0, 7]         -> (6, 4)
[5, 5]         -> (0, 4)
[8, 1, 2, 15]  -> (30, 16)
[6]            -> (0, 1)
n = 100000: 10000000000 pairs, each with a 30-bit count
```

<!-- slide -->

```javascript
// Step 1, the slow way: Different Bits Sum Pairwise. Two numbers differ in
// a bit position when exactly one of them has a 1 there. How many bit
// positions do a and b differ in? popcount(a ^ b). Add that up over every
// ordered pair (i, j) of the list, i = j included (it adds 0). We count
// the pairs.
const MOD = 1000000007;

function popcount(x) {
  let count = 0;
  for (; x; x &= x - 1) count += 1;
  return count;
}

function differentBitsPairs(nums) {
  let total = 0;
  for (const a of nums) {
    for (const b of nums) total += popcount(a ^ b);
  }
  return `(${total % MOD}, ${nums.length ** 2})`;
}

for (const nums of [[1, 3, 5], [0, 7], [5, 5], [8, 1, 2, 15], [6]]) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${differentBitsPairs(nums)}`);
}
const n = 100000;
console.log(`n = ${n}: ${n * n} pairs, each with a 30-bit count`);
```

```text
[1, 3, 5]      -> (8, 9)
[0, 7]         -> (6, 4)
[5, 5]         -> (0, 4)
[8, 1, 2, 15]  -> (30, 16)
[6]            -> (0, 1)
n = 100000: 10000000000 pairs, each with a 30-bit count
```

````

[1, 3, 5] gives 8, as by hand. It needs n² pairs: 10¹⁰ for n = 100,000, each with a 30-bit count.

### Step 2: one bit position at a time

Two numbers differ in a bit position when **exactly one** of them has a 1 there. In one position, let `ones` of the n numbers have a 1 and `zeros` have a 0. Every number with a 1 pairs with every number with a 0, which is `ones * zeros` pairs, and counted as ordered pairs in **both orders**, `2 * ones * zeros`. The total is that, added up over the bit positions. No pair is ever looked at.

<!-- play: bit-columns -->
````carousel

```python
# Step 2, the finished version: one bit position at a time. In position b,
# a pair differs exactly when one number has a 1 there and the other a 0.
# If `ones` numbers have a 1 and `zeros` have a 0, there are ones * zeros
# such pairs with the 1 first, and as many with the 0 first: 2 * ones *
# zeros ordered pairs. Add that up over the 30 positions, mod 10^9 + 7.
# 30 passes over the list, and no pairs. Step 1 is the check.
MOD = 10**9 + 7


def different_bits(nums, show=False):
    n = len(nums)
    total = 0
    for b in range(30):
        ones = sum(x >> b & 1 for x in nums)
        zeros = n - ones
        if show and b < 3:
            print(f"  bit {b}: {ones} ones, {zeros} zeros: "
                  f"2 * {ones} * {zeros} = {2 * ones * zeros}")
        total = (total + 2 * ones * zeros) % MOD
    return total


def different_bits_pairs(nums):
    return sum(bin(a ^ b).count("1") for a in nums for b in nums) % MOD


print("[1, 3, 5]:")
print("  sum", different_bits([1, 3, 5], show=True))
for nums in ([0, 7], [5, 5], [8, 1, 2, 15], [6]):
    print(f"{str(nums):14s} -> {different_bits(nums)}")
print("30 passes of n = 100000 numbers: 3,000,000 steps")
print("2^30 - 1 and 0, repeated 50000 times each:",
      different_bits([2**30 - 1, 0] * 50000))
seed = 6
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 9):
        seed = (seed * 75 + 74) % 65537
        items.append(seed * 16411 % 2**30)
    wrong += different_bits(items) != different_bits_pairs(items)
print("300 random lists against step 1:", wrong, "wrong")
```

```text
[1, 3, 5]:
  bit 0: 3 ones, 0 zeros: 2 * 3 * 0 = 0
  bit 1: 1 ones, 2 zeros: 2 * 1 * 2 = 4
  bit 2: 1 ones, 2 zeros: 2 * 1 * 2 = 4
  sum 8
[0, 7]         -> 6
[5, 5]         -> 0
[8, 1, 2, 15]  -> 30
[6]            -> 0
30 passes of n = 100000 numbers: 3,000,000 steps
2^30 - 1 and 0, repeated 50000 times each: 999998957
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: one bit position at a time. In position b,
// a pair differs exactly when one number has a 1 there and the other a 0.
// If `ones` numbers have a 1 and `zeros` have a 0, there are ones * zeros
// such pairs with the 1 first, and as many with the 0 first: 2 * ones *
// zeros ordered pairs. Add that up over the 30 positions, mod 10^9 + 7.
// 30 passes over the list, and no pairs. Step 1 is the check.
const MOD = 1000000007;

function differentBits(nums, trace = false) {
  const n = nums.length;
  let total = 0;
  for (let b = 0; b < 30; b++) {
    let ones = 0;
    for (const x of nums) ones += (x >> b) & 1;
    const zeros = n - ones;
    if (trace && b < 3) {
      console.log(`  bit ${b}: ${ones} ones, ${zeros} zeros: ` +
        `2 * ${ones} * ${zeros} = ${2 * ones * zeros}`);
    }
    total = (total + 2 * ones * zeros) % MOD;
  }
  return total;
}

function popcount(x) {
  let count = 0;
  for (; x; x &= x - 1) count += 1;
  return count;
}

function differentBitsPairs(nums) {
  let total = 0;
  for (const a of nums) for (const b of nums) total += popcount(a ^ b);
  return total % MOD;
}

console.log("[1, 3, 5]:");
console.log("  sum", differentBits([1, 3, 5], true));
for (const nums of [[0, 7], [5, 5], [8, 1, 2, 15], [6]]) {
  const name = "[" + nums.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${differentBits(nums)}`);
}
console.log("30 passes of n = 100000 numbers: 3,000,000 steps");
const big = [];
for (let k = 0; k < 50000; k++) big.push(2 ** 30 - 1, 0);
console.log("2^30 - 1 and 0, repeated 50000 times each:",
  differentBits(big));
let seed = 6;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 9);
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed * 16411) % 2 ** 30);
  }
  if (differentBits(items) !== differentBitsPairs(items)) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
[1, 3, 5]:
  bit 0: 3 ones, 0 zeros: 2 * 3 * 0 = 0
  bit 1: 1 ones, 2 zeros: 2 * 1 * 2 = 4
  bit 2: 1 ones, 2 zeros: 2 * 1 * 2 = 4
  sum 8
[0, 7]         -> 6
[5, 5]         -> 0
[8, 1, 2, 15]  -> 30
[6]            -> 0
30 passes of n = 100000 numbers: 3,000,000 steps
2^30 - 1 and 0, repeated 50000 times each: 999998957
300 random lists against step 1: 0 wrong
```

````

The trace for [1, 3, 5] shows the positions: bit 0 has 3 ones and 0 zeros (0 pairs), bit 1 has 1 one and 2 zeros (4), bit 2 has 1 one and 2 zeros (4): 8 in all. For n = 100,000 it is 30 passes: 3 million steps instead of 10¹⁰. The sum is reduced mod 10⁹ + 7 at each position, because `2 * ones * zeros` can reach 5 × 10⁹, more than a 32-bit integer holds. The check is step 1 on 300 random lists.

## The day's problems

- **Single Number**: the value without a partner, by XOR; on the site already. [Solve it](/practice/code/single-number/).
- **Single Number II**: three copies, by counting each bit position mod 3; on the site already. [Solve it](/practice/code/single-number-ii/).
- **Number of 1 Bits**: counting the 1 bits with `n & (n - 1)`; on the site already. [Solve it](/practice/code/number-of-1-bits/).
- **Add Binary Strings**: the carry loop on strings; on the site already. [Solve it](/practice/code/add-binary-strings/).
- **Interesting Array** (new): reducing a list by XOR moves, answered by the XOR of the list. [Solve it](/practice/code/interesting-array/).
- **Min XOR value** (new): the smallest XOR of a pair, from sorted neighbours. [Solve it](/practice/code/min-xor-value/).
- **Different Bits Sum Pairwise** (new): the bits that differ over all ordered pairs, by bit position. [Solve it](/practice/code/different-bits-sum-pairwise/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| every value twice except one | XOR the whole list | O(n), O(1) memory |
| every value k times except one | count each bit position mod k | O(32 n), 32 counters |
| add without `+` | `(a ^ b, (a & b) << 1)` until the carry is 0 | up to 32 rounds |
| moves that replace two items by their XOR | the XOR of the whole list is the invariant | O(n) |
| the smallest `a ^ b` over pairs | sort, XOR the neighbours | O(n log n) |
| the bits that differ over all pairs | `2 * ones * zeros` for each bit position | O(32 n) |
| the number of 1 bits | `n & (n - 1)` in a loop | O(number of 1 bits) |

## A recipe

1. **Write the slow way and count what it tries:** a counter per value, a search over moves, or every pair.
2. **Ask what cancels.** `x ^ x = 0` removes pairs; `x ^ y ^ y = x` removes anything done twice.
3. **Ask whether each bit position can be treated alone.** XOR, AND and OR never mix positions, and only addition carries.
4. **Look for an invariant** when a move is repeated: something that stays the same however the moves are chosen.
5. **Look at neighbours** in sorted order for a pair that is best in some bit-wise sense.
6. **Check against the slow way** on many small inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Every value three times except one | count each bit position mod 3 | XOR: three copies leave one copy, so the result is wrong |
| A signed 32-bit result from 32 bit counts | subtract 2³² when bit 31 is set (Python), or build it with `\|=` in JavaScript | returning the unsigned number |
| Bit operators in JavaScript | stay below 2³¹, or use `BigInt` | `1 << 31` or `>> 31` on bigger numbers: they work on 32-bit signed numbers |
| Bit operators in Python on negative numbers | mask with `& 0xFFFFFFFF` when 32 bits are meant | looping on `(a & b) << 1` with a negative number: it never ends |
| `ones * zeros` | multiply, then take the remainder, with 64-bit numbers | a 32-bit product: it overflows |
| Ordered pairs | count both orders (`2 * ones * zeros`) | counting each pair once when the problem says ordered |
| Min XOR with a repeated value | the answer is 0 | skipping equal neighbours |
| Min XOR | sort first | comparing neighbours of the original order |
| Interesting Array with one item | the item must be 0 | answering yes for a list of one item |

## Cheat sheet

| When you see | Think |
|---|---|
| "every element appears twice except one" | XOR |
| "three times except one", "k times" | bit counts mod k |
| "add without the plus sign" | XOR for the sum, AND shifted for the carry |
| "replace two elements by their XOR" | the XOR of everything is invariant |
| "minimum XOR of a pair" | sorted neighbours |
| "sum of Hamming distances over all pairs" | per bit position: ones times zeros |

```mermaid
flowchart TD
  Q["A question about the<br>bits of many numbers"] --> W{"What is asked?"}
  W -->|"the odd one out"| P{"How many copies?"}
  P -->|"two"| X["XOR the list"]
  P -->|"three or more"| C["Count each bit<br>position mod k"]
  W -->|"add"| A["XOR for the sum,<br>AND shifted for the carry"]
  W -->|"XOR moves"| I["The XOR of the list<br>is invariant"]
  W -->|"smallest XOR of a pair"| S["Sort, compare<br>neighbours"]
  W -->|"bits over all pairs"| B["Ones times zeros<br>per bit position"]
```

## Real-world examples

- **Disk arrays with parity.** In a RAID array with parity, one extra disk stores the XOR of the data disks. If one disk dies, the XOR of all the others is its content: the single number of the first section, found by cancelling the pairs.
- **Adders in hardware.** A half adder is an XOR gate for the sum and an AND gate for the carry, as Wikipedia says; the loop of the third section is what a processor's adder does, with the carry rippling from stage to stage.
- **Comparing fingerprints.** The Hamming distance of two bit strings, the number of positions where they differ, is the popcount of their XOR (Wikipedia). Comparing hashes and bit patterns by their distance, and counting the distances over a whole collection by bit position, uses the last section.
- **Toggling state.** A flag word with one bit per option, flipped by XOR, is back where it started after two identical flips, like the lamps of the puzzle, so a program that replays a list of toggles can drop any pair of identical ones.
- **Finding a missing or duplicate item.** XOR of the list with the XOR of 1 to n leaves the missing number, since every number present cancels.

## Practice

### 1. The lamps

Which lamps are on after the switches 5, 2, 5, 5, 2, 4 are pressed, starting with all off?

<details>
<summary>Answer</summary>

Lamp 5 was pressed 3 times (on), lamp 2 twice (off) and lamp 4 once (on): lamps **5 and 4** are on. A lamp is on exactly when it was pressed an odd number of times.

</details>

### 2. Single Number II by bit counts

What is the single number in [6, 1, 6, 6]?

<details>
<summary>Answer</summary>

6 = 110 and 1 = 001. Bit 0: only the 1 has it: 1 one, 1 mod 3 = 1. Bit 1: the three 6s: 3 ones, 0. Bit 2: the three 6s: 3 ones, 0. The answer has the bits 001: **1**.

</details>

### 3. Adding by rounds

Add 13 and 7 by the rounds of XOR and carry. How many rounds?

<details>
<summary>Answer</summary>

13 = 1101 and 7 = 0111. Round 1: sum 1101 ^ 0111 = 1010 (10), carry (0101) << 1 = 1010 (10). Round 2: sum 1010 ^ 1010 = 0000, carry (1010) << 1 = 10100 (20). Round 3: sum 0 ^ 10100 = 10100 (20), carry 0. The sum is **20**, after **3** rounds.

</details>

### 4. Interesting Array

Can [3, 5, 6] be reduced to 0? And [3, 5, 7]?

<details>
<summary>Answer</summary>

The XOR of the list decides. 3 ^ 5 = 6 and 6 ^ 6 = 0: **yes** for [3, 5, 6]. For [3, 5, 7], 3 ^ 5 ^ 7 = 6 ^ 7 = 1: **no**.

</details>

### 5. Min XOR value

What is the smallest XOR of a pair in [12, 4, 8, 9]?

<details>
<summary>Answer</summary>

Sort: 4, 8, 9, 12. The neighbours: 4 ^ 8 = 12, 8 ^ 9 = 1, 9 ^ 12 = 5. The smallest is **1**.

</details>

### 6. Different bits

What is the answer for [2, 6]?

<details>
<summary>Answer</summary>

2 = 010 and 6 = 110 differ only in bit 2. Per position: bit 0: 0 ones, 2 zeros: 0; bit 1: 2 ones, 0 zeros: 0; bit 2: 1 one and 1 zero: 2 × 1 × 1 = 2. The answer is **2** (the pair in both orders).

</details>

### 7. Find the bug

A Single Number II program counts only the bit positions 0 to 30. Which input breaks it?

<details>
<summary>Answer</summary>

One whose single value is **negative**: a negative 32-bit number has bit 31 set, and the program never looks at it, so the result has the wrong sign. For example `[-5, 3, 3, 3]` gives 2147483643 instead of −5.

</details>

### 8. Rounds

How many rounds does 7 + 1 take with XOR and carry, and why?

<details>
<summary>Answer</summary>

7 = 111 and 1 = 001. Round 1: sum 110 (6), carry 010 (2). Round 2: sum 100 (4), carry 100 (4). Round 3: sum 000, carry 1000 (8). Round 4: sum 1000 (8), carry 0. **4** rounds: the carry ripples through the three 1s, one place each round.

</details>

## Project: a bit toolkit

1. Write `single_number`, `single_number_k` (every value k times except one, by bit counts mod k) and `missing_number` (XOR with 0 to n), and test them against a dictionary.
2. Write the cleverer Single Number II with two variables, `ones` and `twos`, that count each bit mod 3 with bit operations, and check it against the bit-count version.
3. Write `add(a, b)` for 32-bit signed numbers with XOR, AND and a mask, and check it against `+` for negative numbers too.
4. Write `subtract(a, b)` as `add(a, add(~b, 1))`, and `negate(a)`, and check them for every pair below 100.
5. Write `max_xor_pair(nums)`, the **largest** `a ^ b` over pairs, with a trie of the bits (or a set of prefixes, one bit at a time from the top), and check it against every pair.
6. Write `sum_of_xor_pairs(nums)`, the sum of `a ^ b` over all pairs (as a number, not a popcount), with the same per-position counts, weighted by `2^bit`, and check it against every pair.
7. A challenge: the sum of `a & b` and of `a | b` over all pairs, by position.
8. A challenge: the single number among numbers that are all in `[0, 2^64)`, in JavaScript, with `BigInt`.

## Interview questions

> [!interview] "Every number appears twice except one. Find it in O(n) time and O(1) memory."
> XOR the whole list: `x ^ x = 0`, `x ^ 0 = x`, and XOR is commutative and associative, so the pairs cancel wherever they are. A dictionary costs O(n) memory, and sorting costs O(n log n).

> [!interview] "Every number appears three times except one."
> XOR no longer cancels. Count, for each of the 32 bit positions, how many numbers have it set; the count mod 3 is the single number's bit. O(32 n) time, 32 counters. Convert the 32-bit result back to a signed number.

> [!interview] "Add two numbers without using `+`."
> `a + b = (a ^ b) + ((a & b) << 1)`: the sum with the carries forgotten, plus the carries moved one place left. Repeat with the new pair until the carry is 0. At most 32 rounds. In Python, mask to 32 bits for negative numbers.

> [!interview] "You may replace two elements by their XOR. Can you reach a single 0?"
> The XOR of the whole list is unchanged by a move, so the last element is the XOR of the list, whatever the order of the moves. Yes exactly when the XOR of the list is 0. O(n).

> [!interview] "Find the minimum XOR of a pair in an array."
> Sort, and take the minimum XOR of neighbours. For a < b < c, either `a ^ b` or `b ^ c` is smaller than `a ^ c`, because b agrees with one of them on the highest bit where a and c differ. O(n log n).

> [!interview] "Sum of the bit differences over all pairs of an array."
> Per bit position, count the numbers with a 1 and with a 0: `ones * zeros` unordered pairs differ there, twice that for ordered pairs. Sum over the 30 or 32 positions, taking the remainder as the problem asks. O(32 n) against O(n²) pairs.

## Quiz

1. What is the XOR of [5, 2, 5, 3, 2]?
   - A) 0
   - B) 2
   - C) 3
   - D) 5
2. Why does XOR not find the single number when every other value appears three times?
   - A) Three copies of a value XOR to the value, not to 0
   - B) XOR is not associative
   - C) XOR only works for positive numbers
   - D) The list is too long
3. What is 12 ^ 10, and what is `(12 & 10) << 1`?
   - A) 6 and 16
   - B) 14 and 8
   - C) 22 and 8
   - D) 2 and 20
4. Can the XOR moves reduce [2, 4, 6] to a single 0?
   - A) Yes: 2 ^ 4 = 6 and 6 ^ 6 = 0
   - B) No: the list is too short
   - C) No: 2 ^ 4 ^ 6 is 12
   - D) Only if the moves start with 6
5. What is the smallest XOR of a pair in [7, 2, 13, 5]?
   - A) 2
   - B) 3
   - C) 5
   - D) 7
6. What is the Different Bits Sum for [0, 3]?
   - A) 2
   - B) 4
   - C) 6
   - D) 8

<details>
<summary>Show Answer Key</summary>

1. **C**: the 5s and the 2s cancel, and 3 is left.
2. **A**: `x ^ x ^ x = x`: an odd number of copies of a value leaves one copy in the XOR.
3. **A**: 12 = 1100 and 10 = 1010, so `12 ^ 10` = 0110 = 6 and `12 & 10` = 1000 = 8, shifted left once, 16.
4. **A**: the XOR of the list is 2 ^ 4 ^ 6 = 0 (2 ^ 4 = 6, and 6 ^ 6 = 0), so the answer is yes.
5. **A**: sorted 2, 5, 7, 13: neighbours 2 ^ 5 = 7, 5 ^ 7 = 2, 7 ^ 13 = 10. The smallest is 2.
6. **B**: 0 = 00 and 3 = 11 differ in 2 bits; both orders: 4.

</details>

For more practice, take the full quiz set [Bits across a list: XOR, carries and pairs](/practice/quiz/bits-across-a-list-xor-carries-and-pairs/) (16 questions).

## Glossary

- **XOR (`^`):** 1 where exactly one of the two bits is 1; adds bits modulo 2, with no carry.
- **Invariant:** a quantity that a move cannot change, such as the XOR of a list under "replace two items by their XOR".
- **Half adder:** a circuit that adds two bits: the sum is their XOR and the carry is their AND.
- **Carry:** the 1 that moves to the next place when a column adds to 2 or more.
- **Hamming distance:** the number of positions in which two equal-length strings differ; for numbers, the popcount of their XOR.
- **Ordered pair:** a pair (i, j) in which the order matters, so (i, j) and (j, i) are different.
- **Bell number:** the number of ways to split n items into groups; 115,975 for n = 10.

## Practice problems for this lecture

The problem map sets 7 coding problems for this lecture's day. Four are on the site already and three are new:

| Problem | Level | |
|---|---|---|
| Single Number: the value without a partner | Beginner | [Solve it now](/practice/code/single-number/) |
| Single Number II: three copies | Intermediate | [Solve it now](/practice/code/single-number-ii/) |
| Interesting Array: reducing a list by XOR moves | Beginner | [Solve it now](/practice/code/interesting-array/) |
| Min XOR value: the smallest XOR of a pair | Intermediate | [Solve it now](/practice/code/min-xor-value/) |
| Different Bits Sum Pairwise: the bits that differ over all pairs | Intermediate | [Solve it now](/practice/code/different-bits-sum-pairwise/) |
| Number of 1 Bits: the population count | Beginner | [Solve it now](/practice/code/number-of-1-bits/) |
| Add Binary Strings: adding two binary numbers | Beginner | [Solve it now](/practice/code/add-binary-strings/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Bits across a list: XOR, carries and pairs](/practice/quiz/bits-across-a-list-xor-carries-and-pairs/) (16 questions).

## Go deeper on the site

- [Number Systems and Bit Manipulation](../../02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md): the operators, XOR cancelling, two's complement and adding binary numbers on paper
- [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md): the lowest 1 bit, counting bits, Single Number II and III, Smallest XOR
- [Bit Manipulation 2](../09-bit-manipulation-2/README.md) (the next lecture): the contribution of each bit over a range of numbers, and dividing with shifts
- [Maths: GCD](../05-maths-gcd/README.md): another quantity that a move does not change
- The [problem map](/practice/problem-map/#lecture-38): this lecture's place in the program

## Further reading & sources

- [Exclusive or](https://en.wikipedia.org/wiki/Exclusive_or) (Wikipedia) - XOR is commutative and associative, it works exactly like addition modulo 2, and the bitwise XOR of two integers is equivalent to addition without carry.
- [Adder (electronics)](https://en.wikipedia.org/wiki/Adder_(electronics)) (Wikipedia) - a half adder has an XOR gate for the sum and an AND gate for the carry; a full adder also takes a carry in from the previous stage; in a ripple-carry adder the carry passes from stage to stage, which makes it slow.
- [Hamming distance](https://en.wikipedia.org/wiki/Hamming_distance) (Wikipedia) - the number of positions at which two strings of equal length differ; for binary strings it is the number of ones in a XOR b.

## Next
