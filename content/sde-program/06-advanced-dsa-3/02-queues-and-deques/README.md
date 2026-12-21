# Queues and Deques

<!-- hero: queue -->
**Track 06: Advanced DSA 3 · Lecture 61 of 182 · Day 62** · Prerequisites: [Queues](../01-queues/README.md) (lecture 60): join at the back, leave from the front, and a `deque` that does both in O(1); [Stacks 2](../../05-advanced-dsa-2/13-stacks-2/README.md) (lecture 57): a stack that drops the items that can never be an answer

> [!sixty]
> 1. **A deque is a queue open at both ends:** join and leave at the front or the back, all in O(1). A list does this at the back only: putting 3,000 items one at a time at the front of a list shifts **4,498,500** items.
> 2. **A deque can check a palindrome from both ends:** take the front and the back, compare them, and stop at the first difference. Checked on 300 random strings: 0 wrong.
> 3. **A deque of positions, with the values going down, gives the largest of every window:** a new number drops from the back every number that is not larger than it, and the front is dropped when it leaves the window. 3,000 numbers with windows of 1,000 take 2,001,000 looks the slow way and **5,994 moves** with the deque.
> 4. **Two deques give the largest and the smallest at once:** one with the values going down and one with the values going up. The sum over 2,000 numbers and windows of 700 takes 1,821,400 looks the slow way and **7,991 moves**.
> 5. **A queue of what has not repeated gives the first unique letter of a stream:** count every letter, and drop the front while it has repeated. 2,000 letters take 4,002,000 looks the slow way and **4,000 moves** with the queue.

## Roadmap

The last lecture made a queue, and used it to generate numbers and to move the front to the back. This lecture opens the **second end**: a **deque** can be added to and taken from at both the front and the back, and that is exactly what a problem needs when something at the **back** can stop mattering because something newer has arrived, while something at the **front** can stop mattering because it is too old. The window problems of this lecture are of that kind. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before.

The map lists three problems for this day, and all three are new: [Parking Ice Cream Truck](/practice/code/parking-ice-cream-truck/), [Sum of Min and Max](/practice/code/sum-of-min-and-max/) and [Unique Letter](/practice/code/unique-letter/). The map gives a one-line description of each and not its statement, so the statements on the site are our own: the first reports the largest value in every window of B consecutive values, the second adds up the largest plus the smallest of every window modulo 1,000,000,007, and the third answers, after every letter of a stream, which letter is the first that has not repeated.

After this lecture you will be able to:

- name the four operations of a deque and say why a list is a poor deque
- check a palindrome by taking from both ends
- find the largest of every window in O(n) with a deque of positions, and say which end drops what
- keep two deques at once for the largest and the smallest, and take a sum modulo 1,000,000,007 without a negative result
- answer "the first one that has not repeated" for every prefix of a stream with a queue and a count

> [!key] A **deque** (double-ended queue) can add and remove at **both ends** in O(1). In a **window** problem it holds the **positions that could still be the answer**: a new number drops from the **back** everything it beats (they can never win while it is in the window, because it is at least as big and stays longer), and the **front** is dropped when it leaves the window. The answer is always at the front, and every position goes in once and comes out at most once, so the whole walk is O(n) however large the window is. Store **positions**, not values, so that you can tell when the front has left. Check a window of one, a window as long as the list, equal values, and a list that goes up and one that goes down.

## A puzzle: the biggest in every window

A row of numbers is `1 3 -1 -3 5 3 6 7`. A frame that shows **three numbers at a time** slides along it, one place at a time, from the left end to the right end.

What is the **largest number** in the frame at each of its six places?

<details>
<summary>Answer</summary>

**3, 3, 5, 5, 6, 7.** The frame shows `1 3 -1` (largest 3), then `3 -1 -3` (3), `-1 -3 5` (5), `-3 5 3` (5), `5 3 6` (6) and `3 6 7` (7). Looking at the three numbers of every frame is easy by hand, but it costs `3` looks for each of the `6` frames: **18 looks**. When the frame is 1,000 numbers wide, the same looks cost 1,000 per frame. This lecture finds the largest of every frame with **a few moves per number, however wide the frame is**.

</details>

## The deque

A deque has four ways to change it: **push at the back**, **push at the front**, **pop at the back** and **pop at the front**, and it can look at both ends. A queue is a deque that uses only two of them. All of them should take O(1).

### By hand

Start with an empty deque. Push 2 at the back, push 3 at the back, push 1 at the front, push 4 at the back. Then pop the front and pop the back. What is left?

<details>
<summary>Answer</summary>

After the four pushes the deque is `1 2 3 4`. Popping the front gives **1**, and popping the back gives **4**, which leaves `2 3`: the front is 2 and the back is 3.

</details>

### Step 1: a list

A list is fast at the back, and slow at the front: putting an item at the front of a list shifts **every item that is already in it** one place along. `moves` counts those shifts for 3,000 items put one by one at the front.

````carousel

```python
from collections import deque

d = deque()
d.append(2)
d.append(3)
d.appendleft(1)
d.append(4)
print("deque:", *d)
print("front off:", d.popleft(), "back off:", d.pop())
print("deque:", *d, "front =", d[0], "back =", d[-1])

moves = 0
items = []
for x in range(3000):
    moves += len(items)  # every item shifts one place to the right
    items.insert(0, x)
print("3000 joins at the front of a list:", moves, "moves")
```

```text
deque: 1 2 3 4
front off: 1 back off: 4
deque: 2 3 front = 2 back = 3
3000 joins at the front of a list: 4498500 moves
```

<!-- slide -->

```javascript
class Deque {
  constructor() {
    this.cells = new Array(16).fill(0);
    this.head = 8; // the middle: the front moves left, the back moves right
    this.tail = 8; // one past the last item
  }
  pushBack(x) { this.cells[this.tail++] = x; }
  pushFront(x) { this.cells[--this.head] = x; }
  popFront() { return this.cells[this.head++]; }
  popBack() { return this.cells[--this.tail]; }
  items() { return this.cells.slice(this.head, this.tail); }
}

const d = new Deque();
d.pushBack(2);
d.pushBack(3);
d.pushFront(1);
d.pushBack(4);
console.log("deque:", ...d.items());
console.log("front off:", d.popFront(), "back off:", d.popBack());
const rest = d.items();
const last = rest[rest.length - 1];
console.log("deque:", ...rest, "front =", rest[0], "back =", last);

let moves = 0;
const items = [];
for (let x = 0; x < 3000; x++) {
  moves += items.length; // every item shifts one place to the right
  items.unshift(x);
}
console.log("3000 joins at the front of a list:", moves, "moves");
```

```text
deque: 1 2 3 4
front off: 1 back off: 4
deque: 2 3 front = 2 back = 3
3000 joins at the front of a list: 4498500 moves
```

````

The four answers are right, and the first part uses a real deque. But the 3,000 front joins cost **4,498,500 moves** (the sum 0 + 1 + ... + 2,999). A `deque` does the same in 3,000 moves of the front pointer, one each. In JavaScript there is no deque: the version here keeps the items in an array with a **head** and a **tail** index, starting in the middle so that the front can move left and the back can move right.

### A palindrome from both ends

A string is a palindrome when it reads the same backwards. Put it in a deque, and take the **front and the back** together: if they differ, it is not a palindrome; if they are the same, throw both away and go on. When one letter or none is left, it is one.

````carousel

```python
from collections import deque


def is_palindrome(s):
    d = deque(s)
    while len(d) > 1:
        if d.popleft() != d.pop():  # compare the two ends
            return False
    return True


for word in ["racecar", "abca", "noon", "a", ""]:
    print(repr(word), is_palindrome(word))

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = 0
for _ in range(300):
    s = "".join("ab"[rnd(2)] for _ in range(rnd(9)))
    if is_palindrome(s) != (s == s[::-1]):
        wrong += 1
print("300 random strings against reversing the string:", wrong, "wrong")
```

```text
'racecar' True
'abca' False
'noon' True
'a' True
'' True
300 random strings against reversing the string: 0 wrong
```

<!-- slide -->

```javascript
function isPalindrome(s) {
  const d = [...s];
  let head = 0; // a deque as an array with a head and a tail index
  let tail = d.length - 1;
  while (tail - head + 1 > 1) {
    if (d[head++] !== d[tail--]) return false; // compare the two ends
  }
  return true;
}

for (const word of ["racecar", "abca", "noon", "a", ""]) {
  console.log(`'${word}'`, isPalindrome(word) ? "True" : "False");
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  let s = "";
  for (let k = rnd(9); k > 0; k--) s += "ab"[rnd(2)];
  const reversed = [...s].reverse().join("");
  if (isPalindrome(s) !== (s === reversed)) wrong++;
}
console.log("300 random strings against reversing the string:", wrong,
  "wrong");
```

```text
'racecar' True
'abca' False
'noon' True
'a' True
'' True
300 random strings against reversing the string: 0 wrong
```

````

`racecar` and `noon` are palindromes, `abca` is not, and a single letter and the empty string both are. Checked against reversing the string for 300 random strings of the letters a and b: **0 wrong**. A deque is the **natural** tool here, and a loop with two indexes does the same job without one: both ends move towards each other.

## Parking Ice Cream Truck: the largest in every window

[Parking Ice Cream Truck](/practice/code/parking-ice-cream-truck/): an ice cream truck drives along a street of parking spots, and a list says how many people wait at each spot. From a place the truck can reach `B` spots in a row, and it parks where the crowd is largest. For every place, report the largest crowd it can reach. That is the largest of every **window** of `B` consecutive numbers.

### By hand

The crowds are `5 1 4 2 3` and `B` is 3. What are the three answers, and how many looks do they cost?

<details>
<summary>Answer</summary>

**5, 4, 4.** The windows are `5 1 4` (5), `1 4 2` (4) and `4 2 3` (4). Each window looks at 3 numbers, so 3 windows cost **9 looks**.

</details>

### Step 1: look at every number of every window

Follow the statement: for every start, go through the `B` numbers and keep the largest. `looks` counts the numbers looked at.

````carousel

```python
def window_max_slow(a, b):
    out, looks = [], 0
    for start in range(len(a) - b + 1):
        best = a[start]
        for j in range(start, start + b):  # every number of the window
            looks += 1
            best = max(best, a[j])
        out.append(best)
    return out, looks


out, looks = window_max_slow([1, 3, -1, -3, 5, 3, 6, 7], 3)
print(*out)
print("looks:", looks)

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


big = [rnd(1000) for _ in range(3000)]
out, looks = window_max_slow(big, 1000)
print("3000 numbers, windows of 1000:", len(out), "windows,", looks,
      "looks")
```

```text
3 3 5 5 6 7
looks: 18
3000 numbers, windows of 1000: 2001 windows, 2001000 looks
```

<!-- slide -->

```javascript
function windowMaxSlow(a, b) {
  const out = [];
  let looks = 0;
  for (let start = 0; start + b <= a.length; start++) {
    let best = a[start];
    for (let j = start; j < start + b; j++) { // every number of the window
      looks++;
      best = Math.max(best, a[j]);
    }
    out.push(best);
  }
  return [out, looks];
}

let [out, looks] = windowMaxSlow([1, 3, -1, -3, 5, 3, 6, 7], 3);
console.log(...out);
console.log("looks:", looks);

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const big = Array.from({ length: 3000 }, () => rnd(1000));
[out, looks] = windowMaxSlow(big, 1000);
console.log("3000 numbers, windows of 1000:", out.length, "windows,", looks,
  "looks");
```

```text
3 3 5 5 6 7
looks: 18
3000 numbers, windows of 1000: 2001 windows, 2001000 looks
```

````

The small example gives 3 3 5 5 6 7, as by hand, with 18 looks. For 3,000 numbers and windows of 1,000 there are 2,001 windows, and the program makes **2,001,000 looks**: about 1,000 for each number, because each number is looked at again in every window it belongs to. For 100,000 numbers and windows of 50,000 it would be about 2.5 billion.

### Step 2: a deque of the numbers that could still win

Many of those looks are wasted. Say the window is `5 1 4` and a new number **6** arrives. The 5, the 1 and the 4 are all smaller than 6, and the 6 will stay in the window **longer** than any of them, so none of them can **ever** be the largest of a window again. They can be thrown away **now**.

So keep a **deque of positions**, with the values at those positions going **down** from the front to the back. When a new number arrives:

1. **drop from the back** every position whose value is **not larger** than the new number (they can never win);
2. **push the new position** at the back;
3. if the **front** is `B` or more places behind (it has left the window), **drop it from the front**;
4. once the first window is complete, the **front** of the deque is the largest of the window.

Positions are kept, and not values, because the **position** says when the front has left the window.

<!-- play: monotone-deque -->
````carousel

```python
from collections import deque


def window_max(a, b):
    out, moves = [], 0
    dq = deque()  # positions; the values at them go down from front to back
    for i, v in enumerate(a):
        while dq and a[dq[-1]] <= v:  # these can never win while v is here
            dq.pop()
            moves += 1
        dq.append(i)
        moves += 1
        if dq[0] <= i - b:  # the front has left the window
            dq.popleft()
            moves += 1
        if i >= b - 1:
            out.append(a[dq[0]])
    return out, moves


out, moves = window_max([1, 3, -1, -3, 5, 3, 6, 7], 3)
print(*out)
print("moves in or out of the deque:", moves)

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


def slow(a, b):
    return [max(a[s:s + b]) for s in range(len(a) - b + 1)]


wrong = 0
for _ in range(300):
    n = 1 + rnd(12)
    a = [rnd(9) - 4 for _ in range(n)]
    b = 1 + rnd(n)
    if window_max(a, b)[0] != slow(a, b):
        wrong += 1
print("300 random lists against the slow way:", wrong, "wrong")

big = [rnd(1000) for _ in range(3000)]
out, moves = window_max(big, 1000)
print("3000 numbers, windows of 1000:", len(out), "windows,", moves,
      "moves")
print("same answers as the slow way:", out == slow(big, 1000))
```

```text
3 3 5 5 6 7
moves in or out of the deque: 15
300 random lists against the slow way: 0 wrong
3000 numbers, windows of 1000: 2001 windows, 5994 moves
same answers as the slow way: True
```

<!-- slide -->

```javascript
function windowMax(a, b) {
  const out = [];
  let moves = 0;
  const dq = new Array(a.length); // positions; every position goes in once
  let head = 0;
  let tail = 0; // the deque is dq[head..tail-1]
  for (let i = 0; i < a.length; i++) {
    while (tail > head && a[dq[tail - 1]] <= a[i]) { // can never win now
      tail--;
      moves++;
    }
    dq[tail++] = i;
    moves++;
    if (dq[head] <= i - b) { // the front has left the window
      head++;
      moves++;
    }
    if (i >= b - 1) out.push(a[dq[head]]);
  }
  return [out, moves];
}

let [out, moves] = windowMax([1, 3, -1, -3, 5, 3, 6, 7], 3);
console.log(...out);
console.log("moves in or out of the deque:", moves);

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

function slow(a, b) {
  const res = [];
  for (let s = 0; s + b <= a.length; s++) {
    res.push(Math.max(...a.slice(s, s + b)));
  }
  return res;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(12);
  const a = Array.from({ length: n }, () => rnd(9) - 4);
  const b = 1 + rnd(n);
  if (windowMax(a, b)[0].join() !== slow(a, b).join()) wrong++;
}
console.log("300 random lists against the slow way:", wrong, "wrong");

const big = Array.from({ length: 3000 }, () => rnd(1000));
[out, moves] = windowMax(big, 1000);
console.log("3000 numbers, windows of 1000:", out.length, "windows,", moves,
  "moves");
console.log("same answers as the slow way:",
  out.join() === slow(big, 1000).join() ? "True" : "False");
```

```text
3 3 5 5 6 7
moves in or out of the deque: 15
300 random lists against the slow way: 0 wrong
3000 numbers, windows of 1000: 2001 windows, 5994 moves
same answers as the slow way: True
```

````

The example gives 3 3 5 5 6 7 again, after **15 moves** in or out of the deque (8 pushes and 7 drops). Checked against looking at every window for 300 random lists: **0 wrong**. For 3,000 numbers and windows of 1,000 it takes **5,994 moves**, and the answers are the same as the slow way's: 2,001,000 looks against 5,994 moves. Every position goes in **once** and comes out **at most once**, so there are never more than `2n` moves, and the width of the window does not matter.

## Sum of Min and Max: two deques

[Sum of Min and Max](/practice/code/sum-of-min-and-max/): for every window of `B` numbers take the **largest plus the smallest**, and add all of these up, **modulo 1,000,000,007**.

### By hand

The numbers are `2 5 -1 7 -3 -1 -2` and `B` is 4. What is the sum?

<details>
<summary>Answer</summary>

**18.** The windows are `2 5 -1 7` (largest 7, smallest -1: 6), `5 -1 7 -3` (7 and -3: 4), `-1 7 -3 -1` (7 and -3: 4) and `7 -3 -1 -2` (7 and -3: 4). The sum is 6 + 4 + 4 + 4 = 18.

</details>

### Step 1: the largest and the smallest of every window

For every window take the largest and the smallest of its numbers. That is two passes over the window, `2B` looks, and the total is kept modulo 1,000,000,007.

````carousel

```python
MOD = 10**9 + 7


def total_slow(a, b):
    total, looks = 0, 0
    for start in range(len(a) - b + 1):
        window = a[start:start + b]
        looks += 2 * b  # one pass for the largest, one for the smallest
        total = (total + max(window) + min(window)) % MOD
    return total, looks


total, looks = total_slow([2, 5, -1, 7, -3, -1, -2], 4)
print("sum of largest + smallest:", total, "looks:", looks)

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


big = [(rnd(1000) - 500) * 4000000 for _ in range(2000)]
total, looks = total_slow(big, 700)
print("2000 numbers, windows of 700:", total, "after", looks, "looks")
```

```text
sum of largest + smallest: 18 looks: 32
2000 numbers, windows of 700: 904000098 after 1821400 looks
```

<!-- slide -->

```javascript
const MOD = 1000000007;

function totalSlow(a, b) {
  let total = 0;
  let looks = 0;
  for (let start = 0; start + b <= a.length; start++) {
    const window = a.slice(start, start + b);
    looks += 2 * b; // one pass for the largest, one for the smallest
    total = (total + Math.max(...window) + Math.min(...window)) % MOD;
    total = (total + MOD) % MOD; // a % of a negative number is negative
  }
  return [total, looks];
}

let [total, looks] = totalSlow([2, 5, -1, 7, -3, -1, -2], 4);
console.log("sum of largest + smallest:", total, "looks:", looks);

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const big = Array.from({ length: 2000 },
  () => (rnd(1000) - 500) * 4000000);
[total, looks] = totalSlow(big, 700);
console.log("2000 numbers, windows of 700:", total, "after", looks,
  "looks");
```

```text
sum of largest + smallest: 18 looks: 32
2000 numbers, windows of 700: 904000098 after 1821400 looks
```

````

The small example gives 18, as by hand. For 2,000 numbers and windows of 700 there are 1,301 windows and **1,821,400 looks**. The values here are large (up to 2,000,000,000 in size, and negative) to show why the **modulo** matters: the total is taken modulo 1,000,000,007 at every step so that it never grows large, and in JavaScript a `%` of a negative number is **negative**, so the total is brought back into the range 0 to 1,000,000,006 by adding the modulus and taking it again.

### Step 2: one deque for each

The largest of a window is the front of the deque of the last problem. The **smallest** is the front of a second deque of the same kind, with the values going **up** from the front to the back: a new number drops from the back every position whose value is **not smaller**. Both deques get every new position, and both drop their front when it has left the window.

````carousel

```python
from collections import deque

MOD = 10**9 + 7


def total_fast(a, b):
    total, moves = 0, 0
    big, small = deque(), deque()  # positions: values going down, going up
    for i, v in enumerate(a):
        while big and a[big[-1]] <= v:
            big.pop()
            moves += 1
        while small and a[small[-1]] >= v:
            small.pop()
            moves += 1
        big.append(i)
        small.append(i)
        moves += 2
        if big[0] <= i - b:
            big.popleft()
            moves += 1
        if small[0] <= i - b:
            small.popleft()
            moves += 1
        if i >= b - 1:
            total = (total + a[big[0]] + a[small[0]]) % MOD
    return total, moves


total, moves = total_fast([2, 5, -1, 7, -3, -1, -2], 4)
print("sum of largest + smallest:", total, "moves:", moves)

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


def total_slow(a, b):
    t = 0
    for s in range(len(a) - b + 1):
        t += max(a[s:s + b]) + min(a[s:s + b])
    return t % MOD


wrong = 0
for _ in range(300):
    n = 1 + rnd(12)
    a = [rnd(9) - 4 for _ in range(n)]
    b = 1 + rnd(n)
    if total_fast(a, b)[0] != total_slow(a, b):
        wrong += 1
print("300 random lists against the slow way:", wrong, "wrong")

x = 7  # the same numbers as before
big = [(rnd(1000) - 500) * 4000000 for _ in range(2000)]
total, moves = total_fast(big, 700)
print("2000 numbers, windows of 700:", total, "after", moves, "moves")
print("same as the slow way:", total == total_slow(big, 700))
```

```text
sum of largest + smallest: 18 moves: 23
300 random lists against the slow way: 0 wrong
2000 numbers, windows of 700: 904000098 after 7991 moves
same as the slow way: True
```

<!-- slide -->

```javascript
const MOD = 1000000007;

function totalFast(a, b) {
  let total = 0;
  let moves = 0;
  const big = new Array(a.length); // positions: values going down
  const small = new Array(a.length); // positions: values going up
  let bh = 0;
  let bt = 0;
  let sh = 0;
  let st = 0; // each deque is its array from h to t - 1
  for (let i = 0; i < a.length; i++) {
    while (bt > bh && a[big[bt - 1]] <= a[i]) { bt--; moves++; }
    while (st > sh && a[small[st - 1]] >= a[i]) { st--; moves++; }
    big[bt++] = i;
    small[st++] = i;
    moves += 2;
    if (big[bh] <= i - b) { bh++; moves++; }
    if (small[sh] <= i - b) { sh++; moves++; }
    if (i >= b - 1) {
      total = (total + a[big[bh]] + a[small[sh]]) % MOD;
      total = (total + MOD) % MOD; // a % of a negative number is negative
    }
  }
  return [total, moves];
}

let [total, moves] = totalFast([2, 5, -1, 7, -3, -1, -2], 4);
console.log("sum of largest + smallest:", total, "moves:", moves);

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

function totalSlow(a, b) {
  let t = 0;
  for (let s = 0; s + b <= a.length; s++) {
    const w = a.slice(s, s + b);
    t = (t + Math.max(...w) + Math.min(...w)) % MOD;
  }
  return (t + MOD) % MOD;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(12);
  const a = Array.from({ length: n }, () => rnd(9) - 4);
  const b = 1 + rnd(n);
  if (totalFast(a, b)[0] !== totalSlow(a, b)) wrong++;
}
console.log("300 random lists against the slow way:", wrong, "wrong");

x = 7; // the same numbers as before
const big = Array.from({ length: 2000 },
  () => (rnd(1000) - 500) * 4000000);
[total, moves] = totalFast(big, 700);
console.log("2000 numbers, windows of 700:", total, "after", moves,
  "moves");
const same = total === totalSlow(big, 700);
console.log("same as the slow way:", same ? "True" : "False");
```

```text
sum of largest + smallest: 18 moves: 23
300 random lists against the slow way: 0 wrong
2000 numbers, windows of 700: 904000098 after 7991 moves
same as the slow way: True
```

````

The example gives 18 again, after 23 moves. Checked against the slow way for 300 random lists: **0 wrong**. The 2,000 numbers with windows of 700 give **904000098**, the same total as the slow way, after **7,991 moves** instead of 1,821,400 looks. The two deques are independent: one answers for the largest and one for the smallest, and neither has to know about the other.

## Unique Letter: a queue of the letters that have not repeated

[Unique Letter](/practice/code/unique-letter/): letters of a stream arrive one at a time. After each one, report the **first letter that has appeared exactly once** so far, or `#` if every letter so far has appeared more than once.

### By hand

The stream is `abadbc`. What is the answer after each letter?

<details>
<summary>Answer</summary>

**a a b b d d.** After `a`: a. After `ab`: a is still single, so a. After `aba`: the a has repeated, so the first single letter is b. After `abad`: still b. After `abadb`: a and b have both repeated, so d. After `abadbc`: still d. For the stream `aabb` the answers are `a # b #`: after the second a nothing is single, and after the second b nothing is single again.

</details>

### Step 1: count every prefix again

After every letter, count the letters of the whole prefix and walk through it until one has a count of 1. `looks` counts the work: a pass to count and a pass to find.

````carousel

```python
def unique_slow(s):
    out, looks = [], 0
    for end in range(1, len(s) + 1):
        prefix = s[:end]
        looks += 2 * end  # count every letter, then find the first one
        answer = "#"
        for ch in prefix:
            if prefix.count(ch) == 1:
                answer = ch
                break
        out.append(answer)
    return "".join(out), looks


print(*unique_slow("abadbc")[0])
print(*unique_slow("aabb")[0])

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


big = "".join(chr(97 + rnd(26)) for _ in range(2000))
out, looks = unique_slow(big)
print("2000 letters:", len(out), "answers after", looks, "looks")
```

```text
a a b b d d
a # b #
2000 letters: 2000 answers after 4002000 looks
```

<!-- slide -->

```javascript
function uniqueSlow(s) {
  const out = [];
  let looks = 0;
  for (let end = 1; end <= s.length; end++) {
    const prefix = s.slice(0, end);
    looks += 2 * end; // count every letter, then find the first single one
    const seen = {};
    for (const ch of prefix) seen[ch] = (seen[ch] || 0) + 1; // count them
    let answer = "#";
    for (const ch of prefix) {
      if (seen[ch] === 1) {
        answer = ch;
        break;
      }
    }
    out.push(answer);
  }
  return [out.join(""), looks];
}

console.log(...uniqueSlow("abadbc")[0]);
console.log(...uniqueSlow("aabb")[0]);

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let big = "";
for (let k = 0; k < 2000; k++) big += String.fromCharCode(97 + rnd(26));
const [out, looks] = uniqueSlow(big);
console.log("2000 letters:", out.length, "answers after", looks, "looks");
```

```text
a a b b d d
a # b #
2000 letters: 2000 answers after 4002000 looks
```

````

The two small streams give a a b b d d and a # b #, as by hand. For 2,000 letters it costs **4,002,000 looks**, because every prefix is counted from the start again, and the work grows with the **square** of the length.

### Step 2: a queue of the letters in the order they came

A letter that has appeared **twice can never be the answer again**, because its count only grows. So keep a count for every letter, and a **queue** of the letters in the order they arrived. After counting a new letter and putting it at the back, drop letters from the **front** while the front has a count of more than 1. What is at the front is the answer, and if the queue is empty the answer is `#`.

````carousel

```python
from collections import deque


def unique_fast(s):
    out, moves = [], 0
    count = {}
    queue = deque()  # the letters that have been seen once so far, in order
    for ch in s:
        count[ch] = count.get(ch, 0) + 1
        queue.append(ch)
        moves += 1
        while queue and count[queue[0]] > 1:  # the front has repeated
            queue.popleft()
            moves += 1
        out.append(queue[0] if queue else "#")
    return "".join(out), moves


print(*unique_fast("abadbc")[0])
print(*unique_fast("aabb")[0])

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


def unique_slow(s):
    out = []
    for end in range(1, len(s) + 1):
        p = s[:end]
        out.append(next((c for c in p if p.count(c) == 1), "#"))
    return "".join(out)


wrong = 0
for _ in range(300):
    s = "".join("abc"[rnd(3)] for _ in range(rnd(12)))
    if unique_fast(s)[0] != unique_slow(s):
        wrong += 1
print("300 random strings against the slow way:", wrong, "wrong")

x = 7  # the same letters as before
big = "".join(chr(97 + rnd(26)) for _ in range(2000))
out, moves = unique_fast(big)
print("2000 letters:", len(out), "answers after", moves, "moves")
print("same as the slow way:", out == unique_slow(big))
```

```text
a a b b d d
a # b #
300 random strings against the slow way: 0 wrong
2000 letters: 2000 answers after 4000 moves
same as the slow way: True
```

<!-- slide -->

```javascript
function uniqueFast(s) {
  const out = [];
  let moves = 0;
  const count = {};
  const queue = []; // the letters seen once so far, in order
  let head = 0;
  for (const ch of s) {
    count[ch] = (count[ch] || 0) + 1;
    queue.push(ch);
    moves++;
    while (head < queue.length && count[queue[head]] > 1) { // repeated
      head++;
      moves++;
    }
    out.push(head < queue.length ? queue[head] : "#");
  }
  return [out.join(""), moves];
}

console.log(...uniqueFast("abadbc")[0]);
console.log(...uniqueFast("aabb")[0]);

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

function uniqueSlow(s) {
  let out = "";
  for (let end = 1; end <= s.length; end++) {
    const p = s.slice(0, end);
    const seen = {};
    for (const c of p) seen[c] = (seen[c] || 0) + 1;
    const hit = [...p].find((c) => seen[c] === 1);
    out += hit === undefined ? "#" : hit;
  }
  return out;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  let s = "";
  for (let k = rnd(12); k > 0; k--) s += "abc"[rnd(3)];
  if (uniqueFast(s)[0] !== uniqueSlow(s)) wrong++;
}
console.log("300 random strings against the slow way:", wrong, "wrong");

x = 7; // the same letters as before
let big = "";
for (let k = 0; k < 2000; k++) big += String.fromCharCode(97 + rnd(26));
const [out, moves] = uniqueFast(big);
console.log("2000 letters:", out.length, "answers after", moves, "moves");
const same = out === uniqueSlow(big);
console.log("same as the slow way:", same ? "True" : "False");
```

```text
a a b b d d
a # b #
300 random strings against the slow way: 0 wrong
2000 letters: 2000 answers after 4000 moves
same as the slow way: True
```

````

The same answers, and the same `#`. Checked against the slow way for 300 random strings of the letters a, b and c: **0 wrong**. For 2,000 letters the queue takes **4,000 moves** (each letter in once and out once) instead of 4,002,000 looks. The letters that are dropped might be anywhere in the stream, but they are always dropped **from the front**, so nothing is ever searched for.

## What you already know

- **The queue:** join at the back and leave from the front, from the last lecture. [Queues](../01-queues/README.md).
- **The monotone stack:** the stack that drops the items that can never be an answer, of Next Greater Element. The deque does the same from both ends. [Stacks 2](../../05-advanced-dsa-2/13-stacks-2/README.md).
- **Sliding windows over a list:** the two pointers that move along a list together. [Two Pointers](../../05-advanced-dsa-2/04-two-pointers/README.md).
- **Counts in a dictionary:** the count of every letter, as in the hashing lectures. [Hashing 1](../../05-advanced-dsa-2/05-hashing-1/README.md).

## The day's problems

- **Parking Ice Cream Truck:** the largest of every window with a deque of positions; new today. [Solve it](/practice/code/parking-ice-cream-truck/).
- **Sum of Min and Max:** the largest and the smallest of every window with two deques, modulo 1,000,000,007; new today. [Solve it](/practice/code/sum-of-min-and-max/).
- **Unique Letter:** the first letter that has not repeated, with a queue and a count; new today. [Solve it](/practice/code/unique-letter/).

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the largest or smallest of every window of B | a deque of positions, values going down or up | O(n) |
| both the largest and the smallest of every window | two deques | O(n) |
| the first one that has not repeated, for every prefix | a queue and a count | O(n) |
| check a string from both ends | a deque, or two indexes that move together | O(n) |
| add or remove at both ends | a `deque` | O(1) each |
| the sum or the count of every window | a running total: add the new, take off the old | O(n) |
| the k-th largest of every window | a heap, or a sorted structure | O(n log k) |

## A recipe

1. **Say what the window is**: the last `B` numbers, or everything so far.
2. **Say what can never win again**: for the largest, every number not larger than a new one.
3. **Keep positions** in the deque, so that you can see when the front has left.
4. **Drop from the back** what the new item beats, **push the new item**, then **drop from the front** what has left the window.
5. **Read the answer at the front**, once the first window is complete.
6. **Take the modulo** at every step if the answer is large.
7. **Check a window of 1, a window as long as the list, equal values, and a list that goes up and one that goes down.**
8. **Check against the slow way** on many small random inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The deque in Python | `collections.deque`: `append`, `appendleft`, `pop`, `popleft` | `list.insert(0, x)` and `list.pop(0)`: they shift every item |
| The deque in JavaScript | an array with a head and a tail index | `unshift` and `shift` in a hot loop on a big array |
| What the deque holds | **positions**, and `a[position]` for the value | values: there is then no way to tell that the front has left |
| Equal values in the largest | drop with `<=` or with `<`: both are right | assuming the deque never holds two equal values: with `<` it can |
| The deque for the smallest | drop from the back while the back is **not smaller**: `>=` | the comparison of the deque for the largest |
| A window that has not filled | add no answer until `i >= b - 1` | an answer for the first `b - 1` numbers |
| The front leaving | drop it when `front <= i - b` | `front < i - b`: the window is then one number too wide |
| A negative total modulo | add the modulus and take the `%` again in JavaScript | trusting `%` to give a number from 0 up |
| First unique of a stream | drop **all** the repeated letters from the front | dropping one letter, or looking at the front before counting the new letter |

## Cheat sheet

| When you see | Think |
|---|---|
| "the largest in every window of size B" | a deque of positions, values going down |
| "the smallest in every window" | a deque of positions, values going up |
| "the sum of the largest and the smallest" | two deques |
| "the first one that has not repeated" | a queue, a count, and drop the repeated front |
| "add or remove at both ends" | a deque |
| "the first window is not complete yet" | no answer until `i >= b - 1` |

```mermaid
flowchart TD
  Q["A window slides along a list"] --> A{"What is asked?"}
  A -->|"the largest"| D1["A deque of positions,<br>values going down"]
  A -->|"the smallest"| D2["A deque of positions,<br>values going up"]
  A -->|"both"| D3["Two deques"]
  A -->|"the first one not repeated"| QU["A queue and a count"]
  D1 --> R["Back: drop what the new one beats.<br>Front: drop what has left the window."]
  D2 --> R
  D3 --> R
  QU --> R2["Front: drop what has repeated."]
  R --> C["Check a window of 1, a full window,<br>equal values, up and down lists"]
  R2 --> C
```

## Real-world examples

- **Moving maximum of a signal.** A monitoring system that shows the highest latency in the last minute, a price chart with a rolling high, and a sensor that keeps its peak in the last second all keep a deque of the readings that could still be the peak.
- **A rate limiter.** A sliding-window limiter keeps the times of the last requests in a deque, drops the ones from the **front** that are older than the window, and adds each new one at the **back**.
- **A deque in a work-stealing scheduler.** Each worker takes its own tasks from one end, and a worker with nothing to do **steals** from the other end of someone else's deque, so the two never meet except when little is left.
- **Undo history with a limit.** A history of the last 100 actions pushes at the back and drops from the **front** when it is full, and an undo pops from the back.
- **First unique in a stream.** A fraud detector or a log analyser that asks "what is the first event that has not repeated" keeps a queue of the events seen once, and a count for each.

## Practice

### 1. By hand

Start with an empty deque. Push 1 at the back, push 2 at the back, push 3 at the front, pop the back, push 4 at the front. What is the deque, front first?

<details>
<summary>Answer</summary>

`1`, then `1 2`, then `3 1 2`; the pop at the back gives 2, leaving `3 1`; the push at the front gives **`4 3 1`**: the front is 4 and the back is 1.

</details>

### 2. The windows

The numbers are `5 1 4 2 3` and `B` is 3. Give the answers, and the numbers in the deque (front first) after each of the five numbers has been dealt with.

<details>
<summary>Answer</summary>

The answers are **5, 4, 4**. The deque, as values, is `5` after the 5, then `5 1` after the 1, then `5 4` after the 4 (the 1 is not larger than 4, so it is dropped from the back), then `4 2` after the 2 (the 5 has left the window, so it is dropped from the front), and `4 3` after the 3 (the 2 is dropped from the back). The first answer comes after the third number, and each answer is the front: 5, 4, 4.

</details>

### 3. Positions

Why does the deque hold **positions** and not the values?

<details>
<summary>Answer</summary>

The front must be dropped when it **leaves the window**, and that is a question about **where** the number is, not what it is. With the position `p` you can ask `p <= i - b` and also get the value as `a[p]`; with the value alone you cannot tell where it came from, and equal values in the list would make it worse.

</details>

### 4. Two deques

For the numbers `5 1 4 2 3` and `B` equal to 3, what is the sum of the largest plus the smallest of every window?

<details>
<summary>Answer</summary>

**17.** The windows are `5 1 4` (5 + 1 = 6), `1 4 2` (4 + 1 = 5) and `4 2 3` (4 + 2 = 6), and 6 + 5 + 6 = 17.

</details>

### 5. The first unique

What are the answers of Unique Letter for the stream `aabcbd`?

<details>
<summary>Answer</summary>

**a # b b c c.** After `a`: a. After `aa`: no letter is single, so #. After `aab`: b. After `aabc`: b is still the first single letter. After `aabcb`: the b has repeated, so c. After `aabcbd`: still c.

</details>

### 6. The shape of the deque

For the numbers `9 7 5 3 1` and `B` equal to 3, how many numbers does the deque hold at most, and how many are dropped from the back?

<details>
<summary>Answer</summary>

The numbers go **down**, so each new number is smaller than the back and nothing is ever dropped from the back: **0** are dropped from the back, and the deque holds as many numbers as the window, **3**. For a list that goes **up** the opposite happens: every new number drops everything, and the deque holds one number.

</details>

### 7. The cost

For 100,000 numbers, what is the largest number of moves in or out of the deque that the window maximum can make, and why does the width of the window not matter?

<details>
<summary>Answer</summary>

**200,000.** Every position goes in at the back **once** and comes out **at most once** (from the back or the front), so there are at most `2n` moves. The window only decides **when** a position comes out, not how many times.

</details>

### 8. Find the bug

A solution drops from the back while `a[back] < v` (strictly smaller) instead of `<=`. Is the answer still right?

<details>
<summary>Answer</summary>

**Yes.** Equal values stay in the deque, so the values go down **not strictly**, and the front is still the largest of the window: an equal value gives the same maximum. The only difference is that the deque can be longer (for `2 2 2 2` and `B = 3` it holds 3 numbers, where `<=` would keep 1). It is **not** right to use `>` or to compare positions instead of values.

</details>

## Project: a window lab

1. Write a **moving maximum** that works on a stream with no end: it takes one number at a time and gives the largest of the last `B`, with a deque that never holds more than `B` positions.
2. Write a **queue with a maximum**: `enqueue`, `dequeue` and `max` in O(1) amortised, using a deque of the numbers that could still be the maximum beside the queue.
3. Write the **sliding window median** in O(n log B) with two heaps, and say why a deque is not enough for it.
4. Write **Unique Letter for words**, not letters: the first word in the stream that has not repeated, with the same queue and a dictionary of counts.
5. Write the **sum of the largest minus the smallest of every window** by a different method: the prefix and suffix maxima of blocks of `B`, and check the two methods against each other on 1,000 random lists.
6. A challenge: for every window, report the **number of numbers larger than all the numbers after them in the window** (the size of the deque of the largest).
7. A challenge: write a **deque on a ring of cells** that doubles when it is full, and say which of head, tail and count you keep.

## Interview questions

> [!interview] "Find the maximum of every sliding window of size k."
> A deque of positions, with the values going down from front to back. For each new number drop from the back every position whose value is not larger, push the new position, drop the front if it has left the window, and the front is the answer once the first window is full. O(n), because each position goes in once and out at most once, and O(k) extra memory.

> [!interview] "Why a deque and not a heap for the sliding window maximum?"
> A heap gives O(n log k): every number goes in and the old ones have to be removed lazily. The deque is O(n), because it throws away the numbers that can never win at the moment a bigger number arrives.

> [!interview] "Find the sum of the largest and the smallest of every window."
> Two deques, one for the largest (values going down) and one for the smallest (values going up), updated together. Add the two fronts for each full window, and take the modulo at each step.

> [!interview] "Find the first non-repeating character in a stream, after each character."
> A count for every character and a queue of the characters in the order they arrived. After counting the new character and queueing it, drop characters from the front while the front's count is more than one. The front is the answer, or none if the queue is empty. O(n).

> [!interview] "How is a deque implemented?"
> As a ring buffer that doubles when it is full, or as a doubly linked list, or as blocks of arrays linked together (as `collections.deque` does). All of them give O(1) at both ends. A plain array is O(1) at only one end.

## Quiz

1. What can a deque do that a queue cannot?
   - A) Add and remove at both ends
   - B) Look at the front
   - C) Sort its items
   - D) Hold more items
2. Why is `list.insert(0, x)` a poor way to push at the front in Python?
   - A) It puts x at the back
   - B) It shifts every item already in the list
   - C) It only works on an empty list
   - D) It is not allowed
3. In the sliding window maximum, which positions does a new number drop from the back?
   - A) Those whose value is not larger than the new number
   - B) Those whose value is larger than the new number
   - C) All of them
   - D) None of them
4. Why does the deque of the sliding window maximum hold positions, and not values?
   - A) Positions are smaller
   - B) The position says when the front has left the window
   - C) Values cannot be compared
   - D) A deque cannot hold values
5. How many moves in or out of the deque can the sliding window maximum make, for n numbers?
   - A) At most `2n`
   - B) About `n * B`
   - C) About `n log n`
   - D) Exactly `n`
6. How is the deque for the smallest value of a window different from the deque for the largest?
   - A) The values go up from the front to the back
   - B) It is dropped from the front only
   - C) It holds values, not positions
   - D) It is not a deque
7. In JavaScript, what must be done when the sum of the largest and the smallest is taken modulo 1,000,000,007?
   - A) Nothing: `%` always gives a number from 0 up
   - B) Add the modulus and take the `%` again, because `%` of a negative number is negative
   - C) Use only positive numbers
   - D) Take the modulo at the end only
8. For Unique Letter, when is the front of the queue dropped?
   - A) When its count is more than 1
   - B) When its count is 1
   - C) When a new letter arrives
   - D) Never

<details>
<summary>Show Answer Key</summary>

1. **A**: add and remove at both ends.
2. **B**: every item already in the list shifts one place.
3. **A**: those whose value is not larger, because the new number is at least as big and stays longer.
4. **B**: the position says when the front has left the window.
5. **A**: each position goes in once and out at most once.
6. **A**: the values go up, and a new number drops everything that is not smaller.
7. **B**: add the modulus and take it again.
8. **A**: a letter whose count is more than 1 can never be the answer again.

</details>

For more practice, take the full quiz set [Queues and Deques: a deque from both ends, the largest of every window, two deques and the first letter not repeated](/practice/quiz/queues-and-deques-a-deque-from-both-ends-the-largest-of-every-window-two-deques-and-the-first-letter-not-repeated/) (16 questions).

## Glossary

- **Deque:** a double-ended queue: add and remove at the front and at the back, all in O(1).
- **Window:** `B` consecutive items of a list; a sliding window moves along one place at a time.
- **Monotone deque:** a deque whose values go only down (or only up) from the front to the back.
- **Position:** the index of an item in the list, kept in the deque so that the front can be dropped when it leaves the window.
- **Modulo:** the remainder after division; here 1,000,000,007, used to keep a large total small.
- **Stream:** items that arrive one at a time, where the answer is needed after each.
- **Amortised O(1):** O(1) on average over a whole run.

## Practice problems for this lecture

The problem map sets 3 coding problems for this lecture's day, and all three are new:

| Problem | Level | |
|---|---|---|
| Parking Ice Cream Truck: the largest of every window | Intermediate | [Solve it now](/practice/code/parking-ice-cream-truck/) |
| Sum of Min and Max: two deques | Intermediate | [Solve it now](/practice/code/sum-of-min-and-max/) |
| Unique Letter: a queue and a count | Intermediate | [Solve it now](/practice/code/unique-letter/) |

The tests check the answers, not the method, and the big ones (100,000 numbers, with windows of tens of thousands) are too big for the slow way. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Queues and Deques: a deque from both ends, the largest of every window, two deques and the first letter not repeated](/practice/quiz/queues-and-deques-a-deque-from-both-ends-the-largest-of-every-window-two-deques-and-the-first-letter-not-repeated/).

## Go deeper on the site

- [Queues](../01-queues/README.md): the queue, the ring of cells, and a queue made of two stacks
- [Stacks 2](../../05-advanced-dsa-2/13-stacks-2/README.md): the monotone stack, which drops from one end only
- [Two Pointers](../../05-advanced-dsa-2/04-two-pointers/README.md): the windows that move along a list
- The [problem map](/practice/problem-map/#lecture-61): this lecture's place in the program

## Further reading & sources

- [Double-ended queue](https://en.wikipedia.org/wiki/Double-ended_queue) (Wikipedia) - the deque, its operations and the ways to store it.
- [`collections.deque`](https://docs.python.org/3/library/collections.html#collections.deque) (Python documentation) - the deque to use in Python, with O(1) `append`, `appendleft`, `pop` and `popleft`.
- [Sliding window protocol](https://en.wikipedia.org/wiki/Sliding_window_protocol) (Wikipedia) - a sliding window in networking, a window of items that moves along a stream.
- [Amortized analysis](https://en.wikipedia.org/wiki/Amortized_analysis) (Wikipedia) - why each position going in once and out at most once makes the whole walk O(n).
