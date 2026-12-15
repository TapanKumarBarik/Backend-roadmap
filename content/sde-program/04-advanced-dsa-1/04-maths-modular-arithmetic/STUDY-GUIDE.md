# Maths: Modular Arithmetic
*equal remainders, division with the modular inverse, huge exponents, pairs counted by remainder, and two values in one cell*

> [!oneline] Remainders survive addition, subtraction and multiplication, but not division: dividing mod a prime p means multiplying by the modular inverse, and Fermat's little theorem says that the inverse of b is b^(p − 2), found by fast power in about log p steps. The same theorem lets an exponent be taken mod p − 1, so A^(B!) mod p needs only the remainder of B!, not B! itself. Two numbers leave the same remainder mod M exactly when M divides their difference. A sum is divisible by M when the remainders add up to 0 or M, so counting how many items had each remainder counts the pairs in one pass. And since a cell that holds old + n × new keeps two values below n at once, a list can be rearranged in place. Every section below goes in the same order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## Equal remainders

The task: the largest whole number M for which A mod M and B mod M are equal, for two different numbers A and B.

The slow way tries M from the larger of the two numbers down to 1 and stops at the first that works:

```pseudo
function largest_modulus_slow(A, B)             // O(max(A, B)) tries
    for M from max(A, B) down to 1
        if A mod M == B mod M
            return M
```

For A = 10⁹ and B = 10⁹ − 1 the answer is 1, after a billion tries. What the search ignores is what equal remainders mean: A and B sit the same distance past a multiple of M, so their **difference** is a multiple of M. M divides A − B, and the largest divisor of |A − B| is |A − B| itself.

```pseudo
function largest_modulus(A, B)                  // O(1)
    return abs(A - B)
```

> [!worked] Ten and three
> 10 mod 7 = 3 and 3 mod 7 = 3, and |10 − 3| = 7. A larger M does not work: 10 mod 8 = 2 and 3 mod 8 = 3. The search from the top would reach 7 after four tries, and the difference gives it at once.

> [!mistakes]
> - Trying the divisors of A or of B and not of the difference.
> - Forgetting that the two numbers must be different: for A = B every M works.
> - Returning the difference when it is 0 or negative: use the absolute value.

## Dividing mod a prime

Division does not work on remainders: (12 / 4) mod 8 is 3, but (12 mod 8) / (4 mod 8) is 1. What works is multiplication, so the division a ÷ b becomes a multiplication by the **inverse** of b: the number inv with b × inv ≡ 1. Then a ÷ b = a × inv, because b × (a × inv) = a × (b × inv) ≡ a. Wikipedia defines the modular multiplicative inverse of a as an integer x such that the product a x is congruent to 1 modulo m, and notes that it exists exactly when a and m are coprime. For a prime modulus p, every number from 1 to p − 1 has one.

The slow way tries x = 1, 2, 3, ... until b × x leaves the remainder 1:

```pseudo
function inverse_slow(b, p)                     // up to p - 1 tries
    for x from 1 to p - 1
        if b * x mod p == 1
            return x
```

Mod 10⁹ + 7 that can take a billion tries for one inverse. **Fermat's little theorem** says that for a prime p and a number b that p does not divide, b^(p − 1) ≡ 1 (mod p). So b × b^(p − 2) = b^(p − 1) ≡ 1: **the inverse of b is b^(p − 2)**, which fast power computes in about log₂ p steps, 30 squarings for 10⁹ + 7.

```pseudo
function power_mod(a, e, m)                     // O(log e)
    result = 1; base = a mod m
    while e > 0
        if e is odd: result = result * base mod m
        base = base * base mod m
        e = e div 2
    return result

function inverse(b, p)                          // p prime, p does not divide b
    return power_mod(b, p - 2, p)
```

> [!worked] Dividing five by three mod 13
> Every hour of the 13-hour clock has an inverse: 1, 7, 9, 10, 8, 11, 2, 5, 3, 4, 6, 12 for the hours 1 to 12. The inverse of 3 is 9 (27 = 1 + 26), so 5 ÷ 3 = 5 × 9 = 45 = 6 mod 13, and indeed 3 × 6 = 18 = 5 + 13.

> [!mistakes]
> - Using b^(m − 2) for a modulus m that is not prime: for m = 9, 2⁷ mod 9 is 2, not 1, though the inverse of 2 mod 9 exists (it is 5). Use the extended Euclidean algorithm.
> - Asking for the inverse of a multiple of p: none exists, and 0 is never an inverse.
> - Multiplying two numbers near 10⁹ in a language with 32-bit or double-precision integers: the product reaches 10¹⁸.

## A huge exponent

The task: A^(B!) mod 10⁹ + 7 for A and B up to 10⁵. Fast power handles an exponent of 10¹⁸ in about 60 steps, but 100,000! has about 456,574 digits.

The slow way computes B! exactly, and then uses fast power on that exponent:

```pseudo
function very_large_power_slow(A, B)            // B! has a huge number of digits
    e = 1
    for k from 2 to B
        e = e * k                               // exact, and enormous
    return power_mod(A, e, 10^9 + 7)
```

Fermat says A^(p − 1) ≡ 1 when the prime p does not divide A, so every block of p − 1 factors of A can be dropped: **A^e ≡ A^(e mod (p − 1))**. Only B! mod (p − 1) is needed, and a remainder taken after every multiplication keeps it small:

```pseudo
function very_large_power(A, B)                 // O(B + log p)
    p = 10^9 + 7
    e = 1
    for k from 2 to B
        e = e * k mod (p - 1)                   // never larger than p - 1
    return power_mod(A, e, p)
```

The reduction needs A not to be a multiple of p, which holds for A ≤ 10⁵; if it could be, the answer is 0 for a positive exponent.

> [!worked] Three to the power of five factorial, mod 7
> 5! = 120. The modulus 7 is prime and does not divide 3, so the exponent can be taken mod 6: 120 mod 6 = 0, and 3⁰ = 1. Check by the slow way: 3¹²⁰ mod 7 is 1, because 3⁶ = 729 = 1 mod 7 and 120 is a multiple of 6.

> [!mistakes]
> - Reducing the exponent mod p instead of mod p − 1.
> - Using the reduction when A is a multiple of p.
> - Computing B! exactly "because it fits in Python": it does, and each fast-power step then works on hundreds of thousands of digits.

## Pairs whose sum is divisible by M

The task: count the pairs of positions i < j with a[i] + a[j] divisible by M.

The slow way tries every pair, n(n − 1)/2 of them, 4,999,950,000 for n = 100,000:

```pseudo
function count_pairs_slow(a, M)                 // O(n^2)
    count = 0
    for i from 0 to length(a) - 1
        for j from i + 1 to length(a) - 1
            if (a[i] + a[j]) mod M == 0
                count = count + 1
    return count
```

A sum is divisible by M exactly when the two remainders add up to 0 or to M. An item with remainder r needs an earlier item with remainder (M − r) mod M. So carry a count of how many items have had each remainder, as in the carry-forward idea, and let each item add the count of its partners **before** it is counted itself:

```pseudo
function count_pairs(a, M)                      // O(n + M) time, O(M) space
    seen = array of M zeros                     // seen[r]: items with remainder r
    count = 0
    for each x in a
        r = x mod M
        count = count + seen[(M - r) mod M]     // earlier partners
        seen[r] = seen[r] + 1                   // now count x itself
    return count
```

The remainder 0 pairs with itself, and so does M/2 when M is even. No special case is needed: the item looks for its partners before it is counted, so it never pairs with itself.

> [!worked] The list 1, 2, 3, 4, 5, 6 with M = 3
> The remainders are 1, 2, 0, 1, 2, 0. The item 1 (remainder 1) needs a 2: none yet, total 0. The item 2 needs a 1: one, total 1. The 3 needs a 0: none, total 1. The 4 needs a 2: one, total 2. The 5 needs a 1: two, total 4. The 6 needs a 0: one, total 5. The pairs are (1, 2), (1, 5), (2, 4), (3, 6) and (4, 5).

> [!mistakes]
> - Looking up M − r instead of (M − r) mod M: for r = 0 it is M, which is not a remainder.
> - Counting the item before looking for partners, so that a remainder pairs with itself.
> - Forgetting that the count can exceed 10⁹ + 7 when the problem asks for it modulo that.

## Two values in one cell

The task: a permutation of 0 to n − 1 is given, and each a[i] must become a[a[i]], in place, with no second list.

The slow way writes the new values into a second list and copies them back, which costs a list as long as the first:

```pseudo
function rearrange_copy(a)                      // O(n) time, O(n) extra space
    b = a[a[i]] for every i
    return b
```

The difficulty in place is that writing a[0] = a[a[0]] destroys the old a[0], which a later index may still need. The way out is that every value is below n, so a cell can hold two values: store **old + n × new**. The old value is the remainder of the cell divided by n, and the new one is the quotient.

```pseudo
function rearrange_in_place(a)                  // O(n) time, O(1) extra space
    n = length(a)
    for i from 0 to n - 1
        a[i] = a[i] + (a[a[i]] mod n) * n       // mod n: the OLD value of that cell
    for i from 0 to n - 1
        a[i] = a[i] div n                       // keep only the new value
```

> [!worked] The list 3, 2, 0, 1
> n = 4. First pass: a[0] = 3 + (a[3] mod 4) × 4 = 3 + 4 = 7; a[1] = 2 + (a[2] mod 4) × 4 = 2; a[2] = 0 + (a[0] mod 4) × 4 = 0 + 3 × 4 = 12 (a[0] mod 4 is its old value, 3); a[3] = 1 + (a[1] mod 4) × 4 = 1 + 8 = 9. The list is 7, 2, 12, 9. Second pass: divide by 4: **1, 0, 3, 2**.

> [!mistakes]
> - Reading a[a[i]] without `mod n`: the cell may already hold two values.
> - Dividing by a base smaller than the largest value.
> - Applying it to values that can be n or more.

## A recipe

1. **Write the slow way and count what it tries.** A search over x, over M or over pairs is the thing to remove.
2. **Turn the condition into a remainder.** "Same remainder", "divisible" and "the inverse" are all statements about the remainder.
3. **Use the one theorem that fits.** Fermat gives the inverse and the exponent reduction, for a prime modulus.
4. **Count by remainder** when pairs are involved, and count the item after it has looked for its partners.
5. **Reduce at every step**, and use wide integers when a product can pass the integer size.
6. **Check against the slow way** on many small inputs.

```mermaid
flowchart TD
  Q["A problem with<br>a remainder in it"] --> W{"What is asked?"}
  W -->|"divide"| I["Inverse: b to the p - 2,<br>by fast power"]
  W -->|"a huge exponent"| E["Reduce the exponent<br>mod p - 1"]
  W -->|"equal remainders"| D["M divides A - B"]
  W -->|"pairs by sum"| C["Count each remainder,<br>pair r with M - r"]
  W -->|"two values per cell"| T["old + n * new"]
```
Figure: Which idea answers which kind of question with a remainder in it.

> [!model] A clock with a prime number of hours. Adding, subtracting and multiplying always land on an hour. Dividing by an hour b means finding the hour that, multiplied by b, lands on 1: on such a clock every hour except 0 has one, and Fermat says it is the hour you reach by multiplying b by itself p − 2 times. Counting pairs is sorting people into the hours of their remainders and matching each hour with its partner.

> [!say] "To divide mod a prime I multiply by the inverse, which is b to the power p minus 2 by Fermat's little theorem, with fast power. The same theorem lets me reduce a huge exponent mod p minus 1, so a factorial in the exponent only needs its remainder. For two numbers with equal remainders the largest modulus is their difference. To count pairs with a sum divisible by M I count the items of each remainder and pair r with M minus r, counting each item after it has looked for partners. And to rearrange in place with values below n I store old plus n times new in each cell."

## Key terms

- **Modular inverse:** for a modulus m, a number x with a × x ≡ 1; it exists exactly when a and m have no common factor.
- **Fermat's little theorem:** for a prime p and a not divisible by p, a^(p − 1) ≡ 1 (mod p).
- **Congruent:** leaving the same remainder when divided by the modulus.
- **Reducing the exponent:** replacing e by e mod (p − 1) in a^e mod p.
- **Remainder class:** all the numbers that leave one particular remainder.
- **In place:** changing the input list itself, using a constant amount of extra memory.

## Interview questions

### Compute (a / b) mod p, for a prime p. {basic}

Division becomes multiplication by the inverse: a × b^(p − 2) mod p. Fermat's little theorem says b^(p − 1) ≡ 1, so b^(p − 2) is the inverse, when p is prime and does not divide b. O(log p). Say that it fails for a composite modulus, and that b must not be a multiple of p.

### Find the largest M for which two numbers leave the same remainder. {basic}

M divides the difference, so the answer is |A − B|. Trying M from the top is O(max(A, B)).

### Compute A^(B!) mod 10⁹ + 7. {tricky}

The modulus is prime, so reduce the exponent mod 10⁹ + 6: compute B! mod (10⁹ + 6) with a loop that takes the remainder at every step, then use fast power. O(B + log p). Mention that if A is a multiple of the modulus the answer is 0.

### Count the pairs whose sum is divisible by M. {tricky}

Count how many items have each remainder. An item with remainder r pairs with the items whose remainder is (M − r) mod M. For each item, add the count of its partners seen so far, then count the item. O(n + M) time and O(M) memory, against O(n²) pairs. The remainders 0 and M/2 pair with themselves, which the order of the steps handles.

### Do a[i] = a[a[i]] in place, with values below n. {scenario}

Store old + n × new in each cell, reading the old value of a cell with mod n; then divide every cell by n. O(n) time, O(1) extra space. It works because every value is below n.

> [!cheat]
> - Same remainder mod M ⇔ M divides the difference; the largest M is |A − B|.
> - Inverse of b mod a prime p: b^(p − 2); a ÷ b = a × b^(p − 2). Not for a composite modulus; not for a multiple of p.
> - A^e mod p = A^(e mod (p − 1)) when p is prime and does not divide A.
> - Pairs with a sum divisible by M: count remainders; r pairs with (M − r) mod M; count the item after the lookup.
> - Two values in a cell: old + n × new; old = cell mod n, new = cell div n.
> - After each multiplication, take the remainder; use wide integers in JavaScript.

**Further reading:** Wikipedia, "Fermat's little theorem" · Wikipedia, "Modular multiplicative inverse"
