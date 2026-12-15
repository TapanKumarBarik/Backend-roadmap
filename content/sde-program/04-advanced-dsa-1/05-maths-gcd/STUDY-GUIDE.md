# Maths: GCD
*Euclid's algorithm, the gcd of a list and of a range, one deletion, the lcm, the part of a number that shares nothing with another, restoring numbers from their gcds, and inverses for any modulus*

> [!oneline] The greatest common divisor of a and b does not change when the larger number is replaced by the difference, and many subtractions of the same number in a row are one division, so Euclid's algorithm replaces (a, b) by (b, a mod b) until the second number is 0 and needs only O(log min(a, b)) divisions, with the Fibonacci numbers as the worst case. The gcd of a list is a fold that starts from 0, so the last player's health in Pubg is the gcd of all the healths, and a range of two or more consecutive numbers has the gcd 1 because neighbours share nothing. The gcd of a list without one item is the gcd of the part before it and the part after it, which two arrays of prefix and suffix gcds give in one pass each. The lcm is a divided by gcd(a, b), times b, which counts the numbers divisible by two numbers; dividing A by gcd(A, B) again and again leaves the largest divisor of A that is coprime to B; the biggest value of a table of pairwise gcds is one of the hidden numbers; and the extended algorithm writes the gcd as a × x + b × y, which is the inverse for any modulus when the gcd is 1. Every section below goes in the same order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## The greatest common divisor

The task: gcd(A, B), the largest number that divides both A and B, for A and B up to 10⁹.

The slow way tries the numbers from the smaller of the two down to 1 and stops at the first that divides both:

```pseudo
function gcd_scan(a, b)                         // O(min(a, b)) tries
    for g from min(a, b) down to 1
        if a mod g == 0 and b mod g == 0
            return g
```

For A = 10⁹ and B = 10⁹ − 1 the answer is 1, after a billion tries. A number that divides a and b also divides a − b, and a number that divides b and a − b also divides a. So the pairs (a, b) and (a − b, b) have exactly the same common divisors, and the larger number can be replaced by the difference until the two are equal:

```pseudo
function gcd_subtract(a, b)                     // up to max(a, b) subtractions
    while a != b
        if a > b
            a = a - b
        else
            b = b - a
    return a
```

That is still slow for (10⁶, 1): it takes away 1 a million times. But many subtractions of the same number in a row are one division, since a − b − b − ... leaves a mod b. So replace (a, b) by (b, a mod b), and stop when the second number is 0, because every number divides 0:

```pseudo
function gcd(a, b)                              // O(log min(a, b)) divisions
    while b != 0
        r = a mod b
        a = b
        b = r
    return a
```

The remainder a mod b is less than a / 2: if b is at most a / 2 then a mod b is less than b, and otherwise a mod b = a − b is less than a / 2. So after two divisions both numbers have at least halved, and the number of divisions is at most about 2 × log₂ of the smaller number, about 60 for 10⁹. The worst case is two neighbours in the Fibonacci numbers: gcd(1,134,903,170, 701,408,733) takes 43 divisions. The lcm comes from the gcd as lcm(a, b) = a div gcd(a, b) × b.

> [!worked] gcd(1071, 462)
> 1071 = 2 × 462 + 147, then 462 = 3 × 147 + 21, then 147 = 7 × 21 + 0. The last divisor is 21, after 3 divisions, where the scan from 462 would try 442 numbers. And gcd(12, 18) takes 3 divisions too: the first one, 12 = 0 × 18 + 12, only swaps the two.

> [!mistakes]
> - Stopping when the remainder is 1 instead of 0: the answer is the last nonzero remainder, and gcd(a, 0) = a.
> - Subtracting one step at a time for large inputs: (10⁹, 1) needs 999,999,999 subtractions.
> - Computing a × b before dividing by the gcd for the lcm: the product can overflow.

## Pubg: the last player's health

The task: n players have whole-number healths above 0. When a player of health x attacks a player of health y, y's health becomes y − x, and a player whose health is 0 or below is out. What is the smallest health the last player can have?

The slow way lets the weakest player hit the strongest again and again, until all healths are equal:

```pseudo
function last_health_slow(health)               // up to max(health) attacks
    while max(health) != min(health)
        strongest = position of the largest health
        health[strongest] = health[strongest] - min(health)
    return health[0]
```

Let g be the gcd of all the healths. Every health starts as a multiple of g, and taking a multiple of g away from a multiple of g leaves a multiple of g, so no living player can have less than g. And the attacks above are Euclid's subtractions, which reach g. So the answer is the gcd of the whole list, which is a fold: gcd(gcd(a, b), c) and so on, from 0, because gcd(0, x) = x:

```pseudo
function last_health(health)                    // O(n log max(health))
    g = 0
    for each h in health
        g = gcd(g, h)
    return g
```

> [!worked] The healths 6, 10, 15
> gcd(6, 10) = 2 and gcd(2, 15) = 1. The attacks of the slow way take 9 steps to reach [1, 1, 1]: 6 hits 15 and 10, 4 hits 9 and 6, 2 hits 5, 4 and 3, and then 1 hits 2 and 2.

> [!mistakes]
> - Starting the fold from 1: every gcd is then 1.
> - Starting from the first item without a check for an empty list.
> - Thinking the order of the items matters: the gcd of a list does not depend on it.

## Enumerating GCD: a range of numbers

The task: the largest number that divides every number from A to B, both included.

The slow way folds the gcd over the whole range:

```pseudo
function range_gcd_slow(A, B)                   // B - A + 1 gcds, up to 10^9
    g = 0
    for x from A to B
        g = gcd(g, x)
    return g
```

Two neighbours n and n + 1 have no common divisor but 1, because a number that divides both divides their difference, 1. A range of two or more numbers contains two neighbours, so its gcd divides 1:

```pseudo
function range_gcd(A, B)                        // O(1)
    if A == B
        return A
    return 1
```

> [!worked] The ranges 6 to 9 and 5 to 5
> The range 6, 7, 8, 9 holds the neighbours 6 and 7, so the answer is 1. The range 5 to 5 has one number, so the answer is 5.

> [!mistakes]
> - Looping over a range of 10⁹ numbers.
> - Answering 1 for a range of one number: the answer is that number.
> - Looking for a pattern in the gcd of the first and the last number: gcd(6, 9) = 3, but the range 6 to 9 has the gcd 1.

## Delete one

The task: delete exactly one item of a list of at least two numbers, so that the gcd of the items left is as large as possible.

The slow way tries each deletion and takes the gcd of all the others, which is n × (n − 1) gcds, 9,999,900,000 for n = 100,000:

```pseudo
function best_delete_slow(a)                    // O(n^2) gcds
    best = 0
    for i from 0 to length(a) - 1
        g = 0
        for j from 0 to length(a) - 1
            if j != i
                g = gcd(g, a[j])
        best = max(best, g)
    return best
```

The gcd of everything except a[i] is the gcd of the part before i and the part after i. Two arrays carry the gcd of every prefix and of every suffix, one pass each, with 0 for an empty part since gcd(0, x) = x, so the first and last item need no special case:

```pseudo
function best_delete(a)                         // O(n log max(a)) time, O(n) space
    n = length(a)
    prefix = array of n + 1 zeros               // prefix[i]: gcd of a[0 .. i - 1]
    suffix = array of n + 1 zeros               // suffix[i]: gcd of a[i .. n - 1]
    for i from 0 to n - 1
        prefix[i + 1] = gcd(prefix[i], a[i])
    for i from n - 1 down to 0
        suffix[i] = gcd(suffix[i + 1], a[i])
    best = 0
    for i from 0 to n - 1
        best = max(best, gcd(prefix[i], suffix[i + 1]))
    return best
```

> [!worked] The list 24, 36, 12, 18
> prefix = [0, 24, 12, 12, 6] and suffix = [6, 6, 6, 18, 0]. Deleting a[0] leaves gcd(0, 6) = 6, a[1] leaves gcd(24, 6) = 6, a[2] leaves gcd(12, 18) = 6 and a[3] leaves gcd(12, 0) = 12. The best is 12, by deleting 18.

> [!mistakes]
> - Rebuilding the gcd of the others for every deletion.
> - Indexing the suffix as suffix[i] instead of suffix[i + 1]: that would keep a[i] in.
> - Forgetting that one item left has the gcd of nothing, 0.

## Largest Coprime Divisor

The task: the largest divisor X of A with gcd(X, B) = 1, that is, X shares no prime with B.

The slow way tries X from A down to 1:

```pseudo
function largest_coprime_slow(A, B)             // up to A tries
    for X from A down to 1
        if A mod X == 0 and gcd(X, B) == 1
            return X
```

The largest such X keeps every prime of A that B does not have, with its full power, and drops every prime that B has. The gcd g = gcd(A, B) holds some of the shared primes, so divide A by g. A prime that is in A more times than in B is not gone yet, so take the gcd again, and repeat until it is 1:

```pseudo
function largest_coprime(A, B)                  // O(log^2 A): at most about 60 rounds
    g = gcd(A, B)
    while g != 1
        A = A div g
        g = gcd(A, B)
    return A
```

> [!worked] A = 96 and B = 2
> 96 = 2⁵ × 3 and B = 2 holds one 2, so every round takes out one 2: A becomes 48, 24, 12, 6 and then 3, after 5 rounds, and gcd(3, 2) = 1. The answer is 3.

> [!mistakes]
> - Dividing by the gcd once: a prime that B has once but A has several times is still there.
> - Dividing B instead of A.
> - Using the slow search for A near 10⁹ or 10¹⁸.

## Divisor game

The task: how many numbers from 1 to A are divisible by both B and C, for A up to 10¹⁸?

The slow way tests every number:

```pseudo
function count_slow(A, B, C)                    // O(A)
    count = 0
    for x from 1 to A
        if x mod B == 0 and x mod C == 0
            count = count + 1
    return count
```

A number is divisible by both B and C exactly when it is divisible by their least common multiple, the smallest positive number that both divide. Writing B = g × b and C = g × c with g = gcd(B, C), b and c are coprime and the lcm is g × b × c, which is B div g × C. The multiples of the lcm up to A are A div lcm. Divide before multiplying, so the product cannot overflow:

```pseudo
function count_divisible(A, B, C)               // O(log min(B, C))
    lcm = (B div gcd(B, C)) * C
    return A div lcm
```

> [!worked] The numbers up to 100 divisible by 4 and 6
> gcd(4, 6) = 2, so lcm = 4 div 2 × 6 = 12, and the numbers are 12, 24, 36, 48, 60, 72, 84, 96: 100 div 12 = 8.

> [!mistakes]
> - Using B × C instead of the lcm: 4 × 6 = 24 counts only 4 numbers up to 100, and misses 12, 36, 60 and 84.
> - Computing B × C first, which can overflow when B and C are near 10⁹.
> - Counting the numbers divisible by B **or** C with the same formula: for that, subtract the count of both once, A div B + A div C − A div lcm.

## All GCD Pair

The task: n positive numbers are hidden. The table of the gcd of every pair (i, j), each number with itself included, is given as n × n values in any order. Find the numbers.

The slow way tries every choice of n values from the different values of the table, builds the table of the choice and compares. Every hidden number is in the table as gcd(x, x), so it is complete, but there are about 2.5 × 10²² choices for n = 20 and 100 different values:

```pseudo
function restore_slow(table, n)                 // every choice of n values: huge
    for each choice of n values from the different values of table
        if the table of gcds of the choice equals table
            return the choice
```

The biggest value in the table is a hidden number: gcd(x, x) = x puts every hidden number in the table, and a gcd is never bigger than the numbers it comes from. Take it, and cross out what it explains: its own entry once, and gcd(new, earlier) twice for each number taken before, since the table has both (i, j) and (j, i). Every value left is a gcd that involves a number not taken yet, so the biggest value left is the next hidden number:

```pseudo
function restore(table, n)                      // O(n^2) gcds
    left = count of each value in table
    found = empty list
    repeat n times
        v = the largest value with left[v] > 0
        left[v] = left[v] - 1
        for each y in found
            g = gcd(v, y)
            left[g] = left[g] - 2
        append v to found
    return found sorted from smallest to largest
```

> [!worked] The table 3, 3, 1, 3, 6, 2, 1, 2, 4
> The counts are 1 twice, 2 twice, 3 three times, 4 once and 6 once. Take 6. The biggest left is 4: take it, and cross out gcd(4, 6) = 2 twice. The biggest left is 3: take it, and cross out gcd(3, 6) = 3 twice and gcd(3, 4) = 1 twice. The table is empty, and the numbers are 3, 4 and 6.

> [!mistakes]
> - Crossing out gcd(new, earlier) once: the table has the pair in both orders.
> - Forgetting to cross out the item's own entry.
> - Taking the largest value of the original table every time, instead of the largest value left.

## Dividing when the modulus is not prime

The task: the inverse of c mod m, the number x with c × x mod m = 1, for any modulus m. It exists exactly when gcd(c, m) = 1.

The slow way tries x from 1 to m − 1, as for a prime modulus. The formula c^(m − 2) of the lecture on modular arithmetic is only right for a prime: 3⁶ mod 8 is 1, and the inverse of 3 mod 8 is 3:

```pseudo
function inverse_slow(c, m)                     // up to m - 1 tries
    for x from 1 to m - 1
        if c * x mod m == 1
            return x
    return none
```

Euclid's algorithm can keep every remainder written as a × x + b × y. The start is a = a × 1 + b × 0 and b = a × 0 + b × 1, each new remainder is the old one minus q times the next, and the same rule updates x and y. The last nonzero remainder is the gcd, written as a × x + b × y. Run it on (m, c): when the gcd is 1, m × x + c × y = 1, so c × y mod m = 1 and y is the inverse:

```pseudo
function extended_gcd(a, b)                     // O(log min(a, b)): a*x + b*y = g
    old_r = a
    r = b
    old_x = 1
    x = 0
    old_y = 0
    y = 1
    while r != 0
        q = old_r div r
        t = old_r - q * r
        old_r = r
        r = t
        t = old_x - q * x
        old_x = x
        x = t
        t = old_y - q * y
        old_y = y
        y = t
    return (old_r, old_x, old_y)                // (g, x, y)

function inverse(c, m)                          // any modulus, O(log m)
    (g, x, y) = extended_gcd(m, c)
    if g != 1
        return none
    return y mod m                              // y can be negative; mod makes it >= 0
```

> [!worked] The inverse of 3 mod 8
> extended_gcd(8, 3): 8 = 2 × 3 + 2 gives 2 = 8 × 1 + 3 × (−2); 3 = 1 × 2 + 1 gives 1 = 8 × (−1) + 3 × 3. So the gcd is 1, y = 3, and 3 × 3 = 9 = 1 + 8.

> [!mistakes]
> - Using c^(m − 2) when m is not prime.
> - Returning y when the gcd is not 1: there is no inverse, as for 4 mod 10.
> - Forgetting that y can be negative: take it mod m.

## A recipe

1. **Write the slow way and count what it tries.** A scan down from the smaller number, a loop over a range or a deletion that rescans the list is the thing to remove.
2. **Look for the invariant.** gcd(a, b) = gcd(a − b, b) = gcd(b, a mod b), and the gcd of a list does not depend on the order.
3. **Turn many subtractions into one division**, and a rescan of the other items into a prefix and a suffix.
4. **Use 0 as the start** of a gcd fold, and for an empty part: gcd(0, x) = x.
5. **Divide before multiplying** in the lcm.
6. **Check against the slow way** on many small inputs.

```mermaid
flowchart TD
  Q["A problem with<br>a gcd in it"] --> W{"What is asked?"}
  W -->|"two numbers"| E["Euclid:<br>(a, b) to (b, a mod b)"]
  W -->|"a list or a range"| F["Fold from 0,<br>or 1 for 2 neighbours"]
  W -->|"one item deleted"| P["Prefix and<br>suffix gcd"]
  W -->|"divisible by two numbers"| L["lcm = a / gcd * b"]
  W -->|"the part A shares with B"| D["Divide A by gcd<br>until it is 1"]
  W -->|"an inverse, m not prime"| X["Extended Euclid"]
```
Figure: Which idea answers which kind of question with a gcd in it.

> [!model] A floor 18 by 12 that must be tiled with square tiles of one size. Cut the biggest square, 12 by 12, off the floor: what is left is a strip 6 by 12, and any tile that fits the floor fits the strip. Keep cutting the biggest square off what is left, and when nothing is left the last square is the largest tile that fits, the gcd. A list is tiled by the tile that fits all its floors at once, and the tile of two neighbouring numbers is always 1.

> [!say] "To get the gcd I replace the pair by the second number and the remainder until the remainder is 0, which takes O(log) divisions, because the remainder is less than half of the larger number and so every two steps both numbers halve. The gcd of a list is a fold from 0, and of a range of two or more numbers it is 1, since neighbours are coprime. To delete one item I keep the gcd of every prefix and every suffix, and the answer for an item is the gcd of the two around it. The lcm is a over the gcd times b, divided first, and the extended algorithm gives the inverse for any modulus when the gcd is 1."

## Key terms

- **GCD (greatest common divisor):** the largest number that divides every number of a group.
- **LCM (least common multiple):** the smallest positive number that every number of a group divides; for two numbers, a div gcd(a, b) × b.
- **Coprime:** two numbers whose only common divisor is 1, that is, whose gcd is 1.
- **Euclid's algorithm:** replacing (a, b) by (b, a mod b) until the second number is 0.
- **Bézout coefficients:** whole numbers x and y with a × x + b × y = gcd(a, b), found by the extended Euclidean algorithm.
- **Fold:** combining a list into one value by applying an operation from the left.
- **Prefix and suffix gcd:** the gcd of the items before a place, and of the items from a place on.

## Interview questions

### Compute gcd(a, b), and say how fast it is. {basic}

Replace (a, b) by (b, a mod b) until the second number is 0. The pairs have the same common divisors, because a mod b = a − q × b. Every two divisions the larger number at least halves, so it is O(log min(a, b)), and the worst case is consecutive Fibonacci numbers. gcd(0, x) = x.

### Delete one element so that the gcd of the rest is as large as possible. {tricky}

The gcd of the rest is gcd(prefix[i], suffix[i + 1]). Build the two arrays in one pass each, with 0 for an empty part. O(n log) time and O(n) memory, against O(n²) gcds for trying every deletion.

### What is the gcd of all the numbers from A to B? {basic}

If A = B it is A. Otherwise the range holds two neighbours, which are coprime, because a common divisor divides their difference, 1. So the answer is 1, in O(1).

### How many numbers up to N are divisible by both a and b? {basic}

N div lcm(a, b), with lcm = a div gcd(a, b) × b, dividing first to avoid overflow. For the count divisible by a or b, subtract the count divisible by both: N div a + N div b − N div lcm.

### Given the table of all pairwise gcds of an unknown list, restore the list. {tricky}

The biggest value is a hidden number. Take it, cross out its own entry once and gcd(new, earlier) twice for each number taken before, and repeat with the biggest value left. Use a counter for the table. O(n²) gcds.

### Find the inverse of a number modulo a composite m. {scenario}

It exists exactly when gcd(c, m) = 1. Run the extended Euclidean algorithm on (m, c) and take y mod m. Fermat's c^(m − 2) is only for a prime modulus. O(log m).

> [!cheat]
> - gcd(a, b) = gcd(b, a mod b); gcd(a, 0) = a; O(log min(a, b)); the worst case is Fibonacci.
> - gcd of a list: fold from 0. gcd of a range of two or more numbers: 1.
> - Delete one: gcd(prefix[i], suffix[i + 1]), with 0 for an empty part.
> - lcm = a div gcd × b; the numbers up to A divisible by B and C: A div lcm.
> - Largest divisor of A coprime to B: divide A by gcd(A, B) until it is 1.
> - Table of all pairwise gcds: the biggest value is a number; cross out gcd(new, earlier) twice.
> - Inverse mod any m: extended Euclid on (m, c), y mod m, only when the gcd is 1.

**Further reading:** Wikipedia, "Euclidean algorithm" · Wikipedia, "Extended Euclidean algorithm" · Wikipedia, "Least common multiple" · Wikipedia, "Coprime integers"
