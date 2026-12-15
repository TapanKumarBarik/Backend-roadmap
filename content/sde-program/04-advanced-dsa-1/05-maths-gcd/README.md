# Maths: GCD

<!-- hero: maths -->
**Track 04: Advanced DSA 1 · Lecture 35 of 182 · Day 36** · Prerequisites: [Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md) (lecture 34): remainders, and the inverse for a modulus that is not prime, which this lecture finishes; [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md) (lecture 15): Euclid's algorithm in brief, and the LCM; [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) (lecture 11): a running value carried from the left, here from both sides

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/05-maths-gcd.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **`gcd(a, b) = gcd(b, a % b)`, repeated until the second number is 0** (Euclid). Many subtractions in a row become one division, so the cost is O(log min(a, b)): about 43 divisions at worst for numbers near 10⁹, against a billion tries one by one.
> 2. **The gcd of a list is a fold:** `gcd(gcd(a, b), c)`, starting from 0 because `gcd(0, x) = x`. It answers Pubg, where the last player's health is the gcd of all, and a range of two or more numbers has the gcd 1, since neighbours `n` and `n + 1` share nothing.
> 3. **Delete one item to keep the biggest gcd:** carry the gcd of every prefix and every suffix. Deleting item `i` leaves `gcd(prefix[i], suffix[i + 1])`, so n deletions cost about 3n gcds and not n × (n − 1).
> 4. **`lcm(a, b) = a / gcd(a, b) * b`**, divided first so the product cannot overflow. The numbers up to A divisible by both B and C are `A // lcm(B, C)`, and the largest divisor of A that is coprime to B comes from dividing A by `gcd(A, B)` until the gcd is 1.
> 5. **Euclid also finds inverses for any modulus.** Writing each remainder as `a * x + b * y` gives `1 = m * x + c * y`, so `y` is the inverse of c mod m, and none exists when the gcd is not 1. In the table of all pairwise gcds of hidden numbers, the biggest value is one of the numbers.

## Roadmap

[Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md) ended with two loose ends: dividing when the modulus is **not** prime, and a count of divisors. Both need the **greatest common divisor**, and so does half of this track. [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md) showed Euclid's algorithm in a few lines. This lecture takes it apart: why it works, why it is fast, what it does for a list, for a range and for a list with one item deleted, how it gives the least common multiple and the part of a number that shares nothing with another, how a table of all pairwise gcds gives the numbers back, and how it finds the inverse for any modulus.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The day has eight entries in the problem map, and none of them is on the site yet. Seven are coding problems: Greatest Common Divisor, Delete one, Pubg, Enumerating GCD, Largest Coprime Divisor, Divisor game and All GCD Pair. The eighth, GCD_CMPL, is a question about the cost of Euclid's algorithm; it is answered in the first section, and the quiz set of this lecture has questions on it. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- run Euclid's algorithm by hand, say why `gcd(a, b) = gcd(b, a % b)`, and say why it takes O(log min(a, b)) steps
- take the gcd of a list, and say why a range of two or more numbers always has the gcd 1
- delete one item to keep the biggest gcd, with prefix and suffix gcds
- compute the lcm without overflow, count the numbers divisible by two numbers, and remove from A everything it shares with B
- restore hidden numbers from the table of all their pairwise gcds
- find the inverse of a number for a modulus that is not prime, and say when it does not exist

> [!key] `gcd(a, b) = gcd(b, a % b)` is Euclid's algorithm, and it needs O(log min(a, b)) divisions, with the Fibonacci numbers as the worst case. The gcd of a list is a fold from 0, a range of two or more consecutive numbers has the gcd 1, and the gcd of everything except one item is `gcd(prefix, suffix)`. The lcm is `a / gcd * b`; the numbers up to A divisible by B and C are `A // lcm(B, C)`. Extending Euclid's algorithm writes the gcd as `a * x + b * y`, which gives the inverse of c mod m exactly when `gcd(c, m) = 1`.

## A puzzle: the tiles of a hall

A hall is 18 m long and 12 m wide. You want to cover the floor with square tiles of one size, with no tile cut. What is the largest side the tiles can have, and how many do you need?

The side must divide both 18 and 12. Try the sides from 12 down: 12 does not divide 18, 11 does not, … 6 divides both. So the tiles are **6 m** and you need 3 × 2 = **6** of them. The same answer comes from a drawing: cut a 12 × 12 square off the 18 × 12 floor, and a 6 × 12 strip is left. Any tile that fits the floor fits the strip, so cut 6 × 6 squares from the strip: two fit exactly, and nothing is left. That second way, cutting off the biggest square and keeping the strip, is Euclid's algorithm.

## The greatest common divisor

[Greatest Common Divisor](/practice/code/greatest-common-divisor/) asks for `gcd(A, B)`, the largest number that divides both A and B, for A and B up to 10⁹.

### By hand

What is `gcd(12, 18)`?

<details>
<summary>Answer</summary>

The divisors of 12 are 1, 2, 3, 4, 6 and 12. The divisors of 18 are 1, 2, 3, 6, 9 and 18. The common ones are 1, 2, 3 and 6, so **6**. (It is the tile of the puzzle.)

</details>

### Step 1: try every number

Try the numbers from the smaller of the two down to 1, and stop at the first that divides both.

````carousel

```python
# Step 1, the slow way: the greatest common divisor of a and b. Try every
# number from the smaller of the two down to 1, and stop at the first one
# that divides both. We count the numbers tried.
def gcd_scan(a, b):
    tried = 0
    for d in range(min(a, b), 0, -1):
        tried += 1
        if a % d == 0 and b % d == 0:
            return d, tried
    return 1, tried


for a, b in [(12, 18), (35, 64), (1071, 462), (100, 75)]:
    print(f"gcd({a}, {b}) = {gcd_scan(a, b)}")
print("gcd(10^9, 10^9 - 1) = 1, after 10^9 tries")
```

```text
gcd(12, 18) = (6, 7)
gcd(35, 64) = (1, 35)
gcd(1071, 462) = (21, 442)
gcd(100, 75) = (25, 51)
gcd(10^9, 10^9 - 1) = 1, after 10^9 tries
```

<!-- slide -->

```javascript
// Step 1, the slow way: the greatest common divisor of a and b. Try every
// number from the smaller of the two down to 1, and stop at the first one
// that divides both. We count the numbers tried.
function gcdScan(a, b) {
  let tried = 0;
  for (let d = Math.min(a, b); d >= 1; d--) {
    tried += 1;
    if (a % d === 0 && b % d === 0) return [d, tried];
  }
  return [1, tried];
}

for (const [a, b] of [[12, 18], [35, 64], [1071, 462], [100, 75]]) {
  console.log(`gcd(${a}, ${b}) = (${gcdScan(a, b).join(", ")})`);
}
console.log("gcd(10^9, 10^9 - 1) = 1, after 10^9 tries");
```

```text
gcd(12, 18) = (6, 7)
gcd(35, 64) = (1, 35)
gcd(1071, 462) = (21, 442)
gcd(100, 75) = (25, 51)
gcd(10^9, 10^9 - 1) = 1, after 10^9 tries
```

````

It is right, and its cost depends on the answer: 7 numbers for (12, 18), but 442 for (1071, 462), and for A = 10⁹ and B = 10⁹ − 1, whose gcd is 1, a billion.

### Step 2: subtract

A number that divides both a and b also divides `a - b`. And a number that divides b and `a - b` also divides `a`, since `a = (a - b) + b`. So the pairs (a, b) and (a − b, b) have **exactly the same common divisors**, and so the same gcd. Replace the larger of the two by the difference, until the two are equal. A pair of equal numbers `(a, a)` has the gcd `a`.

````carousel

```python
# Step 2: any number that divides a and b also divides a - b, so the pair
# (a, b) has the same common divisors as (a - b, b). Replace the larger
# of the two by the difference until they are equal: that number is the
# answer. We count the subtractions.
def gcd_subtract(a, b):
    steps = 0
    while a != b:
        if a > b:
            a -= b
        else:
            b -= a
        steps += 1
    return a, steps


def gcd_scan(a, b):
    for d in range(min(a, b), 0, -1):
        if a % d == 0 and b % d == 0:
            return d


for a, b in [(12, 18), (35, 64), (1071, 462), (100, 75)]:
    print(f"gcd({a}, {b}) = {gcd_subtract(a, b)}")
print("gcd(10^6, 1) =", gcd_subtract(10**6, 1))
same = all(gcd_subtract(a, b)[0] == gcd_scan(a, b)
           for a in range(1, 61) for b in range(1, 61))
print("same as step 1 for every a, b from 1 to 60:", same)
print("gcd(10^9, 1) would take 999999999 subtractions")
```

```text
gcd(12, 18) = (6, 2)
gcd(35, 64) = (1, 11)
gcd(1071, 462) = (21, 11)
gcd(100, 75) = (25, 3)
gcd(10^6, 1) = (1, 999999)
same as step 1 for every a, b from 1 to 60: True
gcd(10^9, 1) would take 999999999 subtractions
```

<!-- slide -->

```javascript
// Step 2: any number that divides a and b also divides a - b, so the pair
// (a, b) has the same common divisors as (a - b, b). Replace the larger
// of the two by the difference until they are equal: that number is the
// answer. We count the subtractions.
function gcdSubtract(a, b) {
  let steps = 0;
  while (a !== b) {
    if (a > b) a -= b;
    else b -= a;
    steps += 1;
  }
  return [a, steps];
}

function gcdScan(a, b) {
  for (let d = Math.min(a, b); d >= 1; d--) {
    if (a % d === 0 && b % d === 0) return d;
  }
  return 1;
}

for (const [a, b] of [[12, 18], [35, 64], [1071, 462], [100, 75]]) {
  console.log(`gcd(${a}, ${b}) = (${gcdSubtract(a, b).join(", ")})`);
}
const million = gcdSubtract(10 ** 6, 1).join(", ");
console.log("gcd(10^6, 1) =", `(${million})`);
let same = true;
for (let a = 1; a <= 60; a++) {
  for (let b = 1; b <= 60; b++) {
    if (gcdSubtract(a, b)[0] !== gcdScan(a, b)) same = false;
  }
}
console.log("same as step 1 for every a, b from 1 to 60:",
  same ? "True" : "False");
console.log("gcd(10^9, 1) would take 999999999 subtractions");
```

```text
gcd(12, 18) = (6, 2)
gcd(35, 64) = (1, 11)
gcd(1071, 462) = (21, 11)
gcd(100, 75) = (25, 3)
gcd(10^6, 1) = (1, 999999)
same as step 1 for every a, b from 1 to 60: True
gcd(10^9, 1) would take 999999999 subtractions
```

````

For (12, 18) it takes 2 subtractions, and for (1071, 462) 11, and the last line checks every pair of numbers from 1 to 60 against step 1. But the cost is not small yet: (10⁶, 1) takes 999,999 subtractions, each taking 1 away from a big number.

### Step 3: Euclid, many subtractions as one division

Taking `b` away from `a` again and again leaves `a % b`, and one division does all of it. So replace the pair `(a, b)` by `(b, a % b)`, and stop when the second number is 0: `gcd(a, 0) = a`, because every number divides 0.

<!-- play: euclid -->
````carousel

```python
# Step 3, the finished version: Euclid's algorithm. Many subtractions of
# the same number in a row are one division: a - b - b - ... leaves
# a % b. So replace (a, b) by (b, a % b) until the remainder is 0. We
# count the divisions. Step 2 is kept as the check.
def gcd(a, b):
    steps = 0
    while b:
        a, b = b, a % b
        steps += 1
    return a, steps


def gcd_scan(a, b):
    for d in range(min(a, b), 0, -1):
        if a % d == 0 and b % d == 0:
            return d


for a, b in [(12, 18), (35, 64), (1071, 462), (100, 75)]:
    print(f"gcd({a}, {b}) = {gcd(a, b)}")
print("gcd(10^9, 1) =", gcd(10**9, 1))
print("gcd(0, 7) =", gcd(0, 7), " gcd(7, 0) =", gcd(7, 0))
fib = [1, 1]
while len(fib) < 45:
    fib.append(fib[-1] + fib[-2])
print("the slowest pairs are neighbours in the Fibonacci numbers:")
print("  gcd(", fib[-1], ",", fib[-2], ") =", gcd(fib[-1], fib[-2]))
same = all(gcd(a, b)[0] == gcd_scan(a, b)
           for a in range(1, 61) for b in range(1, 61))
print("same as step 1 for every a, b from 1 to 60:", same)
```

```text
gcd(12, 18) = (6, 3)
gcd(35, 64) = (1, 6)
gcd(1071, 462) = (21, 3)
gcd(100, 75) = (25, 2)
gcd(10^9, 1) = (1, 1)
gcd(0, 7) = (7, 1)  gcd(7, 0) = (7, 0)
the slowest pairs are neighbours in the Fibonacci numbers:
  gcd( 1134903170 , 701408733 ) = (1, 43)
same as step 1 for every a, b from 1 to 60: True
```

<!-- slide -->

```javascript
// Step 3, the finished version: Euclid's algorithm. Many subtractions of
// the same number in a row are one division: a - b - b - ... leaves
// a % b. So replace (a, b) by (b, a % b) until the remainder is 0. We
// count the divisions. Step 2 is kept as the check.
function gcd(a, b) {
  let steps = 0;
  while (b) {
    [a, b] = [b, a % b];
    steps += 1;
  }
  return [a, steps];
}

function gcdScan(a, b) {
  for (let d = Math.min(a, b); d >= 1; d--) {
    if (a % d === 0 && b % d === 0) return d;
  }
  return 1;
}

const show = (t) => "(" + t.join(", ") + ")";
for (const [a, b] of [[12, 18], [35, 64], [1071, 462], [100, 75]]) {
  console.log(`gcd(${a}, ${b}) = ${show(gcd(a, b))}`);
}
console.log("gcd(10^9, 1) =", show(gcd(10 ** 9, 1)));
console.log("gcd(0, 7) =", show(gcd(0, 7)),
  " gcd(7, 0) =", show(gcd(7, 0)));
const fib = [1, 1];
while (fib.length < 45) fib.push(fib[fib.length - 1] + fib[fib.length - 2]);
console.log("the slowest pairs are neighbours in the Fibonacci numbers:");
const [x, y] = [fib[fib.length - 1], fib[fib.length - 2]];
console.log("  gcd(", x, ",", y, ") =", show(gcd(x, y)));
let same = true;
for (let a = 1; a <= 60; a++) {
  for (let b = 1; b <= 60; b++) {
    if (gcd(a, b)[0] !== gcdScan(a, b)) same = false;
  }
}
console.log("same as step 1 for every a, b from 1 to 60:",
  same ? "True" : "False");
```

```text
gcd(12, 18) = (6, 3)
gcd(35, 64) = (1, 6)
gcd(1071, 462) = (21, 3)
gcd(100, 75) = (25, 2)
gcd(10^9, 1) = (1, 1)
gcd(0, 7) = (7, 1)  gcd(7, 0) = (7, 0)
the slowest pairs are neighbours in the Fibonacci numbers:
  gcd( 1134903170 , 701408733 ) = (1, 43)
same as step 1 for every a, b from 1 to 60: True
```

````

(12, 18) takes 3 divisions: the first only swaps the two, since `12 % 18` is 12. (1071, 462) takes 3, and (10⁹, 1) takes 1, where step 2 needed 999,999,999. `gcd(0, 7)` is 7 and `gcd(7, 0)` is 7, so a zero is safe in either place. The check is step 2 for every pair from 1 to 60.

**How fast is it?** (This is the question of GCD_CMPL.) The remainder `a % b` is always less than `a / 2`: if `b <= a / 2` then `a % b < b <= a / 2`, and if `b > a / 2` then `a % b = a - b < a / 2`. So after two divisions both numbers of the pair have at least halved, and Euclid's algorithm needs at most about `2 * log2(min(a, b))` divisions: **O(log min(a, b))**, about 60 for numbers near 10⁹. The worst case is a pair of neighbours in the Fibonacci numbers, as the program shows: gcd(1,134,903,170, 701,408,733) takes 43 divisions. Wikipedia states Lamé's theorem: the algorithm never needs more than five times the number of decimal digits of the smaller number (here 9 digits, so 45).

## Pubg: the last player's health

[Pubg](/practice/code/pubg/) gives the healths of n players, each a whole number above 0. In one attack a player of health x hits a player of health y, and y's health becomes `y - x`; a player whose health is 0 or below is out. The players attack in any order, until one is left. What is the **smallest** health the last player can have?

### By hand

The healths are [6, 10, 15]. Let the weakest player hit the strongest again and again, until all have the same health. What does the last player end with?

<details>
<summary>Answer</summary>

The attacks: 6 hits 15 → [6, 10, 9]; 6 hits 10 → [6, 4, 9]; 4 hits 9 → [6, 4, 5]; 4 hits 6 → [2, 4, 5]; 2 hits 5 → [2, 4, 3]; 2 hits 4 → [2, 2, 3]; 2 hits 3 → [2, 2, 1]; 1 hits 2 → [1, 2, 1]; 1 hits 2 → [1, 1, 1]. Then the players of equal health knock each other out, and one is left with **1**. It cannot be lower: a health is always a whole number above 0.

</details>

### Step 1: let the weakest hit the strongest

````carousel

```python
# Step 1, the slow way: Pubg. Each player has a health. An attack by a
# player of health x on a player of health y takes x away from y, and a
# player whose health is 0 or below is out. What is the smallest health
# the last player can have? Let the weakest player hit the strongest
# again and again, until everyone has the same health. We count the
# attacks.
def last_health_by_attacks(health):
    health = list(health)
    attacks = 0
    while max(health) != min(health):
        strongest = health.index(max(health))
        health[strongest] -= min(health)
        attacks += 1
    return health[0], attacks


for health in ([6, 10, 15], [12, 18], [7], [5, 5, 5], [9, 6, 12]):
    print(f"{str(health):12s} -> {last_health_by_attacks(health)}")
print("[10^9, 1, 1]: about 10^9 attacks")
```

```text
[6, 10, 15]  -> (1, 9)
[12, 18]     -> (6, 2)
[7]          -> (7, 0)
[5, 5, 5]    -> (5, 0)
[9, 6, 12]   -> (3, 4)
[10^9, 1, 1]: about 10^9 attacks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Pubg. Each player has a health. An attack by a
// player of health x on a player of health y takes x away from y, and a
// player whose health is 0 or below is out. What is the smallest health
// the last player can have? Let the weakest player hit the strongest
// again and again, until everyone has the same health. We count the
// attacks.
function lastHealthByAttacks(list) {
  const health = [...list];
  let attacks = 0;
  while (Math.max(...health) !== Math.min(...health)) {
    const strongest = health.indexOf(Math.max(...health));
    health[strongest] -= Math.min(...health);
    attacks += 1;
  }
  return [health[0], attacks];
}

for (const health of [[6, 10, 15], [12, 18], [7], [5, 5, 5], [9, 6, 12]]) {
  const text = "[" + health.join(", ") + "]";
  const result = lastHealthByAttacks(health).join(", ");
  console.log(`${text.padEnd(12)} -> (${result})`);
}
console.log("[10^9, 1, 1]: about 10^9 attacks");
```

```text
[6, 10, 15]  -> (1, 9)
[12, 18]     -> (6, 2)
[7]          -> (7, 0)
[5, 5, 5]    -> (5, 0)
[9, 6, 12]   -> (3, 4)
[10^9, 1, 1]: about 10^9 attacks
```

````

It is right for these lists, and it is slow in the same way as the subtractions of the last section: [10⁹, 1, 1] takes about 10⁹ attacks.

Why is the answer the smallest possible, and not just one possible? Let g be the gcd of all the healths. Every health starts as a multiple of g, and taking a multiple of g away from a multiple of g leaves a multiple of g, so every living player always has a positive multiple of g, at least g. And the attacks above are Euclid's subtractions, which reach g.

### Step 2: the gcd of the whole list

The attacks are the subtractions of step 2 above, so the last health is the **gcd of all the healths**. The gcd of a list is a fold: `gcd(gcd(a, b), c)`, and so on, starting from 0, since `gcd(0, x) = x`. It is the same value whatever the order.

````carousel

```python
# Step 2, the finished version: the attacks are Euclid's subtractions, so
# the last health is the greatest common divisor of all the healths, and
# it is found by folding gcd over the list: gcd(gcd(a, b), c), and so on.
# Step 1 is kept as the check.
from functools import reduce
from math import gcd


def last_health(health):
    return reduce(gcd, health)


def last_health_by_attacks(health):
    health = list(health)
    while max(health) != min(health):
        health[health.index(max(health))] -= min(health)
    return health[0]


for health in ([6, 10, 15], [12, 18], [7], [5, 5, 5], [9, 6, 12]):
    print(f"{str(health):12s} -> {last_health(health)}")
print("[10^9, 1, 1] ->", last_health([10**9, 1, 1]))
seed = 3
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 6):
        seed = (seed * 75 + 74) % 65537
        items.append(1 + seed % 40)
    wrong += last_health(items) != last_health_by_attacks(items)
print("300 random lists against step 1:", wrong, "wrong")
```

```text
[6, 10, 15]  -> 1
[12, 18]     -> 6
[7]          -> 7
[5, 5, 5]    -> 5
[9, 6, 12]   -> 3
[10^9, 1, 1] -> 1
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the attacks are Euclid's subtractions, so
// the last health is the greatest common divisor of all the healths, and
// it is found by folding gcd over the list: gcd(gcd(a, b), c), and so on.
// Step 1 is kept as the check.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lastHealth = (health) => health.reduce(gcd);

function lastHealthByAttacks(list) {
  const health = [...list];
  while (Math.max(...health) !== Math.min(...health)) {
    health[health.indexOf(Math.max(...health))] -= Math.min(...health);
  }
  return health[0];
}

for (const health of [[6, 10, 15], [12, 18], [7], [5, 5, 5], [9, 6, 12]]) {
  const text = "[" + health.join(", ") + "]";
  console.log(`${text.padEnd(12)} -> ${lastHealth(health)}`);
}
console.log("[10^9, 1, 1] ->", lastHealth([10 ** 9, 1, 1]));
let seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 6);
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(1 + (seed % 40));
  }
  if (lastHealth(items) !== lastHealthByAttacks(items)) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
[6, 10, 15]  -> 1
[12, 18]     -> 6
[7]          -> 7
[5, 5, 5]    -> 5
[9, 6, 12]   -> 3
[10^9, 1, 1] -> 1
300 random lists against step 1: 0 wrong
```

````

[10⁹, 1, 1] is now one pass of n − 1 gcds, each O(log). The check is step 1 on 300 random lists. Once the fold reaches 1 it stays at 1, so a program may stop there.

## Enumerating GCD: a range of numbers

[Enumerating GCD](/practice/code/enumerating-gcd/) asks for the largest number that divides **every** number from A to B, both included, with 1 ≤ A ≤ B ≤ 10⁹.

### By hand

What is the answer for the range 6 to 9? And for the range 5 to 5?

<details>
<summary>Answer</summary>

The range 6, 7, 8, 9: a number that divides all four divides 6 and 7, and 7 is prime and 6 is not a multiple of 7, so the only choice is **1**. The range 5 to 5 has one number, so the answer is **5**.

</details>

### Step 1: fold the whole range

````carousel

```python
# Step 1, the slow way: the largest number that divides every number of
# the range from A to B (both included). Take the gcd of the whole range,
# one number at a time. We count the numbers visited.
from math import gcd


def range_gcd_fold(a, b):
    g, visited = 0, 0
    for x in range(a, b + 1):
        g = gcd(g, x)
        visited += 1
    return g, visited


for a, b in [(5, 5), (6, 9), (12, 18), (100, 101), (8, 16)]:
    print(f"[{a}, {b}] -> {range_gcd_fold(a, b)}")
print("[1, 10^9]: 10^9 numbers to visit")
```

```text
[5, 5] -> (5, 1)
[6, 9] -> (1, 4)
[12, 18] -> (1, 7)
[100, 101] -> (1, 2)
[8, 16] -> (1, 9)
[1, 10^9]: 10^9 numbers to visit
```

<!-- slide -->

```javascript
// Step 1, the slow way: the largest number that divides every number of
// the range from A to B (both included). Take the gcd of the whole range,
// one number at a time. We count the numbers visited.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

function rangeGcdFold(a, b) {
  let g = 0, visited = 0;
  for (let x = a; x <= b; x++) {
    g = gcd(g, x);
    visited += 1;
  }
  return [g, visited];
}

for (const [a, b] of [[5, 5], [6, 9], [12, 18], [100, 101], [8, 16]]) {
  console.log(`[${a}, ${b}] -> (${rangeGcdFold(a, b).join(", ")})`);
}
console.log("[1, 10^9]: 10^9 numbers to visit");
```

```text
[5, 5] -> (5, 1)
[6, 9] -> (1, 4)
[12, 18] -> (1, 7)
[100, 101] -> (1, 2)
[8, 16] -> (1, 9)
[1, 10^9]: 10^9 numbers to visit
```

````

It is right, and it visits every number: the range [1, 10⁹] has a billion of them.

### Step 2: neighbours share nothing

Two neighbours n and n + 1 have no common divisor but 1: a number that divides both divides their difference, which is 1. A range with two or more numbers contains two neighbours, so its gcd divides 1. So the answer is B when A = B, and **1** otherwise, with no loop at all.

````carousel

```python
# Step 2, the finished version: two neighbours n and n + 1 have no common
# divisor but 1, because a number that divides both divides their
# difference, 1. So a range with two or more numbers has the gcd 1, and a
# range of one number has that number. Step 1 is kept as the check.
from math import gcd


def range_gcd(a, b):
    return a if a == b else 1


def range_gcd_fold(a, b):
    g = 0
    for x in range(a, b + 1):
        g = gcd(g, x)
    return g


for a, b in [(5, 5), (6, 9), (12, 18), (100, 101), (8, 16)]:
    print(f"[{a}, {b}] -> {range_gcd(a, b)}")
print("[1, 10^9] ->", range_gcd(1, 10**9))
same = all(range_gcd(a, b) == range_gcd_fold(a, b)
           for a in range(1, 81) for b in range(a, 81))
print("same as step 1 for every range inside 1 to 80:", same)
```

```text
[5, 5] -> 5
[6, 9] -> 1
[12, 18] -> 1
[100, 101] -> 1
[8, 16] -> 1
[1, 10^9] -> 1
same as step 1 for every range inside 1 to 80: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: two neighbours n and n + 1 have no common
// divisor but 1, because a number that divides both divides their
// difference, 1. So a range with two or more numbers has the gcd 1, and a
// range of one number has that number. Step 1 is kept as the check.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const rangeGcd = (a, b) => (a === b ? a : 1);

function rangeGcdFold(a, b) {
  let g = 0;
  for (let x = a; x <= b; x++) g = gcd(g, x);
  return g;
}

for (const [a, b] of [[5, 5], [6, 9], [12, 18], [100, 101], [8, 16]]) {
  console.log(`[${a}, ${b}] -> ${rangeGcd(a, b)}`);
}
console.log("[1, 10^9] ->", rangeGcd(1, 10 ** 9));
let same = true;
for (let a = 1; a <= 80; a++) {
  for (let b = a; b <= 80; b++) {
    if (rangeGcd(a, b) !== rangeGcdFold(a, b)) same = false;
  }
}
console.log("same as step 1 for every range inside 1 to 80:",
  same ? "True" : "False");
```

```text
[5, 5] -> 5
[6, 9] -> 1
[12, 18] -> 1
[100, 101] -> 1
[8, 16] -> 1
[1, 10^9] -> 1
same as step 1 for every range inside 1 to 80: True
```

````

The answers match step 1, and the last line checks every range inside 1 to 80.

## Delete one

[Delete one](/practice/code/delete-one/) gives a list of n ≥ 2 numbers and asks to delete **exactly one** so that the gcd of the numbers left is as large as possible. The answer is that gcd.

### By hand

The list is [24, 36, 12, 18]. What does each deletion leave, and which is best?

<details>
<summary>Answer</summary>

Delete 24: gcd(36, 12, 18) = 6. Delete 36: gcd(24, 12, 18) = 6. Delete 12: gcd(24, 36, 18) = 6. Delete 18: gcd(24, 36, 12) = **12**. The best is 12, by deleting 18.

</details>

### Step 1: try every deletion

For each item, take the gcd of all the others.

````carousel

```python
# Step 1, the slow way: delete exactly one item of the list so that the
# gcd of what is left is as large as possible. Try deleting each item in
# turn, and take the gcd of all the others. We count the gcd calls.
from math import gcd


def best_delete_slow(a):
    best, best_at, calls = 0, 0, 0
    for i in range(len(a)):
        g = 0
        for j in range(len(a)):
            if j != i:
                g = gcd(g, a[j])
                calls += 1
        if g > best:
            best, best_at = g, i
    return best, best_at, calls


a = [24, 36, 12, 18]
print("list:", a)
print("best gcd, item deleted, gcd calls:", best_delete_slow(a))
for a in ([12, 18], [7, 7, 7], [6, 10, 15], [100, 3, 200, 300]):
    print(f"{str(a):18s} -> {best_delete_slow(a)}")
n = 100000
print("n = 100,000:", n * (n - 1), "gcd calls")
```

```text
list: [24, 36, 12, 18]
best gcd, item deleted, gcd calls: (12, 3, 12)
[12, 18]           -> (18, 0, 2)
[7, 7, 7]          -> (7, 0, 6)
[6, 10, 15]        -> (5, 0, 6)
[100, 3, 200, 300] -> (100, 1, 12)
n = 100,000: 9999900000 gcd calls
```

<!-- slide -->

```javascript
// Step 1, the slow way: delete exactly one item of the list so that the
// gcd of what is left is as large as possible. Try deleting each item in
// turn, and take the gcd of all the others. We count the gcd calls.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

function bestDeleteSlow(a) {
  let best = 0, bestAt = 0, calls = 0;
  for (let i = 0; i < a.length; i++) {
    let g = 0;
    for (let j = 0; j < a.length; j++) {
      if (j !== i) {
        g = gcd(g, a[j]);
        calls += 1;
      }
    }
    if (g > best) [best, bestAt] = [g, i];
  }
  return [best, bestAt, calls];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const first = [24, 36, 12, 18];
console.log("list:", show(first));
console.log("best gcd, item deleted, gcd calls:",
  "(" + bestDeleteSlow(first).join(", ") + ")");
for (const a of [[12, 18], [7, 7, 7], [6, 10, 15], [100, 3, 200, 300]]) {
  console.log(`${show(a).padEnd(18)} -> (${bestDeleteSlow(a).join(", ")})`);
}
const n = 100000;
console.log("n = 100,000:", n * (n - 1), "gcd calls");
```

```text
list: [24, 36, 12, 18]
best gcd, item deleted, gcd calls: (12, 3, 12)
[12, 18]           -> (18, 0, 2)
[7, 7, 7]          -> (7, 0, 6)
[6, 10, 15]        -> (5, 0, 6)
[100, 3, 200, 300] -> (100, 1, 12)
n = 100,000: 9999900000 gcd calls
```

````

It is right. Each of the n deletions costs n − 1 gcds, so for n = 100,000 that is 9,999,900,000 of them.

### Step 2: the gcd of what is before and what is after

The gcd of everything except `a[i]` is the gcd of the part **before** i and the part **after** i. Build two arrays, each in one pass: `prefix[i]` is the gcd of `a[0..i-1]` and `suffix[i]` is the gcd of `a[i..n-1]`. An empty part has the gcd 0, and `gcd(0, x) = x`, so the ends need no special case. Deleting `a[i]` leaves `gcd(prefix[i], suffix[i + 1])`. This is the carry-forward of [lecture 11](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md), once from the left and once from the right.

<!-- play: gcd-without-one -->
````carousel

```python
# Step 2, the finished version: the gcd of everything except a[i] is the
# gcd of the part before i and the part after i, so build two arrays in
# one pass each: P[i] = gcd of a[0..i-1] and S[i] = gcd of a[i..n-1].
# Deleting i leaves gcd(P[i], S[i + 1]). Step 1 is kept as the check.
from math import gcd


def best_delete(a, show=False):
    n = len(a)
    prefix = [0] * (n + 1)              # prefix[i]: gcd of a[0 .. i - 1]
    suffix = [0] * (n + 1)              # suffix[i]: gcd of a[i .. n - 1]
    for i in range(n):
        prefix[i + 1] = gcd(prefix[i], a[i])
    for i in range(n - 1, -1, -1):
        suffix[i] = gcd(suffix[i + 1], a[i])
    best, best_at = 0, 0
    for i in range(n):
        g = gcd(prefix[i], suffix[i + 1])
        if show:
            print(f"  delete a[{i}] = {a[i]}: gcd({prefix[i]}, "
                  f"{suffix[i + 1]}) = {g}")
        if g > best:
            best, best_at = g, i
    return best, best_at, prefix, suffix


def best_delete_slow(a):
    best, best_at = 0, 0
    for i in range(len(a)):
        g = 0
        for j in range(len(a)):
            if j != i:
                g = gcd(g, a[j])
        if g > best:
            best, best_at = g, i
    return best, best_at


a = [24, 36, 12, 18]
best, at, prefix, suffix = best_delete(a, show=True)
print("prefix gcds:", prefix)
print("suffix gcds:", suffix)
print("best gcd", best, "by deleting a[%d]" % at)
seed = 6
wrong = 0
for _ in range(400):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(2 + seed % 6):
        seed = (seed * 75 + 74) % 65537
        items.append(1 + seed % 60)
    wrong += best_delete(items)[:2] != best_delete_slow(items)
print("400 random lists against step 1:", wrong, "wrong")
```

```text
  delete a[0] = 24: gcd(0, 6) = 6
  delete a[1] = 36: gcd(24, 6) = 6
  delete a[2] = 12: gcd(12, 18) = 6
  delete a[3] = 18: gcd(12, 0) = 12
prefix gcds: [0, 24, 12, 12, 6]
suffix gcds: [6, 6, 6, 18, 0]
best gcd 12 by deleting a[3]
400 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the gcd of everything except a[i] is the
// gcd of the part before i and the part after i, so build two arrays in
// one pass each: P[i] = gcd of a[0..i-1] and S[i] = gcd of a[i..n-1].
// Deleting i leaves gcd(P[i], S[i + 1]). Step 1 is kept as the check.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const show = (xs) => "[" + xs.join(", ") + "]";

function bestDelete(a, trace = false) {
  const n = a.length;
  const prefix = new Array(n + 1).fill(0); // gcd of a[0 .. i - 1]
  const suffix = new Array(n + 1).fill(0); // gcd of a[i .. n - 1]
  for (let i = 0; i < n; i++) prefix[i + 1] = gcd(prefix[i], a[i]);
  for (let i = n - 1; i >= 0; i--) suffix[i] = gcd(suffix[i + 1], a[i]);
  let best = 0, bestAt = 0;
  for (let i = 0; i < n; i++) {
    const g = gcd(prefix[i], suffix[i + 1]);
    if (trace) {
      console.log(`  delete a[${i}] = ${a[i]}: gcd(${prefix[i]}, ` +
        `${suffix[i + 1]}) = ${g}`);
    }
    if (g > best) [best, bestAt] = [g, i];
  }
  return [best, bestAt, prefix, suffix];
}

function bestDeleteSlow(a) {
  let best = 0, bestAt = 0;
  for (let i = 0; i < a.length; i++) {
    let g = 0;
    for (let j = 0; j < a.length; j++) if (j !== i) g = gcd(g, a[j]);
    if (g > best) [best, bestAt] = [g, i];
  }
  return [best, bestAt];
}

const first = [24, 36, 12, 18];
const [best, at, prefix, suffix] = bestDelete(first, true);
console.log("prefix gcds:", show(prefix));
console.log("suffix gcds:", show(suffix));
console.log("best gcd", best, `by deleting a[${at}]`);
let seed = 6;
let wrong = 0;
for (let t = 0; t < 400; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 2 + (seed % 6);
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(1 + (seed % 60));
  }
  const fast = bestDelete(items).slice(0, 2).join();
  if (fast !== bestDeleteSlow(items).join()) wrong++;
}
console.log("400 random lists against step 1:", wrong, "wrong");
```

```text
  delete a[0] = 24: gcd(0, 6) = 6
  delete a[1] = 36: gcd(24, 6) = 6
  delete a[2] = 12: gcd(12, 18) = 6
  delete a[3] = 18: gcd(12, 0) = 12
prefix gcds: [0, 24, 12, 12, 6]
suffix gcds: [6, 6, 6, 18, 0]
best gcd 12 by deleting a[3]
400 random lists against step 1: 0 wrong
```

````

The prefix row is [0, 24, 12, 12, 6] and the suffix row is [6, 6, 6, 18, 0]: deleting a[3] = 18 leaves `gcd(prefix[3], suffix[4]) = gcd(12, 0) = 12`, as by hand. Two passes build the rows and one pass reads them: about 3n gcds, so about 300,000 for n = 100,000. The check is step 1 on 400 random lists.

## Largest Coprime Divisor

Two numbers are **coprime** when their only common divisor is 1. [Largest Coprime Divisor](/practice/code/largest-coprime-divisor/) gives A and B and asks for the largest divisor X of A with `gcd(X, B) = 1`.

### By hand

A = 20 and B = 6. What is X?

<details>
<summary>Answer</summary>

The divisors of 20 are 1, 2, 4, 5, 10 and 20. Their gcds with 6 are 1, 2, 2, 1, 2 and 2, so the coprime ones are 1 and 5, and the largest is **5**.

</details>

### Step 1: try X from A down

````carousel

```python
# Step 1, the slow way: the largest divisor X of A that is coprime to B
# (X and B have no common divisor but 1). Try X from A down to 1 and stop
# at the first that divides A and has gcd(X, B) == 1. We count the tries.
from math import gcd


def largest_coprime_scan(a, b):
    tried = 0
    for x in range(a, 0, -1):
        tried += 1
        if a % x == 0 and gcd(x, b) == 1:
            return x, tried
    return 1, tried


for a, b in [(12, 18), (30, 7), (100, 10), (49, 7), (36, 5)]:
    print(f"A = {a}, B = {b}: {largest_coprime_scan(a, b)}")
print("A = 10^9: up to 10^9 tries for one question")
```

```text
A = 12, B = 18: (1, 12)
A = 30, B = 7: (30, 1)
A = 100, B = 10: (1, 100)
A = 49, B = 7: (1, 49)
A = 36, B = 5: (36, 1)
A = 10^9: up to 10^9 tries for one question
```

<!-- slide -->

```javascript
// Step 1, the slow way: the largest divisor X of A that is coprime to B
// (X and B have no common divisor but 1). Try X from A down to 1 and stop
// at the first that divides A and has gcd(X, B) == 1. We count the tries.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

function largestCoprimeScan(a, b) {
  let tried = 0;
  for (let x = a; x >= 1; x--) {
    tried += 1;
    if (a % x === 0 && gcd(x, b) === 1) return [x, tried];
  }
  return [1, tried];
}

for (const [a, b] of [[12, 18], [30, 7], [100, 10], [49, 7], [36, 5]]) {
  const found = largestCoprimeScan(a, b).join(", ");
  console.log(`A = ${a}, B = ${b}: (${found})`);
}
console.log("A = 10^9: up to 10^9 tries for one question");
```

```text
A = 12, B = 18: (1, 12)
A = 30, B = 7: (30, 1)
A = 100, B = 10: (1, 100)
A = 49, B = 7: (1, 49)
A = 36, B = 5: (36, 1)
A = 10^9: up to 10^9 tries for one question
```

````

It is right, and for A = 10⁹ the first coprime divisor can be 1, found after 10⁹ tries.

### Step 2: take out what A shares with B

X is a divisor of A with **no prime in common with B**, and the largest one keeps all the primes of A that B does not have, with their full powers. So take out of A every prime that B has. The `g = gcd(A, B)` holds some of them, so divide A by g; but a prime may be in A more times than in B, so some of it is left in A, and the gcd must be taken again. Repeat until `gcd(A, B) = 1`: what is left of A is X. Each round divides A by at least 2, so there are at most about 60 rounds for A up to 10¹⁸.

````carousel

```python
# Step 2, the finished version: X is a divisor of A with no prime factor
# in common with B. So take out of A every prime that it shares with B:
# g = gcd(A, B) holds some of them, so divide A by g, and repeat until
# the gcd is 1 (a prime can need several rounds). Step 1 is the check.
from math import gcd


def largest_coprime(a, b, show=False):
    while True:
        g = gcd(a, b)
        if g == 1:
            return a
        a //= g
        if show:
            print(f"  gcd = {g}, A becomes {a}")


def largest_coprime_scan(a, b):
    for x in range(a, 0, -1):
        if a % x == 0 and gcd(x, b) == 1:
            return x


for a, b in [(12, 18), (30, 7), (100, 10), (49, 7), (36, 5)]:
    print(f"A = {a}, B = {b}: {largest_coprime(a, b)}")
print("A = 96 = 2^5 * 3, B = 2:")
print(" ", largest_coprime(96, 2, show=True))
print("A = 10^18, B = 10^9 + 7 ->", largest_coprime(10**18, 10**9 + 7))
same = all(largest_coprime(a, b) == largest_coprime_scan(a, b)
           for a in range(1, 121) for b in range(1, 121))
print("same as step 1 for every A, B from 1 to 120:", same)
```

```text
A = 12, B = 18: 1
A = 30, B = 7: 30
A = 100, B = 10: 1
A = 49, B = 7: 1
A = 36, B = 5: 36
A = 96 = 2^5 * 3, B = 2:
  gcd = 2, A becomes 48
  gcd = 2, A becomes 24
  gcd = 2, A becomes 12
  gcd = 2, A becomes 6
  gcd = 2, A becomes 3
  3
A = 10^18, B = 10^9 + 7 -> 1000000000000000000
same as step 1 for every A, B from 1 to 120: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: X is a divisor of A with no prime factor
// in common with B. So take out of A every prime that it shares with B:
// g = gcd(A, B) holds some of them, so divide A by g, and repeat until
// the gcd is 1 (a prime can need several rounds). Step 1 is the check.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

function largestCoprime(a, b, trace = false) {
  for (;;) {
    const g = gcd(a, b);
    if (g === 1) return a;
    a /= g;
    if (trace) console.log(`  gcd = ${g}, A becomes ${a}`);
  }
}

function largestCoprimeScan(a, b) {
  for (let x = a; x >= 1; x--) {
    if (a % x === 0 && gcd(x, b) === 1) return x;
  }
  return 1;
}

for (const [a, b] of [[12, 18], [30, 7], [100, 10], [49, 7], [36, 5]]) {
  console.log(`A = ${a}, B = ${b}: ${largestCoprime(a, b)}`);
}
console.log("A = 96 = 2^5 * 3, B = 2:");
console.log(" ", largestCoprime(96, 2, true));
console.log("A = 10^18, B = 10^9 + 7 ->",
  String(largestCoprime(10 ** 18, 10 ** 9 + 7)));
let same = true;
for (let a = 1; a <= 120; a++) {
  for (let b = 1; b <= 120; b++) {
    if (largestCoprime(a, b) !== largestCoprimeScan(a, b)) same = false;
  }
}
console.log("same as step 1 for every A, B from 1 to 120:",
  same ? "True" : "False");
```

```text
A = 12, B = 18: 1
A = 30, B = 7: 30
A = 100, B = 10: 1
A = 49, B = 7: 1
A = 36, B = 5: 36
A = 96 = 2^5 * 3, B = 2:
  gcd = 2, A becomes 48
  gcd = 2, A becomes 24
  gcd = 2, A becomes 12
  gcd = 2, A becomes 6
  gcd = 2, A becomes 3
  3
A = 10^18, B = 10^9 + 7 -> 1000000000000000000
same as step 1 for every A, B from 1 to 120: True
```

````

The trace for A = 96 = 2⁵ × 3 and B = 2 shows 5 rounds, since 96 has five 2s and each round takes out one of them (B has one), leaving 3. For A = 10¹⁸ and B = 10⁹ + 7, which is a prime that does not divide A, there is nothing to take out. The check is step 1 for every A and B from 1 to 120.

## Divisor game: the numbers divisible by both

[Divisor game](/practice/code/divisor-game/) asks how many of the numbers from 1 to A are divisible by both B and C, for A up to 10¹⁸. ([Least Common Multiple](/practice/code/least-common-multiple/), from lecture 15, is the neighbour of this problem.)

### By hand

A = 20, B = 2 and C = 3. How many?

<details>
<summary>Answer</summary>

The multiples of 2 up to 20 are 2, 4, 6, …, 20; the multiples of 3 are 3, 6, 9, 12, 15, 18. Both: 6, 12 and 18, so **3**.

</details>

### Step 1: test every number

````carousel

```python
# Step 1, the slow way: how many numbers from 1 to A are divisible by
# both B and C? Look at every number and test it. We count the numbers
# looked at.
def count_scan(a, b, c):
    count = 0
    for x in range(1, a + 1):
        if x % b == 0 and x % c == 0:
            count += 1
    return count, a


for a, b, c in [(20, 2, 3), (100, 4, 6), (10, 7, 7), (30, 4, 5), (5, 6, 1)]:
    print(f"A = {a}, B = {b}, C = {c}: {count_scan(a, b, c)}")
print("A = 10^9: 10^9 numbers to look at")
```

```text
A = 20, B = 2, C = 3: (3, 20)
A = 100, B = 4, C = 6: (8, 100)
A = 10, B = 7, C = 7: (1, 10)
A = 30, B = 4, C = 5: (1, 30)
A = 5, B = 6, C = 1: (0, 5)
A = 10^9: 10^9 numbers to look at
```

<!-- slide -->

```javascript
// Step 1, the slow way: how many numbers from 1 to A are divisible by
// both B and C? Look at every number and test it. We count the numbers
// looked at.
function countScan(a, b, c) {
  let count = 0;
  for (let x = 1; x <= a; x++) {
    if (x % b === 0 && x % c === 0) count += 1;
  }
  return [count, a];
}

for (const [a, b, c] of [[20, 2, 3], [100, 4, 6], [10, 7, 7], [30, 4, 5],
  [5, 6, 1]]) {
  const found = countScan(a, b, c).join(", ");
  console.log(`A = ${a}, B = ${b}, C = ${c}: (${found})`);
}
console.log("A = 10^9: 10^9 numbers to look at");
```

```text
A = 20, B = 2, C = 3: (3, 20)
A = 100, B = 4, C = 6: (8, 100)
A = 10, B = 7, C = 7: (1, 10)
A = 30, B = 4, C = 5: (1, 30)
A = 5, B = 6, C = 1: (0, 5)
A = 10^9: 10^9 numbers to look at
```

````

It is right, and it looks at all A numbers: 10¹⁸ is out of reach.

### Step 2: the least common multiple

A number is divisible by both B and C exactly when it is divisible by their **least common multiple**, the smallest positive number that both divide. The multiples of lcm(B, C) up to A are `A // lcm` in count. To find the lcm from the gcd, write B = g × b and C = g × c, where g is their gcd, so that b and c are coprime. Then the lcm is g × b × c = **B / g × C**, and `gcd × lcm = B × C` (Wikipedia states the formula as `lcm(a, b) = |ab| / gcd(a, b)`). Divide first: B × C for numbers near 10⁹ is near 10¹⁸, and with larger inputs the product overflows before the division can bring it down.

````carousel

```python
# Step 2, the finished version: a number is divisible by both B and C
# exactly when it is divisible by their least common multiple,
# lcm(B, C) = B / gcd(B, C) * C (divide first, so the product stays
# small). Among 1..A there are A // lcm of them. Step 1 is the check.
from math import gcd


def count_divisible(a, b, c):
    lcm = b // gcd(b, c) * c
    return a // lcm


def count_scan(a, b, c):
    return sum(1 for x in range(1, a + 1) if x % b == 0 and x % c == 0)


for a, b, c in [(20, 2, 3), (100, 4, 6), (10, 7, 7), (30, 4, 5), (5, 6, 1)]:
    print(f"A = {a}, B = {b}, C = {c}: {count_divisible(a, b, c)}")
print("the numbers divisible by 4 and 6 up to 100: lcm = 12, so",
      [x for x in range(1, 101) if x % 12 == 0])
print("A = 10^18, B = 10^6 + 3, C = 10^6:",
      count_divisible(10**18, 10**6 + 3, 10**6))
same = all(count_divisible(a, b, c) == count_scan(a, b, c)
           for a in (1, 12, 60, 97) for b in range(1, 13)
           for c in range(1, 13))
print("same as step 1 for A in 1, 12, 60, 97 and B, C below 13:", same)
```

```text
A = 20, B = 2, C = 3: 3
A = 100, B = 4, C = 6: 8
A = 10, B = 7, C = 7: 1
A = 30, B = 4, C = 5: 1
A = 5, B = 6, C = 1: 0
the numbers divisible by 4 and 6 up to 100: lcm = 12, so [12, 24, 36, 48, 60, 72, 84, 96]
A = 10^18, B = 10^6 + 3, C = 10^6: 999997
same as step 1 for A in 1, 12, 60, 97 and B, C below 13: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: a number is divisible by both B and C
// exactly when it is divisible by their least common multiple,
// lcm(B, C) = B / gcd(B, C) * C (divide first, so the product stays
// small). Among 1..A there are A // lcm of them. Step 1 is the check.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const countDivisible = (a, b, c) => Math.floor(a / ((b / gcd(b, c)) * c));

function countScan(a, b, c) {
  let count = 0;
  for (let x = 1; x <= a; x++) if (x % b === 0 && x % c === 0) count += 1;
  return count;
}

for (const [a, b, c] of [[20, 2, 3], [100, 4, 6], [10, 7, 7], [30, 4, 5],
  [5, 6, 1]]) {
  console.log(`A = ${a}, B = ${b}, C = ${c}: ${countDivisible(a, b, c)}`);
}
const multiples = [];
for (let x = 1; x <= 100; x++) if (x % 12 === 0) multiples.push(x);
console.log("the numbers divisible by 4 and 6 up to 100: lcm = 12, so",
  "[" + multiples.join(", ") + "]");
const big = (10n ** 18n) / (1000003n * 1000000n);
console.log("A = 10^18, B = 10^6 + 3, C = 10^6:", String(big));
let same = true;
for (const a of [1, 12, 60, 97]) {
  for (let b = 1; b < 13; b++) {
    for (let c = 1; c < 13; c++) {
      if (countDivisible(a, b, c) !== countScan(a, b, c)) same = false;
    }
  }
}
console.log("same as step 1 for A in 1, 12, 60, 97 and B, C below 13:",
  same ? "True" : "False");
```

```text
A = 20, B = 2, C = 3: 3
A = 100, B = 4, C = 6: 8
A = 10, B = 7, C = 7: 1
A = 30, B = 4, C = 5: 1
A = 5, B = 6, C = 1: 0
the numbers divisible by 4 and 6 up to 100: lcm = 12, so [12, 24, 36, 48, 60, 72, 84, 96]
A = 10^18, B = 10^6 + 3, C = 10^6: 999997
same as step 1 for A in 1, 12, 60, 97 and B, C below 13: True
```

````

For 4 and 6 the lcm is 12, so the numbers up to 100 are 12, 24, …, 96: 8 of them. (JavaScript uses `BigInt` for the big case, because 10¹⁸ is beyond what a plain number holds exactly.) The check is step 1 for four values of A and every B and C below 13.

## All GCD Pair: restoring the numbers

[All GCD Pair](/practice/code/all-gcd-pair/): n positive numbers are hidden. You are given the table of the gcd of **every** pair `(i, j)`, including each number with itself, as n × n values in **any order**. Find the numbers, smallest first.

### By hand

n = 3 and the table is [3, 3, 1, 3, 6, 2, 1, 2, 4]. What are the numbers?

<details>
<summary>Answer</summary>

**[3, 4, 6]**. Check: gcd(3, 3) = 3, gcd(3, 4) = 1, gcd(3, 6) = 3, gcd(4, 3) = 1, gcd(4, 4) = 4, gcd(4, 6) = 2, gcd(6, 3) = 3, gcd(6, 4) = 2 and gcd(6, 6) = 6: the nine values are 1, 1, 2, 2, 3, 3, 3, 4, 6, the same as the table.

</details>

### Step 1: try every choice

Every hidden number appears in the table (as its own gcd with itself), so try every choice of n values from the **different** values of the table, build the table of the choice and compare.

````carousel

```python
# Step 1, the slow way: n numbers are hidden. You are given the table of
# the gcd of every pair of them (all n * n values, in any order), and must
# say what the numbers are. Try every choice of n values from the values
# of the table, make the table of the choice and compare. We count the
# choices tried.
from itertools import combinations_with_replacement
from math import comb, gcd


def table_of(numbers):
    return sorted(gcd(x, y) for x in numbers for y in numbers)


def restore_slow(table, n):
    target = sorted(table)
    tried = 0
    for pick in combinations_with_replacement(sorted(set(table)), n):
        tried += 1
        if table_of(pick) == target:
            return list(pick), tried
    return None, tried


hidden = [3, 6, 4]
table = [3, 3, 1, 3, 6, 2, 1, 2, 4]
print("table:", table)
print("numbers, choices tried:", restore_slow(table, 3))
print("table of [4, 6]:", table_of([4, 6]))
print("numbers, choices tried:", restore_slow([2, 6, 4, 2], 2))
print("n = 20 with 100 different values in the table:",
      comb(119, 20), "choices")
```

```text
table: [3, 3, 1, 3, 6, 2, 1, 2, 4]
numbers, choices tried: ([3, 4, 6], 30)
table of [4, 6]: [2, 2, 4, 6]
numbers, choices tried: ([4, 6], 5)
n = 20 with 100 different values in the table: 24551856075980529765105 choices
```

<!-- slide -->

```javascript
// Step 1, the slow way: n numbers are hidden. You are given the table of
// the gcd of every pair of them (all n * n values, in any order), and must
// say what the numbers are. Try every choice of n values from the values
// of the table, make the table of the choice and compare. We count the
// choices tried.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const show = (xs) => "[" + xs.join(", ") + "]";
const byValue = (x, y) => x - y;

function tableOf(numbers) {
  const out = [];
  for (const x of numbers) for (const y of numbers) out.push(gcd(x, y));
  return out.sort(byValue);
}

function restoreSlow(table, n) {
  const target = show([...table].sort(byValue));
  const values = [...new Set(table)].sort(byValue);
  let tried = 0;
  let found = null;
  const pick = [];
  function choose(from) {
    if (found) return;
    if (pick.length === n) {
      tried += 1;
      if (show(tableOf(pick)) === target) found = [...pick];
      return;
    }
    for (let k = from; k < values.length; k++) {
      pick.push(values[k]);
      choose(k);
      pick.pop();
    }
  }
  choose(0);
  return [found, tried];
}

function comb(n, k) {
  let result = 1n;
  for (let i = 1n; i <= BigInt(k); i++) {
    result = (result * (BigInt(n) - BigInt(k) + i)) / i;
  }
  return result;
}

const table = [3, 3, 1, 3, 6, 2, 1, 2, 4];
console.log("table:", show(table));
const [numbers, tried] = restoreSlow(table, 3);
console.log("numbers, choices tried:", `(${show(numbers)}, ${tried})`);
console.log("table of [4, 6]:", show(tableOf([4, 6])));
const [small, triedSmall] = restoreSlow([2, 6, 4, 2], 2);
console.log("numbers, choices tried:", `(${show(small)}, ${triedSmall})`);
console.log("n = 20 with 100 different values in the table:",
  String(comb(119, 20)), "choices");
```

```text
table: [3, 3, 1, 3, 6, 2, 1, 2, 4]
numbers, choices tried: ([3, 4, 6], 30)
table of [4, 6]: [2, 2, 4, 6]
numbers, choices tried: ([4, 6], 5)
n = 20 with 100 different values in the table: 24551856075980529765105 choices
```

````

It is right, and it finds [3, 4, 6] after 30 choices. The count explodes: for n = 20 and just 100 different values in the table it is about 2.5 × 10²² choices.

### Step 2: the biggest value is a number

The biggest value in the table is one of the hidden numbers: `gcd(x, x) = x` puts every hidden number in the table, and a gcd is never bigger than the numbers it comes from. So take the biggest value. Then cross out what it explains: its own entry once, and for each number taken before it, `gcd(new, earlier)` **twice**, since the table has both `(i, j)` and `(j, i)`. What is left is a table of the other numbers, and the same argument applies: the biggest value left is the biggest number not taken yet (every value left is a gcd that involves at least one number not taken, so it is not bigger than that number).

````carousel

```python
# Step 2: the biggest value in the table is one of the hidden numbers
# (gcd(x, x) = x, and a gcd is never bigger than the numbers it comes
# from). Take it, then cross out what it explains: itself once and
# gcd(new, each number taken before) twice. The biggest value still left
# is the next hidden number. We check against numbers we hid ourselves.
from collections import Counter
from math import gcd, isqrt


def table_of(numbers):
    return [gcd(x, y) for x in numbers for y in numbers]


def left_text(left):
    keys = sorted((x for x in left if left[x] > 0), reverse=True)
    return " ".join(f"{x}x{left[x]}" for x in keys)


def restore(table, show=False):
    left = Counter(table)
    found = []
    for _ in range(isqrt(len(table))):
        v = max(x for x in left if left[x] > 0)
        left[v] -= 1
        for y in found:
            left[gcd(v, y)] -= 2
        found.append(v)
        if show:
            print(f"  take {v}, left: {left_text(left)}")
    return sorted(found)


table = [3, 3, 1, 3, 6, 2, 1, 2, 4]
print("table:", table)
print("numbers:", restore(table, show=True))
seed = 11
wrong = 0
for _ in range(300):
    hidden = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 6):
        seed = (seed * 75 + 74) % 65537
        hidden.append(1 + seed % 40)
    wrong += restore(table_of(hidden)) != sorted(hidden)
print("300 random hidden lists:", wrong, "wrong")
```

```text
table: [3, 3, 1, 3, 6, 2, 1, 2, 4]
  take 6, left: 4x1 3x3 2x2 1x2
  take 4, left: 3x3 1x2
  take 3, left: 
numbers: [3, 4, 6]
300 random hidden lists: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: the biggest value in the table is one of the hidden numbers
// (gcd(x, x) = x, and a gcd is never bigger than the numbers it comes
// from). Take it, then cross out what it explains: itself once and
// gcd(new, each number taken before) twice. The biggest value still left
// is the next hidden number. We check against numbers we hid ourselves.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const show = (xs) => "[" + xs.join(", ") + "]";

function tableOf(numbers) {
  const out = [];
  for (const x of numbers) for (const y of numbers) out.push(gcd(x, y));
  return out;
}

function leftText(left) {
  const keys = [...left.keys()].filter((x) => left.get(x) > 0);
  keys.sort((x, y) => y - x);
  return keys.map((x) => `${x}x${left.get(x)}`).join(" ");
}

function restore(table, trace = false) {
  const left = new Map();
  for (const x of table) left.set(x, (left.get(x) || 0) + 1);
  const found = [];
  const n = Math.round(Math.sqrt(table.length));
  for (let round = 0; round < n; round++) {
    let v = 0;
    for (const [x, c] of left) if (c > 0 && x > v) v = x;
    left.set(v, left.get(v) - 1);
    for (const y of found) {
      const g = gcd(v, y);
      left.set(g, left.get(g) - 2);
    }
    found.push(v);
    if (trace) console.log(`  take ${v}, left: ${leftText(left)}`);
  }
  return found.sort((x, y) => x - y);
}

const table = [3, 3, 1, 3, 6, 2, 1, 2, 4];
console.log("table:", show(table));
console.log("numbers:", show(restore(table, true)));
let seed = 11;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 6);
  const hidden = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    hidden.push(1 + (seed % 40));
  }
  const want = [...hidden].sort((x, y) => x - y);
  if (show(restore(tableOf(hidden))) !== show(want)) wrong++;
}
console.log("300 random hidden lists:", wrong, "wrong");
```

```text
table: [3, 3, 1, 3, 6, 2, 1, 2, 4]
  take 6, left: 4x1 3x3 2x2 1x2
  take 4, left: 3x3 1x2
  take 3, left: 
numbers: [3, 4, 6]
300 random hidden lists: 0 wrong
```

````

The trace takes 6, then 4 (which also crosses out gcd(4, 6) = 2 twice) and then 3, and the table is empty: [3, 4, 6], as by hand. The check is 300 lists that we hide ourselves and then restore. The work is n rounds of up to n gcds, so O(n²) gcds for n² table values, where step 1 explodes.

## Dividing when the modulus is not prime

[Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md) gave the inverse `b^(p - 2)` for a **prime** modulus, and left the other moduli for this lecture. The inverse of c mod m is the number x with `c * x % m == 1`; Wikipedia states that it exists exactly when c and m are coprime. Euclid's algorithm decides that and finds the inverse.

### By hand

What is the inverse of 3 mod 8?

<details>
<summary>Answer</summary>

**3**: 3 × 3 = 9 = 1 + 8. (With Euclid: 8 = 2 × 3 + 2 and 3 = 1 × 2 + 1, so 1 = 3 − 1 × 2 = 3 − (8 − 2 × 3) = 3 × 3 − 1 × 8. Reading that mod 8, 3 × 3 ≡ 1.)

</details>

### Step 1: try every x

````carousel

```python
# Step 1, the slow way: the inverse of a mod m when m is not prime, the x
# with a * x % m == 1. Try every x from 1 to m - 1, as for a prime. There
# is none when a and m have a common divisor. We count the tries. The
# formula b^(m - 2) of the last lecture is shown too: it needs a prime m.
def inverse_slow(a, m):
    for x in range(1, m):
        if a * x % m == 1:
            return x, x
    return None, m - 1


for a, m in [(3, 8), (5, 12), (7, 15), (4, 10), (6, 9), (3, 7)]:
    print(f"inverse of {a} mod {m} = {inverse_slow(a, m)}")
print("3 ^ (8 - 2) % 8 =", pow(3, 6, 8), "but the inverse of 3 mod 8 is 3")
print("m = 10^9 (not prime): up to 10^9 tries")
```

```text
inverse of 3 mod 8 = (3, 3)
inverse of 5 mod 12 = (5, 5)
inverse of 7 mod 15 = (13, 13)
inverse of 4 mod 10 = (None, 9)
inverse of 6 mod 9 = (None, 8)
inverse of 3 mod 7 = (5, 5)
3 ^ (8 - 2) % 8 = 1 but the inverse of 3 mod 8 is 3
m = 10^9 (not prime): up to 10^9 tries
```

<!-- slide -->

```javascript
// Step 1, the slow way: the inverse of a mod m when m is not prime, the x
// with a * x % m == 1. Try every x from 1 to m - 1, as for a prime. There
// is none when a and m have a common divisor. We count the tries. The
// formula b^(m - 2) of the last lecture is shown too: it needs a prime m.
function inverseSlow(a, m) {
  for (let x = 1; x < m; x++) {
    if ((a * x) % m === 1) return [x, x];
  }
  return [null, m - 1];
}

function powMod(base, exp, m) {
  let result = 1;
  for (let i = 0; i < exp; i++) result = (result * base) % m;
  return result;
}

const show = ([x, tries]) => `(${x === null ? "None" : x}, ${tries})`;
for (const [a, m] of [[3, 8], [5, 12], [7, 15], [4, 10], [6, 9], [3, 7]]) {
  console.log(`inverse of ${a} mod ${m} = ${show(inverseSlow(a, m))}`);
}
console.log("3 ^ (8 - 2) % 8 =", powMod(3, 6, 8),
  "but the inverse of 3 mod 8 is 3");
console.log("m = 10^9 (not prime): up to 10^9 tries");
```

```text
inverse of 3 mod 8 = (3, 3)
inverse of 5 mod 12 = (5, 5)
inverse of 7 mod 15 = (13, 13)
inverse of 4 mod 10 = (None, 9)
inverse of 6 mod 9 = (None, 8)
inverse of 3 mod 7 = (5, 5)
3 ^ (8 - 2) % 8 = 1 but the inverse of 3 mod 8 is 3
m = 10^9 (not prime): up to 10^9 tries
```

````

The tries show when it works and when not: there is no inverse of 4 mod 10 or of 6 mod 9, because the gcd is not 1. The formula of the last lecture is wrong here: `3^(8 - 2) % 8` is 1, and the inverse of 3 mod 8 is 3. For a modulus near 10⁹ the search can take a billion tries.

### Step 2: the extended Euclidean algorithm

While Euclid's algorithm divides, **keep every remainder written as `a * x + b * y`**: the start is `a = a * 1 + b * 0` and `b = a * 0 + b * 1`, and each new remainder is the old one minus `q` times the next, with the same rule applied to x and y. The last nonzero remainder is the gcd, written as `a * x + b * y` (Wikipedia calls x and y the coefficients of Bézout's identity). To invert c mod m, run it on `(m, c)`: when the gcd is 1, then `m * x + c * y = 1`, so `c * y ≡ 1 (mod m)` and **y** (reduced mod m, since it can come out negative) is the inverse. When the gcd is not 1 there is no inverse.

````carousel

```python
# Step 2, the finished version: the extended Euclidean algorithm. While
# Euclid's algorithm divides a by b, keep every remainder written as
# a * x + b * y. The last nonzero remainder is the gcd. To invert c mod m
# run it on (m, c): when the gcd is 1, then m * x + c * y = 1, so
# c * y % m == 1 and y is the inverse. Step 1 is the check: every c and
# every m below 60.
def extended(a, b, show=False):
    old_r, r = a, b
    old_x, x = 1, 0
    old_y, y = 0, 1
    while r:
        q = old_r // r
        old_r, r = r, old_r - q * r
        old_x, x = x, old_x - q * x
        old_y, y = y, old_y - q * y
        if show and r:
            print(f"  q = {q}: {r} = {a} * {x} + {b} * {y}")
    return old_r, old_x, old_y


def inverse(c, m):
    g, _, y = extended(m, c)
    return y % m if g == 1 else None


def inverse_slow(c, m):
    for x in range(1, m):
        if c * x % m == 1:
            return x
    return None


print("extended(8, 3):")
print("  gcd, x, y =", extended(8, 3, show=True))
print("inverse of 3 mod 8:", inverse(3, 8))
print("inverse of 7 mod 15:", inverse(7, 15))
print("inverse of 4 mod 10:", inverse(4, 10))
print("inverse of 10^9 + 6 mod 10^9 + 7:", inverse(10**9 + 6, 10**9 + 7))
bad = 0
for m in range(2, 60):
    for c in range(1, m):
        bad += inverse(c, m) != inverse_slow(c, m)
print("against step 1, every m below 60:", bad, "wrong")
```

```text
extended(8, 3):
  q = 2: 2 = 8 * 1 + 3 * -2
  q = 1: 1 = 8 * -1 + 3 * 3
  gcd, x, y = (1, -1, 3)
inverse of 3 mod 8: 3
inverse of 7 mod 15: 13
inverse of 4 mod 10: None
inverse of 10^9 + 6 mod 10^9 + 7: 1000000006
against step 1, every m below 60: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the extended Euclidean algorithm. While
// Euclid's algorithm divides a by b, keep every remainder written as
// a * x + b * y. The last nonzero remainder is the gcd. To invert c mod m
// run it on (m, c): when the gcd is 1, then m * x + c * y = 1, so
// c * y % m == 1 and y is the inverse. Step 1 is the check: every c and
// every m below 60.
function extended(a, b, trace = false) {
  let [oldR, r] = [a, b];
  let [oldX, x] = [1, 0];
  let [oldY, y] = [0, 1];
  while (r) {
    const q = Math.floor(oldR / r);
    [oldR, r] = [r, oldR - q * r];
    [oldX, x] = [x, oldX - q * x];
    [oldY, y] = [y, oldY - q * y];
    if (trace && r) {
      console.log(`  q = ${q}: ${r} = ${a} * ${x} + ${b} * ${y}`);
    }
  }
  return [oldR, oldX, oldY];
}

function inverse(c, m) {
  const [g, , y] = extended(m, c);
  return g === 1 ? ((y % m) + m) % m : "None";
}

function inverseSlow(c, m) {
  for (let x = 1; x < m; x++) if ((c * x) % m === 1) return x;
  return "None";
}

console.log("extended(8, 3):");
console.log("  gcd, x, y =", `(${extended(8, 3, true).join(", ")})`);
console.log("inverse of 3 mod 8:", inverse(3, 8));
console.log("inverse of 7 mod 15:", inverse(7, 15));
console.log("inverse of 4 mod 10:", inverse(4, 10));
console.log("inverse of 10^9 + 6 mod 10^9 + 7:",
  inverse(1e9 + 6, 1e9 + 7));
let bad = 0;
for (let m = 2; m < 60; m++) {
  for (let c = 1; c < m; c++) {
    if (inverse(c, m) !== inverseSlow(c, m)) bad++;
  }
}
console.log("against step 1, every m below 60:", bad, "wrong");
```

```text
extended(8, 3):
  q = 2: 2 = 8 * 1 + 3 * -2
  q = 1: 1 = 8 * -1 + 3 * 3
  gcd, x, y = (1, -1, 3)
inverse of 3 mod 8: 3
inverse of 7 mod 15: 13
inverse of 4 mod 10: None
inverse of 10^9 + 6 mod 10^9 + 7: 1000000006
against step 1, every m below 60: 0 wrong
```

````

The trace for (8, 3) shows `1 = 8 * -1 + 3 * 3`, so the inverse of 3 mod 8 is 3, as by hand. It takes one run of Euclid's algorithm, O(log m): the inverse of 10⁹ + 6 mod 10⁹ + 7 is 10⁹ + 6 itself (since −1 × −1 = 1). The check is step 1 for every c and every m below 60, with "no inverse" matching too.

## The day's problems

- **Greatest Common Divisor** (new): `gcd(A, B)` by Euclid's algorithm. [Solve it](/practice/code/greatest-common-divisor/).
- **Delete one** (new): the gcd left after deleting one item, from prefix and suffix gcds. [Solve it](/practice/code/delete-one/).
- **Pubg** (new): the last player's health is the gcd of all. [Solve it](/practice/code/pubg/).
- **Enumerating GCD** (new): the gcd of a range, which is 1 unless the range has one number. [Solve it](/practice/code/enumerating-gcd/).
- **Largest Coprime Divisor** (new): divide A by `gcd(A, B)` until the gcd is 1. [Solve it](/practice/code/largest-coprime-divisor/).
- **Divisor game** (new): the numbers up to A divisible by B and C, from the lcm. [Solve it](/practice/code/divisor-game/).
- **All GCD Pair** (new): restoring the numbers from the table of their gcds. [Solve it](/practice/code/all-gcd-pair/).
- **GCD_CMPL**: the cost of Euclid's algorithm, O(log min(a, b)), answered in the first section; the quiz set of this lecture asks it.

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| the gcd of two numbers | Euclid: `(a, b)` → `(b, a % b)` | O(log min(a, b)) |
| the gcd of a list | fold `gcd` from 0 | O(n log) |
| the gcd of a range of 2 or more numbers | 1 | O(1) |
| the gcd after deleting one item | prefix and suffix gcd arrays | O(n log) |
| the lcm, or the numbers up to A divisible by B and C | `B / gcd * C`, then `A // lcm` | O(log) |
| the largest divisor of A coprime to B | divide A by `gcd(A, B)` until it is 1 | O(log²) |
| hidden numbers from their table of pairwise gcds | take the biggest, cross out its gcds twice | O(n²) |
| the inverse mod any m | the extended Euclidean algorithm | O(log m) |

## A recipe

1. **Write the slow way and count what it tries.** A scan down from the smaller number, a loop over a range or a deletion that rescans the list is the thing to remove.
2. **Look for the invariant.** `gcd(a, b) = gcd(a - b, b) = gcd(b, a % b)`, and the gcd of a list does not depend on the order.
3. **Turn many subtractions into one division**, and a rescan of the other items into a prefix and a suffix.
4. **Use 0 as the start** of a gcd fold, and for an empty part: `gcd(0, x) = x`.
5. **Divide before multiplying** in the lcm.
6. **Check against the slow way** on many small inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The start of a fold | `g = 0`: `gcd(0, x) = x` | `g = 1`: it makes every gcd 1 |
| An empty prefix or suffix | use 0, since `gcd(0, x) = x` | a special case for the first and last item |
| The lcm | `a // gcd(a, b) * b` | `a * b // gcd`: the product can overflow first |
| A range with A < B | the answer is 1 | looping over a range of 10⁹ numbers |
| Largest coprime divisor | divide by the gcd **again and again** | dividing once: a prime can need several rounds |
| Restoring from the table | cross out `gcd(new, earlier)` **twice** | once: the table has `(i, j)` and `(j, i)` |
| An inverse mod a composite | the extended Euclidean algorithm | `b^(m - 2)`: it is only right for a prime |
| An inverse when `gcd(c, m) != 1` | report that there is none | returning `y` as if it were an inverse |
| A negative `y` from Euclid | `y % m` in Python, `((y % m) + m) % m` in JavaScript | using `y` as it is |
| Products near 10¹⁸ | `BigInt` in JavaScript | plain numbers: they lose exactness above 2⁵³ |

## Cheat sheet

| When you see | Think |
|---|---|
| "gcd of two numbers" | Euclid |
| "the last remaining value after subtracting" | gcd of the list |
| "the largest number that divides all of A..B" | 1, unless A = B |
| "delete one to maximise the gcd" | prefix and suffix gcd |
| "divisible by both B and C" | the lcm `B / gcd * C` |
| "largest divisor of A coprime to B" | divide A by `gcd(A, B)` until it is 1 |
| "the table of all pairwise gcds" | the biggest value is a number |
| "the inverse mod m, m not prime" | extended Euclid |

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

## Real-world examples

- **Tiles and gears.** The largest square tile for an 18 m × 12 m hall is gcd(18, 12) = 6 m. Two meshed gears with 12 and 18 teeth return to the same pair of teeth after lcm(12, 18) = 36 teeth have passed: 3 turns of the first and 2 of the second.
- **Cutting an image.** A 1920 × 1080 image is cut into the largest square tiles with nothing left over by the side gcd(1920, 1080) = 120, which gives 16 × 9 tiles.
- **Hash tables.** Stepping through a table of size m in jumps of s visits every slot exactly when gcd(s, m) = 1; with a table of size 12 and a jump of 4 only 3 slots are ever reached.
- **Fractions.** A fraction is reduced by dividing the top and the bottom by their gcd: 84 / 36 becomes 7 / 3, because gcd(84, 36) = 12.
- **Public-key cryptography.** RSA key generation needs a number coprime to φ(n), and its private exponent is the modular inverse of the public one, which Wikipedia describes as found with the extended Euclidean algorithm.

## Practice

### 1. Euclid by hand

Find gcd(252, 105) with Euclid's algorithm, and lcm(252, 105).

<details>
<summary>Answer</summary>

252 = 2 × 105 + 42, 105 = 2 × 42 + 21, 42 = 2 × 21 + 0: **21**, in 3 divisions. lcm = 252 / 21 × 105 = 12 × 105 = **1260**. Check: 21 × 1260 = 26,460 = 252 × 105.

</details>

### 2. Pubg

The healths are [12, 20, 28]. What is the smallest health the last player can have?

<details>
<summary>Answer</summary>

The gcd of the list: gcd(12, 20) = 4 and gcd(4, 28) = 4, so **4**. Every health is a multiple of 4 and stays one.

</details>

### 3. A range

What is the largest number that divides every number from 100 to 200? And from 7 to 7?

<details>
<summary>Answer</summary>

The range 100 to 200 contains the neighbours 100 and 101, which share nothing, so **1**. The range 7 to 7 has one number, so **7**.

</details>

### 4. Delete one

Write the prefix and suffix rows of [10, 20, 35, 40], and say which deletion is best.

<details>
<summary>Answer</summary>

Prefix: [0, 10, 10, 5, 5]. Suffix: [5, 5, 5, 40, 0]. Deleting a[2] = 35 leaves gcd(prefix[2], suffix[3]) = gcd(10, 40) = **10**; deleting 10, 20 or 40 leaves 5. So the best is 10, by deleting 35.

</details>

### 5. Largest coprime divisor

A = 360 and B = 14. What is X, and how many rounds does the loop take?

<details>
<summary>Answer</summary>

gcd(360, 14) = 2, so A becomes 180; gcd(180, 14) = 2, so A becomes 90; gcd(90, 14) = 2, so A becomes 45; gcd(45, 14) = 1. X = **45**, after 3 rounds that divided. (360 = 2³ × 3² × 5, and 14 = 2 × 7 shares the 2.)

</details>

### 6. Divisor game

How many numbers from 1 to 1000 are divisible by both 6 and 10?

<details>
<summary>Answer</summary>

gcd(6, 10) = 2, so lcm = 6 / 2 × 10 = 30, and 1000 // 30 = **33**.

</details>

### 7. Restoring numbers

The table of the gcds of three hidden numbers is [2, 2, 2, 2, 2, 2, 2, 4, 6]. What are the numbers?

<details>
<summary>Answer</summary>

Take 6; cross out 6 once. Take 4 (the biggest left); cross out 4 once and gcd(4, 6) = 2 twice. Take 2 (the biggest left; five 2s remain): it crosses out itself once, gcd(2, 6) = 2 twice and gcd(2, 4) = 2 twice, and the table is empty. The numbers are **[2, 4, 6]**.

</details>

### 8. An inverse

What is the inverse of 7 mod 18?

<details>
<summary>Answer</summary>

gcd(7, 18) = 1, so it exists. 7 × 13 = 91 = 5 × 18 + 1, so the inverse is **13**. (With Euclid: 18 = 2 × 7 + 4, 7 = 1 × 4 + 3, 4 = 1 × 3 + 1, and back: 1 = 4 − 3 = 4 − (7 − 4) = 2 × 4 − 7 = 2 × (18 − 2 × 7) − 7 = 2 × 18 − 5 × 7, so y = −5, which is 13 mod 18.)

</details>

## Project: a number toolkit

1. Write `gcd`, `lcm` and `extended` yourself, and test them against the slow search for every pair below 200.
2. Write `gcd_of_list(a)` with an early exit when the fold reaches 1, and say why the early exit is safe.
3. Count the numbers up to A divisible by B **or** C: `A // B + A // C - A // lcm(B, C)`, and check it against a loop.
4. Count the pairs `(i, j)` with `1 <= i, j <= 100` and `gcd(i, j) = 1`, and compare it with the fraction 6 / π² ≈ 0.61 of all the pairs.
5. For which pairs (a, b) does Euclid's algorithm take the most divisions below 1,000? Write them down and compare with the Fibonacci numbers.
6. Solve `a * x + b * y = c` in whole numbers: when is there a solution, and how does the extended algorithm give one?
7. A challenge: delete one item **range** `[l, r]` from a list and report the gcd of the rest, for q queries, with the prefix and suffix rows.
8. A challenge: the gcd of all the numbers of a list **after** each one of q updates that change one item, with a structure that answers a range gcd in O(log n).

## Interview questions

> [!interview] "Compute `gcd(a, b)`, and say how fast it is."
> Replace `(a, b)` by `(b, a % b)` until the second number is 0. The pairs have the same common divisors, because `a % b = a - q * b`. Every two divisions the larger number at least halves, so it is O(log min(a, b)), and the worst case is consecutive Fibonacci numbers. Python has `math.gcd`, and `gcd(0, x) = x`.

> [!interview] "Delete one element so that the gcd of the rest is as large as possible."
> The gcd of the rest is `gcd(prefix[i], suffix[i + 1])`. Build the two arrays in one pass each, with 0 for an empty part. O(n log) time and O(n) memory, against O(n²) gcds for trying every deletion.

> [!interview] "What is the gcd of all the numbers from A to B?"
> If A = B it is A. Otherwise the range holds two neighbours, which are coprime (a common divisor divides their difference, 1), so the answer is 1. O(1).

> [!interview] "How many numbers up to N are divisible by both a and b?"
> `N // lcm(a, b)`, with `lcm = a // gcd(a, b) * b`, dividing first to avoid overflow. For the count divisible by a **or** b, subtract the count divisible by both: `N // a + N // b - N // lcm`.

> [!interview] "Given the table of all pairwise gcds of an unknown list, restore the list."
> The biggest value is a hidden number. Take it, cross out its own entry once and `gcd(new, earlier)` twice for each number taken before, and repeat with the biggest value left. Use a counter for the table, and keep the numbers sorted for the output. O(n²) gcds.

> [!interview] "Find the inverse of a number modulo a composite m."
> It exists exactly when `gcd(c, m) = 1`. Run the extended Euclidean algorithm on `(m, c)` and take y mod m. Fermat's `c^(m - 2)` is only for a prime modulus. O(log m).

## Quiz

1. What is gcd(84, 36)?
   - A) 6
   - B) 12
   - C) 18
   - D) 36
2. How many divisions does Euclid's algorithm make for gcd(100, 75)?
   - A) 1
   - B) 2
   - C) 3
   - D) 25
3. Delete one item of [18, 30, 45]. What is the best gcd of the two left?
   - A) 3
   - B) 6
   - C) 9
   - D) 15
4. What is the largest divisor of 50 that is coprime to 15?
   - A) 1
   - B) 2
   - C) 10
   - D) 25
5. How many numbers from 1 to 100 are divisible by both 4 and 6?
   - A) 4
   - B) 8
   - C) 16
   - D) 25
6. Why does the restoring method for All GCD Pair start with the biggest value of the table?
   - A) it is the sum of the hidden numbers
   - B) a gcd is never bigger than the numbers it comes from, and every hidden number is in the table as `gcd(x, x)`, so the biggest value is a hidden number
   - C) it is the gcd of all the hidden numbers
   - D) it is always the first hidden number

<details>
<summary>Show Answer Key</summary>

1. **B**: 84 = 2 × 36 + 12 and 36 = 3 × 12 + 0, so 12.
2. **B**: 100 = 1 × 75 + 25 and 75 = 3 × 25 + 0: two divisions.
3. **D**: delete 18 and gcd(30, 45) = 15. Deleting 30 leaves gcd(18, 45) = 9, and deleting 45 leaves gcd(18, 30) = 6.
4. **B**: 50 = 2 × 5², and 15 = 3 × 5 shares the 5, so the 5s go: X = 2. (Dividing: gcd(50, 15) = 5 gives 10; gcd(10, 15) = 5 gives 2; gcd(2, 15) = 1.)
5. **B**: lcm(4, 6) = 12 and 100 // 12 = 8. (A is 4 if you use 4 × 6 = 24, which is not the lcm.)
6. **B**: every hidden number x is in the table as gcd(x, x), and no value is bigger than the numbers it comes from.

</details>

For more practice, take the full quiz set [GCD and LCM: Euclid, lists and coprime parts](/practice/quiz/gcd-and-lcm-euclid-lists-and-coprime-parts/) (16 questions).

## Glossary

- **GCD (greatest common divisor):** the largest number that divides every number of a group.
- **LCM (least common multiple):** the smallest positive number that every number of a group divides; for two numbers, `a / gcd * b`.
- **Coprime:** two numbers whose only common divisor is 1, that is, whose gcd is 1.
- **Euclid's algorithm:** replacing `(a, b)` by `(b, a % b)` until the second number is 0.
- **Bézout coefficients:** integers x and y with `a * x + b * y = gcd(a, b)`, found by the extended Euclidean algorithm.
- **Fold:** combining a list into one value by applying an operation from the left, `op(op(a, b), c)`.
- **Prefix and suffix gcd:** the gcd of the items before a place, and of the items from a place on.

## Practice problems for this lecture

The problem map sets 8 problems for this lecture's day: 7 coding problems, all new, and a quiz question on the cost of Euclid's algorithm.

| Problem | Level | |
|---|---|---|
| Greatest Common Divisor: `gcd(A, B)` | Intermediate | [Solve it now](/practice/code/greatest-common-divisor/) |
| Delete one: the best gcd after one deletion | Beginner | [Solve it now](/practice/code/delete-one/) |
| Pubg: the last player's health | Intermediate | [Solve it now](/practice/code/pubg/) |
| Enumerating GCD: the gcd of a range | Beginner | [Solve it now](/practice/code/enumerating-gcd/) |
| Largest Coprime Divisor | Beginner | [Solve it now](/practice/code/largest-coprime-divisor/) |
| Divisor game: numbers divisible by B and C | Beginner | [Solve it now](/practice/code/divisor-game/) |
| All GCD Pair: restore the numbers from the table | Intermediate | [Solve it now](/practice/code/all-gcd-pair/) |
| GCD_CMPL: the cost of Euclid's algorithm | Beginner | [Take the quiz](/practice/quiz/gcd-and-lcm-euclid-lists-and-coprime-parts/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [GCD and LCM: Euclid, lists and coprime parts](/practice/quiz/gcd-and-lcm-euclid-lists-and-coprime-parts/) (16 questions).

## Go deeper on the site

- [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md): Euclid's algorithm in brief, the lcm and Least Common Multiple
- [Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md): the inverse for a prime modulus, which this lecture completes
- [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md): the prefix idea, here with gcd
- [Basics of Maths 2](../../02-problem-solving-foundations-1/13-basics-of-maths-2/README.md): remainders and fast power
- The [problem map](/practice/problem-map/#lecture-35): this lecture's place in the program

## Further reading & sources

- [Euclidean algorithm](https://en.wikipedia.org/wiki/Euclidean_algorithm) (Wikipedia) - an efficient method for computing the greatest common divisor of two integers; states `gcd(x, 0) = x`; by Lamé's theorem (1844) it never needs more steps than five times the number of decimal digits of the smaller number, and the smallest inputs that need N steps are Fibonacci numbers.
- [Extended Euclidean algorithm](https://en.wikipedia.org/wiki/Extended_Euclidean_algorithm) (Wikipedia) - computes, besides the gcd, the coefficients of Bézout's identity `ax + by = gcd(a, b)`; a and n are coprime exactly when `at ≡ 1 (mod n)` has a solution t, and the remainder of t mod n is the inverse of a.
- [Least common multiple](https://en.wikipedia.org/wiki/Least_common_multiple) (Wikipedia) - the smallest positive integer divisible by both a and b, computed from the gcd as `lcm(a, b) = |ab| / gcd(a, b)`.
- [Coprime integers](https://en.wikipedia.org/wiki/Coprime_integers) (Wikipedia) - two integers are coprime when the only positive integer that divides both is 1.

## Next
