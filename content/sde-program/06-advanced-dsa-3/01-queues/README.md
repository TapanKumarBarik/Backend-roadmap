# Queues

<!-- hero: queue -->
**Track 06: Advanced DSA 3 · Lecture 60 of 182 · Day 61** · Prerequisites: [Stacks 1](../../05-advanced-dsa-2/12-stacks-1/README.md) (lecture 56): the stack, where the last in is the first out; [Trees 2](../../05-advanced-dsa-2/15-trees-2/README.md) (lecture 59): the queue that walked a tree level by level

> [!sixty]
> 1. **A queue serves people in the order they arrived** (first in, first out), with three operations that must all be O(1): join at the back, serve from the front, look at the front. A list with `pop(0)` serves from the front but shifts every other item: 3,000 people cost **4,498,500** item moves.
> 2. **A ring of cells makes every operation O(1):** keep a head (where the front is) and a count, write at `(head + count) % capacity`, and move the head on when someone is served. The tail wraps round to cell 0, and nothing is ever shifted.
> 3. **A queue can also be built out of two stacks:** push into an inbox, and when the outbox is empty pour the whole inbox into it, which reverses the order once. Each item moves at most once, so a run of 2,000 random steps moved 1,192 items for 1,210 people.
> 4. **A queue generates things in increasing order:** take a number off the front and put its children at the back. The 1,000th number made of the digits 1, 2 and 3 is 323,231, found by taking 1,000 numbers off a queue and not by testing 323,231 integers. Perfect Numbers is the same queue, mirrored.
> 5. **Anything that goes round to the back is a queue problem.** Task Scheduling (move the front to the back until it matches) and Reversing the first B items (a stack turns them round, then the rest goes round behind) both take O(1) a step with a `deque`, and both are easy to make O(n) a step by mistake.

## Roadmap

You used a queue in the last track without being told how it works: it walked a tree level by level. This lecture is about the **queue itself**: what it promises, how it is stored so that no operation is slow, and what a queue is good at: generating items in order, and moving items from the front to the back. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before.

The map lists four problems for this day, and the lecture also covers a queue made of two stacks, which is on the site already as [Queue Using Two Stacks](/practice/code/queue-using-two-stacks/). Four are new: [N Integers Containing Only 1, 2 and 3](/practice/code/n-integers-containing-only-1-2-3/), [Perfect Numbers](/practice/code/perfect-numbers/), [Task Scheduling](/practice/code/task-scheduling/) and [Reversing Elements of a Queue](/practice/code/reversing-elements-of-queue/). The map gives a one-line description of each and not its statement, so the statements on the site are our own: the numbers are listed in increasing order, a perfect number has an even number of digits, only the digits 1 and 2, and is a palindrome, and the task schedule is defined unit by unit in its statement.

After this lecture you will be able to:

- say what a queue promises, and name the three operations that have to be O(1)
- explain why `list.pop(0)` is slow and how a ring of cells or a `deque` avoids the shifting
- build a queue out of two stacks, and say why each item moves at most once
- generate numbers in increasing order with a queue instead of testing every integer
- simulate a rotating schedule in one step per unit of time
- reverse the first B items of a queue using only queue and stack operations

> [!key] A **queue** is first in, first out: items join at the **back** and leave from the **front**. All three operations (join, serve, look at the front) must cost O(1), which a list with `pop(0)` does not give, and a `deque` or a ring of cells does. A queue is the right tool when the answer must come **in the order things were found**: it generates in increasing order (the children of a number go in behind it), and it turns a "go round to the back" rule into one cheap step. Check the empty queue, a queue with one item, and the case where nothing needs to move.

## A puzzle: the last card

A deck of seven cards, numbered 1 to 7 from the top, lies face down. You repeat two moves until one card is left: **throw away the top card**, then **move the next top card to the bottom** of the deck.

Which card is left?

<details>
<summary>Answer</summary>

**6.** The deck is `1 2 3 4 5 6 7`. Throw away the 1, move the 2 to the bottom: `3 4 5 6 7 2`. Throw away the 3, move the 4: `5 6 7 2 4`. Throw away the 5, move the 6: `7 2 4 6`. Throw away the 7, move the 2: `4 6 2`. Throw away the 4, move the 6: `2 6`. Throw away the 2, move the 6: `6`. The deck is a **queue**: you take from the front and put at the back, and nothing in the middle is ever touched.

</details>

## The operations of a queue

A queue has three operations: **enqueue** (join at the back), **dequeue** (take the front off, and give it back) and **front** (look at the front without taking it), and a question: is it empty, and how many are in it? All of them should take O(1) time, however many people are waiting.

### By hand

Start with an empty queue. Enqueue 10, 20, 30. Dequeue once. Enqueue 40. What is the front, what is the size, and who is served next?

<details>
<summary>Answer</summary>

After the three joins the queue is `10 20 30` (the front is on the left). The dequeue gives **10**, leaving `20 30`. After the 40 joins it is `20 30 40`: the front is **20**, the size is **3**, and the 20 is served next.

</details>

### Step 1: a list

A Python list can be a queue: `append` to join and `pop(0)` to serve. `moves` counts the items that have to shift one place to the left when the front is taken.

````carousel

```python
class ListQueue:
    def __init__(self):
        self.items = []
        self.moves = 0

    def enqueue(self, x):
        self.items.append(x)

    def dequeue(self):
        self.moves += len(self.items) - 1  # every one behind shifts left
        return self.items.pop(0)

    def front(self):
        return self.items[0]

    def size(self):
        return len(self.items)


q = ListQueue()
for name in (10, 20, 30):
    q.enqueue(name)
print("dequeue:", q.dequeue())
q.enqueue(40)
print("front:", q.front(), "size:", q.size())

big = ListQueue()
for person in range(3000):
    big.enqueue(person)
while big.size():
    big.dequeue()
print("3000 people: moves =", big.moves)
```

```text
dequeue: 10
front: 20 size: 3
3000 people: moves = 4498500
```

<!-- slide -->

```javascript
class ListQueue {
  constructor() {
    this.items = [];
    this.moves = 0;
  }

  enqueue(x) {
    this.items.push(x);
  }

  dequeue() {
    this.moves += this.items.length - 1; // every one behind shifts left
    return this.items.shift();
  }

  front() {
    return this.items[0];
  }

  size() {
    return this.items.length;
  }
}

const q = new ListQueue();
for (const name of [10, 20, 30]) q.enqueue(name);
console.log("dequeue:", q.dequeue());
q.enqueue(40);
console.log("front:", q.front(), "size:", q.size());

const big = new ListQueue();
for (let person = 0; person < 3000; person++) big.enqueue(person);
while (big.size()) big.dequeue();
console.log("3000 people: moves =", big.moves);
```

```text
dequeue: 10
front: 20 size: 3
3000 people: moves = 4498500
```

````

The three operations give the right answers. But taking the front off a list moves **everything behind it**: serving 3,000 people one after the other makes **4,498,500 moves**, and the work grows with the square of the number of people.

### Step 2: a ring of cells

Do not move anybody. Keep the people in a fixed row of cells, a **head** that says where the front is, and a **count** that says how many are waiting. A person joins at the cell `(head + count) % capacity`, and when the front is served, only the head moves on by one, `(head + 1) % capacity`. The `%` makes the row a **ring**: after the last cell comes cell 0 again, so a queue can run for ever in a fixed amount of memory.

<!-- play: ring-queue -->
````carousel

```python
class RingQueue:
    def __init__(self, capacity):
        self.items = [0] * capacity
        self.head = 0  # where the front is
        self.count = 0

    def enqueue(self, x):
        if self.count == len(self.items):
            return False
        self.items[(self.head + self.count) % len(self.items)] = x
        self.count += 1
        return True

    def dequeue(self):
        x = self.items[self.head]
        self.head = (self.head + 1) % len(self.items)
        self.count -= 1
        return x


q = RingQueue(4)
for x in (10, 20, 30, 40):
    q.enqueue(x)
print("a fifth fits:", "yes" if q.enqueue(50) else "no")
print("served:", q.dequeue(), q.dequeue())
q.enqueue(50)
q.enqueue(60)  # these two wrap round to the start
print("cells:", *q.items, "head =", q.head, "count =", q.count)

big = RingQueue(3000)
for person in range(3000):
    big.enqueue(person)
ok = all(big.dequeue() == person for person in range(3000))
print("3000 people served in order:", "yes" if ok else "no", "and 0 moves")
```

```text
a fifth fits: no
served: 10 20
cells: 50 60 30 40 head = 2 count = 4
3000 people served in order: yes and 0 moves
```

<!-- slide -->

```javascript
class RingQueue {
  constructor(capacity) {
    this.items = new Array(capacity).fill(0);
    this.head = 0; // where the front is
    this.count = 0;
  }

  enqueue(x) {
    if (this.count === this.items.length) return false;
    this.items[(this.head + this.count) % this.items.length] = x;
    this.count++;
    return true;
  }

  dequeue() {
    const x = this.items[this.head];
    this.head = (this.head + 1) % this.items.length;
    this.count--;
    return x;
  }
}

const q = new RingQueue(4);
for (const x of [10, 20, 30, 40]) q.enqueue(x);
console.log("a fifth fits:", q.enqueue(50) ? "yes" : "no");
console.log("served:", q.dequeue(), q.dequeue());
q.enqueue(50);
q.enqueue(60); // these two wrap round to the start
console.log("cells:", ...q.items, "head =", q.head, "count =", q.count);

const big = new RingQueue(3000);
for (let person = 0; person < 3000; person++) big.enqueue(person);
let ok = true;
for (let person = 0; person < 3000; person++) {
  if (big.dequeue() !== person) ok = false;
}
const word = ok ? "yes" : "no";
console.log("3000 people served in order:", word, "and 0 moves");
```

```text
a fifth fits: no
served: 10 20
cells: 50 60 30 40 head = 2 count = 4
3000 people served in order: yes and 0 moves
```

````

The fifth person is turned away, because the four cells are full. After two are served, the 50 and the 60 join at the **start** of the row (they wrapped round), and the queue is `30 40 50 60` read from the head, which is cell 2. 3,000 people are served in the order they joined, with **no moves** at all: every operation is a few steps of arithmetic. (A queue that can grow instead keeps a ring and doubles it when it is full, which is what `collections.deque` does for you.)

### Step 3: two stacks

If all you have are two stacks (the last lecture's tool), a queue can still be made. People join by being **pushed on the inbox**. To serve, take from the **outbox**; when the outbox is empty, **pour the whole inbox into it**, one item at a time. Pouring reverses the order once, so the person who joined first is now on top. This is the problem [Queue Using Two Stacks](/practice/code/queue-using-two-stacks/).

````carousel

```python
class TwoStackQueue:
    def __init__(self):
        self.inbox = []
        self.outbox = []
        self.moves = 0

    def enqueue(self, x):
        self.inbox.append(x)

    def dequeue(self):
        if not self.outbox:  # only when the outbox is empty
            while self.inbox:
                self.outbox.append(self.inbox.pop())
                self.moves += 1
        return self.outbox.pop()


q = TwoStackQueue()
for x in (1, 2, 3):
    q.enqueue(x)
first = q.dequeue()
q.enqueue(4)
print("served:", first, q.dequeue(), q.dequeue(), q.dequeue())

x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 30003
    return x % n


fast, ref, wrong, items, next_id = TwoStackQueue(), [], 0, 0, 0
for _ in range(2000):
    if ref and rnd(1000) < 400:
        if fast.dequeue() != ref.pop(0):
            wrong += 1
    else:
        fast.enqueue(next_id)
        ref.append(next_id)
        next_id += 1
print("2000 random steps:", wrong, "wrong")
print(next_id, "people joined, items moved:", fast.moves)
```

```text
served: 1 2 3 4
2000 random steps: 0 wrong
1210 people joined, items moved: 1192
```

<!-- slide -->

```javascript
class TwoStackQueue {
  constructor() {
    this.inbox = [];
    this.outbox = [];
    this.moves = 0;
  }

  enqueue(x) {
    this.inbox.push(x);
  }

  dequeue() {
    if (this.outbox.length === 0) { // only when the outbox is empty
      while (this.inbox.length) {
        this.outbox.push(this.inbox.pop());
        this.moves++;
      }
    }
    return this.outbox.pop();
  }
}

const q = new TwoStackQueue();
for (const x of [1, 2, 3]) q.enqueue(x);
const first = q.dequeue();
q.enqueue(4);
console.log("served:", first, q.dequeue(), q.dequeue(), q.dequeue());

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 30003;
  return x % n;
}

const fast = new TwoStackQueue();
const ref = [];
let wrong = 0;
let nextId = 0;
for (let step = 0; step < 2000; step++) {
  if (ref.length && rnd(1000) < 400) {
    if (fast.dequeue() !== ref.shift()) wrong++;
  } else {
    fast.enqueue(nextId);
    ref.push(nextId);
    nextId++;
  }
}
console.log("2000 random steps:", wrong, "wrong");
console.log(nextId, "people joined, items moved:", fast.moves);
```

```text
served: 1 2 3 4
2000 random steps: 0 wrong
1210 people joined, items moved: 1192
```

````

The four are served in the order 1, 2, 3, 4, although the 4 joined in the middle. Checked against a plain list for 2,000 random joins and serves: **0 wrong**. A dequeue can be slow (it may pour a whole inbox), but each item is poured **at most once** in its life: in that run 1,210 people joined and 1,192 items moved. So over any run the work is O(1) per operation **on average**, which is called an *amortised* O(1).

## Generating numbers with a queue

[N Integers Containing Only 1, 2 and 3](/practice/code/n-integers-containing-only-1-2-3/): list the first N positive integers whose digits are only 1, 2 and 3, in increasing order.

### By hand

Write the first 13 such numbers. What comes after 33?

<details>
<summary>Answer</summary>

**1, 2, 3, 11, 12, 13, 21, 22, 23, 31, 32, 33, 111.** After the two-digit numbers (nine of them) come the three-digit ones, and the first of those is 111. Each number is a shorter one with a 1, a 2 or a 3 added at the end: 11, 12 and 13 come from 1; 21, 22 and 23 from 2; and so on.

</details>

### Step 1: test every integer

Count up from 1, check that every digit is 1, 2 or 3, and stop after the N-th one that passes.

````carousel

```python
def only_123(x):
    return all(d in "123" for d in str(x))


def nth_slow(n):
    x, looked, found = 0, 0, 0
    while found < n:
        x += 1
        looked += 1
        if only_123(x):
            found += 1
    return x, looked


first = [nth_slow(n)[0] for n in range(1, 13)]
print(*first)
print("N = 12:", nth_slow(12)[1], "numbers tested")
x, looked = nth_slow(1000)
print("N = 1000:", x, "after", looked, "numbers tested")
```

```text
1 2 3 11 12 13 21 22 23 31 32 33
N = 12: 33 numbers tested
N = 1000: 323231 after 323231 numbers tested
```

<!-- slide -->

```javascript
function only123(x) {
  return [...String(x)].every((d) => "123".includes(d));
}

function nthSlow(n) {
  let x = 0;
  let looked = 0;
  let found = 0;
  while (found < n) {
    x++;
    looked++;
    if (only123(x)) found++;
  }
  return [x, looked];
}

const first = [];
for (let n = 1; n <= 12; n++) first.push(nthSlow(n)[0]);
console.log(...first);
console.log("N = 12:", nthSlow(12)[1], "numbers tested");
const [x, looked] = nthSlow(1000);
console.log("N = 1000:", x, "after", looked, "numbers tested");
```

```text
1 2 3 11 12 13 21 22 23 31 32 33
N = 12: 33 numbers tested
N = 1000: 323231 after 323231 numbers tested
```

````

The first 12 are right, found after testing 33 integers. But the 1,000th number is 323,231, and the program has tested **323,231 integers** to find it: nearly all of them are rejected, and the gaps between the good ones grow with every digit.

### Step 2: a queue of what comes next

Look at the list the other way round: the numbers of two digits are the numbers of one digit with a 1, a 2 or a 3 added. So start a **queue** with 1, 2, 3. Take the number at the front: it is the next one in increasing order (shorter numbers always come before longer ones, and numbers of the same length were put in in order). Then put its three children, `x*10 + 1`, `x*10 + 2` and `x*10 + 3`, at the **back**. A number is put in once and taken out once.

````carousel

```python
from collections import deque


def first_n(n):
    out, queue = [], deque([1, 2, 3])
    while len(out) < n:
        x = queue.popleft()
        out.append(x)
        for d in (1, 2, 3):
            queue.append(x * 10 + d)
    return out


def only_123(x):
    return all(d in "123" for d in str(x))


def slow_list(count):
    out, x = [], 0
    while len(out) < count:  # test every integer, once
        x += 1
        if only_123(x):
            out.append(x)
    return out


print(*first_n(12))
slow = slow_list(300)
wrong = 0
for n in range(1, 301):
    if first_n(n)[-1] != slow[n - 1]:
        wrong += 1
print("N = 1..300 against testing every number:", wrong, "wrong")
big = first_n(1000)
print("N = 1000:", big[-1], "after", len(big), "numbers off the queue")
```

```text
1 2 3 11 12 13 21 22 23 31 32 33
N = 1..300 against testing every number: 0 wrong
N = 1000: 323231 after 1000 numbers off the queue
```

<!-- slide -->

```javascript
function firstN(n) {
  const out = [];
  const queue = [1, 2, 3];
  let head = 0; // a queue as an array and a head index
  while (out.length < n) {
    const x = queue[head++];
    out.push(x);
    for (const d of [1, 2, 3]) queue.push(x * 10 + d);
  }
  return out;
}

function only123(x) {
  return [...String(x)].every((d) => "123".includes(d));
}

function slowList(count) {
  const out = [];
  let x = 0;
  while (out.length < count) { // test every integer, once
    x++;
    if (only123(x)) out.push(x);
  }
  return out;
}

console.log(...firstN(12));
const slow = slowList(300);
let wrong = 0;
for (let n = 1; n <= 300; n++) {
  const got = firstN(n);
  if (got[got.length - 1] !== slow[n - 1]) wrong++;
}
console.log("N = 1..300 against testing every number:", wrong, "wrong");
const big = firstN(1000);
console.log("N = 1000:", big[big.length - 1], "after", big.length,
  "numbers off the queue");
```

```text
1 2 3 11 12 13 21 22 23 31 32 33
N = 1..300 against testing every number: 0 wrong
N = 1000: 323231 after 1000 numbers off the queue
```

````

Checked against testing every integer for N from 1 to 300: **0 wrong**. The 1,000th number, 323,231, comes after taking **1,000** numbers off the queue, not 323,231 tests.

### Perfect Numbers: the same queue, mirrored

[Perfect Numbers](/practice/code/perfect-numbers/): a perfect number has an **even number of digits**, uses **only 1 and 2**, and is a **palindrome**. The first are 11, 22, 1111, 1221, 2112, 2222. Find the A-th.

A palindrome of even length is a **half followed by its mirror image**, and the half can be any number made of 1 and 2. So the perfect numbers in increasing order come from the halves in increasing order: 1, 2, 11, 12, 21, 22, 111, ... Those come out of the same kind of queue, with two children instead of three.

````carousel

```python
from collections import deque


def halves(a):
    """The A-th number made only of 1 and 2, in increasing order."""
    queue = deque([1, 2])
    for _ in range(a - 1):
        x = queue.popleft()
        queue.append(x * 10 + 1)
        queue.append(x * 10 + 2)
    return queue[0]


def perfect(a):
    s = str(halves(a))
    return int(s + s[::-1])


def is_perfect(x):
    s = str(x)
    return len(s) % 2 == 0 and all(c in "12" for c in s) and s == s[::-1]


def slow(a):
    x, found = 0, 0
    while found < a:
        x += 1
        if is_perfect(x):
            found += 1
    return x


print(*[perfect(a) for a in range(1, 11)])
print("A = 10 by testing every number: tested", slow(10), "numbers")
wrong = 0
for a in range(1, 15):
    if perfect(a) != slow(a):
        wrong += 1
print("A = 1..14 against testing every number:", wrong, "wrong")
print("A = 1000:", perfect(1000))
```

```text
11 22 1111 1221 2112 2222 111111 112211 121121 122221
A = 10 by testing every number: tested 122221 numbers
A = 1..14 against testing every number: 0 wrong
A = 1000: 222212112211212222
```

<!-- slide -->

```javascript
function halves(a) {
  const queue = [1, 2];
  let head = 0;
  for (let i = 0; i < a - 1; i++) {
    const x = queue[head++];
    queue.push(x * 10 + 1);
    queue.push(x * 10 + 2);
  }
  return queue[head];
}

function perfect(a) {
  const s = String(halves(a));
  // a string: 18 digits are too many for a Number
  return s + [...s].reverse().join("");
}

function isPerfect(x) {
  const s = String(x);
  return s.length % 2 === 0 && /^[12]+$/.test(s)
    && s === [...s].reverse().join("");
}

function slow(a) {
  let x = 0;
  let found = 0;
  while (found < a) {
    x++;
    if (isPerfect(x)) found++;
  }
  return x;
}

console.log(...Array.from({ length: 10 }, (_, i) => perfect(i + 1)));
console.log("A = 10 by testing every number: tested", slow(10), "numbers");
let wrong = 0;
for (let a = 1; a <= 14; a++) if (Number(perfect(a)) !== slow(a)) wrong++;
console.log("A = 1..14 against testing every number:", wrong, "wrong");
console.log("A = 1000:", perfect(1000));
```

```text
11 22 1111 1221 2112 2222 111111 112211 121121 122221
A = 10 by testing every number: tested 122221 numbers
A = 1..14 against testing every number: 0 wrong
A = 1000: 222212112211212222
```

````

The first ten are 11, 22, 1111, 1221, 2112, 2222, 111111, 112211, 121121 and 122221. Testing every integer reaches the tenth after **122,221** tests; the queue takes it after 10 steps. Checked against testing every integer for A from 1 to 14: **0 wrong**. The 1,000th is 222212112211212222: 18 digits, so the number is kept as a **string** (and in a language with 64-bit numbers it would not even fit in one).

## Task Scheduling: the front goes round to the back

[Task Scheduling](/practice/code/task-scheduling/): a queue holds different tasks, and they must be run in a given order. Every unit of time, look at the front task and at the task that is wanted next: if they are the same, run it (it leaves the queue); if not, move it to the back. Count the units until everything has run.

### By hand

The queue is `1 2 3 4` (the front is on the left) and the order wanted is `2 1 4 3`. How many units?

<details>
<summary>Answer</summary>

**8.** Unit 1: the front is 1 but 2 is wanted, so the 1 goes to the back (`2 3 4 1`). Unit 2: run the 2 (`3 4 1`). Wanted: 1. Units 3 and 4: the 3 and then the 4 go to the back (`1 3 4`). Unit 5: run the 1 (`3 4`). Wanted: 4. Unit 6: the 3 goes to the back (`4 3`). Unit 7: run the 4. Unit 8: run the 3.

</details>

### Step 1: a list

Follow the statement: for every task wanted, move the front to the back until it is the wanted one, then run it. With a list, a move is `append(pop(0))`, which shifts every item behind the front. `moves` counts those shifts.

````carousel

```python
def schedule_list(a, b):
    queue, time, moves = a[:], 0, 0
    for want in b:
        while queue[0] != want:
            queue.append(queue.pop(0))  # to the back
            moves += len(queue) - 1  # every one behind shifts left
            time += 1
        queue.pop(0)  # the front is the task to run
        moves += len(queue)
        time += 1
    return time, moves


print(schedule_list([1, 2, 3, 4], [2, 1, 4, 3]))
n = 1500
a = list(range(1, n + 1))
print(schedule_list(a, a[::-1]))
```

```text
(8, 14)
(1125750, 1124999500)
```

<!-- slide -->

```javascript
function scheduleList(a, b) {
  const queue = a.slice();
  let time = 0;
  let moves = 0;
  for (const want of b) {
    while (queue[0] !== want) {
      queue.push(queue.shift()); // to the back
      moves += queue.length - 1; // every one behind shifts left
      time++;
    }
    queue.shift(); // the front is the task to run
    moves += queue.length;
    time++;
  }
  return [time, moves];
}

const show = ([t, m]) => `(${t}, ${m})`;
console.log(show(scheduleList([1, 2, 3, 4], [2, 1, 4, 3])));
const n = 1500;
const a = Array.from({ length: n }, (_, i) => i + 1);
console.log(show(scheduleList(a, a.slice().reverse())));
```

```text
(8, 14)
(1125750, 1124999500)
```

````

The small example gives 8 units, as by hand. For 1,500 tasks wanted in the **opposite** order every task has to go all the way round, and the time is 1+2+...+1,500 = **1,125,750 units**. With a list each unit also shifts about 1,000 items: **1,124,999,500** item moves in all, more than a thousand times the number of units.

### Step 2: a deque

The units are the same, and the answer cannot be smaller (the rule makes every unit one move or one run), so the only thing to fix is the **cost of a unit**. A `deque` moves the front to the back in O(1). In the JavaScript version the same thing is an array with a head index.

````carousel

```python
from collections import deque


def schedule(a, b):
    queue, time = deque(a), 0
    for want in b:
        while queue[0] != want:
            queue.append(queue.popleft())
            time += 1
        queue.popleft()
        time += 1
    return time


def by_distance(a, b):
    """The same time, from positions: how many are left between."""
    order, time, at = list(a), 0, 0  # `at` = where the front is
    for want in b:
        k = order.index(want)
        time += (k - at) % len(order) + 1
        order.pop(k)
        at = k if k < len(order) else 0
    return time


print(schedule([1, 2, 3, 4], [2, 1, 4, 3]))
n = 1500
a = list(range(1, n + 1))
print(schedule(a, a[::-1]), "time units, O(1) each")
x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = 0
for _ in range(300):
    size = 1 + rnd(9)
    a = list(range(size))
    b = a[:]
    for i in range(size - 1, 0, -1):
        j = rnd(i + 1)
        b[i], b[j] = b[j], b[i]
    if schedule(a, b) != by_distance(a, b):
        wrong += 1
print("300 random cases against counting positions:", wrong, "wrong")
```

```text
8
1125750 time units, O(1) each
300 random cases against counting positions: 0 wrong
```

<!-- slide -->

```javascript
function schedule(a, b) {
  const queue = a.slice();
  let head = 0; // a queue as an array and a head index
  let time = 0;
  for (const want of b) {
    while (queue[head] !== want) {
      queue.push(queue[head++]);
      time++;
    }
    head++;
    time++;
  }
  return time;
}

function byDistance(a, b) {
  const order = a.slice();
  let time = 0;
  let at = 0; // where the front is
  for (const want of b) {
    const k = order.indexOf(want);
    time += ((k - at) % order.length + order.length) % order.length + 1;
    order.splice(k, 1);
    at = k < order.length ? k : 0;
  }
  return time;
}

console.log(schedule([1, 2, 3, 4], [2, 1, 4, 3]));
const n = 1500;
const a = Array.from({ length: n }, (_, i) => i + 1);
console.log(schedule(a, a.slice().reverse()), "time units, O(1) each");
let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const size = 1 + rnd(9);
  const a2 = Array.from({ length: size }, (_, i) => i);
  const b = a2.slice();
  for (let i = size - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [b[i], b[j]] = [b[j], b[i]];
  }
  if (schedule(a2, b) !== byDistance(a2, b)) wrong++;
}
console.log("300 random cases against counting positions:", wrong, "wrong");
```

```text
8
1125750 time units, O(1) each
300 random cases against counting positions: 0 wrong
```

````

The example gives 8, and the 1,500 tasks in the opposite order give the same 1,125,750 units, with O(1) each. Checked against a different method for 300 random cases: **0 wrong**. That method moves nothing: the time to reach a task is the number of tasks still waiting **between the front and that task**, counted round the ring, plus one for the run. (The simulation does as many steps as there are units, which can be about n²/2, so the problem keeps n at 2,000 or less; the project asks for the faster count.)

## Reversing the first B items of a queue

[Reversing Elements of a Queue](/practice/code/reversing-elements-of-queue/): reverse the order of the first B items of a queue and leave the others as they were.

### By hand

The queue is `1 2 3 4 5 6` (the front on the left) and B is 4. What is the result? And if only a queue and a stack may be used, in which order do the items move?

<details>
<summary>Answer</summary>

**4 3 2 1 5 6.** With a queue and a stack: take the 1, 2, 3, 4 off the front and push them on the stack (the 4 is on top). Pop the stack and put each at the back: the queue is `5 6 4 3 2 1`. The 5 and the 6 are in the wrong place, so take each off the front and put it at the back: `4 3 2 1 5 6`.

</details>

### Step 1: a slice

In Python a list slice does it in one line: reverse the first B and keep the rest.

````carousel

```python
def reverse_first_slice(a, b):
    return a[:b][::-1] + a[b:]


print(reverse_first_slice([1, 2, 3, 4, 5, 6], 4))
print(reverse_first_slice([1, 2, 3, 4, 5, 6], 1))
print(reverse_first_slice([1, 2, 3, 4, 5, 6], 6))
```

```text
[4, 3, 2, 1, 5, 6]
[1, 2, 3, 4, 5, 6]
[6, 5, 4, 3, 2, 1]
```

<!-- slide -->

```javascript
function reverseFirstSlice(a, b) {
  return a.slice(0, b).reverse().concat(a.slice(b));
}

const show = (list) => "[" + list.join(", ") + "]";
console.log(show(reverseFirstSlice([1, 2, 3, 4, 5, 6], 4)));
console.log(show(reverseFirstSlice([1, 2, 3, 4, 5, 6], 1)));
console.log(show(reverseFirstSlice([1, 2, 3, 4, 5, 6], 6)));
```

```text
[4, 3, 2, 1, 5, 6]
[1, 2, 3, 4, 5, 6]
[6, 5, 4, 3, 2, 1]
```

````

The three answers are right, and for a list this is a fine solution. But a queue does not let you index or slice: it only lets you look at the front and put things at the back.

### Step 2: a stack and a rotation

A **stack** turns the order round, so push the first B items on it as they come off the front, then pop them all to the back of the queue. They are now behind the other `n - B` items, so send those round, one at a time, from the front to the back. Count the operations: `B` pushes, `B` pops, and `n - B` rotations.

````carousel

```python
from collections import deque


def reverse_first(a, b):
    queue, stack, ops = deque(a), [], 0
    for _ in range(b):  # the first b go onto a stack
        stack.append(queue.popleft())
        ops += 1
    while stack:  # and come off the stack to the back
        queue.append(stack.pop())
        ops += 1
    for _ in range(len(a) - b):  # the rest go round to the back
        queue.append(queue.popleft())
        ops += 1
    return list(queue), ops


print(*reverse_first([1, 2, 3, 4, 5, 6], 4)[0])
x = 3


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


wrong = 0
for _ in range(300):
    size = 1 + rnd(12)
    a = [rnd(50) for _ in range(size)]
    b = rnd(size + 1)
    if reverse_first(a, b)[0] != a[:b][::-1] + a[b:]:
        wrong += 1
print("300 random cases against the slice:", wrong, "wrong")
ops = reverse_first(list(range(2000)), 700)[1]
print("2000 items, B = 700:", ops, "ops")
```

```text
4 3 2 1 5 6
300 random cases against the slice: 0 wrong
2000 items, B = 700: 2700 ops
```

<!-- slide -->

```javascript
function reverseFirst(a, b) {
  const queue = a.slice();
  let head = 0;
  const stack = [];
  let ops = 0;
  for (let i = 0; i < b; i++) { // the first b go onto a stack
    stack.push(queue[head++]);
    ops++;
  }
  while (stack.length) { // and come off the stack to the back
    queue.push(stack.pop());
    ops++;
  }
  for (let i = 0; i < a.length - b; i++) { // the rest go round to the back
    queue.push(queue[head++]);
    ops++;
  }
  return [queue.slice(head), ops];
}

console.log(...reverseFirst([1, 2, 3, 4, 5, 6], 4)[0]);
let x = 3;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const size = 1 + rnd(12);
  const a = Array.from({ length: size }, () => rnd(50));
  const b = rnd(size + 1);
  const want = a.slice(0, b).reverse().concat(a.slice(b));
  if (reverseFirst(a, b)[0].join() !== want.join()) wrong++;
}
console.log("300 random cases against the slice:", wrong, "wrong");
const big = Array.from({ length: 2000 }, (_, i) => i);
console.log("2000 items, B = 700:", reverseFirst(big, 700)[1], "ops");
```

```text
4 3 2 1 5 6
300 random cases against the slice: 0 wrong
2000 items, B = 700: 2700 ops
```

````

The first answer is 4 3 2 1 5 6. Checked against the slice for 300 random queues: **0 wrong**. For 2,000 items and B = 700 it takes **2,700 operations**: n + B, each O(1). If the second half is forgotten (the rotation), the right items come out in the wrong order: 5 6 4 3 2 1.

## What you already know

- **Queue Using Two Stacks:** the inbox and the outbox of step 3, on the site already. [Solve it](/practice/code/queue-using-two-stacks/).
- **Level order of a tree:** the queue of the last track, which took exactly `len(queue)` nodes for a level. [Trees 2](../../05-advanced-dsa-2/15-trees-2/README.md).
- **The stack:** last in, first out, used here to turn a group of items round. [Stacks 1](../../05-advanced-dsa-2/12-stacks-1/README.md).

## The day's problems

- **N Integers Containing Only 1, 2 and 3:** a queue of numbers, each followed by its three children; new today. [Solve it](/practice/code/n-integers-containing-only-1-2-3/).
- **Perfect Numbers:** the same queue with two digits, and each half mirrored; new today. [Solve it](/practice/code/perfect-numbers/).
- **Task Scheduling:** move the front to the back until it matches; new today. [Solve it](/practice/code/task-scheduling/).
- **Reversing Elements of a Queue:** a stack to turn the first B round, and a rotation for the rest; new today. [Solve it](/practice/code/reversing-elements-of-queue/).
- **Queue Using Two Stacks:** an inbox and an outbox; on the site already. [Solve it](/practice/code/queue-using-two-stacks/).

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| first come, first served | a queue: `deque`, or a ring of cells | O(1) each step |
| "the next in order", each item makes more items | a queue of what is waiting; put the children behind | O(n) |
| move the front to the back | `append(popleft())` on a `deque` | O(1) each |
| only stacks are allowed | an inbox and an outbox, pour when the outbox is empty | O(1) amortised |
| turn a group round | push on a stack and pop it back | O(group) |
| a fixed amount of memory, a stream | a ring: head, count and `%` | O(1) each |
| the n-th item of a sequence with a rule | a formula, if there is one (the project) | O(log n) |

## A recipe

1. **Say what the queue holds**: tasks, numbers, tree nodes, people.
2. **Say what joins, and when**: the children of what was taken out, or what the rule moves to the back.
3. **Pick the store**: a `deque` for a queue that grows and shrinks, a ring for a fixed size, never `pop(0)` on a list.
4. **Take from the front, and put at the back**, in that order, so the order of the answers is the order of arrival.
5. **Read the size once** if you process in rounds.
6. **Check the empty queue, a queue of one, and the case where nothing moves.**
7. **Check against the slow way** on many small inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A queue in Python | `collections.deque` and `popleft()` | `list.pop(0)`, which shifts every item |
| A queue in JavaScript | an array with a head index (or a ring) | `shift()` in a hot loop on a big array |
| Generating in order | take the front, then put its children at the back | putting the children in before taking, or in the wrong order |
| A ring of cells | the tail is `(head + count) % capacity` | `tail` and `head` alone: they are equal both when it is empty and when it is full |
| A full ring | check `count == capacity` before a join | writing over the front |
| Two stacks | pour only when the outbox is **empty** | pouring on every dequeue, which mixes the order |
| Big numbers | keep them as strings when they are long | a 64-bit number (an 18-digit half and its mirror do not fit) |
| Reversing the first B | send the other `n - B` round behind afterwards | stopping after the stack: the order is then wrong |
| A rotating schedule | `append(popleft())` | `append(pop(0))` on a list: a billion item moves |

## Cheat sheet

| When you see | Think |
|---|---|
| "first in, first out", "in order of arrival" | a queue |
| "the next number in order", "level by level" | a queue of what comes next |
| "move to the back", "go round" | `append(popleft())` |
| "using only stacks" | an inbox and an outbox |
| "a fixed buffer", "a stream" | a ring: head, count, `%` |
| "reverse the first k" | a stack, then rotate the rest |

```mermaid
flowchart TD
  Q["Items must come out<br>in the order they went in"] --> S{"How is it stored?"}
  S -->|"grows and shrinks"| D["A deque: append and popleft"]
  S -->|"fixed size"| R["A ring: head, count, %"]
  S -->|"only stacks"| T["Inbox and outbox:<br>pour when the outbox is empty"]
  D --> U{"What goes in at the back?"}
  R --> U
  T --> U
  U -->|"the children of what came out"| G["Generate in order"]
  U -->|"the front itself"| M["Go round: a schedule or a rotation"]
  G --> C["Check the empty queue<br>and a queue of one"]
  M --> C
```

## Real-world examples

- **Waiting lines in software.** A print queue, a job queue and a message broker all serve in the order of arrival, and the worker that takes the next job takes from the front. Rate limiters and schedulers are queues with rules about who goes next.
- **Buffers between two speeds.** A network card, an audio player and a log writer each keep a **ring buffer**: a producer writes at the tail while a consumer reads from the head, with no copying and no allocation.
- **Round-robin.** A process scheduler gives each program a slice of time and puts it at the **back** when the slice is over, which is the Task Scheduling rule.
- **Generating in order.** Breadth-first search of a graph, a web crawler and a shortest path in a maze all put what they find at the back of a queue and take the nearest from the front.
- **Undo and redo, and browsers.** These use stacks, and the **two stacks make a queue** trick is how a functional language, which has no mutable queue, still gets O(1) amortised operations.

## Practice

### 1. By hand

A queue starts empty. Enqueue 5, 6, 7, dequeue twice, enqueue 8. What is the queue, and what does the third dequeue give?

<details>
<summary>Answer</summary>

After the three joins `5 6 7`; the two dequeues give 5 and 6, leaving `7`; then `7 8`. The third dequeue (the next one) gives **7**.

</details>

### 2. The ring

A ring of 5 cells has its head at cell 3 and holds 3 people. In which cell does the next person join? And if the head is at cell 4 and 5 people are waiting?

<details>
<summary>Answer</summary>

`(3 + 3) % 5 = 1`: **cell 1**, after wrapping round. In the second case the ring is **full** (count 5 = capacity 5), and the next person cannot join: `(4 + 5) % 5 = 4` is the cell of the head, which would overwrite the front.

</details>

### 3. Two stacks

The inbox is `1 2 3` (3 on top) and the outbox is empty. What does the first dequeue do, and what are the stacks after it?

<details>
<summary>Answer</summary>

The outbox is empty, so the inbox is poured into it: the 3 goes first, then the 2, then the 1, so the outbox is `3 2 1` with the **1 on top**. The dequeue pops the 1. The inbox is empty and the outbox holds `3 2` with the 2 on top: the next dequeue gives 2, with no pouring.

</details>

### 4. Numbers

What are the first six numbers made of the digits 1, 2 and 3 that are written next, after 3, by taking from the queue? Write the queue after 11 has been taken.

<details>
<summary>Answer</summary>

The next six are **11, 12, 13, 21, 22, 23**. Start with the queue `1 2 3`. Take 1 and add 11 12 13 (queue `2 3 11 12 13`), take 2 and add 21 22 23, take 3 and add 31 32 33, then take 11. The queue after the 11 is taken, with its children added, is `12 13 21 22 23 31 32 33 111 112 113`.

</details>

### 5. A perfect number

What is the 7th perfect number, and which half does it come from?

<details>
<summary>Answer</summary>

The halves are 1, 2, 11, 12, 21, 22, 111, ...: the 7th half is **111**, so the 7th perfect number is **111111**.

</details>

### 6. A schedule

The queue is `3 1 2` and the order wanted is `1 2 3`. How many units?

<details>
<summary>Answer</summary>

**4.** The 3 is at the front but the 1 is wanted, so the 3 goes to the back (unit 1, the queue is `1 2 3`). The 1 is run (unit 2). The 2 is now at the front and wanted: run (unit 3). The 3 is at the front and wanted: run (unit 4). One move and three runs.

</details>

### 7. Reverse the first three

The queue is `1 2 3 4 5` and B is 3. Give the stack after the first three are pushed, and the queue at the end.

<details>
<summary>Answer</summary>

The stack is `1 2 3` with the **3 on top**. Popping all three to the back of the queue gives `4 5 3 2 1`. Then the other `n - B = 2` items, the 4 and the 5, go from the front round to the back one at a time: `5 3 2 1 4`, then `3 2 1 4 5`. The result is **3 2 1 4 5**.

</details>

### 8. Find the bug

A ring queue computes the tail as `head + count` with no `% capacity`. Give a sequence of operations that breaks it.

<details>
<summary>Answer</summary>

With capacity 4: enqueue 10, 20, 30, 40, dequeue twice (head is 2, count is 2), enqueue 50: the tail is `2 + 2 = 4`, which is **past the last cell** (cells are 0 to 3). The write fails or goes outside the array, although two cells at the start are free.

</details>

## Project: a queue lab

1. Write a **ring queue** that grows: when it is full, make a ring of twice the size and copy the items in order, starting at the head. Show that the cost per operation is O(1) amortised.
2. Write a **queue with a maximum**: `enqueue`, `dequeue` and `max` in O(1) amortised, with two stacks that each keep their own maximum.
3. Write the **Josephus puzzle** (the puzzle at the start, for n cards) with a `deque`, and check it against the formula for the card that is left: write n as 2^k + L, and the last card is 2L (or n when L is 0).
4. Write **Perfect Numbers** with no queue: the A-th half is `A + 1` in binary without its leading 1, with 0 written as 1 and 1 as 2. Say what it costs.
5. Write **Task Scheduling** in O(n log n): keep a tree of counts (a Fenwick tree) of the tasks still waiting, and count the ones between the front and the wanted task.
6. A challenge: write a **queue with `reverse_first(k)` in O(k)**, for any k, and say why a ring buffer or a deque makes it harder than two stacks.
7. A challenge: write a **circular queue of fixed size that overwrites the oldest item** when it is full (a log of the last 100 events), and say which of head and count tells you which cell to overwrite.

## Interview questions

> [!interview] "Implement a queue with O(1) operations."
> Use a ring of cells with a head and a count: join at `(head + count) % capacity`, serve at the head, and move the head on by one. Or use a linked list with a pointer to each end. Not a list with `pop(0)`: every serve shifts all the others.

> [!interview] "Implement a queue using two stacks."
> Push into an inbox. To dequeue, if the outbox is empty, pour the whole inbox into it, then pop the outbox. Pour only when the outbox is empty. Each item moves at most once, so the cost is O(1) amortised.

> [!interview] "Generate the first N numbers whose digits are only 1, 2 and 3."
> A queue that starts with 1, 2, 3. Take the front, write it down, and put `x*10+1`, `x*10+2`, `x*10+3` at the back. O(N), because every number is put in once and taken out once; testing every integer is exponentially slow in the number of digits.

> [!interview] "Reverse the first K elements of a queue."
> Move the first K to a stack, pop them to the back of the queue, then move the other `n - K` from the front to the back. O(n) time, O(K) extra.

> [!interview] "What is a ring buffer, and when is it full?"
> A fixed array used as a queue, with a head and a count (or a head and a tail). The tail is `(head + count) % capacity`. It is full when `count == capacity`: with only a head and a tail, "empty" and "full" look the same, so keep the count.

## Quiz

1. What does a queue promise about the order of items?
   - A) Last in, first out
   - B) First in, first out
   - C) Smallest first
   - D) Random order
2. Why is `list.pop(0)` a poor way to serve the front of a queue in Python?
   - A) It returns the wrong item
   - B) It shifts every other item one place, so the cost grows with the length
   - C) It cannot be undone
   - D) It only works on empty lists
3. In a ring of `capacity` cells with a head and a count, where does a new item go?
   - A) At cell `head`
   - B) At cell `(head + count) % capacity`
   - C) At cell `count`
   - D) At cell `capacity - 1`
4. In a queue made of two stacks, when do you pour the inbox into the outbox?
   - A) On every dequeue
   - B) On every enqueue
   - C) Only when the outbox is empty
   - D) Only when the inbox is full
5. Why does taking numbers off a queue and putting `x*10+1`, `x*10+2`, `x*10+3` behind them give the numbers in increasing order?
   - A) The queue sorts them
   - B) Shorter numbers are put in before longer ones, and numbers of the same length are put in in order
   - C) The digits are added at the front
   - D) It does not: a sort is needed at the end
6. How is a perfect number (an even-length palindrome of 1s and 2s) built from the queue?
   - A) A half, written next to its mirror image
   - B) A half with one extra digit in the middle
   - C) Two different halves
   - D) A half and the same half again
7. In Task Scheduling, what does one unit of time do?
   - A) Runs every task that is at the front
   - B) Runs the front task if it is the wanted one, otherwise moves it to the back
   - C) Sorts the queue
   - D) Removes the wanted task from anywhere in the queue
8. To reverse the first B items of a queue with a stack, what must be done after the stack has been popped to the back?
   - A) Nothing: the queue is now in the right order
   - B) Send the other `n - B` items from the front round to the back
   - C) Reverse the whole queue again
   - D) Sort the queue

<details>
<summary>Show Answer Key</summary>

1. **B**: first in, first out.
2. **B**: every item behind the front shifts, so the cost grows with the length.
3. **B**: `(head + count) % capacity`.
4. **C**: only when the outbox is empty, so the order is not mixed.
5. **B**: shorter numbers come first, and equal lengths keep their order.
6. **A**: a half, then its mirror image.
7. **B**: run it if it is the wanted one, otherwise move it to the back.
8. **B**: the other `n - B` items must go round behind the reversed ones.

</details>

For more practice, take the full quiz set [Queues: operations, a ring, two stacks, generating numbers, task scheduling and reversing](/practice/quiz/queues-operations-a-ring-two-stacks-generating-numbers-task-scheduling-and-reversing/) (16 questions).

## Glossary

- **Queue:** items taken out in the order they were put in (first in, first out).
- **Enqueue / dequeue:** join at the back / take the front off.
- **Front and back (head and tail):** the end where items leave, and the end where they join.
- **Deque:** a double-ended queue; `collections.deque` has O(1) `append` and `popleft`.
- **Ring buffer (circular queue):** a fixed array used as a queue, where the tail wraps round to cell 0.
- **Amortised O(1):** O(1) on average over a whole run, although a single operation may cost more.
- **Palindrome:** a string that reads the same backwards.
- **Rotation:** moving the front of a queue to the back.

## Practice problems for this lecture

The problem map sets 4 coding problems for this lecture's day, and the lecture also teaches a fifth that is on the site already. Four are new:

| Problem | Level | |
|---|---|---|
| N Integers Containing Only 1, 2 and 3: a queue of numbers | Beginner | [Solve it now](/practice/code/n-integers-containing-only-1-2-3/) |
| Perfect Numbers: the same queue, mirrored | Beginner | [Solve it now](/practice/code/perfect-numbers/) |
| Task Scheduling: the front goes round to the back | Beginner | [Solve it now](/practice/code/task-scheduling/) |
| Reversing Elements of a Queue: a stack and a rotation | Beginner | [Solve it now](/practice/code/reversing-elements-of-queue/) |
| Queue Using Two Stacks (on the site already) | Intermediate | [Solve it now](/practice/code/queue-using-two-stacks/) |

The tests check the answers, not the method, and the big ones (100,000 numbers, 200,000 items) are too big for the slow way. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Queues: operations, a ring, two stacks, generating numbers, task scheduling and reversing](/practice/quiz/queues-operations-a-ring-two-stacks-generating-numbers-task-scheduling-and-reversing/) (16 questions).

## Go deeper on the site

- [Stacks 1](../../05-advanced-dsa-2/12-stacks-1/README.md): the stack, the other end of the same idea
- [Trees 2](../../05-advanced-dsa-2/15-trees-2/README.md): the queue that walks a tree level by level
- [Linked List 2](../../05-advanced-dsa-2/10-linked-list-2/README.md): the linked list, which is how a queue with no size limit can keep a pointer to each end
- The [problem map](/practice/problem-map/#lecture-60): this lecture's place in the program

## Further reading & sources

- [Queue (abstract data type)](https://en.wikipedia.org/wiki/Queue_(abstract_data_type)) (Wikipedia) - first in, first out, and the ways to store it.
- [Circular buffer](https://en.wikipedia.org/wiki/Circular_buffer) (Wikipedia) - the ring of cells, and how to tell a full ring from an empty one.
- [`collections.deque`](https://docs.python.org/3/library/collections.html#collections.deque) (Python documentation) - the queue to use in Python, with O(1) `append` and `popleft`.
- [Amortized analysis](https://en.wikipedia.org/wiki/Amortized_analysis) (Wikipedia) - why a queue made of two stacks is O(1) on average.
- [Josephus problem](https://en.wikipedia.org/wiki/Josephus_problem) (Wikipedia) - the puzzle of the last card, and its formula.
