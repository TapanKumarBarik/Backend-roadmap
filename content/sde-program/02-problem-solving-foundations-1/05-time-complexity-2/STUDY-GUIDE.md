# Time Complexity 2
*memory, uneven costs, and choosing before you code*

> [!oneline] An algorithm pays in time and in memory. Count the extra memory it holds at its peak (including the call stack), average uneven costs over a whole run of operations (amortised analysis), and let the constraints choose the approach before you write it.

## Two costs, not one

The last lecture counted steps. But a program also has to **hold** things while it runs: variables, copies, tables, and the calls that are still waiting to return. Memory runs out differently from time. A slow program finishes late; a program that needs more memory than it is allowed does not finish at all. It is stopped, often without an error message from the program itself.

**Space complexity** describes how that memory grows with the input size n, in the same Big-O notation as time. The two are independent:

| | Little extra memory | Lots of extra memory |
|---|---|---|
| **Fast** | one pass with a few variables: the sum of a list | a set of seen values: duplicates in O(n) |
| **Slow** | compare every pair: O(n²) time, O(1) space | a table for every pair: O(n²) time and space |

Most design decisions in this program move an algorithm from one cell of that table to another, and the constraints say which cells you can afford.

## What counts as space

An algorithm's memory has three parts:

- **Input:** what it was given. Not counted, since every algorithm receives it.
- **Output:** the answer it builds. Usually stated separately, since every correct algorithm must build it too.
- **Extra (auxiliary) space:** everything else, at its peak: variables, temporary lists, sets and dicts, and the frames on the call stack. This is what "space complexity" means unless someone says otherwise.

```mermaid
flowchart LR
  I["Input|given, not counted"]:::grey --> W["Working memory|variables, copies,<br>sets, call stack"]:::orange
  W --> O["Output|stated separately"]:::blue
  W --> P["Space complexity|the working memory<br>at its peak"]:::dark
```
Figure: Space complexity measures the working memory in the middle, at its highest point.

**Peak, not total.** A loop that creates a temporary list of 10 items, throws it away, and does that n times allocates 10n items over the run, but holds only 10 at a time: O(1) extra space. What matters is how much is alive at the same moment.

**Values, not bytes.** Big-O counts values. To check a real limit, multiply by the bytes per value, and they differ a lot between languages:

| One whole number stored as | Bytes, roughly | How many fit in 256 MB |
|---|---|---|
| 32-bit integer (C++, Java `int`) | 4 | about 67 million |
| 64-bit integer, or JavaScript number in an array | 8 | about 33 million |
| Python integer in a list (object + reference) | about 40 | about 6 to 7 million |

So "10⁷ numbers" is trivial in C++ and a real concern in Python. When memory is tight in Python, the `array` module or NumPy store numbers compactly, like C does.

## In place

An algorithm works **in place** when it changes the input itself instead of building a new copy, keeping only O(1) extra values. Reversing a list is the classic example: swap the two ends and move inwards.

```pseudo
function reverse_in_place(a)
    i = 0
    j = length(a) - 1
    while i < j
        swap a[i] and a[j]
        i = i + 1
        j = j - 1                    // two indexes: O(1) extra space
```

> [!worked] Reversing [4, 7, 1, 9, 3] in place
> i = 0, j = 4: swap 4 and 3, giving [3, 7, 1, 9, 4]. i = 1, j = 3: swap 7 and 9, giving [3, 9, 1, 7, 4]. Now i = 2 = j: stop. Two swaps, the middle value never moves, and the only extra memory was i, j and one value during each swap.

In place is not free. The caller's list changes, which is a bug if anyone else still needs the original. And "in place" does not always mean O(1): Python's `list.sort()` sorts in place but may use up to n/2 extra slots while it merges.

## The call stack

Every call that has started and not yet returned keeps a **frame** on the **call stack**: its parameters, its local variables, and where to return to. A recursion holds a chain of frames, one per level, so its space is the length of the deepest chain.

> [!worked] factorial(4), written as n × factorial(n - 1)
> factorial(4) waits for factorial(3), which waits for factorial(2), which waits for factorial(1), which returns 1. At that moment **four frames** are waiting at once. Then they return in reverse order: 2 × 1 = 2, 3 × 2 = 6, 4 × 6 = 24. For n the stack holds n frames: O(n) space, though the function creates no list.

Compare two ways to compute xⁿ recursively:

```pseudo
function power_slow(x, n)                // n frames deep: O(n) space
    if n is 0
        return 1
    return x * power_slow(x, n - 1)

function power_fast(x, n)                // log2(n) frames deep: O(log n) space
    if n is 0
        return 1
    half = power_fast(x, n div 2)
    if n is even
        return half * half
    return half * half * x
```

For n = 1,000,000, the first needs a million frames, far beyond any default stack (Python allows about 1,000; JavaScript engines around ten thousand), and the second needs 20. Same answer, very different memory. When a recursion is deep by nature (a long linked list, a deep tree), rewrite it as a loop, keeping your own stack in a list if you need one: a list lives in the large heap, not the small call stack.

## Trading memory for time

Many speed-ups store something to avoid recomputing it.

> [!worked] The first repeated letter in a word
> **Without extra memory:** for each position, compare its letter with every earlier letter. "programming": at "r" (position 4) you compare with p, r: found. In the worst case (no repeat) that is n(n - 1) / 2 comparisons: O(n²) time, O(1) space.
>
> **With a set:** walk the word once, and for each letter ask "have I seen it?" before adding it. O(n) time, and the set holds at most one entry per different letter: for lowercase English, at most 26. That is O(1) space too, because the alphabet is fixed. Memory bounded by the alphabet rather than by n is a common, useful case.

| Trade | Time | Extra memory | You pay with |
|---|---|---|---|
| Set of seen values | O(n) | O(n) | one entry per value |
| Sort first | O(n log n) | O(1) to O(n) | time, and the order of the input |
| Prefix sums | O(1) per range query | O(n) | one running total per position |
| Cache (memoization) | each answer computed once | one entry per answer | memory that grows with the questions asked |
| Streaming | one pass | O(1) | the right to look back at earlier data |

The trade is usually worth making, since memory is plentiful and n entries are small. It is the wrong trade when the memory limit is tight, when the data is bigger than memory, or when a cache grows without limit (then it needs an eviction rule, such as dropping the least recently used entry).

## Amortised analysis

Some operations are cheap almost every time and expensive occasionally. Judging them by their worst single call is too pessimistic; judging them by the typical call ignores the spikes. **Amortised analysis** bounds the **total** cost of any sequence of n operations and divides by n. The result is a guarantee for every sequence, not an average over lucky inputs.

### The growing list

A list keeps a block of memory with some **capacity**. Appending writes into the next free slot, cost 1. When the block is full, it allocates one twice as big and moves every item across, cost 1 + (the number of items moved).

> [!worked] Nine appends to a list that starts with capacity 1
> | Append | Moves before writing | Cost | Capacity after |
> |---|---|---|---|
> | 1 | 0 | 1 | 1 |
> | 2 | 1 | 2 | 2 |
> | 3 | 2 | 3 | 4 |
> | 4 | 0 | 1 | 4 |
> | 5 | 4 | 5 | 8 |
> | 6, 7, 8 | 0 | 1 each | 8 |
> | 9 | 8 | 9 | 16 |
>
> Total: **24** for 9 appends, under 3 per append, even though append 9 alone cost 9.

```pseudo
function append(list, x)
    if list.size is list.capacity
        new_block = a block of 2 * list.capacity slots
        copy list.size items into new_block      // the rare expensive step
        list.block = new_block
        list.capacity = 2 * list.capacity
    list.block[list.size] = x
    list.size = list.size + 1
```

**The aggregate method** (add it all up): over n appends, the copies move 1 + 2 + 4 + ... items, up to the largest power of two below n. That sum is less than 2n. Add the n writes: under 3n in total, so **O(1) amortised per append**.

**The accounting method** (a bank account): charge every append 3 coins. 1 pays for its own write; 2 go into savings. When a block of size m fills up, the m/2 items appended since the last copy have saved m coins between them, exactly enough to move all m items. The account never goes negative, so 3 coins per append always cover the real cost.

A third method, the **potential method**, measures stored-up savings as a function of the data structure's state, such as 2 × size - capacity. It is the formal version of the bank account, and textbooks use it for harder structures.

```mermaid
flowchart LR
  C["Cheap appends|pay 3, cost 1,<br>save 2 each"]:::green --> B["Savings|grow until<br>the block is full"]:::blue
  B --> E["One expensive copy|paid from savings"]:::orange
  E --> C
```
Figure: The accounting method: cheap operations prepay for the rare expensive one.

### A stack with multi-pop

A stack supports `push(x)`, `pop()`, and `multipop(k)`, which pops up to k items at once. One multipop can cost O(n). Can n operations cost O(n²)?

```pseudo
function multipop(stack, k)
    while stack is not empty and k > 0
        pop(stack)
        k = k - 1
```

> [!worked] Why n operations cost O(n) in total
> Every item is pushed once and can be popped at most once after that, whether by pop or inside a multipop. So across any n operations, the pops (including those inside multipops) number at most the pushes, at most n. Total work: at most 2n, so **O(1) amortised** per operation. In the bank: each push pays 2 coins, 1 for itself and 1 left on the item for its future pop.

This is exactly why the "remove adjacent pairs" stack and the two-pointer scan are O(n) even though one step can do a lot.

### Shrinking without thrashing

Should a list also shrink when items are removed? If it halves its block as soon as it is half full, a bad sequence ruins it: at the boundary, push (grow, copy n), pop (shrink, copy n), push (grow), pop (shrink): every operation costs O(n). The fix is a gap: **grow when full, shrink only when a quarter full**. After any resize the list is half full, so at least n/4 cheap operations must happen before the next resize, and they pay for it.

## Reading the constraints

The constraints are a budget for both costs. Read them before choosing an approach.

1. **n, the input size.** About 10⁷ to 10⁸ simple steps fit in a second. Pick the fastest-growing complexity that fits: n ≤ 20, 2ⁿ; n ≤ 500, n³; n ≤ 5,000, n²; n ≤ 10⁶, n log n; n up to 10⁸, n; beyond that, √n or log n.
2. **The values.** Their range decides the integer type (sums of 10⁵ values up to 10⁹ reach 10¹⁴, past 32 bits) and sometimes the method (values up to 10⁶ allow an array indexed by value instead of a sort).
3. **The memory limit.** Count the values alive at once, multiply by the bytes per value in your language, and compare with the limit.
4. **Several sizes.** With n items and q queries, compare n · q with (n + q) and with (n + q) log n.

> [!worked] Choosing for "count how often each value appears, then answer queries"
> n ≤ 10⁶ values, each from 1 to 10⁶; q ≤ 10⁶ queries "how many times does v appear?"; 1 second, 256 MB.
> - **Scan the list for each query:** n · q = 10¹² steps. Too slow.
> - **Sort, then binary search each query:** n log n + q log n ≈ 4 × 10⁷. Fits.
> - **A counting array with one slot per possible value:** n + q = 2 × 10⁶ steps, and 10⁶ counters: 4 MB as 32-bit integers, 8 MB as JavaScript numbers, around 8 MB as a Python list of small counts (CPython caches the integers from -5 to 256, so mostly references). Fits easily and is fastest.
>
> The small value range is what made the counting array possible: with values up to 10¹⁸ it would need a dict instead.

## When the smaller Big-O loses

Big-O hides constant factors and describes large n. For small inputs, a simple O(n²) algorithm can beat a clever O(n log n) one, because it does very little per step: no splitting, no copying, no recursion. Real libraries exploit this: Python's sort (Timsort) and V8's sort use insertion sort for short runs and merge sort to combine them. Such **hybrid** algorithms pick the best method for each size.

The rule for comparing: Big-O first, at the largest sizes the constraints allow. If two approaches share a Big-O, or n is small, measure on realistic inputs, several sizes, several runs.

> [!mistakes]
> - **Forgetting the call stack:** a recursion n deep is O(n) space even with no lists.
> - **Counting total allocations instead of the peak:** memory that is freed and reused does not add up.
> - **Counting the input as extra space,** or forgetting to say whether the output is counted.
> - **Calling one append O(n) "so n appends are O(n²)":** the copies add up to O(n).
> - **Growing a buffer by a constant:** that is what makes appends O(n) each.
> - **Shrinking at half full:** a push-pop sequence at the boundary resizes every time.
> - **Ignoring bytes per value:** Python integers take about ten times the memory of C integers.
> - **Trusting Big-O for tiny n:** below a few dozen items, simple code often wins.

> [!say] "Time is O(n): one pass. For space, I keep a dict of counts, one entry per different value, so O(n) extra in the worst case; the input itself isn't counted. If memory were tight, I'd sort in place and count runs instead: O(n log n) time but O(1) extra. With n up to 10⁵ either is fine, so I'll take the dict for simplicity."

## Key terms

- **Space complexity:** how an algorithm's memory grows with n.
- **Extra (auxiliary) space:** memory besides the input, at its peak.
- **Output space:** the memory the answer itself takes.
- **In place:** changing the input instead of copying it.
- **Call stack / frame:** where each unfinished call keeps its variables.
- **Memoization / cache:** stored answers to avoid recomputing them.
- **Streaming:** processing data piece by piece without holding it all.
- **Capacity:** how many items a list's block can hold right now.
- **Amortised cost:** total cost of n operations, divided by n, for the worst sequence.
- **Aggregate, accounting, potential methods:** three ways to prove an amortised bound.
- **Thrashing:** resizing back and forth at a boundary, every operation.
- **Hybrid algorithm:** one that switches method by input size.

## Interview questions

### What is the difference between time and space complexity? {basic}

Time complexity is how the number of steps grows with n; space complexity is how the memory held at the peak grows with n, usually excluding the input. They are independent: comparing every pair is O(n²) time and O(1) space, while a set of seen values is O(n) time and O(n) space.

### Does the input count towards space complexity? {basic}

Usually not: "space complexity" in interviews means extra (auxiliary) space. The output is normally stated separately too. When it matters, say exactly what you count, for example "O(1) extra besides the O(n) output".

### What is the space complexity of a recursive function? {basic}

The deepest chain of waiting calls times the memory per frame, plus anything else it allocates. Linear recursion such as factorial is O(n); halving recursion such as binary search or fast power is O(log n). Deep recursion can also hit the language's stack limit.

### What does it mean for an algorithm to work in place? {basic}

It rearranges or updates the input itself using O(1) extra values, instead of building a copy: reversing with two indexes, or partitioning around a pivot. The trade-off is that the caller's data changes.

### Why is appending to a dynamic array O(1) amortised? {tricky}

When full, it allocates a larger block (by a constant factor) and copies everything: O(n) for that append. Because capacity grows geometrically, the copies over n appends sum to less than a constant times n, so the total is O(n) and each append is O(1) amortised. With growth by a constant number of slots, the copies sum to O(n²) instead.

### How is amortised analysis different from average-case analysis? {tricky}

Average-case analysis assumes a distribution of inputs and computes the expected cost: a statement about typical inputs. Amortised analysis makes no assumptions: it bounds the total cost of the worst possible sequence of operations, and divides by its length. Amortised O(1) is a guarantee; average O(1) is a likelihood.

### A dynamic array halves its capacity when it becomes half full. What goes wrong? {tricky}

At the boundary, a push grows it (copying n items) and the next pop shrinks it (copying n again), so alternating push and pop costs O(n) per operation. Shrinking only when a quarter full leaves a gap: after any resize the array is half full, and n/4 operations must happen before the next resize.

### Why can a stack's multipop be O(1) amortised when one call can pop everything? {tricky}

Each item is popped at most once after being pushed once. So over any n operations the total pops are at most the total pushes, at most n. The total work is O(n), O(1) per operation, however the pops are grouped.

### A nightly job was killed with exit code 137. What happened, and what would you check? {scenario}

137 is 128 + 9: the process received SIGKILL, typically from the out-of-memory killer, because it exceeded its memory limit (Kubernetes shows OOMKilled). I would check how its memory grows with the input: loading a whole file or result set into memory is the usual cause, and streaming it, processing in batches, or raising the limit with evidence are the fixes.

### You must process a stream of a billion events and report the number of distinct users. Memory is limited. What do you do? {scenario}

An exact count needs a set of all distinct users, which may not fit. If exact is required, partition the events by a hash of the user id into files small enough to dedupe one at a time, then add up the counts. If an estimate is fine, HyperLogLog gives a count within about 1 percent using a few kilobytes (Redis's version uses 12 KB).

### Two solutions: O(n) time with O(n) memory, and O(n log n) time with O(1) memory. n ≤ 10⁷, 64 MB. Which? {scenario}

Check the memory first: 10⁷ values in a set or dict is hundreds of megabytes in Python and at least 80 MB in most languages, over the limit. So the O(1)-memory solution is the one that can pass; log n is only about 23 here. With a generous memory limit I would choose the O(n) one.

### When would you deliberately choose an O(n²) algorithm? {scenario}

When n is guaranteed small, where its low constant factors make it the fastest (insertion sort on a few dozen items), or when its simplicity removes a real risk of bugs and the constraints allow it. Library sorts make the same choice internally for short runs.

> [!cheat]
> - Space complexity = extra memory at its peak; say if the output counts.
> - Recursion: space = deepest chain of calls. Linear recursion O(n), halving O(log n).
> - In place: O(1) extra, but the input changes.
> - Memory for time: sets, prefix sums, caches. Memory for nothing: streaming saves it.
> - Amortised = total over the worst sequence ÷ n. A guarantee, not an average.
> - Doubling (or any factor): O(1) amortised append. Adding a constant: O(n).
> - Each item pushed once, popped at most once: O(n) total.
> - Grow when full, shrink at a quarter full.
> - 256 MB ≈ 67 M C ints ≈ 33 M JS numbers ≈ 6 to 7 M Python ints in a list.
> - Big-O first; measure when equal; small n favours simple code.

**Further reading:** Cormen, Leiserson, Rivest and Stein, *Introduction to Algorithms* (4th edition, 2022), chapter 16, "Amortized analysis" · MIT OpenCourseWare 6.046J (2015), lecture on amortization · Antti Laaksonen, *Competitive Programmer's Handbook*, chapter 2 · CPython source, Objects/listobject.c (list growth) · Redis source, src/dict.c (incremental rehashing) · Kubernetes documentation, "Resource Management for Pods and Containers".
