> **Track:** [12 · Parking Lot & Elevator](../README.md) · **Part 2 of 2**

# 12.2 · Elevator System (State + Strategy) & Interview Prep

<!-- hero: lld -->
**Low-Level Design · Lecture 12.2 · 60 minutes** · Prerequisites: [12.1 · Thread-Safe Parking Lot](../01-parking-lot-thread-safe/README.md) and [08 · Behavioral Patterns I](../../08-behavioral-patterns-i/README.md) (State, Strategy).

> [!sixty]
> 1. **One state, not three flags.** `is_moving`, `is_door_open` and `is_idle` can contradict each other. A car that is exactly one of `Idle`, `Moving`, `DoorOpen` cannot.
> 2. **State vs Strategy:** the *machine itself* moves to its next state (State); the *caller or configuration* picks an algorithm (Strategy). Car behaviour is State; dispatch is Strategy.
> 3. **SCAN:** keep going the way you are heading while stops are ahead; reverse only when nothing is ahead; go idle when nothing is left. It sweeps the building once each way instead of zig-zagging.
> 4. **Dispatch reads snapshots.** The controller copies each car's facts one lock at a time, decides on plain data, then touches one car. It never holds two car locks, so it cannot deadlock.
> 5. **New behaviour is a new state.** Overload, fire mode, out of service: a new class, not another boolean that every method must remember.

## Roadmap

*"Now design an elevator system."* The prompt hides two classic patterns: **State** for each car and **Strategy** for the controller's choice. This lecture builds the car as a small machine you can step through by hand, compares first-come first-served with SCAN, and writes dispatch as a function over immutable snapshots. The full threaded code is in Python and C# at the end.

After this lecture you will be able to:

- model a car as one state with explicit transitions
- explain SCAN and show why it beats first-come first-served
- choose between State and Strategy and say why
- write a dispatch cost function over snapshots
- explain why the controller holds at most one car lock
- name the limitations of a naive SCAN (hall-call direction, starvation) and the fixes

> [!key] **A car is one state, the controller is a strategy over snapshots, and every new behaviour is a new state rather than a new flag.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `ElevatorController → ElevatorCar → CarState` and the `DispatchStrategy`. PDF: [Parking Lot & Elevator case study](/notes/lld-study-pack/lld-case-12-parking-lot-and-elevator.pdf). More hands-on: [Elevator Controller (SCAN)](/practice/code/lld-elevator-scan/).

## A puzzle: serve 7, 3, 9 and 1

A car stands at floor 4 with riders asking for 7, 3, 9 and 1, in that order. **First-come first-served** visits them in order. **SCAN** keeps one direction while it can. How many floors does each travel?

```python
def distance(start, order):
    total, here = 0, start
    for floor in order:
        total += abs(floor - here)
        here = floor
    return total


print(distance(4, [7, 3, 9, 1]))
print(distance(4, [3, 1, 7, 9]))
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
21
11
```

**First-come first-served travels 21 floors; SCAN travels 11.** FCFS crosses the building four times (4→7→3→9→1). SCAN goes down once (3, 1), reverses, and goes up once (7, 9). The whole lecture is about getting a car to behave like the second line.

</details>

## When this shows up in an interview

| They say | They are checking |
| :--- | :--- |
| "The elevator is idle, moving, or has its door open." | State pattern, not boolean flags |
| "Which elevator answers a hall call?" | A swappable dispatch strategy |
| "Two elevators, rush hour." | Cost-based dispatch, load awareness |
| "Add a fire mode." | A new state, not a new flag |
| "A stop is added while moving." | The rules read the live stop set each tick |

**The smell:** an `Elevator` with `isMoving`, `isDoorOpen`, `isIdle` booleans that can contradict each other.

```mermaid
flowchart TD
  Hall["Hall call"] --> Ctl["ElevatorController"]
  Ctl --> Disp["DispatchStrategy"]
  Disp --> CarA["Car A: own lock"]
  Disp --> CarB["Car B: own lock"]
  CarA --> St["CarState"]
```

## Step 1: requirements and entities

### By hand

1. N cars, F floors. A hall call is `(floor, direction)`; a cabin call is a destination floor.
2. Each car serves stops in its current direction first, then reverses (SCAN, what real elevators do).
3. Car behaviour depends on whether it is idle, moving or doors-open.
4. Dispatch policy is replaceable (nearest car, cost-based, zoned).
5. **Out of scope:** weight sensors, fire mode, express cars, door obstruction.

| Noun | Decision |
| :--- | :--- |
| `ElevatorCar` | Owns floor, stop set, current state and **its own lock** |
| `CarState` | State interface: `tick(car)` returns the next state; `Idle`, `Moving`, `DoorOpen` |
| `ElevatorController` | Receives hall calls, asks the strategy, forwards to one car |
| `DispatchStrategy` | Picks a car from **snapshots** |
| `CarSnapshot` | Immutable view (floor, heading, pending count) so the strategy never touches live cars |

## Step 2: the car as a state machine

### By hand

Draw three circles and write the rules on the arrows:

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

### Step 1: step through it

```python
class Car:
    def __init__(self, floor):
        self.floor, self.stops, self.state, self.heading = floor, set(), "Idle", 1

    def tick(self):
        if self.state == "Idle":
            if self.stops:
                if self.floor in self.stops:
                    self.state = "DoorOpen"
                else:
                    near = min(self.stops, key=lambda f: (abs(f - self.floor), f))
                    self.heading = 1 if near > self.floor else -1
                    self.state = "Moving"
        elif self.state == "Moving":
            self.floor += self.heading
            if self.floor in self.stops:
                self.state = "DoorOpen"
        else:                                                   # DoorOpen
            self.stops.discard(self.floor)
            ahead = any((f - self.floor) * self.heading > 0 for f in self.stops)
            behind = any((f - self.floor) * self.heading < 0 for f in self.stops)
            if ahead:
                self.state = "Moving"
            elif behind:
                self.heading = -self.heading
                self.state = "Moving"
            else:
                self.state = "Idle"
        return self.state


car = Car(4)
car.stops = {7, 3, 9, 1}
trace = []
while True:
    name = car.tick()
    trace.append((name[0], car.floor))
    if name == "Idle":
        break
print(trace)
print([floor for name, floor in trace if name == "D"])
```

```text
[('M', 4), ('D', 3), ('M', 3), ('M', 2), ('D', 1), ('M', 1), ('M', 2), ('M', 3), ('M', 4), ('M', 5), ('M', 6), ('D', 7), ('M', 7), ('M', 8), ('D', 9), ('I', 9)]
[3, 1, 7, 9]
```

Each pair is the state's first letter and the floor after that tick (`M` moving, `D` door open, `I` idle). The car starts moving at 4, reaches 3 and opens the door, carries on down to 1 and opens, then reverses, climbs through 7 (door), reaches 9 (door) and goes idle. The service order is `[3, 1, 7, 9]`, the SCAN order from the puzzle. There is no way for the car to be moving and have its door open, because there is only one `state` variable. You write this class in the editor below.

### Step 2: a new behaviour is a new state

Add **overload**: the car skips hall calls when full. With flags you would add `is_full` and touch every method. With State you add one class:

```text
class Overloaded(CarState):
    def tick(self, car):
        return self if car.load > car.limit else car.resume_state()
```

The existing states do not change; only the transition that enters `Overloaded` is new. That is Open/Closed applied to behaviour.

## Step 3: dispatch as a strategy over snapshots

### By hand

A hall call at floor 9 going down arrives. Car A is idle at 7. Car B is at 10 heading down. Which one should answer? B will pass floor 9 on its way, A has to walk 2 floors. The controller needs a number for each car.

### Step 1: a cost function

```python
def cost(car_floor, heading, pending, call_floor, direction):
    distance = abs(car_floor - call_floor)
    if heading is None:
        return distance                                   # idle: just distance
    if heading == direction and (call_floor - car_floor) * heading >= 0:
        return distance                                   # on the way, going our way
    return distance + 2 * pending + 4                     # finish its run first, maybe turn


a = cost(7, None, 0, 9, -1)
b = cost(10, -1, 0, 9, -1)
c = cost(10, 1, 0, 9, -1)
print(a, b, c)
```

```text
2 1 5
```

Car A (idle) costs 2, car B (on the way, going down like the call) costs just 1, and a car at 10 heading **up** costs 5 because it must go up, turn, and come back. The strategy picks the minimum; ties go to the first car, so the result is deterministic. You write `pick` over snapshots in the editor below.

### Step 2: snapshots, not live cars

The controller takes a **snapshot** of each car (floor, heading, pending count), each taken under that car's lock and released immediately. It then runs the strategy on plain data, and calls `add_stop` on the winner (one lock). It never holds two car locks, so lock-ordering deadlock cannot happen. The snapshot can be stale, and that is fine: dispatch is a **best-effort hint**, and the car's own state machine is the source of truth.

## Step 4: the full threaded code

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

Run the Python slide on a real machine: it prints the SCAN service order `[3, 1, 7, 9]` and which car answers a call at floor 9.

## Strategy comparison

| Decision | Option | Cost | Pros | Cons |
| :--- | :--- | :--- | :--- | :--- |
| Level order | **Lowest floor first** | O(L) | Short walk, simple | Lower floors saturate |
| Level order | **Least loaded first** | O(L log L) | Even usage | Racy counts (hint only) |
| Spot in a level | **Smallest fitting size** | O(sizes) | Keeps big spots for big vehicles | Per-size free lists |
| Pricing | **Hourly (ceil)** | O(1) | Predictable | Rigid at peak |
| Car dispatch | Nearest car | O(K) | Trivial | May pick a car heading the wrong way |
| Car dispatch | **Cost-based** | O(K) | Good in rush hour | Weights need tuning |
| Car dispatch | Zoned or destination dispatch | O(K) | Best throughput | Needs lobby hardware |

**Concurrency ownership**

| Entity | State | Owner | Lock | If you get it wrong |
| :--- | :--- | :--- | :--- | :--- |
| `Spot` | Immutable | Nobody | none | none |
| `Level` | Free lists, occupied map | The level | `Level._lock` | Two cars, one spot |
| `Ticket` | Immutable | The lot's ticket map | tiny book lock | Double exit frees someone else's spot |
| `ElevatorCar` | floor, stops, state | The car | `Car._lock` | Door opens while moving |
| `ElevatorController` | Cars map (read-only after init) | Controller | none | none |

## Edges, and when not to over-engineer

- **Hall-call direction is only used for dispatch.** In the code above the car serves *any* stop it reaches, so a car going up stops for a *down* hall call as it passes, and the rider boards a car heading the wrong way. Real controllers keep `(floor, direction)` pairs per car and skip a stop whose direction opposes the heading unless it is the last one in that direction. Say this limitation out loud: it is the first follow-up on a naive SCAN.
- **Stale dispatch.** The chosen car may change direction before it gets the stop. Acceptable: the call is queued on that car; mention re-dispatch on timeout.
- **Door obstruction or overload.** New states (`Overloaded`, `OutOfService`): exactly what State makes cheap.
- **Starvation.** Pure nearest-first can starve far floors; SCAN bounds waiting time to one sweep. Aging (bump priority after N seconds) fixes the rest.
- **Clock.** Inject it. Tests with real sleeps are flaky.

| Situation | Do this instead |
| :--- | :--- |
| "Single-threaded, 30 minutes" | One lock-free class; **name** the lock you would add and where |
| Only up, down and idle, no doors | An enum and a switch is fine; State pays off at 4 or more states with distinct behaviour |
| One dispatch rule that never changes | A function, not a `Strategy` hierarchy |

## Which tool?

| You see | Do this |
| :--- | :--- |
| Contradictory flags | One `state`; transitions as a table |
| "Which car answers?" | A strategy over immutable snapshots |
| Rush hour | Cost-based dispatch with load |
| "Add fire mode" | A new state class |
| A stop added while moving | Rules that read the live stop set each tick |

## A recipe

```mermaid
flowchart TD
  A["Clarify cars, floors, out of scope"] --> B["Write the transition table"]
  B --> C["One state variable, one tick"]
  C --> D["SCAN: ahead, else reverse, else idle"]
  D --> E["Strategy over snapshots"]
  E --> F["Never hold two car locks"]
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| Boolean flags for the car | Contradictory combinations | One `CarState` |
| A strategy that reads live cars | Stale, and needs several locks | Snapshots |
| A dispatcher holding every car lock | Lock-ordering deadlock | Snapshot, decide, touch one car |
| Serving in request order | Crosses the building repeatedly | SCAN |
| Choosing State for dispatch | The *caller* must pick the algorithm | Strategy |
| Choosing Strategy for the car | The caller flips behaviour that must follow the car's own state | State |
| `datetime.now()` inside rules | Untestable | Inject a clock |

## Real-world examples

- **Building controllers:** SCAN or LOOK sweeps with destination dispatch in tall towers.
- **Disk schedulers:** the same SCAN idea orders seeks to cut head movement.
- **Order-lifecycle engines:** the same State pattern for `Created → Paid → Shipped`.
- **Load balancers:** a cost function over snapshots of backends.

## Practice

Try each item before opening the answer.

### 1. By hand

A car is `DoorOpen` at floor 5 heading up with stops `{2, 8}`. What does the next tick do, and the one after?

<details>
<summary>Answer</summary>

The door closes (5 leaves the stops), and `8` is **ahead** in the heading, so the next state is `Moving` up. It moves 6, 7, 8, opens at 8, and then only `2` is behind, so it **reverses** and goes down to 2.

</details>

### 2. Predict the output

```python
def distance(start, order):
    total, here = 0, start
    for floor in order:
        total += abs(floor - here)
        here = floor
    return total


print(distance(5, [2, 8]), distance(5, [8, 2]))
```

<details>
<summary>Answer</summary>

```text
9 9
```

Going to 2 first costs `3 + 6 = 9`; going to 8 first costs `3 + 6 = 9`. The orders tie here, which is why SCAN's tie rule (nearest first, then the lower floor) matters for deterministic behaviour.

</details>

### 3. Find the bug

```python
class Car:
    def __init__(self):
        self.moving = False
        self.door_open = False


car = Car()
car.moving = True
car.door_open = True
print(car.moving and car.door_open)
```

What does it print, and why is this design a problem?

<details>
<summary>Answer</summary>

```text
True
```

Two flags allow a state that must never exist (moving with the door open), and nothing prevents it. With one `state` variable the illegal combination is **unrepresentable**.

</details>

### 4. State or Strategy?

Pricing rules, dispatch rules, and the car's idle, moving and door-open behaviour: which pattern for each?

<details>
<summary>Answer</summary>

Pricing and dispatch are **Strategy** (the caller picks the algorithm). The car's behaviour is **State**: it changes itself as events happen, and the caller does not choose it.

</details>

### 5. Why snapshots?

Why not let the strategy loop over live `ElevatorCar` objects and read `car.floor` directly?

<details>
<summary>Answer</summary>

Reading live objects safely needs each car's lock, and a strategy that holds several of them risks deadlock. A snapshot is taken one lock at a time and is then plain immutable data, so the strategy needs no locks. It may be slightly stale, which is acceptable for a hint.

</details>

### 6. Add fire mode

What changes in the design to add "fire mode: go to the lobby and stay"?

<details>
<summary>Answer</summary>

One new state class (`FireMode`) whose `tick` moves toward the lobby and then stays, plus the event that enters it. `Idle`, `Moving` and `DoorOpen` stay unchanged. With flags, every method would need another `if`.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Elevator Car as a State Machine](/practice/code/elevator-state-machine/):** one state, SCAN transitions, a trace of ticks.
- **[Dispatch: Which Car Answers the Call](/practice/code/elevator-dispatch/):** a cost function over snapshots, with deterministic ties.

More: [Elevator Controller (SCAN)](/practice/code/lld-elevator-scan/).

## What you'd say in two minutes

> "Two problems, same theme: shared physical resources under concurrency. For the elevator, each car is a State machine (Idle, Moving, DoorOpen), which replaces conflicting booleans with one source of truth, and it follows SCAN: keep going in the current direction while stops are ahead, then reverse. A controller takes snapshots of the cars and a Strategy picks one by cost: distance, whether the car is on the way, and its pending load. It never holds two car locks, so no lock-ordering deadlock, and a stale snapshot is only a quality issue because the car's own state machine is the authority. Overload or fire mode is a new state, not a new flag. I would also name the limitation: this naive SCAN ignores the hall call's direction when the car passes, which real controllers fix by keeping direction-tagged stops."

## Mini interview Q&A

<details>
<summary><strong>1. Where do Strategy and State appear, and why not swap them? [BASIC]</strong></summary>

Strategy: allocation order, pricing, car dispatch: the caller or configuration picks the algorithm. State: the car's `Idle`, `Moving`, `DoorOpen`: the machine itself moves to the next state after events. Using Strategy for the car would make the caller flip behaviour that must follow the car's own state.

</details>

<details>
<summary><strong>2. What does SCAN do and why? [BASIC]</strong></summary>

Keep moving in the current direction serving stops, reverse only when nothing is ahead. It bounds waiting time to one sweep and avoids zig-zagging; first-come first-served can cross the building repeatedly.

</details>

<details>
<summary><strong>3. Why do snapshots avoid deadlock? [BASIC]</strong></summary>

Each snapshot takes one car lock briefly and releases it, then the strategy works on plain data and only one car lock is taken to add the stop. No code path holds two car locks.

</details>

<details>
<summary><strong>4. At 5 pm top floors starve. Fix. [SCENARIO]</strong></summary>

Add a full-car condition: above about 80% load the car bypasses hall calls and serves cabin calls only; the snapshot shows it and the dispatcher assigns another car. Longer term, destination dispatch groups riders per car, and aging raises the priority of old calls.

</details>

<details>
<summary><strong>5. Add EV discounts to the parking pricing. [SCENARIO]</strong></summary>

A new `EvPricing` strategy wrapping `HourlyPricing`; `ParkingLot` does not change.

</details>

<details>
<summary><strong>6. Dispatch used a stale snapshot and the car turned around. Bug? [TRICKY]</strong></summary>

Not a correctness bug. The snapshot is a hint and the stop is queued on the car regardless. If it matters, re-dispatch calls not served within a timeout, or let cars bid.

</details>

<details>
<summary><strong>7. A car going up stops for a down hall call. Why? [TRICKY]</strong></summary>

The naive SCAN serves any stop it reaches and ignores the call's direction. Keep `(floor, direction)` pairs and skip a stop whose direction opposes the heading unless it is the last one in that direction.

</details>

<details>
<summary><strong>8. Why not boolean flags if there are only three states? [TRICKY]</strong></summary>

Three booleans allow eight combinations, five of them illegal, and every new behaviour multiplies the checks. One state variable makes the illegal ones unrepresentable and gives each behaviour one place.

</details>

## Quiz

1. Why is a single `state` better than `is_moving`, `is_door_open` and `is_idle`?
   - A) It is shorter
   - B) Contradictory combinations cannot exist
   - C) Booleans are slow
   - D) Python forbids booleans
2. Which pattern describes the car's idle, moving and door-open behaviour?
   - A) Strategy
   - B) Singleton
   - C) Factory
   - D) State
3. Which pattern describes choosing a car for a hall call?
   - A) Strategy
   - B) State
   - C) Observer
   - D) Builder
4. What does SCAN do when stops remain ahead?
   - A) Reverse at once
   - B) Go idle
   - C) Keep moving in the same direction
   - D) Open every door
5. Why does the dispatcher read snapshots?
   - A) Snapshots are faster to type
   - B) To avoid holding several car locks and to decide on plain data
   - C) Cars cannot be locked
   - D) To save memory
6. A stale snapshot made a worse car answer. How serious is it?
   - A) A deadlock
   - B) Data corruption
   - C) A quality issue only, because the car's state machine is the authority
   - D) A security hole
7. How do you add fire mode?
   - A) Add a boolean to every method
   - B) Add a new state class
   - C) Rewrite the controller
   - D) Add a thread
8. Why is nearest-first alone risky?
   - A) It is slow
   - B) It uses more memory
   - C) It needs locks
   - D) It can starve far floors

<details>
<summary>Show Answer Key</summary>

1. **B**: the illegal combinations are unrepresentable.
2. **D**: the machine moves itself.
3. **A**: the caller or config picks the algorithm.
4. **C**: keep the heading while stops are ahead.
5. **B**: no multi-lock holding, plain data.
6. **C**: a hint, not the authority.
7. **B**: a new state.
8. **D**: starvation of far floors.

</details>

For more practice, take the full quiz set [Elevator: State and Strategy](/practice/quiz/lld-elevator-state-and-strategy/) (16 questions).

## Glossary

- **State pattern:** an object delegates behaviour to its current state, which also chooses the next state.
- **SCAN (LOOK):** serve stops in one direction, then reverse.
- **Hall call:** a request from a floor with a direction; **cabin call** is a destination.
- **Snapshot:** an immutable copy of a car's facts taken under its lock.
- **Dispatch cost:** a number per car; the lowest wins.
- **Starvation:** a request that waits unboundedly because others keep winning.
- **Heading:** the direction a car is travelling (or none when idle).

## One-page cheat sheet

> [!cheatsheet] Elevator System (State + Strategy) — Master Cheat Sheet
> ### 1. State Machine & SCAN
> - **Car States:** `Idle`, `Moving`, and `DoorOpen`—each `tick()` returns the next state object.
> - **SCAN Sweep:** Serve stops ahead in the current direction; if none ahead, reverse for stops behind; otherwise transition to `Idle`.
> - **Direction-Aware Hall Calls:** Track `(floor, direction)` pairs so a passing car does not pick up riders heading the opposite way.
>
> ### 2. Dispatch Strategy & Locking
> - **Snapshot Dispatch:** Controller scores immutable car snapshots (`idle = distance`, `on the way = distance`, `else = distance + 2*pending + 4`).
> - **Lock Discipline:** One lock per car; the controller never holds two car locks at once, treating snapshots as advisory hints.
> - **Extensible Modes:** Add `Overloaded`, `FireMode`, or `OutOfService` as new `State` classes rather than boolean flags.
>
> ### 3. Interview Verification Checklist
> - [ ] Separate car lifecycle (`State`) from hall-call assignment (`Strategy`)
> - [ ] Ensure controller reads immutable snapshots without multi-car lock ordering
> - [ ] Preserve `(floor, direction)` on hall calls to avoid naive SCAN bugs
> - [ ] Say aloud: *"State for the machine, Strategy for the choice."*

## Check yourself

> [!check]
> - I can model a car as one state with a transition table
> - I can trace SCAN and explain why it beats FCFS
> - I can tell State from Strategy
> - I can write a dispatch cost over snapshots
> - I can explain why the controller holds at most one car lock
> - I can name the naive-SCAN limitation and its fix

## Go deeper on the site

- [12.1 · Thread-Safe Parking Lot](../01-parking-lot-thread-safe/README.md): the previous lesson
- [Behavioral Patterns I](../../08-behavioral-patterns-i/README.md): State and Strategy in isolation
- [Concurrency-Safe Design](../../10-concurrency-safe-design/README.md): lock ownership and deadlock
- [13 · Library & Vending Machine](../../13-library-and-vending-machine/README.md): the next lecture, another State machine

## Further reading

- [Refactoring Guru: State](https://refactoring.guru/design-patterns/state)
- [Wikipedia: Elevator algorithm (SCAN)](https://en.wikipedia.org/wiki/Elevator_algorithm)
- [Wikipedia: Finite-state machine](https://en.wikipedia.org/wiki/Finite-state_machine)

## Summary

- **State pattern per car:** Model `Idle`, `Moving`, and `DoorOpen` as explicit state objects so `tick()` transitions cleanly and new modes (`FireMode`, `Overloaded`) require no boolean flags.
- **Direction-aware SCAN:** Store `(floor, direction)` pairs for hall calls so cars finish all stops in their current sweep before reversing.
- **Strategy over snapshots:** Keep dispatch swappable by scoring immutable per-car snapshots, ensuring the controller never acquires two car locks simultaneously.
- **Clear separation:** State governs *how* an individual car moves; Strategy governs *which* car answers a hall call.

## Next

**[13 · Library & Vending Machine](../../13-library-and-vending-machine/README.md)**: another lifecycle machine, plus a catalog with holds and fines.
