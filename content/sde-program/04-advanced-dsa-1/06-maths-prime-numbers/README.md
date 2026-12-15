# Maths: Prime Numbers

<!-- hero: maths -->
**Track 04: Advanced DSA 1 · Lecture 36 of 182 · Day 37** · Prerequisites: [Introduction to Problem Solving](../../02-problem-solving-foundations-1/01-introduction-to-problem-solving/README.md) (lecture 4): the prime test up to the square root, and divisors in pairs; [Basics of Maths 2](../../02-problem-solving-foundations-1/13-basics-of-maths-2/README.md) (lecture 16): the doors, and 10⁹ + 7; [Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md) (lecture 34): `2^k` mod a prime by fast power; [Maths: GCD](../05-maths-gcd/README.md) (lecture 35): coprime numbers

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/06-maths-prime-numbers.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **The sieve of Eratosthenes finds every prime up to n by crossing out, not by testing:** take the next number that is not crossed out, cross out its multiples from `p * p` on, and stop when `p * p > n`. About 2.1 million crossings give all 78,498 primes below 10⁶, where testing every number up to 10⁵ already takes 2.7 million divisions.
> 2. **The same sieve can write the smallest prime factor of every number** (`spf[x]`). Then a number is factorized by reading `spf[x]`, dividing it out and reading again: 12 reads for 10⁶, where trial division takes up to 1,000 divisions.
> 3. **The number of divisors is the product of `(exponent + 1)`** over the primes of the number: `360 = 2³ × 3² × 5` has 4 × 3 × 2 = 24. The different primes of a list are the primes seen in the factorizations of its items.
> 4. **Counting the different primes of every number at once:** a counter per number, and for each prime `p` (a number whose counter is still 0) add 1 to every multiple of `p`. The numbers with exactly two different primes below 10⁶ are 288,726, in one pass.
> 5. **Many questions: build the table once.** An even number as the sum of two primes, with the smaller as small as possible: scan p until `p` and `A - p` are both in the table. The fewest primes with sum A is 1 for a prime, 2 for an even number or when `A - 2` is prime, else 3. The non-empty subsequences of only primes are `2^k - 1`, mod 10⁹ + 7, for k prime items.

## Roadmap

[Introduction to Problem Solving](../../02-problem-solving-foundations-1/01-introduction-to-problem-solving/README.md) tested **one** number for primality in about √n steps, and counted factors in pairs. [Basics of Maths 2](../../02-problem-solving-foundations-1/13-basics-of-maths-2/README.md) used the same pairs for the doors puzzle: door d is changed once for every divisor of d, the divisors come in pairs, so the doors left open are the perfect squares. This lecture is about doing it for **many numbers**: every prime up to n, the factorization of every number in a list, the number of different primes of every number, and the answers to many questions about sums of primes. One idea carries all of it: a table built once, by crossing out, that every later question reads.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The day has eight entries in the problem map. Number Of Open Doors is on the site already, as [Count the Open Doors](/practice/code/count-the-open-doors/) (from lecture 16): door d is changed once for each divisor of d, the divisors pair up as (k, d / k), and the pair of a square is one number, so the open doors are the squares. Six are new: Count of divisors, Distinct Primes, Lucky Numbers, Prime Sum, Prime Addition and Prime Subsequences. The eighth, Aptitude 47, is a quiz whose text the map does not give; the quiz set of this lecture stands in for it. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- list all the primes up to n with the sieve of Eratosthenes, and say why it starts crossing at `p * p`, why it stops at √n and what it costs
- build the table of smallest prime factors, and factorize a number in as many steps as it has prime factors
- count the divisors of a number from its exponents, and the different primes of a whole list
- count, for every number up to A at once, how many different primes it has
- answer many "sum of primes" questions from one table, and say when the table is not worth building
- count the subsequences of primes with `2^k - 1`

> [!key] Testing one number for primality costs √n; crossing out multiples finds all the primes up to n in O(n log log n). The same sieve, writing down the first prime that reaches each number, gives the smallest prime factor of every number, so a factorization takes one read per prime factor. The divisors of a number are counted by the product of `(exponent + 1)`, the different primes of a list are the primes in the factorizations, and a counter that every prime adds 1 to at its multiples gives the number of different primes of every number. One table, built once, answers many questions.

## A puzzle: exactly three divisors

Which numbers have exactly three divisors? 4 has three: 1, 2 and 4. 9 has three: 1, 3 and 9. What do 4, 9, 25 and 49 have in common, and what is the next one?

They are the **squares of primes**. A number n = p² has the divisors 1, p and p², and no others. And a number with exactly three divisors must be a square: divisors come in pairs (k, n / k), so an odd count needs a pair that is one number, k = n / k, and the middle divisor p must itself be a prime, since if p had a divisor d, then d would be a fourth divisor of n. So the next one is 121 = 11². The rest of the lecture is about finding the primes fast enough to ask such questions of every number up to a million.

## The sieve of Eratosthenes

The problems of the day need **a table of the primes**: Prime Sum, Lucky Numbers and Prime Subsequences all ask a question of many numbers, and the answer to each is a look at the table.

### By hand

Write the numbers from 2 to 30 and find the primes without dividing anything: take the first number that is not crossed out, and cross out its multiples. Which are left?

<details>
<summary>Answer</summary>

Take **2**, cross out 4, 6, 8, ..., 30. The first number left is **3**: cross out 6, 9, 12, ..., 30. The first left is **5**: cross out 10, 15, 20, 25, 30. Then **7**: cross out 14, 21, 28. What is left is the primes: **2, 3, 5, 7, 11, 13, 17, 19, 23, 29**.

</details>

### Step 1: test every number

Test every x from 2 to n with the square-root test of [lecture 4](../../02-problem-solving-foundations-1/01-introduction-to-problem-solving/README.md).

````carousel

```python
# Step 1, the slow way: all the primes up to n. Test every number with
# the square-root test of the last section. We count the divisions tried.
from math import isqrt


def primes_by_testing(n):
    primes, tries = [], 0
    for x in range(2, n + 1):
        prime = True
        for d in range(2, isqrt(x) + 1):
            tries += 1
            if x % d == 0:
                prime = False
                break
        if prime:
            primes.append(x)
    return primes, tries


primes, tries = primes_by_testing(50)
print("primes up to 50:", primes)
for n in (100, 1000, 100000):
    primes, tries = primes_by_testing(n)
    print(f"n = {n}: {len(primes)} primes, {tries} divisions")
```

```text
primes up to 50: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]
n = 100: 25 primes, 236 divisions
n = 1000: 168 primes, 5288 divisions
n = 100000: 9592 primes, 2745694 divisions
```

<!-- slide -->

```javascript
// Step 1, the slow way: all the primes up to n. Test every number with
// the square-root test of the last section. We count the divisions tried.
const isqrt = (n) => {
  let r = Math.floor(Math.sqrt(n));
  while (r * r > n) r -= 1;
  while ((r + 1) * (r + 1) <= n) r += 1;
  return r;
};

function primesByTesting(n) {
  const primes = [];
  let tries = 0;
  for (let x = 2; x <= n; x++) {
    let prime = true;
    for (let d = 2; d <= isqrt(x); d++) {
      tries += 1;
      if (x % d === 0) {
        prime = false;
        break;
      }
    }
    if (prime) primes.push(x);
  }
  return [primes, tries];
}

let [primes, tries] = primesByTesting(50);
console.log("primes up to 50: [" + primes.join(", ") + "]");
for (const n of [100, 1000, 100000]) {
  [primes, tries] = primesByTesting(n);
  console.log(`n = ${n}: ${primes.length} primes, ${tries} divisions`);
}
```

```text
primes up to 50: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]
n = 100: 25 primes, 236 divisions
n = 1000: 168 primes, 5288 divisions
n = 100000: 9592 primes, 2745694 divisions
```

````

It is right, and it costs 236 divisions for the 25 primes up to 100 and 2,745,694 divisions for the 9,592 primes up to 100,000. A composite number stops at its smallest factor, and a prime costs about √x divisions, so the total grows a little more slowly than n × √n.

### Step 2: cross out the multiples

Testing keeps asking whether x has a divisor. The other way is to **tell each number what divides it**: when a prime p is found, cross out 2p, 3p, 4p, ... once and for all. A number that nobody crosses out has no divisor, so it is a prime.

````carousel

```python
# Step 2: cross out instead of test. Write 2, 3, ..., n. Take the next
# number that is not crossed out: it is a prime, and every multiple of
# it (2p, 3p, ...) is not. Cross those out, and go on. We count the
# crossings. Step 1 is the check, for every n from 2 to 300.
def sieve_all_multiples(n):
    crossed = [False] * (n + 1)
    primes, crossings = [], 0
    for p in range(2, n + 1):
        if not crossed[p]:
            primes.append(p)
            for m in range(2 * p, n + 1, p):
                crossed[m] = True
                crossings += 1
    return primes, crossings


def primes_by_testing(n):
    return [x for x in range(2, n + 1)
            if all(x % d for d in range(2, x))]


primes, crossings = sieve_all_multiples(50)
print("primes up to 50:", primes)
for n in (100, 1000, 100000):
    primes, crossings = sieve_all_multiples(n)
    print(f"n = {n}: {len(primes)} primes, {crossings} crossings")
same = all(sieve_all_multiples(n)[0] == primes_by_testing(n)
           for n in range(2, 301))
print("same as step 1 for every n from 2 to 300:", same)
```

```text
primes up to 50: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]
n = 100: 25 primes, 146 crossings
n = 1000: 168 primes, 1958 crossings
n = 100000: 9592 primes, 256808 crossings
same as step 1 for every n from 2 to 300: True
```

<!-- slide -->

```javascript
// Step 2: cross out instead of test. Write 2, 3, ..., n. Take the next
// number that is not crossed out: it is a prime, and every multiple of
// it (2p, 3p, ...) is not. Cross those out, and go on. We count the
// crossings. Step 1 is the check, for every n from 2 to 300.
function sieveAllMultiples(n) {
  const crossed = new Array(n + 1).fill(false);
  const primes = [];
  let crossings = 0;
  for (let p = 2; p <= n; p++) {
    if (!crossed[p]) {
      primes.push(p);
      for (let m = 2 * p; m <= n; m += p) {
        crossed[m] = true;
        crossings += 1;
      }
    }
  }
  return [primes, crossings];
}

function primesByTesting(n) {
  const primes = [];
  for (let x = 2; x <= n; x++) {
    let prime = true;
    for (let d = 2; d < x; d++) {
      if (x % d === 0) {
        prime = false;
        break;
      }
    }
    if (prime) primes.push(x);
  }
  return primes;
}

let [primes, crossings] = sieveAllMultiples(50);
console.log("primes up to 50: [" + primes.join(", ") + "]");
for (const n of [100, 1000, 100000]) {
  [primes, crossings] = sieveAllMultiples(n);
  console.log(`n = ${n}: ${primes.length} primes, ${crossings} crossings`);
}
let same = true;
for (let n = 2; n <= 300; n++) {
  if (sieveAllMultiples(n)[0].join() !== primesByTesting(n).join()) {
    same = false;
  }
}
console.log("same as step 1 for every n from 2 to 300:",
  same ? "True" : "False");
```

```text
primes up to 50: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]
n = 100: 25 primes, 146 crossings
n = 1000: 168 primes, 1958 crossings
n = 100000: 9592 primes, 256808 crossings
same as step 1 for every n from 2 to 300: True
```

````

The crossings are 146 for n = 100 and 256,808 for n = 100,000, against 2.7 million divisions. The last line checks the primes against step 1 for every n from 2 to 300.

### Step 3: start at p × p, and stop at √n

Two changes, each of them a waste removed. The multiples of p below `p * p`, such as 2p and 3p, have a smaller prime factor, and were crossed out by it: **start at `p * p`**. And a composite number up to n has a divisor of at most √n, so it is crossed out by a prime of at most √n: **stop looking for primes when `p * p > n`**, and what is left standing is prime.

<!-- play: sieve -->
````carousel

```python
# Step 3, the finished version: the sieve of Eratosthenes. Two changes.
# The multiples of p below p * p, such as 2p and 3p, were already crossed
# out by a smaller prime, so start crossing at p * p. And a composite
# number up to n has a divisor of at most sqrt(n), so after p * p > n
# nothing new is crossed out: stop looking for primes there. Step 2 is
# kept as the check, and we count the crossings of both.
def sieve(n):
    crossed = [False] * (n + 1)
    crossings = 0
    p = 2
    while p * p <= n:
        if not crossed[p]:
            for m in range(p * p, n + 1, p):
                crossed[m] = True
                crossings += 1
        p += 1
    primes = [x for x in range(2, n + 1) if not crossed[x]]
    return primes, crossings


def sieve_all_multiples(n):
    crossed = [False] * (n + 1)
    primes, crossings = [], 0
    for p in range(2, n + 1):
        if not crossed[p]:
            primes.append(p)
            for m in range(2 * p, n + 1, p):
                crossed[m] = True
                crossings += 1
    return primes, crossings


primes, crossings = sieve(50)
print("primes up to 50:", primes)
for n in (100, 1000, 100000, 10**6):
    primes, crossings = sieve(n)
    before = sieve_all_multiples(n)[1]
    print(f"n = {n}: {len(primes)} primes, {crossings} crossings "
          f"(step 2: {before})")
same = all(sieve(n)[0] == sieve_all_multiples(n)[0] for n in range(2, 2001))
print("same as step 2 for every n from 2 to 2000:", same)
```

```text
primes up to 50: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]
n = 100: 25 primes, 104 crossings (step 2: 146)
n = 1000: 168 primes, 1411 crossings (step 2: 1958)
n = 100000: 9592 primes, 193078 crossings (step 2: 256808)
n = 1000000: 78498 primes, 2122048 crossings (step 2: 2775210)
same as step 2 for every n from 2 to 2000: True
```

<!-- slide -->

```javascript
// Step 3, the finished version: the sieve of Eratosthenes. Two changes.
// The multiples of p below p * p, such as 2p and 3p, were already crossed
// out by a smaller prime, so start crossing at p * p. And a composite
// number up to n has a divisor of at most sqrt(n), so after p * p > n
// nothing new is crossed out: stop looking for primes there. Step 2 is
// kept as the check, and we count the crossings of both.
function sieve(n) {
  const crossed = new Array(n + 1).fill(false);
  let crossings = 0;
  for (let p = 2; p * p <= n; p++) {
    if (!crossed[p]) {
      for (let m = p * p; m <= n; m += p) {
        crossed[m] = true;
        crossings += 1;
      }
    }
  }
  const primes = [];
  for (let x = 2; x <= n; x++) if (!crossed[x]) primes.push(x);
  return [primes, crossings];
}

function sieveAllMultiples(n) {
  const crossed = new Array(n + 1).fill(false);
  const primes = [];
  let crossings = 0;
  for (let p = 2; p <= n; p++) {
    if (!crossed[p]) {
      primes.push(p);
      for (let m = 2 * p; m <= n; m += p) {
        crossed[m] = true;
        crossings += 1;
      }
    }
  }
  return [primes, crossings];
}

let [primes, crossings] = sieve(50);
console.log("primes up to 50: [" + primes.join(", ") + "]");
for (const n of [100, 1000, 100000, 1000000]) {
  [primes, crossings] = sieve(n);
  const before = sieveAllMultiples(n)[1];
  console.log(`n = ${n}: ${primes.length} primes, ${crossings} crossings ` +
    `(step 2: ${before})`);
}
let same = true;
for (let n = 2; n <= 2000; n++) {
  if (sieve(n)[0].join() !== sieveAllMultiples(n)[0].join()) same = false;
}
console.log("same as step 2 for every n from 2 to 2000:",
  same ? "True" : "False");
```

```text
primes up to 50: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]
n = 100: 25 primes, 104 crossings (step 2: 146)
n = 1000: 168 primes, 1411 crossings (step 2: 1958)
n = 100000: 9592 primes, 193078 crossings (step 2: 256808)
n = 1000000: 78498 primes, 2122048 crossings (step 2: 2775210)
same as step 2 for every n from 2 to 2000: True
```

````

For n = 100 it takes 104 crossings (146 before), and for n = 1,000,000 it takes 2,122,048 for the 78,498 primes (2,775,210 before). The check is step 2 for every n from 2 to 2,000. Wikipedia gives the cost of the sieve as O(n log log n): about 2.1 crossings per number at 10⁶. Numbers such as 12 are crossed out more than once, by 2 and by 3; the program counts each visit.

## Factorizing many numbers: the smallest prime factor

[Count of divisors](/practice/code/count-of-divisors/) gives a list of numbers up to 10⁶ and asks for the number of divisors of each, and [Distinct Primes](/practice/code/distinct-primes/) asks for the number of different primes that divide at least one number of the list. Both need the **factorization** of every number: Wikipedia states the fundamental theorem of arithmetic, that every integer above 1 is a prime or a product of primes, in only one way up to the order. The number of divisors of `n = p₁^a₁ × p₂^a₂ × ...` is the product of `(aᵢ + 1)`, since a divisor takes between 0 and aᵢ copies of each prime.

### By hand

Factorize 360. How many divisors does it have? And what are the different primes of the list [12, 18, 7, 100]?

<details>
<summary>Answer</summary>

360 = 2³ × 3² × 5, and the number of divisors is (3 + 1)(2 + 1)(1 + 1) = **24**. The list: 12 = 2² × 3, 18 = 2 × 3², 7 and 100 = 2² × 5², so the different primes are 2, 3, 7 and 5: **4** of them. (The numbers of divisors of the four items are 6, 6, 2 and 9.)

</details>

### Step 1: divide by 2, 3, 4, ...

For each number x, divide out every d from 2 up while `d * d <= x`; what is left is 1 or a last prime.

````carousel

```python
# Step 1, the slow way: write each number as a product of primes. For
# one number x, divide out every d = 2, 3, 4, ... while d * d <= x. What
# is left at the end is 1 or one last prime. From the exponents, x has
# the product of (exponent + 1) divisors, and the primes seen are its
# distinct primes. We count the values of d tried, for each number.
def factorize_trial(x):
    factors, tries = {}, 0
    d = 2
    while d * d <= x:
        tries += 1
        while x % d == 0:
            factors[d] = factors.get(d, 0) + 1
            x //= d
        d += 1
    if x > 1:
        factors[x] = factors.get(x, 0) + 1
    return factors, tries


def text(factors):
    return " * ".join(f"{p}^{e}" if e > 1 else str(p)
                      for p, e in sorted(factors.items()))


for x in (360, 97, 1001, 720720, 999983, 1000000):
    factors, tries = factorize_trial(x)
    divisors = 1
    for e in factors.values():
        divisors *= e + 1
    print(f"{x} = {text(factors)}: {divisors} divisors, {tries} tries")
print("10^5 numbers up to 10^6: up to 10^8 tries in all")
```

```text
360 = 2^3 * 3^2 * 5: 24 divisors, 2 tries
97 = 97: 2 divisors, 8 tries
1001 = 7 * 11 * 13: 8 divisors, 10 tries
720720 = 2^4 * 3^2 * 5 * 7 * 11 * 13: 240 divisors, 10 tries
999983 = 999983: 2 divisors, 998 tries
1000000 = 2^6 * 5^6: 49 divisors, 4 tries
10^5 numbers up to 10^6: up to 10^8 tries in all
```

<!-- slide -->

```javascript
// Step 1, the slow way: write each number as a product of primes. For
// one number x, divide out every d = 2, 3, 4, ... while d * d <= x. What
// is left at the end is 1 or one last prime. From the exponents, x has
// the product of (exponent + 1) divisors, and the primes seen are its
// distinct primes. We count the values of d tried, for each number.
function factorizeTrial(x) {
  const factors = new Map();
  let tries = 0;
  for (let d = 2; d * d <= x; d++) {
    tries += 1;
    while (x % d === 0) {
      factors.set(d, (factors.get(d) || 0) + 1);
      x = x / d;
    }
  }
  if (x > 1) factors.set(x, (factors.get(x) || 0) + 1);
  return [factors, tries];
}

function text(factors) {
  const primes = [...factors.keys()].sort((a, b) => a - b);
  return primes.map((p) => {
    const e = factors.get(p);
    return e > 1 ? `${p}^${e}` : String(p);
  }).join(" * ");
}

for (const x of [360, 97, 1001, 720720, 999983, 1000000]) {
  const [factors, tries] = factorizeTrial(x);
  let divisors = 1;
  for (const e of factors.values()) divisors *= e + 1;
  const line = `${x} = ${text(factors)}`;
  console.log(`${line}: ${divisors} divisors, ${tries} tries`);
}
console.log("10^5 numbers up to 10^6: up to 10^8 tries in all");
```

```text
360 = 2^3 * 3^2 * 5: 24 divisors, 2 tries
97 = 97: 2 divisors, 8 tries
1001 = 7 * 11 * 13: 8 divisors, 10 tries
720720 = 2^4 * 3^2 * 5 * 7 * 11 * 13: 240 divisors, 10 tries
999983 = 999983: 2 divisors, 998 tries
1000000 = 2^6 * 5^6: 49 divisors, 4 tries
10^5 numbers up to 10^6: up to 10^8 tries in all
```

````

It is right, and the table shows the cost: 360 takes 2 values of d, but the prime 999,983 takes 998, and a list of 100,000 numbers up to 10⁶ takes up to 10⁸ divisions in all.

### Step 2: write the smallest prime factor in a table

The sieve crosses a number out for the first time from the smallest prime that divides it. Write that prime down, in a table `spf[x]` (for a prime, `spf[p] = p`). Then factorizing is **reading the table**: read `spf[x]`, divide it out, read the table at what is left, and repeat until 1. Each step takes out one prime factor, and there are at most about log₂ x of them.

<!-- play: spf-factor -->
````carousel

```python
# Step 2, the finished version: the smallest prime factor table. The
# sieve of Eratosthenes crosses out a number the first time it meets it
# from the smallest prime that divides it: write that prime down in
# spf[x] (spf[p] = p for a prime). Then a number is factorized by
# reading spf[x], dividing it out, and repeating: one step per prime
# factor with repeats, at most about log2(x). Step 1 is kept as the
# check, for every x up to 3000.
def smallest_prime_factors(m):
    spf = list(range(m + 1))
    p = 2
    while p * p <= m:
        if spf[p] == p:
            for k in range(p * p, m + 1, p):
                if spf[k] == k:
                    spf[k] = p
        p += 1
    return spf


def factorize(x, spf):
    factors, steps = {}, 0
    while x > 1:
        p = spf[x]
        factors[p] = factors.get(p, 0) + 1
        x //= p
        steps += 1
    return factors, steps


def factorize_trial(x):
    factors, d = {}, 2
    while d * d <= x:
        while x % d == 0:
            factors[d] = factors.get(d, 0) + 1
            x //= d
        d += 1
    if x > 1:
        factors[x] = factors.get(x, 0) + 1
    return factors


spf = smallest_prime_factors(10**6)
print("spf of 2 to 30:", spf[2:31])
total, primes = 0, set()
for x in (360, 97, 1001, 720720, 999983, 1000000):
    factors, steps = factorize(x, spf)
    divisors = 1
    for e in factors.values():
        divisors *= e + 1
    primes |= set(factors)
    print(f"{x}: {divisors} divisors (steps: {steps})")
print("distinct primes in that list:", len(primes), sorted(primes))
wrong = sum(factorize(x, spf)[0] != factorize_trial(x)
            for x in range(2, 3001))
print("every x up to 3000 against step 1:", wrong, "wrong")
```

```text
spf of 2 to 30: [2, 3, 2, 5, 2, 7, 2, 3, 2, 11, 2, 13, 2, 3, 2, 17, 2, 19, 2, 3, 2, 23, 2, 5, 2, 3, 2, 29, 2]
360: 24 divisors (steps: 6)
97: 2 divisors (steps: 1)
1001: 8 divisors (steps: 3)
720720: 240 divisors (steps: 10)
999983: 2 divisors (steps: 1)
1000000: 49 divisors (steps: 12)
distinct primes in that list: 8 [2, 3, 5, 7, 11, 13, 97, 999983]
every x up to 3000 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the smallest prime factor table. The
// sieve of Eratosthenes crosses out a number the first time it meets it
// from the smallest prime that divides it: write that prime down in
// spf[x] (spf[p] = p for a prime). Then a number is factorized by
// reading spf[x], dividing it out, and repeating: one step per prime
// factor with repeats, at most about log2(x). Step 1 is kept as the
// check, for every x up to 3000.
function smallestPrimeFactors(m) {
  const spf = Array.from({ length: m + 1 }, (_, i) => i);
  for (let p = 2; p * p <= m; p++) {
    if (spf[p] === p) {
      for (let k = p * p; k <= m; k += p) {
        if (spf[k] === k) spf[k] = p;
      }
    }
  }
  return spf;
}

function factorize(x, spf) {
  const factors = new Map();
  let steps = 0;
  while (x > 1) {
    const p = spf[x];
    factors.set(p, (factors.get(p) || 0) + 1);
    x = x / p;
    steps += 1;
  }
  return [factors, steps];
}

function factorizeTrial(x) {
  const factors = new Map();
  for (let d = 2; d * d <= x; d++) {
    while (x % d === 0) {
      factors.set(d, (factors.get(d) || 0) + 1);
      x = x / d;
    }
  }
  if (x > 1) factors.set(x, (factors.get(x) || 0) + 1);
  return factors;
}

const same = (a, b) => JSON.stringify([...a].sort((x, y) => x[0] - y[0]))
  === JSON.stringify([...b].sort((x, y) => x[0] - y[0]));
const spf = smallestPrimeFactors(1000000);
console.log("spf of 2 to 30: [" + spf.slice(2, 31).join(", ") + "]");
const primes = new Set();
for (const x of [360, 97, 1001, 720720, 999983, 1000000]) {
  const [factors, steps] = factorize(x, spf);
  let divisors = 1;
  for (const e of factors.values()) divisors *= e + 1;
  for (const p of factors.keys()) primes.add(p);
  console.log(`${x}: ${divisors} divisors (steps: ${steps})`);
}
const sorted = [...primes].sort((a, b) => a - b);
console.log("distinct primes in that list:", sorted.length,
  "[" + sorted.join(", ") + "]");
let wrong = 0;
for (let x = 2; x <= 3000; x++) {
  if (!same(factorize(x, spf)[0], factorizeTrial(x))) wrong++;
}
console.log("every x up to 3000 against step 1:", wrong, "wrong");
```

```text
spf of 2 to 30: [2, 3, 2, 5, 2, 7, 2, 3, 2, 11, 2, 13, 2, 3, 2, 17, 2, 19, 2, 3, 2, 23, 2, 5, 2, 3, 2, 29, 2]
360: 24 divisors (steps: 6)
97: 2 divisors (steps: 1)
1001: 8 divisors (steps: 3)
720720: 240 divisors (steps: 10)
999983: 2 divisors (steps: 1)
1000000: 49 divisors (steps: 12)
distinct primes in that list: 8 [2, 3, 5, 7, 11, 13, 97, 999983]
every x up to 3000 against step 1: 0 wrong
```

````

The numbers of divisors are 24 for 360 (6 reads), 8 for 1001 = 7 × 11 × 13 (3 reads), 240 for 720,720 (10 reads) and 49 for 10⁶ = 2⁶ × 5⁶ (12 reads). The primes of the whole list, 2, 3, 5, 7, 11, 13, 97 and 999,983, are 8 different ones, taken from the factorizations. The check is step 1 for every x up to 3,000. Building the table for 10⁶ costs one sieve, and after it each of the 100,000 numbers costs at most 19 reads (2¹⁹ is below 10⁶ and 2²⁰ is above it), not 1,000 divisions.

## Lucky Numbers: the different primes of every number

[Lucky Numbers](/practice/code/lucky-numbers/) asks how many numbers from 1 to A have **exactly two different prime divisors**: 6 = 2 × 3 and 12 = 2² × 3 do, 4 = 2² and 30 = 2 × 3 × 5 do not.

### By hand

How many numbers from 1 to 20 have exactly two different primes?

<details>
<summary>Answer</summary>

6 = 2·3, 10 = 2·5, 12 = 2²·3, 14 = 2·7, 15 = 3·5, 18 = 2·3² and 20 = 2²·5: **7** numbers.

</details>

### Step 1: count the primes of each number

For every x count the different primes by trial division up to the square root.

````carousel

```python
# Step 1, the slow way: how many numbers from 1 to A have exactly two
# different prime divisors (6 = 2 * 3 and 12 = 2 * 2 * 3 do; 4 and 30
# do not)? For every x count its different primes by trial division up
# to the square root. We count the divisions tried.
def distinct_primes_trial(x):
    count, tries = 0, 0
    d = 2
    while d * d <= x:
        tries += 1
        if x % d == 0:
            count += 1
            while x % d == 0:
                x //= d
        d += 1
    if x > 1:
        count += 1
    return count, tries


def lucky_slow(a):
    found, tries = [], 0
    for x in range(1, a + 1):
        count, used = distinct_primes_trial(x)
        tries += used
        if count == 2:
            found.append(x)
    return found, tries


found, tries = lucky_slow(30)
print("up to 30:", found)
for a in (100, 1000, 10000):
    found, tries = lucky_slow(a)
    print(f"A = {a}: {len(found)} lucky numbers, {tries} divisions")
```

```text
up to 30: [6, 10, 12, 14, 15, 18, 20, 21, 22, 24, 26, 28]
A = 100: 56 lucky numbers, 309 divisions
A = 1000: 508 lucky numbers, 9329 divisions
A = 10000: 4097 lucky numbers, 254433 divisions
```

<!-- slide -->

```javascript
// Step 1, the slow way: how many numbers from 1 to A have exactly two
// different prime divisors (6 = 2 * 3 and 12 = 2 * 2 * 3 do; 4 and 30
// do not)? For every x count its different primes by trial division up
// to the square root. We count the divisions tried.
function distinctPrimesTrial(x) {
  let count = 0;
  let tries = 0;
  for (let d = 2; d * d <= x; d++) {
    tries += 1;
    if (x % d === 0) {
      count += 1;
      while (x % d === 0) x = x / d;
    }
  }
  if (x > 1) count += 1;
  return [count, tries];
}

function luckySlow(a) {
  const found = [];
  let tries = 0;
  for (let x = 1; x <= a; x++) {
    const [count, used] = distinctPrimesTrial(x);
    tries += used;
    if (count === 2) found.push(x);
  }
  return [found, tries];
}

let [found, tries] = luckySlow(30);
console.log("up to 30: [" + found.join(", ") + "]");
for (const a of [100, 1000, 10000]) {
  [found, tries] = luckySlow(a);
  const n = found.length;
  console.log(`A = ${a}: ${n} lucky numbers, ${tries} divisions`);
}
```

```text
up to 30: [6, 10, 12, 14, 15, 18, 20, 21, 22, 24, 26, 28]
A = 100: 56 lucky numbers, 309 divisions
A = 1000: 508 lucky numbers, 9329 divisions
A = 10000: 4097 lucky numbers, 254433 divisions
```

````

It is right: 12 lucky numbers up to 30 and 56 up to 100. The cost grows quickly: 254,433 divisions for A = 10,000, and for A = 10⁶ it is far more.

### Step 2: let each prime add 1 to its multiples

Keep a counter for each number. When the sieve reaches a number whose counter is still 0, nothing smaller divides it, so it is a prime: add 1 to the counter of **every multiple** of it, itself included. At the end `count[x]` is the number of different primes of x, for every x at once, with the cost of a sieve.

````carousel

```python
# Step 2, the finished version: count the different primes of every
# number at once, the way the sieve crosses numbers out. Keep a counter
# for each x. A number whose counter is still 0 when the sieve reaches
# it is a prime (nothing smaller divides it): add 1 to the counter of
# every multiple of it, itself included. Then count[x] is the number of
# different primes of x, for all x up to A in one pass. Step 1 is kept
# as the check, for every A up to 1500.
def distinct_prime_counts(a):
    count = [0] * (a + 1)
    for p in range(2, a + 1):
        if count[p] == 0:
            for m in range(p, a + 1, p):
                count[m] += 1
    return count


def lucky(a):
    count = distinct_prime_counts(a)
    return [x for x in range(1, a + 1) if count[x] == 2]


def lucky_slow(a):
    found = []
    for x in range(1, a + 1):
        primes, y, d = 0, x, 2
        while d * d <= y:
            if y % d == 0:
                primes += 1
                while y % d == 0:
                    y //= d
            d += 1
        primes += y > 1
        if primes == 2:
            found.append(x)
    return found


print("different primes of 1 to 12:", distinct_prime_counts(12)[1:])
print("up to 30:", lucky(30))
for a in (100, 1000, 10000, 10**6):
    print(f"A = {a}: {len(lucky(a))} lucky numbers")
wrong = sum(lucky(a) != lucky_slow(a) for a in range(1, 1501))
print("every A up to 1500 against step 1:", wrong, "wrong")
```

```text
different primes of 1 to 12: [0, 1, 1, 1, 1, 2, 1, 1, 1, 2, 1, 2]
up to 30: [6, 10, 12, 14, 15, 18, 20, 21, 22, 24, 26, 28]
A = 100: 56 lucky numbers
A = 1000: 508 lucky numbers
A = 10000: 4097 lucky numbers
A = 1000000: 288726 lucky numbers
every A up to 1500 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: count the different primes of every
// number at once, the way the sieve crosses numbers out. Keep a counter
// for each x. A number whose counter is still 0 when the sieve reaches
// it is a prime (nothing smaller divides it): add 1 to the counter of
// every multiple of it, itself included. Then count[x] is the number of
// different primes of x, for all x up to A in one pass. Step 1 is kept
// as the check, for every A up to 1500.
function distinctPrimeCounts(a) {
  const count = new Array(a + 1).fill(0);
  for (let p = 2; p <= a; p++) {
    if (count[p] === 0) {
      for (let m = p; m <= a; m += p) count[m] += 1;
    }
  }
  return count;
}

function lucky(a) {
  const count = distinctPrimeCounts(a);
  const found = [];
  for (let x = 1; x <= a; x++) if (count[x] === 2) found.push(x);
  return found;
}

function luckySlow(a) {
  const found = [];
  for (let x = 1; x <= a; x++) {
    let primes = 0;
    let y = x;
    for (let d = 2; d * d <= y; d++) {
      if (y % d === 0) {
        primes += 1;
        while (y % d === 0) y = y / d;
      }
    }
    if (y > 1) primes += 1;
    if (primes === 2) found.push(x);
  }
  return found;
}

console.log("different primes of 1 to 12: [" +
  distinctPrimeCounts(12).slice(1).join(", ") + "]");
console.log("up to 30: [" + lucky(30).join(", ") + "]");
for (const a of [100, 1000, 10000, 1000000]) {
  console.log(`A = ${a}: ${lucky(a).length} lucky numbers`);
}
let wrong = 0;
for (let a = 1; a <= 1500; a++) {
  if (lucky(a).join() !== luckySlow(a).join()) wrong++;
}
console.log("every A up to 1500 against step 1:", wrong, "wrong");
```

```text
different primes of 1 to 12: [0, 1, 1, 1, 1, 2, 1, 1, 1, 2, 1, 2]
up to 30: [6, 10, 12, 14, 15, 18, 20, 21, 22, 24, 26, 28]
A = 100: 56 lucky numbers
A = 1000: 508 lucky numbers
A = 10000: 4097 lucky numbers
A = 1000000: 288726 lucky numbers
every A up to 1500 against step 1: 0 wrong
```

````

The first line shows the counters for 1 to 12: 1 has 0 primes, 6 has 2, 12 has 2. For A = 10⁶ there are 288,726 lucky numbers. The check is step 1 for every A up to 1,500.

## Prime Sum: two primes for an even number

[Prime Sum](/practice/code/prime-sum/) gives even numbers A above 2 and asks, for each, for **two primes that add up to A**, with the smaller prime as small as possible.

### By hand

What is the answer for A = 28?

<details>
<summary>Answer</summary>

Try p = 2: 26 is not prime. p = 3: 25 is not prime. p = 5: 23 is prime. So **(5, 23)**.

</details>

### Step 1: test p and A − p

Try p = 2, 3, 4, ... and test both p and A − p with the square-root test; stop at the first p where both are prime. Goldbach's conjecture says every even number above 2 is a sum of two primes; Wikipedia reports that it has been checked by computer for every even number up to 4 × 10¹⁸, so the search always ends, and the smallest p is small.

````carousel

```python
# Step 1, the slow way: Prime Sum. For an even number A above 2, find
# two primes that add up to A, with the smaller prime as small as it
# can be. Try p = 2, 3, 4, ... and test p and A - p with the square-root
# test of the first section; stop at the first p where both are prime.
# We count the divisions tried, for a list of questions.
tries = 0


def is_prime(n):
    global tries
    if n < 2:
        return False
    d = 2
    while d * d <= n:
        tries += 1
        if n % d == 0:
            return False
        d += 1
    return True


def prime_sum_by_testing(a):
    for p in range(2, a // 2 + 1):
        if is_prime(p) and is_prime(a - p):
            return p, a - p


for a in (4, 10, 100, 1000, 10**6):
    tries = 0
    print(f"A = {a}: {prime_sum_by_testing(a)}, {tries} divisions")
tries = 0
for a in range(4, 20001, 2):
    prime_sum_by_testing(a)
print("all 9999 even A from 4 to 20000:", tries, "divisions")
```

```text
A = 4: (2, 2), 0 divisions
A = 10: (3, 7), 2 divisions
A = 100: (3, 97), 9 divisions
A = 1000: (3, 997), 31 divisions
A = 1000000: (17, 999983), 1801 divisions
all 9999 even A from 4 to 20000: 1479576 divisions
```

<!-- slide -->

```javascript
// Step 1, the slow way: Prime Sum. For an even number A above 2, find
// two primes that add up to A, with the smaller prime as small as it
// can be. Try p = 2, 3, 4, ... and test p and A - p with the square-root
// test of the first section; stop at the first p where both are prime.
// We count the divisions tried, for a list of questions.
let tries = 0;

function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) {
    tries += 1;
    if (n % d === 0) return false;
  }
  return true;
}

function primeSumByTesting(a) {
  for (let p = 2; p <= a / 2; p++) {
    if (isPrime(p) && isPrime(a - p)) return `(${p}, ${a - p})`;
  }
  return null;
}

for (const a of [4, 10, 100, 1000, 1000000]) {
  tries = 0;
  console.log(`A = ${a}: ${primeSumByTesting(a)}, ${tries} divisions`);
}
tries = 0;
for (let a = 4; a <= 20000; a += 2) primeSumByTesting(a);
console.log("all 9999 even A from 4 to 20000:", tries, "divisions");
```

```text
A = 4: (2, 2), 0 divisions
A = 10: (3, 7), 2 divisions
A = 100: (3, 97), 9 divisions
A = 1000: (3, 997), 31 divisions
A = 1000000: (17, 999983), 1801 divisions
all 9999 even A from 4 to 20000: 1479576 divisions
```

````

For **one** A it is cheap: A = 10⁶ takes 1,801 divisions, because p = 17 already works. The cost is in the number of questions: 9,999 questions between 4 and 20,000 cost 1,479,576 divisions.

### Step 2: build the table once

Build the sieve up to the biggest A, once, and answer each question with looks at the table: p is the first number where both `is_prime[p]` and `is_prime[A - p]` hold.

````carousel

```python
# Step 2: build a table of the primes once, and answer each question from
# it. The sieve of Eratosthenes marks every number up to the biggest A.
# Then a question A costs one look at the table for each p tried: p is
# the first number where both p and A - p are marked as primes. We count
# the crossings of the sieve and the looks. Step 1 is the check, for
# every even A from 4 to 2000.
def sieve(n):
    is_prime = [True] * (n + 1)
    is_prime[0] = is_prime[1] = False
    crossings = 0
    p = 2
    while p * p <= n:
        if is_prime[p]:
            for m in range(p * p, n + 1, p):
                is_prime[m] = False
                crossings += 1
        p += 1
    return is_prime, crossings


def prime_sums(questions):
    is_prime, crossings = sieve(max(questions))
    answers, looks = [], 0
    for a in questions:
        p = 2
        while True:
            looks += 1
            if is_prime[p] and is_prime[a - p]:
                break
            p += 1
        answers.append((p, a - p))
    return answers, crossings, looks


def prime_sum_slow(a):
    def prime(n):
        return n > 1 and all(n % d for d in range(2, n))
    return next((p, a - p) for p in range(2, a // 2 + 1)
                if prime(p) and prime(a - p))


answers, crossings, looks = prime_sums([4, 10, 100, 1000, 10**6])
print("answers:", answers)
print("10^6: the sieve makes", crossings, "crossings once, then",
      looks, "looks")
questions = list(range(4, 20001, 2))
answers, crossings, looks = prime_sums(questions)
print(f"all {len(questions)} even A from 4 to 20000: "
      f"{crossings} crossings, {looks} looks")
print("the biggest first prime in that range:", max(p for p, _ in answers))
wrong = sum(prime_sums([a])[0][0] != prime_sum_slow(a)
            for a in range(4, 2001, 2))
print("every even A from 4 to 2000 against step 1:", wrong, "wrong")
```

```text
answers: [(2, 2), (3, 7), (3, 97), (3, 997), (17, 999983)]
10^6: the sieve makes 2122048 crossings once, then 23 looks
all 9999 even A from 4 to 20000: 35485 crossings, 110409 looks
the biggest first prime in that range: 173
every even A from 4 to 2000 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: build a table of the primes once, and answer each question from
// it. The sieve of Eratosthenes marks every number up to the biggest A.
// Then a question A costs one look at the table for each p tried: p is
// the first number where both p and A - p are marked as primes. We count
// the crossings of the sieve and the looks. Step 1 is the check, for
// every even A from 4 to 2000.
function sieve(n) {
  const isPrime = new Array(n + 1).fill(true);
  isPrime[0] = isPrime[1] = false;
  let crossings = 0;
  for (let p = 2; p * p <= n; p++) {
    if (isPrime[p]) {
      for (let m = p * p; m <= n; m += p) {
        isPrime[m] = false;
        crossings += 1;
      }
    }
  }
  return [isPrime, crossings];
}

function primeSums(questions) {
  const [isPrime, crossings] = sieve(Math.max(...questions));
  const answers = [];
  let looks = 0;
  for (const a of questions) {
    let p = 2;
    for (;;) {
      looks += 1;
      if (isPrime[p] && isPrime[a - p]) break;
      p += 1;
    }
    answers.push([p, a - p]);
  }
  return [answers, crossings, looks];
}

function primeSumSlow(a) {
  const prime = (n) => {
    if (n < 2) return false;
    for (let d = 2; d < n; d++) if (n % d === 0) return false;
    return true;
  };
  for (let p = 2; p <= a / 2; p++) {
    if (prime(p) && prime(a - p)) return [p, a - p];
  }
  return null;
}

let [answers, crossings, looks] = primeSums([4, 10, 100, 1000, 1000000]);
const pairs = answers.map(([p, q]) => `(${p}, ${q})`);
console.log("answers: [" + pairs.join(", ") + "]");
console.log("10^6: the sieve makes", crossings, "crossings once, then",
  looks, "looks");
const questions = [];
for (let a = 4; a <= 20000; a += 2) questions.push(a);
[answers, crossings, looks] = primeSums(questions);
console.log(`all ${questions.length} even A from 4 to 20000: ` +
  `${crossings} crossings, ${looks} looks`);
console.log("the biggest first prime in that range:",
  Math.max(...answers.map(([p]) => p)));
let wrong = 0;
for (let a = 4; a <= 2000; a += 2) {
  if (primeSums([a])[0][0].join() !== primeSumSlow(a).join()) wrong++;
}
console.log("every even A from 4 to 2000 against step 1:", wrong,
  "wrong");
```

```text
answers: [(2, 2), (3, 7), (3, 97), (3, 997), (17, 999983)]
10^6: the sieve makes 2122048 crossings once, then 23 looks
all 9999 even A from 4 to 20000: 35485 crossings, 110409 looks
the biggest first prime in that range: 173
every even A from 4 to 2000 against step 1: 0 wrong
```

````

For the 9,999 questions it takes 35,485 crossings for the sieve and 110,409 looks, instead of 1,479,576 divisions. The biggest first prime for any A up to 20,000 is 173, so the scan is short. The check is step 1 for every even A up to 2,000. For a single A, step 1 is the better program: the table pays when there are many questions, or when other questions need the table as well.

## Prime Addition: the fewest primes with a given sum

[Prime Addition](/practice/code/prime-addition/) asks for the **fewest primes that add up to A** (a prime may be used again), for A from 2 to 2 × 10⁹.

### By hand

What is the fewest primes that add up to 11? To 12? To 27?

<details>
<summary>Answer</summary>

11 is a prime: **1**. 12 = 5 + 7: **2** (it is not a prime). 27 is odd and not a prime: with two primes it would need 2 + 25, and 25 is not prime, so it needs **3**: 3 + 5 + 19.

</details>

### Step 1: a table of the fewest, one number at a time

It is the coin problem with the primes as coins: `best[x] = 1 + the smallest best[x - p]` over the primes p up to x.

````carousel

```python
# Step 1, the slow way: Prime Addition. What is the fewest primes that
# add up to A (a prime may be used again)? It is the coin problem with
# the primes as coins: best[x] = 1 + the smallest best[x - p] over the
# primes p up to x. We count the table cells looked at.
def fewest_primes_table(limit):
    primes = [p for p in range(2, limit + 1)
              if all(p % d for d in range(2, int(p ** 0.5) + 1))]
    best = [0] + [None] * limit
    looks = 0
    for x in range(1, limit + 1):
        for p in primes:
            if p > x:
                break
            looks += 1
            if best[x - p] is not None and (
                    best[x] is None or best[x - p] + 1 < best[x]):
                best[x] = best[x - p] + 1
    return best, looks


best, looks = fewest_primes_table(30)
print("fewest primes for 1 to 30:", best[1:])
for a in (100, 1000, 2000):
    best, looks = fewest_primes_table(a)
    print(f"A up to {a}: {looks} looks, and best[{a}] = {best[a]}")
print("A = 10^9: far too many cells")
```

```text
fewest primes for 1 to 30: [None, 1, 1, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 3, 2, 1, 2]
A up to 100: 1465 looks, and best[100] = 2
A up to 1000: 92041 looks, and best[1000] = 2
A up to 2000: 329253 looks, and best[2000] = 2
A = 10^9: far too many cells
```

<!-- slide -->

```javascript
// Step 1, the slow way: Prime Addition. What is the fewest primes that
// add up to A (a prime may be used again)? It is the coin problem with
// the primes as coins: best[x] = 1 + the smallest best[x - p] over the
// primes p up to x. We count the table cells looked at.
function fewestPrimesTable(limit) {
  const primes = [];
  for (let p = 2; p <= limit; p++) {
    let prime = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) prime = false;
    if (prime) primes.push(p);
  }
  const best = new Array(limit + 1).fill(null);
  best[0] = 0;
  let looks = 0;
  for (let x = 1; x <= limit; x++) {
    for (const p of primes) {
      if (p > x) break;
      looks += 1;
      const before = best[x - p];
      if (before !== null && (best[x] === null || before + 1 < best[x])) {
        best[x] = before + 1;
      }
    }
  }
  return [best, looks];
}

const name = (x) => (x === null ? "None" : x);
const show = (xs) => "[" + xs.map(name).join(", ") + "]";
let [best, looks] = fewestPrimesTable(30);
console.log("fewest primes for 1 to 30:", show(best.slice(1)));
for (const a of [100, 1000, 2000]) {
  [best, looks] = fewestPrimesTable(a);
  console.log(`A up to ${a}: ${looks} looks, and best[${a}] = ${best[a]}`);
}
console.log("A = 10^9: far too many cells");
```

```text
fewest primes for 1 to 30: [None, 1, 1, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 3, 2, 1, 2]
A up to 100: 1465 looks, and best[100] = 2
A up to 1000: 92041 looks, and best[1000] = 2
A up to 2000: 329253 looks, and best[2000] = 2
A = 10^9: far too many cells
```

````

The table for 1 to 30 shows the pattern: 1 cannot be made, primes are 1, even numbers are 2, and 27 is 3. The table costs 1,465 looks up to 100 and 329,253 up to 2,000, and A = 10⁹ is out of reach.

### Step 2: read the pattern

A prime needs 1. An even number above 2 needs 2: Goldbach, with the check up to 4 × 10¹⁸ that Wikipedia reports. An odd number that is not a prime is a sum of two primes only if one of them is 2, the only even prime, so exactly when `A - 2` is a prime; otherwise it needs 3, because every odd number above 7 is a sum of three odd primes: Wikipedia states this as the weak Goldbach conjecture and says Harald Helfgott proved it. So one primality test is enough.

````carousel

```python
# Step 2, the finished version: look at what the table shows. A prime
# needs 1 prime. An even number above 2 needs 2 (Goldbach: every even
# number above 2 is a sum of two primes, which has been checked by
# computer far beyond 10^9). An odd number that is not a prime is a
# sum of 2 exactly when A - 2 is a prime, since an odd sum of two primes
# has to use the only even prime, 2; otherwise it needs 3 (every odd
# number above 7 is a sum of three odd primes, a proven theorem). So a
# primality test is all that is needed. Step 1 is the check, up to 2000.
from math import isqrt


def is_prime(n):
    return n > 1 and all(n % d for d in range(2, isqrt(n) + 1))


def fewest_primes(a):
    if is_prime(a):
        return 1
    if a % 2 == 0 or is_prime(a - 2):
        return 2
    return 3


def fewest_primes_table(limit):
    primes = [p for p in range(2, limit + 1) if is_prime(p)]
    best = [0] + [None] * limit
    for x in range(1, limit + 1):
        for p in primes:
            if p <= x and best[x - p] is not None:
                if best[x] is None or best[x - p] + 1 < best[x]:
                    best[x] = best[x - p] + 1
    return best


row = [fewest_primes(a) for a in range(2, 31)]
print("fewest primes for 2 to 30:", row)
for a in (10**9, 999999937, 999999999, 1000000011, 1999999973):
    print(f"A = {a}: {fewest_primes(a)}")
best = fewest_primes_table(2000)
wrong = sum(fewest_primes(a) != best[a] for a in range(2, 2001))
print("every A from 2 to 2000 against step 1:", wrong, "wrong")
```

```text
fewest primes for 2 to 30: [1, 1, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 3, 2, 1, 2]
A = 1000000000: 2
A = 999999937: 1
A = 999999999: 3
A = 1000000011: 2
A = 1999999973: 1
every A from 2 to 2000 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: look at what the table shows. A prime
// needs 1 prime. An even number above 2 needs 2 (Goldbach: every even
// number above 2 is a sum of two primes, which has been checked by
// computer far beyond 10^9). An odd number that is not a prime is a
// sum of 2 exactly when A - 2 is a prime, since an odd sum of two primes
// has to use the only even prime, 2; otherwise it needs 3 (every odd
// number above 7 is a sum of three odd primes, a proven theorem). So a
// primality test is all that is needed. Step 1 is the check, up to 2000.
function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

function fewestPrimes(a) {
  if (isPrime(a)) return 1;
  if (a % 2 === 0 || isPrime(a - 2)) return 2;
  return 3;
}

function fewestPrimesTable(limit) {
  const primes = [];
  for (let p = 2; p <= limit; p++) if (isPrime(p)) primes.push(p);
  const best = new Array(limit + 1).fill(null);
  best[0] = 0;
  for (let x = 1; x <= limit; x++) {
    for (const p of primes) {
      if (p <= x && best[x - p] !== null) {
        if (best[x] === null || best[x - p] + 1 < best[x]) {
          best[x] = best[x - p] + 1;
        }
      }
    }
  }
  return best;
}

const row = [];
for (let a = 2; a <= 30; a++) row.push(fewestPrimes(a));
console.log("fewest primes for 2 to 30: [" + row.join(", ") + "]");
for (const a of [1e9, 999999937, 999999999, 1000000011, 1999999973]) {
  console.log(`A = ${a}: ${fewestPrimes(a)}`);
}
const best = fewestPrimesTable(2000);
let wrong = 0;
for (let a = 2; a <= 2000; a++) if (fewestPrimes(a) !== best[a]) wrong++;
console.log("every A from 2 to 2000 against step 1:", wrong, "wrong");
```

```text
fewest primes for 2 to 30: [1, 1, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 3, 2, 1, 2]
A = 1000000000: 2
A = 999999937: 1
A = 999999999: 3
A = 1000000011: 2
A = 1999999973: 1
every A from 2 to 2000 against step 1: 0 wrong
```

````

The table of step 1 gives the same answers for every A from 2 to 2,000. For A near 10⁹ the answers need one or two primality tests of at most 31,623 divisions each: 10⁹ needs 2, the prime 999,999,937 needs 1, 999,999,999 needs 3, and 1,000,000,011 needs 2, because 1,000,000,009 is prime.

## Prime Subsequences: choosing among the primes

[Prime Subsequences](/practice/code/prime-subsequences/) gives a list of numbers up to 10⁶ and asks how many **non-empty subsequences hold only primes**, modulo 10⁹ + 7. A subsequence keeps some items in their places, so two equal values in different places are different choices.

### By hand

How many for [5, 9, 4, 13, 8, 2]?

<details>
<summary>Answer</summary>

The primes are 5, 13 and 2. Every non-empty choice among them counts: {5}, {13}, {2}, {5, 13}, {5, 2}, {13, 2} and {5, 13, 2}: **7**.

</details>

### Step 1: try every choice of items

````carousel

```python
# Step 1, the slow way: Prime Subsequences. A subsequence keeps some of
# the items in their places (two equal values in different places are
# different choices). How many non-empty subsequences hold only primes?
# Try every choice of items, with a bit for each item, and look at the
# chosen ones. We count the choices.
def is_prime(n):
    return n > 1 and all(n % d for d in range(2, int(n ** 0.5) + 1))


def prime_subsequences_slow(a):
    count = 0
    for mask in range(1, 1 << len(a)):
        chosen = [a[i] for i in range(len(a)) if mask >> i & 1]
        if all(is_prime(x) for x in chosen):
            count += 1
    return count, (1 << len(a)) - 1


cases = ([2, 3, 4], [1, 4, 6], [7, 7], [2, 3, 5, 7, 11],
         [5, 9, 4, 13, 8, 2])
for a in cases:
    print(f"{str(a):22s} -> {prime_subsequences_slow(a)}")
print("n = 100,000: 2^100000 - 1 choices")
```

```text
[2, 3, 4]              -> (3, 7)
[1, 4, 6]              -> (0, 7)
[7, 7]                 -> (3, 3)
[2, 3, 5, 7, 11]       -> (31, 31)
[5, 9, 4, 13, 8, 2]    -> (7, 63)
n = 100,000: 2^100000 - 1 choices
```

<!-- slide -->

```javascript
// Step 1, the slow way: Prime Subsequences. A subsequence keeps some of
// the items in their places (two equal values in different places are
// different choices). How many non-empty subsequences hold only primes?
// Try every choice of items, with a bit for each item, and look at the
// chosen ones. We count the choices.
function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

function primeSubsequencesSlow(a) {
  let count = 0;
  for (let mask = 1; mask < 2 ** a.length; mask++) {
    const chosen = a.filter((_, i) => (mask >> i) & 1);
    if (chosen.every(isPrime)) count += 1;
  }
  return `(${count}, ${2 ** a.length - 1})`;
}

const cases = [[2, 3, 4], [1, 4, 6], [7, 7], [2, 3, 5, 7, 11],
  [5, 9, 4, 13, 8, 2]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(22)} -> ${primeSubsequencesSlow(a)}`);
}
console.log("n = 100,000: 2^100000 - 1 choices");
```

```text
[2, 3, 4]              -> (3, 7)
[1, 4, 6]              -> (0, 7)
[7, 7]                 -> (3, 3)
[2, 3, 5, 7, 11]       -> (31, 31)
[5, 9, 4, 13, 8, 2]    -> (7, 63)
n = 100,000: 2^100000 - 1 choices
```

````

It is right, with a bit for each item; the cost is 2ⁿ − 1 choices, and for 100,000 items that is not a number a program can count to.

### Step 2: 2^k − 1

Only the k items that are primes can be chosen, and each of them is in or out, with the choice "all out" not allowed: `2^k - 1` subsequences. The other items are never chosen. Count the primes with the table of the sieve (up to the biggest item), then compute `2^k` by fast power, mod 10⁹ + 7, since k can be 78,498.

````carousel

```python
# Step 2, the finished version: a subsequence of primes is any non-empty
# choice among the items that are primes, and the others are not chosen.
# With k prime items there are 2^k - 1 such choices (each of the k items
# is in or out, and not all out). Count the primes with the table of the
# sieve, then 2^k by fast power, modulo 10^9 + 7 (the number is huge).
# Step 1 is the check, on random lists of up to 12 items.
MOD = 10**9 + 7


def sieve(n):
    is_prime = [True] * (n + 1)
    is_prime[0] = is_prime[1] = False
    p = 2
    while p * p <= n:
        if is_prime[p]:
            for m in range(p * p, n + 1, p):
                is_prime[m] = False
        p += 1
    return is_prime


def prime_subsequences(a):
    is_prime = sieve(max(a))
    k = sum(1 for x in a if is_prime[x])
    return (pow(2, k, MOD) - 1) % MOD, k


def slow(a):
    def prime(n):
        return n > 1 and all(n % d for d in range(2, n))
    return sum(all(prime(a[i]) for i in range(len(a)) if mask >> i & 1)
               for mask in range(1, 1 << len(a)))


for a in ([2, 3, 4], [1, 4, 6], [7, 7], [2, 3, 5, 7, 11]):
    print(f"{str(a):16s} -> {prime_subsequences(a)}")
print("1 to 100000:", prime_subsequences(list(range(1, 100001))))
print("1 to 10^6:", prime_subsequences(list(range(1, 10**6 + 1))))
seed = 4
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(1 + seed % 50)
    wrong += prime_subsequences(items)[0] != slow(items)
print("300 random lists against step 1:", wrong, "wrong")
```

```text
[2, 3, 4]        -> (3, 2)
[1, 4, 6]        -> (0, 0)
[7, 7]           -> (3, 2)
[2, 3, 5, 7, 11] -> (31, 5)
1 to 100000: (272561650, 9592)
1 to 10^6: (812839219, 78498)
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: a subsequence of primes is any non-empty
// choice among the items that are primes, and the others are not chosen.
// With k prime items there are 2^k - 1 such choices (each of the k items
// is in or out, and not all out). Count the primes with the table of the
// sieve, then 2^k by fast power, modulo 10^9 + 7 (the number is huge).
// Step 1 is the check, on random lists of up to 12 items.
const MOD = 1000000007n;

function sieve(n) {
  const isPrime = new Array(n + 1).fill(true);
  isPrime[0] = isPrime[1] = false;
  for (let p = 2; p * p <= n; p++) {
    if (isPrime[p]) for (let m = p * p; m <= n; m += p) isPrime[m] = false;
  }
  return isPrime;
}

function powMod(base, exp, mod) {
  let result = 1n;
  base %= mod;
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % mod;
    base = (base * base) % mod;
    exp >>= 1n;
  }
  return result;
}

function primeSubsequences(a) {
  const isPrime = sieve(a.reduce((m, x) => Math.max(m, x), 0));
  const k = a.filter((x) => isPrime[x]).length;
  const count = (powMod(2n, BigInt(k), MOD) - 1n + MOD) % MOD;
  return [Number(count), k];
}

const text = ([count, k]) => `(${count}, ${k})`;

function slow(a) {
  const prime = (n) => {
    if (n < 2) return false;
    for (let d = 2; d < n; d++) if (n % d === 0) return false;
    return true;
  };
  let count = 0;
  for (let mask = 1; mask < 2 ** a.length; mask++) {
    if (a.every((x, i) => !((mask >> i) & 1) || prime(x))) count += 1;
  }
  return count;
}

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
for (const a of [[2, 3, 4], [1, 4, 6], [7, 7], [2, 3, 5, 7, 11]]) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(16)} -> ${text(primeSubsequences(a))}`);
}
console.log("1 to 100000:", text(primeSubsequences(range(100000))));
console.log("1 to 10^6:", text(primeSubsequences(range(1000000))));
let seed = 4;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 12);
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(1 + (seed % 50));
  }
  if (primeSubsequences(items)[0] !== slow(items)) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
[2, 3, 4]        -> (3, 2)
[1, 4, 6]        -> (0, 0)
[7, 7]           -> (3, 2)
[2, 3, 5, 7, 11] -> (31, 5)
1 to 100000: (272561650, 9592)
1 to 10^6: (812839219, 78498)
300 random lists against step 1: 0 wrong
```

````

For the numbers 1 to 100,000 there are 9,592 primes, and the answer is 272,561,650 (mod 10⁹ + 7); for 1 to 10⁶ there are 78,498 primes and the answer is 812,839,219. The check is step 1 on 300 random lists of up to 12 items. (JavaScript uses `BigInt` for the power, because the products reach 10¹⁸.)

## The day's problems

- **Number Of Open Doors**: toggle N doors in N passes, which are open: the squares. On the site already as [Count the Open Doors](/practice/code/count-the-open-doors/).
- **Count of divisors** (new): the number of divisors of each element, from its factorization. [Solve it](/practice/code/count-of-divisors/).
- **Distinct Primes** (new): the different primes that divide the items of a list. [Solve it](/practice/code/distinct-primes/).
- **Lucky Numbers** (new): the numbers up to A with exactly two different primes. [Solve it](/practice/code/lucky-numbers/).
- **Prime Sum** (new): two primes with a given even sum, the smaller as small as possible, for many questions. [Solve it](/practice/code/prime-sum/).
- **Prime Addition** (new): the fewest primes with a given sum. [Solve it](/practice/code/prime-addition/).
- **Prime Subsequences** (new): the non-empty subsequences of primes. [Solve it](/practice/code/prime-subsequences/).
- **Aptitude 47**: a quiz whose text the map does not give; the quiz set of this lecture stands in for it.

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| is n prime (one number) | divide by d up to √n | O(√n) |
| all the primes up to n | sieve of Eratosthenes | O(n log log n) |
| factorize many numbers up to M | smallest prime factor table, then divide out | O(M log log M) once, O(log x) each |
| the number of divisors of x | product of `(exponent + 1)` | O(log x) after the table |
| the different primes of a list | the primes seen in the factorizations | O(log x) per item |
| how many different primes has every x up to A | a counter that each prime adds 1 to at its multiples | O(A log log A) |
| two primes with an even sum, many questions | the sieve table, scan p | O(A log log A) once, a few looks each |
| the fewest primes with sum A | 1, 2 or 3 by the rule | O(√A) |
| subsequences of only primes | `2^k - 1` mod 10⁹ + 7 | O(M log log M + n + log k) |

## A recipe

1. **Write the slow way and count what it tries.** A test for each number, a division for each candidate or a rescan for each question is the thing to remove.
2. **Ask whether many questions share a table.** If so, build it once with a sieve and make each question a look.
3. **Cross out from `p * p`, and stop at `p * p > n`.**
4. **Write down something more than "composite":** the first prime that reaches a number is its smallest prime factor, and a counter says how many primes reached it.
5. **Count with exponents:** divisors are `(a + 1)` for each prime, and subsequences of k items are `2^k - 1`.
6. **Check against the slow way** on many small inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| 1 | not a prime | counting it as a prime: `is_prime[1] = False` |
| The sieve table | size `n + 1`, to hold the index n | size n: the last number is off the end |
| The first multiple to cross | `p * p`, and only while `p * p <= n` | `2 * p`: correct, but slower; or looping p up to n |
| `p * p` in a 32-bit integer | a 64-bit integer, or check `p <= n // p` | `p * p` for p near 10⁵: it overflows 2³¹ |
| The smallest prime factor of a prime | the prime itself | 0 or 1 |
| The divisors of 1 | 1: no primes, the product is empty | 0 |
| The factorization of x | loop while `x > 1`, reading `spf[x]` | looping to x: it stops at 1 |
| The counters of different primes | add 1 only from a number whose counter is still 0 (a prime) | adding 1 from every number's multiples: a composite would add its primes again, and the counts would be wrong |
| Prime Addition for odd A | try `A - 2` first | trying two odd primes: an odd sum needs the even prime 2 |
| `2^k` for k near 80,000 | fast power mod 10⁹ + 7 | `2 ** k` exactly: it has 24,000 digits |
| JavaScript tables | `Uint8Array` or `Array.fill`, with `BigInt` for big products | an array of booleans built by pushing |

## Cheat sheet

| When you see | Think |
|---|---|
| "all primes up to n", "count the primes below n" | sieve |
| "factorize many numbers", "smallest prime factor" | spf table |
| "number of divisors" | product of `(exponent + 1)` |
| "different prime factors of every number" | counter sieve |
| "an even number as two primes" | sieve table, scan p |
| "fewest primes with sum A" | 1 / 2 (even, or `A - 2` prime) / 3 |
| "subsequences of primes" | `2^k - 1` |

```mermaid
flowchart TD
  Q["A question about<br>primes"] --> W{"How many numbers?"}
  W -->|"one number"| T["Divide up to the<br>square root"]
  W -->|"all up to n"| S["Sieve of Eratosthenes"]
  S --> F{"What do you need?"}
  F -->|"which are primes"| P["The table is_prime"]
  F -->|"the factorization"| X["Smallest prime<br>factor table"]
  F -->|"how many primes each"| C["Counter: each prime<br>adds 1 to its multiples"]
  X --> D["Divisors:<br>product of exponent + 1"]
```

## Real-world examples

- **Public-key cryptography.** RSA builds a key from two large primes. Finding them uses probabilistic tests and not the sieve, because the primes have hundreds of digits; the table of small primes that the sieve gives is often used first, to throw out most candidates that a small prime divides.
- **Hash tables.** A table whose size is a prime spreads keys with a regular pattern, because a step that is not a multiple of the size is coprime to it, as in the last lecture.
- **Splitting evenly.** A set of n items can be split into equal groups in as many ways as n has divisors: for n = 12 the group sizes are 1, 2, 3, 4, 6 and 12, six ways, so a program that tries every grouping needs the divisor count to know how many there are.
- **Number-theory libraries.** Factoring many numbers (to reduce fractions, to find a totient) starts from a table of smallest prime factors, the same table as here.
- **Counting primes.** There are 78,498 primes below a million and 664,579 below ten million, which is the size of table that these problems need and a sieve builds in memory.

## Practice

### 1. The sieve by hand

Which numbers are crossed out by 5 in the sieve for n = 60, and where does the sieve stop?

<details>
<summary>Answer</summary>

5 starts at 5 × 5 = 25 (10, 15 and 20 were crossed out by 2 and 3) and visits 25, 30, 35, 40, 45, 50, 55 and 60; the new ones are 25, 35 and 55. The sieve stops after 7, because the next number to try, 8, has 8 × 8 = 64, more than 60.

</details>

### 2. The smallest prime factor

Write `spf[x]` for x from 2 to 20, and factorize 84 by reading it.

<details>
<summary>Answer</summary>

spf for 2 to 20: 2, 3, 2, 5, 2, 7, 2, 3, 2, 11, 2, 13, 2, 3, 2, 17, 2, 19, 2. For 84: spf[84] = 2, leaves 42; spf[42] = 2, leaves 21; spf[21] = 3, leaves 7; spf[7] = 7, leaves 1. So 84 = 2 × 2 × 3 × 7, in 4 reads.

</details>

### 3. Divisors

How many divisors do 84 and 100 have?

<details>
<summary>Answer</summary>

84 = 2² × 3 × 7: (2 + 1)(1 + 1)(1 + 1) = **12**. 100 = 2² × 5²: (2 + 1)(2 + 1) = **9**, odd because 100 is a square.

</details>

### 4. Distinct primes

How many different primes divide the items of [30, 49, 8, 77]?

<details>
<summary>Answer</summary>

30 = 2 · 3 · 5, 49 = 7², 8 = 2³, 77 = 7 · 11: the primes are 2, 3, 5, 7 and 11: **5**.

</details>

### 5. Lucky numbers

How many numbers from 1 to 40 have exactly two different primes?

<details>
<summary>Answer</summary>

Up to 30 they are 6, 10, 12, 14, 15, 18, 20, 21, 22, 24, 26 and 28: 12 numbers. From 31 to 40: 33 = 3 · 11, 34 = 2 · 17, 35 = 5 · 7, 36 = 2² · 3², 38 = 2 · 19, 39 = 3 · 13 and 40 = 2³ · 5: 7 numbers (31 and 37 are primes, and 32 = 2⁵ has only one). The total is 12 + 7 = **19**.

</details>

### 6. Prime Sum

What are the answers for A = 20 and A = 100?

<details>
<summary>Answer</summary>

20: p = 2 gives 18 (not prime), p = 3 gives 17 (prime): **(3, 17)**. 100: p = 2 gives 98, p = 3 gives 97 (prime): **(3, 97)**.

</details>

### 7. Prime Addition

What is the fewest primes that add up to 9, 15, 30 and 29?

<details>
<summary>Answer</summary>

9: odd, not a prime, and 9 − 2 = 7 is prime: **2** (2 + 7). 15: 15 − 2 = 13 is prime: **2** (2 + 13). 30: even: **2** (7 + 23). 29: a prime: **1**.

</details>

### 8. Subsequences

How many non-empty subsequences of only primes does [2, 2, 4, 3, 1] have?

<details>
<summary>Answer</summary>

The primes are 2, 2 and 3 (the two 2s are in different places, so they are different choices): k = 3, and 2³ − 1 = **7**.

</details>

## Project: a prime toolkit

1. Write the sieve with a `bytearray` and slice assignment (`is_prime[p * p::p] = bytes(...)`) and time it for 10⁷.
2. Write `smallest_prime_factors(m)` and `factorize(x)`, and test them against trial division for every x below 10⁵.
3. Write `totient_all(n)`: Euler's totient (how many numbers up to x are coprime to x) for every x up to n, from the smallest prime factors, using `phi(x) = x × the product of (1 - 1/p)`, and check it with the gcd of the last lecture.
4. Check Goldbach for every even number up to 10⁶ and print the biggest first prime.
5. Count the twin primes (p and p + 2 both prime) below 10⁶.
6. A challenge: the segmented sieve, which finds the primes in the range `[L, R]` with `R - L` small and R up to 10¹², using the primes up to √R.
7. A challenge: the numbers up to A with exactly three different primes, and with an odd number of divisors (the squares), in one pass.

## Interview questions

> [!interview] "Print all the primes up to n."
> The sieve of Eratosthenes: a table of booleans, take the next number that is not crossed out, cross out its multiples from `p * p`, and stop when `p * p > n`. O(n log log n) time and O(n) memory, against O(n √n) for testing each number.

> [!interview] "Factorize many numbers up to M quickly."
> Build the smallest prime factor table with the same sieve, writing the prime the first time a number is reached. Then each number is factorized in O(log x) by reading `spf[x]` and dividing. O(M log log M) once.

> [!interview] "Count the divisors of every number in a list."
> Factorize each with the table and multiply `(exponent + 1)` over the primes. For one number without a table, count in pairs up to √n.

> [!interview] "How many numbers up to A have exactly k different prime factors?"
> A counter per number; each prime (a number whose counter is 0 when reached) adds 1 to all its multiples; count the numbers whose counter is k. O(A log log A).

> [!interview] "Write an even number as the sum of two primes, with the smaller as small as possible."
> Scan p = 2, 3, ... until both p and A − p are primes; Goldbach's conjecture, checked by computer for every even number up to 4 × 10¹⁸, says that one exists. With a sieve table the scan is a few looks. For a single A, trial division is enough.

> [!interview] "What is the fewest primes that add up to n?"
> 1 if n is a prime; 2 if n is even, or if n − 2 is a prime; otherwise 3 (weak Goldbach, a proven theorem for odd numbers above 7, and strong Goldbach for the even case).

## Quiz

1. How many divisors does 72 have?
   - A) 9
   - B) 10
   - C) 12
   - D) 18
2. For which first multiple of 7 does the sieve of Eratosthenes start crossing out?
   - A) 7
   - B) 14
   - C) 49
   - D) 77
3. For n = 200, what is the largest p that the loop of the sieve (`p * p <= n`) still looks at?
   - A) 14
   - B) 20
   - C) 100
   - D) 199
4. What is the smallest prime factor of 91?
   - A) 3
   - B) 7
   - C) 13
   - D) 91
5. What is the fewest primes that add up to 27?
   - A) 1
   - B) 2
   - C) 3
   - D) 4
6. How many non-empty subsequences of only primes does [2, 3, 5, 6, 7] have?
   - A) 4
   - B) 15
   - C) 16
   - D) 31

<details>
<summary>Show Answer Key</summary>

1. **C**: 72 = 2³ × 3², so (3 + 1)(2 + 1) = 12.
2. **C**: 14, 21, 28, ... have a smaller prime factor and are crossed out already, so the first one to cross out is 7 × 7 = 49.
3. **A**: 14 × 14 = 196 is at most 200, and 15 × 15 = 225 is more. (The primes that cross anything out are 2, 3, 5, 7, 11 and 13.)
4. **B**: 91 = 7 × 13, and the smaller is 7.
5. **C**: 27 is odd and not a prime, and 25 = 27 − 2 is not a prime, so 3 are needed (3 + 5 + 19).
6. **B**: the primes are 2, 3, 5 and 7, and 2⁴ − 1 = 15 (6 is not a prime).

</details>

For more practice, take the full quiz set [Primes: the sieve, factorization and sums](/practice/quiz/primes-the-sieve-factorization-and-sums/) (16 questions).

## Glossary

- **Prime:** a whole number above 1 whose only divisors are 1 and itself; **composite:** a number above 1 that is not prime.
- **Sieve of Eratosthenes:** finding the primes by crossing out the multiples of each prime.
- **Smallest prime factor (spf):** the smallest prime that divides a number; the table `spf[x]` gives a factorization in one step per prime factor.
- **Fundamental theorem of arithmetic:** every integer above 1 is a prime or a product of primes, in only one way up to the order.
- **Divisor function:** the number of divisors, the product of `(exponent + 1)` over the primes of the number.
- **Goldbach's conjecture:** every even number above 2 is the sum of two primes; unproven, but checked by computer up to 4 × 10¹⁸.
- **Subsequence:** some of the items of a list, kept in their places.

## Practice problems for this lecture

The problem map sets 8 problems for this lecture's day: six coding problems are new, Number Of Open Doors is on the site already, and Aptitude 47 is a quiz.

| Problem | Level | |
|---|---|---|
| Number Of Open Doors: the doors left open (the squares) | Beginner | [Solve it now](/practice/code/count-the-open-doors/) |
| Count of divisors: the divisors of each element | Intermediate | [Solve it now](/practice/code/count-of-divisors/) |
| Distinct Primes: the different primes of a list | Beginner | [Solve it now](/practice/code/distinct-primes/) |
| Lucky Numbers: exactly two different primes | Intermediate | [Solve it now](/practice/code/lucky-numbers/) |
| Prime Sum: two primes with an even sum | Beginner | [Solve it now](/practice/code/prime-sum/) |
| Prime Addition: the fewest primes with a given sum | Beginner | [Solve it now](/practice/code/prime-addition/) |
| Prime Subsequences: subsequences of only primes | Beginner | [Solve it now](/practice/code/prime-subsequences/) |
| Aptitude 47: a quiz, stood in for by this lecture's quiz set | Beginner | [Take the quiz](/practice/quiz/primes-the-sieve-factorization-and-sums/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Primes: the sieve, factorization and sums](/practice/quiz/primes-the-sieve-factorization-and-sums/) (16 questions).

## Go deeper on the site

- [Introduction to Problem Solving](../../02-problem-solving-foundations-1/01-introduction-to-problem-solving/README.md): the prime test up to the square root, and [Count Primes](/practice/code/count-primes/), [Is Prime](/practice/code/is-prime/) and [Count Factors](/practice/code/count-factors/)
- [Basics of Maths 2](../../02-problem-solving-foundations-1/13-basics-of-maths-2/README.md): the doors, and why 10⁹ + 7
- [Maths: GCD](../05-maths-gcd/README.md): coprime numbers and the lcm
- [Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md): fast power mod a prime, which `2^k - 1` uses
- The [problem map](/practice/problem-map/#lecture-36): this lecture's place in the program

## Further reading & sources

- [Sieve of Eratosthenes](https://en.wikipedia.org/wiki/Sieve_of_Eratosthenes) (Wikipedia) - finds the primes by iteratively marking the multiples of each prime as composite; it is enough to start marking at the square of the prime, the sieving stops at the square root of the limit, and the time is O(n log log n).
- [Fundamental theorem of arithmetic](https://en.wikipedia.org/wiki/Fundamental_theorem_of_arithmetic) (Wikipedia) - every integer greater than 1 is either prime or can be represented uniquely as a product of primes, up to the order of the factors.
- [Divisor function](https://en.wikipedia.org/wiki/Divisor_function) (Wikipedia) - the number of divisors of n is the product of the `(a_i + 1)` over the exponents a_i of its prime factorization.
- [Goldbach's conjecture](https://en.wikipedia.org/wiki/Goldbach%27s_conjecture) (Wikipedia) - every even integer above 2 is the sum of two primes; verified by computer up to 4 × 10¹⁸; the weak version, that every odd integer above 7 is the sum of three odd primes, was proved by Harald Helfgott.

## Next
