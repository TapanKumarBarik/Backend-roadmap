# Binary Search 3

<!-- hero: search -->
**Track 05: Advanced DSA 2 · Lecture 47 of 182 · Day 48** · Prerequisites: [Binary Search 2](../02-binary-search-2/README.md) (lecture 46): binary search on the answer, where a yes/no question about a candidate turns once; [Binary Search 1](../01-binary-search-1/README.md) (lecture 45): the loop for the first yes

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/03-binary-search-3.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **The question is a greedy pass:** to minimise a maximum or maximise a minimum, ask "can it be done with this limit?" and answer it with one greedy pass over the input. The answers turn once as the limit grows, so the best limit is found by halving over the limits.
> 2. **Maximise a minimum, Food Packets Distribution:** the biggest d such that people can each get d packets from one stock. Ask the question the impossible way, "is d too big?", so that the answers run no, then yes, and the answer is the candidate before the first yes: 29 questions for stocks of 10⁹.
> 3. **Minimise a maximum, Allocate Books:** the least limit on one student's pages. The greedy cut gives each student books until the next would go over the limit. 7 questions for the four books, 14 questions and 4,200 looks for 300 books, where trying every limit takes 442,800 looks and trying every cut takes more than 10¹⁶ cuts.
> 4. **Painter's Partition is Allocate Books** with two differences: there can be more painters than boards, so the check is "at most A painters", and the answer is multiplied by B and taken modulo 10000003 after the search.
> 5. **Aggressive Cows:** the biggest smallest distance. For a distance d the greedy places each cow in the first stall at least d beyond the last one; if C cows fit, d is possible. 23 questions for 2,000 stalls in 0 to 10⁹.

## Roadmap

[Binary Search 2](../02-binary-search-2/README.md) searched answers whose test was a formula (`x * x > n`, a count of multiples) or one pass (a window). This lecture's questions are **harder to answer but follow the same shape**: "can the books be split among B students so that nobody reads more than x pages?" or "can C cows be put in the stalls so that no two are closer than d?" Each is answered by a short **greedy pass** over the input, and the answer to the problem is the best x or d for which the pass says yes. It is the pattern behind a whole family of interview problems, which differ in what is being minimised or maximised and in what the greedy pass does.

Each problem is taught the same way as in the last lectures: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the step before on random inputs.

The problems of the day: [Painter's Partition Problem](/practice/code/painters-partition-problem/), [Allocate Books](/practice/code/allocate-books/) and [Food Packets Distribution](/practice/code/food-packets-distribution/) are new on the site, and so is [Aggressive Cows](/practice/code/aggressive-cows/), the classic of the family, which the problem map does not list for the day but the lecture's plan names. The map gives a one-line description of each and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- turn "minimise the maximum" or "maximise the minimum" into a yes/no question about a limit, and halve over the limits
- write the greedy pass that answers it, and say why the greedy choice is right
- ask the question so that the answers run no, then yes, for either kind, and take the right candidate as the answer
- tell Allocate Books from Painter's Partition by what is allowed to happen

> [!key] To minimise a maximum or maximise a minimum, binary search on the answer: ask "can it be done with limit x?" and answer it by a greedy pass over the input. The answers turn once as x grows, so the best x is found by halving over the candidates. For a maximum to minimise (Allocate Books, Painter's Partition) the first yes is the answer; for a minimum to maximise (Food Packets Distribution, Aggressive Cows) ask "is it impossible?" and the answer is the candidate before the first yes. The cost is log2(range) greedy passes.

## A puzzle: two workers and a belt

A belt carries boxes of weights 12, 34, 67 and 90 in this order, and two workers each take a block of boxes next to each other. They leave when the slower one has finished, and the time is the weight a worker carries. How should the belt be cut so that they leave as early as possible? There are three cuts: after the first box (12 | 34 + 67 + 90: the slower carries 191), after the second (46 | 157) and after the third (113 | 90). The best is the last, **113**. For 30 boxes and 15 workers there are 77 million cuts, and a cleverer way is needed.

## Food Packets Distribution: the biggest d

[Food Packets Distribution](/practice/code/food-packets-distribution/): each stock holds some packets, and each of P people must get the **same** number d of packets, all from one stock (a stock of s packets feeds `s // d` people). Return the biggest d for which P people can be fed, or 0 if even d = 1 feeds fewer than P.

### By hand

The stocks are `[10, 7, 3]` and P = 5. How many people does d = 3 feed? And d = 4? What is the biggest d?

<details>
<summary>Answer</summary>

With d = 3 the stocks feed 3 + 2 + 1 = **6** people, enough for 5. With d = 4 they feed 2 + 1 + 0 = **3**, not enough. So the biggest d is **3**.

</details>

### Step 1: the slow way

Try d = 1, 2, 3, ... and stop at the first d that feeds fewer than P people. Count the stocks looked at.

````carousel

```python
# Step 1, the slow way: Food Packets Distribution. Each stock holds some
# packets, and each of P people must get the SAME number d of packets, all
# from one stock (a stock of s packets feeds s // d people). What is the
# biggest d for which P people can be fed? Try d = 1, 2, 3, ... and stop
# at the first d that feeds fewer than P people. Count the stocks
# looked at.
def food_slow(stocks, people):
    d = 0
    looks = 0
    while True:
        fed = 0
        for s in stocks:
            looks += 1
            fed += s // (d + 1)
        if fed < people:
            return d, looks
        d += 1


for stocks, people in (([10, 7, 3], 5), ([4, 4], 5), ([9], 1)):
    d, looks = food_slow(stocks, people)
    print(f"{stocks}, {people} people: d = {d}, {looks} looks")

d, looks = food_slow([50000, 30000, 20000], 20)
print(f"[50000, 30000, 20000], 20 people: d = {d:,}, {looks:,} looks")
```

```text
[10, 7, 3], 5 people: d = 3, 12 looks
[4, 4], 5 people: d = 1, 4 looks
[9], 1 people: d = 9, 10 looks
[50000, 30000, 20000], 20 people: d = 5,000, 15,003 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Food Packets Distribution. Each stock holds some
// packets, and each of P people must get the SAME number d of packets, all
// from one stock (a stock of s packets feeds s // d people). What is the
// biggest d for which P people can be fed? Try d = 1, 2, 3, ... and stop
// at the first d that feeds fewer than P people. Count the stocks
// looked at.
function foodSlow(stocks, people) {
  let d = 0;
  let looks = 0;
  for (;;) {
    let fed = 0;
    for (const s of stocks) {
      looks += 1;
      fed += Math.floor(s / (d + 1));
    }
    if (fed < people) return [d, looks];
    d += 1;
  }
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
for (const [stocks, people] of [[[10, 7, 3], 5], [[4, 4], 5], [[9], 1]]) {
  const [d, looks] = foodSlow(stocks, people);
  console.log(`${show(stocks)}, ${people} people: d = ${d}, `
    + `${looks} looks`);
}

const [d, looks] = foodSlow([50000, 30000, 20000], 20);
console.log(`[50000, 30000, 20000], 20 people: d = ${comma(d)}, `
  + `${comma(looks)} looks`);
```

```text
[10, 7, 3], 5 people: d = 3, 12 looks
[4, 4], 5 people: d = 1, 4 looks
[9], 1 people: d = 9, 10 looks
[50000, 30000, 20000], 20 people: d = 5,000, 15,003 looks
```

````

For stocks of 50,000, 30,000 and 20,000 and 20 people the answer is 5,000 and it takes **15,003 looks**. With stocks of 10⁹ the answer could be 10⁹ and so could the number of tries.

### Step 2: ask "is it impossible?"

A bigger d feeds **fewer** people, so "can P people be fed with d each?" answers yes, yes, ..., yes, no, no, ..., no: the answer is the **last** yes. The loop of the last lecture finds the **first** yes, so turn the question round: "is it **impossible** to feed P people with d each?" answers **no, ..., no, yes, ..., yes**, the first yes is the first d that fails, and the answer is the candidate **just before** it (0 if even d = 1 fails). The candidates run from 1 to `max(stocks) + 1`, and the last, which feeds nobody, is always a yes.

````carousel

```python
# Step 2, the finished version: the biggest d, so a search for the last
# yes. Ask the question the other way, so that the answers run no, ...,
# no, yes, ..., yes: "is it IMPOSSIBLE to feed P people with d packets
# each?" A bigger d feeds fewer people, so impossible stays impossible.
# The first yes is the first d that fails, and the answer is the d just
# before it (0 if even d = 1 fails). The candidate max(stocks) + 1 feeds
# nobody, so it is always a yes. Checked against step 1.
def impossible(stocks, people, d):
    fed = 0
    for s in stocks:
        fed += s // d
    return fed < people


def food_halving(stocks, people):
    lo, hi = 1, max(stocks) + 1
    asked = 0
    while lo < hi:
        mid = (lo + hi) // 2
        asked += 1
        if impossible(stocks, people, mid):
            hi = mid
        else:
            lo = mid + 1
    return lo - 1, asked


def food_slow(stocks, people):
    d = 0
    while sum(s // (d + 1) for s in stocks) >= people:
        d += 1
    return d


for stocks, people in (([10, 7, 3], 5), ([4, 4], 5), ([9], 1)):
    d, asked = food_halving(stocks, people)
    print(f"{stocks}, {people} people: d = {d}, {asked} questions")

d, asked = food_halving([50000, 30000, 20000], 20)
print(f"[50000, 30000, 20000], 20 people: d = {d:,}, {asked} questions")
d, asked = food_halving([10**9, 10**9, 10**9], 3)
print(f"three stocks of 10^9, 3 people: d = {d:,}, {asked} questions")

seed = 7
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    stocks = []
    for _ in range(1 + seed % 5):
        seed = (seed * 75 + 74) % 65537
        stocks.append(1 + seed % 30)
    for people in range(1, 41):
        if food_halving(stocks, people)[0] != food_slow(stocks, people):
            wrong += 1
print(f"300 random lists, every P from 1 to 40, against step 1: "
      f"{wrong} wrong")
```

```text
[10, 7, 3], 5 people: d = 3, 4 questions
[4, 4], 5 people: d = 1, 3 questions
[9], 1 people: d = 9, 3 questions
[50000, 30000, 20000], 20 people: d = 5,000, 16 questions
three stocks of 10^9, 3 people: d = 1,000,000,000, 29 questions
300 random lists, every P from 1 to 40, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the biggest d, so a search for the last
// yes. Ask the question the other way, so that the answers run no, ...,
// no, yes, ..., yes: "is it IMPOSSIBLE to feed P people with d packets
// each?" A bigger d feeds fewer people, so impossible stays impossible.
// The first yes is the first d that fails, and the answer is the d just
// before it (0 if even d = 1 fails). The candidate max(stocks) + 1 feeds
// nobody, so it is always a yes. Checked against step 1.
function impossible(stocks, people, d) {
  let fed = 0;
  for (const s of stocks) fed += Math.floor(s / d);
  return fed < people;
}

function foodHalving(stocks, people) {
  let lo = 1;
  let hi = Math.max(...stocks) + 1;
  let asked = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    asked += 1;
    if (impossible(stocks, people, mid)) hi = mid;
    else lo = mid + 1;
  }
  return [lo - 1, asked];
}

function foodSlow(stocks, people) {
  let d = 0;
  for (;;) {
    let fed = 0;
    for (const s of stocks) fed += Math.floor(s / (d + 1));
    if (fed < people) return d;
    d += 1;
  }
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
for (const [stocks, people] of [[[10, 7, 3], 5], [[4, 4], 5], [[9], 1]]) {
  const [d, asked] = foodHalving(stocks, people);
  console.log(`${show(stocks)}, ${people} people: d = ${d}, `
    + `${asked} questions`);
}

let [d, asked] = foodHalving([50000, 30000, 20000], 20);
console.log(`[50000, 30000, 20000], 20 people: d = ${comma(d)}, `
  + `${asked} questions`);
[d, asked] = foodHalving([10 ** 9, 10 ** 9, 10 ** 9], 3);
console.log(`three stocks of 10^9, 3 people: d = ${comma(d)}, `
  + `${asked} questions`);

let seed = 7;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const stocks = [];
  const size = 1 + (seed % 5);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    stocks.push(1 + (seed % 30));
  }
  for (let people = 1; people <= 40; people++) {
    if (foodHalving(stocks, people)[0] !== foodSlow(stocks, people)) {
      wrong += 1;
    }
  }
}
console.log("300 random lists, every P from 1 to 40, against step 1: "
  + `${wrong} wrong`);
```

```text
[10, 7, 3], 5 people: d = 3, 4 questions
[4, 4], 5 people: d = 1, 3 questions
[9], 1 people: d = 9, 3 questions
[50000, 30000, 20000], 20 people: d = 5,000, 16 questions
three stocks of 10^9, 3 people: d = 1,000,000,000, 29 questions
300 random lists, every P from 1 to 40, against step 1: 0 wrong
```

````

For stocks of 10⁹ each the answer takes **29 questions**. Checked against step 1 on 300 random lists and every P from 1 to 40: **0 wrong**. This is the shape of every "biggest minimum" problem: ask the impossible way, take the candidate before the first yes.

## Allocate Books: the smallest maximum

[Allocate Books](/practice/code/allocate-books/): the books are in a row, with their numbers of pages, and B students each read a block of books next to each other (every student gets at least one book). Return the smallest possible number of pages for the student who reads the **most**, or -1 if there are fewer books than students.

### By hand

Give the best way to cut `[12, 34, 67, 90]` for 2 students. How many ways are there to cut it?

<details>
<summary>Answer</summary>

There are 3 cuts: 12 | 34, 67, 90 (the more loaded student reads 191), 12, 34 | 67, 90 (157) and 12, 34, 67 | 90 (113). The best is the last, **113**.

</details>

### Step 1: the slow way

Try every way to cut the row into B blocks, and keep the best.

````carousel

```python
# Step 1, the slow way: Allocate Books. The books are in a row, with
# their numbers of pages, and B students each read a block of books next
# to each other (every student gets at least one). What is the smallest
# possible number of pages for the student who reads the most? Try every
# way to cut the row into B blocks, and keep the best.
def books_all_cuts(pages, b):
    n = len(pages)
    if b > n:
        return -1, 0
    ways = 0
    best = None

    def go(start, left, biggest):
        nonlocal ways, best
        if left == 1:
            ways += 1
            worst = max(biggest, sum(pages[start:]))
            if best is None or worst < best:
                best = worst
            return
        for end in range(start + 1, n - left + 2):
            go(end, left - 1, max(biggest, sum(pages[start:end])))

    go(0, b, 0)
    return best, ways


def comb(n, k):
    c = 1
    for i in range(1, k + 1):
        c = c * (n - k + i) // i
    return c


for pages, b in (([12, 34, 67, 90], 2), ([10, 20, 30, 40], 2),
                 ([5, 17, 100, 11], 4), ([5, 17], 3)):
    best, ways = books_all_cuts(pages, b)
    print(f"{pages}, {b} students: {best}, cuts: {ways}")

print(f"30 books, 15 students: {comb(29, 14):,} cuts")
```

```text
[12, 34, 67, 90], 2 students: 113, cuts: 3
[10, 20, 30, 40], 2 students: 60, cuts: 3
[5, 17, 100, 11], 4 students: 100, cuts: 1
[5, 17], 3 students: -1, cuts: 0
30 books, 15 students: 77,558,760 cuts
```

<!-- slide -->

```javascript
// Step 1, the slow way: Allocate Books. The books are in a row, with
// their numbers of pages, and B students each read a block of books next
// to each other (every student gets at least one). What is the smallest
// possible number of pages for the student who reads the most? Try every
// way to cut the row into B blocks, and keep the best.
function booksAllCuts(pages, b) {
  const n = pages.length;
  if (b > n) return [-1, 0];
  let ways = 0;
  let best = null;
  const total = (from, to) => {
    let sum = 0;
    for (let i = from; i < to; i++) sum += pages[i];
    return sum;
  };
  function go(start, left, biggest) {
    if (left === 1) {
      ways += 1;
      const worst = Math.max(biggest, total(start, n));
      if (best === null || worst < best) best = worst;
      return;
    }
    for (let end = start + 1; end <= n - left + 1; end++) {
      go(end, left - 1, Math.max(biggest, total(start, end)));
    }
  }
  go(0, b, 0);
  return [best, ways];
}

function comb(n, k) {
  let c = 1;
  for (let i = 1; i <= k; i++) c = Math.floor((c * (n - k + i)) / i);
  return c;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[12, 34, 67, 90], 2], [[10, 20, 30, 40], 2],
  [[5, 17, 100, 11], 4], [[5, 17], 3]];
for (const [pages, b] of cases) {
  const [best, ways] = booksAllCuts(pages, b);
  console.log(`${show(pages)}, ${b} students: ${best}, cuts: ${ways}`);
}

console.log(`30 books, 15 students: ${comma(comb(29, 14))} cuts`);
```

```text
[12, 34, 67, 90], 2 students: 113, cuts: 3
[10, 20, 30, 40], 2 students: 60, cuts: 3
[5, 17, 100, 11], 4 students: 100, cuts: 1
[5, 17], 3 students: -1, cuts: 0
30 books, 15 students: 77,558,760 cuts
```

````

For 4 books and 2 students it is 3 cuts, and for 30 books and 15 students **77,558,760** cuts. The number of ways to choose where to cut grows far too fast.

### Step 2: turn it round, with a limit

Instead of searching the cuts, pick a **limit x** for the pages of one student and ask: "are B students enough?" Reading the books in order, give each student books until the next one would go over x, then start the next student; count the students. This **greedy** cut needs the fewest students for the limit x. Why: if a cut ends the first student's block earlier than the greedy one does, moving that cut to the right keeps every block within the limit (the next block only gets shorter), so a student who stops early only leaves more work for the next ones. No limit can be below the biggest book, so try x = `max(pages)`, `max + 1`, ... and stop at the first limit that needs at most B students.

````carousel

```python
# Step 2: cutting every way is far too many. Turn it round: pick a LIMIT x
# for the pages of one student, and ask whether B students are enough.
# Reading the books in order, give each student books until the next one
# would go over x, then start the next student. That greedy cut needs the
# fewest students for the limit x (a student who stops early only leaves
# more for the next ones). No student can have a limit below the biggest
# book, so try x = max(pages), max + 1, ... and stop at the first limit
# that needs at most B students. Checked against step 1.
def students_needed(pages, x):
    students = 1
    load = 0
    for p in pages:
        if load + p > x:
            students += 1
            load = p
        else:
            load += p
    return students


def books_scan(pages, b):
    if b > len(pages):
        return -1, 0
    x = max(pages)
    tried = 1
    while students_needed(pages, x) > b:
        x += 1
        tried += 1
    return x, tried


def books_all_cuts(pages, b):
    n = len(pages)
    best = None

    def go(start, left, biggest):
        nonlocal best
        if left == 1:
            worst = max(biggest, sum(pages[start:]))
            best = worst if best is None else min(best, worst)
            return
        for end in range(start + 1, n - left + 2):
            go(end, left - 1, max(biggest, sum(pages[start:end])))

    go(0, b, 0)
    return best


pages = [12, 34, 67, 90]
for x in (100, 112, 113):
    print(f"{pages}, limit {x}: {students_needed(pages, x)} students")
x, tried = books_scan(pages, 2)
print(f"{pages}, 2 students: {x}, {tried} limits tried")

seed = 12345
big = []
for _ in range(300):
    seed = seed * 48271 % 2147483647
    big.append(1 + seed % 100)
x, tried = books_scan(big, 10)
print(f"300 books of up to 100 pages, 10 students: {x:,}, {tried:,} limits "
      f"tried, {tried * 300:,} looks")

seed = 3
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    pages = []
    for _ in range(1 + seed % 7):
        seed = (seed * 75 + 74) % 65537
        pages.append(1 + seed % 20)
    for b in range(1, len(pages) + 2):
        expected = books_all_cuts(pages, b) if b <= len(pages) else -1
        if books_scan(pages, b)[0] != expected:
            wrong += 1
print(f"300 random lists, every B, against step 1: {wrong} wrong")
```

```text
[12, 34, 67, 90], limit 100: 3 students
[12, 34, 67, 90], limit 112: 3 students
[12, 34, 67, 90], limit 113: 2 students
[12, 34, 67, 90], 2 students: 113, 24 limits tried
300 books of up to 100 pages, 10 students: 1,575, 1,476 limits tried, 442,800 looks
300 random lists, every B, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: cutting every way is far too many. Turn it round: pick a LIMIT x
// for the pages of one student, and ask whether B students are enough.
// Reading the books in order, give each student books until the next one
// would go over x, then start the next student. That greedy cut needs the
// fewest students for the limit x (a student who stops early only leaves
// more for the next ones). No student can have a limit below the biggest
// book, so try x = max(pages), max + 1, ... and stop at the first limit
// that needs at most B students. Checked against step 1.
function studentsNeeded(pages, x) {
  let students = 1;
  let load = 0;
  for (const p of pages) {
    if (load + p > x) {
      students += 1;
      load = p;
    } else {
      load += p;
    }
  }
  return students;
}

function booksScan(pages, b) {
  if (b > pages.length) return [-1, 0];
  let x = Math.max(...pages);
  let tried = 1;
  while (studentsNeeded(pages, x) > b) {
    x += 1;
    tried += 1;
  }
  return [x, tried];
}

function booksAllCuts(pages, b) {
  const n = pages.length;
  let best = null;
  const total = (from, to) => {
    let sum = 0;
    for (let i = from; i < to; i++) sum += pages[i];
    return sum;
  };
  function go(start, left, biggest) {
    if (left === 1) {
      const worst = Math.max(biggest, total(start, n));
      best = best === null ? worst : Math.min(best, worst);
      return;
    }
    for (let end = start + 1; end <= n - left + 1; end++) {
      go(end, left - 1, Math.max(biggest, total(start, end)));
    }
  }
  go(0, b, 0);
  return best;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
let pages = [12, 34, 67, 90];
for (const x of [100, 112, 113]) {
  console.log(`${show(pages)}, limit ${x}: `
    + `${studentsNeeded(pages, x)} students`);
}
let [x, tried] = booksScan(pages, 2);
console.log(`${show(pages)}, 2 students: ${x}, ${tried} limits tried`);

let seed = 12345;
const big = [];
for (let i = 0; i < 300; i++) {
  seed = (seed * 48271) % 2147483647;
  big.push(1 + (seed % 100));
}
[x, tried] = booksScan(big, 10);
console.log(`300 books of up to 100 pages, 10 students: ${comma(x)}, `
  + `${comma(tried)} limits tried, ${comma(tried * 300)} looks`);

seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  pages = [];
  const size = 1 + (seed % 7);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    pages.push(1 + (seed % 20));
  }
  for (let b = 1; b <= pages.length + 1; b++) {
    const expected = b <= pages.length ? booksAllCuts(pages, b) : -1;
    if (booksScan(pages, b)[0] !== expected) wrong += 1;
  }
}
console.log(`300 random lists, every B, against step 1: ${wrong} wrong`);
```

```text
[12, 34, 67, 90], limit 100: 3 students
[12, 34, 67, 90], limit 112: 3 students
[12, 34, 67, 90], limit 113: 2 students
[12, 34, 67, 90], 2 students: 113, 24 limits tried
300 books of up to 100 pages, 10 students: 1,575, 1,476 limits tried, 442,800 looks
300 random lists, every B, against step 1: 0 wrong
```

````

For `[12, 34, 67, 90]` the limit 100 needs 3 students (46, 67, 90), 112 still needs 3, and **113** needs 2: the answer is 113, after 24 limits tried. For 300 books of up to 100 pages and 10 students the answer is 1,575 after **1,476** limits, which is 442,800 looks. Checked against step 1 on 300 random lists and every B: **0 wrong**. The greedy check is the only new idea; the rest is the search you know.

### Step 3: halve over the limit

"Do B students suffice for the limit x?" answers no, ..., no, yes, ..., yes as x grows: a bigger limit never needs more students. So scanning x one by one is a search for the first yes, and halving finds it. The candidates run from `max(pages)` to `sum(pages)`: the first is the least a student can have to read, and the last, where one student reads everything, is always a yes.

<!-- play: split-check -->
````carousel

```python
# Step 3, the finished version: "do B students suffice for the limit x?"
# only turns from no to yes as x grows (a bigger limit never needs more
# students), so scanning x one by one is a search for the first yes. Halve
# instead. The candidates run from max(pages), where one big book may be
# alone, to sum(pages), where one student reads everything: the last one
# is always a yes. Each question is one greedy pass. Checked against
# step 2.
def students_needed(pages, x):
    students = 1
    load = 0
    for p in pages:
        if load + p > x:
            students += 1
            load = p
        else:
            load += p
    return students


def books_halving(pages, b):
    if b > len(pages):
        return -1, 0
    lo, hi = max(pages), sum(pages)
    asked = 0
    while lo < hi:
        mid = (lo + hi) // 2
        asked += 1
        if students_needed(pages, mid) <= b:
            hi = mid
        else:
            lo = mid + 1
    return lo, asked


def books_scan(pages, b):
    if b > len(pages):
        return -1
    x = max(pages)
    while students_needed(pages, x) > b:
        x += 1
    return x


pages = [12, 34, 67, 90]
x, asked = books_halving(pages, 2)
print(f"{pages}, 2 students: {x}, {asked} questions")
print(f"{pages}, 5 students: {books_halving(pages, 5)[0]}")

seed = 12345
big = []
for _ in range(300):
    seed = seed * 48271 % 2147483647
    big.append(1 + seed % 100)
x, asked = books_halving(big, 10)
print(f"300 books of up to 100 pages, 10 students: {x:,}, {asked} "
      f"questions, {asked * 300:,} looks")

seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    pages = []
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        pages.append(1 + seed % 30)
    for b in range(1, len(pages) + 2):
        if books_halving(pages, b)[0] != books_scan(pages, b):
            wrong += 1
print(f"300 random lists, every B, against step 2: {wrong} wrong")
```

```text
[12, 34, 67, 90], 2 students: 113, 7 questions
[12, 34, 67, 90], 5 students: -1
300 books of up to 100 pages, 10 students: 1,575, 14 questions, 4,200 looks
300 random lists, every B, against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: "do B students suffice for the limit x?"
// only turns from no to yes as x grows (a bigger limit never needs more
// students), so scanning x one by one is a search for the first yes. Halve
// instead. The candidates run from max(pages), where one big book may be
// alone, to sum(pages), where one student reads everything: the last one
// is always a yes. Each question is one greedy pass. Checked against
// step 2.
function studentsNeeded(pages, x) {
  let students = 1;
  let load = 0;
  for (const p of pages) {
    if (load + p > x) {
      students += 1;
      load = p;
    } else {
      load += p;
    }
  }
  return students;
}

function booksHalving(pages, b) {
  if (b > pages.length) return [-1, 0];
  let lo = Math.max(...pages);
  let hi = pages.reduce((sum, p) => sum + p, 0);
  let asked = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    asked += 1;
    if (studentsNeeded(pages, mid) <= b) hi = mid;
    else lo = mid + 1;
  }
  return [lo, asked];
}

function booksScan(pages, b) {
  if (b > pages.length) return -1;
  let x = Math.max(...pages);
  while (studentsNeeded(pages, x) > b) x += 1;
  return x;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
let pages = [12, 34, 67, 90];
let [x, asked] = booksHalving(pages, 2);
console.log(`${show(pages)}, 2 students: ${x}, ${asked} questions`);
console.log(`${show(pages)}, 5 students: ${booksHalving(pages, 5)[0]}`);

let seed = 12345;
const big = [];
for (let i = 0; i < 300; i++) {
  seed = (seed * 48271) % 2147483647;
  big.push(1 + (seed % 100));
}
[x, asked] = booksHalving(big, 10);
console.log(`300 books of up to 100 pages, 10 students: ${comma(x)}, `
  + `${asked} questions, ${comma(asked * 300)} looks`);

seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  pages = [];
  const size = 1 + (seed % 12);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    pages.push(1 + (seed % 30));
  }
  for (let b = 1; b <= pages.length + 1; b++) {
    if (booksHalving(pages, b)[0] !== booksScan(pages, b)) wrong += 1;
  }
}
console.log(`300 random lists, every B, against step 2: ${wrong} wrong`);
```

```text
[12, 34, 67, 90], 2 students: 113, 7 questions
[12, 34, 67, 90], 5 students: -1
300 books of up to 100 pages, 10 students: 1,575, 14 questions, 4,200 looks
300 random lists, every B, against step 2: 0 wrong
```

````

For the four books it takes **7 questions** (the scan took 24 and the cuts 3, but the cuts do not grow like this). For the 300 books it takes **14 questions** and **4,200 looks**, against 442,800 for step 2. Checked against step 2 on 300 random lists: **0 wrong**. With 5 students for 4 books the answer is -1.

## Painter's Partition Problem: the same, with two differences

[Painter's Partition Problem](/practice/code/painters-partition-problem/): the boards are in a row with their lengths, A painters each paint a block of boards next to each other, and painting one unit of length takes B time. The time for everything is the time of the painter with the most to paint. Return the smallest possible time, **modulo 10000003**. A painter may paint nothing.

### By hand

For `[1, 10]` with 2 painters and B = 5, what is the time? What if there were 10 painters?

<details>
<summary>Answer</summary>

Two painters: one takes the board of 1, the other the board of 10, so the longest block is 10 and the time is 10 × 5 = **50**. With 10 painters it is the same, **50**: a painter may paint nothing, and no block can be shorter than the longest board.

</details>

### Step 1: Allocate Books, as it is

It is Allocate Books with the boards as the books and the painters as the students, with two differences. There can be **more painters than boards**, so the check is "at most A painters" and the answer is never -1. And the answer is multiplied by B and taken modulo 10000003. Start with the scan upward.

````carousel

```python
# Step 1, the same scan with two changes: Painter's Partition. The boards
# are in a row with their lengths, A painters each paint a block of boards
# next to each other (a painter may paint nothing), and painting one unit
# of length takes B time. The time for everything is the time of the
# painter with the most to paint. Which is the smallest possible time,
# modulo 10000003? It is Allocate Books with the books being boards and
# two differences: there can be MORE painters than boards (the check is
# "at most A painters", never -1), and the answer is multiplied by B.
MOD = 10000003


def painters_needed(boards, x):
    painters = 1
    load = 0
    for length in boards:
        if load + length > x:
            painters += 1
            load = length
        else:
            load += length
    return painters


def paint_scan(a, b, boards):
    x = max(boards)
    tried = 1
    while painters_needed(boards, x) > a:
        x += 1
        tried += 1
    return x * b % MOD, x, tried


for a, b, boards in ((2, 5, [1, 10]), (2, 5, [10, 20, 30, 40]),
                     (10, 1, [10, 20, 30, 40]), (1, 3, [10, 20, 30, 40])):
    answer, x, tried = paint_scan(a, b, boards)
    print(f"A = {a}, B = {b}, {boards}: longest {x}, answer {answer}, "
          f"limits tried: {tried}")

seed = 12345
big = []
for _ in range(300):
    seed = seed * 48271 % 2147483647
    big.append(1 + seed % 100)
answer, x, tried = paint_scan(10, 1000000, big)
print(f"300 boards, A = 10, B = 1,000,000: longest {x:,}, "
      f"answer {answer:,}, "
      f"limits tried: {tried:,}")
```

```text
A = 2, B = 5, [1, 10]: longest 10, answer 50, limits tried: 1
A = 2, B = 5, [10, 20, 30, 40]: longest 60, answer 300, limits tried: 21
A = 10, B = 1, [10, 20, 30, 40]: longest 40, answer 40, limits tried: 1
A = 1, B = 3, [10, 20, 30, 40]: longest 100, answer 300, limits tried: 61
300 boards, A = 10, B = 1,000,000: longest 1,575, answer 4,999,529, limits tried: 1,476
```

<!-- slide -->

```javascript
// Step 1, the same scan with two changes: Painter's Partition. The boards
// are in a row with their lengths, A painters each paint a block of boards
// next to each other (a painter may paint nothing), and painting one unit
// of length takes B time. The time for everything is the time of the
// painter with the most to paint. Which is the smallest possible time,
// modulo 10000003? It is Allocate Books with the books being boards and
// two differences: there can be MORE painters than boards (the check is
// "at most A painters", never -1), and the answer is multiplied by B.
const MOD = 10000003;

function paintersNeeded(boards, x) {
  let painters = 1;
  let load = 0;
  for (const length of boards) {
    if (load + length > x) {
      painters += 1;
      load = length;
    } else {
      load += length;
    }
  }
  return painters;
}

function paintScan(a, b, boards) {
  let x = Math.max(...boards);
  let tried = 1;
  while (paintersNeeded(boards, x) > a) {
    x += 1;
    tried += 1;
  }
  return [(x * b) % MOD, x, tried];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[2, 5, [1, 10]], [2, 5, [10, 20, 30, 40]],
  [10, 1, [10, 20, 30, 40]], [1, 3, [10, 20, 30, 40]]];
for (const [a, b, boards] of cases) {
  const [answer, x, tried] = paintScan(a, b, boards);
  console.log(`A = ${a}, B = ${b}, ${show(boards)}: longest ${x}, `
    + `answer ${answer}, limits tried: ${tried}`);
}

let seed = 12345;
const big = [];
for (let i = 0; i < 300; i++) {
  seed = (seed * 48271) % 2147483647;
  big.push(1 + (seed % 100));
}
const [answer, x, tried] = paintScan(10, 1000000, big);
console.log(`300 boards, A = 10, B = 1,000,000: longest ${comma(x)}, `
  + `answer ${comma(answer)}, limits tried: ${comma(tried)}`);
```

```text
A = 2, B = 5, [1, 10]: longest 10, answer 50, limits tried: 1
A = 2, B = 5, [10, 20, 30, 40]: longest 60, answer 300, limits tried: 21
A = 10, B = 1, [10, 20, 30, 40]: longest 40, answer 40, limits tried: 1
A = 1, B = 3, [10, 20, 30, 40]: longest 100, answer 300, limits tried: 61
300 boards, A = 10, B = 1,000,000: longest 1,575, answer 4,999,529, limits tried: 1,476
```

````

For `[10, 20, 30, 40]` with 2 painters the longest block is 60 and the time 300 (21 limits tried); with 10 painters it is 40, the longest board, found at once; with 1 painter it is 100 (61 limits tried). The big case has 300 boards, 10 painters and B = 1,000,000: the longest block is 1,575 and the time 1,575,000,000, which is **4,999,529** modulo 10000003.

### Step 2: halve over the longest block

The same halving as Allocate Books, asking "do at most A painters suffice for the limit x?" over the candidates `max(boards)` to `sum(boards)`. Then the multiplier and the modulus go on the answer, **after** the search: the search needs the true length, and a modulus inside it would break the order of the candidates.

````carousel

```python
# Step 2, the finished version: the same halving as Allocate Books over
# the longest block x, from max(boards) to sum(boards), asking "do at most
# A painters suffice for the limit x?" (no, ..., no, yes, ..., yes). Then
# the multiplier and the modulus on the answer. The product is taken after
# the search: the search itself needs the true length. Checked against
# step 1 and against trying every way to cut into at most A blocks.
MOD = 10000003


def painters_needed(boards, x):
    painters = 1
    load = 0
    for length in boards:
        if load + length > x:
            painters += 1
            load = length
        else:
            load += length
    return painters


def paint_halving(a, b, boards):
    lo, hi = max(boards), sum(boards)
    asked = 0
    while lo < hi:
        mid = (lo + hi) // 2
        asked += 1
        if painters_needed(boards, mid) <= a:
            hi = mid
        else:
            lo = mid + 1
    return lo * b % MOD, lo, asked


def paint_scan(a, b, boards):
    x = max(boards)
    while painters_needed(boards, x) > a:
        x += 1
    return x * b % MOD


def all_cuts(boards, blocks):
    n = len(boards)
    best = None

    def go(start, left, biggest):
        nonlocal best
        if left == 1:
            worst = max(biggest, sum(boards[start:]))
            best = worst if best is None else min(best, worst)
            return
        for end in range(start + 1, n - left + 2):
            go(end, left - 1, max(biggest, sum(boards[start:end])))

    go(0, blocks, 0)
    return best


for a, b, boards in ((2, 5, [1, 10]), (2, 5, [10, 20, 30, 40]),
                     (10, 1, [10, 20, 30, 40]), (1, 3, [10, 20, 30, 40])):
    answer, x, asked = paint_halving(a, b, boards)
    print(f"A = {a}, B = {b}, {boards}: longest {x}, answer {answer}, "
          f"questions: {asked}")

seed = 12345
big = []
for _ in range(300):
    seed = seed * 48271 % 2147483647
    big.append(1 + seed % 100)
answer, x, asked = paint_halving(10, 1000000, big)
print(f"300 boards, A = 10, B = 1,000,000: longest {x:,}, "
      f"answer {answer:,}, "
      f"questions: {asked}")

seed = 7
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    boards = []
    for _ in range(1 + seed % 6):
        seed = (seed * 75 + 74) % 65537
        boards.append(1 + seed % 20)
    for a in range(1, len(boards) + 3):
        blocks = range(1, min(a, len(boards)) + 1)
        exact = min(all_cuts(boards, p) for p in blocks)
        got = paint_halving(a, 7, boards)
        if got[1] != exact or got[0] != paint_scan(a, 7, boards):
            wrong += 1
print(f"300 random lists, every A, against step 1 and all cuts: "
      f"{wrong} wrong")
```

```text
A = 2, B = 5, [1, 10]: longest 10, answer 50, questions: 1
A = 2, B = 5, [10, 20, 30, 40]: longest 60, answer 300, questions: 6
A = 10, B = 1, [10, 20, 30, 40]: longest 40, answer 40, questions: 6
A = 1, B = 3, [10, 20, 30, 40]: longest 100, answer 300, questions: 5
300 boards, A = 10, B = 1,000,000: longest 1,575, answer 4,999,529, questions: 14
300 random lists, every A, against step 1 and all cuts: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the same halving as Allocate Books over
// the longest block x, from max(boards) to sum(boards), asking "do at most
// A painters suffice for the limit x?" (no, ..., no, yes, ..., yes). Then
// the multiplier and the modulus on the answer. The product is taken after
// the search: the search itself needs the true length. Checked against
// step 1 and against trying every way to cut into at most A blocks.
const MOD = 10000003;

function paintersNeeded(boards, x) {
  let painters = 1;
  let load = 0;
  for (const length of boards) {
    if (load + length > x) {
      painters += 1;
      load = length;
    } else {
      load += length;
    }
  }
  return painters;
}

function paintHalving(a, b, boards) {
  let lo = Math.max(...boards);
  let hi = boards.reduce((sum, length) => sum + length, 0);
  let asked = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    asked += 1;
    if (paintersNeeded(boards, mid) <= a) hi = mid;
    else lo = mid + 1;
  }
  return [(lo * b) % MOD, lo, asked];
}

function paintScan(a, b, boards) {
  let x = Math.max(...boards);
  while (paintersNeeded(boards, x) > a) x += 1;
  return (x * b) % MOD;
}

function allCuts(boards, blocks) {
  const n = boards.length;
  let best = null;
  const total = (from, to) => {
    let sum = 0;
    for (let i = from; i < to; i++) sum += boards[i];
    return sum;
  };
  function go(start, left, biggest) {
    if (left === 1) {
      const worst = Math.max(biggest, total(start, n));
      best = best === null ? worst : Math.min(best, worst);
      return;
    }
    for (let end = start + 1; end <= n - left + 1; end++) {
      go(end, left - 1, Math.max(biggest, total(start, end)));
    }
  }
  go(0, blocks, 0);
  return best;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[2, 5, [1, 10]], [2, 5, [10, 20, 30, 40]],
  [10, 1, [10, 20, 30, 40]], [1, 3, [10, 20, 30, 40]]];
for (const [a, b, boards] of cases) {
  const [answer, x, asked] = paintHalving(a, b, boards);
  console.log(`A = ${a}, B = ${b}, ${show(boards)}: longest ${x}, `
    + `answer ${answer}, questions: ${asked}`);
}

let seed = 12345;
const big = [];
for (let i = 0; i < 300; i++) {
  seed = (seed * 48271) % 2147483647;
  big.push(1 + (seed % 100));
}
const [answer, x, asked] = paintHalving(10, 1000000, big);
console.log(`300 boards, A = 10, B = 1,000,000: longest ${comma(x)}, `
  + `answer ${comma(answer)}, questions: ${asked}`);

seed = 7;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const boards = [];
  const size = 1 + (seed % 6);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    boards.push(1 + (seed % 20));
  }
  for (let a = 1; a <= boards.length + 2; a++) {
    let exact = Infinity;
    for (let p = 1; p <= Math.min(a, boards.length); p++) {
      exact = Math.min(exact, allCuts(boards, p));
    }
    const got = paintHalving(a, 7, boards);
    if (got[1] !== exact || got[0] !== paintScan(a, 7, boards)) wrong += 1;
  }
}
console.log("300 random lists, every A, against step 1 and all cuts: "
  + `${wrong} wrong`);
```

```text
A = 2, B = 5, [1, 10]: longest 10, answer 50, questions: 1
A = 2, B = 5, [10, 20, 30, 40]: longest 60, answer 300, questions: 6
A = 10, B = 1, [10, 20, 30, 40]: longest 40, answer 40, questions: 6
A = 1, B = 3, [10, 20, 30, 40]: longest 100, answer 300, questions: 5
300 boards, A = 10, B = 1,000,000: longest 1,575, answer 4,999,529, questions: 14
300 random lists, every A, against step 1 and all cuts: 0 wrong
```

````

The same 1,575 and 4,999,529 after **14 questions** instead of 1,476. Checked against step 1 and against trying every way to cut the boards into at most A blocks, for 300 random lists and every A, with more painters than boards among them: **0 wrong**.

## Aggressive Cows: the biggest smallest distance

[Aggressive Cows](/practice/code/aggressive-cows/): stalls stand along a line at given positions, and C cows are put in C different stalls. Cows that are close fight, so the smallest distance between two cows should be as **big** as possible. Return that biggest smallest distance.

### By hand

The stalls are at 1, 2, 4, 8 and 9 and there are 3 cows. Give a good choice of stalls, and its smallest distance.

<details>
<summary>Answer</summary>

The stalls 1, 4 and 8: the distances are 3 and 4, so the smallest is **3**. No choice does better: 1, 4 and 9 gives 3 and 5, also 3; and 1, 8 and 9 has the distance 1. So the answer is **3**.

</details>

### Step 1: the slow way

Try every choice of C stalls and keep the best.

````carousel

```python
# Step 1, the slow way: Aggressive Cows. Stalls stand along a line at
# given positions, and C cows are put in C different stalls. Cows that
# are close fight, so we want the smallest distance between two cows to
# be as BIG as possible. Which is that biggest smallest distance? Try
# every choice of C stalls and keep the best.
def cows_all_choices(positions, c):
    stalls = sorted(positions)
    n = len(stalls)
    choices = 0
    best = 0

    def go(start, chosen):
        nonlocal choices, best
        if len(chosen) == c:
            choices += 1
            gap = min(chosen[i + 1] - chosen[i] for i in range(c - 1))
            best = max(best, gap)
            return
        for i in range(start, n - (c - len(chosen)) + 1):
            go(i + 1, chosen + [stalls[i]])

    go(0, [])
    return best, choices


def comb(n, k):
    ways = 1
    for i in range(1, k + 1):
        ways = ways * (n - k + i) // i
    return ways


for stalls, c in (([1, 2, 4, 8, 9], 3), ([5, 1, 9, 3], 2),
                  ([1, 2, 8, 4, 9], 5), ([10, 20, 30], 2)):
    best, choices = cows_all_choices(stalls, c)
    print(f"{stalls}, {c} cows: {best}, choices: {choices}")

print(f"40 stalls, 20 cows: {comb(40, 20):,} choices")
```

```text
[1, 2, 4, 8, 9], 3 cows: 3, choices: 10
[5, 1, 9, 3], 2 cows: 8, choices: 6
[1, 2, 8, 4, 9], 5 cows: 1, choices: 1
[10, 20, 30], 2 cows: 20, choices: 3
40 stalls, 20 cows: 137,846,528,820 choices
```

<!-- slide -->

```javascript
// Step 1, the slow way: Aggressive Cows. Stalls stand along a line at
// given positions, and C cows are put in C different stalls. Cows that
// are close fight, so we want the smallest distance between two cows to
// be as BIG as possible. Which is that biggest smallest distance? Try
// every choice of C stalls and keep the best.
function cowsAllChoices(positions, c) {
  const stalls = [...positions].sort((x, y) => x - y);
  const n = stalls.length;
  let choices = 0;
  let best = 0;
  function go(start, chosen) {
    if (chosen.length === c) {
      choices += 1;
      let gap = Infinity;
      for (let i = 0; i + 1 < c; i++) {
        gap = Math.min(gap, chosen[i + 1] - chosen[i]);
      }
      best = Math.max(best, gap);
      return;
    }
    for (let i = start; i <= n - (c - chosen.length); i++) {
      go(i + 1, chosen.concat([stalls[i]]));
    }
  }
  go(0, []);
  return [best, choices];
}

function comb(n, k) {
  let ways = 1;
  for (let i = 1; i <= k; i++) ways = Math.floor((ways * (n - k + i)) / i);
  return ways;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 2, 4, 8, 9], 3], [[5, 1, 9, 3], 2],
  [[1, 2, 8, 4, 9], 5], [[10, 20, 30], 2]];
for (const [stalls, c] of cases) {
  const [best, choices] = cowsAllChoices(stalls, c);
  console.log(`${show(stalls)}, ${c} cows: ${best}, choices: ${choices}`);
}

console.log(`40 stalls, 20 cows: ${comma(comb(40, 20))} choices`);
```

```text
[1, 2, 4, 8, 9], 3 cows: 3, choices: 10
[5, 1, 9, 3], 2 cows: 8, choices: 6
[1, 2, 8, 4, 9], 5 cows: 1, choices: 1
[10, 20, 30], 2 cows: 20, choices: 3
40 stalls, 20 cows: 137,846,528,820 choices
```

````

For 5 stalls and 3 cows it is 10 choices; for 40 stalls and 20 cows it is **137,846,528,820**.

### Step 2: turn it round, with a distance

Pick a **distance d** and ask: "do C cows fit with every two at least d apart?" Greedy: sort the stalls, put the first cow in the first stall, and then each next cow in the **first stall that is at least d beyond the last cow**. Leaving a stall earlier never helps (the next cow would only have less room), so this places the most cows for the distance d: if it places C, d is possible. A bigger d never places more cows, so try d = 1, 2, 3, ... and stop at the first distance that fails: the answer is the one before.

````carousel

```python
# Step 2: choosing among all the stalls is far too many. Turn it round:
# pick a DISTANCE d and ask whether C cows fit with every two at least d
# apart. Greedy: sort the stalls, put the first cow in the first stall,
# and then each next cow in the first stall that is at least d beyond the
# last cow. Leaving a stall earlier never helps, so this places the most
# cows for the distance d. If it places C, d is possible. A bigger d
# never places more cows, so try d = 1, 2, 3, ... and stop at the first
# distance that fails: the answer is the one before. Checked against
# step 1.
def cows_placed(stalls, d):
    placed = 1
    last = stalls[0]
    for position in stalls[1:]:
        if position - last >= d:
            placed += 1
            last = position
    return placed


def cows_scan(positions, c):
    stalls = sorted(positions)
    d = 1
    while cows_placed(stalls, d) >= c:
        d += 1
    return d - 1, d


def cows_all_choices(positions, c):
    stalls = sorted(positions)
    n = len(stalls)
    best = 0

    def go(start, chosen):
        nonlocal best
        if len(chosen) == c:
            best = max(best, min(chosen[i + 1] - chosen[i]
                                 for i in range(c - 1)))
            return
        for i in range(start, n - (c - len(chosen)) + 1):
            go(i + 1, chosen + [stalls[i]])

    go(0, [])
    return best


stalls = [1, 2, 4, 8, 9]
for d in (1, 2, 3, 4):
    print(f"{stalls}, distance {d}: {cows_placed(stalls, d)} cows placed")
best, tried = cows_scan(stalls, 3)
print(f"{stalls}, 3 cows: {best}, {tried} distances tried")

seed = 12345
positions = set()
while len(positions) < 500:
    seed = seed * 48271 % 2147483647
    positions.add(seed % 20000)
best, tried = cows_scan(list(positions), 20)
print(f"500 stalls in 0 to 19,999, 20 cows: {best:,}, {tried:,} distances "
      f"tried, {tried * 500:,} looks")

seed = 7
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    spots = set()
    while len(spots) < 2 + seed % 6:
        seed = (seed * 75 + 74) % 65537
        spots.add(seed % 40)
    for c in range(2, len(spots) + 1):
        if cows_scan(list(spots), c)[0] != cows_all_choices(list(spots), c):
            wrong += 1
print(f"300 random stall lists, every C, against step 1: {wrong} wrong")
```

```text
[1, 2, 4, 8, 9], distance 1: 5 cows placed
[1, 2, 4, 8, 9], distance 2: 3 cows placed
[1, 2, 4, 8, 9], distance 3: 3 cows placed
[1, 2, 4, 8, 9], distance 4: 2 cows placed
[1, 2, 4, 8, 9], 3 cows: 3, 4 distances tried
500 stalls in 0 to 19,999, 20 cows: 1,020, 1,021 distances tried, 510,500 looks
300 random stall lists, every C, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: choosing among all the stalls is far too many. Turn it round:
// pick a DISTANCE d and ask whether C cows fit with every two at least d
// apart. Greedy: sort the stalls, put the first cow in the first stall,
// and then each next cow in the first stall that is at least d beyond the
// last cow. Leaving a stall earlier never helps, so this places the most
// cows for the distance d. If it places C, d is possible. A bigger d
// never places more cows, so try d = 1, 2, 3, ... and stop at the first
// distance that fails: the answer is the one before. Checked against
// step 1.
function cowsPlaced(stalls, d) {
  let placed = 1;
  let last = stalls[0];
  for (let i = 1; i < stalls.length; i++) {
    if (stalls[i] - last >= d) {
      placed += 1;
      last = stalls[i];
    }
  }
  return placed;
}

function cowsScan(positions, c) {
  const stalls = [...positions].sort((x, y) => x - y);
  let d = 1;
  while (cowsPlaced(stalls, d) >= c) d += 1;
  return [d - 1, d];
}

function cowsAllChoices(positions, c) {
  const stalls = [...positions].sort((x, y) => x - y);
  const n = stalls.length;
  let best = 0;
  function go(start, chosen) {
    if (chosen.length === c) {
      let gap = Infinity;
      for (let i = 0; i + 1 < c; i++) {
        gap = Math.min(gap, chosen[i + 1] - chosen[i]);
      }
      best = Math.max(best, gap);
      return;
    }
    for (let i = start; i <= n - (c - chosen.length); i++) {
      go(i + 1, chosen.concat([stalls[i]]));
    }
  }
  go(0, []);
  return best;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const stalls = [1, 2, 4, 8, 9];
for (const d of [1, 2, 3, 4]) {
  console.log(`${show(stalls)}, distance ${d}: ${cowsPlaced(stalls, d)} `
    + "cows placed");
}
let [best, tried] = cowsScan(stalls, 3);
console.log(`${show(stalls)}, 3 cows: ${best}, ${tried} distances tried`);

let seed = 12345;
const positions = new Set();
while (positions.size < 500) {
  seed = (seed * 48271) % 2147483647;
  positions.add(seed % 20000);
}
[best, tried] = cowsScan([...positions], 20);
console.log(`500 stalls in 0 to 19,999, 20 cows: ${comma(best)}, `
  + `${comma(tried)} distances tried, ${comma(tried * 500)} looks`);

seed = 7;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const spots = new Set();
  const size = 2 + (seed % 6);
  while (spots.size < size) {
    seed = (seed * 75 + 74) % 65537;
    spots.add(seed % 40);
  }
  for (let c = 2; c <= spots.size; c++) {
    const got = cowsScan([...spots], c)[0];
    if (got !== cowsAllChoices([...spots], c)) wrong += 1;
  }
}
console.log("300 random stall lists, every C, against step 1: "
  + `${wrong} wrong`);
```

```text
[1, 2, 4, 8, 9], distance 1: 5 cows placed
[1, 2, 4, 8, 9], distance 2: 3 cows placed
[1, 2, 4, 8, 9], distance 3: 3 cows placed
[1, 2, 4, 8, 9], distance 4: 2 cows placed
[1, 2, 4, 8, 9], 3 cows: 3, 4 distances tried
500 stalls in 0 to 19,999, 20 cows: 1,020, 1,021 distances tried, 510,500 looks
300 random stall lists, every C, against step 1: 0 wrong
```

````

For the five stalls the distances 1, 2, 3 and 4 place 5, 3, 3 and 2 cows, so with 3 cows the answer is 3 (4 distances tried). For 500 stalls in 0 to 19,999 and 20 cows the answer is 1,020 after **1,021** distances, 510,500 looks. Checked against step 1 on 300 random lists and every C: **0 wrong**.

### Step 3: halve over the distance

"Can C cows keep the distance d?" answers yes, ..., yes, no, ..., no: the **biggest minimum** kind, so ask it the impossible way, as in Food Packets Distribution, and halve for the first d that fails. The candidates run from 1 to `(last stall - first stall) // (C - 1) + 1`, a distance no C cows can keep, so the last candidate is always a yes.

````carousel

```python
# Step 3, the finished version: "can C cows keep a distance d?" answers
# yes, ..., yes, no, ..., no as d grows, so halve for the first d that
# fails; the answer is the one before it. This is the biggest-minimum
# kind: the question is asked the "impossible" way, so that the answers
# run no, then yes, as in Food Packets Distribution. The candidates run
# from 1 to (last stall - first stall) // (C - 1) + 1, a distance no C
# cows can keep, so the last candidate is always a yes. Checked against
# step 2.
def cows_placed(stalls, d):
    placed = 1
    last = stalls[0]
    for position in stalls[1:]:
        if position - last >= d:
            placed += 1
            last = position
    return placed


def cows_halving(positions, c):
    stalls = sorted(positions)
    lo, hi = 1, (stalls[-1] - stalls[0]) // (c - 1) + 1
    asked = 0
    while lo < hi:
        mid = (lo + hi) // 2
        asked += 1
        if cows_placed(stalls, mid) < c:
            hi = mid
        else:
            lo = mid + 1
    return lo - 1, asked


def cows_scan(positions, c):
    stalls = sorted(positions)
    d = 1
    while cows_placed(stalls, d) >= c:
        d += 1
    return d - 1


print(f"[1, 2, 4, 8, 9], 3 cows: {cows_halving([1, 2, 4, 8, 9], 3)[0]}, "
      f"{cows_halving([1, 2, 4, 8, 9], 3)[1]} questions")

seed = 12345
positions = set()
while len(positions) < 500:
    seed = seed * 48271 % 2147483647
    positions.add(seed % 20000)
best, asked = cows_halving(list(positions), 20)
print(f"500 stalls in 0 to 19,999, 20 cows: {best:,}, {asked} questions, "
      f"{asked * 500:,} looks")

seed = 10**9
spread = set()
while len(spread) < 2000:
    seed = seed * 48271 % 2147483647
    spread.add(seed % 10**9)
best, asked = cows_halving(list(spread), 100)
print(f"2,000 stalls in 0 to 10^9, 100 cows: {best:,}, {asked} questions")

seed = 11
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    spots = set()
    while len(spots) < 2 + seed % 12:
        seed = (seed * 75 + 74) % 65537
        spots.add(seed % 60)
    for c in range(2, len(spots) + 1):
        if cows_halving(list(spots), c)[0] != cows_scan(list(spots), c):
            wrong += 1
print(f"300 random stall lists, every C, against step 2: {wrong} wrong")
```

```text
[1, 2, 4, 8, 9], 3 cows: 3, 2 questions
500 stalls in 0 to 19,999, 20 cows: 1,020, 10 questions, 5,000 looks
2,000 stalls in 0 to 10^9, 100 cows: 9,658,446, 23 questions
300 random stall lists, every C, against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: "can C cows keep a distance d?" answers
// yes, ..., yes, no, ..., no as d grows, so halve for the first d that
// fails; the answer is the one before it. This is the biggest-minimum
// kind: the question is asked the "impossible" way, so that the answers
// run no, then yes, as in Food Packets Distribution. The candidates run
// from 1 to (last stall - first stall) // (C - 1) + 1, a distance no C
// cows can keep, so the last candidate is always a yes. Checked against
// step 2.
function cowsPlaced(stalls, d) {
  let placed = 1;
  let last = stalls[0];
  for (let i = 1; i < stalls.length; i++) {
    if (stalls[i] - last >= d) {
      placed += 1;
      last = stalls[i];
    }
  }
  return placed;
}

function cowsHalving(positions, c) {
  const stalls = [...positions].sort((x, y) => x - y);
  let lo = 1;
  const span = stalls[stalls.length - 1] - stalls[0];
  let hi = Math.floor(span / (c - 1)) + 1;
  let asked = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    asked += 1;
    if (cowsPlaced(stalls, mid) < c) hi = mid;
    else lo = mid + 1;
  }
  return [lo - 1, asked];
}

function cowsScan(positions, c) {
  const stalls = [...positions].sort((x, y) => x - y);
  let d = 1;
  while (cowsPlaced(stalls, d) >= c) d += 1;
  return d - 1;
}

const comma = (n) => n.toLocaleString("en-US");
const small = cowsHalving([1, 2, 4, 8, 9], 3);
console.log(`[1, 2, 4, 8, 9], 3 cows: ${small[0]}, ${small[1]} questions`);

let seed = 12345;
const positions = new Set();
while (positions.size < 500) {
  seed = (seed * 48271) % 2147483647;
  positions.add(seed % 20000);
}
let [best, asked] = cowsHalving([...positions], 20);
console.log(`500 stalls in 0 to 19,999, 20 cows: ${comma(best)}, `
  + `${asked} questions, ${comma(asked * 500)} looks`);

seed = 10 ** 9;
const spread = new Set();
while (spread.size < 2000) {
  seed = (seed * 48271) % 2147483647;
  spread.add(seed % 10 ** 9);
}
[best, asked] = cowsHalving([...spread], 100);
console.log(`2,000 stalls in 0 to 10^9, 100 cows: ${comma(best)}, `
  + `${asked} questions`);

seed = 11;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const spots = new Set();
  const size = 2 + (seed % 12);
  while (spots.size < size) {
    seed = (seed * 75 + 74) % 65537;
    spots.add(seed % 60);
  }
  for (let c = 2; c <= spots.size; c++) {
    const got = cowsHalving([...spots], c)[0];
    if (got !== cowsScan([...spots], c)) wrong += 1;
  }
}
console.log("300 random stall lists, every C, against step 2: "
  + `${wrong} wrong`);
```

```text
[1, 2, 4, 8, 9], 3 cows: 3, 2 questions
500 stalls in 0 to 19,999, 20 cows: 1,020, 10 questions, 5,000 looks
2,000 stalls in 0 to 10^9, 100 cows: 9,658,446, 23 questions
300 random stall lists, every C, against step 2: 0 wrong
```

````

For the 500 stalls it takes **10 questions**, 5,000 looks, for the same 1,020. For 2,000 stalls spread over 0 to 10⁹ and 100 cows the answer 9,658,446 takes **23 questions**, where trying every distance could take millions of passes. Checked against step 2 on 300 random lists: **0 wrong**.

## The day's problems

- **Painter's Partition Problem**: the smallest longest block, times B, modulo 10000003; new today. [Solve it](/practice/code/painters-partition-problem/).
- **Allocate Books**: the smallest limit on one student's pages; new today. [Solve it](/practice/code/allocate-books/).
- **Food Packets Distribution**: the biggest d, asked the impossible way; new today. [Solve it](/practice/code/food-packets-distribution/).
- **Aggressive Cows**: the biggest smallest distance; new today, the classic of the family. [Solve it](/practice/code/aggressive-cows/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| "minimise the largest ..." (a block, a load, a time) | the least limit x for which a greedy pass fits: the first yes | log2(range) passes |
| "maximise the smallest ..." (a distance, a share) | the first limit that fails, minus one: ask "impossible?" | log2(range) passes |
| split a row into B contiguous blocks | the greedy cut: fill a block until the next item goes over x | n per pass |
| place C items far apart on a line | the greedy placement: the first stall at least d beyond the last | n per pass |
| the number of workers can exceed the items | "at most A workers" in the check, never -1 | the same |
| the answer needs a product or a modulus | take it after the search | the same |

## A recipe

1. **Say what is minimised or maximised** and name the limit: a pages limit, a distance, a share.
2. **Write the yes/no question** "is x possible?" and the one greedy pass that answers it.
3. **Check that it turns once** as x grows (a bigger limit never needs more students; a bigger distance never fits more cows).
4. **Choose the form:** a minimum of a maximum asks "possible?" and takes the first yes; a maximum of a minimum asks "impossible?" and takes the candidate before the first yes.
5. **Choose the ends:** the smallest limit that can work (the biggest item) and one that surely does or surely fails (the sum, or a distance no cows can keep).
6. **Check the fast version against the slow one** on many small random inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The two kinds | minimise a maximum: the first yes of "possible?"; maximise a minimum: the candidate before the first yes of "impossible?" | one loop for both: the answer is off by one in one of them |
| The low end of the limit (books) | `max(pages)`: no student can read less than the biggest book | 0 or 1: a limit below a single book cannot be kept by anyone |
| The high end (books) | `sum(pages)`: one student reads everything, always a yes | an end that may be a no |
| More students than books | -1 for Allocate Books (every student must read a book) | -1 for Painter's Partition: painters may paint nothing |
| The greedy cut | start a new student when `load + p > x`, with the load set to `p` | resetting the load to 0 and dropping the book |
| The multiplier and the modulus (painters) | after the search, on the true longest block | inside the search: the order of the candidates breaks |
| Cows | sort the stalls first; the first cow goes in the first stall | the stalls in the order they were given |
| The distance check | `position - last >= d` | `> d`: a distance of exactly d is allowed |
| Greedy that is not obviously right | the exchange argument: moving a cut or a cow earlier or later never makes the rest worse | trusting that it looks natural |

## Cheat sheet

| When you see | Think |
|---|---|
| "minimise the maximum", "split into B parts" | binary search the limit; greedy cut; first yes |
| "maximise the minimum", "place C ... far apart" | binary search the limit; greedy placement; candidate before the first yes |
| "at least one item each, B students" | -1 when there are fewer items than students |
| "workers may be idle" | the check is "at most A workers" |
| "modulo ... of the answer" | after the search |
| "how many ... fit with x" is a count that only falls (or only grows) | the question turns once: halve |

```mermaid
flowchart TD
  Q["Minimise a maximum or<br>maximise a minimum"] --> L["Name the limit x"]
  L --> G["One greedy pass:<br>is x possible?"]
  G --> T{"Which kind?"}
  T -->|"minimise a maximum"| A["First yes of 'possible?'<br>= the answer"]
  T -->|"maximise a minimum"| B["First yes of 'impossible?'<br>minus one = the answer"]
```

## Real-world examples

- **Splitting work evenly.** Cutting a long job of tasks in order (frames of a video, pages to print, files to compress) among B machines so that the slowest finishes as early as possible is Allocate Books: the limit is the time of the slowest machine, and the greedy cut fills a machine until the next task would pass it.
- **Spreading things out.** Placing C radio stations or sensors along a road with given possible sites so that the closest two are as far apart as possible is Aggressive Cows.
- **Fair shares from stock.** Dividing stocks of material into the biggest equal pieces that still give enough of them (cutting cables or ribbons into pieces of the same length) is Food Packets Distribution: the biggest piece length for which the pieces add up to enough.
- **Capacity planning.** "What is the smallest size of a delivery truck that moves all the parcels, in order, in D days?" has the limit as the truck's capacity and a greedy pass filling each day.
- **Optimisation by decision.** The idea behind all of these is general: an optimisation problem ("find the least x") has a decision version ("is there a solution with value at most x?"), and answering the decision version for a few values finds the optimum.

## Practice

### 1. By hand

For the books `[12, 34, 67, 90]` and the limit 100, how does the greedy cut go, and how many students does it need?

<details>
<summary>Answer</summary>

The first student reads 12 and 34 (46 pages); adding 67 would make 113, over 100, so the second student starts with 67 (adding 90 would make 157): the third student reads 90. **3 students.** The limit 100 is too small for 2 students.

</details>

### 2. The two kinds

Food Packets Distribution asks for the biggest d and Allocate Books for the smallest limit. Which one takes the candidate before the first yes, and why?

<details>
<summary>Answer</summary>

**Food Packets Distribution.** "Can P people be fed with d each?" answers yes, ..., no, so the biggest d is the last yes; asking "is it impossible?" turns it into no, ..., yes, and the answer is the candidate before the first yes. Allocate Books asks "are B students enough for the limit?", which answers no, ..., yes, and the first yes is the answer.

</details>

### 3. The cows

For the stalls 1, 2, 4, 8, 9 and the distance 3, which stalls does the greedy use? And for the distance 4?

<details>
<summary>Answer</summary>

Distance 3: the cows go to 1, then the first stall at least 3 beyond it, **4**, then the first at least 3 beyond that, **8**: 3 cows (the stall 9 is only 1 beyond 8). Distance 4: 1, then the first stall at least 4 beyond, **8**, then none (9 is 1 beyond): 2 cows.

</details>

### 4. The food

For the stocks `[10, 7, 3]` and 5 people, which d does the halving try first, between 1 and 11?

<details>
<summary>Answer</summary>

`lo = 1`, `hi = 11`: `mid = 6`. Is it impossible to feed 5 people with 6 packets each? The stocks feed 1 + 1 + 0 = 2 people: yes, impossible, so `hi = 6`. Next `mid = 3` (6 people: not impossible, `lo = 4`), then `mid = 5` (2 + 1 + 0 = 3: impossible, `hi = 5`), then `mid = 4` (3: impossible, `hi = 4`). `lo = hi = 4` is the first yes, so the answer is **3**, after 4 questions.

</details>

### 5. The painters

For the boards `[10, 20, 30, 40]` with 3 painters and B = 2, what is the time, and why does the limit 40 work?

<details>
<summary>Answer</summary>

The best cut is `10, 20 | 30 | 40`, with the longest block 40, so the time is 40 × 2 = **80**. The limit 40 works because the greedy cut gives 10 + 20 = 30 to the first painter (adding 30 would make 60), 30 to the second (adding 40 would make 70) and 40 to the third: 3 painters.

</details>

### 6. Fewer books than students

What does Allocate Books return for the books `[5, 17]` and 3 students, and what does Painter's Partition return for the boards `[5, 17]` and 3 painters with B = 1?

<details>
<summary>Answer</summary>

Allocate Books returns **-1**: every student must read at least one book and there are only 2. Painter's Partition returns **17**: a painter may paint nothing, so the longest block is the longest board.

</details>

### 7. The end of the range

Why does the search of Allocate Books start the candidates at `max(pages)` and not at 0?

<details>
<summary>Answer</summary>

A limit below the biggest book cannot be kept by anyone: whoever gets that book already reads more than the limit. Those limits are not "too small to be enough", they are impossible, and the greedy pass cannot report them (it would have to give a book to a student who goes over). Starting at `max(pages)` leaves out only limits that no cut can keep.

</details>

### 8. Find the bug

A greedy cut for Allocate Books does `if load + p > x: students += 1; load = 0` (the load is set to 0 and the book is dropped). What does it count for `[12, 34, 67, 90]` and the limit 100?

<details>
<summary>Answer</summary>

12 and 34 make 46; 67 would make 113, so a new student starts and the load becomes **0**, without the 67; then 90 gives 90. It counts **2 students**, but the right answer is 3: the 67 was never given to anyone. The load has to become `p`.

</details>

## Project: a binary search lab

1. Write Allocate Books and check it against trying every cut for all lists of up to 8 books of 1 to 6 pages and every number of students.
2. Count the questions Allocate Books needs for 100,000 books of up to 10⁴ pages, and check that it is about log2(sum of the pages).
3. Write Aggressive Cows and check it against trying every choice of stalls for all sets of up to 8 stalls in 0 to 12.
4. Write "split an array into B parts to minimise the largest sum" for **negative** numbers too, and say what breaks in the greedy cut.
5. Write the smallest truck capacity that moves parcels in order in D days, and check it against Allocate Books.
6. A challenge: the **smallest** largest sum is Allocate Books. What is the problem "split into B blocks to **maximise** the smallest block sum", and which kind (first yes or the candidate before it) is it?
7. Count the questions Aggressive Cows needs for 100,000 stalls in 0 to 10⁹ and 100 cows, and check that it is about log2 of the biggest possible distance.
8. A challenge: find a case where the greedy for Allocate Books is wrong if the books may be taken **out of order**, and say why the problem needs the order.

## Interview questions

> [!interview] "Split an array into B contiguous parts to minimise the largest part sum."
> Binary search the limit x on a part's sum: a greedy pass fills a part until the next item would go over x, then starts a new part, and counts the parts. The question "are B parts enough?" answers no, ..., yes as x grows, so the answer is the first yes, between the biggest item and the total. O(n log(sum)) time and O(1) memory. The greedy is right because ending a part earlier never helps: the next part would only get more.

> [!interview] "Place C cows in stalls so that the minimum distance between two is as large as possible."
> Sort the stalls and binary search the distance d. A greedy pass puts a cow in the first stall, then each next cow in the first stall at least d beyond the last, and counts them; d is possible if C fit. Possible turns to impossible as d grows, so ask "impossible?" and take the candidate before the first yes, or search for the last yes. O(n log n + n log(range)).

> [!interview] "How is Painter's Partition different from Allocate Books?"
> Painters may paint nothing (more painters than boards is fine), so the check is "at most A painters" and no answer is -1; and the time is the longest block times the time per unit, taken modulo 10000003 after the search. In Allocate Books every student must read at least one book, so it returns -1 when there are fewer books than students.

> [!interview] "When does binary search on the answer apply?"
> When the answer is a number in a known range and a yes/no question about a candidate turns from no to yes only once as the candidate grows, with a test that is cheap to run. Optimisation problems have a decision version ("is there a solution with value at most x?"), and a greedy pass often answers it. The cost is log2(range) tests.

> [!interview] "Why is the greedy cut right for Allocate Books?"
> An exchange argument: take any valid cut for the limit x. If its first part ends earlier than the greedy part would, move the end of the first part to the right as far as the limit allows; the next part only gets shorter, so it still fits. Repeating this for each part turns the cut into the greedy one without using more parts, so the greedy needs the fewest.

> [!interview] "Divide stocks of cable into the longest equal pieces so that there are at least P pieces."
> Binary search the length d of a piece: the number of pieces is the sum of `s // d`, which falls as d grows. Ask "are there fewer than P pieces?" (no, ..., yes) and take the candidate before the first yes. The range is 1 to the biggest stock + 1.

## Quiz

1. "Split the books among B students to minimise the pages of the one who reads the most" is solved by
   - A) a sort of the books
   - B) binary search on the limit, with a greedy pass as the test
   - C) a count of the books
   - D) dynamic programming only
2. The greedy cut for the limit x does what when the next book would go over x?
   - A) Skips the book
   - B) Starts the next student with that book
   - C) Gives the book to the first student
   - D) Stops
3. Why does the search for Allocate Books start the candidates at the biggest book?
   - A) No limit below it can be kept by the student who gets that book
   - B) The biggest book is always alone
   - C) To make the search faster
   - D) It is the average
4. For which problem is the answer the candidate before the first yes?
   - A) Allocate Books
   - B) Food Packets Distribution
   - C) Matrix Search
   - D) Binary Search 1's insert position
5. Painter's Partition returns the time modulo 10000003. When is the modulus taken?
   - A) Inside the search, on every limit
   - B) On the length of each board
   - C) After the search, on the answer
   - D) On the number of painters
6. How many cows does the greedy place in the stalls 1, 2, 4, 8, 9 for the distance 4?
   - A) 3
   - B) 2
   - C) 5
   - D) 1

<details>
<summary>Show Answer Key</summary>

1. **B**: the limit is searched, and a greedy pass says whether B students are enough for it.
2. **B**: the next student starts with that book, whose pages become the new load.
3. **A**: a limit below the biggest book is a no for sure.
4. **B**: it asks for the biggest d, so it asks "impossible?" and takes the candidate before the first yes.
5. **C**: the search needs the true length; the product and the modulus go on the answer.
6. **B**: the cows go to the stalls 1 and 8; the stall 9 is only 1 beyond 8.

</details>

For more practice, take the full quiz set [Binary Search 3: the greedy check, books, painters, cows and food packets](/practice/quiz/binary-search-3-the-greedy-check-books-painters-cows-and-food-packets/) (16 questions).

## Glossary

- **Minimise a maximum:** finding the least limit x such that something can be done with every part at most x, such as the pages of the busiest student.
- **Maximise a minimum:** finding the biggest d such that something can be done with every part at least d, such as the closest two cows.
- **Greedy pass:** a pass over the input that makes the locally best choice at each step and never goes back, used here to answer "is x possible?".
- **Exchange argument:** a proof that a greedy choice is right by showing that any other solution can be changed into the greedy one without getting worse.
- **Decision version:** the yes/no form of an optimisation problem: "is there a solution with value at most x?".
- **Feasible:** a limit for which the greedy pass says the split or the placement can be done.
- **Contiguous block:** a run of items next to each other in the row, in their original order.
- **Modulo:** the remainder after dividing by a fixed number, such as 10000003.

## Practice problems for this lecture

The problem map sets 3 coding problems for this lecture's day, and the lecture adds the classic Aggressive Cows. All four are new on the site:

| Problem | Level | |
|---|---|---|
| Painter's Partition Problem: the same as the books, with a multiplier | Intermediate | [Solve it now](/practice/code/painters-partition-problem/) |
| Allocate Books: the smallest limit on one student's pages | Intermediate | [Solve it now](/practice/code/allocate-books/) |
| Food Packets Distribution: the biggest d | Intermediate | [Solve it now](/practice/code/food-packets-distribution/) |
| Aggressive Cows: the biggest smallest distance | Intermediate | [Solve it now](/practice/code/aggressive-cows/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Binary Search 3: the greedy check, books, painters, cows and food packets](/practice/quiz/binary-search-3-the-greedy-check-books-painters-cows-and-food-packets/) (16 questions).

## Go deeper on the site

- [Binary Search 2](../02-binary-search-2/README.md): binary search on the answer, with a formula, a window or a count as the test
- [Binary Search 1](../01-binary-search-1/README.md): halving a sorted list and the loop for the first yes
- [Sorting 1](../../04-advanced-dsa-1/12-sorting-1/README.md): sorted lists, which the stalls of Aggressive Cows must be
- The [problem map](/practice/problem-map/#lecture-47): this lecture's place in the program

## Further reading & sources

- [Decision problem](https://en.wikipedia.org/wiki/Decision_problem) (Wikipedia) - optimization and function problems are often turned into decision problems by asking whether the output is equal to or at most a given value, and in many cases the original optimization problem can be solved by solving its decision version: the idea behind searching the answer with a yes/no test.
- [Optimization problem](https://en.wikipedia.org/wiki/Optimization_problem) (Wikipedia) - each combinatorial optimization problem has a corresponding decision problem that asks whether there is a feasible solution for some particular measure, for example a path that uses 10 or fewer edges.
- [Greedy algorithm](https://en.wikipedia.org/wiki/Greedy_algorithm) (Wikipedia) - a greedy algorithm makes the locally optimal choice and does not reconsider past choices; there is no complete characterisation of when it is optimal, and the exchange argument proves it by showing that any other solution can be changed into the greedy one without getting worse.

## Next
