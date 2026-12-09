# Arrays and Dynamic Arrays

<!-- hero: arrays -->
**Track 02: Problem Solving Foundations 1 · Lecture 9 of 182 · Day 10** · Prerequisites: [Time Complexity 2](../05-time-complexity-2/README.md) (lecture 8): extra space, and why appending to a list is O(1) amortised

> [!sixty]
> 1. **An array is one block of equal-sized slots.** The address of slot *i* is `start + i × size`, so reading or writing by index is O(1).
> 2. **Shifting is what costs.** Inserting or deleting at position *i* moves the tail, O(n − i), so the front of an array is O(n).
> 3. **A dynamic array is a block plus a spare-room rule.** When it is full, copy everything into a bigger block; that keeps append O(1) amortised.
> 4. **Reverse and rotate in place with pointers.** Two pointers reverse in n / 2 swaps, and three reversals rotate by *k* once `k %= n`.
> 5. **A name is not a copy.** `b = a` is the same list; copy it with `a[:]` or `[...a]`.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/06-arrays-and-dynamic-arrays.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

Almost every problem in this program starts with "you are given an array". This lecture looks at what an array really is: one block of memory, which is why reading `a[i]` is instant and inserting at the front is not. Then it builds a **dynamic array** by hand (the growing list promised in the last lecture), and practises the moves that come up again and again: reversing, rotating, and changing an array in place without losing values you still need.

After this lecture you will be able to:

- explain why `a[i]` is O(1): the address of slot i is one multiplication and one addition away
- say what Python lists and JavaScript arrays really store, and when a typed array is the better tool
- build a dynamic array with append, get, insert and pop, and give the cost of each
- predict the cost of any list operation, and avoid the ones that quietly make a loop O(n²)
- reverse all or part of an array in place with two pointers
- rotate an array by any k three ways, and answer questions about a rotated array without moving anything
- avoid the classic traps: aliases that are not copies, JavaScript's negative `%`, holes, and overwriting a value you still need

> [!key] An array is one block of equal-sized slots, so slot i is found with one sum: start + i × size. That makes reading and writing by index O(1), and anything that shifts the other items O(n). A dynamic array is the same block plus a spare-room rule: when it is full, copy everything into a bigger block.

## A story: the export that got 100 times slower

Picture a team with a feature that exports a user's activity, newest first. The code reads the events oldest first, as the database stores them, and puts each one at the front of a list:

`feed.insert(0, event)` in Python, `feed.unshift(event)` in JavaScript.

For a year nobody notices. Then a few accounts grow ten times bigger, and their exports become about **a hundred times** slower. Ten times more data, a hundred times more work: that is the fingerprint of O(n²), and it comes from one line.

Inserting at index 0 shifts every item already in the list one slot to the right, because a list keeps its items side by side in one block of memory. The 1,000th insert moves 999 items, the 100,000th moves 99,999, and n inserts move about n²/2 items in total. The fix is to add each event at the end, which moves nothing, and reverse the list once at the end (n/2 swaps), or to use a structure built for adding at the front.

````carousel

```python
# Build a list of n items, newest first. Inserting at index 0 shifts
# every item already there; appending and reversing once does not.
def newest_first_insert(events):
    out, moves = [], 0
    for e in events:
        moves += len(out)              # insert(0, e) shifts them all
        out.insert(0, e)
    return out, moves

def newest_first_append(events):
    out = []
    for e in events:
        out.append(e)                  # nothing moves
    out.reverse()                      # once, at the end
    return out, len(out) // 2          # n // 2 swaps

small = ["e1", "e2", "e3", "e4"]
print(newest_first_insert(small)[0] == newest_first_append(small)[0])
print(newest_first_append(small)[0])
for n in [10, 1_000, 30_000]:
    _, slow = newest_first_insert(range(n))
    _, fast = newest_first_append(range(n))
    print(f"n = {n:>7,}: insert at front {slow:>11,} moves, "
          f"append + reverse {fast:>6,}")
```

```text
True
['e4', 'e3', 'e2', 'e1']
n =      10: insert at front          45 moves, append + reverse      5
n =   1,000: insert at front     499,500 moves, append + reverse    500
n =  30,000: insert at front 449,985,000 moves, append + reverse 15,000
```

<!-- slide -->

```javascript
// Build a list of n items, newest first. Inserting at index 0 shifts
// every item already there; appending and reversing once does not.
function newestFirstInsert(events) {
  const out = [];
  let moves = 0;
  for (const e of events) {
    moves += out.length;               // unshift(e) shifts them all
    out.unshift(e);
  }
  return [out, moves];
}

function newestFirstAppend(events) {
  const out = [];
  for (const e of events) out.push(e); // nothing moves
  out.reverse();                       // once, at the end
  return [out, Math.floor(out.length / 2)];
}

const fmt = (x, w) => x.toLocaleString("en-US").padStart(w);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const small = ["e1", "e2", "e3", "e4"];
const a = newestFirstInsert(small)[0].join();
const b = newestFirstAppend(small)[0];
console.log(a === b.join() ? "True" : "False");
console.log("[" + b.map((s) => `'${s}'`).join(", ") + "]");
for (const n of [10, 1000, 30000]) {
  const slow = newestFirstInsert(range(n))[1];
  const fast = newestFirstAppend(range(n))[1];
  console.log(`n = ${fmt(n, 7)}: insert at front ${fmt(slow, 11)} ` +
    `moves, append + reverse ${fmt(fast, 6)}`);
}
```

```text
True
['e4', 'e3', 'e2', 'e1']
n =      10: insert at front          45 moves, append + reverse      5
n =   1,000: insert at front     499,500 moves, append + reverse    500
n =  30,000: insert at front 449,985,000 moves, append + reverse 15,000
```

````

Same result, same events. One way does n²/2 moves, the other n/2. To see why, and to stop writing this line by accident, you need a picture of what a list is inside.

## What an array is

An **array** is a block of memory cut into **slots of equal size**, one after another. Because every slot has the same size, the computer never has to search for item i. It computes the address:

**address of a[i] = start + i × (bytes per slot)**

That is one multiplication and one addition whether i is 3 or 3 million, so reading or writing `a[i]` is **O(1)**. It is also why indexes start at 0: the index is the distance from the start, and the first slot is zero slots away.

````carousel

```python
# An array is one block of memory cut into equal-sized slots, so
# slot i is at: start + i * (bytes per slot). One sum, no search.
from array import array

ints = array("i", [10, 20, 30, 40])    # 32-bit whole numbers
floats = array("d", [1.5, 2.5])        # 64-bit floating point
print("bytes per int:", ints.itemsize)
print("bytes per float:", floats.itemsize)

start = 1000                            # pretend the block starts here
for i in range(len(ints)):
    address = start + i * ints.itemsize
    print(f"ints[{i}] = {ints[i]} is at address {address}")

# the millionth slot costs the same single sum as the first
print("slot 999,999 would be at", start + 999_999 * ints.itemsize)
```

```text
bytes per int: 4
bytes per float: 8
ints[0] = 10 is at address 1000
ints[1] = 20 is at address 1004
ints[2] = 30 is at address 1008
ints[3] = 40 is at address 1012
slot 999,999 would be at 4000996
```

<!-- slide -->

```javascript
// An array is one block of memory cut into equal-sized slots, so
// slot i is at: start + i * (bytes per slot). One sum, no search.
const ints = new Int32Array([10, 20, 30, 40]);  // 32-bit whole numbers
const floats = new Float64Array([1.5, 2.5]);    // 64-bit floating point
console.log("bytes per int:", ints.BYTES_PER_ELEMENT);
console.log("bytes per float:", floats.BYTES_PER_ELEMENT);

const start = 1000;                     // pretend the block starts here
for (let i = 0; i < ints.length; i++) {
  const address = start + i * ints.BYTES_PER_ELEMENT;
  console.log(`ints[${i}] = ${ints[i]} is at address ${address}`);
}

// the millionth slot costs the same single sum as the first
console.log("slot 999,999 would be at", start + 999999 * 4);
```

```text
bytes per int: 4
bytes per float: 8
ints[0] = 10 is at address 1000
ints[1] = 20 is at address 1004
ints[2] = 30 is at address 1008
ints[3] = 40 is at address 1012
slot 999,999 would be at 4000996
```

````

```mermaid
flowchart LR
  S["start = 1000"] --> A0["a[0]<br>1000-1003"]
  A0 --> A1["a[1]<br>1004-1007"]
  A1 --> A2["a[2]<br>1008-1011"]
  A2 --> A3["a[3]<br>1012-1015"]
  A3 --> F["a[i] is at<br>1000 + 4 × i"]
```

Being side by side has a second benefit. The processor does not read memory one byte at a time but in blocks (a **cache line**, typically 64 or 128 bytes), and it fetches the next blocks early when it sees you walking forward. A loop over an array uses everything that each fetch brings, which is why scanning an array is much faster in practice than following a chain of separate objects, even when both are O(n).

> [!model] A row of numbered lockers in a corridor. To reach locker 512 you do not open the first 511: you know each locker is 40 cm wide, so you walk 512 × 40 cm and you are there. But to make room for a new locker at the start of the row, everyone has to move their things one locker along.

The price of this layout is that the block is **fixed in size and has no gaps**. Adding an item in the middle means shifting everything after it; removing one means closing the gap. And when the block is full, there is no room to grow in place: the neighbouring memory may belong to something else.

## What Python lists and JavaScript arrays really hold

A Python list and a JavaScript array behave like arrays, but they hold more than raw numbers.

| | What each slot holds | Fixed size? |
|---|---|---|
| Python `list` | a **reference** (a pointer, 8 bytes on a 64-bit machine) to an object stored elsewhere | no, it grows |
| Python `array.array("i")` | the raw 4-byte number itself | no, but one type only |
| NumPy `ndarray` | raw numbers of one type | yes |
| JavaScript `Array` | V8 picks the storage: raw small integers, raw doubles, or references | no, it grows |
| JavaScript `Int32Array`, `Float64Array` (typed arrays) | the raw number, 4 or 8 bytes | yes |

Because a Python list holds references, one list can mix numbers, strings and other lists, and `a[i]` is still O(1): the slots are all pointer-sized even if the objects they point to are not. The cost is memory and speed: every number is a separate object of about 28 bytes. When you have millions of numbers of one type, `array.array`, NumPy or a JavaScript typed array stores them packed, several times smaller.

JavaScript engines go further behind your back. V8 (Chrome, Node.js) tracks an **elements kind** for each array: small integers only, numbers only, or anything, each either packed or with **holes** (missing indexes). Small integers and numbers are stored raw, without a separate object per value. Adding a value of a more general type, or a hole, moves the array to a more general kind, and it never moves back. The V8 team's own advice is that the speed difference is usually too small to measure, and that the costlier habit is reading past the end of an array. Dense arrays of one type are simply the safe default.

## Dynamic arrays: an array that grows

A **dynamic array** (Python's `list`, JavaScript's `Array`, Java's `ArrayList`, C++'s `std::vector`, Go's slice) gives you a growable list on top of a fixed block. It keeps three things:

- the **block**: a fixed-size array with some spare room
- the **size** (or length): how many slots are in use
- the **capacity**: how many slots the block has in total

Appending writes into the next free slot. When size reaches capacity, it allocates a bigger block, copies every item across, and frees the old one. The last lecture showed that if the bigger block is a constant **factor** larger, the copies add up to less than 2n over n appends, so append is **O(1) amortised**. Here is one built by hand:

<!-- play: array-growth -->

````carousel

```python
# A dynamic array: a fixed-size block, a count of the slots in use,
# and a rule: when the block is full, get one twice as big and copy.
class DynArray:
    def __init__(self):
        self.cap, self.size = 1, 0
        self.block = [None] * self.cap   # stands in for raw memory

    def _grow(self):
        bigger = [None] * (2 * self.cap)
        for i in range(self.size):       # the O(n) copy
            bigger[i] = self.block[i]
        self.block, self.cap = bigger, 2 * self.cap

    def append(self, x):                 # O(1) amortised
        if self.size == self.cap:
            self._grow()
        self.block[self.size] = x
        self.size += 1

    def get(self, i):                    # O(1): one address sum
        if not 0 <= i < self.size:
            raise IndexError(f"index {i} out of range")
        return self.block[i]

    def insert(self, i, x):              # O(n - i): shift the tail
        self.append(None)                # make room at the end
        for j in range(self.size - 1, i, -1):
            self.block[j] = self.block[j - 1]
        self.block[i] = x

    def pop(self):                       # O(1): remove the last one
        if self.size == 0:
            raise IndexError("pop from empty array")
        self.size -= 1
        x, self.block[self.size] = self.block[self.size], None
        return x

    def items(self):
        return self.block[:self.size]


d = DynArray()
for x in [5, 7, 9, 11, 13]:
    d.append(x)
    print(f"append {x:>2}: size {d.size}, capacity {d.cap}")
d.insert(0, 3)
print("after insert(0, 3):", d.items())
print("get(2):", d.get(2), "  pop():", d.pop())
print("now:", d.items(), "size", d.size, "capacity", d.cap)
try:
    d.get(9)
except IndexError as e:
    print("get(9):", e)
```

```text
append  5: size 1, capacity 1
append  7: size 2, capacity 2
append  9: size 3, capacity 4
append 11: size 4, capacity 4
append 13: size 5, capacity 8
after insert(0, 3): [3, 5, 7, 9, 11, 13]
get(2): 7   pop(): 13
now: [3, 5, 7, 9, 11] size 5 capacity 8
get(9): index 9 out of range
```

<!-- slide -->

```javascript
// A dynamic array: a fixed-size block, a count of the slots in use,
// and a rule: when the block is full, get one twice as big and copy.
class DynArray {
  constructor() {
    this.cap = 1;
    this.size = 0;
    this.block = new Array(this.cap).fill(null);  // "raw memory"
  }
  grow() {
    const bigger = new Array(2 * this.cap).fill(null);
    for (let i = 0; i < this.size; i++) bigger[i] = this.block[i];
    this.block = bigger;                // the O(n) copy, done above
    this.cap *= 2;
  }
  append(x) {                           // O(1) amortised
    if (this.size === this.cap) this.grow();
    this.block[this.size] = x;
    this.size += 1;
  }
  get(i) {                              // O(1): one address sum
    if (!(i >= 0 && i < this.size)) {
      throw new RangeError(`index ${i} out of range`);
    }
    return this.block[i];
  }
  insert(i, x) {                        // O(n - i): shift the tail
    this.append(null);                  // make room at the end
    for (let j = this.size - 1; j > i; j--) {
      this.block[j] = this.block[j - 1];
    }
    this.block[i] = x;
  }
  pop() {                               // O(1): remove the last one
    if (this.size === 0) throw new RangeError("pop from empty array");
    this.size -= 1;
    const x = this.block[this.size];
    this.block[this.size] = null;
    return x;
  }
  items() {
    return this.block.slice(0, this.size);
  }
}

const show = (a) => "[" + a.join(", ") + "]";
const d = new DynArray();
for (const x of [5, 7, 9, 11, 13]) {
  d.append(x);
  const xs = String(x).padStart(2);
  console.log(`append ${xs}: size ${d.size}, capacity ${d.cap}`);
}
d.insert(0, 3);
console.log("after insert(0, 3):", show(d.items()));
console.log("get(2):", d.get(2), "  pop():", d.pop());
console.log("now:", show(d.items()), "size", d.size, "capacity", d.cap);
try {
  d.get(9);
} catch (e) {
  console.log("get(9):", e.message);
}
```

```text
append  5: size 1, capacity 1
append  7: size 2, capacity 2
append  9: size 3, capacity 4
append 11: size 4, capacity 4
append 13: size 5, capacity 8
after insert(0, 3): [3, 5, 7, 9, 11, 13]
get(2): 7   pop(): 13
now: [3, 5, 7, 9, 11] size 5 capacity 8
get(9): index 9 out of range
```

````

Each method has the cost of the memory moves it makes: `get` is one address sum, O(1); `append` and `pop` touch the end only, O(1) (amortised for append); `insert(i, x)` shifts everything after position i, O(n - i).

```mermaid
flowchart LR
  A["append(x)"] --> Q{"size == capacity?"}
  Q -- "no" --> W["write x into slot size<br>size + 1<br>O(1)"]
  Q -- "yes" --> G["new block × 2<br>copy n items: O(n)"]
  G --> W
```

Real languages pick different factors, trading copies against wasted room:

| Dynamic array | Growth rule (from its source code) |
|---|---|
| Python `list` (CPython) | new capacity ≈ needed size × 1.125, plus 6, rounded down to a multiple of 4: 0, 4, 8, 16, 24, 32, 40, 52, 64, 76, ... |
| JavaScript `Array` (V8) | new capacity = old + old / 2 + 16 |
| Java `ArrayList` | new capacity = old + old / 2 (× 1.5) |
| Go slice | × 2 while small, then about × 1.25 for large slices |

A smaller factor wastes less memory but copies more often; any factor above 1 still gives O(1) amortised. You can watch CPython's rule yourself: `sys.getsizeof(a)` jumps only on the appends that reach a new capacity.

> [!pitfall] Capacity is not length. `new Array(5)` in JavaScript makes an array of **length** 5 full of holes, not an empty array with room for 5, and `[None] * 5` in Python is a list of five real items. Neither language lets you see or set the capacity of its list directly. When you know the final size, create the list at that size (`[0] * n`, `new Array(n).fill(0)`) and write by index.

## What each operation costs

Everything follows from the picture: work at the end is cheap, work that shifts items is O(number of items shifted), and finding a value means looking at the values.

| Operation | Python | JavaScript | Cost |
|---|---|---|---|
| read or write by index | `a[i]`, `a[i] = x` | `a[i]`, `a[i] = x` | O(1) |
| length, last item | `len(a)`, `a[-1]` | `a.length`, `a.at(-1)` | O(1) |
| add or remove at the end | `a.append(x)`, `a.pop()` | `a.push(x)`, `a.pop()` | O(1), amortised for adding |
| add or remove at position i | `a.insert(i, x)`, `a.pop(i)`, `del a[i]` | `a.splice(i, 0, x)`, `a.splice(i, 1)` | O(n - i) |
| add or remove at the front | `a.insert(0, x)`, `a.pop(0)` | `a.unshift(x)`, `a.shift()` | O(n) |
| find a value | `x in a`, `a.index(x)` | `a.includes(x)`, `a.indexOf(x)` | O(n) |
| copy, slice | `a[:]`, `a[i:j]` | `[...a]`, `a.slice(i, j)` | O(length copied) |
| reverse in place | `a.reverse()` | `a.reverse()` | O(n) |

A single O(n) operation is fine. The trouble starts when it sits inside a loop that runs n times, as in the story: `insert(0, x)` or `pop(0)` in a loop is O(n²).

When you really need both ends, use a structure made for it. Python's `collections.deque` adds and removes at either end in O(1) (`appendleft`, `popleft`), and `deque(maxlen=1000)` keeps only the newest 1,000 items. JavaScript has no built-in deque: for a queue, keep an index of the front item instead of calling `shift()`, or use the ring buffer below. (The language specification describes `shift` and `unshift` as moving every element; an engine may optimise some cases, but you cannot rely on it.)

## Reversing in place

Reversing is the first in-place algorithm to know by heart, because rotation, palindromes and many array problems are built from it. Put one pointer at each end, swap the two items, move both pointers inwards, and stop when they meet. The middle item of an odd-length array never moves.

<!-- play: reverse-rotate -->

````carousel

```python
# Reverse a[lo..hi] in place: swap the two ends, step both inwards,
# stop when they meet. O(n) time, O(1) extra space.
def reverse_part(a, lo, hi):
    while lo < hi:
        a[lo], a[hi] = a[hi], a[lo]
        print(f"  swap positions {lo} and {hi} -> {a}")
        lo += 1
        hi -= 1

a = [1, 2, 3, 4, 5]
print("reverse all of", a)
reverse_part(a, 0, len(a) - 1)     # the middle 3 never moves

b = [1, 2, 3, 4, 5, 6, 7, 8]
print("reverse b[2..5] of", b)
reverse_part(b, 2, 5)              # only the part between moves

print("n items take n / 2 swaps, rounded down:", 1_000_001 // 2)
```

```text
reverse all of [1, 2, 3, 4, 5]
  swap positions 0 and 4 -> [5, 2, 3, 4, 1]
  swap positions 1 and 3 -> [5, 4, 3, 2, 1]
reverse b[2..5] of [1, 2, 3, 4, 5, 6, 7, 8]
  swap positions 2 and 5 -> [1, 2, 6, 4, 5, 3, 7, 8]
  swap positions 3 and 4 -> [1, 2, 6, 5, 4, 3, 7, 8]
n items take n / 2 swaps, rounded down: 500000
```

<!-- slide -->

```javascript
// Reverse a[lo..hi] in place: swap the two ends, step both inwards,
// stop when they meet. O(n) time, O(1) extra space.
const show = (a) => "[" + a.join(", ") + "]";

function reversePart(a, lo, hi) {
  while (lo < hi) {
    [a[lo], a[hi]] = [a[hi], a[lo]];
    console.log(`  swap positions ${lo} and ${hi} -> ${show(a)}`);
    lo += 1;
    hi -= 1;
  }
}

const a = [1, 2, 3, 4, 5];
console.log("reverse all of", show(a));
reversePart(a, 0, a.length - 1);   // the middle 3 never moves

const b = [1, 2, 3, 4, 5, 6, 7, 8];
console.log("reverse b[2..5] of", show(b));
reversePart(b, 2, 5);              // only the part between moves

console.log("n items take n / 2 swaps, rounded down:",
  Math.floor(1000001 / 2));
```

```text
reverse all of [1, 2, 3, 4, 5]
  swap positions 0 and 4 -> [5, 2, 3, 4, 1]
  swap positions 1 and 3 -> [5, 4, 3, 2, 1]
reverse b[2..5] of [1, 2, 3, 4, 5, 6, 7, 8]
  swap positions 2 and 5 -> [1, 2, 6, 4, 5, 3, 7, 8]
  swap positions 3 and 4 -> [1, 2, 6, 5, 4, 3, 7, 8]
n items take n / 2 swaps, rounded down: 500000
```

````

It makes n/2 swaps, so it is O(n) time and O(1) extra space. The same function with `lo` and `hi` as parameters reverses **any part** of the array, which is exactly what the next section needs. Python's `a.reverse()` and JavaScript's `a.reverse()` do this for the whole array; `a[::-1]` in Python and `[...a].reverse()` in JavaScript make a reversed **copy** instead, O(n) extra.

## Rotation

Rotating an array **left by k** moves every item k places towards the front, and the first k items wrap around to the end: `[1, 2, 3, 4, 5, 6, 7]` rotated left by 3 is `[4, 5, 6, 7, 1, 2, 3]`. Rotating **right** by k is the same as rotating left by n - k.

Two facts to apply first, every time:

- **Rotating by n changes nothing**, so rotating by k is the same as rotating by `k % n`. A rotation count of 1,000,000,007 on 7 items is a rotation by 1,000,000,007 % 7 = 6.
- **An empty array has nothing to rotate**, and `k % 0` is an error. Check for it first.

There are three classic ways to do the rotation itself:

````carousel

```python
# Rotate left by k: [1,2,3,4,5,6,7] by 3 gives [4,5,6,7,1,2,3].
# Three ways, and the writes each one makes.
def rotate_copy(a, k):                 # O(n) time, O(n) extra
    k %= len(a)
    return a[k:] + a[:k], len(a)       # n writes into a new list

def rotate_step_by_step(a, k):         # O(n * k) time, O(1) extra
    n, writes = len(a), 0
    for _ in range(k % n):             # rotate by one, k times
        first = a[0]
        for i in range(n - 1):
            a[i] = a[i + 1]
        a[n - 1] = first
        writes += n
    return a, writes

def reverse_part(a, lo, hi):
    swaps = 0
    while lo < hi:
        a[lo], a[hi] = a[hi], a[lo]
        lo, hi, swaps = lo + 1, hi - 1, swaps + 1
    return swaps

def rotate_reversals(a, k):            # O(n) time, O(1) extra
    n = len(a)
    k %= n
    s = reverse_part(a, 0, k - 1)      # [3,2,1, 4,5,6,7]
    s += reverse_part(a, k, n - 1)     # [3,2,1, 7,6,5,4]
    s += reverse_part(a, 0, n - 1)     # [4,5,6,7, 1,2,3]
    return a, 2 * s                    # a swap writes two slots

print(rotate_copy([1, 2, 3, 4, 5, 6, 7], 3)[0])
print(rotate_step_by_step([1, 2, 3, 4, 5, 6, 7], 3)[0])
print(rotate_reversals([1, 2, 3, 4, 5, 6, 7], 3)[0])
print("k = 10 is k = 3:", rotate_reversals([1, 2, 3, 4, 5, 6, 7], 10)[0])

big = list(range(10_000))
for name, f in [("copy", rotate_copy),
                ("step by step", rotate_step_by_step),
                ("three reversals", rotate_reversals)]:
    _, writes = f(big[:], 1_000)
    print(f"n = 10,000, k = 1,000, {name:>15}: {writes:>10,} writes")
```

```text
[4, 5, 6, 7, 1, 2, 3]
[4, 5, 6, 7, 1, 2, 3]
[4, 5, 6, 7, 1, 2, 3]
k = 10 is k = 3: [4, 5, 6, 7, 1, 2, 3]
n = 10,000, k = 1,000,            copy:     10,000 writes
n = 10,000, k = 1,000,    step by step: 10,000,000 writes
n = 10,000, k = 1,000, three reversals:     20,000 writes
```

<!-- slide -->

```javascript
// Rotate left by k: [1,2,3,4,5,6,7] by 3 gives [4,5,6,7,1,2,3].
// Three ways, and the writes each one makes.
function rotateCopy(a, k) {            // O(n) time, O(n) extra
  k %= a.length;
  return [[...a.slice(k), ...a.slice(0, k)], a.length];
}

function rotateStepByStep(a, k) {      // O(n * k) time, O(1) extra
  const n = a.length;
  let writes = 0;
  for (let r = 0; r < k % n; r++) {    // rotate by one, k times
    const first = a[0];
    for (let i = 0; i < n - 1; i++) a[i] = a[i + 1];
    a[n - 1] = first;
    writes += n;
  }
  return [a, writes];
}

function reversePart(a, lo, hi) {
  let swaps = 0;
  for (; lo < hi; lo++, hi--, swaps++) [a[lo], a[hi]] = [a[hi], a[lo]];
  return swaps;
}

function rotateReversals(a, k) {       // O(n) time, O(1) extra
  const n = a.length;
  k %= n;
  let s = reversePart(a, 0, k - 1);    // [3,2,1, 4,5,6,7]
  s += reversePart(a, k, n - 1);       // [3,2,1, 7,6,5,4]
  s += reversePart(a, 0, n - 1);       // [4,5,6,7, 1,2,3]
  return [a, 2 * s];                   // a swap writes two slots
}

const show = (a) => "[" + a.join(", ") + "]";
console.log(show(rotateCopy([1, 2, 3, 4, 5, 6, 7], 3)[0]));
console.log(show(rotateStepByStep([1, 2, 3, 4, 5, 6, 7], 3)[0]));
console.log(show(rotateReversals([1, 2, 3, 4, 5, 6, 7], 3)[0]));
console.log("k = 10 is k = 3:",
  show(rotateReversals([1, 2, 3, 4, 5, 6, 7], 10)[0]));

const big = Array.from({ length: 10000 }, (_, i) => i);
const ways = [["copy", rotateCopy], ["step by step", rotateStepByStep],
  ["three reversals", rotateReversals]];
for (const [name, f] of ways) {
  const writes = f([...big], 1000)[1].toLocaleString("en-US");
  console.log(`n = 10,000, k = 1,000, ${name.padStart(15)}: ` +
    `${writes.padStart(10)} writes`);
}
```

```text
[4, 5, 6, 7, 1, 2, 3]
[4, 5, 6, 7, 1, 2, 3]
[4, 5, 6, 7, 1, 2, 3]
k = 10 is k = 3: [4, 5, 6, 7, 1, 2, 3]
n = 10,000, k = 1,000,            copy:     10,000 writes
n = 10,000, k = 1,000,    step by step: 10,000,000 writes
n = 10,000, k = 1,000, three reversals:     20,000 writes
```

````

| Way | Time | Extra space | When to use it |
|---|---|---|---|
| Build a new list: `a[k:] + a[:k]` | O(n) | O(n) | Most of the time: short and clear |
| Rotate by one, k times | O(n × k) | O(1) | Never: with k near n it is O(n²) |
| Three reversals | O(n) | O(1) | When it must be in place with O(1) extra |

Why do three reversals work? Think of the array as two blocks, A (the first k items) and B (the rest). You want B followed by A. Reversing A and B separately gives `rev(A) rev(B)`. Reversing the whole of that turns the order of the blocks around **and** turns each block forwards again: `B A`. That is the left rotation.

```mermaid
flowchart LR
  S["1 2 3 | 4 5 6 7<br>A = first 3, B = rest"] --> R1["reverse A<br>3 2 1 | 4 5 6 7"]
  R1 --> R2["reverse B<br>3 2 1 | 7 6 5 4"]
  R2 --> R3["reverse all<br>4 5 6 7 | 1 2 3"]
```

> [!pitfall] For a **right** rotation by k with three reversals, reverse the whole array first, then the first k items, then the rest. Mixing up the two orders gives a rotation in the wrong direction, and the small examples you test by hand often hide it: for n = 2, left and right are the same.

## Rotating without moving anything

Often you do not need the rotated array, only to **read** it. Then do not move a single item. Keep one number, the total **shift**, and translate each index:

**after rotating left by k, index i holds the item that was at (i + k) % n**

````carousel

```python
# Rotating moves n items. Often you only need to READ the rotated
# array: keep one number, the shift, and compute where index i is.
a = [10, 20, 30, 40, 50]
n = len(a)
shift = 0                              # total left rotation so far

def at(i):                             # index i of the rotated array
    return a[(i + shift) % n]

ops = [("L", 2), ("L", 4), ("R", 1), ("R", 3), ("L", 1_000_000_007)]
for op, k in ops:
    if op == "L":
        shift = (shift + k) % n
    else:
        shift = (shift - k) % n        # Python's % is never negative
    view = [at(i) for i in range(n)]
    print(f"{op} {k:>13,}: shift {shift}, reads as {view}")

print("index 0 now holds", at(0), "and nothing was moved:", a)
print("in Python, (0 - 3) % 5 =", (0 - 3) % 5)
```

```text
L             2: shift 2, reads as [30, 40, 50, 10, 20]
L             4: shift 1, reads as [20, 30, 40, 50, 10]
R             1: shift 0, reads as [10, 20, 30, 40, 50]
R             3: shift 2, reads as [30, 40, 50, 10, 20]
L 1,000,000,007: shift 4, reads as [50, 10, 20, 30, 40]
index 0 now holds 50 and nothing was moved: [10, 20, 30, 40, 50]
in Python, (0 - 3) % 5 = 2
```

<!-- slide -->

```javascript
// Rotating moves n items. Often you only need to READ the rotated
// array: keep one number, the shift, and compute where index i is.
const a = [10, 20, 30, 40, 50];
const n = a.length;
let shift = 0;                         // total left rotation so far

// JavaScript's % keeps the sign of the left side: (0 - 3) % 5 is -3.
// This helper always gives a value from 0 to m - 1.
const mod = (x, m) => ((x % m) + m) % m;
const at = (i) => a[mod(i + shift, n)];

const ops = [["L", 2], ["L", 4], ["R", 1], ["R", 3], ["L", 1000000007]];
for (const [op, k] of ops) {
  shift = op === "L" ? mod(shift + k, n) : mod(shift - k, n);
  const view = Array.from({ length: n }, (_, i) => at(i));
  const ks = k.toLocaleString("en-US").padStart(13);
  console.log(`${op} ${ks}: shift ${shift}, reads as [${view.join(", ")}]`);
}

console.log("index 0 now holds", at(0), "and nothing was moved:",
  "[" + a.join(", ") + "]");
console.log("in JavaScript, (0 - 3) % 5 =", (0 - 3) % 5);
```

```text
L             2: shift 2, reads as [30, 40, 50, 10, 20]
L             4: shift 1, reads as [20, 30, 40, 50, 10]
R             1: shift 0, reads as [10, 20, 30, 40, 50]
R             3: shift 2, reads as [30, 40, 50, 10, 20]
L 1,000,000,007: shift 4, reads as [50, 10, 20, 30, 40]
index 0 now holds 50 and nothing was moved: [10, 20, 30, 40, 50]
in JavaScript, (0 - 3) % 5 = -3
```

````

Each rotation is now O(1), and each read is O(1), however big k is. This is the idea behind the online-assessment problem of this lecture: 200,000 rotations and reads on an array of 200,000 items finish in a blink with an offset, and run out of time if each rotation moves the items.

The same idea, a fixed block plus a moving start index, is a **ring buffer** (circular buffer). It holds the newest N items of a stream in O(1) per item: write at `(start + count) % N`, and when it is full, overwrite the oldest one and move `start` on. Linux pipes, audio and network drivers, logging systems and Python's `deque(maxlen=N)` all keep "the last N things" this way.

> [!pitfall] In JavaScript, `%` keeps the sign of the left side: `(0 - 3) % 5` is `-3`, and `a[-3]` is `undefined`. Python's `%` always returns a value from 0 to n - 1, so `(0 - 3) % 5` is `2`. In JavaScript, compute a safe index with `((x % n) + n) % n`. Java, C and C++ behave like JavaScript here.

## Python lists and JavaScript arrays side by side

The two languages agree on the costs but not on what happens at the edges.

````carousel

```python
# Python lists check every index. A write past the end is an error,
# never a silent resize.
a = [1, 2, 3]
print("a[-1]:", a[-1])                 # negative: count from the end
try:
    a[5] = 9
except IndexError as e:
    print("a[5] = 9 ->", type(e).__name__ + ":", e)

a.extend([0, 0, 0])                    # grow on purpose, then write
a[5] = 9
print("after extend and a[5] = 9:", a, "len", len(a))

del a[3:]                              # shrink: drop index 3 onwards
print("after del a[3:]:", a)

from array import array
t = array("i", [0, 0, 0])              # a typed array, 4 bytes each
try:
    t[1] = 2**32 + 5                   # does not fit in 32 bits
except OverflowError as e:
    print("t[1] = 2**32 + 5 ->", type(e).__name__)
print("t is unchanged:", t.tolist())
```

```text
a[-1]: 3
a[5] = 9 -> IndexError: list assignment index out of range
after extend and a[5] = 9: [1, 2, 3, 0, 0, 9] len 6
after del a[3:]: [1, 2, 3]
t[1] = 2**32 + 5 -> OverflowError
t is unchanged: [0, 0, 0]
```

<!-- slide -->

```javascript
// JavaScript arrays never check an index. Reading past the end gives
// undefined; writing past the end grows the array and leaves holes.
const a = [1, 2, 3];
console.log("a[-1]:", a[-1]);          // undefined: no such index
console.log("a.at(-1):", a.at(-1));    // at() counts from the end

a[5] = 9;                              // no error at all
console.log("after a[5] = 9:", a, "length", a.length);
console.log("a[3]:", a[3], " is 3 a real index?", 3 in a);

a.length = 3;                          // shrink by setting the length
console.log("after a.length = 3:", a);

const t = new Int32Array(3);           // a typed array: fixed size
t[5] = 9;                              // ignored without an error
t[1] = 2 ** 32 + 5;                    // too big: keeps the low 32 bits
console.log("t after both writes:", Array.from(t));
```

```text
a[-1]: undefined
a.at(-1): 3
after a[5] = 9: [ 1, 2, 3, <2 empty items>, 9 ] length 6
a[3]: undefined  is 3 a real index? false
after a.length = 3: [ 1, 2, 3 ]
t after both writes: [ 0, 5, 0 ]
```

````

| Situation | Python list | JavaScript array |
|---|---|---|
| read past the end | `IndexError` | `undefined`, no error |
| write past the end | `IndexError` | the array grows and leaves **holes** |
| `a[-1]` | the last item | `undefined` (there is no key "-1"); use `a.at(-1)` |
| shrink | `del a[k:]` | `a.length = k` |
| a number too big for a typed slot | `array.array` raises `OverflowError` | a typed array keeps the low bits silently |
| out-of-range write to a typed array | (raises, like a list) | ignored silently |

JavaScript's silence is the dangerous part: an off-by-one write does not fail, it creates a hole that turns up later as `undefined` somewhere else, or as `NaN` in a sum.

## Copies, aliases and changing in place

Two last traps catch people in interviews and in production alike.

**`=` does not copy.** `b = a` makes a second **name** for the same list; a change through either name is a change to both. To get an independent list, copy it: `a[:]`, `list(a)` or `a.copy()` in Python, `[...a]` or `a.slice()` in JavaScript. These are **shallow** copies: if the items are themselves lists or objects, both copies share them.

**Changing in place destroys the old values.** When each new value depends on its neighbours, writing the new value into `a[i]` before you have used the old one corrupts the next step. Keep the old value in a variable, or build a new list.

<!-- play: aliases -->

````carousel

```python
# 1) "=" never copies a list: both names point to the same one.
prices = [100, 200, 300]
alias = prices
copy = prices[:]                       # or list(prices), prices.copy()
alias[0] = 999
print("prices:", prices, " copy:", copy, " same list?", alias is prices)

# 2) Changing a list in place while you still need its old values.
# Task: replace each value with (previous neighbour) * (next one).
def prev_times_next_wrong(a):
    for i in range(1, len(a) - 1):
        a[i] = a[i - 1] * a[i + 1]     # a[i - 1] was ALREADY replaced
    return a

def prev_times_next_right(a):
    prev = a[0]                        # keep the old value aside
    for i in range(1, len(a) - 1):
        old = a[i]
        a[i] = prev * a[i + 1]
        prev = old
    return a

print("wrong:", prev_times_next_wrong([1, 2, 3, 4, 5]))
print("right:", prev_times_next_right([1, 2, 3, 4, 5]))
```

```text
prices: [999, 200, 300]  copy: [100, 200, 300]  same list? True
wrong: [1, 3, 12, 60, 5]
right: [1, 3, 8, 15, 5]
```

<!-- slide -->

```javascript
// 1) "=" never copies an array: both names point to the same one.
const show = (a) => "[" + a.join(", ") + "]";
const prices = [100, 200, 300];
const alias = prices;
const copy = [...prices];              // or prices.slice()
alias[0] = 999;
console.log("prices:", show(prices), " copy:", show(copy),
  " same list?", alias === prices ? "True" : "False");

// 2) Changing an array in place while you still need its old values.
// Task: replace each value with (previous neighbour) * (next one).
function prevTimesNextWrong(a) {
  for (let i = 1; i < a.length - 1; i++) {
    a[i] = a[i - 1] * a[i + 1];        // a[i - 1] was ALREADY replaced
  }
  return a;
}

function prevTimesNextRight(a) {
  let prev = a[0];                     // keep the old value aside
  for (let i = 1; i < a.length - 1; i++) {
    const old = a[i];
    a[i] = prev * a[i + 1];
    prev = old;
  }
  return a;
}

console.log("wrong:", show(prevTimesNextWrong([1, 2, 3, 4, 5])));
console.log("right:", show(prevTimesNextRight([1, 2, 3, 4, 5])));
```

```text
prices: [999, 200, 300]  copy: [100, 200, 300]  same list? True
wrong: [1, 3, 12, 60, 5]
right: [1, 3, 8, 15, 5]
```

````

The wrong version uses `a[i - 1]` after it was already replaced: position 2 should be 2 × 4 = 8 but gets 3 × 4 = 12, and the mistake carries along the rest of the array. One extra variable, `prev`, keeps the old value and keeps the extra space at O(1).

> [!note] Should a function change its input or return a new list? Say which in its name or docstring. Python's own convention is a good model: `a.sort()` and `a.reverse()` change the list and return `None`, while `sorted(a)` and `reversed(a)` leave it alone. A function that changes its input **and** returns it invites the alias bug above.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The item at position i | `a[i]`: O(1) | Loop to find it |
| Building a list newest first | Append, then reverse once; or `deque.appendleft` | `insert(0, x)` / `unshift` in a loop: O(n²) |
| A queue: take from the front | `deque.popleft()`; in JavaScript, an index of the front | `pop(0)` / `shift()` in a loop |
| Rotating by k | `k %= n` first, after checking n > 0 | Rotate k times when k may be 10⁹ |
| Rotating in place with O(1) extra | Three reversals | Rotating by one, k times |
| Only reading the rotated array | Keep a shift: `a[(i + shift) % n]` | Move the items |
| `%` with negative numbers in JavaScript | `((x % n) + n) % n` | `x % n`, which can be negative |
| The last item | `a[-1]` in Python, `a.at(-1)` in JavaScript | `a[-1]` in JavaScript: `undefined` |
| Adding to a JavaScript array | `push`, or check `i < a.length` | `a[i] = x` past the end: holes |
| Copying a list | `a[:]`, `list(a)`, `[...a]` | `b = a`: the same list |
| New values computed from old neighbours | Keep the old value in a variable | Read `a[i - 1]` after overwriting it |
| Final size known in advance | `[0] * n` / `new Array(n).fill(0)` | Holes: `new Array(n)` alone |

## Cheat sheet

| When you see | Think |
|---|---|
| `a[i]`, `len(a)`, `a[-1]` / `a.at(-1)` | O(1) |
| append / push, pop from the end | O(1), amortised for append |
| insert or delete at position i | O(n - i): the tail shifts |
| insert or delete at the front | O(n): use a deque, or reverse your thinking |
| `x in a`, `index`, `includes`, `indexOf` | O(n) scan |
| Address of a[i] | start + i × bytes per slot |
| Reverse in place | Two pointers from the ends, n/2 swaps |
| Rotate by k | k %= n; copy, or three reversals in place |
| Index i after rotating left by k | (i + k) % n |
| "The last N items" | Ring buffer / `deque(maxlen=N)` |
| `b = a` | Same list. Copy: `a[:]` / `[...a]` |
| Millions of numbers of one type | `array` / NumPy / typed arrays: packed |
| Capacity vs length | Room in the block vs items in use |

## Real-world examples

- **Linux pipes.** In `cat log | grep error`, the kernel passes the data through a ring buffer: by default 16 pages, 64 KB on most machines, written at one end and read at the other. The site's [I/O redirection and pipes](../../../learn/01-linux/07-io-redirection-and-pipes/README.md) lesson draws it.
- **Images are flat arrays.** A browser canvas gives you the pixels as one `Uint8ClampedArray`, four bytes (red, green, blue, alpha) per pixel, row after row: the pixel at (x, y) starts at index `4 × (y × width + x)`. The 2D Matrices lecture uses the same arithmetic.
- **NumPy and typed arrays.** Data science libraries and WebGL keep numbers in packed blocks so that a loop in C, or the graphics card, can stream through them. A NumPy array of a million 64-bit floats takes 8 MB; a Python list of the same floats takes several times more.
- **Go's shared slices.** In Go, `b := a[:2]` shares a's block, and `append(b, 99)` writes into a[2] if there is spare capacity: an alias bug that the Go blog explains in "Arrays, slices (and strings)".
- **Database pages.** PostgreSQL stores rows in 8 KB pages, each with an array of item pointers near the start. A row is reached through its slot in that array, so the page can move rows around inside itself to close gaps without changing any row's item number: an index that stays put while the data moves.
- **Keeping the last N events.** Crash reporters, flight recorders and "recent activity" panels keep a fixed-size ring of the newest events, because a list that grows forever eventually runs out of memory and a list that drops its oldest item with `pop(0)` is O(n) per event.

## Practice

### 1. Addresses by hand

An array of 8-byte values starts at address 5000. Where are `a[0]`, `a[7]` and `a[100]`? Which index is stored at address 5096?

<details>
<summary>Answer</summary>

`a[0]` is at **5000**, `a[7]` at 5000 + 7 × 8 = **5056**, and `a[100]` at 5000 + 800 = **5800**. Address 5096 is (5096 - 5000) / 8 = **index 12**. Each answer is one sum or one division, whatever the index: that is O(1) access.

</details>

### 2. Price the operations

A list holds n = 1,000,000 items. Give the cost of each: (a) `a[500_000]`; (b) appending; (c) removing the last item; (d) inserting at the front; (e) removing the first item; (f) checking whether 42 is in it; (g) reading the last item.

<details>
<summary>Answer</summary>

(a) **O(1)**, an address sum. (b) **O(1) amortised**. (c) **O(1)**. (d) **O(n)**: a million items shift right. (e) **O(n)**: they all shift left (`pop(0)`, `shift()`). (f) **O(n)**: it may have to look at every item. (g) **O(1)**: `a[-1]` in Python, `a.at(-1)` or `a[a.length - 1]` in JavaScript.

</details>

### 3. Three reversals by hand

Rotate `[a, b, c, d, e, f]` left by 2 with three reversals. Write the array after each step.

<details>
<summary>Answer</summary>

Reverse the first 2: **[b, a, c, d, e, f]**. Reverse the rest: **[b, a, f, e, d, c]**. Reverse everything: **[c, d, e, f, a, b]**. Check: rotating left by 2 moves a and b to the end. Three passes of swaps, 1 + 2 + 3 = 6 swaps for n = 6: O(n) time, O(1) extra.

</details>

### 4. Right rotations and huge k

Rotate `[1, 2, 3, 4, 5, 6, 7]` **right** by 10. What left rotation gives the same result, and what is the answer?

<details>
<summary>Answer</summary>

First reduce k: 10 % 7 = 3, so this is a right rotation by 3. A right rotation by 3 is a left rotation by 7 - 3 = **4**. In general, right by k equals left by `(n - k % n) % n`; the last `% n` turns n into 0 when k is a multiple of n. The answer is **[5, 6, 7, 1, 2, 3, 4]**: the last three items come to the front.

</details>

### 5. Find the alias bug

This function should return prices with 10 percent tax added, but the caller's list changes too. In Python: `def with_tax(prices): out = prices`, then a loop `out[i] = out[i] * 1.1`, then `return out`. The JavaScript version starts with `const out = prices;`. Why, and what is the smallest fix?

<details>
<summary>Answer</summary>

`out = prices` does not copy: `out` is a second name for the caller's list, so every write goes into it. The smallest fix is to copy first: `out = prices[:]` in Python, `const out = [...prices];` in JavaScript. Cleaner still is to build the new list directly: `[p * 1.1 for p in prices]` in Python, `prices.map((p) => p * 1.1)` in JavaScript. Either way the function now uses O(n) for its output, which is what it promises.

</details>

### 6. Squeeze out the zeros

Move every 0 in an array to the end, keeping the order of the other values, in place with O(1) extra space. For example, `[0, 1, 0, 3, 12]` becomes `[1, 3, 12, 0, 0]`. Describe a one-pass method.

<details>
<summary>Answer</summary>

Keep a **write index** `w`, starting at 0. Walk through the array with a read index `r`; whenever `a[r]` is not zero, copy it to `a[w]` and add 1 to `w`. After the pass, the non-zero values fill positions 0 to w - 1 in their original order; fill positions w to n - 1 with zeros. One pass and a fill: O(n) time, O(1) extra. Calling `remove(0)` or `splice` for each zero would shift the tail every time, O(n²). Try it on the site: [Move Zeroes](/practice/code/move-zeroes/).

</details>

> [!check]
> - I can compute the address of a[i] and explain why access by index is O(1)
> - I can say what a Python list and a JavaScript array store, and when a typed array is better
> - I can write a dynamic array with append, get, insert and pop, and give each one's cost
> - I can spot an O(n) operation hiding inside a loop: insert(0), pop(0), shift, unshift, `in`
> - I can reverse any part of an array in place, and rotate it three ways
> - I can read a rotated array with an index formula, and write a correct `%` in JavaScript
> - I can tell an alias from a copy, and update an array in place without losing old values

## Project: a ring buffer

Build the structure that keeps "the last N events", the one behind pipes and recent-activity panels.

1. Write a class `RingBuffer(capacity)` backed by a fixed-size list (Python) or array (JavaScript), with a `start` index and a `count`. Give it `push(x)`, which overwrites the oldest item when the buffer is full, `get(i)` (0 = the oldest item kept), `len` and `to_list()` (oldest first).
2. Add `latest(k)`: the newest k items, newest first, without copying the whole buffer.
3. Compare it with a plain list that appends and then calls `pop(0)` when it is over capacity: push a million events into each with capacity 10,000, and count the item moves (then time them).
4. Add a `grow()` method that doubles the capacity. The tricky part: the items are not stored oldest-first in the block, so copy them in order starting at `start`, and reset `start` to 0.
5. JavaScript extra: make a numbers-only version backed by a `Float64Array`, and check that writing a string into it does not do what you might expect.

## Interview questions

> [!interview] "Why is reading a[i] O(1), but checking whether a value is in the array O(n)?"
> An array is one block of equal-sized slots, so the address of slot i is start + i × slot size: one multiplication and one addition, whatever i is. Finding a **value** is different: nothing tells you where it is, so in the worst case you look at every slot. If the array is sorted, binary search gets that down to O(log n); if you need many lookups, a set or a hash map gets it to O(1) on average.

> [!interview] "Rotate an array by k in place, using O(1) extra space."
> First reduce k with `k % n`, after handling the empty array. Then use three reversals: for a left rotation, reverse the first k items, reverse the rest, then reverse the whole array (for a right rotation, reverse the whole array first, then the first k, then the rest). Each item is swapped a constant number of times, so it is O(n) time and O(1) extra space. Mention the simple alternative, `a[k:] + a[:k]`, which is O(n) extra, and that rotating by one k times is O(n × k).

> [!interview] "Arrays or linked lists: when would you use each?"
> An array gives O(1) access by index, uses memory compactly and is fast to scan, because neighbouring items sit in the same cache lines. Its weakness is inserting or deleting anywhere except the end: O(n) shifting. A linked list inserts or deletes in O(1) once you hold the node, but reaching item i takes O(i), and every node is a separate allocation. In practice arrays (dynamic arrays) win most of the time; linked lists earn their place when you splice in the middle constantly while already holding the positions, as in an LRU cache.

> [!interview] "You receive a stream of events and must always be able to show the last 1,000. What do you use?"
> A ring buffer of capacity 1,000: a fixed array, a start index and a count. Each new event goes into slot `(start + count) % 1000`; when it is full, it overwrites the oldest and moves `start` on. Every operation is O(1) and memory stays fixed. In Python, `collections.deque(maxlen=1000)` does exactly this. A list with `append` plus `pop(0)` gives the right answer but costs O(n) per event, which shows up at high rates.

## Quiz

1. An array of 4-byte integers starts at address 2000. Where is `a[10]`?
   - A) 2010
   - B) 2040
   - C) 2044
   - D) 2400
2. What does inserting at index 0 of a list of n items cost?
   - A) O(1)
   - B) O(log n)
   - C) O(n)
   - D) O(1) amortised
3. Rotating an array of 5 items left by 12 is the same as rotating it left by:
   - A) 2
   - B) 3
   - C) 7
   - D) 12
4. In JavaScript, what is `(0 - 7) % 3`?
   - A) 2
   - B) -1
   - C) 1
   - D) -2
5. In Python, after `a = [1, 2, 3]`, `b = a` and `b.append(4)`, what is `a`?
   - A) `[1, 2, 3]`
   - B) `[1, 2, 3, 4]`
   - C) `[4]`
   - D) An error
6. To rotate left by k in place with three reversals, what is the order?
   - A) Reverse all, then the first k, then the rest
   - B) Reverse the first k, then the rest, then all
   - C) Reverse the first n - k, then the rest, then all
   - D) Reverse all three times

<details>
<summary>Show Answer Key</summary>

1. **B**: 2000 + 10 × 4 = 2040. Index 10 is ten slots after the start.
2. **C**: every one of the n items shifts one slot to the right.
3. **A**: 12 % 5 = 2. Rotating by 5 changes nothing.
4. **B**: JavaScript's `%` keeps the sign of the left side: -7 = -2 × 3 - 1, so the remainder is -1. Python would give 2.
5. **B**: `b = a` makes a second name for the same list, so the append is visible through `a`.
6. **B**: reverse the first k, then the rest, then the whole array. Option A (all first, then the first k, then the rest) rotates **right** by k.

</details>

For more practice, take the full quiz set [Arrays and dynamic arrays](/practice/quiz/arrays-and-dynamic-arrays/) (16 questions, each with an explanation).

## Glossary

- **Array:** a block of memory divided into equal-sized slots, read and written by index in O(1).
- **Index:** the position of a slot, counted from 0: how many slots it is from the start.
- **Dynamic array:** an array that grows by copying into a bigger block when full; Python's `list`, JavaScript's `Array`.
- **Capacity:** how many slots the current block has; **size** or **length** is how many are in use.
- **Typed array:** a fixed-size array of raw numbers of one type, such as `Int32Array` or Python's `array.array`.
- **Reference:** a pointer to an object stored elsewhere; what a Python list slot holds.
- **Hole:** a missing index inside a JavaScript array, left by writing past its end.
- **Cache line:** the block of memory (typically 64 or 128 bytes) the processor reads at once; arrays use it well.
- **In place:** changing the input itself, with O(1) extra space.
- **Rotation:** moving every item k places, with items that fall off one end coming back at the other.
- **Ring buffer (circular buffer):** a fixed array with a moving start index that keeps the newest N items.
- **Deque:** a double-ended queue: O(1) adds and removes at both ends.
- **Alias:** a second name for the same object; **shallow copy:** a new list that shares the items of the old one.

## Practice problems for this lecture

The problem map sets these for this lecture's day:

| Problem | Kind | Level | |
|---|---|---|---|
| FizzBuzz | Code | Beginner | [Solve it now](/practice/code/fizzbuzz/) |
| Time to Equality | Code | Beginner | [Solve it now](/practice/code/time-to-equality/) |
| Good Pair | Code | Beginner | [Solve it now](/practice/code/good-pair/) |
| Rotation Game | Code | Intermediate | [Solve it now](/practice/code/rotate-array/) (as Rotate Array) |
| Multiplication of Previous and Next | Code | Beginner | [Solve it now](/practice/code/multiplication-of-previous-and-next/) |
| Primal Power | Code | Beginner | [Solve it now](/practice/code/primal-power/) |
| Copy the Array | Code | Beginner | [Solve it now](/practice/code/copy-the-array/) |
| MAX - MIN | Code | Beginner | [Solve it now](/practice/code/max-and-min/) (as Max and Min) |
| Max Min | Code | Beginner | [Solve it now](/practice/code/max-and-min/) (as Max and Min) |
| Leaders in an Array | Code | Beginner | [Solve it now](/practice/code/leaders-in-an-array/) |
| Max Sum Contiguous Subarray | Code | Intermediate | [Solve it now](/practice/code/max-sum-contiguous-subarray/) (the next lecture, [Subarrays](../07-subarrays/README.md), teaches the method) |
| Multiple Left Rotations | Code | Beginner | [Solve it now](/practice/code/multiple-left-rotations-of-the-array/) |
| Noble Integer | Code | Intermediate | [Solve it now](/practice/code/noble-integer/) |
| Reverse the Array | Code | Beginner | [Solve it now](/practice/code/reverse-the-array/) |
| Subarray with Least Average | Code | Intermediate | With the prefix sum lectures, [Prefix Sums and Carry Forward 2](../09-prefix-sums-and-carry-forward-2/README.md) |

And one more for the rest of the lecture:

| Problem | Level | |
|---|---|---|
| Rotate and Query: 200,000 rotations and reads, with an offset instead of moving items (online assessment) | Intermediate | [Solve it now](/practice/code/rotate-and-query/) |

Take the quiz set too: [Arrays and dynamic arrays](/practice/quiz/arrays-and-dynamic-arrays/) (16 questions).

## Go deeper on the site

- [Time Complexity 2](../05-time-complexity-2/README.md): amortised analysis, the reason append is O(1)
- [Subarrays](../07-subarrays/README.md): the next lecture, which counts and scans every contiguous piece of an array
- [Lists, tuples and sets](../../../learn/00-python-refresher/02-lists-tuples-and-sets/README.md) and [Names, references and mutability](../../../learn/00-python-refresher/06-names-references-and-mutability/README.md): Python's lists and aliasing, from the Python refresher
- [I/O redirection and pipes](../../../learn/01-linux/07-io-redirection-and-pipes/README.md): the kernel's ring buffer behind every pipe
- More array problems: [Move Zeroes](/practice/code/move-zeroes/), [Two Sum](/practice/code/two-sum/) and [Product of Array Except Self](/practice/code/product-of-array-except-self/)
- The [problem map](/practice/problem-map/#lecture-9): this lecture's items in the program's order

## Further reading & sources

- [Array (data structure)](https://en.wikipedia.org/wiki/Array_(data_structure)), [Dynamic array](https://en.wikipedia.org/wiki/Dynamic_array) and [Circular buffer](https://en.wikipedia.org/wiki/Circular_buffer) - the address formula, growth factors and ring buffers.
- [TimeComplexity](https://wiki.python.org/moin/TimeComplexity) (Python wiki) - the cost of every list and deque operation in CPython.
- [listobject.c](https://github.com/python/cpython/blob/main/Objects/listobject.c) (CPython) - the real growth rule of a Python list.
- [array](https://docs.python.org/3/library/array.html) and [collections.deque](https://docs.python.org/3/library/collections.html#collections.deque) (Python docs) - packed arrays of numbers, and the double-ended queue with `maxlen`.
- [Array](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array) and [JavaScript typed arrays](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Typed_arrays) (MDN) - holes, `length`, `at()`, and fixed-size arrays of raw numbers.
- [Elements kinds in V8](https://v8.dev/blog/elements-kinds) (V8 blog) - how V8 stores arrays, and why holes and mixed types slow them down.
- [Go Slices: usage and internals](https://go.dev/blog/slices-intro) (Go blog) - length, capacity and shared backing arrays.
- [pipe(7)](https://man7.org/linux/man-pages/man7/pipe.7.html) (Linux manual) - pipe capacity, a ring buffer in the kernel.
- [Database page layout](https://www.postgresql.org/docs/current/storage-page-layout.html) (PostgreSQL docs) - the array of item pointers at the start of every page.

## Next

Previous: [Time Complexity 2](../05-time-complexity-2/README.md) · Next: [Subarrays](../07-subarrays/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
