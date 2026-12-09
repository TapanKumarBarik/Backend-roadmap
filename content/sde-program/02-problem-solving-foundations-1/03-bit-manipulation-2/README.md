# Bit Manipulation 2

<!-- hero: bits -->
**Track 02: Problem Solving Foundations 1 · Lecture 6 of 182 · Day 7** · Prerequisites: [Number Systems and Bit Manipulation](../02-number-systems-and-bit-manipulation/README.md) (lecture 5): binary, the six bitwise operators, masks, two's complement and XOR

> [!sixty]
> 1. **`n & (n - 1)` removes the lowest 1 bit.** Repeat it until 0 to count the 1 bits in one step per 1 bit, or test it against 0 to spot a power of two.
> 2. **`n & -n` isolates the lowest 1 bit.** Subtract it, or keep only it, and the rest of the number is untouched.
> 3. **Counting in binary lists every subset.** Run a mask from 0 to 2ⁿ − 1 and let bit *i* mean "item *i* is in".
> 4. **A higher bit outweighs all the lower ones together.** So the smallest XOR is built greedily from the highest bit down.
> 5. **Look at one bit position at a time.** Count each position mod 3 to find the value whose others appear three times; split by one differing bit to find two singles.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/03-bit-manipulation-2.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

The last lecture gave you the tools: the operators, masks, and XOR cancelling pairs. This one puts them to work on the problems interviewers actually ask, and on the tricks that make them short.

After this lecture you will be able to:

- clear the lowest 1 bit of a number with `n & (n - 1)`, and isolate it with `n & -n`
- count 1 bits in one step per 1 bit (Kernighan's method), and test a power of two in one line
- count the 1 bits of every number from 0 to n by reusing earlier answers
- list every subset of a small set by counting in binary
- reverse the bits of a 32-bit number
- find the single value when the others appear three times, or the **two** single values when the others appear twice
- build the X that makes `a ^ X` as small as possible, with a greedy choice from the highest bit down

> [!key] Most bit tricks are one of three ideas: `n & (n - 1)` removes the lowest 1 bit, a higher bit outweighs all the lower bits together, and looking at one bit position at a time turns a hard question about numbers into 32 easy questions about 0s and 1s.

## A story: the disk that died at 3 a.m.

A storage server keeps its data on four disks. At 3 a.m. one of them dies. In the morning the on-call engineer, Ananya, swaps in a new disk, and the server fills it with exactly the data the dead one held. Nothing was lost, and there was no backup to restore from.

The trick is XOR. The server is set up as **RAID 5**: for every row of blocks across the data disks, it also stores a **parity** block, the XOR of the data blocks. Lose any one block, and XOR the survivors: every surviving block appears twice (once on its own disk, once inside the parity) and cancels, so what is left is the lost block. It is the same cancelling as the last lecture's Single Number, run on whole disks.

````carousel

```python
# RAID-style parity: XOR the blocks; a lost block is the XOR of the rest.
disks = [0b1011, 0b0110, 0b1100]
parity = disks[0] ^ disks[1] ^ disks[2]
print(f"parity    {parity:04b}")

lost = 1                              # disk 1 dies
rebuilt = parity
for i, block in enumerate(disks):
    if i != lost:
        rebuilt ^= block              # everything cancels but the lost one
print(f"rebuilt   {rebuilt:04b}   the lost block: {rebuilt == disks[lost]}")
```

```text
parity    0001
rebuilt   0110   the lost block: True
```

<!-- slide -->

```javascript
// RAID-style parity: XOR the blocks; a lost block is the XOR of the rest.
const disks = [0b1011, 0b0110, 0b1100];
const parity = disks[0] ^ disks[1] ^ disks[2];
const b4 = (v) => v.toString(2).padStart(4, "0");
console.log(`parity    ${b4(parity)}`);

const lost = 1;                       // disk 1 dies
let rebuilt = parity;
disks.forEach((block, i) => {
  if (i !== lost) rebuilt ^= block;   // everything cancels but the lost one
});
const same = rebuilt === disks[lost];
console.log(`rebuilt   ${b4(rebuilt)}   the lost block: ${same}`);
```

```text
parity    0001
rebuilt   0110   the lost block: true
```

````

RAID 5 survives one dead disk, because XOR can recover one unknown. To survive two, RAID 6 adds a second parity computed with more maths than XOR. This lecture has the same shape: one unknown value is the last lecture's XOR trick, and **two** unknowns (Single Number III, below) need one more idea.

## The lowest 1 bit: two tricks

Subtract 1 from a number and look at what changes. The lowest 1 bit becomes 0, every 0 below it becomes 1, and nothing above it moves. (It is the binary version of 1000 - 1 = 999.) So `n & (n - 1)` keeps everything above the lowest 1 and wipes out the rest: **the lowest 1 bit is cleared**.

```mermaid
flowchart LR
  A["n<br>1011 0100"] --> B["n - 1<br>1011 0011<br>the lowest 1 and the 0s<br>below it flip"]
  B --> C["n & (n - 1)<br>1011 0000<br>the lowest 1 is gone"]
```

The second trick uses two's complement. `-n` is "flip every bit, add 1". Flipping turns the lowest 1 into 0 and the 0s below it into 1s; adding 1 carries through those 1s and lands exactly on the lowest 1's position. Above it, `-n` is the flipped `n`. So `n & -n` keeps **only the lowest 1 bit**.

<!-- play: lowest-bit -->

````carousel

```python
# Two tricks on the lowest 1 bit of n.


def show(label, v):
    print(f"{label:<13}{v & 0xFF:08b}")   # the last 8 bits


n = 0b10110100                 # 180
show("n", n)
show("n - 1", n - 1)           # lowest 1 -> 0, the 0s below it -> 1
show("n & (n - 1)", n & (n - 1))   # the lowest 1 bit, cleared
show("-n", -n)                 # flip every bit, add 1
show("n & -n", n & -n)         # the lowest 1 bit, alone
```

```text
n            10110100
n - 1        10110011
n & (n - 1)  10110000
-n           01001100
n & -n       00000100
```

<!-- slide -->

```javascript
// Two tricks on the lowest 1 bit of n.

function show(label, v) {
  console.log(label.padEnd(13) + (v & 0xff).toString(2).padStart(8, "0"));
}

const n = 0b10110100;          // 180
show("n", n);
show("n - 1", n - 1);          // lowest 1 -> 0, the 0s below it -> 1
show("n & (n - 1)", n & (n - 1));  // the lowest 1 bit, cleared
show("-n", -n);                // flip every bit, add 1
show("n & -n", n & -n);        // the lowest 1 bit, alone
```

```text
n            10110100
n - 1        10110011
n & (n - 1)  10110000
-n           01001100
n & -n       00000100
```

````

| Expression | What it does | 180 = `10110100` |
|---|---|---|
| `n & (n - 1)` | clears the lowest 1 bit | `10110000` (176) |
| `n & -n` | keeps only the lowest 1 bit | `00000100` (4) |
| `(n & (n - 1)) == 0` | true when n has at most one 1 bit | false |

## Counting bits faster, and powers of two

The last lecture counted 1 bits by shifting: one step for every bit, 1s and 0s alike. With `n &= n - 1`, each step removes one 1 bit, so the loop runs once per **1 bit**. For a 32-bit number with three 1s, that is 3 steps instead of up to 32. This is usually called **Kernighan's method**, after the C book that made it famous, although Peter Wegner published it in 1960.

A **power of two** (1, 2, 4, 8, ...) is a number with exactly one 1 bit. Clearing that bit leaves 0, so the test is one line: `n > 0` and `(n & (n - 1)) == 0`. The `n > 0` matters: 0 has no 1 bits at all, and would pass the second half on its own.

<!-- play: bit-counter -->

````carousel

```python
# Kernighan's count: n & (n - 1) clears one 1 bit per step.


def count_ones(n):
    steps = 0
    while n:
        n &= n - 1                       # clear the lowest 1 bit
        steps += 1
    return steps                         # one step per 1 bit, not per bit


def is_power_of_two(n):
    return n > 0 and (n & (n - 1)) == 0  # exactly one 1 bit


print(f"{'n':>10} {'ones':>4} {'bits':>4}  power of two")
for n in (0, 1, 6, 64, 96, 2**31, 2**32 - 1):
    ones, bits = count_ones(n), n.bit_length()
    print(f"{n:>10} {ones:>4} {bits:>4}  {is_power_of_two(n)}")
```

```text
         n ones bits  power of two
         0    0    0  False
         1    1    1  True
         6    2    3  False
        64    1    7  True
        96    2    7  False
2147483648    1   32  True
4294967295   32   32  False
```

<!-- slide -->

```javascript
// Kernighan's count: n & (n - 1) clears one 1 bit per step.

function countOnes(n) {
  let steps = 0;
  while (n !== 0) {
    n &= n - 1;                          // clear the lowest 1 bit
    steps += 1;
  }
  return steps;                          // one step per 1 bit, not per bit
}

// exactly one 1 bit
const isPowerOfTwo = (n) => n > 0 && (n & (n - 1)) === 0;

const pad = (v, width) => String(v).padStart(width);
console.log(`${pad("n", 10)} ones bits  power of two`);
for (const n of [0, 1, 6, 64, 96, 2 ** 31, 2 ** 32 - 1]) {
  const bits = n === 0 ? 0 : n.toString(2).length;
  const ones = countOnes(n);
  const power = isPowerOfTwo(n);
  console.log(`${pad(n, 10)} ${pad(ones, 4)} ${pad(bits, 4)}  ${power}`);
}
```

```text
         n ones bits  power of two
         0    0    0  false
         1    1    1  true
         6    2    3  false
        64    1    7  true
        96    2    7  false
2147483648    1   32  true
4294967295   32   32  false
```

````

The `ones` column is how many times Kernighan's loop ran; `bits` is how many times the shift loop from the last lecture would run. For 2³¹ that is 1 against 32.

> [!pitfall] In JavaScript, `n & (n - 1) === 0` is read as `n & ((n - 1) === 0)`, which is nonsense. Bracket every bitwise test: `(n & (n - 1)) === 0`. Python happens to read the unbracketed form the way you mean it; bracket it anyway.

## Counting the bits of every number from 0 to n

Suppose you need the 1-bit count of every number from 0 to n, not just one. Counting each one separately repeats work. Notice that `i >> 1` is i with its last bit removed, and it is **smaller than i**, so its count is already known. Add back the last bit and you are done:

**ones[i] = ones[i >> 1] + (i & 1)**

This is the first taste of an idea that gets its own tracks later (dynamic programming): build each answer from smaller answers you have already stored. There is a second recurrence with the same effect, using this lecture's trick: `ones[i] = ones[i & (i - 1)] + 1`, because clearing the lowest 1 bit gives a smaller number with exactly one 1 fewer.

````carousel

```python
# The 1 bits of every number from 0 to n, from answers you already have.


def count_bits(n):
    ones = [0] * (n + 1)
    for i in range(1, n + 1):
        # i without its last bit, plus that last bit
        ones[i] = ones[i >> 1] + (i & 1)
    return ones


print(*count_bits(16))
print(count_bits(1000) == [bin(i).count("1") for i in range(1001)])
```

```text
0 1 1 2 1 2 2 3 1 2 2 3 2 3 3 4 1
True
```

<!-- slide -->

```javascript
// The 1 bits of every number from 0 to n, from answers you already have.

function countBits(n) {
  const ones = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    // i without its last bit, plus that last bit
    ones[i] = ones[i >> 1] + (i & 1);
  }
  return ones;
}

console.log(countBits(16).join(" "));
const slow = (i) => [...i.toString(2)].filter((c) => c === "1").length;
console.log(countBits(1000).every((v, i) => v === slow(i)));
```

```text
0 1 1 2 1 2 2 3 1 2 2 3 2 3 3 4 1
true
```

````

One pass, one step per number: O(n) for all of them together. Solve it on the site: [Counting Bits](/practice/code/counting-bits/).

## Bit masks as subsets

A set of n items has 2ⁿ subsets. Here is a neat way to list them all without recursion: number the items 0 to n - 1, and let each number from 0 to 2ⁿ - 1 be a **mask**, where bit i says whether item i is in. Counting from 0 to 2ⁿ - 1 visits every mask, so every subset, exactly once.

<!-- play: subset-masks -->

````carousel

```python
# Every subset of n items: count from 0 to 2**n - 1. Bit i: is item i in?
items = ["ham", "olives", "peppers"]
n = len(items)
for mask in range(1 << n):
    chosen = [items[i] for i in range(n) if (mask >> i) & 1]
    print(f"{mask:0{n}b}  {', '.join(chosen) or '(none)'}")
```

```text
000  (none)
001  ham
010  olives
011  ham, olives
100  peppers
101  ham, peppers
110  olives, peppers
111  ham, olives, peppers
```

<!-- slide -->

```javascript
// Every subset of n items: count from 0 to 2**n - 1. Bit i: is item i in?
const items = ["ham", "olives", "peppers"];
const n = items.length;
for (let mask = 0; mask < (1 << n); mask++) {
  const chosen = items.filter((_, i) => (mask >> i) & 1);
  const bits = mask.toString(2).padStart(n, "0");
  console.log(`${bits}  ${chosen.join(", ") || "(none)"}`);
}
```

```text
000  (none)
001  ham
010  olives
011  ham, olives
100  peppers
101  ham, peppers
110  olives, peppers
111  ham, olives, peppers
```

````

Recall the budget table from [lecture 4](../01-introduction-to-problem-solving/README.md): about 2ⁿ work fits in a second when n is about 20. That is exactly the size of problem where "try every subset with a mask" is the intended answer: 2²⁰ is about a million masks. Past n = 30 the count is in the billions, and in JavaScript `1 << n` stops working at n = 31 anyway. The [Subsets](/practice/code/subsets/) problem lists them with recursion (backtracking); try it with masks too.

Masks are also sets you can combine in one instruction each: `a | b` is the union, `a & b` the intersection, `a & ~b` the difference, and the size of a set is its popcount.

## Reversing the bits of a number

To reverse 32 bits, take them off the right end of n one at a time and push each onto the right end of a result, the way you would reverse a stack of plates: the first bit taken off ends up at the far end. Exactly 32 rounds, even when n runs out of 1s early, because leading zeros become trailing zeros that still count.

````carousel

```python
# Reverse 32 bits: take bits off the right of n, push them onto result.


def reverse_bits(n):
    result = 0
    for _ in range(32):
        result = (result << 1) | (n & 1)   # make room, add n's last bit
        n >>= 1
    return result


for n in (1, 6, 0b1011):
    r = reverse_bits(n)
    print(f"{n:>10} {n:032b}")
    print(f"{r:>10} {r:032b}")
```

```text
         1 00000000000000000000000000000001
2147483648 10000000000000000000000000000000
         6 00000000000000000000000000000110
1610612736 01100000000000000000000000000000
        11 00000000000000000000000000001011
3489660928 11010000000000000000000000000000
```

<!-- slide -->

```javascript
// Reverse 32 bits: take bits off the right of n, push them onto result.

function reverseBits(n) {
  let result = 0;
  for (let k = 0; k < 32; k++) {
    result = (result << 1) | (n & 1);   // make room, add n's last bit
    n >>>= 1;
  }
  return result >>> 0;                  // read the 32 bits as unsigned
}

const bits32 = (v) => v.toString(2).padStart(32, "0");
const row = (v) => `${String(v).padStart(10)} ${bits32(v)}`;
for (const n of [1, 6, 0b1011]) {
  console.log(row(n));
  console.log(row(reverseBits(n)));
}
```

```text
         1 00000000000000000000000000000001
2147483648 10000000000000000000000000000000
         6 00000000000000000000000000000110
1610612736 01100000000000000000000000000000
        11 00000000000000000000000000001011
3489660928 11010000000000000000000000000000
```

````

In JavaScript the result can have bit 31 set, which a signed 32-bit number reads as negative, so the function ends with `>>> 0` to read the bits as unsigned. Solve it: [Reverse Bits](/practice/code/reverse-bits/).

## Single Number II: everything else appears three times

XOR cancels pairs, but not triples: `a ^ a ^ a` is `a`. So when every value appears **three** times except one, XOR alone does not work. Go back to one bit position at a time.

At any position, count how many of the numbers have a 1 there. Each value that appears three times adds 0 or 3 to that count. So the count **mod 3** is the single value's bit at that position. Do it for all 32 positions and you have rebuilt the single value, bit by bit.

````carousel

```python
# Every value appears three times but one. Count each bit mod 3.


def single_number_ii(nums):
    result = 0
    for bit in range(32):
        count = sum((x >> bit) & 1 for x in nums)
        if count % 3:                    # the single value has this bit
            result |= 1 << bit
    if result >= 2**31:                  # bit 31 is the sign bit: negative
        result -= 2**32
    return result


print(single_number_ii([5, 3, 5, 5]))
print(single_number_ii([-2, 7, 7, -2, 7, -2, -9]))
```

```text
3
-9
```

<!-- slide -->

```javascript
// Every value appears three times but one. Count each bit mod 3.

function singleNumberII(nums) {
  let result = 0;
  for (let bit = 0; bit < 32; bit++) {
    let count = 0;
    for (const x of nums) count += (x >> bit) & 1;
    if (count % 3) result |= 1 << bit;   // the single value has this bit
  }
  return result;   // | already gives a 32-bit signed number: no fix needed
}

console.log(singleNumberII([5, 3, 5, 5]));
console.log(singleNumberII([-2, 7, 7, -2, 7, -2, -9]));
```

```text
3
-9
```

````

The two languages differ in one place. JavaScript's `|` works on 32-bit signed numbers, so when bit 31 is set the result is already negative. Python's integers have no width: the same bits read as a large positive number, so the code converts: anything from 2³¹ up is really that number minus 2³². The loop is 32 × n steps, which is O(n) with no extra memory. (There is a cleverer version that tracks "seen once" and "seen twice" in two variables of bits; the counting version is the one to understand first.) Solve it: [Single Number II](/practice/code/single-number-ii/).

## Single Number III: two values without a partner

Now every value appears twice except **two**, a and b. XOR everything and the pairs cancel, but you are left with `a ^ b`, one number mixing two unknowns. The way out:

1. `a ^ b` is not 0, because a and b are different. So it has a 1 bit somewhere, and at that position a and b **differ**: one has a 1, the other a 0.
2. Pick that bit (the lowest one is easiest: `both & -both`).
3. Split all the numbers into two groups by that bit. a and b land in different groups, and each pair lands together in one group, because both copies of a value have the same bits.
4. XOR each group. Each group is a Single Number problem with one answer.

```mermaid
flowchart LR
  A["1, 2, 1, 3, 2, 5<br>XOR all: 3 ^ 5 = 110"] --> B["lowest 1 bit<br>of 110 is 010"]
  B --> C["bit set:<br>2, 3, 2<br>XOR = 3"]
  B --> D["bit clear:<br>1, 1, 5<br>XOR = 5"]
```

You only need to XOR one group: the other single value is `both ^ a`.

````carousel

```python
# Two values appear once, the rest twice. XOR, then split by one bit.


def single_number_iii(nums):
    both = 0
    for x in nums:
        both ^= x                  # the pairs cancel: both is a ^ b
    low = both & -both             # one bit where a and b differ
    a = 0
    for x in nums:
        if x & low:                # only the values with that bit set
            a ^= x
    return sorted([a, both ^ a])


print(*single_number_iii([1, 2, 1, 3, 2, 5]))
print(*single_number_iii([4, -1, 4, 7]))
```

```text
3 5
-1 7
```

<!-- slide -->

```javascript
// Two values appear once, the rest twice. XOR, then split by one bit.

function singleNumberIII(nums) {
  let both = 0;
  for (const x of nums) both ^= x;   // the pairs cancel: both is a ^ b
  const low = both & -both;          // one bit where a and b differ
  let a = 0;
  for (const x of nums) {
    if (x & low) a ^= x;             // only the values with that bit set
  }
  return [a, both ^ a].sort((p, q) => p - q);
}

console.log(...singleNumberIII([1, 2, 1, 3, 2, 5]));
console.log(...singleNumberIII([4, -1, 4, 7]));
```

```text
3 5
-1 7
```

````

Two passes, two variables, no dictionary. It works for negative values too, because `both & -both` finds the lowest 1 bit whatever the sign. Solve it: [Single Number III](/practice/code/single-number-iii/).

## Smallest XOR: a greedy choice from the top

*Given a and b, find the number X with exactly b bits set that makes `a ^ X` as small as possible.*

The key fact: **a bit is worth more than all the bits below it put together**, because 2ᵏ is bigger than 2ᵏ⁻¹ + ... + 2 + 1 = 2ᵏ - 1. So the smallest `a ^ X` comes from getting the **highest** bits right first, whatever that costs lower down.

- Every 1 in a that X also has becomes 0 in `a ^ X`. So spend X's 1s on a's 1s, from the highest down.
- If X still has 1s left after covering all of a's 1s, they must create new 1s in `a ^ X`. Put them where they cost least: in the **lowest** positions that are still 0 in X.

````carousel

```python
# Smallest XOR: the X with exactly b 1 bits that makes a ^ X smallest.


def smallest_xor(a, b):
    x = 0
    for bit in range(31, -1, -1):        # cancel a's highest 1s first
        if b and (a >> bit) & 1:
            x |= 1 << bit
            b -= 1
    for bit in range(32):                # 1s left: the lowest free bits
        if b and ((x >> bit) & 1) == 0:
            x |= 1 << bit
            b -= 1
    return x


def show(v):
    return f"{v:>2} ({v:04b})"


for a, b in ((15, 2), (13, 1), (4, 3), (0, 3)):
    x = smallest_xor(a, b)
    print(f"a = {show(a)}  b = {b}  X = {show(x)}  a^X = {a ^ x}")
```

```text
a = 15 (1111)  b = 2  X = 12 (1100)  a^X = 3
a = 13 (1101)  b = 1  X =  8 (1000)  a^X = 5
a =  4 (0100)  b = 3  X =  7 (0111)  a^X = 3
a =  0 (0000)  b = 3  X =  7 (0111)  a^X = 7
```

<!-- slide -->

```javascript
// Smallest XOR: the X with exactly b 1 bits that makes a ^ X smallest.

function smallestXor(a, b) {
  let x = 0;
  for (let bit = 31; bit >= 0; bit--) {   // cancel a's highest 1s first
    if (b && (a >> bit) & 1) { x |= 1 << bit; b -= 1; }
  }
  for (let bit = 0; bit < 32; bit++) {    // 1s left: the lowest free bits
    if (b && ((x >> bit) & 1) === 0) { x |= 1 << bit; b -= 1; }
  }
  return x;
}

const bits4 = (v) => v.toString(2).padStart(4, "0");
const show = (v) => `${String(v).padStart(2)} (${bits4(v)})`;
for (const [a, b] of [[15, 2], [13, 1], [4, 3], [0, 3]]) {
  const x = smallestXor(a, b);
  console.log(`a = ${show(a)}  b = ${b}  X = ${show(x)}  a^X = ${a ^ x}`);
}
```

```text
a = 15 (1111)  b = 2  X = 12 (1100)  a^X = 3
a = 13 (1101)  b = 1  X =  8 (1000)  a^X = 5
a =  4 (0100)  b = 3  X =  7 (0111)  a^X = 3
a =  0 (0000)  b = 3  X =  7 (0111)  a^X = 7
```

````

For a = 15 and b = 2, X takes a's two highest 1s, 1100, leaving `a ^ X` = 0011 = 3. For a = 4 and b = 3, X covers a's only 1 (0100) and puts the two left-over 1s at the bottom, 0111. Making the locally best choice at each step and never going back is called a **greedy** algorithm; here it is provably right because of the key fact above. Solve it: [Smallest XOR](/practice/code/smallest-xor/).

## Tricks and traps

| Trap | What goes wrong | The fix |
|---|---|---|
| `n & (n - 1) == 0` used as "power of two" | 0 passes, because it has no 1 bits at all | `n > 0 and (n & (n - 1)) == 0` |
| `n & (n - 1) === 0` in JavaScript | `===` binds tighter than `&` | Bracket it: `(n & (n - 1)) === 0` |
| XOR expected to cancel triples | `a ^ a ^ a` is `a`, not 0 | Count each bit position mod 3 |
| Single Number II in Python with a negative answer | The rebuilt 32 bits read as a big positive number | Subtract 2³² when the result is at least 2³¹ |
| Reversing bits and stopping when n reaches 0 | Leading zeros are lost, so the answer is shifted | Always do exactly 32 rounds |
| A reversed or rebuilt value in JavaScript with bit 31 set | It reads as negative | `>>> 0` reads the 32 bits as unsigned |
| Masks for subsets of more than about 30 items | 2ⁿ is too many, and `1 << 31` is negative in JavaScript | Masks are for small n (about 20); otherwise rethink |
| Smallest XOR filling the extra 1s from the top | `a ^ X` gets a high 1 it did not need | Cover a's highest 1s first, then fill from the lowest bit up |

## Cheat sheet

| When you see | Think |
|---|---|
| "Remove the lowest set bit" | `n & (n - 1)` |
| "The lowest set bit" | `n & -n` |
| "Is n a power of two?" | `n > 0 and (n & (n - 1)) == 0` |
| "Count the 1 bits" in as few steps as possible | Kernighan: `n &= n - 1` until 0 |
| "1 bits of every number up to n" | `ones[i] = ones[i >> 1] + (i & 1)` |
| "Every subset", n up to about 20 | Masks from 0 to 2ⁿ - 1; bit i = item i |
| "Reverse the bits" | 32 rounds: `result = (result << 1) \| (n & 1)`, then shift n |
| "Every value three times except one" | Count each bit position mod 3 |
| "Two values without a partner" | XOR all, split by one differing bit, XOR one group |
| "Minimise or maximise a XOR" | Greedy from the highest bit: it outweighs all lower bits |
| A rebuilt 32-bit value that looks wrong | Signed or unsigned? Python: subtract 2³²; JavaScript: `>>> 0` |

## Real-world examples

- **RAID parity.** The story is real: RAID 5 stores the XOR of each row of blocks, and rebuilds a dead disk by XORing the survivors.
- **Bitmaps for big counts.** Redis has `SETBIT` and `BITCOUNT`: give each user ID one bit, set it when the user visits, and a popcount gives today's active users. A hundred million users fit in 12.5 MB.
- **Compressed bitmaps.** Search engines and analytics databases (Apache Lucene, Apache Druid and others) keep "which documents match this word" as compressed bitmaps such as [Roaring](https://roaringbitmap.org/), and answer queries with AND and OR on whole words of bits at once.
- **Chess engines.** A chessboard has 64 squares, so one 64-bit number can say where all the white knights are. Engines compute moves with shifts and masks on these **bitboards**.
- **Fenwick trees.** A data structure for running totals, later in the program, walks from index i to the next one with `i + (i & -i)`: this lecture's lowest-bit trick.
- **CPU affinity masks.** On Linux, `taskset 0x3 some-program` runs it only on CPUs 0 and 1: the mask `0b11` is a set of CPUs.

## Practice

### 1. By hand

n = 52. Write `n & (n - 1)` and `n & -n` in binary and decimal. Is 52 a power of two?

<details>
<summary>Answer</summary>

52 = `110100`. n - 1 = 51 = `110011`, so `n & (n - 1)` = `110000` = **48** (the lowest 1, worth 4, is gone). `n & -n` = `000100` = **4**, the lowest 1 alone. 52 has three 1 bits, so it is not a power of two, and indeed `n & (n - 1)` is not 0.

</details>

### 2. Count the steps

How many times does Kernighan's loop run for 255, and for 256? And the shift loop from the last lecture?

<details>
<summary>Answer</summary>

255 = `11111111`: Kernighan runs 8 times, the shift loop 8 times. 256 = `100000000`: Kernighan runs **once**, the shift loop 9 times. Kernighan's loop depends on the number of 1s; the shift loop on the position of the highest 1.

</details>

### 3. Masks by hand

The items are [a, b, c], with a as item 0. Which subsets are masks 5 and 6? Which mask is {a, b}?

<details>
<summary>Answer</summary>

5 = `101`: bits 0 and 2, so **{a, c}**. 6 = `110`: bits 1 and 2, so **{b, c}**. {a, b} is bits 0 and 1: `011` = **3**.

</details>

### 4. Single Number II by hand

[6, 1, 6, 6]. Count each bit position and find the single value.

<details>
<summary>Answer</summary>

6 = `110`, 1 = `001`. Bit 0: only 1 has it, count 1, mod 3 = 1. Bit 1: the three 6s, count 3, mod 3 = 0. Bit 2: the three 6s, count 3, mod 3 = 0. The single value is `001` = **1**.

</details>

### 5. Find the bug

A power-of-two check is written `return (n & (n - 1)) == 0`. Which input does it get wrong, and why? Fix it.

<details>
<summary>Answer</summary>

**0**: `0 & -1` is 0, so it says 0 is a power of two. A power of two has exactly one 1 bit; this test only checks "at most one". Add `n > 0`: `return n > 0 and (n & (n - 1)) == 0` (`n > 0 && (n & (n - 1)) === 0` in JavaScript). That also rejects negative numbers.

</details>

### 6. Smallest XOR by hand

a = 10, b = 3. Find X and `a ^ X`.

<details>
<summary>Answer</summary>

a = `1010` has two 1s, at bits 3 and 1. X takes both: `1010`, with one 1 left to place. The lowest bit still 0 in X is bit 0: X = `1011` = **11**, and `a ^ X` = `0001` = **1**. Putting the extra 1 at bit 2 instead would give `a ^ X` = 4.

</details>

> [!check]
> - I can clear the lowest 1 bit with `n & (n - 1)` and isolate it with `n & -n`, and explain why both work
> - I can count 1 bits with Kernighan's loop and test a power of two, remembering 0
> - I can list every subset of a small set with masks
> - I can reverse 32 bits and say why the loop always runs 32 times
> - I can solve Single Number II by counting bits mod 3, and Single Number III by splitting on a differing bit
> - I can explain why a greedy choice from the highest bit is right for XOR problems

## Project: a tiny bitset

Write a class (or a set of functions) that stores a set of whole numbers from 0 to 63 in a single integer:

1. `add(x)`, `remove(x)` and `contains(x)`, each one line with a mask.
2. `size()`, using Kernighan's loop.
3. `union(other)`, `intersection(other)` and `difference(other)`, each one operator.
4. `members()`, which lists the numbers in the set from smallest to largest by repeatedly taking the lowest 1 bit with `n & -n` and clearing it with `n & (n - 1)` (the position of a single 1 bit is its `bit_length() - 1` in Python, or `31 - Math.clz32(bit)` in JavaScript).

Then use it: 50 feature flags for 1,000 users, one bitset per user. Which features do users 3 and 7 both have? How many users have feature 12? Finally, compare the memory of 1,000 bitsets with 1,000 ordinary sets.

In JavaScript, a bitset of 64 members needs `BigInt` (or two 32-bit numbers), because the bitwise operators stop at 32 bits. That is a good reason to try both.

## Interview questions

> [!interview] "Count the set bits of an integer. Can you do better than one step per bit?"
> Shift and test the last bit: one step per bit. Better: `n &= n - 1` clears the lowest 1 bit, so count the steps until n is 0, one step per **1 bit**. Many languages also have a built-in popcount, which can compile to a single CPU instruction. Mention the 32-bit width and the unsigned shift for languages with fixed-width integers.

> [!interview] "Every number appears twice except two. Find both in O(n) time and O(1) space."
> XOR everything to get `a ^ b`, which is not 0. Take its lowest 1 bit with `x & -x`; a and b differ there. Split the numbers by that bit: each half holds one of the two plus whole pairs. XOR one half to get a, and b is `(a ^ b) ^ a`.

> [!interview] "Generate every subset of a set without recursion."
> Count a mask from 0 to 2ⁿ - 1; bit i of the mask says whether item i is in. That is 2ⁿ subsets, and building each costs n, so O(n · 2ⁿ) in total, the same as backtracking. It is the natural choice for n up to about 20, and masks are also handy as keys when you store answers per subset.

> [!interview] "Why does `n & (n - 1)` clear the lowest set bit?"
> Subtracting 1 borrows from the lowest 1 bit: that bit becomes 0 and every 0 below it becomes 1, while the bits above are unchanged. ANDing with n keeps the unchanged high bits and clears the low ones, since n has 0s where n - 1 has 1s and vice versa. Corollary: `n & (n - 1) == 0` exactly when n has at most one 1 bit.

## Quiz

1. What is `12 & 11`?
   - A) 8
   - B) 4
   - C) 0
   - D) 11
2. What is `40 & -40`?
   - A) 40
   - B) 32
   - C) 8
   - D) 1
3. Which expression is true exactly when n is a power of two?
   - A) `n % 2 == 0`
   - B) `n > 0 and (n & (n - 1)) == 0`
   - C) `(n & 1) == 1`
   - D) `(n ^ n) == 0`
4. How many masks does the subset loop visit for 10 items?
   - A) 10
   - B) 100
   - C) 1,024
   - D) 3,628,800
5. In Single Number II, why does counting each bit **mod 3** work?
   - A) Because 3 is prime
   - B) Each value that appears three times adds 0 or 3 to every bit's count, so only the single value is left over
   - C) Because XOR cancels triples
   - D) Because the numbers are at most 3
6. What is the 32-bit reverse of 1?
   - A) 1
   - B) 31
   - C) 2³¹ = 2,147,483,648
   - D) 2³² - 1

<details>
<summary>Show Answer Key</summary>

1. **A**: 12 = `1100`, 11 = `1011`; the AND clears 12's lowest 1 bit and leaves `1000` = 8.
2. **C**: 40 = `101000`; its lowest 1 bit is worth 8.
3. **B**: one 1 bit, and not 0. A is "even", C is "odd", D is always true.
4. **C**: 2¹⁰ = 1,024 masks, from 0 to 1,023. D is 10!, the number of orderings.
5. **B**: XOR does not cancel triples (`a ^ a ^ a` is a), which is why this needs counting.
6. **C**: the 1 at bit 0 moves to bit 31.

</details>

For more practice, take the full quiz set [Bit tricks and XOR problems](/practice/quiz/bit-tricks-and-xor-problems/) (16 questions, each with an explanation).

## Glossary

- **Lowest set bit:** the rightmost 1 bit of a number. `n & -n` isolates it; `n & (n - 1)` clears it.
- **Kernighan's method:** counting 1 bits by clearing the lowest one until nothing is left; one step per 1 bit.
- **Power of two:** a number with exactly one 1 bit: 1, 2, 4, 8, ...
- **Mask (as a subset):** a number whose bit i says whether item i of a list is chosen.
- **Bitset (bitmap):** a set of small whole numbers stored as the 1 bits of one or more integers.
- **Parity block:** the XOR of a group of data blocks, enough to rebuild any one lost block.
- **Greedy algorithm:** one that makes the best-looking choice at each step and never goes back; correct only when a rule (here, a bit outweighs all lower bits) guarantees it.
- **Recurrence:** a rule that builds an answer from smaller answers, such as `ones[i] = ones[i >> 1] + (i & 1)`.
- **Bitboard:** a 64-bit number with one bit per chessboard square.

## Practice problems for this lecture

The problem map sets these for this lecture's day:

| Problem | Kind | Level | |
|---|---|---|---|
| Smallest XOR | Code | Beginner | [Solve it now](/practice/code/smallest-xor/) |
| Reverse Bits | Code | Intermediate | [Solve it now](/practice/code/reverse-bits/) |
| Single Number III | Code | Intermediate | [Solve it now](/practice/code/single-number-iii/) |

And more for the rest of the lecture:

| Problem | Level | |
|---|---|---|
| Power of Two: one line, and do not forget 0 | Beginner | [Solve it now](/practice/code/power-of-two/) |
| Single Number II: every other value three times | Intermediate | [Solve it now](/practice/code/single-number-ii/) |
| Counting Bits: every number from 0 to n | Intermediate | [Solve it now](/practice/code/counting-bits/) |
| Subsets: with recursion, then with masks | Intermediate | [Solve it now](/practice/code/subsets/) |

## Go deeper on the site

- [Number Systems and Bit Manipulation](../02-number-systems-and-bit-manipulation/README.md): the operators, masks and two's complement this lecture builds on
- [Time Complexity 1](../04-time-complexity-1/README.md): the next lecture, where the step counting from this track becomes Big-O
- [Bloom Filter](/practice/code/bloom-filter/): a set kept as an array of bits, with hash functions choosing which bits to set
- The [problem map](/practice/problem-map/#lecture-6): this lecture's problems in the program's order

## Further reading & sources

- [Counting bits set, Brian Kernighan's way](https://graphics.stanford.edu/~seander/bithacks.html#CountBitsSetKernighan) (Bit Twiddling Hacks) - the loop, with its history back to Peter Wegner in 1960, and faster ways to count bits.
- [Hamming weight](https://en.wikipedia.org/wiki/Hamming_weight) - popcount, its uses, and the CPU instructions that do it in one step.
- [Bit manipulation](https://cp-algorithms.com/algebra/bit-manipulation.html) and [Enumerating submasks](https://cp-algorithms.com/algebra/all-submasks.html) (cp-algorithms) - the lowest-bit tricks with proofs, and how to loop over the subsets of a subset.
- [Standard RAID levels](https://en.wikipedia.org/wiki/Standard_RAID_levels) - RAID 5's XOR parity from the story, and why RAID 6 needs more than XOR.
- [Bitmaps](https://redis.io/docs/latest/develop/data-types/bitmaps/) (Redis docs) - `SETBIT` and `BITCOUNT`, with the daily-active-users example.
- [Roaring Bitmaps](https://roaringbitmap.org/) - the compressed bitmaps behind many search engines and databases, and the papers that describe them.
- [Bitboards](https://www.chessprogramming.org/Bitboards) (Chess Programming Wiki) - a whole chess engine built on 64-bit masks.
- [Fenwick tree](https://en.wikipedia.org/wiki/Fenwick_tree) - running totals with `i & -i`, the lowest-bit trick at work.
- [int.bit_count](https://docs.python.org/3/library/stdtypes.html#int.bit_count) (Python) and [Math.clz32](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math/clz32) (MDN) - the built-in helpers for counting bits and finding the highest one.

## Next

Previous: [Number Systems and Bit Manipulation](../02-number-systems-and-bit-manipulation/README.md) · Next: [Time Complexity 1](../04-time-complexity-1/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
