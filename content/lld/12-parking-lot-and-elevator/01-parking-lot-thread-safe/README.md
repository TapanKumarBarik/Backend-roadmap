> **Track:** [12 · Parking Lot & Elevator](../README.md) · **Part 1 of 2**

# 12.1 · Thread-Safe Parking Lot

## 1. Interview pressure

*"Design a multi-level parking lot with multiple entry gates. Then — if we have time — an elevator system."*

What the interviewer is really probing:

| They say | They are checking |
| :--- | :--- |
| "Two cars arrive at the same time, one spot left." | Do you know check-then-act races? Where is your lock? |
| "How do you choose which spot?" | Strategy pattern, not an `if/else` ladder |
| "Pricing changes on weekends." | Open/Closed: new pricing = new class |
| "Elevator is idle, moving, or has its door open." | State pattern, not boolean flags |
| "Which elevator answers a hall call?" | Dispatch policy as a swappable Strategy |
| "What if the signage display is slow?" | Never do I/O while holding a lock |

**The smell:** a single `synchronized` method on `ParkingLot` that does everything, or an `Elevator` with `isMoving`, `isDoorOpen`, `isIdle` booleans that can contradict each other.

**Parking Lot Allocation**

```mermaid
flowchart TD
  Gate1["Gate 1"] --> Lot["ParkingLot<br/>park / exit"]
  Gate2["Gate 2"] --> Lot
  Lot --> Alloc["LevelOrderStrategy<br/>which level first"]
  Alloc --> L1["Level 1<br/>OWN LOCK"]
  Alloc --> L2["Level 2<br/>OWN LOCK"]
  L1 --> Free["free spots by size<br/>reserve = check + take"]
```

**Parking Exit & Signage**

```mermaid
flowchart TD
  Lot["ParkingLot"] --> Price["PricingStrategy<br/>fee on exit"]
  Lot -.->|"non-blocking event"| Sign["Signage worker"]
```

**Elevator Bank Architecture**

```mermaid
flowchart TD
  Hall["Hall call: floor + direction"] --> Ctl["ElevatorController"]
  Ctl --> Disp["DispatchStrategy<br/>which car"]
  Disp --> CarA["Car A<br/>OWN LOCK"]
  Disp --> CarB["Car B<br/>OWN LOCK"]
  CarA --> St["CarState<br/>Idle / Moving / DoorOpen"]
```

---

## 2. Walkthrough — requirements → entities → methods

### Parking lot

**Requirements (ask these, then write them down)**

1. Multiple levels, spots of three sizes (motorcycle, compact, large). A vehicle may use any spot **at least as big** as it needs.
2. Several entry gates run in parallel; no spot may be double-assigned.
3. Entry issues a ticket; exit takes the ticket and returns a fee.
4. Allocation policy (lowest floor first vs. spread across floors) and pricing must be swappable.
5. Out of scope (say it): payment gateway, reservations, EV charging, license-plate recognition.

**Entities** (nouns → keep / drop)

| Noun | Decision |
| :--- | :--- |
| `Vehicle` | Value object: plate + minimum spot size it needs |
| `Spot` | Immutable identity (id, size, level). **Occupancy is not stored on it** — the level owns it, under the lock |
| `Level` | Aggregate: owns its spots and **its own lock** |
| `Ticket` | Immutable record: id, vehicle, spot, entry time |
| `ParkingLot` | Orchestrator: picks level order, issues/redeems tickets |
| `LevelOrderStrategy` | Strategy: which level to try first |
| `PricingStrategy` | Strategy: fee from ticket + exit time |
| `Gate`, `Attendant`, `Payment` | Dropped — not needed for the core |

**Methods**

| Method | Contract |
| :--- | :--- |
| `Level.try_reserve(vehicle) -> Spot \| None` | **Atomic** find-best-fit and mark occupied. Never "check" separately |
| `Level.release(spot) -> bool` | `False` if the spot was not occupied (double exit) |
| `ParkingLot.park(vehicle) -> Ticket` | Reject duplicate plate; try levels in strategy order; raise `LotFullError` |
| `ParkingLot.exit(ticket_id) -> fee` | Remove ticket **atomically** (second exit with the same ticket fails), release spot, price it |

### Elevator

**Requirements**

1. N cars, F floors. Hall call = (floor, direction). Cabin call = destination floor.
2. Each car serves stops in its current direction first, then reverses (SCAN / "LOOK" — what real elevators do).
3. Car behavior depends on whether it is idle, moving, or doors-open.
4. Dispatch policy is replaceable (nearest car, cost-based, zoned).
5. Out of scope: weight sensors, fire mode, express cars, door obstruction.

**Entities**

| Noun | Decision |
| :--- | :--- |
| `ElevatorCar` | Owns floor, stop set, current state, **its own lock** |
| `CarState` | State interface: `tick(car) -> next state`. Implementations: `Idle`, `Moving`, `DoorOpen` |
| `ElevatorController` | Receives hall calls, asks the strategy, forwards to a car |
| `DispatchStrategy` | Strategy: picks a car from **snapshots** |
| `CarSnapshot` | Immutable view (floor, heading, pending count) so strategy doesn't touch live cars |

**Methods:** `car.add_stop(floor)`, `car.tick()`, `car.snapshot()`, `controller.hall_call(floor, direction)`, `strategy.pick(snapshots, floor, direction)`.

---

## 3. The design decisions that matter (say these out loud)

### 3.1 Where does the lock live?

| Option | Verdict |
| :--- | :--- |
| One lock on `ParkingLot` | Correct but every gate waits on every other gate. Fine for a take-home, wrong for "multiple gates." |
| **One lock per `Level`** | Two gates only contend if they target the same level. Reserve is microseconds. **This is the answer.** |
| One lock per `Spot` | Needs lock ordering when scanning many spots; check-then-act returns if you scan unlocked. Over-engineered. |
| Lock-free (CAS on a counter) | Works for "count only" lots. Falls apart once spot sizes and best-fit matter. |

### 3.2 Check-then-act, concretely

```text
BROKEN                              FIXED
thread A: spot.is_free() -> True    with level.lock:
thread B: spot.is_free() -> True        spot = find_best_fit(vehicle)
thread A: spot.occupy(carA)             mark_occupied(spot, vehicle)
thread B: spot.occupy(carB)  <-- same spot, two cars
```

The fix is not "add a lock around `occupy`." It is: **make the search and the occupy one atomic operation.**

### 3.3 Strategy choosing a level vs reserving a spot

The strategy returns an **ordering of levels**, not a spot. Why: the strategy has to read state (free counts) to decide; if it also picked the spot, that read would be stale by the time you act. So: strategy proposes, `Level.try_reserve` decides atomically, and the lot just moves on to the next level if the first one filled up in between.

### 3.4 Never hold a lock while doing I/O

Signage updates, DB writes, and notifications happen **after** the lock is released, ideally through a queue. The war story (section 8) is exactly this mistake.

### 3.5 Idempotent exit

A ticket can be redeemed once. `tickets.pop(id)` under a tiny lock (or `TryRemove` on a concurrent map) makes a double exit fail cleanly instead of releasing a spot that has since been given to someone else.

### 3.6 Elevator: one lock per car, and the dispatcher never holds two

The controller takes **snapshots** (each acquires one car lock briefly, released immediately), runs the strategy on plain data, then calls `add_stop` on the winner (one lock). It never holds two car locks at once, so lock-ordering deadlock cannot happen. The snapshot can be stale — that is fine; dispatch is a best-effort hint and the car's own state machine is the source of truth.

---

## 4. Code — thread-safe parking lot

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

**Why `Spot` has no `occupied` field:** if occupancy lived on the spot, any code holding a `Spot` could flip it without the level lock. Keeping state in the `Level` means there is exactly one door to mutate it.

---



---

**Next:** [12.2 · Elevator System (State + Strategy) & Interview Prep](../02-elevator-state-and-strategy/README.md)
