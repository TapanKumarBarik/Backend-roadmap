# Concurrency-Safe Design — Races, Locks, Deadlock and Lock Striping

<!-- hero: lld -->
**Low-Level Design · Lecture 10 · 60 minutes** · Prerequisites: [01 · Classes & Objects](../01-classes-objects-and-oop-building-blocks/README.md) (invariants) and [06 · Creational Patterns](../06-creational-patterns/README.md) (Singleton).

> [!sixty]
> 1. **Concurrency bugs come from shared mutable state touched by more than one thread.** Share less first (immutability, one owner), then add a small lock **inside the class that owns the invariant**. The best lock is the one you do not need.
> 2. **Two bugs cover most interviews.** *Lost update*: `count += 1` is read, add, write, and two threads read the same value. *Check-then-act*: `if seat_free: take()`, and the world changes between the check and the act. The fix is one lock around **both steps**.
> 3. **Deadlock needs a cycle of waiting.** Two transfers that lock their source first (`A→B` and `B→A`) wait for each other forever. The standard cure is **one global lock order** (sort by account id), released in reverse, in a `finally`.
> 4. **Lock striping** splits one hot lock into N: a key uses only its stripe's lock, so unrelated keys do not wait for each other. A multi-key update takes its **distinct stripes once, in ascending order**.
> 5. **"Python has the GIL" is not an answer.** `counter += 1` is still several steps, and an in-process lock does nothing for a service running on several machines.

## Roadmap

Every LLD interview ends with the same follow-up: *"Two gates enter at the same time. Two users book the last seat. Two transfers touch the same account. What breaks?"* Candidates who name the bug, show the interleaving, and fix it with a small lock in the right class stand out; candidates who say "I would add a lock somewhere" do not. We cannot run real threads in this page, so most examples **replay the interleavings explicitly**: you see the exact order of steps that causes each bug, deterministically, and then the fix. Real threaded code is shown in the language slides.

After this lecture you will be able to:

- show a lost update and a check-then-act race with an explicit interleaving
- say which operations need to be atomic, and put the lock in the owning class
- list the four conditions for deadlock, and break the circular wait with a global order
- stripe a lock, and take several stripes safely
- choose between sharing less, an atomic, a lock and a queue
- say why the GIL, a thread-safe collection and a single-process lock are not enough

> [!key] **Make check-then-act and read-modify-write atomic, protect each invariant with exactly one lock, keep critical sections tiny, and never call unknown code (I/O, callbacks, other locks) while holding a lock** unless the order is defined.

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Bank → Account` and mark which class owns the lock. PDFs: [Concurrency-Safe Design (Python PDF)](/notes/lld-study-pack/lld-10-concurrency-safe-design.pdf) and the [Complete Guide](/notes/lld-study-pack/lld-concurrency-and-interview-guide.pdf). More hands-on: [Thread-Safe Ledger with Locks](/practice/code/python-thread-safe-counter-and-lock/).

## A puzzle: two increments, one result

Two threads each run `counter += 1` on a counter that starts at 0. The scheduler interleaves their steps like this: thread 0 reads, thread 1 reads, thread 0 writes, thread 1 writes. What is the final value?

```python
shared = 0
local = {}

for thread, step in [(0, "read"), (1, "read"), (0, "write"), (1, "write")]:
    if step == "read":
        local[thread] = shared
    else:
        shared = local[thread] + 1

print(shared)
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
1
```

**1, not 2.** Both threads read `0`, so both write `0 + 1`. One increment is **lost**, with no exception and no log line. `counter += 1` looks like one step, but it is read, add, write, and a lost update needs only an interleaving that puts two reads before the writes.

</details>

## When this shows up in an interview

You finish the class diagram, the interviewer smiles, then: *"Two gates enter at the same time..."* The smells that cost you points:

- no mention of concurrency until prompted
- `if available: book()` as two separate steps
- one global lock around the whole system (correct, but serialised)
- "a thread-safe collection makes compound operations safe"
- locking `A` then `B` in one path and `B` then `A` in another
- "Python has the GIL, so I am fine"
- holding a lock while doing network I/O or calling a callback
- an in-process lock as the only protection for a service on several machines

```mermaid
flowchart TD
  Q["Shared state?"] --> I{"Immutable?"}
  I -->|yes| IM["Atomic swap"]
  I -->|no| C{"One owner?"}
  C -->|yes| CO["Queue or worker"]
  C -->|no| A{"One counter?"}
  A -->|yes| AT["Atomic or CAS"]
  A -->|no| L["Lock in the owner"]
```

Read it top to bottom: **the best lock is the one you do not need.**

### Vocabulary

| Term | Meaning |
| :--- | :--- |
| **Race condition** | The result depends on timing. A *logic* bug. |
| **Data race** | Two threads touch the same memory, one writes, no synchronisation. |
| **Critical section** | Code touching shared state that must not run concurrently with itself. |
| **Atomicity** | An operation appears indivisible: nobody sees a half-done state. |
| **Visibility** | A write by one thread becomes visible to others (needs a lock, `volatile` or an atomic). |
| **Deadlock** | Threads wait on each other's locks forever. |
| **Livelock / starvation** | Threads run without progress, or one never gets its turn. |
| **Contention** | Threads queue for the same lock; it limits throughput. |

## Step 1: the lost update, every interleaving

### By hand

Give each thread two steps, `read` and `write`. List every order in which two threads can run their four steps, keeping each thread's own order. There are six. How many of them lose an update?

### Step 1: enumerate them

```python
from itertools import permutations


def run(schedule):
    shared, local, steps = 0, {}, {}
    for t in schedule:
        steps[t] = steps.get(t, 0) + 1
        if steps[t] == 1:
            local[t] = shared                  # step 1: read
        else:
            shared = local[t] + 1              # step 2: write
    return shared


print(run([0, 0, 1, 1]), run([0, 1, 0, 1]))

schedules = set(permutations([0, 0, 1, 1]))
print(len(schedules), sorted({run(s) for s in schedules}))
```

```text
2 1
6 [1, 2]
```

Six schedules, and two final values: the right one (2) and the lost update (1). With three threads the reachable values are `1, 2, 3`; with `n`, every value from `1` to `n`. You write this simulator in the code editor below.

### Step 2: the lock removes the interleavings

A lock makes a thread's read and write **one indivisible move**, so the schedules are only the orders of whole threads:

```python
from itertools import permutations


def run_locked(order):
    shared = 0
    for _ in order:
        local = shared                          # read and write happen together,
        shared = local + 1                      # nobody can slip in between
    return shared


print(sorted({run_locked(p) for p in permutations([0, 1])}))
print(sorted({run_locked(p) for p in permutations([0, 1, 2])}))
```

```text
[2]
[3]
```

Always `n`. That is what a lock buys: **atomicity** of the read-modify-write, not speed. It does not matter that CPython has a GIL: `counter += 1` compiles to several bytecode steps, and the interpreter can switch threads between them.

## Step 2: check-then-act

### By hand

Write the buy as two lines: `if seats > 0:` then `seats -= 1`. Between them, another thread can run. Two buyers, one seat: what is the worst order?

### Step 1: the world changes between the check and the act

```python
seats = 1
booked = []

a_ok = seats > 0                    # A checks: a seat is free
b_ok = seats > 0                    # B checks: still free, A has not acted yet
if a_ok:
    seats -= 1                      # A acts
    booked.append("A")
if b_ok:
    seats -= 1                      # B acts on a stale check
    booked.append("B")

print(booked, seats)
```

```text
['A', 'B'] -1
```

Two bookings for one seat, and a **negative** seat count. No exception, no log: the invariant "sold at most the stock" simply stopped being true.

### Step 2: check and act under one lock, inside the owning class

```python
class Tickets:
    def __init__(self, total):
        self._left = total                      # private: nobody else can touch it
        self.trace = []

    def buy(self, who):
        # In real code: `with self._lock:` around the next four lines.
        if self._left <= 0:
            self.trace.append(who + " refused")
            return False
        self._left -= 1
        self.trace.append(who + " bought")
        return True


t = Tickets(1)
print(t.buy("A"), t.buy("B"), t.trace)
```

```text
True False ['A bought', 'B refused']
```

The lock lives **inside** `Tickets`, next to `_left`, so every caller gets the protection and none of them can forget it. Here is the real thing in both languages, with 50 buyers released at the same instant:

````carousel
```python
import threading
import time


class TicketsBroken:
    def __init__(self, total):
        self.left = total

    def buy(self):
        if self.left > 0:               # CHECK
            time.sleep(0.001)           # a context switch can land anywhere; this makes it visible
            self.left -= 1              # ACT, based on a stale check
            return True
        return False


class Tickets:
    def __init__(self, total):
        self._left = total
        self._lock = threading.Lock()   # protects _left; private

    def buy(self):
        with self._lock:                # check and act under one lock
            if self._left <= 0:
                return False
            self._left -= 1
            return True


def sell(tickets, buyers=50):
    start = threading.Barrier(buyers)   # release every thread at the same moment
    sold = []

    def worker():
        start.wait()
        sold.append(tickets.buy())

    threads = [threading.Thread(target=worker) for _ in range(buyers)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return sum(sold)


if __name__ == "__main__":
    print("broken sold:", sell(TicketsBroken(10)), "of 10")
    print("fixed  sold:", sell(Tickets(10)), "of 10")
```
<!-- slide -->
```csharp
public sealed class Tickets
{
    private readonly object _gate = new();     // a private lock, never lock(this)
    private int _left;
    public Tickets(int total) => _left = total;

    public bool Buy()
    {
        lock (_gate)                           // check and act under one lock
        {
            if (_left <= 0) return false;
            _left--;
            return true;
        }
    }
}

// Lock-free alternative for a single counter: a compare-and-swap loop.
public sealed class AtomicTickets
{
    private int _left;
    public AtomicTickets(int total) => _left = total;

    public bool Buy()
    {
        while (true)
        {
            var current = Volatile.Read(ref _left);
            if (current <= 0) return false;
            if (Interlocked.CompareExchange(ref _left, current - 1, current) == current) return true;
            // someone else changed it first: retry with the fresh value
        }
    }
}
```
````

Run the Python slide on a real machine: the broken class sells more than 10 (the number varies, because it is a race), and the fixed one sells exactly `10` every time.

### Tools in each language

| Need | Python | C# | Notes |
| :--- | :--- | :--- | :--- |
| Mutual exclusion | `threading.Lock` | `lock (obj)` / `Monitor` | `Lock` is **not** reentrant; `Monitor` is |
| Reentrant lock | `threading.RLock` | `lock` (already reentrant) | Reentrancy hides design smells |
| Read-mostly | No stdlib RW lock | `ReaderWriterLockSlim` | Beware writer starvation and upgrade deadlocks |
| Atomic counter or flag | Use a lock | `Interlocked.Increment`, `CompareExchange` | CAS is lock-free, but loops under contention |
| Permits or a pool | `threading.Semaphore` | `SemaphoreSlim` | Bounded concurrency |
| Wait for a condition | `threading.Condition` | `Monitor.Wait/Pulse` | Always loop on the predicate |
| Producer-consumer | `queue.Queue` | `Channel<T>`, `BlockingCollection<T>` | Hand off, do not share |
| Concurrent map | single `dict` operations are atomic | `ConcurrentDictionary` | Single operations are safe; **compound ones are not** |
| Async mutual exclusion | `asyncio.Lock` | `SemaphoreSlim(1,1)` + `WaitAsync` | You cannot `await` inside a C# `lock` |

## Step 3: deadlock and the global lock order

### By hand

`transfer(A, B)` takes `A`'s lock, then `B`'s. Another thread runs `transfer(B, A)`: it takes `B`'s lock, then `A`'s. If each gets its first lock before the other asks for its second, each waits for the other **forever**.

Deadlock needs **all four** conditions at once:

| Condition | Meaning | Practical way to break it |
| :--- | :--- | :--- |
| **Mutual exclusion** | The resource cannot be shared | Immutable data, lock-free structures |
| **Hold and wait** | Hold one lock while waiting for another | Take all up front, or `try_lock` with a timeout and back off |
| **No preemption** | A lock cannot be taken away | Timeouts: give up, release, retry |
| **Circular wait** | A waits for B, B waits for A | **A global lock order**, the standard fix |

### Step 1: the order each transfer asks in

```python
def lock_order(src, dst, ordered):
    return sorted([src, dst]) if ordered else [src, dst]


print("naive  A->B:", lock_order("A", "B", False))
print("naive  B->A:", lock_order("B", "A", False))
print("sorted A->B:", lock_order("A", "B", True))
print("sorted B->A:", lock_order("B", "A", True))
```

```text
naive  A->B: ['A', 'B']
naive  B->A: ['B', 'A']
sorted A->B: ['A', 'B']
sorted B->A: ['A', 'B']
```

The naive orders are opposite, which is a cycle waiting to happen. The sorted orders are **identical**: every thread climbs the same ladder, so a cycle cannot form.

### Step 2: a bank that records its lock events

```python
class Bank:
    def __init__(self):
        self.balances, self.events = {}, []

    def open(self, name, cents):
        self.balances[name] = cents

    def transfer(self, src, dst, cents):
        order = sorted([src, dst])                       # the global order
        for name in order:
            self.events.append("lock " + name)
        try:
            if self.balances[src] < cents:
                raise ValueError("insufficient funds")
            self.balances[src] -= cents
            self.balances[dst] += cents
        finally:                                         # ALWAYS release, in reverse
            for name in reversed(order):
                self.events.append("unlock " + name)


bank = Bank()
bank.open("a", 100)
bank.open("b", 100)
bank.transfer("a", "b", 30)
bank.transfer("b", "a", 10)
try:
    bank.transfer("a", "b", 999)
except ValueError as e:
    print("refused:", e)
print(bank.balances)
print(bank.events[:4])
print(bank.events[-4:])
```

```text
refused: insufficient funds
{'a': 80, 'b': 120}
['lock a', 'lock b', 'unlock b', 'unlock a']
['lock a', 'lock b', 'unlock b', 'unlock a']
```

Both directions record `lock a, lock b`; the refused transfer still released both locks (the `finally`), and no balance changed. A lock leaked by an exception is a deadlock waiting for the next caller.

> [!pitfall] **War story (compressed).** A checkout path locked the *user* and then the *inventory* record; a reconciliation job locked *inventory* and then *user*. Fine at normal load, because critical sections lasted microseconds. In a flash sale both ran thousands of times a second, pairs interleaved, every worker ended up blocked, and health checks failed. **Fix:** one global order (inventory id, then user id), lock timeouts that abort cleanly and return 503, and moving the hot path to a single-writer queue.

## Step 4: lock striping

### By hand

One lock around a whole map is correct but serialises every key: thread 1 updating `acct-17` waits for thread 2 updating `acct-42`. Keep **N locks** instead and map each key to one. Different stripes run in parallel; the same key always lands in the same stripe, so it stays exclusive.

### Step 1: keys map to stripes, a multi-key update takes its stripes in order

```python
class Striped:
    def __init__(self, stripes):
        self.stripes, self.counts, self.events = stripes, {}, []

    def stripe_of(self, key):
        return sum(ord(c) for c in key) % self.stripes     # stable: same key, same stripe

    def incr(self, key):
        s = self.stripe_of(key)
        self.events.append("lock " + str(s))
        self.counts[key] = self.counts.get(key, 0) + 1
        self.events.append("unlock " + str(s))

    def incr_many(self, keys):
        stripes = sorted({self.stripe_of(k) for k in keys})   # distinct, ascending
        for s in stripes:
            self.events.append("lock " + str(s))
        for k in keys:
            self.counts[k] = self.counts.get(k, 0) + 1
        for s in reversed(stripes):
            self.events.append("unlock " + str(s))


s = Striped(4)
print([s.stripe_of(k) for k in ("a", "b", "ab", "d")])
s.incr("a")
s.incr_many(["b", "a", "d", "b"])
print(s.events)
print(s.counts)
```

```text
[1, 2, 3, 0]
['lock 1', 'unlock 1', 'lock 0', 'lock 1', 'lock 2', 'unlock 2', 'unlock 1', 'unlock 0']
{'a': 2, 'b': 2, 'd': 1}
```

`a`, `b` and `d` live in different stripes and never wait for each other. `incr_many` locked stripes `0, 1, 2` **once each, ascending**, even though `b` appeared twice. Rules that make striping correct:

1. **Same key, same stripe, always:** a stable hash and a fixed N.
2. **A multi-key operation takes the distinct stripes in ascending order.** Two keys can hash to the same stripe, and locking it twice with a non-reentrant lock **deadlocks yourself**: de-duplicate.
3. **Stripes protect values, not structure.** Do not add or remove keys under only a stripe lock; build the map once or use a concurrent map.
4. **Choose N from contention, not data size:** a few times the number of threads (16 to 64).
5. **Whole-structure operations** (a total, a snapshot) take **all** stripes in order, or accept a weakly consistent answer.

Striping is how `ConcurrentHashMap` (originally), many caches and many rate limiters scale.

## When not to reach for a lock

| Situation | Better |
| :--- | :--- |
| The data never changes | Make it immutable and swap the reference atomically |
| One owner thread can do the work | A queue and a single worker (confinement) |
| A single counter or flag | An atomic or compare-and-swap |
| Producer and consumer | `queue.Queue` or a `Channel`, hand off instead of sharing |
| The lock would cover I/O | Copy the data out under the lock, then do the I/O outside it |
| A service on several machines | A database transaction, a unique constraint or a distributed lock; an in-process lock protects one process only |

## Which tool?

| You see | Problem | Do this |
| :--- | :--- | :--- |
| `count += 1` from many threads | Lost update | A lock, or an atomic |
| `if free: take()` | Check-then-act | One lock around both steps |
| Debit one account, credit another | Broken compound invariant | Both under locks, in a global order |
| `transfer(A,B)` and `transfer(B,A)` | Deadlock | Sort the ids; release in `finally` |
| One lock, many keys, slow | Contention | Stripes, or a read-write lock |
| Thread-safe map, still wrong | Compound operation | A lock around the whole sequence |
| Several app servers | Cross-process race | A database constraint, a transaction, an idempotency key |

## A recipe

```mermaid
flowchart TD
  A["1. Name the invariant"] --> B{"Share at all?"}
  B -->|no| C["2. Immutable or confined"]
  B -->|yes| D["3. One lock in the owner"]
  D --> E{"Two locks needed?"}
  E -->|yes| F["4. Global order"]
  E -->|no| G{"Contended?"}
  F --> G
  G -->|yes| H["5. Stripe it"]
  G -->|no| I["6. Say what a test proves"]
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| `if seat_free: book()` as two steps | Two bookings for one seat | One lock around both |
| `count += 1` "because of the GIL" | Several bytecode steps; threads switch between them | A lock or an atomic |
| A thread-safe `dict`, then `if k not in d: d[k] = ...` | The compound operation is not atomic | One lock, or `setdefault` / `computeIfAbsent` |
| Locking `A` then `B` here and `B` then `A` there | Deadlock under load | A global order, e.g. by id |
| Releasing without `finally` | An exception leaks the lock | `with` / `finally` / `try-finally` |
| Calling a callback or doing I/O under a lock | A slow call blocks everyone; the callback may take another lock | Copy, release, then call |
| `lock(this)` or a public lock | Outsiders can take it and deadlock you | A private lock object |
| One lock for the whole system | Correct, but serialised | Stripes, or confinement |
| An in-process lock for a multi-server service | It protects one process only | A database constraint or a distributed lock |

## Real-world examples

- **Ticket and seat booking:** check-then-act on the last seat, fixed by one atomic reserve (and a unique constraint in the database).
- **Money transfers:** a global lock order by account id, and an all-or-nothing change.
- **Caches and rate limiters:** striped locks per key; a mutex around the LRU list ([18 · LRU/LFU Cache](../18-lru-lfu-cache-and-rate-limiter/README.md)).
- **Parking lot and elevator:** two gates, one free spot ([12 · Parking Lot](../12-parking-lot-and-elevator/README.md)).
- **Job queues:** a queue and workers instead of shared state.

## Practice

Try each item before opening the answer.

### 1. By hand

Name the bug: (a) two threads both see `stock > 0` and both decrement it. (b) A job locks user then order while an API locks order then user. (c) `counter += 1` from 10 threads ends at 7. (d) A function takes a lock and a later `raise` skips the release.

<details>
<summary>Answer</summary>

(a) **Check-then-act** race. (b) **Deadlock** (opposite lock order, a cycle). (c) **Lost update** (read-modify-write is not atomic). (d) A **leaked lock**: always release in `finally` or a `with` block.

</details>

### 2. Predict the output

```python
from itertools import permutations


def run(schedule):
    shared, local, steps = 0, {}, {}
    for t in schedule:
        steps[t] = steps.get(t, 0) + 1
        if steps[t] == 1:
            local[t] = shared
        else:
            shared = local[t] + 1
    return shared


print(run([0, 1, 1, 0]), run([0, 0, 1, 1]), len(set(permutations([0, 0, 1, 1]))))
```

<details>
<summary>Answer</summary>

```text
1 2 6
```

`[0, 1, 1, 0]`: both read 0, then thread 1 writes 1 and thread 0 writes 1: **1**. `[0, 0, 1, 1]` runs one thread after the other: **2**. There are **6** distinct schedules of four steps where each thread has two.

</details>

### 3. Find the bug

```python
events = []


def transfer(src, dst):
    events.append("lock " + src)
    events.append("lock " + dst)
    events.append("unlock " + dst)
    events.append("unlock " + src)


transfer("a", "b")
transfer("b", "a")
print(events[:2], events[4:6])
```

What does it print, and what is the smallest fix?

<details>
<summary>Answer</summary>

```text
['lock a', 'lock b'] ['lock b', 'lock a']
```

The two transfers take the locks in **opposite orders** (`a, b` and `b, a`): with two real threads this is the deadlock. Fix: lock in a global order: `for name in sorted([src, dst]): ...`, and unlock in reverse in a `finally`.

</details>

### 4. Where does the lock go?

`Account` has `balance` and a `Bank` class has `transfer(a, b, cents)`. Which class owns the lock, and why not a lock in `Bank` only?

<details>
<summary>Answer</summary>

The lock belongs to the class that owns the **invariant**: `Account` protects its own `balance` (deposit and withdraw check and change it under the account's lock), and `Bank.transfer` takes two account locks in a global order. A single lock in `Bank` is correct but serialises every transfer, and it does nothing for code that uses an `Account` directly.

</details>

### 5. Is a thread-safe map enough?

You use `ConcurrentDictionary` and write `if (!d.ContainsKey(k)) d[k] = Compute(k);`. What is wrong?

<details>
<summary>Answer</summary>

Each call is safe, but the **sequence** is not: two threads can both see the key missing and both compute and write. Use the atomic compound operation (`GetOrAdd`, Java's `computeIfAbsent`, Python's `setdefault` for a cheap value) or a lock around the whole sequence. If `Compute` is expensive, also decide whether it may run twice.

</details>

### 6. Why does striping dedupe the stripes?

`incr_many(["a", "q"])` where both keys land in stripe 1. Why must stripe 1 be locked only once?

<details>
<summary>Answer</summary>

A non-reentrant lock cannot be taken twice by the same thread: locking stripe 1 for `a` and again for `q` would block the thread on **itself**, which is a deadlock with a single thread. Collect the stripes in a set, sort them, lock each once in ascending order, and unlock in reverse.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. They are deterministic simulations, so they run in the browser.

- **[Lost Update: Every Interleaving](/practice/code/lost-update-interleavings/):** replay a schedule, and list every final value with and without a lock.
- **[Ordered Transfer (No Deadlock)](/practice/code/ordered-transfer/):** lock accounts in one global order, release on every path, change nothing on failure.
- **[Striped Counters](/practice/code/striped-counters/):** stripe a counter map, and take several stripes in ascending order.

More: [Read-Write Lock](/practice/code/lld-read-write-lock/), [Fair Semaphore](/practice/code/lld-fair-semaphore/), [Deadlock-Detecting Locks](/practice/code/lld-deadlock-detecting-locks/), [Optimistic Versioning](/practice/code/lld-optimistic-versioning/) and [Idempotency Store](/practice/code/lld-idempotency-store/).

## What you'd say in two minutes

> "First I'd try not to share: immutable data, or one owner thread with a queue. Where state must be shared I'd name the invariant, for example 'sold is at most the stock' or 'the sum of balances is constant', and put a small private lock inside the class that owns it, so check and act happen under the same lock. For a transfer between two accounts I'd lock both in a global order, sorted by account id, and release in a `finally`, which removes the circular wait. If one lock becomes the bottleneck I'd stripe it by key, taking the distinct stripes once, in ascending order, for multi-key operations. I'd keep critical sections tiny and never do I/O or call a callback while holding a lock. And I'd say out loud that all of this protects one process: across several servers the guarantee comes from a database constraint, a transaction or an idempotency key."

## Mini interview Q&A

<details>
<summary><strong>1. Race condition vs data race? [BASIC]</strong></summary>

A race condition is a logic bug where the result depends on timing. A data race is two threads touching the same memory with at least one write and no synchronisation. You can have a race condition without a data race (every access locked, but the compound step not atomic).

</details>

<details>
<summary><strong>2. Name the four conditions for deadlock. [BASIC]</strong></summary>

Mutual exclusion, hold and wait, no preemption, circular wait. Break any one; in practice the circular wait, with a global lock order.

</details>

<details>
<summary><strong>3. Does the GIL make my code thread-safe? [BASIC]</strong></summary>

No. It protects the interpreter's internals, but `counter += 1` is several bytecode steps and threads can switch between them. Compound operations still need a lock.

</details>

<details>
<summary><strong>4. Two users book the last seat. [SCENARIO]</strong></summary>

Check-then-act. One atomic reserve under a lock in the owning class, and in a database a unique constraint or a conditional `UPDATE ... WHERE seats > 0` so it holds across servers.

</details>

<details>
<summary><strong>5. Transfer money between two accounts concurrently. [SCENARIO]</strong></summary>

Lock both accounts in a global order (by id), check funds and move money inside, release in `finally`, all or nothing. Mention the invariant: the total never changes.

</details>

<details>
<summary><strong>6. One lock is too slow. [SCENARIO]</strong></summary>

Measure contention first. Then stripe by key, use a read-write lock for read-mostly data, or move to a single-writer queue. Multi-key operations take distinct stripes in ascending order.

</details>

<details>
<summary><strong>7. Why not hold a lock during I/O or a callback? [TRICKY]</strong></summary>

A slow call blocks every other thread waiting for the lock, and a callback may try to take another lock (an unknown order, so a possible deadlock). Copy what you need under the lock, release it, then call out.

</details>

<details>
<summary><strong>8. Is a `ConcurrentDictionary` enough? [TRICKY]</strong></summary>

Single operations are safe; a sequence such as check, compute, write is not. Use `GetOrAdd` or a lock around the whole sequence.

</details>

## Quiz

1. Why can two threads running `counter += 1` lose an update?
   - A) Python forbids it
   - B) The operation is read, add, write, and threads can interleave between the steps
   - C) Counters are immutable
   - D) The GIL deletes writes
2. What is a check-then-act race?
   - A) A syntax error
   - B) A slow check
   - C) Two checks in a row
   - D) The state changes between the check and the act
3. Where should the lock for `balance` live?
   - A) In a global variable
   - B) In every caller
   - C) Inside the class that owns the balance
   - D) In the test
4. Why do `transfer(A,B)` and `transfer(B,A)` deadlock if each locks its source first?
   - A) Each holds one lock and waits for the other's: a cycle
   - B) Accounts cannot be locked
   - C) Both threads crash
   - D) Locks expire
5. What is the standard fix for that deadlock?
   - A) Sleep a random time
   - B) Lock in a global order, such as sorted by id
   - C) Use more threads
   - D) Remove the lock
6. Why release locks in `finally`?
   - A) It is faster
   - B) Python requires it
   - C) An exception would otherwise leak the lock and block the next caller
   - D) To lock twice
7. What does lock striping give you?
   - A) Unrelated keys do not wait for the same lock
   - B) No locks at all
   - C) Faster hashing
   - D) Deadlock-free by magic
8. In `incr_many`, why take each distinct stripe only once?
   - A) It saves memory
   - B) Locking a non-reentrant stripe twice deadlocks the thread on itself
   - C) Stripes are unique
   - D) The order does not matter

<details>
<summary>Show Answer Key</summary>

1. **B**: read-modify-write is not one step.
2. **D**: the world changes between the check and the act.
3. **C**: the owner of the invariant owns the lock.
4. **A**: a wait-for cycle.
5. **B**: a global order removes the circular wait.
6. **C**: always release.
7. **A**: a hot lock is split by key.
8. **B**: de-duplicate, then take them in ascending order.

</details>

For more practice, take the full quiz set [Concurrency-safe design](/practice/quiz/lld-concurrency-safe-design/) (16 questions).

## Glossary

- **Race condition:** a result that depends on thread timing.
- **Critical section:** code that touches shared state and must not overlap itself.
- **Atomic:** appears indivisible to other threads.
- **Lost update:** two read-modify-writes where one result overwrites the other.
- **Check-then-act:** testing a condition and acting on it as two separate steps.
- **Deadlock:** threads waiting on each other's locks forever.
- **Lock order:** a global rule for the order in which several locks are taken.
- **Lock striping:** N locks, each guarding the keys that hash to it.
- **Compare-and-swap (CAS):** a lock-free atomic update that retries if the value changed.
- **Confinement:** letting only one thread own the data, and passing messages to it.

> [!cheatsheet] Concurrency-Safe Design — Master Cheat Sheet
> ### 1. Races, Locks & Striping
> - **Lost Update:** `count += 1` is read/add/write—protect with a lock or an atomic.
> - **Check-Then-Act:** `if free: take()` must hold one lock around *both* steps inside the owning class.
> - **Deadlock Prevention:** Never let Thread A hold X waiting for Y while Thread B holds Y waiting for X; enforce one global ascending lock order and release in `finally`.
> - **Lock Striping:** Partition `N` locks by key; for multi-key operations, acquire distinct stripes in ascending order once each.
>
> ### 2. Critical Section & Distributed Rules
> - **Never Under a Lock:** No I/O, no external callbacks, no `lock(this)`, and never assume Python's GIL makes compound operations safe.
> - **Across Servers:** In-process locks only protect one process; use DB constraints, transactions, or idempotency keys across nodes.
>
> ### 3. Design & Interview Checklist
> - [ ] Name the shared invariant and which class owns its lock
> - [ ] Wrap both check and act in a single critical section inside the owning object
> - [ ] Enforce a global ascending lock order whenever acquiring multiple locks or stripes
> - [ ] Move all network/DB/callback work outside the lock

## Check yourself

> [!check]
> - I can show a lost update and a check-then-act race with an explicit interleaving
> - I can put the lock in the class that owns the invariant
> - I can name the four deadlock conditions and break the circular wait with a global order
> - I can stripe a lock, and take several stripes safely
> - I can choose between sharing less, an atomic, a lock and a queue
> - I can say why the GIL, a thread-safe map and a single-process lock are not enough

## Go deeper on the site

- [Behavioral Patterns II](../09-behavioral-patterns-ii/README.md): the previous lecture, and the shared handlers that need locks
- [Requirements to Class Diagrams](../11-requirements-to-class-diagrams/README.md): the next lecture
- [Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md): two gates and one free spot
- [LRU/LFU Cache and Rate Limiter](../18-lru-lfu-cache-and-rate-limiter/README.md): striped locks in a real component
- [Pub/Sub and Task Scheduler](../37-pub-sub-and-task-scheduler/README.md): queues instead of shared state

## Further reading

- [Python docs: threading](https://docs.python.org/3/library/threading.html)
- [Microsoft Learn: lock statement and Interlocked](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/lock)
- [Wikipedia: Deadlock (the Coffman conditions)](https://en.wikipedia.org/wiki/Deadlock)
- [Java Concurrency in Practice (Goetz): the classic reference](https://jcip.net/)

## Summary

- **Make compound steps atomic:** Both read-modify-write (`count += 1`) and check-then-act (`if free: take()`) require a single lock owned by the class that guards the invariant.
- **Prevent deadlocks with global ordering:** Acquire multiple locks or lock stripes in a strict ascending order (deduplicating identical stripes) and always release in `finally` / `with`.
- **Keep critical sections tiny:** Never perform I/O, call unknown callbacks, `lock(this)`, or rely on Python's GIL for thread safety.
- **Know process boundaries:** In-process locks protect a single JVM/Python/Go process; multi-server invariants require database constraints, transactions, or idempotency keys.
## Next

**[11 · Requirements to Class Diagrams](../11-requirements-to-class-diagrams/README.md)**: turn a vague prompt into entities, relationships and methods.
