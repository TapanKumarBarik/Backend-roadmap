# Number Systems and Bit Manipulation

<!-- hero: bits -->
**Track 02: Problem Solving Foundations 1 · Lecture 5 of 182 · Day 6** · Prerequisites: [Introduction to Problem Solving](../01-introduction-to-problem-solving/README.md) (lecture 4), and whole-number division with a remainder (`//` and `%` in Python, `Math.floor(a / b)` and `%` in JavaScript)

> [!sixty]
> 1. **A number is a row of switches.** Bit *i* is worth 2ⁱ, counted from 0 at the right, so `01011010` is 64 + 16 + 8 + 2 = 90.
> 2. **A base is only a way of writing.** Convert from decimal by dividing and reading the remainders backwards; octal packs 3 bits into a digit and hexadecimal packs 4.
> 3. **A mask picks out one switch.** `(x >> i) & 1` reads bit *i*; `x | (1 << i)` sets it, `x & ~(1 << i)` clears it and `x ^ (1 << i)` toggles it.
> 4. **XOR cancels.** `a ^ a` is 0 and `a ^ 0` is `a`, so XOR of everything leaves the one value that has no partner.
> 5. **A negative number is two's complement.** Flip every bit and add 1, so `~x == -x - 1`. Python's integers have no width; JavaScript's bit operators work on 32 bits.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

Every number in a computer is stored as a row of bits: ones and zeros. Most of the time you never see them. This lecture is about the times you do: file permissions, colours, network masks, flags packed into one number, and a family of interview problems that are easy once you can see the bits and impossible if you cannot.

After this lecture you will be able to:

- read and write a number in binary, octal and hexadecimal, by hand and in code
- convert between bases with repeated division, and back with "double and add"
- use the six bitwise operators (AND, OR, XOR, NOT, left shift, right shift) and say what each does to the bits
- read, set, clear and toggle a single bit with a mask
- explain how negative numbers are stored (two's complement), and why Python and JavaScript disagree about them
- use XOR to find the one value without a partner, add two binary numbers, and count the 1 bits of a number

The next lecture, [Bit Manipulation 2](../03-bit-manipulation-2/README.md), builds on all of this: faster bit counting, bit masks as subsets, and harder XOR problems.

> [!key] A number is a row of switches, each worth twice the one to its right. Bitwise operators work on all the switches at once; a mask with a single 1 picks out one switch. Most bit tricks are just those two ideas.

## A story: the deploy that could not read its own script

Kabir writes a small Python script that sets up a server. One line makes the deploy script runnable, the way the guide says: permissions **755**.

```text
os.chmod("deploy.sh", 755)
```

The next deploy fails with `Permission denied`. He runs `ls -l` and sees this, where he expected `-rwxr-xr-x`:

```text
--wxrw--wt  deploy.sh
```

The owner can no longer read the file, and a script that cannot be read cannot be run. Nothing is wrong with the number 755. It is in the wrong **base**. (The same line in Node.js, `fs.chmodSync("deploy.sh", 755)`, has the same bug.) The guide meant 755 in **octal** (base 8), where each digit is three permission bits. Kabir's code passed 755 in **decimal**, which is 1363 in octal: different bits, so different permissions. The fix is two characters, `0o755`, and the reason is this lecture.

## Place value: base 10 and base 2

You already know how base 10 works. In **493**, each digit is worth ten times the one to its right:

**493** = 4 × 100 + 9 × 10 + 3 × 1

Base 2 (**binary**) works the same way with two digits, 0 and 1, and each place is worth **twice** the one to its right. Each binary digit is a **bit**.

| Place (bit position) | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| Worth | 128 | 64 | 32 | 16 | 8 | 4 | 2 | 1 |
| 13 in binary | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 1 |

So `1101` in binary is 8 + 4 + 0 + 1 = **13**. Positions are counted from the right, starting at **0**: bit 0 is worth 1, bit *i* is worth 2ⁱ. Eight bits make a **byte**, which holds 2⁸ = 256 different values, 0 to 255.

> [!model] Think of a row of light switches, each controlling a bulb twice as bright as the one to its right. Any brightness from 0 to 255 is exactly one pattern of 8 switches. Binary is just writing down which switches are on.

## Converting by hand

**Decimal to binary: divide by 2, keep the remainders.** The remainder of n ÷ 2 is the last bit (is n odd?). Divide again for the next bit, and stop at 0. The remainders come out lowest bit first, so read them from the bottom up.

```mermaid
flowchart LR
  A["13 ÷ 2 = 6<br>remainder 1"] --> B["6 ÷ 2 = 3<br>remainder 0"]
  B --> C["3 ÷ 2 = 1<br>remainder 1"]
  C --> D["1 ÷ 2 = 0<br>remainder 1"]
  D --> E["Read upward:<br>1101"]
```

**Binary to decimal: double and add.** Start at 0. For each bit from the left, double what you have and add the bit: `1101` gives 1, then 2 + 1 = 3, then 6 + 0 = 6, then 12 + 1 = **13**. This is the same as adding up the place values, without writing them down.

<!-- play: base-converter -->

````carousel

```python
# Decimal to binary and back, by hand, checked against the built-ins.


def to_binary(n):
    """n >= 0 as a string of 0s and 1s: divide by 2 again and again."""
    if n == 0:
        return "0"
    digits = []
    while n > 0:
        digits.append(str(n % 2))    # the remainder is the lowest bit
        n //= 2
    # the remainders come out lowest bit first, so reverse them
    return "".join(reversed(digits))


def from_binary(s):
    """0s and 1s back to a number: double what you have, add the bit."""
    value = 0
    for ch in s:
        value = value * 2 + int(ch)
    return value


for n in (0, 5, 13, 255, 1024):
    b = to_binary(n)
    same = b == format(n, "b") and int(b, 2) == n   # the built-ins
    print(f"{n:>4} -> {b:>11} -> {from_binary(b):>4}   agrees: {same}")
```

```text
   0 ->           0 ->    0   agrees: True
   5 ->         101 ->    5   agrees: True
  13 ->        1101 ->   13   agrees: True
 255 ->    11111111 ->  255   agrees: True
1024 -> 10000000000 -> 1024   agrees: True
```

<!-- slide -->

```javascript
// Decimal to binary and back, by hand, checked against the built-ins.

function toBinary(n) {
  // n >= 0 as a string of 0s and 1s: divide by 2 again and again.
  if (n === 0) return "0";
  const digits = [];
  while (n > 0) {
    digits.push(String(n % 2));   // the remainder is the lowest bit
    n = Math.floor(n / 2);
  }
  // the remainders come out lowest bit first, so reverse them
  return digits.reverse().join("");
}

function fromBinary(s) {
  // 0s and 1s back to a number: double what you have, add the bit.
  let value = 0;
  for (const ch of s) value = value * 2 + Number(ch);
  return value;
}

const pad = (v, width) => String(v).padStart(width);
for (const n of [0, 5, 13, 255, 1024]) {
  const b = toBinary(n);
  const same = b === n.toString(2) && parseInt(b, 2) === n; // the built-ins
  const row = `${pad(n, 4)} -> ${pad(b, 11)} -> ${pad(fromBinary(b), 4)}`;
  console.log(`${row}   agrees: ${same}`);
}
```

```text
   0 ->           0 ->    0   agrees: true
   5 ->         101 ->    5   agrees: true
  13 ->        1101 ->   13   agrees: true
 255 ->    11111111 ->  255   agrees: true
1024 -> 10000000000 -> 1024   agrees: true
```

````

The same two loops work for **any** base: divide by 8 and keep remainders for octal, by 16 for hexadecimal. Only the digits change.

## Octal and hexadecimal: binary in short form

Long rows of bits are hard to read. Two bases group them:

- **Octal** (base 8, digits 0 to 7): one digit for every **3** bits.
- **Hexadecimal** or **hex** (base 16, digits 0 to 9 then A to F for 10 to 15): one digit for every **4** bits. Two hex digits make exactly one byte.

Because 8 and 16 are powers of 2, you convert by grouping bits from the right, with no division at all:

| 493 in binary | 111 101 101 | grouped in threes | octal **755** |
|---|---|---|---|
| **493 in binary** | 1 1110 1101 | **grouped in fours** | **hex 1ED** |

Now the story makes sense. A Unix permission is three groups of three bits (read, write, execute) for the owner, the group and everyone else, so each group is one octal digit: 7 = `111` = `rwx`, 5 = `101` = `r-x`. In code, a prefix says which base a number is written in: `0b` for binary, `0o` for octal, `0x` for hex, and none for decimal.

````carousel

```python
# One number, four bases. 493 is the file mode a deploy guide calls "755".
n = 493
print(bin(n), oct(n), hex(n))
# without the prefixes
print(format(n, "b"), format(n, "o"), format(n, "x"))
# text in a base -> number
print(int("755", 8), int("ff", 16), int("1101", 2))
# the story's bug: 755 in base 10 is 1363 in base 8
print(0o755, oct(755))
# a colour: red 255, green 136, blue 0, two hex digits each
print("#" + format(255, "02X") + format(136, "02X") + format(0, "02X"))
```

```text
0b111101101 0o755 0x1ed
111101101 755 1ed
493 255 13
493 0o1363
#FF8800
```

<!-- slide -->

```javascript
// One number, four bases. 493 is the file mode a deploy guide calls "755".
const n = 493;
const [b, o, h] = [n.toString(2), n.toString(8), n.toString(16)];
console.log("0b" + b, "0o" + o, "0x" + h);
// without the prefixes
console.log(b, o, h);
// text in a base -> number
console.log(parseInt("755", 8), parseInt("ff", 16), parseInt("1101", 2));
// the story's bug: 755 in base 10 is 1363 in base 8
console.log(0o755, (755).toString(8));
// a colour: red 255, green 136, blue 0, two hex digits each
const hex2 = (v) => v.toString(16).toUpperCase().padStart(2, "0");
console.log("#" + hex2(255) + hex2(136) + hex2(0));
```

```text
0b111101101 0o755 0x1ed
111101101 755 1ed
493 255 13
493 1363
#FF8800
```

````

> [!pitfall] `755` and `0o755` are different numbers (755 and 493). Whenever a value means bits (permissions, masks, colours, flags), write it in the base that shows the bits, with its prefix.

## The bitwise operators

A **bitwise operator** works on every bit position at once, independently. Line the two numbers up and apply the rule to each column:

| Operator | Python and JavaScript | A result bit is 1 when | Everyday meaning |
|---|---|---|---|
| AND | `a & b` | both bits are 1 | keep only the bits the mask allows |
| OR | `a \| b` | either bit is 1 | switch these bits on |
| XOR | `a ^ b` | the bits are different | flip these bits; "is it different?" |
| NOT | `~a` | the bit was 0 | flip every bit |
| Left shift | `a << k` | (moves every bit k places left) | multiply by 2ᵏ |
| Right shift | `a >> k` | (moves every bit k places right, dropping the last k) | divide by 2ᵏ, rounding down |

<!-- play: bit-toggler -->

````carousel

```python
# The six bitwise operators on 12 and 10, with the last 8 bits of each.
a, b = 12, 10


def show(label, value):
    print(f"{label:<7} {value:>4}   {value & 0xFF:08b}")


show("a", a)
show("b", b)
show("a & b", a & b)    # 1 where both are 1
show("a | b", a | b)    # 1 where either is 1
show("a ^ b", a ^ b)    # 1 where they differ
show("~a", ~a)          # every bit flipped: -(a + 1)
show("a << 2", a << 2)  # times 4
show("a >> 2", a >> 2)  # divided by 4, rounded down
```

```text
a         12   00001100
b         10   00001010
a & b      8   00001000
a | b     14   00001110
a ^ b      6   00000110
~a       -13   11110011
a << 2    48   00110000
a >> 2     3   00000011
```

<!-- slide -->

```javascript
// The six bitwise operators on 12 and 10, with the last 8 bits of each.
const a = 12, b = 10;

function show(label, value) {
  const bits = (value & 0xff).toString(2).padStart(8, "0");
  console.log(`${label.padEnd(7)} ${String(value).padStart(4)}   ${bits}`);
}

show("a", a);
show("b", b);
show("a & b", a & b);   // 1 where both are 1
show("a | b", a | b);   // 1 where either is 1
show("a ^ b", a ^ b);   // 1 where they differ
show("~a", ~a);         // every bit flipped: -(a + 1)
show("a << 2", a << 2); // times 4
show("a >> 2", a >> 2); // divided by 4, rounded down
```

```text
a         12   00001100
b         10   00001010
a & b      8   00001000
a | b     14   00001110
a ^ b      6   00000110
~a       -13   11110011
a << 2    48   00110000
a >> 2     3   00000011
```

````

Two lines need a word. `~12` is **-13**, not 3: NOT flips *every* bit, including all the 0s to the left of `1100`, and a number whose leading bits are 1 is negative (see "Negative numbers", below). And `12 >> 2` is 3 because 12 / 4 = 3; shifting right by k always divides by 2ᵏ and drops the remainder, just as dropping the last digit of 493 divides it by 10.

> [!note] Do not confuse the bitwise operators with the logical ones. `&` and `|` work on bits; `and`/`or` (`&&`/`||` in JavaScript) work on true and false. And `^` is XOR, not "to the power of": a power is `**` in both languages.

## One bit at a time: masks

To read or change one bit, build a **mask**: a number with a single 1 at the position you care about. `1 << i` is exactly that, a 1 moved i places left. Then one operator does each job:

| Job | Expression | Why it works |
|---|---|---|
| Read bit i | `(x >> i) & 1` | move bit i to the end, then keep only it |
| Set bit i (make it 1) | `x \| (1 << i)` | OR with 1 gives 1; OR with 0 changes nothing |
| Clear bit i (make it 0) | `x & ~(1 << i)` | the mask is all 1s except bit i; AND with it keeps everything but bit i |
| Toggle bit i | `x ^ (1 << i)` | XOR with 1 flips; XOR with 0 changes nothing |
| Is x odd? | `x & 1` | bit 0 is the only odd place value |

````carousel

```python
# One bit at a time: a mask with a single 1 picks out the bit.


def get_bit(x, i):
    return (x >> i) & 1          # move bit i to the end, keep only it


def set_bit(x, i):
    return x | (1 << i)          # OR with 1 makes it 1


def clear_bit(x, i):
    return x & ~(1 << i)         # AND with 0 makes it 0


def toggle_bit(x, i):
    return x ^ (1 << i)          # XOR with 1 flips it


x = 0b1010                       # 10
print(f"x             {x:04b}")
print(f"bit 1 of x    {get_bit(x, 1)}")
print(f"bit 2 of x    {get_bit(x, 2)}")
print(f"set bit 0     {set_bit(x, 0):04b}")
print(f"clear bit 3   {clear_bit(x, 3):04b}")
print(f"toggle bit 2  {toggle_bit(x, 2):04b}")
```

```text
x             1010
bit 1 of x    1
bit 2 of x    0
set bit 0     1011
clear bit 3   0010
toggle bit 2  1110
```

<!-- slide -->

```javascript
// One bit at a time: a mask with a single 1 picks out the bit.

const getBit = (x, i) => (x >> i) & 1;     // bit i to the end, keep it
const setBit = (x, i) => x | (1 << i);     // OR with 1 makes it 1
const clearBit = (x, i) => x & ~(1 << i);  // AND with 0 makes it 0
const toggleBit = (x, i) => x ^ (1 << i);  // XOR with 1 flips it

const bits4 = (v) => v.toString(2).padStart(4, "0");
const x = 0b1010; // 10
console.log(`x             ${bits4(x)}`);
console.log(`bit 1 of x    ${getBit(x, 1)}`);
console.log(`bit 2 of x    ${getBit(x, 2)}`);
console.log(`set bit 0     ${bits4(setBit(x, 0))}`);
console.log(`clear bit 3   ${bits4(clearBit(x, 3))}`);
console.log(`toggle bit 2  ${bits4(toggleBit(x, 2))}`);
```

```text
x             1010
bit 1 of x    1
bit 2 of x    0
set bit 0     1011
clear bit 3   0010
toggle bit 2  1110
```

````

This is how one number can hold many yes/no settings at once. A **flag** is one bit with a name: `READ = 1 << 2`, `WRITE = 1 << 1`, `EXECUTE = 1 << 0`, and `mode | WRITE` grants write access while `mode & WRITE` checks it. Thirty-two flags fit in one 32-bit number.

## Negative numbers: two's complement

A computer has no minus sign; it has only bits. Almost every computer stores signed whole numbers in **two's complement**: in a fixed width, the top bit counts as **negative**. With 3 bits the places are worth -4, 2 and 1:

| Bits | 000 | 001 | 010 | 011 | 100 | 101 | 110 | 111 |
|---|---|---|---|---|---|---|---|---|
| Unsigned | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
| Two's complement | 0 | 1 | 2 | 3 | -4 | -3 | -2 | -1 |

To negate a number: **flip every bit, then add 1.** That is also why `~x` is `-(x + 1)`: flipping alone gets you one short of the negative.

```mermaid
flowchart LR
  A["5<br>0101"] --> B["flip every bit<br>1010 (that is -6)"]
  B --> C["add 1<br>1011"]
  C --> D["-5 in 4 bits<br>-8 + 2 + 1"]
```

The payoff: the same adding circuit works for positive and negative numbers, so the hardware never needs a separate subtractor. 5 + (-5) is `0101 + 1011 = 10000`, and in 4 bits the carry falls off the end, leaving `0000`.

Here the two languages part ways, and interviews love it:

- **Python's integers have no fixed width.** They grow as big as they need, so a shift never overflows, and a negative number is treated as if it had infinitely many 1s on its left. `bin(-5)` shows a minus sign, not bits. To see a fixed width, mask: `x & 0xFF` gives the last 8 bits.
- **JavaScript's bitwise operators work on 32 bits.** Each operand is turned into a 32-bit signed integer first, so `1 << 31` is negative (it lands on the sign bit) and `1 << 40` wraps around to `1 << 8`. The unsigned right shift `>>>` treats the 32 bits as unsigned, and `x >>> 0` reads them as a number from 0 to 2³² - 1. Ordinary arithmetic such as `2 ** 40` is not limited to 32 bits.

````carousel

```python
# Negative numbers and size limits: Python's integers have no fixed width.
x = -5
# a minus sign, not bits; mask to see the last 8 bits
print(bin(x), x & 0xFF, format(x & 0xFF, "08b"))
# ~x is -(x + 1); >> rounds down
print(~5, -5 >> 1, -7 >> 1)
# never overflows
print(1 << 31, 1 << 40)
```

```text
-0b101 251 11111011
-6 -3 -4
2147483648 1099511627776
```

<!-- slide -->

```javascript
// Negatives and size limits: JavaScript's bitwise operators use 32 bits.
const x = -5;
// a minus sign, not bits; mask to see the last 8 bits
const low8 = x & 0xff;
console.log(x.toString(2), low8, low8.toString(2).padStart(8, "0"));
// ~x is -(x + 1); >> rounds down
console.log(~5, -5 >> 1, -7 >> 1);
// 32 bits: 1 << 31 lands on the sign bit, and 1 << 40 wraps to 1 << 8
console.log(1 << 31, 1 << 40, (1 << 31) >>> 0);
// ordinary arithmetic is not limited to 32 bits
console.log(2 ** 40);
```

```text
-101 251 11111011
-6 -3 -4
-2147483648 256 2147483648
1099511627776
```

````

## Tricks and traps

| Trap | What goes wrong | The fix |
|---|---|---|
| A permission or mask written without its prefix | `755` is not `0o755`; `ff` is not a number at all | Write bits in their base: `0o755`, `0xFF`, `0b1010` |
| `x & 1 == 0` in JavaScript (and in C and Java) | `==` binds tighter than `&`, so it is `x & (1 == 0)`, which is always 0 | Brackets: `(x & 1) === 0` |
| `>>` in a loop over a JavaScript number that might have bit 31 set | `>>` copies the sign bit in, so a "negative" number never reaches 0 and the loop never ends | Use `>>>`, which shifts in 0s |
| `1 << 31` in JavaScript | It is -2147483648, not 2147483648 | `(1 << 31) >>> 0`, or `2 ** 31` |
| `bin(-5)` in Python | It prints `-0b101`, not the two's complement bits | Mask to the width you want: `format(-5 & 0xFF, "08b")` |
| `~x` expected to give a small positive number | `~12` is -13: NOT flips the leading 0s too | Mask it: `~x & 0xF` gives the last 4 bits, 3 |
| `^` used for "to the power of" | `2 ^ 3` is 1 (XOR), not 8 | `2 ** 3` |
| `-7 >> 1` expected to be -3 | `>>` rounds down, towards minus infinity: it is -4 | Know it, or divide with `int(x / 2)` (`Math.trunc(x / 2)`) when you want to round towards 0 |

The precedence trap is the one that compiles, runs and quietly gives the wrong answer:

````carousel

```python
# Operator precedence: is 6 even?
x = 6
# Python reads this as (x & 1) == 0
print(x & 1 == 0)
# say what you mean anyway
print((x & 1) == 0)
```

```text
True
True
```

<!-- slide -->

```javascript
// Operator precedence: is 6 even?
const x = 6;
// JavaScript reads this as x & (1 == 0), which is x & false: 0
console.log(x & 1 == 0);
// the brackets fix it
console.log((x & 1) === 0);
```

```text
0
true
```

````

## XOR: the operator that cancels

XOR has three properties, and together they solve a whole family of problems:

- `a ^ a == 0`: anything XOR itself cancels.
- `a ^ 0 == a`: XOR with 0 changes nothing.
- Order does not matter: `a ^ b ^ a == b`, because XOR is commutative and associative.

So if you XOR a list in which every value appears twice except one, the pairs cancel wherever they are, and what is left is the one value without a partner. One pass, no extra memory, no sorting. This is the [Single Number](/practice/code/single-number/) problem, and the same idea finds the [missing number](/practice/code/missing-number/) in 0 to n.

<!-- play: xor-cancel -->

````carousel

```python
# XOR cancels: a ^ a == 0 and a ^ 0 == a, in any order.
print(5 ^ 5, 5 ^ 0, 3 ^ 5 ^ 3)

nums = [4, 1, 2, 1, 2]          # every value twice except one
single = 0
for x in nums:
    single ^= x                 # the pairs cancel, wherever they are
print(single)
```

```text
0 5 5
4
```

<!-- slide -->

```javascript
// XOR cancels: a ^ a == 0 and a ^ 0 == a, in any order.
console.log(5 ^ 5, 5 ^ 0, 3 ^ 5 ^ 3);

const nums = [4, 1, 2, 1, 2];   // every value twice except one
let single = 0;
for (const x of nums) single ^= x; // the pairs cancel, wherever they are
console.log(single);
```

```text
0 5 5
4
```

````

> [!tip] XOR is also a "did anything change?" detector: `a ^ b` has a 1 exactly where a and b differ. Counting the 1s of `a ^ b` gives the number of positions where two bit patterns differ, which is called the **Hamming distance**, and it is how error-correcting codes and similarity hashes compare bits.

## Adding two binary numbers

Binary addition is the long addition you learned at school, with 2 instead of 10: add each column from the right, write down the column's total **mod 2**, and carry the total **divided by 2** into the next column.

```text
carries   1   1
            1 0 1 0    10
          + 1 0 1 1    11
          ---------
          1 0 1 0 1    21
```

Columns 1 and 3 each add up to 2, so they write 0 and carry 1. The loop below does exactly that. Keep going while there are digits left **or a carry**: forgetting the last carry is the classic bug, and it turns `1 + 1` into `0`.

````carousel

```python
# Add two binary strings as on paper: right to left, with a carry.


def add_binary(a, b):
    i, j = len(a) - 1, len(b) - 1
    carry = 0
    out = []
    while i >= 0 or j >= 0 or carry:
        total = carry
        if i >= 0:
            total += int(a[i])
            i -= 1
        if j >= 0:
            total += int(b[j])
            j -= 1
        out.append(str(total % 2))   # the digit that stays
        carry = total // 2           # the digit that moves left
    return "".join(reversed(out))


for a, b in (("11", "1"), ("1010", "1011"), ("0", "0"), ("1111", "1111")):
    check = format(int(a, 2) + int(b, 2), "b")   # the built-ins
    print(f"{a:>4} + {b:>4} = {add_binary(a, b):>5}   check: {check}")
```

```text
  11 +    1 =   100   check: 100
1010 + 1011 = 10101   check: 10101
   0 +    0 =     0   check: 0
1111 + 1111 = 11110   check: 11110
```

<!-- slide -->

```javascript
// Add two binary strings as on paper: right to left, with a carry.

function addBinary(a, b) {
  let i = a.length - 1, j = b.length - 1, carry = 0;
  const out = [];
  while (i >= 0 || j >= 0 || carry) {
    let total = carry;
    if (i >= 0) total += Number(a[i--]);
    if (j >= 0) total += Number(b[j--]);
    out.push(String(total % 2));      // the digit that stays
    carry = Math.floor(total / 2);    // the digit that moves left
  }
  return out.reverse().join("");
}

const pairs = [["11", "1"], ["1010", "1011"], ["0", "0"], ["1111", "1111"]];
for (const [a, b] of pairs) {
  const check = (parseInt(a, 2) + parseInt(b, 2)).toString(2); // built-ins
  const left = `${a.padStart(4)} + ${b.padStart(4)}`;
  console.log(`${left} = ${addBinary(a, b).padStart(5)}   check: ${check}`);
}
```

```text
  11 +    1 =   100   check: 100
1010 + 1011 = 10101   check: 10101
   0 +    0 =     0   check: 0
1111 + 1111 = 11110   check: 11110
```

````

The check uses the built-in conversions, but the hand-written version is the answer an interviewer wants: the strings may be thousands of digits long, too long for a JavaScript number, and the loop never builds a number at all. It is the [Add Binary Strings](/practice/code/add-binary-strings/) problem.

## Counting the 1 bits

How many bits of n are 1? This count is called the **population count** (or popcount, or Hamming weight). Look at the last bit with `n & 1`, then shift it away with `n >>= 1`, until n is 0. The loop runs once per bit, so at most 32 times for a 32-bit number.

````carousel

```python
# Count the 1 bits: look at the last bit, then shift it away.


def count_ones(n):
    count = 0
    while n:
        count += n & 1     # is the last bit 1?
        n >>= 1            # drop it
    return count


for n in (0, 1, 11, 255, 2**31):
    print(f"{n:>10} {n:>32b} {count_ones(n):>2} {bin(n).count('1'):>2}")
```

```text
         0                                0  0  0
         1                                1  1  1
        11                             1011  3  3
       255                         11111111  8  8
2147483648 10000000000000000000000000000000  1  1
```

<!-- slide -->

```javascript
// Count the 1 bits: look at the last bit, then shift it away.

function countOnes(n) {
  let count = 0;
  while (n !== 0) {
    count += n & 1;   // is the last bit 1?
    n >>>= 1;   // drop it; >>> shifts in 0s, >> loops forever on 2**31
  }
  return count;
}

const pad = (v, width) => String(v).padStart(width);
for (const n of [0, 1, 11, 255, 2 ** 31]) {
  const ones = [...n.toString(2)].filter((c) => c === "1").length;
  const row = [pad(n, 10), pad(n.toString(2), 32), pad(countOnes(n), 2)];
  console.log(...row, pad(ones, 2));
}
```

```text
         0                                0  0  0
         1                                1  1  1
        11                             1011  3  3
       255                         11111111  8  8
2147483648 10000000000000000000000000000000  1  1
```

````

Python 3.10 and later also has `n.bit_count()`, and `bin(n).count("1")` works anywhere. JavaScript has no built-in popcount, and here `>>>` matters: with `>>`, 2³¹ is read as a negative number, the sign bit is copied in on every shift, and the loop never ends. The next lecture counts the bits faster, with a trick that jumps straight from one 1 bit to the next. Try it now: [Number of 1 Bits](/practice/code/number-of-1-bits/).

## Cheat sheet

| When you see | Think |
|---|---|
| "Binary", "base 2", a string of 0s and 1s | Bit i is worth 2ⁱ, counted from 0 at the right |
| Decimal to base b | Divide by b, keep the remainders, read them backwards |
| Base b to decimal | Start at 0; for each digit, multiply by b and add the digit |
| Octal / hex | 3 bits / 4 bits per digit; two hex digits are a byte |
| "Is bit i set?" | `(x >> i) & 1` |
| Set / clear / toggle bit i | `x \| (1 << i)` / `x & ~(1 << i)` / `x ^ (1 << i)` |
| Odd or even | `x & 1` (and bracket it in JavaScript) |
| Multiply or divide by 2ᵏ | `x << k` / `x >> k` (rounds down) |
| "Every value appears twice except one" | XOR everything together |
| Negative numbers | Two's complement: flip every bit, add 1; `~x == -x - 1` |
| JavaScript bit loops | 32 bits only; use `>>>` and `>>> 0` for unsigned |
| Python bit loops | No width; mask with `& 0xFF` or `& 0xFFFFFFFF` to fix one |

## Real-world examples

- **File permissions.** `chmod 755` is three octal digits, nine bits: `rwx` for the owner, `r-x` for the group and for everyone else. The [file permissions lesson](../../../learn/01-linux/03-file-permissions-ownership/README.md) in the Linux track covers the rest, including the special bits that turned Kabir's file into `--wxrw--wt`.
- **Colours.** `#FF8800` is three bytes in hex: red 255, green 136, blue 0. Design tools and CSS write colours this way because two hex digits are exactly one byte.
- **Network masks.** An IPv4 address is 32 bits, and a subnet mask such as `255.255.255.0` (a `/24`) is 24 ones followed by 8 zeros. `address & mask` is the network the address belongs to: `192.168.1.37 & 255.255.255.0` is `192.168.1.0`. Try it in the [subnet calculator](/tools/subnet/), and read [IP addressing and subnetting](../../../learn/04-networking-fundamentals/01-ip-addressing-and-subnetting/README.md).
- **Flags and feature switches.** Operating systems, file formats and databases pack yes/no settings into one integer, one bit each, and test them with `&`. Open a file with `O_WRONLY | O_CREAT` in C and you are ORing two flags.
- **Bloom filters.** A Bloom filter answers "have I seen this before?" with an array of bits and a few hash functions, using far less memory than a set. Build one: [Bloom Filter](/practice/code/bloom-filter/).

## Practice

### 1. By hand

Write 45 in binary, octal and hex. Then turn `101101` back into decimal with "double and add".

<details>
<summary>Answer</summary>

45 ÷ 2 gives remainders 1, 0, 1, 1, 0, 1 (from the first division to the last), so read upward: `101101`. Grouped in threes, `101 101` is octal **55**; in fours, `10 1101` is hex **2D**. Back: 1, 2 + 0 = 2, 4 + 1 = 5, 10 + 1 = 11, 22 + 0 = 22, 44 + 1 = **45**.

</details>

### 2. Predict the operators

a = 6 (`0110`) and b = 3 (`0011`). What are `a & b`, `a | b`, `a ^ b`, `a << 1` and `a >> 1`?

<details>
<summary>Answer</summary>

`a & b` = `0010` = 2. `a | b` = `0111` = 7. `a ^ b` = `0101` = 5. `a << 1` = `1100` = 12. `a >> 1` = `0011` = 3. Check: `a & b` plus `a ^ b` is `a | b` (2 + 5 = 7), because XOR keeps the bits set in exactly one and AND the bits set in both.

</details>

### 3. Permissions

What does `chmod 640` give, in `rwx` letters? And what octal number is `rwxr-x---`?

<details>
<summary>Answer</summary>

6 = `110` = `rw-`, 4 = `100` = `r--`, 0 = `---`: so `rw-r-----` (the owner reads and writes, the group reads, nobody else gets anything). `rwx` = 7, `r-x` = 5, `---` = 0: **750**.

</details>

### 4. Two's complement

In 8 bits, what are the bits of -1, -128 and -20?

<details>
<summary>Answer</summary>

-1 is `11111111` (flip `00000001` to `11111110`, add 1). -128 is `10000000`: the top bit alone, worth -128. For -20: 20 is `00010100`, flipped `11101011`, plus 1 is `11101100`. Check: -128 + 64 + 32 + 8 + 4 = -20.

</details>

### 5. Find the bug

This JavaScript checks whether a number is even: `if (n & 1 == 0) { ... }`. It never runs its block, not even for 4. Why? And why does the same line work in Python?

<details>
<summary>Answer</summary>

In JavaScript `==` binds tighter than `&`, so it reads `n & (1 == 0)`, which is `n & false`, which is `n & 0`, always 0, which is falsy. Python gives `&` a higher priority than `==`, so there it reads `(n & 1) == 0`. Write `(n & 1) === 0` and it is right in both.

</details>

### 6. The odd one out

`[7, 3, 5, 3, 7]`: every value appears twice except one. Work the XOR by hand, in that order.

<details>
<summary>Answer</summary>

7 ^ 3 = `111 ^ 011` = `100` = 4. 4 ^ 5 = `100 ^ 101` = `001` = 1. 1 ^ 3 = `001 ^ 011` = `010` = 2. 2 ^ 7 = `010 ^ 111` = `101` = **5**. The intermediate values look random; only the end result matters, because the pairs cancel.

</details>

> [!check]
> - I can convert a number between decimal, binary, octal and hex by hand
> - I can say what `&`, `|`, `^`, `~`, `<<` and `>>` do to each bit
> - I can read, set, clear and toggle bit i with a mask
> - I can explain two's complement and why `~x` is `-x - 1`
> - I know where Python and JavaScript differ: unlimited width against 32 bits, and the precedence of `&`
> - I can find the single value in a list of pairs with XOR, add binary strings, and count 1 bits

## Project: a permissions calculator

Write a small program that converts between the two ways people write Unix permissions:

1. `to_symbolic("754")` returns `"rwxr-xr--"`: for each octal digit, test its bits 2, 1 and 0 with a mask and print `r`, `w` and `x` or `-`.
2. `to_octal("rw-r-----")` returns `"640"`: for each group of three letters, set a bit for each letter that is not `-`.
3. `grant(mode, who, what)` adds a permission without touching the others, like `chmod g+w`: `grant("640", "group", "w")` returns `"660"`. Use OR. Then `revoke` with AND and NOT.
4. Test that `to_octal(to_symbolic(m)) == m` for all 512 modes from `000` to `777`.

Finally, show Kabir's bug: compute `to_symbolic` of 755 read as decimal (write it in octal first) and check that you get `-wxrw--wx` for the last three digits. (`ls` showed a `t` in the last place because of the fourth, special digit.)

## Interview questions

> [!interview] "How would you check whether a number is a power of two?"
> A power of two has exactly one 1 bit. Count the bits, or use the trick `n > 0 and (n & (n - 1)) == 0`: subtracting 1 turns the single 1 into 0 and every 0 below it into 1, so the AND is 0 only for a power of two. (The next lecture shows why `n & (n - 1)` clears the lowest 1 bit.) Mention that 0 is not a power of two, which is why `n > 0` is there.

> [!interview] "Every number in this array appears twice except one. Find it in O(n) time and O(1) extra space."
> XOR every value together. `a ^ a = 0` and `a ^ 0 = a`, and the order does not matter, so the pairs cancel and the single value is left. A dictionary of counts also works in O(n) time but needs O(n) space; sorting needs no dictionary but costs O(n log n).

> [!interview] "What is two's complement, and why do computers use it?"
> In a fixed width, the top bit has a negative weight; you negate a number by flipping its bits and adding 1. Computers use it because addition and subtraction then work the same way for signed and unsigned numbers, with one adding circuit, and there is only one zero (the older sign-and-magnitude system had both +0 and -0).

> [!interview] "What is the difference between `>>` and `>>>` in JavaScript?"
> Both shift right on a 32-bit integer. `>>` is an arithmetic shift: it copies the sign bit in from the left, so negative numbers stay negative (`-8 >> 1` is -4). `>>>` is a logical shift: it fills with 0s, so the result is never negative (`-8 >>> 1` is 2147483644). Use `>>>` whenever the 32 bits mean an unsigned value, such as a hash or a bit pattern.

## Quiz

1. What is `0b1011` in decimal?
   - A) 9
   - B) 11
   - C) 13
   - D) 1011
2. Which number is `0x1F`?
   - A) 15
   - B) 16
   - C) 31
   - D) 116
3. What does `x & (1 << 3)` tell you?
   - A) x times 8
   - B) whether bit 3 of x is set (nonzero if it is)
   - C) x with bit 3 switched on
   - D) the lowest 3 bits of x
4. What is `~7`?
   - A) 0
   - B) -7
   - C) -8
   - D) 8
5. In JavaScript, what is `1 << 31`?
   - A) 2147483648
   - B) -2147483648
   - C) 0
   - D) Infinity
6. `[2, 9, 4, 9, 2]`: which expression gives 4?
   - A) the sum of the list
   - B) the AND of the list
   - C) the XOR of the list
   - D) the OR of the list

<details>
<summary>Show Answer Key</summary>

1. **B**: 8 + 0 + 2 + 1 = 11.
2. **C**: 1 × 16 + 15 = 31.
3. **B**: the mask `1000` keeps only bit 3, so the result is 8 if it is set and 0 if not. Setting it would be `|`.
4. **C**: `~x` is `-x - 1`, so `~7` is -8.
5. **B**: the 1 lands on bit 31, the sign bit of a 32-bit integer.
6. **C**: the 2s and the 9s cancel. The sum is 26, the AND 0 and the OR 15.

</details>

For more practice, take the full quiz set [Number systems and bitwise operators](/practice/quiz/number-systems-and-bitwise-operators/) (16 questions, each with an explanation).

## Glossary

- **Bit:** a binary digit, 0 or 1. **Byte:** 8 bits, 256 values.
- **Base (radix):** how many digits a number system uses; each place is worth the base times the place to its right.
- **Binary, octal, hexadecimal:** base 2, base 8 (3 bits a digit) and base 16 (4 bits a digit, 0 to 9 then A to F).
- **Bit position:** a bit's place, counted from 0 at the right; bit i is worth 2ⁱ.
- **Bitwise operator:** an operator that works on each bit position separately: AND `&`, OR `|`, XOR `^`, NOT `~`, and the shifts `<<` and `>>`.
- **Mask:** a number whose 1 bits pick out the bits you want to read or change.
- **Flag:** one named bit in a number that holds several yes/no settings.
- **Two's complement:** the usual way to store signed whole numbers; the top bit has a negative weight, and -x is "flip every bit, add 1".
- **Sign bit:** the top bit of a fixed-width signed number; 1 means negative.
- **Arithmetic shift / logical shift:** a right shift that copies the sign bit in (`>>`) / one that shifts in 0s (`>>>` in JavaScript).
- **Population count (popcount, Hamming weight):** the number of 1 bits in a number.
- **Hamming distance:** the number of positions where two bit patterns differ; the popcount of `a ^ b`.

## Practice problems for this lecture

The problem map sets these for this lecture's day:

| Problem | Kind | Level | |
|---|---|---|---|
| Number of 1 Bits | Code | Beginner | [Solve it now](/practice/code/number-of-1-bits/) |
| Single Number | Code | Beginner | [Solve it now](/practice/code/single-number/) |
| Add Binary Strings | Code | Beginner | [Solve it now](/practice/code/add-binary-strings/) |

And more for the parts of this lecture the map does not cover:

| Problem | Level | |
|---|---|---|
| Convert to Base: any base from 2 to 16, by repeated division | Beginner | [Solve it now](/practice/code/convert-to-base/) |
| Bit Toolkit: get, set, clear and toggle a bit | Beginner | [Solve it now](/practice/code/bit-toolkit/) |
| Missing Number: XOR cancels again | Beginner | [Solve it now](/practice/code/missing-number/) |

## Go deeper on the site

- [File permissions and ownership](../../../learn/01-linux/03-file-permissions-ownership/README.md) in the Linux track: the octal modes from the story, in full
- [IP addressing and subnetting](../../../learn/04-networking-fundamentals/01-ip-addressing-and-subnetting/README.md) and the [subnet calculator](/tools/subnet/): masks and AND on real addresses
- [Bit Manipulation 2](../03-bit-manipulation-2/README.md): the next lecture, with faster bit counting and bit masks as subsets
- The [problem map](/practice/problem-map/#lecture-5): this lecture's problems in the program's order

## Further reading & sources

- [Binary number](https://en.wikipedia.org/wiki/Binary_number) - place value, conversion and binary arithmetic, with the history (Leibniz wrote about it in 1703).
- [Two's complement](https://en.wikipedia.org/wiki/Two%27s_complement) - how negative numbers are stored, and why "flip and add 1" works.
- [Bitwise operations on integer types](https://docs.python.org/3/library/stdtypes.html#bitwise-operations-on-integer-types) (Python docs) - the operators, and how Python treats negative numbers as having infinitely many 1 bits.
- [Operator precedence](https://docs.python.org/3/reference/expressions.html#operator-precedence) (Python) and [operator precedence](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Operator_precedence) (MDN) - the two tables behind the `x & 1 == 0` trap.
- [Unsigned right shift (>>>)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Unsigned_right_shift) (MDN) - JavaScript's 32-bit conversion, and when to use `>>>`.
- [Bit manipulation](https://cp-algorithms.com/algebra/bit-manipulation.html) (cp-algorithms) - the standard tricks, with proofs, as competitive programmers use them.
- [Bit Twiddling Hacks](https://graphics.stanford.edu/~seander/bithacks.html) - Sean Eron Anderson's famous collection of bit tricks, including several ways to count bits.
- [Chmod](https://en.wikipedia.org/wiki/Chmod) - numeric and symbolic modes, and the special bits (setuid, setgid, sticky) in the fourth digit.
- [os.chmod](https://docs.python.org/3/library/os.html#os.chmod) (Python docs) - the call from the story, and the `stat` constants you can OR together instead of writing a number.

## Next

Previous: [Introduction to Problem Solving](../01-introduction-to-problem-solving/README.md) · Next: [Bit Manipulation 2](../03-bit-manipulation-2/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
