# Basics of Maths 2

<!-- hero: maths -->
**Track 02: Problem Solving Foundations 1 · Lecture 16 of 182 · Day 17** · Prerequisites: [Arrays and Maths](../12-arrays-and-maths/README.md) (lecture 15): remainders digit by digit, GCD and LCM; [Number Systems and Bit Manipulation](../02-number-systems-and-bit-manipulation/README.md) (lecture 5): binary and the bits of a number

> [!sixty]
> 1. **Reduce mod m at every step.** Addition, subtraction and multiplication all carry through a modulus, so the numbers stay small; division is the one that does not.
> 2. **A power takes about log₂ e squarings.** `a^e mod m` needs about 60 steps for an exponent near 10¹⁸, not 10¹⁸ multiplications.
> 3. **Find what never changes.** A parity or a remainder that holds at every step must hold at the end too, which is how the colour of the last ball is settled.
> 4. **Pair things up and look at what is left.** A door is toggled once per divisor, so only perfect squares stay open; a majority element is what survives pairing off different values.
> 5. **Shrink the problem by one.** In the circle puzzle, `pos = (pos + k) mod size` carries the answer from a circle of one up to the full circle.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/13-basics-of-maths-2.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

This lecture closes Track 02. It has three parts. First, the rules of arithmetic **mod m**, why so many problems ask for answers mod 1,000,000,007, a power computed in about 60 steps instead of 10¹⁸, and the cycles in the last digits of powers. Second, two counting tricks that need almost no memory: **Boyer-Moore voting** finds a value that fills more than half of a list, and with two candidates one that fills more than a third; and "magic numbers" turn out to be binary in disguise. Third, the **puzzles** interviewers like, each cracked by one idea: doors and divisors, a circle of people, the colour of the last ball, a spider's web, boys and girls, and two water jugs.

After this lecture you will be able to:

- add, subtract and multiply mod m in any language, and say why division is different
- explain why 10⁹ + 7 is the usual modulus, and when JavaScript needs `BigInt`
- compute a^e mod m with about log₂ e squarings, and the last digit of a huge power
- find the majority element in one pass with O(1) memory, and every value above n/3 with two candidates
- read the n-th sum of distinct powers of 5 straight from the bits of n
- solve the doors puzzle by pairing divisors, and the circle puzzle with a formula and with a recurrence
- find an invariant that settles the colour of the last ball, and use expectation for the boys-and-girls puzzle
- decide which amounts two water jugs can measure, using the GCD

> [!key] Four moves solve most of these problems. **Reduce mod m at every step**, so numbers stay small. **Find what never changes** (an invariant), because the end state must have it too. **Pair things up**, and look at what is left without a partner. **Shrink the problem by one** and see how the answer moves. Try small cases by hand or with a quick simulation first: the pattern usually shows itself.

## A story: the follow-up question

An interviewer asks a candidate: "100 doors, all closed. 100 people walk past; person k toggles every k-th door. How many doors end up open?" The candidate writes a double loop, runs it in their head for a few doors, and gets 10. Correct. Then the follow-up: "And for 10¹⁸ doors?"

The loop would run for longer than the universe has existed. What the interviewer wanted was the *reason* the answer is 10, which also answers the follow-up in one line. Puzzles like this test the habit this lecture is about: simulate small cases to see the pattern, then find the structure that explains it, and the structure scales when the loop does not.

## Arithmetic mod m

Lecture 15 took a remainder after every digit of a long number. That works because remainders survive the three operations that build numbers:

| Operation | Rule | Note |
|---|---|---|
| Addition | (a + b) mod m = ((a mod m) + (b mod m)) mod m | The sum of two remainders is below 2m: one more mod |
| Subtraction | (a - b) mod m = ((a mod m) - (b mod m) + m) mod m | Add m so the result is never negative |
| Multiplication | (a × b) mod m = ((a mod m) × (b mod m)) mod m | The product is below m²: mind the integer size |
| Division | Not this way: (12 / 4) mod 8 = 3, but (12 mod 8) / (4 mod 8) = 1 | Needs a modular inverse, in Advanced DSA |

<!-- play: mod-clock -->

````carousel

```python
# Remainders survive +, - and *: reduce the inputs first, or at every
# step, and the final remainder is the same. m = 10**9 + 7.
import math

m = 10**9 + 7
a, b = 123_456_789, 987_654_321
print("(a + b) % m =", (a + b) % m, "=", (a % m + b % m) % m)
print("(a * b) % m =", (a * b) % m, "=", (a % m) * (b % m) % m)

# a - b is negative. Python's % returns 0..m-1; C, Java and JavaScript
# keep the sign of a - b. The fix there: add m, then take % m again.
c_style = int(math.fmod(a - b, m))
print("C-style (a - b) % m =", c_style, "-> add m:", (c_style + m) % m)

# JavaScript numbers are doubles, exact only up to 2**53 (about 9e15).
# The product a * b is near 1.2e17, so a double rounds it:
rounded = int(float(a) * float(b))
print("exact a * b  =", a * b)
print("as a double  =", rounded, "-> % m =", rounded % m, "(wrong)")
print("2**53        =", 2**53)
```

```text
(a + b) % m = 111111103 = 111111103
(a * b) % m = 259106859 = 259106859
C-style (a - b) % m = -864197532 -> add m: 135802475
exact a * b  = 121932631112635269
as a double  = 121932631112635264 -> % m = 259106854 (wrong)
2**53        = 9007199254740992
```

<!-- slide -->

```javascript
// Remainders survive +, - and *: reduce the inputs first, or at every
// step, and the final remainder is the same. m = 10**9 + 7.
const m = 10 ** 9 + 7;
const a = 123456789, b = 987654321;
console.log("(a + b) % m =", (a + b) % m, "=", ((a % m) + (b % m)) % m);
// a * b is past 2**53, so the product is done in BigInt (the n suffix)
const M = BigInt(m), A = BigInt(a), B = BigInt(b);
console.log("(a * b) % m =", String((A * B) % M), "=",
  String(((A % M) * (B % M)) % M));

// a - b is negative. Python's % returns 0..m-1; C, Java and JavaScript
// keep the sign of a - b. The fix there: add m, then take % m again.
const cStyle = (a - b) % m;
console.log("C-style (a - b) % m =", cStyle, "-> add m:", (cStyle + m) % m);

// JavaScript numbers are doubles, exact only up to 2**53 (about 9e15).
// The product a * b is near 1.2e17, so a double rounds it:
const rounded = a * b;
console.log("exact a * b  =", String(A * B));
console.log("as a double  =", String(BigInt(rounded)), "-> % m =",
  rounded % m, "(wrong)");
console.log("2**53        =", 2 ** 53);
```

```text
(a + b) % m = 111111103 = 111111103
(a * b) % m = 259106859 = 259106859
C-style (a - b) % m = -864197532 -> add m: 135802475
exact a * b  = 121932631112635269
as a double  = 121932631112635264 -> % m = 259106854 (wrong)
2**53        = 9007199254740992
```

````

Two language traps show up in that output. **Negative remainders**: Python's `%` always returns 0 to m - 1, but C, Java and JavaScript give `(a - b) % m` the sign of `a - b`, so add m before the final `%`. **Big products**: JavaScript stores numbers as doubles, exact only up to 2⁵³ (about 9 × 10¹⁵). The product of two remainders near 10⁹ is near 10¹⁸, so the double is rounded and the remainder comes out wrong; the JavaScript tab uses `BigInt` for it.

**Why 1,000,000,007?** Problems whose answers are astronomically large (counting paths, arrangements, strings) ask for the answer mod 10⁹ + 7 for three reasons. Every remainder is below 10⁹ + 7, so the sum of two fits in a signed 32-bit integer, and the product of two, about 10¹⁸, fits in a signed 64-bit one (whose limit is about 9.2 × 10¹⁸). It is prime, which makes division possible through inverses. And it is easy to type. 998,244,353 is the other common one, chosen for a different reason that matters in fast polynomial multiplication.

## Fast power

a^e mod m with e = 10¹⁸ cannot be a loop of e multiplications. Write e in binary instead. 13 is 1101, which is 8 + 4 + 1, so 3¹³ = 3⁸ × 3⁴ × 3¹. The powers 3, 3², 3⁴, 3⁸, ... are each the square of the one before, so one squaring per bit makes all of them, and each 1 bit multiplies one of them into the result.

```mermaid
flowchart LR
  A["13 = 1101 in binary"] --> B["13 = 8 + 4 + 1"]
  B --> C["3^13 = 3^8 × 3^4 × 3^1"]
  C --> D["3, 3^2, 3^4, 3^8<br>each the square<br>of the one before"]
```

````carousel

```python
# a**e mod m by repeated squaring. Walk the bits of e from the lowest:
# the base runs through a, a^2, a^4, a^8, ... and every 1 bit of e
# multiplies the current base into the result. O(log e) steps.
def pow_mod(a, e, m, show=False):
    result, base, k = 1 % m, a % m, 1
    while e > 0:
        if e & 1:                       # this bit of e is 1
            result = result * base % m
        if show:
            print(f"  bit {e & 1}: base = {a}^{k} mod {m} = {base},",
                  "result =", result)
        base = base * base % m          # square: a^k becomes a^(2k)
        e, k = e >> 1, 2 * k
    return result

print("3^13 mod 7, with 13 = 1101 in binary:")
r = pow_mod(3, 13, 7, show=True)
print("answer", r, "| check:", 3**13, "=", 3**13 // 7, "* 7 +", 3**13 % 7)

e = 10**18
print("2^(10^18) mod (10^9 + 7) =", pow_mod(2, e, 10**9 + 7),
      "in", e.bit_length(), "steps")
# Python also has it built in: pow(2, e, m). Check on a small case:
print("2^20 mod 1000 matches the plain power:",
      pow_mod(2, 20, 1000) == 2**20 % 1000)
```

```text
3^13 mod 7, with 13 = 1101 in binary:
  bit 1: base = 3^1 mod 7 = 3, result = 3
  bit 0: base = 3^2 mod 7 = 2, result = 3
  bit 1: base = 3^4 mod 7 = 4, result = 5
  bit 1: base = 3^8 mod 7 = 2, result = 3
answer 3 | check: 1594323 = 227760 * 7 + 3
2^(10^18) mod (10^9 + 7) = 719476260 in 60 steps
2^20 mod 1000 matches the plain power: True
```

<!-- slide -->

```javascript
// a**e mod m by repeated squaring. Walk the bits of e from the lowest:
// the base runs through a, a^2, a^4, a^8, ... and every 1 bit of e
// multiplies the current base into the result. O(log e) steps.
// BigInt (the n suffix) keeps products near 10**18 exact.
function powMod(a, e, m, show = false) {
  let result = 1n % m, base = a % m, k = 1n;
  while (e > 0n) {
    if (e & 1n) result = (result * base) % m;    // this bit of e is 1
    if (show) {
      console.log(`  bit ${e & 1n}: base = ${a}^${k} mod ${m} = ${base},`,
        "result =", String(result));
    }
    base = (base * base) % m;          // square: a^k becomes a^(2k)
    e >>= 1n;
    k *= 2n;
  }
  return result;
}

console.log("3^13 mod 7, with 13 = 1101 in binary:");
const r = powMod(3n, 13n, 7n, true);
console.log("answer", String(r), "| check:", 3 ** 13, "=",
  Math.floor(3 ** 13 / 7), "* 7 +", 3 ** 13 % 7);

const e = 10n ** 18n, m = 10n ** 9n + 7n;
console.log("2^(10^18) mod (10^9 + 7) =", String(powMod(2n, e, m)),
  "in", e.toString(2).length, "steps");
// JavaScript has no built-in modular power. Check on a small case:
console.log("2^20 mod 1000 matches the plain power:",
  powMod(2n, 20n, 1000n) === 2n ** 20n % 1000n ? "True" : "False");
```

```text
3^13 mod 7, with 13 = 1101 in binary:
  bit 1: base = 3^1 mod 7 = 3, result = 3
  bit 0: base = 3^2 mod 7 = 2, result = 3
  bit 1: base = 3^4 mod 7 = 4, result = 5
  bit 1: base = 3^8 mod 7 = 2, result = 3
answer 3 | check: 1594323 = 227760 * 7 + 3
2^(10^18) mod (10^9 + 7) = 719476260 in 60 steps
2^20 mod 1000 matches the plain power: True
```

````

That is O(log e) steps: 60 for e = 10¹⁸. Python has it built in as `pow(a, e, m)`; JavaScript does not, so write the loop with `BigInt`. The same idea computes huge Fibonacci numbers, applies a permutation e times, and is at the heart of public-key cryptography such as RSA and Diffie-Hellman, which raise numbers hundreds of digits long to powers just as long, mod m.

### The last digit of a power

The last digit of a product depends only on the last digits of the factors, so the last digit of a^b depends only on the last digit of a. And those last digits run in cycles:

````carousel

```python
# The last digit of a power depends only on the last digit of the base,
# and it repeats with a cycle of length 1, 2 or 4 (all divide 4).
for d in range(10):
    print(d, [pow(d, e, 10) for e in range(1, 9)])

# So only the exponent mod 4 matters, and for an exponent written as a
# string that is its last two digits mod 4 (100 is a multiple of 4).
def last_digit(base, exp):          # decimal strings, exp >= 1
    d = int(base[-1])
    k = int(exp[-2:]) % 4
    return pow(d, k + 4, 10)        # k + 4: the same cycle, never 0^0

print("7^2026 ends in", last_digit("7", "2026"), "| check:",
      pow(7, 2026, 10))
e = "98765432109876543210"
print("2027^" + e, "ends in", last_digit("2027", e), "| check:",
      pow(2027, int(e), 10))
```

```text
0 [0, 0, 0, 0, 0, 0, 0, 0]
1 [1, 1, 1, 1, 1, 1, 1, 1]
2 [2, 4, 8, 6, 2, 4, 8, 6]
3 [3, 9, 7, 1, 3, 9, 7, 1]
4 [4, 6, 4, 6, 4, 6, 4, 6]
5 [5, 5, 5, 5, 5, 5, 5, 5]
6 [6, 6, 6, 6, 6, 6, 6, 6]
7 [7, 9, 3, 1, 7, 9, 3, 1]
8 [8, 4, 2, 6, 8, 4, 2, 6]
9 [9, 1, 9, 1, 9, 1, 9, 1]
7^2026 ends in 9 | check: 9
2027^98765432109876543210 ends in 9 | check: 9
```

<!-- slide -->

```javascript
// The last digit of a power depends only on the last digit of the base,
// and it repeats with a cycle of length 1, 2 or 4 (all divide 4).
const show = (r) => "[" + r.join(", ") + "]";
for (let d = 0; d < 10; d++) {
  const row = [];
  for (let e = 1; e <= 8; e++) row.push(d ** e % 10);
  console.log(d, show(row));
}

// So only the exponent mod 4 matters, and for an exponent written as a
// string that is its last two digits mod 4 (100 is a multiple of 4).
function lastDigit(base, exp) {     // decimal strings, exp >= 1
  const d = Number(base.at(-1));
  const k = Number(exp.slice(-2)) % 4;
  return d ** (k + 4) % 10;         // k + 4: the same cycle, never 0^0
}

// a slow but exact check with BigInt: square-and-multiply mod 10
function powMod(a, e, m) {
  let r = 1n;
  for (a %= m; e > 0n; e >>= 1n, a = (a * a) % m) {
    if (e & 1n) r = (r * a) % m;
  }
  return r;
}
console.log("7^2026 ends in", lastDigit("7", "2026"), "| check:",
  String(powMod(7n, 2026n, 10n)));
const e = "98765432109876543210";
console.log("2027^" + e, "ends in", lastDigit("2027", e), "| check:",
  String(powMod(2027n, BigInt(e), 10n)));
```

```text
0 [0, 0, 0, 0, 0, 0, 0, 0]
1 [1, 1, 1, 1, 1, 1, 1, 1]
2 [2, 4, 8, 6, 2, 4, 8, 6]
3 [3, 9, 7, 1, 3, 9, 7, 1]
4 [4, 6, 4, 6, 4, 6, 4, 6]
5 [5, 5, 5, 5, 5, 5, 5, 5]
6 [6, 6, 6, 6, 6, 6, 6, 6]
7 [7, 9, 3, 1, 7, 9, 3, 1]
8 [8, 4, 2, 6, 8, 4, 2, 6]
9 [9, 1, 9, 1, 9, 1, 9, 1]
7^2026 ends in 9 | check: 9
2027^98765432109876543210 ends in 9 | check: 9
```

````

Every cycle has length 1, 2 or 4, and all three divide 4, so only b mod 4 matters, and b mod 4 is set by the last two digits of b, because 100 is a multiple of 4 (the same rule as the divisibility test for 4 in lecture 15). One detail: when b is a multiple of 4, the right step is the fourth one (2⁴ ends in 6), not b⁰ = 1, which is why the code uses exponent k + 4. [Last Digit of a Power](/practice/code/last-digit-of-a-power/) asks this for numbers with 100,000 digits.

## The majority element: Boyer-Moore voting

A value that appears **more than half** of the time in a list is its majority element. A dictionary of counts finds it with O(n) memory. Boyer-Moore voting does it with two variables. Picture the votes pairing off: each vote for one value is cancelled by one vote for a different value, and both leave. A value with more than half of the votes cannot be fully cancelled, because there are not enough other votes to pair with all its own.

```mermaid
flowchart TD
  V["votes: A B A C A A B<br>A has 4 of 7"] --> P["different votes cancel in pairs:<br>A with B, A with C, A with B"]
  P --> L["left over: one A<br>the only possible majority"]
```

The algorithm keeps a candidate and a count: a vote for the candidate adds 1, any other vote subtracts 1, and when the count is 0 the next vote becomes the new candidate.

````carousel

```python
# Boyer-Moore voting: keep one candidate and a count. A vote for the
# candidate adds 1, any other vote cancels one of its votes, and at 0
# the next vote starts a new candidate. A value that fills more than
# half the list cannot be cancelled away, so it is the one left.
def majority(votes, show=False):
    cand, count = None, 0
    for v in votes:
        if count == 0:
            cand = v                    # start a new candidate
        count += 1 if v == cand else -1
        if show:
            print(f"  vote {v}: candidate {cand}, count {count}")
    # the candidate is only a suspect: count it to be sure
    if votes.count(cand) * 2 > len(votes):
        return cand
    return "none"

print("winner:", majority(list("ABACAAB"), show=True))
print("[1, 2, 3] ->", majority([1, 2, 3]))
print("[5, 5, 1, 1, 5] ->", majority([5, 5, 1, 1, 5]))
```

```text
  vote A: candidate A, count 1
  vote B: candidate A, count 0
  vote A: candidate A, count 1
  vote C: candidate A, count 0
  vote A: candidate A, count 1
  vote A: candidate A, count 2
  vote B: candidate A, count 1
winner: A
[1, 2, 3] -> none
[5, 5, 1, 1, 5] -> 5
```

<!-- slide -->

```javascript
// Boyer-Moore voting: keep one candidate and a count. A vote for the
// candidate adds 1, any other vote cancels one of its votes, and at 0
// the next vote starts a new candidate. A value that fills more than
// half the list cannot be cancelled away, so it is the one left.
function majority(votes, show = false) {
  let cand = null, count = 0;
  for (const v of votes) {
    if (count === 0) cand = v;          // start a new candidate
    count += v === cand ? 1 : -1;
    if (show) console.log(`  vote ${v}: candidate ${cand}, count ${count}`);
  }
  // the candidate is only a suspect: count it to be sure
  const seen = votes.filter((v) => v === cand).length;
  return seen * 2 > votes.length ? cand : "none";
}

console.log("winner:", majority([..."ABACAAB"], true));
console.log("[1, 2, 3] ->", majority([1, 2, 3]));
console.log("[5, 5, 1, 1, 5] ->", majority([5, 5, 1, 1, 5]));
```

```text
  vote A: candidate A, count 1
  vote B: candidate A, count 0
  vote A: candidate A, count 1
  vote C: candidate A, count 0
  vote A: candidate A, count 1
  vote A: candidate A, count 2
  vote B: candidate A, count 1
winner: A
[1, 2, 3] -> none
[5, 5, 1, 1, 5] -> 5
```

````

The last candidate is only a **suspect**. If the list is promised to have a majority, it is the answer; if not, count it in a second pass, because a list like `[1, 2, 3]` leaves a candidate (3) that is no majority. O(n) time, O(1) memory. [Majority Element](/practice/code/majority-element/) promises a majority, so one pass is enough there.

## More than n/3: two candidates

How many values can appear **more than n/3** times? At most two: three of them would need more than n items. So keep **two** candidates with a count each. A value matching a candidate adds a vote; a value that finds an empty slot (count 0) takes it; any other value cancels one vote from **each** candidate, so three different values leave together.

````carousel

```python
# More than n/3 times: at most two values can do that (three of them
# would need more than n items). So keep two candidates. A value that
# matches neither, when both are taken, cancels one vote of each:
# three different values leave together, like a triple of strangers.
def slot(c, n):                         # "-" marks an empty slot
    return f"({'-' if c is None else c}, {n})"

def more_than_third(A, show=False):
    c1, n1, c2, n2 = None, 0, None, 0
    for v in A:
        if v == c1:
            n1 += 1
        elif v == c2:
            n2 += 1
        elif n1 == 0:
            c1, n1 = v, 1
        elif n2 == 0:
            c2, n2 = v, 1
        else:
            n1, n2 = n1 - 1, n2 - 1     # v, c1 and c2 cancel
        if show:
            print(f"  {v}:", slot(c1, n1), slot(c2, n2))
    # candidates are suspects only: count them
    return sorted(c for c in {c1, c2}
                  if c is not None and A.count(c) * 3 > len(A))

A = [3, 1, 3, 2, 1, 3, 1, 2]
print("winners:", more_than_third(A, show=True), "of", len(A), "values")
print([2, 2, 5, 2, 7, 9, 2], "->", more_than_third([2, 2, 5, 2, 7, 9, 2]))
print([1, 2, 3, 4, 5, 6], "->", more_than_third([1, 2, 3, 4, 5, 6]))
```

```text
  3: (3, 1) (-, 0)
  1: (3, 1) (1, 1)
  3: (3, 2) (1, 1)
  2: (3, 1) (1, 0)
  1: (3, 1) (1, 1)
  3: (3, 2) (1, 1)
  1: (3, 2) (1, 2)
  2: (3, 1) (1, 1)
winners: [1, 3] of 8 values
[2, 2, 5, 2, 7, 9, 2] -> [2]
[1, 2, 3, 4, 5, 6] -> []
```

<!-- slide -->

```javascript
// More than n/3 times: at most two values can do that (three of them
// would need more than n items). So keep two candidates. A value that
// matches neither, when both are taken, cancels one vote of each:
// three different values leave together, like a triple of strangers.
const show = (r) => "[" + r.join(", ") + "]";
// "-" marks an empty slot
const slot = (c, n) => `(${c === null ? "-" : c}, ${n})`;

function moreThanThird(A, trace = false) {
  let c1 = null, n1 = 0, c2 = null, n2 = 0;
  for (const v of A) {
    if (v === c1) n1++;
    else if (v === c2) n2++;
    else if (n1 === 0) [c1, n1] = [v, 1];
    else if (n2 === 0) [c2, n2] = [v, 1];
    else [n1, n2] = [n1 - 1, n2 - 1];   // v, c1 and c2 cancel
    if (trace) console.log(`  ${v}:`, slot(c1, n1), slot(c2, n2));
  }
  // candidates are suspects only: count them
  const count = (c) => A.filter((v) => v === c).length;
  return [...new Set([c1, c2])]
    .filter((c) => c !== null && count(c) * 3 > A.length)
    .sort((a, b) => a - b);
}

const A = [3, 1, 3, 2, 1, 3, 1, 2];
console.log("winners:", show(moreThanThird(A, true)), "of", A.length,
  "values");
for (const B of [[2, 2, 5, 2, 7, 9, 2], [1, 2, 3, 4, 5, 6]]) {
  console.log(show(B), "->", show(moreThanThird(B)));
}
```

```text
  3: (3, 1) (-, 0)
  1: (3, 1) (1, 1)
  3: (3, 2) (1, 1)
  2: (3, 1) (1, 0)
  1: (3, 1) (1, 1)
  3: (3, 2) (1, 1)
  1: (3, 2) (1, 2)
  2: (3, 1) (1, 1)
winners: [1, 3] of 8 values
[2, 2, 5, 2, 7, 9, 2] -> [2]
[1, 2, 3, 4, 5, 6] -> []
```

````

Every cancellation removes three different values, at most one of them a copy of any given value, so a value with more than n/3 copies always survives. Again the candidates are suspects: count them in a second pass. The order of the checks matters: test "matches a candidate" before "finds an empty slot", or the same value can end up in both slots. [N/3 Repeat Number](/practice/code/n-3-repeat-number/) asks for this, and returns the smaller value when two qualify.

The general rule: to find every value above n/k, keep k - 1 candidates. This is the **Misra-Gries** algorithm, used to find "heavy hitters" in data streams too large to store.

## Magic numbers: binary in disguise

A **magic number** is a sum of distinct powers of 5, using 5 = 5¹ and up: 5, 25, 30 (25 + 5), 125, 130, ... Which is the n-th? Listing them all in order would be slow. But choosing a magic number is a yes/no choice per power, just as writing a number in binary is a 0/1 choice per position. And the order matches too: a higher power of 5 is bigger than all lower powers together (5 + 25 + 125 = 155 < 625), exactly as a higher bit outweighs all lower bits. So **read the bits of n as the choices**: bit i set means "use 5^(i + 1)".

````carousel

```python
# Magic numbers are sums of distinct powers 5, 25, 125, ... (5^1 and
# up). Building one is a yes/no choice per power, and so is writing a
# number in binary. So the n-th magic number is n's bits read as
# digits in base 5: bit i of n says "use 5^(i + 1)".
def nth_magic(n):
    total, power = 0, 5
    while n > 0:
        if n & 1:
            total += power
        n >>= 1
        power *= 5
    return total

print("first ten:", [nth_magic(n) for n in range(1, 11)])
print(f"n = 13 = {13:b} in binary -> 5 + 125 + 625 =", nth_magic(13))
print("n = 1000 ->", nth_magic(1000))

# Check against brute force: every subset of six powers, sorted.
powers = [5**i for i in range(1, 7)]
sums = sorted(sum(p for i, p in enumerate(powers) if mask >> i & 1)
              for mask in range(1, 64))
print("matches the 63 sorted subset sums:",
      sums == [nth_magic(n) for n in range(1, 64)])
```

```text
first ten: [5, 25, 30, 125, 130, 150, 155, 625, 630, 650]
n = 13 = 1101 in binary -> 5 + 125 + 625 = 755
n = 1000 -> 12203750
matches the 63 sorted subset sums: True
```

<!-- slide -->

```javascript
// Magic numbers are sums of distinct powers 5, 25, 125, ... (5^1 and
// up). Building one is a yes/no choice per power, and so is writing a
// number in binary. So the n-th magic number is n's bits read as
// digits in base 5: bit i of n says "use 5^(i + 1)".
const show = (r) => "[" + r.join(", ") + "]";
function nthMagic(n) {
  let total = 0, power = 5;
  while (n > 0) {
    if (n & 1) total += power;
    n >>= 1;
    power *= 5;
  }
  return total;
}

const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
console.log("first ten:", show(range(1, 11).map(nthMagic)));
console.log(`n = 13 = ${(13).toString(2)} in binary -> 5 + 125 + 625 =`,
  nthMagic(13));
console.log("n = 1000 ->", nthMagic(1000));

// Check against brute force: every subset of six powers, sorted.
const powers = range(1, 7).map((i) => 5 ** i);
const sums = range(1, 64)
  .map((mask) => powers.reduce((t, p, i) => t + (mask >> i & 1 ? p : 0), 0))
  .sort((a, b) => a - b);
console.log("matches the 63 sorted subset sums:",
  sums.every((s, i) => s === nthMagic(i + 1)) ? "True" : "False");
```

```text
first ten: [5, 25, 30, 125, 130, 150, 155, 625, 630, 650]
n = 13 = 1101 in binary -> 5 + 125 + 625 = 755
n = 1000 -> 12203750
matches the 63 sorted subset sums: True
```

````

O(log n) steps. [Find nth Magic Number](/practice/code/find-nth-magic-number/) asks for exactly this, for n up to 10⁹. The same idea, "the bits of n as a set of choices", lists all subsets of a set, and returns in the recursion lectures.

## Interview puzzles

Puzzle collections tell some of these puzzles in more than one version; the versions below are common ones. For each, the point is the idea, so try it yourself before reading on.

### Monkeys and doors

The story's puzzle: n closed doors, and monkey k toggles every door whose number is a multiple of k. Follow **one door** instead of one monkey. Door 12 is toggled by monkeys 1, 2, 3, 4, 6 and 12, one for each divisor of 12. An even number of toggles leaves it closed.

Divisors come in **pairs**: 1 with 12, 2 with 6, 3 with 4. So every number has an even number of divisors, except when a divisor pairs with itself: 6 × 6 = 36. Only perfect squares have an odd number of divisors, so the open doors are 1, 4, 9, 16, ..., and their number is ⌊√n⌋.

<!-- play: doors -->

````carousel

```python
# 100 closed doors. Monkey k walks past and toggles every k-th door:
# k, 2k, 3k, ... Door d is toggled once for each divisor of d.
import math

n = 100
is_open = [False] * (n + 1)
for k in range(1, n + 1):
    for d in range(k, n + 1, k):
        is_open[d] = not is_open[d]
open_doors = [d for d in range(1, n + 1) if is_open[d]]
print("open:", open_doors)
print("count:", len(open_doors), "= isqrt(100) =", math.isqrt(n))

# Divisors come in pairs i and d / i. Only a square has a divisor that
# pairs with itself (6 * 6 = 36), so only squares have an odd count.
for d in (12, 36):
    divs = [i for i in range(1, d + 1) if d % i == 0]
    print(d, "has divisors", divs, "->", len(divs), "toggles")
```

```text
open: [1, 4, 9, 16, 25, 36, 49, 64, 81, 100]
count: 10 = isqrt(100) = 10
12 has divisors [1, 2, 3, 4, 6, 12] -> 6 toggles
36 has divisors [1, 2, 3, 4, 6, 9, 12, 18, 36] -> 9 toggles
```

<!-- slide -->

```javascript
// 100 closed doors. Monkey k walks past and toggles every k-th door:
// k, 2k, 3k, ... Door d is toggled once for each divisor of d.
const show = (r) => "[" + r.join(", ") + "]";
const n = 100;
const isOpen = new Array(n + 1).fill(false);
for (let k = 1; k <= n; k++) {
  for (let d = k; d <= n; d += k) isOpen[d] = !isOpen[d];
}
const openDoors = [];
for (let d = 1; d <= n; d++) if (isOpen[d]) openDoors.push(d);
console.log("open:", show(openDoors));
console.log("count:", openDoors.length, "= isqrt(100) =",
  Math.floor(Math.sqrt(n)));

// Divisors come in pairs i and d / i. Only a square has a divisor that
// pairs with itself (6 * 6 = 36), so only squares have an odd count.
for (const d of [12, 36]) {
  const divs = [];
  for (let i = 1; i <= d; i++) if (d % i === 0) divs.push(i);
  console.log(d, "has divisors", show(divs), "->", divs.length, "toggles");
}
```

```text
open: [1, 4, 9, 16, 25, 36, 49, 64, 81, 100]
count: 10 = isqrt(100) = 10
12 has divisors [1, 2, 3, 4, 6, 12] -> 6 toggles
36 has divisors [1, 2, 3, 4, 6, 9, 12, 18, 36] -> 9 toggles
```

````

For 10¹⁸ doors the answer is 10⁹, from an exact integer square root (`math.isqrt` in Python). Not `int(n ** 0.5)`: a float has 53 bits of precision, and for n = 10¹⁸ - 1 it rounds up to exactly 10⁹, one too many. [Count the Open Doors](/practice/code/count-the-open-doors/) checks that case.

### 100 people in a circle

n people stand in a circle, numbered 1 to n. Counting from person 1, every second person leaves (2, 4, 6, ...), round and round, until one is left. This is the **Josephus problem**, named after the historian Flavius Josephus. For 100 people, who survives?

Simulating small circles shows the pattern: the survivor is 1 whenever n is a power of 2, and goes up by 2 for every person after it. The reason: if n = 2^a, every lap removes exactly half, the count starts at person 1 every lap, and person 1 is never counted second. For n = 2^a + L, after L people have left (2, 4, ..., 2L), 2^a people remain and the count starts at person 2L + 1, who therefore survives. For 100 = 64 + 36, that is 2 × 36 + 1 = **73**.

For **any** k there is no such simple formula, but there is a recurrence. Number the seats from 0. In a circle of size people, once the first person (seat k - 1) leaves, the rest form a circle of size - 1 that starts at seat k. So the survivor's seat moves by k, wrapped around: survivor(size) = (survivor(size - 1) + k) mod size, starting from survivor(1) = 0.

```mermaid
flowchart LR
  S1["1 person<br>seat 0 survives"] -- "+ k, mod 2" --> S2["2 people"]
  S2 -- "+ k, mod 3" --> S3["3 people"]
  S3 -- "+ k, mod 4" --> S4["..."]
  S4 -- "+ k, mod n" --> SN["n people<br>answer = seat + 1"]
```

<!-- play: josephus -->

````carousel

```python
# n people stand in a circle, numbered 1..n. Counting starts at person
# 1, and every k-th person counted leaves. Who is left at the end?
def simulate(n, k):
    people, i = list(range(1, n + 1)), 0
    while len(people) > 1:
        i = (i + k - 1) % len(people)   # k - 1 steps from the last gap
        people.pop(i)
    return people[0]

# k = 2: write n = 2^a + L with 0 <= L < 2^a. After L people leave,
# 2^a remain and the count starts at person 2L + 1, who then survives.
def survivor2(n):
    top = 1 << (n.bit_length() - 1)     # the largest power of 2 <= n
    return 2 * (n - top) + 1

print("simulated:", [simulate(n, 2) for n in range(1, 17)])
print("formula:  ", [survivor2(n) for n in range(1, 17)])
print("100 people:", simulate(100, 2), survivor2(100),
      f"(100 = 64 + 36; {100:b} -> {survivor2(100):b})")

# Any k: once the first person leaves, the circle of n - 1 starts k
# places further on, so the answer moves by k, wrapped mod the size.
def survivor(n, k):
    pos = 0                             # 0-based answer for 1 person
    for size in range(2, n + 1):
        pos = (pos + k) % size
    return pos + 1

print("n = 7, k = 3:", simulate(7, 3), survivor(7, 3))
print("n = 41, k = 3:", simulate(41, 3), survivor(41, 3))
```

```text
simulated: [1, 1, 3, 1, 3, 5, 7, 1, 3, 5, 7, 9, 11, 13, 15, 1]
formula:   [1, 1, 3, 1, 3, 5, 7, 1, 3, 5, 7, 9, 11, 13, 15, 1]
100 people: 73 73 (100 = 64 + 36; 1100100 -> 1001001)
n = 7, k = 3: 4 4
n = 41, k = 3: 31 31
```

<!-- slide -->

```javascript
// n people stand in a circle, numbered 1..n. Counting starts at person
// 1, and every k-th person counted leaves. Who is left at the end?
const show = (r) => "[" + r.join(", ") + "]";
function simulate(n, k) {
  const people = Array.from({ length: n }, (_, i) => i + 1);
  let i = 0;
  while (people.length > 1) {
    i = (i + k - 1) % people.length;    // k - 1 steps from the last gap
    people.splice(i, 1);
  }
  return people[0];
}

// k = 2: write n = 2^a + L with 0 <= L < 2^a. After L people leave,
// 2^a remain and the count starts at person 2L + 1, who then survives.
function survivor2(n) {
  const top = 2 ** (n.toString(2).length - 1);  // largest power of 2 <= n
  return 2 * (n - top) + 1;
}

const ns = Array.from({ length: 16 }, (_, i) => i + 1);
console.log("simulated:", show(ns.map((n) => simulate(n, 2))));
console.log("formula:  ", show(ns.map(survivor2)));
console.log("100 people:", simulate(100, 2), survivor2(100),
  `(100 = 64 + 36; ${(100).toString(2)} -> ${survivor2(100).toString(2)})`);

// Any k: once the first person leaves, the circle of n - 1 starts k
// places further on, so the answer moves by k, wrapped mod the size.
function survivor(n, k) {
  let pos = 0;                          // 0-based answer for 1 person
  for (let size = 2; size <= n; size++) pos = (pos + k) % size;
  return pos + 1;
}

console.log("n = 7, k = 3:", simulate(7, 3), survivor(7, 3));
console.log("n = 41, k = 3:", simulate(41, 3), survivor(41, 3));
```

```text
simulated: [1, 1, 3, 1, 3, 5, 7, 1, 3, 5, 7, 9, 11, 13, 15, 1]
formula:   [1, 1, 3, 1, 3, 5, 7, 1, 3, 5, 7, 9, 11, 13, 15, 1]
100 people: 73 73 (100 = 64 + 36; 1100100 -> 1001001)
n = 7, k = 3: 4 4
n = 41, k = 3: 31 31
```

````

Both answers agree with the simulation. The recurrence is O(n) time and O(1) memory for any k, where a simulation that removes people from a list is O(n²). That is the online-assessment problem of this lecture: [Last One Standing](/practice/code/last-one-standing/), with a million people and k up to a billion.

### The colour of the last ball

**Version I.** A bag holds white and black balls. Take out two. If they are the same colour, put in a black ball (there is a supply). If they are different, put the white one back. Every move removes one ball from the bag, so eventually one is left. Which colour is it?

You cannot try every order by hand, so look for something that **never changes**. Count the whites: two whites out means 2 fewer whites; two blacks out, or one of each, means the whites stay the same. So the number of whites changes by 0 or 2: its **parity** (odd or even) never changes.

```mermaid
flowchart TD
  M{"take out two balls"} -- "two whites" --> W["whites - 2"]
  M -- "two blacks" --> B["whites unchanged"]
  M -- "one of each" --> X["whites unchanged"]
  W --> I["the number of whites<br>stays odd or stays even"]
  B --> I
  X --> I
```

If the whites start odd, they can never reach 0, so the last ball is white. If they start even, they can never be 1, so the last ball is black. The code tries every order of moves and confirms it:

````carousel

```python
# Version I: a bag of white and black balls. Take out two. Same colour:
# put in one black. Different: put the white one back. Try EVERY order
# of moves, and collect the colours the last ball can have.
def last_ball(w, b):
    finals, seen, todo = set(), {(w, b)}, [(w, b)]
    while todo:
        w, b = todo.pop()
        if w + b == 1:
            finals.add("white" if w else "black")
        moves = []
        if w >= 2:
            moves.append((w - 2, b + 1))    # two whites out, a black in
        # two blacks, or one of each: either way one black is lost
        if b >= 1 and w + b >= 2:
            moves.append((w, b - 1))
        for s in moves:
            if s not in seen:
                seen.add(s)
                todo.append(s)
    return " or ".join(sorted(finals))

for w, b in [(13, 20), (12, 20), (1, 50), (50, 1)]:
    print(f"{w} white, {b} black: last ball {last_ball(w, b)}")

# Version II: red, green, blue. Take out two of different colours and
# put in two of the third colour. Can every ball become one colour?
def one_colour_possible(start):
    seen, todo = {start}, [start]
    while todo:
        s = todo.pop()
        if sorted(s)[1] == 0:           # two colours are gone
            return True
        for i, j in [(0, 1), (0, 2), (1, 2)]:
            if s[i] and s[j]:
                t = list(s)
                t[i], t[j] = t[i] - 1, t[j] - 1
                t[3 - i - j] += 2           # the third colour gains two
                t = tuple(t)
                if t not in seen:
                    seen.add(t)
                    todo.append(t)
    return False

for start in [(13, 15, 17), (13, 16, 16), (4, 7, 10)]:
    print(start, "mod 3:", [c % 3 for c in start], "-> one colour:",
          one_colour_possible(start))
```

```text
13 white, 20 black: last ball white
12 white, 20 black: last ball black
1 white, 50 black: last ball white
50 white, 1 black: last ball black
(13, 15, 17) mod 3: [1, 0, 2] -> one colour: False
(13, 16, 16) mod 3: [1, 1, 1] -> one colour: True
(4, 7, 10) mod 3: [1, 1, 1] -> one colour: True
```

<!-- slide -->

```javascript
// Version I: a bag of white and black balls. Take out two. Same colour:
// put in one black. Different: put the white one back. Try EVERY order
// of moves, and collect the colours the last ball can have.
function lastBall(w, b) {
  const finals = new Set(), seen = new Set([`${w},${b}`]);
  const todo = [[w, b]];
  while (todo.length) {
    [w, b] = todo.pop();
    if (w + b === 1) finals.add(w ? "white" : "black");
    const moves = [];
    if (w >= 2) moves.push([w - 2, b + 1]);   // two whites out, a black in
    // two blacks, or one of each: either way one black is lost
    if (b >= 1 && w + b >= 2) moves.push([w, b - 1]);
    for (const s of moves) {
      if (!seen.has(String(s))) {
        seen.add(String(s));
        todo.push(s);
      }
    }
  }
  return [...finals].sort().join(" or ");
}

for (const [w, b] of [[13, 20], [12, 20], [1, 50], [50, 1]]) {
  console.log(`${w} white, ${b} black: last ball ${lastBall(w, b)}`);
}

// Version II: red, green, blue. Take out two of different colours and
// put in two of the third colour. Can every ball become one colour?
function oneColourPossible(start) {
  const seen = new Set([String(start)]), todo = [start];
  while (todo.length) {
    const s = todo.pop();
    if ([...s].sort((a, b) => a - b)[1] === 0) return "True";  // two gone
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
      if (s[i] && s[j]) {
        const t = [...s];
        t[i] -= 1;
        t[j] -= 1;
        t[3 - i - j] += 2;                // the third colour gains two
        if (!seen.has(String(t))) {
          seen.add(String(t));
          todo.push(t);
        }
      }
    }
  }
  return "False";
}

for (const start of [[13, 15, 17], [13, 16, 16], [4, 7, 10]]) {
  console.log(`(${start.join(", ")}) mod 3: [${start.map((c) => c % 3)
    .join(", ")}] -> one colour:`, oneColourPossible(start));
}
```

```text
13 white, 20 black: last ball white
12 white, 20 black: last ball black
1 white, 50 black: last ball white
50 white, 1 black: last ball black
(13, 15, 17) mod 3: [1, 0, 2] -> one colour: False
(13, 16, 16) mod 3: [1, 1, 1] -> one colour: True
(4, 7, 10) mod 3: [1, 1, 1] -> one colour: True
```

````

**Version II.** Red, green and blue balls; take out two of **different** colours and put in two of the third colour. Can every ball end up the same colour? Each move changes the three counts by -1, -1 and +2, so the difference between any two counts changes by 0 or ±3: the counts' **remainders mod 3** keep their differences. "All one colour" means two counts are 0, which have equal remainders. So if the three remainders start all different, as for 13, 15 and 17 (1, 0 and 2), it can never happen. The search in the second half of the output agrees.

This is the general method for puzzles about repeated moves: find a quantity the moves preserve (a parity, a remainder, a sum), and compare it at the start with what the end would need.

### The spider's web

A spider spins a web that **doubles** in size every day, and it covers the window on day 30. On which day was the window half covered? Day 29, not day 15: doubling means the last day does half of all the work. And two such spiders, starting together, whose webs together double every day? Two webs start at twice the size of one, which is where one web is after one day. So they are always a day ahead, and finish on day 29.

The lesson is about exponential growth: anything that doubles is tiny for most of its life and huge at the end. Doubling is also why fast power takes log₂ e steps and why binary search needs only about 30 looks in a billion items.

### Boys and girls

In a country every family keeps having children until its first boy, then stops. Each birth is a boy or a girl with equal chance. Are there more boys or girls?

Every family has exactly one boy, and some families have many girls, so it seems the girls should win. But **every birth is still a fair coin flip**, whatever rule decides whether the family tries again, so half of all births are boys. Per family: 1 boy, and girls 1/2 + 1/4 + 1/8 + ... = 1 on average.

````carousel

```python
# Every family has children until its first boy, then stops. Are boys
# now more common? Simulate 100,000 families. The random numbers come
# from a tiny generator written out here (Park-Miller), so Python and
# JavaScript draw exactly the same ones. A draw below 2^30 is a boy.
seed = 2026

def next_child():
    global seed
    seed = seed * 16807 % 2147483647    # 2^31 - 1, a prime
    return "boy" if seed < 2**30 else "girl"

births, boys_born = [0] * 40, [0] * 40  # per round: 1st child, 2nd, ...
for family in range(100_000):
    rnd = 0
    while True:
        births[rnd] += 1
        if next_child() == "boy":
            boys_born[rnd] += 1
            break
        rnd += 1

for rnd in range(5):
    print(f"child {rnd + 1}: {births[rnd]:6} born, {boys_born[rnd]:6} boys")
boys, girls = sum(boys_born), sum(births) - sum(boys_born)
print("boys", boys, " girls", girls, " girls per 1000 boys:",
      girls * 1000 // boys)
```

```text
child 1: 100000 born,  49746 boys
child 2:  50254 born,  25002 boys
child 3:  25252 born,  12566 boys
child 4:  12686 born,   6388 boys
child 5:   6298 born,   3110 boys
boys 100000  girls 100844  girls per 1000 boys: 1008
```

<!-- slide -->

```javascript
// Every family has children until its first boy, then stops. Are boys
// now more common? Simulate 100,000 families. The random numbers come
// from a tiny generator written out here (Park-Miller), so Python and
// JavaScript draw exactly the same ones. A draw below 2^30 is a boy.
let seed = 2026;
function nextChild() {
  seed = (seed * 16807) % 2147483647;  // 2^31 - 1, a prime
  return seed < 2 ** 30 ? "boy" : "girl";
}

// per round: 1st child, 2nd, ...
const births = new Array(40).fill(0), boysBorn = new Array(40).fill(0);
for (let family = 0; family < 100000; family++) {
  let rnd = 0;
  while (true) {
    births[rnd] += 1;
    if (nextChild() === "boy") {
      boysBorn[rnd] += 1;
      break;
    }
    rnd += 1;
  }
}

for (let rnd = 0; rnd < 5; rnd++) {
  console.log(`child ${rnd + 1}: ${String(births[rnd]).padStart(6)} born,`,
    `${String(boysBorn[rnd]).padStart(6)} boys`);
}
const sum = (r) => r.reduce((t, x) => t + x, 0);
const boys = sum(boysBorn), girls = sum(births) - boys;
console.log("boys", boys, " girls", girls, " girls per 1000 boys:",
  Math.floor((girls * 1000) / boys));
```

```text
child 1: 100000 born,  49746 boys
child 2:  50254 born,  25002 boys
child 3:  25252 born,  12566 boys
child 4:  12686 born,   6388 boys
child 5:   6298 born,   3110 boys
boys 100000  girls 100844  girls per 1000 boys: 1008
```

````

Each round of births is close to half boys, and the totals come out about even. The generator is written out in the code (a Park-Miller generator, with x → 16807x mod (2³¹ - 1)) so that the Python and JavaScript tabs draw exactly the same numbers; normally you would use `random`. Real birth statistics show slightly more boys, about 105 for every 100 girls, for biological reasons, not because of any stopping rule.

### Bonus: two water jugs

A 3-litre jug and a 5-litre jug, a tap and a drain. Measure exactly 4 litres.

| Step | 3-litre jug | 5-litre jug |
|---|---|---|
| Fill the 5 | 0 | 5 |
| Pour the 5 into the 3 | 3 | 2 |
| Empty the 3 | 0 | 2 |
| Pour the 5 into the 3 | 2 | 0 |
| Fill the 5 | 2 | 5 |
| Pour the 5 into the 3 until it is full | 3 | 4 |

Which amounts can jugs of a and b litres measure at all? Every pour, fill or empty keeps the total a multiple of gcd(a, b), so an amount t is possible only if gcd(a, b) divides t (and t fits in the larger jug). With 6 and 9 litres you can never get 4, because every amount stays a multiple of 3. And when gcd(a, b) does divide t, it can always be done: this is **Bézout's identity**, which says gcd(a, b) can be written as ax + by for whole numbers x and y. The GCD itself comes back in [Maths: GCD](../../04-advanced-dsa-1/05-maths-gcd/README.md) (lecture 35).

## How to attack a puzzle

| Move | Ask | Cracked here |
|---|---|---|
| Try small cases | What happens for n = 1, 2, 3, ..., 16? | The circle: powers of 2 |
| Follow one item | What happens to one door, one ball, one birth? | Doors, boys and girls |
| Pair things up | What is left without a partner? | Doors (divisors), voting (cancelled votes) |
| Find an invariant | What do the moves never change? | Both ball puzzles, water jugs |
| Shrink by one | How does the answer for n follow from n - 1? | The circle, any k |
| Change the representation | Is this binary, or a remainder, in disguise? | Magic numbers, last digits |

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Subtracting mod m in C, Java, JavaScript | `((a - b) % m + m) % m` | Trust `%` to be non-negative |
| Multiplying remainders near 10⁹ in JavaScript | `BigInt`, or keep m below about 9 × 10⁷ | `a * b % m` with plain numbers |
| Dividing mod m | A modular inverse (Advanced DSA) | Divide the remainders |
| a^e mod m for a big e | Square and multiply over the bits of e | A loop of e multiplications |
| Last digit of a^b | Exponent (b mod 4) + 4 | Exponent b mod 4: a multiple of 4 gives d⁰ = 1 |
| Majority without a promise | Count the candidate in a second pass | Return the last candidate |
| More than n/3 | Check "matches" before "empty slot" | Let one value fill both slots |
| "More than n/3" | `3 * count > n` | `count >= n / 3` |
| Magic numbers | Bits of n, weights 5, 25, 125, ... | Start the weights at 5⁰ = 1 |
| Square root of a big integer | `math.isqrt(n)` | `int(n ** 0.5)` near 10¹⁸ |
| The circle, k = 2 | 2L + 1 with n = 2^a + L | Simulate a million people |
| The circle, any k | pos = (pos + k) % size, size = 2..n, then + 1 | `% n` at every step, or forget the + 1 |
| A puzzle about repeated moves | Look for an invariant | Try orders by hand |

## Cheat sheet

| When you see | Think |
|---|---|
| "Answer mod 10⁹ + 7" | Reduce after every + and ×; 64-bit products |
| a^e mod m | Square and multiply, O(log e) |
| Last digit of a power | Cycle of length 1, 2 or 4: b mod 4 |
| Value in more than half | Boyer-Moore: candidate + count, then verify |
| Value in more than n/k | k - 1 candidates (Misra-Gries), then verify |
| Sums of distinct powers in order | The bits of n choose the powers |
| Toggled by every divisor | Only perfect squares: ⌊√n⌋ |
| Every second person leaves | n = 2^a + L: survivor 2L + 1 |
| Every k-th person leaves | pos = (pos + k) mod size, growing the circle |
| Moves that never change something | Parity or a remainder decides the end |
| Doubling every day | Half done the day before the end |
| A stopping rule on fair coin flips | The ratio stays 1 : 1 |
| Jugs of a and b litres | Only multiples of gcd(a, b) |

## Real-world examples

- **Hashing and checksums.** Hash tables, string hashes and checksums all reduce mod a number at every step, and the moduli are often primes for the same reasons as 10⁹ + 7.
- **Cryptography.** RSA and Diffie-Hellman key exchange raise numbers hundreds of digits long to powers just as long, mod m. Square-and-multiply, and its elliptic-curve cousin double-and-add, is what makes setting up a secure web connection fast enough to go unnoticed.
- **Heavy hitters.** Network monitoring finds the "top talkers" (the addresses sending the most traffic) in streams far too large to store, with a small, fixed set of counters: Misra-Gries, the n/k version of voting, and its relatives such as Space-Saving.
- **Elections and replicas.** Consensus protocols such as Raft and Paxos treat a value as decided once more than half of the replicas have accepted it. Two different majorities of the same group always share a member, the same counting fact that makes a Boyer-Moore majority unique.
- **Round robin and token rings.** Moving "k places further on, wrapped around the size of the ring" is the everyday step of round-robin schedulers, circular buffers and load balancers, the step inside the Josephus recurrence.
- **Exponential growth.** The spider's web is the shape of compound interest, viral spread and bacteria in a dish: most of the growth happens at the very end.
- **Invariants in software.** Proving a loop correct, or that a game can never reach a certain state, uses exactly the reasoning of the ball puzzles: find what each step preserves.

## Practice

### 1. Mod by hand

Compute (47 × 38 + 15) mod 9 by reducing first, then check against the full value. Then compute (20 - 33) mod 7 the way JavaScript would, and fix it.

<details>
<summary>Answer</summary>

47 mod 9 = 2, 38 mod 9 = 2, 15 mod 9 = 6: (2 × 2 + 6) mod 9 = 10 mod 9 = **1**. Full: 47 × 38 + 15 = 1801 = 9 × 200 + 1. In JavaScript, (20 - 33) % 7 = -13 % 7 = **-6**; add 7 and take % 7 again: **1**, which is what Python gives directly (-13 = 7 × (-2) + 1).

</details>

### 2. Fast power by hand

Compute 2^21 mod 11 with square-and-multiply. Write 21 in binary and list the squares.

<details>
<summary>Answer</summary>

21 = 10101 = 16 + 4 + 1. The squares mod 11: 2¹ = 2, 2² = 4, 2⁴ = 16 mod 11 = 5, 2⁸ = 25 mod 11 = 3, 2¹⁶ = 9. Multiply the ones for bits 1, 4 and 16: 2 × 5 × 9 = 90 = 11 × 8 + 2, so **2**. Check: 2²¹ = 2,097,152 = 11 × 190,650 + 2.

</details>

### 3. Voting by hand

Run Boyer-Moore voting on [4, 7, 4, 4, 7, 7, 7]. What is the candidate after each vote, and is the last one a majority? Then run the n/3 version on [5, 1, 5, 2, 1, 3, 1, 5].

<details>
<summary>Answer</summary>

Candidates and counts: 4 (1), 4 (0), 4 (1), 4 (2), 4 (1), 4 (0), 7 (1). The candidate is **7**, and it appears 4 times out of 7, more than 3.5: **a majority**. For the n/3 version (n = 8, so more than 2.67 copies are needed): 5 and 1 end as the candidates, and both appear 3 times, so **both qualify**: [1, 5].

</details>

### 4. Doors and circles

How many of 1,000 doors end open? In a circle of 41 people where every second person leaves, who survives?

<details>
<summary>Answer</summary>

The squares up to 1,000: 1² to 31² (31² = 961, 32² = 1,024), so **31** doors. For 41 = 32 + 9, the survivor is 2 × 9 + 1 = **19**. (The 41 people of the classic story are counted in threes, which leaves person 31 instead.)

</details>

### 5. The last ball

Under Version I, what is the last ball for 100 white and 7 black? For 15 white and 0 black? Under Version II, can (5, 5, 5) end all one colour?

<details>
<summary>Answer</summary>

100 whites is even, so the whites can never become exactly 1: the last ball is **black**. With 15 whites and no blacks, the first move takes two whites and adds a black; the whites stay odd, so the last ball is **white**. For (5, 5, 5), all remainders are equal, so the invariant allows it, and it can be done: take red and green five times to get (0, 0, 15), **yes**.

</details>

### 6. Jugs and magic numbers

Can jugs of 4 and 6 litres measure exactly 5 litres? Exactly 2? What is the 11th magic number?

<details>
<summary>Answer</summary>

gcd(4, 6) = 2. 5 is not a multiple of 2, so **no**; 2 is, so **yes** (fill the 6, pour into the 4: 2 litres stay in the 6). 11 is 1011 in binary: 5 + 25 + 625 = **655**.

</details>

> [!check]
> - I can add, subtract and multiply mod m, and fix negative remainders in languages whose `%` keeps the sign
> - I can say why 10⁹ + 7 is used, and when JavaScript needs `BigInt`
> - I can compute a^e mod m in O(log e) steps, and the last digit of a power with a 100,000-digit exponent
> - I can run Boyer-Moore voting, explain why a majority survives, and say when the second pass is needed
> - I can find every value above n/3 with two candidates, and above n/k with k - 1
> - I can turn n into the n-th sum of distinct powers of 5
> - I can explain why only square-numbered doors stay open, and count them exactly
> - I can find the survivor of a circle for k = 2 with a formula and for any k with a recurrence
> - I can use an invariant (parity, a remainder) to settle a puzzle about repeated moves
> - I can explain the spider's web, the boys-and-girls ratio and which amounts two jugs can measure

## Project: a puzzle lab

1. Write `pow_mod`, test it against Python's `pow(a, e, m)` on 10,000 random cases, and count its multiplications for e = 10¹⁸.
2. Write `heavy_hitters(stream, k)` with k - 1 counters (Misra-Gries) and a second pass. Feed it a million simulated web requests in which three pages get 20%, 15% and 12% of the traffic, and find every page above 10%.
3. Write a brute-force explorer for "bag" puzzles: given a starting state and a list of moves, find every reachable end state. Use it to check Version I and Version II for every start up to 20 balls of each colour, and print the invariant next to each result.
4. Write `last_survivor(n, k)` and the list simulation, check they agree for all n and k up to 50, then time both for n = 10⁴, 10⁵ and 10⁶.
5. Simulate the boys-and-girls country with a rule of your own (stop after two boys, or at most four children) and see whether any stopping rule changes the ratio. Explain the result.

## Interview questions

> [!interview] "Find the element that appears more than half of the time, in O(n) time and O(1) space."
> Boyer-Moore voting: keep a candidate and a count; a matching vote adds 1, a different vote subtracts 1, and at 0 the next vote becomes the candidate. A majority cannot be cancelled away, because it has more votes than all the others together. If a majority is not guaranteed, verify the candidate with a second counting pass. Follow-up: for more than n/3, keep two candidates, since at most two values can qualify.

> [!interview] "Compute x^n mod m for n up to 10¹⁸."
> Square and multiply: go through the bits of n, squaring the base each step and multiplying it into the result when the bit is 1. O(log n) multiplications, about 60 here, and reduce mod m after each one so every number stays below m². Mention 64-bit overflow when m is near 10⁹ (products near 10¹⁸ still fit), `BigInt` in JavaScript, and Python's built-in `pow(x, n, m)`.

> [!interview] "100 doors and 100 people; person k toggles every k-th door. Which doors stay open?"
> Door d is toggled once per divisor of d. Divisors pair up as i and d / i, so the count is even unless d is a perfect square, where √d pairs with itself. So the open doors are the squares: 1, 4, ..., 100, ten of them, and ⌊√n⌋ for n doors. Use an exact integer square root for big n.

> [!interview] "n people in a circle, every k-th person is eliminated. Who survives?"
> The Josephus problem. For any k: with 0-based seats, survivor(1) = 0 and survivor(size) = (survivor(size - 1) + k) mod size, because after the first elimination the remaining circle starts k seats further on. O(n) time, O(1) memory; add 1 for 1-based numbering. For k = 2 there is a closed form: write n = 2^a + L, and the survivor is 2L + 1.

## Quiz

1. What does -10 % 4 give in JavaScript, and what is the remainder from 0 to 3?
   - A) 2, and 2
   - B) -2, and 2
   - C) -2, and -2
   - D) 2, and -2
2. About how many multiplications does fast power need for a^(2³⁰) mod m?
   - A) About 30
   - B) About 2³⁰
   - C) About 1,000
   - D) Exactly 1
3. What is the last digit of 8^100?
   - A) 8
   - B) 4
   - C) 2
   - D) 6
4. Boyer-Moore voting ends with candidate 3 on a list with no promise of a majority. What next?
   - A) Return 3
   - B) Run the voting again backwards
   - C) Count the 3s and return it only if they are more than half
   - D) Sort the list
5. How many of 200 doors are open after 200 monkeys?
   - A) 20
   - B) 100
   - C) 14
   - D) 15
6. A bag has 6 white and 9 black balls, under Version I's rules. What is the last ball?
   - A) White
   - B) Black
   - C) It depends on the order
   - D) There is no last ball

<details>
<summary>Show Answer Key</summary>

1. **B**: JavaScript keeps the sign of -10, so -2; adding 4 gives 2, which is what Python's `-10 % 4` returns.
2. **A**: one squaring per bit of the exponent, and 2³⁰ has 31 bits; with a single 1 bit, there is only one multiplication into the result.
3. **D**: the cycle of 8 is 8, 4, 2, 6, and 100 is a multiple of 4, so the fourth step: 6.
4. **C**: the last candidate is only a suspect when no majority is promised.
5. **C**: the squares up to 200 are 1² to 14² (14² = 196, 15² = 225).
6. **B**: 6 whites is even, and the number of whites keeps its parity, so it can never be 1.

</details>

For more practice, take the full quiz set [Basics of maths 2: modular arithmetic, voting and puzzles](/practice/quiz/modular-arithmetic-voting-and-puzzles/) (16 questions, each with an explanation).

## Glossary

- **Modulus:** the number m that remainders are taken by, as in "mod 10⁹ + 7".
- **Modular inverse:** a number that undoes multiplication by b mod m; it exists when b and m share no factor, and makes division mod m possible.
- **Square and multiply (fast power):** computing a^e with one squaring per bit of e and one multiplication per 1 bit.
- **Majority element:** a value that appears more than half of the time.
- **Boyer-Moore voting:** finding a majority with one candidate and one count, cancelling different votes in pairs.
- **Misra-Gries:** the generalization with k - 1 counters, which keeps every value appearing more than n/k times.
- **Heavy hitter:** a value that appears often in a data stream.
- **Josephus problem:** finding the last person left in a circle where every k-th person is removed.
- **Invariant:** a quantity that the allowed moves never change, such as the parity of a count.
- **Parity:** whether a whole number is odd or even.
- **Perfect square:** a number that is a whole number times itself, such as 36 = 6 × 6.
- **Bézout's identity:** gcd(a, b) can be written as ax + by for some whole numbers x and y.

## Practice problems for this lecture

The problem map sets these for this lecture's day. Six of them are puzzles, solved in this lecture and asked again in the quiz set:

| Problem | Kind | Level | |
|---|---|---|---|
| Monkeys and Doors | Puzzle | Beginner | Solved above; as code: [Count the Open Doors](/practice/code/count-the-open-doors/) |
| 100 People in a Circle | Puzzle | Beginner | Solved above; as code: [Last One Standing](/practice/code/last-one-standing/) |
| Color of the last ball | Puzzle | Beginner | Solved above (Version I), and in the quiz set |
| Color of the last ball II | Puzzle | Beginner | Solved above (Version II), and in the quiz set |
| Spider's Web | Puzzle | Beginner | Solved above, and in the quiz set |
| Ratio of Boys and Girls | Puzzle | Beginner | Solved above, and in the quiz set |
| Majority Element | Code | Beginner | [Solve it now](/practice/code/majority-element/) |
| N/3 Repeat Number | Code | Intermediate | [Solve it now](/practice/code/n-3-repeat-number/) |
| Find nth Magic Number | Code | Beginner | [Solve it now](/practice/code/find-nth-magic-number/) |

Two more turn this lecture's ideas into code: [Count the Open Doors](/practice/code/count-the-open-doors/) (Beginner), with up to 10¹⁸ doors, and [Last Digit of a Power](/practice/code/last-digit-of-a-power/) (Intermediate), with 100,000-digit numbers. And one in the style of an online assessment:

| Problem | Level | |
|---|---|---|
| Last One Standing: the survivor of a circle of up to a million people when every k-th leaves, for k up to a billion, where removing people one by one is far too slow (online assessment) | Intermediate | [Solve it now](/practice/code/last-one-standing/) |

Take the quiz set as well: [Basics of maths 2: modular arithmetic, voting and puzzles](/practice/quiz/modular-arithmetic-voting-and-puzzles/) (16 questions).

## Go deeper on the site

- [Arrays and Maths](../12-arrays-and-maths/README.md): the previous lecture, with remainders digit by digit, GCD and LCM
- [Number Systems and Bit Manipulation](../02-number-systems-and-bit-manipulation/README.md): binary, which fast power and magic numbers read
- [Maths: Modular Arithmetic](../../04-advanced-dsa-1/04-maths-modular-arithmetic/README.md) (lecture 34): the properties of mod and fast exponentiation, in more depth
- [Maths: GCD](../../04-advanced-dsa-1/05-maths-gcd/README.md) (lecture 35): Euclid's algorithm, and the GCD of a whole array
- [Track: Problem Solving Foundations 2](../../03-problem-solving-foundations-2/README.md): the next track, starting with sorting
- Related problems: [Fast Power](/practice/code/fast-power/), [Integer Square Root](/practice/code/integer-square-root/), [Count Factors](/practice/code/count-factors/), [Top K Frequent Elements](/practice/code/top-k-frequent-elements/) and [Count-Min Sketch](/practice/code/count-min-sketch/)
- The [problem map](/practice/problem-map/#lecture-16): this lecture's place in the program

## Further reading & sources

- [Modular arithmetic](https://en.wikipedia.org/wiki/Modular_arithmetic) (Wikipedia) - the rules, congruences and inverses.
- [Modular exponentiation](https://en.wikipedia.org/wiki/Modular_exponentiation) (Wikipedia) - square and multiply, and its use in cryptography.
- [pow](https://docs.python.org/3/library/functions.html#pow) (Python documentation) - the built-in three-argument modular power.
- [MJRTY: a fast majority vote algorithm](https://www.cs.utexas.edu/~moore/best-ideas/mjrty/) (J Strother Moore, University of Texas) - the voting algorithm explained by one of its authors, with a step-by-step demo.
- [Boyer-Moore majority vote algorithm](https://en.wikipedia.org/wiki/Boyer%E2%80%93Moore_majority_vote_algorithm) (Wikipedia) - the algorithm, its correctness and its history.
- [Misra-Gries heavy hitters algorithm](https://en.wikipedia.org/wiki/Misra%E2%80%93Gries_heavy_hitters_algorithm) (Wikipedia) - the n/k version for data streams.
- [Moser-de Bruijn sequence](https://en.wikipedia.org/wiki/Moser%E2%80%93de_Bruijn_sequence) (Wikipedia) - sums of distinct powers of 4, the same idea as magic numbers.
- [Josephus problem](https://en.wikipedia.org/wiki/Josephus_problem) (Wikipedia) - the history, the k = 2 formula and the recurrence.
- [Invariant (mathematics)](https://en.wikipedia.org/wiki/Invariant_(mathematics)) (Wikipedia) - invariants in puzzles and proofs.
- [Water pouring puzzle](https://en.wikipedia.org/wiki/Water_pouring_puzzle) (Wikipedia) - jug puzzles, and [Bézout's identity](https://en.wikipedia.org/wiki/B%C3%A9zout%27s_identity) behind them.
- [Human sex ratio](https://en.wikipedia.org/wiki/Human_sex_ratio) (Wikipedia) - real ratios at birth, about 1.05 boys per girl worldwide.
- [Lehmer random number generator](https://en.wikipedia.org/wiki/Lehmer_random_number_generator) (Wikipedia) - the family of the Park-Miller generator used in the simulation.

## Next

Previous: [Arrays and Maths](../12-arrays-and-maths/README.md) · Next: [Track: Problem Solving Foundations 2](../../03-problem-solving-foundations-2/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
