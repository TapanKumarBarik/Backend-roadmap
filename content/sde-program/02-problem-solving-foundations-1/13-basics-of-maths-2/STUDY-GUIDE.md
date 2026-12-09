# Basics of Maths 2
*reduce as you go, cancel in pairs, and look for what never changes*

> [!oneline] Remainders survive addition, subtraction and multiplication, so reduce mod m after every step; subtract with a "+ m" in languages whose % keeps the sign, and never divide remainders. 10⁹ + 7 is prime and small enough that a product of two remainders fits in 64 bits. a^e mod m takes one squaring per bit of e. Boyer-Moore voting cancels different values in pairs, so a value in more than half the list survives; two candidates catch every value above n/3. The n-th sum of distinct powers of 5 is n's bits read with weights 5, 25, 125. Puzzles fall to pairing (doors: only squares have an odd number of divisors), shrinking by one (the Josephus recurrence), invariants (parity decides the last ball) and the GCD (water jugs).

## Arithmetic mod m

A remainder can be taken at any point of a calculation built from +, - and ×, and the final remainder does not change. That is what keeps numbers small when an answer has millions of digits.

| Operation | Safe form | Why |
|---|---|---|
| a + b | ((a mod m) + (b mod m)) mod m | a and a mod m differ by a multiple of m |
| a - b | ((a mod m) - (b mod m) + m) mod m | the + m keeps it non-negative in C, Java, JavaScript |
| a × b | ((a mod m) × (b mod m)) mod m | the product is below m², so check the integer size |
| a / b | not like this | needs a modular inverse of b, which exists only if b and m share no factor |

```mermaid
flowchart TB
  P["a big calculation|sums, differences, products"]:::dark --> R["reduce after each step|numbers stay below m²"]:::blue
  R --> S["subtraction|add m before the last mod"]:::orange
  R --> M["multiplication|below m², 64 bits for m near 10^9"]:::purple
  R --> D["division|not allowed directly"]:::pink
```
Figure: What is safe to reduce. Addition, subtraction and multiplication commute with "mod m"; division does not.

**Why 1,000,000,007.** Two remainders add up to less than 2^31, so a sum fits a signed 32-bit integer, and multiply to less than about 10¹⁸, which fits a signed 64-bit integer (limit about 9.2 × 10¹⁸). It is prime, so every non-zero remainder has an inverse, and division works through it. In JavaScript, plain numbers are exact only up to 2^53, about 9 × 10¹⁵, so products of remainders near 10⁹ need `BigInt`.

> [!worked] A thousand days from Wednesday
> Number the weekdays Monday = 0 to Sunday = 6, so Wednesday is 2. In 1,000 days: 1000 mod 7 = 6 (7 × 142 = 994), and (2 + 6) mod 7 = **1**, a Tuesday. A thousand days ago: (2 - 6) mod 7. Python gives 3 at once; JavaScript gives -4, and adding 7 gives **3**, a Thursday. Reducing 1000 first is the addition rule at work: the 994 whole weeks never matter.

## Fast power: one squaring per bit

Write the exponent in binary. Each bit position stands for a power a^1, a^2, a^4, a^8, ..., each the square of the one before; the 1 bits say which of them to multiply together.

```pseudo
function pow_mod(a, e, m)                        // e >= 0, m >= 1
    result = 1 mod m
    base = a mod m
    while e > 0
        if e is odd                              // the lowest bit is 1
            result = (result * base) mod m
        base = (base * base) mod m               // a^k becomes a^(2k)
        e = floor(e / 2)                         // drop the lowest bit
    return result                                // about log2(e) squarings
```

> [!worked] Seven to the 45th, mod 13
> 45 is 101101 in binary: 32 + 8 + 4 + 1. The squares mod 13: 7¹ = 7, 7² = 49 mod 13 = 10, 7⁴ = 10² mod 13 = 9, 7⁸ = 9² mod 13 = 3, 7¹⁶ = 9, 7³² = 3. The result picks up the bits 1, 4, 8 and 32: 7, then 7 × 9 = 63 mod 13 = 11, then 11 × 3 = 33 mod 13 = 7, then 7 × 3 = 21 mod 13 = **8**. Six squarings instead of 44 multiplications; for an exponent of 10¹⁸, sixty.

### Cycles of last digits

The last digit of a^b depends only on the last digit of a, and the last digits of its powers repeat with a cycle of length 1 (0, 1, 5, 6), 2 (4, 9) or 4 (2, 3, 7, 8). All divide 4, so only b mod 4 matters, and that depends only on the last two digits of b, since 100 is a multiple of 4.

```pseudo
function last_digit_of_power(a, b)               // decimal strings, b >= 1
    d = the last digit of a
    k = (the number formed by the last two digits of b) mod 4
    return power(d, k + 4) mod 10                // k + 4: same step, never d^0
```

> [!worked] Two quick last digits
> 2024^2025: the last digit is 4, whose cycle is 4, 6. 2025 mod 4 = 1, so the exponent becomes 1 + 4 = 5, and 4⁵ = 1024 ends in **4**. 3 raised to 10¹⁰⁰: the exponent's last two digits are 00, so k = 0 and the exponent becomes 4; 3⁴ = 81 ends in **1**. Without the + 4, the second answer would be 3⁰ = 1 by luck, and 2 raised to 10¹⁰⁰ would wrongly come out as 1 instead of 6.

## Voting: cancel in pairs

**Boyer-Moore** keeps one candidate and a count. A vote for the candidate adds 1, a different vote subtracts 1, and at count 0 the next vote becomes the candidate. Every subtraction cancels one vote of the candidate against one different vote. A value with more than half of the votes has more votes than all the others together, so it cannot be cancelled away.

```pseudo
function majority(A)
    candidate = none, count = 0
    for each v in A
        if count == 0 then candidate = v
        if v == candidate then count = count + 1
        else count = count - 1
    if 2 * (number of times candidate appears in A) > length of A
        return candidate                         // the check: a suspect only
    return none
```

**More than n/3** needs two candidates: at most two values can qualify. A value that matches neither, when both slots are in use, cancels one vote of each, so three different values leave together.

```pseudo
function more_than_third(A)
    c1 = none, n1 = 0, c2 = none, n2 = 0
    for each v in A
        if v == c1 then n1 = n1 + 1              // matches first, before
        else if v == c2 then n2 = n2 + 1         // any empty slot is used
        else if n1 == 0 then c1 = v, n1 = 1
        else if n2 == 0 then c2 = v, n2 = 1
        else n1 = n1 - 1, n2 = n2 - 1            // three different values leave
    return the candidates that appear more than (length of A) / 3 times
```

```mermaid
flowchart LR
  A["more than n/2|one candidate"]:::blue --> B["more than n/3|two candidates"]:::purple
  B --> C["more than n/k|k - 1 candidates"]:::orange
  C --> D["always a second pass|candidates are suspects"]:::green
```
Figure: The voting family. Misra-Gries is the n/k version, used for heavy hitters in data streams.

> [!worked] Nine replicas and nine tags
> Nine replicas report who they think the leader is: [7, 3, 7, 7, 2, 7, 3, 7, 9]. Voting: 7 (1), 3 cancels (0), 7 (1), 7 (2), 2 (1), 7 (2), 3 (1), 7 (2), 9 (1). The candidate 7 appears 5 times out of 9, more than 4.5: **7 is the majority**. Nine trending tags: go, rust, go, py, rust, java, rust, go, c. The two-candidate pass ends with go and rust, but each appears 3 times out of 9, which is exactly n/3, not more: **no tag qualifies**. Without the second pass, both would have been reported.

## Binary in disguise: magic numbers

A sum of distinct powers 5, 25, 125, ... is a yes/no choice per power, like a binary number is a 0/1 choice per position. A higher power is bigger than all lower ones together (5 + 25 + ... + 5^k < 5^(k+1)), as a higher bit outweighs all lower bits, so the order matches too: the n-th magic number uses exactly the powers where n has 1 bits.

```pseudo
function nth_magic_number(n)
    total = 0, weight = 5                        // bit i stands for 5^(i + 1)
    while n > 0
        if n is odd then total = total + weight
        n = floor(n / 2)
        weight = weight * 5
    return total
```

> [!worked] The 21st magic number
> 21 is 10101 in binary: the bits for 5¹, 5³ and 5⁵. So the 21st magic number is 5 + 125 + 3125 = **3255**. Check the neighbours: the 20th (10100) is 125 + 3125 = 3250, and the 22nd (10110) is 25 + 125 + 3125 = 3275, both on the right side of 3255.

## Puzzles: pairing and shrinking

**Doors.** Door d is toggled once per divisor of d. Divisors pair up as i and d / i, unless i × i = d, so only perfect squares are toggled an odd number of times and end open: ⌊√n⌋ doors. Use an exact integer square root (`math.isqrt`), not a float.

**The circle (Josephus).** For every second person leaving: write n = 2^a + L, and the survivor is 2L + 1. For any k: with seats numbered from 0, after the first person leaves, the rest form a circle of size - 1 that starts k seats further on.

```pseudo
function last_survivor(n, k)                     // people numbered 1..n
    pos = 0                                      // the survivor of 1 person
    for size from 2 to n
        pos = (pos + k) mod size                 // one more person, shifted by k
    return pos + 1                               // O(n) time, O(1) memory
```

```mermaid
flowchart LR
  S1["size 1|pos 0"]:::grey -- "+ 3 mod 2" --> S2["size 2|pos 1"]:::blue
  S2 -- "+ 3 mod 3" --> S3["size 3|pos 1"]:::blue
  S3 -- "+ 3 mod 4" --> S4["size 4|pos 0"]:::blue
  S4 -- "+ 3 mod 5" --> S5["size 5|pos 3, person 4"]:::green
```
Figure: The recurrence for 5 people and k = 3. The circle grows one person at a time, and the survivor's seat moves by k each time.

> [!worked] Lockers and a bigger circle
> 1,000 lockers and 1,000 students: ⌊√1000⌋ = **31** lockers stay open (31² = 961, 32² = 1024). Which lockers are touched exactly twice? Those with exactly two divisors: the primes. For a circle of 1,000 with every second person leaving, 1000 = 512 + 488, so the survivor is 2 × 488 + 1 = **977**. And for 5 people with k = 3, the recurrence gives seats 1, 1, 0, 3, so person **4** survives: people 3, 1, 5 and 2 leave in that order.

## Puzzles: invariants

When a puzzle repeats moves and asks where they can lead, find a quantity the moves never change, and compare its value at the start with the value the end would need.

```mermaid
flowchart TB
  M["the allowed moves"]:::dark --> Q["what does every move preserve?|parity, a remainder, a colour count"]:::purple
  Q --> S["its value at the start"]:::blue
  Q --> E["the value the goal needs"]:::orange
  S --> V["different: impossible|equal: try to build it"]:::green
  E --> V
```
Figure: The invariant method. An invariant proves "impossible"; for "possible" you still have to show the moves.

**The last ball (Version I).** Same colour out: one black in; different: the white goes back. The number of whites changes by 0 or 2, so its parity never changes: odd whites means the last ball is white, even means black. **Version II.** Two different colours out, two of the third in: each count changes by -1, -1, +2, so the counts mod 3 keep their differences, and if the three remainders start all different, two counts can never both be 0.

> [!worked] The chessboard with two corners cut off
> Remove two opposite corner squares from a chessboard, leaving 62 squares. Can 31 dominoes, each covering two neighbouring squares, cover the rest? Every domino covers one dark and one light square, so any covering uses as many dark squares as light ones: that balance is the invariant. Opposite corners have the same colour, so the board now has 32 squares of one colour and 30 of the other. **Impossible**, without trying a single arrangement.

## Puzzles: doubling, expectation and the GCD

**Doubling.** Something that doubles daily and is complete on day 30 was half complete on day 29. Two of them starting together are one doubling ahead: done on day 29.

**Expectation.** If families stop at their first boy, every birth is still a fair coin flip, so half of all births are boys. Per family: exactly one boy, and 1/2 + 1/4 + 1/8 + ... = 1 girl on average.

**Water jugs.** With jugs of a and b litres, every amount you can hold is a multiple of gcd(a, b); every multiple of gcd(a, b) up to the larger jug can be reached (Bézout's identity).

> [!worked] A jar of bacteria, and jugs of 4 and 9
> One bacterium doubles every minute and fills a jar in 60 minutes. Start with 4 instead: 4 = 2², two doublings ahead, so the jar is full at **58** minutes, not 15. Jugs of 4 and 9 litres, target 6: gcd(4, 9) = 1 divides 6, so it can be done. Fill the 9; pour into the 4 (4, 5); empty the 4; pour (4, 1); empty the 4; pour the 1 into it (1, 0); fill the 9 (1, 9); pour into the 4 until full: (4, **6**). Eight steps.

> [!mistakes]
> - **Trusting `%` to be non-negative** in C, Java or JavaScript after a subtraction.
> - **Multiplying remainders near 10⁹ with JavaScript numbers:** past 2^53 the product is rounded.
> - **Dividing remainders** instead of multiplying by an inverse.
> - **A loop of e multiplications** for a^e with a huge e.
> - **Exponent b mod 4 without the + 4:** multiples of 4 give d⁰ = 1.
> - **Returning the voting candidate unchecked** when no majority is promised.
> - **Checking "empty slot" before "matches"** in the n/3 version, so one value fills both slots.
> - **`>=` instead of `>`:** exactly n/3 copies is not more than n/3.
> - **Weights starting at 5⁰** for magic numbers.
> - **`int(n ** 0.5)`** for the doors near 10¹⁸, one too many.
> - **Simulating the circle** with list removals for a million people, or using `% n` instead of `% size`.

> [!model] Think of a dance hall where partners must be of different teams. Pair up dancers from different teams until no such pair is left: whoever is still standing belongs to the one team that outnumbered everyone else together, if there was one, which is Boyer-Moore voting. And think of a bank teller who only ever hands out or takes in pairs of coins: whether the drawer holds an odd or an even number of coins never changes, so an odd drawer can never be emptied. That is an invariant.

> [!say] "I'll reduce mod 10⁹ + 7 after every addition and multiplication; products of two remainders stay below about 10¹⁸, so 64-bit integers are enough, and in JavaScript I'd use BigInt. For the power I'll square and multiply over the bits of the exponent, sixty steps for 10¹⁸. For the majority I'll use Boyer-Moore voting, a candidate and a count, and verify it with a second pass unless a majority is guaranteed; for n/3 I keep two candidates."

## Key terms

- **Modulus:** the number m that remainders are taken by.
- **Modular inverse:** a number that undoes multiplication by b mod m; exists when b and m share no factor.
- **Square and multiply:** computing a^e mod m with one squaring per bit of e.
- **Cycle of last digits:** the repeating pattern of the last digit of a, a², a³, ..., of length 1, 2 or 4.
- **Majority element:** a value appearing more than half of the time.
- **Boyer-Moore voting:** a candidate and a count; different votes cancel in pairs.
- **Misra-Gries:** k - 1 counters that keep every value above n/k in one pass.
- **Josephus problem:** the last person left when every k-th person in a circle is removed.
- **Invariant:** a quantity that every allowed move preserves.
- **Parity:** odd or even.
- **Perfect square:** a whole number times itself; the only numbers with an odd number of divisors.
- **Bézout's identity:** gcd(a, b) = ax + by for some whole numbers x and y.

## Interview questions

### Which operations can you reduce mod m in the middle of a calculation, and which cannot? {basic}

Addition, subtraction and multiplication: (a + b), (a - b) and (a × b) mod m all equal the same operation on a mod m and b mod m, reduced again, because a and a mod m differ by a multiple of m. Subtraction needs a + m in languages whose % keeps the sign. Division does not work this way: (12 / 4) mod 8 is 3, but 4 / 4 is 1. It needs a modular inverse.

### How does square-and-multiply compute a^e mod m, and how long does it take? {basic}

Go through the bits of e from the lowest. Keep a base that is squared at every step, so it runs through a, a², a⁴, a⁸, ..., and multiply it into the result whenever the current bit is 1. Reduce mod m after each multiplication. That is one squaring per bit, O(log e): about 60 steps for e = 10¹⁸.

### How does Boyer-Moore voting find a majority element? {basic}

Keep a candidate and a count. At count 0, the current value becomes the candidate; a matching value adds 1, a different one subtracts 1. A value with more than half of the list cannot be cancelled away, so it is the final candidate. One pass, O(1) memory; add a counting pass if a majority is not guaranteed.

### Why do only the perfect-square doors stay open? {basic}

Door d is toggled by every monkey whose number divides d, so it ends open when d has an odd number of divisors. Divisors pair up as i and d / i, and the pair is a single number only when i × i = d. So only perfect squares have an odd count, and ⌊√n⌋ doors are open.

### Why can a majority never be cancelled away, and when is the second pass needed? {tricky}

Each decrement pairs one vote for the current candidate with one vote for something else, and both are discarded. To discard every copy of a value with more than n/2 copies, you would need more than n/2 other votes, but there are fewer than n/2. So it survives. The converse fails: on [1, 2, 3] the last candidate is 3, which is no majority, so without a guarantee you must count it.

### Why are two candidates enough for "more than n/3", and why does the order of the checks matter? {tricky}

Three values each above n/3 would need more than n items, so at most two exist. Each cancellation removes three different values, so a value with more than n/3 copies cannot lose all of them. If "empty slot" is checked before "matches a candidate", a repeated value can take both slots; then a third value cancels two copies of it at once and a true answer can be lost: [1, 1, 2, 2, 2] would report only 2.

### Where does the Josephus recurrence come from, and where does 2L + 1 come from? {tricky}

Number the seats from 0. In a circle of size people, the first to leave is at seat (k - 1) mod size, and the count restarts at seat k mod size, so the remaining circle is the size - 1 circle shifted by k: survivor(size) = (survivor(size - 1) + k) mod size. For k = 2 and n = 2^a + L: after L people leave, 2^a remain and the count starts at person 2L + 1; with a power of 2 every lap halves the circle and the starting person is never counted second, so 2L + 1 survives.

### Why does a stopping rule not change the ratio of boys to girls? {tricky}

Every birth is an independent fair coin flip; the rule only decides how many flips each family makes, and it cannot see the next flip before deciding. So in expectation half of all flips are boys. Per family: exactly one boy and, on average, 1/2 + 1/4 + ... = 1 girl. Any rule that stops based on past births only, never on the future, keeps the ratio 1 : 1.

### A game backend logs a billion events a day; product wants every player behind more than 1% of the events, with little memory. How? {scenario}

Misra-Gries with 99 counters: every player above 1% (n/100) is guaranteed to be among the survivors after one pass. A second pass over the day's log (or exact counts kept only for the 99 candidates during a replay) removes the false positives. Memory is 99 counters instead of one per player. If one pass is all you get, report the candidates with Misra-Gries's error bound, or use Space-Saving or a Count-Min sketch.

### An endpoint computes counts mod 10⁹ + 7 in JavaScript, and some large answers are wrong. Why, and how do you fix it? {scenario}

JavaScript numbers are doubles, exact only up to 2^53, about 9 × 10¹⁵. Multiplying two remainders near 10⁹ gives about 10¹⁸, which is rounded, so the remainder is wrong, and only for large inputs, which is why tests on small cases passed. Fix: do the multiplication in `BigInt`, or split one factor into 16-bit halves and multiply in pieces, and add a test with remainders near the modulus.

### A designer asks whether a token-shuffling puzzle can reach a target layout. How do you answer without trying every move? {scenario}

Look for an invariant: a parity, a colour count, a sum mod some number that every allowed move preserves. If the target's value differs from the start's, it is impossible, and the invariant is the proof. If they agree, it may be possible: confirm with a breadth-first search over the states on small boards, which also gives the shortest sequence of moves.

### A load balancer retires servers in a ring: from the current position it skips k - 1 servers and retires the next, until one is left. Which one? {scenario}

That is the Josephus problem with servers for people. Use pos = (pos + k) mod size for size from 2 to n, then add 1: O(n) time and O(1) memory, for any k. If several such questions come for the same n and many k, each is still O(n); for k = 2 the closed form 2L + 1 answers instantly.

> [!cheat]
> - (a ± b) mod m and (a × b) mod m: reduce the parts, then once more. Never divide.
> - Negative % in C/Java/JS: ((x % m) + m) % m.
> - 10⁹ + 7: prime; products of remainders fit in 64 bits; BigInt in JavaScript.
> - a^e mod m: square the base each step, multiply on 1 bits; O(log e).
> - Last digit of a^b: last digit of a, exponent (b mod 4) + 4.
> - Majority: candidate + count; count 0 takes the next value; verify.
> - More than n/3: two candidates, "matches" before "empty slot"; verify with 3 × count > n.
> - Magic numbers: bits of n with weights 5, 25, 125, ...
> - Doors: perfect squares, ⌊√n⌋, with math.isqrt.
> - Circle, k = 2: n = 2^a + L, survivor 2L + 1. Any k: pos = (pos + k) mod size, then + 1.
> - Repeated moves: find the invariant (parity, remainder, colour count).
> - Doubling: half done one step before the end. Jugs: multiples of gcd(a, b).

**Further reading:** Wikipedia, "Modular arithmetic", "Modular exponentiation", "Boyer-Moore majority vote algorithm", "Misra-Gries heavy hitters algorithm", "Josephus problem", "Invariant (mathematics)", "Mutilated chessboard problem", "Water pouring puzzle" and "Bézout's identity" · J Strother Moore, "MJRTY: a fast majority vote algorithm" (University of Texas) · Python documentation, "pow" · Ronald Graham, Donald Knuth and Oren Patashnik, *Concrete Mathematics*, section 1.3, "The Josephus Problem".
