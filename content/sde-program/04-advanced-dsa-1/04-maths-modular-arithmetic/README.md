# Maths: Modular Arithmetic

<!-- hero: maths -->
**Track 04: Advanced DSA 1 · Lecture 34 of 182 · Day 35** · Prerequisites: [Basics of Maths 2](../../02-problem-solving-foundations-1/13-basics-of-maths-2/README.md) (lecture 16): the rules for adding, subtracting and multiplying remainders, and fast power; [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md) (lecture 15): remainders of long numbers; [Prefix Sums and Carry Forward 2](../../02-problem-solving-foundations-1/09-prefix-sums-and-carry-forward-2/README.md) (lecture 12): counting subarrays by pairing prefixes

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/04-maths-modular-arithmetic.pdf) (7 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **`A % M == B % M` exactly when M divides `A - B`,** so the largest such M is `|A - B|`: one step instead of up to 10⁹ tries.
> 2. **To divide mod a prime p, multiply by the inverse.** The inverse of b is `b^(p - 2) % p` (Fermat), by fast power: the inverse of 3 mod 13 is 9, so 5 / 3 mod 13 = 5 × 9 % 13 = 6.
> 3. **An exponent can be reduced mod p - 1:** `A^e ≡ A^(e % (p - 1))`. So `A^(B!) % (10⁹ + 7)` for B = 100,000 needs the remainder of B! (kept small at every step), and not the 456,574 digits of B! itself.
> 4. **Count pairs by remainder:** a pair sums to a multiple of M when the remainders add to 0 or M. Carry a count of each remainder and 4,999,950,000 pairs become one pass.
> 5. **One cell can hold two values:** store `old + n * new`, read the old one with `% n` and the new one with `// n`. That rearranges `a[i] = a[a[i]]` in place.

## Roadmap

[Basics of Maths 2](../../02-problem-solving-foundations-1/13-basics-of-maths-2/README.md) gave the rules of remainders: they survive addition, subtraction and multiplication, and fast power makes huge exponents cheap. It ended on a gap: **division** does not work on remainders. This lecture fills the gap with the modular inverse, and then uses what remainders make possible: a huge exponent reduced to a small one, pairs counted by their remainders, and a cell that holds two values at once.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The day has seven problems in the problem map. [A, B and Modulo](/practice/code/a-b-and-modulo/) and [Implement Power Function](/practice/code/implement-power-function/) are on the site already, from the lectures on arrays and maths and on recursion. Four are new: Prime Modulo Inverse, Very Large Power, Pair Sum divisible by M and Rearrange Array. **Count of divisors** is set on this day and on the day of the primes; it needs the sieve of the lecture after next, and it comes with that lecture. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- say when two numbers leave the same remainder, and find the largest modulus for which they do
- divide mod a prime with the modular inverse, and say why `b^(p - 2)` is the inverse
- reduce a huge exponent mod `p - 1`, and know when that is allowed
- count the pairs with a sum divisible by M from remainder counts, including the remainders that pair with themselves
- keep two values in one cell with `% n` and `// n`
- say what each of these costs, and what removes the waste

> [!key] Remainders support +, − and ×; division needs the modular inverse `b^(p - 2)` when the modulus p is prime, by Fermat's little theorem and fast power. The same theorem lets an exponent be taken mod `p - 1`. Two numbers leave the same remainder mod M exactly when M divides their difference. A sum is divisible by M when the remainders add to 0 or M, so counting remainders counts the pairs in one pass; and a cell that holds `old + n * new` keeps two values at once, read back with `% n` and `// n`.

## A puzzle: dividing on a clock

A clock has 13 hours, numbered 0 to 12. (It is made up, to show an idea.) You can add on it, subtract on it and multiply on it, and always get an hour. Can you divide? What is 5 ÷ 3?

Division is the undoing of multiplication: 5 ÷ 3 is the hour x with 3 × x equal to 5 on this clock. Try the hours: 3 × 1 = 3, 3 × 2 = 6, 3 × 3 = 9, 3 × 4 = 12, 3 × 5 = 15 = 2, 3 × 6 = 18 = **5**. So 5 ÷ 3 = 6 on the 13-hour clock. The rest of the lecture is about finding such an x without trying every hour, when the clock has a billion hours.

## Equal remainders

[A, B and Modulo](/practice/code/a-b-and-modulo/) asks for the largest whole number M with `A % M == B % M`.

### By hand

For A = 10 and B = 3, which is the largest M for which the two leave the same remainder?

<details>
<summary>Answer</summary>

**M = 7**: 10 % 7 = 3 and 3 % 7 = 3. A larger M, such as 8, gives 2 and 3; M = 10 gives 0 and 3.

</details>

### Step 1: try every M from the top

Try M from the larger of the two numbers down to 1, and stop at the first that leaves the same remainder.

````carousel

```python
# Step 1, the slow way: the largest M with A % M == B % M. Try M from
# the larger of the two numbers down to 1, and stop at the first M that
# leaves the same remainder. We count the values of M tried.
def largest_modulus_slow(a, b):
    tried = 0
    for m in range(max(a, b), 0, -1):
        tried += 1
        if a % m == b % m:
            return m, tried
    return 1, tried


for a, b in [(1, 2), (5, 10), (10, 3), (100, 99)]:
    print(f"A = {a}, B = {b}: M, tried = {largest_modulus_slow(a, b)}")
print("A = 10^9, B = 10^9 - 1: the answer is 1, after 10^9 tries")
```

```text
A = 1, B = 2: M, tried = (1, 2)
A = 5, B = 10: M, tried = (5, 6)
A = 10, B = 3: M, tried = (7, 4)
A = 100, B = 99: M, tried = (1, 100)
A = 10^9, B = 10^9 - 1: the answer is 1, after 10^9 tries
```

<!-- slide -->

```javascript
// Step 1, the slow way: the largest M with A % M == B % M. Try M from
// the larger of the two numbers down to 1, and stop at the first M that
// leaves the same remainder. We count the values of M tried.
function largestModulusSlow(a, b) {
  let tried = 0;
  for (let m = Math.max(a, b); m >= 1; m--) {
    tried += 1;
    if (a % m === b % m) return [m, tried];
  }
  return [1, tried];
}

for (const [a, b] of [[1, 2], [5, 10], [10, 3], [100, 99]]) {
  const [m, tried] = largestModulusSlow(a, b);
  console.log(`A = ${a}, B = ${b}: M, tried = (${m}, ${tried})`);
}
console.log("A = 10^9, B = 10^9 - 1: the answer is 1, after 10^9 tries");
```

```text
A = 1, B = 2: M, tried = (1, 2)
A = 5, B = 10: M, tried = (5, 6)
A = 10, B = 3: M, tried = (7, 4)
A = 100, B = 99: M, tried = (1, 100)
A = 10^9, B = 10^9 - 1: the answer is 1, after 10^9 tries
```

````

It is right, and its cost depends on the answer: 7 values for (10, 3), but for A = 10⁹ and B = 10⁹ − 1 the answer is 1, found after a billion tries.

### Step 2: the difference

`A % M == B % M` means that A and B sit the same distance past a multiple of M, so their **difference** is a multiple of M: M divides `A - B`. The largest divisor of `|A - B|` is `|A - B|` itself.

````carousel

```python
# Step 2, the finished version: A % M == B % M exactly when M divides
# A - B (the two numbers sit the same distance past a multiple of M).
# The largest divisor of |A - B| is |A - B| itself. Step 1 is the check.
def largest_modulus(a, b):
    return abs(a - b)


def largest_modulus_slow(a, b):
    for m in range(max(a, b), 0, -1):
        if a % m == b % m:
            return m


for a, b in [(1, 2), (5, 10), (10, 3), (100, 99)]:
    print(f"A = {a}, B = {b}: M = {largest_modulus(a, b)}")
print("A = 10^9, B = 10^9 - 1:", largest_modulus(10**9, 10**9 - 1))
same = all(largest_modulus(a, b) == largest_modulus_slow(a, b)
           for a in range(1, 41) for b in range(1, 41) if a != b)
print("same as step 1 for every A, B from 1 to 40:", same)
```

```text
A = 1, B = 2: M = 1
A = 5, B = 10: M = 5
A = 10, B = 3: M = 7
A = 100, B = 99: M = 1
A = 10^9, B = 10^9 - 1: 1
same as step 1 for every A, B from 1 to 40: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: A % M == B % M exactly when M divides
// A - B (the two numbers sit the same distance past a multiple of M).
// The largest divisor of |A - B| is |A - B| itself. Step 1 is the check.
const largestModulus = (a, b) => Math.abs(a - b);

function largestModulusSlow(a, b) {
  for (let m = Math.max(a, b); m >= 1; m--) {
    if (a % m === b % m) return m;
  }
  return 1;
}

for (const [a, b] of [[1, 2], [5, 10], [10, 3], [100, 99]]) {
  console.log(`A = ${a}, B = ${b}: M = ${largestModulus(a, b)}`);
}
const big = largestModulus(10 ** 9, 10 ** 9 - 1);
console.log("A = 10^9, B = 10^9 - 1:", big);
let same = true;
for (let a = 1; a <= 40; a++) {
  for (let b = 1; b <= 40; b++) {
    if (a !== b && largestModulus(a, b) !== largestModulusSlow(a, b)) {
      same = false;
    }
  }
}
console.log("same as step 1 for every A, B from 1 to 40:",
  same ? "True" : "False");
```

```text
A = 1, B = 2: M = 1
A = 5, B = 10: M = 5
A = 10, B = 3: M = 7
A = 100, B = 99: M = 1
A = 10^9, B = 10^9 - 1: 1
same as step 1 for every A, B from 1 to 40: True
```

````

The answers are the same, and the last line checks every pair of numbers from 1 to 40. One subtraction, whatever the numbers are.

## Dividing mod a prime

On the clock of the puzzle, 5 ÷ 3 was the hour x with 3x = 5. The way to find it for a big modulus is to find the **inverse** of 3: the number `inv` with `3 × inv = 1`. Then 5 ÷ 3 is `5 × inv`, because `3 × (5 × inv) = 5 × (3 × inv) = 5 × 1`. Wikipedia defines the modular multiplicative inverse of a as an integer x such that the product ax is congruent to 1 modulo m, and notes that it exists exactly when a and m are coprime. With a prime modulus p, every number from 1 to p - 1 has one.

### By hand

What is the inverse of 4 mod 11? And what is 7 ÷ 4 mod 11?

<details>
<summary>Answer</summary>

4 × 3 = 12 = 1 + 11, so the inverse of 4 is **3**. Then 7 ÷ 4 = 7 × 3 = 21 = 10 mod 11, so **10**. Check: 4 × 10 = 40 = 7 + 33.

</details>

### Step 1: try every x

````carousel

```python
# Step 1, the slow way: division mod a prime p. a / b does not work on
# remainders, but a * x does, so look for the inverse of b: the x with
# b * x % p == 1. Try x = 1, 2, 3, ... and count the tries.
def inverse_slow(b, p):
    for x in range(1, p):
        if b * x % p == 1:
            return x, x
    return None, p - 1


p = 13
print("inverses mod 13 (value, tries):")
for b in range(1, p):
    print(f"  {b:2d}: {inverse_slow(b, p)}")
print("division: 5 / 3 mod 13 =", 5 * inverse_slow(3, p)[0] % p)
print("mod 10^9 + 7 it could take 10^9 tries for one inverse")
```

```text
inverses mod 13 (value, tries):
   1: (1, 1)
   2: (7, 7)
   3: (9, 9)
   4: (10, 10)
   5: (8, 8)
   6: (11, 11)
   7: (2, 2)
   8: (5, 5)
   9: (3, 3)
  10: (4, 4)
  11: (6, 6)
  12: (12, 12)
division: 5 / 3 mod 13 = 6
mod 10^9 + 7 it could take 10^9 tries for one inverse
```

<!-- slide -->

```javascript
// Step 1, the slow way: division mod a prime p. a / b does not work on
// remainders, but a * x does, so look for the inverse of b: the x with
// b * x % p == 1. Try x = 1, 2, 3, ... and count the tries.
function inverseSlow(b, p) {
  for (let x = 1; x < p; x++) {
    if ((b * x) % p === 1) return [x, x];
  }
  return [null, p - 1];
}

const p = 13;
console.log("inverses mod 13 (value, tries):");
for (let b = 1; b < p; b++) {
  const found = inverseSlow(b, p).join(", ");
  console.log(`  ${String(b).padStart(2)}: (${found})`);
}
const three = inverseSlow(3, p)[0];
console.log("division: 5 / 3 mod 13 =", (5 * three) % p);
console.log("mod 10^9 + 7 it could take 10^9 tries for one inverse");
```

```text
inverses mod 13 (value, tries):
   1: (1, 1)
   2: (7, 7)
   3: (9, 9)
   4: (10, 10)
   5: (8, 8)
   6: (11, 11)
   7: (2, 2)
   8: (5, 5)
   9: (3, 3)
  10: (4, 4)
  11: (6, 6)
  12: (12, 12)
division: 5 / 3 mod 13 = 6
mod 10^9 + 7 it could take 10^9 tries for one inverse
```

````

The table shows the inverse of each hour of the 13-hour clock and the number of tries it took (the same number: it stops at the answer). The inverse of 3 is 9, so 5 ÷ 3 = 5 × 9 = 45 = 6 mod 13, as the puzzle found. The cost is the last line: mod 10⁹ + 7, one inverse can take a billion tries.

### Step 2: Fermat's little theorem

Wikipedia states Fermat's little theorem for a prime p and a number a that p does not divide: `a^(p - 1) ≡ 1 (mod p)`. So `b × b^(p - 2) = b^(p - 1) ≡ 1`, and **the inverse of b is `b^(p - 2) % p`**. Fast power from [Basics of Maths 2](../../02-problem-solving-foundations-1/13-basics-of-maths-2/README.md) computes it in about log₂ p steps: 30 squarings for 10⁹ + 7.

````carousel

```python
# Step 2, the finished version: Fermat's little theorem says that for a
# prime p and b not a multiple of p, b^(p - 1) % p == 1. So b * b^(p - 2)
# is 1 mod p: the inverse of b is b^(p - 2), by fast power, in log p
# steps. Step 1 is the check.
def pow_mod(a, e, m):
    result, base = 1 % m, a % m
    while e > 0:
        if e & 1:
            result = result * base % m
        base = base * base % m
        e >>= 1
    return result


def inverse(b, p):
    return pow_mod(b, p - 2, p)


def inverse_slow(b, p):
    for x in range(1, p):
        if b * x % p == 1:
            return x


p = 13
print("inverses mod 13:", [inverse(b, p) for b in range(1, p)])
print("division: 5 / 3 mod 13 =", 5 * inverse(3, p) % p)
P = 10**9 + 7
print("mod 10^9 + 7: inverse of 2 =", inverse(2, P),
      " inverse of 10^9 =", inverse(10**9, P))
print("100 / 7 mod 10^9 + 7 =", 100 * inverse(7, P) % P,
      " back again:", 100 * inverse(7, P) % P * 7 % P)
same = all(inverse(b, q) == inverse_slow(b, q)
           for q in (2, 3, 13, 101, 1009) for b in range(1, q))
print("same as step 1 for every b below 2, 3, 13, 101 and 1009:", same)
```

```text
inverses mod 13: [1, 7, 9, 10, 8, 11, 2, 5, 3, 4, 6, 12]
division: 5 / 3 mod 13 = 6
mod 10^9 + 7: inverse of 2 = 500000004  inverse of 10^9 = 857142863
100 / 7 mod 10^9 + 7 = 285714302  back again: 100
same as step 1 for every b below 2, 3, 13, 101 and 1009: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: Fermat's little theorem says that for a
// prime p and b not a multiple of p, b^(p - 1) % p == 1. So b * b^(p - 2)
// is 1 mod p: the inverse of b is b^(p - 2), by fast power, in log p
// steps. Step 1 is the check. (BigInt: the products reach 10^18.)
function powMod(a, e, m) {
  let result = 1n % m, base = a % m;
  while (e > 0n) {
    if (e & 1n) result = (result * base) % m;
    base = (base * base) % m;
    e >>= 1n;
  }
  return result;
}

const inverse = (b, p) => powMod(BigInt(b), BigInt(p) - 2n, BigInt(p));

function inverseSlow(b, p) {
  for (let x = 1; x < p; x++) if ((b * x) % p === 1) return x;
  return null;
}

const p = 13;
const all = Array.from({ length: p - 1 },
  (_, i) => String(inverse(i + 1, p)));
console.log("inverses mod 13:", "[" + all.join(", ") + "]");
console.log("division: 5 / 3 mod 13 =", String((5n * inverse(3, p)) % 13n));
const P = 10 ** 9 + 7;
console.log("mod 10^9 + 7: inverse of 2 =", String(inverse(2, P)),
  " inverse of 10^9 =", String(inverse(10 ** 9, P)));
const q7 = (100n * inverse(7, P)) % BigInt(P);
console.log("100 / 7 mod 10^9 + 7 =", String(q7),
  " back again:", String((q7 * 7n) % BigInt(P)));
let same = true;
for (const q of [2, 3, 13, 101, 1009]) {
  for (let b = 1; b < q; b++) {
    if (Number(inverse(b, q)) !== inverseSlow(b, q)) same = false;
  }
}
console.log("same as step 1 for every b below 2, 3, 13, 101 and 1009:",
  same ? "True" : "False");
```

```text
inverses mod 13: [1, 7, 9, 10, 8, 11, 2, 5, 3, 4, 6, 12]
division: 5 / 3 mod 13 = 6
mod 10^9 + 7: inverse of 2 = 500000004  inverse of 10^9 = 857142863
100 / 7 mod 10^9 + 7 = 285714302  back again: 100
same as step 1 for every b below 2, 3, 13, 101 and 1009: True
```

````

The table is the one of step 1: 1, 7, 9, 10, 8, 11, 2, 5, 3, 4, 6, 12. Modulo 10⁹ + 7 the inverse of 2 is 500,000,004 (it is half of 10⁹ + 8), and 100 ÷ 7 = 285,714,302, which times 7 gives 100 back. The check is step 1 for every number below 2, 3, 13, 101 and 1009. (JavaScript uses `BigInt` here, because the products reach 10¹⁸.)

Two limits. The formula needs a **prime** modulus: for the modulus 9, `2^7 % 9` is 2 and not 1, though the inverse of 2 mod 9 exists (it is 5). For a modulus that is not prime, the inverse comes from Euclid's algorithm in the next lecture. And the inverse of a multiple of p does not exist: 0 has no inverse, on any clock.

## A huge exponent

[Very Large Power](/practice/code/very-large-power/) asks for `A^(B!) % (10⁹ + 7)`: A to the power of the **factorial** of B, for A and B up to 10⁵. Fast power handles an exponent of 10¹⁸ in 60 steps, but 100,000! has hundreds of thousands of digits.

### By hand

What is `2^(3!) % 1000000007`? And what is 3^(5!) mod 7, using what Fermat says?

<details>
<summary>Answer</summary>

3! = 6, so 2⁶ = **64**. For 3^(5!) mod 7: 5! = 120, and 7 is prime, so 3⁶ ≡ 1 mod 7 and the exponent can be taken mod 6: 120 mod 6 = 0, so 3^120 ≡ 3⁰ = **1**.

</details>

### Step 1: work out B! exactly

Compute the exponent as an exact number, then use fast power on it.

````carousel

```python
# Step 1, the slow way: A^(B!) mod p for p = 10^9 + 7. Work out the
# exponent B! exactly, then use fast power on it. It is right, but B!
# is an enormous number. We count its digits.
import math

P = 10**9 + 7


def pow_mod(a, e, m):
    result, base = 1 % m, a % m
    while e > 0:
        if e & 1:
            result = result * base % m
        base = base * base % m
        e >>= 1
    return result


def very_large_power_slow(a, b):
    e = math.factorial(b)
    return pow_mod(a, e, P), len(str(e))


for a, b in [(2, 3), (3, 5), (5, 10), (7, 1000)]:
    value, digits = very_large_power_slow(a, b)
    print(f"A = {a}, B = {b}: {value}  (digits in B!: {digits})")
digits = 0.0
for k in range(2, 100001):
    digits += math.log10(k)
print("B = 100000: B! has about", int(digits) + 1, "digits")
```

```text
A = 2, B = 3: 64  (digits in B!: 1)
A = 3, B = 5: 924095353  (digits in B!: 3)
A = 5, B = 10: 411468350  (digits in B!: 7)
A = 7, B = 1000: 854913233  (digits in B!: 2568)
B = 100000: B! has about 456574 digits
```

<!-- slide -->

```javascript
// Step 1, the slow way: A^(B!) mod p for p = 10^9 + 7. Work out the
// exponent B! exactly, then use fast power on it. It is right, but B!
// is an enormous number. We count its digits.
const P = 10n ** 9n + 7n;

function powMod(a, e, m) {
  let result = 1n % m, base = a % m;
  while (e > 0n) {
    if (e & 1n) result = (result * base) % m;
    base = (base * base) % m;
    e >>= 1n;
  }
  return result;
}

function veryLargePowerSlow(a, b) {
  let e = 1n;
  for (let k = 2n; k <= BigInt(b); k++) e *= k;
  return [powMod(BigInt(a), e, P), String(e).length];
}

for (const [a, b] of [[2, 3], [3, 5], [5, 10], [7, 1000]]) {
  const [value, digits] = veryLargePowerSlow(a, b);
  console.log(`A = ${a}, B = ${b}: ${value}  (digits in B!: ${digits})`);
}
let digits = 0;
for (let k = 2; k <= 100000; k++) digits += Math.log10(k);
console.log("B = 100000: B! has about", Math.floor(digits) + 1, "digits");
```

```text
A = 2, B = 3: 64  (digits in B!: 1)
A = 3, B = 5: 924095353  (digits in B!: 3)
A = 5, B = 10: 411468350  (digits in B!: 7)
A = 7, B = 1000: 854913233  (digits in B!: 2568)
B = 100000: B! has about 456574 digits
```

````

It is right, and the table shows what it costs: B = 1,000 already has 2,568 digits, and for B = 100,000 the exponent has about **456,574** digits, each step of fast power then works on a number that long.

### Step 2: take the exponent mod p - 1

Fermat says `A^(p - 1) ≡ 1`, so every block of p - 1 factors of A can be dropped: **`A^e ≡ A^(e % (p - 1))`** (for A not a multiple of p, which holds here since A ≤ 10⁵). So only `B! % (p - 1)` is needed, and that is kept small by taking the remainder after every multiplication.

````carousel

```python
# Step 2, the finished version: Fermat says A^(p - 1) % p == 1 when p is
# a prime that does not divide A. So the exponent can be taken mod p - 1:
# A^e is the same as A^(e % (p - 1)). Work out B! % (p - 1) by keeping
# the remainder at every step, and use fast power on that small number.
P = 10**9 + 7


def pow_mod(a, e, m):
    result, base = 1 % m, a % m
    while e > 0:
        if e & 1:
            result = result * base % m
        base = base * base % m
        e >>= 1
    return result


def very_large_power(a, b):
    e = 1
    for k in range(2, b + 1):
        e = e * k % (P - 1)         # B! mod (p - 1), never large
    return pow_mod(a, e, P)


def very_large_power_slow(a, b):
    import math
    return pow_mod(a, math.factorial(b), P)


for a, b in [(2, 3), (3, 5), (5, 10), (7, 1000)]:
    print(f"A = {a}, B = {b}: {very_large_power(a, b)}")
print("A = 2, B = 100000:", very_large_power(2, 100000))
same = all(very_large_power(a, b) == very_large_power_slow(a, b)
           for a in range(1, 13) for b in range(1, 120))
print("same as step 1 for A below 13 and B below 120:", same)
```

```text
A = 2, B = 3: 64
A = 3, B = 5: 924095353
A = 5, B = 10: 411468350
A = 7, B = 1000: 854913233
A = 2, B = 100000: 827025189
same as step 1 for A below 13 and B below 120: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: Fermat says A^(p - 1) % p == 1 when p is
// a prime that does not divide A. So the exponent can be taken mod p - 1:
// A^e is the same as A^(e % (p - 1)). Work out B! % (p - 1) by keeping
// the remainder at every step, and use fast power on that small number.
const P = 10n ** 9n + 7n;

function powMod(a, e, m) {
  let result = 1n % m, base = a % m;
  while (e > 0n) {
    if (e & 1n) result = (result * base) % m;
    base = (base * base) % m;
    e >>= 1n;
  }
  return result;
}

function veryLargePower(a, b) {
  let e = 1n;
  for (let k = 2n; k <= BigInt(b); k++) {
    e = (e * k) % (P - 1n);         // B! mod (p - 1), never large
  }
  return powMod(BigInt(a), e, P);
}

function veryLargePowerSlow(a, b) {
  let e = 1n;
  for (let k = 2n; k <= BigInt(b); k++) e *= k;
  return powMod(BigInt(a), e, P);
}

for (const [a, b] of [[2, 3], [3, 5], [5, 10], [7, 1000]]) {
  console.log(`A = ${a}, B = ${b}: ${veryLargePower(a, b)}`);
}
console.log("A = 2, B = 100000:", String(veryLargePower(2, 100000)));
let same = true;
for (let a = 1; a < 13; a++) {
  for (let b = 1; b < 120; b++) {
    if (veryLargePower(a, b) !== veryLargePowerSlow(a, b)) same = false;
  }
}
console.log("same as step 1 for A below 13 and B below 120:",
  same ? "True" : "False");
```

```text
A = 2, B = 3: 64
A = 3, B = 5: 924095353
A = 5, B = 10: 411468350
A = 7, B = 1000: 854913233
A = 2, B = 100000: 827025189
same as step 1 for A below 13 and B below 120: True
```

````

The answers for the small cases are the same as step 1, 64 and 924,095,353 and so on, and the check is step 1 for A below 13 and B below 120. For A = 2 and B = 100,000 the answer is 827,025,189, after 100,000 multiplications of numbers below 10⁹.

## Pairs whose sum is divisible by M

[Pair Sum divisible by M](/practice/code/pair-sum-divisible-by-m/) asks how many pairs of positions `i < j` have a sum that is a multiple of M.

### By hand

How many pairs of [1, 2, 3, 4, 5, 6] have a sum divisible by 3?

<details>
<summary>Answer</summary>

**5**: (1, 2), (1, 5), (2, 4), (3, 6) and (4, 5). The sums are 3, 6, 6, 9 and 9.

</details>

### Step 1: try every pair

````carousel

```python
# Step 1, the slow way: count the pairs i < j whose sum is divisible
# by M. Try every pair of positions. We count the pairs tried.
def count_pairs_slow(a, m):
    count = tried = 0
    for i in range(len(a)):
        for j in range(i + 1, len(a)):
            tried += 1
            if (a[i] + a[j]) % m == 0:
                count += 1
    return count, tried


a = [1, 2, 3, 4, 5, 6]
print("list:", a, " M = 3")
print("pairs, tried:", count_pairs_slow(a, 3))
n = 100000
print("n = 100,000 would try", n * (n - 1) // 2, "pairs")
```

```text
list: [1, 2, 3, 4, 5, 6]  M = 3
pairs, tried: (5, 15)
n = 100,000 would try 4999950000 pairs
```

<!-- slide -->

```javascript
// Step 1, the slow way: count the pairs i < j whose sum is divisible
// by M. Try every pair of positions. We count the pairs tried.
function countPairsSlow(a, m) {
  let count = 0, tried = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      tried += 1;
      if ((a[i] + a[j]) % m === 0) count += 1;
    }
  }
  return [count, tried];
}

const a = [1, 2, 3, 4, 5, 6];
console.log("list:", "[" + a.join(", ") + "]", " M = 3");
console.log("pairs, tried:", "(" + countPairsSlow(a, 3).join(", ") + ")");
const n = 100000;
console.log("n = 100,000 would try", (n * (n - 1)) / 2, "pairs");
```

```text
list: [1, 2, 3, 4, 5, 6]  M = 3
pairs, tried: (5, 15)
n = 100,000 would try 4999950000 pairs
```

````

The count is 5, after trying 15 pairs. For n = 100,000 it is **4,999,950,000** pairs.

### Step 2: pair the remainders

A sum is divisible by M exactly when the two remainders add up to 0 or to M: remainder 1 pairs with remainder 2 (for M = 3), remainder 0 with remainder 0. In general an item with remainder r needs an item with remainder `(M - r) % M`. So carry a count of how many items have had each remainder, and let each new item pair with all the earlier items that complete it, as in the carry-forward idea of lecture 11.

<!-- play: pair-remainders -->
````carousel

```python
# Step 2, the finished version: a + b is divisible by M exactly when
# their remainders add up to 0 or to M, that is, when b's remainder is
# (M - a's remainder) % M. Carry a count of the remainders seen so far:
# each new item pairs with every earlier item of the matching remainder.
def count_pairs(a, m, show=False):
    seen = [0] * m                  # how many items had each remainder
    count = 0
    for i, x in enumerate(a):
        r = x % m
        need = (m - r) % m          # the remainder that completes it
        earlier = seen[need]
        count += earlier
        seen[r] += 1
        if show:
            print(f"  a[{i}] = {x}: remainder {r}, needs {need}, "
                  f"{earlier} earlier, total {count}")
    return count


def count_pairs_slow(a, m):
    return sum(1 for i in range(len(a)) for j in range(i + 1, len(a))
               if (a[i] + a[j]) % m == 0)


a = [1, 2, 3, 4, 5, 6]
print("list:", a, " M = 3")
print("pairs:", count_pairs(a, 3, show=True))

seed = 8
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 14):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 50)
    seed = (seed * 75 + 74) % 65537
    m = 1 + seed % 9
    wrong += count_pairs(items, m) != count_pairs_slow(items, m)
print("500 random lists against step 1:", wrong, "wrong")
big = [i * 7 % 1000 for i in range(100000)]
print("n = 100,000, M = 1000:", count_pairs(big, 1000))
```

```text
list: [1, 2, 3, 4, 5, 6]  M = 3
  a[0] = 1: remainder 1, needs 2, 0 earlier, total 0
  a[1] = 2: remainder 2, needs 1, 1 earlier, total 1
  a[2] = 3: remainder 0, needs 0, 0 earlier, total 1
  a[3] = 4: remainder 1, needs 2, 1 earlier, total 2
  a[4] = 5: remainder 2, needs 1, 2 earlier, total 4
  a[5] = 6: remainder 0, needs 0, 1 earlier, total 5
pairs: 5
500 random lists against step 1: 0 wrong
n = 100,000, M = 1000: 4999900
```

<!-- slide -->

```javascript
// Step 2, the finished version: a + b is divisible by M exactly when
// their remainders add up to 0 or to M, that is, when b's remainder is
// (M - a's remainder) % M. Carry a count of the remainders seen so far:
// each new item pairs with every earlier item of the matching remainder.
function countPairs(a, m, show = false) {
  const seen = new Array(m).fill(0); // how many items had each remainder
  let count = 0;
  a.forEach((x, i) => {
    const r = x % m;
    const need = (m - r) % m;        // the remainder that completes it
    const earlier = seen[need];
    count += earlier;
    seen[r] += 1;
    if (show) {
      console.log(`  a[${i}] = ${x}: remainder ${r}, needs ${need}, ` +
        `${earlier} earlier, total ${count}`);
    }
  });
  return count;
}

function countPairsSlow(a, m) {
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      if ((a[i] + a[j]) % m === 0) count += 1;
    }
  }
  return count;
}

const a = [1, 2, 3, 4, 5, 6];
console.log("list:", "[" + a.join(", ") + "]", " M = 3");
console.log("pairs:", countPairs(a, 3, true));

let seed = 8;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 14);
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 50);
  }
  seed = (seed * 75 + 74) % 65537;
  const m = 1 + (seed % 9);
  if (countPairs(items, m) !== countPairsSlow(items, m)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
const big = Array.from({ length: 100000 }, (_, i) => (i * 7) % 1000);
console.log("n = 100,000, M = 1000:", countPairs(big, 1000));
```

```text
list: [1, 2, 3, 4, 5, 6]  M = 3
  a[0] = 1: remainder 1, needs 2, 0 earlier, total 0
  a[1] = 2: remainder 2, needs 1, 1 earlier, total 1
  a[2] = 3: remainder 0, needs 0, 0 earlier, total 1
  a[3] = 4: remainder 1, needs 2, 1 earlier, total 2
  a[4] = 5: remainder 2, needs 1, 2 earlier, total 4
  a[5] = 6: remainder 0, needs 0, 1 earlier, total 5
pairs: 5
500 random lists against step 1: 0 wrong
n = 100,000, M = 1000: 4999900
```

````

The trace shows, for each item, its remainder, the remainder it needs and how many earlier items have that one. The total grows 0, 1, 1, 2, 4, 5, as by hand. The check is step 1 on 500 random lists. Two remainders pair with **themselves**: remainder 0 (a multiple of M plus a multiple of M) and, when M is even, M/2 (two halves make M). The program does not need a special case for them, because the item is counted **after** it has looked for its partners, so it never pairs with itself. The problem asks for the count modulo 10⁹ + 7, since 100,000 items have up to 4,999,950,000 pairs.

## Two values in one cell

[Rearrange Array](/practice/code/rearrange-array/) gives a permutation of 0 to n − 1 and asks to make `a[i]` become `a[a[i]]` for every i, **in place**: with no second list.

### By hand

Rearrange [3, 2, 0, 1]. What is the new list?

<details>
<summary>Answer</summary>

**[1, 0, 3, 2]**: a[0] becomes a[3] = 1, a[1] becomes a[2] = 0, a[2] becomes a[0] = 3 and a[3] becomes a[1] = 2, each read from the **old** list.

</details>

### Step 1: write into a new list

````carousel

```python
# Step 1: rearrange a permutation of 0..n-1 so that a[i] becomes
# a[a[i]]. Write the new values into a new list, then copy it back.
# Simple, but it needs a second list as long as the first.
def rearrange_copy(a):
    return [a[a[i]] for i in range(len(a))]


a = [3, 2, 0, 1]
print("a =", a)
print("a[a[i]] for every i:", rearrange_copy(a))
print("extra memory:", len(a), "values (a second list)")
```

```text
a = [3, 2, 0, 1]
a[a[i]] for every i: [1, 0, 3, 2]
extra memory: 4 values (a second list)
```

<!-- slide -->

```javascript
// Step 1: rearrange a permutation of 0..n-1 so that a[i] becomes
// a[a[i]]. Write the new values into a new list, then copy it back.
// Simple, but it needs a second list as long as the first.
const rearrangeCopy = (a) => a.map((_, i) => a[a[i]]);

const a = [3, 2, 0, 1];
console.log("a =", "[" + a.join(", ") + "]");
const copy = rearrangeCopy(a).join(", ");
console.log("a[a[i]] for every i:", `[${copy}]`);
console.log("extra memory:", a.length, "values (a second list)");
```

```text
a = [3, 2, 0, 1]
a[a[i]] for every i: [1, 0, 3, 2]
extra memory: 4 values (a second list)
```

````

It is right, and needs a second list as long as the first. The difficulty of doing it in place is that writing `a[0] = a[a[0]]` destroys the old `a[0]`, which a later index may still need.

### Step 2: keep two values in each cell

Every value is below n, so a cell can hold two of them: store **`old + n * new`**. The old value is the remainder when the cell is divided by n, and the new one is the quotient. First pass: add the new value on top of the old one, reading `a[a[i]] % n` (the old value of that cell, whether or not it has been changed yet). Second pass: divide every cell by n to keep only the new value.

````carousel

```python
# Step 2, the finished version: keep TWO values in each cell. A value
# below n is x = x % n; so store old + n * new, and read them back with
# % n (the old one) and // n (the new one). First pass: add the new value
# on top of the old one. Second pass: divide by n to keep only the new.
def rearrange_in_place(a):
    n = len(a)
    for i in range(n):
        a[i] += (a[a[i]] % n) * n   # a[a[i]] % n is the OLD value there
    mid = list(a)
    for i in range(n):
        a[i] //= n
    return mid


def rearrange_copy(a):
    return [a[a[i]] for i in range(len(a))]


a = [3, 2, 0, 1]
mid = rearrange_in_place(a)
print("after pass 1 (old + 4 * new):", mid)
print("after pass 2 (divide by 4):  ", a)
seed = 5
ok = True
for _ in range(300):
    n = 1 + seed % 12
    perm = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed % (i + 1)
        perm[i], perm[j] = perm[j], perm[i]
    seed = (seed * 75 + 74) % 65537
    expected = rearrange_copy(perm)
    rearrange_in_place(perm)
    ok = ok and perm == expected
print("300 random permutations against step 1:", ok)
```

```text
after pass 1 (old + 4 * new): [7, 2, 12, 9]
after pass 2 (divide by 4):   [1, 0, 3, 2]
300 random permutations against step 1: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: keep TWO values in each cell. A value
// below n is x = x % n; so store old + n * new, and read them back with
// % n (the old one) and // n (the new one). First pass: add the new value
// on top of the old one. Second pass: divide by n to keep only the new.
const show = (r) => "[" + r.join(", ") + "]";

function rearrangeInPlace(a) {
  const n = a.length;
  for (let i = 0; i < n; i++) {
    a[i] += (a[a[i]] % n) * n;     // a[a[i]] % n is the OLD value there
  }
  const mid = [...a];
  for (let i = 0; i < n; i++) a[i] = Math.floor(a[i] / n);
  return mid;
}

const rearrangeCopy = (a) => a.map((_, i) => a[a[i]]);

const a = [3, 2, 0, 1];
const mid = rearrangeInPlace(a);
console.log("after pass 1 (old + 4 * new):", show(mid));
console.log("after pass 2 (divide by 4):  ", show(a));
let seed = 5;
let ok = true;
for (let t = 0; t < 300; t++) {
  const n = 1 + (seed % 12);
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = seed % (i + 1);
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  seed = (seed * 75 + 74) % 65537;
  const expected = rearrangeCopy(perm);
  rearrangeInPlace(perm);
  if (show(perm) !== show(expected)) ok = false;
}
console.log("300 random permutations against step 1:",
  ok ? "True" : "False");
```

```text
after pass 1 (old + 4 * new): [7, 2, 12, 9]
after pass 2 (divide by 4):   [1, 0, 3, 2]
300 random permutations against step 1: True
```

````

After the first pass the list is [7, 2, 12, 9]: 7 = 3 + 4 × 1, 2 = 2 + 4 × 0, 12 = 0 + 4 × 3 and 9 = 1 + 4 × 2. After dividing by 4 it is [1, 0, 3, 2], as by hand. The check is step 1 on 300 random permutations. The same idea, a number in base n with two digits, appears wherever memory is tight.

## The day's problems

- **A, B and Modulo**: the largest M with equal remainders, on the site already. [Solve it](/practice/code/a-b-and-modulo/).
- **Implement Power Function**: `(x^n) % d` by halving the exponent, on the site already. [Solve it](/practice/code/implement-power-function/).
- **Prime Modulo Inverse** (new): the inverse of A mod a prime B. [Solve it](/practice/code/prime-modulo-inverse/).
- **Very Large Power** (new): `A^(B!)` mod 10⁹ + 7. [Solve it](/practice/code/very-large-power/).
- **Pair Sum divisible by M** (new): the pairs by remainder counts. [Solve it](/practice/code/pair-sum-divisible-by-m/).
- **Rearrange Array** (new): `a[i] = a[a[i]]` in place. [Solve it](/practice/code/rearrange-array/).
- **Count of divisors**: set on this day in the map, and solved with the sieve of [Maths: Prime Numbers](../06-maths-prime-numbers/README.md); it comes with that lecture.

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| the largest M with equal remainders | `abs(A - B)` | O(1) |
| divide mod a prime p | multiply by `b^(p - 2)` | O(log p) |
| `A^e` with a huge `e`, p prime, A not a multiple of p | `A^(e % (p - 1))` | O(log p) after reducing e |
| the number of pairs with a sum divisible by M | counts of each remainder | O(n) |
| two values in one array cell | `old + n * new`, then `% n` and `// n` | O(n), no extra list |
| a modulus that is not prime | the extended Euclidean algorithm (next lecture) | O(log m) |

## A recipe

1. **Write the slow way and count what it tries.** A search over x, over M or over pairs is the thing to remove.
2. **Turn the condition into a remainder.** "Same remainder", "divisible" and "the inverse" are all statements about `% M`.
3. **Use the one theorem that fits.** Fermat gives the inverse and the exponent reduction, for a prime modulus.
4. **Count by remainder** when pairs are involved, and count the item after it has looked for its partners.
5. **Reduce at every step** (`% m` after each multiplication), and use `BigInt` in JavaScript when a product can pass 2⁵³.
6. **Check against the slow way** on many small inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The inverse mod a composite modulus | the extended Euclidean algorithm | `b^(m - 2)`: it is only right for a prime |
| The inverse of a multiple of p | none exists: do not divide | returning `0` as if it were an inverse |
| Reducing an exponent | mod `p - 1` (p prime, A not a multiple of p) | mod p: the cycle length is p − 1 |
| `A` a multiple of p in `A^e` | the answer is 0 for e > 0 | the Fermat reduction, which assumes A is not a multiple |
| Pair counting | look up `(M - r) % M` | `M - r`: for r = 0 it is M, which is not a remainder |
| A remainder that pairs with itself | count the item after it has looked | counting it first, so it pairs with itself |
| Negative numbers | `((x % M) + M) % M` in JavaScript, Java, C++ | `x % M`: it can be negative there (Python's is not) |
| Products near 10¹⁸ | `BigInt` in JavaScript | plain numbers: they lose exactness above 2⁵³ |
| Two values in one cell | read `a[a[i]] % n` | reading `a[a[i]]` whole: it may already hold two values |

## Cheat sheet

| When you see | Think |
|---|---|
| "largest M so that A mod M = B mod M" | `abs(A - B)` |
| "A / B mod p", p prime | `A * pow(B, p - 2, p) % p` |
| "`A^(B!)` mod p", "`A^(huge)` mod p" | reduce the exponent mod `p - 1` |
| "pairs with a sum divisible by M" | counts of remainders; r pairs with `(M - r) % M` |
| "in place, O(1) extra space, values below n" | `old + n * new` |
| "mod 10⁹ + 7" | prime: inverses exist for 1 to p − 1 |

```mermaid
flowchart TD
  Q["A problem with<br>a remainder in it"] --> W{"What is asked?"}
  W -->|"divide"| I["Inverse: b to the p - 2,<br>by fast power"]
  W -->|"a huge exponent"| E["Reduce the exponent<br>mod p - 1"]
  W -->|"equal remainders"| D["M divides A - B"]
  W -->|"pairs by sum"| C["Count each remainder,<br>pair r with M - r"]
  W -->|"two values per cell"| T["old + n * new"]
```

## Real-world examples

- **Public-key cryptography.** RSA computes `x^e` mod n with fast power and recovers the message with the modular inverse of e modulo φ(n); Wikipedia describes the inverse being found there with the extended Euclidean algorithm.
- **Counting answers mod 10⁹ + 7.** Whenever a count is too big to print (paths in a grid, arrangements, strings), programs divide in the formula (a binomial coefficient, say) by multiplying with an inverse mod the prime. The next lectures do this.
- **Hash tables and checksums.** A hash reduces mod the table size at every step, and two keys with equal remainders land in the same bucket: pairs with equal remainders are collisions.
- **Calendars and schedules.** "Which weekday is it in 10¹⁸ days?" is `day % 7`, and sums of remainders (a pair of shifts adding up to a full week) are the pair-counting of this lecture.
- **Packing data.** Storing two small numbers in one machine word, as `old + n * new`, is the same idea as the in-place rearrangement; image formats and game boards pack several small values into one integer.

## Practice

### 1. The inverse

What is the inverse of 5 mod 13, and what is 9 ÷ 5 mod 13?

<details>
<summary>Answer</summary>

5 × 8 = 40 = 1 + 39, so the inverse of 5 is **8**. Then 9 ÷ 5 = 9 × 8 = 72 = **7** mod 13 (13 × 5 = 65, and 72 − 65 = 7). Check: 5 × 7 = 35 = 9 + 26.

</details>

### 2. Equal remainders

What is the largest M with 17 % M equal to 5 % M?

<details>
<summary>Answer</summary>

**12**, the difference. Check: 17 % 12 = 5 and 5 % 12 = 5.

</details>

### 3. Reducing an exponent

What is 5^(7!) mod 11?

<details>
<summary>Answer</summary>

11 is prime, so 5^10 ≡ 1 and the exponent can be taken mod 10. 7! = 5,040, which is 0 mod 10. So 5^(7!) ≡ 5⁰ = **1**.

</details>

### 4. Pairs by remainder

How many pairs of [2, 4, 6, 8] have a sum divisible by 5? Write the remainders.

<details>
<summary>Answer</summary>

The remainders are 2, 4, 1, 3. A remainder 2 needs a 3, and a remainder 4 needs a 1: the pairs are (2, 8) and (4, 6), with the sums 10 and 10: **2** pairs.

</details>

### 5. The same remainder

How many pairs of [5, 10, 15, 20] have a sum divisible by 5, and why is no special case needed?

<details>
<summary>Answer</summary>

All four items have the remainder 0, which needs another 0: every pair works, 4 × 3 / 2 = **6**. No special case is needed because each item is counted after it has looked for partners: the first finds none, the second finds 1, the third 2 and the fourth 3: 0 + 1 + 2 + 3 = 6.

</details>

### 6. Two values in one cell

Rearrange [2, 0, 1] in place with `old + n * new`. What is the list after the first pass, and after the second?

<details>
<summary>Answer</summary>

n = 3. First pass: a[0] = 2 + (a[2] % 3) × 3 = 2 + 3 = 5; a[1] = 0 + (a[0] % 3) × 3 = 0 + 2 × 3 = 6 (a[0] % 3 is its old value, 2); a[2] = 1 + (a[1] % 3) × 3 = 1 + 0 = 1. The list is **[5, 6, 1]**. Second pass: divide by 3: **[1, 2, 0]**, which is a[a[i]] for each i.

</details>

### 7. Why p − 2

Why is `b^(p - 2)` the inverse of b?

<details>
<summary>Answer</summary>

Because `b × b^(p - 2) = b^(p - 1)`, and Fermat's little theorem says `b^(p - 1) ≡ 1 (mod p)` when p is a prime that does not divide b. The product with b is 1, which is the definition of an inverse.

</details>

### 8. The inverse of 2

What is the inverse of 2 mod 10⁹ + 7, without any fast power?

<details>
<summary>Answer</summary>

**500,000,004**: it is (10⁹ + 8) / 2, and 2 × 500,000,004 = 1,000,000,008 = 1 + (10⁹ + 7).

</details>

## Project: a modular toolkit

1. Write `pow_mod`, `inverse` and `divide(a, b, p)`, and test them against the slow search for every prime below 200.
2. Write `inverse_all(n, p)`: the inverses of 1 to n mod p **in O(n)** (hint: `inv[i] = -(p // i) * inv[p % i] % p`) and check them against step 2.
3. Count the pairs with a sum **not** divisible by M, and the triples with a sum divisible by M.
4. Write `count_equal_remainders(a, m)`: the pairs `i < j` with `a[i] % m == a[j] % m`, from the counts, and check it against the pairs of the first section.
5. Make the in-place rearrangement work for `a[i] = a[a[a[i]]]` (three lookups) with the base `n`: what goes wrong, and which base fixes it?
6. A challenge: the inverse mod a **composite** modulus with the extended Euclidean algorithm (the next lecture), and a check that it agrees with Fermat for primes.
7. A challenge: `A^(B^C) mod p` for huge B and C, with the exponent reduced mod `p - 1`.

## Interview questions

> [!interview] "Compute `(a / b) mod p`, for a prime p."
> Division becomes multiplication by the inverse: `a * pow(b, p - 2, p) % p`. Fermat's little theorem says `b^(p - 1) ≡ 1`, so `b^(p - 2)` is the inverse, when p is a prime that does not divide b. O(log p). Say that it fails for a composite modulus, and that b must not be a multiple of p.

> [!interview] "Compute `A^(B!) mod 10⁹ + 7`."
> The modulus is prime, so the exponent can be reduced mod `10⁹ + 6`: compute `B! % (10⁹ + 6)` with a loop that takes the remainder at every step, then use fast power. O(B + log p). Mention the case where A is a multiple of the modulus (the answer is 0).

> [!interview] "Count the pairs whose sum is divisible by M."
> Count how many items have each remainder. An item with remainder r pairs with the items whose remainder is `(M - r) % M`. Add, for each item, the count of its partners seen so far, then count the item. O(n + M) time and O(M) memory, against O(n²) pairs. The remainders 0 and M/2 pair with themselves, which the order of the steps handles.

> [!interview] "Do `a[i] = a[a[i]]` in place, with values below n."
> Store `old + n * new` in each cell, reading the old value of a cell with `% n`; then divide every cell by n. O(n) time, O(1) extra space. It works because every value is below n.

> [!interview] "Find the largest M for which two numbers leave the same remainder."
> M divides the difference, so the answer is `|A - B|`. Trying M from the top is O(max(A, B)).

## Quiz

1. What is the inverse of 4 mod 7?
   - A) 1
   - B) 2
   - C) 3
   - D) 5
2. What is the largest M for which 20 % M equals 8 % M?
   - A) 4
   - B) 6
   - C) 12
   - D) 28
3. What is 3^(10^18) mod 7, using Fermat's little theorem?
   - A) 1
   - B) 3
   - C) 4
   - D) 6
4. How many pairs of [3, 9, 15] have a sum divisible by 6?
   - A) 0
   - B) 1
   - C) 3
   - D) 6
5. In the in-place rearrangement, why is the first pass `a[i] += (a[a[i]] % n) * n` and not `a[i] += a[a[i]] * n`?
   - A) `a[a[i]]` may already hold two values, and `% n` keeps the old one
   - B) to make the numbers smaller
   - C) because n may be zero
   - D) to avoid negative numbers
6. Why is `b^(p - 2)` not the inverse of 2 modulo 9?
   - A) 2 has no inverse mod 9
   - B) 9 is not prime, so Fermat's little theorem does not apply
   - C) the exponent is too large
   - D) the base is even

<details>
<summary>Show Answer Key</summary>

1. **B**: 4 × 2 = 8 = 1 + 7.
2. **C**: the difference, 12. (20 % 12 = 8 and 8 % 12 = 8.)
3. **C**: 7 is prime, so the exponent can be taken mod 6. 10¹⁸ mod 6 = 4, and 3⁴ = 81 = 4 mod 7.
4. **C**: all three items have the remainder 3, and 3 + 3 = 6: every pair works, 3 × 2 / 2 = 3.
5. **A**: when a cell has been changed it holds `old + n * new`, and `% n` gives the old value back.
6. **B**: Fermat needs a prime modulus. (The inverse of 2 mod 9 is 5, and 2⁷ = 128 = 2 mod 9.)

</details>

For more practice, take the full quiz set [Modular arithmetic: inverses, exponents and remainders](/practice/quiz/modular-arithmetic-inverses-exponents-and-remainders/) (16 questions).

## Glossary

- **Modular inverse:** for a modulus m, a number x with `a * x % m == 1`; it exists exactly when a and m have no common factor.
- **Fermat's little theorem:** for a prime p and a not divisible by p, `a^(p - 1) ≡ 1 (mod p)`.
- **Congruent (≡):** leaving the same remainder when divided by the modulus.
- **Reducing the exponent:** replacing `e` by `e % (p - 1)` in `a^e mod p`.
- **Remainder class:** all the numbers that leave one particular remainder.
- **In place:** changing the input list itself, with a constant amount of extra memory.
- **Base n digit:** the remainder or the quotient when a cell is divided by n, the two values packed into one cell.

## Practice problems for this lecture

The problem map sets 7 coding problems for this lecture's day. Two are on the site already, four are new and one comes with the lecture on primes:

| Problem | Level | |
|---|---|---|
| A, B and Modulo: the largest M with equal remainders | Beginner | [Solve it now](/practice/code/a-b-and-modulo/) |
| Implement Power Function: `(x^n) % d` | Beginner | [Solve it now](/practice/code/implement-power-function/) |
| Prime Modulo Inverse: the inverse of A mod a prime | Beginner | [Solve it now](/practice/code/prime-modulo-inverse/) |
| Very Large Power: `A^(B!)` mod 10⁹ + 7 | Intermediate | [Solve it now](/practice/code/very-large-power/) |
| Pair Sum divisible by M: pairs by remainder counts | Intermediate | [Solve it now](/practice/code/pair-sum-divisible-by-m/) |
| Rearrange Array: `a[i] = a[a[i]]` in place | Intermediate | [Solve it now](/practice/code/rearrange-array/) |
| Count of divisors: comes with the sieve of lecture 36 | Intermediate | [Maths: Prime Numbers](../06-maths-prime-numbers/README.md) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Modular arithmetic: inverses, exponents and remainders](/practice/quiz/modular-arithmetic-inverses-exponents-and-remainders/) (16 questions).

## Go deeper on the site

- [Basics of Maths 2](../../02-problem-solving-foundations-1/13-basics-of-maths-2/README.md): the rules of remainders, fast power and why 10⁹ + 7
- [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md): remainders of long numbers and of prefixes
- [Prefix Sums and Carry Forward 2](../../02-problem-solving-foundations-1/09-prefix-sums-and-carry-forward-2/README.md): counting subarrays by pairing prefixes
- [Recursion 2](../../03-problem-solving-foundations-2/07-recursion-2/README.md): fast power by halving the exponent
- The [problem map](/practice/problem-map/#lecture-34): this lecture's place in the program

## Further reading & sources

- [Fermat's little theorem](https://en.wikipedia.org/wiki/Fermat%27s_little_theorem) (Wikipedia) - for a prime p and any integer a, `a^p - a` is a multiple of p; equivalently, for a not divisible by p, `a^(p - 1) - 1` is a multiple of p.
- [Modular multiplicative inverse](https://en.wikipedia.org/wiki/Modular_multiplicative_inverse) (Wikipedia) - the inverse of a is an x with `ax ≡ 1 (mod m)`, it exists exactly when gcd(a, m) = 1, it can be found with the extended Euclidean algorithm, and for a prime modulus it is `a^(m - 2)` (the article calls this method generally slower, but useful when modular exponentiation is already available).

## Next
