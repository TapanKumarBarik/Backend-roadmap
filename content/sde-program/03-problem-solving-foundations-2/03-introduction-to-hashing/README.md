# Introduction to Hashing

<!-- hero: hashing -->
**Track 03: Problem Solving Foundations 2 · Lecture 19 of 182 · Day 20** · Prerequisites: [Time Complexity 2](../../02-problem-solving-foundations-1/05-time-complexity-2/README.md) (lecture 8): O(1) against O(n), and the budget; [Arrays and Dynamic Arrays](../../02-problem-solving-foundations-1/06-arrays-and-dynamic-arrays/README.md) (lecture 9): finding a slot by its index; [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) (lecture 11): running totals; [Problem Solving Session](../02-problem-solving-session/README.md) (lecture 18): values too big to index by

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/03-introduction-to-hashing.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A hash table finds a key in about one look.** For 1,000 keys in 1,000 buckets, finding every key once takes 1,460 looks, 1.46 each. A plain list of 1,000 would take 500,500.
> 2. **The spread is the whole game.** The same 1,000 keys have a longest chain of 114 in 10 buckets and of 3 in 10,000. Keys that all share a remainder pile into one chain and cost 500,500 looks again.
> 3. **A set asks "seen it?", a map remembers a count, an index or a value.** In `[10, 5, 3, 4, 3, 5, 6]` the value whose second copy comes first is 3, and the first repeating element is 5: check which of the two the question means.
> 4. **Two-sum is one lookup per value.** For 1,000 numbers with no pair, every pair is 499,500 sums and a set is 1,000 lookups. Store the value after the look, so it never pairs with itself.
> 5. **A running total that comes round again is a zero-sum run.** In `3, 4, -7, 1, 3, 3, 1, -4, 5` the total 7 appears at places 2 and 6, so `a[2..5]` adds up to 0.

## Roadmap

Lecture 18 left one row of its table unfilled: when the values go up to 10⁹, there is no array with a slot for every value. This lecture fills it. A **hash table** is that array with its range squeezed: a function turns every key into a small number, and the key lives in the slot with that number. A lookup is then one calculation and a look at one slot, however many keys the table holds.

That one structure turns four jobs that seem to need a double loop into a single pass: counting how often each value occurs, finding the first repeat, finding two values with a given sum, and finding a run of the list that adds up to zero. The lecture builds a small table by hand first, so you know what Python's `dict` and `set` and JavaScript's `Map` and `Set` do when they promise "one look", and when they cannot keep the promise.

After this lecture you will be able to:

- explain how a hash table finds a key in about one look, and what a hash function, a bucket and a collision are
- say what makes a table slow: a crowded table, or keys that all land in one bucket
- use a set to ask "have I seen this?" and a map to store a count, an index or a value for each key, with a key that is safe to hash
- answer first-repeating, exactly-K-times and common-elements questions with one pass of counting, and tell "the second copy comes first" from "the first copy comes first"
- find two values with a given sum in one pass, and explain why the value is stored after the lookup
- find the longest run that adds up to zero by remembering the first place each running total appeared

> [!key] A hash table turns a key into a bucket number with a hash function, so a lookup takes about one look however many keys it holds, as long as the table is not crowded and the keys spread out. A set remembers which keys have been seen and a map stores a value for each key, and with them counting, repeats, two-sum and zero-sum runs each take a single pass.

## A story: the guest list

Imagine a venue with 100,000 names on a printed guest list. (This scene is made up to show an idea; it is not a record of a real event.) A guest arrives, and the person at the door has to find the name. Reading the list from the top takes up to 100,000 looks. Sorting it alphabetically helps a great deal: open in the middle, keep the half that must hold the name, and repeat, and at most 17 looks are enough, because 2¹⁷ = 131,072 is more than 100,000 (the halving of lecture 7). But a sorted list is hard to keep sorted while names are still being added.

The clerk has a better idea. She puts up a wall of 100,000 small boxes numbered 0 to 99,999, and a rule that turns any name into a box number, say "add up the letter codes and take the remainder after dividing by 100,000". Each guest's card goes in the box the rule names. At the door, she works out the number, opens that one box, and finds zero, one or a few cards. The work does not grow with the list.

Sometimes the rule gives two names the same box. She does not mind: both cards go in the box, and she reads the few in it. The rule is a **hash function**, the boxes are **buckets**, two names in one box are a **collision**, and the wall is a **hash table**. The rest of the lecture is that wall, drawn in code.

## From a big range to a small table

Lecture 18 priced an array indexed by value: a counting array is the fastest way to count, but it needs a slot for every value that could occur. Values up to 10⁹ would need a billion slots, and only a few thousand of them would ever be used. That is the row "Values up to 10⁹ | no array by value" in its table.

The squeeze is the idea of the whole lecture. Keep a small array of `m` slots, and send every key to slot `key mod m`, the remainder when the key is divided by `m`. A key of 10⁹ lands in one of `m` places. Two keys can land in the same place, and that is fine if a slot holds a short list of the keys sent to it. The table has four parts:

1. A **hash function** turns a key into a whole number. The same key must give the same number every time, or you would look in the wrong place.
2. The **bucket** of a key is that number mod `m`.
3. Each bucket holds a **chain**: the list of keys that landed in it.
4. To **look up** a key, compute its bucket and compare the keys in that chain one by one. To **add** a key, do the same and append it if it is not there.

```mermaid
flowchart LR
  K["key<br>73"] --> H["hash function<br>73 mod 7 = 3"]
  H --> B["bucket 3"]
  B --> C["chain: 59, 31, 73<br>compare one by one"]
  C --> R["found after 3 looks"]
```

Here are eight keys in a table of seven buckets, written out in full. The table is a list of lists, the lookup counts the keys it compares, and nothing else is hidden.

<!-- play: hash-table -->
````carousel

```python
# A hash set drawn as buckets: a key goes to bucket key % m, and each
# bucket is a short list of the keys that landed there.
m = 7
keys = [18, 41, 22, 44, 59, 32, 31, 73]
buckets = [[] for _ in range(m)]

for key in keys:
    b = key % m
    if key not in buckets[b]:
        buckets[b].append(key)

for b in range(m):
    print(f"bucket {b}: {buckets[b]}")


# How many keys do we compare before we know the answer?
def lookup(key):
    looks = 0
    for k in buckets[key % m]:
        looks += 1
        if k == key:
            return True, looks
    return False, looks


for key in [73, 18, 100]:
    found, looks = lookup(key)
    print(f"{key}: {'found' if found else 'not found'}, looks={looks}")
```

```text
bucket 0: []
bucket 1: [22]
bucket 2: [44]
bucket 3: [59, 31, 73]
bucket 4: [18, 32]
bucket 5: []
bucket 6: [41]
73: found, looks=3
18: found, looks=1
100: not found, looks=1
```

<!-- slide -->

```javascript
// A hash set drawn as buckets: a key goes to bucket key % m, and each
// bucket is a short list of the keys that landed there.
const m = 7;
const keys = [18, 41, 22, 44, 59, 32, 31, 73];
const buckets = Array.from({ length: m }, () => []);

for (const key of keys) {
  const b = key % m;
  if (!buckets[b].includes(key)) buckets[b].push(key);
}

for (let b = 0; b < m; b++) {
  console.log(`bucket ${b}: [${buckets[b].join(", ")}]`);
}

// How many keys do we compare before we know the answer?
function lookup(key) {
  let looks = 0;
  for (const k of buckets[key % m]) {
    looks += 1;
    if (k === key) return [true, looks];
  }
  return [false, looks];
}

for (const key of [73, 18, 100]) {
  const [found, looks] = lookup(key);
  console.log(`${key}: ${found ? "found" : "not found"}, looks=${looks}`);
}
```

```text
bucket 0: []
bucket 1: [22]
bucket 2: [44]
bucket 3: [59, 31, 73]
bucket 4: [18, 32]
bucket 5: []
bucket 6: [41]
73: found, looks=3
18: found, looks=1
100: not found, looks=1
```

````

Read the buckets. Bucket 3 holds three keys, 59, 31 and 73, because 59, 31 and 73 all leave remainder 3 when divided by 7. Bucket 4 holds 18 and 32, and buckets 0 and 5 are empty. Finding 73 takes 3 looks: it is the third key in its chain. Finding 18 takes 1. Looking for 100 sends you to bucket 2, which holds only 44, so you know in 1 look that 100 is not there. A lookup costs its place in the chain, so what matters is how long the chains are. Finding every stored key once costs 1 + 1 + (1 + 2 + 3) + (1 + 2) + 1 = 12 looks, 1.5 per key.

Compare that with the other ways to answer "is this key in here?":

| Structure | Is the key in? | Add a key |
|---|---|---|
| Unsorted list | up to n looks | 1 step |
| Sorted list | about log₂ n looks | up to n steps, to shift the rest along |
| Hash table | about 1 look on average | about 1 step on average |

The table pays for that with memory (it needs empty buckets), with order (it keeps none that you can use to ask for "the next larger key"), and with a promise that holds on average and not always. The next two sections are about that promise.

## Hash functions

For whole numbers, `key mod m` is the usual start. For text, you need a function that turns a string into a number, and the first idea that comes to mind is a bad one: add up the letter codes. Any two words made of the same letters then collide, whatever the table size, because addition does not care about order. A **polynomial hash** multiplies by a base before adding each letter, so the position of a letter matters:

````carousel

```python
# Two ways to turn a word into a bucket number. Adding the letter codes
# gives the same number for every rearrangement of the letters; a
# polynomial hash (multiply by 31 at each letter) tells them apart.
def hash_sum(word, m):
    return sum(ord(c) for c in word) % m


def hash_poly(word, m):
    h = 0
    for c in word:
        h = (h * 31 + ord(c)) % m
    return h


m = 1009
for w in ["listen", "silent", "enlist", "stone", "notes", "tones"]:
    print(f"{w:7} sum {hash_sum(w, m):4}   poly {hash_poly(w, m):4}")
```

```text
listen  sum  655   poly  857
silent  sum  655   poly  683
enlist  sum  655   poly   41
stone   sum  553   poly  734
notes   sum  553   poly  185
tones   sum  553   poly  171
```

<!-- slide -->

```javascript
// Two ways to turn a word into a bucket number. Adding the letter codes
// gives the same number for every rearrangement of the letters; a
// polynomial hash (multiply by 31 at each letter) tells them apart.
function hashSum(word, m) {
  let total = 0;
  for (const c of word) total += c.charCodeAt(0);
  return total % m;
}

function hashPoly(word, m) {
  let h = 0;
  for (const c of word) h = (h * 31 + c.charCodeAt(0)) % m;
  return h;
}

const m = 1009;
for (const w of ["listen", "silent", "enlist", "stone", "notes", "tones"]) {
  const a = String(hashSum(w, m)).padStart(4);
  const b = String(hashPoly(w, m)).padStart(4);
  console.log(`${w.padEnd(7)} sum ${a}   poly ${b}`);
}
```

```text
listen  sum  655   poly  857
silent  sum  655   poly  683
enlist  sum  655   poly   41
stone   sum  553   poly  734
notes   sum  553   poly  185
tones   sum  553   poly  171
```

````

All three anagrams of `listen` give 655 with the sum, and all three of `stone`, `notes` and `tones` give 553. With the polynomial hash they land in six different buckets. That is a **uniform** spread, which a good hash function aims for: Wikipedia puts it as a fundamental requirement, because a non-uniform distribution increases the number of collisions and the cost of resolving them.

Two things about real hash functions are worth knowing:

- The hash of a table is not the hash of cryptography. A cryptographic hash such as SHA-256 is built so that nobody can find two inputs with the same output, which makes it heavier than a table needs. A table only needs a function that is fast and spreads typical keys out.
- Python adds a random per-process seed to the hash of a string, so the same word can hash to a different number in two runs of a program. The Python FAQ shows `'Python'` and `'python'`, which differ in one bit, hashing to numbers with nothing in common. Never save a Python hash to a file and expect to read it back later, and never rely on the order of a set.

## Crowded tables and the worst case

How long is a chain? With `n` keys in `m` buckets and a good spread, an average chain holds `n / m` keys. That ratio is the **load factor**. The program below puts the same 1,000 pseudo-random keys into tables of four sizes and counts the looks it would take to find every key once. The last line uses keys that are a bad match for the table:

````carousel

```python
# Put 1,000 keys into tables of different sizes and measure the chains.
def measure(keys, m):
    chains = [0] * m
    for k in keys:
        chains[k % m] += 1
    longest = max(chains)
    # the key at place p of its chain takes p looks to find
    looks = sum(c * (c + 1) // 2 for c in chains)
    return longest, looks


# "Random" keys from a small generator, the same in every language.
keys, x = [], 12345
for _ in range(1000):
    x = x * 48271 % 2147483647
    keys.append(x)

for m in [10, 100, 1000, 10000]:
    longest, looks = measure(keys, m)
    load = f"{1000 / m:g}"
    print(f"m={m:<6}load={load:<6}longest={longest:<5}looks={looks:,}")

# The same table when every key is a multiple of 1,000.
same = [1000 * i for i in range(1000)]
longest, looks = measure(same, 1000)
print(f"multiples of 1000: longest={longest}, looks={looks:,}")
```

```text
m=10    load=100   longest=114  looks=50,814
m=100   load=10    longest=17   looks=5,898
m=1000  load=1     longest=5    looks=1,460
m=10000 load=0.1   longest=3    looks=1,044
multiples of 1000: longest=1000, looks=500,500
```

<!-- slide -->

```javascript
// Put 1,000 keys into tables of different sizes and measure the chains.
function measure(keys, m) {
  const chains = new Array(m).fill(0);
  for (const k of keys) chains[k % m] += 1;
  const longest = Math.max(...chains);
  // the key at place p of its chain takes p looks to find
  let looks = 0;
  for (const c of chains) looks += (c * (c + 1)) / 2;
  return [longest, looks];
}

// "Random" keys from a small generator, the same in every language.
const keys = [];
let x = 12345;
for (let i = 0; i < 1000; i++) {
  x = (x * 48271) % 2147483647;
  keys.push(x);
}

for (const m of [10, 100, 1000, 10000]) {
  const [longest, looks] = measure(keys, m);
  const load = String(1000 / m);
  const cols = [`m=${m}`.padEnd(8), `load=${load}`.padEnd(11)];
  cols.push(`longest=${longest}`.padEnd(13));
  console.log(cols.join("") + `looks=${looks.toLocaleString("en-US")}`);
}

// The same table when every key is a multiple of 1,000.
const same = Array.from({ length: 1000 }, (_, i) => 1000 * i);
const [longest, looks] = measure(same, 1000);
const total = looks.toLocaleString("en-US");
console.log(`multiples of 1000: longest=${longest}, looks=${total}`);
```

```text
m=10    load=100   longest=114  looks=50,814
m=100   load=10    longest=17   looks=5,898
m=1000  load=1     longest=5    looks=1,460
m=10000 load=0.1   longest=3    looks=1,044
multiples of 1000: longest=1000, looks=500,500
```

````

Read the measurements. At a load of 100 (1,000 keys in 10 buckets) the longest chain is 114 and finding every key costs 50,814 looks, about 51 each: the table is ten lists. At a load of 10 the cost is 5,898, about 6 each. At a load of 1 it is 1,460, about 1.5 each, and at a load of 0.1 it is 1,044: spare buckets stop helping once nearly every key has a bucket to itself. The last line is the bad case: keys that are all multiples of 1,000, in a table of 1,000 buckets, all have remainder 0. One chain holds every key, finding all of them costs 1 + 2 + … + 1,000 = 500,500 looks, and the table has become the plain list it was supposed to replace.

> [!model] A hash table is fast when the load stays low and the keys spread out. It keeps the load low by **resizing**: when the table gets too full it builds one with about twice the buckets and inserts every key again. That costs O(n) once, but it happens after about n more inserts, so the cost per insert stays O(1) on average. The Python documentation calls this "amortized": an individual operation may occasionally be O(n) when the storage is resized, but the cost is spread over many operations.

How full is too full depends on the design. Wikipedia gives a maximum load factor of typically 1 to 3 for tables with a chain in each bucket, and around 0.6 to 0.75 for open addressing, the other common design, where every key is stored in the bucket array itself and a collision is resolved by probing for the next free place. The table drawn here is the first kind because it is the easier one to see.

The Python documentation states the promise carefully. The times it lists for a `dict` are **average-case**: they assume the hash function is robust enough to make collisions uncommon and that keys are well distributed. In the worst case, when every key hashes to the same value, each of those O(1) operations takes O(n), and a set has the same caveats. Hash randomization exists for exactly this: the Python documentation says it is intended to protect against a denial of service caused by carefully chosen inputs that exploit the worst-case performance of building a dict, which is O(n²).

> [!pitfall] "A hash table is O(1)" is a fair summary for solving problems and an unfair one for describing the structure. Say "O(1) on average" or "O(1) amortized" in an interview, and be ready to say what the worst case is and why it needs an unusual set of keys.

## Sets and maps in Python and JavaScript

You will rarely write the table yourself. Every language has one, and the five operations you need are the same everywhere:

| | Python | JavaScript | Cost |
|---|---|---|---|
| A set: is `x` in? | `x in s` | `s.has(x)` | O(1) average |
| A set: add, remove | `s.add(x)`, `s.discard(x)` | `s.add(x)`, `s.delete(x)` | O(1) average |
| A map: get | `d[k]`, `d.get(k, 0)` | `m.get(k) ?? 0` | O(1) average |
| A map: set, delete | `d[k] = v`, `del d[k]` | `m.set(k, v)`, `m.delete(k)` | O(1) average |
| How many | `len(d)` | `m.size` | O(1) |
| Is `x` in a **list**? | `x in lst` | `lst.includes(x)` | O(n) |
| In what order? | a `dict` keeps insertion order; a `set` makes no promise | a `Map` and a `Set` iterate in insertion order | |

The last rows are the reason to learn this: `x in lst` is a scan of the whole list, and a set answers the same question in one look. The Python documentation lists membership of a `dict` and a `set` as O(1) and of a list as O(n), and adds that `add` and `d[k] = v` are amortized. A `dict` has kept insertion order since Python 3.7. JavaScript's specification asks only that a `Map` give access times that are sublinear on average, which MDN notes a hash table or a search tree could provide; in practice you can treat it as O(1).

Counting is the job you will do most. The value stored under a key is how often it has appeared, and `d.get(k, 0) + 1` (in JavaScript, `(m.get(k) ?? 0) + 1`) adds one, with 0 as the answer for a key never seen:

````carousel

```python
# A set answers "is it in here?"; a dict stores a value for each key.
seen = set()
for x in [4, 9, 4, 7, 9, 4]:
    print(x, "already seen" if x in seen else "new")
    seen.add(x)
print(len(seen), sorted(seen))

# Counting: the value of each key is how often it has appeared.
counts = {}
for ch in "mississippi":
    counts[ch] = counts.get(ch, 0) + 1
print(" ".join(f"{k}={v}" for k, v in counts.items()))
print(counts.get("z", 0), "yes" if "z" in counts else "no", len(counts))
del counts["m"]
print(" ".join(f"{k}={v}" for k, v in counts.items()))
```

```text
4 new
9 new
4 already seen
7 new
9 already seen
4 already seen
3 [4, 7, 9]
m=1 i=4 s=4 p=2
0 no 4
i=4 s=4 p=2
```

<!-- slide -->

```javascript
// A Set answers "is it in here?"; a Map stores a value for each key.
const seen = new Set();
for (const x of [4, 9, 4, 7, 9, 4]) {
  console.log(x, seen.has(x) ? "already seen" : "new");
  seen.add(x);
}
const sorted = [...seen].sort((p, q) => p - q);
console.log(seen.size, `[${sorted.join(", ")}]`);

// Counting: the value of each key is how often it has appeared.
const counts = new Map();
for (const ch of "mississippi") {
  counts.set(ch, (counts.get(ch) ?? 0) + 1);
}
const show = (m) => [...m].map(([k, v]) => `${k}=${v}`).join(" ");
console.log(show(counts));
const missing = counts.get("z") ?? 0;
console.log(missing, counts.has("z") ? "yes" : "no", counts.size);
counts.delete("m");
console.log(show(counts));
```

```text
4 new
9 new
4 already seen
7 new
9 already seen
4 already seen
3 [4, 7, 9]
m=1 i=4 s=4 p=2
0 no 4
i=4 s=4 p=2
```

````

The first loop is the whole use of a set: ask before you add. The second counts the letters of `mississippi` into `m=1 i=4 s=4 p=2`. Python's `collections.Counter` does the counting loop for you, and JavaScript has no built-in equivalent, so the loop above is worth knowing by heart.

### What can be a key

Not every value can be a key. A key must keep the same hash for as long as it sits in the table, so a value that can change is a bad key. The Python FAQ explains why: if a mutable key changed, its hash would change too, and since whoever changed it could not tell it was a key, it could not be moved in the table, so a lookup for it would fail. Python therefore refuses to hash a list, a `dict` or a `set` (a `TypeError`) and accepts a `tuple` of hashable things. Keys that compare equal are one key: the Python documentation notes that `1`, `1.0` and `True` index the same entry.

JavaScript has the opposite problem. Anything can be a `Map` key, but MDN says an object key is compared by identity, not by value, so an equal copy of an array is a different key. And a plain object, which many programs use as a map, turns every key into a string, so `1` and `"1"` are one key:

````carousel

```python
# A key must be hashable: it cannot change while it sits in the table.
grid = {}
grid[(2, 3)] = "a tuple works"
print(grid[(2, 3)])
try:
    grid[[2, 3]] = "a list does not"
except TypeError as err:
    print("a list raises", type(err).__name__)

# Equal values find each other, even when they are different objects.
print(grid[(1 + 1, 3)])
```

```text
a tuple works
a list raises TypeError
a tuple works
```

<!-- slide -->

```javascript
// A Map finds an object by identity, so an array is a poor key.
const grid = new Map();
grid.set([2, 3], "an array");
console.log(grid.get([2, 3]) ?? "not found: a different array");

// Build one string from the parts instead: equal parts, equal key.
const key = (r, c) => `${r},${c}`;
grid.set(key(2, 3), "a string key works");
console.log(grid.get(key(1 + 1, 3)));

// A plain object turns every key into a string.
const obj = {};
obj[1] = "number";
obj["1"] = "string";
console.log(Object.keys(obj).length, obj[1]);
```

```text
not found: a different array
a string key works
1 string
```

````

Python prints `a tuple works`, then `a list raises TypeError` (the message under it says the type is unhashable, in wording that changes between Python versions, so the program prints only the kind of error), and an equal tuple built another way finds the same entry. JavaScript prints that a copy of the array is not found, that a string built from the parts is, and that the plain object has one key, not two. The habit this gives you for a grid or a pair of numbers: a `tuple` in Python, a string like `` `${r},${c}` `` in JavaScript.

## Counting: frequencies, repeats and overlaps

Count first, then ask questions of the counts. Three questions from the day's problems, answered by the same loop:

- **The first repeating element:** which repeated value has the earliest first appearance? Count every value, then scan the list from the left and return the first value whose count is above 1.
- **Exactly K occurrences:** add up (or list) the values whose count is exactly `k`.
- **Common elements of two lists, each as many times as it appears in both:** count one list, then walk the other and spend one count for each match.

There is a trap in the first one, and it is the reason to have both versions in front of you. "The value whose second copy comes first" and "the repeated value whose first copy comes first" sound alike and are different questions. In `[10, 5, 3, 4, 3, 5, 6]` the second 3 (index 4) arrives before the second 5 (index 5), so the first value to repeat is 3. But the first 5 (index 1) arrives before the first 3 (index 2), so the first repeating element is 5.

````carousel

```python
# One pass of counting answers several questions.
def first_repeating(a):
    # the repeated value whose first appearance comes earliest
    count = {}
    for x in a:
        count[x] = count.get(x, 0) + 1
    for x in a:
        if count[x] > 1:
            return x
    return -1


def first_to_repeat(a):
    # the value whose second appearance comes earliest
    seen = set()
    for x in a:
        if x in seen:
            return x
        seen.add(x)
    return -1


def sum_exactly_k(a, k):
    count = {}
    for x in a:
        count[x] = count.get(x, 0) + 1
    hits = [x for x, c in count.items() if c == k]
    return sum(hits) if hits else -1


def common(a, b):
    left = {}
    for x in a:
        left[x] = left.get(x, 0) + 1
    out = []
    for x in b:
        if left.get(x, 0) > 0:
            left[x] -= 1
            out.append(x)
    return sorted(out)


a = [10, 5, 3, 4, 3, 5, 6]
print(first_repeating(a), first_to_repeat(a))
print(sum_exactly_k(a, 2), sum_exactly_k(a, 3))
print(common([1, 2, 2, 3, 4, 2], [2, 2, 5, 3, 2, 2, 1]))
```

```text
5 3
8 -1
[1, 2, 2, 2, 3]
```

<!-- slide -->

```javascript
// One pass of counting answers several questions.
function tally(a) {
  const count = new Map();
  for (const x of a) count.set(x, (count.get(x) ?? 0) + 1);
  return count;
}

function firstRepeating(a) {
  // the repeated value whose first appearance comes earliest
  const count = tally(a);
  for (const x of a) if (count.get(x) > 1) return x;
  return -1;
}

function firstToRepeat(a) {
  // the value whose second appearance comes earliest
  const seen = new Set();
  for (const x of a) {
    if (seen.has(x)) return x;
    seen.add(x);
  }
  return -1;
}

function sumExactlyK(a, k) {
  let total = 0;
  let any = false;
  for (const [x, c] of tally(a)) {
    if (c === k) {
      total += x;
      any = true;
    }
  }
  return any ? total : -1;
}

function common(a, b) {
  const left = tally(a);
  const out = [];
  for (const x of b) {
    if ((left.get(x) ?? 0) > 0) {
      left.set(x, left.get(x) - 1);
      out.push(x);
    }
  }
  return out.sort((p, q) => p - q);
}

const a = [10, 5, 3, 4, 3, 5, 6];
console.log(firstRepeating(a), firstToRepeat(a));
console.log(sumExactlyK(a, 2), sumExactlyK(a, 3));
const both = common([1, 2, 2, 3, 4, 2], [2, 2, 5, 3, 2, 2, 1]);
console.log(`[${both.join(", ")}]`);
```

```text
5 3
8 -1
[1, 2, 2, 2, 3]
```

````

The first line prints `5 3`: the two questions, two answers. The seen-set version stops early and finds 3, and the counting version needs two passes and finds 5. Check which question you were asked before you pick one. The second line prints `8 -1`: the values 5 and 3 occur exactly twice, so the sum is 8, and no value occurs three times, so the answer is -1. The last line, `[1, 2, 2, 2, 3]`, is the overlap of two lists: 2 occurs 3 times in the first and 4 in the second, so it counts 3 times. Counting does it in one pass over each list. The other way, sorting both and walking them together, costs O(n log n) and gives the same answer.

## Two-sum lookups

> Given a list and a target, find two positions i < j with `a[i] + a[j] = target`.

**Brute force.** Try every pair: n(n − 1) / 2 sums. For 100,000 values that is 4,999,950,000, too slow (lecture 18). **Sorting** and moving a pointer in from each end solves it in O(n log n), but the sort moves the values, so the positions are lost unless you carry them along. **What it repeats:** for each `a[j]`, the loop searches the rest of the list for `target − a[j]`. That is a membership question, and a table answers it in one look.

So go through the list once, left to right. For each value, ask the table of the values already passed whether it holds `target − value`. If it does, the table also says where, and the pair is found. If not, store the value and its index and move on.

<!-- play: pair-lookup -->
````carousel

```python
# Find i < j with a[i] + a[j] == target in one pass.
def pair_with_sum(a, target):
    seen = {}                       # value -> index where we met it
    for j, x in enumerate(a):
        i = seen.get(target - x)    # one lookup instead of a loop
        if i is not None:
            return i, j
        seen[x] = j                 # stored after the look, so an item
    return None                     # never pairs with itself


cases = [([2, 7, 11, 15], 9), ([3, 2, 4], 6), ([3, 3], 6), ([1, 2, 3], 7)]
for a, target in cases:
    found = pair_with_sum(a, target)
    where = "none" if found is None else f"{found[0]} and {found[1]}"
    print(f"{a}, target {target}: {where}")


# The cost when no pair works: 1,000 even numbers and the target 1.
a = [2 * i for i in range(1000)]
sums = 0
for i in range(len(a)):
    for j in range(i + 1, len(a)):
        sums += 1          # a[i] + a[j] is never 1
lookups = 0
seen = set()
for x in a:
    lookups += 1
    if 1 - x in seen:
        break
    seen.add(x)
print(f"every pair: {sums:,} sums; with a set: {lookups:,} lookups")
```

```text
[2, 7, 11, 15], target 9: 0 and 1
[3, 2, 4], target 6: 1 and 2
[3, 3], target 6: 0 and 1
[1, 2, 3], target 7: none
every pair: 499,500 sums; with a set: 1,000 lookups
```

<!-- slide -->

```javascript
// Find i < j with a[i] + a[j] === target in one pass.
function pairWithSum(a, target) {
  const seen = new Map();             // value -> index where we met it
  for (let j = 0; j < a.length; j++) {
    const i = seen.get(target - a[j]); // one lookup instead of a loop
    if (i !== undefined) return [i, j];
    seen.set(a[j], j);                // stored after the look, so an item
  }                                   // never pairs with itself
  return null;
}

const cases = [
  [[2, 7, 11, 15], 9], [[3, 2, 4], 6], [[3, 3], 6], [[1, 2, 3], 7],
];
for (const [a, target] of cases) {
  const found = pairWithSum(a, target);
  const where = found === null ? "none" : `${found[0]} and ${found[1]}`;
  console.log(`[${a.join(", ")}], target ${target}: ${where}`);
}

// The cost when no pair works: 1,000 even numbers and the target 1.
const a = Array.from({ length: 1000 }, (_, i) => 2 * i);
let sums = 0;
for (let i = 0; i < a.length; i++) {
  // a[i] + a[j] is never 1, so every pair is tried
  for (let j = i + 1; j < a.length; j++) sums += 1;
}
let lookups = 0;
const seen = new Set();
for (const x of a) {
  lookups += 1;
  if (seen.has(1 - x)) break;
  seen.add(x);
}
const fmt = (n) => n.toLocaleString("en-US");
const [s, l] = [fmt(sums), fmt(lookups)];
console.log(`every pair: ${s} sums; with a set: ${l} lookups`);
```

```text
[2, 7, 11, 15], target 9: 0 and 1
[3, 2, 4], target 6: 1 and 2
[3, 3], target 6: 0 and 1
[1, 2, 3], target 7: none
every pair: 499,500 sums; with a set: 1,000 lookups
```

````

The four cases show what the order of the two steps does. For `[3, 2, 4]` and a target of 6 the answer is positions 1 and 2, the values 2 and 4. The 3 at position 0 does not pair with itself: it looks up `6 − 3 = 3` while the table is still empty, and is only stored after. If the program stored first and looked second, the 3 would find itself and report positions 0 and 0. For `[3, 3]` the second 3 finds the first, which is right. The last case has no pair, so every value is looked up once and nothing is found.

The cost is on the last line: with no pair, every pair is 499,500 sums and the set needs 1,000 lookups. The table is O(n) on average and uses O(n) memory, and the sorted version is O(n log n) and needs almost none, so which is better depends on whether memory or positions matter more.

## A running total seen twice

The prefix sums of lecture 11 make a question about a run into a question about two numbers: the sum of `a[l..r]` is `P[r + 1] − P[l]`. That difference is zero exactly when the two totals are **equal**. So "does some run of the list add up to zero?" becomes "does a running total ever appear twice?", and a set answers that.

Go through the list adding each value to a running total. Keep a map from each total to the **first** `k` at which the total had that value, starting with `P[0] = 0` at `k = 0`. When a total comes round again, the values between its two places add up to zero, and the run has `k − first` values. To get the longest run you keep the first place and never overwrite it with a later one: the earliest place gives the longest run.

<!-- play: total-twice -->
````carousel

```python
# P[k] is the sum of the first k items, so P[b] - P[a] is the sum of
# a[a..b-1]. Two equal running totals: the items between them add to 0.
def longest_zero_run(a):
    first = {0: 0}            # total -> the first k at which we had it
    total, best, where = 0, 0, None
    for k, x in enumerate(a, 1):
        total += x
        if total in first:
            start = first[total]
            print(f"  k={k}: total {total} was first at k={start}, "
                  f"length {k - start}")
            if k - start > best:
                best, where = k - start, (start, k - 1)
        else:
            first[total] = k  # keep the FIRST k: it gives the longest run
    return best, where


a = [3, 4, -7, 1, 3, 3, 1, -4, 5]
best, where = longest_zero_run(a)
lo, hi = where
print(f"longest: a[{lo}..{hi}] = {a[lo:hi + 1]}, length {best}")
print("[1, 2, 3, 4]: longest", longest_zero_run([1, 2, 3, 4])[0])
```

```text
  k=3: total 0 was first at k=0, length 3
  k=6: total 7 was first at k=2, length 4
  k=8: total 4 was first at k=5, length 3
longest: a[2..5] = [-7, 1, 3, 3], length 4
[1, 2, 3, 4]: longest 0
```

<!-- slide -->

```javascript
// P[k] is the sum of the first k items, so P[b] - P[a] is the sum of
// a[a..b-1]. Two equal running totals: the items between them add to 0.
function longestZeroRun(a) {
  const first = new Map([[0, 0]]);  // total -> the first k we had it at
  let total = 0;
  let best = 0;
  let where = null;
  for (let k = 1; k <= a.length; k++) {
    total += a[k - 1];
    if (first.has(total)) {
      const start = first.get(total);
      console.log(`  k=${k}: total ${total} was first at k=${start}, ` +
        `length ${k - start}`);
      if (k - start > best) {
        best = k - start;
        where = [start, k - 1];
      }
    } else {
      first.set(total, k);          // keep the FIRST k: longest run
    }
  }
  return [best, where];
}

const a = [3, 4, -7, 1, 3, 3, 1, -4, 5];
const [best, where] = longestZeroRun(a);
const [lo, hi] = where;
const run = a.slice(lo, hi + 1).join(", ");
console.log(`longest: a[${lo}..${hi}] = [${run}], length ${best}`);
console.log("[1, 2, 3, 4]: longest", longestZeroRun([1, 2, 3, 4])[0]);
```

```text
  k=3: total 0 was first at k=0, length 3
  k=6: total 7 was first at k=2, length 4
  k=8: total 4 was first at k=5, length 3
longest: a[2..5] = [-7, 1, 3, 3], length 4
[1, 2, 3, 4]: longest 0
```

````

The totals of `3, 4, -7, 1, 3, 3, 1, -4, 5` are 0, 3, 7, 0, 1, 4, 7, 8, 4, 9. The total 0 comes back at k = 3, so the first three values add up to 0 (length 3). The total 7 comes back at k = 6, first seen at k = 2, so `a[2..5]` is `-7, 1, 3, 3`: length 4, the longest. The total 4 comes back at k = 8, first seen at k = 5: length 3. The list `1, 2, 3, 4` never repeats a total and has no such run. The starting entry `P[0] = 0` is what lets a run that begins at the very first value count: the total 0 is already in the map before any value is added.

The next lecture takes the same idea one step further: to count the runs with a given sum rather than find one, the map stores how many times each total has appeared.

## Two more patterns

Two short programs use the same two tools in a different way.

**Last seen.** To find the smallest distance between two equal values, keep a map from each value to the index where it was last seen. At each position, if the value is already in the map, the gap to its previous place is a candidate, and the map is then updated to the new place. Keeping only the latest index is right here, because the nearest earlier copy is always the last one.

**Toggle.** To decide whether the letters of a word can be rearranged into a palindrome, add each letter to a set the first time and remove it the second time. What is left is the letters that appeared an odd number of times. A palindrome has at most one such letter, the middle one.

````carousel

```python
# Last seen: the smallest gap between two equal items, or -1.
def min_gap(a):
    last, best = {}, -1
    for i, x in enumerate(a):
        if x in last and (best == -1 or i - last[x] < best):
            best = i - last[x]
        last[x] = i
    return best


# Toggle: a letter is added the first time and removed the second, so
# what is left is the letters seen an odd number of times. A word can be
# rearranged into a palindrome when at most one letter is left.
def can_be_palindrome(word):
    odd = set()
    for c in word:
        if c in odd:
            odd.remove(c)
        else:
            odd.add(c)
    return len(odd) <= 1


print(min_gap([1, 2, 1, 4, 5, 4, 4]), min_gap([1, 2, 3]))
for w in ["carrace", "aabb", "hello"]:
    print(w, "yes" if can_be_palindrome(w) else "no")
```

```text
1 -1
carrace yes
aabb yes
hello no
```

<!-- slide -->

```javascript
// Last seen: the smallest gap between two equal items, or -1.
function minGap(a) {
  const last = new Map();
  let best = -1;
  for (let i = 0; i < a.length; i++) {
    if (last.has(a[i]) && (best === -1 || i - last.get(a[i]) < best)) {
      best = i - last.get(a[i]);
    }
    last.set(a[i], i);
  }
  return best;
}

// Toggle: a letter is added the first time and removed the second, so
// what is left is the letters seen an odd number of times. A word can be
// rearranged into a palindrome when at most one letter is left.
function canBePalindrome(word) {
  const odd = new Set();
  for (const c of word) {
    if (odd.has(c)) odd.delete(c);
    else odd.add(c);
  }
  return odd.size <= 1;
}

console.log(minGap([1, 2, 1, 4, 5, 4, 4]), minGap([1, 2, 3]));
for (const w of ["carrace", "aabb", "hello"]) {
  console.log(w, canBePalindrome(w) ? "yes" : "no");
}
```

```text
1 -1
carrace yes
aabb yes
hello no
```

````

The first line prints `1 -1`: in `1, 2, 1, 4, 5, 4, 4` the nearest equal pair is the two 4s at positions 5 and 6, and `1, 2, 3` has no equal pair. `carrace` can become `racecar` and `aabb` can become `abba`, but `hello` has three letters (`h`, `e`, `o`) left over, so it cannot.

## When hashing is the wrong tool

- **You need order.** A hash table keeps no useful order. "The smallest key at least 50", "the next larger value" and "everything between 20 and 30" need a sorted list, a sort, or a balanced tree. This is lecture 17's ground.
- **The keys are small whole numbers.** If the keys run from 0 to a few thousand, a counting array is smaller and faster (lecture 18).
- **Memory is tight.** A table keeps empty buckets and stores each key with its bookkeeping, so it uses several times the memory of an array of the same keys.
- **You need a hard guarantee.** The O(1) is an average. Where an adversary could choose the keys, or one slow operation during a resize is unacceptable, sorting gives O(n log n) every time.
- **The keys are decimals.** Floating-point numbers that look equal need not be equal: `0.1 + 0.2 == 0.3` is false in both Python and JavaScript, so a key computed one way misses the same number computed another way. Use whole numbers or strings, or round to a whole number first.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| "Have I seen this?" | A set | `x in list`: up to n looks each time |
| Counting occurrences | `d[k] = d.get(k, 0) + 1` | `list.count(k)` in a loop: n² |
| "First repeating element" | Count, then scan from the left | Return the first value found twice while scanning: that is a different question |
| Two-sum in one pass | Look up the other half, then store the value | Store, then look up: the value pairs with itself |
| Longest zero-sum run | Keep the first place each total appeared | Overwrite it with the latest place |
| A zero-sum run from the first value | Start the map with total 0 at place 0 | Start with an empty map |
| A pair or a cell as a key in Python | A `tuple` | A `list`: a `TypeError`, because a list is unhashable |
| A pair or a cell as a key in JavaScript | A string such as `` `${r},${c}` `` | An array: it is found only by identity |
| A plain JavaScript object as a map | Use a `Map` | Trust `1` and `"1"` to stay different keys |
| Keys that are decimals | Whole numbers or strings | `0.1 + 0.2` as a key |
| Counting letters of a lowercase word | A counting array of 26 | A map you did not need |
| Printing a Python `set` | Sort it first | Rely on its order |
| Saying the cost | "O(1) on average, O(n) in the worst case" | "O(1)" with no qualifier |

## Cheat sheet

| When you see | Think |
|---|---|
| "Is it in the list?" asked many times | Build a set once, then O(1) per question |
| "How many of each?", "most common", "exactly k times" | A map from value to count |
| "Appears twice", "first repeat", "duplicates" | A set, or a count: read which question |
| "Two values that add up to a target" | Look up `target − value`, then store the value |
| "A run that adds up to 0 (or k)" | Prefix sums, and a map from each total to its first place |
| "Nearest equal values" | A map from value to last index |
| "Can the letters form a palindrome?" | Toggle each letter in a set: at most one left |
| "The same elements in two lists" | Count one, spend the counts with the other |
| Keys are 0 to a few thousand | A counting array |
| "The smallest key above x", "in order" | Sort, or a sorted structure, not a hash table |

```mermaid
flowchart TD
  Q["What does the problem ask?"] --> A{"Seen before?<br>In both lists?"}
  A -->|yes| S["Set"]
  Q --> B{"How many?<br>Where?<br>What goes with it?"}
  B -->|yes| M["Map: key to count,<br>index or value"]
  Q --> C{"Smallest, next larger,<br>or in sorted order?"}
  C -->|yes| T["Sort first<br>a hash table keeps no order"]
  Q --> D{"Keys are 0 to a few<br>thousand?"}
  D -->|yes| N["Counting array<br>lecture 18"]
```

## Real-world examples

- **Every language's dictionary.** Python's `dict` and `set` and JavaScript's `Map` and `Set` are the structure of this lecture, and so is the lookup behind much of what a program does without saying so. The Python FAQ describes CPython's dictionaries as resizable hash tables.
- **Memoization.** `functools.lru_cache` saves the result of a call so a repeat call is a lookup. The Python documentation says a dictionary is used to cache the results, which is why the arguments of a cached function must be hashable.
- **De-duplication.** "Have I processed this event id?" is a set. A system that retries messages keeps the ids it has handled, so a retry that arrives twice is recognised and ignored.
- **Joins in a database.** A hash join builds a table of the join keys of the smaller side in memory and then looks up each row of the other side, one look per row, instead of comparing every row with every row.
- **Caches.** A cache is a map from a key (a web address, a user id, the arguments of a function) to an answer that was expensive to produce, and a hit is one lookup.

## Practice

### 1. Fill the table by hand

Put the keys `12, 7, 22, 17, 3, 8`, in this order, into a table of 5 buckets with `key mod 5`. How many looks does it take to find 17, and 8? Then do it with 7 buckets.

<details>
<summary>Answer</summary>

With 5 buckets: 12 mod 5 = 2, 7 mod 5 = 2, 22 mod 5 = 2, 17 mod 5 = 2, 3 mod 5 = 3, 8 mod 5 = 3. Bucket 2 holds `[12, 7, 22, 17]` and bucket 3 holds `[3, 8]`; the others are empty. Finding 17 takes **4** looks (it is the fourth in its chain) and finding 8 takes **2**.

With 7 buckets: bucket 0 holds `[7]`, bucket 1 holds `[22, 8]`, bucket 3 holds `[17, 3]` and bucket 5 holds `[12]`. The longest chain is 2, finding 17 takes **1** look and finding 8 takes **2**. Finding every key once takes 8 looks in all, against 13 with 5 buckets: more buckets, shorter chains.

</details>

### 2. Which repeat?

For `[7, 3, 9, 3, 7, 9, 1]`, what is the first repeating element, and what is the first value to repeat?

<details>
<summary>Answer</summary>

The value whose second copy comes first is **3**: scanning left to right with a set, the 3 at index 3 is the first value already in the set. The first repeating element is **7**: it appears again, and its first copy (index 0) comes before the first copy of any other repeated value (3 is at index 1, 9 at index 2). Counting gives 7 → 2, 3 → 2, 9 → 2, 1 → 1, and the first value in the list with a count above 1 is 7.

</details>

### 3. Two-sum by hand

Run the one-pass two-sum on `[4, 9, 1, 7, 3, 6]` with a target of 10. Write what is looked up and what is in the table at each step.

<details>
<summary>Answer</summary>

1. Value 4: look up 10 − 4 = 6. The table is empty, so no. Store 4 → 0.
2. Value 9: look up 1. Not in `{4}`. Store 9 → 1.
3. Value 1: look up 9. It is in the table at index 1. The pair is positions **1 and 2** (9 + 1 = 10), after **3** lookups.

There is a second answer: 4 + 6 = 10 at positions 0 and 5, which a double loop would reach first, as its fifth sum. A target can have several pairs, and the one-pass version returns the pair that is completed first, the one whose later position is smallest. The problems on the site say which pair they want.

</details>

### 4. Store first, look second

What does the one-pass two-sum return for `[3, 2, 4]` and a target of 6 if it stores each value before it looks up the other half? Why is this wrong?

<details>
<summary>Answer</summary>

At the first value, 3, the program stores 3 → 0 and then looks up 6 − 3 = 3, which it has just stored, and returns positions **0 and 0**: the value paired with itself. The correct pair is positions 1 and 2 (2 + 4). Looking first means the table holds only the values at earlier positions, so a match is always a different position.

</details>

### 5. A zero-sum run by hand

Find the longest run of `[1, 2, -3, 3, -1, 2, -2]` that adds up to zero. Write the running totals and the places where a total repeats.

<details>
<summary>Answer</summary>

The totals P[0] to P[7] are 0, 1, 3, 0, 3, 2, 4, 2. Three totals repeat:

- 0 at k = 3, first at k = 0: the run `a[0..2] = [1, 2, -3]`, length **3**.
- 3 at k = 4, first at k = 2: the run `a[2..3] = [-3, 3]`, length 2.
- 2 at k = 7, first at k = 5: the run `a[5..6] = [2, -2]`, length 2.

The longest is `[1, 2, -3]`, of length 3.

</details>

### 6. Which structure?

Name the structure for each: (a) is this name one of a million on the list? (b) how many times does each word occur in a book? (c) the ten most recent searches, newest first; (d) the smallest score above 50 among many; (e) how many of each digit are in a long number?

<details>
<summary>Answer</summary>

(a) A **set**: one look per question. (b) A **map** from word to count. (c) A **list** or a double-ended queue: the question is about order, and a hash table keeps none. (d) A **sorted** list or a sorted structure: "the smallest above 50" is an order question. (e) A **counting array of 10**: the keys are the digits 0 to 9, so no hashing is needed.

</details>

### 7. A colorful number

A number is colorful if the products of all its contiguous groups of digits are all different. Is 3245 colorful? Is 326?

<details>
<summary>Answer</summary>

For 3245 the products are: single digits 3, 2, 4, 5; pairs 3×2 = 6, 2×4 = 8, 4×5 = 20; triples 3×2×4 = 24, 2×4×5 = 40; and the whole number 3×2×4×5 = 120. All ten are different, so 3245 **is** colorful. For 326 the single digits are 3, 2, 6 and the pair 3×2 is also 6, so 6 appears twice and 326 is **not** colorful. A set of the products found so far catches the repeat at once.

</details>

## Project: a hash table of your own

1. Write a class `MyHashSet` with `add`, `contains` and `remove`, using a list of buckets and `key % m`. Start with 8 buckets.
2. Add a `looks` counter to `contains` and a method that reports the longest chain and the load factor. Insert 1,000 keys from a generator and print the three numbers at each of four table sizes. Compare your numbers with the lecture's.
3. Add resizing: when the load passes 1, build a table with twice the buckets and insert every key again. Print the number of resizes while you insert 100,000 keys, and the total number of keys moved during resizes. Is the total close to the number of keys inserted?
4. Make the keys adversarial: insert only multiples of your current number of buckets. Watch the longest chain grow, and watch resizing fail to help for as long as every key has remainder 0 (and then see what a bucket count that is not a divisor does).
5. Replace `key % m` with a polynomial hash on strings, insert the words of a text of your choice, and compare the longest chain with the sum-of-letter-codes hash.
6. Write the two-sum, the longest zero-sum run and the first repeating element with your own table instead of the built-in one, and run each against the built-in version on 500 small random lists.

## Interview questions

> [!interview] "How does a hash table work, and what does a lookup cost?"
> A hash function turns the key into a number, and the key lives in the bucket with that number, usually the number mod the table size. A lookup computes the bucket and checks the few keys in it, so the cost is about 1 plus the load factor: O(1) on average when the table is not crowded and the keys spread out. When keys collide, the bucket holds a chain, or the table probes for the next free place. When the load gets high, the table doubles and re-inserts every key, which is O(n) once and amortised O(1) per insert. The worst case, with every key in one bucket, is O(n).

> [!interview] "Given an array and a target, return two indices whose values add up to it."
> I would start with the double loop and say it is O(n²), then keep a map from each value to its index. For each value I look up `target − value` first and store the value second, so a value never pairs with itself. It is one pass, O(n) on average, and O(n) memory. If memory mattered more than the indices, I would sort and move two pointers in from the ends: O(n log n), almost no extra space.

> [!interview] "Find the longest subarray with a sum of zero."
> The sum of a[l..r] is P[r + 1] − P[l], so a run adds up to zero exactly when two prefix sums are equal. I keep a map from each prefix sum to the first place it appeared, starting with the sum 0 at place 0, and when a sum comes round again the run between the places has length `k − first`. I never overwrite the first place, because the earliest one gives the longest run. It is O(n) on average.

> [!interview] "Why can a tuple be a dictionary key in Python and a list cannot, and how do you key on a pair in JavaScript?"
> A key's hash must not change while it is in the table, and a list can be changed, so Python refuses to hash it. A tuple of hashable things cannot change, so it can be a key. In JavaScript a `Map` compares object keys by identity, so an equal copy of an array is a different key. I build a string such as `r,c` from the parts, which is equal whenever the parts are.

## Quiz

1. A table holds 1,000 keys in 100 buckets with a good spread. About how long is an average chain, and about how many looks does it take to find a key that is there?
   - A) 1 key, about 1 look
   - B) 10 keys, about 6 looks
   - C) 100 keys, about 50 looks
   - D) 1,000 keys, about 500 looks
2. Which of these cannot be a key of a Python `dict`?
   - A) `(1, 2)`
   - B) `"abc"`
   - C) `[1, 2]`
   - D) `42`
3. In `[10, 5, 3, 4, 3, 5, 6]`, which value is the first repeating element (the repeated value whose first appearance comes earliest)?
   - A) 10
   - B) 5
   - C) 3
   - D) 6
4. In the one-pass two-sum, why is the current value stored after the lookup and not before?
   - A) A dictionary cannot change while it is being read
   - B) So that a value is never paired with itself, as in `[3, 2, 4]` with a target of 6
   - C) To keep the table sorted
   - D) It makes the lookup faster
5. The running totals of `[2, 3, -5, 4]` are 0, 2, 5, 0, 4. What does the repeated 0 tell you?
   - A) The first three values add up to 0
   - B) The last value is 0
   - C) The list contains a 0
   - D) The whole list adds up to 0
6. Which of these is a hash table bad at?
   - A) Is this name on the list?
   - B) How many times does each word occur?
   - C) Give me the smallest key that is at least 50
   - D) Which values did I see twice?

<details>
<summary>Show Answer Key</summary>

1. **B**: 1,000 / 100 = 10 keys per bucket on average, and finding a key costs its place in the chain, about 6 on average (the lecture's measurement for 1,000 keys in 100 buckets is 5,898 looks for all 1,000, 5.9 each).
2. **C**: a list can change, so it cannot be hashed. A tuple of numbers, a string and an integer can.
3. **B**: 5 appears again, and its first copy (index 1) comes before the first copy of 3 (index 2). The value whose second copy comes first is 3, which is a different question.
4. **B**: stored first, the 3 would find itself (6 − 3 = 3) and the program would answer positions 0 and 0. Looked up first, the table holds only earlier positions.
5. **A**: P[3] = P[0] = 0, so a[0..2] = 2 + 3 − 5 = 0. The whole list adds up to 4, and none of its values is 0.
6. **C**: "the smallest key at least 50" is a question about order, and a hash table keeps none. The other three are set and map questions.

</details>

For more practice, take the full quiz set [Hashing: sets, maps and lookups](/practice/quiz/hashing-sets-maps-and-lookups/) (16 questions, each with an explanation).

## Glossary

- **Hash function:** a function that turns a key into a whole number, the same number every time for the same key. A table needs one that is fast and spreads keys out.
- **Hash table:** an array of buckets plus a hash function that says which bucket a key belongs in, so a lookup takes about one look on average.
- **Bucket:** one slot of the table, holding the keys whose hash sent them there.
- **Collision:** two different keys that land in the same bucket. Unavoidable when there are more possible keys than buckets.
- **Chaining:** keeping a list in each bucket for the keys that collide. The alternative, open addressing, stores every key in the array itself and probes for the next free place.
- **Load factor:** keys divided by buckets. The average chain length, and the reason a table resizes.
- **Resizing (rehashing):** building a bigger table and inserting every key again when the load gets too high.
- **Amortized:** averaged over a long run of operations: one resize is O(n), but spread over the inserts that led to it, each costs O(1).
- **Set:** a collection of distinct keys that answers "is it in here?". Python's `set`, JavaScript's `Set`.
- **Map (dictionary):** a collection that stores a value for each key. Python's `dict`, JavaScript's `Map`.
- **Hashable:** a value that can be used as a key because it has a hash that does not change while it is a key. In Python, lists, dicts and sets are not hashable; tuples of hashable values are.
- **Frequency map:** a map from each value to how many times it occurred.
- **Running total (prefix sum):** P[k], the sum of the first k values. Two equal running totals mean the values between them add up to zero.
- **Hash flooding:** sending a table keys chosen to collide, so that every operation becomes O(n). Python's randomised string hashes are a defence.

## Practice problems for this lecture

These eight are the day's problems, in the style of an online assessment, easiest first:

| Problem | Level | |
|---|---|---|
| Colorful Number: are the products of all the contiguous digit groups different? | Beginner | [Solve it now](/practice/code/colorful-number/) |
| First Repeating Element: the repeated value whose first appearance comes earliest | Beginner | [Solve it now](/practice/code/first-repeating-element/) |
| Common Elements: the elements two lists share, each as many times as in both | Beginner | [Solve it now](/practice/code/common-elements/) |
| K Occurrences: the sum of the values that occur exactly k times | Beginner | [Solve it now](/practice/code/k-occurrences/) |
| Check Palindrome - II: can the letters be rearranged into a palindrome? | Beginner | [Solve it now](/practice/code/check-palindrome-ii/) |
| Shaggy and Distances: the smallest distance between two equal values | Beginner | [Solve it now](/practice/code/shaggy-and-distances/) |
| Sub-array with 0 sum: does any run of the list add up to zero? | Intermediate | [Solve it now](/practice/code/sub-array-with-0-sum/) |
| Largest Continuous Sequence Zero Sum: the length of the longest run that adds up to zero | Intermediate | [Solve it now](/practice/code/largest-continuous-sequence-zero-sum/) |

Start with the first five, which are one pass of counting or toggling, then do the two zero-sum problems, which need the running total. Related problems already on the site use the same moves: [Two Sum](/practice/code/two-sum/), [Valid Anagram](/practice/code/valid-anagram/), [Contains Duplicate](/practice/code/contains-duplicate/), [Count Duplicates](/practice/code/count-duplicates/), [Good Pair](/practice/code/good-pair/), [Group Anagrams](/practice/code/group-anagrams/) and [Top K Frequent Elements](/practice/code/top-k-frequent-elements/).

Take the quiz set as well: [Hashing: sets, maps and lookups](/practice/quiz/hashing-sets-maps-and-lookups/) (16 questions).

## Go deeper on the site

- [Time Complexity 2](../../02-problem-solving-foundations-1/05-time-complexity-2/README.md): O(1) against O(n) and the budget the choice of structure is made against
- [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) and [2](../../02-problem-solving-foundations-1/09-prefix-sums-and-carry-forward-2/README.md): running totals, the half of the zero-sum idea that is not hashing
- [Problem Solving Session](../02-problem-solving-session/README.md): the limits table that sends "values up to 10⁹" to hashing
- [More Problems on Hashing](../04-more-problems-on-hashing/README.md): the next lecture, prefix sums with a map that counts
- [Dictionaries](../../../learn/00-python-refresher/03-dictionaries/README.md) and [lists, tuples and sets](../../../learn/00-python-refresher/02-lists-tuples-and-sets/README.md) in the Python refresher: the syntax of the structures used here
- Related problems: [Subarray Sum Equals K](/practice/code/subarray-sum-equals-k/) and [Longest Consecutive Sequence](/practice/code/longest-consecutive-sequence/)
- The [problem map](/practice/problem-map/#lecture-19): this lecture's place in the program

## Further reading & sources

- [How are dictionaries implemented in CPython?](https://docs.python.org/3/faq/design.html#how-are-dictionaries-implemented-in-cpython) (Python FAQ) - dictionaries as resizable hash tables, the per-process seed in a string's hash, and why a mutable key cannot work.
- [Time complexity of built-in types](https://docs.python.org/3/builtins/time-complexity.html) (Python documentation) - O(1) for dict and set operations as average-case times, O(n) in the worst case, and what "amortized" means.
- [Command line: PYTHONHASHSEED and -R](https://docs.python.org/3/using/cmdline.html#cmdoption-R) (Python documentation) - hash randomization as a defence against a denial of service from carefully chosen inputs.
- [Map](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map) (MDN) - key equality by SameValueZero, object keys compared by identity, insertion order, and the specification's "sublinear on average" requirement.
- [Hash table](https://en.wikipedia.org/wiki/Hash_table) (Wikipedia) - load factor, chaining against open addressing, resizing, and why a uniform hash matters.

## Next

Previous: [Problem Solving Session](../02-problem-solving-session/README.md) · Next: [More Problems on Hashing](../04-more-problems-on-hashing/README.md) · Track overview: [Track: Problem Solving Foundations 2](../README.md)
