# Introduction to Sorting

<!-- hero: sorting -->
**Track 03: Problem Solving Foundations 2 · Lecture 17 of 182 · Day 18** · Prerequisites: [Time Complexity 1](../../02-problem-solving-foundations-1/04-time-complexity-1/README.md) (lecture 7): counting steps, and why n² is slow; [Arrays and Dynamic Arrays](../../02-problem-solving-foundations-1/06-arrays-and-dynamic-arrays/README.md) (lecture 9): swapping and shifting values; [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md) (lecture 15): joining numbers

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/01-introduction-to-sorting.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Sort first, then look at neighbours.** After a sort, equal values sit side by side, the closest values are adjacent and the median is in the middle, so many problems become one pass.
> 2. **The three simple sorts cost about n² / 2.** Selection, bubble and insertion sort make up to n(n − 1) / 2 comparisons: 28 for 8 values, 499,500 for 1,000. Insertion sort needs only n − 1 when the list is nearly sorted.
> 3. **No comparison sort beats n log n in the worst case.** n values can come in n! orders and a comparison answers yes or no, so some order of 1,000 values needs at least 8,530 comparisons, against 1,000,000 for n².
> 4. **Use the built-in sort, and a key or comparator for your own rule.** It is O(n log n) and stable. Watch two traps: JavaScript sorts as text by default (`[10, 9, 1]` becomes `[1, 10, 9]`), and Python's `list.sort()` returns `None`.
> 5. **With a few distinct values you do not need a sort.** Three pointers sort a list of 0s, 1s and 2s in one pass, and `a + b` against `b + a` builds the largest number from a list.

## Roadmap

Sorting is the most reused tool in programming, and it is rarely the answer by itself: it is the first step that makes the answer easy to see. This lecture starts from what "sorted" means, then builds the three simple sorts (selection, bubble and insertion) and counts what they cost. That count leads to inversions, the reason these sorts are slow, and to the surprising fact that no sort which works by comparing can beat n log n in the worst case. Then it turns practical: the built-in sort in Python and JavaScript and its traps, keys, stability and comparators, and four problems where sorting is only the first line of the solution. It closes with the one case where you can beat n log n, a list with only three different values.

The fast sorts you will write yourself, merge sort and quick sort, come later ([Sorting 1](../../04-advanced-dsa-1/12-sorting-1/README.md), [Sorting 2](../../04-advanced-dsa-1/13-sorting-2/README.md) and [Sorting 3](../../04-advanced-dsa-1/14-sorting-3/README.md), lectures 42 to 44). Here you learn what any sort costs, and how to use one well.

After this lecture you will be able to:

- say what "sorted" means, with equal values, and check it in one pass
- write selection, bubble and insertion sort, and count their comparisons and moves
- explain what an inversion is, and why a swap of two neighbours removes exactly one
- explain why no comparison sort can use fewer than log₂(n!) comparisons in the worst case
- use the built-in sort in Python and JavaScript, and avoid the traps of each
- sort by a key, by several keys and by a rule of your own, and say what stability is and when it matters
- use a sort as the first step: repeats, noble integer, an arithmetic progression and a minimum removal cost
- sort a list of 0s, 1s and 2s in one pass with three pointers

> [!key] A sort costs about n log n and pays for itself whenever order makes the answer visible: equal values meet, neighbours are the closest, and the biggest come first. The skill is in choosing what to sort by. A key or a comparator is the question you ask about every pair of items.

## A story: the double charge

Imagine a small shop that prints a numbered receipt for every card payment. On a busy day there are 5,000 receipts, and Meera, who keeps the books, has been told that the card machine sometimes sends a payment twice. She needs to know whether any receipt number appears twice on today's list.

Her first plan is to take each receipt and compare it with every receipt after it. That is 5,000 × 4,999 / 2 = **12,497,500** comparisons. Her second plan starts by putting the receipts in order of number. Now a doubled receipt cannot hide: its twin sits right next to it, so one walk along the list, checking each receipt against the one before, finds every repeat in **4,999** comparisons. Putting 5,000 receipts in order takes a good sort about 61,000 steps. That is roughly 66,000 steps in all instead of 12.5 million, about 190 times fewer.

The order was not what Meera wanted. It was what made her question easy. That idea runs through the whole lecture, and the example in "Sorting as a first step" below counts it.

## What "sorted" means

A list is **sorted** (in ascending order) when no value is smaller than the one before it: `a[0] <= a[1] <= a[2] <= ...`. Equal values are allowed, so `[1, 2, 2, 5]` is sorted. If you want every value strictly larger than the one before, the word is **strictly increasing**, and `[1, 2, 2, 5]` is not. A list with 0 or 1 values is sorted, because there is no pair that could be out of order. Descending is the same with `>=`.

Checking takes one pass and n − 1 comparisons.

````carousel

```python
# Sorted means: every value is at least as large as the one before it.
# "Strictly" also forbids two equal values side by side.
def is_sorted(a, strict=False):
    for i in range(1, len(a)):
        if a[i] < a[i - 1] or (strict and a[i] == a[i - 1]):
            return False
    return True


for a in ([1, 2, 2, 5], [3, 1, 2], [], [7]):
    word = "yes" if is_sorted(a) else "no"
    strict = "yes" if is_sorted(a, True) else "no"
    print(a, "sorted:", word, "| strictly:", strict)
```

```text
[1, 2, 2, 5] sorted: yes | strictly: no
[3, 1, 2] sorted: no | strictly: no
[] sorted: yes | strictly: yes
[7] sorted: yes | strictly: yes
```

<!-- slide -->

```javascript
// Sorted means: every value is at least as large as the one before it.
// "Strictly" also forbids two equal values side by side.
const show = (r) => "[" + r.join(", ") + "]";

function isSorted(a, strict = false) {
  for (let i = 1; i < a.length; i++) {
    if (a[i] < a[i - 1] || (strict && a[i] === a[i - 1])) return false;
  }
  return true;
}

for (const a of [[1, 2, 2, 5], [3, 1, 2], [], [7]]) {
  const word = isSorted(a) ? "yes" : "no";
  const strict = isSorted(a, true) ? "yes" : "no";
  console.log(show(a), "sorted:", word, "| strictly:", strict);
}
```

```text
[1, 2, 2, 5] sorted: yes | strictly: no
[3, 1, 2] sorted: no | strictly: no
[] sorted: yes | strictly: yes
[7] sorted: yes | strictly: yes
```

````

Two questions come before any sort: sorted **by what**, and **in which direction**. Numbers go by value; text goes by dictionary order, which in code is the order of the character codes, so `"Z"` comes before `"a"` and `"b10"` before `"b2"`; records go by one of their fields, or several. Everything in this lecture is one idea repeated: pick the thing to compare, then let the sort do the rest.

Why does order help? A sorted list answers some questions almost for free:

| Question | In sorted order |
|---|---|
| Does any value repeat? | Equal values are neighbours: compare each with the one before |
| Which two values are closest? | The closest pair is a pair of neighbours |
| What is the smallest, the largest, the k-th smallest? | `a[0]`, `a[n - 1]`, `a[k - 1]` |
| What is the median? | The middle element |
| Are two lists the same, ignoring order? | Sort both and compare them position by position |
| Which items are equal (group them)? | Each group is one block of neighbours |
| Is value x in the list? | Binary search, in log n steps ([Binary Search 1](../../05-advanced-dsa-2/01-binary-search-1/README.md), lecture 45) |

The price is the sort itself, about n log n steps. When you ask many questions, or when the question needs the order to be answerable at all, it is worth it.

## Three simple sorts

All three simple sorts work on a list in place, one position at a time, and all three are short enough to write from memory.

**Selection sort.** Find the smallest value in the part you have not placed yet and swap it to the front of that part. Then do the same for the rest. It always makes n(n − 1) / 2 comparisons, whatever the input looks like, because finding the smallest means looking at everything left. But it makes at most n − 1 swaps, the fewest of the three, which matters only when moving a value is much more expensive than comparing two.

**Bubble sort.** Walk along the list and swap any two neighbours that are out of order. After one walk the largest value has reached the end, like a bubble rising; after the second walk the second largest is in place, so each walk can stop one place earlier. If a whole walk makes no swap, the list is sorted and you stop.

**Insertion sort.** Keep the left part sorted. Take the next value, slide it left past every larger value (each of those shifts one place right), and drop it into the gap. This is how most people sort playing cards in their hand.

The program below sorts three lists of 8 values with all three, and counts comparisons and moves (swaps, or shifts for insertion sort). It also checks every answer against the built-in sort.

<!-- play: sort-lab -->
````carousel

```python
# Three simple sorts. Each returns the sorted copy, the number of
# comparisons and the number of moves (swaps, or shifts for insertion).
def selection_sort(a):
    a, cmp, moves = a[:], 0, 0
    for i in range(len(a) - 1):
        low = i                           # index of the smallest so far
        for j in range(i + 1, len(a)):
            cmp += 1
            if a[j] < a[low]:
                low = j
        if low != i:
            a[i], a[low] = a[low], a[i]
            moves += 1
    return a, cmp, moves


def bubble_sort(a):
    a, cmp, moves = a[:], 0, 0
    for end in range(len(a) - 1, 0, -1):
        swapped = False
        for j in range(end):
            cmp += 1
            if a[j] > a[j + 1]:
                a[j], a[j + 1] = a[j + 1], a[j]
                moves += 1
                swapped = True
        if not swapped:                   # a pass with no swap: done
            break
    return a, cmp, moves


def insertion_sort(a):
    a, cmp, moves = a[:], 0, 0
    for i in range(1, len(a)):
        x, j = a[i], i - 1
        while j >= 0:
            cmp += 1
            if a[j] <= x:
                break
            a[j + 1] = a[j]               # shift a bigger value right
            moves += 1
            j -= 1
        a[j + 1] = x
    return a, cmp, moves


inputs = {
    "shuffled": [5, 2, 8, 1, 9, 3, 7, 4],
    "sorted": [1, 2, 3, 4, 5, 6, 7, 8],
    "reversed": [8, 7, 6, 5, 4, 3, 2, 1],
}
sorts = [("selection", selection_sort), ("bubble", bubble_sort),
         ("insertion", insertion_sort)]
for name, data in inputs.items():
    print(name, data)
    for label, sort in sorts:
        result, cmp, moves = sort(data)
        ok = "ok" if result == sorted(data) else "WRONG"
        print(f"  {label:10}{cmp:3} comparisons{moves:3} moves  {ok}")
```

```text
shuffled [5, 2, 8, 1, 9, 3, 7, 4]
  selection  28 comparisons  5 moves  ok
  bubble     25 comparisons 13 moves  ok
  insertion  18 comparisons 13 moves  ok
sorted [1, 2, 3, 4, 5, 6, 7, 8]
  selection  28 comparisons  0 moves  ok
  bubble      7 comparisons  0 moves  ok
  insertion   7 comparisons  0 moves  ok
reversed [8, 7, 6, 5, 4, 3, 2, 1]
  selection  28 comparisons  4 moves  ok
  bubble     28 comparisons 28 moves  ok
  insertion  28 comparisons 28 moves  ok
```

<!-- slide -->

```javascript
// Three simple sorts. Each returns the sorted copy, the number of
// comparisons and the number of moves (swaps, or shifts for insertion).
const show = (r) => "[" + r.join(", ") + "]";

function selectionSort(input) {
  const a = input.slice();
  let cmp = 0, moves = 0;
  for (let i = 0; i < a.length - 1; i++) {
    let low = i;                          // index of the smallest so far
    for (let j = i + 1; j < a.length; j++) {
      cmp++;
      if (a[j] < a[low]) low = j;
    }
    if (low !== i) {
      [a[i], a[low]] = [a[low], a[i]];
      moves++;
    }
  }
  return [a, cmp, moves];
}

function bubbleSort(input) {
  const a = input.slice();
  let cmp = 0, moves = 0;
  for (let end = a.length - 1; end > 0; end--) {
    let swapped = false;
    for (let j = 0; j < end; j++) {
      cmp++;
      if (a[j] > a[j + 1]) {
        [a[j], a[j + 1]] = [a[j + 1], a[j]];
        moves++;
        swapped = true;
      }
    }
    if (!swapped) break;                  // a pass with no swap: done
  }
  return [a, cmp, moves];
}

function insertionSort(input) {
  const a = input.slice();
  let cmp = 0, moves = 0;
  for (let i = 1; i < a.length; i++) {
    const x = a[i];
    let j = i - 1;
    while (j >= 0) {
      cmp++;
      if (a[j] <= x) break;
      a[j + 1] = a[j];                    // shift a bigger value right
      moves++;
      j--;
    }
    a[j + 1] = x;
  }
  return [a, cmp, moves];
}

const inputs = {
  shuffled: [5, 2, 8, 1, 9, 3, 7, 4],
  sorted: [1, 2, 3, 4, 5, 6, 7, 8],
  reversed: [8, 7, 6, 5, 4, 3, 2, 1],
};
const sorts = [["selection", selectionSort], ["bubble", bubbleSort],
  ["insertion", insertionSort]];
for (const [name, data] of Object.entries(inputs)) {
  console.log(name, show(data));
  const expected = show(data.slice().sort((x, y) => x - y));
  for (const [label, sort] of sorts) {
    const [result, cmp, moves] = sort(data);
    const ok = show(result) === expected ? "ok" : "WRONG";
    console.log("  " + label.padEnd(10) + String(cmp).padStart(3)
      + " comparisons" + String(moves).padStart(3) + " moves  " + ok);
  }
}
```

```text
shuffled [5, 2, 8, 1, 9, 3, 7, 4]
  selection  28 comparisons  5 moves  ok
  bubble     25 comparisons 13 moves  ok
  insertion  18 comparisons 13 moves  ok
sorted [1, 2, 3, 4, 5, 6, 7, 8]
  selection  28 comparisons  0 moves  ok
  bubble      7 comparisons  0 moves  ok
  insertion   7 comparisons  0 moves  ok
reversed [8, 7, 6, 5, 4, 3, 2, 1]
  selection  28 comparisons  4 moves  ok
  bubble     28 comparisons 28 moves  ok
  insertion  28 comparisons 28 moves  ok
```

````

| 8 values | Selection | Bubble | Insertion |
|---|---|---|---|
| shuffled | 28 comparisons, 5 swaps | 25 comparisons, 13 swaps | 18 comparisons, 13 shifts |
| already sorted | 28 comparisons, 0 swaps | **7** comparisons, 0 swaps | **7** comparisons, 0 shifts |
| reversed | 28 comparisons, 4 swaps | 28 comparisons, 28 swaps | 28 comparisons, 28 shifts |

Read the table by columns. Selection sort does 28 comparisons every time, even on a sorted list. Bubble and insertion sort need only 7 = n − 1 comparisons on a sorted list, which is the best a sort can do, since it must at least look at every neighbour pair. On a reversed list all three reach their worst case, n(n − 1) / 2 = 28.

So all three are **O(n²)** in the worst case, and the best cases differ. The shuffled row shows something else: bubble and insertion sort made exactly the same number of moves, 13. That is no accident.

## Counting the work: inversions

An **inversion** is a pair of positions `i < j` whose values are in the wrong order: `a[i] > a[j]`. A sorted list has no inversions. A list of n values has at most n(n − 1) / 2, reached when it is reversed, because then every pair is out of order.

Now think about what one step of bubble sort or insertion sort does: it swaps (or shifts past) two **neighbours** that are out of order. That changes the order of exactly one pair, and the pair becomes correct. No other pair changes its relative order. So every such step removes exactly **one** inversion, and the number of moves is exactly the number of inversions.

````carousel

```python
# An inversion is a pair that is out of order: i < j but a[i] > a[j].
# Bubble sort swaps only neighbours, and each swap fixes exactly one.
def inversions(a):
    return sum(1 for i in range(len(a)) for j in range(i + 1, len(a))
               if a[i] > a[j])


def bubble_swaps(a):
    a, swaps = a[:], 0
    for end in range(len(a) - 1, 0, -1):
        for j in range(end):
            if a[j] > a[j + 1]:
                a[j], a[j + 1] = a[j + 1], a[j]
                swaps += 1
    return swaps


for a in ([5, 2, 8, 1, 9, 3, 7, 4], [1, 2, 3, 4], [4, 3, 2, 1],
          [2, 1, 2, 1]):
    print(a, "inversions", inversions(a), "swaps", bubble_swaps(a))
n = 1000
print("reversed, n = 1000:", n * (n - 1) // 2, "inversions")
```

```text
[5, 2, 8, 1, 9, 3, 7, 4] inversions 13 swaps 13
[1, 2, 3, 4] inversions 0 swaps 0
[4, 3, 2, 1] inversions 6 swaps 6
[2, 1, 2, 1] inversions 3 swaps 3
reversed, n = 1000: 499500 inversions
```

<!-- slide -->

```javascript
// An inversion is a pair that is out of order: i < j but a[i] > a[j].
// Bubble sort swaps only neighbours, and each swap fixes exactly one.
const show = (r) => "[" + r.join(", ") + "]";

function inversions(a) {
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) count++;
  }
  return count;
}

function bubbleSwaps(input) {
  const a = input.slice();
  let swaps = 0;
  for (let end = a.length - 1; end > 0; end--) {
    for (let j = 0; j < end; j++) {
      if (a[j] > a[j + 1]) {
        [a[j], a[j + 1]] = [a[j + 1], a[j]];
        swaps++;
      }
    }
  }
  return swaps;
}

for (const a of [[5, 2, 8, 1, 9, 3, 7, 4], [1, 2, 3, 4], [4, 3, 2, 1],
  [2, 1, 2, 1]]) {
  console.log(show(a), "inversions", inversions(a),
    "swaps", bubbleSwaps(a));
}
const n = 1000;
console.log("reversed, n = 1000:", (n * (n - 1)) / 2, "inversions");
```

```text
[5, 2, 8, 1, 9, 3, 7, 4] inversions 13 swaps 13
[1, 2, 3, 4] inversions 0 swaps 0
[4, 3, 2, 1] inversions 6 swaps 6
[2, 1, 2, 1] inversions 3 swaps 3
reversed, n = 1000: 499500 inversions
```

````

This explains the table above. The shuffled list had 13 inversions, so bubble sort made 13 swaps and insertion sort 13 shifts. A reversed list has n(n − 1) / 2 = 28 inversions, so both do 28. And a list that is *nearly* sorted, with a few inversions, takes only a few moves: insertion sort costs about n + (the number of inversions), which is why it is still used on short or nearly sorted data.

It also explains why n² is a wall for this whole family. A random order has about n(n − 1) / 4 inversions (each pair is out of order half the time), and moving neighbours one at a time can only remove one per step. To do better, a sort must move a value far in one step. Merge sort and quick sort do exactly that.

> [!model] Think of the list as a queue of people who are sorted by height only by asking two neighbours to swap places. Every swap helps one pair, so the number of swaps is the number of pairs standing in the wrong order. A reversed queue of 1,000 people has 499,500 such pairs.

## How fast can a comparison sort be?

A **comparison sort** learns about the data only by comparing two values at a time, "is `a` before `b`?". Selection, bubble, insertion, merge and quick sort are all comparison sorts. There is a limit to how well any of them can do, and the argument for it fits in a paragraph.

Take n different values. They can be in n! different orders, and the sort has to find out which one it is. Each comparison has two answers, yes or no, so after k comparisons the sort can have told at most 2ᵏ cases apart. It needs 2ᵏ ≥ n!, which means **k ≥ log₂(n!)**. That is a limit on the worst input: a sort can be lucky on some orders (insertion sort needs only n − 1 comparisons on a list that is already sorted), but it has to be right for every order, so some order costs at least log₂(n!). Here is the whole decision for 3 values: six possible orders, three questions deep.

```mermaid
flowchart TD
  Q1["a before b?"] -->|yes| Q2["b before c?"]
  Q1 -->|no| Q3["a before c?"]
  Q2 -->|yes| R1["a b c"]
  Q2 -->|no| Q4["a before c?"]
  Q4 -->|yes| R2["a c b"]
  Q4 -->|no| R3["c a b"]
  Q3 -->|yes| R4["b a c"]
  Q3 -->|no| Q5["b before c?"]
  Q5 -->|yes| R5["b c a"]
  Q5 -->|no| R6["c b a"]
```

Six leaves need a tree at least log₂ 6 = 2.58, so 3 levels deep: some input forces 3 comparisons. For larger n, the program below adds up log₂ 2 + log₂ 3 + ... + log₂ n, which is log₂(n!), and compares it with n log₂ n and with n².

````carousel

```python
import math

# Any comparison sort must tell n! possible orders apart. Each comparison
# is a yes or a no, so it needs at least log2(n!) of them.
print("      n  log2(n!)  n*log2(n)        n*n")
for n in (3, 5, 10, 100, 1000):
    need = math.ceil(sum(math.log2(k) for k in range(2, n + 1)))
    print(f"{n:7}{need:10}{round(n * math.log2(n)):11}{n * n:11}")
```

```text
      n  log2(n!)  n*log2(n)        n*n
      3         3          5          9
      5         7         12         25
     10        22         33        100
    100       525        664      10000
   1000      8530       9966    1000000
```

<!-- slide -->

```javascript
// Any comparison sort must tell n! possible orders apart. Each comparison
// is a yes or a no, so it needs at least log2(n!) of them.
const pad = (x, w) => String(x).padStart(w);
console.log("      n  log2(n!)  n*log2(n)        n*n");
for (const n of [3, 5, 10, 100, 1000]) {
  let bits = 0;
  for (let k = 2; k <= n; k++) bits += Math.log2(k);
  const need = Math.ceil(bits);
  const nlogn = Math.round(n * Math.log2(n));
  console.log(pad(n, 7) + pad(need, 10) + pad(nlogn, 11) + pad(n * n, 11));
}
```

```text
      n  log2(n!)  n*log2(n)        n*n
      3         3          5          9
      5         7         12         25
     10        22         33        100
    100       525        664      10000
   1000      8530       9966    1000000
```

````

The numbers hug n log₂ n (it is the main term: log₂(n!) is about n log₂ n − 1.44 n) and leave n² far behind: for 1,000 values, at least 8,530 comparisons are unavoidable, and merge sort never needs more than about 9,000. So **O(n log n)** is the best a comparison sort can do, and merge sort, heap sort and quick sort (on average) reach it.

What does the difference mean on a real constraint? From [lecture 4](../../02-problem-solving-foundations-1/01-introduction-to-problem-solving/README.md), a program does very roughly 10⁸ simple steps a second. For n = 10⁵:

- an n² sort is 10¹⁰ steps, over a minute and a half: too slow
- an n log₂ n sort is about 1.7 million steps, a few hundredths of a second

That is why "n ≤ 10⁵" in a statement so often means "sort, then one pass".

The bound has a loophole, because it only applies to sorts that compare. When the values are small integers, you can sort without ever comparing two of them: counting sort and radix sort ([Sorting 3](../../04-advanced-dsa-1/14-sorting-3/README.md)), and the three-colour sort at the end of this lecture.

## The built-in sort

In real programs you call the sort that comes with the language. It is fast (O(n log n)), well tested, and usually **stable** (more on that below). Python's `sorted` and `list.sort` use Timsort, a merge sort that takes advantage of stretches that are already ordered and uses insertion sort on short pieces. Tim Peters wrote it for Python in 2002, and V8, the JavaScript engine of Chrome and Node.js, moved to it in 2018. The JavaScript standard itself asks only that the sort is stable.

| Language | Built-in | Stable? |
|---|---|---|
| Python | `sorted(x)` (a new list), `x.sort()` (in place) | Yes, guaranteed |
| JavaScript | `x.sort()` (in place) | Yes, required since ES2019 |
| Java | `Arrays.sort(Object[])`, `Collections.sort` | Yes. For `int[]` a different sort, where stability does not matter |
| C++ | `std::sort`; `std::stable_sort` | `std::sort` is not stable, `std::stable_sort` is |
| Go | `sort.Slice`; `sort.SliceStable` | `sort.Slice` is not guaranteed to be |

Each language has one trap you should know before an interview.

- **Python:** `list.sort()` sorts the list in place and **returns `None`**, so `nums = nums.sort()` throws your list away. Use `sorted(nums)` when you want a new list.
- **JavaScript:** with no argument, `sort()` converts every value to a string and compares the text. The numbers 10, 9, 100, 25 and 1 come out as `1, 10, 100, 25, 9`. To sort numbers, always pass a comparator: `(a, b) => a - b`.

````carousel

```python
# Python: sorted() builds a new list; list.sort() changes the list itself.
nums = [10, 9, 100, 25, 1]
print(sorted(nums))                  # a new sorted list
print(nums)                          # the original is untouched
result = nums.sort()                 # sorts nums in place ...
print(result, nums)                  # ... and returns None, not the list
print(sorted(nums, reverse=True))

words = ["pear", "fig", "banana", "kiwi"]
print(" ".join(sorted(words)))                       # alphabetical
print(" ".join(sorted(words, key=len)))              # by length only
# length first, then A-Z
print(" ".join(sorted(words, key=lambda w: (len(w), w))))
```

```text
[1, 9, 10, 25, 100]
[10, 9, 100, 25, 1]
None [1, 9, 10, 25, 100]
[100, 25, 10, 9, 1]
banana fig kiwi pear
fig pear kiwi banana
fig kiwi pear banana
```

<!-- slide -->

```javascript
// JavaScript: sort() changes the array, and by default it compares TEXT.
const show = (r) => "[" + r.join(", ") + "]";
const nums = [10, 9, 100, 25, 1];
console.log(show(nums.slice().sort()));                  // as text: wrong
console.log(show(nums.slice().sort((a, b) => a - b)));   // as numbers
const same = nums.sort((a, b) => b - a);                 // in place ...
console.log(same === nums, show(nums));                  // ... same array

const words = ["pear", "fig", "banana", "kiwi"];
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
console.log(words.slice().sort().join(" "));             // alphabetical
console.log(words.slice().sort((a, b) => a.length - b.length).join(" "));
console.log(words.slice()
  .sort((a, b) => a.length - b.length || byText(a, b)).join(" "));
```

```text
[1, 10, 100, 25, 9]
[1, 9, 10, 25, 100]
true [100, 25, 10, 9, 1]
banana fig kiwi pear
fig pear kiwi banana
fig kiwi pear banana
```

````

Notice the Python output `None [1, 9, 10, 25, 100]`: the in-place sort worked, and the value it returned was `None`. And notice that `sorted(words, key=len)` printed `fig pear kiwi banana`: `pear` and `kiwi` are both 4 letters long, and `pear` came first in the input, so it comes first in the output. That is what stable means, and it gets its own section next.

## Keys, stability and comparators

Sorting numbers and sorting records are the same problem once you say what to compare. Python's `key=` takes a function that turns each item into the value to sort by, and the sort compares those keys. JavaScript has no `key`, so you write a **comparator** instead, a function of two items that returns a negative number if the first should go first, a positive number if the second should, and 0 if they are equal.

**Stability.** A sort is **stable** if items with equal keys keep the order they had in the input. It matters whenever the data already has an order you care about. Suppose a list of students is in order of registration, and you sort it by score: with a stable sort, students with the same score stay in the order of registration. With an unstable sort, they could come out in any order, and re-running it might change them.

Selection sort, as written above, is **not** stable: its swap jumps a value over equal values (`[2a, 2b, 1]` becomes `[1, 2b, 2a]`). Bubble sort and insertion sort are stable, as long as they swap or shift only for a strictly out-of-order pair (`>`, not `>=`), which the code above does. Python's and JavaScript's sorts are stable.

**Several keys.** To sort by score, highest first, and by name for equal scores, you have three options, and the program below shows all of them:

1. a key that is a tuple, `(-score, name)`: tuples compare their first items, then their second, and so on, and negating the score turns descending into ascending (this only works for numbers)
2. in JavaScript, a comparator that tries the second rule only when the first says "equal": `b.score - a.score || compareNames(a, b)`
3. two stable sorts, the **least important key first**: by name, then by score. The second sort puts the scores in order and, being stable, leaves equal scores in the name order the first sort made

````carousel

```python
# Equal keys: a STABLE sort keeps them in their original order.
students = [("Dev", 91), ("Cara", 82), ("Ben", 91), ("Esha", 75),
            ("Asha", 82)]
names = lambda rows: " ".join(name for name, _ in rows)

by_score = sorted(students, key=lambda s: s[1], reverse=True)
print("score only:       ", names(by_score))       # ties: input order

# Both keys at once: higher score first, then A-Z. A tuple compares its
# first item, then the second, and so on.
print("score, then name: ",
      names(sorted(students, key=lambda s: (-s[1], s[0]))))

# Or sort twice, least important key first. Stability makes this work.
by_name = sorted(students, key=lambda s: s[0])
print("two passes:       ", names(sorted(by_name, key=lambda s: s[1],
                                         reverse=True)))
```

```text
score only:        Dev Ben Cara Asha Esha
score, then name:  Ben Dev Asha Cara Esha
two passes:        Ben Dev Asha Cara Esha
```

<!-- slide -->

```javascript
// Equal keys: a STABLE sort keeps them in their original order.
// (Array.prototype.sort has been required to be stable since ES2019.)
const students = [["Dev", 91], ["Cara", 82], ["Ben", 91], ["Esha", 75],
  ["Asha", 82]];
const names = (rows) => rows.map((s) => s[0]).join(" ");
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const byScore = students.slice().sort((a, b) => b[1] - a[1]);
console.log("score only:       ", names(byScore));      // ties: input order

// Both keys at once: higher score first, then A-Z. || tries the second
// rule only when the first one says "equal" (0).
console.log("score, then name: ", names(students.slice()
  .sort((a, b) => b[1] - a[1] || byText(a[0], b[0]))));

// Or sort twice, least important key first. Stability makes this work.
const byName = students.slice().sort((a, b) => byText(a[0], b[0]));
const twoPasses = byName.sort((a, b) => b[1] - a[1]);
console.log("two passes:       ", names(twoPasses));
```

```text
score only:        Dev Ben Cara Asha Esha
score, then name:  Ben Dev Asha Cara Esha
two passes:        Ben Dev Asha Cara Esha
```

````

**Descending order** is a key you negate, `reverse=True` in Python, or two operands swapped in a comparator. Python's `reverse=True` keeps equal items in their input order; calling `.reverse()` on a sorted list does not, it flips them as well.

> [!pitfall] A comparator must be a consistent rule: if `a` goes before `b`, then `b` must not go before `a`; if `a` goes before `b` and `b` before `c`, then `a` goes before `c`; and items it calls equal must be equal to everything in the same way. A rule that breaks these, like rock-paper-scissors or `a <= b` used to mean "equal", gives an unpredictable order, and some languages (Java, for one) may stop with an error. In JavaScript, return a number: a comparator that returns `a > b` (true or false) is wrong.

## A comparator of your own: the largest number

Here is a problem where neither value order nor text order is right. Given a list of non-negative numbers, write them one after another so that the number you get is as large as possible. For `[3, 30, 34, 5, 9]`, what is the best order?

Sorting by value, largest first, gives `34 30 9 5 3`, which is nowhere near. Sorting the *text* from largest to smallest gives `9 5 34 30 3`, close, but `330` beats `303`, so 3 should come before 30. What matters is how two numbers **combine**. Put `a` before `b` when the text `a + b` is larger than the text `b + a`, and sort by that rule.

<!-- play: comparator-lab -->
````carousel

```python
from functools import cmp_to_key


# Write the numbers one after another to make the largest number.
# a goes before b when the text a+b beats the text b+a.
def largest_number(nums):
    def before(a, b):
        if a + b > b + a:
            return -1                      # a first
        if a + b < b + a:
            return 1                       # b first
        return 0

    texts = sorted(map(str, nums), key=cmp_to_key(before))
    return "".join(texts).lstrip("0") or "0"    # [0, 0] is "0", not "00"


nums = [3, 30, 34, 5, 9]
as_numbers = sorted(nums, reverse=True)
as_text = sorted(map(str, nums), reverse=True)
print("as numbers, descending:", "".join(map(str, as_numbers)))
print("as text, descending:   ", "".join(as_text))
print("with the comparator:   ", largest_number(nums))
print(largest_number([0, 0]), largest_number([10, 2]),
      largest_number([824, 8247]))
```

```text
as numbers, descending: 3430953
as text, descending:    9534303
with the comparator:    9534330
0 210 8248247
```

<!-- slide -->

```javascript
// Write the numbers one after another to make the largest number.
// a goes before b when the text a+b beats the text b+a.
function largestNumber(nums) {
  const before = (a, b) => (a + b > b + a ? -1 : a + b < b + a ? 1 : 0);
  const texts = nums.map(String).sort(before);
  return texts.join("").replace(/^0+/, "") || "0";   // [0, 0] is "0"
}

const nums = [3, 30, 34, 5, 9];
console.log("as numbers, descending:",
  nums.slice().sort((a, b) => b - a).join(""));
console.log("as text, descending:   ",
  nums.map(String).sort().reverse().join(""));
console.log("with the comparator:   ", largestNumber(nums));
console.log(largestNumber([0, 0]), largestNumber([10, 2]),
  largestNumber([824, 8247]));
```

```text
as numbers, descending: 3430953
as text, descending:    9534303
with the comparator:    9534330
0 210 8248247
```

````

The comparator gives `9534330`. For `[10, 2]` it gives `210`, and for `[824, 8247]` it gives `8248247`, because `824` followed by `8247` beats `8247` followed by `824`. A list of only zeros must print `0`, not `00`, so the leading zeros are stripped.

Is this rule allowed? It must be consistent, and it is, for a reason you can see. If `a` has `p` digits and `b` has `q` digits, then `a + b > b + a` means `a · 10^q + b > b · 10^p + a`, which rearranges to `a / (10^p − 1) > b / (10^q − 1)`. And `a / (10^p − 1)` is the repeating decimal `0.aaaa...`: for 3 it is `0.3333...`, for 30 it is `0.3030...`. So the rule is just "larger repeating decimal first". Every number gets one ordinary value to compare, so the order cannot have a cycle. ([Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md) used the same comparison to find the *smallest* join.)

## Sorting as a first step

Back to Meera. Most of the problems in this section have the same shape: sort, then look at neighbours or at positions. The sort is one line, and the thinking goes into what the sorted list lets you see.

### Repeats

The program below tests the receipts both ways, and counts the comparisons for her 5,000.

````carousel

```python
import math


# Does any receipt number appear twice? Compare every pair, or sort and
# compare neighbours. Both return (found, how many comparisons it made).
def repeat_slow(a):
    checks = 0
    for i in range(len(a)):
        for j in range(i + 1, len(a)):
            checks += 1
            if a[i] == a[j]:
                return True, checks
    return False, checks


def repeat_sorted(a):
    b = sorted(a)
    for i in range(1, len(b)):
        if b[i] == b[i - 1]:
            return True, i                 # i neighbour checks
    return False, len(b) - 1


receipts = [4107, 2291, 8820, 2291, 6154]
for find in (repeat_slow, repeat_sorted):
    found, checks = find(receipts)
    verdict = "repeat" if found else "no repeat"
    print(find.__name__, verdict, checks, "checks")

n = 5000                                   # a day's receipts, none repeated
print("every pair:", n * (n - 1) // 2, "checks")
print("sort, then neighbours:", n - 1, "checks, plus about",
      round(n * math.log2(n)), "steps to sort")
```

```text
repeat_slow repeat 6 checks
repeat_sorted repeat 1 checks
every pair: 12497500 checks
sort, then neighbours: 4999 checks, plus about 61439 steps to sort
```

<!-- slide -->

```javascript
// Does any receipt number appear twice? Compare every pair, or sort and
// compare neighbours. Both return [found, how many comparisons it made].
function repeatSlow(a) {
  let checks = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      checks++;
      if (a[i] === a[j]) return [true, checks];
    }
  }
  return [false, checks];
}

function repeatSorted(a) {
  const b = a.slice().sort((x, y) => x - y);
  for (let i = 1; i < b.length; i++) {
    if (b[i] === b[i - 1]) return [true, i];     // i neighbour checks
  }
  return [false, b.length - 1];
}

const receipts = [4107, 2291, 8820, 2291, 6154];
for (const [name, find] of [["repeat_slow", repeatSlow],
  ["repeat_sorted", repeatSorted]]) {
  const [found, checks] = find(receipts);
  console.log(name, found ? "repeat" : "no repeat", checks, "checks");
}

const n = 5000;                        // a day's receipts, none repeated
console.log("every pair:", (n * (n - 1)) / 2, "checks");
console.log("sort, then neighbours:", n - 1, "checks, plus about",
  Math.round(n * Math.log2(n)), "steps to sort");
```

```text
repeat_slow repeat 6 checks
repeat_sorted repeat 1 checks
every pair: 12497500 checks
sort, then neighbours: 4999 checks, plus about 61439 steps to sort
```

````

Counting comparisons ignores constants, but the gap is not subtle: 12,497,500 against about 66,000 steps in all. The sort bought a pass that costs n − 1.

### Noble integer

A value `p` is **noble** if exactly `p` other values in the list are strictly greater than it. [Noble Integer](/practice/code/noble-integer/) asks whether the list has one. After sorting, the number of values larger than `a[i]` is `n − 1 − i`, *if* `a[i]` is the last copy of its value. With duplicates, the first copy of a value sees its own copies as "after it", and counts them as larger when they are not. So test the last copy only.

````carousel

```python
# Is some value p larger than exactly p other values? Sort first. In the
# sorted list, the LAST copy of a value at index i has n - 1 - i larger.
def has_noble(a):
    a = sorted(a)
    n = len(a)
    for i in range(n):
        last_copy = i == n - 1 or a[i] != a[i + 1]
        if last_copy and a[i] == n - 1 - i:
            return True
    return False


# The tempting mistake: test every index, so a repeated value is
# counted as if the copies after it were larger.
def has_noble_wrong(a):
    a = sorted(a)
    return any(a[i] == len(a) - 1 - i for i in range(len(a)))


for a in ([3, 2, 1, 3], [1, 1, 3, 3], [2, 2, 2], [0], [-1, -2], [1, 1]):
    right = "yes" if has_noble(a) else "no"
    wrong = "yes" if has_noble_wrong(a) else "no"
    print(f"{str(a):14} noble: {right:3}  no last-copy test: {wrong}")
```

```text
[3, 2, 1, 3]   noble: yes  no last-copy test: yes
[1, 1, 3, 3]   noble: no   no last-copy test: no
[2, 2, 2]      noble: no   no last-copy test: yes
[0]            noble: yes  no last-copy test: yes
[-1, -2]       noble: no   no last-copy test: no
[1, 1]         noble: no   no last-copy test: yes
```

<!-- slide -->

```javascript
// Is some value p larger than exactly p other values? Sort first. In the
// sorted list, the LAST copy of a value at index i has n - 1 - i larger.
const show = (r) => "[" + r.join(", ") + "]";
const sortedCopy = (a) => a.slice().sort((x, y) => x - y);

function hasNoble(input) {
  const a = sortedCopy(input);
  const n = a.length;
  for (let i = 0; i < n; i++) {
    const lastCopy = i === n - 1 || a[i] !== a[i + 1];
    if (lastCopy && a[i] === n - 1 - i) return true;
  }
  return false;
}

// The tempting mistake: test every index, so a repeated value is
// counted as if the copies after it were larger.
function hasNobleWrong(input) {
  const a = sortedCopy(input);
  return a.some((v, i) => v === a.length - 1 - i);
}

for (const a of [[3, 2, 1, 3], [1, 1, 3, 3], [2, 2, 2], [0], [-1, -2],
  [1, 1]]) {
  const right = hasNoble(a) ? "yes" : "no";
  const wrong = hasNobleWrong(a) ? "yes" : "no";
  console.log(show(a).padEnd(14), "noble:", right.padEnd(3),
    "", "no last-copy test:", wrong);
}
```

```text
[3, 2, 1, 3]   noble: yes  no last-copy test: yes
[1, 1, 3, 3]   noble: no   no last-copy test: no
[2, 2, 2]      noble: no   no last-copy test: yes
[0]            noble: yes  no last-copy test: yes
[-1, -2]       noble: no   no last-copy test: no
[1, 1]         noble: no   no last-copy test: yes
```

````

The last two columns disagree on `[2, 2, 2]` and `[1, 1]`. Without the test, the first 2 of `[2, 2, 2]` sees two values after it and 2 equals 2, so it looks noble, but those two are copies of itself, not larger. The same happens to the first 1 of `[1, 1]`: nothing in that list is larger than 1.

### An order that minimises a cost

Take a list of numbers and remove its elements one at a time. Removing an element costs the sum of everything still in the list, including that element. What order of removals has the smallest total cost? ([Elements Removal](/practice/code/elements-removal/) asks for it.)

The answer is to remove the **largest first**. Here is why. Look at any two neighbours in the order, `x` removed right before `y`, with `x < y`. Let `S` be the sum of the list just before `x` is removed. In that order the two removals cost `S + (S − x)`. Swap them, so `y` goes first, and they cost `S + (S − y)`. Since `y > x`, the second is smaller. So whenever a smaller value is removed right before a larger one, swapping them makes the total smaller. The best order has no such pair: it is in descending order. This is called an **exchange argument**, and it is the usual way to justify a greedy order.

````carousel

```python
# Removing an element costs the sum of everything still in the list,
# itself included. In what order is the total smallest?
def removal_cost(order):
    left, total = sum(order), 0
    for x in order:
        total += left                  # pay for the list as it is now
        left -= x
    return total


a = [2, 1, 4]
print("as given:  ", removal_cost(a))
print("ascending: ", removal_cost(sorted(a)))
print("descending:", removal_cost(sorted(a, reverse=True)))

# Biggest first: the value at index i is paid for by every removal up to
# and including its own, so it counts i + 1 times.
big_first = sorted(a, reverse=True)
print("sum of value * (i + 1):",
      sum(x * (i + 1) for i, x in enumerate(big_first)))
```

```text
as given:   16
ascending:  17
descending: 11
sum of value * (i + 1): 11
```

<!-- slide -->

```javascript
// Removing an element costs the sum of everything still in the list,
// itself included. In what order is the total smallest?
const sum = (xs) => xs.reduce((t, x) => t + x, 0);

function removalCost(order) {
  let left = sum(order), total = 0;
  for (const x of order) {
    total += left;                     // pay for the list as it is now
    left -= x;
  }
  return total;
}

const a = [2, 1, 4];
console.log("as given:  ", removalCost(a));
console.log("ascending: ", removalCost(a.slice().sort((x, y) => x - y)));
console.log("descending:", removalCost(a.slice().sort((x, y) => y - x)));

// Biggest first: the value at index i is paid for by every removal up to
// and including its own, so it counts i + 1 times.
const bigFirst = a.slice().sort((x, y) => y - x);
console.log("sum of value * (i + 1):",
  sum(bigFirst.map((x, i) => x * (i + 1))));
```

```text
as given:   16
ascending:  17
descending: 11
sum of value * (i + 1): 11
```

````

With the biggest first, a value at index `i` is paid for by its own removal and by every removal before it: `i + 1` times. The total is the sum of `value × (i + 1)` over the descending list.

### An arithmetic progression

An **arithmetic progression** has the same gap between every pair of neighbours: 1, 3, 5, 7. Can a given set of numbers be rearranged into one? ([Arithmetic Progression?](/practice/code/arithmetic-progression/) asks it.) Sort them. If any rearrangement is an arithmetic progression, then the sorted one is, since the values of an arithmetic progression with a positive gap are already in increasing order, and one with a negative gap is its reverse. So after sorting, every neighbour gap has to be the same.

````carousel

```python
# Can the values be rearranged into an arithmetic progression, where
# every step is the same? Sort, then every neighbour gap must be equal.
def is_arithmetic(a):
    b = sorted(a)
    if len(b) < 3:
        return True                        # one or two values always are
    gap = b[1] - b[0]
    return all(b[i + 1] - b[i] == gap for i in range(len(b) - 1))


cases = ([3, 5, 1], [1, 2, 4], [7], [5, 5, 5], [10, 2, 6, 14], [1, 3, 3, 5])
for a in cases:
    answer = "yes" if is_arithmetic(a) else "no"
    print(f"{str(a):15} {answer:3}  sorted: {sorted(a)}")
```

```text
[3, 5, 1]       yes  sorted: [1, 3, 5]
[1, 2, 4]       no   sorted: [1, 2, 4]
[7]             yes  sorted: [7]
[5, 5, 5]       yes  sorted: [5, 5, 5]
[10, 2, 6, 14]  yes  sorted: [2, 6, 10, 14]
[1, 3, 3, 5]    no   sorted: [1, 3, 3, 5]
```

<!-- slide -->

```javascript
// Can the values be rearranged into an arithmetic progression, where
// every step is the same? Sort, then every neighbour gap must be equal.
const show = (r) => "[" + r.join(", ") + "]";
const sortedCopy = (a) => a.slice().sort((x, y) => x - y);

function isArithmetic(input) {
  const b = sortedCopy(input);
  if (b.length < 3) return true;           // one or two values always are
  const gap = b[1] - b[0];
  return b.every((v, i) => i === 0 || v - b[i - 1] === gap);
}

for (const a of [[3, 5, 1], [1, 2, 4], [7], [5, 5, 5], [10, 2, 6, 14],
  [1, 3, 3, 5]]) {
  const answer = isArithmetic(a) ? "yes" : "no";
  console.log(show(a).padEnd(15), answer.padEnd(3), " sorted:",
    show(sortedCopy(a)));
}
```

```text
[3, 5, 1]       yes  sorted: [1, 3, 5]
[1, 2, 4]       no   sorted: [1, 2, 4]
[7]             yes  sorted: [7]
[5, 5, 5]       yes  sorted: [5, 5, 5]
[10, 2, 6, 14]  yes  sorted: [2, 6, 10, 14]
[1, 3, 3, 5]    no   sorted: [1, 3, 3, 5]
```

````

## Sorting 0s, 1s and 2s: the Dutch national flag

Now the case where you can beat n log n. A list holds only the numbers 0, 1 and 2 (think of the red, white and blue stripes of a flag), and you must sort it. Any sort works, in O(n log n). But with only three different values, there is a simpler way: count how many 0s, 1s and 2s there are, then write them out. That is two passes and a small table of counts. [Sort by Color](/practice/code/sort-colors/) asks for it in **one pass**, in place, with no counting table. The problem is named after the flag of the Netherlands and was posed by Edsger Dijkstra.

Use three pointers, and keep this picture true after every step:

```text
index:  0           lo            mid            hi            n-1
        [ all 0s   )[ all 1s     )[ not yet seen )[ all 2s     ]
```

Everything before `lo` is a 0. From `lo` up to `mid − 1` is all 1s. From `mid` to `hi` the values are not looked at yet. Everything after `hi` is a 2. Look at `a[mid]`:

- it is a **0**: it belongs in the front block. Swap it with `a[lo]` (which is a 1, or `mid` itself), then move both `lo` and `mid` on
- it is a **1**: it is already in the middle block. Move `mid` on
- it is a **2**: it belongs in the back block. Swap it with `a[hi]` and move `hi` back. **Do not move `mid`**: the value you swapped in from the back has not been looked at yet

The loop ends when `mid` passes `hi`, because then there is no unseen region left. Each step either moves `mid` forward or moves `hi` back, so it takes at most n steps: O(n) time and O(1) extra memory.

<!-- play: dutch-flag -->
````carousel

```python
from itertools import product


# Sort a list of 0s, 1s and 2s in ONE pass, with no sort() at all.
# Before lo: all 0s. From lo to mid - 1: all 1s. After hi: all 2s.
# From mid to hi: not looked at yet.
def sort_colors(a):
    lo, mid, hi, swaps = 0, 0, len(a) - 1, 0
    while mid <= hi:
        if a[mid] == 0:                    # a 0 belongs on the left
            a[lo], a[mid] = a[mid], a[lo]
            lo += 1
            mid += 1
            swaps += 1
        elif a[mid] == 1:                  # a 1 is already in the middle
            mid += 1
        else:                              # a 2 belongs on the right; the
            a[mid], a[hi] = a[hi], a[mid]  # value swapped in is not yet
            hi -= 1                        # looked at, so mid stays
            swaps += 1
    return swaps


a = [2, 0, 2, 1, 1, 0]
swaps = sort_colors(a)
print(a, "after", swaps, "swaps")

bad = 0
for t in product(range(3), repeat=6):      # all 729 lists of length 6
    b = list(t)
    sort_colors(b)
    bad += b != sorted(t)
print("lists of length 6 sorted wrongly:", bad, "of", 3 ** 6)
```

```text
[0, 0, 1, 1, 2, 2] after 4 swaps
lists of length 6 sorted wrongly: 0 of 729
```

<!-- slide -->

```javascript
// Sort a list of 0s, 1s and 2s in ONE pass, with no sort() at all.
// Before lo: all 0s. From lo to mid - 1: all 1s. After hi: all 2s.
// From mid to hi: not looked at yet.
const show = (r) => "[" + r.join(", ") + "]";

function sortColors(a) {
  let lo = 0, mid = 0, hi = a.length - 1, swaps = 0;
  while (mid <= hi) {
    if (a[mid] === 0) {                    // a 0 belongs on the left
      [a[lo], a[mid]] = [a[mid], a[lo]];
      lo++;
      mid++;
      swaps++;
    } else if (a[mid] === 1) {             // a 1 is already in the middle
      mid++;
    } else {                               // a 2 belongs on the right; the
      [a[mid], a[hi]] = [a[hi], a[mid]];   // value swapped in is not yet
      hi--;                                // looked at, so mid stays
      swaps++;
    }
  }
  return swaps;
}

const a = [2, 0, 2, 1, 1, 0];
const swaps = sortColors(a);
console.log(show(a), "after", swaps, "swaps");

let bad = 0;
for (let k = 0; k < 3 ** 6; k++) {         // all 729 lists of length 6
  const t = Array.from({ length: 6 }, (_, i) => Math.floor(k / 3 ** i) % 3);
  const b = t.slice();
  sortColors(b);
  if (show(b) !== show(t.slice().sort((x, y) => x - y))) bad++;
}
console.log("lists of length 6 sorted wrongly:", bad, "of", 3 ** 6);
```

```text
[0, 0, 1, 1, 2, 2] after 4 swaps
lists of length 6 sorted wrongly: 0 of 729
```

````

The program also tests the function on all 3⁶ = 729 lists of six values, and none is sorted wrongly. That is the habit to copy: when a loop has a tricky invariant, try it on every small input and compare with the built-in sort.

The three-pointer step is not just a trick for flags. It is the idea behind the three-way partition that some quick sorts use to handle many equal values, and [Sorting 2](../../04-advanced-dsa-1/13-sorting-2/README.md) (lecture 43) is about partitioning.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Sorting numbers in JavaScript | `sort((a, b) => a - b)` | `sort()`: text order puts 100 before 25 |
| Python: you want a new list | `sorted(nums)` | `nums = nums.sort()`: it returns `None` |
| Descending, ties keep their order | `reverse=True`, or swap the operands | Sort, then `.reverse()`: it flips ties too |
| Two keys, one descending | A tuple key `(-score, name)`, or a comparator chain | Two sorts with the **most** important key first |
| Sorting twice for two keys | Least important key first, with a stable sort | An unstable sort for either pass |
| A comparator in JavaScript | Return a negative number, 0 or a positive number | Return `a > b` (true or false) |
| A comparator rule | A consistent rule that never has cycles | `<=` for "equal", or a rule with cycles |
| `a - b` as a comparator in C++ or Java ints | `Integer.compare(a, b)` | `a - b`, which can overflow |
| "Sorted" with equal values allowed | Test `a[i] >= a[i - 1]` | Test `>`, which rejects equal neighbours |
| Noble Integer with duplicates | Test only the last copy of each value | Test every index |
| The largest number | Compare `a + b` with `b + a`, strip leading zeros, return `"0"` for all zeros | Sort by value, or by text |
| Dutch flag, after swapping with `hi` | Leave `mid` where it is | Move `mid`: the swapped-in value is unseen |
| Finding only the largest or smallest | One pass, O(n) | Sort the whole list, O(n log n) |
| A list the caller owns | Sort a copy if the order must stay | Sort it in place by accident |

## Cheat sheet

| When you see | Think |
|---|---|
| Repeats, groups of equal values | Sort: equal values are neighbours |
| The closest pair, the smallest gap | Sort: the answer is a pair of neighbours |
| The k-th smallest, the median (once) | Sort and index (faster ways come in later lectures) |
| "Arrange to make the biggest or smallest" | Sort by a rule; justify it with an exchange argument |
| Order by several fields | A tuple key, or stable passes with the least important key first |
| n up to 10⁵ and n² is too slow | Sort first: O(n log n), then one pass |
| Values from a tiny set (0, 1, 2) | Count them, or use three pointers: O(n) |
| Ties must keep their input order | A stable sort |
| Nearly sorted data | Insertion sort costs n + inversions; Timsort uses the runs |
| A sort rule of your own | A key, or a comparator that is consistent |
| The cost of a comparison sort | At least log₂(n!), about n log₂ n |

## Real-world examples

- **Sorted data is everywhere.** A database `ORDER BY` sorts its rows, and many databases keep an index in sorted order so a lookup does not have to read every row. A sort-merge join sorts both tables on the join column and then walks them together, the same "sort, then one pass" shape as the receipts.
- **Leaderboards and tie-breaks.** Ranking players by score, then by time, then by name is a multi-key sort. Whether two players with the same score keep their join order or not is exactly the question of stability.
- **Spreadsheets and file managers.** Sorting a table by "Class, then Score" is a multi-key sort. Sorting file names as text puts `file10` before `file2`, the same effect as JavaScript's default sort; many programs offer a "natural" order that reads digits as numbers.
- **Merging records from many sources.** Logs from several servers are merged by timestamp: each source is already in time order, so merging is a one-pass walk over sorted inputs, the idea behind merge sort.
- **Fast built-in sorts.** Tim Peters wrote Timsort for Python in 2002; the V8 engine behind Chrome and Node.js adopted it in 2018. Real data often has long ordered runs (a log that is mostly in time order), and Timsort uses them, running in close to n steps on a list that is already sorted.
- **Choosing the right default.** Sorting with the wrong order is a real, common bug: the JavaScript default sorts numbers as text, and MDN documents it. Whenever you see `.sort()` on numbers with no argument in a code review, that is the first thing to check.

## Practice

### 1. Insertion sort by hand

Trace insertion sort on `[4, 3, 5, 1]`. How many comparisons and how many shifts does it make, and how many inversions does the list have?

<details>
<summary>Answer</summary>

Take 3: compare with 4, which is larger, so shift 4 and place 3 (1 comparison, 1 shift): `[3, 4, 5, 1]`. Take 5: compare with 4, which is smaller, so stop (1 comparison): no change. Take 1: it is smaller than 5, 4 and 3, so all three shift right and 1 is placed first (3 comparisons, 3 shifts): `[1, 3, 4, 5]`. In all **5 comparisons and 4 shifts**. The inversions are (4, 3), (4, 1), (3, 1) and (5, 1): **4**, the same as the number of shifts.

</details>

### 2. Inversions and bubble sort

Count the inversions of `[3, 1, 2, 5, 4]`. How many swaps does bubble sort make? What about the reversed list `[6, 5, 4, 3, 2, 1]`?

<details>
<summary>Answer</summary>

`[3, 1, 2, 5, 4]` has the pairs (3, 1), (3, 2) and (5, 4): **3 inversions**, so bubble sort makes **3 swaps**. The reversed list of 6 has every pair out of order: 6 × 5 / 2 = **15 inversions**, so 15 swaps.

</details>

### 3. The lower bound

At least how many comparisons does any comparison sort need for 4 different values? And for 8?

<details>
<summary>Answer</summary>

4! = 24 orders and log₂ 24 = 4.58, so at least **5** comparisons. 8! = 40,320 and log₂ 40,320 = 15.3, so at least **16**. (Selection sort used 28 on 8 values; a good sort stays close to the 16.)

</details>

### 4. The default order in JavaScript

What does `[5, 25, 100, 1].sort()` return? What do you pass to get `[1, 5, 25, 100]`?

<details>
<summary>Answer</summary>

As text: `"1"` < `"100"` < `"25"` < `"5"`, so **`[1, 100, 25, 5]`**. Pass the comparator `(a, b) => a - b`.

</details>

### 5. The largest number by hand

Arrange `[54, 546, 548, 60]` to make the largest number, comparing `a + b` with `b + a`.

<details>
<summary>Answer</summary>

60 first: "60" + anything starts with 6, and the others start with 5. Then the 54-family: "548546" against "546548": 548 first. "546" + "54" = "54654" and "54" + "546" = "54546": 546 before 54. The order is 60, 548, 546, 54, giving **6054854654**.

</details>

### 6. Noble integer and removal cost by hand

Is there a noble integer in `[2, 7, 2, 1, 3]`? And what is the smallest total cost to remove all of `[5, 3, 2, 4]`?

<details>
<summary>Answer</summary>

Sorted: `[1, 2, 2, 3, 7]`. The last copy of 2 is at index 2, and n − 1 − 2 = 2 values are larger, so **2 is noble** (3 and 7 are larger). For the removal, remove the largest first: `[5, 4, 3, 2]`, costing 14 + 9 + 5 + 2 = **30**, which is also 5 × 1 + 4 × 2 + 3 × 3 + 2 × 4.

</details>

> [!check]
> - I can say what sorted means, and the difference between sorted and strictly increasing
> - I can write selection, bubble and insertion sort, and tell which are stable
> - I can say what an inversion is, and why the moves of bubble and insertion sort equal the inversions
> - I can explain the log₂(n!) lower bound with a tree of yes and no answers
> - I can use the built-in sort in Python and JavaScript without falling into the `None` or the text-order trap
> - I can sort by several keys, and explain why sorting twice needs a stable sort and the least important key first
> - I can write a comparator, and say what makes it consistent
> - I can use a sort as a first step for repeats, noble integer, arithmetic progressions and minimum cost
> - I can sort 0s, 1s and 2s in one pass and explain why `mid` stays put after a swap with `hi`

## Project: a sorting lab

1. Write all three simple sorts so that each returns its comparisons and moves. Test them on five kinds of input of 2,000 values (random, sorted, reversed, nearly sorted with 10 random swaps, and only 5 different values) and print a table. Which input is best and worst for each?
2. For 1,000 random lists, check that the swaps of bubble sort equal the inversions of the list. Then check the same for the shifts of insertion sort.
3. Make a stability test: sort pairs `(key, original position)` with each of your sorts and check whether equal keys stay in position order. Which sort fails? Fix it by shifting instead of swapping.
4. Sort 100 records `(name, score, age)` by score descending, then age ascending, then name, in three ways: one tuple key, one comparator, and several stable passes. Check that all three agree.
5. Time `sorted` on random lists of 100,000, 200,000, 400,000 and 800,000 values. Does the time grow like n log n (a bit more than double each time)? Do the same for your insertion sort at 2,000, 4,000 and 8,000 (it should about quadruple).
6. Write the largest-number comparator, then test it against a brute force that tries every order, on 1,000 random lists of 5 numbers.

## Interview questions

> [!interview] "How fast can a sort that compares values be, and why can't it be faster?"
> O(n log n) is the best possible in the worst case. The input can be in n! orders, each comparison gives one bit (yes or no), and k comparisons can tell at most 2ᵏ orders apart, so you need k ≥ log₂(n!) which is about n log₂ n. Merge sort and heap sort reach it, quick sort on average. Say that the bound holds only for sorts that compare: counting sort and radix sort for small integers do not compare, and are O(n) for the right inputs.

> [!interview] "Sort an array of 0s, 1s and 2s in one pass, in place."
> Keep three pointers, `lo`, `mid` and `hi`, with 0s before `lo`, 1s from `lo` to `mid − 1`, unseen values from `mid` to `hi` and 2s after `hi`. A 0 swaps with `a[lo]` and both `lo` and `mid` move on; a 1 moves `mid`; a 2 swaps with `a[hi]` and `hi` moves back, and `mid` stays, because the swapped-in value is unseen. O(n) time, O(1) space. Mention the two-pass counting version as the simple baseline.

> [!interview] "Given a list of non-negative numbers, arrange them to form the largest possible number."
> Sort the numbers as strings with a comparator that puts `a` before `b` when `a + b > b + a`. Explain that sorting by value or by text is wrong (`3` must come before `30`), that the comparator is a valid order because it compares the repeating decimals `0.aaa...`, and handle a list of zeros by returning `"0"`. O(n log n) comparisons, each O(length).

> [!interview] "What does it mean that a sort is stable, and when does it matter?"
> Records with equal keys stay in their input order. It matters when you sort the same data by one key after another (the last sort keeps the earlier order inside each group, so you sort the least important key first), and whenever the input order carries meaning, such as time. Python's and JavaScript's built-in sorts are stable; `std::sort` in C++ and Go's `sort.Slice` are not guaranteed to be, so you use `std::stable_sort` and `sort.SliceStable`.

## Quiz

1. Insertion sort runs on a list of n values that is already sorted. How many comparisons does it make?
   - A) n − 1
   - B) n(n − 1) / 2
   - C) n log₂ n
   - D) 0
2. A list of 7 values has exactly 5 inversions. How many swaps does bubble sort make?
   - A) 7
   - B) 5
   - C) 21
   - D) 10
3. What is the fewest comparisons that can sort any 4 different values?
   - A) 3
   - B) 4
   - C) 5
   - D) 6
4. What does `[10, 9, 1].sort()` return in JavaScript?
   - A) `[1, 9, 10]`
   - B) `[10, 9, 1]`
   - C) `[1, 10, 9]`
   - D) `[9, 10, 1]`
5. Which of these is stable as written in this lecture?
   - A) Selection sort
   - B) Both
   - C) Neither
   - D) Insertion sort
6. In the three-colour sort, `a[mid]` is a 2 and you swap it with `a[hi]`. What do you do next?
   - A) Move `mid` forward and `hi` back
   - B) Move `lo` forward
   - C) Move `mid` forward and leave `hi`
   - D) Move `hi` back and leave `mid`

<details>
<summary>Show Answer Key</summary>

1. **A**: each of the n − 1 values is compared once with its left neighbour and found in place. B is the worst case, on a reversed list.
2. **B**: every swap of two neighbours removes exactly one inversion, so 5 inversions need 5 swaps.
3. **C**: 4! = 24 orders and log₂ 24 is about 4.58, so 5 comparisons are needed (and enough).
4. **C**: with no comparator the values are compared as text: `"1"` < `"10"` < `"9"`.
5. **D**: insertion sort only moves a value past strictly larger ones. Selection sort swaps over equal values, so `[2a, 2b, 1]` ends as `[1, 2b, 2a]`.
6. **D**: the value that came from `hi` has not been looked at yet, so `mid` must stay to look at it, and `hi` moves back because the new last slot holds a 2.

</details>

For more practice, take the full quiz set [Sorting: costs, comparators, stability and the three-colour sort](/practice/quiz/sorting-costs-comparators-and-stability/) (16 questions, each with an explanation).

## Glossary

- **Sorted:** in order: no value is smaller than the one before it (non-decreasing). Strictly increasing also forbids equal neighbours.
- **Comparison sort:** a sort that learns about the data only by comparing two values at a time.
- **Inversion:** a pair of positions `i < j` with `a[i] > a[j]`. A sorted list has none; a reversed list of n has n(n − 1) / 2.
- **Selection sort:** repeatedly swap the smallest unplaced value to the front. Always about n² / 2 comparisons, at most n − 1 swaps.
- **Bubble sort:** repeatedly swap out-of-order neighbours, so the largest value rises to the end of each pass.
- **Insertion sort:** insert each value into the sorted part on its left by shifting larger values right. Fast on nearly sorted data.
- **Stable sort:** a sort that keeps items with equal keys in their input order.
- **In place:** changing the list itself, with little or no extra memory.
- **Key:** the value computed from an item that a sort compares.
- **Comparator:** a function of two items that says which goes first: negative, 0 or positive.
- **Timsort:** the stable, adaptive merge sort behind Python's and JavaScript's built-in sorts.
- **Exchange argument:** proving a greedy order is best by showing that swapping any two neighbours out of that order can only make things worse.
- **Dutch national flag problem:** sorting a list with three distinct values (red, white, blue) in one pass with three pointers.
- **Linearithmic:** growing like n log n.

## Practice problems for this lecture

The problem map sets these for this lecture's day:

| Problem | Kind | Level | |
|---|---|---|---|
| Sort by Color | Code | Medium | [Solve it now](/practice/code/sort-colors/) |
| Noble Integer | Code | Easy | [Solve it now](/practice/code/noble-integer/) |
| Arithmetic Progression? | Code | Very Easy | [Solve it now](/practice/code/arithmetic-progression/) |
| Largest Number | Code | Easy | [Solve it now](/practice/code/largest-number/) |
| Elements Removal | Code | Easy | [Solve it now](/practice/code/elements-removal/) |

Start with Arithmetic Progression?, the quickest, and finish with Sort by Color, which asks for one pass and no sort. And one more in the style of an online assessment:

| Problem | Level | |
|---|---|---|
| Smallest Gap Pairs: up to 200,000 distinct values, list every pair with the smallest difference between two values, in increasing order (online assessment) | Intermediate | [Solve it now](/practice/code/smallest-gap-pairs/) |

Take the quiz set as well: [Sorting: costs, comparators, stability and the three-colour sort](/practice/quiz/sorting-costs-comparators-and-stability/) (16 questions).

## Go deeper on the site

- [Time Complexity 1](../../02-problem-solving-foundations-1/04-time-complexity-1/README.md) and [Time Complexity 2](../../02-problem-solving-foundations-1/05-time-complexity-2/README.md): counting steps, and reading the constraints
- [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md): the first comparison of `a + b` with `b + a`, for the smallest join
- [Problem Solving Session](../02-problem-solving-session/README.md): the next lecture, mixed practice on arrays and sorting
- [Sorting 1](../../04-advanced-dsa-1/12-sorting-1/README.md), [Sorting 2](../../04-advanced-dsa-1/13-sorting-2/README.md) and [Sorting 3](../../04-advanced-dsa-1/14-sorting-3/README.md): merge sort, quick sort, counting and radix sort
- Related problems: [Merge Intervals](/practice/code/merge-intervals/), [Meeting Rooms II](/practice/code/meeting-rooms-ii/), [Kth Largest Element](/practice/code/kth-largest-element/) and [Merge Sorted Array](/practice/code/merge-sorted-array/)
- The [problem map](/practice/problem-map/#lecture-17): this lecture's place in the program

## Further reading & sources

- [Sorting Techniques](https://docs.python.org/3/howto/sorting.html) (Python documentation) - `sorted`, `key`, `reverse`, stability and `cmp_to_key`.
- [Array.prototype.sort()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort) (MDN) - the default text order, comparators and stability.
- [Getting things sorted in V8](https://v8.dev/blog/array-sort) (V8 blog) - why and how the engine moved to Timsort in 2018.
- [Timsort description](https://github.com/python/cpython/blob/main/Objects/listsort.txt) (CPython source) - Tim Peters' own notes on the algorithm, including the insertion sort for short runs.
- [Comparison sort](https://en.wikipedia.org/wiki/Comparison_sort) (Wikipedia) - the n log n lower bound and the sorts that reach it.
- [Insertion sort](https://en.wikipedia.org/wiki/Insertion_sort), [selection sort](https://en.wikipedia.org/wiki/Selection_sort) and [bubble sort](https://en.wikipedia.org/wiki/Bubble_sort) (Wikipedia) - the three simple sorts, with their costs.
- [Inversion (discrete mathematics)](https://en.wikipedia.org/wiki/Inversion_(discrete_mathematics)) (Wikipedia) - inversions and their link to sorting.
- [Dutch national flag problem](https://en.wikipedia.org/wiki/Dutch_national_flag_problem) (Wikipedia) - Dijkstra's problem and the three-way partition.
- [Comparator](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html) (Java documentation) - the rules a comparator must follow.
- [std::sort](https://en.cppreference.com/w/cpp/algorithm/sort) (cppreference) - the C++ sort, and why equal elements may be reordered.

## Next

Previous: [Basics of Maths 2](../../02-problem-solving-foundations-1/13-basics-of-maths-2/README.md) · Next: [Problem Solving Session](../02-problem-solving-session/README.md) · Track overview: [Track: Problem Solving Foundations 2](../README.md)
