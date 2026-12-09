# Arrays and Maths
*compare with what you expected, and reduce as you go*

> [!oneline] When a list should hold 1 to n, its expected sums are known in advance, so the difference from them measures the damage: the sum gives r - m, the sum of squares gives r² - m², and together they give the repeated value r and the missing value m. XOR with a split by one bit, or sign marks in the array itself, do the same in O(1) memory. A number too long for any integer type is reduced one digit at a time, r = (r × 10 + d) mod b, and prefix remainders with powers of ten answer "s[l..r] mod m" in O(1). Spreadsheet columns are base 26 without a zero: subtract 1 before each division. The smallest join compares a + b with b + a. Euclid's GCD replaces (a, b) by (b, a mod b), the LCM divides first, and two rectangles overlap when they overlap on both axes.

## Compare with what you expected

The classic puzzle: an array A of n values should hold each number from 1 to n once, but one value r appears twice and one value m is missing. The input promises a lot: you know exactly what the array *should* contain. Every method below compares A with that expectation in a different way.

| Way | Idea | Time | Extra memory | Changes A? |
|---|---|---|---|---|
| Count | One slot per value: the 2 and the 0 | O(n) | O(n) | No |
| Sums and squares | Two differences, two equations | O(n) | O(1) | No |
| XOR and a split | Pairs cancel, a differing bit separates r and m | O(n) | O(1) | No |
| Sign marking | Index v - 1 belongs to v; its sign records "seen" | O(n) | O(1) | Yes, until restored |

```mermaid
flowchart TB
  Q["one repeated, one missing|values 1..n"]:::dark --> M["is O(n) memory fine?|then count"]:::grey
  Q --> S["only read A, O(1) memory|sums and squares"]:::blue
  Q --> X["only read A, no multiplying|XOR and a split"]:::purple
  Q --> G["A may change for a while|sign marks, then restore"]:::orange
```
Figure: Four ways to the same answer. Pick by the memory you have and by whether the array may be touched.

### Two equations

The sum of 1..n is n(n + 1) / 2 and the sum of their squares is n(n + 1)(2n + 1) / 6. A is that list with m swapped for a second r, so the sum of A is too big by r - m, and its sum of squares by r² - m² = (r - m)(r + m). The second difference divided by the first is r + m.

```pseudo
function repeat_and_missing_sums(A)              // values should be 1..n
    n = length of A
    d1 = 0, d2 = 0                               // 64-bit integers
    for i from 1 to n
        v = A[i - 1]
        d1 = d1 + (v - i)                        // ends as r - m
        d2 = d2 + (v * v - i * i)                // ends as r*r - m*m
    s = d2 / d1                                  // r + m, an exact division
    r = (d1 + s) / 2
    m = (s - d1) / 2
    return (r, m)
```

The totals end as r - m and r² - m², which are small, but along the way they can grow as large as the sum of the squares, about n³ / 3: 2.7 × 10¹⁵ for n = 200,000, fine in 64 bits, and past 64 bits once n is above about 3 million. There, use XOR, which never multiplies. d1 is never 0, because r and m are different.

> [!worked] Boarding passes
> A flight has 8 seats, and the gate scanned 8 boarding passes: [6, 1, 8, 3, 2, 6, 7, 4]. One seat number was printed twice. The passes add up to 37 against 1 + ... + 8 = 36, so r - m = **1**. The squares add up to 36 + 1 + 64 + 9 + 4 + 36 + 49 + 16 = 215 against 204, so r² - m² = **11**. Then r + m = 11 / 1 = 11, r = (1 + 11) / 2 = **6** and m = (11 - 1) / 2 = **5**: seat 6 was printed twice, and nobody holds a pass for seat 5.

### XOR and a split

XOR all values of A together with all numbers from 1 to n. Every number other than r and m appears twice and cancels; r appears three times and m once, so `r XOR m` is left. It is not 0, because r and m differ, and its lowest 1 bit is a position where they differ. Split all 2n numbers by that bit: equal numbers fall in the same group and still cancel, and r and m fall in different groups.

```pseudo
function repeat_and_missing_xor(A)
    n = length of A
    both = 0
    for each v in A: both = both XOR v
    for i from 1 to n: both = both XOR i         // r XOR m is left
    low = both AND -both                         // a bit where r and m differ
    a = 0
    for each v in A: if (v AND low) is not 0 then a = a XOR v
    for i from 1 to n: if (i AND low) is not 0 then a = a XOR i
    b = both XOR a                               // the other one
    if a appears in A then return (a, b)         // the one in A is the repeat
    return (b, a)
```

> [!worked] The same passes, with XOR
> XOR of [6, 1, 8, 3, 2, 6, 7, 4] and 1..8 leaves 6 XOR 5 = `011` (3), whose lowest 1 bit is `001`: the odd numbers. The odd numbers in both lists are 1, 3, 7 and 1, 3, 5, 7; their XOR is **5**. The even numbers give **6**. One more pass finds 6 in the passes, so 6 is the repeat and 5 the missing seat. No multiplication anywhere, so no overflow either.

### The array as its own hash map

Values are 1 to n and indexes 0 to n - 1, so every value v owns index v - 1. A value is never negative, so the sign of the number stored at an index is a free bit to write "seen" into.

```pseudo
function repeat_and_missing_signs(A)
    rep = none
    for i from 0 to n - 1
        k = abs(A[i]) - 1                        // abs: A[i] may carry a mark
        if A[k] < 0 then rep = k + 1             // seen before: the repeat
        else A[k] = -A[k]                        // mark k + 1 as seen
    miss = (the one index i with A[i] > 0) + 1   // nobody marked it
    for i from 0 to n - 1: A[i] = abs(A[i])      // give the array back
    return (rep, miss)
```

Its sibling is **cyclic sort**: swap each value into its own slot until every slot holds its owner or a duplicate. Both rely on the values being 1 to n; with values outside that range, like negatives or numbers above n, skip or clamp them first, as First Missing Positive does.

> [!mistakes]
> - **32-bit totals** for the sums of squares: they overflow silently in C++ and Java.
> - **Forgetting to decide** which XOR group is the repeat: check which value appears in A.
> - **Using `A[i] - 1` as an index without `abs()`:** after marking, A[i] may be negative.
> - **Not restoring the signs:** the caller's array comes back changed.
> - **Sign marking on data another thread reads**, or on a read-only array.

## Reduce as you go

A number with 100,000 digits fits in no fixed-size integer, and Python refuses `int()` on more than 4,300 digits by default. It is not needed: reading the digits left to right, the number so far, x, becomes x × 10 + d, and the remainder of x × 10 + d depends only on the remainder of x. So keep only r = x mod b. This is Horner's rule.

```pseudo
function mod_string(s, b)                        // s: decimal digits, b >= 1
    r = 0
    for each digit d of s, left to right
        r = (r * 10 + d) mod b                   // r < b, so r * 10 + d < 10 * b
    return r                                     // O(n) time, O(1) space
```

The identity behind it works for any sum and product: (x × y + z) mod b = ((x mod b) × y + z) mod b. So the remainder can be taken after every step, or after every few steps, whichever keeps the numbers small enough for the language.

> [!worked] Checking an IBAN piece by piece
> The example IBAN GB82 WEST 1234 5698 7654 32 is checked by moving its first four characters to the end and replacing letters by numbers (A = 10, B = 11, ..., Z = 35): 3214282912345698765432161182, a 28-digit number, too long for 64 bits. It is valid when the remainder mod 97 is 1. Take 9 digits at a time, each time putting the remainder so far in front: 321428291 mod 97 = **70**; 702345698 mod 97 = **29**; 297654321 mod 97 = **24**; 2461182 mod 97 = **1**. Valid. Every number in the chain has at most 9 digits, so it works even in JavaScript, whose numbers are exact only up to 2⁵³.

### Shortcuts and agreeing remainders

| Divisible by | Look at | Because |
|---|---|---|
| 2, 5, 10 | The last digit | 10 is a multiple of each |
| 4 | The last two digits | 100 = 4 × 25 |
| 8 | The last three digits | 1000 = 8 × 125 |
| 3, 9 | The digit sum | Every power of 10 leaves remainder 1 |
| 11 | The alternating digit sum from the right | Powers of 10 leave 1, -1, 1, -1, ... |

**Two numbers leave the same remainder mod M exactly when M divides their difference.** If A = qM + x and B = pM + x, then A - B = (q - p)M; and the other way round, if M divides A - B, then A and B differ by whole Ms. So the largest M with A mod M = B mod M is |A - B|.

> [!worked] Same weekday?
> Day 45 of a year (February 14) and day 101 (April 11, in a year without February 29) differ by 56 days, and 56 = 8 × 7, so they fall on the same weekday. Day 45 and day 100 differ by 55, which leaves 6 mod 7: day 100 falls one weekday earlier. The same rule counts subarrays with a sum divisible by k: two prefix sums with equal remainders mod k enclose such a subarray.

## Prefix remainders: many pieces, one preparation

Prefix sums answer range sums with one subtraction. For "the number written by s[l..r], mod m", the prefix s[:r+1] is s[:l] **shifted left** by the length of s[l..r], plus s[l..r]. So a prefix array P of remainders needs a second array of the powers of ten mod m.

```mermaid
flowchart LR
  A["s[:l]|the first l digits"]:::blue --> B["times 10^(r - l + 1)|shifted left"]:::purple
  B --> C["plus s[l..r]|the piece we want"]:::orange
  C --> D["s[:r+1]|so the piece is the difference"]:::green
```
Figure: Why a prefix of digits is not a sum of pieces. The left part is shifted by as many places as the piece has digits.

```pseudo
function prepare(s, m)
    P = [0] * (n + 1), pw = [1] * (n + 1)
    for i from 0 to n - 1
        P[i + 1] = (P[i] * 10 + s[i]) mod m      // the first i + 1 digits, mod m
        pw[i + 1] = (pw[i] * 10) mod m           // 10^(i + 1) mod m
    return P, pw

function piece(P, pw, l, r, m)                   // O(1) per question
    x = (P[r + 1] - P[l] * pw[r - l + 1]) mod m
    if x < 0 then x = x + m                      // languages whose % can be negative
    return x
```

> [!worked] Pieces of 5203817, mod 13
> P = [0, 5, 0, 0, 3, 12, 4, 8] and pw = [1, 10, 9, 12, 3, 4, 1, 10]. The piece s[1..3] = 203: P[4] - P[1] × pw[3] = 3 - 5 × 12 = -57, and -57 mod 13 = **8**; directly, 203 = 13 × 15 + 8. The piece s[2..6] = 03817, the number 3817: P[7] - P[2] × pw[5] = 8 - 0 = **8**, and 3817 = 13 × 293 + 8. The piece s[4..5] = 81: 4 - 3 × 9 = -23, which is **3** mod 13, and 81 = 13 × 6 + 3. Two of the three raw results were negative: in JavaScript or C++, adding m is not optional.

With m near 10⁹, the product P[l] × pw[k] can reach 10¹⁸: fine in 64-bit integers and in Python, but JavaScript needs `BigInt` there. With a larger base and a large prime m, the same arrays are the **polynomial rolling hash**: equal pieces always get equal hashes, so comparing two pieces costs O(1). Different pieces can collide on rare occasions, so check the characters when a match matters.

## Bases without a zero: spreadsheet columns

Reading a column name is base 26 with A = 1 to Z = 26. Writing one has a catch: there is no zero digit, so column 26 is Z and not "A" followed by a zero. Subtract 1 before each division, and the remainder 0 to 25 maps to A to Z.

```pseudo
function column_number(title)
    x = 0
    for each letter c of title
        x = x * 26 + (position of c in the alphabet)   // A = 1, Z = 26
    return x

function column_title(x)
    letters = empty
    while x > 0
        x = x - 1                                  // the shift: digits are 1..26
        put letter number (x mod 26) at the front  // 0 = A, 25 = Z
        x = floor(x / 26)
    return letters
```

> [!worked] A sheet with 1,000 columns
> What is the last column called? 1000 - 1 = 999 = 38 × 26 + 11, so the last letter is the 12th, **L**, with 38 left; 38 - 1 = 37 = 1 × 26 + 11, another **L**, with 1 left; 1 - 1 = 0 = 0 × 26 + 0, an **A**. The column is **ALL**. Check: 1 × 676 + 12 × 26 + 12 = 1000. And the last three-letter column, ZZZ, is 26 × 676 + 26 × 26 + 26 = 18,278.

## Joining numbers

Writing a then b gives a × 10^(digits of b) + b. For numbers of equal length, the smallest join is the sorted order. For mixed lengths, sort with a comparison of the two joins instead.

```pseudo
function smallest_join(nums)
    sort nums so that a comes before b when
        string(a) + string(b) < string(b) + string(a)
    return the strings of nums joined in that order
```

The comparison is a proper ordering, not just a local rule: a + b < b + a exactly when a / (10^len(a) - 1) < b / (10^len(b) - 1), so it sorts by one key per number, and any sort algorithm gives the best join.

> [!worked] Shortest ID from three parts
> A system builds an ID by joining the parts 12, 121 and 1, and wants the smallest. Sorting by value gives 1, 12, 121 → **112121**. The pair rule compares "12" + "121" = "12121" with "121" + "12" = "12112": 121 goes first. And 1 before both. Order 1, 121, 12 → **112112**, which is the smallest of all six orders.

## GCD and LCM

```mermaid
flowchart TB
  A["gcd(1260, 1050)|1260 = 1 × 1050 + 210"]:::blue --> B["gcd(1050, 210)|1050 = 5 × 210 + 0"]:::purple
  B --> C["remainder 0|gcd = 210"]:::green
  C --> D["lcm = 1260 / 210 × 1050|= 6 × 1050 = 6300"]:::orange
```
Figure: Euclid in two steps. Every common divisor of 1260 and 1050 also divides 210, and the other way round.

```pseudo
function gcd(a, b)                               // a, b >= 0, not both 0
    while b is not 0
        (a, b) = (b, a mod b)                    // same common divisors
    return a                                     // O(log min(a, b)) steps

function lcm(a, b)
    return (a / gcd(a, b)) * b                   // divide first: no overflow
```

**Why it is right:** a mod b = a - qb, so a number dividing a and b divides a mod b, and a number dividing b and a mod b divides a. The pairs (a, b) and (b, a mod b) have the same common divisors. **Why it is fast:** after two steps, the larger number is less than half of what it was (if b ≤ a / 2, then a mod b < b ≤ a / 2; otherwise a mod b = a - b < a / 2). The worst inputs are neighbouring Fibonacci numbers, and for numbers below 10⁹ it never takes more than about 45 steps.

> [!worked] Tiles and timetables
> A floor of 1,260 cm × 1,050 cm is to be covered with equal square tiles, as large as possible, none cut. The tile side must divide both lengths, so it is gcd(1260, 1050) = **210** cm, and the floor takes 6 × 5 = **30** tiles. Two buses leave the same stop at 8:00, one every 15 minutes and one every 25. They leave together again after lcm(15, 25) = 15 / 5 × 25 = **75** minutes, at 9:15.

## Leap years and rectangles

```pseudo
function is_leap(year)
    return year mod 4 == 0 and (year mod 100 != 0 or year mod 400 == 0)

function shared_area(r1, r2)                     // r = (x1, y1, x2, y2)
    w = min(r1.x2, r2.x2) - max(r1.x1, r2.x1)    // overlap of the x ranges
    h = min(r1.y2, r2.y2) - max(r1.y1, r2.y1)    // overlap of the y ranges
    if w <= 0 or h <= 0 then return 0            // touching is not overlapping
    return w * h
```

The leap-year rule gives 97 leap years in every 400, an average year of 365.2425 days, and 146,097 days per 400 years: exactly 20,871 weeks, so the calendar repeats every 400 years. For rectangles, splitting the question by axis avoids the classic bug: two rectangles crossing like a plus sign overlap, yet neither has a corner inside the other.

> [!worked] February 29s and two windows
> From 2001 to 2400 there are 100 years divisible by 4, from 2004 to 2400. Of those, 2100, 2200 and 2300 are centuries not divisible by 400, so **97** have a February 29: one full 400-year cycle. On a screen, window A covers [100, 100, 500, 400] and window B covers [450, 350, 900, 700]. Across, they share 450 to 500, 50 pixels; up, 350 to 400, 50 pixels. So when B is on top, **2,500** pixels of A are hidden under it, and when B moves away, only that square of A needs redrawing.

> [!mistakes]
> - **`int(s) % b`** on a 100,000-digit string, or parsing it into a 64-bit integer.
> - **Subtracting P[l] without the shift** by 10^(r - l + 1) in prefix remainders.
> - **Trusting `%` to be non-negative** in JavaScript, C++ or Java.
> - **Dividing the column number by 26 without subtracting 1:** column 26 comes out as "A" and a non-letter.
> - **Sorting by value** to join numbers of different lengths.
> - **`a * b / gcd`:** multiplies before it divides, and overflows first.
> - **Testing only "divisible by 4"** for leap years.
> - **Testing corners** for rectangle overlap, or using `<=` when touching does not count.

> [!model] Think of a cashier closing the till. She does not recount every coin against every sale; she compares the total in the drawer with the total the receipts say should be there, and the difference tells her what went wrong. When one total cannot pin down two mistakes, she checks a second total. And when the drawer holds more coins than she can count at once, she counts by the hundred and writes down only what is left over: that is a running remainder.

> [!say] "The values should be exactly 1 to n, so I know their sum and their sum of squares in advance. The differences give r - m and r² - m², so r + m too, and from those r and m, in one pass and O(1) memory, without changing the array. I'd use 64-bit totals, which are enough up to n of about 3 million. If multiplying worries you, I can XOR everything with 1 to n and split on a bit where r and m differ; and if I'm allowed to touch the array, I can mark index v - 1 negative and restore it at the end."

## Key terms

- **Repeated and missing number:** in a list meant to hold 1 to n once each, the value seen twice and the value never seen.
- **Expected total:** a sum known in advance, such as n(n + 1) / 2 for 1..n, used to measure what is wrong.
- **Array as a hash map:** recording facts about value v at index v - 1, for values from 1 to n.
- **Cyclic sort:** swapping each value v into index v - 1 until misplaced values show the duplicates and gaps.
- **Horner's rule:** evaluating digit by digit from the left, x = x × 10 + d.
- **Running remainder:** the remainder kept after every step, so numbers never grow past the divisor.
- **Congruent mod M:** leaving the same remainder mod M; true exactly when M divides the difference.
- **Prefix remainder:** the first i digits read as a number, mod m.
- **Polynomial rolling hash:** a prefix remainder with a larger base, used to compare pieces of text in O(1).
- **Bijective base 26:** digits 1 to 26 and no zero, the system of spreadsheet column names.
- **GCD / LCM:** the greatest common divisor, and the least common multiple; gcd × lcm = a × b.
- **Euclid's algorithm:** replacing (a, b) by (b, a mod b) until the remainder is 0.

## Interview questions

### How do the sum and the sum of squares find the repeated and the missing number? {basic}

A holds 1..n with m replaced by a second r. So sum(A) minus n(n + 1) / 2 is r - m, and the sum of squares of A minus n(n + 1)(2n + 1) / 6 is r² - m² = (r - m)(r + m). Dividing gives r + m; then r is half of the two added, m half of their difference. One pass, O(1) memory, A unchanged; use 64-bit totals, which are enough up to n of about 3 million, and XOR beyond.

### How do you compute a number given as a string of a million digits, mod m? {basic}

Left to right, r = (r × 10 + d) mod m. The remainder of x × 10 + d depends only on the remainder of x, so the result is exact, and r stays below m, so r × 10 + d fits easily in 64 bits for m up to 10⁹. O(n) time, O(1) memory. Converting the whole string is slow, refused by default in Python past 4,300 digits, and impossible in fixed-size types.

### What is Euclid's algorithm, and how do you get the LCM from it? {basic}

Replace (a, b) by (b, a mod b) until b is 0; a is then the GCD. For example gcd(1071, 462) → (462, 147) → (147, 21) → (21, 0) = 21. Since gcd × lcm = a × b, the LCM is a / gcd × b, with the division first so nothing overflows. It takes O(log min(a, b)) steps.

### How do you test whether two axis-aligned rectangles overlap? {basic}

One axis at a time. The x ranges share min(x2, x2') - max(x1, x1') and the y ranges min(y2, y2') - max(y1, y1'). The rectangles overlap when both are positive, and the shared area is their product. Whether touching edges count is part of the specification: with `<=` they do, with `<` they do not.

### Why does the XOR split separate the repeated and the missing number? {tricky}

XOR of A and of 1..n leaves r XOR m, because every other number appears twice. It is non-zero, so it has a 1 bit, a position where r and m differ. Splitting all 2n numbers by that bit keeps each pair of equal numbers together, so they still cancel, and puts r and m in different groups. Each group's XOR is one of them; a pass over A says which is the repeat, since the two groups do not tell you.

### Why may you take the remainder after every digit, and why not only at the end? {tricky}

For any x, y, z: (x × y + z) mod b = ((x mod b) × y + z) mod b, because x and x mod b differ by a multiple of b, which stays a multiple after multiplying by y. So reducing early never changes the final remainder. Reducing only at the end needs the whole number, which is what you could not hold in the first place.

### Why are spreadsheet columns not plain base 26? {tricky}

Plain base 26 has the digits 0 to 25 and would need a zero digit; column names use A = 1 to Z = 26 and have no zero, so Z is 26 and AA is 27. Reading a name works as usual, x × 26 + digit. Writing one needs the shift: subtract 1 before each division, so the remainder runs 0 to 25 and maps to A to Z. Without it, 26 would come out as "A" and a non-letter.

### Why is sorting by "a + b < b + a" a safe way to find the smallest join? {tricky}

Joining is a × 10^len(b) + b against b × 10^len(a) + a, and a + b < b + a exactly when a / (10^len(a) - 1) < b / (10^len(b) - 1). So the comparison sorts by one number per item: it is consistent and transitive, and any sort gives the order where no swap of neighbours helps, which is the best. Sorting by value fails as soon as lengths differ: 3 then 30 gives 330, worse than 303.

### A nightly job streams 50 million invoice numbers that should be 1 to n, with one duplicate and one gap. How do you find both? {scenario}

The data arrives as a stream, so the array cannot be marked and a 50-million-slot table is memory you may not want. The sums method needs care: the sum of squares for n = 50 million is about 4 × 10²², past 64 bits, so it needs Python's integers or a 128-bit or big-integer type. XOR never multiplies: keep a running XOR of v XOR i, and, to avoid a second pass for the split, one running XOR per bit position (about 26 of them), each over the numbers with that bit set. At the end, the lowest 1 bit of r XOR m names the group, which gives one of the two values, and XOR gives the other. To tell which one is the repeat without a second pass, also keep the plain sum of v - i: it ends as r - m, and its partial sums stay below n², so 64 bits are plenty. Alert if the totals say "nothing is wrong".

### A payment form must validate IBANs in the browser, in JavaScript. How do you compute mod 97 of a 30-digit number? {scenario}

Do not build a `Number` from it: past 2⁵³ the digits are rounded. Either use `BigInt`, or reduce piece by piece: take 9 digits, reduce mod 97, put the two-digit remainder in front of the next 7 digits, and repeat, so every intermediate number has at most 9 digits. Valid when the final remainder is 1. It catches every single-digit typo and almost every swap of two neighbouring characters.

### A text service must answer a million "are these two substrings equal?" questions on a 10⁵-character document. How? {scenario}

Precompute prefix hashes and powers of a base mod a large prime, as with prefix remainders, so each substring's hash costs O(1): (P[r + 1] - P[l] × pw[r - l + 1]) mod p. Equal substrings always have equal hashes; different ones collide rarely, so either use two independent hashes or compare the characters on a match when correctness matters. O(n) preparation, O(1) per question.

### Five maintenance jobs run every 12, 18, 30, 45 and 60 minutes from midnight. When do they all run together again? {scenario}

Fold the LCM: lcm(12, 18) = 36, lcm(36, 30) = 180, lcm(180, 45) = 180, lcm(180, 60) = 180. So every 180 minutes: at 3:00, 6:00 and so on. Divide before multiplying at each step, and cap or check for overflow: with many co-prime periods the LCM grows very fast, which is itself a reason to stagger the jobs.

> [!cheat]
> - 1..n with one repeat r, one missing m: sum gives r - m, squares give r² - m².
> - r + m = (r² - m²) / (r - m); r = (d1 + s) / 2, m = (s - d1) / 2.
> - XOR with 1..n leaves r XOR m; split by its lowest 1 bit; check which is in A.
> - Array as hash map: index v - 1 belongs to v; abs() on reads; restore signs.
> - Huge number mod b: r = (r × 10 + d) mod b, digit by digit.
> - Divisible by 2, 4, 8: last 1, 2, 3 digits. By 3, 9: digit sum. By 11: alternating sum.
> - A mod M = B mod M exactly when M divides A - B.
> - s[l..r] mod m = (P[r + 1] - P[l] × 10^(r - l + 1)) mod m; add m if negative.
> - Columns: read x × 26 + letter; write with x - 1 before each division.
> - Smallest join: sort by a + b < b + a.
> - gcd: (a, b) → (b, a mod b); lcm = a / gcd × b.
> - Leap: mod 4, not mod 100 unless mod 400. Rectangles: overlap on x AND on y.

**Further reading:** Wikipedia, "Euclidean algorithm", "Horner's method", "Divisibility rule", "Bijective numeration", "Rabin-Karp algorithm", "International Bank Account Number" and "Leap year problem" · Python documentation, "Integer string conversion length limitation" · MDN, "BigInt" and "2D collision detection" · Donald Knuth, *The Art of Computer Programming*, Volume 2, section 4.5.2 on the greatest common divisor.
