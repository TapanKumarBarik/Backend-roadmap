# Maths: Combinatorics

<!-- hero: maths -->
**Track 04: Advanced DSA 1 · Lecture 37 of 182 · Day 38** · Prerequisites: [Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md) (lecture 34): the inverse `b^(p - 2)` of a number mod a prime, by fast power; [Subsets](../../03-problem-solving-foundations-2/09-subsets/README.md) (lecture 25): a set of n items has 2ⁿ subsets, each item in or out; [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md) (lecture 15): factorials and why answers are asked mod 10⁹ + 7

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/07-maths-combinatorics.pdf) (7 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **`C(n, r)` is the number of ways to choose r of n items.** Pascal's rule `C(n, r) = C(n-1, r) + C(n-1, r-1)` says the last item is left out or taken. It uses only additions, so it works **mod any m**: one row updated in place from the right gives `C(n, r)` in about `n * r` additions and `r + 1` numbers of memory (375,250 additions for `C(1000, 500)`).
> 2. **Remainders cannot be divided:** `10! % 1000` divided by `(3! % 1000) * (7! % 1000) % 1000` is 3, but `C(10, 3) % 1000` is 120. A formula with `n! / (r! (n-r)!)` needs the exact numbers, or the modular inverse.
> 3. **Mod a prime p above n,** `C(n, r) = n! * inv(r!) * inv((n-r)!)`, with the inverse `x^(p - 2)`. Build `fact` and `inv_fact` once (`inv_fact[k-1] = inv_fact[k] * k`) and each question costs two multiplications: 2.2 million multiplications for 100,000 questions with n = 10⁶, where rebuilding takes 10¹¹.
> 4. **The rank of a word with different letters** is `1 + the sum over positions i of (the letters after i that are smaller than word[i]) * (n - 1 - i)!`. "view" is the 15th of its 24 permutations.
> 5. **With repeated letters,** the arrangements of what is left are `left! / (the product of the count!)`. Keep that number T and update it with `T * count[c] / left` at each position, mod a prime with the inverse: one pass, and the rank of a 1,000-letter word is a few thousand operations.

## Roadmap

[Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md) ended on a promise: with a prime modulus, division is possible, and that opens the counting formulas that every "answer mod 10⁹ + 7" problem uses. This lecture is about **counting selections and orderings**: the number of ways to choose r items out of n (and how to get it when the modulus is not a prime and no division is allowed), the same number when the modulus is a prime (with division), and the position of a word in the dictionary order of its permutations, first with all letters different and then with repeats.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The day has four problems in the problem map, and none of them is on the site yet: Compute nCr % m, Compute nCr % p, Sorted Permutation Rank and Sorted Permutation Rank with Repeats. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- say what `C(n, r)` counts, and build it from Pascal's rule with one row kept in place
- say why a remainder cannot be divided, and compute `C(n, r)` mod any m with only additions
- compute `C(n, r)` mod a prime p above n with factorials and inverses, and answer many questions with two tables
- find the rank of a permutation by counting the smaller letters after each position
- count the different arrangements of a word with repeated letters, and use them to find the rank of such a word mod a prime

> [!key] `C(n, r)` counts the ways to choose r of n items, and `C(n, r) = C(n-1, r) + C(n-1, r-1)`: additions only, so any modulus works, with one row of r + 1 cells updated from the right in O(n r). With a prime modulus p above n, `C(n, r) = n! inv(r!) inv((n-r)!)`, and two tables make each question O(1). The rank of a permutation is `1 +` the sum of (smaller letters after the position) × (letters left after it)!, and with repeated letters the factorial is replaced by the arrangements of a multiset, `left! / product(count!)`, kept as one number T that is updated with a multiplication and a division by `left` (an inverse mod a prime).

## A puzzle: the robot in the grid

A robot stands in the top-left corner of a grid with 3 rows and 4 columns. It may only step **right** or **down**, and must reach the bottom-right corner. How many different routes are there?

Every route has 3 steps right and 2 steps down, 5 steps in all, and a route is decided by **which 2 of the 5 steps are the downs**: DDRRR, DRDRR, DRRDR, ... The number of ways to choose 2 places out of 5 is **10**. That number is written `C(5, 2)` (read "5 choose 2"), and it is the entry 10 in row 5 of Pascal's triangle: 1, 5, **10**, 10, 5, 1. The rest of the lecture is about getting such numbers when they are huge, for a grid of a million steps, and about the neighbouring question of putting words in order.

## Choosing r of n, mod any m

[Compute nCr % m](/practice/code/compute-ncr-m/) asks for `C(n, r)` modulo m, for n up to 1,000, and for **any** m, prime or not.

### By hand

What is `C(5, 2)` mod 7? And `C(6, 3)`?

<details>
<summary>Answer</summary>

`C(5, 2) = 5! / (2! 3!) = 120 / 12 = 10`, and 10 mod 7 = **3**. `C(6, 3) = 720 / (6 × 6) = **20**`.

</details>

### Step 1: n! over r! times (n − r)!

Choosing r of n items: put the n items in a row in any order (n! ways), take the first r as the chosen ones and the rest as the others, and then forget the order inside the chosen group (r! orders) and inside the others ((n − r)! orders). So `C(n, r) = n! / (r! (n - r)!)`. Python's integers can hold n! exactly, so compute it, divide, and take the remainder at the end.

````carousel

```python
# Step 1, the slow way: nCr, the number of ways to choose r items out of
# n, is n! / (r! * (n - r)!). Python's integers have no size limit, so
# compute n! exactly, divide exactly, and only then take the remainder.
# We print how many digits n! has. The last lines show why dividing the
# remainders instead does not work.
def factorial(n):
    result = 1
    for k in range(2, n + 1):
        result *= k
    return result


def ncr_exact(n, r, m):
    return factorial(n) // (factorial(r) * factorial(n - r)) % m


for n, r, m in [(5, 2, 7), (10, 3, 1000), (52, 5, 10**9 + 7),
                (1000, 500, 10**9 + 7)]:
    print(f"C({n}, {r}) mod {m} = {ncr_exact(n, r, m)}")
print("1000! has", len(str(factorial(1000))), "digits")
top = factorial(10) % 1000
bottom = factorial(3) % 1000 * (factorial(7) % 1000) % 1000
print("remainders divided:", top // bottom, "but C(10, 3) mod 1000 is 120")
```

```text
C(5, 2) mod 7 = 3
C(10, 3) mod 1000 = 120
C(52, 5) mod 1000000007 = 2598960
C(1000, 500) mod 1000000007 = 159835829
1000! has 2568 digits
remainders divided: 3 but C(10, 3) mod 1000 is 120
```

<!-- slide -->

```javascript
// Step 1, the slow way: nCr, the number of ways to choose r items out of
// n, is n! / (r! * (n - r)!). Python's integers have no size limit, so
// compute n! exactly, divide exactly, and only then take the remainder.
// We print how many digits n! has. The last lines show why dividing the
// remainders instead does not work. (JavaScript needs BigInt for this.)
function factorial(n) {
  let result = 1n;
  for (let k = 2n; k <= BigInt(n); k++) result *= k;
  return result;
}

function ncrExact(n, r, m) {
  const whole = factorial(n) / (factorial(r) * factorial(n - r));
  return whole % BigInt(m);
}

const cases = [[5, 2, 7], [10, 3, 1000], [52, 5, 1e9 + 7],
  [1000, 500, 1e9 + 7]];
for (const [n, r, m] of cases) {
  console.log(`C(${n}, ${r}) mod ${m} = ${ncrExact(n, r, m)}`);
}
console.log("1000! has", String(factorial(1000)).length, "digits");
const top = factorial(10) % 1000n;
const bottom = (factorial(3) % 1000n) * (factorial(7) % 1000n) % 1000n;
console.log("remainders divided:", String(top / bottom),
  "but C(10, 3) mod 1000 is 120");
```

```text
C(5, 2) mod 7 = 3
C(10, 3) mod 1000 = 120
C(52, 5) mod 1000000007 = 2598960
C(1000, 500) mod 1000000007 = 159835829
1000! has 2568 digits
remainders divided: 3 but C(10, 3) mod 1000 is 120
```

````

It is right, and the cost is the size of the numbers: 1000! has 2,568 digits, and 10⁵! has 456,574. The last two lines show why the remainders cannot be used for the division: `10! % 1000` over `(3! % 1000) * (7! % 1000) % 1000` gives 3, and the true answer is 120. **A remainder cannot be divided**; that was the lesson of [lecture 34](../04-maths-modular-arithmetic/README.md).

### Step 2: Pascal's triangle

Look at the last item. A choice of r items either **leaves it out** (the r are chosen from the other n − 1: `C(n-1, r)` ways) or **takes it** (the other r − 1 come from the n − 1: `C(n-1, r-1)` ways). So `C(n, r) = C(n-1, r) + C(n-1, r-1)`, with `C(n, 0) = 1`. Wikipedia calls this Pascal's rule, and it says each number of Pascal's triangle is the sum of the two above it. There are **only additions**, so the remainder can be taken at every step, for any modulus. Fill the table row by row, up to column r.

````carousel

```python
# Step 2: Pascal's triangle. Choosing r items out of n: the last item is
# either not chosen (r out of the other n - 1) or chosen (r - 1 out of the
# other n - 1), so C(n, r) = C(n-1, r) + C(n-1, r-1), with C(n, 0) = 1.
# Only additions, so the remainder can be taken at every step, for any m.
# Fill the table row by row, up to column r. We count the cells filled.
def pascal_table(n, r, m):
    table = [[0] * (r + 1) for _ in range(n + 1)]
    cells = 0
    for i in range(n + 1):
        table[i][0] = 1 % m
        for j in range(1, min(i, r) + 1):
            table[i][j] = (table[i - 1][j - 1] + table[i - 1][j]) % m
            cells += 1
    return table, cells


def factorial(n):
    result = 1
    for k in range(2, n + 1):
        result *= k
    return result


def ncr_exact(n, r, m):
    return factorial(n) // (factorial(r) * factorial(n - r)) % m


table, cells = pascal_table(6, 6, 10**9)
for i in range(7):
    print(" ".join(str(x) for x in table[i][:i + 1]))
for n, r, m in [(5, 2, 7), (10, 3, 1000), (52, 5, 10**9 + 7)]:
    print(f"C({n}, {r}) mod {m} = {pascal_table(n, r, m)[0][n][r]}")
cells = pascal_table(1000, 500, 10**9 + 7)[1]
print(f"n = 1000, r = 500: {cells} cells, a table of {1001 * 501}")
bad = 0
for m in (2, 7, 10, 1000):
    for n in range(31):
        row = pascal_table(n, n, m)[0][n]
        bad += sum(row[r] != ncr_exact(n, r, m) for r in range(n + 1))
print("n up to 30, m in 2, 7, 10, 1000 against step 1:", bad, "wrong")
```

```text
1
1 1
1 2 1
1 3 3 1
1 4 6 4 1
1 5 10 10 5 1
1 6 15 20 15 6 1
C(5, 2) mod 7 = 3
C(10, 3) mod 1000 = 120
C(52, 5) mod 1000000007 = 2598960
n = 1000, r = 500: 375250 cells, a table of 501501
n up to 30, m in 2, 7, 10, 1000 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: Pascal's triangle. Choosing r items out of n: the last item is
// either not chosen (r out of the other n - 1) or chosen (r - 1 out of the
// other n - 1), so C(n, r) = C(n-1, r) + C(n-1, r-1), with C(n, 0) = 1.
// Only additions, so the remainder can be taken at every step, for any m.
// Fill the table row by row, up to column r. We count the cells filled.
function pascalTable(n, r, m) {
  const table = [];
  for (let i = 0; i <= n; i++) table.push(new Array(r + 1).fill(0));
  let cells = 0;
  for (let i = 0; i <= n; i++) {
    table[i][0] = 1 % m;
    for (let j = 1; j <= Math.min(i, r); j++) {
      table[i][j] = (table[i - 1][j - 1] + table[i - 1][j]) % m;
      cells += 1;
    }
  }
  return [table, cells];
}

function factorial(n) {
  let result = 1n;
  for (let k = 2n; k <= BigInt(n); k++) result *= k;
  return result;
}

function ncrExact(n, r, m) {
  const whole = factorial(n) / (factorial(r) * factorial(n - r));
  return Number(whole % BigInt(m));
}

const [table] = pascalTable(6, 6, 1e9);
for (let i = 0; i < 7; i++) console.log(table[i].slice(0, i + 1).join(" "));
for (const [n, r, m] of [[5, 2, 7], [10, 3, 1000], [52, 5, 1e9 + 7]]) {
  console.log(`C(${n}, ${r}) mod ${m} = ${pascalTable(n, r, m)[0][n][r]}`);
}
const cells = pascalTable(1000, 500, 1e9 + 7)[1];
console.log(`n = 1000, r = 500: ${cells} cells, a table of ${1001 * 501}`);
let bad = 0;
for (const m of [2, 7, 10, 1000]) {
  for (let n = 0; n <= 30; n++) {
    const row = pascalTable(n, n, m)[0][n];
    for (let r = 0; r <= n; r++) if (row[r] !== ncrExact(n, r, m)) bad++;
  }
}
console.log("n up to 30, m in 2, 7, 10, 1000 against step 1:", bad,
  "wrong");
```

```text
1
1 1
1 2 1
1 3 3 1
1 4 6 4 1
1 5 10 10 5 1
1 6 15 20 15 6 1
C(5, 2) mod 7 = 3
C(10, 3) mod 1000 = 120
C(52, 5) mod 1000000007 = 2598960
n = 1000, r = 500: 375250 cells, a table of 501501
n up to 30, m in 2, 7, 10, 1000 against step 1: 0 wrong
```

````

The first lines print the triangle: 1, 1 1, 1 2 1, ... Row 5 is 1 5 10 10 5 1. The cost is 375,250 additions for `C(1000, 500)`, in a table of 501,501 numbers. The last line checks step 1 for every n up to 30 and the moduli 2, 7, 10 and 1000.

### Step 3: keep one row

Row i only needs row i − 1. Keep a single row of r + 1 cells. Adding the item i, **going from the right to the left**, `row[j] += row[j-1]` turns row i − 1 into row i in place: the cell to the left has not been changed yet when it is read. Going left to right would read a cell that is already new.

<!-- play: pascal-row -->
````carousel

```python
# Step 3, the finished version: row i of the table only needs row i - 1,
# so keep one row. Going from the right end to the left, row[j] += row[j-1]
# turns row i - 1 into row i in place: the cell to the left has not been
# changed yet when it is read. Same cells, but r + 1 numbers of memory
# instead of (n + 1) * (r + 1). Step 2 is kept as the check.
def ncr_row(n, r, m, show=False):
    row = [1 % m] + [0] * r
    for i in range(1, n + 1):
        for j in range(min(i, r), 0, -1):
            row[j] = (row[j] + row[j - 1]) % m
        if show:
            print(f"  after item {i}: {row}")
    return row[r]


def pascal_table(n, r, m):
    table = [[0] * (r + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        table[i][0] = 1 % m
        for j in range(1, min(i, r) + 1):
            table[i][j] = (table[i - 1][j - 1] + table[i - 1][j]) % m
    return table[n][r]


print("n = 6, r = 3:")
print("  C(6, 3) =", ncr_row(6, 3, 10**9, show=True))
for n, r, m in [(5, 2, 7), (10, 3, 1000), (52, 5, 10**9 + 7),
                (1000, 500, 10**9 + 7), (2000, 7, 10**9 + 7)]:
    print(f"C({n}, {r}) mod {m} = {ncr_row(n, r, m)}")
print("memory for n = 1000, r = 500:", 501, "numbers, not", 1001 * 501)
bad = 0
for m in (2, 7, 10, 1000, 10**9 + 7):
    for n in range(41):
        for r in range(n + 1):
            bad += ncr_row(n, r, m) != pascal_table(n, r, m)
print("n up to 40, five moduli against step 2:", bad, "wrong")
```

```text
n = 6, r = 3:
  after item 1: [1, 1, 0, 0]
  after item 2: [1, 2, 1, 0]
  after item 3: [1, 3, 3, 1]
  after item 4: [1, 4, 6, 4]
  after item 5: [1, 5, 10, 10]
  after item 6: [1, 6, 15, 20]
  C(6, 3) = 20
C(5, 2) mod 7 = 3
C(10, 3) mod 1000 = 120
C(52, 5) mod 1000000007 = 2598960
C(1000, 500) mod 1000000007 = 159835829
C(2000, 7) mod 1000000007 = 594014662
memory for n = 1000, r = 500: 501 numbers, not 501501
n up to 40, five moduli against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: row i of the table only needs row i - 1,
// so keep one row. Going from the right end to the left, row[j] += row[j-1]
// turns row i - 1 into row i in place: the cell to the left has not been
// changed yet when it is read. Same cells, but r + 1 numbers of memory
// instead of (n + 1) * (r + 1). Step 2 is kept as the check.
function ncrRow(n, r, m, trace = false) {
  const row = new Array(r + 1).fill(0);
  row[0] = 1 % m;
  for (let i = 1; i <= n; i++) {
    for (let j = Math.min(i, r); j >= 1; j--) {
      row[j] = (row[j] + row[j - 1]) % m;
    }
    if (trace) console.log(`  after item ${i}: [${row.join(", ")}]`);
  }
  return row[r];
}

function pascalTable(n, r, m) {
  const table = [];
  for (let i = 0; i <= n; i++) table.push(new Array(r + 1).fill(0));
  for (let i = 0; i <= n; i++) {
    table[i][0] = 1 % m;
    for (let j = 1; j <= Math.min(i, r); j++) {
      table[i][j] = (table[i - 1][j - 1] + table[i - 1][j]) % m;
    }
  }
  return table[n][r];
}

console.log("n = 6, r = 3:");
console.log("  C(6, 3) =", ncrRow(6, 3, 1e9, true));
const cases = [[5, 2, 7], [10, 3, 1000], [52, 5, 1e9 + 7],
  [1000, 500, 1e9 + 7], [2000, 7, 1e9 + 7]];
for (const [n, r, m] of cases) {
  console.log(`C(${n}, ${r}) mod ${m} = ${ncrRow(n, r, m)}`);
}
console.log("memory for n = 1000, r = 500:", 501, "numbers, not",
  1001 * 501);
let bad = 0;
for (const m of [2, 7, 10, 1000, 1e9 + 7]) {
  for (let n = 0; n <= 40; n++) {
    for (let r = 0; r <= n; r++) {
      if (ncrRow(n, r, m) !== pascalTable(n, r, m)) bad++;
    }
  }
}
console.log("n up to 40, five moduli against step 2:", bad, "wrong");
```

```text
n = 6, r = 3:
  after item 1: [1, 1, 0, 0]
  after item 2: [1, 2, 1, 0]
  after item 3: [1, 3, 3, 1]
  after item 4: [1, 4, 6, 4]
  after item 5: [1, 5, 10, 10]
  after item 6: [1, 6, 15, 20]
  C(6, 3) = 20
C(5, 2) mod 7 = 3
C(10, 3) mod 1000 = 120
C(52, 5) mod 1000000007 = 2598960
C(1000, 500) mod 1000000007 = 159835829
C(2000, 7) mod 1000000007 = 594014662
memory for n = 1000, r = 500: 501 numbers, not 501501
n up to 40, five moduli against step 2: 0 wrong
```

````

The trace for n = 6, r = 3 shows the row after each item: 1 0 0 0, then 1 1 0 0, 1 2 1 0, 1 3 3 1, 1 4 6 4, 1 5 10 10 and 1 6 15 20: the last cell is `C(6, 3) = 20`. The additions are the same as in step 2, but the memory is 501 numbers and not 501,501. The check is step 2 for n up to 40 and five moduli. A free saving: `C(n, r) = C(n, n - r)` (choosing the r to take is choosing the n − r to leave), so use `min(r, n - r)` as r.

## A prime modulus: factorials and inverses

[Compute nCr % p](/practice/code/compute-ncr-p/) asks for `C(n, r)` modulo a **prime** p, with n up to 10⁶ and p larger than n.

### By hand

What is `C(8, 3)` mod 11? Use the factorial formula, with the inverses mod 11.

<details>
<summary>Answer</summary>

`8! mod 11 = 5`. The inverse of `3! = 6` mod 11 is 2 (6 × 2 = 12 = 1 + 11), and `5! = 120 = 10` mod 11 has the inverse 10 (100 = 1 + 99). So `5 × 2 × 10 = 100 = 1` mod 11: **1**. Check: `C(8, 3) = 56 = 5 × 11 + 1`.

</details>

### Step 1: the row again

The row method of the last section is right for any modulus. What does it cost for n = 10⁶? It fills `min(i, r)` cells for each i, which is `r (r + 1) / 2 + r (n - r)` cells in all.

````carousel

```python
# Step 1, the slow way: nCr mod a prime p, for n up to 10^6. We already
# have the row method, which is right for any modulus. What does it cost
# for big n? It fills min(i, r) cells for every i from 1 to n, which is
# r * (r + 1) / 2 + r * (n - r) cells in all. We run it for small n and
# count the cells, and for big n we only count them.
def ncr_row_cells(n, r, m):
    row = [1 % m] + [0] * r
    cells = 0
    for i in range(1, n + 1):
        for j in range(min(i, r), 0, -1):
            row[j] = (row[j] + row[j - 1]) % m
            cells += 1
    return row[r], cells


def cells_for(n, r):
    return r * (r + 1) // 2 + r * (n - r)


P = 10**9 + 7
for n, r in [(10, 3), (100, 50), (2000, 1000)]:
    value, cells = ncr_row_cells(n, r, P)
    print(f"C({n}, {r}) mod P = {value}: {cells} cells")
    assert cells == cells_for(n, r)
print("n = 10^6, r = 5 * 10^5:", cells_for(10**6, 5 * 10**5), "cells")
seconds = cells_for(10**6, 5 * 10**5) // 10**8
print("at 10^8 cells a second that is", seconds, "seconds")
```

```text
C(10, 3) mod P = 120: 27 cells
C(100, 50) mod P = 538992043: 3775 cells
C(2000, 1000) mod P = 72475738: 1500500 cells
n = 10^6, r = 5 * 10^5: 375000250000 cells
at 10^8 cells a second that is 3750 seconds
```

<!-- slide -->

```javascript
// Step 1, the slow way: nCr mod a prime p, for n up to 10^6. We already
// have the row method, which is right for any modulus. What does it cost
// for big n? It fills min(i, r) cells for every i from 1 to n, which is
// r * (r + 1) / 2 + r * (n - r) cells in all. We run it for small n and
// count the cells, and for big n we only count them.
function ncrRowCells(n, r, m) {
  const row = new Array(r + 1).fill(0);
  row[0] = 1 % m;
  let cells = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = Math.min(i, r); j >= 1; j--) {
      row[j] = (row[j] + row[j - 1]) % m;
      cells += 1;
    }
  }
  return [row[r], cells];
}

const cellsFor = (n, r) => (r * (r + 1)) / 2 + r * (n - r);

const P = 1e9 + 7;
for (const [n, r] of [[10, 3], [100, 50], [2000, 1000]]) {
  const [value, cells] = ncrRowCells(n, r, P);
  console.log(`C(${n}, ${r}) mod P = ${value}: ${cells} cells`);
  if (cells !== cellsFor(n, r)) throw new Error("count is wrong");
}
console.log("n = 10^6, r = 5 * 10^5:", cellsFor(1e6, 5e5), "cells");
const seconds = Math.floor(cellsFor(1e6, 5e5) / 1e8);
console.log("at 10^8 cells a second that is", seconds, "seconds");
```

```text
C(10, 3) mod P = 120: 27 cells
C(100, 50) mod P = 538992043: 3775 cells
C(2000, 1000) mod P = 72475738: 1500500 cells
n = 10^6, r = 5 * 10^5: 375000250000 cells
at 10^8 cells a second that is 3750 seconds
```

````

For `C(10⁶, 5 × 10⁵)` that is 375,000,250,000 additions, about an hour at a hundred million a second.

### Step 2: divide with the inverse

With a prime modulus, division is possible: the inverse of x mod p is `x^(p-2) % p` ([lecture 34](../04-maths-modular-arithmetic/README.md)). So `C(n, r) = n! × inv(r!) × inv((n − r)!)` with every factor taken mod p. Build `n! mod p` in n multiplications, and each of the two inverses is a fast power of about 30 squarings.

````carousel

```python
# Step 2: with a prime modulus p, division is possible (lecture 34): the
# inverse of x is x^(p - 2) % p. So nCr = n! * inv(r!) * inv((n-r)!)
# with every factor reduced mod p. Build n! mod p in n multiplications,
# and each inverse is one fast power of about 30 squarings. Step 1 (the
# row method) is kept as the check. It needs n < p: see the last lines.
def ncr_mod_prime(n, r, p):
    fact = [1] * (n + 1)
    for k in range(1, n + 1):
        fact[k] = fact[k - 1] * k % p
    inverse = lambda x: pow(x, p - 2, p)
    return fact[n] * inverse(fact[r]) % p * inverse(fact[n - r]) % p


def ncr_row(n, r, m):
    row = [1 % m] + [0] * r
    for i in range(1, n + 1):
        for j in range(min(i, r), 0, -1):
            row[j] = (row[j] + row[j - 1]) % m
    return row[r]


P = 10**9 + 7
for n, r in [(10, 3), (52, 5), (1000, 500), (10**6, 5 * 10**5)]:
    print(f"C({n}, {r}) mod P = {ncr_mod_prime(n, r, P)}")
bad = 0
for p in (101, 1009):
    for n in range(0, 90):
        for r in range(n + 1):
            bad += ncr_mod_prime(n, r, p) != ncr_row(n, r, p)
print("n below 90, p = 101 and 1009, against step 1:", bad, "wrong")
print("n = 4, r = 1, p = 3: the formula gives", ncr_mod_prime(4, 1, 3),
      "but the answer is", ncr_row(4, 1, 3), "(n is not below p)")
```

```text
C(10, 3) mod P = 120
C(52, 5) mod P = 2598960
C(1000, 500) mod P = 159835829
C(1000000, 500000) mod P = 996692777
n below 90, p = 101 and 1009, against step 1: 0 wrong
n = 4, r = 1, p = 3: the formula gives 0 but the answer is 1 (n is not below p)
```

<!-- slide -->

```javascript
// Step 2: with a prime modulus p, division is possible (lecture 34): the
// inverse of x is x^(p - 2) % p. So nCr = n! * inv(r!) * inv((n-r)!)
// with every factor reduced mod p. Build n! mod p in n multiplications,
// and each inverse is one fast power of about 30 squarings. Step 1 (the
// row method) is kept as the check. It needs n < p: see the last lines.
// (The products reach 10^18, so JavaScript uses BigInt here.)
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

function ncrModPrime(n, r, prime) {
  const p = BigInt(prime);
  const fact = [1n];
  for (let k = 1; k <= n; k++) fact.push((fact[k - 1] * BigInt(k)) % p);
  const inverse = (x) => powMod(x, p - 2n, p);
  const top = (fact[n] * inverse(fact[r])) % p;
  return Number((top * inverse(fact[n - r])) % p);
}

function ncrRow(n, r, m) {
  const row = new Array(r + 1).fill(0);
  row[0] = 1 % m;
  for (let i = 1; i <= n; i++) {
    for (let j = Math.min(i, r); j >= 1; j--) {
      row[j] = (row[j] + row[j - 1]) % m;
    }
  }
  return row[r];
}

const P = 1e9 + 7;
for (const [n, r] of [[10, 3], [52, 5], [1000, 500], [1e6, 5e5]]) {
  console.log(`C(${n}, ${r}) mod P = ${ncrModPrime(n, r, P)}`);
}
let bad = 0;
for (const p of [101, 1009]) {
  for (let n = 0; n < 90; n++) {
    for (let r = 0; r <= n; r++) {
      if (ncrModPrime(n, r, p) !== ncrRow(n, r, p)) bad++;
    }
  }
}
console.log("n below 90, p = 101 and 1009, against step 1:", bad, "wrong");
console.log("n = 4, r = 1, p = 3: the formula gives", ncrModPrime(4, 1, 3),
  "but the answer is", ncrRow(4, 1, 3), "(n is not below p)");
```

```text
C(10, 3) mod P = 120
C(52, 5) mod P = 2598960
C(1000, 500) mod P = 159835829
C(1000000, 500000) mod P = 996692777
n below 90, p = 101 and 1009, against step 1: 0 wrong
n = 4, r = 1, p = 3: the formula gives 0 but the answer is 1 (n is not below p)
```

````

`C(10⁶, 5 × 10⁵) mod 10⁹ + 7` is 996,692,777, in about a million multiplications. The check is step 1 for n below 90 and the primes 101 and 1009. The last line shows the **limit**: with p = 3 and n = 4, `4!` is a multiple of 3, so `fact[4]` is 0 and the formula gives 0, but `C(4, 1) = 4` leaves the remainder 1. The formula needs **n below p**. (For larger n, Lucas's theorem, which Wikipedia states as `C(m, n) = the product of C(m_i, n_i) mod p` over the base-p digits, gives the answer; it is the topic of the project.)

### Step 3: two tables, for many questions

Step 2 builds `n!` again for every question. Build the tables **once**: `fact[k] = k!` and `inv_fact[k]` = the inverse of `k!`. One fast power gives `inv_fact[n]`, and the others follow from `1 / (k-1)! = k / k!`, so `inv_fact[k-1] = inv_fact[k] * k`. Then a question is `fact[n] * inv_fact[r] * inv_fact[n-r]`: two multiplications.

````carousel

```python
# Step 3, the finished version: many questions. Step 2 builds n! again for
# every question. Build the tables once: fact[k] = k! and inv_fact[k] =
# the inverse of k!. One fast power gives inv_fact[n], and the rest follow
# with 1 / (k - 1)! = k / k!, so inv_fact[k - 1] = inv_fact[k] * k. Then
# each question is two multiplications. We count the multiplications.
P = 10**9 + 7


def build_tables(n, p):
    fact = [1] * (n + 1)
    for k in range(1, n + 1):
        fact[k] = fact[k - 1] * k % p
    inv_fact = [1] * (n + 1)
    inv_fact[n] = pow(fact[n], p - 2, p)
    for k in range(n, 0, -1):
        inv_fact[k - 1] = inv_fact[k] * k % p
    return fact, inv_fact


def ncr(n, r, fact, inv_fact, p):
    return fact[n] * inv_fact[r] % p * inv_fact[n - r] % p


def ncr_step2(n, r, p):
    fact = [1] * (n + 1)
    for k in range(1, n + 1):
        fact[k] = fact[k - 1] * k % p
    top = fact[n] * pow(fact[r], p - 2, p) % p
    return top * pow(fact[n - r], p - 2, p) % p


fact, inv_fact = build_tables(10**6, P)
for n, r in [(10, 3), (52, 5), (1000, 500), (10**6, 5 * 10**5), (10**6, 1)]:
    print(f"C({n}, {r}) mod P = {ncr(n, r, fact, inv_fact, P)}")
print("inv_fact[5] =", inv_fact[5], "and 120 * inv_fact[5] % P =",
      120 * inv_fact[5] % P)
q = 100000
print(f"{q} questions with n = 10^6:")
print("  step 2:", q * (10**6 + 2 * 45), "multiplications")
print("  step 3:", 2 * 10**6 + 45 + 2 * q, "multiplications")
bad = 0
fact, inv_fact = build_tables(300, P)
for n in range(0, 301, 7):
    for r in range(n + 1):
        bad += ncr(n, r, fact, inv_fact, P) != ncr_step2(n, r, P)
print("n up to 300 against step 2:", bad, "wrong")
```

```text
C(10, 3) mod P = 120
C(52, 5) mod P = 2598960
C(1000, 500) mod P = 159835829
C(1000000, 500000) mod P = 996692777
C(1000000, 1) mod P = 1000000
inv_fact[5] = 808333339 and 120 * inv_fact[5] % P = 1
100000 questions with n = 10^6:
  step 2: 100009000000 multiplications
  step 3: 2200045 multiplications
n up to 300 against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: many questions. Step 2 builds n! again for
// every question. Build the tables once: fact[k] = k! and inv_fact[k] =
// the inverse of k!. One fast power gives inv_fact[n], and the rest follow
// with 1 / (k - 1)! = k / k!, so inv_fact[k - 1] = inv_fact[k] * k. Then
// each question is two multiplications. We count the multiplications.
// (The products reach 10^18, so JavaScript uses BigInt here.)
const P = 1000000007n;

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

function buildTables(n, p) {
  const fact = [1n];
  for (let k = 1; k <= n; k++) fact.push((fact[k - 1] * BigInt(k)) % p);
  const invFact = new Array(n + 1).fill(1n);
  invFact[n] = powMod(fact[n], p - 2n, p);
  for (let k = n; k >= 1; k--) {
    invFact[k - 1] = (invFact[k] * BigInt(k)) % p;
  }
  return [fact, invFact];
}

function ncr(n, r, fact, invFact, p) {
  return (((fact[n] * invFact[r]) % p) * invFact[n - r]) % p;
}

function ncrStep2(n, r, p) {
  const fact = [1n];
  for (let k = 1; k <= n; k++) fact.push((fact[k - 1] * BigInt(k)) % p);
  const top = (fact[n] * powMod(fact[r], p - 2n, p)) % p;
  return (top * powMod(fact[n - r], p - 2n, p)) % p;
}

let [fact, invFact] = buildTables(1000000, P);
const cases = [[10, 3], [52, 5], [1000, 500], [1e6, 5e5], [1e6, 1]];
for (const [n, r] of cases) {
  console.log(`C(${n}, ${r}) mod P = ${ncr(n, r, fact, invFact, P)}`);
}
console.log("inv_fact[5] =", String(invFact[5]),
  "and 120 * inv_fact[5] % P =", String((120n * invFact[5]) % P));
const q = 100000;
console.log(`${q} questions with n = 10^6:`);
console.log("  step 2:", q * (1e6 + 2 * 45), "multiplications");
console.log("  step 3:", 2e6 + 45 + 2 * q, "multiplications");
let bad = 0;
[fact, invFact] = buildTables(300, P);
for (let n = 0; n <= 300; n += 7) {
  for (let r = 0; r <= n; r++) {
    if (ncr(n, r, fact, invFact, P) !== ncrStep2(n, r, P)) bad++;
  }
}
console.log("n up to 300 against step 2:", bad, "wrong");
```

```text
C(10, 3) mod P = 120
C(52, 5) mod P = 2598960
C(1000, 500) mod P = 159835829
C(1000000, 500000) mod P = 996692777
C(1000000, 1) mod P = 1000000
inv_fact[5] = 808333339 and 120 * inv_fact[5] % P = 1
100000 questions with n = 10^6:
  step 2: 100009000000 multiplications
  step 3: 2200045 multiplications
n up to 300 against step 2: 0 wrong
```

````

For 100,000 questions with n = 10⁶, step 2 does about 10¹¹ multiplications and step 3 does 2,200,045. The line with `inv_fact[5]` shows the table at work: `120 × inv_fact[5] % P` is 1. The check is step 2 for n up to 300. For a single question, step 2 is the program to write; the tables pay when there are many questions.

## Sorted Permutation Rank

[Sorted Permutation Rank](/practice/code/sorted-permutation-rank/) gives a word whose letters are all **different** and asks for its place, counting from 1, among all its permutations in dictionary order. The word has up to 95 letters, so the place is huge, and the answer is asked mod 1,000,003 (a prime).

### By hand

The letters a, b, c give 6 permutations: abc, acb, bac, bca, cab, cba. What is the rank of "bca"? And of "cab"?

<details>
<summary>Answer</summary>

Counting the list: bca is the 4th, and cab is the **5th**. By the rule: for "cab", the first letter c has 2 smaller letters after it (a, b), and each of them could start the word, followed by the other 2 letters in any order: 2 × 2! = 4 permutations come before. Then a and b have no smaller letter after them. The rank is 4 + 1 = 5. For "bca": b has 1 smaller after it (a): 1 × 2! = 2; c has 1 smaller after it (a): 1 × 1! = 1; the rank is 2 + 1 + 1 = **4**.

</details>

### Step 1: list them all

Make the permutations in dictionary order and count until the word is reached.

````carousel

```python
# Step 1, the slow way: Sorted Permutation Rank. The letters of a word
# are all different. List its permutations in dictionary order, and say
# at which place the word stands (the first place is 1). We list them
# one by one and count until we reach the word.
from itertools import permutations


def rank_by_listing(word):
    wanted = tuple(word)
    place = 0
    for perm in permutations(sorted(word)):
        place += 1
        if perm == wanted:
            return place


for word in ("acb", "abc", "cba", "view", "dcba"):
    print(f"{word} -> {rank_by_listing(word)}")
print("ihgfedcba ->", rank_by_listing("ihgfedcba"))
print("20 letters: up to 20! =", 2432902008176640000, "permutations")
```

```text
acb -> 2
abc -> 1
cba -> 6
view -> 15
dcba -> 24
ihgfedcba -> 362880
20 letters: up to 20! = 2432902008176640000 permutations
```

<!-- slide -->

```javascript
// Step 1, the slow way: Sorted Permutation Rank. The letters of a word
// are all different. List its permutations in dictionary order, and say
// at which place the word stands (the first place is 1). We list them
// one by one and count until we reach the word.
function rankByListing(word) {
  const letters = [...word].sort();
  const used = new Array(letters.length).fill(false);
  const prefix = [];
  let place = 0;
  let found = 0;
  // "same" says whether the prefix built so far is still the start of the word, so a finished permutation is checked in one step.
  function visit(same) {
    if (found) return;
    if (prefix.length === letters.length) {
      place += 1;
      if (same) found = place;
      return;
    }
    for (let k = 0; k < letters.length; k++) {
      if (used[k]) continue;
      used[k] = true;
      prefix.push(letters[k]);
      visit(same && letters[k] === word[prefix.length - 1]);
      prefix.pop();
      used[k] = false;
    }
  }
  visit(true);
  return found;
}

for (const word of ["acb", "abc", "cba", "view", "dcba"]) {
  console.log(`${word} -> ${rankByListing(word)}`);
}
console.log("ihgfedcba ->", rankByListing("ihgfedcba"));
console.log("20 letters: up to 20! =", "2432902008176640000",
  "permutations");
```

```text
acb -> 2
abc -> 1
cba -> 6
view -> 15
dcba -> 24
ihgfedcba -> 362880
20 letters: up to 20! = 2432902008176640000 permutations
```

````

"view" is the 15th, and the last permutation of 9 letters is the 362,880th, which took 362,880 permutations to reach. For 10 letters there are 3,628,800, for 20 letters 2,432,902,008,176,640,000, and for 95 letters nobody will ever finish.

### Step 2: count the ones that come before

A permutation comes before the word if it agrees with it up to some position and then has a **smaller letter** there. So at position i, each letter **after** i that is smaller than `word[i]` could stand at position i instead, and the other `n - 1 - i` letters can then be in any order: `(n - 1 - i)!` permutations for each such letter. So the rank is `1 +` the sum over i of `(the smaller letters after i) × (n - 1 - i)!`. Wikipedia describes the factorial number system, whose digits are exactly these counts, as a numbering of the permutations in dictionary order.

<!-- play: perm-rank -->
````carousel

```python
# Step 2, the finished version: count what comes before, position by
# position. Before the word come all the permutations that start with a
# smaller letter than word[0]: each smaller letter that is still unused
# starts (n - 1)! of them. Then the same for word[1] among the letters
# left, with (n - 2)! each, and so on. So at position i add
# (the number of letters after i that are smaller than word[i]) * (n-1-i)!.
# The rank is that sum plus 1. The numbers are huge, so keep them mod
# 1000003 (a prime). Step 1 is kept as the check.
from itertools import permutations
P = 1000003


def rank_distinct(word, show=False):
    n = len(word)
    fact = [1] * (n + 1)
    for k in range(1, n + 1):
        fact[k] = fact[k - 1] * k
    rank = 1
    for i, ch in enumerate(word):
        smaller = sum(1 for later in word[i + 1:] if later < ch)
        rank += smaller * fact[n - 1 - i]
        if show:
            print(f"  {ch}: {smaller} smaller after it, "
                  f"{smaller} * {fact[n - 1 - i]}")
    return rank


def rank_by_listing(word):
    for place, perm in enumerate(permutations(sorted(word)), 1):
        if perm == tuple(word):
            return place


print("view:")
print("  rank", rank_distinct("view", show=True))
for word in ("acb", "abc", "cba", "dcba", "jihgfedcba"):
    print(f"{word} -> {rank_distinct(word)}")
every = [chr(c) for c in range(126, 31, -1)]
print("the 95 printable ASCII characters, last permutation: 95! mod P =",
      rank_distinct("".join(every)) % P)
bad = 0
for word in map("".join, permutations("abcde")):
    bad += rank_distinct(word) != rank_by_listing(word)
print("all 120 permutations of abcde against step 1:", bad, "wrong")
```

```text
view:
  v: 2 smaller after it, 2 * 6
  i: 1 smaller after it, 1 * 2
  e: 0 smaller after it, 0 * 1
  w: 0 smaller after it, 0 * 1
  rank 15
acb -> 2
abc -> 1
cba -> 6
dcba -> 24
jihgfedcba -> 3628800
the 95 printable ASCII characters, last permutation: 95! mod P = 274623
all 120 permutations of abcde against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: count what comes before, position by
// position. Before the word come all the permutations that start with a
// smaller letter than word[0]: each smaller letter that is still unused
// starts (n - 1)! of them. Then the same for word[1] among the letters
// left, with (n - 2)! each, and so on. So at position i add
// (the number of letters after i that are smaller than word[i]) * (n-1-i)!.
// The rank is that sum plus 1. The numbers are huge, so keep them mod
// 1000003 (a prime). Step 1 is kept as the check. (BigInt keeps the
// exact numbers that this program prints.)
const P = 1000003n;

function rankDistinct(word, trace = false) {
  const n = word.length;
  const fact = [1n];
  for (let k = 1; k <= n; k++) fact.push(fact[k - 1] * BigInt(k));
  let rank = 1n;
  for (let i = 0; i < n; i++) {
    const ch = word[i];
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (word[j] < ch) smaller += 1;
    rank += BigInt(smaller) * fact[n - 1 - i];
    if (trace) {
      console.log(`  ${ch}: ${smaller} smaller after it, ` +
        `${smaller} * ${fact[n - 1 - i]}`);
    }
  }
  return rank;
}

function permutations(letters) {
  if (letters.length <= 1) return [letters.join("")];
  const out = [];
  letters.forEach((ch, k) => {
    const rest = letters.slice(0, k).concat(letters.slice(k + 1));
    for (const tail of permutations(rest)) out.push(ch + tail);
  });
  return out;
}

console.log("view:");
console.log("  rank", String(rankDistinct("view", true)));
for (const word of ["acb", "abc", "cba", "dcba", "jihgfedcba"]) {
  console.log(`${word} -> ${rankDistinct(word)}`);
}
let every = "";
for (let c = 126; c >= 32; c--) every += String.fromCharCode(c);
console.log("the 95 printable ASCII characters, last permutation: " +
  `95! mod P = ${rankDistinct(every) % P}`);
let bad = 0;
const all = permutations([..."abcde"]);
all.forEach((word, k) => {
  if (rankDistinct(word) !== BigInt(k + 1)) bad++;
});
console.log("all 120 permutations of abcde against step 1:", bad, "wrong");
```

```text
view:
  v: 2 smaller after it, 2 * 6
  i: 1 smaller after it, 1 * 2
  e: 0 smaller after it, 0 * 1
  w: 0 smaller after it, 0 * 1
  rank 15
acb -> 2
abc -> 1
cba -> 6
dcba -> 24
jihgfedcba -> 3628800
the 95 printable ASCII characters, last permutation: 95! mod P = 274623
all 120 permutations of abcde against step 1: 0 wrong
```

````

The trace for "view" shows v with 2 smaller letters after it (2 × 3! = 12), i with 1 (1 × 2! = 2), and then nothing: 1 + 12 + 2 = 15. The last permutation of the 95 printable characters has the rank 95!, which is 274,623 mod 1,000,003. The check is step 1 for all 120 permutations of "abcde". The program counts the smaller letters by scanning, which costs n² for n letters, and that is nothing for n = 95.

## Sorted Permutation Rank with Repeats

[Sorted Permutation Rank with Repeats](/practice/code/sorted-permutation-rank-with-repeats/) is the same question for a word whose letters **may repeat**, where equal permutations count once: "aab" has 3 different permutations (aab, aba, baa), not 6. The word has up to 1,000 letters, and the answer is again mod 1,000,003.

### By hand

What is the rank of "baab"? And of "abab"?

<details>
<summary>Answer</summary>

The different permutations of a, a, b, b in order: aabb, abab, abba, baab, baba, bbaa. So "baab" is the **4th** and "abab" the **2nd**. By the rule: for "baab", position 0 is b, and the smaller letter a could start the word, with the rest being a, b, b in any order: 3 arrangements. Then no more smaller letters count, and the rank is 3 + 1 = 4.

</details>

### Step 1: list the different permutations

Choose each unused letter once per place, in order, and count the words made until the word is reached.

````carousel

```python
# Step 1, the slow way: Sorted Permutation Rank with repeats. Now letters
# may repeat, and equal permutations count once ("aab" has 3 different
# permutations, not 6). List the different permutations in dictionary
# order, choosing each unused letter once per place, and count until we
# reach the word (the first place is 1).
from collections import Counter


def rank_by_listing(word):
    counts = Counter(word)
    letters = sorted(counts)
    n = len(word)
    place = 0
    found = 0
    prefix = []

    def visit():
        nonlocal place, found
        if found:
            return
        if len(prefix) == n:
            place += 1
            if "".join(prefix) == word:
                found = place
            return
        for ch in letters:
            if counts[ch]:
                counts[ch] -= 1
                prefix.append(ch)
                visit()
                prefix.pop()
                counts[ch] += 1

    visit()
    return found


for word in ("aab", "aba", "baa", "abab", "baab", "bbaa"):
    print(f"{word} -> {rank_by_listing(word)}")
print("ddccbbaa ->", rank_by_listing("ddccbbaa"), "of 2520 (8! = 40320)")
print("aabbccddee: 113400 different permutations (10! = 3628800)")
```

```text
aab -> 1
aba -> 2
baa -> 3
abab -> 2
baab -> 4
bbaa -> 6
ddccbbaa -> 2520 of 2520 (8! = 40320)
aabbccddee: 113400 different permutations (10! = 3628800)
```

<!-- slide -->

```javascript
// Step 1, the slow way: Sorted Permutation Rank with repeats. Now letters
// may repeat, and equal permutations count once ("aab" has 3 different
// permutations, not 6). List the different permutations in dictionary
// order, choosing each unused letter once per place, and count until we
// reach the word (the first place is 1).
function rankByListing(word) {
  const counts = new Map();
  for (const ch of word) counts.set(ch, (counts.get(ch) || 0) + 1);
  const letters = [...counts.keys()].sort();
  const n = word.length;
  const prefix = [];
  let place = 0;
  let found = 0;
  function visit() {
    if (found) return;
    if (prefix.length === n) {
      place += 1;
      if (prefix.join("") === word) found = place;
      return;
    }
    for (const ch of letters) {
      if (counts.get(ch)) {
        counts.set(ch, counts.get(ch) - 1);
        prefix.push(ch);
        visit();
        prefix.pop();
        counts.set(ch, counts.get(ch) + 1);
      }
    }
  }
  visit();
  return found;
}

for (const word of ["aab", "aba", "baa", "abab", "baab", "bbaa"]) {
  console.log(`${word} -> ${rankByListing(word)}`);
}
console.log("ddccbbaa ->", rankByListing("ddccbbaa"),
  "of 2520 (8! = 40320)");
console.log("aabbccddee: 113400 different permutations (10! = 3628800)");
```

```text
aab -> 1
aba -> 2
baa -> 3
abab -> 2
baab -> 4
bbaa -> 6
ddccbbaa -> 2520 of 2520 (8! = 40320)
aabbccddee: 113400 different permutations (10! = 3628800)
```

````

"ddccbbaa" is the last of 2,520 different permutations (8! = 40,320 would count each one 16 times), and "aabbccddee" has 113,400 of them. A word of 1,000 letters has more permutations than any list can hold.

### Step 2: arrangements of a multiset

The rule of the last section still holds: a permutation comes before the word if it agrees up to position i and then has a smaller letter c there. But the number of those is now the number of **different arrangements of the letters left** once c is used. For counts `k1, k2, ...` of the letters left, in all `left` of them, that is `left! / (k1! k2! ...)`: the left! orders, with the equal letters' orders forgotten. Add that for every smaller letter c that is still available, then use `word[i]` and go on.

````carousel

```python
# Step 2: count by position, as for different letters, but the permutations
# that start with a smaller letter c are now the different arrangements of
# the letters that are left once c is used: (left)! / (the product of the
# factorials of the counts), the number of arrangements of a multiset.
# Add that for every smaller letter c that is still available, then use
# word[i] and go on. The numbers are exact here. Step 1 is the check.
from collections import Counter
from math import factorial


def arrangements(counts):
    total = factorial(sum(counts.values()))
    for c in counts.values():
        total //= factorial(c)
    return total


def rank_exact(word, show=False):
    counts = Counter(word)
    rank = 1
    for i, ch in enumerate(word):
        for c in sorted(counts):
            if c >= ch:
                break
            if counts[c]:
                counts[c] -= 1
                found = arrangements(counts)
                counts[c] += 1
                rank += found
                if show:
                    print(f"  position {i}: start with {c}: {found}")
        counts[ch] -= 1
    return rank


def rank_by_listing(word):
    letters = sorted(set(word))
    seen = []

    def visit(prefix, counts):
        if len(prefix) == len(word):
            seen.append(prefix)
            return
        for ch in letters:
            if counts[ch]:
                counts[ch] -= 1
                visit(prefix + ch, counts)
                counts[ch] += 1

    visit("", Counter(word))
    return seen.index(word) + 1


print("baab:")
print("  rank", rank_exact("baab", show=True))
for word in ("aab", "aba", "baa", "abab", "bbaa", "ddccbbaa"):
    print(f"{word} -> {rank_exact(word)}")
print("n = 1000, 26 letters: about", 1000 * 26 * 26, "big divisions")
words = [""]
for _ in range(6):
    words += [w + ch for w in words if len(w) == _ for ch in "abc"]
bad = sum(rank_exact(w) != rank_by_listing(w) for w in words if w)
print(len(words) - 1, "words over abc against step 1:", bad, "wrong")
```

```text
baab:
  position 0: start with a: 3
  rank 4
aab -> 1
aba -> 2
baa -> 3
abab -> 2
bbaa -> 6
ddccbbaa -> 2520
n = 1000, 26 letters: about 676000 big divisions
1092 words over abc against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: count by position, as for different letters, but the permutations
// that start with a smaller letter c are now the different arrangements of
// the letters that are left once c is used: (left)! / (the product of the
// factorials of the counts), the number of arrangements of a multiset.
// Add that for every smaller letter c that is still available, then use
// word[i] and go on. The numbers are exact here. Step 1 is the check.
const factorial = (n) => {
  let result = 1n;
  for (let k = 2n; k <= BigInt(n); k++) result *= k;
  return result;
};

function arrangements(counts) {
  let left = 0;
  for (const c of counts.values()) left += c;
  let total = factorial(left);
  for (const c of counts.values()) total /= factorial(c);
  return total;
}

function countsOf(word) {
  const counts = new Map();
  for (const ch of word) counts.set(ch, (counts.get(ch) || 0) + 1);
  return counts;
}

function rankExact(word, trace = false) {
  const counts = countsOf(word);
  let rank = 1n;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    for (const c of [...counts.keys()].sort()) {
      if (c >= ch) break;
      if (counts.get(c)) {
        counts.set(c, counts.get(c) - 1);
        const found = arrangements(counts);
        counts.set(c, counts.get(c) + 1);
        rank += found;
        if (trace) {
          console.log(`  position ${i}: start with ${c}: ${found}`);
        }
      }
    }
    counts.set(ch, counts.get(ch) - 1);
  }
  return rank;
}

function rankByListing(word) {
  const counts = countsOf(word);
  const letters = [...counts.keys()].sort();
  const seen = [];
  function visit(prefix) {
    if (prefix.length === word.length) {
      seen.push(prefix);
      return;
    }
    for (const ch of letters) {
      if (counts.get(ch)) {
        counts.set(ch, counts.get(ch) - 1);
        visit(prefix + ch);
        counts.set(ch, counts.get(ch) + 1);
      }
    }
  }
  visit("");
  return BigInt(seen.indexOf(word) + 1);
}

console.log("baab:");
console.log("  rank", String(rankExact("baab", true)));
for (const word of ["aab", "aba", "baa", "abab", "bbaa", "ddccbbaa"]) {
  console.log(`${word} -> ${rankExact(word)}`);
}
console.log("n = 1000, 26 letters: about", 1000 * 26 * 26, "big divisions");
let words = [""];
for (let len = 0; len < 6; len++) {
  const longer = [];
  for (const w of words) {
    if (w.length === len) for (const ch of "abc") longer.push(w + ch);
  }
  words = words.concat(longer);
}
let bad = 0;
for (const w of words) if (w && rankExact(w) !== rankByListing(w)) bad++;
console.log(words.length - 1, "words over abc against step 1:", bad,
  "wrong");
```

```text
baab:
  position 0: start with a: 3
  rank 4
aab -> 1
aba -> 2
baa -> 3
abab -> 2
bbaa -> 6
ddccbbaa -> 2520
n = 1000, 26 letters: about 676000 big divisions
1092 words over abc against step 1: 0 wrong
```

````

For "baab" the trace shows position 0 with the smaller letter a: 3 arrangements of a, b, b, and the rank 4. The numbers are exact here, so it only suits short words: for n = 1,000 and 26 kinds of letters it would be about 676,000 divisions of numbers with thousands of digits. The check is step 1 for all 1,092 words of up to 6 letters over a, b, c.

### Step 3: one number T, one pass

Keep **T** = the number of different arrangements of the letters still unused, `left! / product(count!)`. Of those, the ones that start with the letter c are `T × count[c] / left` (a share `count[c] / left` of the arrangements start with c). So the ones that start with a **smaller** letter than `word[i]` are `T × (the count of all smaller letters) / left`. Then T becomes the arrangements of what is left after `word[i]`: `T × count[word[i]] / left`. Everything is taken mod 1,000,003, a prime, and the division by `left` is the **inverse** of [lecture 34](../04-maths-modular-arithmetic/README.md), which exists because `left` is below 1,000,003. The start value of T is `n! × inv(count!)` for each letter.

````carousel

```python
# Step 3, the finished version: one pass, no big numbers. Keep T = the
# number of different arrangements of the letters still unused. The ones
# that start with a given letter c are T * count[c] / left (the share of
# c among the letters), so the ones that start with a smaller letter are
# T * (the count of all smaller letters) / left. Then T becomes the
# arrangements of what is left after word[i]: T * count[word[i]] / left.
# Everything mod 1000003 (a prime), with division as the inverse of lecture
# 34. It needs n below 1000003. Step 2 is kept as the check.
from collections import Counter
from math import factorial
P = 1000003


def rank_mod(word):
    n = len(word)
    fact = [1] * (n + 1)
    for k in range(1, n + 1):
        fact[k] = fact[k - 1] * k % P
    counts = [0] * 256
    for ch in word:
        counts[ord(ch)] += 1
    total = fact[n]
    for c in counts:
        total = total * pow(fact[c], P - 2, P) % P
    rank = 1
    for i, ch in enumerate(word):
        left = n - i
        smaller = sum(counts[:ord(ch)])
        inverse = pow(left, P - 2, P)
        rank = (rank + total * smaller % P * inverse) % P
        total = total * counts[ord(ch)] % P * inverse % P
        counts[ord(ch)] -= 1
    return rank


def arrangements(counts):
    total = factorial(sum(counts.values()))
    for c in counts.values():
        total //= factorial(c)
    return total


def rank_exact(word):
    counts = Counter(word)
    rank = 1
    for ch in word:
        for c in sorted(counts):
            if c >= ch:
                break
            if counts[c]:
                counts[c] -= 1
                rank += arrangements(counts)
                counts[c] += 1
        counts[ch] -= 1
    return rank


for word in ("aab", "aba", "baa", "abab", "bbaa", "ddccbbaa"):
    print(f"{word} -> {rank_mod(word)}")
word = "".join(chr(97 + i * 7 % 26) for i in range(1000))
print("a word of 1000 letters (26 kinds):", rank_mod(word))
print("the same letters sorted:", rank_mod("".join(sorted(word))))
seed = 4
bad = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 12
    letters = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        letters.append("abcd"[seed % 4])
    bad += rank_mod("".join(letters)) != rank_exact("".join(letters)) % P
print("500 random words against step 2:", bad, "wrong")
```

```text
aab -> 1
aba -> 2
baa -> 3
abab -> 2
bbaa -> 6
ddccbbaa -> 2520
a word of 1000 letters (26 kinds): 203317
the same letters sorted: 1
500 random words against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: one pass, no big numbers. Keep T = the
// number of different arrangements of the letters still unused. The ones
// that start with a given letter c are T * count[c] / left (the share of
// c among the letters), so the ones that start with a smaller letter are
// T * (the count of all smaller letters) / left. Then T becomes the
// arrangements of what is left after word[i]: T * count[word[i]] / left.
// Everything mod 1000003 (a prime), with division as the inverse of lecture
// 34. It needs n below 1000003. Step 2 is kept as the check. (The products
// stay below 10^12, so plain numbers are exact.)
const P = 1000003;

function powMod(base, exp) {
  let result = 1;
  base %= P;
  while (exp > 0) {
    if (exp & 1) result = (result * base) % P;
    base = (base * base) % P;
    exp = Math.floor(exp / 2);
  }
  return result;
}

function rankMod(word) {
  const n = word.length;
  const fact = [1];
  for (let k = 1; k <= n; k++) fact.push((fact[k - 1] * k) % P);
  const counts = new Array(256).fill(0);
  for (const ch of word) counts[ch.charCodeAt(0)] += 1;
  let total = fact[n];
  for (const c of counts) total = (total * powMod(fact[c], P - 2)) % P;
  let rank = 1;
  for (let i = 0; i < n; i++) {
    const code = word.charCodeAt(i);
    const left = n - i;
    let smaller = 0;
    for (let k = 0; k < code; k++) smaller += counts[k];
    const inverse = powMod(left, P - 2);
    rank = (rank + (((total * smaller) % P) * inverse)) % P;
    total = (((total * counts[code]) % P) * inverse) % P;
    counts[code] -= 1;
  }
  return rank;
}

const factorial = (n) => {
  let result = 1n;
  for (let k = 2n; k <= BigInt(n); k++) result *= k;
  return result;
};

function rankExact(word) {
  const counts = new Map();
  for (const ch of word) counts.set(ch, (counts.get(ch) || 0) + 1);
  let rank = 1n;
  for (const ch of word) {
    for (const c of [...counts.keys()].sort()) {
      if (c >= ch) break;
      if (counts.get(c)) {
        counts.set(c, counts.get(c) - 1);
        let total = 0;
        for (const x of counts.values()) total += x;
        let found = factorial(total);
        for (const x of counts.values()) found /= factorial(x);
        counts.set(c, counts.get(c) + 1);
        rank += found;
      }
    }
    counts.set(ch, counts.get(ch) - 1);
  }
  return rank;
}

for (const word of ["aab", "aba", "baa", "abab", "bbaa", "ddccbbaa"]) {
  console.log(`${word} -> ${rankMod(word)}`);
}
let word = "";
for (let i = 0; i < 1000; i++) {
  word += String.fromCharCode(97 + ((i * 7) % 26));
}
console.log("a word of 1000 letters (26 kinds):", rankMod(word));
console.log("the same letters sorted:", rankMod([...word].sort().join("")));
let seed = 4;
let bad = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 12);
  let letters = "";
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    letters += "abcd"[seed % 4];
  }
  if (BigInt(rankMod(letters)) !== rankExact(letters) % BigInt(P)) bad++;
}
console.log("500 random words against step 2:", bad, "wrong");
```

```text
aab -> 1
aba -> 2
baa -> 3
abab -> 2
bbaa -> 6
ddccbbaa -> 2520
a word of 1000 letters (26 kinds): 203317
the same letters sorted: 1
500 random words against step 2: 0 wrong
```

````

"abab" is 2 and "ddccbbaa" is 2,520, as step 1 counted. A word of 1,000 letters has the rank 203,317 here, and the same letters sorted give 1. The check is step 2 on 500 random words, comparing the rank mod 1,000,003 with the exact rank. The scan over the smaller letters is 256 steps per position, which is small; a Fenwick tree would make it logarithmic for a larger alphabet.

## The day's problems

- **Compute nCr % m** (new): choose r of n, mod any m, with a row of Pascal's triangle. [Solve it](/practice/code/compute-ncr-m/).
- **Compute nCr % p** (new): the same mod a prime above n, with factorials and inverses. [Solve it](/practice/code/compute-ncr-p/).
- **Sorted Permutation Rank** (new): the place of a word of different letters, mod 1,000,003. [Solve it](/practice/code/sorted-permutation-rank/).
- **Sorted Permutation Rank with Repeats** (new): the same for a word with repeated letters. [Solve it](/practice/code/sorted-permutation-rank-with-repeats/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| `C(n, r)` mod m, any m, n up to a few thousand | one row of Pascal's triangle, in place from the right | O(n r) time, O(r) memory |
| `C(n, r)` mod a prime p above n, one question | `n! inv(r!) inv((n-r)!)` | O(n + log p) |
| `C(n, r)` mod a prime, many questions | `fact` and `inv_fact` tables | O(n) once, O(1) each |
| `C(n, r)` mod a prime p, n at least p | Lucas's theorem on the base-p digits | O(log_p n) per question, with small tables |
| the rank of a word of different letters | `1 +` sum of (smaller letters after i) × (n − 1 − i)! | O(n²), or O(n log n) with a Fenwick tree |
| the rank of a word with repeats | T, updated by `count / left`, mod a prime | O(n σ) for an alphabet of σ letters |

## A recipe

1. **Write the slow way and count what it tries:** n! exactly, the table of Pascal's triangle, or the list of all the permutations.
2. **Ask what the modulus allows.** No division unless the modulus is a prime above the numbers involved: then use inverses, otherwise find a recurrence that only adds.
3. **Split on the last item** ("in or out") to get a recurrence, and keep only the part of the table that the next step reads.
4. **Count the block that comes before** (a smaller letter here, then anything after) for a rank.
5. **Keep a running count** (`T`, a table of factorials) and update it with one multiplication and one division per step.
6. **Check against the slow way** on many small inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Dividing a remainder | multiply by the inverse (prime modulus), or use Pascal's rule | dividing the remainders: `C(10, 3)` becomes 3 instead of 120 mod 1000 |
| The in-place Pascal row | update from the right to the left | left to right: the cell on the left is already new |
| The inverse formula for `C(n, r)` | n below the prime p | n at least p: `n!` is a multiple of p, and the formula gives 0 (use Lucas's theorem) |
| `r` above `n`, or below 0 | the answer is 0 | reading outside the row |
| `r` above `n / 2` | use `C(n, n - r)`: fewer cells | filling r cells for nothing |
| The modulus 1 | every answer is 0: start the row with `1 % m` | starting it with 1 |
| `C(0, 0)` | 1 | 0 |
| Counting a rank | start at 1 and add what comes before | starting at 0: the first permutation has the rank 1 |
| Repeated letters | divide by the factorials of the counts | counting `n!` permutations: equal ones are counted more than once |
| A word as the answer to a rank | the smaller letters **after** the position | before it: the letters before it are already used |
| The inverse of `left` | `left` is at most n, which is below 1,000,003 | a modulus that is not a prime |

## Cheat sheet

| When you see | Think |
|---|---|
| "choose r of n", "paths in a grid", "subsets of size r" | `C(n, r)`; a grid with a rows and b columns has `C(a + b - 2, a - 1)` routes |
| "mod m, m not prime" | Pascal's rule, additions only |
| "mod a prime", n up to 10⁶ | `fact` and `inv_fact` |
| "the k-th permutation", "the rank of a permutation" | (smaller letters after) × (letters left)! |
| "with repeated letters" | `left! / product(count!)` |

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

## Real-world examples

- **Lotteries and card games.** A poker hand is 5 cards out of 52: `C(52, 5)` = 2,598,960 hands, the number in the program above. The odds of any hand are a count of favourable choices over that number.
- **Paths and routes.** A robot or a delivery grid with a rows and b columns has `C(a + b - 2, a - 1)` shortest routes; counting them mod 10⁹ + 7 is a staple of online assessments.
- **Ordering and indexing.** The rank of a permutation numbers every ordering of a set with an integer, and the reverse (the permutation with a given rank) lists them one by one; Wikipedia describes the factorial number system as a numeral system adapted to numbering permutations.
- **Probability and statistics.** The binomial distribution, the number of ways to get k heads in n tosses, is `C(n, k)` times a power; programs that evaluate it for big n use the tables of this lecture.
- **Error-correcting codes.** The number of different patterns of r flipped bits in an n-bit word is `C(n, r)`, and that is the count of errors a code has to be able to tell apart.

## Practice

### 1. Pascal's rule by hand

Write rows 0 to 6 of Pascal's triangle and read off `C(6, 2)`. What is the sum of row 4?

<details>
<summary>Answer</summary>

Rows: 1; 1 1; 1 2 1; 1 3 3 1; 1 4 6 4 1; 1 5 10 10 5 1; 1 6 15 20 15 6 1. So `C(6, 2)` = **15**. Row 4 sums to 1 + 4 + 6 + 4 + 1 = **16**, which is 2⁴: each of the 4 items is in or out (Wikipedia: the sum of the entries of row n is the nth power of 2).

</details>

### 2. A grid

How many routes are there from the top-left to the bottom-right of a grid with 4 rows and 5 columns, stepping only right or down?

<details>
<summary>Answer</summary>

3 steps down and 4 steps right: 7 steps, of which 3 are downs: `C(7, 3)` = **35**.

</details>

### 3. Why not divide the remainders

What is `C(5, 2)` mod 4? Why can the factorial formula with an inverse not be used here?

<details>
<summary>Answer</summary>

`C(5, 2) = 10`, and 10 mod 4 = **2**. The modulus 4 is not a prime, so the inverse `x^(m - 2)` is not an inverse (2 has no inverse mod 4 at all). Pascal's rule needs only additions: row 5 mod 4 is 1, 1, 2, 2, 1, 1.

</details>

### 4. With an inverse

Compute `C(8, 3)` mod 11 with `8!`, the inverse of `3!` and the inverse of `5!`.

<details>
<summary>Answer</summary>

`8! mod 11 = 5`; the inverse of 6 is 2 and the inverse of `120 mod 11 = 10` is 10; `5 × 2 × 10 = 100`, which is 1 mod 11. (`C(8, 3) = 56 = 55 + 1`.)

</details>

### 5. The rank of a word

What is the rank of "dcab" among the permutations of a, b, c, d?

<details>
<summary>Answer</summary>

d has 3 smaller letters after it: 3 × 3! = 18. c has 2 smaller after it (a, b): 2 × 2! = 4. a and b have none. The rank is 18 + 4 + 1 = **23**, one before the last, "dcba" (24).

</details>

### 6. Repeats

How many different permutations does "aabc" have? What is the rank of "abac"?

<details>
<summary>Answer</summary>

4! / 2! = **12**. For "abac": position 0 is a, and nothing is smaller. At position 1 the letter is b, and the letters left are a, b, c: the smaller letter a could stand here instead, and then b and c can be in two orders (abc, acb): 2 permutations come first. Positions 2 and 3 have nothing smaller. The rank is 2 + 1 = **3** (aabc, aacb, abac).

</details>

### 7. The update of T

For the word "baab", what is T at the start, and what is T after the first letter b?

<details>
<summary>Answer</summary>

At the start the letters are a, a, b, b: T = 4! / (2! 2!) = **6**. The first letter is b, and `count[b] = 2`, `left = 4`, so T becomes 6 × 2 / 4 = **3**, the arrangements of a, a, b (aab, aba, baa).

</details>

### 8. Find the bug

A program fills the row of Pascal's triangle with `for j in range(1, min(i, r) + 1): row[j] += row[j - 1]` (left to right). What does it compute for n = 3, r = 2?

<details>
<summary>Answer</summary>

Going left to right, `row[j - 1]` has already been changed to the new row when it is read. After item 1 the row is [1, 1, 0]. Item 2: row[1] = 1 + 1 = 2, then row[2] = 0 + 2 = 2, using the new row[1] (the old one, 1, was needed): [1, 2, 2] where [1, 2, 1] is right. Item 3: row[1] = 3, row[2] = 2 + 3 = 5. It gives **5**, and `C(3, 2)` is 3. From the right, row[2] is added from the old row[1].

</details>

## Project: a counting toolkit

1. Write `fact` and `inv_fact` tables, and `ncr(n, r)`, and check them against the row method for every n below 100 and the primes 101 and 10⁹ + 7.
2. Write Lucas's theorem: `C(n, r) mod p` for n at least p, as the product of `C(n_i, r_i)` over the base-p digits (use small tables for each digit), and check it against Pascal's rule for p = 5 and n below 200.
3. Write `kth_permutation(word, k)`, the reverse of the rank: use the digits of `k − 1` in the factorial number system to choose the letters one by one.
4. Count the routes in a grid with a rows and b columns where some cells are blocked, with a table of counts, and compare it with `C(a + b - 2, a - 1)` when nothing is blocked.
5. Show that `C(n, 0) + C(n, 1) + ... + C(n, n) = 2^n` by summing the row, and that the alternating sum is 0 for n above 0.
6. A challenge: the rank of a word with repeats using a Fenwick tree, so that counting the smaller letters costs O(log σ) instead of O(σ).
7. A challenge: the number of subsets of a list whose sum is a multiple of m, with the counts of each remainder and Pascal's rule.

## Interview questions

> [!interview] "Compute `C(n, r)` mod m, where m is not prime."
> Use Pascal's rule, `C(n, r) = C(n-1, r) + C(n-1, r-1)`: only additions, so the remainder can be taken at every step. Keep one row of r + 1 cells and update it from the right. O(n r) time, O(r) memory. Division is not available, because a remainder cannot be divided.

> [!interview] "Compute `C(n, r)` mod a prime p for n up to 10⁶."
> `n! * inv(r!) * inv((n-r)!)` mod p, with the inverse `x^(p-2)` by fast power (Fermat's little theorem); it needs n below p. For many questions, build `fact` and `inv_fact` once (`inv_fact[k-1] = inv_fact[k] * k`) and answer each in O(1). For n at least p, Lucas's theorem.

> [!interview] "How many shortest routes are there across an a by b grid?"
> `C(a + b - 2, a - 1)`: choose which of the a + b − 2 steps go down. With blocked cells use a table of counts, where each cell is the sum of the cell above and the cell to its left.

> [!interview] "Find the rank of a permutation of different letters in dictionary order."
> For each position i, count the letters after it that are smaller, multiply by `(n - 1 - i)!`, add them all up and add 1. O(n²), or O(n log n) with a Fenwick tree for the counts. Take everything mod a prime if the answer is large.

> [!interview] "And if letters can repeat?"
> The block that starts with a smaller letter c is the number of different arrangements of the rest, `left! / product(count!)`. Keep it as one number T, updated by `T * count[c] / left`, with the division as a modular inverse. O(n σ).

> [!interview] "Why can you not divide remainders?"
> `(a / b) mod m` is not `(a mod m) / (b mod m)`: `10! / (3! * 7!)` is 120, but mod 1000 the three factorials leave 800, 6 and 240, and 800 divided by `6 * 240 % 1000` is 3. Dividing by b means multiplying by the inverse of b mod m, which exists exactly when `gcd(b, m) = 1`; for a prime modulus every b below it has one.

## Quiz

1. What is `C(7, 3)`?
   - A) 21
   - B) 28
   - C) 35
   - D) 210
2. In the in-place row of Pascal's triangle, why are the cells updated from the right to the left?
   - A) The cell on the left must still hold its old value when it is read
   - B) The right cells are smaller
   - C) It makes the loop shorter
   - D) The remainder is taken last
3. What is `C(10, 3)` mod 7?
   - A) 0
   - B) 1
   - C) 3
   - D) 6
4. When does `n! * inv(r!) * inv((n-r)!)` give `C(n, r)` mod a prime p?
   - A) When n is below p
   - B) When r is even
   - C) When n is above p
   - D) Always
5. What is the rank of "cab" among the permutations of a, b, c?
   - A) 3
   - B) 4
   - C) 5
   - D) 6
6. How many different permutations does "aabc" have?
   - A) 6
   - B) 12
   - C) 16
   - D) 24

<details>
<summary>Show Answer Key</summary>

1. **C**: `7! / (3! 4!) = 35`, or 35 in row 7 of Pascal's triangle: 1, 7, 21, **35**, 35, 21, 7, 1.
2. **A**: `row[j] += row[j-1]` must read the cell on the left before it is changed; from the left it would have been changed already.
3. **B**: `C(10, 3) = 120 = 17 × 7 + 1`.
4. **A**: the inverses exist because p is a prime that does not divide `r!` or `(n-r)!`, which holds when n is below p. For n at least p, `n!` is a multiple of p.
5. **C**: the permutations are abc, acb, bac, bca, cab, cba; c has 2 smaller letters after it, 2 × 2! = 4 come before, and the rank is 5.
6. **B**: `4! / 2! = 12`.

</details>

For more practice, take the full quiz set [Counting: choosing, Pascal's rule and permutation rank](/practice/quiz/counting-choosing-pascals-rule-and-permutation-rank/) (16 questions).

## Glossary

- **Binomial coefficient `C(n, r)`:** the number of ways to choose r items out of n when the order does not matter; read "n choose r".
- **Pascal's rule:** `C(n, r) = C(n-1, r) + C(n-1, r-1)`: the last item is left out or taken.
- **Pascal's triangle:** the table of the `C(n, r)`, each entry the sum of the two above it.
- **Factorial `n!`:** the product 1 × 2 × ... × n, the number of orders of n different items.
- **Modular inverse:** for a prime p, the inverse of x is `x^(p-2)`; it turns a division into a multiplication.
- **Rank of a permutation:** its place, counting from 1, in the list of all its permutations in dictionary order.
- **Multiset:** a collection in which an item may occur more than once; its different arrangements are `left! / product(count!)`.
- **Lucas's theorem:** `C(m, n) mod p` is the product of the `C(m_i, n_i)` over the base-p digits of m and n.

## Practice problems for this lecture

The problem map sets 4 coding problems for this lecture's day, all new:

| Problem | Level | |
|---|---|---|
| Compute nCr % m: choose r of n mod any m | Intermediate | [Solve it now](/practice/code/compute-ncr-m/) |
| Compute nCr % p: choose r of n mod a prime | Intermediate | [Solve it now](/practice/code/compute-ncr-p/) |
| Sorted Permutation Rank: the place of a word of different letters | Intermediate | [Solve it now](/practice/code/sorted-permutation-rank/) |
| Sorted Permutation Rank with Repeats: the same with repeated letters | Advanced | [Solve it now](/practice/code/sorted-permutation-rank-with-repeats/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Counting: choosing, Pascal's rule and permutation rank](/practice/quiz/counting-choosing-pascals-rule-and-permutation-rank/) (16 questions).

## Go deeper on the site

- [Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md): the inverse, Fermat's little theorem and fast power
- [Maths: GCD](../05-maths-gcd/README.md): when an inverse exists (`gcd(b, m) = 1`) and the inverse for any modulus
- [Subsets](../../03-problem-solving-foundations-2/09-subsets/README.md): the 2ⁿ subsets of a set; `C(n, r)` counts those of size r
- [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md): factorials and 10⁹ + 7
- The [problem map](/practice/problem-map/#lecture-37): this lecture's place in the program

## Further reading & sources

- [Pascal's triangle](https://en.wikipedia.org/wiki/Pascal%27s_triangle) (Wikipedia) - each number is the sum of the two above it, the entries are the binomial coefficients with `C(n, k) = C(n-1, k-1) + C(n-1, k)` (Pascal's rule), the sum of row n is 2ⁿ, and the triangle was studied in India, Persia and China centuries before Pascal.
- [Lucas's theorem](https://en.wikipedia.org/wiki/Lucas%27s_theorem) (Wikipedia) - expresses the remainder of `C(m, n)` modulo a prime p as the product of the binomial coefficients of the base-p digits of m and n.
- [Factorial number system](https://en.wikipedia.org/wiki/Factorial_number_system) (Wikipedia) - a mixed radix numeral system adapted to numbering permutations: the integers 0 to n! − 1 map to the permutations of n elements in lexicographic order (the Lehmer code).

## Next
