> **Track:** [13 · Library Management & Vending Machine](../README.md) · **Part 1 of 2**

# 13.1 · Library Management System

## 1. Interview pressure

Interviewer: *"Design a library system: members borrow physical copies, can reserve a title that is out, get notified when it is ready, and pay late fines. Then — design a vending machine: insert money, pick a slot, get the item and change."*

Two problems, one trap. If you reach for the State pattern on the library, you create 40 classes that mostly throw. If you reach for `if status == ...` on the vending machine, every method becomes a 6-way `switch` that one engineer will eventually break.

**Clarify first (ask these out loud):**

| Question | Why it changes the design |
| :--- | :--- |
| Is a *title* the same as a *copy*? | Reservations are per title; checkouts are per copy |
| Reservation expiry? Max loans? Fine cap? | Policies must be injectable, not hard-coded |
| Do notifications block checkout? | Observer + after-lock dispatch |
| Money in coins, bills, cards? Can it give change? | Scope of the vending machine |
| Is dispensing hardware slow or fallible? | Drives the Dispensing state and jam handling |

**Library System (enum + guards + queue + observer)**

```mermaid
flowchart LR
  L["Library service"] --> T["Title (shared metadata)"]
  L --> C["Copy (status, held_for)"]
  L --> Q["Reservation queue per ISBN (FIFO)"]
  L --> Ob["LibraryObserver (email / push)"]
  L --> F["FinePolicy (strategy)"]
```

**Vending Machine (State pattern)**

```mermaid
flowchart TD
  M["VendingMachine (context)"] --> S["VendingState"]
  S -.-> Idle["Idle"]
  S -.-> Has["HasMoney"]
  S -.-> Disp["Dispensing"]
  M --> H["Hardware port (drop sensor)"]
```

---

## 2. Comparison matrix (memorize this)

### Enum + guard clauses vs State pattern

| Dimension | Enum + guards (Library copy) | State pattern (Vending machine) |
| :--- | :--- | :--- |
| **State count** | 3–5 flags (`Available`, `Loaned`, `OnHold`, `Lost`) | 3–8 modes with real behavior |
| **Behavior per state** | Mostly *accept / reject* | Every operation does something *different* |
| **Adding a state** | Touch a few `if`s | New class + transitions |
| **Failure mode** | Guard forgotten in one method | State explosion of classes that only throw |
| **Rule of thumb** | A status *label* | A status that *changes what methods do* |

### What lives where (library)

| Concept | Class | Pattern / idea | Why |
| :--- | :--- | :--- | :--- |
| Book metadata (ISBN, name) | `Title` | Immutable, shared (Flyweight-ish) | 50 copies must not duplicate metadata |
| One physical book | `Copy` | Entity with `status`, `held_for` | Checkout and hold apply per copy |
| Waiting members | `deque` per ISBN | FIFO queue | Fairness; reservation is per **title** |
| Late fine | `FinePolicy` | Strategy | Student vs staff vs holiday rules |
| Notify member | `LibraryObserver` | Observer | Email, push, SMS without editing `Library` |
| Time | `clock()` / `TimeProvider` | Injected dependency | Expiry and fines are untestable otherwise |

### What lives where (vending)

| Concept | Class | Pattern / idea |
| :--- | :--- | :--- |
| Mode of the machine | `Idle / HasMoney / Dispensing` | State (stateless singletons) |
| Balance, slots, selected slot | `VendingMachine` | Context owns data; states own behavior |
| Physical drop | `Hardware.drop(slot)` | Port / Adapter — fakeable in tests |
| Mutual exclusion | One lock on the machine | Coin slot, keypad, cancel all serialize |

---

## 3. Walkthrough A — Library

**Requirements**

1. A `Title` has many `Copy` objects; members borrow **copies**, reserve **titles**.
2. Max 3 loans per member, 14-day loan. Late fine via a `FinePolicy`.
3. Reserving is only allowed when **no copy is available** (otherwise just borrow).
4. On return: next member in the FIFO queue gets an `ON_HOLD` copy for 72 hours and is notified. No queue → `AVAILABLE`.
5. A lapsed hold passes to the next member. Notifications must **not** run while holding the library lock.

**Invariant to state out loud:** *an `AVAILABLE` copy implies the title's queue is empty.* Every path that frees a copy (`return`, hold expiry, `add_copy`) goes through one `_promote` method, so the invariant has one home.

**Step 1: Return Copy & Pop Reservation Queue**

```mermaid
sequenceDiagram
  autonumber
  actor A as Alice (returning)
  participant Lib as Library
  participant Q as Queue(ISBN)

  A->>Lib: return_copy("CC-1")
  Lib->>Lib: fine = FinePolicy.fine_cents(due, now)
  Lib->>Q: popleft()
  Q-->>Lib: next member (None or Bob)
  Lib-->>A: fine in cents
```

**Step 2: Update Copy State & Notify Next Member**

```mermaid
sequenceDiagram
  autonumber
  participant Lib as Library
  participant Cp as Copy
  participant Obs as LibraryObserver

  alt queue empty
    Lib->>Cp: status = AVAILABLE
  else Bob is next
    Lib->>Cp: status = ON_HOLD, held_for = Bob, expires = now + 72h
    Note over Lib: lock released before notifying
    Lib->>Obs: on_hold_ready(Bob, title, expires)
    Note over Obs: notifies Bob — "Your book is ready"
  end
```

````carousel
```python
from __future__ import annotations

import math
import threading
from abc import ABC, abstractmethod
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import Enum, auto
from typing import Callable


class CopyStatus(Enum):
    AVAILABLE = auto()
    LOANED = auto()
    ON_HOLD = auto()  # waiting for one specific member to collect
    LOST = auto()


@dataclass(frozen=True)
class Title:  # immutable and shared by every copy
    isbn: str
    name: str


@dataclass
class Copy:  # one physical book
    barcode: str
    title: Title
    status: CopyStatus = CopyStatus.AVAILABLE
    held_for: str | None = None
    hold_expires: datetime | None = None


@dataclass(frozen=True)
class Loan:
    barcode: str
    member_id: str
    due: datetime


class LibraryError(Exception):
    pass


class LibraryObserver(ABC):
    @abstractmethod
    def on_hold_ready(self, member_id: str, title: Title, expires: datetime) -> None: ...


class FinePolicy(ABC):
    @abstractmethod
    def fine_cents(self, due: datetime, returned: datetime) -> int: ...


class PerDayFine(FinePolicy):
    def __init__(self, cents_per_day: int = 50, cap_cents: int = 2000) -> None:
        self._rate, self._cap = cents_per_day, cap_cents

    def fine_cents(self, due: datetime, returned: datetime) -> int:
        if returned <= due:
            return 0
        late_days = math.ceil((returned - due).total_seconds() / 86400)
        return min(late_days * self._rate, self._cap)


class Library:
    MAX_LOANS, LOAN_DAYS, HOLD_HOURS = 3, 14, 72

    def __init__(
        self,
        fines: FinePolicy,
        observers: list[LibraryObserver] | None = None,
        clock: Callable[[], datetime] = datetime.now,
    ) -> None:
        self._fines, self._observers, self._now = fines, list(observers or []), clock
        self._lock = threading.RLock()
        self._copies: dict[str, Copy] = {}
        self._loans: dict[str, Loan] = {}  # barcode -> loan
        self._member_loans: dict[str, set[str]] = defaultdict(set)
        self._queues: dict[str, deque[str]] = defaultdict(deque)  # isbn -> FIFO members

    # ── commands ────────────────────────────────────────────────────
    def add_copy(self, copy: Copy) -> None:
        events: list = []
        with self._lock:
            self._copies[copy.barcode] = copy
            self._promote(copy, events)  # a waiting member may already exist
        self._fire(events)

    def reserve(self, isbn: str, member_id: str) -> int:
        with self._lock:
            copies = [c for c in self._copies.values() if c.title.isbn == isbn]
            if not copies:
                raise LibraryError("unknown title")
            if any(c.status is CopyStatus.AVAILABLE for c in copies):
                raise LibraryError("a copy is available - borrow it instead")
            queue = self._queues[isbn]
            held = any(c.held_for == member_id for c in copies)
            if member_id in queue or held:
                raise LibraryError("already reserved")
            queue.append(member_id)
            return len(queue)  # 1-based queue position

    def checkout(self, barcode: str, member_id: str) -> Loan:
        events: list = []
        with self._lock:
            self._expire_holds(events)
            copy = self._copies.get(barcode)
            if copy is None:
                raise LibraryError("unknown copy")
            if copy.status in (CopyStatus.LOANED, CopyStatus.LOST):
                raise LibraryError(f"copy is {copy.status.name}")
            if copy.status is CopyStatus.ON_HOLD and copy.held_for != member_id:
                raise LibraryError("copy is held for another member")
            if len(self._member_loans[member_id]) >= self.MAX_LOANS:
                raise LibraryError("loan limit reached")
            loan = Loan(barcode, member_id, self._now() + timedelta(days=self.LOAN_DAYS))
            copy.status, copy.held_for, copy.hold_expires = CopyStatus.LOANED, None, None
            self._loans[barcode] = loan
            self._member_loans[member_id].add(barcode)
        self._fire(events)  # expiry may have promoted someone
        return loan

    def return_copy(self, barcode: str) -> int:
        events: list = []
        with self._lock:
            loan = self._loans.pop(barcode, None)
            if loan is None:
                raise LibraryError("copy is not on loan")
            self._member_loans[loan.member_id].discard(barcode)
            fine = self._fines.fine_cents(loan.due, self._now())
            self._promote(self._copies[barcode], events)
        self._fire(events)  # never notify while holding the lock
        return fine

    # ── internals (call with the lock held) ─────────────────────────
    def _promote(self, copy: Copy, events: list) -> None:
        queue = self._queues[copy.title.isbn]
        if queue:
            member = queue.popleft()
            expires = self._now() + timedelta(hours=self.HOLD_HOURS)
            copy.status, copy.held_for, copy.hold_expires = CopyStatus.ON_HOLD, member, expires
            events.append((member, copy.title, expires))
        else:
            copy.status, copy.held_for, copy.hold_expires = CopyStatus.AVAILABLE, None, None

    def _expire_holds(self, events: list) -> None:
        now = self._now()
        for copy in self._copies.values():
            if copy.status is CopyStatus.ON_HOLD and copy.hold_expires <= now:
                self._promote(copy, events)  # lapsed member simply drops out

    def _fire(self, events: list) -> None:
        for member, title, expires in events:
            for observer in list(self._observers):  # copy: subscribers may change
                observer.on_hold_ready(member, title, expires)


if __name__ == "__main__":
    now = [datetime(2026, 1, 1, 9, 0)]

    class Inbox(LibraryObserver):
        def __init__(self) -> None:
            self.sent: list[str] = []

        def on_hold_ready(self, member_id, title, expires) -> None:
            self.sent.append(member_id)

    inbox = Inbox()
    lib = Library(PerDayFine(), [inbox], clock=lambda: now[0])
    clean = Title("978-0132350884", "Clean Code")
    lib.add_copy(Copy("CC-1", clean))

    lib.checkout("CC-1", "alice")
    assert lib.reserve(clean.isbn, "bob") == 1
    now[0] += timedelta(days=17)  # due day 14 -> 3 days late
    assert lib.return_copy("CC-1") == 150  # 3 days x 50c
    assert inbox.sent == ["bob"]

    try:
        lib.checkout("CC-1", "carol")  # Bob's hold
        raise SystemExit("carol should be blocked")
    except LibraryError:
        pass

    now[0] += timedelta(hours=73)  # Bob never shows up
    lib.checkout("CC-1", "carol")  # lapsed hold -> AVAILABLE -> carol can borrow
    print("library ok")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

namespace Lld.Library;

public enum CopyStatus { Available, Loaned, OnHold, Lost }

public sealed record Title(string Isbn, string Name);

public sealed class Copy(string barcode, Title title)
{
    public string Barcode { get; } = barcode;
    public Title Title { get; } = title;
    public CopyStatus Status { get; set; } = CopyStatus.Available;
    public string? HeldFor { get; set; }
    public DateTimeOffset? HoldExpires { get; set; }
}

public sealed record Loan(string Barcode, string MemberId, DateTimeOffset Due);

public sealed class LibraryException(string message) : Exception(message);

public interface ILibraryObserver
{
    void OnHoldReady(string memberId, Title title, DateTimeOffset expires);
}

public interface IFinePolicy
{
    int FineCents(DateTimeOffset due, DateTimeOffset returned);
}

public sealed class PerDayFine(int centsPerDay = 50, int capCents = 2000) : IFinePolicy
{
    public int FineCents(DateTimeOffset due, DateTimeOffset returned)
    {
        if (returned <= due) return 0;
        var lateDays = (int)Math.Ceiling((returned - due).TotalDays);
        return Math.Min(lateDays * centsPerDay, capCents);
    }
}

public sealed class Library(IFinePolicy fines, IEnumerable<ILibraryObserver> observers, TimeProvider time)
{
    private const int MaxLoans = 3, LoanDays = 14, HoldHours = 72;

    private readonly object _gate = new();
    private readonly Dictionary<string, Copy> _copies = new();
    private readonly Dictionary<string, Loan> _loans = new();
    private readonly Dictionary<string, HashSet<string>> _memberLoans = new();
    private readonly Dictionary<string, Queue<string>> _queues = new();

    public void AddCopy(Copy copy)
    {
        var events = new List<(string Member, Title Title, DateTimeOffset Expires)>();
        lock (_gate)
        {
            _copies[copy.Barcode] = copy;
            Promote(copy, events); // a waiting member may already exist
        }
        Fire(events);
    }

    public int Reserve(string isbn, string memberId)
    {
        lock (_gate)
        {
            var copies = _copies.Values.Where(c => c.Title.Isbn == isbn).ToList();
            if (copies.Count == 0) throw new LibraryException("unknown title");
            if (copies.Any(c => c.Status == CopyStatus.Available))
                throw new LibraryException("a copy is available - borrow it instead");

            var queue = QueueFor(isbn);
            if (queue.Contains(memberId) || copies.Any(c => c.HeldFor == memberId))
                throw new LibraryException("already reserved");
            queue.Enqueue(memberId);
            return queue.Count; // 1-based queue position
        }
    }

    public Loan Checkout(string barcode, string memberId)
    {
        var events = new List<(string, Title, DateTimeOffset)>();
        Loan loan;
        lock (_gate)
        {
            ExpireHolds(events);
            if (!_copies.TryGetValue(barcode, out var copy)) throw new LibraryException("unknown copy");
            if (copy.Status is CopyStatus.Loaned or CopyStatus.Lost)
                throw new LibraryException($"copy is {copy.Status}");
            if (copy.Status == CopyStatus.OnHold && copy.HeldFor != memberId)
                throw new LibraryException("copy is held for another member");

            var mine = MemberLoans(memberId);
            if (mine.Count >= MaxLoans) throw new LibraryException("loan limit reached");

            loan = new Loan(barcode, memberId, time.GetUtcNow().AddDays(LoanDays));
            copy.Status = CopyStatus.Loaned;
            copy.HeldFor = null;
            copy.HoldExpires = null;
            _loans[barcode] = loan;
            mine.Add(barcode);
        }
        Fire(events);
        return loan;
    }

    public int ReturnCopy(string barcode)
    {
        var events = new List<(string, Title, DateTimeOffset)>();
        int fine;
        lock (_gate)
        {
            if (!_loans.Remove(barcode, out var loan)) throw new LibraryException("copy is not on loan");
            MemberLoans(loan.MemberId).Remove(barcode);
            fine = fines.FineCents(loan.Due, time.GetUtcNow());
            Promote(_copies[barcode], events);
        }
        Fire(events); // never notify while holding the lock
        return fine;
    }

    // ── internals (call with _gate held) ────────────────────────────
    private void Promote(Copy copy, List<(string, Title, DateTimeOffset)> events)
    {
        var queue = QueueFor(copy.Title.Isbn);
        if (queue.Count > 0)
        {
            var member = queue.Dequeue();
            var expires = time.GetUtcNow().AddHours(HoldHours);
            copy.Status = CopyStatus.OnHold;
            copy.HeldFor = member;
            copy.HoldExpires = expires;
            events.Add((member, copy.Title, expires));
        }
        else
        {
            copy.Status = CopyStatus.Available;
            copy.HeldFor = null;
            copy.HoldExpires = null;
        }
    }

    private void ExpireHolds(List<(string, Title, DateTimeOffset)> events)
    {
        var now = time.GetUtcNow();
        foreach (var copy in _copies.Values)
            if (copy.Status == CopyStatus.OnHold && copy.HoldExpires <= now)
                Promote(copy, events); // lapsed member simply drops out
    }

    private Queue<string> QueueFor(string isbn) =>
        _queues.TryGetValue(isbn, out var q) ? q : _queues[isbn] = new Queue<string>();

    private HashSet<string> MemberLoans(string member) =>
        _memberLoans.TryGetValue(member, out var s) ? s : _memberLoans[member] = new HashSet<string>();

    private void Fire(IEnumerable<(string Member, Title Title, DateTimeOffset Expires)> events)
    {
        foreach (var (member, title, expires) in events)
            foreach (var observer in observers)
                observer.OnHoldReady(member, title, expires);
    }
}

public static class Program
{
    private sealed class ManualTime(DateTimeOffset start) : TimeProvider
    {
        private DateTimeOffset _now = start;
        public void Advance(TimeSpan by) => _now += by;
        public override DateTimeOffset GetUtcNow() => _now;
    }

    private sealed class Inbox : ILibraryObserver
    {
        public List<string> Sent { get; } = new();
        public void OnHoldReady(string memberId, Title title, DateTimeOffset expires) => Sent.Add(memberId);
    }

    public static void Main()
    {
        var time = new ManualTime(new DateTimeOffset(2026, 1, 1, 9, 0, 0, TimeSpan.Zero));
        var inbox = new Inbox();
        var lib = new Library(new PerDayFine(), new[] { inbox }, time);
        var clean = new Title("978-0132350884", "Clean Code");
        lib.AddCopy(new Copy("CC-1", clean));

        lib.Checkout("CC-1", "alice");
        if (lib.Reserve(clean.Isbn, "bob") != 1) throw new Exception("queue position");
        time.Advance(TimeSpan.FromDays(17)); // due day 14 -> 3 days late
        if (lib.ReturnCopy("CC-1") != 150) throw new Exception("fine");
        if (!inbox.Sent.SequenceEqual(new[] { "bob" })) throw new Exception("notify");

        try { lib.Checkout("CC-1", "carol"); throw new Exception("carol should be blocked"); }
        catch (LibraryException) { }

        time.Advance(TimeSpan.FromHours(73)); // Bob never shows up
        lib.Checkout("CC-1", "carol");
        Console.WriteLine("library ok");
    }
}
```
````

**Extension points:** weekend/holiday fines → new `FinePolicy`; SMS → new `LibraryObserver`; premium members with 10 loans → inject a `LoanLimitPolicy`. `Library` is closed to all three.

---



---

**Next:** [13.2 · Vending Machine (State Pattern) & Interview Prep](../02-vending-machine-state-pattern/README.md)
