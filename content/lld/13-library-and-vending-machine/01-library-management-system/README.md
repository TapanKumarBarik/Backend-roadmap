> **Track:** [13 · Library Management & Vending Machine](../README.md) · **Part 1 of 2**

# 13.1 · Library Management System

<!-- hero: lld -->
**Low-Level Design · Lecture 13.1 · 60 minutes** · Prerequisites: [11 · Requirements to Class Diagrams](../../11-requirements-to-class-diagrams/README.md), [10 · Concurrency-Safe Design](../../10-concurrency-safe-design/README.md) and [09 · Behavioral Patterns II](../../09-behavioral-patterns-ii/README.md) (Observer).

> [!sixty]
> 1. **A title is not a copy.** `Title` is shared metadata (50 copies must not duplicate it); `Copy` is the entity with a status. Reservations are per **title**, checkouts per **copy**.
> 2. **Use an enum with guards, not the State pattern.** A copy's status mostly decides *whether* an action is allowed; the code for checkout is the same in every status. State classes that only throw are noise.
> 3. **One invariant: an `AVAILABLE` copy means the title's queue is empty.** Every way a copy becomes free (return, lapsed hold, new copy) goes through one `_promote`, so the invariant has one home.
> 4. **Policies are injected.** Fines are a Strategy, notifications an Observer fired *after* the lock is released, the clock is injected, money is integer cents.
> 5. **Holds expire.** A hold carries an expiry; expired holds pass to the next member lazily on every command plus a periodic sweeper.

## Roadmap

*"Design a library: members borrow physical copies, reserve a title that is out, get notified when it is ready, and pay late fines."* There are two traps. Reach for the State pattern and you create 40 classes that mostly throw; ignore the queue invariant and a copy sits `AVAILABLE` while someone waits behind it. This lecture models the library by hand with small runnable programs, then shows the full code in Python and C#.

After this lecture you will be able to:

- split `Title` from `Copy` and say who reserves what
- choose an enum with guards over State and justify it
- state the invariant and show the one method that preserves it
- write a fine policy as a Strategy with a grace period, a cap and closed days
- notify members after the lock, not inside it
- handle a hold that nobody collects

> [!key] **Keep one invariant (`AVAILABLE` implies an empty queue), give it one method (`_promote`), and inject everything that varies (fines, notifications, time).**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Library → Title → Copy` and mark the queue. PDF: [Library & Vending Machine case study](/notes/lld-study-pack/lld-case-13-library-and-vending-machine.pdf). More hands-on: [Library Lending, Step 1](/practice/code/lld-library-1/).

## A puzzle: the copy that waited for nobody

Ann returns the only copy of a book. Bob is first in the reservation queue. A careless implementation marks the copy `AVAILABLE` on return and *then* tries to notify Bob. In between, Cy walks up and borrows it. What happens to Bob?

```python
status = "LOANED"
queue = ["bob"]

# return_copy, version 1: free the copy first
status = "AVAILABLE"
cy_borrowed = status == "AVAILABLE"        # Cy arrives before Bob is told
if cy_borrowed:
    status = "LOANED"
print(status, queue)
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
LOANED ['bob']
```

**Cy has the book and Bob is still waiting**, even though he reserved first. The copy was `AVAILABLE` while the queue was not empty, which is exactly what the invariant forbids. The fix is to decide the copy's next status **in the same step** that frees it: if somebody is waiting, it goes `ON_HOLD` for them and is never visible as `AVAILABLE`.

</details>

## When this shows up in an interview

| Question to ask | Why it changes the design |
| :--- | :--- |
| Is a *title* the same as a *copy*? | Reservations are per title; checkouts per copy |
| Reservation expiry? Max loans? Fine cap? | Policies must be injectable |
| Do notifications block checkout? | Observer, fired after the lock |
| Does the clock matter? | Expiry and fines are untestable without an injected clock |

```mermaid
flowchart TD
  L["Library service"] --> T["Title: shared metadata"]
  L --> C["Copy: status, held for"]
  L --> Q["Queue per title: FIFO"]
  L --> F["FinePolicy: strategy"]
  L --> O["Observer: notify"]
```

### Enum with guards, or State pattern?

| Dimension | Enum + guards (library copy) | State pattern (vending machine) |
| :--- | :--- | :--- |
| **State count** | 3 to 5 labels (`Available`, `Loaned`, `OnHold`, `Lost`) | 3 to 8 modes with real behaviour |
| **Behaviour per state** | Mostly *accept or reject* | Every operation does something *different* |
| **Adding a state** | Touch a few `if`s | A new class and transitions |
| **Failure mode** | A guard forgotten in one method | A state explosion of classes that only throw |
| **Rule of thumb** | A status *label* | A status that *changes what methods do* |

**Decision test:** *do the same methods behave differently per status?* No: enum and guards. Yes: State objects ([13.2](../02-vending-machine-state-pattern/README.md)).

## Step 1: requirements and entities

### By hand

1. A `Title` has many `Copy` objects; members borrow **copies** and reserve **titles**.
2. At most 3 loans per member; a late fine through a `FinePolicy`.
3. Reserving is only allowed when **no copy is available** (otherwise just borrow).
4. On return, the next member in the FIFO queue gets an `ON_HOLD` copy for 72 hours and is notified. No queue: `AVAILABLE`.
5. A lapsed hold passes to the next member. Notifications must **not** run while holding the library lock.

| Concept | Class | Idea | Why |
| :--- | :--- | :--- | :--- |
| ISBN, name | `Title` | Immutable, shared | 50 copies must not duplicate metadata |
| One physical book | `Copy` | Entity: `status`, `held_for`, `hold_expires` | Checkout and hold apply per copy |
| Waiting members | a list per ISBN | FIFO queue | Fairness; reservation is per **title** |
| Late fine | `FinePolicy` | Strategy | Student, staff, holiday rules |
| Notify a member | `LibraryObserver` | Observer | Email, push, SMS without editing `Library` |
| Time | `clock()` | Injected | Expiry and fines are untestable otherwise |

## Step 2: the invariant and `_promote`

### By hand

Draw the copy's life as four labels: `AVAILABLE`, `LOANED`, `ON_HOLD`. Every arrow **into** `AVAILABLE` or `ON_HOLD` is a "copy just became free" moment: a return, a lapsed hold, a new copy. If each of those has its own code, one of them will forget the queue. So give them one method.

### Step 1: one method that frees a copy

```python
from collections import deque


def promote(copy, queue, now, hold_hours=72):
    """A copy just became free: give it to the first waiter, else mark it available."""
    if queue:
        member = queue.popleft()
        copy.update(status="ON_HOLD", member=member, expires=now + hold_hours)
        return [(member, copy["isbn"], copy["expires"])]      # an event to send AFTER the lock
    copy.update(status="AVAILABLE", member=None, expires=None)
    return []


queue = deque(["bob", "cy"])
copy = {"isbn": "i1", "status": "LOANED", "member": "ann", "expires": None}
print(promote(copy, queue, now=10), copy["status"], list(queue))
copy.update(status="LOANED", member="bob")
print(promote(copy, queue, now=20), copy["status"], list(queue))
copy.update(status="LOANED", member="cy")
print(promote(copy, queue, now=30), copy["status"], list(queue))
```

```text
[('bob', 'i1', 82)] ON_HOLD ['cy']
[('cy', 'i1', 92)] ON_HOLD []
[] AVAILABLE []
```

The first return gives the copy to Bob (held until hour 82) and tells the caller to notify him. The second goes to Cy. With the queue empty the third return makes it `AVAILABLE`. At no moment is the copy `AVAILABLE` while somebody waits. You build the whole `Library` around this method in the editor below.

### Step 2: reserve only when nothing is free

A reservation is a promise to give you the *next* copy. If a copy is already `AVAILABLE`, there is nothing to wait for (just borrow), and queuing behind it would break the invariant. `reserve` therefore refuses in that case, and also refuses a member who is already waiting or already holds a copy of that title.

## Step 3: events after the lock

The library collects the notification events **while it changes state** and returns them to the caller, who sends them after the lock is released. An email gateway that takes seconds, or throws, must never run inside the critical section: it would stall every checkout and could deadlock if an observer calls back into the library. In the sketch above `promote` returns `[(member, isbn, expires)]` for exactly this reason.

## Step 4: fines are a pure strategy

### By hand

Count the late days (skipping days the library is closed), forgive a grace period, multiply by the rate, apply the cap. Money in integer cents.

### Step 1: grace, cap and closed days

```python
def late_fee(due, returned, per_day, grace=0, cap=None, closed=()):
    late_days = sum(1 for d in range(due + 1, returned + 1) if d not in set(closed))
    fee = max(0, late_days - grace) * per_day
    return fee if cap is None else min(fee, cap)


print(late_fee(10, 14, 25))
print(late_fee(10, 14, 25, grace=2))
print(late_fee(10, 14, 25, cap=60))
print(late_fee(10, 14, 25, closed={12, 13}))
print(late_fee(10, 8, 25))
```

```text
100
50
60
50
0
```

Four late days cost 100; with 2 grace days 50; capped at 60; with two holidays 50; returned early costs nothing. The library calls whichever policy it was given, so a student rule or a weekend rule is a different function with the same shape: Open/Closed in one line. You write this in the editor below.

## Step 5: the full code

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

**Extension points:** weekend or holiday fines are a new `FinePolicy`; SMS is a new `LibraryObserver`; premium members with 10 loans get an injected `LoanLimitPolicy`. `Library` is closed to all three.

## Concurrency and edge cases

| # | Scenario | Risk | Mitigation |
| :--- | :--- | :--- | :--- |
| 1 | Two members check out the same copy | Both see `AVAILABLE` | One lock around read-check-write; the status flip is inside it |
| 2 | Return and reserve interleave | A member queued behind an already-free copy | Invariant: `AVAILABLE` implies an empty queue; `reserve` rejects when a copy is free |
| 3 | An observer is slow or throws | The lock is held; checkout stalls | Collect events under the lock, fire **after** release |
| 4 | A hold lapses while nobody calls the library | A copy stuck `ON_HOLD` | Lazy expiry on every command **plus** a periodic sweeper |
| 5 | The same member reserves twice | Double queue entry | Reject if in the queue **or** already holding a copy |
| 6 | Fines use the wall clock | Untestable, DST bugs | Inject `clock`; store UTC |
| 7 | Money as floats | Rounding errors | Integer cents |

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| One copy per title, no reservations | A set of borrowed ISBNs |
| No notifications asked for | Skip the observer; mention it as an extension |
| A fixed fine of 50 cents a day | A constant, until a second rule appears |
| Status with real per-state behaviour | The State pattern ([13.2](../02-vending-machine-state-pattern/README.md)) |

## Which tool?

| You see | Do this |
| :--- | :--- |
| 50 copies of one book | `Title` (shared) and `Copy` (state) |
| "Reserve a book that is out" | A FIFO queue per title |
| A copy comes back | `_promote`: hold for the first waiter, else available |
| "Different fines for staff" | A `FinePolicy` strategy |
| "Notify the member" | An observer, fired after the lock |
| "The member never comes" | A hold expiry and a sweeper |

## A recipe

```mermaid
flowchart TD
  A["Clarify copy versus title, limits"] --> B["Title shared, Copy has status"]
  B --> C["Queue per title, FIFO"]
  C --> D["One _promote for every free-up"]
  D --> E["Strategies: fine, limits"]
  E --> F["Events after the lock"]
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| State pattern for `AVAILABLE` and `LOANED` | Classes that only throw | Enum and guards |
| A `Book` with status and ISBN per copy | Metadata duplicated, reservations unclear | Split `Title` and `Copy` |
| `Library` calls `EmailService` directly | Cannot add channels; blocks | Observer interface |
| Notifying inside the lock | Slow checkout, possible deadlock | Collect events, release, fire |
| A hard-coded 0.50 per day | Rigid, floats | `FinePolicy` and integer cents |
| `datetime.now()` everywhere | Untestable | Inject the clock |
| Freeing a copy in several places | One path forgets the queue | One `_promote` |

## Real-world examples

- **Library systems:** copies, holds with a pickup window, fines with grace periods.
- **Ticket resale and waitlists:** a freed seat goes to the first person waiting, with a time limit to confirm.
- **Hotel overbooking:** a released room is offered to the waitlist before it becomes generally available.
- **Restaurant tables:** a freed table seats the first party in the queue.

## Practice

Try each item before opening the answer.

### 1. By hand

Three members wait for a title in the order Bob, Cy, Dee. Ann returns the copy; Bob does not collect it within 72 hours. What happens, in order?

<details>
<summary>Answer</summary>

On return the copy goes `ON_HOLD` for **Bob** with an expiry 72 hours later, and Bob is notified. When the hold lapses, `_promote` runs again: the copy goes `ON_HOLD` for **Cy** (new 72-hour window) and Cy is notified. Dee stays in the queue.

</details>

### 2. Predict the output

```python
def late_fee(due, returned, per_day, grace=0, cap=None, closed=()):
    late_days = sum(1 for d in range(due + 1, returned + 1) if d not in set(closed))
    fee = max(0, late_days - grace) * per_day
    return fee if cap is None else min(fee, cap)


print(late_fee(10, 20, 10, grace=3, closed={12, 13}), late_fee(10, 20, 10, grace=3, closed={12, 13}, cap=40))
```

<details>
<summary>Answer</summary>

```text
50 40
```

Days 11 to 20 are 10 days, minus 2 closed days is 8, minus 3 grace days is 5 chargeable: 50 cents; the cap of 40 reduces it to 40.

</details>

### 3. Find the bug

```python
queue = ["bob"]
status = "LOANED"


def return_copy():
    global status
    status = "AVAILABLE"
    if queue:
        status = "ON_HOLD"


return_copy()
print(status, queue)
```

What does it print, and what is wrong?

<details>
<summary>Answer</summary>

```text
ON_HOLD ['bob']
```

The copy is `ON_HOLD` but Bob is **still in the queue** (nobody popped him), so he will be offered the copy again, and in the meantime it was `AVAILABLE` for an instant. `_promote` must pop the member and set the status in one step.

</details>

### 4. Enum or State?

A copy has `AVAILABLE`, `LOANED`, `ON_HOLD`. A vending machine has `Idle`, `HasMoney`, `Dispensing`. Which uses State objects, and why?

<details>
<summary>Answer</summary>

The vending machine. In the library, `checkout` is the same code and the status only decides whether it is allowed (a guard). In the machine, `insert`, `select` and `cancel` do **different things** in each state. Rule: if the same methods behave differently per status, use State; if the status is a label, use an enum.

</details>

### 5. Where do notifications run?

`return_copy` promotes the copy and Bob must be emailed. Where do you send the email, and why?

<details>
<summary>Answer</summary>

After the library lock is released. Collect `(member, isbn, expires)` under the lock, return it, and send outside. A slow or failing gateway inside the lock would block every checkout, and an observer that calls back into the library could deadlock.

</details>

### 6. A hold nobody collects

No one calls the library for two days and a hold lapsed yesterday. Is the copy usable?

<details>
<summary>Answer</summary>

Only if expiry is enforced both ways: `checkout` refuses a lapsed hold (`now < expires`), every command runs a lazy expiry pass, and a scheduled sweeper promotes lapsed holds even when nobody calls. Without the sweeper the copy sits `ON_HOLD` for a member who is not coming.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Library Copies: Holds and the Reservation Queue](/practice/code/copy-hold-lifecycle/):** per-copy status, FIFO queue, one `promote`, expiring holds and events.
- **[Late Fee: Grace, Cap and Closed Days](/practice/code/late-fee-calendar/):** a pure fine strategy in integer cents.

More: [Library Lending, Step 2](/practice/code/lld-library-2/) and [Step 3](/practice/code/lld-library-3/).

## What you'd say in two minutes

> "I'd split the problem. A **Title** is shared metadata and a **Copy** carries status, so reservations are per title and checkouts per copy. Status has a few labels with simple accept-or-reject rules, so I'd keep an **enum with guards**: a State class per label would just be classes that throw. The invariant is *available means nobody is waiting*, and every way a copy becomes free, whether a return, a lapsed hold or a new copy, goes through one `_promote` that either holds it for the first waiter or marks it available. `reserve` refuses when a copy is free. Fines are a **Strategy** with grace, cap and closed days, in integer cents; notifications are an **Observer** fired *after* the lock; the clock is injected so expiry and fines are testable. Holds expire lazily on every command, plus a sweeper."

## Mini interview Q&A

<details>
<summary><strong>1. Why separate `Title` from `Copy`? [BASIC]</strong></summary>

Reservations apply to any copy of a title; checkouts and holds apply to one physical copy. Splitting avoids duplicated metadata and models who is waiting for *what*.

</details>

<details>
<summary><strong>2. Why an enum for the library but State objects for the vending machine? [BASIC]</strong></summary>

A copy's status gates whether an action is allowed; the code is the same. The machine's inputs mean different things per mode. State when behaviour diverges, an enum when it is a label.

</details>

<details>
<summary><strong>3. What is the invariant, and how do you keep it? [BASIC]</strong></summary>

An `AVAILABLE` copy implies an empty queue for that title. Every path that frees a copy goes through one `_promote`, and `reserve` rejects while a copy is available.

</details>

<details>
<summary><strong>4. Where do you notify the member? [TRICKY]</strong></summary>

Collect events under the lock and fire after releasing it. A slow gateway would block every checkout and could deadlock.

</details>

<details>
<summary><strong>5. A member never collects their hold. [SCENARIO]</strong></summary>

`hold_expires` is stored with the copy. Every command lazily expires holds, and a scheduled sweeper does it proactively. The lapsed member is dropped and `_promote` offers the copy to the next waiter or marks it available.

</details>

<details>
<summary><strong>6. Add premium members with 10 loans. [SCENARIO]</strong></summary>

Inject a `LoanLimitPolicy` (by member type). `Library` asks the policy; it does not change.

</details>

<details>
<summary><strong>7. Why integer cents for fines? [BASIC]</strong></summary>

Floats cannot represent most decimal fractions exactly; integers are exact and easy to compare and cap.

</details>

<details>
<summary><strong>8. Two members check out the last copy at once. [TRICKY]</strong></summary>

Read-check-write is one critical section under one lock; the status flip is inside it. The second finds it `LOANED` and is refused.

</details>

## Quiz

1. Why split `Title` from `Copy`?
   - A) Titles are faster
   - B) Python needs two classes
   - C) Reservations are per title, checkouts per copy, and metadata should not be duplicated
   - D) Copies have no status
2. Why an enum with guards for a copy's status?
   - A) The code for checkout is the same; status only decides whether it is allowed
   - B) Enums are faster
   - C) State is deprecated
   - D) Copies have one status
3. What is the library's key invariant?
   - A) Every copy is on a shelf
   - B) The queue is sorted by name
   - C) Fines are positive
   - D) An `AVAILABLE` copy means the queue is empty
4. Why one `_promote` method?
   - A) Every way of freeing a copy keeps the invariant in one place
   - B) It is shorter
   - C) It avoids the clock
   - D) It sends emails
5. When should `reserve` be refused?
   - A) Never
   - B) When a copy is `AVAILABLE`, the member already waits, or already holds that title
   - C) On weekends
   - D) When the queue is empty
6. Where are notifications sent?
   - A) Inside the lock
   - B) Before the status change
   - C) Never
   - D) After the lock is released
7. What does a fine strategy buy?
   - A) Lower fines
   - B) Rules can change without editing `Library`
   - C) No clock
   - D) Faster returns
8. Why does a hold have an expiry?
   - A) To print a receipt
   - B) To save memory
   - C) So an uncollected copy returns to the next waiter or the shelf
   - D) Holds are optional

<details>
<summary>Show Answer Key</summary>

1. **C**: per-title reservations, per-copy checkouts.
2. **A**: guards, not behaviour change.
3. **D**: available implies nobody waits.
4. **A**: one home for the invariant.
5. **B**: a free copy means just borrow; no double entries.
6. **D**: never do slow work inside a lock.
7. **B**: Open/Closed.
8. **C**: uncollected holds must not stall the queue.

</details>

For more practice, take the full quiz set [Library management](/practice/quiz/lld-library-management/) (16 questions).

## Glossary

- **Title / Copy:** the shared description versus one physical item.
- **Hold:** a copy kept for one member for a limited time.
- **Reservation queue:** a FIFO list of members waiting for a title.
- **Invariant:** a statement that must always be true.
- **Promote:** the single step that gives a freed copy to the first waiter or marks it available.
- **Grace period:** late days that cost nothing.
- **Observer:** a listener notified of events without the library knowing who it is.
- **Sweeper:** a periodic job that lapses expired holds.

## One-page cheat sheet

> [!cheatsheet] Library Management System — Master Cheat Sheet
> ### 1. Domain Model & Core Invariant
> - **Title vs. Copy:** `Title` is shared and immutable; `Copy` tracks `status`, `held_for`, and `hold_expires`.
> - **FIFO Waitlist Invariant:** `AVAILABLE` always implies an empty reservation queue; reserve only when no copy is available and reject duplicate entries.
> - **Single Promotion Path:** Route every copy free-up (return, cancel, or hold expiry) through `_promote(copy, events)`.
>
> ### 2. Enum vs. State, Locking & Policies
> - **Enum vs. State:** Same methods across statuses → `Enum` + guards; differing method behavior per status → `State` objects.
> - **Lock & I/O:** Hold one lock for state transitions, collect domain events, and dispatch notifications *after* releasing the lock.
> - **Injected Policies:** Inject `FinePolicy` (integer cents), `LoanLimitPolicy`, and `clock`; expire holds lazily on every command plus a background sweeper.
>
> ### 3. Interview Verification Checklist
> - [ ] Route all copy releases through `_promote` so queued patrons are never skipped
> - [ ] Expire stale holds lazily before checking availability
> - [ ] Inject `clock` and `FinePolicy` for deterministic testing
> - [ ] Say aloud: *"Which method frees a copy, and does it look at the queue?"*

## Check yourself

> [!check]
> - I can split `Title` from `Copy` and say who reserves what
> - I can justify an enum over State for a copy
> - I can state the invariant and point at `_promote`
> - I can write a fine strategy with grace, cap and closed days
> - I can notify after the lock and explain why
> - I can handle a hold nobody collects

## Go deeper on the site

- [Requirements to Class Diagrams](../../11-requirements-to-class-diagrams/README.md): the seven steps behind the entity table
- [Behavioral Patterns II](../../09-behavioral-patterns-ii/README.md): Observer and the others
- [13.2 · Vending Machine](../02-vending-machine-state-pattern/README.md): the next lesson, where State is the right tool
- [Movie Ticket Booking](../../16-movie-ticket-booking/README.md): holds with an expiry on seats

## Further reading

- [Refactoring Guru: Observer](https://refactoring.guru/design-patterns/observer)
- [Refactoring Guru: Strategy](https://refactoring.guru/design-patterns/strategy)
- [Martin Fowler: Money pattern](https://martinfowler.com/eaaCatalog/money.html)

## Summary

- **Title vs. Copy split:** Separate immutable catalog metadata (`Title`) from physical circulation state (`Copy`) with FIFO reservation queues per title.
- **One promotion invariant:** Guarantee `AVAILABLE` implies an empty queue by routing every return, hold cancellation, and expiry through `_promote()`.
- **Lazy + active expiry:** Expire overdue holds lazily at the start of commands and periodically via a sweeper, keeping state consistent without relying on timers alone.
- **Injected collaborators:** Keep `FinePolicy` (integer cents), `LoanLimitPolicy`, `clock`, and notification dispatchers decoupled, firing notifications after releasing the lock.

## Next

**[13.2 · Vending Machine (State Pattern) & Interview Prep](../02-vending-machine-state-pattern/README.md)**: a machine whose methods change meaning per state.
