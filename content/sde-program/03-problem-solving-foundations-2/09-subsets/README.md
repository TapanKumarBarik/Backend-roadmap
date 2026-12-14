# Subsets

<!-- hero: recursion -->
**Track 03: Problem Solving Foundations 2 · Lecture 25 of 182 · Day 26** · Prerequisites: [Recursion 3](../08-recursion-3/README.md) (lecture 24): recurrences, the levels of a recursion tree, and the Tower of Hanoi; [Recursion 2](../07-recursion-2/README.md) (lecture 23): counting calls, and the Gray code; [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md) (lecture 6): bit masks as subsets and the lowest set bit

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/09-subsets.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A set of n items has 2ⁿ subsets, because each item is in or out.** 10 items give 1,024, 20 give 1,048,576 and 40 give 1,099,511,627,776, which is 12.7 days at a million a second: listing every subset is for n up to about 20.
> 2. **Recursion: leave item i out, take it, and decide the rest.** It makes 2ⁿ⁺¹ − 1 calls (the count of the Hanoi recursion), only n + 1 are waiting at once, and each of the 2ⁿ leaves is one subset.
> 3. **A mask is the same list in another order.** Count from 0 to 2ⁿ − 1 and let bit i mean "item i is in": for a, b, c the recursion lists `- c b bc a ac ab abc` and the masks list `- a b ab c ac bc abc`, the same eight subsets.
> 4. **The Gray order changes one item at a time.** At step k the item that changes is the lowest 1 bit of k, as in Hanoi, so a running sum costs one addition or subtraction per subset: 4,095 for 12 items, against 24,576 recounting each subset.
> 5. **Often you do not need the list.** Every item is in exactly half of the subsets, so the sum of all the subset sums is the total × 2ⁿ⁻¹ (224 for 3, 1, 4, 1, 5), and repeated items are counted by copies: [1, 2, 2, 3, 3, 3] has 24 different subsets, not 64.

## Roadmap

Bit Manipulation 2 showed that a number from 0 to 2ⁿ − 1 can stand for a subset of n items. This lecture takes the subsets themselves seriously. It lists them three ways (a recursion that takes or leaves each item, masks, and the Gray order that changes one item at a time), counts what each costs with the tools of the last two lectures, and then asks the question that matters more: when do you have to list them at all?

Two of the day's three problems are answered here. One is a greedy choice that a check over all subsets confirms, and one is a search over every split into two groups. The third, Sum of All Subarrays, is already on the site, and it is the same trick as the sum of all subset sums: count how often each item is used.

After this lecture you will be able to:

- say how many subsets a set has, and how many of each size, and when listing them is too slow
- list every subset by a take-or-leave recursion, by a mask and in Gray order, and say what each costs
- list the different subsets of a list that has repeated items
- keep a running sum while walking through the subsets, one item at a time
- find the sum of all subset sums by counting each item's share, without listing a subset
- solve "split into two groups" problems with masks, and enumerate the submasks of a mask

> [!key] A set of n items has 2ⁿ subsets, each item being in or out, and there are three ways to walk through them: a take-or-leave recursion (2ⁿ⁺¹ − 1 calls, n + 1 deep), a mask counting from 0 to 2ⁿ − 1, and the Gray order that changes one item at a time and keeps a running sum in constant time per subset. All of them are about 2ⁿ work, so they suit n up to about 20; for repeated items choose how many copies to take, and for sums count each item's contribution instead of listing.

## A story: the pizza menu

A pizza place lets you put any of its 20 toppings on a pizza, or none, in any mix. (The place is made up, to show an idea.) How many different pizzas can you order? For each topping the answer is yes or no, so it is 2 × 2 × … × 2, twenty times: 1,048,576 pizzas. Trying one a minute would take about two years. With 30 toppings it is 1,073,741,824, more than a billion, and adding one topping doubles the menu.

A pizza is a **subset** of the toppings. The question "how many pizzas" is a counting question, and counting is cheap: it is one line of arithmetic. The question "list them all" is a work question, and it is the one that explodes. Much of this lecture is about telling the two apart.

## What a subset is

A subset of a list takes none, some or all of its items, in any order: the empty set and the whole set are both subsets. (Wikipedia's article on the power set, the set of all subsets of a set, starts from exactly this.) It is not the same as a subarray, which is a run of neighbours, nor a subsequence, which keeps the order of the items and is the subject of the next lecture:

| For [a, b, c] | How many | They are |
|---|---|---|
| subarrays (a run of neighbours) | 6, which is n(n + 1) / 2 | a, b, c, ab, bc, abc |
| subsets | 8, which is 2ⁿ | none, a, b, c, ab, ac, bc, abc |

**How many.** Each of the n items is in or out, two choices each, so 2ⁿ subsets. Wikipedia gives the same count and the same reasoning: a subset is a choice of 0 or 1 for each element, and that is the correspondence with the binary numbers from 0 to 2ⁿ − 1. **How many of each size.** The subsets with k items number C(n, k), a row of Pascal's triangle, and the row adds up to 2ⁿ. The program prints the row for 10 items, and then how long it would take to list 2ⁿ subsets at a million a second.

````carousel

```python
# How many subsets have each size: a row of Pascal's triangle. Each new
# row is the row before it, added to itself shifted by one place.
def row(n):
    r = [1]
    for _ in range(n):
        r = [a + b for a, b in zip([0] + r, r + [0])]
    return r


print("size: ", " ".join(f"{k:3}" for k in range(11)))
print("count:", " ".join(f"{c:3}" for c in row(10)))
print("all of them:", sum(row(10)))
print()


# How long it takes to list 2**n subsets at a million a second.
def span(seconds):
    if seconds < 1:
        return "under a second"
    units = [("years", 365.25 * 86400), ("days", 86400), ("hours", 3600),
             ("min", 60), ("s", 1)]
    for name, size in units:
        if seconds >= size:
            return f"{seconds / size:,.1f} {name}"


print("items           subsets  time at a million a second")
for n in (10, 20, 30, 40, 50, 60):
    count = 2**n
    print(f"{n:5} {count:19,}  {span(count / 1e6)}")
```

```text
size:    0   1   2   3   4   5   6   7   8   9  10
count:   1  10  45 120 210 252 210 120  45  10   1
all of them: 1024

items           subsets  time at a million a second
   10               1,024  under a second
   20           1,048,576  1.0 s
   30       1,073,741,824  17.9 min
   40   1,099,511,627,776  12.7 days
   50 1,125,899,906,842,624  35.7 years
   60 1,152,921,504,606,846,976  36,533.9 years
```

<!-- slide -->

```javascript
// How many subsets have each size: a row of Pascal's triangle. Each new
// row is the row before it, added to itself shifted by one place.
function row(n) {
  let r = [1];
  for (let i = 0; i < n; i++) {
    const shifted = [0, ...r];
    const plain = [...r, 0];
    r = shifted.map((a, j) => a + plain[j]);
  }
  return r;
}

const pad = (x, width) => String(x).padStart(width);
console.log("size: ", row(10).map((_, k) => pad(k, 3)).join(" "));
console.log("count:", row(10).map((c) => pad(c, 3)).join(" "));
console.log("all of them:", row(10).reduce((a, b) => a + b, 0));
console.log();

// How long it takes to list 2**n subsets at a million a second.
function span(seconds) {
  if (seconds < 1) return "under a second";
  const units = [["years", 365.25 * 86400], ["days", 86400],
    ["hours", 3600], ["min", 60], ["s", 1]];
  for (const [name, size] of units) {
    if (seconds >= size) {
      const text = (seconds / size).toLocaleString("en-US", {
        minimumFractionDigits: 1, maximumFractionDigits: 1,
      });
      return `${text} ${name}`;
    }
  }
}

console.log("items           subsets  time at a million a second");
for (const n of [10, 20, 30, 40, 50, 60]) {
  const count = 2n ** BigInt(n);
  const shown = count.toLocaleString("en-US");
  const time = span(Number(count) / 1e6);
  console.log(`${pad(n, 5)} ${shown.padStart(19)}  ${time}`);
}
```

```text
size:    0   1   2   3   4   5   6   7   8   9  10
count:   1  10  45 120 210 252 210 120  45  10   1
all of them: 1024

items           subsets  time at a million a second
   10               1,024  under a second
   20           1,048,576  1.0 s
   30       1,073,741,824  17.9 min
   40   1,099,511,627,776  12.7 days
   50 1,125,899,906,842,624  35.7 years
   60 1,152,921,504,606,846,976  36,533.9 years
```

````

The first part is the shape: for 10 items there are 252 subsets of size 5 and only 1 of size 0 or 10, and the 1,024 in all. The second part is why n is small in this lecture. 20 items is 1.0 seconds, 30 items is 17.9 minutes, 40 is 12.7 days and 50 is 35.7 years. Counting the subsets takes no time at any n, listing them is a task for about 20 items or fewer, and the rest of the lecture is about how to list them well and when to avoid it.

## Take it or leave it: the recursion

Decide about the items one at a time. For the item at position i there are two cases: leave it out, or take it. After either, the same question remains for the items after it. When every item has been decided, what was taken is one subset, and that is the base case. The code keeps the taken items in one list, adds an item before the second call, and **takes it off again** after that call, so that the list is back as the caller left it. That undo is the heart of what is called backtracking.

<!-- play: subset-choices -->
````carousel

```python
# Every subset of a list, by deciding about one item at a time: leave it
# out, then take it. When every item has been decided, what was taken is
# one subset. The taken item is removed again, for the caller.
def subsets(items):
    found = []

    def decide(i, taken):
        if i == len(items):
            found.append(list(taken))
            return
        decide(i + 1, taken)
        taken.append(items[i])
        decide(i + 1, taken)
        taken.pop()

    decide(0, [])
    return found


# The same subsets with a mask: bit i of the number says "item i is in".
def by_masks(items):
    n = len(items)
    return [[items[i] for i in range(n) if mask >> i & 1]
            for mask in range(1 << n)]


def show(subset_list):
    return " ".join("".join(s) or "-" for s in subset_list)


items = ["a", "b", "c"]
print("recursion:", show(subsets(items)))
print("masks:    ", show(by_masks(items)))
first = sorted(map(tuple, subsets(items)))
second = sorted(map(tuple, by_masks(items)))
print("the same subsets:", "yes" if first == second else "no")
```

```text
recursion: - c b bc a ac ab abc
masks:     - a b ab c ac bc abc
the same subsets: yes
```

<!-- slide -->

```javascript
// Every subset of a list, by deciding about one item at a time: leave it
// out, then take it. When every item has been decided, what was taken is
// one subset. The taken item is removed again, for the caller.
function subsets(items) {
  const found = [];
  function decide(i, taken) {
    if (i === items.length) {
      found.push([...taken]);
      return;
    }
    decide(i + 1, taken);
    taken.push(items[i]);
    decide(i + 1, taken);
    taken.pop();
  }
  decide(0, []);
  return found;
}

// The same subsets with a mask: bit i of the number says "item i is in".
function byMasks(items) {
  const found = [];
  for (let mask = 0; mask < 1 << items.length; mask++) {
    found.push(items.filter((_, i) => (mask >> i) & 1));
  }
  return found;
}

const show = (list) => list.map((s) => s.join("") || "-").join(" ");
const key = (list) => list.map((s) => s.join(",")).sort().join("|");

const items = ["a", "b", "c"];
console.log("recursion:", show(subsets(items)));
console.log("masks:    ", show(byMasks(items)));
const same = key(subsets(items)) === key(byMasks(items));
console.log("the same subsets:", same ? "yes" : "no");
```

```text
recursion: - c b bc a ac ab abc
masks:     - a b ab c ac bc abc
the same subsets: yes
```

````

The function lists the leaves of a tree of choices: the first level decides about `a`, the second about `b`, the third about `c`, and the eight leaves, left to right, are the eight subsets. The order follows from the code: "leave it" comes first, so `-` (nothing taken) comes first and `abc` last.

Now count what the recursion does. Each call makes two calls, with one item fewer to decide: the cost is the Hanoi recurrence of the last lecture, **T(n) = 2T(n − 1) + 1**, which gives 2ⁿ⁺¹ − 1 calls, of which the 2ⁿ leaves are the subsets. The program runs it with counters. The last column adds up the items in all the subsets, the work of copying them out.

````carousel

```python
# Run the take-or-leave recursion with counters: the subsets found, the
# calls made, the most calls waiting at once, and the items listed in all.
def run(n):
    stats = {"subsets": 0, "calls": 0, "waiting": 0, "deepest": 0,
             "items": 0}

    def decide(i, taken):
        stats["calls"] += 1
        stats["waiting"] += 1
        stats["deepest"] = max(stats["deepest"], stats["waiting"])
        if i == n:
            stats["subsets"] += 1
            stats["items"] += taken
        else:
            decide(i + 1, taken)
            decide(i + 1, taken + 1)
        stats["waiting"] -= 1

    decide(0, 0)
    return stats


print("items  subsets   calls  deepest  items listed in all")
for n in range(1, 11):
    s = run(n)
    print(f"{n:5} {s['subsets']:8} {s['calls']:7} {s['deepest']:8} "
          f"{s['items']:20}")
```

```text
items  subsets   calls  deepest  items listed in all
    1        2       3        2                    1
    2        4       7        3                    4
    3        8      15        4                   12
    4       16      31        5                   32
    5       32      63        6                   80
    6       64     127        7                  192
    7      128     255        8                  448
    8      256     511        9                 1024
    9      512    1023       10                 2304
   10     1024    2047       11                 5120
```

<!-- slide -->

```javascript
// Run the take-or-leave recursion with counters: the subsets found, the
// calls made, the most calls waiting at once, and the items listed in all.
function run(n) {
  const stats = { subsets: 0, calls: 0, waiting: 0, deepest: 0, items: 0 };
  function decide(i, taken) {
    stats.calls += 1;
    stats.waiting += 1;
    stats.deepest = Math.max(stats.deepest, stats.waiting);
    if (i === n) {
      stats.subsets += 1;
      stats.items += taken;
    } else {
      decide(i + 1, taken);
      decide(i + 1, taken + 1);
    }
    stats.waiting -= 1;
  }
  decide(0, 0);
  return stats;
}

console.log("items  subsets   calls  deepest  items listed in all");
for (let n = 1; n <= 10; n++) {
  const s = run(n);
  const cells = [n, s.subsets, s.calls, s.deepest, s.items];
  const widths = [5, 8, 7, 8, 20];
  console.log(cells.map((c, i) => String(c).padStart(widths[i])).join(" "));
}
```

```text
items  subsets   calls  deepest  items listed in all
    1        2       3        2                    1
    2        4       7        3                    4
    3        8      15        4                   12
    4       16      31        5                   32
    5       32      63        6                   80
    6       64     127        7                  192
    7      128     255        8                  448
    8      256     511        9                 1024
    9      512    1023       10                 2304
   10     1024    2047       11                 5120
```

````

Read the table with the three habits of Recursion 2:

1. **The calls are 2ⁿ⁺¹ − 1**, the same as the Hanoi calls: 10 items make 2,047 calls and 1,024 subsets.
2. **The depth is n + 1**: only 11 calls wait at once for 10 items. The memory is tiny, and the time is the problem.
3. **The copying is the biggest cost.** The subsets hold n × 2ⁿ⁻¹ items in all (5,120 for 10 items), because each item is in half of them. Once n is above 4, writing every subset out costs more than the calls that find it. Wikipedia's article on the subset sum problem gives the brute-force cost of trying every subset as O(2ⁿ · n) for the same reason.

## Masks: the same subsets in another order

Bit Manipulation 2 showed the loop version: count a number `mask` from 0 to 2ⁿ − 1, and read bit i of it as "item i is in". That is the correspondence Wikipedia describes between subsets and the binary numbers 0 to 2ⁿ − 1. The first example above lists the subsets of a, b, c with a mask too, on the second line of its output. The two lists have the same eight subsets and a different order: the recursion goes `- c b bc a ac ab abc`, the masks go `- a b ab c ac bc abc`. A mask counts in binary, so `a` (the lowest bit) changes every time.

Which one to choose:

| | Recursion | Masks |
|---|---|---|
| The code | a helper with an undo | one loop and a shift |
| Stopping early | easy: do not make a call that cannot lead anywhere | not possible: the loop is over all 2ⁿ |
| A subset as a number | no | yes: it indexes an array of answers |
| Needs n small | n up to about 20 | n below 31, because of the size of an integer |
| Memory | n + 1 frames | none beyond the lists |

The first row of the middle is what makes the recursion the tool for search problems, next lecture's subsequence sums among them: a branch that already adds up to too much is cut off, and the subsets under it are never visited. The mask is the tool when the subset itself is a number, as in the problems below.

## When items repeat

[1, 2, 2] has 2³ = 8 take-or-leave subsets, but they are not all different: taking the first 2 or the second gives the same subset, `[2]` twice and `[1, 2]` twice. Listing the different subsets once is a favourite interview question (it is the sequel to the plain one). Do not make the take-or-leave choice for each copy. Go value by value, and choose **how many copies** of the value to take, from none to all of them. With 1 once and 2 twice that is 2 × 3 = 6 subsets, and in general the product of (copies + 1) over the values.

````carousel

```python
# A list with repeats, [1, 2, 2], has 2**3 = 8 take-or-leave subsets, but
# some are the same: [2] twice, and [1, 2] twice. To list each different
# subset once, go value by value and choose how many copies to take.
def distinct_subsets(items):
    values = sorted(set(items))
    found = []

    def choose(i, taken):
        if i == len(values):
            found.append(taken)
            return
        for copies in range(items.count(values[i]) + 1):
            choose(i + 1, taken + [values[i]] * copies)

    choose(0, [])
    return found


# Every take-or-leave subset, by masks, to compare with.
def all_subsets(items):
    n = len(items)
    return [[items[i] for i in range(n) if mask >> i & 1]
            for mask in range(1 << n)]


print(distinct_subsets([1, 2, 2]))
for items in ([1, 2, 2], [1, 2, 2, 3, 3, 3]):
    every = all_subsets(sorted(items))
    different = {tuple(s) for s in every}
    found = distinct_subsets(items)
    same = sorted(map(tuple, found)) == sorted(different)
    print(items, "take or leave:", len(every), "different:",
          len(different), "by copies:", len(found), "same:",
          "yes" if same else "no")
```

```text
[[], [2], [2, 2], [1], [1, 2], [1, 2, 2]]
[1, 2, 2] take or leave: 8 different: 6 by copies: 6 same: yes
[1, 2, 2, 3, 3, 3] take or leave: 64 different: 24 by copies: 24 same: yes
```

<!-- slide -->

```javascript
// A list with repeats, [1, 2, 2], has 2**3 = 8 take-or-leave subsets, but
// some are the same: [2] twice, and [1, 2] twice. To list each different
// subset once, go value by value and choose how many copies to take.
function distinctSubsets(items) {
  const values = [...new Set(items)].sort((a, b) => a - b);
  const found = [];
  function choose(i, taken) {
    if (i === values.length) {
      found.push(taken);
      return;
    }
    const most = items.filter((x) => x === values[i]).length;
    for (let copies = 0; copies <= most; copies++) {
      choose(i + 1, taken.concat(Array(copies).fill(values[i])));
    }
  }
  choose(0, []);
  return found;
}

// Every take-or-leave subset, by masks, to compare with.
function allSubsets(items) {
  const found = [];
  for (let mask = 0; mask < 1 << items.length; mask++) {
    found.push(items.filter((_, i) => (mask >> i) & 1));
  }
  return found;
}

const listed = JSON.stringify(distinctSubsets([1, 2, 2]));
console.log(listed.replaceAll(",", ", "));
for (const items of [[1, 2, 2], [1, 2, 2, 3, 3, 3]]) {
  const every = allSubsets([...items].sort((a, b) => a - b));
  const different = new Set(every.map((s) => s.join(",")));
  const found = distinctSubsets(items);
  const keys = found.map((s) => s.join(","));
  const same = [...different].sort().join("|") === keys.sort().join("|");
  console.log(`[${items.join(", ")}] take or leave: ${every.length}`
    + ` different: ${different.size} by copies: ${found.length}`
    + ` same: ${same ? "yes" : "no"}`);
}
```

```text
[[], [2], [2, 2], [1], [1, 2], [1, 2, 2]]
[1, 2, 2] take or leave: 8 different: 6 by copies: 6 same: yes
[1, 2, 2, 3, 3, 3] take or leave: 64 different: 24 by copies: 24 same: yes
```

````

For [1, 2, 2, 3, 3, 3] the count is 2 × 3 × 4 = 24 against 2⁶ = 64, and the program checks the list against the different ones among the 64 masks. It also shows why sorting matters in the other well-known solution, which skips an item equal to the one before it: equal items must sit side by side for that to work. Choosing copies needs no sorting trick, because it counts the repeats itself.

## One item at a time: the Gray order

A mask changes a lot between neighbours. Going from 3 (011) to 4 (100) removes two items and adds a third, three changes in one step. Counting through all 2ⁿ masks flips 2ⁿ⁺¹ − n − 2 bits in all (11 for 3 items, 26 for 4, checked for n up to 12), and the biggest step flips n of them.

The **Gray order** of the last lecture visits the same masks, but every step changes exactly one bit: the mask at step k is `k ^ (k >> 1)`. The item that changes at step k is the lowest 1 bit of k, the same rule that picks the disk in the Tower of Hanoi: 1, 2, 1, 3, 1, 2, 1 for 3 items. Wikipedia's article on the puzzle states the link: the bit that changes at each move is the disk that moves. The walk makes 2ⁿ − 1 changes in all, and that is the point of it. If you know the sum of the subset you are on, the next subset's sum is that number plus or minus **one** item.

<!-- play: subset-walk -->
````carousel

```python
# Walk through all the subsets one item at a time, in Gray-code order. At
# step k the item that changes is the lowest 1 bit of k (the Hanoi rule). A
# running sum goes up by that item or down by it: no sum is ever started
# again from nothing.
def gray_walk(values):
    mask, total, rows = 0, 0, []
    for k in range(1, 1 << len(values)):
        bit = (k & -k).bit_length() - 1
        mask ^= 1 << bit
        now_in = mask >> bit & 1
        total += values[bit] if now_in else -values[bit]
        rows.append((k, bit, now_in, mask, total))
    return rows


for k, bit, now_in, mask, total in gray_walk([3, 5, 9]):
    verb = "add" if now_in else "remove"
    print(f"step {k}: {verb:6} item {bit}, mask {mask:03b}, sum {total}")


def ones(mask):
    count = 0
    while mask:
        mask &= mask - 1
        count += 1
    return count


# Twelve items. The sums of all 4,096 subsets, the walk against masks.
values = [n * n for n in range(1, 13)]
walk = [0] + [row[4] for row in gray_walk(values)]
direct = [sum(v for i, v in enumerate(values) if mask >> i & 1)
          for mask in range(1 << 12)]
print("subsets:", len(walk))
print("same sums:", "yes" if sorted(walk) == sorted(direct) else "no")
print("additions, recounting each subset:",
      sum(ones(mask) for mask in range(1 << 12)))
print("additions, the walk:", len(walk) - 1)
```

```text
step 1: add    item 0, mask 001, sum 3
step 2: add    item 1, mask 011, sum 8
step 3: remove item 0, mask 010, sum 5
step 4: add    item 2, mask 110, sum 14
step 5: add    item 0, mask 111, sum 17
step 6: remove item 1, mask 101, sum 12
step 7: remove item 0, mask 100, sum 9
subsets: 4096
same sums: yes
additions, recounting each subset: 24576
additions, the walk: 4095
```

<!-- slide -->

```javascript
// Walk through all the subsets one item at a time, in Gray-code order. At
// step k the item that changes is the lowest 1 bit of k (the Hanoi rule). A
// running sum goes up by that item or down by it: no sum is ever started
// again from nothing.
function grayWalk(values) {
  let mask = 0;
  let total = 0;
  const rows = [];
  for (let k = 1; k < 1 << values.length; k++) {
    const bit = 31 - Math.clz32(k & -k);
    mask ^= 1 << bit;
    const nowIn = (mask >> bit) & 1;
    total += nowIn ? values[bit] : -values[bit];
    rows.push([k, bit, nowIn, mask, total]);
  }
  return rows;
}

for (const [k, bit, nowIn, mask, total] of grayWalk([3, 5, 9])) {
  const bits = mask.toString(2).padStart(3, "0");
  const verb = (nowIn ? "add" : "remove").padEnd(6);
  console.log(`step ${k}: ${verb} item ${bit}, mask ${bits}, sum ${total}`);
}

function ones(mask) {
  let count = 0;
  while (mask) {
    mask &= mask - 1;
    count += 1;
  }
  return count;
}

// Twelve items. The sums of all 4,096 subsets, the walk against masks.
const values = Array.from({ length: 12 }, (_, i) => (i + 1) ** 2);
const walk = [0, ...grayWalk(values).map((row) => row[4])];
const direct = [];
for (let mask = 0; mask < 1 << 12; mask++) {
  let sum = 0;
  values.forEach((v, i) => { if ((mask >> i) & 1) sum += v; });
  direct.push(sum);
}
const order = (a, b) => a - b;
const same = walk.sort(order).join() === direct.sort(order).join();
console.log("subsets:", walk.length);
console.log("same sums:", same ? "yes" : "no");
let recount = 0;
for (let mask = 0; mask < 1 << 12; mask++) recount += ones(mask);
console.log("additions, recounting each subset:", recount);
console.log("additions, the walk:", walk.length - 1);
```

```text
step 1: add    item 0, mask 001, sum 3
step 2: add    item 1, mask 011, sum 8
step 3: remove item 0, mask 010, sum 5
step 4: add    item 2, mask 110, sum 14
step 5: add    item 0, mask 111, sum 17
step 6: remove item 1, mask 101, sum 12
step 7: remove item 0, mask 100, sum 9
subsets: 4096
same sums: yes
additions, recounting each subset: 24576
additions, the walk: 4095
```

````

The first lines are the walk for the items 3, 5 and 9: the items that change are 0, 1, 0, 2, 0, 1, 0, and the running sum visits 3, 8, 5, 14, 17, 12, 9, and with the start (0) these are the eight subset sums. The last lines do the same for 12 items and compare. The walk finds all 4,096 sums with 4,095 additions or subtractions, and recounting each subset from nothing needs 24,576 additions, which is n × 2ⁿ⁻¹ again. The result is the same set of sums, in the order of the walk.

A mask-based way to the same speed comes later, in the problem about two groups: each mask's sum is built from the sum of a smaller mask plus one item, at the price of an array of 2ⁿ sums. The Gray walk needs no array.

## Do not list: count the contributions

Many questions about all the subsets can be answered by asking how often each item is used. Every item is in exactly half of the subsets: 2ⁿ⁻¹ of the 2ⁿ, since fixing its place to "in" leaves n − 1 free choices. So the sum of all the subset sums is the sum of the items, each counted 2ⁿ⁻¹ times: **(sum of the items) × 2ⁿ⁻¹**. The program checks it against listing every sum, and then uses it where listing is hopeless.

````carousel

```python
# Every item is in exactly half of the subsets: 2**(n - 1) of the 2**n. So
# the sum of all the subset sums is (the sum of the items) * 2**(n - 1),
# found without listing a single subset.
def by_formula(values):
    return sum(values) * 2 ** (len(values) - 1)


# The same by listing: each subset sum comes from the one with its lowest
# item taken away.
def by_listing(values):
    n = len(values)
    sums = [0] * (1 << n)
    for mask in range(1, 1 << n):
        low = mask & -mask
        sums[mask] = sums[mask ^ low] + values[low.bit_length() - 1]
    return sum(sums)


for values in ([3, 1, 4, 1, 5], list(range(1, 17))):
    print(len(values), "items:", f"{by_formula(values):,}",
          f"{by_listing(values):,}")
print("60 items, by formula only:", f"{by_formula(list(range(1, 61))):,}")
```

```text
5 items: 224 224
16 items: 4,456,448 4,456,448
60 items, by formula only: 1,054,923,176,715,264,983,040
```

<!-- slide -->

```javascript
// Every item is in exactly half of the subsets: 2**(n - 1) of the 2**n. So
// the sum of all the subset sums is (the sum of the items) * 2**(n - 1),
// found without listing a single subset.
function byFormula(values) {
  const total = values.reduce((a, b) => a + b, 0);
  return BigInt(total) * 2n ** BigInt(values.length - 1);
}

// The same by listing: each subset sum comes from the one with its lowest
// item taken away.
function byListing(values) {
  const n = values.length;
  const sums = new Array(1 << n).fill(0);
  let all = 0;
  for (let mask = 1; mask < 1 << n; mask++) {
    const low = mask & -mask;
    sums[mask] = sums[mask ^ low] + values[31 - Math.clz32(low)];
    all += sums[mask];
  }
  return BigInt(all);
}

const show = (big) => big.toLocaleString("en-US");
const sets = [[3, 1, 4, 1, 5], Array.from({ length: 16 }, (_, i) => i + 1)];
for (const values of sets) {
  console.log(values.length, "items:", show(byFormula(values)),
    show(byListing(values)));
}
const sixty = Array.from({ length: 60 }, (_, i) => i + 1);
console.log("60 items, by formula only:", show(byFormula(sixty)));
```

```text
5 items: 224 224
16 items: 4,456,448 4,456,448
60 items, by formula only: 1,054,923,176,715,264,983,040
```

````

For 3, 1, 4, 1, 5 the total of the items is 14, and 14 × 2⁴ = 224, which the listing confirms. For the numbers 1 to 16 it is 136 × 2¹⁵ = 4,456,448 both ways. For 60 items there are 2⁶⁰ subsets, no one could list them, and the formula gives the answer at once: 1,054,923,176,715,264,983,040.

This is the same idea as the problem **Sum of All Subarrays** that is already on the site: in a list of n items, item i belongs to (i + 1)(n − i) subarrays (the starts before it times the ends after it), so the sum of all subarray sums is the sum of each item times its count, with no subarray written down. For [a, b, c] the counts are 3, 4 and 3, which you can check against the six subarrays. For subsets the count is the same for every item, 2ⁿ⁻¹, which makes the answer simpler.

## The day's problems

### Maximum difference: the group of B

You have N numbers, and must split them into a group of exactly B and a group of the other N − B, so that the two sums are as far apart as possible. Call the sum of the group of B `g` and the total `T`. The other group has `T − g`, so the difference is |g − (T − g)| = **|2g − T|**. As the group changes, `g` changes between a smallest value and a largest one, and |2g − T| is biggest at one end or the other, never in the middle. The smallest `g` is the sum of the B smallest numbers and the largest `g` is the sum of the B biggest. So sort, and try the two groups: N log N instead of the 2ᴺ groups.

That argument is easy to get wrong with negative numbers, so check it against the brute force. The program tries every group of B with a mask for 300 small lists made by a fixed little generator (the numbers run from −20 to 20), and compares.

````carousel

```python
# Split the numbers into a group of b and a group of all the others, with
# the two sums as far apart as possible. The difference is
# |2 * group - total|, so the group of b should be the b biggest numbers
# or the b smallest.
def greedy(numbers, b):
    s = sorted(numbers)
    total = sum(s)
    return max(abs(2 * sum(s[:b]) - total), abs(2 * sum(s[-b:]) - total))


def ones(mask):
    count = 0
    while mask:
        mask &= mask - 1
        count += 1
    return count


# The check: try every group of b with a mask, and keep the best.
def by_masks(numbers, b):
    n, total, best = len(numbers), sum(numbers), 0
    for mask in range(1 << n):
        if ones(mask) == b:
            group = sum(numbers[i] for i in range(n) if mask >> i & 1)
            best = max(best, abs(2 * group - total))
    return best


example = [3, 1, 4, 1, 5, 9, 2, 6]
print("example, b = 3:", greedy(example, 3), by_masks(example, 3))

# 300 small lists, from a fixed little generator, negatives included.
seed, agree = 1, 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 10
    numbers = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed % 41 - 20)
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed % n
    if greedy(numbers, b) == by_masks(numbers, b):
        agree += 1
print("greedy equals trying every group:", agree, "of 300")
```

```text
example, b = 3: 23 23
greedy equals trying every group: 300 of 300
```

<!-- slide -->

```javascript
// Split the numbers into a group of b and a group of all the others, with
// the two sums as far apart as possible. The difference is
// |2 * group - total|, so the group of b should be the b biggest numbers
// or the b smallest.
const sum = (list) => list.reduce((a, b) => a + b, 0);

function greedy(numbers, b) {
  const s = [...numbers].sort((x, y) => x - y);
  const total = sum(s);
  const low = Math.abs(2 * sum(s.slice(0, b)) - total);
  const high = Math.abs(2 * sum(s.slice(s.length - b)) - total);
  return Math.max(low, high);
}

function ones(mask) {
  let count = 0;
  while (mask) {
    mask &= mask - 1;
    count += 1;
  }
  return count;
}

// The check: try every group of b with a mask, and keep the best.
function byMasks(numbers, b) {
  const n = numbers.length;
  const total = sum(numbers);
  let best = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    if (ones(mask) !== b) continue;
    let group = 0;
    for (let i = 0; i < n; i++) if ((mask >> i) & 1) group += numbers[i];
    best = Math.max(best, Math.abs(2 * group - total));
  }
  return best;
}

const example = [3, 1, 4, 1, 5, 9, 2, 6];
console.log("example, b = 3:", greedy(example, 3), byMasks(example, 3));

// 300 small lists, from a fixed little generator, negatives included.
let seed = 1;
let agree = 0;
const next = () => (seed = (seed * 75 + 74) % 65537);
for (let t = 0; t < 300; t++) {
  const n = 1 + next() % 10;
  const numbers = [];
  for (let i = 0; i < n; i++) numbers.push((next() % 41) - 20);
  const b = 1 + next() % n;
  if (greedy(numbers, b) === byMasks(numbers, b)) agree += 1;
}
console.log("greedy equals trying every group:", agree, "of 300");
```

```text
example, b = 3: 23 23
greedy equals trying every group: 300 of 300
```

````

For 3, 1, 4, 1, 5, 9, 2, 6 with a group of 3, the total is 31, the three smallest add to 4 and the three biggest to 20: |8 − 31| = 23 and |40 − 31| = 9, so the answer is 23, which the masks find too. The two methods agree on all 300 lists. This is the best use of the enumeration in an interview: write the slow, obviously right version first and test the clever one against it.

### Optimal partitioning: two groups, as equal as possible

Split the numbers into two groups, either of which may be empty, so that the two sums are as close as possible, and find the smallest difference. There is no greedy rule that always works here, so try every group, with a mask. The sum of a group is the sum of the group without its lowest item plus that item (the trick of `sums[mask ^ low]`), so every group costs one addition and the whole search is 2ⁿ steps.

````carousel

```python
# Split the numbers into two groups, either of which may be empty, with the
# two sums as close as possible. Try every group with a mask. The sum of a
# mask is the sum of the mask without its lowest item, plus that item, so
# every sum costs one addition.
def smallest_difference(numbers):
    n, total = len(numbers), sum(numbers)
    sums = [0] * (1 << n)
    best = total
    for mask in range(1, 1 << n):
        low = mask & -mask
        sums[mask] = sums[mask ^ low] + numbers[low.bit_length() - 1]
        best = min(best, abs(total - 2 * sums[mask]))
    return best


for numbers in ([1, 2, 3, 4], [3, 1, 4, 1, 5, 9, 2, 6], [8, 7, 6, 5, 4],
                [5, 5, 5], [100, 1, 1], [10]):
    print(numbers, "->", smallest_difference(numbers))
print("masks tried for 16 numbers:", 1 << 16)
```

```text
[1, 2, 3, 4] -> 0
[3, 1, 4, 1, 5, 9, 2, 6] -> 1
[8, 7, 6, 5, 4] -> 0
[5, 5, 5] -> 5
[100, 1, 1] -> 98
[10] -> 10
masks tried for 16 numbers: 65536
```

<!-- slide -->

```javascript
// Split the numbers into two groups, either of which may be empty, with the
// two sums as close as possible. Try every group with a mask. The sum of a
// mask is the sum of the mask without its lowest item, plus that item, so
// every sum costs one addition.
function smallestDifference(numbers) {
  const n = numbers.length;
  const total = numbers.reduce((a, b) => a + b, 0);
  const sums = new Array(1 << n).fill(0);
  let best = total;
  for (let mask = 1; mask < 1 << n; mask++) {
    const low = mask & -mask;
    sums[mask] = sums[mask ^ low] + numbers[31 - Math.clz32(low)];
    best = Math.min(best, Math.abs(total - 2 * sums[mask]));
  }
  return best;
}

const lists = [[1, 2, 3, 4], [3, 1, 4, 1, 5, 9, 2, 6], [8, 7, 6, 5, 4],
  [5, 5, 5], [100, 1, 1], [10]];
for (const numbers of lists) {
  console.log(`[${numbers.join(", ")}] ->`, smallestDifference(numbers));
}
console.log("masks tried for 16 numbers:", 1 << 16);
```

```text
[1, 2, 3, 4] -> 0
[3, 1, 4, 1, 5, 9, 2, 6] -> 1
[8, 7, 6, 5, 4] -> 0
[5, 5, 5] -> 5
[100, 1, 1] -> 98
[10] -> 10
masks tried for 16 numbers: 65536
```

````

For 1, 2, 3, 4 the groups {1, 4} and {2, 3} give 0. For 3, 1, 4, 1, 5, 9, 2, 6 the total is 31, which is odd, so no split is better than 1, and one exists. For 100, 1, 1 the best split puts the 100 alone: 98. For 16 numbers the loop makes 65,536 steps, which is instant, and for 40 it would make 2⁴⁰ and would not finish. Wikipedia's article on the subset sum problem, of which this is a close relative, says what happens beyond: a meet-in-the-middle method runs in O(2ⁿ/²) time but uses much more space, dynamic programming gives a pseudo-polynomial time (the program has its lectures on it later), and the problem is NP-complete, so no fast method is known for every case.

## Subsets of a subset

Sometimes the items are the 1 bits of a mask, and you need all the subsets of **that**. The loop for it is short: start with `sub = mask`, and repeat `sub = (sub - 1) & mask`. Subtracting 1 clears the lowest 1 bit and sets all the bits below it, and the `& mask` cuts the result back to the bits that are allowed, which gives the next smaller submask. The article on submask enumeration (cp-algorithms) says the loop visits each submask once, in decreasing order. Zero is the last one, so stop after it has been listed.

````carousel

```python
# The subsets of one subset: the masks whose 1 bits are among the 1 bits of
# `mask`. Start at mask itself, and keep taking 1 off and cutting back to
# mask with &: that is the next smaller submask each time, down to 0.
def submasks(mask):
    found = []
    sub = mask
    while True:
        found.append(sub)
        if sub == 0:
            return found
        sub = (sub - 1) & mask


print([format(s, "04b") for s in submasks(0b1011)])

# Every mask together with all of its submasks: 3**n pairs, not 4**n.
print("items  pairs  3**n")
for n in range(1, 9):
    pairs = sum(len(submasks(m)) for m in range(1 << n))
    print(f"{n:5} {pairs:6} {3**n:5}")
```

```text
['1011', '1010', '1001', '1000', '0011', '0010', '0001', '0000']
items  pairs  3**n
    1      3     3
    2      9     9
    3     27    27
    4     81    81
    5    243   243
    6    729   729
    7   2187  2187
    8   6561  6561
```

<!-- slide -->

```javascript
// The subsets of one subset: the masks whose 1 bits are among the 1 bits of
// `mask`. Start at mask itself, and keep taking 1 off and cutting back to
// mask with &: that is the next smaller submask each time, down to 0.
function submasks(mask) {
  const found = [];
  let sub = mask;
  while (true) {
    found.push(sub);
    if (sub === 0) return found;
    sub = (sub - 1) & mask;
  }
}

const bits = (s) => s.toString(2).padStart(4, "0");
const quoted = submasks(0b1011).map((s) => `'${bits(s)}'`);
console.log("[" + quoted.join(", ") + "]");

// Every mask together with all of its submasks: 3**n pairs, not 4**n.
console.log("items  pairs  3**n");
for (let n = 1; n <= 8; n++) {
  let pairs = 0;
  for (let m = 0; m < 1 << n; m++) pairs += submasks(m).length;
  const cells = [n, pairs, 3 ** n];
  const widths = [5, 6, 5];
  console.log(cells.map((c, i) => String(c).padStart(widths[i])).join(" "));
}
```

```text
['1011', '1010', '1001', '1000', '0011', '0010', '0001', '0000']
items  pairs  3**n
    1      3     3
    2      9     9
    3     27    27
    4     81    81
    5    243   243
    6    729   729
    7   2187  2187
    8   6561  6561
```

````

A mask with k bits has 2ᵏ submasks: 8 for `1011`. If you run the loop for **every** mask of n bits, the total number of (mask, submask) pairs is 3ⁿ, and the table shows it: 6,561 for 8 bits. The reason, from the same article, is that each bit has three states: not in the mask, in the mask but not in the submask, or in both. This is 3ⁿ and not 4ⁿ, which is why a search over "every set and every part of it" is possible for n of about 15 to 20.

## Which method?

| The question | Use |
|---|---|
| list or visit every subset, n up to about 20, with a way to cut a branch | take-or-leave recursion with an undo |
| every subset as a number, or an answer stored for each subset | a mask loop from 0 to 2ⁿ − 1 |
| something you can update when one item changes (a sum, a count) | the Gray order and a running value |
| the list has repeated items | choose how many copies of each different value |
| a sum, a count or a total over all subsets | ask how often each item is used: no listing |
| all subsets of a subset | `sub = (sub - 1) & mask` |
| n is 40 or more | not this lecture: meet in the middle, or dynamic programming |

## A recipe, extended

The recipe of the last two lectures was: say what the function takes and returns, write the base case, choose how the input shrinks, write the recurrence, solve it. Two more habits for subsets:

- **Count before you list.** 2ⁿ, C(n, k) or "each item is in half" often answers the question, and when it does not, the count says whether listing is possible (20 items yes, 40 no).
- **Check the clever way against the slow way.** A greedy rule or a formula for a small n can be tested against all the subsets, as the two problems above are. It takes ten lines and finds what a proof overlooks.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Collecting the subsets in a recursion | Add a **copy** of the taken list: `list(taken)` | Add `taken` itself: every entry becomes the same list, empty at the end |
| The take-or-leave recursion | Undo the take after the second call | Forgetting `pop`: the taken list grows with items from other branches |
| Repeated items | Choose a number of copies of each different value | Take or leave each copy: the same subset appears more than once |
| A mask in JavaScript | Keep n below 31 (`1 << 31` is negative) | A mask for 40 items |
| A sum over all subsets | Count each item's share: total × 2ⁿ⁻¹ | Listing 2ⁿ subsets to add them |
| Recounting each subset's sum | A running sum along the Gray order, or `sums[mask ^ low]` | Adding n items for each of 2ⁿ subsets |
| "Greedy works" | Test it against a mask search on small lists | A single hand example |
| Output size | Remember n × 2ⁿ⁻¹ items are written | Counting only the calls |

## Cheat sheet

| When you see | Think |
|---|---|
| "How many subsets" | 2ⁿ; with k items C(n, k); with repeats the product of (copies + 1) |
| "Generate all subsets" | take-or-leave recursion (with an undo) or a mask loop |
| "All subset sums" | `sums[mask] = sums[mask without its lowest bit] + that item`, or the Gray walk |
| "Sum of all subset sums" | total × 2ⁿ⁻¹ |
| "Subsets with repeated numbers" | a number of copies for each different value |
| "Split into two groups, closest sums" | masks for n up to about 16 to 20 |
| "Group of B with the largest difference" | sort; the B smallest or the B largest |
| "All submasks of m" | `s = (s - 1) & m` down to 0 |
| Which item changes at step k of the Gray walk | the lowest 1 bit of k |

```mermaid
flowchart TD
  Q["A question about<br>all subsets"] --> C{"Is a count or a<br>total enough?"}
  C -->|"yes"| F["Count: 2^n, C(n,k),<br>each item in half"]
  C -->|"no"| N{"How big is n?"}
  N -->|"about 20 or less"| H{"What do you need?"}
  N -->|"40 or more"| X["Another idea:<br>meet in the middle, DP"]
  H -->|"cut branches, search"| R["Take or leave,<br>with an undo"]
  H -->|"a number per subset"| M["Masks 0 to 2^n - 1"]
  H -->|"a running sum or count"| G["Gray order,<br>one item per step"]
```

## Real-world examples

- **Subset sum.** Deciding whether some subset of numbers adds up to a target is the subset sum problem. Wikipedia gives trying every subset as O(2ⁿ · n), a meet-in-the-middle method as O(2ⁿ/²) with more space, dynamic programming as pseudo-polynomial, and the problem as NP-complete.
- **Testing every combination of switches.** A program with n on-or-off settings has 2ⁿ configurations. Testing all of them is a subset enumeration, which is why it is done for a handful of settings and never for 40.
- **The Gray order in hardware.** A sensor that reads a Gray code can only be wrong by one step when it reads between two positions, because only one bit changes at a time, and the same property is what makes the walk above cheap.
- **Search with pruning.** Choosing items under a budget is a take-or-leave recursion that stops a branch as soon as the cost passes the budget. The next lecture does exactly this for sums of subsequences.

## Practice

### 1. Count them

How many subsets does a 6-item set have, and how many of each size, from 0 to 6?

<details>
<summary>Answer</summary>

2⁶ = **64** subsets. By size the counts are **1, 6, 15, 20, 15, 6, 1** (a row of Pascal's triangle), which add up to 64. For example, C(6, 2) = 6 × 5 / 2 = 15.

</details>

### 2. Count the calls

The take-or-leave recursion runs on 4 items. How many calls does it make, how many are waiting at once at most, how many subsets does it find, and how many items are in them all together?

<details>
<summary>Answer</summary>

**31** calls (2⁵ − 1), at most **5** waiting (n + 1), **16** subsets, and **32** items in all (4 × 2³). The table for 1 to 10 items shows the same row.

</details>

### 3. Masks by hand

The items are [a, b, c, d], with a as item 0. Which subset is mask 13? Which mask is {b, d}?

<details>
<summary>Answer</summary>

13 is 1101 in binary: bits 0, 2 and 3 are set, so the subset is **{a, c, d}**. {b, d} is bits 1 and 3: 2 + 8 = **10**, which is 1010.

</details>

### 4. Repeats

How many different subsets does [5, 5, 5, 7, 7] have, and how many take-or-leave subsets are there?

<details>
<summary>Answer</summary>

For each different value, the number of copies to take is from 0 to its count: 5 has 3 copies (4 choices) and 7 has 2 copies (3 choices), so 4 × 3 = **12** different subsets, against 2⁵ = **32** take-or-leave subsets.

</details>

### 5. The Gray walk

Which items change at steps 1 to 7 of the Gray walk over three items? Which step first changes item 3 (the fourth item) when there are four items?

<details>
<summary>Answer</summary>

The item at step k is the number of zeros at the end of k: for k = 1 to 7 it is **0, 1, 0, 2, 0, 1, 0**, as the program printed. Item 3 first changes when k has three zeros at the end and nothing lower: k = 8 (1000), so **step 8**, and again at step 24.

</details>

### 6. The sum of all subset sums

What is the sum of the sums of all the subsets of [2, 3, 5]? Check by listing.

<details>
<summary>Answer</summary>

The total is 10 and each item is in 2² = 4 of the 8 subsets: 10 × 4 = **40**. By listing, the subset sums are 0, 2, 3, 5, 5, 7, 8 and 10, and 0 + 2 + 3 + 5 + 5 + 7 + 8 + 10 = 40.

</details>

### 7. Maximum difference

Split [4, 1, 7, 2] into a group of 2 and a group of 2 with the sums as far apart as possible.

<details>
<summary>Answer</summary>

Sorted: 1, 2, 4, 7; the total is 14. The two smallest add to 3 and the two biggest to 11: |6 − 14| = 8 and |22 − 14| = 8. The answer is **8**: for example {1, 2} against {4, 7}, 3 against 11.

</details>

### 8. Optimal partitioning

Split [7, 3, 2, 5, 8] into two groups with the sums as close as possible. What is the smallest difference?

<details>
<summary>Answer</summary>

The total is 25, which is odd, so the difference cannot be 0: it is at least 1. {7, 5} adds to 12 and {3, 2, 8} to 13, so the answer is **1**.

</details>

## Project: a subset lab

1. Write the take-or-leave recursion with a target sum and a cut: do not call on if the sum so far is already over the target (for positive numbers). Count the calls for 20 numbers and a small target, and compare with the 2²¹ − 1 of the full tree.
2. Count the subsets of 20 numbers whose sum is exactly a target, with the Gray walk, one addition or subtraction per subset. Check it against the recursion for n up to 15.
3. Write a recursion that lists only the subsets of size k (the combinations). Check that it makes C(n, k) of them for n up to 12, and that adding the sizes gives 2ⁿ.
4. For the items 1 to n, count the subsets with an even sum for n = 1 to 12. What do you see, and can you prove it with the contribution idea or with one item set aside?
5. Make the repeated-items function work with the take-or-leave recursion on a sorted list, by skipping an item equal to the one before it when that one was left out. Check that it matches the copies version.
6. A challenge: for 36 numbers, a mask loop is too slow. Split them into two halves of 18, list the sums of each half, and look for a pair that adds to the target with a sorted list or a set. Count the steps.

## Interview questions

> [!interview] "Generate all subsets of a list."
> For each item, either leave it out or take it, and recurse on the next item; at the end of the list, record a **copy** of what was taken, and remove the item you took after the second call. That makes 2ⁿ⁺¹ − 1 calls, n + 1 deep, and 2ⁿ subsets, and the copying costs O(n · 2ⁿ) in all. Without recursion, count a mask from 0 to 2ⁿ − 1 and read bit i as "item i is in".

> [!interview] "Generate all the different subsets of a list with repeated numbers."
> Take-or-leave on each copy lists the same subset more than once. Sort and skip an item equal to the previous one when the previous one was left out, or go through the different values and choose how many copies of each to take, from none to all: the number of different subsets is the product of (copies + 1).

> [!interview] "Find the sum of all subset sums of n numbers."
> Do not list them. Each number is in exactly half of the subsets, 2ⁿ⁻¹ of the 2ⁿ, so the answer is (the sum of the numbers) × 2ⁿ⁻¹, in O(n). The same counting-by-contribution gives the sum of all subarray sums: item i is in (i + 1)(n − i) subarrays.

> [!interview] "Split an array into two groups with the sums as close as possible."
> For n up to about 20, try every subset with a mask, computing each sum from a smaller one with one addition (O(2ⁿ)), and keep the smallest |total − 2 × sum|. For larger n the sums are bounded and dynamic programming does it, and meet in the middle is the other way out. Say that the problem is NP-complete in general.

> [!interview] "How can you visit all the subsets so that each step changes one item?"
> Use the Gray code: the mask at step k is k xor (k shifted right by one), and the item that changes at step k is the lowest 1 bit of k. A running sum, count or other value then needs one update per subset instead of a recount.

## Quiz

1. How many subsets does a set of 5 items have?
   - A) 10
   - B) 25
   - C) 32
   - D) 120
2. The take-or-leave recursion runs on 5 items. How many calls does it make?
   - A) 32
   - B) 63
   - C) 31
   - D) 5
3. The items are [a, b, c, d], with a as item 0. Which subset is the mask 11 (1011 in binary)?
   - A) {a, b, d}
   - B) {b, c, d}
   - C) {a, c, d}
   - D) {a, b, c}
4. How many different subsets does [4, 4, 4, 6] have?
   - A) 16
   - B) 8
   - C) 4
   - D) 5
5. Which item changes at step 12 of the Gray walk over 4 items? (12 is 1100 in binary.)
   - A) item 0
   - B) item 1
   - C) item 2
   - D) item 3
6. What is the sum of all the subset sums of [1, 2, 3, 4]?
   - A) 10
   - B) 40
   - C) 80
   - D) 160

<details>
<summary>Show Answer Key</summary>

1. **C**: 2⁵ = 32, each of the 5 items being in or out.
2. **B**: 2⁶ − 1 = 63 calls (32 leaves and 31 inner calls).
3. **A**: 1011 has bits 0, 1 and 3 set: a, b and d.
4. **B**: the 4 has 3 copies (4 choices) and the 6 has 1 copy (2 choices): 4 × 2 = 8, against 16 take-or-leave subsets.
5. **C**: 1100 has two zeros at the end, so item 2.
6. **C**: the total is 10 and each item is in 2³ = 8 subsets: 10 × 8 = 80.

</details>

For more practice, take the full quiz set [Subsets, masks and the Gray order](/practice/quiz/subsets-masks-and-the-gray-order/) (16 questions).

## Glossary

- **Subset:** some, none or all of the items of a set, in any order. A set of n items has 2ⁿ of them.
- **Power set:** the set of all the subsets of a set.
- **Take-or-leave (include-exclude):** deciding about one item at a time, to leave it out or to take it, and recursing on the rest.
- **Backtracking:** making a choice, going on, and undoing the choice when the call returns so the next choice starts clean.
- **Mask:** a number whose bit i says that item i is in the subset.
- **Gray order:** a way of visiting all the masks so that neighbours differ in exactly one bit; the item that changes at step k is the lowest 1 bit of k.
- **Running sum:** a total that is updated by one addition or subtraction when one item enters or leaves.
- **Submask:** a mask whose 1 bits are among the 1 bits of another mask, that is, a subset of a subset.
- **Contribution:** how many times an item is counted in a total over all subsets (2ⁿ⁻¹), or over all subarrays ((i + 1)(n − i)).
- **Meet in the middle:** splitting the items into two halves, listing the subsets of each and combining them, which turns about 2ⁿ into about 2ⁿ/².

## Practice problems for this lecture

The problem map sets 3 coding problems for this lecture's day. One is already on the site; the other two are new:

| Problem | Level | |
|---|---|---|
| Sum of All Subarrays: the sum of every subarray's sum, by each item's contribution | Beginner | [Solve it now](/practice/code/sum-of-all-subarrays/) |
| Maximum Difference: a group of B and a group of the rest with the sums as far apart as possible | Beginner | [Solve it now](/practice/code/maximum-difference/) |
| Optimal Partitioning: two groups with the sums as close as possible | Intermediate | [Solve it now](/practice/code/optimal-partitioning/) |

The tests check the answers, not the method. For Maximum Difference, write the greedy rule and, to be sure of it, the mask search on the side. For Optimal Partitioning, a mask for every group is the way. The earlier problem [Subsets](/practice/code/subsets/), from the lecture on bit masks, lists them by recursion and by masks. For a practice quiz on counting, masks and the Gray order, take [Subsets, masks and the Gray order](/practice/quiz/subsets-masks-and-the-gray-order/) (16 questions).

## Go deeper on the site

- [Recursion 3](../08-recursion-3/README.md): recurrences, the levels of a recursion tree, and the Tower of Hanoi, whose disk rule is the Gray walk's
- [Recursion 2](../07-recursion-2/README.md): the Gray code and the six shapes of recursion
- [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md): masks as subsets, and the lowest set bit
- [Subarrays](../../02-problem-solving-foundations-1/07-subarrays/README.md): the other family of "all the pieces", and its counts
- [Subsequences](../10-subsequences/README.md): the next lecture, take-or-leave with a target
- The [problem map](/practice/problem-map/#lecture-25): this lecture's place in the program

## Further reading & sources

- [Power set](https://en.wikipedia.org/wiki/Power_set) (Wikipedia) - the set of all subsets of a set, 2ⁿ of them for n elements, the correspondence of each subset with a choice of 0 or 1 for every element and with the binary numbers 0 to 2ⁿ − 1, and the count of the subsets of each size.
- [Subset sum problem](https://en.wikipedia.org/wiki/Subset_sum_problem) (Wikipedia) - brute force over the subsets in O(2ⁿ · n), meet in the middle in O(2ⁿ/²) with more space, pseudo-polynomial dynamic programming, and NP-completeness.
- [Enumerating submasks of a bitmask](https://cp-algorithms.com/algebra/all-submasks.html) (cp-algorithms) - the loop `s = (s - 1) & m`, each submask once in descending order, and the 3ⁿ total over all masks with its two proofs.
- [Tower of Hanoi](https://en.wikipedia.org/wiki/Tower_of_Hanoi) (Wikipedia) - the bit that changes at each move is the disk that moves, which is the rule of the Gray walk.
- [Gray code](https://en.wikipedia.org/wiki/Gray_code) (Wikipedia) - the reflected binary code and its one-bit-at-a-time property.

## Next
