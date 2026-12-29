# 16 · Movie Ticket Booking: Seat Holds and Optimistic Locking

<!-- hero: lld -->
**Low-Level Design · Lecture 16 · 70 minutes** · Prerequisites: [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md), [11 · Requirements to Class Diagrams](../11-requirements-to-class-diagrams/README.md), [12 · Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md) and [13 · Library & Vending Machine](../13-library-and-vending-machine/README.md).

> [!sixty]
> 1. **Availability belongs to the `(Show, Seat)` pair**, not to the physical seat. The same seat is free at 4 PM and sold at 7 PM.
> 2. **Holds, then bookings.** Picking seats creates a temporary hold with a TTL; paying turns the hold into a booking: `AVAILABLE → HELD → BOOKED`.
> 3. **Check and write are one atomic step.** A compare-and-set on a version number (optimistic locking) decides every transition; the loser gets a clean failure.
> 4. **All or nothing, in sorted order.** Claim seats in sorted order, and if any one is lost release the ones this request took.
> 5. **Expiry is read, not swept.** An expired hold counts as free the moment you read it, so correctness never depends on a background job; payment is `extend → charge(key = hold id) → commit`, with a refund if the seat was lost.

## Roadmap

*"Design BookMyShow. Two users must never get the same seat. People abandon carts, so their seats must come back. Booking three seats must not leave someone with two."* This is the classic concurrency interview. The answer is a small state machine plus one idea: never *check then write*. This lecture builds the idea with runnable code, then the full service.

After this lecture you will be able to:

- model `ShowSeat` and its three states
- explain optimistic locking with a version column
- claim many seats atomically, in sorted order, with compensation
- decide when to retry a failed compare-and-set and when to give up
- make expiry lazy so no sweeper is needed for correctness
- confirm a payment safely: extend, charge once, commit or refund

> [!key] **Check and write are ONE atomic step, for ALL the seats, or none.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** Draw `Show → ShowSeat (status, version, hold_id, expires_at) → Booking` in [LLD Studio](/tools/lld-studio/). PDF: [Movie Ticket Booking](/notes/lld-study-pack/lld-case-16-movie-ticket-booking.pdf) or the [Complete Guide](/notes/lld-study-pack/lld-machine-coding-complete-guide.pdf).

## A puzzle: two clicks, one seat

Two users click seat `B2` at the same moment. Each does *check, then write*: read the status, and if it is free, write `booked`. Interleave the steps below as they would on two threads. Who owns `B2` at the end, and how many confirmations were sent?

```python
seat = {"status": "free", "owner": None}
log = []

alice_sees = seat["status"] == "free"        # Alice checks
bob_sees = seat["status"] == "free"          # Bob checks before Alice writes
if alice_sees:
    seat.update(status="booked", owner="alice")
    log.append("confirm alice")
if bob_sees:
    seat.update(status="booked", owner="bob")
    log.append("confirm bob")
print(seat["owner"], log)
```

<details>
<summary>Answer</summary>

```text
bob ['confirm alice', 'confirm bob']
```

Both passed the check before either wrote, so **both** were confirmed and the last writer silently took the seat. The check and the write were two steps with a gap between them. Everything in this lecture is a way of closing that gap.

</details>

## When this shows up in an interview

**Clarify first:**

| Question | Why it changes the design |
| :--- | :--- |
| Hold seats before payment? For how long? | Introduces a `HELD` state, a TTL, extension and expiry |
| Multi-seat booking, all or nothing? | An atomic multi-row claim, ordering, compensation |
| One server or many app nodes? | An in-process lock versus a **shared** store (DB or Redis) |
| Expected contention (flash sale or normal)? | Optimistic versus pessimistic versus a queue |
| Payment async or slow? | The hold must outlive the charge (grace extension) |
| Retries from the client or payment webhook? | An idempotency key: the hold id |

```mermaid
stateDiagram-v2
  [*] --> AVAILABLE
  AVAILABLE --> HELD: hold [CAS ok]
  HELD --> AVAILABLE: release or TTL
  HELD --> BOOKED: confirm [paid, owned]
  BOOKED --> AVAILABLE: cancel + refund
```

## Step 1: the model

### By hand

Nouns: `Seat` (row and number, immutable layout), `Show` (movie, screen, time), `ShowSeat` (the state of one seat **for one show**), `Hold`, `Booking`, `PaymentGateway`. The class that gets locked is `ShowSeat`:

| Class | Responsibility | Note |
| :--- | :--- | :--- |
| `Seat` | Physical layout | Never carries booking state |
| `Show` | Movie, screen, start time, pricing | Owns its seats |
| `ShowSeat` | `status`, `version`, `hold_id`, `expires_at`, `price` | **This** is what is compare-and-set |
| `Hold` | Hold id, user, seats, expiry, total | Also the payment idempotency key |
| `Booking` | Confirmed seats and amount | Created only after payment |
| `PaymentGateway` | `charge(key, ...)`, `refund(key)` | A port: fakeable and idempotent |

```mermaid
classDiagram
  class Show {
    +show_id
    +start_time
  }
  class ShowSeat {
    +status
    +version
    +hold_id
    +expires_at
  }
  Show "1" --> "*" ShowSeat
```

## Step 2: compare-and-set on a version

### By hand

Give every row a `version`. To change a seat you say *"set it to held, but only if the version is still the one I read."* If someone else wrote first, the version moved, your write is refused, and you know you lost. No lock is held while you think.

### Step 1: one atomic write

```python
class Row:
    def __init__(self):
        self.status, self.version, self.holder = "free", 0, None

    def cas(self, version, status, holder):
        if self.version != version:
            return False
        self.status, self.holder = status, holder
        self.version += 1
        return True


b2 = Row()
seen_by_alice = b2.version
seen_by_bob = b2.version
print(b2.cas(seen_by_alice, "held", "alice"))
print(b2.cas(seen_by_bob, "held", "bob"))
print(b2.holder, b2.version)
```

```text
True
False
alice 1
```

Both saw version `0`. Alice's write succeeded and moved the version to `1`; Bob's carried the stale `0`, so it was refused. **Exactly one winner**, and the loser got a clean `False`. In SQL this is `UPDATE ... WHERE version = :v` and a row count; in Redis it is `SET NX EX`.

## Step 3: should the loser retry?

### By hand

A failed compare-and-set has two causes. **Benign:** an unrelated field changed (a price tweak, a sweeper), so a re-read shows the seat is *still free*: retry is right. **Real:** someone took the seat, so a re-read shows it is *not free*: that is a final answer (`409`). Blind retry loops on a hot seat turn one lost race into a retry storm, so classify, then retry at most a few times or fail.

### Step 1: classify, then retry

```python
class Row:
    def __init__(self):
        self.status, self.version, self.holder = "free", 0, None

    def cas(self, version, status, holder):
        if self.version != version:
            return False
        self.status, self.holder = status, holder
        self.version += 1
        return True


def take(row, user, tries=3):
    for _ in range(tries):
        status, version = row.status, row.version
        if status != "free":
            return "taken"                      # a real loss: a final answer
        if row.cas(version, "held", user):
            return "won"
    return "gave up"


row = Row()
print(take(row, "alice"))
print(take(row, "bob"))
row2 = Row()
row2.version = 41                                # a benign bump long ago
print(take(row2, "cara"), row2.version)
```

```text
won
taken
won 42
```

Alice wins; Bob sees `held` and stops at once instead of looping; Cara's seat had an unrelated version bump, which a re-read tolerates. Only the benign case retries. The three-attempt bound is part of the contract.

## Step 4: all or nothing, in sorted order

### By hand

Booking `[A1, A2]` means two compare-and-sets. If the second loses, the first must be **given back**, so a family is never split. And claim in **sorted order**: otherwise Alice asking `[A1, A2]` and Bob asking `[A2, A1]` can each win one seat, then each lose the other, and **both fail** though the show was empty. With sorted order the lowest seat decides the winner.

### Step 1: claim, then compensate

```python
class Row:
    def __init__(self):
        self.status, self.version, self.holder = "free", 0, None

    def cas(self, version, status, holder):
        if self.version != version:
            return False
        self.status, self.holder = status, holder
        self.version += 1
        return True


def claim(rows, user, seats):
    taken = []
    for seat in sorted(seats):
        row = rows[seat]
        if row.status == "free" and row.cas(row.version, "held", user):
            taken.append(seat)
            continue
        for s in taken:                          # give back only what this request took
            rows[s].cas(rows[s].version, "free", None)
        return None
    return taken


rows = {s: Row() for s in ("A1", "A2", "A3")}
rows["A2"].cas(0, "held", "bob")
print(claim(rows, "ann", ["A3", "A2", "A1"]))
print({s: (r.status, r.holder) for s, r in rows.items()})
print(claim(rows, "ann", ["A3", "A1"]))
```

```text
None
{'A1': ('free', None), 'A2': ('held', 'bob'), 'A3': ('free', None)}
['A1', 'A3']
```

Ann asked for three seats, but Bob already held `A2`. She claimed `A1` first (sorted order), then `A2` lost, so `A1` was given back: nothing of Ann's remains and Bob's hold was untouched. Her second, smaller request succeeds. In SQL this is one statement and `rowcount == n`, or roll back. You write the version with bounded retries and a store in the editor below.

## Step 5: expiry is read, not swept

### By hand

A hold carries `expires_at`. Write the rule once: a seat is free when it is `AVAILABLE`, or `HELD` **and** `expires_at <= now`. Apply that rule on **read**. Then a sweeper that never runs, runs late or runs twice cannot change a single answer; it only tidies rows.

### Step 1: the rule

```python
def is_free(status, expires, now):
    return status == "available" or (status == "held" and expires <= now)


print(is_free("held", 100, 99), is_free("held", 100, 100), is_free("booked", None, 10**9))
```

```text
False True False
```

At `now = 99` the hold is live; at `100` it has run out (the boundary counts as expired); a booked seat is never free. Correctness comes from this one function, not from a job. The sweeper is the third problem in the editor below.

## Step 6: confirm without charging for a seat you lost

### By hand

Payment can take longer than the hold. So `confirm` does three things in order: **extend** the hold by a grace window, **charge** with the hold id as the idempotency key (a retry or double-click cannot charge twice), then **commit** each seat to `BOOKED` only if it is still ours. If a seat was lost in between, **refund** and release what is still ours.

### Step 1: the order matters

```python
events = []


def confirm(owned_after_charge):
    events.append("extend")
    events.append("charge")
    if owned_after_charge:
        events.append("commit")
    else:
        events.append("refund")
    return events[-1]


print(confirm(True), events)
events.clear()
print(confirm(False), events)
```

```text
commit ['extend', 'charge', 'commit']
refund ['extend', 'charge', 'refund']
```

On the happy path the money is taken and the seats committed; when the seat was lost during the charge the last event is a refund, so the customer is never left paying for seats they do not own. You write the full version with replay safety in the editor below.

## Step 7: the full code

````carousel
```python
from __future__ import annotations

import threading
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from enum import Enum
from typing import Callable


class SeatStatus(Enum):
    AVAILABLE = "available"
    HELD = "held"
    BOOKED = "booked"


class SeatUnavailable(Exception):
    def __init__(self, seat_id: str) -> None:
        super().__init__(f"seat {seat_id} unavailable")
        self.seat_id = seat_id


class HoldExpired(Exception):
    pass


class PaymentFailed(Exception):
    pass


@dataclass(frozen=True)
class ShowSeat:
    """One row per (show, seat). Immutable: every change is a new row with version+1."""

    seat_id: str
    price_cents: int
    status: SeatStatus = SeatStatus.AVAILABLE
    version: int = 0
    hold_id: str | None = None
    held_by: str | None = None
    hold_expires_at: datetime | None = None

    def is_free(self, now: datetime) -> bool:
        # Lazy expiry: an expired hold is free the instant its TTL passes.
        if self.status is SeatStatus.AVAILABLE:
            return True
        return self.status is SeatStatus.HELD and self.hold_expires_at <= now


@dataclass(frozen=True)
class Hold:
    hold_id: str
    user_id: str
    seat_ids: tuple[str, ...]
    expires_at: datetime
    total_cents: int


@dataclass(frozen=True)
class Booking:
    booking_id: str
    hold_id: str
    user_id: str
    seat_ids: tuple[str, ...]
    total_cents: int


class ShowSeatStore:
    """Stand-in for the table. compare_and_set == UPDATE ... WHERE seat_id=? AND version=?  (rowcount == 1)."""

    def __init__(self, seats: list[ShowSeat]) -> None:
        self._rows = {s.seat_id: s for s in seats}
        self._row_lock = threading.Lock()  # guards ONE row update, like the DB's row latch

    def get(self, seat_id: str) -> ShowSeat:
        return self._rows[seat_id]

    def compare_and_set(self, expected: ShowSeat, new: ShowSeat) -> bool:
        with self._row_lock:
            if self._rows[expected.seat_id].version != expected.version:
                return False  # someone else changed the row since we read it
            self._rows[expected.seat_id] = replace(new, version=expected.version + 1)
            return True

    def snapshot(self) -> list[ShowSeat]:
        return list(self._rows.values())


class PaymentGateway(ABC):
    @abstractmethod
    def charge(self, idempotency_key: str, user_id: str, cents: int) -> bool: ...

    @abstractmethod
    def refund(self, idempotency_key: str) -> None: ...


class BookingService:
    HOLD_TTL = timedelta(minutes=5)
    PAYMENT_GRACE = timedelta(minutes=2)
    MAX_SEATS = 10
    CAS_RETRIES = 3  # only for benign version bumps; a taken seat is a final answer

    def __init__(self, store: ShowSeatStore, payments: PaymentGateway,
                 clock: Callable[[], datetime] = datetime.now) -> None:
        self._store, self._payments, self._now = store, payments, clock
        self._reg_lock = threading.Lock()
        self._holds: dict[str, Hold] = {}
        self._bookings: dict[str, Booking] = {}  # by hold_id: confirm is idempotent
        self._confirm_locks: dict[str, threading.Lock] = {}

    # ── hold: all-or-nothing ───────────────────────────────────────
    def hold(self, user_id: str, seat_ids: list[str]) -> Hold:
        ids = sorted(set(seat_ids))  # deterministic order => no mutual-loss livelock
        if not ids or len(ids) > self.MAX_SEATS:
            raise ValueError(f"choose 1..{self.MAX_SEATS} seats")
        hold_id = uuid.uuid4().hex[:8]
        expires = self._now() + self.HOLD_TTL
        claimed: list[str] = []
        total = 0
        try:
            for sid in ids:
                total += self._claim(sid, hold_id, user_id, expires)
                claimed.append(sid)
        except SeatUnavailable:
            self._release(claimed, hold_id)  # compensate: nothing partial survives
            raise
        hold = Hold(hold_id, user_id, tuple(ids), expires, total)
        with self._reg_lock:
            self._holds[hold_id] = hold
        return hold

    def _claim(self, seat_id: str, hold_id: str, user_id: str, expires: datetime) -> int:
        for _ in range(self.CAS_RETRIES):
            row = self._store.get(seat_id)
            if not row.is_free(self._now()):
                raise SeatUnavailable(seat_id)  # taken: do NOT retry
            held = replace(row, status=SeatStatus.HELD, hold_id=hold_id,
                           held_by=user_id, hold_expires_at=expires)
            if self._store.compare_and_set(row, held):
                return row.price_cents
            # CAS lost: re-read. It is either still free (retry) or now taken (fail next loop).
        raise SeatUnavailable(seat_id)

    def _release(self, seat_ids, hold_id: str) -> None:
        for sid in seat_ids:
            for _ in range(self.CAS_RETRIES):
                row = self._store.get(sid)
                if row.hold_id != hold_id:
                    break  # not ours (anymore): never steal someone else's seat
                freed = replace(row, status=SeatStatus.AVAILABLE, hold_id=None,
                                held_by=None, hold_expires_at=None)
                if self._store.compare_and_set(row, freed):
                    break

    def release(self, hold_id: str, user_id: str) -> None:
        with self._reg_lock:
            hold = self._holds.get(hold_id)
            if hold is None or hold.user_id != user_id:
                return
            del self._holds[hold_id]
        self._release(hold.seat_ids, hold_id)

    # ── confirm: pay, then commit ──────────────────────────────────
    def confirm(self, hold_id: str, user_id: str) -> Booking:
        with self._reg_lock:
            lock = self._confirm_locks.setdefault(hold_id, threading.Lock())
        with lock:  # serialize duplicate confirm calls for ONE hold
            with self._reg_lock:
                done = self._bookings.get(hold_id)
                hold = self._holds.get(hold_id)
            if done is not None and done.user_id == user_id:
                return done  # idempotent replay
            if hold is None or hold.user_id != user_id:
                raise HoldExpired("unknown or already released hold")
            if self._now() >= hold.expires_at:
                self._drop(hold)
                raise HoldExpired("hold expired before payment")

            self._extend(hold)  # keep the seats alive while the (slow) charge runs
            if not self._payments.charge(hold_id, user_id, hold.total_cents):
                self._drop(hold)
                raise PaymentFailed("card declined")
            try:
                self._commit(hold)
            except HoldExpired:
                self._payments.refund(hold_id)  # seats were lost mid-payment
                raise
            booking = Booking(uuid.uuid4().hex[:8], hold_id, user_id, hold.seat_ids, hold.total_cents)
            with self._reg_lock:
                self._bookings[hold_id] = booking
                self._holds.pop(hold_id, None)
            return booking

    def _drop(self, hold: Hold) -> None:
        with self._reg_lock:
            self._holds.pop(hold.hold_id, None)
        self._release(hold.seat_ids, hold.hold_id)

    def _transition(self, hold: Hold, change: Callable[[ShowSeat], ShowSeat]) -> None:
        """CAS every seat of the hold (still HELD and owned by it) to change(row)."""
        for sid in hold.seat_ids:
            for _ in range(self.CAS_RETRIES):
                row = self._store.get(sid)
                if row.status is not SeatStatus.HELD or row.hold_id != hold.hold_id:
                    raise HoldExpired(f"lost seat {sid}")  # expired and re-held by someone else
                if self._store.compare_and_set(row, change(row)):
                    break
            else:
                raise HoldExpired(f"lost seat {sid}")

    def _extend(self, hold: Hold) -> None:
        until = max(hold.expires_at, self._now() + self.PAYMENT_GRACE)
        self._transition(hold, lambda r: replace(r, hold_expires_at=until))

    def _commit(self, hold: Hold) -> None:
        self._transition(hold, lambda r: replace(r, status=SeatStatus.BOOKED, hold_expires_at=None))

    # ── housekeeping ───────────────────────────────────────────────
    def sweep(self) -> int:
        """Eagerly free expired holds. Optional for correctness, good for the UI and metrics."""
        now, freed = self._now(), 0
        for row in self._store.snapshot():
            if row.status is SeatStatus.HELD and row.hold_expires_at <= now:
                if self._store.compare_and_set(row, replace(
                        row, status=SeatStatus.AVAILABLE, hold_id=None, held_by=None, hold_expires_at=None)):
                    freed += 1
        return freed


if __name__ == "__main__":
    class Clock:
        def __init__(self) -> None:
            self.t = datetime(2026, 1, 1, 18, 0)

        def __call__(self) -> datetime:
            return self.t

        def advance(self, **kw) -> None:
            self.t += timedelta(**kw)

    class FakePayments(PaymentGateway):
        def __init__(self) -> None:
            self.charges: dict[str, int] = {}
            self.refunds: list[str] = []
            self.during_charge: Callable[[], None] | None = None

        def charge(self, key, user_id, cents) -> bool:
            if self.during_charge:
                self.during_charge()
            self.charges.setdefault(key, cents)  # idempotent by key
            return True

        def refund(self, key) -> None:
            self.refunds.append(key)

    def fresh(n: int = 6):
        clock, pay = Clock(), FakePayments()
        seats = [ShowSeat(f"A{i}", 1200) for i in range(1, n + 1)]
        return BookingService(ShowSeatStore(seats), pay, clock), pay, clock

    # 1) happy path + idempotent confirm (charged once)
    svc, pay, clock = fresh()
    h = svc.hold("alice", ["A2", "A1"])
    assert h.seat_ids == ("A1", "A2") and h.total_cents == 2400
    b1 = svc.confirm(h.hold_id, "alice")
    assert svc.confirm(h.hold_id, "alice") == b1 and len(pay.charges) == 1

    # 2) 16 threads race for ONE seat: exactly one winner
    svc, pay, clock = fresh()
    wins, barrier = [], threading.Barrier(16)

    def racer(i: int) -> None:
        barrier.wait()
        try:
            wins.append(svc.hold(f"user{i}", ["A1"]))
        except SeatUnavailable:
            pass

    ts = [threading.Thread(target=racer, args=(i,)) for i in range(16)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert len(wins) == 1, len(wins)

    # 3) overlapping multi-seat holds: one winner, NO stray holds, 200 rounds
    for _ in range(200):
        svc, pay, clock = fresh()
        results, gate = [], threading.Barrier(2)

        def attempt(user: str, seats: list[str]) -> None:
            gate.wait()
            try:
                results.append(svc.hold(user, seats))
            except SeatUnavailable:
                results.append(None)

        a = threading.Thread(target=attempt, args=("u1", ["A1", "A2"]))
        b = threading.Thread(target=attempt, args=("u2", ["A3", "A2"]))
        a.start(); b.start(); a.join(); b.join()
        winners = [r for r in results if r is not None]
        held = [s.seat_id for s in svc._store.snapshot() if s.status is SeatStatus.HELD]
        assert len(winners) == 1, results
        assert sorted(held) == sorted(winners[0].seat_ids), held  # loser left nothing behind

    # 4) lazy expiry: no sweeper needed; stale confirm fails and is never charged
    svc, pay, clock = fresh()
    h = svc.hold("alice", ["A1"])
    clock.advance(minutes=6)
    h2 = svc.hold("bob", ["A1"])  # the expired hold is invisible
    try:
        svc.confirm(h.hold_id, "alice")
        raise SystemExit("expired hold must not confirm")
    except HoldExpired:
        assert not pay.charges
    svc.confirm(h2.hold_id, "bob")

    # 5) sweeper frees rows eagerly
    svc, pay, clock = fresh()
    svc.hold("alice", ["A1", "A2"])
    clock.advance(minutes=6)
    assert svc.sweep() == 2

    # 6) slow payment outlives the hold and the seat is re-held: refund, no booking
    svc, pay, clock = fresh()
    h = svc.hold("alice", ["A1"])
    clock.advance(minutes=4)

    def slow_payment_then_sniper() -> None:
        clock.advance(minutes=3)  # past the payment grace
        svc.hold("bob", ["A1"])   # bob legitimately takes the free seat

    pay.during_charge = slow_payment_then_sniper
    try:
        svc.confirm(h.hold_id, "alice")
        raise SystemExit("alice lost the seat")
    except HoldExpired:
        assert pay.refunds == [h.hold_id]

    # 7) declined card releases the seats
    svc, pay, clock = fresh()
    pay.charge = lambda *a: False
    h = svc.hold("alice", ["A1"])
    try:
        svc.confirm(h.hold_id, "alice")
    except PaymentFailed:
        svc.hold("bob", ["A1"])
    print("booking ok")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Lld.MovieBooking;

public enum SeatStatus { Available, Held, Booked }

public sealed class SeatUnavailableException(string seatId) : Exception($"seat {seatId} unavailable");
public sealed class HoldExpiredException(string message) : Exception(message);
public sealed class PaymentFailedException(string message) : Exception(message);

/// <summary>Immutable row. Record equality includes Version, so TryUpdate IS compare-and-set.</summary>
public sealed record ShowSeat(
    string SeatId,
    int PriceCents,
    SeatStatus Status = SeatStatus.Available,
    int Version = 0,
    string? HoldId = null,
    string? HeldBy = null,
    DateTimeOffset? HoldExpiresAt = null)
{
    public bool IsFree(DateTimeOffset now) =>
        Status == SeatStatus.Available || (Status == SeatStatus.Held && HoldExpiresAt <= now); // lazy expiry
}

public sealed record Hold(string HoldId, string UserId, string[] SeatIds, DateTimeOffset ExpiresAt, int TotalCents);
public sealed record Booking(string BookingId, string HoldId, string UserId, string[] SeatIds, int TotalCents);

public interface IPaymentGateway
{
    bool Charge(string idempotencyKey, string userId, int cents);
    void Refund(string idempotencyKey);
}

/// <summary>Stand-in for the table: CompareAndSet == UPDATE ... WHERE seat_id=? AND version=? (rowcount == 1).</summary>
public sealed class ShowSeatStore(IEnumerable<ShowSeat> seats)
{
    private readonly ConcurrentDictionary<string, ShowSeat> _rows =
        new(seats.ToDictionary(s => s.SeatId));

    public ShowSeat Get(string seatId) => _rows[seatId];

    public bool CompareAndSet(ShowSeat expected, ShowSeat update) =>
        _rows.TryUpdate(expected.SeatId, update with { Version = expected.Version + 1 }, expected);

    public IReadOnlyList<ShowSeat> Snapshot() => _rows.Values.ToList();
}

public sealed class BookingService(ShowSeatStore store, IPaymentGateway payments, TimeProvider time)
{
    private static readonly TimeSpan HoldTtl = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan PaymentGrace = TimeSpan.FromMinutes(2);
    private const int MaxSeats = 10, CasRetries = 3; // retry only benign version bumps

    private readonly ConcurrentDictionary<string, Hold> _holds = new();
    private readonly ConcurrentDictionary<string, Booking> _bookings = new(); // by hold id: confirm is idempotent
    private readonly ConcurrentDictionary<string, object> _confirmLocks = new();

    private DateTimeOffset Now => time.GetUtcNow();

    // ── hold: all-or-nothing ───────────────────────────────────────
    public Hold Hold(string userId, IEnumerable<string> seatIds)
    {
        var ids = seatIds.Distinct().OrderBy(s => s, StringComparer.Ordinal).ToArray(); // deterministic order
        if (ids.Length is 0 or > MaxSeats) throw new ArgumentException($"choose 1..{MaxSeats} seats");

        var holdId = Guid.NewGuid().ToString("N")[..8];
        var expires = Now + HoldTtl;
        var claimed = new List<string>();
        var total = 0;
        try
        {
            foreach (var id in ids)
            {
                total += Claim(id, holdId, userId, expires);
                claimed.Add(id);
            }
        }
        catch (SeatUnavailableException)
        {
            Release(claimed, holdId); // compensate: nothing partial survives
            throw;
        }

        var hold = new Hold(holdId, userId, ids, expires, total);
        _holds[holdId] = hold;
        return hold;
    }

    private int Claim(string seatId, string holdId, string userId, DateTimeOffset expires)
    {
        for (var i = 0; i < CasRetries; i++)
        {
            var row = store.Get(seatId);
            if (!row.IsFree(Now)) throw new SeatUnavailableException(seatId); // taken: do NOT retry
            var held = row with { Status = SeatStatus.Held, HoldId = holdId, HeldBy = userId, HoldExpiresAt = expires };
            if (store.CompareAndSet(row, held)) return row.PriceCents;
            // CAS lost: re-read. Either still free (retry) or now taken (fail next loop).
        }
        throw new SeatUnavailableException(seatId);
    }

    private void Release(IEnumerable<string> seatIds, string holdId)
    {
        foreach (var id in seatIds)
            for (var i = 0; i < CasRetries; i++)
            {
                var row = store.Get(id);
                if (row.HoldId != holdId) break; // not ours (anymore): never steal someone else's seat
                var freed = row with { Status = SeatStatus.Available, HoldId = null, HeldBy = null, HoldExpiresAt = null };
                if (store.CompareAndSet(row, freed)) break;
            }
    }

    public void ReleaseHold(string holdId, string userId)
    {
        if (_holds.TryGetValue(holdId, out var hold) && hold.UserId == userId && _holds.TryRemove(holdId, out _))
            Release(hold.SeatIds, holdId);
    }

    // ── confirm: pay, then commit ──────────────────────────────────
    public Booking Confirm(string holdId, string userId)
    {
        var gate = _confirmLocks.GetOrAdd(holdId, _ => new object());
        lock (gate) // serialize duplicate confirm calls for ONE hold
        {
            if (_bookings.TryGetValue(holdId, out var done) && done.UserId == userId) return done; // idempotent replay
            if (!_holds.TryGetValue(holdId, out var hold) || hold.UserId != userId)
                throw new HoldExpiredException("unknown or already released hold");
            if (Now >= hold.ExpiresAt)
            {
                Drop(hold);
                throw new HoldExpiredException("hold expired before payment");
            }

            Extend(hold); // keep the seats alive while the (slow) charge runs
            if (!payments.Charge(holdId, userId, hold.TotalCents))
            {
                Drop(hold);
                throw new PaymentFailedException("card declined");
            }

            try { Commit(hold); }
            catch (HoldExpiredException)
            {
                payments.Refund(holdId); // seats were lost mid-payment
                throw;
            }

            var booking = new Booking(Guid.NewGuid().ToString("N")[..8], holdId, userId, hold.SeatIds, hold.TotalCents);
            _bookings[holdId] = booking;
            _holds.TryRemove(holdId, out _);
            return booking;
        }
    }

    private void Drop(Hold hold)
    {
        _holds.TryRemove(hold.HoldId, out _);
        Release(hold.SeatIds, hold.HoldId);
    }

    private void Transition(Hold hold, Func<ShowSeat, ShowSeat> change)
    {
        foreach (var id in hold.SeatIds)
        {
            var ok = false;
            for (var i = 0; i < CasRetries && !ok; i++)
            {
                var row = store.Get(id);
                if (row.Status != SeatStatus.Held || row.HoldId != hold.HoldId)
                    throw new HoldExpiredException($"lost seat {id}"); // expired and re-held by someone else
                ok = store.CompareAndSet(row, change(row));
            }
            if (!ok) throw new HoldExpiredException($"lost seat {id}");
        }
    }

    private void Extend(Hold hold)
    {
        var until = hold.ExpiresAt > Now + PaymentGrace ? hold.ExpiresAt : Now + PaymentGrace;
        Transition(hold, r => r with { HoldExpiresAt = until });
    }

    private void Commit(Hold hold) =>
        Transition(hold, r => r with { Status = SeatStatus.Booked, HoldExpiresAt = null });

    // ── housekeeping ───────────────────────────────────────────────
    public int Sweep()
    {
        var now = Now;
        var freed = 0;
        foreach (var row in store.Snapshot())
            if (row.Status == SeatStatus.Held && row.HoldExpiresAt <= now &&
                store.CompareAndSet(row, row with { Status = SeatStatus.Available, HoldId = null, HeldBy = null, HoldExpiresAt = null }))
                freed++;
        return freed;
    }
}

public static class Program
{
    private sealed class ManualTime : TimeProvider
    {
        private long _ticks = new DateTimeOffset(2026, 1, 1, 18, 0, 0, TimeSpan.Zero).UtcTicks;
        public void Advance(TimeSpan by) => Interlocked.Add(ref _ticks, by.Ticks);
        public override DateTimeOffset GetUtcNow() => new(Interlocked.Read(ref _ticks), TimeSpan.Zero);
    }

    private sealed class FakePayments : IPaymentGateway
    {
        public ConcurrentDictionary<string, int> Charges { get; } = new();
        public List<string> Refunds { get; } = new();
        public Action? DuringCharge;
        public bool Approve = true;

        public bool Charge(string key, string user, int cents)
        {
            DuringCharge?.Invoke();
            if (!Approve) return false;
            Charges.TryAdd(key, cents); // idempotent by key
            return true;
        }

        public void Refund(string key) => Refunds.Add(key);
    }

    private static (BookingService Svc, FakePayments Pay, ManualTime Time, ShowSeatStore Store) Fresh(int n = 6)
    {
        var time = new ManualTime();
        var pay = new FakePayments();
        var store = new ShowSeatStore(Enumerable.Range(1, n).Select(i => new ShowSeat($"A{i}", 1200)));
        return (new BookingService(store, pay, time), pay, time, store);
    }

    private static void Check(bool ok, string what) { if (!ok) throw new Exception(what); }

    public static void Main()
    {
        // 1) happy path + idempotent confirm
        var (svc, pay, _, _) = Fresh();
        var h = svc.Hold("alice", new[] { "A2", "A1" });
        Check(h.SeatIds.SequenceEqual(new[] { "A1", "A2" }) && h.TotalCents == 2400, "hold shape");
        var b1 = svc.Confirm(h.HoldId, "alice");
        Check(ReferenceEquals(svc.Confirm(h.HoldId, "alice"), b1) && pay.Charges.Count == 1, "idempotent confirm");

        // 2) 16 threads race for ONE seat: exactly one winner
        (svc, pay, _, _) = Fresh();
        var wins = 0;
        using (var barrier = new Barrier(16))
        {
            Task.WaitAll(Enumerable.Range(0, 16).Select(i => Task.Factory.StartNew(() =>
            {
                barrier.SignalAndWait();
                try { svc.Hold($"user{i}", new[] { "A1" }); Interlocked.Increment(ref wins); }
                catch (SeatUnavailableException) { }
            }, TaskCreationOptions.LongRunning)).ToArray());
        }
        Check(wins == 1, $"one winner expected, got {wins}");

        // 3) overlapping multi-seat holds: one winner, NO stray holds
        for (var round = 0; round < 200; round++)
        {
            var (s, _, _, store) = Fresh();
            var results = new Hold?[2];
            using var gate = new Barrier(2);
            Hold? Try(string user, string[] seats)
            {
                gate.SignalAndWait();
                try { return s.Hold(user, seats); } catch (SeatUnavailableException) { return null; }
            }
            var t1 = Task.Factory.StartNew(() => results[0] = Try("u1", new[] { "A1", "A2" }), TaskCreationOptions.LongRunning);
            var t2 = Task.Factory.StartNew(() => results[1] = Try("u2", new[] { "A3", "A2" }), TaskCreationOptions.LongRunning);
            Task.WaitAll(t1, t2);

            var winners = results.Where(r => r is not null).ToList();
            var held = store.Snapshot().Where(r => r.Status == SeatStatus.Held).Select(r => r.SeatId).OrderBy(x => x).ToArray();
            Check(winners.Count == 1, "exactly one overlapping winner");
            Check(held.SequenceEqual(winners[0]!.SeatIds), "loser left a stray hold");
        }

        // 4) lazy expiry: no sweeper needed; stale confirm fails and is never charged
        var (s4, p4, t4, _) = Fresh();
        var old = s4.Hold("alice", new[] { "A1" });
        t4.Advance(TimeSpan.FromMinutes(6));
        var fresh = s4.Hold("bob", new[] { "A1" }); // the expired hold is invisible
        try { s4.Confirm(old.HoldId, "alice"); throw new Exception("expired hold must not confirm"); }
        catch (HoldExpiredException) { Check(p4.Charges.IsEmpty, "no charge for an expired hold"); }
        s4.Confirm(fresh.HoldId, "bob");

        // 5) sweeper frees rows eagerly
        var (s5, _, t5, _) = Fresh();
        s5.Hold("alice", new[] { "A1", "A2" });
        t5.Advance(TimeSpan.FromMinutes(6));
        Check(s5.Sweep() == 2, "sweeper");

        // 6) slow payment outlives the hold and the seat is re-held: refund, no booking
        var (s6, p6, t6, _) = Fresh();
        var h6 = s6.Hold("alice", new[] { "A1" });
        t6.Advance(TimeSpan.FromMinutes(4));
        p6.DuringCharge = () => { t6.Advance(TimeSpan.FromMinutes(3)); s6.Hold("bob", new[] { "A1" }); };
        try { s6.Confirm(h6.HoldId, "alice"); throw new Exception("alice lost the seat"); }
        catch (HoldExpiredException) { Check(p6.Refunds.SequenceEqual(new[] { h6.HoldId }), "refund on lost seat"); }

        // 7) declined card releases the seats
        var (s7, p7, _, _) = Fresh();
        p7.Approve = false;
        var h7 = s7.Hold("alice", new[] { "A1" });
        try { s7.Confirm(h7.HoldId, "alice"); }
        catch (PaymentFailedException) { s7.Hold("bob", new[] { "A1" }); }
        Console.WriteLine("booking ok");
    }
}
```
````

**Why the loser does not retry blindly:** a failed CAS means *benign* (re-read shows free: retry) or *real* (re-read shows taken: `409`). **Why sorted order matters even with CAS:** without it, opposite-order requests can both fail; sorted order lets the lowest contested seat decide the winner.

## Concurrency and edge cases

| # | Scenario | Risk | Mitigation |
| :--- | :--- | :--- | :--- |
| 1 | Two users click the same seat | Check-then-write race: a double booking | A versioned CAS; the loser gets `409` |
| 2 | A multi-seat request partly wins | A family split across rows | Compensate; in SQL one statement and `rowcount == n` |
| 3 | Overlapping requests in opposite order | Both lose (or deadlock if pessimistic) | Sort the seat ids first |
| 4 | The user abandons checkout | Seats stuck forever | A TTL on the hold; lazy expiry plus a sweeper |
| 5 | The sweeper is down | Seats look held | Expiry is evaluated on read |
| 6 | Payment is slower than the hold | Charged but the seat re-sold | Extend first; refund on a lost seat |
| 7 | Double-click or webhook retry | Charged twice | `hold_id` is the idempotency key; replay returns the same booking |
| 8 | An expired holder tries to confirm | Steals a seat now held by someone else | Commit requires `HELD` **and** a matching `hold_id` |
| 9 | Release by a stranger | Cancels someone else's hold | Release only rows with *this* `hold_id` |
| 10 | The price changes after the hold | A different amount charged | Price frozen at hold time |
| 11 | Many app nodes | An in-process mutex no longer protects | The CAS lives in the shared DB or Redis |
| 12 | The show already started | Selling a dead show | `hold` rejects when `now >= start_time` |
| 13 | A flash sale: 100k users, 400 seats | Conflicts hammer the DB | A waiting room or Redis hold in front |
| 14 | One user hoarding seats | Denial of inventory | One active hold per user per show; a max seat count |
| 15 | Clock skew between nodes | A hold looks expired on one node | Use the store's clock for TTL decisions |

```sql
-- claim one or many seats atomically; free = available OR hold expired
UPDATE show_seat
   SET status = 'HELD', hold_id = :hold, held_by = :user,
       hold_expires_at = now() + interval '5 minutes', version = version + 1
 WHERE show_id = :show AND seat_id IN (:ids)
   AND (status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at <= now()));
-- application: if rowcount <> :n  ->  ROLLBACK  and return 409

-- the safety net no application bug can bypass
ALTER TABLE booking_seat ADD CONSTRAINT uq_show_seat UNIQUE (show_id, seat_id);
```

## Comparison: concurrency control options

| Mechanism | Where the guard lives | Under contention | Best for | Watch out |
| :--- | :--- | :--- | :--- | :--- |
| **In-process per-show lock** | One mutex per show | Serialises one show; shows run in parallel | A single node, the interview baseline | Does not work across nodes |
| **Optimistic locking** | A `version` column | No waiting; losers fail cleanly | Many nodes, normal or high read:write | Retry only benign conflicts |
| **Pessimistic row lock** | `SELECT ... FOR UPDATE` | Waiters block | Strong guarantees, moderate load | Deadlocks: sort seat ids |
| **Redis `SET NX EX`** | A key per seat with a TTL | Atomic, expires on its own | Flash sales | Redis and the DB must agree on `BOOKED` |
| **DB unique constraint** | `UNIQUE(show_id, seat_id)` | The second insert fails | **Always**: the last line of defence | Not a hold mechanism alone |

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| A single-node 20-minute interview | One lock per show; **name** the version CAS for the real system |
| No payment step | Skip the hold and booking split; one `BOOKED` write |
| A tiny hall, low traffic | A pessimistic `FOR UPDATE` on the seat rows is fine |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "Two users, one seat" | A versioned compare-and-set |
| "Book three seats" | Sorted order, all or nothing, compensation |
| "Abandoned carts" | A TTL and lazy expiry |
| "Slow payment" | Extend, charge by hold id, commit or refund |
| "Many app servers" | The CAS in the shared store |
| "Flash sale" | A queue or Redis hold in front |

## A recipe

```mermaid
flowchart TD
  A["Model ShowSeat"] --> B["CAS on version"]
  B --> C["Sorted all-or-nothing claim"]
  C --> D["TTL and lazy expiry"]
  D --> E["Confirm: extend, charge, commit or refund"]
  E --> F["Unique constraint as a backstop"]
```

## Tricks and traps

> [!pitfall]
> **The per-seat loop.** A launch-day service booked multiple seats with a loop: *is it free? then mark it booked*, with no transaction, lock or version. Alice asked for `[B1, B2]` and Bob for `[B2, B3]`; both passed the check for `B2` before either wrote it. The last writer won `B2`, and both received confirmation emails. Thousands of requests split groups or issued duplicate tickets, and support spent the weekend issuing refunds. **Fix, in order:** a conditional write (the availability test is part of the `UPDATE`), all-or-nothing for the whole list, a hold with a TTL, and `UNIQUE(show_id, seat_id)` so storage stops what application code missed.

| Smell | Fix |
| :--- | :--- |
| `Seat.is_booked` on the physical seat | State lives on `ShowSeat` |
| `if available: book` as two calls | One conditional, atomic write |
| A per-seat loop with no rollback | All-or-nothing and compensation |
| A global lock for all shows | A per-show lock, or row CAS across nodes |
| Unbounded retry on a failed CAS | Retry benign conflicts only |
| Locks acquired in request order | Sort the ids first |
| A hold without expiry | TTL and lazy expiry |
| Correctness depends on the sweeper | Evaluate expiry on read |
| Charge, then hope the seats are there | Extend, charge, commit; refund if lost |
| Confirm that is not idempotent | Key on `hold_id`; store the booking by it |

## Real-world examples

- **BookMyShow, Ticketmaster, airlines:** seat holds with a countdown timer, then payment.
- **Hotel and appointment booking:** the same hold, confirm and expire pattern.
- **Stripe-style payments:** idempotency keys so a retry never charges twice.
- **Inventory reservation in e-commerce:** reserve stock for ten minutes, release on abandon.

## Practice

Try each item before opening the answer.

### 1. By hand

Alice asks for `[A2, A1]` and Bob for `[A1, A2]` at once, on an empty show. With sorted claiming, who wins and how many seats does each end up with?

<details>
<summary>Answer</summary>

Both go for `A1` first. Whoever's CAS lands first wins `A1` and then also gets `A2`; the other loses `A1` immediately and holds nothing. One user gets both seats, the other gets none, and nobody is left with half.

</details>

### 2. Predict the output

```python
now = 100
holds = {"A1": 100, "A2": 101}
print(sorted(s for s, exp in holds.items() if exp <= now))
```

<details>
<summary>Answer</summary>

```text
['A1']
```

Only `A1` has run out: `100 <= 100`. `A2` is live until time `101`.

</details>

### 3. Find the bug

```python
def confirm(hold, gateway, seats):
    gateway.charge(hold.id, hold.total)
    for s in seats:
        s.status = "BOOKED"
```

What can go wrong?

<details>
<summary>Answer</summary>

The seats are committed without checking they are still **ours** after the slow charge: if the hold expired and another user took a seat, the code books it anyway, double-selling it, and the charge was never refunded. Extend the hold first, and after the charge compare-and-set each seat (`HELD` by this hold id), refunding on a loss.

</details>

### 4. Why a version and not a boolean?

<details>
<summary>Answer</summary>

A boolean tells you the state, not whether it changed since you looked. A version moves on every write, so "write only if still the version I read" detects any interleaved change, including free-held-free cycles.

</details>

### 5. Redis or the database?

<details>
<summary>Answer</summary>

Redis `SET NX EX` is excellent for holds under flash-sale load, but the database stays the source of truth for `BOOKED`, with `UNIQUE(show_id, seat_id)` as the backstop, so the two stores cannot both sell a seat.

</details>

### 6. One hold per user

<details>
<summary>Answer</summary>

Without a limit a script can hold every seat and starve the show. Allow one active hold per user per show and a maximum seat count per hold.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Claim Seats: Sorted, Versioned, All or Nothing](/practice/code/all-or-nothing-seat-claim/):** compare-and-set with bounded retries and compensation.
- **[Confirm a Hold: Grace, Charge Once, Refund if Lost](/practice/code/confirm-with-grace-and-refund/):** extend, charge by hold id, commit or refund.
- **[Lazy Expiry: Correct Without the Sweeper](/practice/code/seat-expiry-sweeper/):** the free rule evaluated on read and a sweeper that changes no answer.

More: [Movie Tickets With Expiring Holds](/practice/code/lld-movie-ticket-booking/) (the whole theater).

## What you'd say in two minutes

> "Availability belongs to the **ShowSeat**, the `(show, seat)` row; the physical `Seat` is immutable. The flow is `AVAILABLE → HELD → BOOKED`, with a five-minute TTL on holds. Every transition is an **optimistic compare-and-set on a version column**: `UPDATE ... WHERE version = :v`; if the row count is not one, I lost. A multi-seat request sorts the ids, claims each seat, and if any claim loses I release the ones this request took; in SQL that is one statement with `rowcount == n` or a rollback. Sorting prevents the opposite-order mutual failure.
>
> Expiry is evaluated lazily: an expired hold counts as free, so correctness never depends on a sweeper. For payment I extend the hold, charge with the **hold id as the idempotency key**, then CAS to `BOOKED`; if I lost the seat in between, I refund. A failed CAS on a taken seat is a real `409`, not something to retry. Under flash-sale load I would put a queue or Redis `SET NX EX` holds in front, keep the DB as the source of truth, and add `UNIQUE(show_id, seat_id)` as the last line of defence."

## Mini interview Q&A

<details>
<summary><strong>1. Why is availability a property of `(Show, Seat)`? [BASIC]</strong></summary>

The same physical seat is free for the 4 PM show and sold for the 7 PM show. `Seat` is layout; `ShowSeat` carries the state for one show.

</details>

<details>
<summary><strong>2. How does optimistic locking prevent a double booking? [BASIC]</strong></summary>

Each row has a `version`. The write is `UPDATE ... WHERE version = :v`; if another writer committed first the update touches zero rows and the caller knows it lost, with no lock held while the user thought about it.

</details>

<details>
<summary><strong>3. Optimistic or pessimistic? [TRICKY]</strong></summary>

Optimistic: no waiting, great when conflicts are occasional; on a hot seat losers fail fast. Pessimistic (`FOR UPDATE`): conflicts wait, which holds connections and risks deadlock, so sort lock order. For flash sales put a queue or Redis in front.

</details>

<details>
<summary><strong>4. Booking 3 seats must be atomic. How? [SCENARIO]</strong></summary>

In SQL: one `UPDATE ... WHERE seat_id IN (...) AND free` in a transaction, rolling back unless `rowcount == 3`. In memory or Redis: claim in sorted order and compensate on the first failure. Never expose a partial result.

</details>

<details>
<summary><strong>5. What if the hold expires during payment? [SCENARIO]</strong></summary>

Extend the hold by a grace window before charging. If the final `HELD → BOOKED` CAS fails, refund with the same idempotency key and return `HoldExpired`.

</details>

<details>
<summary><strong>6. How do you make `confirm` safe against retries? [SCENARIO]</strong></summary>

The hold id is the gateway's idempotency key, a per-hold lock serialises duplicates, and the booking is stored by hold id so a replay returns the same object.

</details>

<details>
<summary><strong>7. Why not rely on a job to release expired holds? [TRICKY]</strong></summary>

Jobs lag, crash and skew. Treat `HELD and expires_at <= now` as free inside the read and CAS path; the sweeper only cleans rows.

</details>

<details>
<summary><strong>8. This runs on 20 app servers. What changes? [SCENARIO]</strong></summary>

In-process mutexes stop protecting anything. The CAS happens in shared storage, TTL decisions use the store's clock, and `UNIQUE(show_id, seat_id)` backs it up.

</details>

## Quiz

1. Why is availability a property of the `(Show, Seat)` pair?
   - A) It is faster
   - B) The same physical seat can be free for one show and sold for another
   - C) Seats have no ids
   - D) Shows are immutable
2. What does an optimistic compare-and-set do?
   - A) Locks the row until the user pays
   - B) Retries forever
   - C) Writes only if the version is still the one that was read
   - D) Deletes the row
3. Why claim seats in sorted order?
   - A) Opposite-order requests could each win one seat and both fail
   - B) It looks neat
   - C) It is faster
   - D) SQL requires it
4. A multi-seat claim loses the third seat. What happens to the first two?
   - A) They stay held
   - B) The request releases the ones it took
   - C) They are booked
   - D) They are deleted
5. A CAS failed and the re-read shows the seat is held by someone else. What now?
   - A) Retry in a loop
   - B) Wait and retry
   - C) Take it anyway
   - D) Fail with a final conflict
6. Why evaluate expiry on read?
   - A) A late or dead sweeper cannot cause a wrong answer
   - B) It saves memory
   - C) Reads are free
   - D) Sweepers are banned
7. What is the idempotency key for the payment charge?
   - A) The user id
   - B) The seat id
   - C) The hold id
   - D) The time
8. The payment succeeded but a seat was lost meanwhile. What do you do?
   - A) Book it anyway
   - B) Refund and release what is still yours
   - C) Ignore it
   - D) Charge again

<details>
<summary>Show Answer Key</summary>

1. **B**: per-show state.
2. **C**: a stale version loses.
3. **A**: sorted order lets the lowest seat decide.
4. **B**: compensate, never leave a split.
5. **D**: a taken seat is a final answer.
6. **A**: correctness without a job.
7. **C**: the hold id dedupes retries.
8. **B**: never keep money for seats you do not own.

</details>

For more practice, take the full quiz set [Movie ticket booking](/practice/quiz/lld-movie-ticket-booking-holds/) (16 questions).

## Glossary

- **ShowSeat:** the state of one seat for one show.
- **Hold:** a temporary reservation with a TTL.
- **Compare-and-set (CAS):** write only if the value or version is unchanged.
- **Optimistic locking:** detect conflicts at write time with a version.
- **Compensation:** undo the parts of a multi-step action that already succeeded.
- **Lazy expiry:** treat an expired hold as free when read.
- **Idempotency key:** an id that makes a retried request harmless.

## One-page cheat sheet

> [!cheatsheet] Movie Ticket Booking — Master Cheat Sheet
> ### 1. Seat Model, States & Lazy Expiry
> - **Model & States:** Immutable `Seat` → `ShowSeat(status, version, hold_id, expires_at, price)` with `AVAILABLE → HELD(ttl) → BOOKED` and `HELD → AVAILABLE` on release/expiry.
> - **Lazy Expiry Correctness:** `is_free(now)` is `AVAILABLE or (HELD and expires_at <= now)`—correct without relying on a background job (sweeper is optional tidy-up).
>
> ### 2. Atomic Hold, Confirm & Scale
> - **All-or-Nothing Hold:** Sort seat IDs (deadlock-free), CAS each by `version`; on any loss, release own claims and return `409` (taken seat = final answer; benign version bump = retry `<= 3`).
> - **Idempotent Confirm:** Extend hold (grace), charge with `key = hold_id`, CAS `HELD → BOOKED` (refund if seat lost in between), and guard with a per-hold lock + booking keyed by `hold_id`.
> - **DB & Flash-Sale Scale:** Use `UPDATE ... WHERE version=:v` (rollback if `rowcount != n`) plus `UNIQUE(show_id, seat_id)` on booked seats; use DB/Redis CAS across nodes and a waiting-room queue for flash sales.
>
> ### 3. Interview Verification Checklist
> - [ ] Sort seat IDs before multi-seat CAS/locking to prevent deadlocks
> - [ ] Make availability correct via lazy expiry (`expires_at <= now`)
> - [ ] Key payment and booking confirmation on `hold_id` for idempotency
> - [ ] Say aloud: *"Check and write are ONE atomic step, for ALL the seats, or none."*

## Check yourself

> [!check]
> - I can model `ShowSeat` and its states
> - I can explain a versioned compare-and-set
> - I can claim many seats atomically in sorted order
> - I can tell a benign CAS failure from a real one
> - I can make expiry lazy
> - I can confirm: extend, charge once, commit or refund

## Go deeper on the site

- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): atomic check-then-act
- [Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md): a per-lot lock and sorted resources
- [Library & Vending Machine](../13-library-and-vending-machine/README.md): invariants and holds with expiry

## Further reading

- Martin Fowler: [Optimistic Offline Lock](https://martinfowler.com/eaaCatalog/optimisticOfflineLock.html) and [Pessimistic Offline Lock](https://martinfowler.com/eaaCatalog/pessimisticOfflineLock.html)
- Redis: [`SET` with `NX` and `EX`](https://redis.io/docs/latest/commands/set/) and [distributed locks](https://redis.io/docs/latest/develop/use/patterns/distributed-locks/)
- Microsoft Learn: [`ConcurrentDictionary.TryUpdate`](https://learn.microsoft.com/dotnet/api/system.collections.concurrent.concurrentdictionary-2.tryupdate)

## Summary

- **Atomic multi-seat holds:** Sort seat IDs and use optimistic CAS (`version`) so either all requested seats are held or any partial claims are rolled back cleanly.
- **Lazy hold expiry:** Evaluate `AVAILABLE or (HELD and expires_at <= now)` on every read/write so expired holds are immediately reclaimable without depending on a background sweeper.
- **Idempotent confirmation:** Guard `confirm()` with a per-hold lock, charge payments with `key = hold_id`, and backstop bookings with a `UNIQUE(show_id, seat_id)` constraint.
- **Multi-node scaling:** Move CAS into database conditional `UPDATE`s or Redis scripts, and place a virtual waiting room in front of flash-sale inventory.

## Next

**[17 · Ride-Sharing](../17-ride-sharing/README.md)**: matching and pricing strategies, location updates as an Observer, and claiming a driver atomically.
