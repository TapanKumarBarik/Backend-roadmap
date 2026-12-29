# 15 · Splitwise: Expense Sharing, Exact Money and Debt Simplification

<!-- hero: lld -->
**Low-Level Design · Lecture 15 · 70 minutes** · Prerequisites: [03 · Generics, Exceptions & Value Objects](../03-generics-exceptions-and-value-objects/README.md), [04 · SOLID](../04-solid-principles/README.md), [08 · Behavioral Patterns I](../08-behavioral-patterns-i/README.md) (Strategy) and [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md).

> [!sixty]
> 1. **Money is integer cents.** Floats drift; convert to dollars only when printing.
> 2. **A `SplitStrategy` turns a total into shares that sum exactly to the total.** Equal, exact and percent are three small classes; a new split is a new class, not a new `if`.
> 3. **Leftover cents are assigned, not lost.** Floor every share, then give the spare cents to the largest fractional remainders, ties by input order.
> 4. **One signed number per pair.** Store a debt once under the sorted pair of names; either view is a sign flip, and there is no second copy to drift.
> 5. **Retries and edits must be safe.** A request id makes `add_expense` idempotent, expenses are an append-only log (undo means appending a reversal), and settle-up is a greedy heap that needs at most *n − 1* payments.

## Roadmap

*"Design Splitwise. Users add expenses in a group, split equally, by exact amount or by percent, and see who owes whom. Then show the fewest payments that settle everyone."* This is a money problem in disguise: the interview is about exact arithmetic, one source of truth, safe retries and a small graph reduction. This lecture builds each piece by hand with runnable code before the full classes.

After this lecture you will be able to:

- explain why money is integer cents and where the leftover cents go
- write split strategies that always sum to the total
- store one canonical balance per pair
- make `add_expense` atomic and idempotent
- keep an append-only log and undo with a reversal
- compute each person's net and settle with at most *n − 1* transfers

> [!key] **One fact, one place, exact integers.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** Draw `Expense → SplitStrategy → Ledger` in [LLD Studio](/tools/lld-studio/). PDF: [Splitwise case study](/notes/lld-study-pack/lld-case-15-splitwise-expense-sharing.pdf) or the [Complete Guide](/notes/lld-study-pack/lld-machine-coding-complete-guide.pdf).

## A puzzle: split $100 three ways, a thousand times

A group splits a $100.00 bill three ways. Using floats, each share is `100 / 3`. After adding the three shares back up, is the total exactly `100`? And how many cents are missing or invented if you round each share to two decimals?

```python
shares = [round(100 / 3, 2)] * 3
print(shares, sum(shares))
print(round(sum(shares) * 100) - 10000)
print(0.1 + 0.2 == 0.3)
```

<details>
<summary>Answer</summary>

```text
[33.33, 33.33, 33.33] 99.99
-1
False
```

Each rounded share is `33.33`, so the three add up to `99.99`: **one cent has vanished**, and across a thousand expenses the ledger is a measurable amount short. The last line shows the float itself is not exact either. The fix is integers: `10000` cents splits to `3334 + 3333 + 3333` and sums to `10000` every time.

</details>

## When this shows up in an interview

| They probe | Good answer |
| :--- | :--- |
| "Split $100 three ways." | Integer cents; the remainder cents are **assigned**: `3334, 3333, 3333` |
| "Add a percentage split next week." | A new `SplitStrategy` class; nothing else changes |
| "What does `balance(Alice, Bob)` return?" | One stored number; either direction is a sign flip |
| "Two people add expenses at once." | Applying an expense is atomic; no half-applied splits |
| "The user taps Submit three times." | An idempotency key per request |
| "Minimize the number of payments." | Net balances plus a greedy heap, at most *n − 1* transfers |

**The smells:** `double amount`, `User.owes` *and* `User.isOwed` both stored, and an `if split_type == ...` ladder inside `addExpense`.

```mermaid
flowchart TD
  R["add_expense(request_id, ...)"] --> I{"seen?"}
  I -->|yes| C["return the first result"]
  I -->|no| S["SplitStrategy"]
  S --> L["Ledger.apply (one lock)"]
```

## Step 1: requirements and entities

### By hand

1. Users belong to groups; any member can add an expense paid by one person for a set of participants.
2. Split types: **equal**, **exact amounts**, **percentages**. More later.
3. Query: how much does A owe B? What is each person's net position?
4. Settle up: record a payment, or show the fewest payments that clear the group.
5. Money is exact; duplicate submissions must not double-charge.

**Out of scope (say it):** currencies and FX, receipts, notifications, persistence, authentication.

| Noun | Decision |
| :--- | :--- |
| `User` | Just an id string; no balance fields on it |
| `Expense` | Immutable: id, payer, total (cents), final `shares` map |
| `SplitStrategy` | `(total, participants, values) -> {user: cents}` |
| `Ledger` | Owns **all** balances: one number per canonical pair, one lock |
| `ExpenseService` | Validates, deduplicates by request id, calls the strategy, applies to the ledger |
| `Transfer` | The output of `simplify`: `(from, to, cents)` |

## Step 2: shares that always sum

### By hand

Split `10000` cents among 3 people: `10000 // 3 = 3333`, with `10000 % 3 = 1` cent left over. Everyone gets the floor, and the one spare cent goes to the **first** participant: `3334, 3333, 3333`. For a percentage split the exact share is `total * bp / 10000` (basis points, so `10000 = 100%`), and the spare cents go to whoever was rounded down the most.

### Step 1: equal split

```python
def equal_split(total, people):
    base, extra = divmod(total, len(people))
    return {p: base + (1 if i < extra else 0) for i, p in enumerate(people)}


print(equal_split(10000, ["Alice", "Bob", "Cara"]))
print(sum(equal_split(10000, ["Alice", "Bob", "Cara"]).values()))
print(equal_split(5, ["A", "B"]))
```

```text
{'Alice': 3334, 'Bob': 3333, 'Cara': 3333}
10000
{'A': 3, 'B': 2}
```

The leftover cent goes to Alice, deterministically, and the shares always sum to the total. Say the rule out loud: *"the first `total % n` people pay one extra cent."*

### Step 2: percent with largest remainder

```python
def percent_split(total, basis_points):
    if sum(basis_points.values()) != 10000:
        raise ValueError("percentages must add up to 100%")
    shares = {p: total * bp // 10000 for p, bp in basis_points.items()}
    left = total - sum(shares.values())
    by_remainder = sorted(basis_points, key=lambda p: -(total * basis_points[p] % 10000))
    for p in by_remainder[:left]:
        shares[p] += 1
    return shares


print(percent_split(10000, {"A": 3334, "B": 3333, "C": 3333}))
print(percent_split(101, {"A": 5000, "B": 5000}))
print(sum(percent_split(999, {"A": 3333, "B": 3333, "C": 3334}).values()))
```

```text
{'A': 3334, 'B': 3333, 'C': 3333}
{'A': 51, 'B': 50}
999
```

Every share is rounded **down**, so the total can only be short, and by fewer cents than there are people. Handing those cents to the **largest fractional remainders** is the fairest deterministic choice. A percentage list that does not add up to 100% is rejected, never silently fixed. You write the general weighted version in the editor below.

## Step 3: one number per pair

### By hand

A debt between Alice and Bob is a fact about the **pair**. If you store `Alice.owes[Bob]` *and* `Bob.owedBy[Alice]`, two writes can disagree. Store it **once**, under a sorted key, and write the sign convention in a comment: **positive means the first name in the key owes the second.**

### Step 1: a canonical ledger

```python
class Ledger:
    def __init__(self):
        self.pair = {}

    def add_debt(self, debtor, creditor, cents):
        key = (min(debtor, creditor), max(debtor, creditor))
        self.pair[key] = self.pair.get(key, 0) + (cents if debtor == key[0] else -cents)

    def balance(self, a, b):
        key = (min(a, b), max(a, b))
        value = self.pair.get(key, 0)
        return value if a == key[0] else -value


ledger = Ledger()
ledger.add_debt("Bob", "Alice", 3000)      # Bob owes Alice 30.00
ledger.add_debt("Alice", "Bob", 1200)      # Alice owes Bob 12.00 on another bill
print(ledger.pair)
print(ledger.balance("Bob", "Alice"), ledger.balance("Alice", "Bob"))
```

```text
{('Alice', 'Bob'): -1800}
1800 -1800
```

Two opposite debts collapse into **one** number: Bob owes Alice `1800` net, and `balance(Alice, Bob)` is just the negation. There is no second field that could be left stale. You build the report over this idea in the editor below.

## Step 4: safe retries, atomic apply, safe edits

### By hand

Mobile networks retry. The client sends a `request_id`; the service remembers the first result and returns it for a repeat without touching the ledger. The check and the apply happen under **one lock** (or a unique database constraint), otherwise two simultaneous retries both pass the check. An expense touches many pairs, so apply all of them under the same lock too, so nobody reads half an expense.

To edit or delete an expense, **append** a reversal instead of changing history; balances are a derived view of the log.

### Step 1: an idempotent request

```python
seen = {}
ledger_total = []


def add_expense(request_id, total):
    if request_id in seen:
        return seen[request_id]
    ledger_total.append(total)
    seen[request_id] = len(ledger_total)
    return seen[request_id]


print(add_expense("r1", 9000), add_expense("r1", 9000), add_expense("r2", 500))
print(sum(ledger_total))
```

```text
1 1 2
9500
```

Three taps, but the first two were the same request: the ledger holds two entries and `9500` cents, not `18500`. In a real service the `in` check and the append are one atomic step. The log-with-reversals version is the second problem in the editor below.

## Step 5: settle up with a heap

### By hand

`net[u] = what others owe u − what u owes`. Net balances always sum to zero. Drop everyone at zero, then repeatedly let the **largest debtor** pay the **largest creditor** `min(both)`. Each transfer zeroes at least one person, so there are at most *n − 1* of them.

### Step 1: greedy matching

```python
import heapq


def simplify(net):
    owe = [(c, p) for p, c in net.items() if c < 0]      # negative: owes money
    due = [(-c, p) for p, c in net.items() if c > 0]
    heapq.heapify(owe)                                      # most negative first
    heapq.heapify(due)
    out = []
    while owe and due:
        debt, debtor = heapq.heappop(owe)
        credit, creditor = heapq.heappop(due)
        pay = min(-debt, -credit)
        out.append((debtor, creditor, pay))
        if -debt > pay:
            heapq.heappush(owe, (debt + pay, debtor))
        if -credit > pay:
            heapq.heappush(due, (credit + pay, creditor))
    return out


net = {"a": -50, "d": -20, "c": 40, "b": 30}
print(simplify(net))
print(len(simplify(net)), "transfers for", len(net), "people")
```

```text
[('a', 'c', 40), ('d', 'b', 20), ('a', 'b', 10)]
3 transfers for 4 people
```

`a` pays `c` 40 first, then `d` pays `b` 20, then `a` pays `b` 10: three transfers for four people. Greedy gives at most *n − 1*; the **absolute** fewest is NP-hard (it is a subset-sum partition problem), which you mention and do not chase.

## Step 6: the full code

````carousel
```python
from __future__ import annotations

import heapq
import threading
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional


class SplitError(ValueError):
    pass


# ── Strategy: turn a total into shares. Output MUST sum to total. ─────
class SplitStrategy(ABC):
    @abstractmethod
    def shares(self, total: int, participants: list[str],
               values: Optional[list[int]] = None) -> dict[str, int]: ...

    @staticmethod
    def _validate(total: int, participants: list[str]) -> None:
        if total <= 0:
            raise SplitError("total must be positive (in cents)")
        if not participants:
            raise SplitError("no participants")
        if len(set(participants)) != len(participants):
            raise SplitError("duplicate participant")


class EqualSplit(SplitStrategy):
    def shares(self, total, participants, values=None):
        self._validate(total, participants)
        base, extra = divmod(total, len(participants))
        # first `extra` people (in the order given) pay one cent more
        return {u: base + (1 if i < extra else 0) for i, u in enumerate(participants)}


class ExactSplit(SplitStrategy):
    def shares(self, total, participants, values=None):
        self._validate(total, participants)
        if values is None or len(values) != len(participants):
            raise SplitError("need one amount per participant")
        if any(v < 0 for v in values) or sum(values) != total:
            raise SplitError(f"amounts must be >= 0 and sum to {total}, got {sum(values)}")
        return dict(zip(participants, values))


class PercentSplit(SplitStrategy):
    """values are basis points (10000 = 100%). Largest-remainder rounding."""

    def shares(self, total, participants, values=None):
        self._validate(total, participants)
        if values is None or len(values) != len(participants):
            raise SplitError("need one percentage per participant")
        if any(v < 0 for v in values) or sum(values) != 10_000:
            raise SplitError("basis points must be >= 0 and sum to 10000")
        floors = [total * bp // 10_000 for bp in values]
        remainders = [total * bp % 10_000 for bp in values]
        leftover = total - sum(floors)                       # always < len(participants)
        by_remainder = sorted(range(len(values)), key=lambda i: (-remainders[i], i))
        for i in by_remainder[:leftover]:
            floors[i] += 1
        return dict(zip(participants, floors))


@dataclass(frozen=True)
class Expense:
    id: str
    payer: str
    total: int                       # cents
    shares: dict[str, int]           # user -> cents; sums to total


# ── Ledger: ONE signed number per canonical pair ─────────────────────
class Ledger:
    """Stored value > 0 means key[0] owes key[1]. All access under one lock."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._owes: dict[tuple[str, str], int] = {}

    @staticmethod
    def _key(a: str, b: str) -> tuple[str, str]:
        return (a, b) if a < b else (b, a)

    def _add_locked(self, debtor: str, creditor: str, cents: int) -> None:
        if debtor == creditor or cents == 0:
            return
        key = self._key(debtor, creditor)
        delta = cents if debtor == key[0] else -cents
        new = self._owes.get(key, 0) + delta
        if new == 0:
            self._owes.pop(key, None)                        # keep the map small
        else:
            self._owes[key] = new

    def add_debt(self, debtor: str, creditor: str, cents: int) -> None:
        with self._lock:
            self._add_locked(debtor, creditor, cents)

    def apply(self, e: Expense) -> None:
        with self._lock:                                     # all shares or none visible
            for user, cents in e.shares.items():
                self._add_locked(user, e.payer, cents)

    def settle(self, payer: str, receiver: str, cents: int) -> None:
        if cents <= 0:
            raise SplitError("settlement must be positive")
        self.add_debt(payer, receiver, -cents)               # payer owes receiver less

    def balance(self, a: str, b: str) -> int:
        """> 0: a owes b. < 0: b owes a."""
        key = self._key(a, b)
        with self._lock:
            v = self._owes.get(key, 0)
        return v if a == key[0] else -v

    def net_balances(self) -> dict[str, int]:
        """> 0: is owed money. < 0: owes money. Values always sum to zero."""
        net: dict[str, int] = {}
        with self._lock:
            for (a, b), v in self._owes.items():             # v > 0: a owes b
                net[a] = net.get(a, 0) - v
                net[b] = net.get(b, 0) + v
        return net


class ExpenseService:
    def __init__(self, ledger: Ledger) -> None:
        self._ledger = ledger
        self._lock = threading.Lock()
        self._seen: dict[str, Expense] = {}                  # request_id -> first result

    def add_expense(self, request_id: str, payer: str, total: int,
                    participants: list[str], strategy: SplitStrategy,
                    values: Optional[list[int]] = None) -> Expense:
        shares = strategy.shares(total, participants, values)    # pure; validate before locking
        with self._lock:                                         # check + apply = one step
            if request_id in self._seen:
                return self._seen[request_id]                    # retry: no second write
            expense = Expense(request_id, payer, total, shares)
            self._ledger.apply(expense)
            self._seen[request_id] = expense
            return expense


# ── Settle-up: biggest debtor pays biggest creditor ──────────────────
def simplify(net: dict[str, int]) -> list[tuple[str, str, int]]:
    debtors = [(amt, u) for u, amt in net.items() if amt < 0]       # most negative first
    creditors = [(-amt, u) for u, amt in net.items() if amt > 0]    # most positive first
    heapq.heapify(debtors)
    heapq.heapify(creditors)
    transfers: list[tuple[str, str, int]] = []
    while debtors and creditors:
        d_amt, d = heapq.heappop(debtors)
        c_amt, c = heapq.heappop(creditors)
        pay = min(-d_amt, -c_amt)
        transfers.append((d, c, pay))
        if -d_amt > pay:
            heapq.heappush(debtors, (d_amt + pay, d))
        if -c_amt > pay:
            heapq.heappush(creditors, (c_amt + pay, c))
    return transfers


if __name__ == "__main__":
    print(EqualSplit().shares(10_000, ["a", "b", "c"]))               # {'a': 3334, 'b': 3333, 'c': 3333}
    print(PercentSplit().shares(10_000, ["a", "b", "c"], [3334, 3333, 3333]))
    print(ExactSplit().shares(10_000, ["a", "b"], [7_000, 3_000]))

    ledger = Ledger()
    svc = ExpenseService(ledger)
    svc.add_expense("e1", "alice", 10_000, ["alice", "bob", "carol"], EqualSplit())
    print(ledger.balance("bob", "alice"), ledger.balance("alice", "bob"))   # 3333 -3333

    # Same request submitted 20 times concurrently: applied exactly once.
    threads = [threading.Thread(target=svc.add_expense,
                                args=("e2", "bob", 3_000, ["alice", "bob"], EqualSplit()))
               for _ in range(20)]
    for t in threads: t.start()
    for t in threads: t.join()
    print(ledger.balance("bob", "alice"))   # 1833: bob owed 3333, then Alice's 1500 share of e2 (once) cancels part

    # Settle-up: a -50, d -20 owe; c +40, b +30 are owed
    print(simplify({"a": -5000, "d": -2000, "c": 4000, "b": 3000}))
    # [('a', 'c', 4000), ('d', 'b', 2000), ('a', 'b', 1000)]
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public sealed class SplitException : Exception { public SplitException(string m) : base(m) { } }

// ── Strategy: output MUST sum to total ───────────────────────────────
public interface ISplitStrategy
{
    IReadOnlyDictionary<string, long> Shares(long total, IReadOnlyList<string> participants,
                                             IReadOnlyList<long>? values = null);
}

public static class SplitGuard
{
    public static void Validate(long total, IReadOnlyList<string> p)
    {
        if (total <= 0) throw new SplitException("total must be positive (cents)");
        if (p.Count == 0) throw new SplitException("no participants");
        if (p.Distinct().Count() != p.Count) throw new SplitException("duplicate participant");
    }
}

public sealed class EqualSplit : ISplitStrategy
{
    public IReadOnlyDictionary<string, long> Shares(long total, IReadOnlyList<string> p, IReadOnlyList<long>? values = null)
    {
        SplitGuard.Validate(total, p);
        long baseShare = total / p.Count;
        long extra = total % p.Count;                             // first `extra` people pay +1 cent
        return p.Select((u, i) => (User: u, Cents: baseShare + (i < extra ? 1 : 0)))
                .ToDictionary(x => x.User, x => x.Cents);
    }
}

public sealed class ExactSplit : ISplitStrategy
{
    public IReadOnlyDictionary<string, long> Shares(long total, IReadOnlyList<string> p, IReadOnlyList<long>? values = null)
    {
        SplitGuard.Validate(total, p);
        if (values is null || values.Count != p.Count) throw new SplitException("need one amount per participant");
        if (values.Any(v => v < 0) || values.Sum() != total) throw new SplitException($"amounts must sum to {total}");
        return p.Zip(values).ToDictionary(x => x.First, x => x.Second);
    }
}

public sealed class PercentSplit : ISplitStrategy                 // values are basis points (10000 = 100%)
{
    public IReadOnlyDictionary<string, long> Shares(long total, IReadOnlyList<string> p, IReadOnlyList<long>? values = null)
    {
        SplitGuard.Validate(total, p);
        if (values is null || values.Count != p.Count) throw new SplitException("need one percentage per participant");
        if (values.Any(v => v < 0) || values.Sum() != 10_000) throw new SplitException("basis points must sum to 10000");

        var floors = values.Select(bp => total * bp / 10_000).ToArray();
        var rem = values.Select(bp => total * bp % 10_000).ToArray();
        long leftover = total - floors.Sum();                     // < participants
        foreach (var i in Enumerable.Range(0, p.Count).OrderByDescending(i => rem[i]).ThenBy(i => i).Take((int)leftover))
            floors[i]++;                                          // largest remainders get the extra cent
        return p.Zip(floors).ToDictionary(x => x.First, x => x.Second);
    }
}

public sealed record Expense(string Id, string Payer, long Total, IReadOnlyDictionary<string, long> Shares);
public sealed record Transfer(string From, string To, long Cents);

// ── Ledger: ONE signed number per canonical pair (> 0: key.A owes key.B) ──
public sealed class Ledger
{
    private readonly object _gate = new();
    private readonly Dictionary<(string A, string B), long> _owes = new();

    private static (string A, string B) Key(string x, string y) =>
        string.CompareOrdinal(x, y) < 0 ? (x, y) : (y, x);

    private void AddLocked(string debtor, string creditor, long cents)
    {
        if (debtor == creditor || cents == 0) return;
        var key = Key(debtor, creditor);
        long delta = debtor == key.A ? cents : -cents;
        long next = _owes.GetValueOrDefault(key) + delta;
        if (next == 0) _owes.Remove(key); else _owes[key] = next;
    }

    public void AddDebt(string debtor, string creditor, long cents) { lock (_gate) AddLocked(debtor, creditor, cents); }

    public void Apply(Expense e)
    {
        lock (_gate)                                              // all shares or none visible
            foreach (var (user, cents) in e.Shares) AddLocked(user, e.Payer, cents);
    }

    public void Settle(string payer, string receiver, long cents)
    {
        if (cents <= 0) throw new SplitException("settlement must be positive");
        AddDebt(payer, receiver, -cents);
    }

    public long Balance(string a, string b)                       // > 0: a owes b
    {
        var key = Key(a, b);
        long v; lock (_gate) v = _owes.GetValueOrDefault(key);
        return a == key.A ? v : -v;
    }

    public Dictionary<string, long> NetBalances()                 // > 0: is owed; < 0: owes
    {
        var net = new Dictionary<string, long>();
        lock (_gate)
            foreach (var ((a, b), v) in _owes)
            {
                net[a] = net.GetValueOrDefault(a) - v;
                net[b] = net.GetValueOrDefault(b) + v;
            }
        return net;
    }
}

public sealed class ExpenseService
{
    private readonly Ledger _ledger;
    private readonly object _gate = new();
    private readonly Dictionary<string, Expense> _seen = new();   // requestId -> first result

    public ExpenseService(Ledger ledger) => _ledger = ledger;

    public Expense AddExpense(string requestId, string payer, long total, IReadOnlyList<string> participants,
                              ISplitStrategy strategy, IReadOnlyList<long>? values = null)
    {
        var shares = strategy.Shares(total, participants, values);    // pure; validate before locking
        lock (_gate)                                                  // check + apply = one step
        {
            if (_seen.TryGetValue(requestId, out var first)) return first;
            var expense = new Expense(requestId, payer, total, shares);
            _ledger.Apply(expense);
            _seen[requestId] = expense;
            return expense;
        }
    }
}

public static class SettleUp
{
    public static IReadOnlyList<Transfer> Simplify(IReadOnlyDictionary<string, long> net)
    {
        var cmp = Comparer<(long Neg, string Name)>.Create((x, y) =>
            x.Neg != y.Neg ? x.Neg.CompareTo(y.Neg) : string.CompareOrdinal(x.Name, y.Name));
        var debtors = new PriorityQueue<string, (long Neg, string Name)>(cmp);
        var creditors = new PriorityQueue<string, (long Neg, string Name)>(cmp);
        var left = new Dictionary<string, long>();

        foreach (var (user, amt) in net)
        {
            if (amt < 0) { left[user] = -amt; debtors.Enqueue(user, (amt, user)); }
            else if (amt > 0) { left[user] = amt; creditors.Enqueue(user, (-amt, user)); }
        }

        var result = new List<Transfer>();
        while (debtors.Count > 0 && creditors.Count > 0)
        {
            var d = debtors.Dequeue();
            var c = creditors.Dequeue();
            long pay = Math.Min(left[d], left[c]);
            result.Add(new Transfer(d, c, pay));
            left[d] -= pay; left[c] -= pay;
            if (left[d] > 0) debtors.Enqueue(d, (-left[d], d));
            if (left[c] > 0) creditors.Enqueue(c, (-left[c], c));
        }
        return result;
    }
}
```
````

## Edges and when not to use the fancy version

- **Payer not in participants.** Allowed (Alice buys a gift for Bob and Carol); the payer simply has no share.
- **Payer is a participant.** Their own share is skipped because debtor equals creditor.
- **Editing or deleting an expense.** Never mutate the ledger by hand; append a reversal.
- **Percent that does not add up.** Reject it with a clear error.
- **Currencies.** Out of scope unless asked; if asked, balances are per currency and never added across them.
- **Distributed version.** `balance = balance + :delta` in one transaction; a unique key `(user_a, user_b)` with `user_a < user_b`; a unique `request_id`. The in-memory lock becomes a database transaction.
- **Very large groups.** `net_balances` is O(pairs); maintain per-user nets incrementally for O(1).

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| Only equal splits, forever | One method, no Strategy hierarchy |
| Two users only | A single running number; no canonical key |
| A single-threaded, 20-minute interview | Skip locks; **name** where the lock goes |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "Different ways to split" | A `SplitStrategy` per rule |
| "Cents are missing" | Floor, then largest remainder |
| "Who owes whom?" | One canonical number per sorted pair |
| "Retried request" | A request id, checked under the lock |
| "Edit or delete an expense" | Append a reversal |
| "Fewest payments" | Net balances and a greedy heap |

## A recipe

```mermaid
flowchart TD
  A["Integer cents"] --> B["SplitStrategy sums exactly"]
  B --> C["Idempotent add_expense"]
  C --> D["Ledger: one number per pair, one lock"]
  D --> E["net balances"]
  E --> F["greedy simplify"]
```

## Tricks and traps

> [!pitfall]
> **The two-sided ledger.** A fintech app stored `owesMe` on one user record and `iOwe` on the other. A request updated Alice's record, timed out on Bob's, and returned an error. Alice's app said "paid"; Bob's said "nothing owed". 1,200 pairs drifted, and the cleanup cost weeks of disputes and $340K of manual adjustments. **Fix:** one canonical row per pair with a unique constraint, atomic `balance + delta` updates, and a nightly job that recomputes each pair from the expense log and alerts on a mismatch.

| Anti-pattern | Fix |
| :--- | :--- |
| `double` or `float` for money | Integer cents |
| A balance stored on both users | One signed number per pair |
| `if split_type == ...` ladders | A `SplitStrategy` |
| Silently "fixing" splits that do not sum | Reject with an error |
| Applying shares one lock at a time | One lock for the whole expense |
| The idempotency check outside the lock | Check and apply together |
| Mutating the ledger to edit an expense | Keep the log; append a reversal |
| Leftover cents always to the last person | Deterministic and fair: largest remainder |
| Trying every combination to settle | Greedy, and say why |

## Real-world examples

- **Splitwise, Tricount and group trip apps:** pair balances and simplified debts.
- **Payments ledgers (Stripe, banks):** integer minor units and append-only entries with reversals.
- **Idempotency keys:** the same request id idea on every payments API.
- **Accounting:** double-entry bookkeeping is the same "derived balances from an append-only log" principle.

## Practice

Try each item before opening the answer.

### 1. By hand

Split `1001` cents three ways equally. What are the shares?

<details>
<summary>Answer</summary>

`1001 // 3 = 333` remainder `2`, so the first two people pay one extra cent: `334, 334, 333` (sum `1001`).

</details>

### 2. Predict the output

```python
from collections import Counter
net = {"a": -30, "b": 10, "c": 20}
print(sum(net.values()), Counter(1 for v in net.values() if v < 0))
```

<details>
<summary>Answer</summary>

```text
0 Counter({1: 1})
```

Net balances sum to `0` always: what some owe, others are owed. One person owes money, two are owed.

</details>

### 3. Find the bug

```python
def add_expense(request_id, total, seen, ledger):
    if request_id in seen:
        return seen[request_id]
    ledger.append(total)          # <- another thread may be here too
    seen[request_id] = len(ledger)
    return seen[request_id]
```

What goes wrong with two simultaneous retries, and how do you fix it?

<details>
<summary>Answer</summary>

Both threads pass the `in seen` check before either records the id, so both append and the expense is charged twice. Put the check **and** the append under the same lock (or use a unique database constraint on the request id).

</details>

### 4. Why one number per pair?

<details>
<summary>Answer</summary>

Two stored numbers can disagree after a failed write. One number under a sorted key means every query is the same value or its negation, and there is nothing to reconcile.

</details>

### 5. Why largest remainder and not "the last person"?

<details>
<summary>Answer</summary>

Giving every spare cent to the last person shortchanges them systematically over many expenses. Largest remainder gives each cent to the person rounded down the most, with a deterministic tie-break, so nobody is consistently the loser.

</details>

### 6. Undoing an expense

<details>
<summary>Answer</summary>

Append a reversal entry with every amount negated. Balances are a derived view of the log, so the audit trail keeps both entries and the net effect is zero.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Split by Weights Without Losing a Cent](/practice/code/weighted-split-remainder/):** floor, then largest remainder, ties by input order.
- **[Append-Only Expense Log with Retries and Reversals](/practice/code/expense-log-and-reversals/):** idempotent request ids, reversals and a derived net.
- **[Who Owes Whom: The Pair Report](/practice/code/pair-debts-report/):** one netted number per pair, formatted from cents.

The step-by-step series: [Step 1: Equal Splits](/practice/code/lld-expense-sharing-1/), [Step 2: Other Ways to Split](/practice/code/lld-expense-sharing-2/) and [Step 3: Settle Up](/practice/code/lld-expense-sharing-3/).

## What you'd say in two minutes

> "Money is integer cents, so no float drift. A `SplitStrategy` turns a total into per-person cents and must sum exactly to the total: equal split hands the leftover cents to the first participants, percent uses basis points with largest-remainder rounding, exact validates the sum. A new split type is a new class.
>
> Balances live in one `Ledger`. I store a single signed number per *pair*, keyed by the sorted pair of ids, so `balance(a, b)` is a sign flip and there is no second copy to drift. Applying an expense takes one lock and updates all pairs together, so nobody sees half an expense. `add_expense` takes a request id so a retried tap does not double-charge, and expenses are an append-only log, so an edit is a reversal.
>
> For settle-up I compute each person's net, then repeatedly have the largest debtor pay the largest creditor with a heap. That is at most *n − 1* transfers; truly minimal is NP-hard, which I would mention but not chase. In a real service the lock becomes a database transaction with atomic increments and a unique key per pair."

## Mini interview Q&A

<details>
<summary><strong>1. Why store money as integer cents? [BASIC]</strong></summary>

Binary floating point cannot represent most decimal fractions exactly (`0.1`), so errors accumulate. Integers are exact; you format as dollars at the edge.

</details>

<details>
<summary><strong>2. Where does Strategy appear, and what does it buy? [BASIC]</strong></summary>

`SplitStrategy` (equal, exact, percent). Adding "by shares" is a new class; `ExpenseService` and `Ledger` do not change. That is Open/Closed in one place.

</details>

<details>
<summary><strong>3. $100.00 is split three ways. What do you return? [BASIC]</strong></summary>

`3334, 3333, 3333` cents. `divmod(10000, 3) = (3333, 1)`, so the first participant gets the extra cent. The sum is exactly `10000`, and I assert it in tests.

</details>

<details>
<summary><strong>4. Add a "by shares" split (2 : 1 : 1). [SCENARIO]</strong></summary>

A new strategy: floor `total × w / Σw`, then give spare cents to the largest fractional remainders, ties by input order. Nothing else changes.

</details>

<details>
<summary><strong>5. A user taps Submit three times on a bad network. [SCENARIO]</strong></summary>

One idempotency key. The service checks and applies under one lock (or a unique constraint). Repeats return the first result and write nothing.

</details>

<details>
<summary><strong>6. Delete an expense. [SCENARIO]</strong></summary>

Append a reversal; never edit balances. The log stays auditable and the net is derived.

</details>

<details>
<summary><strong>7. Is greedy settle-up optimal? [TRICKY]</strong></summary>

No: it gives at most *n − 1* transfers, but the absolute minimum is NP-hard (a subset-sum partition problem). Say so and move on.

</details>

<details>
<summary><strong>8. How does this scale to a database? [TRICKY]</strong></summary>

One row per canonical pair with `user_a < user_b`, updated with `balance = balance + :delta` in one transaction per expense, and a unique `request_id`. The in-memory lock becomes the transaction.

</details>

## Quiz

1. Why integer cents?
   - A) Integers print faster
   - B) Floats cannot represent most decimals exactly
   - C) Cents are required by law
   - D) Floats cannot be negative
2. $100.00 split three ways equally gives which cents?
   - A) 3333, 3333, 3333
   - B) 3334, 3334, 3332
   - C) 3334, 3333, 3333
   - D) 3300, 3300, 3400
3. What must every `SplitStrategy` guarantee?
   - A) Shares sum exactly to the total
   - B) Shares are equal
   - C) Shares are floats
   - D) Shares are sorted
4. How is a debt between two users stored?
   - A) On both users
   - B) As one signed number under the sorted pair
   - C) As floats
   - D) In the client
5. Why must the idempotency check and the apply share a lock?
   - A) Locks are fast
   - B) Style
   - C) Otherwise two simultaneous retries both pass the check
   - D) Python requires it
6. How do you undo an expense?
   - A) Delete its row
   - B) Edit the balances
   - C) Ignore it
   - D) Append a reversal
7. Net balances across a group always sum to what?
   - A) Zero
   - B) The total spent
   - C) The largest debt
   - D) One
8. How many transfers does greedy settle-up need at most?
   - A) n squared
   - B) n
   - C) n − 1
   - D) 2n

<details>
<summary>Show Answer Key</summary>

1. **B**: floats drift.
2. **C**: the first participant takes the spare cent.
3. **A**: the exact-sum invariant.
4. **B**: one number, one place.
5. **C**: a check outside the lock races.
6. **D**: the log stays append-only.
7. **A**: what some owe, others are owed.
8. **C**: each transfer zeroes at least one person.

</details>

For more practice, take the full quiz set [Splitwise expense sharing](/practice/quiz/lld-splitwise-expense-sharing/) (16 questions).

## Glossary

- **Cents (minor units):** integer money; format as dollars at the edge.
- **Basis points:** hundredths of a percent; `10000 = 100%`.
- **Largest remainder:** give spare cents to the biggest fractional remainders.
- **Canonical pair key:** the sorted pair of names under which a debt is stored.
- **Idempotency key:** a client-chosen id that makes a retry harmless.
- **Reversal:** an entry that cancels an earlier one without editing it.
- **Net balance:** what others owe a person minus what they owe.

## One-page cheat sheet

> [!cheatsheet] Splitwise: Expense Sharing — Master Cheat Sheet
> ### 1. Exact Money & Split Strategies
> - **Integer Cents Only:** Never use floats for money; format decimals only at the UI/API edge.
> - **Split Strategy Contract:** `shares(total, participants, values) -> {user: cents}` must always sum to `total`:
>   - `equal`: `divmod`, giving `+1` cent to the first `extra` participants.
>   - `exact`: validate that provided shares sum to `total`.
>   - `percent`: use basis points with floor + largest remainder.
>
> ### 2. Canonical Ledger, Idempotency & Simplification
> - **Single-Fact Ledger:** Store one signed number per sorted pair (`> 0` means first owes second); `balance(a, b) = v if a is first else -v`; guard `apply(expense)` with one lock.
> - **Idempotency & Edits:** Check + apply `request_id` under the same lock (or unique DB key); edit expenses by appending a reversal rather than hand-editing balances.
> - **Debt Simplification:** `net[u] = owed to u - u owes` (sums to `0`); greedy max-debtor pays max-creditor via heaps produces `<= n - 1` transfers (practical heuristic; true minimum is NP-hard).
>
> ### 3. Interview Verification Checklist
> - [ ] Guarantee split shares sum to `total` with zero penny drift
> - [ ] Store one canonical signed balance per sorted user pair
> - [ ] Deduplicate retries via `request_id` inside the ledger's lock/transaction
> - [ ] Say aloud: *"One fact, one place, exact integers."*

## Check yourself

> [!check]
> - I can explain integer cents and where the spare cents go
> - I can write a strategy whose shares always sum
> - I can store one number per pair
> - I can make a request idempotent and atomic
> - I can undo with a reversal
> - I can settle with a greedy heap and say why it is not minimal

## Go deeper on the site

- [Behavioral Patterns I](../08-behavioral-patterns-i/README.md): Strategy
- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): locks and atomic updates
- [Library and Vending Machine](../13-library-and-vending-machine/README.md): invariants and one promote method

## Further reading

- [Martin Fowler: Money](https://martinfowler.com/eaaCatalog/money.html)
- [Stripe: Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Python docs: floating point arithmetic](https://docs.python.org/3/tutorial/floatingpoint.html)

## Summary

- **Exact integer money:** Represent all amounts in integer cents and distribute remainders deterministically (`divmod` / largest remainder) so split shares always sum to `total`.
- **Canonical pair ledger:** Store one signed balance per sorted user pair `(u_a, u_b)` so pairwise balances never drift out of sync.
- **Idempotent & auditable updates:** Deduplicate `request_id` inside the same lock/transaction as `apply(expense)`, and handle edits via reversal entries rather than mutating history.
- **Heap-based settlement:** Compute per-user net balances (summing to `0`) and match the largest debtor with the largest creditor in `<= n - 1` transfers.

## Next

**[16 · Movie Ticket Booking](../16-movie-ticket-booking/README.md)**: seat holds, atomic multi-seat booking and expiry.
