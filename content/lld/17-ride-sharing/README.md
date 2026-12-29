# 17 · Ride-Sharing: Matching, Pricing and Live Locations

<!-- hero: lld -->
**Low-Level Design · Lecture 17 · 70 minutes** · Prerequisites: [08 · Behavioral Patterns I](../08-behavioral-patterns-i/README.md), [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md), [11 · Requirements to Class Diagrams](../11-requirements-to-class-diagrams/README.md) and [16 · Movie Ticket Booking](../16-movie-ticket-booking/README.md).

> [!sixty]
> 1. **A ride request is five steps:** price, search, rank, claim, track.
> 2. **Ranking is a Strategy that returns a list**, not one driver, so a decline or timeout falls through to the next candidate without a new search. Pricing is a Strategy plus a surge provider.
> 3. **Price before you search.** The result is an immutable, expiring, single-use quote in integer cents, with surge rounded once; the fare charged is the quote.
> 4. **The index is a hint; the driver owns availability.** Search without a lock, then claim with an atomic `AVAILABLE → RESERVED` on the driver, then offer. No fleet-wide lock.
> 5. **Locations are an Observer.** Copy the subscriber list before notifying, isolate failing listeners, and unsubscribe when the ride ends.

## Roadmap

*"Design a ride-sharing backend. Riders request a ride, nearby drivers get matched, drivers stream their location, the fare may surge. Support different matching and pricing rules."* The trap is one `RideService` full of `if surge`, `if premium`, `for driver in all_drivers` and a global lock. This lecture pulls each concern into its own small piece and builds it with runnable code.

After this lecture you will be able to:

- split pricing, matching, claiming and tracking
- return a ranked list and walk it as a waterfall
- price a ride in integer cents with a locked, expiring quote
- claim a driver atomically without a fleet lock
- use an Observer for locations without lapsed listeners
- explain why the spatial index is only a hint

> [!key] **Search is lock-free and approximate; the claim is atomic and exact.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** Draw `Dispatcher → MatchingStrategy / PricingService / LocationBus → Driver` in [LLD Studio](/tools/lld-studio/). PDF: [Ride Sharing](/notes/lld-study-pack/lld-case-17-ride-sharing.pdf) or the [Complete Guide](/notes/lld-study-pack/lld-machine-coding-complete-guide.pdf).

## A puzzle: the listener that unsubscribes itself

A rider's map screen listens to a driver's location. When the ride ends, the tracker unsubscribes itself, in the middle of the notification loop. Three listeners are subscribed in this order: `map`, `tracker`, `billing`. The tracker removes itself when it hears the update. Who hears it?

```python
listeners = []
heard = []


def map_view(x):
    heard.append("map")


def tracker(x):
    heard.append("tracker")
    listeners.remove(tracker)          # the ride ended: unsubscribe


def billing(x):
    heard.append("billing")


listeners.extend([map_view, tracker, billing])
for fn in listeners:
    fn(1)
print(heard)
```

<details>
<summary>Answer</summary>

```text
['map', 'tracker']
```

`billing` **never heard the update**: removing an element from a list while looping over it shifts the later elements, so the next one was skipped. The fix is to iterate over a **copy** of the subscriber list.

</details>

## When this shows up in an interview

**Clarify first:**

| Question | Why it changes the design |
| :--- | :--- |
| Matching goal: nearest, rating, or a global optimum? | The strategy returns a **ranked list** (supports fallbacks) |
| Does the driver accept or decline? A timeout? | An offer **waterfall**: reserve, offer, release, next |
| Price shown versus charged? | A **quote** with an expiry; price is locked before the search |
| How often do locations update (every 4 s)? | Do not lock the fleet; cheap fan-out and index updates |
| One city or global? | Partition the index (cells, geohash, H3); one lock per driver |
| Pool, premium, airport flat rate? | Pricing is a Strategy; no `if tier ==` |

```mermaid
flowchart TD
  Q["quote (price locked)"] --> S["index: nearby drivers"]
  S --> R["MatchingStrategy: rank"]
  R --> C["claim: try_reserve"]
  C --> O["offer: accept or decline"]
  O --> T["track: LocationBus"]
```

| Strategy | Optimizes | Complexity | When |
| :--- | :--- | :--- | :--- |
| `NearestFirst` | Pickup ETA for this rider | O(D log D) on D nearby drivers | Default, off-peak |
| `ScoredMatch` | Distance blended with rating | O(D log D) | Premium tier |
| Batch bipartite (Hungarian) | Fleet-wide wait time | O(n³) per batch | Rush hour, mention only |
| `MeteredPricing` | Cost recovery | O(1) | Standard rides |
| `FlatRatePricing` | Predictability | O(1) | Airport routes |
| `SupplyDemandSurge` | Balance supply and demand | O(D) | Peaks, weather |

## Step 1: lock the price first

### By hand

The fare is `max(minimum, base + per_km × km + per_minute × minutes)` in **integer cents**. Surge is expressed in **basis points** (`10000` is 1x) and applied **once**, at the end, with one rounding. The result is an immutable `FareQuote` with an expiry that the rider redeems once, so the price they accepted is the price they pay even if surge moves seconds later.

### Step 1: round once

```python
fare = 250 + 120 * 10 + 30 * 20            # base + 10 km + 20 minutes, in cents
surge_bp = 15000                           # 1.5x
amount = (fare * surge_bp + 5000) // 10000
print(fare, amount)

parts = [101, 101]
per_part = sum((p * surge_bp + 5000) // 10000 for p in parts)
once = (sum(parts) * surge_bp + 5000) // 10000
print(per_part, once)
```

```text
2050 3075
304 303
```

Surge on the fare gives `3075`. Rounding each part separately is not the same as rounding the total: two parts of `101` cents at 1.5x give `152 + 152 = 304` one way and `303` the other, so the same ride would cost different amounts depending on the order of the steps. **Round once**, on integers. You build the expiring, single-use `QuoteDesk` in the editor below.

## Step 2: rank, do not pick

### By hand

Matching is a strategy whose output is a **list**. A driver may decline, time out, or be claimed by a rival, so the dispatcher needs candidate two and three without searching again. Nearest-first sorts by distance; a scored strategy lets a better rating buy distance.

### Step 1: two strategies, one list

```python
drivers = [("a", 1, 5), ("b", 0, 1), ("c", 4, 5)]       # id, distance, rating


def nearest(ds):
    return [d[0] for d in sorted(ds, key=lambda d: (d[1], d[0]))]


def scored(ds):
    return [d[0] for d in sorted(ds, key=lambda d: (10 * d[1] - 4 * d[2], d[1], d[0]))]


print(nearest(drivers), scored(drivers))
print(nearest(drivers)[:2])
```

```text
['b', 'a', 'c'] ['a', 'b', 'c']
['b', 'a']
```

Nearest puts `b` first because it is on the doorstep; the scored rule prefers `a` (a five-star driver one cell away) over a one-star driver at distance zero. `Dispatcher` calls whichever strategy it was given and never contains distance math. You write the filtered, validated version in the editor below.

## Step 3: claim, then offer

### By hand

The spatial index may be a few seconds stale or list a driver in two cells, so it can only **suggest**. Ownership lives on the driver: `try_reserve()` flips `AVAILABLE → RESERVED` atomically, and only the winner makes the offer. A loser, or a driver who declines or times out, falls through to the next ranked candidate. No lock covers the fleet; contention exists only between riders who want the *same* driver.

### Step 1: a waterfall

```python
drivers = {"d1": "AVAILABLE", "d2": "RESERVED", "d3": "AVAILABLE"}
answers = {"d1": False, "d3": True}
offered = []

for driver in ["d1", "d2", "d3"]:
    if drivers[driver] != "AVAILABLE":
        continue                           # a rival claimed it: skip, no offer
    drivers[driver] = "RESERVED"
    offered.append(driver)
    if answers[driver]:
        drivers[driver] = "ON_TRIP"
        break
    drivers[driver] = "AVAILABLE"          # declined: release

print(offered)
print(drivers)
```

```text
['d1', 'd3']
{'d1': 'AVAILABLE', 'd2': 'RESERVED', 'd3': 'ON_TRIP'}
```

`d1` was offered and declined, so it was released; `d2` was already claimed by someone else and was never offered; `d3` accepted. The release only runs if the status is still `RESERVED`, a detail you write in the editor below.

## Step 4: locations as an Observer

### By hand

Drivers publish locations onto a `LocationBus`. The grid index and a per-ride tracker both subscribe. Three rules: **copy** the subscriber list before notifying (the puzzle), **isolate** listeners so one that throws cannot stop the others, and **unsubscribe** when the ride ends.

### Step 1: a safe bus

```python
class Bus:
    def __init__(self):
        self.listeners = []

    def subscribe(self, fn):
        self.listeners.append(fn)

    def unsubscribe(self, fn):
        if fn in self.listeners:
            self.listeners.remove(fn)

    def publish(self, event):
        for fn in list(self.listeners):         # a copy: safe against self-removal
            try:
                fn(event)
            except Exception as error:           # isolated: one failure does not stop the rest
                print("listener failed:", error)


bus = Bus()
heard = []


def tracker(e):
    heard.append("tracker")
    bus.unsubscribe(tracker)


def broken(e):
    raise RuntimeError("socket closed")


bus.subscribe(lambda e: heard.append("map"))
bus.subscribe(tracker)
bus.subscribe(broken)
bus.subscribe(lambda e: heard.append("billing"))
bus.publish((3, 4))
bus.publish((3, 5))
print(heard)
```

```text
listener failed: socket closed
listener failed: socket closed
['map', 'tracker', 'billing', 'map', 'billing']
```

On the first publish the tracker unsubscribed itself and a broken listener threw, yet `billing` still heard it. On the second publish the tracker is gone, so it is not called again. In production the bus is in-process for the index and trackers, and a durable queue *between* services.

## Step 5: the full code

````carousel
```python
from __future__ import annotations

import logging
import math
import threading
import uuid
from abc import ABC, abstractmethod
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import Enum
from typing import Callable

log = logging.getLogger("ride")
AVG_KMH = 30.0


# ── Value objects ───────────────────────────────────────────────────
@dataclass(frozen=True)
class Location:
    lat: float
    lon: float

    def km_to(self, other: "Location") -> float:  # haversine
        p1, p2 = math.radians(self.lat), math.radians(other.lat)
        a = (math.sin((p2 - p1) / 2) ** 2
             + math.cos(p1) * math.cos(p2) * math.sin(math.radians(other.lon - self.lon) / 2) ** 2)
        return 2 * 6371.0088 * math.asin(math.sqrt(a))


@dataclass(frozen=True)
class FareQuote:
    quote_id: str
    base_cents: int
    multiplier: float
    amount_cents: int
    expires_at: datetime


# ── Observer: location feed ─────────────────────────────────────────
class LocationListener(ABC):
    @abstractmethod
    def on_location(self, driver_id: str, loc: Location) -> None: ...


class LocationBus:
    """Topic = a driver id, or '*' for every driver."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subs: dict[str, list[LocationListener]] = defaultdict(list)

    def subscribe(self, topic: str, listener: LocationListener) -> Callable[[], None]:
        with self._lock:
            self._subs[topic].append(listener)

        def unsubscribe() -> None:
            with self._lock:
                if listener in self._subs[topic]:
                    self._subs[topic].remove(listener)

        return unsubscribe

    def publish(self, driver_id: str, loc: Location) -> None:
        with self._lock:  # copy: listeners may unsubscribe while we notify
            targets = list(self._subs[driver_id]) + list(self._subs["*"])
        for listener in targets:
            try:
                listener.on_location(driver_id, loc)
            except Exception:  # one bad observer must not starve the others
                log.exception("location listener failed")


# ── Driver: owns its own atomic status ──────────────────────────────
class DriverStatus(Enum):
    OFFLINE = "offline"
    AVAILABLE = "available"
    RESERVED = "reserved"
    ON_TRIP = "on_trip"


class Driver:
    def __init__(self, driver_id: str, loc: Location, rating: float, bus: LocationBus) -> None:
        self.id, self.rating, self._bus = driver_id, rating, bus
        self._loc, self._status = loc, DriverStatus.AVAILABLE
        self._lock = threading.Lock()

    @property
    def location(self) -> Location:
        return self._loc

    @property
    def status(self) -> DriverStatus:
        return self._status

    def update_location(self, loc: Location) -> None:
        with self._lock:
            self._loc = loc
        self._bus.publish(self.id, loc)  # publish OUTSIDE the lock

    def _move(self, expected: DriverStatus, new: DriverStatus) -> bool:
        with self._lock:
            if self._status is not expected:
                return False
            self._status = new
            return True

    def try_reserve(self) -> bool:  # the one point that decides who gets this driver
        return self._move(DriverStatus.AVAILABLE, DriverStatus.RESERVED)

    def release(self) -> bool:
        return self._move(DriverStatus.RESERVED, DriverStatus.AVAILABLE)

    def start_trip(self) -> bool:
        return self._move(DriverStatus.RESERVED, DriverStatus.ON_TRIP)

    def finish_trip(self) -> bool:
        return self._move(DriverStatus.ON_TRIP, DriverStatus.AVAILABLE)


# ── Spatial index: a HINT, subscribed to the bus ────────────────────
class GridIndex(LocationListener):
    KM_PER_DEG = 111.195

    def __init__(self, cell_deg: float = 0.01) -> None:  # ~1.1 km cells
        self._deg, self._lock = cell_deg, threading.RLock()
        self._cells: dict[tuple[int, int], dict[str, Driver]] = {}
        self._cell_of: dict[str, tuple[int, int]] = {}
        self._drivers: dict[str, Driver] = {}

    def _key(self, loc: Location) -> tuple[int, int]:
        return math.floor(loc.lat / self._deg), math.floor(loc.lon / self._deg)

    def add(self, driver: Driver) -> None:
        with self._lock:
            key = self._key(driver.location)
            self._drivers[driver.id] = driver
            self._cell_of[driver.id] = key
            self._cells.setdefault(key, {})[driver.id] = driver

    def on_location(self, driver_id: str, loc: Location) -> None:
        with self._lock:
            old, new = self._cell_of.get(driver_id), self._key(loc)
            if old is None or old == new:
                return
            self._cells[old].pop(driver_id, None)
            self._cells.setdefault(new, {})[driver_id] = self._drivers[driver_id]
            self._cell_of[driver_id] = new

    def nearby(self, loc: Location, radius_km: float) -> list[Driver]:
        lat_rings = math.ceil(radius_km / (self._deg * self.KM_PER_DEG))
        lon_km = max(self.KM_PER_DEG * math.cos(math.radians(loc.lat)), 1e-6)
        lon_rings = math.ceil(radius_km / (self._deg * lon_km))
        ci, cj = self._key(loc)
        with self._lock:  # short critical section: copy candidates, compute outside
            found = [d for di in range(-lat_rings, lat_rings + 1) for dj in range(-lon_rings, lon_rings + 1)
                     for d in self._cells.get((ci + di, cj + dj), {}).values()]
        return [d for d in found if d.status is DriverStatus.AVAILABLE and d.location.km_to(loc) <= radius_km]

    def supply_near(self, loc: Location, radius_km: float) -> int:
        return len(self.nearby(loc, radius_km))


# ── Strategy 1: matching ────────────────────────────────────────────
class MatchingStrategy(ABC):
    @abstractmethod
    def rank(self, pickup: Location, candidates: list[Driver]) -> list[Driver]:
        """Best first. Returns a LIST so the dispatcher can fall back on decline."""


class NearestFirst(MatchingStrategy):
    def rank(self, pickup, candidates):
        return sorted(candidates, key=lambda d: d.location.km_to(pickup))


class ScoredMatch(MatchingStrategy):
    def __init__(self, distance_weight: float = 1.0, rating_weight: float = 0.5) -> None:
        self._wd, self._wr = distance_weight, rating_weight

    def rank(self, pickup, candidates):  # lower score is better
        return sorted(candidates, key=lambda d: self._wd * d.location.km_to(pickup) - self._wr * d.rating)


# ── Strategy 2: pricing (+ surge provider + expiring quote) ─────────
@dataclass(frozen=True)
class Trip:
    pickup: Location
    dropoff: Location

    @property
    def km(self) -> float:
        return self.pickup.km_to(self.dropoff)

    @property
    def minutes(self) -> float:
        return self.km / AVG_KMH * 60


class PricingStrategy(ABC):
    @abstractmethod
    def fare_cents(self, trip: Trip) -> int: ...


class MeteredPricing(PricingStrategy):
    def __init__(self, base=250, per_km=120, per_min=30, minimum=500) -> None:
        self._base, self._km, self._min, self._floor = base, per_km, per_min, minimum

    def fare_cents(self, trip):
        return max(self._floor, round(self._base + self._km * trip.km + self._min * trip.minutes))


class FlatRatePricing(PricingStrategy):
    def __init__(self, flat_cents: int) -> None:
        self._flat = flat_cents

    def fare_cents(self, trip):
        return self._flat


class SurgeProvider(ABC):
    @abstractmethod
    def multiplier(self, pickup: Location) -> float: ...


class FixedSurge(SurgeProvider):
    def __init__(self, value: float = 1.0) -> None:
        self._v = value

    def multiplier(self, pickup):
        return self._v


class SupplyDemandSurge(SurgeProvider):
    """Asking for a price is the demand signal. Real systems window and decay this."""

    def __init__(self, index: GridIndex, radius_km: float = 3.0, cap: float = 3.0) -> None:
        self._index, self._radius, self._cap = index, radius_km, cap
        self._demand: dict[tuple[int, int], int] = defaultdict(int)
        self._lock = threading.Lock()

    def multiplier(self, pickup):
        cell = (round(pickup.lat / 0.05), round(pickup.lon / 0.05))
        with self._lock:
            self._demand[cell] += 1
            demand = self._demand[cell]
        ratio = demand / max(self._index.supply_near(pickup, self._radius), 1)
        return 1.0 if ratio <= 1 else round(min(self._cap, 1 + 0.5 * (ratio - 1)), 1)


class QuoteExpired(Exception):
    pass


class PricingService:
    def __init__(self, strategy: PricingStrategy, surge: SurgeProvider,
                 clock: Callable[[], datetime] = datetime.now, ttl: timedelta = timedelta(minutes=2)) -> None:
        self._strategy, self._surge, self._now, self._ttl = strategy, surge, clock, ttl
        self._quotes: dict[str, FareQuote] = {}
        self._lock = threading.Lock()

    def quote(self, pickup: Location, dropoff: Location) -> FareQuote:
        base = self._strategy.fare_cents(Trip(pickup, dropoff))
        mult = self._surge.multiplier(pickup)
        q = FareQuote(uuid.uuid4().hex[:8], base, mult, round(base * mult), self._now() + self._ttl)
        with self._lock:
            self._quotes[q.quote_id] = q
        return q

    def redeem(self, quote_id: str) -> FareQuote:  # single use; expired quotes are rejected
        with self._lock:
            q = self._quotes.pop(quote_id, None)
        if q is None or self._now() > q.expires_at:
            raise QuoteExpired("price expired - request a new quote")
        return q


# ── Ride: guarded state machine ─────────────────────────────────────
class RideState(Enum):
    REQUESTED = "requested"
    MATCHED = "matched"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    NO_DRIVER = "no_driver"


_ALLOWED = {
    RideState.REQUESTED: {RideState.MATCHED, RideState.NO_DRIVER, RideState.CANCELLED},
    RideState.MATCHED: {RideState.IN_PROGRESS, RideState.CANCELLED},
    RideState.IN_PROGRESS: {RideState.COMPLETED},
}


class IllegalTransition(Exception):
    pass


class NoDriverAvailable(Exception):
    pass


class Ride:
    def __init__(self, rider_id: str, pickup: Location, dropoff: Location, quote: FareQuote) -> None:
        self.id, self.rider_id = uuid.uuid4().hex[:8], rider_id
        self.pickup, self.dropoff, self.quote = pickup, dropoff, quote
        self.driver: Driver | None = None
        self.state = RideState.REQUESTED
        self._lock = threading.Lock()

    def move(self, to: RideState) -> None:
        with self._lock:
            if to not in _ALLOWED.get(self.state, set()):
                raise IllegalTransition(f"{self.state.name} -> {to.name}")
            self.state = to


class RideTracker(LocationListener):
    """The rider's live map: one per active ride, unsubscribed when the ride ends."""

    def __init__(self, ride: Ride, sink: Callable[[str, Location, float], None]) -> None:
        self._ride, self._sink = ride, sink

    def on_location(self, driver_id: str, loc: Location) -> None:
        target = self._ride.pickup if self._ride.state is RideState.MATCHED else self._ride.dropoff
        self._sink(self._ride.id, loc, round(loc.km_to(target) / AVG_KMH * 60, 1))  # ETA minutes


class DriverGateway(ABC):  # port: push notification + accept/decline within a timeout
    @abstractmethod
    def offer(self, driver: Driver, ride: Ride) -> bool: ...


# ── Dispatcher: orchestration only ──────────────────────────────────
class Dispatcher:
    RADIUS_KM, MAX_OFFERS = 5.0, 3

    def __init__(self, index: GridIndex, pricing: PricingService, gateway: DriverGateway,
                 bus: LocationBus, matcher: MatchingStrategy,
                 sink: Callable[[str, Location, float], None] = lambda *_: None) -> None:
        self._index, self._pricing, self._gateway, self._bus = index, pricing, gateway, bus
        self._matcher, self._sink = matcher, sink
        self._unsubscribe: dict[str, Callable[[], None]] = {}
        self._lock = threading.Lock()

    def request_ride(self, rider_id: str, pickup: Location, dropoff: Location, quote_id: str) -> Ride:
        quote = self._pricing.redeem(quote_id)  # price is locked BEFORE the search
        ride = Ride(rider_id, pickup, dropoff, quote)
        ranked = self._matcher.rank(pickup, self._index.nearby(pickup, self.RADIUS_KM))
        for driver in ranked[: self.MAX_OFFERS]:
            if not driver.try_reserve():  # lost the race to another rider: next candidate
                continue
            if self._gateway.offer(driver, ride):
                ride.driver = driver
                ride.move(RideState.MATCHED)
                unsub = self._bus.subscribe(driver.id, RideTracker(ride, self._sink))
                with self._lock:
                    self._unsubscribe[ride.id] = unsub
                return ride
            driver.release()  # declined / timed out: back to the pool, try the next
        ride.move(RideState.NO_DRIVER)
        raise NoDriverAvailable(ride.id)

    def start(self, ride: Ride) -> None:
        ride.move(RideState.IN_PROGRESS)
        ride.driver.start_trip()

    def complete(self, ride: Ride) -> int:
        ride.move(RideState.COMPLETED)
        self._end(ride)
        ride.driver.finish_trip()
        ride.driver.update_location(ride.dropoff)
        return ride.quote.amount_cents  # the locked price, not a recomputed one

    def cancel(self, ride: Ride) -> None:
        ride.move(RideState.CANCELLED)  # only legal from REQUESTED / MATCHED
        self._end(ride)
        if ride.driver is not None:
            ride.driver.release()

    def _end(self, ride: Ride) -> None:
        with self._lock:
            unsub = self._unsubscribe.pop(ride.id, None)
        if unsub:
            unsub()  # avoid the lapsed-listener leak


if __name__ == "__main__":
    HOME = Location(12.9716, 77.5946)

    def north(km: float) -> Location:
        return Location(HOME.lat + km / 111.195, HOME.lon)

    class ScriptedGateway(DriverGateway):
        def __init__(self) -> None:
            self.decline: set[str] = set()
            self.offered: list[str] = []

        def offer(self, driver, ride) -> bool:
            self.offered.append(driver.id)
            return driver.id not in self.decline

    def world(drivers: dict[str, tuple[float, float]], surge: SurgeProvider | None = None, matcher=None):
        bus, index = LocationBus(), GridIndex()
        bus.subscribe("*", index)
        objs = {}
        for did, (km, rating) in drivers.items():
            objs[did] = Driver(did, north(km), rating, bus)
            index.add(objs[did])
        now = [datetime(2026, 1, 1, 9, 0)]
        pricing = PricingService(MeteredPricing(), surge or FixedSurge(1.0), clock=lambda: now[0])
        gw, updates = ScriptedGateway(), []
        disp = Dispatcher(index, pricing, gw, bus, matcher or NearestFirst(), sink=lambda *a: updates.append(a))
        return disp, pricing, gw, objs, index, now, updates

    # 1) matching strategies disagree: nearest vs distance+rating
    pickup = HOME
    _, _, _, objs, idx, _, _ = world({"A": (1.0, 4.0), "B": (1.4, 5.0)})
    cands = idx.nearby(pickup, 5)
    assert NearestFirst().rank(pickup, cands)[0].id == "A"
    assert ScoredMatch(1.0, 0.5).rank(pickup, cands)[0].id == "B"

    # 2) offer waterfall: nearest declines -> next driver gets it; decliner is released
    disp, pricing, gw, objs, _, _, _ = world({"A": (1.0, 4.0), "B": (1.4, 4.0)})
    gw.decline.add("A")
    q = pricing.quote(pickup, north(10))
    ride = disp.request_ride("r1", pickup, north(10), q.quote_id)
    assert ride.driver.id == "B" and gw.offered == ["A", "B"]
    assert objs["A"].status is DriverStatus.AVAILABLE and objs["B"].status is DriverStatus.RESERVED

    # 3) lifecycle + locked price + location observer (tracker) + unsubscribe
    disp, pricing, gw, objs, idx, _, updates = world({"A": (1.0, 4.0)})
    q = pricing.quote(pickup, north(10))
    ride = disp.request_ride("r1", pickup, north(10), q.quote_id)
    objs["A"].update_location(north(0.5))
    assert updates and updates[-1][0] == ride.id and updates[-1][2] > 0  # rider sees driver + ETA
    disp.start(ride)
    objs["A"].update_location(north(5))
    assert disp.complete(ride) == q.amount_cents
    seen = len(updates)
    objs["A"].update_location(north(9))
    assert len(updates) == seen, "tracker must be unsubscribed after the ride"
    assert objs["A"].status is DriverStatus.AVAILABLE
    try:
        disp.cancel(ride)
        raise SystemExit("cannot cancel a completed ride")
    except IllegalTransition:
        pass

    # 4) location observer keeps the index current: a far driver drives into range
    disp, pricing, gw, objs, idx, _, _ = world({"far": (30.0, 4.0)})
    assert idx.nearby(pickup, 5) == []
    objs["far"].update_location(north(2.0))
    assert [d.id for d in idx.nearby(pickup, 5)] == ["far"]

    # 5) atomic claim: 20 riders, 3 drivers -> exactly 3 matches, no driver twice
    disp, pricing, gw, objs, _, _, _ = world({"D1": (1.0, 4.5), "D2": (1.2, 4.5), "D3": (1.4, 4.5)})
    quotes = [pricing.quote(pickup, north(5)) for _ in range(20)]
    rides, misses, start = [], [], threading.Barrier(20)

    def rider(i: int) -> None:
        start.wait()
        try:
            rides.append(disp.request_ride(f"r{i}", pickup, north(5), quotes[i].quote_id))
        except NoDriverAvailable:
            misses.append(i)

    ts = [threading.Thread(target=rider, args=(i,)) for i in range(20)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert len(rides) == 3 and len(misses) == 17, (len(rides), len(misses))
    assert len({r.driver.id for r in rides}) == 3

    # 6) surge: demand outruns supply, quote is frozen, then expires
    disp, pricing, gw, objs, idx, now, _ = world({"A": (1.0, 4.0)})
    pricing._surge = SupplyDemandSurge(idx)
    qs = [pricing.quote(pickup, north(10)) for _ in range(5)]
    assert [q.multiplier for q in qs] == [1.0, 1.5, 2.0, 2.5, 3.0]
    assert qs[-1].amount_cents == round(qs[-1].base_cents * 3.0)
    now[0] += timedelta(minutes=3)
    try:
        disp.request_ride("r1", pickup, north(10), qs[0].quote_id)
        raise SystemExit("expired quote must be rejected")
    except QuoteExpired:
        pass

    # 7) flat-rate strategy plugs in without touching Dispatcher
    flat = PricingService(FlatRatePricing(1500), FixedSurge(1.0))
    assert flat.quote(pickup, north(30)).amount_cents == 1500
    print("ride-sharing ok")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Lld.RideSharing;

public static class Const { public const double AvgKmh = 30.0; }

// ── Value objects ───────────────────────────────────────────────────
public readonly record struct Location(double Lat, double Lon)
{
    public double KmTo(Location o) // haversine
    {
        double r(double d) => d * Math.PI / 180;
        var a = Math.Pow(Math.Sin((r(o.Lat) - r(Lat)) / 2), 2)
              + Math.Cos(r(Lat)) * Math.Cos(r(o.Lat)) * Math.Pow(Math.Sin(r(o.Lon - Lon) / 2), 2);
        return 2 * 6371.0088 * Math.Asin(Math.Sqrt(a));
    }
}

public sealed record FareQuote(string QuoteId, int BaseCents, double Multiplier, int AmountCents, DateTimeOffset ExpiresAt);

// ── Observer: location feed ─────────────────────────────────────────
public interface ILocationListener
{
    void OnLocation(string driverId, Location loc);
}

public sealed class LocationBus
{
    private readonly object _gate = new();
    private readonly Dictionary<string, List<ILocationListener>> _subs = new();

    public IDisposable Subscribe(string topic, ILocationListener listener) // topic = driver id or "*"
    {
        lock (_gate)
        {
            if (!_subs.TryGetValue(topic, out var list)) _subs[topic] = list = new();
            list.Add(listener);
        }
        return new Unsub(() => { lock (_gate) _subs[topic].Remove(listener); });
    }

    public void Publish(string driverId, Location loc)
    {
        List<ILocationListener> targets;
        lock (_gate) // copy: listeners may unsubscribe while we notify
            targets = Get(driverId).Concat(Get("*")).ToList();
        foreach (var l in targets)
            try { l.OnLocation(driverId, loc); }
            catch (Exception e) { Console.Error.WriteLine($"listener failed: {e.Message}"); } // isolate observers
    }

    private IEnumerable<ILocationListener> Get(string topic) =>
        _subs.TryGetValue(topic, out var l) ? l : Enumerable.Empty<ILocationListener>();

    private sealed class Unsub(Action a) : IDisposable { public void Dispose() => a(); }
}

// ── Driver: owns its own atomic status ──────────────────────────────
public enum DriverStatus { Offline, Available, Reserved, OnTrip }

public sealed class Driver(string id, Location loc, double rating, LocationBus bus)
{
    private readonly object _locGate = new();
    private int _status = (int)DriverStatus.Available;
    private Location _loc = loc;

    public string Id { get; } = id;
    public double Rating { get; } = rating;
    public Location Location { get { lock (_locGate) return _loc; } }
    public DriverStatus Status => (DriverStatus)Volatile.Read(ref _status);

    public void UpdateLocation(Location l)
    {
        lock (_locGate) _loc = l;
        bus.Publish(Id, l); // publish OUTSIDE the lock
    }

    private bool Move(DriverStatus from, DriverStatus to) =>
        Interlocked.CompareExchange(ref _status, (int)to, (int)from) == (int)from; // lock-free CAS

    public bool TryReserve() => Move(DriverStatus.Available, DriverStatus.Reserved); // decides who gets this driver
    public bool Release() => Move(DriverStatus.Reserved, DriverStatus.Available);
    public bool StartTrip() => Move(DriverStatus.Reserved, DriverStatus.OnTrip);
    public bool FinishTrip() => Move(DriverStatus.OnTrip, DriverStatus.Available);
}

// ── Spatial index: a HINT, subscribed to the bus ────────────────────
public sealed class GridIndex(double cellDeg = 0.01) : ILocationListener
{
    private const double KmPerDeg = 111.195;
    private readonly object _gate = new();
    private readonly Dictionary<(int, int), Dictionary<string, Driver>> _cells = new();
    private readonly Dictionary<string, (int, int)> _cellOf = new();
    private readonly Dictionary<string, Driver> _drivers = new();

    private (int, int) Key(Location l) => ((int)Math.Floor(l.Lat / cellDeg), (int)Math.Floor(l.Lon / cellDeg));

    public void Add(Driver d)
    {
        lock (_gate)
        {
            var k = Key(d.Location);
            _drivers[d.Id] = d;
            _cellOf[d.Id] = k;
            Cell(k)[d.Id] = d;
        }
    }

    public void OnLocation(string driverId, Location loc)
    {
        lock (_gate)
        {
            if (!_cellOf.TryGetValue(driverId, out var old)) return;
            var next = Key(loc);
            if (old == next) return;
            Cell(old).Remove(driverId);
            Cell(next)[driverId] = _drivers[driverId];
            _cellOf[driverId] = next;
        }
    }

    public List<Driver> Nearby(Location loc, double radiusKm)
    {
        var latRings = (int)Math.Ceiling(radiusKm / (cellDeg * KmPerDeg));
        var lonKm = Math.Max(KmPerDeg * Math.Cos(loc.Lat * Math.PI / 180), 1e-6);
        var lonRings = (int)Math.Ceiling(radiusKm / (cellDeg * lonKm));
        var (ci, cj) = Key(loc);
        List<Driver> found = new();
        lock (_gate) // short critical section: copy candidates, compute outside
            for (var di = -latRings; di <= latRings; di++)
                for (var dj = -lonRings; dj <= lonRings; dj++)
                    if (_cells.TryGetValue((ci + di, cj + dj), out var cell)) found.AddRange(cell.Values);
        return found.Where(d => d.Status == DriverStatus.Available && d.Location.KmTo(loc) <= radiusKm).ToList();
    }

    public int SupplyNear(Location loc, double radiusKm) => Nearby(loc, radiusKm).Count;

    private Dictionary<string, Driver> Cell((int, int) k) =>
        _cells.TryGetValue(k, out var c) ? c : _cells[k] = new();
}

// ── Strategy 1: matching ────────────────────────────────────────────
public interface IMatchingStrategy
{
    /// <summary>Best first. Returns a list so the dispatcher can fall back on decline.</summary>
    List<Driver> Rank(Location pickup, IEnumerable<Driver> candidates);
}

public sealed class NearestFirst : IMatchingStrategy
{
    public List<Driver> Rank(Location pickup, IEnumerable<Driver> c) =>
        c.OrderBy(d => d.Location.KmTo(pickup)).ToList();
}

public sealed class ScoredMatch(double distanceWeight = 1.0, double ratingWeight = 0.5) : IMatchingStrategy
{
    public List<Driver> Rank(Location pickup, IEnumerable<Driver> c) => // lower score is better
        c.OrderBy(d => distanceWeight * d.Location.KmTo(pickup) - ratingWeight * d.Rating).ToList();
}

// ── Strategy 2: pricing (+ surge provider + expiring quote) ─────────
public sealed record Trip(Location Pickup, Location Dropoff)
{
    public double Km => Pickup.KmTo(Dropoff);
    public double Minutes => Km / Const.AvgKmh * 60;
}

public interface IPricingStrategy
{
    int FareCents(Trip trip);
}

public sealed class MeteredPricing(int baseC = 250, int perKm = 120, int perMin = 30, int minimum = 500) : IPricingStrategy
{
    public int FareCents(Trip t) =>
        Math.Max(minimum, (int)Math.Round(baseC + perKm * t.Km + perMin * t.Minutes));
}

public sealed class FlatRatePricing(int flatCents) : IPricingStrategy
{
    public int FareCents(Trip t) => flatCents;
}

public interface ISurgeProvider
{
    double Multiplier(Location pickup);
}

public sealed class FixedSurge(double value = 1.0) : ISurgeProvider
{
    public double Multiplier(Location pickup) => value;
}

/// <summary>Asking for a price is the demand signal. Real systems window and decay this.</summary>
public sealed class SupplyDemandSurge(GridIndex index, double radiusKm = 3.0, double cap = 3.0) : ISurgeProvider
{
    private readonly ConcurrentDictionary<(int, int), int> _demand = new();

    public double Multiplier(Location p)
    {
        var cell = ((int)Math.Round(p.Lat / 0.05), (int)Math.Round(p.Lon / 0.05));
        var demand = _demand.AddOrUpdate(cell, 1, (_, v) => v + 1);
        var ratio = demand / (double)Math.Max(index.SupplyNear(p, radiusKm), 1);
        return ratio <= 1 ? 1.0 : Math.Round(Math.Min(cap, 1 + 0.5 * (ratio - 1)), 1);
    }
}

public sealed class QuoteExpiredException() : Exception("price expired - request a new quote");

public sealed class PricingService(IPricingStrategy strategy, ISurgeProvider surge, TimeProvider time)
{
    private readonly ConcurrentDictionary<string, FareQuote> _quotes = new();
    public ISurgeProvider Surge { get; set; } = surge;

    public FareQuote Quote(Location pickup, Location dropoff)
    {
        var baseCents = strategy.FareCents(new Trip(pickup, dropoff));
        var mult = Surge.Multiplier(pickup);
        var q = new FareQuote(Guid.NewGuid().ToString("N")[..8], baseCents, mult,
            (int)Math.Round(baseCents * mult), time.GetUtcNow().AddMinutes(2));
        _quotes[q.QuoteId] = q;
        return q;
    }

    public FareQuote Redeem(string quoteId) // single use; expired quotes are rejected
    {
        if (!_quotes.TryRemove(quoteId, out var q) || time.GetUtcNow() > q.ExpiresAt)
            throw new QuoteExpiredException();
        return q;
    }
}

// ── Ride: guarded state machine ─────────────────────────────────────
public enum RideState { Requested, Matched, InProgress, Completed, Cancelled, NoDriver }

public sealed class IllegalTransitionException(string m) : Exception(m);
public sealed class NoDriverAvailableException(string rideId) : Exception($"no driver for {rideId}");

public sealed class Ride(string riderId, Location pickup, Location dropoff, FareQuote quote)
{
    private static readonly Dictionary<RideState, RideState[]> Allowed = new()
    {
        [RideState.Requested] = new[] { RideState.Matched, RideState.NoDriver, RideState.Cancelled },
        [RideState.Matched] = new[] { RideState.InProgress, RideState.Cancelled },
        [RideState.InProgress] = new[] { RideState.Completed },
    };
    private readonly object _gate = new();

    public string Id { get; } = Guid.NewGuid().ToString("N")[..8];
    public string RiderId { get; } = riderId;
    public Location Pickup { get; } = pickup;
    public Location Dropoff { get; } = dropoff;
    public FareQuote Quote { get; } = quote;
    public Driver? Driver { get; set; }
    public RideState State { get; private set; } = RideState.Requested;

    public void Move(RideState to)
    {
        lock (_gate)
        {
            if (!Allowed.TryGetValue(State, out var next) || !next.Contains(to))
                throw new IllegalTransitionException($"{State} -> {to}");
            State = to;
        }
    }
}

/// <summary>The rider's live map: one per active ride, disposed when the ride ends.</summary>
public sealed class RideTracker(Ride ride, Action<string, Location, double> sink) : ILocationListener
{
    public void OnLocation(string driverId, Location loc)
    {
        var target = ride.State == RideState.Matched ? ride.Pickup : ride.Dropoff;
        sink(ride.Id, loc, Math.Round(loc.KmTo(target) / Const.AvgKmh * 60, 1)); // ETA minutes
    }
}

public interface IDriverGateway // port: push notification + accept/decline within a timeout
{
    bool Offer(Driver driver, Ride ride);
}

// ── Dispatcher: orchestration only ──────────────────────────────────
public sealed class Dispatcher(GridIndex index, PricingService pricing, IDriverGateway gateway,
    LocationBus bus, IMatchingStrategy matcher, Action<string, Location, double>? sink = null)
{
    private const double RadiusKm = 5.0;
    private const int MaxOffers = 3;
    private readonly ConcurrentDictionary<string, IDisposable> _subs = new();

    public Ride RequestRide(string riderId, Location pickup, Location dropoff, string quoteId)
    {
        var quote = pricing.Redeem(quoteId); // price is locked BEFORE the search
        var ride = new Ride(riderId, pickup, dropoff, quote);
        var ranked = matcher.Rank(pickup, index.Nearby(pickup, RadiusKm)).Take(MaxOffers);
        foreach (var driver in ranked)
        {
            if (!driver.TryReserve()) continue; // lost the race to another rider: next candidate
            if (gateway.Offer(driver, ride))
            {
                ride.Driver = driver;
                ride.Move(RideState.Matched);
                _subs[ride.Id] = bus.Subscribe(driver.Id, new RideTracker(ride, sink ?? ((_, _, _) => { })));
                return ride;
            }
            driver.Release(); // declined / timed out: back to the pool, try the next
        }
        ride.Move(RideState.NoDriver);
        throw new NoDriverAvailableException(ride.Id);
    }

    public void Start(Ride ride) { ride.Move(RideState.InProgress); ride.Driver!.StartTrip(); }

    public int Complete(Ride ride)
    {
        ride.Move(RideState.Completed);
        End(ride);
        ride.Driver!.FinishTrip();
        ride.Driver.UpdateLocation(ride.Dropoff);
        return ride.Quote.AmountCents; // the locked price, not a recomputed one
    }

    public void Cancel(Ride ride)
    {
        ride.Move(RideState.Cancelled); // only legal from Requested / Matched
        End(ride);
        ride.Driver?.Release();
    }

    private void End(Ride ride)
    {
        if (_subs.TryRemove(ride.Id, out var sub)) sub.Dispose(); // avoid the lapsed-listener leak
    }
}

public static class Program
{
    private static readonly Location Home = new(12.9716, 77.5946);
    private static Location North(double km) => new(Home.Lat + km / 111.195, Home.Lon);
    private static void Check(bool ok, string what) { if (!ok) throw new Exception(what); }

    private sealed class ManualTime : TimeProvider
    {
        private long _ticks = new DateTimeOffset(2026, 1, 1, 9, 0, 0, TimeSpan.Zero).UtcTicks;
        public void Advance(TimeSpan by) => Interlocked.Add(ref _ticks, by.Ticks);
        public override DateTimeOffset GetUtcNow() => new(Interlocked.Read(ref _ticks), TimeSpan.Zero);
    }

    private sealed class ScriptedGateway : IDriverGateway
    {
        public HashSet<string> Decline { get; } = new();
        public List<string> Offered { get; } = new();
        public bool Offer(Driver d, Ride r) { lock (Offered) Offered.Add(d.Id); return !Decline.Contains(d.Id); }
    }

    private sealed class World
    {
        public required Dispatcher Disp; public required PricingService Pricing; public required ScriptedGateway Gw;
        public required Dictionary<string, Driver> Drivers; public required GridIndex Index; public required ManualTime Time;
        public required List<(string, Location, double)> Updates;
    }

    private static World Build(Dictionary<string, (double Km, double Rating)> drivers, IMatchingStrategy? matcher = null)
    {
        var bus = new LocationBus();
        var index = new GridIndex();
        bus.Subscribe("*", index);
        var objs = drivers.ToDictionary(k => k.Key, k => new Driver(k.Key, North(k.Value.Km), k.Value.Rating, bus));
        foreach (var d in objs.Values) index.Add(d);
        var time = new ManualTime();
        var pricing = new PricingService(new MeteredPricing(), new FixedSurge(), time);
        var gw = new ScriptedGateway();
        var updates = new List<(string, Location, double)>();
        return new World
        {
            Disp = new Dispatcher(index, pricing, gw, bus, matcher ?? new NearestFirst(),
                (a, b, c) => { lock (updates) updates.Add((a, b, c)); }),
            Pricing = pricing, Gw = gw, Drivers = objs, Index = index, Time = time, Updates = updates,
        };
    }

    public static void Main()
    {
        // 1) matching strategies disagree: nearest vs distance+rating
        var w = Build(new() { ["A"] = (1.0, 4.0), ["B"] = (1.4, 5.0) });
        var cands = w.Index.Nearby(Home, 5);
        Check(new NearestFirst().Rank(Home, cands)[0].Id == "A", "nearest");
        Check(new ScoredMatch(1.0, 0.5).Rank(Home, cands)[0].Id == "B", "scored");

        // 2) offer waterfall: nearest declines -> next driver gets it; decliner is released
        w = Build(new() { ["A"] = (1.0, 4.0), ["B"] = (1.4, 4.0) });
        w.Gw.Decline.Add("A");
        var q = w.Pricing.Quote(Home, North(10));
        var ride = w.Disp.RequestRide("r1", Home, North(10), q.QuoteId);
        Check(ride.Driver!.Id == "B" && w.Gw.Offered.SequenceEqual(new[] { "A", "B" }), "waterfall");
        Check(w.Drivers["A"].Status == DriverStatus.Available && w.Drivers["B"].Status == DriverStatus.Reserved, "statuses");

        // 3) lifecycle + locked price + location observer (tracker) + unsubscribe
        w = Build(new() { ["A"] = (1.0, 4.0) });
        var updates = w.Updates;
        q = w.Pricing.Quote(Home, North(10));
        ride = w.Disp.RequestRide("r1", Home, North(10), q.QuoteId);
        w.Drivers["A"].UpdateLocation(North(0.5));
        Check(updates.Count > 0 && updates[^1].Item1 == ride.Id && updates[^1].Item3 > 0, "tracker update");
        w.Disp.Start(ride);
        w.Drivers["A"].UpdateLocation(North(5));
        Check(w.Disp.Complete(ride) == q.AmountCents, "locked price");
        var seen = updates.Count;
        w.Drivers["A"].UpdateLocation(North(9));
        Check(updates.Count == seen, "tracker must be unsubscribed after the ride");
        Check(w.Drivers["A"].Status == DriverStatus.Available, "driver freed");
        try { w.Disp.Cancel(ride); throw new Exception("cannot cancel a completed ride"); }
        catch (IllegalTransitionException) { }

        // 4) location observer keeps the index current: a far driver drives into range
        w = Build(new() { ["far"] = (30.0, 4.0) });
        Check(w.Index.Nearby(Home, 5).Count == 0, "out of range");
        w.Drivers["far"].UpdateLocation(North(2.0));
        Check(w.Index.Nearby(Home, 5).Select(d => d.Id).SequenceEqual(new[] { "far" }), "index follows the bus");

        // 5) atomic claim: 20 riders, 3 drivers -> exactly 3 matches, no driver twice
        w = Build(new() { ["D1"] = (1.0, 4.5), ["D2"] = (1.2, 4.5), ["D3"] = (1.4, 4.5) });
        var quotes = Enumerable.Range(0, 20).Select(_ => w.Pricing.Quote(Home, North(5))).ToArray();
        var rides = new ConcurrentBag<Ride>();
        var misses = 0;
        using (var start = new Barrier(20))
            Task.WaitAll(Enumerable.Range(0, 20).Select(i => Task.Factory.StartNew(() =>
            {
                start.SignalAndWait();
                try { rides.Add(w.Disp.RequestRide($"r{i}", Home, North(5), quotes[i].QuoteId)); }
                catch (NoDriverAvailableException) { Interlocked.Increment(ref misses); }
            }, TaskCreationOptions.LongRunning)).ToArray());
        Check(rides.Count == 3 && misses == 17, $"matches={rides.Count} misses={misses}");
        Check(rides.Select(r => r.Driver!.Id).Distinct().Count() == 3, "driver assigned twice");

        // 6) surge: demand outruns supply, quote is frozen, then expires
        w = Build(new() { ["A"] = (1.0, 4.0) });
        w.Pricing.Surge = new SupplyDemandSurge(w.Index);
        var qs = Enumerable.Range(0, 5).Select(_ => w.Pricing.Quote(Home, North(10))).ToArray();
        Check(qs.Select(x => x.Multiplier).SequenceEqual(new[] { 1.0, 1.5, 2.0, 2.5, 3.0 }), "surge ladder");
        Check(qs[^1].AmountCents == (int)Math.Round(qs[^1].BaseCents * 3.0), "surge amount");
        w.Time.Advance(TimeSpan.FromMinutes(3));
        try { w.Disp.RequestRide("r1", Home, North(10), qs[0].QuoteId); throw new Exception("expired quote must be rejected"); }
        catch (QuoteExpiredException) { }

        // 7) flat-rate strategy plugs in without touching Dispatcher
        var flat = new PricingService(new FlatRatePricing(1500), new FixedSurge(), TimeProvider.System);
        Check(flat.Quote(Home, North(30)).AmountCents == 1500, "flat rate");
        Console.WriteLine("ride-sharing ok");
    }
}
```
````

**Reading the code once:** `Dispatcher` contains no distance math, no price math and no `if tier ==`. Everything that varies sits behind an interface (`MatchingStrategy`, `PricingStrategy`, `SurgeProvider`, `DriverGateway`), and everything shared and mutable (`Driver.status`, `GridIndex`, `LocationBus`) owns its own small lock.

**Extension points:** a premium tier injects `ScoredMatch`; an airport route selects `FlatRatePricing`; pooling is a new strategy that returns drivers already on a compatible route; a cancellation penalty is a new observer on ride events.

```mermaid
stateDiagram-v2
  [*] --> AVAILABLE
  AVAILABLE --> RESERVED: try_reserve
  RESERVED --> AVAILABLE: declined, timeout, cancel
  RESERVED --> ON_TRIP: accept
  ON_TRIP --> AVAILABLE: complete
```

## Concurrency and edge cases

| # | Scenario | Risk | Mitigation |
| :--- | :--- | :--- | :--- |
| 1 | Two riders pick the same nearest driver | Double assignment | An atomic `try_reserve`; the loser takes the next candidate |
| 2 | A global fleet lock around the search | Throughput is one over the search time | Search a snapshot; hold only the per-driver CAS |
| 3 | A driver sits on a cell boundary | Listed twice or stale | The index is a hint; the driver status owns availability |
| 4 | A driver declines or times out | A full re-search | `rank()` returns a list; waterfall |
| 5 | An offer is out and the rider cancels | The driver stuck `RESERVED` | Cancel releases the driver; expiry also releases |
| 6 | Surge changes between display and confirm | A price dispute | An immutable quote with expiry and single use |
| 7 | A quote is reused | Free re-priced rides | `redeem` consumes the quote |
| 8 | A location storm (every 4 s per driver) | Index lock and fan-out overload | Short critical sections; throttle; shard by cell |
| 9 | A tracker never unsubscribes | A leak and pushes to dead sessions | Unsubscribe on complete or cancel |
| 10 | One observer throws | The others never hear | Catch per listener; copy the list |
| 11 | An illegal jump (complete a cancelled ride) | Corrupt billing | A transition table; raise on illegal moves |
| 12 | A late location update | The index shows an old cell | The next publish repairs it; matching re-checks status |
| 13 | Several dispatcher nodes | An in-memory CAS is not enough | The status CAS moves to shared storage |
| 14 | Money as floats | Rounding drift | Integer cents; round once |
| 15 | No driver exists | A dangling ride | Terminal `NO_DRIVER`; void the quote |

## Edges and when not to use the fancy version

| Situation | Do this instead |
| :--- | :--- |
| One city, a few dozen drivers | A flat list scan is fine outside any lock |
| Only one matching rule ever | A function, not a strategy hierarchy |
| One process, no real concurrency | Skip the CAS; name where it goes |
| Pooling or batch matching | Mention bipartite matching and move on |

| Index | Search | Notes |
| :--- | :--- | :--- |
| Flat list | O(N) scan | A demo; never inside a global lock |
| Grid cells | A neighbour-ring scan | Easy to explain and code |
| Geohash or H3 | The same idea with hierarchical cells | Production; shard by cell |
| Quadtree | Adapts to density | Rebalancing cost |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "Different matching rules" | A `MatchingStrategy` returning a ranked list |
| "Surge pricing" | A surge provider and a locked, expiring quote |
| "Two riders, one driver" | An atomic reserve on the driver |
| "Live driver location" | An Observer bus; copy, isolate, unsubscribe |
| "Millions of drivers" | Shard the index by cell; the CAS in shared storage |

## A recipe

```mermaid
flowchart TD
  A["Quote: integer cents, locked"] --> B["Index: nearby hint"]
  B --> C["Rank: a list"]
  C --> D["Claim: atomic reserve"]
  D --> E["Offer: accept or release"]
  E --> F["Track: Observer bus"]
```

## Tricks and traps

> [!pitfall]
> **One driver, two riders, then no drivers at all.** A dispatch service read the nearest driver, then set `available = False`, as two steps. Two riders in the same block read the **same** driver before either wrote, and both got a confirmation. The quick fix was one global mutex around the whole function, which was correct, but the scan over every driver (with trigonometry each) now ran **inside** that lock. During a New Year's surge the lock capped throughput at a few hundred matches per second; queues grew, gateways timed out, and apps showed "no cars available" everywhere. **Fix:** shard drivers by cell and search **without a lock** against the index, make the claim a tiny atomic `AVAILABLE → RESERVED` on the driver, and rank to a short list so a lost claim falls to candidate two instantly.

| Smell | Fix |
| :--- | :--- |
| `if tier == "premium"` inside `RideService` | Inject a `MatchingStrategy` or `PricingStrategy` |
| `find_nearest()` returns one driver | A ranked list and a waterfall |
| Check `available`, then set it | An atomic `try_reserve` |
| One global lock over the fleet | Per-driver CAS and a sharded index |
| Heavy math inside the critical section | Compute on a snapshot; lock only the flip |
| Recomputing the price at completion | A locked quote, single use |
| Float money | Integer cents |
| The dispatcher notifies riders directly | A `LocationBus`; the dispatcher knows only the bus |
| Observers never removed | Unsubscribe on ride end |
| One failing observer kills the feed | Isolate each listener |
| The index treated as the source of truth | The driver status owns availability |
| A boolean `is_busy` | Explicit `DriverStatus` and `RideState` |

## Real-world examples

- **Uber and Lyft:** a ranked offer waterfall; H3 hexagonal cells for the index.
- **Food delivery (Swiggy, DoorDash):** the same match, claim and offer loop with couriers.
- **Surge and fare estimates:** a quote locked for a short time, then re-priced.
- **Live maps:** an event stream of locations fanned out to subscribers.

## Practice

Try each item before opening the answer.

### 1. By hand

A fare is `500` cents and surge is `12500` basis points. What does the rider pay?

<details>
<summary>Answer</summary>

`(500 × 12500 + 5000) // 10000 = 625` cents: `$6.25`, rounded once on integers.

</details>

### 2. Predict the output

```python
listeners = ["a", "b", "c"]
for name in list(listeners):
    if name == "a":
        listeners.remove("b")
    print(name)
```

<details>
<summary>Answer</summary>

```text
a
b
c
```

Looping over a **copy** visits all three names even though `b` was removed from the real list.

</details>

### 3. Find the bug

```python
def claim(driver):
    if driver["status"] == "AVAILABLE":
        driver["status"] = "RESERVED"
        return True
    return False
```

Is this safe with many riders on many threads?

<details>
<summary>Answer</summary>

Not on its own: the check and the write are two steps, so two threads can both see `AVAILABLE` and both return `True`. In a real service the flip must be atomic: a lock on the **driver**, or a conditional update in shared storage.

</details>

### 4. Why a list and not a driver?

<details>
<summary>Answer</summary>

Offers get declined, time out or lose a race. A ranked list lets the dispatcher try the next driver immediately instead of re-running the spatial search.

</details>

### 5. Why single-use quotes?

<details>
<summary>Answer</summary>

Otherwise a rider could replay an old quote at a lower surge many times. Redeeming deletes it, and expiry stops a stale price being honoured.

</details>

### 6. Where does the lock live?

<details>
<summary>Answer</summary>

On each driver (a tiny critical section), plus brief locks inside the index and the bus. Never one lock over the fleet and never around the search.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Rank Drivers: Nearest or Scored, as a List](/practice/code/rank-drivers-strategies/):** two strategies, one ranked list.
- **[Fare Quote: Integer Cents, Round Once, Expire, Use Once](/practice/code/quote-surge-expiry/):** a locked, expiring, single-use price.
- **[Claim, Then Offer: The Driver Waterfall](/practice/code/driver-claim-waterfall/):** reserve, offer, release on a decline or timeout.

More: [Ride Matching](/practice/code/lld-ride-matching/) (the whole service).

## What you'd say in two minutes

> "A request is **price, search, rank, claim, track**. Pricing is a **Strategy**, metered or flat, plus a **SurgeProvider** based on demand over supply. The result is an immutable **FareQuote** with an expiry that the rider redeems once, in integer cents rounded once, so the price they accepted is the price they pay. Matching is another **Strategy** whose `rank()` returns an ordered list, so a decline or timeout falls through to the next candidate without a new search.
>
> Drivers publish locations onto a **LocationBus**, an Observer. The grid index and a per-ride tracker both subscribe; I copy the subscriber list before notifying, isolate failing listeners, and unsubscribe when the ride ends. The index is only a hint and may be stale. The decisive step is `driver.try_reserve()`, an atomic compare-and-set from `AVAILABLE` to `RESERVED`, so two riders can never get the same driver and there is no fleet-wide lock. At scale I shard by cell and move that CAS into shared storage."

## Mini interview Q&A

<details>
<summary><strong>1. Why does `rank()` return a list? [BASIC]</strong></summary>

Offers get declined or time out and another rider may claim the first choice. A list lets the dispatcher fall through to candidates two and three without repeating the search.

</details>

<details>
<summary><strong>2. How do you prevent two riders getting the same driver? [TRICKY]</strong></summary>

An atomic `try_reserve()`: a compare-and-set `AVAILABLE → RESERVED` under the driver's own lock. One caller wins; the loser tries the next candidate. No fleet-wide lock.

</details>

<details>
<summary><strong>3. Why is the spatial index a hint? [TRICKY]</strong></summary>

Updates arrive asynchronously, so the index can be a few seconds stale. Correctness must not depend on it: ownership is the driver's atomic status. A stale index only costs a slightly worse ranking.

</details>

<details>
<summary><strong>4. Add airport flat rate or pool pricing. [BASIC]</strong></summary>

Add a `PricingStrategy` (for example `FlatRatePricing`) and select it at the composition root or by route. Nothing else changes: Open/Closed.

</details>

<details>
<summary><strong>5. Surge dropped between "show price" and "confirm". Which price applies? [SCENARIO]</strong></summary>

The price shown. The quote is immutable, expires and is redeemed once. If it expired, the client fetches a fresh quote.

</details>

<details>
<summary><strong>6. Pitfalls of the Observer here? [SCENARIO]</strong></summary>

Lapsed listeners (unsubscribe when the ride ends), mutation during notify (copy the list), failing or slow observers (isolate them), and no ordering guarantee.

</details>

<details>
<summary><strong>7. 100k drivers update every 4 seconds. What breaks first? [SCENARIO]</strong></summary>

The index lock and the fan-out. Keep critical sections tiny, drop updates when the cell did not change, throttle per driver, and shard by cell. Between services use a durable queue.

</details>

<details>
<summary><strong>8. The rider cancels while an offer is outstanding. [TRICKY]</strong></summary>

The driver is `RESERVED`. Cancel moves the ride to `CANCELLED` and releases the driver with a guarded `RESERVED → AVAILABLE`. If the driver accepts at the same instant, the guarded transitions let exactly one succeed.

</details>

## Quiz

1. What does a ride request do, in order?
   - A) Track, claim, price
   - B) Price, search, rank, claim, track
   - C) Rank, price, track
   - D) Claim, search, price
2. Why does the matching strategy return a list?
   - A) A decline can fall through to the next candidate without a new search
   - B) Lists are faster
   - C) Python needs it
   - D) It sorts the riders
3. How is two riders getting one driver prevented?
   - A) A global fleet lock
   - B) A bigger index
   - C) Sorting riders
   - D) An atomic reserve on the driver
4. Why is the spatial index only a hint?
   - A) It is slow
   - B) It can be stale, so the driver status owns availability
   - C) It has no cells
   - D) It is read-only
5. Why integer cents rounded once?
   - A) Floats drift and per-part rounding can disagree
   - B) Integers are shorter
   - C) Cents are legal tender
   - D) Rounding is slow
6. What is a quote for?
   - A) To store receipts
   - B) To log requests
   - C) To lock the shown price, with an expiry, for single use
   - D) To rank drivers
7. Why copy the subscriber list before notifying?
   - A) A listener that unsubscribes would make the loop skip the next one
   - B) Copies are faster
   - C) Lists are immutable
   - D) The bus is slow
8. A driver declines an offer. What happens to the reservation?
   - A) It stays reserved
   - B) It is released if still `RESERVED`, then the next candidate is tried
   - C) The driver goes offline
   - D) The ride is cancelled

<details>
<summary>Show Answer Key</summary>

1. **B**: price, search, rank, claim, track.
2. **A**: waterfall without a new search.
3. **D**: the claim is atomic on the driver.
4. **B**: ownership lives on the driver.
5. **A**: round once on integers.
6. **C**: the price shown is the price paid.
7. **A**: avoid skipped listeners.
8. **B**: release only your own reservation.

</details>

For more practice, take the full quiz set [Ride-sharing design](/practice/quiz/lld-ride-sharing-matching/) (16 questions).

## Glossary

- **Strategy:** a replaceable rule behind an interface.
- **Waterfall:** try ranked candidates one by one until one accepts.
- **Quote:** an immutable, expiring, single-use price.
- **Basis points:** hundredths of a percent; `10000` is 1x.
- **Observer:** subscribers notified when a publisher emits an event.
- **Lapsed listener:** a subscriber that was never removed.
- **Compare-and-set:** change a value only if it still holds what you read.

## One-page cheat sheet

> [!cheatsheet] Ride-Sharing: Matching, Pricing & Live Locations — Master Cheat Sheet
> ### 1. Dispatch Flow, Strategies & Quotes
> - **End-to-End Flow:** `quote → request_ride(quote_id) → index.nearby → rank → try_reserve → offer → MATCHED → track`.
> - **Swappable Strategies:** `MatchingStrategy.rank()` returns a waterfall list (`NearestFirst | ScoredMatch`); `PricingStrategy.fare_cents()` (`Metered | FlatRate`) + `SurgeProvider.multiplier()` compute fares in integer cents (round once).
> - **Immutable Expiring Quotes:** `FareQuote(amount, multiplier, expires_at)` is single-use so final fare matches what the rider accepted.
>
> ### 2. Live Locations, Spatial Index & Atomic Claim
> - **Observer Bus:** `LocationBus(topic = driver_id | "*")` notifies `GridIndex` and `RideTracker` (copy listener list before notify, isolate failures, unsubscribe on ride end).
> - **Hint vs. Authority:** Grid/Geohash/H3 spatial index is a stale-tolerant *hint*; `Driver.try_reserve()` (`AVAILABLE → RESERVED` CAS) is the exact authority.
> - **Lock & State Discipline:** Per-driver CAS + short index critical sections—no fleet-wide lock and no pricing math under a lock.
>
> ### 3. Interview Verification Checklist
> - [ ] Keep spatial search lock-free and treat it strictly as a candidate hint
> - [ ] Claim drivers atomically via `Driver.try_reserve()` CAS with `release()` on declined offers
> - [ ] Say aloud: *"Search is lock-free and approximate; the claim is atomic and exact."*

## Check yourself

> [!check]
> - I can split pricing, matching, claiming and tracking
> - I can return a ranked list and walk it as a waterfall
> - I can lock a price in a single-use quote
> - I can claim a driver atomically without a fleet lock
> - I can use an Observer safely
> - I can explain why the index is a hint

## Go deeper on the site

- [Behavioral Patterns I](../08-behavioral-patterns-i/README.md): Strategy and Observer
- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): atomic check-then-act
- [Movie Ticket Booking](../16-movie-ticket-booking/README.md): holds with a TTL and compare-and-set

## Further reading

- Uber Engineering: [H3: Uber's Hexagonal Hierarchical Spatial Index](https://www.uber.com/blog/h3/)
- [Geohash](https://en.wikipedia.org/wiki/Geohash): cell-based partitioning
- Refactoring Guru: [Strategy](https://refactoring.guru/design-patterns/strategy) and [Observer](https://refactoring.guru/design-patterns/observer)

## Summary

- **Approximate search, exact claim:** Use a lock-free spatial index (`GridIndex`/H3) only as a candidate hint, and rely on `Driver.try_reserve()` CAS to prevent double-booking a driver.
- **Observer location bus:** Decouple live GPS updates from consumers (`GridIndex`, `RideTracker`) via a topic-based `LocationBus` that isolates subscriber failures.
- **Strategy & single-use quotes:** Isolate matching (`NearestFirst`, `ScoredMatch`) and pricing (`Metered`, `FlatRate`, `SurgeProvider`) behind strategies, binding riders to immutable expiring `FareQuote`s in integer cents.
- **Explicit state machines:** Enforce valid `Driver` and `Ride` state transitions without fleet-wide locks or math inside critical sections.

## Next

**[18 · LRU / LFU Cache & Rate Limiter](../18-lru-lfu-cache-and-rate-limiter/README.md)**: eviction policies, O(1) data structures and token buckets.
