# Hashing 1

<!-- hero: hashing -->
**Track 05: Advanced DSA 2 · Lecture 49 of 182 · Day 50** · Prerequisites: [Introduction to Hashing](../../03-problem-solving-foundations-2/03-introduction-to-hashing/README.md) (lecture 19): sets, maps, counting and a running total seen twice; [More Problems on Hashing](../../03-problem-solving-foundations-2/04-more-problems-on-hashing/README.md) (lecture 20): choosing the key, pairs, a table that stores a rank; [Strings](../../03-problem-solving-foundations-2/05-strings/README.md) (lecture 21): letters and words

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/05-hashing-1.pdf) (6 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **The pattern of every hashing problem:** a table lets one look-up replace a search, and the whole job is choosing the **key**: the value itself, a place in an order, the sorted letters of a word, a running total. Say what the key is before you write a loop.
> 2. **Sort Array in given Order:** where a number goes depends on which number it is, so count each number once and walk the order, writing each counted number as often as it was counted and deleting it from the table; what is left is written smallest first. 101,000 looks for 100,000 numbers and an order of 1,000, where picking items out once per number of the order takes up to 100,000,000.
> 3. **Group Anagrams:** the key is something every anagram of a word shares: its sorted letters, or the counts of its 26 letters. Comparing every word with every group took 103,776 comparisons for 2,000 words; one look-up per word groups 100,000 words. Join the counts with a separator, or two different words can get one key.
> 4. **Equal 0s and 1s:** write every 0 as -1, and the longest run with as many 0s as 1s is the longest run that adds up to 0: two equal running totals as far apart as possible, with the first place of each total in a table. 2,001,000 looks for 2,000 bits become one pass.
> 5. **What you already know:** seven of the day's eight problems were taught in lectures 19 and 20 (longest consecutive run, shortest gap between equal numbers, zero-sum runs, distinct numbers in a window, a colorful number, a palindrome by rearranging). They are listed with the idea that solves each, so you can tell which key a new problem wants.

## Roadmap

Lectures 19 and 20 showed what a hash table does: it answers "have I seen this?" and "how many times?" in one look. This lecture is about the **step before the table**: deciding what goes in it. A key that says "which number", "which group" or "which running total" turns a problem over all pairs into one pass. The slow way is always written first, with its looks counted; then **one change at a time**, each version checked against the one before on random inputs.

The map lists eight problems for this day. Seven of them (Longest Consecutive Sequence, Shaggy and distances, Sub-array with 0 sum, Largest Continuous Sequence Zero Sum, Distinct Numbers in Window, Colorful Number and Check Palindrome - II) were already taught in lectures 19 and 20 and are on the site, so this lecture does not teach them again: it lists them, with the key each one uses. The new one is [Sort Array in given Order](/practice/code/sort-array-in-given-order/). The lecture adds two ladders on the same theme: [Group Anagrams](/practice/code/group-anagrams/), which is on the site already, and a new problem, [Longest run with equal 0s and 1s](/practice/code/longest-equal-zeros-and-ones/), that turns a count of two values into the zero-sum run of lecture 19.

After this lecture you will be able to:

- name the key of a hashing problem and say what a look-up on it answers
- sort a list by the order of another list with a table of counts, and with a sort key
- group items that share a hidden property (anagrams) by a key made of that property
- build a key from counts safely, and say when two different items would get one key
- change a count of two kinds of item into a zero-sum run

> [!key] A hashing problem is solved by its key: the value, a place in an order, the sorted letters or letter counts of a word, a running total. Counting every item once into a table makes the order of the input stop mattering, so a list can be sorted by another list's order in one pass over each; a key every anagram shares groups words in one look-up each; and writing 0 as -1 turns "as many 0s as 1s" into "adds up to 0", which two equal running totals find. A key built from several numbers needs a separator, or two different items can collide.

## A puzzle: the shirts

A teacher wants the class lined up in the order of the colours on a card: red, blue, green. Twenty children come in wearing shirts of different colours, in a mess. One way: for red, look at every child and pick out the ones in red, then for blue look at every child again, then green: three passes over twenty children. The quicker way: write down **how many** wear each colour (one pass), then call out "red, red, red, blue, blue, green, ..." from the card, as often as each colour was counted. The children's order in the mess no longer matters, only the colour; and a colour that nobody wears is called out zero times. That is the first problem of the day.

## Sort Array in given Order: a table of counts

[Sort Array in given Order](/practice/code/sort-array-in-given-order/): two lists, `a` with repeats and `b` with different numbers. Return `a` with the numbers that are in `b` first, **in the order of `b`** (each as often as it appears in `a`), then the numbers that are not in `b`, **smallest first**.

### By hand

Sort `[4, 1, 4, 7, 2]` by the order `[7, 4]`.

<details>
<summary>Answer</summary>

**`[7, 4, 4, 1, 2]`**: the 7 first (once), then the 4s (twice), then what is not in the order, smallest first: 1, 2.

</details>

### Step 1: the slow way

For every number of `b`, go through what is left of `a` and pick its items out; then sort the rest.

````carousel

```python
# Put the items of a in the order of b; the items that are not in b come
# last, smallest first. For each value of b, pick its items out of a.
def by_order_slow(a, b):
    left = list(a)
    out = []
    looks = 0
    for x in b:
        keep = []
        for y in left:
            looks += 1
            if y == x:
                out.append(y)
            else:
                keep.append(y)
        left = keep
    return out + sorted(left), looks


out, looks = by_order_slow([5, 3, 9, 3, 7, 5, 1, 9], [9, 3, 5])
print(*out, "after", looks, "looks")

# The cost: 2,000 numbers from 0 to 999 and an order of 200 values.
x = 17
a = []
for _ in range(2000):
    x = (x * 7919 + 13) % 1000003
    a.append(x % 1000)
b = list(range(0, 1000, 5))
out, looks = by_order_slow(a, b)
print(looks, "looks; first six:", *out[:6])
```

```text
9 9 3 3 5 5 1 7 after 18 looks
357949 looks; first six: 0 0 0 5 5 5
```

<!-- slide -->

```javascript
// Put the items of a in the order of b; the items that are not in b come
// last, smallest first. For each value of b, pick its items out of a.
function byOrderSlow(a, b) {
  let left = a.slice();
  const out = [];
  let looks = 0;
  for (const x of b) {
    const keep = [];
    for (const y of left) {
      looks += 1;
      if (y === x) out.push(y);
      else keep.push(y);
    }
    left = keep;
  }
  left.sort((p, q) => p - q);
  return [out.concat(left), looks];
}

const [small, count] = byOrderSlow([5, 3, 9, 3, 7, 5, 1, 9], [9, 3, 5]);
console.log(...small, "after", count, "looks");

// The cost: 2,000 numbers from 0 to 999 and an order of 200 values.
let x = 17;
const a = [];
for (let i = 0; i < 2000; i++) {
  x = (x * 7919 + 13) % 1000003;
  a.push(x % 1000);
}
const b = [];
for (let v = 0; v < 1000; v += 5) b.push(v);
const [out, looks] = byOrderSlow(a, b);
console.log(looks, "looks; first six:", ...out.slice(0, 6));
```

```text
9 9 3 3 5 5 1 7 after 18 looks
357949 looks; first six: 0 0 0 5 5 5
```

````

The eight numbers took 18 looks. For 2,000 numbers and an order of 200 values it is **357,949 looks**, and for 100,000 numbers and an order of 1,000 values it is up to 100,000 × 1,000 = **100,000,000**.

### Step 2: count once, then walk the order

The key is the **number itself**. Count every number of `a` in a table (one pass). Then walk `b`: if the number is in the table, write it as often as it was counted and **delete it** from the table. The deleting is what is left behind: the numbers that are in the table at the end are exactly the ones that are not in `b`, so write them smallest first.

<!-- play: order-tally -->
````carousel

```python
# Count every value of a once, then walk b: each value of b is written as
# often as it was counted. What is left in the counts is not in b.
def by_order(a, b):
    count = {}
    for x in a:
        count[x] = count.get(x, 0) + 1
    out = []
    for x in b:
        if x in count:
            out += [x] * count[x]
            del count[x]
    for x in sorted(count):
        out += [x] * count[x]
    return out


out = by_order([5, 3, 9, 3, 7, 5, 1, 9], [9, 3, 5])
print(*out)

# The slow way, for the check: every value of b picks its items out of a.
def slow(a, b):
    left = list(a)
    out = []
    for x in b:
        out += [y for y in left if y == x]
        left = [y for y in left if y != x]
    return out + sorted(left)


seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 7919 + 13) % 1000003
    n = seed % 12
    a = []
    for _ in range(n):
        seed = (seed * 7919 + 13) % 1000003
        a.append(seed % 8)
    b = []
    for v in range(8):
        seed = (seed * 7919 + 13) % 1000003
        if seed % 3 == 0:
            b.append(v)
    seed = (seed * 7919 + 13) % 1000003
    if seed % 2 == 0:
        b.reverse()
    if by_order(a, b) != slow(a, b):
        wrong += 1
print("wrong:", wrong)

# 100,000 numbers, an order of 1,000 values: one pass over each.
x = 17
a = []
for _ in range(100000):
    x = (x * 7919 + 13) % 1000003
    a.append(x % 5000)
b = list(range(0, 5000, 5))
out = by_order(a, b)
print(len(out), "numbers; first six:", *out[:6])
print("looks:", len(a) + len(b), "against up to", len(a) * len(b))
```

```text
9 9 3 3 5 5 1 7
wrong: 0
100000 numbers; first six: 0 0 0 0 0 0
looks: 101000 against up to 100000000
```

<!-- slide -->

```javascript
// Count every value of a once, then walk b: each value of b is written as
// often as it was counted. What is left in the counts is not in b.
function byOrder(a, b) {
  const count = new Map();
  for (const x of a) count.set(x, (count.get(x) || 0) + 1);
  const out = [];
  const put = (x) => {
    for (let k = count.get(x); k > 0; k--) out.push(x);
  };
  for (const x of b) {
    if (count.has(x)) {
      put(x);
      count.delete(x);
    }
  }
  for (const x of [...count.keys()].sort((p, q) => p - q)) put(x);
  return out;
}

const first = byOrder([5, 3, 9, 3, 7, 5, 1, 9], [9, 3, 5]);
console.log(...first);

// The slow way, for the check: every value of b picks its items out of a.
function slow(a, b) {
  let left = a.slice();
  const out = [];
  for (const x of b) {
    for (const y of left) if (y === x) out.push(y);
    left = left.filter((y) => y !== x);
  }
  return out.concat(left.sort((p, q) => p - q));
}

let seed = 5;
const next = () => (seed = (seed * 7919 + 13) % 1000003);
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = next() % 12;
  const a = [];
  for (let i = 0; i < n; i++) a.push(next() % 8);
  const b = [];
  for (let v = 0; v < 8; v++) if (next() % 3 === 0) b.push(v);
  if (next() % 2 === 0) b.reverse();
  if (byOrder(a, b).join() !== slow(a, b).join()) wrong++;
}
console.log("wrong:", wrong);

// 100,000 numbers, an order of 1,000 values: one pass over each.
let x = 17;
const big = [];
for (let i = 0; i < 100000; i++) {
  x = (x * 7919 + 13) % 1000003;
  big.push(x % 5000);
}
const order = [];
for (let v = 0; v < 5000; v += 5) order.push(v);
const res = byOrder(big, order);
console.log(res.length, "numbers; first six:", ...res.slice(0, 6));
const looks = big.length + order.length;
console.log("looks:", looks, "against up to", big.length * order.length);
```

```text
9 9 3 3 5 5 1 7
wrong: 0
100000 numbers; first six: 0 0 0 0 0 0
looks: 101000 against up to 100000000
```

````

The 100,000 numbers and the order of 1,000 values take **101,000 looks** (one pass over each) plus the sort of the numbers that are left, where step 1 would take up to 100,000,000. Checked against step 1 on 300 random lists with repeats and every kind of order: **0 wrong**. This is **counting sort** (a sort that does not compare items, but counts how many items have each key) with an order that comes from a list instead of from the size of the numbers.

### Step 3: the same with a sort key

The table can store a **place** instead: the first place of each number in `b`. Then one sort with the key (place, value) does everything: numbers in `b` have a place from 0 up, and a number that is not in `b` gets a place after the last. This is the table that stores a rank from lecture 20 (a sorted-in-a-made-up-alphabet check), used as a sort key.

````carousel

```python
# One sort with a two-part key: the place of the value in b, then the
# value itself. A value that is not in b gets a place after all of b.
def by_order_sorted(a, b):
    place = {}
    for i, x in enumerate(b):
        place.setdefault(x, i)
    return sorted(a, key=lambda x: (place.get(x, len(b)), x))


print(*by_order_sorted([5, 3, 9, 3, 7, 5, 1, 9], [9, 3, 5]))

# The count version from the last step, for the check.
def by_order(a, b):
    count = {}
    for x in a:
        count[x] = count.get(x, 0) + 1
    out = []
    for x in b:
        if x in count:
            out += [x] * count[x]
            del count[x]
    for x in sorted(count):
        out += [x] * count[x]
    return out


seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 7919 + 13) % 1000003
    n = seed % 12
    a = []
    for _ in range(n):
        seed = (seed * 7919 + 13) % 1000003
        a.append(seed % 8)
    b = []
    for v in range(8):
        seed = (seed * 7919 + 13) % 1000003
        if seed % 3 == 0:
            b.append(v)
    seed = (seed * 7919 + 13) % 1000003
    if seed % 2 == 0:
        b.reverse()
    if by_order_sorted(a, b) != by_order(a, b):
        wrong += 1
print("wrong:", wrong)

# When b has a value twice, the first place counts: [3, 5, 3] is [3, 5].
print(*by_order_sorted([5, 3, 9, 3, 5], [3, 5, 3]))
```

```text
9 9 3 3 5 5 1 7
wrong: 0
3 3 5 5 9
```

<!-- slide -->

```javascript
// One sort with a two-part key: the place of the value in b, then the
// value itself. A value that is not in b gets a place after all of b.
function byOrderSorted(a, b) {
  const place = new Map();
  b.forEach((x, i) => {
    if (!place.has(x)) place.set(x, i);
  });
  const at = (x) => (place.has(x) ? place.get(x) : b.length);
  return a.slice().sort((p, q) => at(p) - at(q) || p - q);
}

console.log(...byOrderSorted([5, 3, 9, 3, 7, 5, 1, 9], [9, 3, 5]));

// The count version from the last step, for the check.
function byOrder(a, b) {
  const count = new Map();
  for (const x of a) count.set(x, (count.get(x) || 0) + 1);
  const out = [];
  const put = (x) => {
    for (let k = count.get(x); k > 0; k--) out.push(x);
  };
  for (const x of b) {
    if (count.has(x)) {
      put(x);
      count.delete(x);
    }
  }
  for (const x of [...count.keys()].sort((p, q) => p - q)) put(x);
  return out;
}

let seed = 5;
const next = () => (seed = (seed * 7919 + 13) % 1000003);
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = next() % 12;
  const a = [];
  for (let i = 0; i < n; i++) a.push(next() % 8);
  const b = [];
  for (let v = 0; v < 8; v++) if (next() % 3 === 0) b.push(v);
  if (next() % 2 === 0) b.reverse();
  if (byOrderSorted(a, b).join() !== byOrder(a, b).join()) wrong++;
}
console.log("wrong:", wrong);

// When b has a value twice, the first place counts: [3, 5, 3] is [3, 5].
console.log(...byOrderSorted([5, 3, 9, 3, 5], [3, 5, 3]));
```

```text
9 9 3 3 5 5 1 7
wrong: 0
3 3 5 5 9
```

````

Checked against step 2: **0 wrong**. A value that appears twice in `b` keeps its first place. The two versions give the same list; step 2 sorts only the numbers that are not in `b`, step 3 sorts all of them (n log n), so step 2 is the one to choose when the order is short and `a` is long.

## Group Anagrams: a key every anagram shares

[Group Anagrams](/practice/code/group-anagrams/) is on the site already: group the words so that words that are anagrams of each other (the same letters, rearranged) are together. A word that appears twice is kept twice.

### By hand

Group `["eat", "tea", "tan", "ate", "nat", "bat"]`.

<details>
<summary>Answer</summary>

**`[eat, tea, ate]`, `[tan, nat]`, `[bat]`**: the letters a, e, t; a, n, t; and a, b, t.

</details>

### Step 1: the slow way

Keep a list of groups. For each word, compare it with the first word of every group (by sorting the letters of both) until one fits; otherwise it starts a group.

````carousel

```python
# Words that are anagrams have the same letters. Keep a list of groups;
# compare each word with the first word of every group until one fits.
def group_slow(words):
    groups = []
    looks = 0
    for w in words:
        for g in groups:
            looks += 1
            if sorted(w) == sorted(g[0]):
                g.append(w)
                break
        else:
            groups.append([w])
    return groups, looks


groups, looks = group_slow(["eat", "tea", "tan", "ate", "nat", "bat"])
for g in groups:
    print(*g)
print(looks, "comparisons")

# The cost: 2,000 words of four letters from a to f.
x = 17
words = []
for _ in range(2000):
    w = ""
    for _ in range(4):
        x = (x * 7919 + 13) % 1000003
        w += "abcdef"[x % 6]
    words.append(w)
groups, looks = group_slow(words)
print(len(groups), "groups,", looks, "comparisons")
```

```text
eat tea ate
tan nat
bat
7 comparisons
126 groups, 103776 comparisons
```

<!-- slide -->

```javascript
// Words that are anagrams have the same letters. Keep a list of groups;
// compare each word with the first word of every group until one fits.
const letters = (w) => w.split("").sort().join("");

function groupSlow(words) {
  const groups = [];
  let looks = 0;
  for (const w of words) {
    let placed = false;
    for (const g of groups) {
      looks += 1;
      if (letters(w) === letters(g[0])) {
        g.push(w);
        placed = true;
        break;
      }
    }
    if (!placed) groups.push([w]);
  }
  return [groups, looks];
}

const [few, n] = groupSlow(["eat", "tea", "tan", "ate", "nat", "bat"]);
for (const g of few) console.log(...g);
console.log(n, "comparisons");

// The cost: 2,000 words of four letters from a to f.
let x = 17;
const words = [];
for (let i = 0; i < 2000; i++) {
  let w = "";
  for (let k = 0; k < 4; k++) {
    x = (x * 7919 + 13) % 1000003;
    w += "abcdef"[x % 6];
  }
  words.push(w);
}
const [groups, looks] = groupSlow(words);
console.log(groups.length, "groups,", looks, "comparisons");
```

```text
eat tea ate
tan nat
bat
7 comparisons
126 groups, 103776 comparisons
```

````

The six words took 7 comparisons. For 2,000 words with 126 different groups it is **103,776 comparisons**, and in general up to (words × groups).

### Step 2: the sorted letters are the key

Two words are anagrams exactly when their **sorted letters** are the same, so the sorted letters can be the key of a table. One look-up per word finds its group: no comparing with other words at all.

````carousel

```python
# The sorted letters are the same for every word of a group, so they can
# be the key of a dictionary: one look-up per word.
def group_by_sorted(words):
    groups = {}
    for w in words:
        key = "".join(sorted(w))
        groups.setdefault(key, []).append(w)
    return list(groups.values())


for g in group_by_sorted(["eat", "tea", "tan", "ate", "nat", "bat"]):
    print(*g)

# The slow way from step 1, for the check.
def slow(words):
    groups = []
    for w in words:
        for g in groups:
            if sorted(w) == sorted(g[0]):
                g.append(w)
                break
        else:
            groups.append([w])
    return groups


x = 17
wrong = 0
for t in range(300):
    words = []
    x = (x * 7919 + 13) % 1000003
    count = x % 15
    size = x % 4
    for _ in range(count):
        w = ""
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            w += "abc"[x % 3]
        x = (x * 7919 + 13) % 1000003
        words.append(w)
    if group_by_sorted(words) != slow(words):
        wrong += 1
print("wrong:", wrong)

# 100,000 words of four letters from a to f.
words = []
for _ in range(100000):
    w = ""
    for _ in range(4):
        x = (x * 7919 + 13) % 1000003
        w += "abcdef"[x % 6]
    words.append(w)
big = group_by_sorted(words)
print(len(big), "groups from", len(words), "words")
```

```text
eat tea ate
tan nat
bat
wrong: 0
126 groups from 100000 words
```

<!-- slide -->

```javascript
// The sorted letters are the same for every word of a group, so they can
// be the key of a map: one look-up per word.
function groupBySorted(words) {
  const groups = new Map();
  for (const w of words) {
    const key = w.split("").sort().join("");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(w);
  }
  return [...groups.values()];
}

for (const g of groupBySorted(["eat", "tea", "tan", "ate", "nat", "bat"])) {
  console.log(...g);
}

// The slow way from step 1, for the check.
const letters = (w) => w.split("").sort().join("");
function slow(words) {
  const groups = [];
  for (const w of words) {
    const home = groups.find((g) => letters(w) === letters(g[0]));
    if (home) home.push(w);
    else groups.push([w]);
  }
  return groups;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const words = [];
  x = (x * 7919 + 13) % 1000003;
  const count = x % 15;
  const size = x % 4;
  for (let i = 0; i < count; i++) {
    let w = "";
    for (let k = 0; k < size; k++) {
      x = (x * 7919 + 13) % 1000003;
      w += "abc"[x % 3];
    }
    x = (x * 7919 + 13) % 1000003;
    words.push(w);
  }
  const fast = JSON.stringify(groupBySorted(words));
  if (fast !== JSON.stringify(slow(words))) wrong++;
}
console.log("wrong:", wrong);

// 100,000 words of four letters from a to f.
const words = [];
for (let i = 0; i < 100000; i++) {
  let w = "";
  for (let k = 0; k < 4; k++) {
    x = (x * 7919 + 13) % 1000003;
    w += "abcdef"[x % 6];
  }
  words.push(w);
}
const big = groupBySorted(words);
console.log(big.length, "groups from", words.length, "words");
```

```text
eat tea ate
tan nat
bat
wrong: 0
126 groups from 100000 words
```

````

The 100,000 words give their 126 groups with one look-up each. Checked against step 1 on 300 random lists of words (some empty, some repeated): **0 wrong**. The cost of a key is the sort of a word: for a word of length L that is about L log L steps.

### Step 3: the counts of the letters as the key

A word can also be described by **how many of each letter** it has: 26 numbers, found in one pass over the letters (no sort). The key is those numbers written as one string. Writing them **without a separator** is a trap: a word with 1 a and 11 b and a word with 11 a and 1 b both give "1", "11", then zeros, which is the same string "111000...". Put a comma between the numbers and they differ.

````carousel

```python
# A key can be made from the counts of the 26 letters: no sort, one pass
# over the letters of the word. A word of 1,000 letters has a key of 26
# numbers, where the sorted letters are a key of 1,000 letters.
def count_key(w, sep):
    counts = [0] * 26
    for ch in w:
        counts[ord(ch) - 97] += 1
    return sep.join(str(c) for c in counts)


a = "a" + "b" * 11     # 1 a and 11 b
b = "a" * 11 + "b"    # 11 a and 1 b
same = count_key(a, "") == count_key(b, "")
print("no separator:", "one key" if same else "two keys")
same = count_key(a, ",") == count_key(b, ",")
print("with a comma:", "one key" if same else "two keys")


def group_by_counts(words):
    groups = {}
    for w in words:
        groups.setdefault(count_key(w, ","), []).append(w)
    return list(groups.values())


def group_by_sorted(words):
    groups = {}
    for w in words:
        groups.setdefault("".join(sorted(w)), []).append(w)
    return list(groups.values())


x = 17
wrong = 0
for t in range(300):
    words = []
    x = (x * 7919 + 13) % 1000003
    count = x % 15
    size = x % 14
    for _ in range(count):
        w = ""
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            w += "abc"[x % 3]
        x = (x * 7919 + 13) % 1000003
        words.append(w)
    if group_by_counts(words) != group_by_sorted(words):
        wrong += 1
print("wrong:", wrong)
n = len(count_key("a" * 1000, ","))
print(n, "characters in the key of a word of 1000")
```

```text
no separator: one key
with a comma: two keys
wrong: 0
54 characters in the key of a word of 1000
```

<!-- slide -->

```javascript
// A key can be made from the counts of the 26 letters: no sort, one pass
// over the letters of the word. A word of 1,000 letters has a key of 26
// numbers, where the sorted letters are a key of 1,000 letters.
function countKey(w, sep) {
  const counts = new Array(26).fill(0);
  for (const ch of w) counts[ch.charCodeAt(0) - 97] += 1;
  return counts.join(sep);
}

const a = "a" + "b".repeat(11); // 1 a and 11 b
const b = "a".repeat(11) + "b"; // 11 a and 1 b
let same = countKey(a, "") === countKey(b, "");
console.log("no separator:", same ? "one key" : "two keys");
same = countKey(a, ",") === countKey(b, ",");
console.log("with a comma:", same ? "one key" : "two keys");

function groupByCounts(words) {
  const groups = new Map();
  for (const w of words) {
    const key = countKey(w, ",");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(w);
  }
  return [...groups.values()];
}

function groupBySorted(words) {
  const groups = new Map();
  for (const w of words) {
    const key = w.split("").sort().join("");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(w);
  }
  return [...groups.values()];
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const words = [];
  x = (x * 7919 + 13) % 1000003;
  const count = x % 15;
  const size = x % 14;
  for (let i = 0; i < count; i++) {
    let w = "";
    for (let k = 0; k < size; k++) {
      x = (x * 7919 + 13) % 1000003;
      w += "abc"[x % 3];
    }
    x = (x * 7919 + 13) % 1000003;
    words.push(w);
  }
  const fast = JSON.stringify(groupByCounts(words));
  if (fast !== JSON.stringify(groupBySorted(words))) wrong++;
}
console.log("wrong:", wrong);
const n = countKey("a".repeat(1000), ",").length;
console.log(n, "characters in the key of a word of 1000");
```

```text
no separator: one key
with a comma: two keys
wrong: 0
54 characters in the key of a word of 1000
```

````

Checked against step 2 on 300 random lists: **0 wrong**. The count key of a word of 1,000 letters is 54 characters (26 numbers and the commas), where the sorted letters are a key of 1,000 letters: the count key wins when words are long and the alphabet is small, and the sorted letters win when words are short (a key of 3 letters). In a language with a big alphabet, a table of counts of only the letters that appear (a small map turned into a sorted tuple of pairs) is the same idea.

## Longest run with equal 0s and 1s: change the numbers, reuse the table

[Longest run with equal 0s and 1s](/practice/code/longest-equal-zeros-and-ones/): a list of 0s and 1s; return the length of the longest run of neighbours with as many 0s as 1s, or 0.

### By hand

What is the answer for `[1, 1, 0, 1, 0, 0, 0, 1]`? And for `[1, 1, 1, 0]`?

<details>
<summary>Answer</summary>

**8** for the first (four 1s and four 0s: the whole list), and **2** for the second (`[1, 0]` at the end; a longer run has too many 1s).

</details>

### Step 1: the slow way

For every start, extend the run one item at a time, keeping two counts, and note the length when the counts match.

````carousel

```python
# The longest run of a list of 0s and 1s with as many 0s as 1s.
def longest_equal_slow(bits):
    best = 0
    looks = 0
    for start in range(len(bits)):
        zeros = ones = 0
        for end in range(start, len(bits)):
            looks += 1
            if bits[end] == 0:
                zeros += 1
            else:
                ones += 1
            if zeros == ones:
                best = max(best, end - start + 1)
    return best, looks


print(*longest_equal_slow([1, 1, 0, 1, 0, 0, 0, 1]))

# The cost: 2,000 bits.
x = 17
bits = []
for _ in range(2000):
    x = (x * 7919 + 13) % 1000003
    bits.append(x % 2)
print(*longest_equal_slow(bits))
```

```text
8 36
1620 2001000
```

<!-- slide -->

```javascript
// The longest run of a list of 0s and 1s with as many 0s as 1s.
function longestEqualSlow(bits) {
  let best = 0;
  let looks = 0;
  for (let start = 0; start < bits.length; start++) {
    let zeros = 0;
    let ones = 0;
    for (let end = start; end < bits.length; end++) {
      looks += 1;
      if (bits[end] === 0) zeros += 1;
      else ones += 1;
      if (zeros === ones) best = Math.max(best, end - start + 1);
    }
  }
  return [best, looks];
}

console.log(...longestEqualSlow([1, 1, 0, 1, 0, 0, 0, 1]));

// The cost: 2,000 bits.
let x = 17;
const bits = [];
for (let i = 0; i < 2000; i++) {
  x = (x * 7919 + 13) % 1000003;
  bits.push(x % 2);
}
console.log(...longestEqualSlow(bits));
```

```text
8 36
1620 2001000
```

````

For the 8 items it takes 36 looks. For 2,000 bits it is **2,001,000 looks** (2,000 × 2,001 / 2), and for 100,000 bits about 5 billion.

### Step 2: write 0 as -1

If every 0 counts as -1 and every 1 as +1, a run has as many 0s as 1s exactly when its items **add up to 0**. That is Largest Continuous Sequence Zero Sum from lecture 19: two equal **running totals** as far apart as possible. Keep the total, and a table from each total to the **first** place it was seen; the total 0 is there before the first item, at place -1, so that a run from the very start is found.

````carousel

```python
# Turn every 0 into -1. A run has as many 0s as 1s exactly when its items
# add up to 0, and the longest zero-sum run is two equal running totals as
# far apart as possible: remember where each total was first seen.
def longest_equal(bits):
    first = {0: -1}      # the total 0 is there before the first item
    total = 0
    best = 0
    for i, b in enumerate(bits):
        total += 1 if b == 1 else -1
        if total in first:
            best = max(best, i - first[total])
        else:
            first[total] = i
    return best


print(longest_equal([1, 1, 0, 1, 0, 0, 0, 1]))

# The slow way from step 1, for the check.
def slow(bits):
    best = 0
    for s in range(len(bits)):
        zeros = ones = 0
        for e in range(s, len(bits)):
            if bits[e] == 0:
                zeros += 1
            else:
                ones += 1
            if zeros == ones:
                best = max(best, e - s + 1)
    return best


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    n = x % 16
    bits = []
    for _ in range(n):
        x = (x * 7919 + 13) % 1000003
        bits.append(x % 2)
    if longest_equal(bits) != slow(bits):
        wrong += 1
print("wrong:", wrong)

# 100,000 bits: one pass, 100,000 look-ups.
bits = []
for _ in range(100000):
    x = (x * 7919 + 13) % 1000003
    bits.append(x % 2)
print(longest_equal(bits))
```

```text
8
wrong: 0
96216
```

<!-- slide -->

```javascript
// Turn every 0 into -1. A run has as many 0s as 1s exactly when its items
// add up to 0, and the longest zero-sum run is two equal running totals as
// far apart as possible: remember where each total was first seen.
function longestEqual(bits) {
  const first = new Map([[0, -1]]); // the total 0 is there before item 0
  let total = 0;
  let best = 0;
  bits.forEach((b, i) => {
    total += b === 1 ? 1 : -1;
    if (first.has(total)) best = Math.max(best, i - first.get(total));
    else first.set(total, i);
  });
  return best;
}

console.log(longestEqual([1, 1, 0, 1, 0, 0, 0, 1]));

// The slow way from step 1, for the check.
function slow(bits) {
  let best = 0;
  for (let s = 0; s < bits.length; s++) {
    let zeros = 0;
    let ones = 0;
    for (let e = s; e < bits.length; e++) {
      if (bits[e] === 0) zeros += 1;
      else ones += 1;
      if (zeros === ones) best = Math.max(best, e - s + 1);
    }
  }
  return best;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const n = x % 16;
  const bits = [];
  for (let i = 0; i < n; i++) {
    x = (x * 7919 + 13) % 1000003;
    bits.push(x % 2);
  }
  if (longestEqual(bits) !== slow(bits)) wrong++;
}
console.log("wrong:", wrong);

// 100,000 bits: one pass, 100,000 look-ups.
const big = [];
for (let i = 0; i < 100000; i++) {
  x = (x * 7919 + 13) % 1000003;
  big.push(x % 2);
}
console.log(longestEqual(big));
```

```text
8
wrong: 0
96216
```

````

The 100,000 bits take one pass and 100,000 look-ups, and the answer is 96,216. Checked against step 1 on 300 random lists: **0 wrong**. The step that matters is not the table (it is the old one) but the change of the numbers: when a problem compares the count of two kinds of item, write one kind as +1 and the other as -1 first.

## The seven you have met

Seven of the day's eight problems are on the site and were taught earlier. Here is the key each one uses, so you can see the pattern across them:

- **Longest Consecutive Sequence**: the key is the number itself, in a set; start counting only from a number whose predecessor is not in the set. [Solve it](/practice/code/longest-consecutive-sequence/) (lecture 20).
- **Shaggy and distances**: the key is the value, the stored item is its **last place**; the smallest gap between two equal values. [Solve it](/practice/code/shaggy-and-distances/) (lecture 19).
- **Sub-array with 0 sum**: the key is the running total; seen twice means a run adds up to 0. [Solve it](/practice/code/sub-array-with-0-sum/) (lecture 19).
- **Largest Continuous Sequence Zero Sum**: the same key, with the **first place** stored, for the longest run. [Solve it](/practice/code/largest-continuous-sequence-zero-sum/) (lecture 19).
- **Distinct Numbers in Window**: the key is the number, the stored item its count in the current window. [Solve it](/practice/code/distinct-numbers-in-window/) (lecture 20).
- **Colorful Number**: the key is the product of a group of digits; a repeat means the number is not colorful. [Solve it](/practice/code/colorful-number/) (lecture 19).
- **Check Palindrome - II**: the key is the letter, and the stored item is whether its count is odd; at most one odd letter. [Solve it](/practice/code/check-palindrome-ii/) (lecture 19).

## The day's problems

- **Sort Array in given Order**: a table of counts, then walk the order; new today. [Solve it](/practice/code/sort-array-in-given-order/).
- **Group Anagrams**: the sorted letters, or the letter counts, as the key; on the site already. [Solve it](/practice/code/group-anagrams/).
- **Longest run with equal 0s and 1s**: write 0 as -1, then the first place of each running total; new today. [Solve it](/practice/code/longest-equal-zeros-and-ones/).
- The seven problems above, on the site already.

## Which tool?

| The problem says | The key | The table stores |
|---|---|---|
| "in the order of another list" | the number | its count (or its place in the order) |
| "group the items that are alike" | what alike items share (sorted letters, letter counts) | the list of items |
| "have I seen this before?" | the item | nothing (a set) |
| "the nearest equal item" | the item | its last place |
| "a run that adds up to k" | the running total | its first place (longest), or its count (how many) |
| "as many of one kind as of another" | the running total after writing one kind as +1 and the other as -1 | its first place |
| "a window with some count" | the item | its count in the window |
| "the longest run of consecutive numbers" | the number | nothing: a set, and only start from the first of a run |

## A recipe

1. **Write the slow way and count its looks:** every pair, every word against every group, every start.
2. **Say what a look-up should answer:** "how many?", "where was it?", "which group?", "was it seen?".
3. **Choose the key** so that the answer to that question is one look-up away: for "which group" the key is what the whole group shares.
4. **Choose what the table stores:** a count, a first place, a last place, a list, or nothing.
5. **Check the key cannot collide:** two different items must not get one key (a separator in a key made of numbers, a tuple and not a list in Python).
6. **Check against the slow way** on many small random inputs with repeats.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A key made of several numbers | join them with a separator, or use a tuple | joining them with nothing: 1,11 and 11,1 collide |
| A key that is a Python list | `tuple(...)`, or a string | a list: it cannot be a key |
| Sort by another list's order | count, walk the order, delete what was written | writing a number of the order once, or forgetting the delete (it is written again with the rest) |
| The numbers that are not in the order | sort them by value | the order they were first seen |
| A value twice in the order | the first place counts (`setdefault`) | the last place: it moves the number |
| Equal 0s and 1s | write 0 as -1, store the **first** place of each total | storing the last place: the run gets shorter |
| The total before the first item | start the table with `{0: -1}` | an empty table: a run from the start is lost |
| An empty word or list | check it works: `[""]` is one group | assuming at least one item |
| Long words | the key of counts (26 numbers) | the sorted letters when the words have thousands of letters |

## Cheat sheet

| When you see | Think |
|---|---|
| "sort by the order of another array" | count, walk the order, delete, then the rest sorted |
| "group", "anagrams" | sorted letters (short words) or letter counts (long words) as the key |
| "equal number of two kinds" | one kind +1, the other -1, then zero-sum run |
| "longest run with sum 0" | running total, first place |
| "how many runs with sum k" | running total, count |
| "first repeated", "nearest equal" | item, last place |
| "consecutive numbers" | a set; start at a number whose predecessor is missing |

```mermaid
flowchart TD
  Q["A search over pairs,<br>or a comparison with everything"] --> K{"What should one<br>look-up answer?"}
  K -->|"how many"| C["Key: the item<br>Stores: a count"]
  K -->|"which group"| G["Key: what alike items share<br>Stores: a list"]
  K -->|"where was it"| P["Key: the item or a running total<br>Stores: a place"]
  K -->|"was it seen"| S["A set"]
  C --> D["Check: can two different items<br>get one key?"]
  G --> D
  P --> D
  S --> D
```

## Real-world examples

- **Sorting by a custom order.** Log lines sorted by severity (error, warning, info) or orders sorted by a status that is not alphabetical are Sort Array in given Order: a table from the status to its place, and one pass.
- **Finding duplicates by fingerprint.** Files, images and records are grouped by a fingerprint they share when they are the same: the sorted letters of a word are the small version of a content hash.
- **Grouping words in a search index.** Anagram groups, and groups of words with the same spelling after removing accents and capital letters, are the same idea: a canonical form is the key.
- **Balanced transactions.** The longest stretch of a ledger where the money in equals the money out, or the longest stretch of a stream with as many up-votes as down-votes, is the equal 0s and 1s problem.
- **Counting by category.** A table of counts per category (a page, a country, an error code) is the first step of every report; sorting the report by an order the business chose is the first ladder of this lecture.

## Practice

### 1. Sort by the order by hand

Sort `[4, 1, 4, 7, 2]` by the order `[7, 4]` with the table of counts. What is in the table after the walk, and what is written last?

<details>
<summary>Answer</summary>

The counts are 4 × 2, 1 × 1, 7 × 1, 2 × 1. The walk writes 7, then 4, 4, and deletes both. The table has 1 and 2 left, written smallest first: **`[7, 4, 4, 1, 2]`**.

</details>

### 2. A number of the order that is not in the list

What does Sort Array in given Order return for `a = [3, 3, 1]` and `b = [5, 3]`?

<details>
<summary>Answer</summary>

**`[3, 3, 1]`**: the 5 is not in `a`, so it gives nothing; then the 3s, then the 1.

</details>

### 3. Group by hand

Group `["abc", "bca", "cab", "bad", "dab", "x"]` and say the key of each group.

<details>
<summary>Answer</summary>

`[abc, bca, cab]` (key "abc"), `[bad, dab]` (key "abd") and `[x]` (key "x"): **three groups**.

</details>

### 4. The separator

The words "abbbbbbbbbbb" (1 a and 11 b) and "aaaaaaaaaaab" (11 a and 1 b) are not anagrams. What are their count keys without a separator, and with commas?

<details>
<summary>Answer</summary>

Without a separator both are "111" followed by 24 zeros (1, 11 and 24 zeros gives the same characters as 11, 1 and 24 zeros): **one key**, so they would be grouped by mistake. With commas the keys are "1,11,0,..." and "11,1,0,...": two keys.

</details>

### 5. The longest run by hand

Run the table for `[0, 0, 1, 0, 1, 1, 1]` (0 written as -1). Where does the longest run end, and how long is it?

<details>
<summary>Answer</summary>

The running totals are -1, -2, -1, -2, -1, 0, 1 (and 0 before the start). The total 0 first appeared at place -1 and appears again after place 5: the run is places 0 to 5, length **6**.

</details>

### 6. Which key?

Name the key and what the table stores for: (a) the nearest equal pair; (b) as many 0s as 1s; (c) the numbers of a list in another list's order.

<details>
<summary>Answer</summary>

(a) the item, its last place; (b) the running total (with 0 as -1), its first place; (c) the number, its count.

</details>

### 7. The cost of the slow grouping

How many comparisons does the slow grouping make when 6 words are all different?

<details>
<summary>Answer</summary>

The word number k (counting from 0) is compared with k groups: 0 + 1 + 2 + 3 + 4 + 5 = **15**.

</details>

### 8. Find the bug

A solution of Sort Array in given Order writes the numbers of `b` but never deletes them from the table. What does it return for the lecture list `[5, 3, 9, 3, 7, 5, 1, 9]` and `[9, 3, 5]`?

<details>
<summary>Answer</summary>

It writes 9, 9, 3, 3, 5, 5, then writes **everything in the table again** smallest first (1, 3, 3, 5, 5, 7, 9, 9): `[9, 9, 3, 3, 5, 5, 1, 3, 3, 5, 5, 7, 9, 9]`, 14 numbers instead of 8.

</details>

## Project: a sorting lab

1. Write Sort Array in given Order with a table of counts, and check it against the sort with a key for all lists of up to 8 numbers from 0 to 5.
2. Count the looks of your version and of the slow way for 100,000 numbers and orders of 10, 100 and 1,000 values.
3. Write the grouping of anagrams with both keys, and find the length of word where the count key starts to be smaller than the sorted letters.
4. Find two different words that get one count key without a separator, by search, for words of up to 12 letters from "a" and "b".
5. Write the longest run with equal 0s and 1s, and return the places of the run, not only its length.
6. A challenge: the longest run with the same number of **three** kinds of item (a, b and c). What is the key, now that one running total is not enough?
7. A challenge: the longest run of a list of 0s and 1s with **twice as many** 1s as 0s. How do you change the numbers?
8. A challenge: sort the numbers by the order of `b`, but keep the numbers that are not in `b` in the **order they were first seen**. What changes in the last step?

## Interview questions

> [!interview] "Sort an array according to the order of another array."
> Count each number of the first array in a hash table. Walk the second array and write each number as often as it was counted, deleting it from the table. Write what is left smallest first. O(n + m + r log r), where r is the number of different numbers that are left. The alternative is one sort with the key (place in the second array, value), O(n log n).

> [!interview] "Group anagrams."
> Give each word a key that every anagram shares and put the words in a map from the key to a list. The key can be the sorted letters (O(L log L) per word) or the counts of the 26 letters (O(L) per word), joined with a separator. O(total letters) with the count key.

> [!interview] "Find the longest subarray with equal numbers of 0s and 1s."
> Replace 0 by -1. Now it is the longest subarray with sum 0: keep the running total and a map from each total to its first place, starting with the total 0 at place -1. When a total repeats, the run between the two places has sum 0. O(n) time and memory.

> [!interview] "Why use the first place of a running total and not the last?"
> The longest run is the one with the earliest start for a given end. A later place for the same total gives a shorter run, so the table must keep the first place and not overwrite it.

> [!interview] "How would you choose the key for a hash map problem?"
> Write the slow way, then ask what the inner loop is looking for. If it looks for an item that completes a pair, the key is that partner. If it looks for a group of alike items, the key is what they share. If it looks for a run, the key is a running total. Then check that two different items cannot get the same key.

## Quiz

1. In Sort Array in given Order, why does the walk delete a number from the table after writing it?
   - A) To save memory
   - B) So that what is left in the table is exactly the numbers that are not in the order
   - C) To make the table sorted
   - D) It is not needed
2. What is a good key for grouping anagrams?
   - A) The length of the word
   - B) The first letter
   - C) The sorted letters of the word
   - D) The word itself
3. Why does a key made of the 26 letter counts need a separator?
   - A) For speed
   - B) Without one, counts such as 1 and 11 next to each other can be read two ways, and two different words get one key
   - C) Because the counts are letters
   - D) It does not
4. To find the longest run with as many 0s as 1s, what do you do first?
   - A) Sort the list
   - B) Write every 0 as -1, so that the run adds up to 0
   - C) Count the 0s
   - D) Remove the 1s
5. In the table of running totals, which place is stored for a total that appears again?
   - A) The last place
   - B) The first place, and it is not overwritten
   - C) Every place
   - D) The middle place
6. What does the table start with in the equal 0s and 1s problem, and why?
   - A) Nothing
   - B) The total 0 at place -1, so that a run from the first item is found
   - C) The total 1 at place 0
   - D) The count of 0s

<details>
<summary>Show Answer Key</summary>

1. **B**: the numbers still in the table were never written, so they are the ones that are not in the order.
2. **C**: every anagram of a word has the same sorted letters, and no other word has them.
3. **B**: "1" and "11" next to "11" and "1" read the same without a separator.
4. **B**: the 0s become -1, and "as many 0s as 1s" becomes "adds up to 0".
5. **B**: the earlier the place, the longer the run.
6. **B**: the empty beginning has the total 0, and a run that starts at the first item has to find it.

</details>

For more practice, take the full quiz set [Hashing 1: sorting by an order, grouping anagrams and equal 0s and 1s](/practice/quiz/hashing-1-sorting-by-an-order-grouping-anagrams-and-equal-0s-and-1s/) (16 questions).

## Glossary

- **Key:** the part of an item that decides which entry of the table it uses.
- **Counting sort:** a sort that counts how many items have each key instead of comparing items.
- **Canonical form:** one standard way of writing things that are alike, used as a key (the sorted letters of an anagram).
- **Anagram:** a word made by rearranging all the letters of another word.
- **Collision (of keys):** two different items that get the same key, which for a key we make ourselves is a bug.
- **Running total:** the sum of the items from the start up to a place.
- **Separator:** a character between the parts of a key that makes it readable in one way only.
- **Rank:** the place of a value in an order, stored in a table.

## Practice problems for this lecture

The problem map sets 8 coding problems for this lecture's day. Seven were taught in lectures 19 and 20 and are on the site; one is new, and the lecture adds two:

| Problem | Level | |
|---|---|---|
| Sort Array in given Order: a table of counts | Beginner | [Solve it now](/practice/code/sort-array-in-given-order/) |
| Group Anagrams: the key every anagram shares | Intermediate | [Solve it now](/practice/code/group-anagrams/) |
| Longest run with equal 0s and 1s: write 0 as -1 | Intermediate | [Solve it now](/practice/code/longest-equal-zeros-and-ones/) |
| Longest Consecutive Sequence | Beginner | [Solve it now](/practice/code/longest-consecutive-sequence/) |
| Shaggy and distances | Beginner | [Solve it now](/practice/code/shaggy-and-distances/) |
| Sub-array with 0 sum | Beginner | [Solve it now](/practice/code/sub-array-with-0-sum/) |
| Largest Continuous Sequence Zero Sum | Beginner | [Solve it now](/practice/code/largest-continuous-sequence-zero-sum/) |
| Distinct Numbers in Window | Intermediate | [Solve it now](/practice/code/distinct-numbers-in-window/) |
| Colorful Number | Beginner | [Solve it now](/practice/code/colorful-number/) |
| Check Palindrome - II | Beginner | [Solve it now](/practice/code/check-palindrome-ii/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Hashing 1: sorting by an order, grouping anagrams and equal 0s and 1s](/practice/quiz/hashing-1-sorting-by-an-order-grouping-anagrams-and-equal-0s-and-1s/) (16 questions).

## Go deeper on the site

- [Introduction to Hashing](../../03-problem-solving-foundations-2/03-introduction-to-hashing/README.md): sets, maps and a running total seen twice
- [More Problems on Hashing](../../03-problem-solving-foundations-2/04-more-problems-on-hashing/README.md): the key as a remainder, a rank or a part of a key
- [Sorting 3](../../04-advanced-dsa-1/14-sorting-3/README.md): what a sorted list gives you
- [Strings](../../03-problem-solving-foundations-2/05-strings/README.md): letters, words and their counts
- The [problem map](/practice/problem-map/#lecture-49): this lecture's place in the program

## Further reading & sources

- [Counting sort](https://en.wikipedia.org/wiki/Counting_sort) (Wikipedia) - an integer sorting algorithm that operates by counting the number of objects that possess distinct key values; it is not a comparison sort, so the n log n lower bound for comparison sorting does not apply to it: the same counting step as the first ladder.
- [Anagram](https://en.wikipedia.org/wiki/Anagram) (Wikipedia) - a word or phrase formed by rearranging the letters of a different word or phrase, using all the original letters exactly once: the property that every word of an anagram group shares, which is why the sorted letters or the letter counts can be the key.

## Next
