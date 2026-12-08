# Arrays and Dynamic Arrays
*one block of memory, and what it costs to grow, shift and turn it*

> [!oneline] An array is one block of equal-sized slots, so slot i is one sum away: start + i × size. Reading and writing by index is O(1); anything that shifts other items is O(number shifted). A dynamic array adds spare room and copies into a bigger block when full, and most array tricks (reversal, rotation, ring buffers) are ways of moving fewer items.

## One block, equal slots

Memory is a long row of numbered bytes. An **array** takes one unbroken stretch of it and divides it into **slots of the same size**, one per item. Nothing else is stored between the slots, and nothing about the items needs to be searched: because every slot has the same width, the address of item i is

**address(i) = start + i × slot size**

One multiplication and one addition, whether i is 2 or 2 billion. That single fact gives arrays their **O(1) access by index**, and it is also why the first index is 0: the index says how many slots to skip from the start.

```mermaid
flowchart LR
  S["start|address 600"]:::dark --> A["a[0]|600-601"]:::blue
  A --> B["a[1]|602-603"]:::blue
  B --> C["a[2]|604-605"]:::blue
  C --> D["...|equal steps"]:::grey
  D --> E["a[i]|600 + 2 × i"]:::orange
```
Figure: An array of 2-byte values. Every slot has the same width, so the address of any slot is computed, never searched for.

> [!worked] Addresses in an array of 2-byte values
> An array of 16-bit numbers (2 bytes each) starts at address 600. Item 0 is at 600, item 1 at 602, item 37 at 600 + 74 = 674. Going the other way, address 650 holds item (650 - 600) / 2 = 25. Address 651 is not the start of any item: it is the second byte of item 25. A program never computes such an address, because the formula only produces starts of slots.

The slot size depends on what is stored:

| Stored in each slot | Bytes | Example |
|---|---|---|
| A small whole number (8-bit) | 1 | image pixels, `Uint8Array`, `bytes` |
| A 32-bit whole number | 4 | `int` in Java and C++, `Int32Array`, `array("i")` |
| A 64-bit float | 8 | `double`, `Float64Array`, a NumPy `float64` |
| A reference (pointer) to an object | 8 on a 64-bit machine | every slot of a Python `list` |

## Fast to read, slow to rearrange

The same layout that makes reading fast makes rearranging slow. There are no gaps, so:

- **Inserting** at position i means first moving every item from i onwards one slot to the right.
- **Deleting** at position i means moving every item after it one slot to the left, to close the gap.
- **Searching** for a value means looking at the items, because nothing says where a value is.

Working at the **end** is the exception: appending writes into the next free slot, and removing the last item moves nothing.

A second, practical advantage is speed in real hardware. The processor reads memory in blocks (a **cache line**, typically 64 or 128 bytes) and fetches the next blocks early when a program walks forward. A loop over an array uses all of every block it fetches. A linked list, whose nodes can be anywhere in memory, wastes most of each fetch. That is why a scan of an array beats a scan of a linked list by a wide margin in practice, even though both are O(n).

| | Array (dynamic array) | Linked list |
|---|---|---|
| Item i | O(1): one address sum | O(i): follow i links |
| Insert or delete at the end | O(1) (amortised for insert) | O(1) with a tail pointer |
| Insert or delete at the front | O(n): shift everything | O(1) |
| Insert or delete in the middle, position known | O(n): shift the tail | O(1) once you hold the node |
| Memory | compact, one block | one separate allocation per node, plus links |
| Scanning in practice | fast: uses the cache well | slower: a cache miss per node is common |

## What Python and JavaScript really store

A Python `list` is an array of **references**. Each slot holds the address of an object stored elsewhere, so a list can mix integers, strings and other lists, and indexing stays O(1) because every slot has the same pointer size. The cost is memory: each integer is its own object (about 28 bytes for a small one), on top of the 8-byte slot. When you have millions of numbers of one type, `array.array` or NumPy store the raw numbers instead.

A JavaScript `Array` is managed by the engine. V8 (Chrome and Node.js) tracks an **elements kind** for each array: small integers only, any numbers, or anything, each **packed** or **holey** (with missing indexes). Integers and numbers are stored raw. Adding a more general value, or leaving a hole, moves the array to a more general kind for good. **Typed arrays** (`Int32Array`, `Float64Array`, `Uint8Array`) are true fixed-size arrays of raw numbers, the closest JavaScript gets to a C array.

> [!worked] Ten million numbers, three ways
> In Python, a list of ten million different integers needs 8 bytes per slot (80 MB) plus about 28 bytes per integer object (280 MB): roughly 360 MB. `array("i", ...)` stores the same numbers in 4 bytes each: 40 MB. In JavaScript, a `Float64Array` of ten million numbers is exactly 80 MB. The same O(n) space, a ninefold difference in bytes, which decides whether a program fits in a 256 MB limit.

## Dynamic arrays

A fixed block cannot grow in place: the memory right after it may already belong to something else. A **dynamic array** (Python's `list`, JavaScript's `Array`, Java's `ArrayList`, C++'s `std::vector`, Go's slice) hides this behind three fields:

- **block:** a fixed array with some spare room at the end
- **size:** how many slots are in use (what `len` reports)
- **capacity:** how many slots the block has

```pseudo
function append(arr, x)
    if arr.size == arr.capacity
        grow(arr)                              // O(n), rarely
    arr.block[arr.size] = x
    arr.size = arr.size + 1

function grow(arr)
    bigger = a new block of 2 × arr.capacity slots
    for i from 0 to arr.size - 1
        bigger[i] = arr.block[i]
    arr.block = bigger
    arr.capacity = 2 × arr.capacity

function insert(arr, i, x)                     // O(size - i)
    if arr.size == arr.capacity
        grow(arr)
    for j from arr.size down to i + 1
        arr.block[j] = arr.block[j - 1]        // shift the tail right
    arr.block[i] = x
    arr.size = arr.size + 1
```

> [!worked] A short life of a dynamic array
> Start with capacity 2. Append a and b: they fill the block, 0 moves. Append c: the block is full, so a block of 4 is allocated and a, b are copied (2 moves), then c is written. Append d: it fits, size 4 of 4. Now insert x at position 1: the block is full again, so a block of 8 is allocated and a, b, c, d are copied (4 moves); then b, c, d shift one slot right (3 moves) and x goes into position 1. The list reads a, x, b, c, d, with size 5, capacity 8, after 9 moves in total.

Because the capacity grows by a **factor**, the copies over n appends add up to less than 2n, so append is **O(1) amortised** (the previous lecture's result). Real implementations choose different factors:

| Dynamic array | Growth, from its source code |
|---|---|
| Python `list` (CPython) | needed size × 1.125, plus 6, rounded down to a multiple of 4 |
| JavaScript `Array` (V8) | old capacity × 1.5, plus 16 |
| Java `ArrayList` | old capacity × 1.5 |
| Go slice | × 2 while small, about × 1.25 for large slices |

A smaller factor wastes less memory but copies more often; any factor above 1 keeps appends O(1) amortised. A constant step ("add 100 slots") does not: it makes n appends cost O(n²).

```mermaid
flowchart LR
  A["append|write the next slot"]:::blue --> F{"full?"}:::grey
  F -- "no" --> W["O(1)|size + 1"]:::green
  F -- "yes" --> G["grow|bigger block, copy n"]:::orange
  G --> W
```
Figure: Appending is one write, except when the block is full and every item is copied into a bigger one.

## What each operation costs

| Operation | Python | JavaScript | Cost |
|---|---|---|---|
| Read or write item i | `a[i]` | `a[i]` | O(1) |
| Last item | `a[-1]` | `a.at(-1)` | O(1) |
| Add or remove at the end | `append`, `pop()` | `push`, `pop` | O(1), amortised for adding |
| Add or remove at position i | `insert(i, x)`, `pop(i)`, `del a[i]` | `splice(i, 0, x)`, `splice(i, 1)` | O(n - i) |
| Add or remove at the front | `insert(0, x)`, `pop(0)` | `unshift`, `shift` | O(n) |
| Find a value | `x in a`, `a.index(x)` | `includes`, `indexOf` | O(n) |
| Copy or slice | `a[:]`, `a[i:j]` | `[...a]`, `slice(i, j)` | O(length copied) |

None of these is a problem once. They become a problem inside a loop: `insert(0, x)`, `pop(0)`, `remove(x)`, `x in a`, `shift()` and `unshift()` each turn a loop of n steps into O(n²).

> [!worked] Removing every even number from 1 to 10
> With `del a[i]` in a loop: deleting 2 shifts the 8 items after it, deleting 4 shifts 6, then 4, 2 and 0: 20 shifts to remove 5 items, about n²/8 for n items. With a write index: walk the list once, copy each odd value to position w and add 1 to w, then cut the list at w. The odd values 1, 3, 5, 7, 9 are each written once: 5 writes, O(n). Same result, [1, 3, 5, 7, 9].

```pseudo
function keep_only(a, wanted)                  // O(n) time, O(1) extra
    w = 0
    for r from 0 to length(a) - 1
        if wanted(a[r])
            a[w] = a[r]                        // w <= r: never overwrites unread items
            w = w + 1
    cut a to length w
```

## Reversing a part

Reversing between two positions is the building block of many in-place algorithms: two pointers start at the ends of the part, swap, and step inwards until they meet.

```pseudo
function reverse(a, lo, hi)                    // reverses a[lo..hi], both included
    while lo < hi
        swap a[lo] and a[hi]
        lo = lo + 1
        hi = hi - 1
```

> [!worked] Reversing the words of a sentence in place
> Take the characters of "the sky is blue". Reverse the whole thing: "eulb si yks eht". Every word is now in the right place but spelled backwards, so reverse each word on its own, between the spaces: "blue is sky the". Two passes of reversals, O(n) time, and no second string: the classic in-place answer to "reverse the words".

## Rotation

Rotating **left by k** moves every item k places towards the front, wrapping the first k items to the end; rotating **right by k** is the same as rotating left by n - k. Two rules come first, every time:

1. **Reduce k:** rotating by n changes nothing, so use `k mod n`. A k of a billion is then smaller than n.
2. **Guard n = 0:** an empty array has nothing to rotate, and `k mod 0` is an error.

| Method | Time | Extra space | Comment |
|---|---|---|---|
| New array: `a[k:] + a[:k]` | O(n) | O(n) | The clearest; fine most of the time |
| Rotate by one, k times | O(n × k) | O(1) | Up to O(n²): avoid |
| Three reversals | O(n) | O(1) | Each item swapped a constant number of times |
| Juggling (cycles) | O(n) | O(1) | Exactly n writes; uses gcd(n, k) |

```pseudo
function rotate_left(a, k)                     // three reversals
    n = length(a)
    if n == 0
        return
    k = k mod n
    reverse(a, 0, k - 1)
    reverse(a, k, n - 1)
    reverse(a, 0, n - 1)

function rotate_right(a, k)                    // the mirror image
    n = length(a)
    if n == 0
        return
    k = k mod n
    reverse(a, 0, n - 1)
    reverse(a, 0, k - 1)
    reverse(a, k, n - 1)
```

> [!worked] Rotating a to g right by three positions
> Start with a b c d e f g and k = 3. Reverse everything: g f e d c b a. Reverse the first three: e f g d c b a. Reverse the remaining four: e f g a b c d. The last three letters have moved to the front, which is a right rotation by 3, in 3 + 1 + 2 = 6 swaps.

```mermaid
flowchart LR
  S["a b c / d e f g|block A, block B"]:::grey --> R1["reverse all|g f e d / c b a"]:::blue
  R1 --> R2["reverse first k|e f g / d c b a"]:::purple
  R2 --> R3["reverse the rest|e f g / a b c d"]:::green
```
Figure: A right rotation by 3 with three reversals. Reversing everything puts the blocks in the right order but backwards; two more reversals turn each block forwards.

**Juggling**, a fourth way, moves each item straight to its final place. Item at position j + k moves to j, the one at j + 2k to j + k, and so on round the array until the cycle comes back to its start. The array splits into gcd(n, k) such cycles, and every item is written exactly once.

```pseudo
function rotate_left_juggling(a, k)
    n = length(a)
    k = k mod n
    for start from 0 to gcd(n, k) - 1
        saved = a[start]
        j = start
        loop
            next = (j + k) mod n
            if next == start
                break
            a[j] = a[next]                     // pull the item k places ahead
            j = next
        a[j] = saved
```

> [!worked] Juggling six letters by two
> Rotate a b c d e f left by 2. gcd(6, 2) = 2 cycles. Cycle 0 saves a, then pulls c into 0, e into 2, and puts the saved a into 4. Cycle 1 saves b, pulls d into 1, f into 3, and puts b into 5. Result c d e f a b, after exactly 6 writes, one per item. For 7 letters rotated by 3, gcd(7, 3) = 1: a single cycle visits all seven positions.

## Reading without moving

Often the rotated array is never needed as a whole, only read. Then keep one number, the total left **shift**, and translate indexes on every read:

**rotated[i] = a[(i + shift) mod n]**

A left rotation by k adds k to the shift and a right rotation subtracts k, both reduced mod n. Every operation is O(1), and the array is never touched.

The same trick, a fixed block plus a moving start, is a **ring buffer** (circular buffer): it keeps the newest N items of an endless stream in O(1) per item and fixed memory.

```pseudo
function push(ring, x)                         // ring: block of N slots, start, count
    if ring.count < N
        ring.block[(ring.start + ring.count) mod N] = x
        ring.count = ring.count + 1
    else
        ring.block[ring.start] = x             // overwrite the oldest
        ring.start = (ring.start + 1) mod N

function get(ring, i)                          // i = 0 is the oldest item kept
    return ring.block[(ring.start + i) mod N]
```

> [!worked] A ring of three slots, five pushes
> Push 10, 20, 30: the block is [10, 20, 30], start 0. Push 40: full, so 40 overwrites the oldest, slot 0; the block is [40, 20, 30] and start moves to 1. Push 50: it overwrites slot 1; the block is [40, 50, 30], start 2. Reading from start, oldest first: 30, 40, 50. The block never shows the items in order, but get(i) always does.

```mermaid
flowchart LR
  P["push x"]:::blue --> Q{"count < N?"}:::grey
  Q -- "yes" --> W["write at start + count|count + 1"]:::green
  Q -- "no" --> O["overwrite slot start|start + 1, mod N"]:::orange
```
Figure: A ring buffer either fills an empty slot or overwrites the oldest item; neither moves anything.

## Python and JavaScript at the edges

| Situation | Python | JavaScript |
|---|---|---|
| Read past the end | `IndexError` | `undefined`, no error |
| Write past the end | `IndexError` | the array grows, leaving holes |
| Negative index `a[-1]` | the last item | `undefined`; use `a.at(-1)` |
| `-7 % 3` | 2: never negative for a positive divisor | -1: keeps the sign of the left side (like C and Java) |
| Shrink to k items | `del a[k:]` | `a.length = k` |
| Fixed-size raw numbers | `array.array`: raises on overflow | typed arrays: keep the low bits, ignore out-of-range writes |

The JavaScript column fails quietly. An index that is one too large creates a hole instead of an error, and a negative remainder used as an index reads `undefined`. The safe index in JavaScript is `((x % n) + n) % n`.

## Copies, aliases and shared rows

Assignment never copies a list. `b = a` (Python) or `const b = a` (JavaScript) makes a second name for the same list, so a change through one name is visible through the other. A **shallow copy** (`a[:]`, `list(a)`, `[...a]`, `a.slice()`) makes a new list, but its slots point to the same items as the old one.

> [!worked] Two rows that are really one
> `rows = [[0] * 3] * 2` looks like two rows of three zeros. Set `rows[0][0] = 1` and both rows become [1, 0, 0]: the outer `* 2` copied the **reference** to one inner list, twice. JavaScript has the same trap: `Array(2).fill([0, 0, 0])` fills both slots with one array. Build each row separately: `[[0] * 3 for _ in range(2)]`, or `Array.from({ length: 2 }, () => [0, 0, 0])`. The 2D Matrices lecture starts here.

```mermaid
flowchart LR
  A["rows[0]"]:::blue --> R["one list|[1, 0, 0]"]:::orange
  B["rows[1]"]:::blue --> R
  C["good[0]"]:::green --> X["[1, 0, 0]"]:::grey
  D["good[1]"]:::green --> Y["[0, 0, 0]"]:::grey
```
Figure: [[0] * 3] * 2 makes two references to one list; a comprehension makes two separate lists.

**In place needs care too.** When new values are computed from old neighbours, writing a new value into a[i] destroys the old one that the next step needs. Keep the old value in a variable, walk in the direction that leaves the needed values untouched, or write into a second array.

> [!mistakes]
> - **Inserting or deleting at the front in a loop:** `insert(0, x)`, `pop(0)`, `shift`, `unshift` make the loop O(n²).
> - **`x in list` inside a loop:** a hidden O(n) per step; use a set for repeated lookups.
> - **Rotating without `k mod n`,** or without checking for an empty array.
> - **Mixing up left and right rotation** in the three-reversal recipe.
> - **Using JavaScript's `%` as an index** when the left side can be negative.
> - **Writing past the end in JavaScript:** no error, just holes and `undefined` later.
> - **`b = a` as a copy,** and `[[0] * m] * n` as a grid.
> - **Overwriting a value you still need** during an in-place update.
> - **Confusing capacity with length:** `new Array(n)` is n holes, not an empty array with room.

> [!model] A dynamic array is a row of lockers in a building with no free space next to it. Finding locker 512 is instant: walk 512 locker-widths. Squeezing a new locker in at the front means everyone moves along one. And when the row is full, the whole row moves to a bigger corridor, which is slow but rare, so on average each new locker still costs a fixed amount of work.

> [!say] "Reading a[i] is O(1) because the address is start plus i times the slot size. The catch is shifting: inserting at the front is O(n), so I'll build the result by appending and reverse it once at the end, O(n) overall. To rotate by k, I first take k mod n; if I only need to read the rotated array, I keep an offset and read a[(i + shift) mod n], so each rotation is O(1)."

## Key terms

- **Array:** a block of memory divided into equal slots, indexed from 0.
- **Address formula:** start + i × slot size; why access by index is O(1).
- **Dynamic array:** an array that copies itself into a bigger block when full.
- **Size (length):** the slots in use. **Capacity:** the slots allocated.
- **Growth factor:** how much bigger the next block is; any factor above 1 gives O(1) amortised appends.
- **Reference:** the address of an object stored elsewhere; what a Python list slot holds.
- **Typed array:** a fixed-size array of raw numbers of one type.
- **Hole:** a missing index in a JavaScript array.
- **Cache line:** the block of memory the processor reads at once, typically 64 or 128 bytes.
- **Rotation:** moving every item k places with wrap-around; left by k equals right by n - k.
- **Offset (shift):** a number that translates indexes instead of moving items.
- **Ring buffer:** a fixed block with a moving start that keeps the newest N items.
- **Alias:** a second name for the same object. **Shallow copy:** a new list sharing the old list's items.

## Interview questions

### Why is accessing a[i] O(1) in an array? {basic}

Every slot has the same size and the slots are contiguous, so the address of slot i is start + i × size: one multiplication and one addition, independent of i and n. In a Python list the slots hold references of equal size, so the same holds even when the objects differ in size.

### What is the difference between the size and the capacity of a dynamic array? {basic}

Size is how many items are stored; capacity is how many slots the current block has. Appends fill the spare slots at O(1) each; when size reaches capacity, the array allocates a bigger block (by a constant factor) and copies everything, O(n) once. The geometric growth makes appends O(1) amortised.

### What does it cost to insert into the middle of an array, and why? {basic}

O(n - i) for position i: every item after i must move one slot right to make room, because an array keeps its items contiguous with no gaps. Deleting is the same in reverse. At the end both are O(1); at the front both are O(n).

### How do you rotate an array by k in place with O(1) extra space? {basic}

Reduce k with k mod n (after checking n > 0). For a left rotation, reverse the first k items, reverse the rest, then reverse the whole array. Each item is swapped a constant number of times: O(n) time and O(1) extra. The juggling method also works, moving items along gcd(n, k) cycles with exactly n writes.

### Why does building a list with insert(0, x) in a loop become slow, and how do you fix it? {tricky}

Each insert at the front shifts all items already present, so n inserts cost 0 + 1 + ... + (n - 1) = O(n²) moves. Ten times more data takes about a hundred times longer. Fix it by appending (O(1) amortised) and reversing once at the end (O(n)), or by using a deque, whose appendleft is O(1).

### Why is the three-reversal rotation correct? {tricky}

Write the array as blocks A (the first k items) and B (the rest); a left rotation wants B followed by A. Reversing A and B separately gives rev(A) rev(B). Reversing the whole of that swaps the order of the two blocks and reverses each one again, giving B A. For a right rotation, do the whole reversal first and then reverse the two blocks.

### In Python, (0 - 3) % 5 is 2, but in JavaScript it is -3. Why does it matter for arrays? {tricky}

Python's % takes the sign of the divisor, so an index computed with % is always 0 to n - 1. JavaScript (like C and Java) keeps the sign of the left side, so after a right rotation or a step backwards the index can be negative, and a[-3] is undefined in JavaScript. Use ((x % n) + n) % n there.

### Why might scanning an array be much faster than scanning a linked list, when both are O(n)? {tricky}

Big-O ignores the memory system. An array's items are contiguous, so each cache line the processor fetches holds several of them, and the hardware prefetches the next lines as the loop walks forward. Linked-list nodes can be scattered, so each step may wait for a separate fetch from main memory, which takes far longer than the work done per item.

### You must show the last 1,000 events of a high-rate stream. What do you use? {scenario}

A ring buffer of capacity 1,000: a fixed block, a start index and a count. A new event goes into slot (start + count) mod 1000, or overwrites the oldest and advances start when full. Every operation is O(1) and memory is fixed. In Python, collections.deque(maxlen=1000) does this. A list with append plus pop(0) is correct but O(n) per event.

### A queue built on a JavaScript array uses shift() to take each job, and it slows down as the backlog grows. What would you change? {scenario}

shift() is specified as moving every remaining element down one index, so each dequeue can be O(n) and draining a backlog of n jobs O(n²). Keep a head index instead: read jobs[head] and increment head, and occasionally drop the consumed prefix (or use a ring buffer when the queue has a maximum size). Each dequeue becomes O(1).

### A function that "returns a new list" sometimes changes the caller's data. What do you look for? {scenario}

An alias: something like out = items followed by out[i] = ..., or appending to a list that came from the caller. Also shallow copies of nested data: copying the outer list still shares inner lists or objects. Fix it by building a new list (a comprehension or map), copying deeply where nested values change, and documenting whether the function mutates its input.

### You process 10 million numbers in Python and run out of memory. What do you check first? {scenario}

How they are stored. A list of 10 million integers costs about 360 MB: 8-byte references plus about 28 bytes per integer object. array.array("i") stores the same values in 40 MB, NumPy similarly, and streaming them instead of holding them all may need O(1). Check also for accidental copies (slices, sorted(), list(...)) that double the peak.

> [!cheat]
> - address(i) = start + i × slot size: access by index is O(1).
> - End: O(1) (amortised to add). Position i: O(n - i). Front: O(n). Search: O(n).
> - Dynamic array = block + size + capacity; grow by a factor, never by a constant.
> - O(n) inside a loop is O(n²): insert(0), pop(0), shift, unshift, remove, `in`.
> - Reverse a part: two pointers, swap, step in; n/2 swaps.
> - Rotate: k mod n first; copy, three reversals, or juggling (gcd cycles).
> - Left by k = right by n - k. Read without moving: a[(i + shift) mod n].
> - Ring buffer: fixed block + start + count; O(1) per push.
> - JavaScript: a[-1] is undefined, % can be negative, writes past the end make holes.
> - b = a is an alias; [[0] * m] * n shares one row.

**Further reading:** Cormen, Leiserson, Rivest and Stein, *Introduction to Algorithms* (4th edition, 2022), section 16.4, "Dynamic tables" · Jon Bentley, *Programming Pearls* (2nd edition, 1999), column 2, rotation by reversal and juggling · Python wiki, "TimeComplexity" · CPython source, Objects/listobject.c (list growth) · V8 blog, "Elements kinds in V8" (2017) · MDN, "JavaScript typed arrays" · Go blog, "Go Slices: usage and internals" · Linux manual, pipe(7).
