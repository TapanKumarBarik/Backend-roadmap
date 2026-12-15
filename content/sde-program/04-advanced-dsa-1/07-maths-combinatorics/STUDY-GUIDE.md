# Maths: Combinatorics
*choosing r of n with Pascal's rule, factorials and inverses, the rank of a permutation, and the rank of a word with repeated letters*

> [!oneline] C(n, r) counts the ways to choose r items out of n, and Pascal's rule C(n, r) = C(n − 1, r) + C(n − 1, r − 1), which says that the last item is either left out or taken, needs only additions, so it works modulo any number: one row of r + 1 cells updated in place from the right gives the answer in about n × r additions. A remainder cannot be divided, so the formula n! / (r! (n − r)!) is only usable modulo a prime p above n, where division is multiplication by the inverse x^(p − 2); two tables of factorials and inverse factorials then answer each question with two multiplications. The rank of a permutation of different letters is 1 plus, for every position, the number of smaller letters after it times the factorial of the number of letters after it; with repeated letters the factorial becomes the number of different arrangements of a multiset, left! divided by the product of the factorials of the counts, which one running number T keeps up to date in a single pass. Every section below goes in the same order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## Choosing r of n, modulo any m

The task: C(n, r) modulo m, for n up to 1,000 and any m, prime or not.

The slow way is the formula n! / (r! (n − r)!) with exact integers: put the n items in a row (n! orders), then forget the order inside the chosen r (r!) and inside the others ((n − r)!). The numbers are huge, 1000! has 2,568 digits, and the remainders cannot replace them: 10! mod 1000 divided by (3! mod 1000) × (7! mod 1000) mod 1000 is 3, but C(10, 3) mod 1000 is 120:

```pseudo
function ncr_exact(n, r, m)                     // exact big numbers
    return (n! div (r! * (n - r)!)) mod m
```

Look at the last item instead. A choice of r items either leaves it out (r of the other n − 1: C(n − 1, r) ways) or takes it (r − 1 of the other n − 1: C(n − 1, r − 1) ways). That is Pascal's rule, and it only adds, so the remainder can be taken at every step, for any m. Fill the table row by row up to column r:

```pseudo
function ncr_table(n, r, m)                     // n * r additions, n * r memory
    table = (n + 1) by (r + 1) array of zeros
    for i from 0 to n
        table[i][0] = 1 mod m
        for j from 1 to min(i, r)
            table[i][j] = (table[i - 1][j - 1] + table[i - 1][j]) mod m
    return table[n][r]
```

Row i needs only row i − 1, so keep one row, and update it from the right to the left: the cell on the left has not been changed yet when it is read.

```pseudo
function ncr_row(n, r, m)                       // n * r additions, r + 1 memory
    row = array of r + 1 zeros
    row[0] = 1 mod m
    for i from 1 to n
        for j from min(i, r) down to 1
            row[j] = (row[j] + row[j - 1]) mod m
    return row[r]
```

> [!worked] C(6, 3)
> The row after each item, for r = 3: 1 0 0 0; 1 1 0 0; 1 2 1 0; 1 3 3 1; 1 4 6 4; 1 5 10 10; 1 6 15 20. The last cell is C(6, 3) = 20. For n = 1000 and r = 500 the table needs 375,250 additions and 501,501 cells, the row only 501 cells.

> [!mistakes]
> - Dividing remainders.
> - Updating the row from the left to the right: the left cell is already the new one.
> - Starting the row with 1 and not with 1 mod m: for m = 1 every answer is 0.
> - Not using C(n, r) = C(n, n − r) to make r smaller.

## A prime modulus

The task: C(n, r) modulo a prime p above n, for n up to 10⁶.

The row method costs r (r + 1) / 2 + r (n − r) additions, 375,000,250,000 for C(10⁶, 5 × 10⁵), about an hour at a hundred million a second. With a prime modulus division is possible: the inverse of x is x^(p − 2) mod p (Fermat's little theorem). So C(n, r) = n! × inv(r!) × inv((n − r)!), with every factor taken mod p:

```pseudo
function ncr_mod_prime(n, r, p)                 // n + 2 * log p multiplications
    fact = array with fact[0] = 1
    for k from 1 to n
        fact[k] = fact[k - 1] * k mod p
    inv_r = power_mod(fact[r], p - 2, p)
    inv_nr = power_mod(fact[n - r], p - 2, p)
    return fact[n] * inv_r mod p * inv_nr mod p
```

The formula needs n below p: otherwise n! is a multiple of p, and for p = 3 and n = 4 it gives 0 where C(4, 1) leaves the remainder 1. Lucas's theorem, the product of the C(n_i, r_i) over the base-p digits, handles that case.

For many questions step 2 rebuilds n! each time. Build two tables once: fact[k] = k! and inv_fact[k], the inverse of k!. One fast power gives inv_fact[n], and the others follow from 1 / (k − 1)! = k / k!:

```pseudo
function build_tables(n, p)                     // O(n) once
    fact[0] = 1
    for k from 1 to n
        fact[k] = fact[k - 1] * k mod p
    inv_fact[n] = power_mod(fact[n], p - 2, p)
    for k from n down to 1
        inv_fact[k - 1] = inv_fact[k] * k mod p

function ncr(n, r)                              // O(1) per question
    return fact[n] * inv_fact[r] * inv_fact[n - r] mod p
```

> [!worked] C(8, 3) mod 11
> 8! mod 11 = 5. The inverse of 3! = 6 is 2 (6 × 2 = 12 = 1 + 11), and the inverse of 5! = 120 = 10 mod 11 is 10 (10 × 10 = 100 = 1 + 99). So 5 × 2 × 10 = 100, which is 1 mod 11, and indeed C(8, 3) = 56 = 55 + 1. For 100,000 questions with n = 10⁶ the rebuilt factorials cost about 10¹¹ multiplications, the two tables 2,200,045.

> [!mistakes]
> - Using the formula when n is at least p.
> - A composite modulus: the inverse x^(m − 2) is not an inverse there.
> - Rebuilding the factorials for every question.
> - Computing the inverse of every factorial with its own fast power: one is enough.

## Sorted Permutation Rank

The task: the place, counting from 1, of a word with all letters different among its permutations in dictionary order, modulo 1,000,003, for up to 95 letters.

The slow way lists the permutations in order and counts until the word: "view" is the 15th, "jihgfedcba" the 3,628,800th, and 20 letters already have 2,432,902,008,176,640,000:

```pseudo
function rank_by_listing(word)                  // up to n! permutations
    place = 0
    for each permutation of the sorted letters, in dictionary order
        place = place + 1
        if it equals word
            return place
```

A permutation comes before the word if it agrees with it up to some position i and then has a smaller letter there. Each letter after i that is smaller than word[i] could stand at i instead, and the other n − 1 − i letters can follow in any order: (n − 1 − i)! permutations each. Add them up over the positions:

```pseudo
function rank_distinct(word)                    // O(n^2), mod 1000003
    n = length(word)
    rank = 1
    for i from 0 to n - 1
        smaller = number of j > i with word[j] < word[i]
        rank = rank + smaller * factorial(n - 1 - i)
    return rank mod 1000003
```

> [!worked] The word view
> v has 2 smaller letters after it (e, i): 2 × 3! = 12. i has 1 (e): 1 × 2! = 2. e and w have none. The rank is 1 + 12 + 2 = 15. The last permutation of the 95 printable characters has the rank 95!, which is 274,623 mod 1,000,003.

> [!mistakes]
> - Counting the smaller letters before the position: they are already used.
> - Starting the rank at 0: the first permutation has the rank 1.
> - Using (n − i)! instead of (n − 1 − i)!.

## Sorted Permutation Rank with Repeats

The task: the same for a word whose letters may repeat, where equal permutations count once, for up to 1,000 letters, modulo 1,000,003.

The slow way lists the different permutations, choosing each unused letter once per place: "ddccbbaa" is the last of 2,520, where 8! = 40,320 would count each one 16 times.

```pseudo
function rank_by_listing_repeats(word)          // the number of different permutations
    place = 0
    for each different permutation of the letters, in dictionary order
        place = place + 1
        if it equals word: return place
```

The rule of the last section still holds, but the block that starts with a smaller letter c is now the number of different arrangements of the letters left once c is used: left! / (k1! k2! ...) for the counts k, which is exact and huge:

```pseudo
function rank_exact(word)                       // positions * letters * big divisions
    counts = number of each letter in word
    rank = 1
    for i from 0 to length(word) - 1
        for each letter c < word[i] with counts[c] > 0
            counts[c] = counts[c] - 1
            rank = rank + arrangements(counts)
            counts[c] = counts[c] + 1
        counts[word[i]] = counts[word[i]] - 1
    return rank
```

Keep one number T, the arrangements of the letters still unused, left! / product(count!). The ones that start with the letter c are T × count[c] / left, so the ones that start with a smaller letter are T × (the number of smaller letters) / left. Then T becomes the arrangements of what is left after word[i], T × count[word[i]] / left. Everything is taken mod 1,000,003, a prime, and the division by left is an inverse, which exists because left is below the prime:

```pseudo
function rank_mod(word)                         // O(n * alphabet), mod P = 1000003
    n = length(word)
    counts = number of each letter in word
    T = factorial(n) * product over letters of inverse(factorial(counts[c])) mod P
    rank = 1
    for i from 0 to n - 1
        left = n - i
        smaller = sum of counts[c] over letters c < word[i]
        rank = (rank + T * smaller * inverse(left)) mod P
        T = T * counts[word[i]] * inverse(left) mod P
        counts[word[i]] = counts[word[i]] - 1
    return rank
```

> [!worked] The word baab
> The letters are a, a, b, b: T = 4! / (2! 2!) = 6. Position 0 is b, with the smaller letter a (count 2) among 4 left: 6 × 2 / 4 = 3 arrangements come first (aabb, abab, abba), so the rank is 1 + 3 = 4. T becomes 6 × 2 / 4 = 3 (the arrangements of a, a, b). The next letters a, a, b have nothing smaller, so the rank stays 4.

> [!mistakes]
> - Counting n! permutations: equal ones are counted more than once.
> - Dividing by left with a modulus that is not a prime.
> - Forgetting to take the used letter out of the counts.

## A recipe

1. **Write the slow way and count what it tries:** n! exactly, the table of Pascal's triangle, or the list of all the permutations.
2. **Ask what the modulus allows.** No division unless the modulus is a prime above the numbers involved: then use inverses, otherwise find a recurrence that only adds.
3. **Split on the last item** ("in or out") to get a recurrence, and keep only the part of the table that the next step reads.
4. **Count the block that comes before** (a smaller letter here, then anything after) for a rank.
5. **Keep a running count** (T, a table of factorials) and update it with one multiplication and one division per step.
6. **Check against the slow way** on many small inputs.

```mermaid
flowchart TD
  Q["A counting question<br>mod a number"] --> W{"What is asked?"}
  W -->|"choose r of n"| M{"The modulus?"}
  M -->|"not a prime"| P["Pascal's rule:<br>one row, additions"]
  M -->|"a prime above n"| F["fact and inv_fact:<br>two multiplications"]
  M -->|"a prime, n at least p"| L["Lucas's theorem"]
  W -->|"the rank of a word"| R{"Repeated letters?"}
  R -->|"no"| D["sum of smaller letters<br>times factorials"]
  R -->|"yes"| T["T = left! over count!,<br>updated each position"]
```
Figure: Which method answers which counting question.

> [!model] A robot in a grid that may only step right or down. Every route is a word of right and down steps, and a route is decided by which of its steps are the downs: choosing r places out of n. Pascal's triangle adds up the routes that reach a cell from above and from the left. Ranking a word is walking down a tree of choices: at each position, every smaller letter opens a whole block of words that come first, and you add up the blocks you pass.

> [!say] "To choose r of n modulo any number I use Pascal's rule, because the last item is either taken or left out, and it only adds, so I keep one row and update it from the right in n times r steps. I cannot divide remainders, so for a prime modulus above n I use factorials and the inverse by Fermat's little theorem, with two tables built once so that every question is two multiplications. For the rank of a word I add, for every position, the smaller letters after it times the factorial of the letters left, and with repeated letters I keep the number of arrangements of the letters left and update it with a multiplication and a modular division."

## Key terms

- **Binomial coefficient C(n, r):** the number of ways to choose r items out of n when the order does not matter.
- **Pascal's rule:** C(n, r) = C(n − 1, r) + C(n − 1, r − 1).
- **Factorial n!:** 1 × 2 × ... × n, the number of orders of n different items.
- **Modular inverse:** for a prime p, the inverse of x is x^(p − 2); it turns a division into a multiplication.
- **Rank of a permutation:** its place, counting from 1, in the list of all its permutations in dictionary order.
- **Multiset arrangements:** left! divided by the product of the factorials of the counts.
- **Lucas's theorem:** C(m, n) mod p is the product of the C(m_i, n_i) over the base-p digits.

## Interview questions

### Compute C(n, r) mod m, where m is not prime. {basic}

Pascal's rule, C(n, r) = C(n − 1, r) + C(n − 1, r − 1): only additions, so the remainder can be taken at every step. Keep one row of r + 1 cells and update it from the right. O(n r) time, O(r) memory. Division is not available, because a remainder cannot be divided.

### Compute C(n, r) mod a prime p for n up to 10⁶. {tricky}

n! × inv(r!) × inv((n − r)!) mod p, with the inverse x^(p − 2) by fast power; it needs n below p. For many questions, build fact and inv_fact once, with inv_fact[k − 1] = inv_fact[k] × k, and answer each in O(1). For n at least p, Lucas's theorem.

### How many shortest routes are there across an a by b grid? {basic}

C(a + b − 2, a − 1): choose which of the a + b − 2 steps go down. With blocked cells, use a table of counts where each cell is the sum of the cell above and the cell to its left.

### Find the rank of a permutation of different letters in dictionary order. {tricky}

For each position i, count the letters after it that are smaller, multiply by (n − 1 − i)!, add them up and add 1. O(n²), or O(n log n) with a Fenwick tree for the counts. Take everything mod a prime if the answer is large.

### And if the letters can repeat? {scenario}

The block that starts with a smaller letter c is the number of different arrangements of the rest, left! / product(count!). Keep it as one number T, updated by T × count[c] / left, with the division as a modular inverse. O(n σ) for an alphabet of σ letters.

### Why can you not divide remainders? {basic}

(a / b) mod m is not (a mod m) / (b mod m): 10! / (3! 7!) is 120, but mod 1000 the factorials leave 800, 6 and 240, and 800 divided by 6 × 240 mod 1000 is 3. Dividing by b means multiplying by the inverse of b mod m, which exists exactly when gcd(b, m) = 1.

> [!cheat]
> - C(n, r) = C(n − 1, r) + C(n − 1, r − 1): additions only, any modulus; one row, updated from the right; C(n, r) = C(n, n − r).
> - Prime p above n: n! × inv(r!) × inv((n − r)!), inverse x^(p − 2); tables fact and inv_fact give O(1) per question.
> - A grid with a rows and b columns has C(a + b − 2, a − 1) routes.
> - Rank of a word of different letters: 1 + the sum of (smaller letters after i) × (n − 1 − i)!.
> - With repeats: T = left! / product(count!); smaller share T × smaller / left; T becomes T × count[word[i]] / left.
> - A remainder cannot be divided: use the inverse, and only for a prime modulus above the numbers.

**Further reading:** Wikipedia, "Pascal's triangle" · Wikipedia, "Lucas's theorem" · Wikipedia, "Factorial number system"
