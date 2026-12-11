> **Track:** [12 · Parking Lot & Elevator](../README.md) · **Part 2 of 2**

# 12.2 · Elevator System (State + Strategy) & Interview Prep

## 5. Code — elevator with State + Strategy

````carousel
```python
from __future__ import annotations

import threading
from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import IntEnum
from typing import Optional


class Direction(IntEnum):
    UP = 1
    DOWN = -1


# ── State: the car's behavior is its current state ───────────────────
class CarState(ABC):
    heading: Optional[Direction] = None

    @abstractmethod
    def tick(self, car: "ElevatorCar") -> "CarState":
        """Do one unit of work; return the NEXT state."""


class Idle(CarState):
    def tick(self, car: "ElevatorCar") -> CarState:
        if not car.stops:
            return self
        if car.floor in car.stops:
            return DoorOpen(Direction.UP)
        nearest = min(car.stops, key=lambda f: abs(f - car.floor))
        return Moving(Direction.UP if nearest > car.floor else Direction.DOWN)


class Moving(CarState):
    def __init__(self, direction: Direction) -> None:
        self.heading = direction

    def tick(self, car: "ElevatorCar") -> CarState:
        if not car.stops:
            return Idle()
        car.floor += int(self.heading)                   # one floor per tick
        return DoorOpen(self.heading) if car.floor in car.stops else self


class DoorOpen(CarState):
    def __init__(self, heading: Direction) -> None:
        self.heading = heading

    def tick(self, car: "ElevatorCar") -> CarState:
        car.stops.discard(car.floor)                     # door closes: this stop is served
        h = int(self.heading)
        ahead = any((f - car.floor) * h > 0 for f in car.stops)
        behind = any((f - car.floor) * h < 0 for f in car.stops)
        if ahead:
            return Moving(self.heading)                  # SCAN: keep going the same way
        if behind:
            return Moving(Direction(-h))                 # nothing ahead: reverse
        return Idle()


@dataclass(frozen=True)
class CarSnapshot:
    car_id: str
    floor: int
    heading: Optional[Direction]
    pending: int


class ElevatorCar:
    def __init__(self, car_id: str, lowest: int = 0, highest: int = 20, start: int = 0) -> None:
        self.id = car_id
        self.lowest, self.highest = lowest, highest
        self.floor = start
        self.stops: set[int] = set()
        self._state: CarState = Idle()
        self._lock = threading.Lock()                    # one lock per car

    def add_stop(self, floor: int) -> None:
        if not self.lowest <= floor <= self.highest:
            raise ValueError(f"floor {floor} out of range")
        with self._lock:
            self.stops.add(floor)

    def tick(self) -> str:
        with self._lock:
            self._state = self._state.tick(self)
            return type(self._state).__name__

    def snapshot(self) -> CarSnapshot:
        with self._lock:
            return CarSnapshot(self.id, self.floor, self._state.heading, len(self.stops))


# ── Strategy: which car answers a hall call ──────────────────────────
class DispatchStrategy(ABC):
    @abstractmethod
    def pick(self, cars: list[CarSnapshot], floor: int, direction: Direction) -> str: ...


class CostBasedDispatch(DispatchStrategy):
    def pick(self, cars: list[CarSnapshot], floor: int, direction: Direction) -> str:
        def cost(c: CarSnapshot) -> int:
            distance = abs(c.floor - floor)
            if c.heading is None:
                return distance                           # idle: just distance
            on_the_way = (floor - c.floor) * int(c.heading) >= 0 and c.heading == direction
            if on_the_way:
                return distance                           # will pass us going our way
            return distance + 2 * c.pending + 4           # must finish its run, maybe turn around
        return min(cars, key=cost).car_id                 # ties: first car (deterministic)


class ElevatorController:
    def __init__(self, cars: list[ElevatorCar], strategy: DispatchStrategy) -> None:
        self._cars = {c.id: c for c in cars}
        self._strategy = strategy

    def hall_call(self, floor: int, direction: Direction) -> str:
        snaps = [c.snapshot() for c in self._cars.values()]      # one car lock at a time
        winner = self._cars[self._strategy.pick(snaps, floor, direction)]
        winner.add_stop(floor)                                   # one car lock
        return winner.id

    def tick_all(self) -> None:
        for c in self._cars.values():
            c.tick()


if __name__ == "__main__":
    # SCAN trace: car at 4, requests 7, 3, 9, 1
    car = ElevatorCar("A", start=4)
    for f in (7, 3, 9, 1):
        car.add_stop(f)
    served = []
    while car.stops or car.snapshot().heading is not None:
        name = car.tick()
        if name == "DoorOpen":
            served.append(car.floor)
    print("service order:", served)                      # [3, 1, 7, 9]

    ctl = ElevatorController([ElevatorCar("A", start=0), ElevatorCar("B", start=10)], CostBasedDispatch())
    print("call at 9 going down ->", ctl.hall_call(9, Direction.DOWN))   # B is closer
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public enum Direction { Down = -1, Up = 1 }

public interface ICarState
{
    Direction? Heading { get; }
    ICarState Tick(ElevatorCar car);              // do one unit of work; return NEXT state
}

public sealed class Idle : ICarState
{
    public Direction? Heading => null;

    public ICarState Tick(ElevatorCar car)
    {
        if (car.Stops.Count == 0) return this;
        if (car.Stops.Contains(car.Floor)) return new DoorOpen(Direction.Up);
        var nearest = car.Stops.OrderBy(f => Math.Abs(f - car.Floor)).First();
        return new Moving(nearest > car.Floor ? Direction.Up : Direction.Down);
    }
}

public sealed class Moving : ICarState
{
    private readonly Direction _dir;
    public Moving(Direction dir) => _dir = dir;
    public Direction? Heading => _dir;

    public ICarState Tick(ElevatorCar car)
    {
        if (car.Stops.Count == 0) return new Idle();
        car.Floor += (int)_dir;                                   // one floor per tick
        return car.Stops.Contains(car.Floor) ? new DoorOpen(_dir) : this;
    }
}

public sealed class DoorOpen : ICarState
{
    private readonly Direction _dir;
    public DoorOpen(Direction dir) => _dir = dir;
    public Direction? Heading => _dir;

    public ICarState Tick(ElevatorCar car)
    {
        car.Stops.Remove(car.Floor);                              // door closes: stop served
        int h = (int)_dir;
        bool ahead = car.Stops.Any(f => (f - car.Floor) * h > 0);
        bool behind = car.Stops.Any(f => (f - car.Floor) * h < 0);
        if (ahead) return new Moving(_dir);                       // SCAN: keep going
        if (behind) return new Moving((Direction)(-h));           // reverse
        return new Idle();
    }
}

public sealed record CarSnapshot(string CarId, int Floor, Direction? Heading, int Pending);

public sealed class ElevatorCar
{
    private readonly object _gate = new();                        // one lock per car
    private ICarState _state = new Idle();
    private readonly int _lowest, _highest;

    public string Id { get; }
    public int Floor { get; internal set; }
    internal HashSet<int> Stops { get; } = new();                 // touched only inside _gate

    public ElevatorCar(string id, int lowest = 0, int highest = 20, int start = 0)
    {
        Id = id; _lowest = lowest; _highest = highest; Floor = start;
    }

    public void AddStop(int floor)
    {
        if (floor < _lowest || floor > _highest) throw new ArgumentOutOfRangeException(nameof(floor));
        lock (_gate) Stops.Add(floor);
    }

    public string Tick()
    {
        lock (_gate)
        {
            _state = _state.Tick(this);
            return _state.GetType().Name;
        }
    }

    public CarSnapshot Snapshot()
    {
        lock (_gate) return new CarSnapshot(Id, Floor, _state.Heading, Stops.Count);
    }
}

public interface IDispatchStrategy
{
    string Pick(IReadOnlyList<CarSnapshot> cars, int floor, Direction direction);
}

public sealed class CostBasedDispatch : IDispatchStrategy
{
    public string Pick(IReadOnlyList<CarSnapshot> cars, int floor, Direction direction)
    {
        int Cost(CarSnapshot c)
        {
            int distance = Math.Abs(c.Floor - floor);
            if (c.Heading is null) return distance;               // idle
            bool onTheWay = (floor - c.Floor) * (int)c.Heading.Value >= 0 && c.Heading == direction;
            return onTheWay ? distance : distance + 2 * c.Pending + 4;
        }
        return cars.OrderBy(Cost).First().CarId;                  // stable: ties keep list order
    }
}

public sealed class ElevatorController
{
    private readonly Dictionary<string, ElevatorCar> _cars;
    private readonly IDispatchStrategy _strategy;

    public ElevatorController(IEnumerable<ElevatorCar> cars, IDispatchStrategy strategy)
    {
        _cars = cars.ToDictionary(c => c.Id);
        _strategy = strategy;
    }

    public string HallCall(int floor, Direction direction)
    {
        var snaps = _cars.Values.Select(c => c.Snapshot()).ToList();   // one car lock at a time
        var winner = _cars[_strategy.Pick(snaps, floor, direction)];
        winner.AddStop(floor);                                         // one car lock
        return winner.Id;
    }
}
```
````

**State transition table (put this on the whiteboard)**

```text
State       Event / condition                     Next
----------  ------------------------------------  ----------------------------
Idle        no stops                              Idle
Idle        stop at current floor                 DoorOpen
Idle        stops elsewhere                       Moving(toward nearest stop)
Moving      arrived at a stop floor               DoorOpen(same heading)
Moving      stops cancelled / none left           Idle
DoorOpen    stops ahead in heading                Moving(same heading)
DoorOpen    only stops behind                     Moving(reverse)
DoorOpen    no stops                              Idle
```

**SCAN trace** (car at 4, requests 7, 3, 9, 1): nearest is 3 → goes **down** serving 3, 1; nothing below → reverses; goes **up** serving 7, 9. Service order `[3, 1, 7, 9]`. Compare with FIFO (4→7→3→9→1), which crosses the building four times.

---

## 6. Strategy comparison

| Decision | Option | Cost | Pros | Cons |
| :--- | :--- | :--- | :--- | :--- |
| Level order | **Lowest floor first** | O(L) | Short walk, simple | Lower floors saturate, upper ones sit empty |
| Level order | **Least loaded first** | O(L log L) | Even usage | Reads racy counts (hint only); longer walks |
| Spot within level | **Smallest fitting size** | O(sizes) | Keeps big spots for big vehicles | Needs per-size free lists |
| Spot within level | First free in a flat list | O(spots) | Trivial | Truck can't park because compacts took the large spots |
| Pricing | **Hourly (ceil)** | O(1) | Predictable | Rigid on peak hours |
| Pricing | Surge / time-of-day | O(1) | Revenue | Needs occupancy and clock injected |
| Car dispatch | Nearest car | O(K) | Trivial | Picks a car heading the wrong way |
| Car dispatch | **Cost-based (distance + direction + load)** | O(K) | Good in rush hour | Weights need tuning |
| Car dispatch | Zoned / destination dispatch | O(K) | Best throughput | Needs destination-at-lobby hardware |

**Concurrency ownership**

| Entity | State | Owner | Lock | If you get it wrong |
| :--- | :--- | :--- | :--- | :--- |
| `Spot` | Immutable identity | Nobody | — | — |
| `Level` | Free lists, occupied map | The level | `Level._lock` | Two cars, one spot |
| `Ticket` | Immutable | Lot's ticket map | tiny book lock | Double exit frees someone else's spot |
| `ElevatorCar` | floor, stops, state | The car | `Car._lock` | Door opens while moving |
| `ElevatorController` | cars map (read-only after init) | Controller | none | — |

---

## 7. Edges — and when not to over-engineer

- **Spot sizes with fallback.** A motorcycle in a large spot wastes capacity; best-fit-first is the mitigation. Say what you do when only larger spots remain (allowed) vs. smaller (never).
- **Same plate twice.** ALPR glitches and tailgating happen. The `_inside` plate claim must be atomic with parking, and rolled back if the lot is full.
- **Spot stuck occupied.** Sensors fail. Add an admin `force_release(spot)` path, with an audit log.
- **Clock.** Inject it (`clock=...`). Fee tests with real `sleep` are flaky.
- **Elevator door obstruction / overload.** Add states (`Overloaded`, `OutOfService`) — exactly what State makes cheap. Do not bolt on a boolean.
- **Stale dispatch.** The chosen car may change direction before it gets the stop. Acceptable: the call is still queued on that car; mention re-dispatch on timeout if asked.
- **Hall-call direction is only used for dispatch.** In the code above the car serves *any* stop it reaches, so a car going UP stops for a DOWN hall call as it passes, and the rider boards a car heading the wrong way. Real controllers keep `(floor, direction)` pairs per car and skip a stop whose direction opposes the heading unless it is the last one in that direction. Say this limitation out loud; it is the first follow-up on a naive SCAN.
- **Re-entrant plate claim.** `park()` claims the plate before searching levels and rolls the claim back on `LotFullError` (or any exception); skip the rollback and a full lot permanently locks out every car that was turned away.
- **Starvation.** Pure nearest-first can starve far floors; SCAN bounds waiting time to one sweep. Aging (bump priority after N seconds) fixes the rest.

**When not to use the heavy version**

| Situation | Do this instead |
| :--- | :--- |
| Interviewer says "single-threaded, 30 minutes" | One lock-free class; **name** the lock you'd add and where |
| One vehicle size, one level | A counter and a set — no `Level`, no strategies |
| Elevator with only up/down/idle and no doors | An enum plus a switch is fine; State pays off at 4+ states with distinct behavior |
| One pricing rule that never changes | A function, not a Strategy hierarchy |

---

## 8. War story (short)

A 6-level airport garage guarded entry with **one global mutex** on `ParkingManager`. Inside the lock it also called the floor-signage hardware over RPC. During a holiday peak one signage RPC stalled for 5 s; 300 gate requests queued behind the lock, the barrier timeout (3 s) tripped, and cars backed up onto the highway for almost an hour.

**Fix:** reserve under a per-level lock for microseconds; publish a `SpotEvent` to a queue (what `ParkingLot.events` does above); let a separate signage worker drain it; add a fail-open mode that issues paper tickets if the engine is unresponsive.

---

## 9. What you'd say in two minutes

> "Two problems, same theme: shared physical resources under concurrency. For parking, I model `Level` as an aggregate that owns its spots and its own lock. `try_reserve` finds the best-fit free spot and marks it occupied in one critical section — that kills the check-then-act race when two gates see the same last spot. A Strategy chooses which level to try first; it only proposes an order, because the real decision has to be atomic inside the level. Pricing is another Strategy with an injected clock so I can test it. Exit removes the ticket atomically so a double exit can't free someone else's spot. Anything slow, like signage, goes through a queue, never inside a lock.
>
> For the elevator, each car is a State machine — Idle, Moving, DoorOpen — which replaces conflicting booleans with one source of truth, and it follows SCAN: keep going in the current direction, then reverse. A controller takes snapshots of the cars and a Strategy picks one; it never holds two car locks, so no lock-ordering deadlock. If you want weight limits or fire mode, that's a new state, not a new flag."

---

## 10. Anti-patterns

1. **`synchronized` on the whole `ParkingLot`** — correct, but it serializes every gate. Shard by level.
2. **`is_free()` then `occupy()`** — check-then-act. One atomic `try_reserve`.
3. **Occupancy flag on the `Spot` object** — anyone can mutate it without the lock. Keep it inside the level.
4. **I/O under a lock** (signage, DB, HTTP) — the airport outage. Queue it.
5. **Boolean flags for elevator state** (`moving`, `doorOpen`, `idle`) — contradictory combinations. Use one State.
6. **Strategy that reads live objects and picks the spot** — stale by the time you act. Strategy proposes, atomic method decides.
7. **Floating-point money** for fees — use integer cents.
8. **Real `sleep()` or `datetime.now()` hard-wired in pricing** — untestable. Inject a clock.
9. **Dispatcher grabbing every car lock at once** — invites lock-ordering deadlock. Snapshot, decide, then touch one car.

---

## 11. Interview questions

<details>
<summary><strong>1. Why lock per level, not per lot or per spot? [BASIC]</strong></summary>

Per-lot serializes every gate. Per-spot needs lock ordering when scanning and the unlocked scan brings the race back. Per-level is the sweet spot: contention only when two cars target the same level, and the critical section is a few dictionary operations.

</details>

<details>
<summary><strong>2. What is the check-then-act race here? [BASIC]</strong></summary>

Two threads both see the last spot free, then both occupy it. Fix by making "find free spot" and "mark occupied" one method under one lock (`try_reserve`).

</details>

<details>
<summary><strong>3. Where do Strategy and State appear, and why not swap them? [BASIC]</strong></summary>

Strategy: allocation order, pricing, car dispatch — the *caller/config* picks the algorithm. State: the car's `Idle / Moving / DoorOpen` — the *machine itself* moves to the next state after events. Using Strategy for the car would make the caller flip behavior, which is wrong; the car's behavior must follow its own state.

</details>

<details>
<summary><strong>4. Add a rule: EVs get 50% off, and an idle-charging penalty after 30 minutes. [SCENARIO]</strong></summary>

New `EvPricing` that wraps the base `HourlyPricing` (Decorator over a Strategy) and needs the `ChargingSession`. `ParkingLot` doesn't change. Pass the session in via the ticket or a lookup, not by adding EV fields to `ParkingLot`.

</details>

<details>
<summary><strong>5. At 5 pm elevators stop at every floor and top floors starve. Fix. [SCENARIO]</strong></summary>

Add a `Full` condition: above ~80% load, the car bypasses hall calls and serves cabin calls only; the dispatcher sees the bypass in the snapshot and assigns another car. Longer term, destination dispatch (passengers pick floor at the lobby) groups riders per car.

</details>

<details>
<summary><strong>6. Two gates, one spot left, same millisecond. Walk me through what happens. [SCENARIO]</strong></summary>

Both threads call `try_reserve` on the same level. One acquires the lock, takes the spot, releases. The other acquires, finds no free spot, returns `None`; the lot tries the next level and, if none, raises `LotFullError`. Exactly one ticket. My concurrency test: 100 threads, 50 spots → exactly 50 tickets, 50 rejections, 50 distinct spots.

</details>

<details>
<summary><strong>7. Dispatch used a stale snapshot and the car turned around. Bug? [TRICKY]</strong></summary>

Not a correctness bug. The snapshot is a hint; the car's state machine is the authority and the stop is queued on the car regardless. It's a quality issue (a worse car got the call). If it matters, re-dispatch calls that are not served within a timeout, or let cars bid.

</details>

<details>
<summary><strong>8. Exit is called twice with the same ticket (network retry). What stops a double release? [TRICKY]</strong></summary>

Ticket removal is atomic (`pop` under the book lock / `TryRemove`), so only the first call finds the ticket. `Level.release` also checks the spot was actually occupied and returns `False` otherwise. Defense in depth: even a buggy caller can't free a spot that's been re-assigned.

</details>

---

## 12. Try it

**A. Watch the race happen (runnable, 10 seconds).** Split *find* and *occupy*, exactly as 3.2 warns, then compare with a locked `try_reserve`. Save as `parking_race.py`:

```python
"""Break it on purpose: split find + occupy and watch two cars share one spot."""
import threading
import time
from collections import Counter


class BrokenLevel:
    def __init__(self, spots: int) -> None:
        self.free = [f"S{i:02d}" for i in range(spots)]   # shared mutable state, NO lock
        self.owner: dict[str, str] = {}

    def find_free(self):                       # CHECK
        return self.free[0] if self.free else None

    def occupy(self, spot: str, plate: str) -> None:   # ACT
        time.sleep(0.001)                      # any context switch lands here
        if spot in self.free:
            self.free.remove(spot)
        self.owner[spot] = plate               # last writer silently wins


class SafeLevel(BrokenLevel):
    def __init__(self, spots: int) -> None:
        super().__init__(spots)
        self._lock = threading.Lock()

    def try_reserve(self, plate: str):
        with self._lock:                       # find + take = ONE critical section
            if not self.free:
                return None
            spot = self.free.pop(0)
            self.owner[spot] = plate
            return spot


def run(reserve, cars: int = 40):
    gate, got = threading.Barrier(cars), []

    def car(i: int) -> None:
        gate.wait()
        got.append(reserve(f"CAR-{i}"))

    ts = [threading.Thread(target=car, args=(i,)) for i in range(cars)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    return [g for g in got if g]


broken = BrokenLevel(5)


def broken_reserve(plate: str):
    spot = broken.find_free()
    if spot is None:
        return None
    broken.occupy(spot, plate)
    return spot


tickets = run(broken_reserve)
dupes = {s: n for s, n in Counter(tickets).items() if n > 1}
print(f"BROKEN: {len(tickets)} tickets for 5 spots, shared spots: {dupes}")
assert dupes, "expected double-assigned spots"

safe = SafeLevel(5)
tickets = run(safe.try_reserve)
print(f"SAFE:   {len(tickets)} tickets for 5 spots, unique: {len(set(tickets))}")
assert len(tickets) == 5 == len(set(tickets))
```

Expected output (the broken count is always 40 tickets for 5 spots; which spots are shared varies by run):

```text
BROKEN: 40 tickets for 5 spots, shared spots: {'S00': 40}
SAFE:   5 tickets for 5 spots, unique: 5
```

**B. Stress the real lot.** In the §4 Python example change `100` threads to `1000` and spots to `2 x 250`. The invariant is unchanged: `parked + turned_away == arrivals` and every spot id is unique. Then replace `LowestFloorFirst()` with `LeastLoadedFirst()` — the assertion must still pass, because the strategy only *proposes* an order.

**C. Extend without editing the lot.** Write `WeekendPricing(HourlyPricing)` (double the rate if `entry_time.weekday() >= 5`). Pass a fake clock into `ParkingLot(..., clock=...)` and assert 2 hours on Saturday costs `2 * 2 * 300 == 1200` for a compact spot. Files edited outside the new class: zero.

**D. Add `OutOfService` to the elevator.** Create `class OutOfService(CarState): tick -> self`. Then answer: (1) why does `CostBasedDispatch` still pick this car? *(Because `CarSnapshot` has no availability field; add `in_service: bool` and filter in `hall_call`.)* (2) which existing states changed? *(None — only the controller's filter; that is State paying off.)*

**E. Fix the direction edge.** Make `add_stop` accept `(floor, direction)` and have `DoorOpen` skip a stop whose direction opposes the heading while stops ahead remain. Re-run the SCAN trace (`[3, 1, 7, 9]`) and a new one: car at 0 going up with a DOWN call at 5 and an up stop at 8 — it should serve 8 first, then 5.

**F. Draw it.** Model both systems in [LLD Studio](/tools/lld-studio/), mark every lock, and verify no thread path ever holds two.

---

## 13. One-page cheat sheet

```text
PARKING
  Level      owns spots + ONE lock. try_reserve = find best fit + take, atomic.
  Spot       immutable. Occupancy lives in Level.
  Lot        strategy -> level ORDER; level decides; tickets popped atomically.
  Slow stuff signage/DB/notify -> queue, AFTER the lock.
  Test       100 threads on 50 spots -> 50 tickets, 50 rejects, 50 unique spots.

ELEVATOR
  Car        State machine: Idle -> Moving -> DoorOpen -> (Moving | Idle). One lock/car.
  SCAN       Keep direction while stops ahead; reverse only when none.
  Controller snapshots -> Strategy.pick -> car.add_stop. Never hold 2 car locks.
  Dispatch   hint, not truth. Car state is the authority.

Strategy = who picks the algorithm: caller.    State = who picks next behavior: machine.
Say aloud: "Where is the lock, how small is it, and is any I/O inside it?"
```

---

## Next

**[13 · Library & Vending Machine](../../13-library-and-vending-machine/README.md)** — enum guards vs. full State hierarchies.


---

**Back to track:** [12 · Parking Lot & Elevator](../README.md)
