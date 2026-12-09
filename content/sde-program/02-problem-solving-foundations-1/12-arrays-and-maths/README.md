# Arrays and Maths

<!-- hero: maths -->
**Track 02: Problem Solving Foundations 1 · Lecture 15 of 182 · Day 16** · Prerequisites: [Number Systems and Bit Manipulation](../02-number-systems-and-bit-manipulation/README.md) (lecture 5): bases, and XOR cancelling pairs; [Bit Manipulation 2](../03-bit-manipulation-2/README.md) (lecture 6): the lowest 1 bit and two values without a partner; [Prefix Sums and Carry Forward 1](../08-prefix-sums-and-carry-forward-1/README.md) (lecture 11): prefix arrays

> [!sixty]
> 1. **Compare what you have with what you expected.** The sum of 1 to n is known in advance, so the difference measures what went wrong: one repeated and one missing number can be found four ways.
> 2. **Reduce as you go.** A remainder can be taken after every step, so `r = (r × 10 + d) % b` finds the remainder of a number with 100,000 digits.
> 3. **Two numbers leave the same remainder exactly when their difference is divisible.** Prefix remainders and precomputed powers of ten then answer "s[l..r] mod m" for many ranges in O(1) each.
> 4. **A spreadsheet column is base 26 with no zero digit.** The digits run 1 to 26, so subtract 1 before you divide.
> 5. **Euclid's algorithm finds the GCD in O(log) steps.** Replace `(a, b)` by `(b, a mod b)`; the LCM is `a / gcd × b`, divided first so it cannot overflow.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/12-arrays-and-maths.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

Arrays and numbers meet in many interview problems, and the tools are older than computers: sums, remainders, place value and Euclid's algorithm. This lecture starts with the classic puzzle of a list that should hold 1 to n but has one number twice and another missing. It is solved four ways, and the fourth uses the array as its own hash map. Then it turns to numbers too long for any integer type, written as strings of digits, and computes their remainders one digit at a time. The rest is a set of short, common tasks that each rest on one idea: spreadsheet column names, joining numbers, the GCD and the LCM, leap years and overlapping rectangles.

After this lecture you will be able to:

- find the repeated and the missing number with a counting list, with two equations, with XOR, or by marking signs in the array itself
- choose between those four by the memory they use and whether they change the input
- compute a huge number mod b from its digits, and use the shortcuts for 2, 3, 4, 5, 8, 9 and 11
- say when two numbers have the same remainder, and use it
- answer "the number s[l..r] mod m" for many ranges in O(1) each, with prefix remainders and powers of ten
- convert between spreadsheet column names and numbers, a base-26 system with no zero digit
- find the smallest number made by joining numbers, for equal and for mixed lengths
- compute the GCD with Euclid's algorithm, the LCM without overflow, decide leap years and test two rectangles for overlap

> [!key] Two ideas carry most of this lecture. **Compare what you have with what you expected**: the sums of 1..n are known in advance, so the difference measures what went wrong. And **reduce as you go**: a remainder can be taken after every step of a calculation, so a number with 100,000 digits never has to exist in full.

## A puzzle: the raffle drum

A school raffle prints tickets numbered 1 to 1,000 and drops them in a drum. After the draw, a teacher notices the printer jammed once: one number was printed twice and another number was never printed. All 1,000 slips are in the drum, and she wants to know both numbers.

She can tip out the slips and sort them into 1,000 piles, but that needs a big table. Can she do it with just a calculator, reading each slip once and writing down nothing but two running totals? She can, and the reason is that she knows what the total *should* be. Hold on to that thought: it is the second of the four methods below.

## The repeated and the missing number

The task, stated for an array: `A` has n values, which should be the numbers 1 to n once each. One value r appears twice, and one value m does not appear. Find r and m. [Repeat and Missing Number Array](/practice/code/repeat-and-missing-number-array/) asks for exactly this, with n up to 200,000.

### Way 1: count

Keep a list `count` with one slot per value and add 1 for each value you read. The slot holding 2 is the repeat, the slot holding 0 is the missing number. It is O(n) time and O(n) extra memory, and it is the version to write first, because it is hard to get wrong.

### Way 2: two equations

The teacher's calculator method. The sum of 1..n is n(n + 1) / 2. A is that list with m swapped for a second r, so

- sum(A) - n(n + 1) / 2 = r - m

One equation cannot fix two unknowns, so take a second total: the sum of squares, which for 1..n is n(n + 1)(2n + 1) / 6.

- (sum of the squares of A) - n(n + 1)(2n + 1) / 6 = r² - m² = (r - m)(r + m)

Divide the second difference by the first to get r + m. Now you know r - m and r + m, so r is half their sum and m half their difference.

````carousel

```python
# The numbers 1..n with one repeated and one missing. Two ways that
# leave the list alone: count with a second list, or solve two equations.
A = [3, 1, 2, 5, 3]                 # n = 5: 3 twice, 4 missing
n = len(A)

count = [0] * (n + 1)               # count[v] for v = 1..n
for v in A:
    count[v] += 1
print("counts:", count[1:], "-> repeated", count.index(2),
      "missing", count.index(0, 1))

# Compare A with 1..n: the sums differ by r - m, the sums of squares
# by r² - m² = (r - m)(r + m). Two equations, two unknowns.
d1 = sum(A) - n * (n + 1) // 2                      # r - m
d2 = sum(v * v for v in A) - n * (n + 1) * (2 * n + 1) // 6
s = d2 // d1                                        # r + m
r, m = (d1 + s) // 2, (s - d1) // 2
print("r - m =", d1, "  r*r - m*m =", d2, "  r + m =", s)
print("repeated", r, "missing", m)
```

```text
counts: [1, 1, 2, 0, 1] -> repeated 3 missing 4
r - m = -1   r*r - m*m = -7   r + m = 7
repeated 3 missing 4
```

<!-- slide -->

```javascript
// The numbers 1..n with one repeated and one missing. Two ways that
// leave the list alone: count with a second list, or solve two equations.
const show = (r) => "[" + r.join(", ") + "]";
const A = [3, 1, 2, 5, 3];          // n = 5: 3 twice, 4 missing
const n = A.length;

const count = Array(n + 1).fill(0); // count[v] for v = 1..n
for (const v of A) count[v] += 1;
console.log("counts:", show(count.slice(1)), "-> repeated",
  count.indexOf(2), "missing", count.indexOf(0, 1));

// Compare A with 1..n: the sums differ by r - m, the sums of squares
// by r² - m² = (r - m)(r + m). Two equations, two unknowns.
const sum = (xs) => xs.reduce((t, x) => t + x, 0);
const d1 = sum(A) - (n * (n + 1)) / 2;                       // r - m
const d2 = sum(A.map((v) => v * v)) - (n * (n + 1) * (2 * n + 1)) / 6;
const s = d2 / d1;                                           // r + m
const r = (d1 + s) / 2, m = (s - d1) / 2;
console.log("r - m =", d1, "  r*r - m*m =", d2, "  r + m =", s);
console.log("repeated", r, "missing", m);
```

```text
counts: [1, 1, 2, 0, 1] -> repeated 3 missing 4
r - m = -1   r*r - m*m = -7   r + m = 7
repeated 3 missing 4
```

````

Both totals are O(n) time and O(1) extra memory, and A is never changed. In Python the totals cannot overflow. In C++ or Java, the sum of squares for n = 200,000 is about 2.7 × 10¹⁵: it needs a 64-bit integer, and a 32-bit one silently goes wrong. The sum of squares grows like n³ / 3, so past n of about 3 million even 64 bits overflow; the XOR method below never multiplies and has no such limit.

### Way 3: XOR and a split

Lecture 6 found the one value without a partner by XOR-ing everything, because `x ^ x = 0`. Here, XOR every value of A together with every number from 1 to n. Each number other than r and m appears twice in that list and cancels. r appears three times (twice in A, once in 1..n), so one copy is left; m appears once. What remains is `r ^ m`.

That is the "two values without a partner" problem from [Bit Manipulation 2](../03-bit-manipulation-2/README.md), solved the same way. r and m are different, so `r ^ m` has at least one 1 bit, and `x & -x` isolates the lowest one. Split all 2n numbers by that bit and XOR each group: the pairs still cancel inside their group, and each group leaves exactly one of r and m. A last look into A tells which of the two is the repeat.

````carousel

```python
# XOR every value of A and every number 1..n: the pairs cancel and
# r ^ m is left. r and m differ in at least one bit; split all 2n
# numbers by that bit and XOR each group: one group leaves r, one m.
A = [4, 6, 1, 2, 6, 3]              # n = 6: 6 twice, 5 missing
n = len(A)
both = A + list(range(1, n + 1))

x = 0
for v in both:
    x ^= v
bit = x & -x                        # the lowest bit where r and m differ
print("r ^ m =", x, f"= {x:b} in binary, split on the bit {bit}")

a = b = 0
for v in both:
    if v & bit:
        a ^= v
    else:
        b ^= v
r, m = (a, b) if a in A else (b, a)    # the one found in A is repeated
print("groups give", a, "and", b, "-> repeated", r, "missing", m)
```

```text
r ^ m = 3 = 11 in binary, split on the bit 1
groups give 5 and 6 -> repeated 6 missing 5
```

<!-- slide -->

```javascript
// XOR every value of A and every number 1..n: the pairs cancel and
// r ^ m is left. r and m differ in at least one bit; split all 2n
// numbers by that bit and XOR each group: one group leaves r, one m.
const A = [4, 6, 1, 2, 6, 3];       // n = 6: 6 twice, 5 missing
const n = A.length;
const both = [...A, ...Array.from({ length: n }, (_, i) => i + 1)];

let x = 0;
for (const v of both) x ^= v;
const bit = x & -x;                 // the lowest bit where r and m differ
console.log("r ^ m =", x, `= ${x.toString(2)} in binary,`,
  `split on the bit ${bit}`);

let a = 0, b = 0;
for (const v of both) {
  if (v & bit) a ^= v;
  else b ^= v;
}
const [r, m] = A.includes(a) ? [a, b] : [b, a];  // found in A: repeated
console.log("groups give", a, "and", b, "-> repeated", r, "missing", m);
```

```text
r ^ m = 3 = 11 in binary, split on the bit 1
groups give 5 and 6 -> repeated 6 missing 5
```

````

O(n) time, O(1) memory, no multiplication, and A is not changed.

### Way 4: the array as its own hash map

The values are 1 to n, and the indexes are 0 to n - 1. So every value v can "own" one slot, index v - 1, and the array can record what has been seen in its own cells. A value is never negative, so the **sign** of a cell is free to use as a mark.

Visit each value v, look at index `abs(v) - 1` (the `abs` because that cell may already carry a mark), and make the number there negative. If it is already negative, v has been seen before: v is the repeat. At the end, the one index still positive belongs to the missing value. Then remove every mark, because a caller does not expect its list to come back full of minus signs.

````carousel

```python
# The list as its own hash map: the value v "owns" index v - 1. Visit
# each value and make the number at its index negative. Finding it
# negative already means v was seen before. An index still positive at
# the end belongs to the missing value. Then restore every sign.
def repeat_and_missing(A):
    rep = None
    for v in A:
        k = abs(v) - 1              # the index that v owns
        if A[k] < 0:
            rep = abs(v)            # second visit: the repeated value
        else:
            A[k] = -A[k]
    miss = next(i + 1 for i in range(len(A)) if A[i] > 0)
    for i in range(len(A)):
        A[i] = abs(A[i])            # give the caller its list back
    return rep, miss

A = [3, 1, 2, 5, 3]
print(repeat_and_missing(A), "and A is back to", A)
B = [7, 3, 6, 1, 8, 2, 7, 4]
print(repeat_and_missing(B), "and B is back to", B)
```

```text
(3, 4) and A is back to [3, 1, 2, 5, 3]
(7, 5) and B is back to [7, 3, 6, 1, 8, 2, 7, 4]
```

<!-- slide -->

```javascript
// The list as its own hash map: the value v "owns" index v - 1. Visit
// each value and make the number at its index negative. Finding it
// negative already means v was seen before. An index still positive at
// the end belongs to the missing value. Then restore every sign.
const show = (r) => "[" + r.join(", ") + "]";
function repeatAndMissing(A) {
  let rep = null;
  for (const v of A) {
    const k = Math.abs(v) - 1;      // the index that v owns
    if (A[k] < 0) rep = Math.abs(v); // second visit: the repeated value
    else A[k] = -A[k];
  }
  const miss = A.findIndex((x) => x > 0) + 1;
  for (let i = 0; i < A.length; i++) A[i] = Math.abs(A[i]);  // restore
  return [rep, miss];
}

const A = [3, 1, 2, 5, 3];
const [r1, m1] = repeatAndMissing(A);
console.log(`(${r1}, ${m1}) and A is back to`, show(A));
const B = [7, 3, 6, 1, 8, 2, 7, 4];
const [r2, m2] = repeatAndMissing(B);
console.log(`(${r2}, ${m2}) and B is back to`, show(B));
```

```text
(3, 4) and A is back to [3, 1, 2, 5, 3]
(7, 5) and B is back to [7, 3, 6, 1, 8, 2, 7, 4]
```

````

O(n) time and O(1) extra memory, but A is changed while the function runs. That is fine in a single-threaded function that restores it, and not fine if another thread reads A at the same time or if A is read-only.

The same "value v belongs at index v - 1" idea has a second form, called **cyclic sort**: swap each value into its own slot until every slot holds its owner or a duplicate. [First Missing Positive](/practice/code/first-missing-positive/) is the classic problem for it.

### Choosing among the four

| Way | Time | Extra memory | Changes A? | Watch out for |
|---|---|---|---|---|
| Count | O(n) | O(n) | No | Nothing: write this first |
| Sums and squares | O(n) | O(1) | No | Overflow in fixed-size integers |
| XOR and a split | O(n) | O(1) | No | Deciding which of the two is the repeat |
| Sign marking | O(n) | O(1) | Yes, until restored | `abs()` on every read, and restoring the signs |

```mermaid
flowchart TD
  Q{"is O(n) extra memory<br>allowed?"} -->|"yes"| C["count with a list or a set<br>simplest to get right"]
  Q -->|"no"| W{"may A change<br>while you work?"}
  W -->|"yes"| S["mark signs in A<br>then restore them"]
  W -->|"no"| E["sums and squares,<br>or XOR and a split"]
```

The third topic often taught on this day, the **majority element** (a value that fills more than half of the array), is in the next lecture, [Basics of Maths 2](../13-basics-of-maths-2/README.md), next to the problems that use it.

## Numbers too long to hold

[Mod String](/practice/code/mod-string/) gives a number as a string of up to 100,000 digits and asks for its remainder divided by b. None of the fixed-size integer types of C++, Java or Go can hold it. Python's integers can, but recent versions of Python refuse to *convert* a string of more than 4,300 digits with `int()` unless you raise the limit (`sys.set_int_max_str_digits`), a guard against slow conversions. Either way, there is a better method.

Read the digits from left to right. The number written so far is r; one more digit d makes it r × 10 + d. And the remainder of r × 10 + d depends only on the remainder of r, so you can take the remainder **after every digit**, and r never grows past b. This is Horner's rule.

```mermaid
flowchart LR
  A["r = 0"] -->|"2"| B["2 % 7 = 2"]
  B -->|"0"| C["20 % 7 = 6"]
  C -->|"2"| D["62 % 7 = 6"]
  D -->|"5"| E["65 % 7 = 2"]
```

So 2025 mod 7 is 2 (2025 = 7 × 289 + 2), and no step held a number bigger than 69.

````carousel

```python
# A number too long for one machine word, given as a string of digits.
# Read it left to right: each new digit makes it r * 10 + d. Taking the
# remainder at every step keeps r below b, and gives the same answer.
def mod_string(s, b):
    r = 0
    for ch in s:
        r = (r * 10 + int(ch)) % b
    return r

s = "98765432109876543210"
print(mod_string(s, 7), "=", int(s) % 7, "(checked with a big int)")

big = "7" * 100_000                 # 100,000 digits
print("100,000 sevens mod 1,000,000,007 =", mod_string(big, 10**9 + 7))

# Shortcuts for small divisors, all from 10 = 2 * 5 and 10 % 9 == 1:
n = "123456789123456"
print("by 8, the last 3 digits:", int(n[-3:]) % 8 == 0, int(n[-3:]))
print("by 9, the digit sum:", sum(map(int, n)) % 9 == 0,
      sum(map(int, n)))
print("by 11, the alternating sum:",
      sum(int(c) * (-1) ** i for i, c in enumerate(reversed(n))) % 11)
print("check:", mod_string(n, 8), mod_string(n, 9), mod_string(n, 11))
```

```text
3 = 3 (checked with a big int)
100,000 sevens mod 1,000,000,007 = 855498948
by 8, the last 3 digits: True 456
by 9, the digit sum: False 66
by 11, the alternating sum: 8
check: 0 3 8
```

<!-- slide -->

```javascript
// A number too long for one machine word, given as a string of digits.
// Read it left to right: each new digit makes it r * 10 + d. Taking the
// remainder at every step keeps r below b, and gives the same answer.
function modString(s, b) {
  let r = 0;
  for (const ch of s) r = (r * 10 + Number(ch)) % b;
  return r;
}

const s = "98765432109876543210";
console.log(modString(s, 7), "=", Number(BigInt(s) % 7n),
  "(checked with a big int)");

const big = "7".repeat(100000);      // 100,000 digits
console.log("100,000 sevens mod 1,000,000,007 =", modString(big, 1e9 + 7));

// Shortcuts for small divisors, all from 10 = 2 * 5 and 10 % 9 == 1:
const n = "123456789123456";
const digits = [...n].map(Number);
const last3 = Number(n.slice(-3));
console.log("by 8, the last 3 digits:", last3 % 8 === 0 ? "True" : "False",
  last3);
const ds = digits.reduce((t, d) => t + d, 0);
console.log("by 9, the digit sum:", ds % 9 === 0 ? "True" : "False", ds);
const alt = digits.reverse().reduce((t, d, i) => t + (i % 2 ? -d : d), 0);
console.log("by 11, the alternating sum:", ((alt % 11) + 11) % 11);
console.log("check:", modString(n, 8), modString(n, 9), modString(n, 11));
```

```text
3 = 3 (checked with a big int)
100,000 sevens mod 1,000,000,007 = 855498948
by 8, the last 3 digits: True 456
by 9, the digit sum: False 66
by 11, the alternating sum: 8
check: 0 3 8
```

````

The 100,000-digit answer came from one pass and small numbers only. In JavaScript, r × 10 + d stays below 10¹⁰ when b is at most 10⁹, well inside the 2⁵³ where `Number` stops being exact.

### Shortcuts for small divisors

For some divisors you do not need every digit. They all come from two facts: 10 = 2 × 5, and 10 leaves remainder 1 when divided by 9 (and by 3).

| Divisible by | Look at | Why |
|---|---|---|
| 2, 5, 10 | The last digit | 10 is a multiple of each, so the rest of the number is too |
| 4 | The last two digits | 100 = 4 × 25 |
| 8 | The last three digits | 1000 = 8 × 125 |
| 3, 9 | The sum of the digits | 10, 100, 1000 all leave remainder 1 |
| 11 | The alternating sum, from the right: + - + - | 10 leaves remainder -1, so the powers of 10 alternate 1, -1 |

[Divisibility by 8](/practice/code/divisibility-by-8/) is the third row: the number is (the rest) × 1000 + (its last three digits), and 1000 is a multiple of 8, so only the last three digits matter, however long the string.

## When two remainders agree

[A, B and Modulo](/practice/code/a-b-and-modulo/) asks for the largest M with A % M == B % M. Try 7 and 22: mod 15 both leave 7, mod 5 both leave 2, mod 3 both leave 1, but mod 4 they leave 3 and 2. The ones that work, 15, 5, 3, all divide 22 - 7 = 15.

That is the rule: **A and B leave the same remainder mod M exactly when M divides A - B**. Write A = qM + x and B = pM + x with the same x; then A - B = (q - p)M. The largest divisor of |A - B| is |A - B| itself, so that is the answer, in O(1). Mathematicians write this "A ≡ B (mod M)" and read it "A is congruent to B mod M".

You will meet this rule again and again. It is how [Divisible Subarray Sums](/practice/code/divisible-subarray-sums/) counts subarrays with a sum divisible by k: two prefix sums with the same remainder have a difference, a subarray sum, divisible by k.

## Remainders of many pieces: prefix remainders

The prefix sums of lecture 11 answer "the sum of A[l..r]" with one subtraction. Can the same idea answer "the number written by the digits s[l..r], mod m" for many ranges? Almost. Let P[i] be the first i digits of s read as a number, mod m. The number s[:r+1] is not s[:l] **plus** s[l..r]. It is s[:l] **shifted left** by the r - l + 1 digits of s[l..r], then plus s[l..r]:

```mermaid
flowchart LR
  A["s[:l]<br>47"] -->|"shift left<br>by 3 digits"| B["47000"]
  B -->|"plus s[l..r]<br>329"| C["s[:r+1]<br>47329"]
```

So s[l..r] mod m = (P[r + 1] - P[l] × 10^(r - l + 1)) mod m. Keep a second array of the powers of ten mod m, and each question costs O(1):

````carousel

```python
# Many questions "what is the number s[l..r] mod m?". Like prefix sums:
# P[i] = (the number s[:i]) mod m, and pw[k] = 10**k mod m. The number
# s[:r+1] is s[:l] shifted left by r - l + 1 digits, plus s[l..r], so
#     s[l..r] mod m = (P[r + 1] - P[l] * pw[r - l + 1]) mod m
s, m = "4732918", 7
n = len(s)
P, pw = [0] * (n + 1), [1] * (n + 1)
for i, ch in enumerate(s):
    P[i + 1] = (P[i] * 10 + int(ch)) % m
    pw[i + 1] = pw[i] * 10 % m
print("P =", P, " pw =", pw)

def part(l, r):
    return (P[r + 1] - P[l] * pw[r - l + 1]) % m

for l, r in [(0, 6), (2, 4), (3, 3), (1, 5)]:
    print(f"s[{l}..{r}] = {s[l:r + 1]:>7}: {part(l, r)}",
          f"(direct: {int(s[l:r + 1]) % m})")
ok = all(part(l, r) == int(s[l:r + 1]) % m
         for l in range(n) for r in range(l, n))
print("all", n * (n + 1) // 2, "substrings agree:", ok)
```

```text
P = [0, 4, 5, 4, 0, 2, 0, 1]  pw = [1, 3, 2, 6, 4, 5, 1, 3]
s[0..6] = 4732918: 1 (direct: 1)
s[2..4] =     329: 0 (direct: 0)
s[3..3] =       2: 2 (direct: 2)
s[1..5] =   73291: 1 (direct: 1)
all 28 substrings agree: True
```

<!-- slide -->

```javascript
// Many questions "what is the number s[l..r] mod m?". Like prefix sums:
// P[i] = (the number s[:i]) mod m, and pw[k] = 10**k mod m. The number
// s[:r+1] is s[:l] shifted left by r - l + 1 digits, plus s[l..r], so
//     s[l..r] mod m = (P[r + 1] - P[l] * pw[r - l + 1]) mod m
const show = (r) => "[" + r.join(", ") + "]";
const s = "4732918", m = 7, n = s.length;
const P = Array(n + 1).fill(0), pw = Array(n + 1).fill(1);
for (let i = 0; i < n; i++) {
  P[i + 1] = (P[i] * 10 + Number(s[i])) % m;
  pw[i + 1] = (pw[i] * 10) % m;
}
console.log("P =", show(P), " pw =", show(pw));

const mod = (x) => ((x % m) + m) % m;   // JS % can be negative
const part = (l, r) => mod(P[r + 1] - P[l] * pw[r - l + 1]);
const direct = (l, r) => Number(BigInt(s.slice(l, r + 1)) % BigInt(m));

for (const [l, r] of [[0, 6], [2, 4], [3, 3], [1, 5]]) {
  const sub = s.slice(l, r + 1).padStart(7);
  console.log(`s[${l}..${r}] = ${sub}: ${part(l, r)}`,
    `(direct: ${direct(l, r)})`);
}
let ok = true;
for (let l = 0; l < n; l++)
  for (let r = l; r < n; r++) ok = ok && part(l, r) === direct(l, r);
console.log("all", (n * (n + 1)) / 2, "substrings agree:",
  ok ? "True" : "False");
```

```text
P = [0, 4, 5, 4, 0, 2, 0, 1]  pw = [1, 3, 2, 6, 4, 5, 1, 3]
s[0..6] = 4732918: 1 (direct: 1)
s[2..4] =     329: 0 (direct: 0)
s[3..3] =       2: 2 (direct: 2)
s[1..5] =   73291: 1 (direct: 1)
all 28 substrings agree: True
```

````

Two details. The subtraction can go below zero: Python's `%` returns a non-negative remainder anyway, but in C++, Java and JavaScript `-24 % 7` is -3, so add m before the final `%`. And with m near 10⁹, the product P[l] × pw[k] can reach 10¹⁸: fine in Python and in 64-bit integers, too big for JavaScript's `Number`, which needs `BigInt` there.

This is the online-assessment problem of this lecture: [Substring Remainder Queries](/practice/code/substring-remainder-queries/), with 100,000 digits and 100,000 queries. It is also, with a bigger base than 10, the **rolling hash** behind the Rabin-Karp string search: compare any two substrings in O(1) by their hashes.

## Spreadsheet columns: base 26 without a zero

Spreadsheet columns go A, B, ..., Z, then AA, AB, ..., AZ, BA, ..., ZZ, then AAA. It looks like base 26 with A to Z as digits, and reading a name is exactly that: AB = 1 × 26 + 2 = 28. [Excel Column Number](/practice/code/excel-column-number/) asks for this direction.

The other direction has a trap. In ordinary base 26 the digits are 0 to 25, but here they are 1 (A) to 26 (Z), and **there is no zero digit**. Column 26 is Z, not "A0". So before each division, subtract 1: the remainder is then 0 to 25, a letter from A to Z.

<!-- play: column-titles -->

````carousel

```python
# Excel columns: A..Z, then AA..ZZ, then AAA... It is base 26, but the
# digits run from 1 (A) to 26 (Z) and there is no zero digit.
def column_number(title):
    n = 0
    for ch in title:
        n = n * 26 + (ord(ch) - ord("A") + 1)
    return n

def column_title(n):
    out = []
    while n > 0:
        n, d = divmod(n - 1, 26)    # shift to 0..25 before dividing
        out.append(chr(ord("A") + d))
    return "".join(reversed(out))

for t in ["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA", "XFD"]:
    n = column_number(t)
    print(f"{t:>3} -> {n:5} -> {column_title(n)}")
ok = all(column_number(column_title(k)) == k for k in range(1, 20000))
print("1..19999 survive the round trip:", ok)
```

```text
  A ->     1 -> A
  Z ->    26 -> Z
 AA ->    27 -> AA
 AZ ->    52 -> AZ
 BA ->    53 -> BA
 ZZ ->   702 -> ZZ
AAA ->   703 -> AAA
XFD -> 16384 -> XFD
1..19999 survive the round trip: True
```

<!-- slide -->

```javascript
// Excel columns: A..Z, then AA..ZZ, then AAA... It is base 26, but the
// digits run from 1 (A) to 26 (Z) and there is no zero digit.
function columnNumber(title) {
  let n = 0;
  for (const ch of title) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

function columnTitle(n) {
  const out = [];
  while (n > 0) {
    const d = (n - 1) % 26;         // shift to 0..25 before dividing
    n = Math.floor((n - 1) / 26);
    out.push(String.fromCharCode(65 + d));
  }
  return out.reverse().join("");
}

for (const t of ["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA", "XFD"]) {
  const n = columnNumber(t);
  const num = String(n).padStart(5);
  console.log(`${t.padStart(3)} -> ${num} -> ${columnTitle(n)}`);
}
let ok = true;
for (let k = 1; k < 20000; k++) {
  ok = ok && columnNumber(columnTitle(k)) === k;
}
console.log("1..19999 survive the round trip:", ok ? "True" : "False");
```

```text
  A ->     1 -> A
  Z ->    26 -> Z
 AA ->    27 -> AA
 AZ ->    52 -> AZ
 BA ->    53 -> BA
 ZZ ->   702 -> ZZ
AAA ->   703 -> AAA
XFD -> 16384 -> XFD
1..19999 survive the round trip: True
```

````

XFD = 16,384 is the last column of a sheet in today's Excel. A system like this, base k with digits 1 to k, is called **bijective numeration**: every positive number has exactly one name, and no name has leading zeros, because there is no zero.

## Joining numbers

Writing a and then b makes the number a × 10^(digits of b) + b. [Concatenate Three Numbers](/practice/code/concatenate-three-numbers/) asks for the smallest six-digit number made from three two-digit numbers. With equal lengths, the first number contributes the most, so put the smallest first: sorted order wins, and the answer is the three of them as a × 10,000 + b × 100 + c.

With mixed lengths, sorting by value breaks: 3 < 30, but "303" beats "330". The fix is to sort with a comparison of the two possible joins: put a before b when the string a + b is smaller than b + a.

````carousel

```python
# Joining numbers: "a then b" is a * 10**len(b) + b. For numbers with
# the same number of digits, sorted order gives the smallest join. With
# mixed lengths, sorting by value fails; compare a + b with b + a as
# strings instead.
from functools import cmp_to_key
from itertools import permutations

def join(nums):
    return int("".join(map(str, nums)))

print("47 then 13:", 47 * 10**2 + 13, "=", join([47, 13]))
two = [55, 13, 47]
print("all orders:", sorted(join(p) for p in permutations(two)))
print("sorted order:", join(sorted(two)))

mixed = [30, 3, 34, 9]
by_value = join(sorted(mixed))
by_pair = join(sorted(mixed, key=cmp_to_key(
    lambda a, b: -1 if str(a) + str(b) < str(b) + str(a) else 1)))
best = min(join(p) for p in permutations(mixed))
print("mixed lengths: by value", by_value, " by pairs", by_pair,
      " best", best)
```

```text
47 then 13: 4713 = 4713
all orders: [134755, 135547, 471355, 475513, 551347, 554713]
sorted order: 134755
mixed lengths: by value 393034  by pairs 303349  best 303349
```

<!-- slide -->

```javascript
// Joining numbers: "a then b" is a * 10**len(b) + b. For numbers with
// the same number of digits, sorted order gives the smallest join. With
// mixed lengths, sorting by value fails; compare a + b with b + a as
// strings instead.
const show = (r) => "[" + r.join(", ") + "]";
const join = (nums) => Number(nums.join(""));
function permutations(xs) {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => {
    const rest = [...xs.slice(0, i), ...xs.slice(i + 1)];
    return permutations(rest).map((p) => [x, ...p]);
  });
}

console.log("47 then 13:", 47 * 10 ** 2 + 13, "=", join([47, 13]));
const two = [55, 13, 47];
console.log("all orders:",
  show(permutations(two).map(join).sort((a, b) => a - b)));
console.log("sorted order:", join([...two].sort((a, b) => a - b)));

const mixed = [30, 3, 34, 9];
const byValue = join([...mixed].sort((a, b) => a - b));
const byPair = join([...mixed].sort((a, b) =>
  `${a}${b}` < `${b}${a}` ? -1 : 1));
const best = Math.min(...permutations(mixed).map(join));
console.log("mixed lengths: by value", byValue, " by pairs", byPair,
  " best", best);
```

```text
47 then 13: 4713 = 4713
all orders: [134755, 135547, 471355, 475513, 551347, 554713]
sorted order: 134755
mixed lengths: by value 393034  by pairs 303349  best 303349
```

````

That pairwise rule always gives the best order (it can be proved that it is a consistent ordering), and the interview problem "Largest Number" uses the same rule the other way round.

## GCD and LCM

The **greatest common divisor** gcd(a, b) is the largest number dividing both. Trying every candidate costs O(min(a, b)); for numbers near 10⁹, too slow. **Euclid's algorithm**, more than 2,000 years old, replaces the pair (a, b) by (b, a mod b) until the remainder is 0:

```mermaid
flowchart TD
  A["gcd(1071, 462)<br>1071 = 2 × 462 + 147"] --> B["gcd(462, 147)<br>462 = 3 × 147 + 21"]
  B --> C["gcd(147, 21)<br>147 = 7 × 21 + 0"]
  C --> D["remainder 0:<br>the answer is 21"]
```

Why it is right: a mod b = a - qb, so any number dividing a and b also divides a mod b, and any number dividing b and a mod b also divides a. The two pairs have the same divisors, so the same greatest one. Why it is fast: after two steps the larger number is less than half of what it was, so the number of steps grows with the number of digits, not with the size. For two numbers below 10⁹ it takes a few dozen steps at most.

The **least common multiple** lcm(a, b) is the smallest number both divide, and gcd(a, b) × lcm(a, b) = a × b. So lcm(a, b) = a / gcd(a, b) × b. Divide **first**: a × b for numbers near 10⁹ is near 10¹⁸, which fits in 64 bits but leaves no room, and the same formula for larger inputs overflows before the division. [Least Common Multiple](/practice/code/least-common-multiple/) has answers up to 10¹⁸.

<!-- play: euclid -->

````carousel

```python
# Euclid: gcd(a, b) = gcd(b, a mod b), until the remainder is 0. The
# larger number at least halves every two steps, so it is fast.
# Then lcm(a, b) = a / gcd * b: divide first, so nothing grows too big.
def gcd_steps(a, b):
    steps = []
    while b:
        steps.append(f"gcd({a}, {b})")
        a, b = b, a % b
    return a, steps

g, steps = gcd_steps(1071, 462)
print(" = ".join(steps), "=", g)
for a, b in [(4, 6), (21, 6), (5, 7), (12, 12)]:
    g, _ = gcd_steps(a, b)
    print(f"lcm({a}, {b}) = {a} // {g} * {b} = {a // g * b}")

a, b = 999_999_999, 999_999_997     # no common factor: lcm = a * b
g, steps = gcd_steps(a, b)
print("gcd in", len(steps), "steps:", g, " lcm =", a // g * b)
```

```text
gcd(1071, 462) = gcd(462, 147) = gcd(147, 21) = 21
lcm(4, 6) = 4 // 2 * 6 = 12
lcm(21, 6) = 21 // 3 * 6 = 42
lcm(5, 7) = 5 // 1 * 7 = 35
lcm(12, 12) = 12 // 12 * 12 = 12
gcd in 3 steps: 1  lcm = 999999996000000003
```

<!-- slide -->

```javascript
// Euclid: gcd(a, b) = gcd(b, a mod b), until the remainder is 0. The
// larger number at least halves every two steps, so it is fast.
// Then lcm(a, b) = a / gcd * b: divide first, so nothing grows too big.
function gcdSteps(a, b) {
  const steps = [];
  while (b) {
    steps.push(`gcd(${a}, ${b})`);
    [a, b] = [b, a % b];
  }
  return [a, steps];
}

let [g, steps] = gcdSteps(1071, 462);
console.log(steps.join(" = "), "=", g);
for (const [a, b] of [[4, 6], [21, 6], [5, 7], [12, 12]]) {
  const [g] = gcdSteps(a, b);
  console.log(`lcm(${a}, ${b}) = ${a} // ${g} * ${b} = ${(a / g) * b}`);
}

// 999999999 * 999999997 is near 10**18, past 2**53: Number would round
// it, so this one is done in BigInt (the n suffix).
const a = 999999999n, b = 999999997n;
[g, steps] = gcdSteps(a, b);
console.log("gcd in", steps.length, "steps:", String(g), " lcm =",
  String((a / g) * b));
```

```text
gcd(1071, 462) = gcd(462, 147) = gcd(147, 21) = 21
lcm(4, 6) = 4 // 2 * 6 = 12
lcm(21, 6) = 21 // 3 * 6 = 42
lcm(5, 7) = 5 // 1 * 7 = 35
lcm(12, 12) = 12 // 12 * 12 = 12
gcd in 3 steps: 1  lcm = 999999996000000003
```

````

Python has `math.gcd` and `math.lcm`; writing Euclid yourself is still a common interview question. The GCD comes back in much more depth in [Maths: GCD](../../04-advanced-dsa-1/05-maths-gcd/README.md) (lecture 35), and remainders in [Maths: Modular Arithmetic](../../04-advanced-dsa-1/04-maths-modular-arithmetic/README.md) (lecture 34).

## Leap years

The Gregorian calendar adds February 29 in every year divisible by 4, except whole centuries, except centuries divisible by 400. Write the checks so the exceptions win: [Leap Year? - III](/practice/code/leap-year-iii/).

````carousel

```python
# The Gregorian rule: every 4th year is a leap year, except whole
# centuries, except every 400th year. Test the exceptions in that order.
def is_leap(y):
    return y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)

for y in [2024, 2023, 1900, 2000, 2100, 2400]:
    print(y, is_leap(y))
leaps = sum(is_leap(y) for y in range(1, 401))
days = 400 * 365 + leaps
print("leap years in any 400 years:", leaps)
print("days in 400 years:", days, "= weeks, days left:", divmod(days, 7))
```

```text
2024 True
2023 False
1900 False
2000 True
2100 False
2400 True
leap years in any 400 years: 97
days in 400 years: 146097 = weeks, days left: (20871, 0)
```

<!-- slide -->

```javascript
// The Gregorian rule: every 4th year is a leap year, except whole
// centuries, except every 400th year. Test the exceptions in that order.
const isLeap = (y) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const py = (b) => (b ? "True" : "False");

for (const y of [2024, 2023, 1900, 2000, 2100, 2400]) {
  console.log(y, py(isLeap(y)));
}
let leaps = 0;
for (let y = 1; y <= 400; y++) leaps += isLeap(y) ? 1 : 0;
const days = 400 * 365 + leaps;
console.log("leap years in any 400 years:", leaps);
console.log("days in 400 years:", days, "= weeks, days left:",
  `(${Math.floor(days / 7)}, ${days % 7})`);
```

```text
2024 True
2023 False
1900 False
2000 True
2100 False
2400 True
leap years in any 400 years: 97
days in 400 years: 146097 = weeks, days left: (20871, 0)
```

````

97 leap years in every 400, so the average year is 365 + 97 / 400 = 365.2425 days, close to the 365.2422 days the Earth takes to come back to the same season. And 400 years hold 146,097 days, exactly 20,871 weeks, so the calendar repeats every 400 years, weekdays and all: January 1 of 2425 falls on the same weekday as January 1 of 2025.

## Do two rectangles overlap?

Rectangles with sides along the axes are given by two corners, bottom-left (x1, y1) and top-right (x2, y2). Testing every pair of corners or edges is where most bugs come from. Split the question instead: the rectangles overlap when their **x ranges overlap and their y ranges overlap**. Two ranges [a1, a2] and [b1, b2] share a stretch of positive length when max(a1, b1) < min(a2, b2), and that stretch is the overlap.

<!-- play: rectangles -->

````carousel

```python
# Two rectangles with sides along the axes, each (x1, y1, x2, y2): the
# bottom-left and the top-right corner. They overlap when their x ranges
# overlap AND their y ranges overlap; the shared part is a rectangle.
def shared(r1, r2):
    w = min(r1[2], r2[2]) - max(r1[0], r2[0])   # overlap of the x ranges
    h = min(r1[3], r2[3]) - max(r1[1], r2[1])   # overlap of the y ranges
    return max(w, 0) * max(h, 0)

cases = [((0, 0, 4, 3), (2, 1, 6, 5), "cross"),
         ((0, 0, 2, 2), (2, 0, 4, 2), "share an edge"),
         ((0, 0, 2, 2), (2, 2, 3, 3), "share a corner"),
         ((0, 0, 9, 9), (3, 3, 5, 4), "one inside"),
         ((0, 0, 2, 2), (5, 0, 7, 2), "apart in x"),
         ((0, 0, 2, 2), (0, 5, 2, 7), "apart in y")]
for r1, r2, what in cases:
    area = shared(r1, r2)
    print(f"{what:>14}: overlap {area > 0}, shared area {area}")
```

```text
         cross: overlap True, shared area 4
 share an edge: overlap False, shared area 0
share a corner: overlap False, shared area 0
    one inside: overlap True, shared area 2
    apart in x: overlap False, shared area 0
    apart in y: overlap False, shared area 0
```

<!-- slide -->

```javascript
// Two rectangles with sides along the axes, each (x1, y1, x2, y2): the
// bottom-left and the top-right corner. They overlap when their x ranges
// overlap AND their y ranges overlap; the shared part is a rectangle.
function shared(r1, r2) {
  const w = Math.min(r1[2], r2[2]) - Math.max(r1[0], r2[0]);  // x overlap
  const h = Math.min(r1[3], r2[3]) - Math.max(r1[1], r2[1]);  // y overlap
  return Math.max(w, 0) * Math.max(h, 0);
}

const cases = [[[0, 0, 4, 3], [2, 1, 6, 5], "cross"],
  [[0, 0, 2, 2], [2, 0, 4, 2], "share an edge"],
  [[0, 0, 2, 2], [2, 2, 3, 3], "share a corner"],
  [[0, 0, 9, 9], [3, 3, 5, 4], "one inside"],
  [[0, 0, 2, 2], [5, 0, 7, 2], "apart in x"],
  [[0, 0, 2, 2], [0, 5, 2, 7], "apart in y"]];
for (const [r1, r2, what] of cases) {
  const area = shared(r1, r2);
  const yes = area > 0 ? "True" : "False";
  console.log(`${what.padStart(14)}: overlap ${yes}, shared area ${area}`);
}
```

```text
         cross: overlap True, shared area 4
 share an edge: overlap False, shared area 0
share a corner: overlap False, shared area 0
    one inside: overlap True, shared area 2
    apart in x: overlap False, shared area 0
    apart in y: overlap False, shared area 0
```

````

Whether touching counts is part of the problem statement: in [Find if Two Rectangles Overlap](/practice/code/find-if-two-rectangles-overlap/), the shared area must be positive, so a shared edge or a shared corner is not an overlap, and the test uses `<`. The same width × height gives the shared area, and the one-dimensional half alone answers "do these two meetings clash?".

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Repeated and missing number, first attempt | A counting list: simple and safe | Jump to the cleverest method |
| Sums and squares in C++ or Java | 64-bit totals (enough up to n of about 3 million), XOR beyond | 32-bit sums of squares |
| XOR split | Check which of the two values is in A | Assume the first group gives the repeat |
| Sign marking | `abs()` every value you read, restore at the end | Read a value that is already negative as an index |
| Huge number as a string | Running remainder, one digit at a time | `int(s)` (refused past 4,300 digits) or a 64-bit parse |
| Divisible by 8 | The last three digits | The last digit, or the digit sum |
| A % M == B % M | M divides A - B, so the largest M is abs(A - B) | Try every M |
| Prefix remainder of s[l..r] | Subtract P[l] × 10^(r - l + 1) | Subtract P[l] as for prefix sums |
| A negative result before `%` in JavaScript, C++, Java | Add m, then take `% m` | Trust `%` to give a non-negative result |
| Column number to name | Subtract 1 before each division | Divide by 26 directly: 26 becomes "A@" |
| Joining numbers of mixed lengths | Sort by comparing a + b with b + a | Sort by value |
| LCM | a / gcd × b, dividing first | a × b / gcd |
| Leap years | Divisible by 4, and not by 100 unless by 400 | "Divisible by 4" only, so 1900 and 2100 come out wrong |
| Rectangles | Overlap in x AND overlap in y | Check whether a corner lies inside the other |

## Cheat sheet

| When you see | Think |
|---|---|
| 1..n with one repeated, one missing | Count; or sum and squares; or XOR split; or mark signs |
| Values 1..n, O(1) memory | Index v - 1 belongs to v: mark it, or swap v into it |
| A number given as a long string, mod b | r = (r × 10 + d) % b for each digit |
| Divisible by 2, 4, 8 | Last 1, 2, 3 digits |
| Divisible by 3, 9 | Digit sum |
| Same remainder | The difference is divisible |
| Many "s[l..r] mod m" questions | P[r + 1] - P[l] × 10^(r - l + 1), powers precomputed |
| Spreadsheet columns | Base 26, digits 1..26: subtract 1 before dividing |
| Smallest join | Compare a + b with b + a |
| GCD | Euclid: (a, b) → (b, a mod b), O(log) steps |
| LCM | a / gcd × b |
| Leap year | % 4, then % 100, then % 400 |
| Rectangles overlap | max of the starts < min of the ends, on both axes |

## Real-world examples

- **Reconciliation.** Invoice numbers, cheque numbers and ticket serials should run 1 to n without gaps or doubles. Finding the duplicate and the gap in one pass over millions of records, without loading them all into a set, is this lecture's first problem in an accounting system.
- **Check digits.** An IBAN (international bank account number) is checked by turning it into a number, often 20 to 40 digits long, and testing that it leaves remainder 1 when divided by 97. Bank software does this piece by piece, exactly like `mod_string`. ISBNs on books carry a check digit computed with mod 11 (ISBN-10) or mod 10 (ISBN-13).
- **Hashing text.** The prefix-remainder formula is the polynomial rolling hash: Rabin-Karp string search, and tools that find copied passages of text or code, compare pieces of text by such hashes instead of character by character.
- **Spreadsheets.** Every formula like `=SUM(AB2:AB40)` goes through column-name-to-number conversion, and libraries that write Excel files convert back.
- **Screens and gears.** A 1920 × 1080 screen has aspect ratio 16 : 9, because gcd(1920, 1080) = 120. Two jobs that run every 4 and every 6 hours run together every lcm(4, 6) = 12 hours.
- **Leap-year bugs.** Real outages have come from the leap-year rule. Many Zune music players froze on December 31, 2008, the 366th day of a leap year, and a Windows Azure outage on February 29, 2012 came from code that set a certificate's end date to the same day one year later: February 29, 2013, a date that does not exist. Excel still treats 1900 as a leap year, a bug kept on purpose for compatibility with Lotus 1-2-3.
- **Games and maps.** Collision detection in 2D games first tests the axis-aligned bounding boxes of two objects with this lecture's overlap rule, and only runs a precise test when the boxes overlap. Map search indexes, like the R-tree, do the same with the bounding boxes of shapes on a map.

## Practice

### 1. Two equations by hand

A = [5, 2, 3, 2, 1] holds 1 to 5 with one value repeated and one missing. Find both with the sum and the sum of squares.

<details>
<summary>Answer</summary>

sum(A) = 13 against 15, so r - m = **-2**. The squares add to 25 + 4 + 9 + 4 + 1 = 43 against 55, so r² - m² = **-12**. Then r + m = -12 / -2 = 6, r = (-2 + 6) / 2 = **2** and m = (6 + 2) / 2 = **4**: 2 is repeated, 4 is missing.

</details>

### 2. A remainder digit by digit

Compute 86421 mod 13 one digit at a time. Then: is 86421 divisible by 8? By 3?

<details>
<summary>Answer</summary>

8 → 8; 86 % 13 = **8**; 84 % 13 = **6**; 62 % 13 = **10**; 101 % 13 = **10**. Check: 13 × 6647 = 86411, and 86421 - 86411 = 10. By 8: the last three digits, 421 = 8 × 52 + 5, so **no**. By 3: the digit sum is 21, divisible by 3, so **yes** (86421 = 3 × 28807).

</details>

### 3. One query with prefix remainders

For s = "4732918" and m = 7 the example printed P = [0, 4, 5, 4, 0, 2, 0, 1] and pw = [1, 3, 2, 6, 4, 5, 1, 3]. Compute s[1..3] mod 7 with the formula, and check it directly.

<details>
<summary>Answer</summary>

l = 1, r = 3, three digits: (P[4] - P[1] × pw[3]) mod 7 = (0 - 4 × 6) mod 7 = -24 mod 7 = **4** (Python gives 4; in JavaScript, (-24 % 7 + 7) % 7 = 4). Directly, s[1..3] = 732 = 7 × 104 + 4.

</details>

### 4. Columns both ways

What number is column CB? What is the name of column 705?

<details>
<summary>Answer</summary>

CB = 3 × 26 + 2 = **80**. For 705: 704 = 27 × 26 + 2, so the last letter is C, with 27 left; 26 = 1 × 26 + 0, so A, with 1 left; 0 = 0 × 26 + 0, so A. The name is **AAC**. Check: 1 × 676 + 1 × 26 + 3 = 705.

</details>

### 5. Euclid by hand

Find gcd(252, 198) with Euclid's algorithm, then lcm(252, 198).

<details>
<summary>Answer</summary>

gcd(252, 198) = gcd(198, 54) = gcd(54, 36) = gcd(36, 18) = gcd(18, 0) = **18**. lcm = 252 / 18 × 198 = 14 × 198 = **2772**. Check: 18 × 2772 = 49,896 = 252 × 198.

</details>

### 6. Two pairs of rectangles

Do [1, 1, 5, 4] and [3, 2, 8, 6] overlap, and how much area do they share? And [1, 1, 5, 4] with [5, 1, 9, 4]?

<details>
<summary>Answer</summary>

First pair: x from max(1, 3) = 3 to min(5, 8) = 5, width 2; y from max(1, 2) = 2 to min(4, 6) = 4, height 2. **They overlap, area 4.** Second pair: x from max(1, 5) = 5 to min(5, 9) = 5, width 0. They share the edge x = 5 and nothing more, so **no overlap** (area 0), even though the y ranges overlap fully.

</details>

> [!check]
> - I can find the repeated and the missing number four ways, and say which ones use O(1) memory and which change the array
> - I can explain why the sums give r - m, and why the squares then give r + m
> - I can mark seen values with signs in the array and restore them
> - I can compute a huge number mod b from its digits, and name the shortcuts for 2, 3, 4, 5, 8, 9 and 11
> - I can say when two numbers have the same remainder mod M
> - I can answer "s[l..r] mod m" in O(1) after an O(n) preparation, with the shift by a power of ten
> - I can convert spreadsheet columns both ways, subtracting 1 before each division
> - I can find the smallest join of numbers of equal and of mixed lengths
> - I can run Euclid's algorithm, explain why it works, and compute the LCM without overflow
> - I can decide leap years in the right order, and test rectangles for overlap one axis at a time

## Project: a reconciliation and check-digit toolkit

1. Write all four ways to find the repeated and the missing number. Test them against each other on 1,000 random cases, then time them for n = 10⁶. Measure the extra memory of each with Python's `tracemalloc`.
2. Extend the sums method: two numbers are missing and none repeated. What do the sum and the sum of squares give you now, and how do you finish?
3. Write an IBAN check: move the first four characters to the end, replace each letter by a number (A = 10, ..., Z = 35), and test that the resulting number leaves remainder 1 when divided by 97, without ever converting the whole string to an integer. Try it on the example IBANs in the Wikipedia article on IBANs, then change one digit and see it fail.
4. Write `column_title` and `column_number` and test the round trip for every number from 1 to 10⁶. Then add a function that parses a cell reference like `"XFD1048576"` into a (row, column) pair.
5. Three cron jobs run every a, b and c minutes, all starting at minute 0. When do they first run together again? Fold the LCM over the list, and test with a = 4, b = 6, c = 10.

## Interview questions

> [!interview] "An array should hold 1 to n once each, but one number is repeated and one is missing. Find both in O(n) time and O(1) extra memory."
> Start by naming the O(n)-memory answer, a counting list, then improve. The sum of A minus n(n + 1) / 2 is r - m, and the same for the squares gives r² - m² = (r - m)(r + m), so you get r + m and then both values; mention 64-bit totals. Alternatives: XOR everything with 1..n to get r ^ m, split by its lowest 1 bit, then check which value is in A; or mark index v - 1 negative for each v and restore the signs at the end. Ask whether A may be changed.

> [!interview] "Compute a number with a million digits, given as a string, modulo 10⁹ + 7."
> Go left to right with r = (r × 10 + d) mod m. It works because the remainder of r × 10 + d depends only on the remainder of r, and r never exceeds m, so a 64-bit integer holds every step. O(n) time, O(1) memory. Mention that converting the whole string is slow or refused (Python's default limit is 4,300 digits), and that the same loop with another base is a polynomial hash.

> [!interview] "Write the GCD of two numbers. Why does Euclid's algorithm work, and how fast is it?"
> Replace (a, b) by (b, a mod b) until b is 0; then a is the answer. The pairs (a, b) and (b, a mod b) have exactly the same common divisors, because a mod b = a - qb. Every two steps the larger number at least halves, so it takes O(log min(a, b)) steps. Then the LCM is a / gcd × b, dividing first to avoid overflow. Python has `math.gcd`.

> [!interview] "Given two axis-aligned rectangles, do they overlap? What is the area of the overlap?"
> Treat the axes separately. The x ranges overlap by min(x2, x2') - max(x1, x1') and the y ranges by min(y2, y2') - max(y1, y1'); the rectangles overlap when both are positive, and the area is their product. Ask whether touching edges count. The common bug is testing whether a corner of one lies inside the other, which misses two rectangles crossing like a plus sign.

## Quiz

1. A = [1, 2, 2, 4] should hold 1 to 4. Which number is missing, and what is sum(A) - (1 + 2 + 3 + 4)?
   - A) 3, and 1
   - B) 4, and -1
   - C) 3, and -1
   - D) 2, and 1
2. Which method finds the repeated and the missing number with O(1) extra memory and without ever changing A?
   - A) The sums and the sums of squares
   - B) A counting list
   - C) Sorting A in place
   - D) A set of the values seen
3. Which of these numbers is divisible by 8?
   - A) 1,000,004
   - B) 2,222,222
   - C) 5,000,124
   - D) 3,000,136
4. Which number is the spreadsheet column BA?
   - A) 27
   - B) 53
   - C) 52
   - D) 78
5. What are gcd(48, 18) and lcm(48, 18)?
   - A) 6 and 864
   - B) 3 and 288
   - C) 6 and 144
   - D) 12 and 72
6. Do the rectangles [0, 0, 3, 3] and [3, 0, 5, 2] overlap, when an overlap must have a positive area?
   - A) No: they only share part of an edge
   - B) Yes, with area 2
   - C) Yes, with area 6
   - D) Yes: touching counts as area 0

<details>
<summary>Show Answer Key</summary>

1. **C**: the sum is 9 against 10, so r - m = -1; with r = 2 that makes m = 3.
2. **A**: two running totals, and A is only read. A counting list and a set use O(n) memory, and sorting changes A.
3. **D**: only the last three digits matter, and 136 = 8 × 17. The others end in 004, 222 and 124, none a multiple of 8.
4. **B**: B is 2 and A is 1, so 2 × 26 + 1 = 53.
5. **C**: 48 mod 18 = 12, 18 mod 12 = 6, 12 mod 6 = 0, so the GCD is 6, and the LCM is 48 / 6 × 18 = 144.
6. **A**: the x ranges meet only at x = 3, a width of 0.

</details>

For more practice, take the full quiz set [Arrays and maths: missing numbers, remainders, bases and GCD](/practice/quiz/missing-numbers-remainders-and-gcd/) (16 questions, each with an explanation).

## Glossary

- **Repeated and missing number:** in a list that should hold 1 to n once each, the value that appears twice and the value that does not appear.
- **Array as a hash map:** using index v - 1 to record facts about the value v, for values from 1 to n, for example with the sign of the number stored there.
- **Cyclic sort:** placing every value v at index v - 1 by swaps, so that misplaced values show the duplicates and the gaps.
- **Remainder (mod):** what is left after dividing; a mod b is between 0 and b - 1 for positive b.
- **Horner's rule:** evaluating a number or a polynomial from the most significant digit down, one multiply and one add per digit.
- **Congruent mod M:** leaving the same remainder when divided by M; true exactly when M divides the difference.
- **Prefix remainder:** the number formed by the first i digits, mod m.
- **Rolling hash:** a number computed from a piece of text like a prefix remainder, so pieces can be compared in O(1).
- **Bijective numeration:** a base-k system with digits 1 to k and no zero, like spreadsheet column names.
- **GCD:** the greatest common divisor, the largest number dividing both numbers.
- **LCM:** the least common multiple, the smallest positive number both numbers divide.
- **Euclid's algorithm:** computing the GCD by replacing (a, b) with (b, a mod b) until the remainder is 0.
- **Axis-aligned rectangle:** a rectangle whose sides are parallel to the x and y axes, given by two opposite corners.

## Practice problems for this lecture

The problem map sets these for this lecture's day:

| Problem | Kind | Level | |
|---|---|---|---|
| Excel Column Number | Code | Beginner | [Solve it now](/practice/code/excel-column-number/) |
| Repeat and Missing Number Array | Code | Intermediate | [Solve it now](/practice/code/repeat-and-missing-number-array/) |
| A, B and Modulo | Code | Beginner | [Solve it now](/practice/code/a-b-and-modulo/) |
| Divisibility by 8 | Code | Beginner | [Solve it now](/practice/code/divisibility-by-8/) |
| Concatenate Three Numbers | Code | Beginner | [Solve it now](/practice/code/concatenate-three-numbers/) |
| Find if two rectangles overlap | Code | Beginner | [Solve it now](/practice/code/find-if-two-rectangles-overlap/) |
| Leap year? - III | Code | Beginner | [Solve it now](/practice/code/leap-year-iii/) |
| Least Common Multiple | Code | Beginner | [Solve it now](/practice/code/least-common-multiple/) |
| Mod String | Code | Beginner | [Solve it now](/practice/code/mod-string/) |

Start with Repeat and Missing Number Array: it is the one that rewards trying more than one method. And one more in the style of an online assessment:

| Problem | Level | |
|---|---|---|
| Substring Remainder Queries: 100,000 questions "the number s[l..r] mod m" on a string of 100,000 digits, each answered in O(1) with prefix remainders and powers of ten (online assessment) | Intermediate | [Solve it now](/practice/code/substring-remainder-queries/) |

Take the quiz set as well: [Arrays and maths: missing numbers, remainders, bases and GCD](/practice/quiz/missing-numbers-remainders-and-gcd/) (16 questions).

## Go deeper on the site

- [Bit Manipulation 2](../03-bit-manipulation-2/README.md): the lowest 1 bit and two values without a partner, the core of the XOR method
- [Prefix Sums and Carry Forward 1](../08-prefix-sums-and-carry-forward-1/README.md): the prefix arrays that prefix remainders extend
- [Problems on Arrays](../11-problems-on-arrays/README.md): the previous lecture
- [Basics of Maths 2](../13-basics-of-maths-2/README.md): the next lecture, with the majority element
- [Maths: Modular Arithmetic](../../04-advanced-dsa-1/04-maths-modular-arithmetic/README.md) (lecture 34) and [Maths: GCD](../../04-advanced-dsa-1/05-maths-gcd/README.md) (lecture 35): the same tools in more depth
- Related problems: [Missing Number](/practice/code/missing-number/), [First Missing Positive](/practice/code/first-missing-positive/), [Single Number III](/practice/code/single-number-iii/), [Divisible Subarray Sums](/practice/code/divisible-subarray-sums/) and [Fast Power](/practice/code/fast-power/)
- The [problem map](/practice/problem-map/#lecture-15): this lecture's place in the program

## Further reading & sources

- [Euclidean algorithm](https://en.wikipedia.org/wiki/Euclidean_algorithm) (Wikipedia) - its history, why it works, and how many steps it takes.
- [Horner's method](https://en.wikipedia.org/wiki/Horner%27s_method) (Wikipedia) - evaluating digit by digit, the idea behind `mod_string`.
- [Divisibility rule](https://en.wikipedia.org/wiki/Divisibility_rule) (Wikipedia) - shortcuts for many more divisors, with proofs.
- [Integer string conversion length limitation](https://docs.python.org/3/library/stdtypes.html#int-max-str-digits) (Python documentation) - the 4,300-digit limit on `int()`, and how to change it.
- [Rabin-Karp algorithm](https://en.wikipedia.org/wiki/Rabin%E2%80%93Karp_algorithm) (Wikipedia) - string search with the rolling hash that prefix remainders compute.
- [Bijective numeration](https://en.wikipedia.org/wiki/Bijective_numeration) (Wikipedia) - number systems without a zero digit, spreadsheet columns among them.
- [International Bank Account Number](https://en.wikipedia.org/wiki/International_Bank_Account_Number) (Wikipedia) - the mod-97 check, with worked examples.
- [Leap year problem](https://en.wikipedia.org/wiki/Leap_year_problem) (Wikipedia) - real software failures caused by the leap-year rule.
- [BigInt](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/BigInt) (MDN) - exact integers past 2⁵³ in JavaScript.
- [2D collision detection](https://developer.mozilla.org/en-US/docs/Games/Techniques/2D_collision_detection) (MDN) - the axis-aligned bounding box test in games.

## Next

Previous: [Problems on Arrays](../11-problems-on-arrays/README.md) · Next: [Basics of Maths 2](../13-basics-of-maths-2/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
