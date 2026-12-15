# Maths: Prime Numbers
*the sieve of Eratosthenes, the smallest prime factor table, the divisors of every number, the different primes of every number, and the sums of primes*

> [!oneline] Testing one number for primality costs about the square root of the number, but when many numbers are in question the better way is to cross out instead of test: the sieve of Eratosthenes takes the next number that is not crossed out, which is a prime, and crosses out its multiples from p × p on, stopping when p × p is more than n, in O(n log log n). The same sieve, writing down the first prime that reaches each number, gives the smallest prime factor of every number, so a number is factorized by reading the table, dividing, and reading again, one step for each prime factor. The divisors of a number are counted by the product of (exponent + 1), the different primes of a list are the primes seen in its factorizations, and a counter that each prime adds 1 to at its multiples gives the number of different primes of every number at once. Sums of primes then become reads of one table: an even number as two primes, the fewest primes with a given sum (1, 2 or 3 by a rule), and the subsequences of only primes, 2^k − 1. Every section below goes in the same order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## The sieve of Eratosthenes

The task: all the primes up to n.

The slow way tests every number from 2 to n with the square-root test, about n × √n divisions in all, 2,745,694 of them for n = 100,000:

```pseudo
function primes_by_testing(n)                   // about n * sqrt(n) divisions
    primes = empty list
    for x from 2 to n
        prime = true
        d = 2
        while d * d <= x
            if x mod d == 0
                prime = false
                break
            d = d + 1
        if prime: append x to primes
    return primes
```

The other way is to tell each number what divides it. When a prime p is found, cross out 2p, 3p, 4p, ... once and for all. A number that nobody crosses out has no divisor, so it is a prime:

```pseudo
function sieve_all_multiples(n)                 // 256,808 crossings for n = 100,000
    crossed = array of n + 1 false values
    primes = empty list
    for p from 2 to n
        if not crossed[p]
            append p to primes
            for m from 2 * p to n step p
                crossed[m] = true
    return primes
```

Two wastes remain. The multiples of p below p × p, such as 2p and 3p, have a smaller prime factor and were crossed out by it, so start at p × p. And a composite number up to n has a divisor of at most the square root of n, so it is crossed out by a prime of at most that, and the search for primes stops when p × p is more than n:

```pseudo
function sieve(n)                               // O(n log log n)
    crossed = array of n + 1 false values
    p = 2
    while p * p <= n
        if not crossed[p]
            for m from p * p to n step p
                crossed[m] = true
        p = p + 1
    return the numbers from 2 to n that are not crossed
```

> [!worked] The primes up to 30
> Take 2: cross out 4, 6, 8, ..., 30. Take 3: cross out 9, 12, 15, 18, 21, 24, 27, 30 (6 was crossed out by 2). Take 5: cross out 25 and 30. The next number, 7, has 49 more than 30, so stop. Standing: 2, 3, 5, 7, 11, 13, 17, 19, 23, 29. For n = 100 the sieve makes 104 crossings (146 when it starts at 2p), and for n = 1,000,000 it makes 2,122,048 for the 78,498 primes.

> [!mistakes]
> - Counting 1 as a prime.
> - A table of size n instead of n + 1: the number n has no place.
> - Starting at 2p: correct, but slower.
> - Writing p × p in a 32-bit integer for p near 10⁵: it overflows.

## Factorizing many numbers: the smallest prime factor

The task: the factorization of every number of a list, and from it the number of divisors of each number and the different primes of the whole list.

The slow way divides each number x by d = 2, 3, 4, ... while d × d is at most x, taking out every copy of d; what is left is 1 or one last prime. A prime near 10⁶ takes about 1,000 values of d, and 100,000 such numbers take up to 10⁸ divisions:

```pseudo
function factorize_by_trial(x)                  // up to sqrt(x) divisions
    factors = empty map from prime to exponent
    d = 2
    while d * d <= x
        while x mod d == 0
            factors[d] = factors[d] + 1
            x = x div d
        d = d + 1
    if x > 1: factors[x] = factors[x] + 1
    return factors
```

The sieve crosses a number out for the first time from the smallest prime that divides it. Write that prime down: spf[x], with spf[p] = p for a prime. Then a number is factorized by reading spf[x], dividing it out, reading the table at what is left, and repeating until 1: one step for each prime factor, at most about log₂ x of them:

```pseudo
function smallest_prime_factors(M)              // O(M log log M), once
    spf = array with spf[x] = x for x from 0 to M
    p = 2
    while p * p <= M
        if spf[p] == p
            for m from p * p to M step p
                if spf[m] == m: spf[m] = p
        p = p + 1
    return spf

function factorize(x, spf)                      // one step per prime factor
    factors = empty map from prime to exponent
    while x > 1
        p = spf[x]
        factors[p] = factors[p] + 1
        x = x div p
    return factors
```

The number of divisors is the product of (exponent + 1) over the primes: a divisor takes between 0 and the exponent copies of each prime. The different primes of a list are the primes that occur in any factorization:

```pseudo
function divisor_count(x, spf)                  // O(log x)
    count = 1
    for each prime p with exponent e in factorize(x, spf)
        count = count * (e + 1)
    return count

function distinct_primes(list, spf)             // O(n log M)
    seen = empty set
    for each x in list
        add every prime of factorize(x, spf) to seen
    return size of seen
```

> [!worked] The number 360
> spf[360] = 2 leaves 180; spf[180] = 2 leaves 90; spf[90] = 2 leaves 45; spf[45] = 3 leaves 15; spf[15] = 3 leaves 5; spf[5] = 5 leaves 1. So 360 = 2³ × 3² × 5, after 6 reads, and the number of divisors is (3 + 1)(2 + 1)(1 + 1) = 24. For the list 12, 18, 7, 100 the different primes are 2, 3, 7 and 5: 4 of them.

> [!mistakes]
> - Giving a prime the smallest prime factor 0 or 1: it is the prime itself.
> - Looping while x is at least 1 and not above 1.
> - Counting the divisors of 1 as 0: there are no primes, the product is empty, and the number is 1.
> - Treating two equal primes in different items as two different primes of the list.

## Lucky Numbers: the different primes of every number

The task: how many numbers from 1 to A have exactly two different prime divisors? (6 = 2 × 3 and 12 = 2² × 3 do; 4 and 30 do not.)

The slow way counts the different primes of each x by trial division, 254,433 divisions in all for A = 10,000:

```pseudo
function lucky_slow(A)                          // up to A * sqrt(A) divisions
    count = 0
    for x from 1 to A
        if the number of different primes of x by trial division == 2
            count = count + 1
    return count
```

Keep a counter for each number. When the sieve reaches a number whose counter is still 0, nothing smaller divides it, so it is a prime: add 1 to the counter of every multiple of it, itself included. Then the counter of x is the number of different primes of x, for every x at once:

```pseudo
function lucky(A)                               // O(A log log A)
    count = array of A + 1 zeros
    for p from 2 to A
        if count[p] == 0
            for m from p to A step p
                count[m] = count[m] + 1
    return the number of x from 1 to A with count[x] == 2
```

> [!worked] The numbers up to 20
> The counters of 1 to 12 are 0, 1, 1, 1, 1, 2, 1, 1, 1, 2, 1, 2. Up to 20, the numbers with the counter 2 are 6, 10, 12, 14, 15, 18 and 20: 7 numbers. Up to 10⁶ there are 288,726.

> [!mistakes]
> - Adding 1 from every number's multiples and not only from primes: a composite would add its primes again.
> - Testing `count[p] == 1` or comparing with the number: a prime is recognised by the counter still being 0 when the sieve reaches it.
> - Forgetting that 1 has no primes: its counter is 0.

## Prime Sum: two primes for an even number

The task: for each even number A above 2 in a list of questions, two primes that add up to A, with the smaller prime as small as possible.

The slow way tries p = 2, 3, 4, ... and tests both p and A − p with the square-root test, stopping at the first p where both are prime. Goldbach's conjecture says that such a p exists for every even A above 2, and Wikipedia reports that it has been checked by computer up to 4 × 10¹⁸. For one A this is cheap (1,801 divisions for A = 10⁶), but 9,999 questions between 4 and 20,000 cost 1,479,576 divisions:

```pseudo
function prime_sum_by_testing(A)                // a few candidates, sqrt(A) divisions
    p = 2
    while not (is_prime(p) and is_prime(A - p))
        p = p + 1
    return (p, A - p)
```

Build the table once, with the sieve up to the biggest A, and make each question a few looks:

```pseudo
function prime_sums(questions)                  // one sieve, then a few looks each
    is_prime = sieve table up to the largest question
    answers = empty list
    for each A in questions
        p = 2
        while not (is_prime[p] and is_prime[A - p])
            p = p + 1
        append (p, A - p) to answers
    return answers
```

> [!worked] A = 28
> p = 2: 26 is not prime. p = 3: 25 is not prime. p = 5: 23 is prime. The answer is (5, 23). For the 9,999 questions up to 20,000 the table costs 35,485 crossings and 110,409 looks, and the biggest first prime is 173.

> [!mistakes]
> - Building a sieve for every question: the table is built once.
> - Scanning p up to A: it stops at the first match, far below A / 2.
> - Building the table for a single question: trial division is cheaper.

## Prime Addition: the fewest primes with a given sum

The task: the fewest primes (a prime may be used again) that add up to A, for A from 2 to 2 × 10⁹.

The slow way is a table, the coin problem with the primes as coins: best[x] = 1 + the smallest best[x − p] over the primes p up to x. It costs 329,253 looks up to 2,000, and 10⁹ is out of reach:

```pseudo
function fewest_primes_table(limit)             // limit * (number of primes) looks
    best = array with best[0] = 0 and the rest undefined
    for x from 1 to limit
        for each prime p up to x
            if best[x - p] is defined and best[x - p] + 1 < best[x]
                best[x] = best[x - p] + 1
    return best
```

The table shows a pattern. A prime needs 1. An even number above 2 needs 2, by Goldbach. An odd number that is not a prime is a sum of two primes only if one of them is the only even prime, 2, so exactly when A − 2 is a prime; otherwise it needs 3, because every odd number above 7 is a sum of three odd primes (the weak Goldbach conjecture, which Wikipedia reports Harald Helfgott proved). So one primality test is enough:

```pseudo
function fewest_primes(A)                       // O(sqrt(A))
    if is_prime(A): return 1
    if A is even or is_prime(A - 2): return 2
    return 3
```

> [!worked] The numbers 11, 12 and 27
> 11 is a prime: 1. 12 is even and not a prime: 2 (5 + 7). 27 is odd and not a prime, and 27 − 2 = 25 is not a prime: 3 (3 + 5 + 19).

> [!mistakes]
> - Testing two odd primes for an odd A: an odd sum of two primes needs the even prime 2.
> - Answering 2 for every composite number: an odd one can need 3.
> - Treating the even case as proven: it is Goldbach's conjecture, checked far beyond the limits of the problem.

## Prime Subsequences: choosing among the primes

The task: how many non-empty subsequences of a list hold only primes, modulo 10⁹ + 7? A subsequence keeps some items in their places, so equal values in different places are different choices.

The slow way tries every choice of items, one bit for each, and checks that the chosen items are all primes: 2ⁿ − 1 choices, out of reach for n = 100,000:

```pseudo
function prime_subsequences_slow(a)             // 2^n choices
    count = 0
    for each non-empty choice of items of a
        if every chosen item is a prime
            count = count + 1
    return count
```

Only the k items that are primes can be chosen, and each is in or out, with "all out" not allowed: 2^k − 1. Count the primes with the table of the sieve, and compute 2^k by fast power, because k can be 78,498:

```pseudo
function prime_subsequences(a)                  // O(M log log M + n + log k)
    is_prime = sieve table up to the largest item
    k = number of items x of a with is_prime[x]
    return (power_mod(2, k, 10^9 + 7) - 1) mod (10^9 + 7)
```

> [!worked] The list 5, 9, 4, 13, 8, 2
> The primes are 5, 13 and 2, so k = 3 and the answer is 2³ − 1 = 7: {5}, {13}, {2}, {5, 13}, {5, 2}, {13, 2} and {5, 13, 2}.

> [!mistakes]
> - Computing 2^k exactly: for k near 80,000 it has 24,000 digits.
> - Forgetting to take away the empty choice.
> - Counting equal values in different places as one choice.

## A recipe

1. **Write the slow way and count what it tries.** A test for each number, a division for each candidate or a rescan for each question is the thing to remove.
2. **Ask whether many questions share a table.** If so, build it once with a sieve, and make each question a look.
3. **Cross out from p × p, and stop when p × p is more than n.**
4. **Write down more than "composite":** the first prime that reaches a number is its smallest prime factor, and a counter says how many primes reached it.
5. **Count with exponents:** the divisors are the product of (exponent + 1), and the subsequences of k items are 2^k − 1.
6. **Check against the slow way** on many small inputs.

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
Figure: Which table answers which question about primes.

> [!model] A hundred chart on a wall. Every time a new smallest number is not struck out, it is a prime, and you strike out every multiple of it, writing the prime beside each struck number if it is the first to reach it. After that every number has either nothing beside it (a prime) or its smallest prime factor, and a question about any number is a look at the wall, and not a calculation.

> [!say] "To list the primes up to n I use the sieve of Eratosthenes: take the next number not crossed out, cross out its multiples from p squared, and stop when p squared is more than n, which costs n log log n. If I write the first prime that reaches each number I have the smallest prime factor table, so I can factorize in one step per prime factor, count divisors as the product of exponent plus one, and collect the different primes of a list. A counter that each prime adds one to at its multiples gives the number of different primes of every number. Many questions about sums of primes then read the same table, and the subsequences of only primes are two to the number of primes minus one."

## Key terms

- **Prime:** a whole number above 1 whose only divisors are 1 and itself; **composite:** a number above 1 that is not prime.
- **Sieve of Eratosthenes:** finding the primes by crossing out the multiples of each prime.
- **Smallest prime factor (spf):** the smallest prime that divides a number; the table gives a factorization in one step per prime factor.
- **Fundamental theorem of arithmetic:** every integer above 1 is a prime or a product of primes, in only one way up to the order.
- **Divisor function:** the number of divisors, the product of (exponent + 1) over the primes of the number.
- **Goldbach's conjecture:** every even number above 2 is the sum of two primes; unproven, but checked by computer up to 4 × 10¹⁸.
- **Subsequence:** some of the items of a list, kept in their places.

## Interview questions

### Print all the primes up to n. {basic}

The sieve of Eratosthenes: a table of booleans, take the next number that is not crossed out, cross out its multiples from p × p, and stop when p × p is more than n. O(n log log n) time and O(n) memory, against about n × √n for testing each number.

### Factorize many numbers up to M quickly. {tricky}

Build the smallest prime factor table with the same sieve, writing the prime the first time a number is reached. Then each number is factorized in O(log x) by reading spf[x] and dividing. O(M log log M) once.

### Count the divisors of every number in a list. {basic}

Factorize each with the table and multiply (exponent + 1) over the primes. For one number without a table, count in pairs up to the square root.

### How many numbers up to A have exactly k different prime factors? {tricky}

A counter per number; each prime (a number whose counter is 0 when reached) adds 1 to all its multiples; count the numbers whose counter is k. O(A log log A).

### Write an even number as the sum of two primes, with the smaller as small as possible. {scenario}

Scan p = 2, 3, ... until both p and A − p are primes. Goldbach's conjecture, checked by computer up to 4 × 10¹⁸, says one exists. With a sieve table the scan is a few looks, and for a single A trial division is enough.

### What is the fewest primes that add up to n? {scenario}

1 if n is a prime; 2 if n is even, or if n − 2 is a prime; otherwise 3. The odd case is the proven weak Goldbach theorem; the even case is Goldbach's conjecture.

> [!cheat]
> - Prime test for one number: divide up to √n. All primes up to n: sieve, from p × p, while p × p ≤ n, O(n log log n).
> - spf table: write the first prime that reaches each number; factorize by reading spf[x] and dividing.
> - Divisors: product of (exponent + 1). Different primes of a list: the primes of the factorizations.
> - Different primes of every number: a counter; each prime adds 1 at its multiples.
> - Even A as two primes: sieve table, scan p. Fewest primes with sum A: 1, 2 (even, or A − 2 prime) or 3.
> - Subsequences of only primes: 2^k − 1 mod 10⁹ + 7.

**Further reading:** Wikipedia, "Sieve of Eratosthenes" · Wikipedia, "Fundamental theorem of arithmetic" · Wikipedia, "Divisor function" · Wikipedia, "Goldbach's conjecture"
