# 22 · Capstone: Hotel Reservation & Dynamic Rates

<!-- hero: lld -->
**Low-Level Design · Lecture 22 · 60 minutes** · Prerequisites: [04 · SOLID](../04-solid-principles/README.md), [08 · Behavioral Patterns I](../08-behavioral-patterns-i/README.md), [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md), [16 · Movie Ticket Booking](../16-movie-ticket-booking/README.md) and [21 · LLD Interview Playbook](../21-lld-interview-playbook/README.md).

> [!sixty]
> 1. **Hotels, car rentals and VM leases all reserve a resource over a date interval.** The invariant lives on the pair (room, interval), not on a flag.
> 2. **`DateRange` is an immutable value object with half-open `[check_in, check_out)`**, so back-to-back stays are legal: `a.start < b.end and b.start < a.end`.
> 3. **Lock the room, never the day.** One lock per `Room` makes "check overlap + insert" one atomic step.
> 4. **Pricing is a Strategy and notifications are an Observer**, called after the room lock is released; an observer failure never undoes a booking.
> 5. **Search is advisory, booking re-checks, cancel is idempotent**, and across servers the database (an exclusion constraint) holds the real invariant.

## Roadmap

*"Design a hotel reservation system. Guests search by room type and dates, book, and cancel. Rates vary by season and weekend. Two guests must never get the same room on overlapping nights."* This capstone pulls together value objects, per-aggregate locking, Strategy, Observer and idempotency into one design you can reproduce on a whiteboard in 45 minutes. You build the pieces in four runnable steps, then see the full multi-language code and the concurrency demo.

After this lecture you will be able to:

- model a date range as a value object and test overlap correctly
- explain why the lock belongs on the room, not the day
- price a stay with an injected strategy in integer cents
- notify observers safely, outside the lock, and cancel idempotently
- describe what changes with more than one server
- deliver the whole design in the interview protocol

> [!key] **The invariant is (room, interval), so lock the room, not the day.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** Draw `Hotel → Room → DateRange` and `Hotel → RateStrategy / BookingObserver` in [LLD Studio](/tools/lld-studio/), then run the multi-thread demo in the full code below: it fires 20 threads at one suite and shows exactly one winner. PDF: use the [Complete Guide](/notes/lld-study-pack/lld-machine-coding-complete-guide.pdf).

## A puzzle: the room that was "booked"

A first attempt tracks availability as a flag. Ada books 1 to 3 October. Bob then asks for 5 to 7 October, which does not clash with Ada at all. What happens?

```python
class Room:
    def __init__(self):
        self.is_booked = False

    def book(self):
        if self.is_booked:
            return False
        self.is_booked = True
        return True


room = Room()
print(room.book(), room.book())      # Ada (1-3 Oct), then Bob (5-7 Oct)
```

<details>
<summary>Answer</summary>

```text
True False
```

Bob is refused although the dates are free. A flag fits a movie seat at one showtime; a hotel room is booked for **ranges**, and ranges overlap only partially. The invariant lives on the pair **(room, interval)**: keep a list of reservations per room and compare intervals.

</details>

## When this shows up in an interview

The trap is the flag. The clarifying questions that expose the real design:

| You ask | Typical answer | You write |
| :--- | :--- | :--- |
| "Booked per night or by the hour?" | Per night | `DateRange` of dates |
| "Back-to-back OK (leave and arrive the same day)?" | Yes | Half-open `[check_in, check_out)` |
| "One process or many servers?" | One service, many threads | In-memory, thread-safe |
| "Rates by season and weekend?" | Yes | Injected `RateStrategy` |
| "Notify guests?" | Email or SMS | `BookingObserver`, after the lock |
| "Payments, overbooking, multi-hotel?" | Out of scope | Say so, name the extension point |

```mermaid
classDiagram
  direction TB
  class Hotel {
    +search(type, range)
    +book(guest, type, range)
    +cancel(id)
  }
  class Room {
    -lock
    +try_reserve(range)
    +release(id)
  }
  class DateRange {
    +overlaps(other)
    +nights()
  }
  Hotel "1" *-- "many" Room
  Room --> DateRange
```

| Component | Kind | Responsibility | Invariant | Concurrency story |
| :--- | :--- | :--- | :--- | :--- |
| `DateRange` | Value object | Interval math | `check_in < check_out`; immutable | Safe by immutability |
| `Room` | Entity / aggregate | Owns its bookings | No overlapping bookings | **One lock per room** |
| `Hotel` | Domain service | Search, pick room, price, notify | Never double-books, via `Room` | Catalogue read-mostly |
| `RateStrategy` | Strategy | Price a stay | A pure function of type and range | Stateless |
| `BookingObserver` | Observer | Email, SMS, ledger | Failures must not undo a booking | Called **after** the lock is released |

| Pattern | Where | Problem it removes |
| :--- | :--- | :--- |
| Strategy | `RateStrategy` | `if season == ...` ladders inside `Hotel` |
| Observer | `BookingObserver` | Hotel code knowing about Twilio or SES |
| Value Object | `DateRange`, money in cents | Date-string parsing bugs, float money |
| Aggregate lock | `Room.lock` | Per-day locking and deadlocks |

## Step 1: the stay is a value object

### By hand

Define a stay as `[check_in, check_out)`: the guest sleeps the nights `check_in .. check_out - 1` and leaves on the morning of `check_out`. Two stays overlap when each starts before the other ends, with **strict** comparisons, so a guest leaving on the 4th and another arriving on the 4th are fine. Make it immutable and compare by value, so it can be a dictionary key and shared across threads.

### Step 1: overlap with strict comparisons

```python
from datetime import date, timedelta


class DateRange:
    __slots__ = ("check_in", "check_out")

    def __init__(self, check_in, check_out):
        if check_in >= check_out:
            raise ValueError("check_out must be after check_in")
        object.__setattr__(self, "check_in", check_in)
        object.__setattr__(self, "check_out", check_out)

    def __setattr__(self, name, value):
        raise AttributeError("DateRange is immutable")

    def overlaps(self, other):
        return self.check_in < other.check_out and other.check_in < self.check_out

    def nights(self):
        return [self.check_in + timedelta(days=i) for i in range((self.check_out - self.check_in).days)]


a = DateRange(date(2026, 10, 1), date(2026, 10, 4))
b = DateRange(date(2026, 10, 4), date(2026, 10, 6))
c = DateRange(date(2026, 10, 3), date(2026, 10, 5))
print(a.overlaps(b), a.overlaps(c), len(a.nights()), [str(d) for d in b.nights()])
```

```text
False True 3 ['2026-10-04', '2026-10-05']
```

Back-to-back (`a` ends on the 4th, `b` starts on the 4th) does not overlap; `c` shares the night of the 3rd with `a`, so it does. The editor problem adds `touches`, `intersection`, `contains` and value equality.

## Step 2: pricing is a strategy in integer cents

### By hand

The hotel should not know about seasons. Give it a rate **strategy**, a pure function of room type and stay: price each night, then add them up. Weekend nights (Friday and Saturday) cost 125 percent; December and January cost 140 percent. Use integer cents and `// 100`, never floats, and fix the **order** of the two uplifts because each division rounds down.

### Step 1: one strategy, night by night

```python
from datetime import date, timedelta


class DateRange:                                   # the Step 1 class, shortened
    def __init__(self, check_in, check_out):
        self.check_in, self.check_out = check_in, check_out

    def overlaps(self, other):
        return self.check_in < other.check_out and other.check_in < self.check_out

    def nights(self):
        return [self.check_in + timedelta(days=i) for i in range((self.check_out - self.check_in).days)]


class SeasonalRate:
    def __init__(self, base):
        self._base = dict(base)

    def total_cents(self, room_type, stay):
        total = 0
        for night in stay.nights():
            price = self._base[room_type]
            if night.weekday() in (4, 5):
                price = price * 125 // 100
            if night.month in (12, 1):
                price = price * 140 // 100
            total += price
        return total


rate = SeasonalRate({"standard": 10000, "suite": 35000})
oct_week = DateRange(date(2026, 10, 8), date(2026, 10, 12))     # Thu Fri Sat Sun
newyear = DateRange(date(2026, 12, 31), date(2027, 1, 2))       # Thu night, Fri night
print(rate.total_cents("standard", oct_week), rate.total_cents("standard", newyear), rate.total_cents("suite", oct_week))
```

```text
45000 31500 157500
```

Thursday and Sunday are base price, Friday and Saturday are `12500`, giving `45000`. New Year's Eve is `14000` (peak) and 1 January is a Friday in the peak, `10000 -> 12500 -> 17500`. Swapping in a `FlatRate` later changes no line of `Hotel`. The editor problem adds the validation and the rounding-order checks.

## Step 3: book re-checks, search is advisory

### By hand

`search` answers "which rooms look free?" and is stale the moment it returns. `book` must **re-check** inside the room's critical section: scan that room's confirmed reservations, refuse on overlap, otherwise insert, in one step. In a threaded service that step holds the room's lock; the lock is per **room**, so two bookings of different rooms never contend.

### Step 1: re-check, then insert

```python
from datetime import date, timedelta


class DateRange:                                   # the Step 1 class, shortened
    def __init__(self, check_in, check_out):
        self.check_in, self.check_out = check_in, check_out

    def overlaps(self, other):
        return self.check_in < other.check_out and other.check_in < self.check_out

    def nights(self):
        return [self.check_in + timedelta(days=i) for i in range((self.check_out - self.check_in).days)]


class RoomUnavailable(Exception):
    pass


class Room:
    def __init__(self, room_id):
        self.room_id, self._bookings = room_id, []          # in a service: plus a per-room lock

    def try_reserve(self, guest, stay):
        # in a service: `with self._lock:` wraps both lines, so check and insert are ONE step
        if any(b_stay.overlaps(stay) for _, b_stay in self._bookings):
            raise RoomUnavailable(self.room_id)
        self._bookings.append((guest, stay))

    def is_free(self, stay):                                  # advisory only
        return not any(b_stay.overlaps(stay) for _, b_stay in self._bookings)


suite = Room("S1")
want = DateRange(date(2026, 10, 12), date(2026, 10, 18))
ada_saw_free, bob_saw_free = suite.is_free(want), suite.is_free(want)     # both searched first
suite.try_reserve("Ada", want)
try:
    suite.try_reserve("Bob", want)                                        # Bob's answer was stale
except RoomUnavailable as error:
    print("conflict:", error, ada_saw_free, bob_saw_free)
print(len(suite._bookings))
```

```text
conflict: S1 True True
1
```

Both guests **saw** the suite as free, and exactly one of them got it: the booking itself decides, not the search. The lock is shown as a comment because this page runs without threads; the full code below uses a real lock and 20 threads. The editor problem builds the whole `Hotel` on top of this.

## Step 4: notify after the change, cancel twice safely

### By hand

Notifications do I/O, so they are called **after** the state has changed and after the lock is released: a slow SMS provider must not hold a room. A failing observer must never undo a confirmed booking, so catch and count its failure. `cancel` can arrive twice (a network retry), so it must be **idempotent**: the second call returns "nothing to do" and fires no second notification.

### Step 1: observer failures are contained

```python
class Printer:
    def on_confirmed(self, text):
        print("notify:", text)


class Broken:
    def on_confirmed(self, text):
        raise RuntimeError("sms provider down")


def confirm(observers, text, failures):
    for observer in observers:
        try:
            observer.on_confirmed(text)
        except Exception:
            failures.append(type(observer).__name__)


status = {"RES-1": "CONFIRMED"}
failures = []
confirm([Printer(), Broken(), Printer()], "RES-1 confirmed", failures)


def cancel(reservation_id):
    if status[reservation_id] == "CANCELLED":
        return False
    status[reservation_id] = "CANCELLED"
    return True


print(status["RES-1"], failures, cancel("RES-1"), cancel("RES-1"))
```

```text
notify: RES-1 confirmed
notify: RES-1 confirmed
CONFIRMED ['Broken'] True False
```

The broken observer is counted and skipped; the other two still ran, and the reservation stayed confirmed. The first `cancel` changes the state, the retry returns `False` and would notify nobody. Better still in production: enqueue an event (an outbox) and let a worker send it.

## Step 5: the full code

````carousel
```python
from __future__ import annotations

import itertools
import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Protocol


# ── Value object ────────────────────────────────────────────────────────
@dataclass(frozen=True)
class DateRange:
    check_in: date
    check_out: date  # exclusive: the guest leaves this morning

    def __post_init__(self) -> None:
        if self.check_in >= self.check_out:
            raise ValueError("check_out must be after check_in")

    def overlaps(self, other: "DateRange") -> bool:
        return self.check_in < other.check_out and other.check_in < self.check_out

    def nights(self) -> list[date]:
        return [self.check_in + timedelta(days=i)
                for i in range((self.check_out - self.check_in).days)]


class RoomUnavailable(Exception):
    pass


# ── Strategy: pricing ───────────────────────────────────────────────────
class RateStrategy(Protocol):
    def total_cents(self, room_type: str, stay: DateRange) -> int: ...


class WeekendSeasonalRate:
    BASE = {"standard": 10_000, "suite": 35_000}

    def total_cents(self, room_type: str, stay: DateRange) -> int:
        total = 0
        for night in stay.nights():
            rate = self.BASE[room_type]
            if night.weekday() in (4, 5):  # Fri/Sat nights
                rate = int(rate * 1.25)
            if night.month in (12, 1):    # peak season
                rate = int(rate * 1.40)
            total += rate
        return total


# ── Domain ──────────────────────────────────────────────────────────────
@dataclass
class Reservation:
    id: str
    room_id: str
    guest: str
    stay: DateRange
    total_cents: int = 0
    status: str = "CONFIRMED"


class BookingObserver(Protocol):
    def on_confirmed(self, res: Reservation) -> None: ...
    def on_cancelled(self, res: Reservation) -> None: ...


class Room:
    def __init__(self, room_id: str, room_type: str) -> None:
        self.room_id, self.room_type = room_id, room_type
        self._lock = threading.Lock()            # one lock = one aggregate
        self._bookings: dict[str, Reservation] = {}

    def try_reserve(self, res: Reservation) -> None:
        with self._lock:                         # check + insert is atomic
            for existing in self._bookings.values():
                if existing.status == "CONFIRMED" and existing.stay.overlaps(res.stay):
                    raise RoomUnavailable(self.room_id)
            self._bookings[res.id] = res

    def release(self, reservation_id: str) -> Reservation | None:
        with self._lock:
            res = self._bookings.get(reservation_id)
            if res and res.status == "CONFIRMED":
                res.status = "CANCELLED"
                return res
            return None

    def is_free(self, stay: DateRange) -> bool:  # advisory only (may go stale)
        with self._lock:
            return all(b.status != "CONFIRMED" or not b.stay.overlaps(stay)
                       for b in self._bookings.values())


class Hotel:
    def __init__(self, rooms: list[Room], rates: RateStrategy,
                 observers: list[BookingObserver] | None = None) -> None:
        self._rooms = rooms
        self._rates = rates
        self._observers = observers or []
        self._ids = itertools.count(1)
        self._by_id: dict[str, Reservation] = {}
        self._rooms_by_id = {r.room_id: r for r in rooms}

    def search(self, room_type: str, stay: DateRange) -> list[Room]:
        return [r for r in self._rooms if r.room_type == room_type and r.is_free(stay)]

    def book(self, guest: str, room_type: str, stay: DateRange) -> Reservation:
        total = self._rates.total_cents(room_type, stay)
        for room in (r for r in self._rooms if r.room_type == room_type):
            res = Reservation(f"RES-{next(self._ids)}", room.room_id, guest, stay, total)
            try:
                room.try_reserve(res)
            except RoomUnavailable:
                continue                           # try the next room of that type
            self._by_id[res.id] = res
            for obs in self._observers:            # outside the room lock
                obs.on_confirmed(res)
            return res
        raise RoomUnavailable(f"no {room_type} free for {stay.check_in}..{stay.check_out}")

    def cancel(self, reservation_id: str) -> None:
        res = self._by_id[reservation_id]
        released = self._rooms_by_id[res.room_id].release(reservation_id)
        if released:
            for obs in self._observers:
                obs.on_cancelled(released)


class PrintObserver:
    def on_confirmed(self, res: Reservation) -> None:
        print(f"[notify] {res.guest}: {res.id} confirmed, ${res.total_cents / 100:.2f}")

    def on_cancelled(self, res: Reservation) -> None:
        print(f"[notify] {res.guest}: {res.id} cancelled")


if __name__ == "__main__":
    hotel = Hotel([Room("S-501", "suite")], WeekendSeasonalRate(), [PrintObserver()])
    oct10_15 = DateRange(date(2026, 10, 10), date(2026, 10, 15))
    oct12_18 = DateRange(date(2026, 10, 12), date(2026, 10, 18))
    oct15_17 = DateRange(date(2026, 10, 15), date(2026, 10, 17))   # back-to-back: allowed

    a = hotel.book("Ada", "suite", oct10_15)
    try:
        hotel.book("Bob", "suite", oct12_18)
    except RoomUnavailable as err:
        print("conflict:", err)
    hotel.book("Cy", "suite", oct15_17)

    hotel.cancel(a.id)
    print("free after cancel:", len(hotel.search("suite", oct10_15)))

    # Concurrency: 20 threads, 1 suite, same dates -> exactly one winner
    hotel2 = Hotel([Room("S-1", "suite")], WeekendSeasonalRate())
    stay = DateRange(date(2026, 12, 30), date(2027, 1, 2))

    def attempt(i: int) -> bool:
        try:
            hotel2.book(f"guest-{i}", "suite", stay)
            return True
        except RoomUnavailable:
            return False

    with ThreadPoolExecutor(max_workers=20) as pool:
        wins = sum(pool.map(attempt, range(20)))
    print("winners:", wins)
```
<!-- slide -->
```csharp
public readonly record struct DateRange
{
    public DateOnly CheckIn { get; }
    public DateOnly CheckOut { get; }   // exclusive

    public DateRange(DateOnly checkIn, DateOnly checkOut)
    {
        if (checkIn >= checkOut) throw new ArgumentException("check-out must follow check-in");
        (CheckIn, CheckOut) = (checkIn, checkOut);
    }

    public bool Overlaps(DateRange other) =>
        CheckIn < other.CheckOut && other.CheckIn < CheckOut;
}

public sealed class Room
{
    private readonly object _gate = new();               // one lock per room
    private readonly List<Reservation> _bookings = new();
    public string Id { get; }
    public string Type { get; }

    public Room(string id, string type) => (Id, Type) = (id, type);

    public bool TryReserve(Reservation r)
    {
        lock (_gate)
        {
            if (_bookings.Any(b => b.Status == "CONFIRMED" && b.Stay.Overlaps(r.Stay)))
                return false;
            _bookings.Add(r);
            return true;
        }
    }
}

public interface IRateStrategy
{
    int TotalCents(string roomType, DateRange stay);
}

public interface IBookingObserver
{
    void OnConfirmed(Reservation r);
}

public sealed class Hotel(IEnumerable<Room> rooms, IRateStrategy rates,
                          IEnumerable<IBookingObserver> observers)
{
    private int _next;

    public Reservation Book(string guest, string roomType, DateRange stay)
    {
        var total = rates.TotalCents(roomType, stay);
        foreach (var room in rooms.Where(r => r.Type == roomType))
        {
            var res = new Reservation($"RES-{Interlocked.Increment(ref _next)}",
                                      room.Id, guest, stay, total, "CONFIRMED");
            if (!room.TryReserve(res)) continue;
            foreach (var o in observers) o.OnConfirmed(res);   // outside the room lock
            return res;
        }
        throw new InvalidOperationException("no room available");
    }
}

public sealed record Reservation(string Id, string RoomId, string Guest,
                                 DateRange Stay, int TotalCents, string Status);
```
````

Output you should see (prices are deterministic; thread count aside):

```text
[notify] Ada: RES-1 confirmed, $1837.50
conflict: no suite free for 2026-10-12..2026-10-18
[notify] Cy: RES-3 confirmed, $787.50
[notify] Ada: RES-1 cancelled
free after cancel: 1
winners: 1
```

Ada's stay is Sat + Sun + three weekdays: one Saturday night at $437.50 plus four nights at $350. (Bob's failed attempt burned `RES-2`, which is why Cy gets `RES-3`.)

## Edges: concurrency, nulls and "when not to"

- **Lock granularity.** One lock per room is the sweet spot: bookings of *different* rooms never contend, and all overlap checks for one room are atomic. A single global lock is correct but serialises the whole hotel; per-day locks are the classic deadlock.
- **Stale search results.** `search()` is advisory: a room can be taken between search and book. Always re-check inside `try_reserve`; never trust the earlier answer.
- **Notify outside the lock.** Observer code does I/O; holding a room lock across an SMS call turns a slow provider into a booking outage. Better still: enqueue an event (outbox) and let a worker send it.
- **Observer failures.** A throwing observer must not undo a confirmed booking: catch and log per observer, or push to a queue.
- **Money.** Cents as integers (or `Decimal`), never floats. Currency as a field of a `Money` value object if you go international.
- **Time.** Use dates, not datetimes, for nights; define check-in and check-out times separately. Store UTC if you need instants, and beware DST for "nights" computed from datetimes.
- **Multi-process and multi-node.** An in-process lock is useless once two servers run. The real invariant lives in the database: a PostgreSQL exclusion constraint (`EXCLUDE USING gist (room_id WITH =, daterange(check_in, check_out) WITH &&)`) or optimistic versioning on the room row. Say this out loud: it is the senior answer.
- **When not to over-build.** Overbooking, loyalty tiers and channel managers are follow-ups. Mention the extension point and move on.

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| One resource, one time slot (a movie seat) | A single status flag or a hold with expiry (lecture 16) |
| A small internal tool, one writer | One lock around the whole booking list |
| Hourly slots, not nights | The same `DateRange` idea with datetimes and a fixed slot grid |
| A real product with many servers | The database constraint first, the in-process lock as a fast path |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "Booked over a range of dates" | `DateRange` plus a list of reservations per room |
| "Two guests, same room, overlapping nights" | Lock the room; re-check inside |
| "Prices vary by season or promo" | A `RateStrategy` |
| "Notify by email, SMS, ledger" | `BookingObserver`, after unlock or an outbox |
| "Cancel arrives twice" | Make `cancel` idempotent |
| "Two servers" | A database exclusion constraint or optimistic versioning |

## A recipe

```mermaid
flowchart TD
  A["Say requirements and out of scope"] --> B["Model DateRange as a value object"]
  B --> C["Room owns its bookings and lock"]
  C --> D["Hotel: search, then book re-checks"]
  D --> E["Inject RateStrategy"]
  E --> F["Notify observers after the lock"]
  F --> G["Name the multi-node answer"]
```

## Tricks and traps

> [!pitfall]
> **The New Year's Eve penthouse (an illustrative pattern, not a named incident).** A booking service takes one Redis lock *per date* for New Year's Eve. Two overlapping stays acquire the locks in different orders and deadlock, and a timeout handler rolls back halfway. Both guests receive confirmations for the same penthouse. The cause was not the timeout: it was **locking the wrong thing**, each night instead of the room that owns the invariant. **Fix:** one lock per room (the aggregate), the half-open overlap formula, and a database exclusion constraint as the last line of defence.

| Anti-pattern | Why it fails | Fix |
| :--- | :--- | :--- |
| `room.is_booked` boolean | Cannot represent partial ranges | A list of reservations with `DateRange` |
| Lock per day | Lock-order deadlocks, partial rollbacks | One lock per room |
| Inclusive end date | Same-day turnaround looks like a conflict | Half-open `[in, out)` |
| Pricing `if` ladder in `Hotel` | Every promo edits the core | `RateStrategy` |
| Calling email inside the lock | Slow SMTP stalls bookings | Observer after unlock, or an outbox |
| Trust search, then book | TOCTOU double booking | Re-check inside `try_reserve` |
| Float money | `0.1 + 0.2` surprises in totals | Integer cents or `Decimal` |

## Real-world examples

- **Hotel, airline and car-rental systems:** a reservation over a date interval with a uniqueness rule per resource.
- **PostgreSQL:** range types and exclusion constraints enforce non-overlap in the database itself.
- **Cloud capacity and VM leases:** the same interval-per-resource model with a hold and an expiry.
- **Booking sites:** an outbox of confirmation emails sent by a worker, so a mail outage never blocks a booking.

## Practice

Try each item before opening the answer.

### 1. By hand

Do `[1 Oct, 4 Oct)` and `[4 Oct, 6 Oct)` overlap? And `[1 Oct, 4 Oct)` with `[3 Oct, 5 Oct)`?

<details>
<summary>Answer</summary>

No for the first (`4 < 4` is false: back-to-back is legal). Yes for the second (`1 < 5` and `3 < 4`: they share the night of the 3rd).

</details>

### 2. Predict the output

```python
print(10000 * 125 // 100, 12500 * 140 // 100, 3 * 125 // 100 * 140 // 100, 3 * 140 // 100 * 125 // 100)
```

<details>
<summary>Answer</summary>

```text
12500 17500 4 5
```

The order of integer percentage steps matters: with a base of 3 cents, weekend-then-peak gives 4 and peak-then-weekend gives 5. Fix the order in the contract.

</details>

### 3. Find the bug

```python
def book(room, guest, stay):
    if room.is_free(stay):
        room.add(guest, stay)
```

<details>
<summary>Answer</summary>

Check-then-act is not atomic: two callers can both see the room free. Move the check and the insert into one method, `try_reserve`, that holds the room's lock, and let `book` call that.

</details>

### 4. Two servers

Is your in-process lock enough?

<details>
<summary>Answer</summary>

No, it only protects one process. Enforce the invariant in the database (an exclusion constraint on `(room_id, daterange)`, or `SELECT ... FOR UPDATE` on the room row, or a version column with retry) and keep the lock only as a fast path.

</details>

### 5. Cancel arrives twice

<details>
<summary>Answer</summary>

Make `cancel` idempotent: if the reservation is already cancelled, return "nothing to do" without a second refund or notification.

</details>

### 6. Add overbooking

<details>
<summary>Answer</summary>

Move the capacity rule behind a strategy (`AvailabilityPolicy`): strict means zero overlaps per room; overbooking counts overlapping bookings per room **type** against `capacity * 1.05`. The room-level lock becomes a room-type-level lock.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[DateRange: The Half-Open Stay Value Object](/practice/code/stay-date-range/):** overlap, touches, intersection, value equality.
- **[Seasonal Rate Strategy](/practice/code/seasonal-rate-total/):** weekend and peak nights in integer cents.
- **[Capstone: Hotel with Strategy, Observer and Idempotent Cancel](/practice/code/hotel-capstone/):** search, re-checking book, observers, idempotent cancel.

More: the three-step [Hotel Booking](/practice/code/lld-hotel-booking-1/) ladder (rooms and dates, prices, refunds).

## What you'd say in two minutes

> "A hotel room is reserved for a date *range*, so the invariant is no overlap on the same room. I'd model `DateRange` as an immutable value object with half-open `[check_in, check_out)` and an `overlaps` check, `a.start < b.end and b.start < a.end`, which lets back-to-back stays through. `Room` owns its reservations and a lock, and `try_reserve` does check-and-insert inside it, so concurrent bookings for the same room are serialised while other rooms are untouched. `Hotel` finds candidate rooms, tries each, prices through an injected `RateStrategy`, and notifies `BookingObserver`s *after* releasing the lock. Search is advisory; booking re-checks. In a multi-node deployment I'd push the invariant into the database with an exclusion constraint and keep the in-process lock as an optimisation. Extension: a new price rule is a new strategy, a new channel is a new observer."

## Mini interview Q&A

<details>
<summary><strong>1. How do you detect overlapping date ranges? [BASIC]</strong></summary>

For half-open intervals, `A` and `B` overlap iff `A.start < B.end and B.start < A.end`. Back-to-back (`A.end == B.start`) does *not* overlap, which matches same-day checkout and check-in.

</details>

<details>
<summary><strong>2. Why lock the room rather than each date? [BASIC]</strong></summary>

The invariant belongs to the room; per-day locks need ordering to avoid deadlock and make all-or-nothing multi-night booking hard. One room lock makes check-and-insert atomic with no ordering problem.

</details>

<details>
<summary><strong>3. Where do Strategy and Observer apply here? [BASIC]</strong></summary>

Strategy for pricing (weekend, season, promo) and Observer for notifications (email, SMS, ledger). Both keep the booking path closed to modification when rules or channels change.

</details>

<details>
<summary><strong>4. Two servers handle bookings. Is your lock enough? [TRICKY]</strong></summary>

No, it only protects one process. Enforce the invariant in the database: an exclusion constraint on `(room_id, daterange)`, or a transaction with `SELECT ... FOR UPDATE` on the room row, or optimistic concurrency (a version column) with retry. Keep the in-process lock only as a fast path.

</details>

<details>
<summary><strong>5. A guest searched, waited 10 minutes, then booked. What happens? [SCENARIO]</strong></summary>

`book` re-validates inside the room's critical section, so it either succeeds or raises `RoomUnavailable`; the UI shows "someone just booked it, here are alternatives". Optionally add a short hold (TTL) at search or checkout time.

</details>

<details>
<summary><strong>6. How would you add overbooking (sell 105% of rooms)? [SCENARIO]</strong></summary>

Move the capacity rule behind a strategy (`AvailabilityPolicy`): strict means zero overlaps per room; overbook counts overlapping bookings per room **type** against `capacity * 1.05`. The room-level lock becomes a room-type-level lock.

</details>

<details>
<summary><strong>7. Cancel arrives twice (a network retry). [SCENARIO]</strong></summary>

Make cancel **idempotent**: if the reservation is already `CANCELLED`, return success without a second refund or notification. In the code, `release` returns `None` the second time, so observers are not called again.

</details>

<details>
<summary><strong>8. Why integer cents, and what about taxes? [TRICKY]</strong></summary>

Binary floats cannot represent most decimals exactly; summing nightly rates drifts. Use integer minor units (or `Decimal`) and apply rounding rules once, at a defined point (per night or on the total), and document it, because auditors will ask.

</details>

## Quiz

1. Why is `room.is_booked` the wrong model for a hotel?
   - A) It is too slow
   - B) It cannot represent partial date ranges
   - C) Python forbids booleans
   - D) It needs a lock
2. What is the overlap test for half-open ranges?
   - A) `a.start <= b.end and b.start <= a.end`
   - B) `a.start == b.start`
   - C) `a.start < b.end and b.start < a.end`
   - D) `a.end > b.end`
3. Why half-open `[check_in, check_out)`?
   - A) Back-to-back stays are legal
   - B) It is faster
   - C) It saves memory
   - D) Dates must be exclusive in Python
4. Where does the lock belong?
   - A) On every date
   - B) On the whole hotel only
   - C) On the guest
   - D) On the room
5. Why must `book` re-check after `search`?
   - A) Search is slow
   - B) Search results can be stale
   - C) Search is private
   - D) The UI needs it
6. When are observers notified?
   - A) After the state change, outside the lock
   - B) Inside the lock
   - C) Before saving
   - D) Never
7. What should an observer failure do to a confirmed booking?
   - A) Cancel it
   - B) Retry forever
   - C) Nothing: it is contained
   - D) Double-book
8. What enforces the invariant with many servers?
   - A) A bigger in-process lock
   - B) A Python decorator
   - C) A larger thread pool
   - D) A database exclusion constraint or optimistic version

<details>
<summary>Show Answer Key</summary>

1. **B**: ranges overlap only partially.
2. **C**: strict comparisons.
3. **A**: leaving and arriving the same day.
4. **D**: the aggregate owns the invariant.
5. **B**: search is advisory.
6. **A**: no I/O under the lock.
7. **C**: contained and counted.
8. **D**: the database holds it.

</details>

For more practice, take the full quiz set [Capstone: hotel reservation](/practice/quiz/lld-capstone-hotel-reservation/) (16 questions).

## Glossary

- **Value object:** an immutable object compared by value (`DateRange`).
- **Aggregate:** the object that owns an invariant (`Room`).
- **Half-open interval:** `[start, end)`, where `end` is not included.
- **TOCTOU:** time of check to time of use; checking and acting as separate steps.
- **Idempotent:** doing it twice has the same effect as doing it once.
- **Outbox:** a table of events a worker sends after the transaction commits.
- **Exclusion constraint:** a database rule that forbids overlapping ranges.

## One-page cheat sheet

> [!cheatsheet] Capstone: Hotel Reservation & Dynamic Rates — Master Cheat Sheet
> ### 1. Domain Model & Interval Invariant
> - **Core Invariant:** No two `CONFIRMED` bookings for the same room may overlap.
> - **Half-Open Intervals:** Model stays as `[check_in, check_out)` in a frozen `DateRange` value object; overlap is `a.in < b.out and b.in < a.out`.
> - **Exact Money:** Compute all nightly rates and totals in integer cents.
>
> ### 2. Locking, Strategies & Scaling
> - **Room-Level Lock:** Hold one lock per `Room`; `try_reserve()` performs overlap check + insert atomically.
> - **Advisory Search & Flow:** `search` (advisory) → `book` (re-check under room lock) → `price` (`RateStrategy`) → `notify` (`BookingObserver`, after unlock).
> - **Idempotent Cancel & Scale:** `release()` returns `None` if already cancelled. Across nodes, use DB exclusion constraints, `SELECT ... FOR UPDATE`, or optimistic versioning; extend via `AvailabilityPolicy` (overbooking) and `HoldService` (TTL).
>
> ### 3. Interview Verification Checklist
> - [ ] Lock by `Room` rather than global lot or individual calendar day
> - [ ] Use half-open `[check_in, check_out)` intervals so same-day turnover works
> - [ ] Dispatch `BookingObserver` notifications only *after* releasing the room lock
> - [ ] Say aloud: *"The invariant is (room, interval), so I lock the room, not the day."*

## Check yourself

> [!check]
> - I can write the half-open overlap test from memory
> - I can explain why the lock is per room
> - I can price a stay with an injected strategy in integer cents
> - I can contain an observer failure and make cancel idempotent
> - I can say what changes with more than one server
> - I can deliver the design in 45 minutes with named simplifications

## Go deeper on the site

- [Movie Ticket Booking](../16-movie-ticket-booking/README.md): holds and expiry
- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): locks and aggregates
- [LLD Interview Playbook](../21-lld-interview-playbook/README.md): the 45-minute protocol

## Further reading

- [PostgreSQL: range types and exclusion constraints](https://www.postgresql.org/docs/current/rangetypes.html#RANGETYPES-CONSTRAINT)
- [Martin Fowler: Value Object](https://martinfowler.com/bliki/ValueObject.html)
- [Python `threading` documentation](https://docs.python.org/3/library/threading.html)

## Summary

- **Lock the invariant boundary:** Because no two `CONFIRMED` bookings for the same room can overlap, lock per `Room` and make overlap check + insert one atomic `try_reserve()` step.
- **Half-open `DateRange` & cents:** Use immutable `[check_in, check_out)` intervals (`a.in < b.out and b.in < a.out`) for clean checkout/check-in turnover and integer cents for dynamic `RateStrategy` pricing.
- **Advisory search, idempotent cancel:** Treat availability search as a hint, re-check inside `book()`, notify `BookingObserver`s after unlock, and make `cancel()` idempotent.
- **Production path:** Backstop single-process room locks with PostgreSQL range exclusion constraints, `FOR UPDATE`, or optimistic versions across nodes.

## Next

**[23 · Supply Chain Platform](../23-supply-chain-platform/README.md)**: a multi-subsystem capstone: inventory, allocation across warehouses, purchase orders, and a shipment state machine.
