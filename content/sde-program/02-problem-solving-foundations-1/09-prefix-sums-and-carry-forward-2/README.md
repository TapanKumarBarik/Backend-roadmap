# Prefix Sums and Carry Forward 2

<!-- hero: prefix -->
**Track 02: Problem Solving Foundations 1 · Lecture 12 of 182 · Day 13** · Prerequisites: [Prefix Sums and Carry Forward 1](../08-prefix-sums-and-carry-forward-1/README.md) (lecture 11): prefix arrays, P[r + 1] - P[l] and carrying a value forward; [Bit Manipulation 2](../03-bit-manipulation-2/README.md) (lecture 6): XOR and why x ^ x = 0

> [!sixty]
> 1. **Ask what each position needs to know.** About the left, the right or both, and carry exactly that: from the left, from the right, or from both.
> 2. **A range is a pair of prefixes.** `P[l]` and `P[r + 1]` describe `a[l..r]`, so a question about a range becomes a question about two prefixes.
> 3. **Even and odd positions get their own prefix sums.** Removing one item flips the parity of everything after it, so the two sums swap sides there.
> 4. **Every window of k items costs O(n) in all.** Use `P[i + k] - P[i]`, or slide: add the new item and subtract the old one.
> 5. **Pair up prefixes with the same remainder.** A subarray's sum is divisible by *k* exactly when its two prefixes leave the same remainder; for even sums, the same parity.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/09-prefix-sums-and-carry-forward-2.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

Lecture 11 built one prefix array and carried one value forward. Real problems need more: a value carried from the **right**, information from both sides of an index at once, sums split by **even and odd** positions, several prefix arrays side by side, windows of a **fixed length**, and finally prefix sums used to **count** subarrays instead of adding them up. Each is a small step from the last lecture, and together they cover a large share of array interview questions.

After this lecture you will be able to:

- carry a value from the right (a suffix) and find the leaders of an array in one pass
- combine a prefix and a suffix to answer a question about both sides of every index
- keep separate prefix sums for even and odd positions, and handle what happens when an item is removed
- build several prefix arrays in one pass (XOR, counts) and answer each range from them
- compute the sum of every window of k items in O(n), by prefix sums or by sliding
- count subarrays with a property by pairing up prefix sums
- find the closest pair of values by sorting first and comparing neighbours

> [!key] Ask what each position needs to know: about the left, about the right, or about both, and carry exactly that, from the left, from the right, or both. A range a[l..r] is described by two prefixes, P[l] and P[r + 1], so a question about the range becomes a question about a **pair of prefixes**. Counting the right pairs counts the subarrays without listing them.

## A puzzle: which towers see the sea?

Picture a row of towers along a beach road, with the sea at the right-hand end. A top-floor flat has a sea view only if every tower between it and the sea is shorter. Which towers have a view?

The obvious method stands on each roof and looks towards the sea, checking every tower on the way: O(n) per tower, O(n²) for the row. Now walk the other way, starting at the beach. The first tower always sees the sea. Each tower after it sees the sea exactly when it is taller than the tallest tower met so far, and that is one number to remember. One walk, O(n).

That is this lecture in miniature. Lecture 11 carried values **forward**. This one carries them backwards too, then in both directions at once, split by position, over windows, and into counting.

## Carrying from the right

The towers that see the sea are the **leaders** of the array: items strictly greater than every item to their right. Each tower needs to know about everything on its right, so walk from the right and carry the tallest seen so far.

<!-- play: leaders -->

````carousel

```python
# Towers in a row, the sea to the right. A tower sees the sea if it is
# taller than every tower to its right: a "leader" of the array.
h = [4, 7, 3, 6, 2, 5, 1]

def leaders_brute(h):              # O(n^2): look right from every tower
    out, steps = [], 0
    for i in range(len(h)):
        ok = True
        for j in range(i + 1, len(h)):
            steps += 1
            if h[j] >= h[i]:
                ok = False
                break
        if ok:
            out.append(h[i])
    return out, steps

def leaders(h):                    # O(n): carry the tallest from the right
    out, tallest = [], float("-inf")
    for i in range(len(h) - 1, -1, -1):
        if h[i] > tallest:
            out.append(h[i])
            tallest = h[i]
        print(f"  i = {i}: height {h[i]}, tallest from here to the end"
              f" {tallest}")
    return out[::-1], len(h)       # found right to left: reverse

fast = leaders(h)
print("carry from the right:", fast)
print("brute force:         ", leaders_brute(h))
```

```text
  i = 6: height 1, tallest from here to the end 1
  i = 5: height 5, tallest from here to the end 5
  i = 4: height 2, tallest from here to the end 5
  i = 3: height 6, tallest from here to the end 6
  i = 2: height 3, tallest from here to the end 6
  i = 1: height 7, tallest from here to the end 7
  i = 0: height 4, tallest from here to the end 7
carry from the right: ([7, 6, 5, 1], 7)
brute force:          ([7, 6, 5, 1], 12)
```

<!-- slide -->

```javascript
// Towers in a row, the sea to the right. A tower sees the sea if it is
// taller than every tower to its right: a "leader" of the array.
const h = [4, 7, 3, 6, 2, 5, 1];
const show = ([xs, steps]) => `([${xs.join(", ")}], ${steps})`;

function leadersBrute(h) {         // O(n^2): look right from every tower
  const out = [];
  let steps = 0;
  for (let i = 0; i < h.length; i++) {
    let ok = true;
    for (let j = i + 1; j < h.length; j++) {
      steps += 1;
      if (h[j] >= h[i]) { ok = false; break; }
    }
    if (ok) out.push(h[i]);
  }
  return [out, steps];
}

function leaders(h) {              // O(n): carry the tallest from the right
  const out = [];
  let tallest = -Infinity;
  for (let i = h.length - 1; i >= 0; i--) {
    if (h[i] > tallest) { out.push(h[i]); tallest = h[i]; }
    console.log(`  i = ${i}: height ${h[i]}, tallest from here to the end` +
      ` ${tallest}`);
  }
  return [out.reverse(), h.length]; // found right to left: reverse
}

const fast = leaders(h);
console.log("carry from the right:", show(fast));
console.log("brute force:         ", show(leadersBrute(h)));
```

```text
  i = 6: height 1, tallest from here to the end 1
  i = 5: height 5, tallest from here to the end 5
  i = 4: height 2, tallest from here to the end 5
  i = 3: height 6, tallest from here to the end 6
  i = 2: height 3, tallest from here to the end 6
  i = 1: height 7, tallest from here to the end 7
  i = 0: height 4, tallest from here to the end 7
carry from the right: ([7, 6, 5, 1], 7)
brute force:          ([7, 6, 5, 1], 12)
```

````

The carried value is a **suffix maximum**: the largest of a[i..n - 1]. Walking from the right gives the leaders in reverse, so reverse the list once at the end, which is cheaper than inserting at the front each time (lecture 9). The last item is always a leader, since nothing is to its right. Decide what "taller" means before writing code: with `>`, a tower as tall as one nearer the sea has no view; with `>=` it does.

## Prefix and suffix together

Some questions need both sides of each index at once. "Buy a share once and sell it later: what is the best profit?" For each selling day you need the cheapest price **before** it. For each buying day you need the dearest price **after** it. Either one alone is enough, carried in one pass, and the two arrays together show the same answer.

````carousel

```python
# Buy once, sell later: the best profit. Carry the cheapest price so far;
# selling today earns today's price minus that minimum.
prices = [9, 4, 6, 2, 7, 5, 8]
cheapest, best = prices[0], 0
for day, p in enumerate(prices):
    cheapest = min(cheapest, p)
    best = max(best, p - cheapest)
    print(f"  day {day}: price {p}, cheapest so far {cheapest},"
          f" best profit {best}")

# The same with two arrays: the minimum from the left (a prefix) and
# the maximum from the right (a suffix). Best = max of right - left.
n = len(prices)
left_min, right_max = prices[:], prices[:]
for i in range(1, n):
    left_min[i] = min(left_min[i - 1], prices[i])
for i in range(n - 2, -1, -1):
    right_max[i] = max(right_max[i + 1], prices[i])
print("left_min: ", left_min)
print("right_max:", right_max)
print("best:", max(right_max[i] - left_min[i] for i in range(n)))
```

```text
  day 0: price 9, cheapest so far 9, best profit 0
  day 1: price 4, cheapest so far 4, best profit 0
  day 2: price 6, cheapest so far 4, best profit 2
  day 3: price 2, cheapest so far 2, best profit 2
  day 4: price 7, cheapest so far 2, best profit 5
  day 5: price 5, cheapest so far 2, best profit 5
  day 6: price 8, cheapest so far 2, best profit 6
left_min:  [9, 4, 4, 2, 2, 2, 2]
right_max: [9, 8, 8, 8, 8, 8, 8]
best: 6
```

<!-- slide -->

```javascript
// Buy once, sell later: the best profit. Carry the cheapest price so far;
// selling today earns today's price minus that minimum.
const prices = [9, 4, 6, 2, 7, 5, 8];
let cheapest = prices[0], best = 0;
prices.forEach((p, day) => {
  cheapest = Math.min(cheapest, p);
  best = Math.max(best, p - cheapest);
  console.log(`  day ${day}: price ${p}, cheapest so far ${cheapest},` +
    ` best profit ${best}`);
});

// The same with two arrays: the minimum from the left (a prefix) and
// the maximum from the right (a suffix). Best = max of right - left.
const n = prices.length;
const leftMin = prices.slice(), rightMax = prices.slice();
for (let i = 1; i < n; i++) {
  leftMin[i] = Math.min(leftMin[i - 1], prices[i]);
}
for (let i = n - 2; i >= 0; i--) {
  rightMax[i] = Math.max(rightMax[i + 1], prices[i]);
}
console.log("left_min: ", "[" + leftMin.join(", ") + "]");
console.log("right_max:", "[" + rightMax.join(", ") + "]");
console.log("best:", Math.max(...rightMax.map((x, i) => x - leftMin[i])));
```

```text
  day 0: price 9, cheapest so far 9, best profit 0
  day 1: price 4, cheapest so far 4, best profit 0
  day 2: price 6, cheapest so far 4, best profit 2
  day 3: price 2, cheapest so far 2, best profit 2
  day 4: price 7, cheapest so far 2, best profit 5
  day 5: price 5, cheapest so far 2, best profit 5
  day 6: price 8, cheapest so far 2, best profit 6
left_min:  [9, 4, 4, 2, 2, 2, 2]
right_max: [9, 8, 8, 8, 8, 8, 8]
best: 6
```

````

The pattern is general: build `left[i]` from the left, `right[i]` from the right, and combine them at every index.

| Question at index i | From the left | From the right | Combine |
|---|---|---|---|
| Best profit selling on day i | cheapest price so far | | price - cheapest |
| Product of everything except a[i] | product of a[0..i - 1] | product of a[i + 1..n - 1] | multiply |
| Water trapped above bar i (lecture 31) | tallest bar to the left | tallest bar to the right | min of the two - height |
| Is a[i] a leader? | | largest item to the right | a[i] > it |

> [!note] When one direction is enough, carry a variable instead of building an array: O(1) extra space instead of O(n). Build both arrays when the combination at index i needs both sides at once and they cannot be computed in the same walk.

## Even and odd positions

A **special index** is one whose removal leaves a list where the items at even positions and the items at odd positions add up to the same. Removing a[i] changes nothing before i, but every item **after** i moves one place left, so its position flips: even becomes odd and odd becomes even.

```mermaid
flowchart LR
  B["before i<br>positions unchanged<br>even stays even"] --> X["a[i]<br>removed"]
  X --> A["after i<br>every item moves left by one<br>even becomes odd, odd becomes even"]
```

So keep two prefix arrays, E over the even positions and O over the odd ones. After removing a[i]:

- even sum = (evens before i) + (odds after i) = E[i] + (O[n] - O[i + 1])
- odd sum = (odds before i) + (evens after i) = O[i] + (E[n] - E[i + 1])

````carousel

```python
# Special index: remove a[i]; do the even positions and the odd positions
# of what is left add up to the same? Everything after i shifts left by
# one, so its even positions become odd ones, and the other way round.
a = [2, 4, 1, 3, 5, 2, 1]
n = len(a)
E, O = [0], [0]                    # prefix sums over even / odd indexes
for i, x in enumerate(a):
    E.append(E[-1] + (x if i % 2 == 0 else 0))
    O.append(O[-1] + (x if i % 2 == 1 else 0))
print("E =", E)
print("O =", O)

found = []
for i in range(n):
    even = E[i] + (O[n] - O[i + 1])  # evens before i + odds after (shifted)
    odd = O[i] + (E[n] - E[i + 1])   # odds before i + evens after
    mark = "  <- special" if even == odd else ""
    print(f"  remove a[{i}] = {a[i]}: even sum {even}, odd sum {odd}"
          + mark)
    if even == odd:
        found.append(i)

def brute(a):                      # O(n^2): rebuild the list every time
    out = []
    for i in range(len(a)):
        b = a[:i] + a[i + 1:]
        if sum(b[0::2]) == sum(b[1::2]):
            out.append(i)
    return out

print("special indexes:", found, " brute force:", brute(a))
```

```text
E = [0, 2, 2, 3, 3, 8, 8, 9]
O = [0, 0, 4, 4, 7, 7, 9, 9]
  remove a[0] = 2: even sum 9, odd sum 7
  remove a[1] = 4: even sum 7, odd sum 7  <- special
  remove a[2] = 1: even sum 7, odd sum 10
  remove a[3] = 3: even sum 5, odd sum 10
  remove a[4] = 5: even sum 5, odd sum 8
  remove a[5] = 2: even sum 8, odd sum 8  <- special
  remove a[6] = 1: even sum 8, odd sum 9
special indexes: [1, 5]  brute force: [1, 5]
```

<!-- slide -->

```javascript
// Special index: remove a[i]; do the even positions and the odd positions
// of what is left add up to the same? Everything after i shifts left by
// one, so its even positions become odd ones, and the other way round.
const a = [2, 4, 1, 3, 5, 2, 1];
const n = a.length;
const E = [0], O = [0];            // prefix sums over even / odd indexes
a.forEach((x, i) => {
  E.push(E[E.length - 1] + (i % 2 === 0 ? x : 0));
  O.push(O[O.length - 1] + (i % 2 === 1 ? x : 0));
});
console.log("E =", "[" + E.join(", ") + "]");
console.log("O =", "[" + O.join(", ") + "]");

const found = [];
for (let i = 0; i < n; i++) {
  const even = E[i] + (O[n] - O[i + 1]); // evens before + odds after
  const odd = O[i] + (E[n] - E[i + 1]);  // odds before + evens after
  const mark = even === odd ? "  <- special" : "";
  console.log(`  remove a[${i}] = ${a[i]}: even sum ${even},` +
    ` odd sum ${odd}` + mark);
  if (even === odd) found.push(i);
}

function brute(a) {                // O(n^2): rebuild the list every time
  const out = [];
  for (let i = 0; i < a.length; i++) {
    const b = [...a.slice(0, i), ...a.slice(i + 1)];
    let ev = 0, od = 0;
    b.forEach((x, j) => { if (j % 2 === 0) ev += x; else od += x; });
    if (ev === od) out.push(i);
  }
  return out;
}

console.log("special indexes:", "[" + found.join(", ") + "]",
  " brute force:", "[" + brute(a).join(", ") + "]");
```

```text
E = [0, 2, 2, 3, 3, 8, 8, 9]
O = [0, 0, 4, 4, 7, 7, 9, 9]
  remove a[0] = 2: even sum 9, odd sum 7
  remove a[1] = 4: even sum 7, odd sum 7  <- special
  remove a[2] = 1: even sum 7, odd sum 10
  remove a[3] = 3: even sum 5, odd sum 10
  remove a[4] = 5: even sum 5, odd sum 8
  remove a[5] = 2: even sum 8, odd sum 8  <- special
  remove a[6] = 1: even sum 8, odd sum 9
special indexes: [1, 5]  brute force: [1, 5]
```

````

Each index costs O(1), so all of them cost O(n), against O(n²) for removing each item and adding up the rest again. The brute force is still worth keeping: it is short, obviously right, and it checked the fast version above.

## Several prefix arrays at once

One pass can build as many prefix arrays as a question needs. A row of switches (1 = on, 0 = off) asks two things about any range: is an odd number of them on, and how many are off? The first is a XOR, which undoes itself (x ^ x = 0, lecture 6), so X[r + 1] ^ X[l] removes the first l items just as subtraction does for sums. The second is a count.

````carousel

```python
# A row of switches, 1 = on, 0 = off. For a range l..r: is an odd number
# of them on (their XOR), and how many are off? Two prefix arrays.
bits = [1, 0, 0, 1, 1, 0, 1]
X, Z = [0], [0]                    # prefix XOR, prefix count of zeros
for b in bits:
    X.append(X[-1] ^ b)
    Z.append(Z[-1] + (1 if b == 0 else 0))
print("X =", X)
print("Z =", Z)
for l, r in [(0, 6), (0, 4), (1, 2), (3, 6)]:
    xor = X[r + 1] ^ X[l]          # XOR undoes XOR, like - undoes +
    zeros = Z[r + 1] - Z[l]
    print(f"bits[{l}..{r}] = {bits[l:r + 1]}: xor {xor}, zeros {zeros}")
```

```text
X = [0, 1, 1, 1, 0, 1, 1, 0]
Z = [0, 0, 1, 2, 2, 2, 3, 3]
bits[0..6] = [1, 0, 0, 1, 1, 0, 1]: xor 0, zeros 3
bits[0..4] = [1, 0, 0, 1, 1]: xor 1, zeros 2
bits[1..2] = [0, 0]: xor 0, zeros 2
bits[3..6] = [1, 1, 0, 1]: xor 1, zeros 1
```

<!-- slide -->

```javascript
// A row of switches, 1 = on, 0 = off. For a range l..r: is an odd number
// of them on (their XOR), and how many are off? Two prefix arrays.
const bits = [1, 0, 0, 1, 1, 0, 1];
const X = [0], Z = [0];            // prefix XOR, prefix count of zeros
for (const b of bits) {
  X.push(X[X.length - 1] ^ b);
  Z.push(Z[Z.length - 1] + (b === 0 ? 1 : 0));
}
console.log("X =", "[" + X.join(", ") + "]");
console.log("Z =", "[" + Z.join(", ") + "]");
for (const [l, r] of [[0, 6], [0, 4], [1, 2], [3, 6]]) {
  const xor = X[r + 1] ^ X[l];     // XOR undoes XOR, like - undoes +
  const zeros = Z[r + 1] - Z[l];
  const part = "[" + bits.slice(l, r + 1).join(", ") + "]";
  console.log(`bits[${l}..${r}] = ${part}: xor ${xor}, zeros ${zeros}`);
}
```

```text
X = [0, 1, 1, 1, 0, 1, 1, 0]
Z = [0, 0, 1, 2, 2, 2, 3, 3]
bits[0..6] = [1, 0, 0, 1, 1, 0, 1]: xor 0, zeros 3
bits[0..4] = [1, 0, 0, 1, 1]: xor 1, zeros 2
bits[1..2] = [0, 0]: xor 0, zeros 2
bits[3..6] = [1, 1, 0, 1]: xor 1, zeros 1
```

````

Whatever the question, the recipe is the same: decide which running values answer it, build them together in one pass, and answer each range from two entries of each array.

## Windows of a fixed length

Many questions are about every subarray of exactly k items: moving averages, the busiest hour, the quietest week. There are n - k + 1 such **windows**. Adding each one up from scratch costs O(k), so O(n × k) in all. Two O(n) methods:

- **Prefix sums:** the window starting at i has sum P[i + k] - P[i].
- **Sliding:** keep the current window's sum; moving one step right adds the item that comes in and takes away the one that leaves.

**Predict the next sum.** Start with [5, 2, 8]. The sum is 15. When 5 leaves and 1 enters, what will the meter show? Step forward to check. Then change the window length to 4 and find the smallest sum before revealing the answer.

<details>
<summary>Check both predictions</summary>

The next sum is 15 − 5 + 1 = 11. With four items the sums are 16, 12, 19, 14 and 17. The smallest belongs to [2, 8, 1, 1], starting at index 1. Every window has the same length, so the smallest sum also gives the smallest average.

</details>

[Try Subarray with Least Average](/practice/code/subarray-with-least-average/). Keep the earliest start when two sums tie. Should you update the best index on a strict improvement or on equality too?

<!-- play: sliding-window -->

````carousel

```python
# Every window of k items: its sum from prefix sums, or by sliding: add
# the item that comes in, take away the item that leaves.
a = [5, 2, 8, 1, 1, 9, 3, 4]
k = 3
P = [0]
for x in a:
    P.append(P[-1] + x)
by_prefix = [P[i + k] - P[i] for i in range(len(a) - k + 1)]

window = sum(a[:k])                # the first window, added up once
by_sliding = [window]
for i in range(k, len(a)):
    window += a[i] - a[i - k]      # a[i] comes in, a[i - k] leaves
    by_sliding.append(window)
print("window sums, prefix: ", by_prefix)
print("window sums, sliding:", by_sliding)

# The least average of k items is the least sum: no division needed.
start = by_sliding.index(min(by_sliding))
print(f"least average: start {start}, {a[start:start + k]},"
      f" sum {by_sliding[start]}, average {by_sliding[start] / k:.2f}")
```

```text
window sums, prefix:  [15, 11, 10, 11, 13, 16]
window sums, sliding: [15, 11, 10, 11, 13, 16]
least average: start 2, [8, 1, 1], sum 10, average 3.33
```

<!-- slide -->

```javascript
// Every window of k items: its sum from prefix sums, or by sliding: add
// the item that comes in, take away the item that leaves.
const a = [5, 2, 8, 1, 1, 9, 3, 4];
const k = 3;
const P = [0];
for (const x of a) P.push(P[P.length - 1] + x);
const byPrefix = [];
for (let i = 0; i + k <= a.length; i++) byPrefix.push(P[i + k] - P[i]);

let window = a.slice(0, k).reduce((s, x) => s + x, 0); // first window
const bySliding = [window];
for (let i = k; i < a.length; i++) {
  window += a[i] - a[i - k];       // a[i] comes in, a[i - k] leaves
  bySliding.push(window);
}
console.log("window sums, prefix: ", "[" + byPrefix.join(", ") + "]");
console.log("window sums, sliding:", "[" + bySliding.join(", ") + "]");

// The least average of k items is the least sum: no division needed.
const start = bySliding.indexOf(Math.min(...bySliding));
const part = "[" + a.slice(start, start + k).join(", ") + "]";
console.log(`least average: start ${start}, ${part},` +
  ` sum ${bySliding[start]}, average ${(bySliding[start] / k).toFixed(2)}`);
```

```text
window sums, prefix:  [15, 11, 10, 11, 13, 16]
window sums, sliding: [15, 11, 10, 11, 13, 16]
least average: start 2, [8, 1, 1], sum 10, average 3.33
```

````

Both give the same sums. Sliding needs only O(1) extra space and works on a stream that arrives one item at a time; prefix sums also answer windows of other lengths later. To find the least **average** of k items, look for the least **sum**: k is the same for every window, so dividing changes nothing but adds floating-point error. Ties need a rule; "the first one" is the usual choice.

> [!pitfall] Sliding works for sums, counts and XOR, which can take an item away. A sliding **maximum** cannot: when the largest item leaves the window, the new maximum is unknown. That needs a double-ended queue, a later topic. Recomputing the maximum of each window is O(n × k).

## Counting subarrays by pairing prefixes

Lecture 10 counted subarrays by grouping them by their end. Prefix sums give a second way. Every subarray a[l..r] is described by **two prefixes**, P[l] and P[r + 1], with l < r + 1. So a question about the subarray's sum is a question about a pair of prefixes:

- the sum is **even** exactly when P[r + 1] and P[l] have the same parity;
- the sum is **divisible by k** exactly when they leave the same remainder mod k;
- the sum is **exactly t** exactly when P[l] = P[r + 1] - t.

Count the prefixes in each group, and every pair inside a group is one subarray. A group of c prefixes gives c(c - 1)/2 pairs.

<!-- play: prefix-pairs -->

````carousel

```python
# Count the subarrays with an even sum. sum(a[l..r]) = P[r + 1] - P[l],
# and a difference is even exactly when both prefixes have the same
# parity. So count the even and the odd prefixes, and pair them up.
a = [4, -1, 2, 5, -3, 1, 6]
P = [0]
for x in a:
    P.append(P[-1] + x)
count = [0, 0]                     # how many prefixes are even, odd
for p in P:
    count[p % 2] += 1              # Python: p % 2 is 0 or 1, even if p < 0
print("P =", P, " even, odd prefixes:", count)

e, o = count
pairs = e * (e - 1) // 2 + o * (o - 1) // 2
brute = sum(1 for i in range(len(a)) for j in range(i, len(a))
            if sum(a[i:j + 1]) % 2 == 0)
print("even-sum subarrays:", pairs, " brute force:", brute)
```

```text
P = [0, 4, 3, 5, 10, 7, 8, 14]  even, odd prefixes: [5, 3]
even-sum subarrays: 13  brute force: 13
```

<!-- slide -->

```javascript
// Count the subarrays with an even sum. sum(a[l..r]) = P[r + 1] - P[l],
// and a difference is even exactly when both prefixes have the same
// parity. So count the even and the odd prefixes, and pair them up.
const a = [4, -1, 2, 5, -3, 1, 6];
const P = [0];
for (const x of a) P.push(P[P.length - 1] + x);
const count = [0, 0];              // how many prefixes are even, odd
for (const p of P) {
  count[((p % 2) + 2) % 2] += 1;   // JS: -3 % 2 is -1, so shift it to 1
}
console.log("P =", "[" + P.join(", ") + "]",
  " even, odd prefixes:", "[" + count.join(", ") + "]");

const [e, o] = count;
const pairs = (e * (e - 1)) / 2 + (o * (o - 1)) / 2;
let brute = 0;
for (let i = 0; i < a.length; i++) {
  let s = 0;
  for (let j = i; j < a.length; j++) {
    s += a[j];
    if (s % 2 === 0) brute += 1;   // -2 % 2 is -0, which === 0
  }
}
console.log("even-sum subarrays:", pairs, " brute force:", brute);
```

```text
P = [0, 4, 3, 5, 10, 7, 8, 14]  even, odd prefixes: [5, 3]
even-sum subarrays: 13  brute force: 13
```

````

Eight prefixes (including P[0] = 0) split into 5 even and 3 odd ones: 5 × 4 / 2 + 3 × 2 / 2 = 10 + 3 = 13 subarrays with an even sum, in O(n), without visiting any of the 28 subarrays. For divisibility by k you keep k counters instead of 2. For an exact sum t the groups are not known in advance, so a hash map counts them: that is lecture 20, prefix sums with hash maps.

> [!pitfall] Remainders of negative numbers differ between languages. In Python, -3 % 2 is 1; in JavaScript, Java and C++ it is -1. Prefix sums of negative values are often negative, so in those languages use ((p % k) + k) % k before using a remainder as an index, as the JavaScript example does.

## Sorting first, then the neighbours

The **minimum absolute difference** between any two items of an array looks like a question about all n(n - 1)/2 pairs. Sort first, and it becomes a question about neighbours: if x ≤ y ≤ z, then z - x ≥ y - x, so the closest partner of any value in sorted order is the value next to it. Sort in O(n log n), then walk once, carrying the previous value and the smallest gap seen.

For [14, 3, 9, 22, 7, 11], the sorted order is 3, 7, 9, 11, 14, 22, with gaps 4, 2, 2, 3, 8: the answer is 2, after 5 comparisons instead of 15. Sorting first and then carrying something along the sorted order is a pattern you will use many times: closest pairs, duplicates, merging intervals.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Each item needs to know about everything on its right | Walk from the right, carry a suffix value | Look right from every item: O(n²) |
| Leaders found right to left | Collect, then reverse once | Insert at the front each time |
| A question about both sides of i | A left array and a right array, combined at i | Recompute both sides for each i |
| Removing an item, even and odd positions | Prefix sums per parity; the items after i swap parity | Remove and re-add the rest for each i |
| Several range questions | Build all the prefix arrays in one pass | One pass per question |
| Every window of k items | Prefix sums or a sliding sum, O(n) | Add up each window, O(n × k) |
| Least average of k items | Compare sums, keep the first on a tie | Divide, and compare floats |
| Sliding maximum or minimum | A double-ended queue (later) | Add and remove as with sums |
| Counting subarrays by their sum | Pair up prefixes with the same parity or remainder | Visit all n(n + 1)/2 subarrays |
| Negative remainders in JavaScript, Java, C++ | ((p % k) + k) % k | p % k as an index |
| Closest pair of values | Sort, then compare neighbours | Compare all pairs |

## Cheat sheet

| When you see | Think |
|---|---|
| Greater than everything to the right | Leaders: walk from the right, carry the maximum |
| Best buy then sell | Carry the minimum so far; profit = price - minimum |
| Both sides of every index | left[i] from the left, right[i] from the right |
| Remove a[i], even vs odd sums | E[i] + (O[n] - O[i + 1]) against O[i] + (E[n] - E[i + 1]) |
| XOR of a range | X[r + 1] ^ X[l] |
| Count of something in a range | C[r + 1] - C[l] |
| Every window of length k | P[i + k] - P[i], or slide: + a[i], - a[i - k] |
| Least average of length k | Least sum; first on a tie |
| Subarrays with an even sum | Pair prefixes of the same parity: C(e, 2) + C(o, 2) |
| Subarrays with sum divisible by k | Pair prefixes with the same remainder |
| Subarrays with sum exactly t | Prefix counts in a hash map (lecture 20) |
| Closest two values | Sort, then neighbours |

## Real-world examples

- **Moving averages.** A seven-day average of daily cases, a 50-day average of a share price and a five-minute average of CPU load are sums over sliding windows. Dashboards compute them by sliding, and pandas does it with `rolling(window).mean()`.
- **Rate limiting.** "At most 100 requests in any 60 seconds" is a sliding window over request counts. API gateways keep a count per second and slide the total, adding the newest second and dropping the oldest.
- **Check digits.** An ISBN-13 or EAN-13 barcode weights the digits at alternating positions by 1 and 3, and the weighted total must be a multiple of 10: sums split by even and odd positions, as in the special index.
- **Parity across disks.** RAID 5 stores the XOR of a stripe's data blocks as a parity block. If one disk dies, XORing the survivors rebuilds it, because XOR undoes itself, the same property that makes prefix XOR work.
- **Record highs.** "An all-time high" is a prefix maximum: the price is above every earlier one. "Sees the sea" is a suffix maximum, the same idea from the other side.
- **Near-duplicate detection.** To find two transactions closer than one second apart, sort the timestamps and compare neighbours, not all pairs.

## Practice

### 1. Leaders by hand

Find the leaders of [8, 3, 9, 4, 6, 1, 2] by walking from the right. Write the carried maximum at each step.

<details>
<summary>Answer</summary>

From the right: 2 (leader, maximum 2), 1 (no, still 2), 6 (leader, 6), 4 (no), 9 (leader, 9), 3 (no), 8 (no: 9 is to its right). Reversed into the original order, the leaders are **[9, 6, 2]**.

</details>

### 2. One buy, one sell

Prices over six days are [6, 2, 9, 1, 5, 7]. Find the best profit by carrying the cheapest price so far. Is buying at the lowest price of all, 1, part of the best plan?

<details>
<summary>Answer</summary>

Cheapest so far: 6, 2, 2, 1, 1, 1. Profit if selling that day: 0, 0, 7, 0, 4, 6. The best is **7**: buy at 2, sell at 9. Buying at 1 is **not** best: after it, the highest price is 7, a profit of only 6. The cheapest price and the highest price are not the answer; the best pair in time order is.

</details>

### 3. A special index by hand

For a = [6, 2, 1, 3, 8], build E and O (prefix sums over even and odd positions) and check index 1 with the formulas. Then check it directly by removing a[1].

<details>
<summary>Answer</summary>

E = [0, 6, 6, 7, 7, 15], O = [0, 0, 2, 2, 5, 5], n = 5. Index 1: even sum = E[1] + (O[5] - O[2]) = 6 + 3 = 9; odd sum = O[1] + (E[5] - E[2]) = 0 + 9 = 9. Equal, so 1 is special. Directly: removing the 2 leaves [6, 1, 3, 8]; even positions 6 + 3 = 9, odd positions 1 + 8 = 9.

</details>

### 4. Sliding by hand

For a = [4, 1, 7, 2, 6, 3] and k = 3, compute every window sum by sliding, and say which window has the least average.

<details>
<summary>Answer</summary>

The first window is 4 + 1 + 7 = 12. Slide: + 2 - 4 = **10**, + 6 - 1 = **15**, + 3 - 7 = **11**. Sums 12, 10, 15, 11. The least average is the window starting at index **1**, [1, 7, 2], with sum 10 (average 3.33).

</details>

### 5. Count by pairing

Count the subarrays of [3, 2, 5, 1] with an even sum by pairing prefixes of the same parity. Check by listing them.

<details>
<summary>Answer</summary>

P = [0, 3, 5, 10, 11]. Parities: even, odd, odd, even, odd: 2 even and 3 odd prefixes. Pairs: 2 × 1 / 2 + 3 × 2 / 2 = 1 + 3 = **4**. Listing: [3, 2, 5] = 10, [2] = 2, [2, 5, 1] = 8, [5, 1] = 6. The even pair (P[0], P[3]) is [3, 2, 5]; the odd pairs (P[1], P[2]), (P[1], P[4]), (P[2], P[4]) are [2], [2, 5, 1] and [5, 1].

</details>

### 6. Closest values

Find the minimum absolute difference in [14, 3, 9, 22, 7, 11]. Why is it enough to compare neighbours after sorting?

<details>
<summary>Answer</summary>

Sorted: 3, 7, 9, 11, 14, 22. Gaps: 4, 2, 2, 3, 8. The answer is **2** (7 and 9, or 9 and 11). For any x ≤ y ≤ z, z - x = (z - y) + (y - x) ≥ y - x, so a value's nearest partner on either side is its neighbour in sorted order. Comparing all pairs would need 15 comparisons; neighbours need 5.

</details>

> [!check]
> - I can find the leaders of an array in one pass from the right, and say why the result comes out reversed
> - I can combine a prefix array and a suffix array to answer a question about both sides of each index
> - I can explain why removing a[i] swaps the parity of everything after it, and use E and O to test each index in O(1)
> - I can build several prefix arrays in one pass and answer XOR and count questions for any range
> - I can compute every window sum of length k in O(n), by prefix sums or by sliding
> - I can count subarrays with an even sum by pairing prefixes, and handle negative remainders in JavaScript
> - I can find the closest pair of values by sorting first

## Project: a window and range toolkit

1. Write `moving_average(values, k)` that returns the average of every window of k values, by sliding. Check it against `sum(values[i:i + k]) / k` on random data.
2. Write `best_trade(prices)` that returns the best profit and the two days, with one pass. Then allow **two** trades that do not overlap: build `best_until[i]` from the left and `best_from[i]` from the right, and combine them at every split point.
3. Write a rate limiter: given request timestamps in seconds, report every moment when more than 100 requests arrived within 60 seconds, with a sliding window over per-second counts.
4. Count the subarrays whose sum is divisible by 3, by pairing prefixes with the same remainder; compare with a brute force on 1,000 random small arrays, including negative values. Do it in JavaScript too, and watch the remainders.
5. ISBN check: write a function that validates an ISBN-13 by summing the digits at even and odd positions separately (weights 1 and 3).

## Interview questions

> [!interview] "Return every element that is greater than all the elements to its right."
> Walk from the right end, carrying the largest value seen so far. An element is a leader when it is greater than that maximum; then it becomes the new maximum. Collect leaders as you go and reverse the list at the end to restore the original order. O(n) time, O(1) extra space besides the output. Clarify ties (strictly greater or not) and note the last element is always a leader.

> [!interview] "Given daily prices, find the best profit from one buy followed by one sell."
> Carry the minimum price so far; on each day the best sale is today's price minus that minimum, and the answer is the largest such value (0 if prices only fall). One pass, O(1) space. Mention that the global minimum is not necessarily part of the answer, and that a variant with two trades is solved with a best-so-far array from the left and one from the right.

> [!interview] "Find the starting index of the subarray of length k with the least average."
> Since every window has the same length, the least average is the least sum, so avoid division. Compute the first window's sum, then slide: add the entering item and subtract the leaving one, tracking the smallest sum and its start; on a tie keep the first. O(n) time, O(1) space. Prefix sums work too: the window at i has sum P[i + k] - P[i].

> [!interview] "Count the subarrays whose sum is even."
> A subarray's sum is P[r + 1] - P[l], which is even exactly when both prefixes have the same parity. Count the even and odd prefixes, including P[0] = 0, and the answer is C(even, 2) + C(odd, 2). O(n) time, O(1) space. The same idea counts sums divisible by k with k counters (watch negative remainders outside Python), and sums equal to a target with a hash map of prefix counts.

## Quiz

1. What are the leaders of [5, 3, 4, 1, 2]?
   - A) [5, 4, 2]
   - B) [5, 4, 1, 2]
   - C) [5, 3, 4]
   - D) [2]
2. To find all leaders in O(n), you should:
   - A) walk from left to right, carrying the largest value so far
   - B) walk from right to left, carrying the largest value so far
   - C) sort the array first
   - D) compare every pair of elements
3. After a[i] is removed, an item that was at an even index j > i is now at:
   - A) an even index
   - B) an odd index
   - C) the same index
   - D) index j + 1
4. X is the prefix XOR array (X[0] = 0). Which expression is the XOR of a[l..r]?
   - A) X[r + 1] - X[l]
   - B) X[r + 1] ^ X[l]
   - C) X[r] ^ X[l]
   - D) X[r + 1] & X[l]
5. With a sliding sum, what does moving a window of k items one step to the right cost?
   - A) O(k)
   - B) O(1)
   - C) O(n)
   - D) O(log k)
6. How many subarrays of [2, 4, 6] have an even sum?
   - A) 3
   - B) 4
   - C) 6
   - D) 10

<details>
<summary>Show Answer Key</summary>

1. **A**: from the right, 2 is a leader, 1 is not, 4 is, 3 is not, 5 is.
2. **B**: a leader depends on what is to its right, so carry the maximum from the right.
3. **B**: everything after i moves one place left, so even and odd swap.
4. **B**: XOR undoes itself, so the first l items cancel out.
5. **B**: add the item that enters, subtract the one that leaves.
6. **C**: every prefix (0, 2, 6, 12) is even, so every pair of the 4 prefixes is one subarray: 4 × 3 / 2 = 6, which is all of them.

</details>

For more practice, take the full quiz set [Suffixes, windows and counting with prefix sums](/practice/quiz/suffixes-windows-and-prefix-counting/) (16 questions, each with an explanation).

## Glossary

- **Suffix:** the part of an array from some index to the end; a **suffix maximum** is the largest value in it.
- **Leader:** an item greater than every item to its right.
- **Prefix and suffix arrays:** `left[i]` built from the left and `right[i]` built from the right, combined at each index.
- **Special index:** an index whose removal makes the sums of the even and the odd positions equal.
- **Parity:** whether a number (or a position) is even or odd.
- **Window:** a subarray of a fixed length k; there are n - k + 1 of them.
- **Sliding window:** moving a window one step by adding the item that enters and removing the one that leaves.
- **Moving average:** the average of each window of a fixed length, as it slides along.
- **Pairing prefixes:** counting subarrays by counting pairs of prefix sums with a matching property.
- **Minimum absolute difference:** the smallest gap between two values of an array; neighbours after sorting.

## Practice problems for this lecture

The problem map sets these for this lecture's day:

| Problem | Kind | Level | |
|---|---|---|---|
| Subarray with least average | Code | Intermediate | [Solve it now](/practice/code/subarray-with-least-average/) |
| Xor queries | Code | Beginner | [Solve it now](/practice/code/xor-queries/) |
| Minimum Absolute Difference | Code | Beginner | [Solve it now](/practice/code/minimum-absolute-difference/) |
| Special Index | Code | Intermediate | [Solve it now](/practice/code/special-index/) |

And one more in the style of an online assessment:

| Problem | Level | |
|---|---|---|
| Divisible Subarray Sums: count the subarrays whose sum is divisible by k, among 2 × 10¹⁰ of them (online assessment) | Intermediate | [Solve it now](/practice/code/divisible-subarray-sums/) |

Two earlier problems use this lecture's ideas too: [Leaders in an Array](/practice/code/leaders-in-an-array/) (carry from the right) and [Best Time to Buy and Sell Stock](/practice/code/best-time-to-buy-and-sell-stock/) (carry the minimum). Take the quiz set as well: [Suffixes, windows and counting with prefix sums](/practice/quiz/suffixes-windows-and-prefix-counting/) (16 questions).

## Go deeper on the site

- [Prefix Sums and Carry Forward 1](../08-prefix-sums-and-carry-forward-1/README.md): the previous lecture, with prefix arrays, equilibrium and difference arrays
- [Subarrays](../07-subarrays/README.md): lecture 10, which counted subarrays by grouping them by their end
- [2D Matrices](../10-2d-matrices/README.md): the next lecture
- Related problems: [Even Sum Subarrays](/practice/code/even-sum-subarrays/) (the same count, done by grouping by end), [Product of Array Except Self](/practice/code/product-of-array-except-self/) (prefix and suffix products) and [Subarray Sum Equals K](/practice/code/subarray-sum-equals-k/) (pairing prefixes with a hash map)
- The [problem map](/practice/problem-map/#lecture-12): this lecture's place in the program

## Further reading & sources

- [More on Prefix Sums](https://usaco.guide/silver/prefix-sums-2) (USACO Guide) - prefix sums with counting, remainders and differences, with worked problems.
- [Range Xor Queries](https://cses.fi/problemset/task/1650) (CSES problem set) - prefix XOR with 2 × 10⁵ queries, to test your solution.
- [Subarray Divisibility](https://cses.fi/problemset/task/1662) (CSES problem set) - counting subarrays by pairing prefix remainders.
- [Moving average](https://en.wikipedia.org/wiki/Moving_average) (Wikipedia) - simple, weighted and exponential moving averages, and where they are used.
- [DataFrame.rolling](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.rolling.html) (pandas documentation) - sliding windows over data in Python.
- [itertools.accumulate](https://docs.python.org/3/library/itertools.html) (Python documentation) - running totals, and running maximums with `accumulate(data, max)`.
- [Parity bit](https://en.wikipedia.org/wiki/Parity_bit) (Wikipedia) - XOR parity in error detection and in RAID.

## Next

Previous: [Prefix Sums and Carry Forward 1](../08-prefix-sums-and-carry-forward-1/README.md) · Next: [2D Matrices](../10-2d-matrices/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
