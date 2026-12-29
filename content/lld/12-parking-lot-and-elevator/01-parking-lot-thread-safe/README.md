> **Track:** [12 · Parking Lot & Elevator](../README.md) · **Part 1 of 2**

# 12.1 · Thread-Safe Parking Lot

<!-- hero: lld -->
**Low-Level Design · Lecture 12.1 · 60 minutes** · Prerequisites: [10 · Concurrency-Safe Design](../../10-concurrency-safe-design/README.md) (check-then-act, lock placement) and [11 · Requirements to Class Diagrams](../../11-requirements-to-class-diagrams/README.md).

> [!sixty]
> 1. **Two gates, one spot left** is a check-then-act race. The fix is not a lock around `occupy`; it is making **find and take one atomic step**: `Level.try_reserve`.
> 2. **One lock per level.** One lock for the whole lot makes every gate wait for every other; one per spot needs lock ordering. Per level, two gates only contend when they want the same level.
> 3. **A spot has no `occupied` flag.** Occupancy lives in the level, behind its lock, so there is exactly one door to change it.
> 4. **Strategies propose, the level decides.** Allocation returns an *order of levels* (a hint from racy counts); `try_reserve` is the authority. Pricing is a second strategy with an injected clock.
> 5. **Tickets are single-use and slow work leaves the lock.** Removing the ticket first makes a double exit fail cleanly; signage updates go through a queue, never inside a lock.

## Roadmap

*"Design a multi-level parking lot with several entry gates."* It is the most common LLD prompt because it hides the whole concurrency story in a small domain: shared spots, parallel gates, swappable rules (which level, what price) and one slow side effect (the signage). This lecture builds it by hand with small runnable models first, then shows the full threaded code in Python and C#.

After this lecture you will be able to:

- show the two-gates race and fix it with an atomic find-and-take
- put the lock in the level and justify not putting it in the lot or the spot
- keep occupancy out of `Spot` and say why
- separate "which level first" (a hint) from "which spot" (a decision)
- make exit idempotent and roll back a plate claim when the lot is full
- keep I/O out of every critical section

> [!key] **Make find-and-take one step inside the class that owns the spots, shard the lock by level, and let strategies only propose.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `ParkingLot → Level → Spot` and mark where each lock lives. PDF: [Parking Lot & Elevator case study](/notes/lld-study-pack/lld-case-12-parking-lot-and-elevator.pdf). More hands-on: [Parking Lot, Step 1: Spots and Fees](/practice/code/lld-parking-lot-1/).

## A puzzle: two gates, one spot

A level has one free spot. Gate A and gate B each run `is_free()` and then `occupy()`. The scheduler interleaves them as: A checks, B checks, A occupies, B occupies. How many cars end up in the spot?

```python
occupied_by = []


def is_free():
    return not occupied_by


a_sees = is_free()                 # gate A checks
b_sees = is_free()                 # gate B checks
if a_sees:
    occupied_by.append("car A")    # gate A occupies
if b_sees:
    occupied_by.append("car B")    # gate B occupies
print(occupied_by)
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
['car A', 'car B']
```

**Two cars, one spot.** Each check was true when it ran, and each act was based on a stale check. Wrapping `occupy` in a lock does not help, because the *check* is outside it. The fix has to make the search and the occupy a single operation.

</details>

## When this shows up in an interview

| They say | They are checking |
| :--- | :--- |
| "Two cars arrive at the same time, one spot left." | Check-then-act: where is your lock? |
| "How do you choose which spot?" | Strategy, not an `if/else` ladder |
| "Pricing changes on weekends." | Open/Closed: new pricing is a new class |
| "What if the signage display is slow?" | Never do I/O while holding a lock |
| "The same ticket is scanned twice." | Idempotent exit |

**The smell:** a single `synchronized` method on `ParkingLot` that does everything.

```mermaid
flowchart TD
  G["Gate 1 and Gate 2"] --> Lot["ParkingLot"]
  Lot --> Alloc["Level order strategy"]
  Alloc --> L1["Level 1: own lock"]
  Alloc --> L2["Level 2: own lock"]
  Lot -.->|event| Sign["Signage worker"]
```

## Step 1: requirements and entities

### By hand

1. Several levels; spots in three sizes (motorcycle, compact, large). A vehicle may use any spot **at least as big** as it needs.
2. Several gates run in parallel; no spot may be double-assigned.
3. Entry issues a ticket; exit takes the ticket and returns a fee.
4. Allocation order and pricing are swappable.
5. **Out of scope (say it):** payment gateway, reservations, EV charging, plate recognition.

| Noun | Decision |
| :--- | :--- |
| `Vehicle` | Value object: plate and the minimum spot size it needs |
| `Spot` | Immutable identity (id, size, level). **Occupancy is not stored on it** |
| `Level` | Aggregate: owns its spots and **its own lock** |
| `Ticket` | Immutable: id, vehicle, spot, entry time |
| `ParkingLot` | Orchestrator: picks the level order, issues and redeems tickets |
| `LevelOrderStrategy`, `PricingStrategy` | Strategies |
| `Gate`, `Attendant`, `Payment` | Dropped: not needed for the core |

| Method | Contract |
| :--- | :--- |
| `Level.try_reserve(vehicle)` | **Atomic** best-fit find and take; `None` if nothing fits |
| `Level.release(spot)` | `False` if the spot was not occupied (double exit) |
| `ParkingLot.park(vehicle)` | Reject a duplicate plate; try levels in strategy order; raise `LotFull` |
| `ParkingLot.exit(ticket)` | Remove the ticket **atomically**, release the spot, price it |

## Step 2: the level reserves atomically

### By hand

Per size, keep a list of free spots. To reserve for a vehicle that needs size `n`, look at sizes `n, n+1, ...` and take the first free spot you find. Smallest first is **best fit**: it saves large spots for large vehicles.

### Step 1: find and take in one method

```python
class Level:
    def __init__(self, free_by_size):
        self.free = {size: list(ids) for size, ids in free_by_size.items()}

    def try_reserve(self, need):
        # in real code the whole method body sits inside `with self._lock:`
        for size in sorted(self.free):
            if size >= need and self.free[size]:
                return self.free[size].pop(0)
        return None


level = Level({1: ["m1"], 2: ["c1", "c2"], 3: ["L1"]})
print(level.try_reserve(1), level.try_reserve(1), level.try_reserve(2), level.try_reserve(2))
print(level.try_reserve(2), level.try_reserve(3), level.try_reserve(3))
```

```text
m1 c1 c2 L1
None None None
```

The first motorcycle took the motorcycle spot, the second overflowed into a compact, then compacts ran out and a car had to take the large spot, and finally nothing fits and the answer is `None`. Two gates calling `try_reserve` on the same level can never get the same spot, because there is no gap between "found it" and "took it". You build this in the editor below.

## Step 3: where does the lock live?

| Option | Verdict |
| :--- | :--- |
| One lock on `ParkingLot` | Correct, but every gate waits for every other. Fine for a take-home, wrong for "multiple gates" |
| **One lock per `Level`** | Two gates contend only when they target the same level, and `reserve` takes microseconds. **This is the answer** |
| One lock per `Spot` | Needs lock ordering when scanning; scanning unlocked brings the race back. Over-engineered |
| Lock-free counter | Works for "count only" lots; falls apart once sizes and best fit matter |

```text
BROKEN                              FIXED
thread A: spot.is_free() -> True    with level.lock:
thread B: spot.is_free() -> True        spot = find_best_fit(vehicle)
thread A: spot.occupy(carA)             mark_occupied(spot, vehicle)
thread B: spot.occupy(carB)  <-- same spot, two cars
```

**Why `Spot` has no `occupied` field:** if occupancy lived on the spot, any code holding a `Spot` could flip it without the level's lock. Keeping state in the `Level` means there is exactly one door to change it.

## Step 4: the strategy proposes, the level decides

The allocation strategy returns an **ordering of levels**, not a spot. To decide it has to read free counts, and those reads are stale the moment they are made. So the strategy only proposes, and `try_reserve` is the authority: if the first level filled up in between, the lot simply tries the next.

### Step 1: a stale hint costs nothing

```python
free = {1: 3, 2: 5, 3: 4}


def least_loaded(counts):
    return sorted(counts, key=lambda lv: (-counts[lv], lv))


order = least_loaded(free)           # the hint: level 2 has the most room
free[2] = 0                          # meanwhile two gates fill level 2
chosen = None
for level in order:
    if free[level] > 0:              # try_reserve is the authority
        free[level] -= 1
        chosen = level
        break
print(order, chosen, free)
```

```text
[2, 3, 1] 3 {1: 3, 2: 0, 3: 3}
```

The hint said level 2, but level 2 was full by the time the car got there, so the lot moved on to level 3 and nothing broke. If the strategy had *picked the spot* from the same stale read, you would have a double booking. Never let a strategy mutate or pick on live state.

## Step 5: tickets, plates and an idempotent exit

### By hand

Two traps live in `park` and `exit`. (1) The plate is claimed **before** the search, so the same plate cannot enter twice, and the claim must be **rolled back** if the lot is full, or every turned-away car is locked out. (2) Exit must remove the ticket **first**, so a second scan finds nothing and cannot free a spot that has since been given to someone else.

### Step 1: rollback and single-use

```python
class Lot:
    def __init__(self, spots):
        self.free, self.inside, self.tickets, self.n = list(spots), set(), {}, 0

    def park(self, plate):
        if plate in self.inside:
            raise ValueError("already parked")
        self.inside.add(plate)                       # claim first
        try:
            if not self.free:
                raise ValueError("lot full")
            self.n += 1
            self.tickets[self.n] = (plate, self.free.pop(0))
            return self.n
        except ValueError:
            self.inside.discard(plate)               # roll the claim back
            raise

    def exit(self, ticket):
        entry = self.tickets.pop(ticket, None)       # remove the ticket first
        if entry is None:
            raise ValueError("bad ticket")
        self.inside.discard(entry[0])
        self.free.append(entry[1])


lot = Lot(["s1"])
print(lot.park("A"))
for plate in ("B", "A"):
    try:
        lot.park(plate)
    except ValueError as e:
        print(plate, "->", e)
lot.exit(1)
try:
    lot.exit(1)
except ValueError as e:
    print("second exit ->", e)
print(lot.park("B"), lot.free)
```

```text
1
B -> lot full
A -> already parked
second exit -> bad ticket
2 []
```

`B` was turned away because the lot was full, yet could park later (the claim was rolled back). `A` could not enter twice. The second `exit(1)` failed instead of adding `s1` to the free list a second time, and after the exit `B` could park again (ticket 2, free list now empty).

## Step 6: never do I/O under a lock

Signage updates, database writes and notifications happen **after** the lock is released, ideally through a queue that a separate worker drains. The lot publishes a small `SpotEvent` and moves on. The war story below is exactly this mistake.

## Step 7: the full threaded code

````carousel
```python
from __future__ import annotations

import queue
import threading
import uuid
from abc import ABC, abstractmethod
from collections import deque
from dataclasses import dataclass
from datetime import datetime, timezone
from enum import IntEnum
from math import ceil
from typing import Callable, Optional


class SpotType(IntEnum):          # IntEnum: iteration order == size order
    MOTORCYCLE = 1
    COMPACT = 2
    LARGE = 3


@dataclass(frozen=True)
class Vehicle:
    plate: str
    min_spot: SpotType            # smallest spot this vehicle fits in


@dataclass(frozen=True)
class Spot:
    id: str
    type: SpotType
    level: int                    # NOTE: no "occupied" flag here. Level owns occupancy.


@dataclass(frozen=True)
class Ticket:
    id: str
    vehicle: Vehicle
    spot: Spot
    entry_time: datetime


class LotFullError(Exception): ...
class InvalidTicketError(Exception): ...
class AlreadyParkedError(Exception): ...


class Level:
    """One lock, one level. Reserve = find + take in a single critical section."""

    def __init__(self, number: int, counts: dict[SpotType, int]) -> None:
        self.number = number
        self._lock = threading.Lock()
        self._free: dict[SpotType, deque[Spot]] = {t: deque() for t in SpotType}
        self._occupied: dict[str, Vehicle] = {}          # spot_id -> vehicle
        n = 0
        for spot_type, count in counts.items():
            for _ in range(count):
                n += 1
                self._free[spot_type].append(Spot(f"L{number}-{n:02d}", spot_type, number))

    def try_reserve(self, v: Vehicle) -> Optional[Spot]:
        with self._lock:
            for spot_type in SpotType:                   # smallest first => best fit
                if spot_type >= v.min_spot and self._free[spot_type]:
                    spot = self._free[spot_type].popleft()
                    self._occupied[spot.id] = v
                    return spot
        return None

    def release(self, spot: Spot) -> bool:
        with self._lock:
            if self._occupied.pop(spot.id, None) is None:
                return False                             # double release, ignore safely
            self._free[spot.type].append(spot)
            return True

    def free_count(self) -> int:
        with self._lock:
            return sum(len(q) for q in self._free.values())


# ── Strategy 1: which level to try first ─────────────────────────────
class LevelOrderStrategy(ABC):
    @abstractmethod
    def order(self, levels: list[Level], v: Vehicle) -> list[Level]: ...


class LowestFloorFirst(LevelOrderStrategy):
    def order(self, levels: list[Level], v: Vehicle) -> list[Level]:
        return sorted(levels, key=lambda lv: lv.number)


class LeastLoadedFirst(LevelOrderStrategy):
    """Spreads load. free_count() is a racy hint; try_reserve() is the authority."""

    def order(self, levels: list[Level], v: Vehicle) -> list[Level]:
        return sorted(levels, key=lambda lv: -lv.free_count())


# ── Strategy 2: pricing ──────────────────────────────────────────────
class PricingStrategy(ABC):
    @abstractmethod
    def fee_cents(self, ticket: Ticket, exit_time: datetime) -> int: ...


class HourlyPricing(PricingStrategy):
    RATE = {SpotType.MOTORCYCLE: 100, SpotType.COMPACT: 300, SpotType.LARGE: 600}

    def fee_cents(self, ticket: Ticket, exit_time: datetime) -> int:
        seconds = (exit_time - ticket.entry_time).total_seconds()
        hours = max(1, ceil(seconds / 3600))             # minimum one hour
        return hours * self.RATE[ticket.spot.type]


@dataclass(frozen=True)
class SpotEvent:
    level: int
    free: int


class ParkingLot:
    def __init__(
        self,
        levels: list[Level],
        allocation: LevelOrderStrategy,
        pricing: PricingStrategy,
        clock: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
    ) -> None:
        self._levels = levels
        self._by_number = {lv.number: lv for lv in levels}
        self._allocation = allocation
        self._pricing = pricing
        self._clock = clock
        self._book_lock = threading.Lock()               # tiny: dict ops only, no I/O inside
        self._tickets: dict[str, Ticket] = {}
        self._inside: set[str] = set()                   # plates currently parked
        self.events: "queue.SimpleQueue[SpotEvent]" = queue.SimpleQueue()  # signage reads this

    def park(self, v: Vehicle) -> Ticket:
        with self._book_lock:
            if v.plate in self._inside:
                raise AlreadyParkedError(v.plate)
            self._inside.add(v.plate)
        try:
            for level in self._allocation.order(self._levels, v):
                spot = level.try_reserve(v)              # atomic find + take
                if spot is None:
                    continue                             # level filled up meanwhile; try next
                ticket = Ticket(uuid.uuid4().hex[:8], v, spot, self._clock())
                with self._book_lock:
                    self._tickets[ticket.id] = ticket
                self.events.put(SpotEvent(level.number, level.free_count()))  # non-blocking
                return ticket
            raise LotFullError(f"no spot for {v.plate}")
        except BaseException:
            with self._book_lock:
                self._inside.discard(v.plate)            # roll back the plate claim
            raise

    def exit(self, ticket_id: str) -> int:
        with self._book_lock:
            ticket = self._tickets.pop(ticket_id, None)  # atomic: only one caller wins
            if ticket is None:
                raise InvalidTicketError(ticket_id)
            self._inside.discard(ticket.vehicle.plate)
        level = self._by_number[ticket.spot.level]
        level.release(ticket.spot)
        self.events.put(SpotEvent(level.number, level.free_count()))
        return self._pricing.fee_cents(ticket, self._clock())


if __name__ == "__main__":
    # 2 levels x 25 compact spots = 50 spots. 100 cars arrive "at once".
    lot = ParkingLot(
        [Level(1, {SpotType.COMPACT: 25}), Level(2, {SpotType.COMPACT: 25})],
        LowestFloorFirst(),
        HourlyPricing(),
    )
    tickets: list[Ticket] = []
    full = 0
    guard = threading.Lock()

    def arrive(i: int) -> None:
        global full
        try:
            t = lot.park(Vehicle(f"CAR-{i}", SpotType.COMPACT))
            with guard:
                tickets.append(t)
        except LotFullError:
            with guard:
                full += 1

    threads = [threading.Thread(target=arrive, args=(i,)) for i in range(100)]
    for t in threads: t.start()
    for t in threads: t.join()

    spots = [t.spot.id for t in tickets]
    print("parked:", len(tickets), "| turned away:", full, "| unique spots:", len(set(spots)))
    assert len(tickets) == 50 and full == 50 and len(set(spots)) == 50

    fee = lot.exit(tickets[0].id)
    print("fee cents:", fee)                              # 300 (minimum 1 hour, compact)
    try:
        lot.exit(tickets[0].id)
    except InvalidTicketError:
        print("second exit rejected")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Channels;

public enum SpotType { Motorcycle = 1, Compact = 2, Large = 3 }

public sealed record Vehicle(string Plate, SpotType MinSpot);
public sealed record Spot(string Id, SpotType Type, int Level);   // occupancy lives in Level
public sealed record Ticket(string Id, Vehicle Vehicle, Spot Spot, DateTimeOffset EntryTime);
public sealed record SpotEvent(int Level, int Free);

public sealed class LotFullException : Exception { public LotFullException(string m) : base(m) { } }

public sealed class Level
{
    private static readonly SpotType[] BySize = { SpotType.Motorcycle, SpotType.Compact, SpotType.Large };

    private readonly object _gate = new();                  // one lock, one level
    private readonly Dictionary<SpotType, Queue<Spot>> _free = BySize.ToDictionary(t => t, _ => new Queue<Spot>());
    private readonly Dictionary<string, Vehicle> _occupied = new();

    public int Number { get; }

    public Level(int number, IReadOnlyDictionary<SpotType, int> counts)
    {
        Number = number;
        int n = 0;
        foreach (var (type, count) in counts)
            for (int i = 0; i < count; i++)
                _free[type].Enqueue(new Spot($"L{number}-{++n:00}", type, number));
    }

    public Spot? TryReserve(Vehicle v)
    {
        lock (_gate)                                         // find + take, atomically
        {
            foreach (var type in BySize)                     // smallest first => best fit
            {
                if (type >= v.MinSpot && _free[type].Count > 0)
                {
                    var spot = _free[type].Dequeue();
                    _occupied[spot.Id] = v;
                    return spot;
                }
            }
            return null;
        }
    }

    public bool Release(Spot spot)
    {
        lock (_gate)
        {
            if (!_occupied.Remove(spot.Id)) return false;    // double release is a no-op
            _free[spot.Type].Enqueue(spot);
            return true;
        }
    }

    public int FreeCount() { lock (_gate) return _free.Values.Sum(q => q.Count); }
}

public interface ILevelOrderStrategy
{
    IEnumerable<Level> Order(IReadOnlyList<Level> levels, Vehicle v);
}

public sealed class LowestFloorFirst : ILevelOrderStrategy
{
    public IEnumerable<Level> Order(IReadOnlyList<Level> levels, Vehicle v) => levels.OrderBy(l => l.Number);
}

public sealed class LeastLoadedFirst : ILevelOrderStrategy      // FreeCount is a hint; TryReserve is the authority
{
    public IEnumerable<Level> Order(IReadOnlyList<Level> levels, Vehicle v) => levels.OrderByDescending(l => l.FreeCount());
}

public interface IPricingStrategy { long FeeCents(Ticket t, DateTimeOffset exit); }

public sealed class HourlyPricing : IPricingStrategy
{
    public long FeeCents(Ticket t, DateTimeOffset exit)
    {
        var hours = Math.Max(1, (long)Math.Ceiling((exit - t.EntryTime).TotalHours));
        long rate = t.Spot.Type switch { SpotType.Motorcycle => 100, SpotType.Compact => 300, _ => 600 };
        return hours * rate;
    }
}

public sealed class ParkingLot
{
    private readonly IReadOnlyList<Level> _levels;
    private readonly Dictionary<int, Level> _byNumber;
    private readonly ILevelOrderStrategy _allocation;
    private readonly IPricingStrategy _pricing;
    private readonly Func<DateTimeOffset> _clock;
    private readonly ConcurrentDictionary<string, Ticket> _tickets = new();
    private readonly ConcurrentDictionary<string, byte> _inside = new();      // plates currently parked
    private readonly Channel<SpotEvent> _events = Channel.CreateUnbounded<SpotEvent>();

    public ChannelReader<SpotEvent> Events => _events.Reader;                  // signage worker reads this

    public ParkingLot(IReadOnlyList<Level> levels, ILevelOrderStrategy allocation,
                      IPricingStrategy pricing, Func<DateTimeOffset>? clock = null)
    {
        _levels = levels;
        _byNumber = levels.ToDictionary(l => l.Number);
        _allocation = allocation;
        _pricing = pricing;
        _clock = clock ?? (() => DateTimeOffset.UtcNow);
    }

    public Ticket Park(Vehicle v)
    {
        if (!_inside.TryAdd(v.Plate, 0)) throw new InvalidOperationException($"{v.Plate} already inside");
        try
        {
            foreach (var level in _allocation.Order(_levels, v))
            {
                var spot = level.TryReserve(v);                                // atomic find + take
                if (spot is null) continue;                                    // filled meanwhile; next level
                var ticket = new Ticket(Guid.NewGuid().ToString("N")[..8], v, spot, _clock());
                _tickets[ticket.Id] = ticket;
                _events.Writer.TryWrite(new SpotEvent(level.Number, level.FreeCount()));  // never blocks
                return ticket;
            }
            throw new LotFullException($"no spot for {v.Plate}");
        }
        catch
        {
            _inside.TryRemove(v.Plate, out _);                                 // roll back plate claim
            throw;
        }
    }

    public long Exit(string ticketId)
    {
        if (!_tickets.TryRemove(ticketId, out var ticket))                     // only one caller wins
            throw new KeyNotFoundException("invalid or already-used ticket");
        _inside.TryRemove(ticket.Vehicle.Plate, out _);
        var level = _byNumber[ticket.Spot.Level];
        level.Release(ticket.Spot);
        _events.Writer.TryWrite(new SpotEvent(level.Number, level.FreeCount()));
        return _pricing.FeeCents(ticket, _clock());
    }
}
```
````

Run the Python slide on a real machine: 100 threads race for 50 spots, and you always get exactly 50 tickets, 50 rejections and 50 distinct spots.

**Edges to name**

| Edge | What to say |
| :--- | :--- |
| Spot sizes with fallback | A motorcycle in a large spot wastes capacity: best fit is the mitigation. Smaller spots are never allowed |
| Same plate twice | The plate claim must be atomic with parking, and rolled back when the lot is full |
| Spot stuck occupied | Sensors fail: an admin `force_release` with an audit log |
| Clock | Inject it. Fee tests with a real `sleep` are flaky |
| Fees | Integer cents, never floats |
| Re-entrant claim | Skip the rollback and a full lot locks out every car it turned away |

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| "Single-threaded, 30 minutes" | One class without locks; **name** the lock you would add and where |
| One vehicle size, one level | A counter and a set: no `Level`, no strategies |
| One pricing rule that never changes | A function, not a `Strategy` hierarchy |

## Which tool?

| You see | Do this |
| :--- | :--- |
| Two gates, last spot | Atomic `try_reserve` in the level |
| "Which level first?" | A strategy returning an order (a hint) |
| "Price depends on the day" | A pricing strategy and an injected clock |
| A ticket scanned twice | Remove the ticket first; release checks occupancy |
| A slow display | An event queue and a worker |

## A recipe

```mermaid
flowchart TD
  A["Clarify sizes, gates, out of scope"] --> B["Spot immutable, Level owns state"]
  B --> C["try_reserve: find and take"]
  C --> D["Strategies propose order and price"]
  D --> E["Ticket removed first on exit"]
  E --> F["Events via a queue"]
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| `synchronized` on the whole lot | Serialises every gate | Shard by level |
| `is_free()` then `occupy()` | Check-then-act | One atomic `try_reserve` |
| An occupancy flag on `Spot` | Anyone can flip it without the lock | State lives in the level |
| I/O under a lock | The airport outage below | Queue it |
| A strategy that picks the spot | Stale by the time you act | Strategy proposes, the level decides |
| Float money | Rounding errors | Integer cents |
| `datetime.now()` inside pricing | Untestable | Inject a clock |

> [!pitfall] **War story.** A six-level airport garage guarded entry with **one global mutex** on `ParkingManager`, and inside the lock it also called the floor-signage hardware over RPC. During a holiday peak one signage call stalled for 5 seconds. 300 gate requests queued behind the lock, the barrier timeout (3 seconds) tripped, and cars backed up onto the highway for almost an hour. **Fix:** reserve under a per-level lock for microseconds; publish a `SpotEvent` to a queue that a signage worker drains; add a fail-open mode that issues paper tickets if the engine stops responding.

## Real-world examples

- **Airport and mall garages:** per-level counters, an event feed to signs, ticket scanners that retry.
- **Cloud capacity allocation:** best-fit placement of a small request into the smallest block that fits.
- **Ticket and seat booking:** the same atomic find-and-take ([16 · Movie Ticket Booking](../../16-movie-ticket-booking/README.md)).
- **Connection pools:** a bounded set of resources, acquired atomically.

## Practice

Try each item before opening the answer.

### 1. By hand

A level has spots `{1: 1, 2: 1}`. Three motorcycles arrive. Which spots do they get, in order?

<details>
<summary>Answer</summary>

The first takes the motorcycle spot (best fit), the second overflows into the compact spot, and the third gets **nothing** (`None`): it is turned away, never put into a spot too small for it.

</details>

### 2. Predict the output

```python
free = {1: [], 2: ["c1"], 3: ["L1"]}


def reserve(need):
    for size in (1, 2, 3):
        if size >= need and free[size]:
            return free[size].pop(0)


print(reserve(1), reserve(1), reserve(1))
```

<details>
<summary>Answer</summary>

```text
c1 L1 None
```

There is no motorcycle spot, so the first motorcycle takes the compact spot, the second takes the large spot, and the third finds nothing (`None`).

</details>

### 3. Find the bug

```python
free = []
taken = {"s1"}


def release(spot):
    free.append(spot)
    taken.discard(spot)


release("s1")
release("s1")
print(free)
```

What does it print, and what is wrong?

<details>
<summary>Answer</summary>

```text
['s1', 's1']
```

The spot is in the free list **twice**, so two cars will later be given it. `release` must first check the spot is actually occupied and return `False` otherwise.

</details>

### 4. Where does the lock go?

Gate threads call `lot.park`. Someone adds one lock around the whole of `park`. Is it correct, and what is the cost?

<details>
<summary>Answer</summary>

It is correct, but every gate now waits for every other gate, even when they want different levels, and anything slow inside `park` (signage) stalls everyone. Move the lock into `Level.try_reserve` so only the same level contends, and keep I/O outside.

</details>

### 5. Strategy or state?

Pricing by hour versus pricing by time of day: strategy or state? And an elevator that is idle, moving or door-open?

<details>
<summary>Answer</summary>

Pricing is a **Strategy**: the caller or configuration picks the algorithm. The elevator is a **State**: its behaviour follows its own current condition and it moves itself to the next state ([12.2](../02-elevator-state-and-strategy/README.md)).

</details>

### 6. Why queue the signage update?

`try_reserve` succeeded and the sign must show 3 free spots. Why not call the sign inside `try_reserve`?

<details>
<summary>Answer</summary>

The lock would be held for the whole duration of a slow call, and every gate waiting for that level would stall. Publish an event after the lock is released; a worker updates the sign, and a stale sign is acceptable.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. They are deterministic models of the same shapes, so they run in the browser.

- **[Parking Level: Atomic Best-Fit Reserve](/practice/code/parking-level-best-fit/):** reserve the smallest fitting spot in one step; ignore a double release.
- **[Parking Lot: Tickets, Plates and Level Order](/practice/code/parking-lot-tickets/):** single-use tickets, plate claim rollback and a swappable level order.

More: [Parking Lot, Step 2: Swap the Pricing](/practice/code/lld-parking-lot-2/) and [Step 3: Choose the Spot](/practice/code/lld-parking-lot-3/).

## What you'd say in two minutes

> "Spots come in three sizes and gates run in parallel, so the danger is two gates taking the last spot. I model `Level` as an aggregate that owns its spots and its own lock; `try_reserve` finds the best-fit free spot and marks it occupied in one critical section, which removes the check-then-act race. `Spot` is immutable and has no occupied flag, so there is one door to change state. A strategy chooses which level to try first, but it only proposes an order from racy counts; the real decision is atomic inside the level, and the lot moves on if the level filled in between. Pricing is a second strategy with an injected clock and integer cents. Exit removes the ticket atomically, so a double scan cannot free someone else's spot, and the plate claim is rolled back if the lot is full. Anything slow, like signage, goes through a queue, never inside a lock."

## Mini interview Q&A

<details>
<summary><strong>1. Why lock per level, not per lot or per spot? [BASIC]</strong></summary>

Per-lot serialises every gate. Per-spot needs lock ordering when scanning, and an unlocked scan brings the race back. Per-level contends only when two cars target the same level, and the critical section is a few dictionary operations.

</details>

<details>
<summary><strong>2. What is the check-then-act race here? [BASIC]</strong></summary>

Two threads both see the last spot free and both occupy it. Fix: make "find free spot" and "mark occupied" one method under one lock.

</details>

<details>
<summary><strong>3. Why does the strategy return an order, not a spot? [BASIC]</strong></summary>

It has to read state that is stale by the time it acts. It proposes; the atomic `try_reserve` decides; the lot tries the next level if the first filled up.

</details>

<details>
<summary><strong>4. Add EV discounts. [SCENARIO]</strong></summary>

A new `EvPricing` wrapping `HourlyPricing` (a decorator over a strategy), with the charging session passed via the ticket or a lookup. `ParkingLot` does not change.

</details>

<details>
<summary><strong>5. Two gates, one spot, same millisecond. [SCENARIO]</strong></summary>

Both call `try_reserve` on the same level. One takes the lock, takes the spot and releases; the other finds nothing and returns `None`, so the lot tries the next level and, if none, raises `LotFull`. My test: 100 threads, 50 spots gives exactly 50 tickets, 50 rejections and 50 distinct spots.

</details>

<details>
<summary><strong>6. Exit is called twice (network retry). [TRICKY]</strong></summary>

Ticket removal is atomic, so only the first call finds the ticket. `release` also checks the spot was occupied and returns `False` otherwise: defence in depth.

</details>

<details>
<summary><strong>7. The lot is full; the same car tries again later. [TRICKY]</strong></summary>

It works only if the plate claim was rolled back when the first attempt failed. Skipping the rollback permanently locks out every turned-away car.

</details>

<details>
<summary><strong>8. Why integer cents? [BASIC]</strong></summary>

Floating point cannot represent most decimal fractions exactly; rounding errors accumulate. Integers (cents) are exact.

</details>

## Quiz

1. What is the check-then-act race in a parking lot?
   - A) Two gates both see the last spot free and both take it
   - B) A slow sign
   - C) A ticket printed twice
   - D) A full level
2. What fixes it?
   - A) A sleep
   - B) A lock around `occupy` only
   - C) Fewer gates
   - D) Making find-and-take one atomic step
3. Why one lock per level?
   - A) Python requires it
   - B) Gates only contend when they want the same level
   - C) It is the smallest possible lock
   - D) Levels are immutable
4. Why does `Spot` have no `occupied` field?
   - A) Spots are rare
   - B) Fields are slow
   - C) Anyone holding a spot could change it without the level's lock
   - D) It would not fit in a record
5. What does the level-order strategy return?
   - A) An ordering of levels, a hint
   - B) The exact spot
   - C) The price
   - D) A ticket
6. Why remove the ticket first on exit?
   - A) To save memory
   - B) A second scan finds nothing and cannot free a re-assigned spot
   - C) To print a receipt
   - D) Tickets are heavy
7. Why roll back the plate claim when the lot is full?
   - A) Otherwise every turned-away car is locked out forever
   - B) It is faster
   - C) To free memory
   - D) The interviewer asks for it
8. Why publish signage updates to a queue?
   - A) Queues are faster than locks
   - B) To avoid holding a lock during slow I/O
   - C) Signs need threads
   - D) To count tickets

<details>
<summary>Show Answer Key</summary>

1. **A**: two stale checks.
2. **D**: the search and the take are one operation.
3. **B**: contention only on the same level.
4. **C**: one door to change state.
5. **A**: the level decides atomically.
6. **B**: exit is idempotent.
7. **A**: a failed park must not leave a claim.
8. **B**: never do I/O under a lock.

</details>

For more practice, take the full quiz set [Thread-safe parking lot](/practice/quiz/lld-thread-safe-parking-lot/) (16 questions).

## Glossary

- **Check-then-act:** testing a condition and acting on it as two steps.
- **Aggregate:** a cluster of objects with one owner that enforces their invariants.
- **Best fit:** the smallest free spot that is large enough.
- **Strategy:** a swappable algorithm chosen by the caller or configuration.
- **Idempotent:** doing it twice has the same effect as once.
- **Plate claim:** marking a plate as inside before the search, so it cannot enter twice.
- **Event queue:** a buffer that lets slow consumers follow without blocking the producer.

## One-page cheat sheet

> [!cheatsheet] Thread-Safe Parking Lot — Master Cheat Sheet
> ### 1. Concurrency & Ownership
> - **Atomic Find-and-Take:** Replace `is_free()` + `occupy()` with `Level.try_reserve()` inside the `Level` that owns the spots.
> - **Lock Granularity:** One lock per `Level` (not lot-wide, not per spot); `Spot` carries no `occupied` flag.
> - **Non-Blocking Side Effects:** Push signage/display updates through an event queue—never perform I/O under a lock.
>
> ### 2. Strategies, Tickets & Rollback
> - **Strategies Propose, Level Decides:** Level-selection strategy returns an ordered hint; pricing is a second strategy with an injected clock and integer cents.
> - **Idempotent Exit & Plate Claims:** Remove the ticket first on exit (`release()` returns `False` if already free); claim the plate before searching and roll back on `LotFull`.
>
> ### 3. Interview Verification Checklist
> - [ ] Verify find-and-take is a single locked step on `Level`
> - [ ] Confirm `Spot` has no mutable `occupied` state exposed outside `Level`
> - [ ] Ensure failed reservations roll back plate claims cleanly
> - [ ] Say aloud: *"Find-and-take is one step, and the owner of the data holds the lock."*

## Check yourself

> [!check]
> - I can show the two-gates race and fix it with an atomic find-and-take
> - I can justify one lock per level
> - I can say why `Spot` has no occupied flag
> - I can separate a strategy's hint from the level's decision
> - I can make exit idempotent and roll back a plate claim
> - I can keep I/O out of every critical section

## Go deeper on the site

- [Concurrency-Safe Design](../../10-concurrency-safe-design/README.md): the races and locks used here
- [Requirements to Class Diagrams](../../11-requirements-to-class-diagrams/README.md): the seven steps behind the entity table
- [12.2 · Elevator System](../02-elevator-state-and-strategy/README.md): the next lesson
- [Movie Ticket Booking](../../16-movie-ticket-booking/README.md): the same find-and-take for seats

## Further reading

- [Python docs: threading](https://docs.python.org/3/library/threading.html)
- [Microsoft Learn: lock statement](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/lock)
- [Refactoring Guru: Strategy](https://refactoring.guru/design-patterns/strategy)

## Summary

- **Atomic reservation:** Eliminate the two-gates check-then-act race by combining spot lookup and occupation into `Level.try_reserve()`.
- **Sharded locking:** Hold one lock per `Level` and keep occupancy state inside `Level` (never on `Spot`) so gates only contend on the same floor.
- **Hints vs. authority:** Let allocation strategies propose an ordered list of levels while `Level` remains the sole authority that commits a spot.
- **Safe lifecycles:** Claim license plates before searching (rolling back on `LotFull`), pop tickets first for idempotent exits, use integer cents for fees, and push signage I/O off-lock via an event queue.

## Next

**[12.2 · Elevator System (State + Strategy) & Interview Prep](../02-elevator-state-and-strategy/README.md)**: the car as a state machine and dispatch as a strategy.
