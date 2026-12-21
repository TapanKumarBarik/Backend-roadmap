# LLD 10 (Concurrency-safe design): three deterministic problems, no threads: every interleaving of a lost update, lock ordering for transfers, and striped locks.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-10-concurrency.py
LECTURE = 'lld/10-concurrency-safe-design/README.md'

PROBLEMS = [
P(
    slug='lost-update-interleavings', title='Lost Update: Every Interleaving', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Simulate threads that each do read-then-write on one counter, and list every final value the interleavings can produce, with and without a lock.',
    related=[
        {'slug': 'ordered-transfer', 'why': 'The next step: protect the invariant, and avoid deadlock by lock order.'},
        {'slug': 'striped-counters', 'why': 'Also about where the lock lives, once one lock is too coarse.'},
    ],
    statement=r'''`counter += 1` is really **two steps**: read the value, then write value + 1. When threads interleave those steps, increments are lost. You cannot run real threads here, but you can run **every possible schedule**. Write:

- `run(schedule, n)`: `n` threads (numbered `0..n-1`) each do two steps on one shared counter that starts at 0. Step 1: read the shared value into a private local. Step 2: write `local + 1` to the shared value. `schedule` is a list of thread numbers; each time a thread number appears, that thread performs its **next** step. Return the final shared value.
  - `n` must be a whole number from 1 to 4 and `schedule` must be a list in which **every thread appears exactly twice**, otherwise `ValueError` (a `bool` is not a number).
- `outcomes(n, locked=False)`: return a **sorted list of the distinct final values** reachable over **all** valid schedules for `n` threads.
  - With `locked=True` each thread's two steps happen as one **indivisible** unit (it holds a lock for both), so schedules are just the orders in which threads run.
  - `n` is validated as above; `locked` must be a `bool`, otherwise `ValueError`.

**Examples**

```python
run([0, 0, 1, 1], 2)        # 2   (thread 0 finishes, then thread 1)
run([0, 1, 0, 1], 2)        # 1   (both read 0, both write 1: one increment lost)
outcomes(2)                 # [1, 2]
outcomes(2, locked=True)    # [2]
```''',
    starter=r'''def run(schedule, n):
    ...


def outcomes(n, locked=False):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert run([0, 0, 1, 1], 2) == 2 and run([1, 1, 0, 0], 2) == 2
assert run([0, 1, 0, 1], 2) == 1 and run([1, 0, 1, 0], 2) == 1
assert run([0, 1, 1, 0], 2) == 1 and run([1, 0, 0, 1], 2) == 1
assert run([0, 0], 1) == 1
assert run([0, 0, 1, 1, 2, 2], 3) == 3
assert run([0, 1, 2, 0, 1, 2], 3) == 1
assert run([0, 1, 2, 2, 1, 0], 3) == 1
assert run([0, 0, 1, 2, 1, 2], 3) == 2
assert run([0, 0, 1, 2, 2, 1], 3) == 2
assert run([0, 1, 0, 2, 1, 2], 3) == 2
assert run([0, 1, 1, 0, 2, 2], 3) == 2
assert run([0, 1, 0, 1, 2, 2], 3) == 2
assert run([0, 0, 1, 1, 2, 3, 2, 3], 4) == 3
assert outcomes(1) == [1]
assert outcomes(2) == [1, 2] and isinstance(outcomes(2), list)
assert outcomes(3) == [1, 2, 3]
assert outcomes(4) == [1, 2, 3, 4]
assert outcomes(1, True) == [1] and outcomes(2, True) == [2] and outcomes(3, True) == [3] and outcomes(4, True) == [4]
assert outcomes(2, locked=False) == [1, 2]
for bad in (0, 5, -1, 1.5, True, "2", None):
    assert raises(ValueError, outcomes, bad) and raises(ValueError, run, [0, 0], bad)
for bad in (None, 1, "x", 0):
    assert raises(ValueError, outcomes, 2, bad)
for bad in ([0, 0, 0, 1], [0, 1, 1, 1], [0, 1], [0, 0, 0, 1, 1], [0, 0, 1], [0, 0, 1, 1, 1], [0, 0, 2, 2], [0, 0, -1, -1], "0011", None, (0, 0, 1, 1), [0, 0, 1.0, 1.0], [0, 0, True, True]):
    assert raises(ValueError, run, bad, 2)
assert raises(ValueError, run, [0, 0, 1, 1, 2, 2], 2)
assert raises(ValueError, run, [], 1)
assert min(outcomes(4)) == 1 and max(outcomes(4)) == 4
assert outcomes(3) == sorted(set(outcomes(3)))''',
    solution=r'''def _check_n(n):
    if type(n) is not int or not 1 <= n <= 4:
        raise ValueError("n must be a whole number from 1 to 4")


def run(schedule, n):
    _check_n(n)
    if type(schedule) is not list or len(schedule) != 2 * n:
        raise ValueError("schedule must be a list with every thread exactly twice")
    for t in schedule:
        if type(t) is not int or not 0 <= t < n:
            raise ValueError("a thread number is out of range")
    if any(schedule.count(t) != 2 for t in range(n)):
        raise ValueError("every thread must appear exactly twice")
    shared = 0
    local = [None] * n
    step = [0] * n
    for t in schedule:
        if step[t] == 0:
            local[t] = shared
        else:
            shared = local[t] + 1
        step[t] += 1
    return shared


def outcomes(n, locked=False):
    _check_n(n)
    if type(locked) is not bool:
        raise ValueError("locked must be True or False")
    results = set()
    seen = set()

    def explore(shared, local, step):
        state = (shared, local, step)
        if state in seen:
            return
        seen.add(state)
        if all(s == 2 for s in step):
            results.add(shared)
            return
        for t in range(n):
            if step[t] == 2:
                continue
            if locked:
                if step[t] != 0:
                    continue
                new_local = local[:t] + (shared,) + local[t + 1:]
                explore(new_local[t] + 1, new_local, step[:t] + (2,) + step[t + 1:])
            elif step[t] == 0:
                new_local = local[:t] + (shared,) + local[t + 1:]
                explore(shared, new_local, step[:t] + (1,) + step[t + 1:])
            else:
                explore(local[t] + 1, local, step[:t] + (2,) + step[t + 1:])

    explore(0, (None,) * n, (0,) * n)
    return sorted(results)''',
    explanation=r'''A lost update needs three things at once: shared state, a **read-modify-write** that is not one step, and an interleaving where two threads read the same old value. `run` replays one schedule step by step, so you can *see* `[0, 1, 0, 1]` read 0 twice and write 1 twice: two increments, one result.

`outcomes` explores **every** schedule (a depth-first walk over states, with a `seen` set so equal states are not repeated). For `n` threads the reachable values are `1..n`: the best case loses nothing, the worst case loses all but one. With `locked=True` a thread's read and write are a single move, so the only schedules are orders of whole threads, and the answer collapses to exactly `[n]`. That is what a lock buys: **atomicity of the check-then-act or read-modify-write**, not speed. Python's GIL does not change this: `counter += 1` is still several bytecode steps.''',
    hints=[
        r'''Keep per-thread `local` values and a per-thread `step` (0 = about to read, 1 = about to write, 2 = done).''',
        r'''For `outcomes`, recurse: at each state try advancing every thread that is not done; collect the shared value when all are done.''',
        r'''With `locked=True`, a thread that has not started does both its steps in one move.''',
    ],
),
P(
    slug='ordered-transfer', title='Ordered Transfer (No Deadlock)', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a bank whose transfers lock accounts in one global order, release on every path, and leave balances untouched on failure.',
    related=[
        {'slug': 'lost-update-interleavings', 'why': 'The bug this lock prevents.'},
        {'slug': 'striped-counters', 'why': 'Also about taking several locks in a fixed order.'},
    ],
    statement=r'''`transfer(A, B)` and `transfer(B, A)` at the same time deadlock if each locks its source first. The cure is **one global lock order**. You cannot run threads here, so the bank records every lock event in a list you can inspect. Write `Bank(events)`:

- `events` is a list (otherwise `ValueError`); the bank appends strings to it: `"lock <id>"` when it takes an account's lock and `"unlock <id>"` when it releases it.
- `open(account_id, cents)`: `account_id` a non-empty string not used before, `cents` a whole number of at least 0 (a `bool` is not a number), otherwise `ValueError`. No events.
- `balance(account_id)`: the balance (`KeyError` if unknown). No events.
- `transfer(src, dst, cents)`:
  - `cents` must be a whole number greater than 0 and `src != dst`, otherwise `ValueError`; an unknown account raises `KeyError`. These checks happen **before any lock**, so no events are recorded.
  - Lock both accounts in **ascending order of account id** (string order), whichever is the source.
  - If the source balance is too low, raise `InsufficientFunds` (a subclass of `ValueError`); no balance changes. Otherwise move the money.
  - **Always** release both locks, in the **reverse** order, even on failure.

**Examples**

```python
events = []
bank = Bank(events)
bank.open("b", 100); bank.open("a", 50)
bank.transfer("b", "a", 30)
events      # ['lock a', 'lock b', 'unlock b', 'unlock a']
```''',
    starter=r'''class InsufficientFunds(ValueError):
    pass


class Bank:
    def __init__(self, events):
        ...

    def open(self, account_id, cents):
        ...

    def balance(self, account_id):
        ...

    def transfer(self, src, dst, cents):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert issubclass(InsufficientFunds, ValueError)
for bad in (None, (), "x", {}):
    assert raises(ValueError, Bank, bad)
events = []
bank = Bank(events)
bank.open("b", 100)
bank.open("a", 50)
assert bank.balance("a") == 50 and bank.balance("b") == 100 and events == []
assert raises(ValueError, bank.open, "a", 1) and raises(ValueError, bank.open, "", 1) and raises(ValueError, bank.open, 5, 1)
assert raises(ValueError, bank.open, "c", -1) and raises(ValueError, bank.open, "c", 1.5) and raises(ValueError, bank.open, "c", True)
assert raises(KeyError, bank.balance, "zzz") and events == []
bank.open("z", 0)
assert bank.balance("z") == 0 and events == []
bank.transfer("b", "a", 30)
assert bank.balance("b") == 70 and bank.balance("a") == 80
assert events == ["lock a", "lock b", "unlock b", "unlock a"]
del events[:]
bank.transfer("a", "b", 10)
assert bank.balance("a") == 70 and bank.balance("b") == 80
assert events == ["lock a", "lock b", "unlock b", "unlock a"]
del events[:]
assert raises(InsufficientFunds, bank.transfer, "a", "b", 1000)
assert bank.balance("a") == 70 and bank.balance("b") == 80
assert events == ["lock a", "lock b", "unlock b", "unlock a"]
del events[:]
assert raises(ValueError, bank.transfer, "a", "b", 1000)
del events[:]
bank.transfer("a", "b", 70)
assert bank.balance("a") == 0 and bank.balance("b") == 150
del events[:]
assert raises(InsufficientFunds, bank.transfer, "a", "b", 1)
del events[:]
for bad in (0, -5, 1.5, True, "10", None):
    assert raises(ValueError, bank.transfer, "a", "b", bad)
assert raises(ValueError, bank.transfer, "a", "a", 5)
assert raises(KeyError, bank.transfer, "a", "nope", 5) and raises(KeyError, bank.transfer, "nope", "a", 5)
assert events == [] and bank.balance("a") == 0 and bank.balance("b") == 150
ev2 = []
b2 = Bank(ev2)
for name, amount in (("acc-10", 500), ("acc-2", 500), ("acc-3", 500)):
    b2.open(name, amount)
b2.transfer("acc-3", "acc-10", 100)
assert ev2 == ["lock acc-10", "lock acc-3", "unlock acc-3", "unlock acc-10"]
del ev2[:]
b2.transfer("acc-2", "acc-3", 100)
assert ev2 == ["lock acc-2", "lock acc-3", "unlock acc-3", "unlock acc-2"]
total = sum(b2.balance(x) for x in ("acc-10", "acc-2", "acc-3"))
assert total == 1500
b3 = Bank([])
b3.open("x", 5)
b3.open("y", 5)
b3.transfer("x", "y", 5)
b3.transfer("y", "x", 10)
assert b3.balance("x") == 10 and b3.balance("y") == 0
other_events = []
b4 = Bank(other_events)
b4.open("q", 1)
b4.open("p", 1)
b4.transfer("q", "p", 1)
assert len(other_events) == 4 and events == []''',
    solution=r'''class InsufficientFunds(ValueError):
    pass


class Bank:
    def __init__(self, events):
        if type(events) is not list:
            raise ValueError("events must be a list")
        self._events = events
        self._balances = {}

    def open(self, account_id, cents):
        if type(account_id) is not str or not account_id or account_id in self._balances:
            raise ValueError("account_id must be a new non-empty string")
        if type(cents) is not int or cents < 0:
            raise ValueError("cents must be a whole number of at least 0")
        self._balances[account_id] = cents

    def balance(self, account_id):
        return self._balances[account_id]

    def transfer(self, src, dst, cents):
        if type(cents) is not int or cents <= 0:
            raise ValueError("cents must be a whole number greater than 0")
        if src == dst:
            raise ValueError("cannot transfer to the same account")
        self._balances[src]
        self._balances[dst]
        order = sorted((src, dst))
        for account_id in order:
            self._events.append("lock " + account_id)
        try:
            if self._balances[src] < cents:
                raise InsufficientFunds("insufficient funds in " + src)
            self._balances[src] -= cents
            self._balances[dst] += cents
        finally:
            for account_id in reversed(order):
                self._events.append("unlock " + account_id)''',
    explanation=r'''If one thread runs `transfer(A, B)` and another `transfer(B, A)`, each locks its **source** first and then waits for the other's: a cycle, so both wait forever. Sorting the two ids and always locking the smaller first means every thread climbs the same ladder, so a cycle cannot form (a **global lock order**). The event list makes that order visible: both directions produce `lock a, lock b`.

Three details matter. The cheap checks (amount, same account, unknown account) run **before** any lock, so a bad request costs nothing and records nothing. The `finally` releases the locks on **every** path, including `InsufficientFunds`; a lock leaked by an exception is a deadlock waiting for the next caller. And the balance check happens **inside** the locked region, because checking funds and then moving money must be one atomic step ([the lost update](../10-concurrency-safe-design/README.md) in miniature).''',
    hints=[
        r'''Validate cents, `src != dst` and that both accounts exist first. Only then record any `lock` event.''',
        r'''`sorted((src, dst))` gives the order. Lock in that order, unlock in `reversed(order)`.''',
        r'''Put the check and the two balance updates in a `try`, and the unlock events in `finally`.''',
    ],
),
P(
    slug='striped-counters', title='Striped Counters', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a counter map with N lock stripes, so unrelated keys do not share a lock, and multi-key updates take their stripes in ascending order.',
    related=[
        {'slug': 'lost-update-interleavings', 'why': 'The race that each stripe lock removes.'},
        {'slug': 'ordered-transfer', 'why': 'Also about taking several locks in one fixed order.'},
    ],
    statement=r'''One lock around a whole map is correct but serialises everything. **Lock striping** splits it into N locks, and a key uses only the lock of its stripe. You cannot run threads here, so lock events are recorded in a list. Write `StripedCounters(stripes, events)`:

- `stripes` is a whole number from 1 to 64 (a `bool` is not a number), `events` a list, otherwise `ValueError`. Lock events are appended as `"lock <stripe>"` and `"unlock <stripe>"`.
- `stripe_of(key)`: `key` is a non-empty string, otherwise `ValueError`. The stripe is `sum(ord(c) for c in key) % stripes` (deterministic, unlike Python's `hash`).
- `incr(key, by=1)`: `by` is a whole number greater than 0. Locks the key's stripe, adds, unlocks, and returns the new count. Events: `lock s`, `unlock s`.
- `get(key)`: the count (0 if the key was never incremented), read under the key's stripe lock (`lock s`, `unlock s`).
- `incr_many(keys)`: `keys` is a non-empty list of valid keys (otherwise `ValueError` and **nothing** happens, no events). It adds 1 to each key (a repeated key counts each time). It takes the lock of **every distinct stripe involved, once, in ascending stripe order**, applies all the increments, and releases them in **reverse** order.
- `total()`: the sum of all counts, with no lock events.

**Examples**

```python
events = []
c = StripedCounters(4, events)
c.stripe_of("ab")                 # (97 + 98) % 4 = 3
c.incr("ab")                      # 1
events                            # ['lock 3', 'unlock 3']
```''',
    starter=r'''class StripedCounters:
    def __init__(self, stripes, events):
        ...

    def stripe_of(self, key):
        ...

    def incr(self, key, by=1):
        ...

    def get(self, key):
        ...

    def incr_many(self, keys):
        ...

    def total(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

for bad in (0, 65, -1, 1.5, True, "4", None):
    assert raises(ValueError, StripedCounters, bad, [])
for bad in (None, (), "x"):
    assert raises(ValueError, StripedCounters, 4, bad)
events = []
c = StripedCounters(4, events)
assert c.stripe_of("ab") == 3 and c.stripe_of("a") == 1 and c.stripe_of("b") == 2 and c.stripe_of("d") == 0
assert StripedCounters(1, []).stripe_of("anything") == 0
assert StripedCounters(64, []).stripe_of("a") == 33
for bad in ("", None, 5, ["a"]):
    assert raises(ValueError, c.stripe_of, bad)
assert c.total() == 0 and c.get("ab") == 0 and events == ["lock 3", "unlock 3"]
del events[:]
assert c.incr("ab") == 1 and events == ["lock 3", "unlock 3"]
del events[:]
assert c.incr("ab", 4) == 5 and c.get("ab") == 5
del events[:]
assert c.incr("a", by=2) == 2 and c.total() == 7 and events == ["lock 1", "unlock 1"]
del events[:]
for bad in (0, -1, 1.5, True, "1", None):
    assert raises(ValueError, c.incr, "a", bad)
assert raises(ValueError, c.incr, "", 1) and raises(ValueError, c.incr, None)
assert events == [] and c.get("a") == 2
del events[:]
c.incr_many(["b", "a", "d"])
assert events == ["lock 0", "lock 1", "lock 2", "unlock 2", "unlock 1", "unlock 0"]
assert c.get("a") == 3 and c.get("b") == 1 and c.get("d") == 1
del events[:]
c.incr_many(["a", "a", "a"])
assert events == ["lock 1", "unlock 1"] and c.get("a") == 6
del events[:]
c.incr_many(["b", "b"])
assert c.get("b") == 3
del events[:]
c.incr_many(["ab", "b"])
assert events == ["lock 2", "lock 3", "unlock 3", "unlock 2"]
del events[:]
before = c.total()
for bad in ([], None, "ab", ["a", ""], ["a", 5], ["a", None], ("a",)):
    assert raises(ValueError, c.incr_many, bad)
assert events == [] and c.total() == before
ev = []
single = StripedCounters(1, ev)
single.incr_many(["x", "y", "z"])
assert ev == ["lock 0", "unlock 0"] and single.total() == 3
assert single.incr("x") == 2
t = StripedCounters(8, [])
for key in ("k1", "k2", "k3", "k1"):
    t.incr(key)
assert t.total() == 4 and t.get("k1") == 2
u = StripedCounters(8, [])
assert u.total() == 0 and u.get("k1") == 0
ev2 = []
v = StripedCounters(4, ev2)
v.incr("a")
assert ev2 == ["lock 1", "unlock 1"] and ev == ["lock 0", "unlock 0", "lock 0", "unlock 0"]''',
    solution=r'''class StripedCounters:
    def __init__(self, stripes, events):
        if type(stripes) is not int or not 1 <= stripes <= 64:
            raise ValueError("stripes must be a whole number from 1 to 64")
        if type(events) is not list:
            raise ValueError("events must be a list")
        self._stripes = stripes
        self._events = events
        self._counts = {}

    def stripe_of(self, key):
        if type(key) is not str or not key:
            raise ValueError("key must be a non-empty string")
        return sum(ord(c) for c in key) % self._stripes

    def _lock(self, stripe):
        self._events.append("lock " + str(stripe))

    def _unlock(self, stripe):
        self._events.append("unlock " + str(stripe))

    def incr(self, key, by=1):
        stripe = self.stripe_of(key)
        if type(by) is not int or by <= 0:
            raise ValueError("by must be a whole number greater than 0")
        self._lock(stripe)
        try:
            self._counts[key] = self._counts.get(key, 0) + by
            return self._counts[key]
        finally:
            self._unlock(stripe)

    def get(self, key):
        stripe = self.stripe_of(key)
        self._lock(stripe)
        try:
            return self._counts.get(key, 0)
        finally:
            self._unlock(stripe)

    def incr_many(self, keys):
        if type(keys) is not list or not keys:
            raise ValueError("keys must be a non-empty list")
        stripes = sorted({self.stripe_of(k) for k in keys})
        for s in stripes:
            self._lock(s)
        try:
            for k in keys:
                self._counts[k] = self._counts.get(k, 0) + 1
        finally:
            for s in reversed(stripes):
                self._unlock(s)

    def total(self):
        return sum(self._counts.values())''',
    explanation=r'''One global lock is correct but means every thread waits for every other, even when they touch different keys. **Striping** keeps N locks and maps each key to one (`stripe_of`), so two keys in different stripes never block each other, while two threads on the *same* key still serialise on that stripe: the invariant "this key's count is exact" has exactly one lock. The stripe function is deterministic here (character codes) so the tests can predict it; real code uses a good hash.

`incr_many` is where striping meets lock ordering from the previous problem. A multi-key update needs several stripes, and two threads asking for stripes in different orders could deadlock. So it takes the **distinct** stripes **once each, in ascending order**, and releases in reverse. All keys are validated first, so a bad key in the list changes nothing and records nothing. The cost to remember in an interview: `total()` or anything reading *all* keys must either take every stripe in order, or accept a weakly consistent answer.''',
    hints=[
        r'''`sum(ord(c) for c in key) % stripes` maps a key to a stripe. Validate with the same helper everywhere.''',
        r'''In `incr_many`, compute `sorted({stripe_of(k) for k in keys})` first; that list is both the lock order and (reversed) the unlock order.''',
        r'''Validate every key before you record any `lock` event, so a bad list leaves no trace.''',
    ],
),
]
