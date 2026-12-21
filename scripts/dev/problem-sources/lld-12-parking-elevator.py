# LLD 12 (Parking lot and elevator): four problems. Parking: atomic best-fit reserve inside a level, and a lot with tickets (plate claim rollback, single-use exit, level order). Elevator: the car as a state machine, and cost-based dispatch.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-12-parking-elevator.py
L1 = 'lld/12-parking-lot-and-elevator/01-parking-lot-thread-safe/README.md'
L2 = 'lld/12-parking-lot-and-elevator/02-elevator-state-and-strategy/README.md'

PROBLEMS = [
P(
    slug='parking-level-best-fit', title='Parking Level: Atomic Best-Fit Reserve', topic='python-fundamentals', difficulty='intermediate', module=L1,
    description='One parking level that finds the smallest free spot that fits and takes it in a single step, and ignores a double release.',
    related=[
        {'slug': 'parking-lot-tickets', 'why': 'The lot on top of levels: tickets, plate claims and exit.'},
        {'slug': 'lld-parking-lot-3', 'why': 'Another way to choose the spot, with an owner-supplied rule.'},
    ],
    statement=r'''A parking **level** owns its spots, and finding a spot and taking it must be **one step** (otherwise two gates can take the same spot). Write a class `Level`.

**Creating one:** `Level(number, counts)` where `number` is the level number (a whole number `>= 1`) and `counts` maps a spot size to how many spots of that size exist, for example `{1: 2, 2: 3, 3: 1}` (sizes `1` = motorcycle, `2` = compact, `3` = large). Spots are numbered in order of **ascending size**, then in the order created, and a spot's id is the string `"<level>-<n>"` with `n` counted from 1 and **two digits**, e.g. `"1-01"`, `"1-02"`, ...

Sizes must be `1`, `2` or `3`; a count must be a whole number `>= 0`; otherwise `ValueError`.

**Methods**

- `reserve(need)` takes the **smallest free spot whose size is at least `need`** (`need` is `1`, `2` or `3`) and returns its id. Among spots of the same size, hand out the one with the **lowest number** first. If nothing fits, return `None` and change nothing.
- `release(spot_id)` frees a spot and returns `True`. For an id that does not exist, or a spot that is not currently taken (a **double release**), return `False` and change nothing. A released spot goes to the **back** of the queue for its size.
- `free(size=None)` returns the number of free spots of that size, or in total when `size` is `None`.

`reserve` raises `ValueError` when `need` is not `1`, `2` or `3` (a `bool` is not allowed).

**Example**

```python
lv = Level(1, {1: 1, 2: 2})
lv.reserve(1)    # '1-01'  the motorcycle spot
lv.reserve(1)    # '1-02'  no motorcycle spot left, so a compact spot
lv.reserve(3)    # None
lv.release('1-01'), lv.release('1-01')   # (True, False)
```''',
    starter=r'''class Level:
    def __init__(self, number, counts):
        ...

    def reserve(self, need):
        ...

    def release(self, spot_id):
        ...

    def free(self, size=None):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

lv = Level(1, {1: 1, 2: 2})
assert lv.free() == 3 and lv.free(1) == 1 and lv.free(2) == 2 and lv.free(3) == 0
assert lv.reserve(1) == "1-01"
assert lv.reserve(1) == "1-02"
assert lv.free() == 1 and lv.free(1) == 0 and lv.free(2) == 1
assert lv.reserve(3) is None and lv.free() == 1
assert lv.reserve(2) == "1-03"
assert lv.reserve(1) is None and lv.free() == 0
assert lv.release("1-01") is True and lv.release("1-01") is False
assert lv.free() == 1 and lv.free(1) == 1
assert lv.release("9-99") is False and lv.release("") is False
assert lv.reserve(3) is None
assert lv.reserve(1) == "1-01"
lv2 = Level(12, {3: 1, 1: 1, 2: 1})
assert lv2.reserve(2) == "12-02" and lv2.reserve(2) == "12-03" and lv2.reserve(2) is None
assert lv2.reserve(1) == "12-01"
lv3 = Level(2, {2: 3})
a, b, c = lv3.reserve(1), lv3.reserve(2), lv3.reserve(1)
assert (a, b, c) == ("2-01", "2-02", "2-03") and lv3.reserve(2) is None
assert lv3.release("2-02") is True and lv3.release("2-01") is True
assert lv3.reserve(2) == "2-02" and lv3.reserve(2) == "2-01"
lv4 = Level(3, {3: 1})
assert lv4.reserve(3) == "3-01" and lv4.release("3-01") is True and lv4.free(3) == 1
assert lv4.release("3-01") is False and lv4.free(3) == 1
lv5 = Level(1, {1: 0, 2: 0})
assert lv5.reserve(1) is None and lv5.free() == 0
lv6 = Level(1, {})
assert lv6.free() == 0 and lv6.reserve(2) is None
lv7 = Level(1, {1: 12})
ids = [lv7.reserve(1) for _ in range(12)]
assert ids[0] == "1-01" and ids[9] == "1-10" and ids[11] == "1-12" and len(set(ids)) == 12
for bad in (0, 4, -1, 1.5, True, "2", None):
    assert raises(ValueError, lv.reserve, bad)
for bad in (0, 4, True, "1", 2.0, None):
    assert raises(ValueError, Level, 1, {bad: 1})
for bad in (-1, 1.5, True, "1", None):
    assert raises(ValueError, Level, 1, {1: bad})
for bad in (0, -1, 1.5, True, "1", None):
    assert raises(ValueError, Level, bad, {1: 1})
assert raises(ValueError, Level, 1, [(1, 1)]) and raises(ValueError, Level, 1, None)
before = lv.free()
lv.reserve(3)
assert lv.free() == before''',
    solution=r'''def _whole(x):
    return type(x) is int


class Level:
    def __init__(self, number, counts):
        if not _whole(number) or number < 1:
            raise ValueError("level number must be a whole number >= 1")
        if type(counts) is not dict:
            raise ValueError("counts must be a dict")
        for size, count in counts.items():
            if not _whole(size) or size not in (1, 2, 3):
                raise ValueError("size must be 1, 2 or 3")
            if not _whole(count) or count < 0:
                raise ValueError("count must be a whole number >= 0")
        self.number = number
        self._size = {}
        self._free = {1: [], 2: [], 3: []}
        self._taken = set()
        n = 0
        for size in sorted(counts):
            for _ in range(counts[size]):
                n += 1
                spot = "%d-%02d" % (number, n)
                self._size[spot] = size
                self._free[size].append(spot)

    def reserve(self, need):
        if not _whole(need) or need not in (1, 2, 3):
            raise ValueError("need must be 1, 2 or 3")
        for size in (1, 2, 3):
            if size >= need and self._free[size]:
                spot = self._free[size].pop(0)
                self._taken.add(spot)
                return spot
        return None

    def release(self, spot_id):
        if spot_id not in self._taken:
            return False
        self._taken.discard(spot_id)
        self._free[self._size[spot_id]].append(spot_id)
        return True

    def free(self, size=None):
        if size is None:
            return sum(len(q) for q in self._free.values())
        return len(self._free[size])''',
    explanation=r'''The point of the class is that **find and take are one operation**: `reserve` looks through the sizes from smallest to largest and removes the first free spot it finds, all in one method. If a caller could ask "is there a free spot?" and then separately "take it", two gates could both see the last spot. In real code the whole of `reserve` sits inside the level's lock; in this exercise there are no threads, but the shape is the same: one entry point, no check outside it.

Best fit means trying the smallest sufficient size first, so a motorcycle takes the motorcycle spot and only overflows into a compact when none is left, which keeps large spots for large vehicles. `release` doubles as the safety net for retries: it frees a spot only if it is currently taken, so a duplicate exit cannot put a spot into the free list twice (which would later hand it to two cars). Released spots go to the back of the queue so reuse is fair.''',
    hints=[
        r'''Keep one list of free spot ids per size, plus a set of taken ids.''',
        r'''`reserve` loops over sizes 1, 2, 3 and takes the first free spot where `size >= need`.''',
        r'''`release` must check the spot is in the taken set before it appends it back.''',
    ],
),
P(
    slug='parking-lot-tickets', title='Parking Lot: Tickets, Plates and Level Order', topic='python-fundamentals', difficulty='intermediate', module=L1,
    description='Park and exit with single-use tickets, a plate claim that rolls back when the lot is full, and a swappable rule for which level to try first.',
    related=[
        {'slug': 'parking-level-best-fit', 'why': 'The level that does the atomic reserve.'},
        {'slug': 'lld-parking-lot-2', 'why': 'Pricing pulled out of the lot as a rule.'},
    ],
    statement=r'''Write a class `ParkingLot` made of levels, with tickets that can be used once.

**Creating one:** `ParkingLot(layout, order="lowest")`. `layout` maps a level number to its spot counts, e.g. `{1: {2: 1}, 2: {2: 2, 3: 1}}` (sizes `1` motorcycle, `2` compact, `3` large). Spots on a level are numbered in order of ascending size, then creation, as `"<level>-<nn>"` (two digits, from 1), e.g. `"2-01"`.

- `park(plate, need)` finds the **smallest free spot with size `>= need`** on the first level (in `order`) that has one, and returns a **ticket id**: `1, 2, 3, ...` in the order of successful parks. A failed call does not use up a ticket id.
  - `order="lowest"` tries levels by ascending level number.
  - `order="least_loaded"` tries levels with the most free spots first (ties: lowest level number).
  - Within a level use the smallest fitting size; among equal sizes the lowest spot number.
  - If the plate is already parked, raise `ValueError("already parked")`. If nothing fits anywhere, raise `ValueError("lot full")`, and the plate must **not** stay claimed (it can try again later).
- `spot_of(ticket_id)` returns `(level, spot_id)` for an open ticket.
- `exit(ticket_id, hours)` closes a ticket, frees the spot and returns the fee in whole cents: the rate of the **spot's size** (`1` -> 100, `2` -> 300, `3` -> 600 cents per hour) times `max(1, hours)`. A ticket works **once**: an unknown or already used id raises `ValueError("bad ticket")`, and the spot is not freed twice.
- `free()` returns the number of free spots in the whole lot.

`park` raises `ValueError("bad vehicle")` when `plate` is empty or not a string or `need` is not `1`, `2` or `3`; `exit` raises `ValueError("bad hours")` when `hours` is not a whole number `>= 0`. Both checks come **before** anything changes. `order` must be `"lowest"` or `"least_loaded"`, otherwise `ValueError` when creating the lot.

**Example**

```python
lot = ParkingLot({1: {2: 1}, 2: {2: 1}})
lot.park("A", 2)         # 1   (spot 1-01)
lot.park("B", 2)         # 2   (level 1 is full: spot 2-01)
lot.park("C", 2)         # ValueError: lot full
lot.exit(1, 3)           # 900
lot.exit(1, 3)           # ValueError: bad ticket
```''',
    starter=r'''class ParkingLot:
    def __init__(self, layout, order="lowest"):
        ...

    def park(self, plate, need):
        ...

    def spot_of(self, ticket_id):
        ...

    def exit(self, ticket_id, hours):
        ...

    def free(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def msg(call, *args):
    try:
        call(*args)
    except ValueError as e:
        return str(e)
    return None

lot = ParkingLot({1: {2: 1}, 2: {2: 1}})
assert lot.free() == 2
assert lot.park("A", 2) == 1 and lot.spot_of(1) == (1, "1-01")
assert lot.park("B", 2) == 2 and lot.spot_of(2) == (2, "2-01")
assert msg(lot.park, "C", 2) == "lot full" and lot.free() == 0
assert lot.exit(1, 3) == 900 and lot.free() == 1
assert msg(lot.exit, 1, 3) == "bad ticket" and lot.free() == 1
assert lot.park("C", 2) == 3 and lot.spot_of(3) == (1, "1-01")
assert msg(lot.park, "C", 2) == "already parked"
assert msg(lot.park, "B", 1) == "already parked"
assert lot.exit(2, 0) == 300
assert lot.park("B", 1) == 4
assert msg(lot.exit, 99, 1) == "bad ticket" and msg(lot.exit, 0, 1) == "bad ticket"
full = ParkingLot({1: {1: 1}})
assert full.park("X", 1) == 1
assert msg(full.park, "Y", 1) == "lot full"
assert full.exit(1, 1) == 100
assert full.park("Y", 1) == 2
big = ParkingLot({1: {1: 1, 2: 1}, 2: {3: 1}})
assert big.park("m", 1) == 1 and big.spot_of(1) == (1, "1-01")
assert big.park("m2", 1) == 2 and big.spot_of(2) == (1, "1-02")
assert big.park("m3", 1) == 3 and big.spot_of(3) == (2, "2-01")
assert msg(big.park, "t", 3) == "lot full"
assert big.exit(3, 2) == 1200 and big.exit(2, 1) == 300 and big.exit(1, 5) == 500
lo = ParkingLot({1: {2: 1}, 2: {2: 3}, 3: {2: 2}})
assert [lo.spot_of(lo.park("p%d" % i, 2))[0] for i in range(4)] == [1, 2, 2, 2]
ll = ParkingLot({1: {2: 1}, 2: {2: 3}, 3: {2: 2}}, order="least_loaded")
assert [ll.spot_of(ll.park("p%d" % i, 2))[0] for i in range(6)] == [2, 2, 3, 1, 2, 3]
ll2 = ParkingLot({1: {2: 2}, 2: {2: 2}}, order="least_loaded")
assert [ll2.spot_of(ll2.park("q%d" % i, 2))[0] for i in range(4)] == [1, 2, 1, 2]
ll3 = ParkingLot({1: {2: 1}, 2: {3: 1}}, order="least_loaded")
assert ll3.spot_of(ll3.park("a", 3))[0] == 2
mix = ParkingLot({1: {3: 1}, 2: {2: 1}})
assert mix.spot_of(mix.park("a", 2))[0] == 1
for bad in ("", None, 5):
    assert msg(lot.park, bad, 2) == "bad vehicle"
for bad in (0, 4, True, 1.5, "2", None):
    assert msg(lot.park, "zz", bad) == "bad vehicle"
free_before = lot.free()
assert msg(lot.park, "", 2) == "bad vehicle" and lot.free() == free_before
assert msg(lot.park, "zz", 9) == "bad vehicle"
for bad in (-1, 1.5, True, "1", None):
    assert msg(lot.exit, 3, bad) == "bad hours"
assert lot.exit(3, 1) == 300
assert raises(ValueError, ParkingLot, {1: {2: 1}}, "random") and raises(ValueError, ParkingLot, {1: {2: 1}}, None)
t = ParkingLot({1: {1: 1}})
t.park("a", 1)
t.exit(1, 1)
assert t.free() == 1 and msg(t.exit, 1, 1) == "bad ticket" and t.free() == 1
assert t.park("b", 1) == 2
assert msg(t.park, "c", 1) == "lot full" and t.exit(2, 1) == 100 and t.park("c", 1) == 3''',
    solution=r'''def _whole(x):
    return type(x) is int


class ParkingLot:
    def __init__(self, layout, order="lowest"):
        if type(order) is not str or order not in ("lowest", "least_loaded"):
            raise ValueError("order must be 'lowest' or 'least_loaded'")
        self._order = order
        self._levels = {}
        self._size = {}
        for number in sorted(layout):
            counts = layout[number]
            free = {1: [], 2: [], 3: []}
            n = 0
            for size in sorted(counts):
                for _ in range(counts[size]):
                    n += 1
                    spot = "%d-%02d" % (number, n)
                    self._size[spot] = size
                    free[size].append(spot)
            self._levels[number] = free
        self._next = 1
        self._tickets = {}
        self._inside = set()

    def _count(self, number):
        return sum(len(q) for q in self._levels[number].values())

    def park(self, plate, need):
        if type(plate) is not str or not plate or not _whole(need) or need not in (1, 2, 3):
            raise ValueError("bad vehicle")
        if plate in self._inside:
            raise ValueError("already parked")
        numbers = sorted(self._levels)
        if self._order == "least_loaded":
            numbers.sort(key=lambda n: (-self._count(n), n))
        self._inside.add(plate)
        try:
            for number in numbers:
                free = self._levels[number]
                for size in (1, 2, 3):
                    if size >= need and free[size]:
                        spot = free[size].pop(0)
                        ticket = self._next
                        self._next += 1
                        self._tickets[ticket] = (plate, number, spot)
                        return ticket
            raise ValueError("lot full")
        except BaseException:
            if not any(t[0] == plate for t in self._tickets.values()):
                self._inside.discard(plate)
            raise

    def spot_of(self, ticket_id):
        _, number, spot = self._tickets[ticket_id]
        return (number, spot)

    def exit(self, ticket_id, hours):
        if not _whole(hours) or hours < 0:
            raise ValueError("bad hours")
        if ticket_id not in self._tickets:
            raise ValueError("bad ticket")
        plate, number, spot = self._tickets.pop(ticket_id)
        self._inside.discard(plate)
        size = self._size[spot]
        self._levels[number][size].append(spot)
        return {1: 100, 2: 300, 3: 600}[size] * max(1, hours)

    def free(self):
        return sum(self._count(n) for n in self._levels)''',
    explanation=r'''Three ideas from the lecture meet here. **The plate is claimed before the search and given back if the search fails**: a full lot must not leave the plate marked "inside", or every turned-away car is locked out forever. The `try/except` around the search does the rollback, and the check that no ticket exists for the plate keeps the claim only on success.

**The ticket is single-use**: `exit` removes the ticket from the dictionary before it frees the spot, so a second call finds nothing and raises, instead of returning the spot to the free list twice. **Order is a strategy**: `lowest` and `least_loaded` differ only in how the list of level numbers is sorted; the atomic part (take the smallest fitting spot) is the same either way. Note that `least_loaded` reads counts that could be stale in a threaded lot: it only proposes an order, and the level's reserve is what decides. Fees use integer cents and `max(1, hours)` for the one-hour minimum.''',
    hints=[
        r'''Add the plate to an `inside` set before searching, and remove it again if the search ends in an error.''',
        r'''`exit` should `pop` the ticket first, so a second exit finds nothing.''',
        r'''For `least_loaded`, sort level numbers by `(-free_count, number)`.''',
    ],
),
P(
    slug='elevator-state-machine', title='Elevator Car as a State Machine', topic='python-fundamentals', difficulty='intermediate', module=L2,
    description='One elevator car that is always exactly one of Idle, Moving or DoorOpen, and follows SCAN: keep going the same way, then reverse.',
    related=[
        {'slug': 'elevator-dispatch', 'why': 'Which car should take a hall call.'},
        {'slug': 'lld-elevator-scan', 'why': 'The same sweep as a one-car controller.'},
    ],
    statement=r'''A car must never be "moving" and "door open" at once, so give it **one state** instead of several flags. Write a class `Car`.

**Creating one:** `Car(start=0, lowest=0, highest=10)` starts `Idle` at floor `start` with no stops. `start` must be between `lowest` and `highest` (inclusive), all three whole numbers, otherwise `ValueError`.

**Methods and attributes**

- `add_stop(floor)` adds a floor to the set of stops. It raises `ValueError` outside `lowest..highest` or if `floor` is not a whole number (`bool` is not allowed).
- `tick()` does one unit of work and returns the **name of the new state**: `"Idle"`, `"Moving"` or `"DoorOpen"`. Attributes `floor`, `stops` (a set) and `state` (the current name) can be read at any time.

**Rules (one `tick`)**

- **Idle**: no stops: stay `Idle`. The current floor is a stop: become `DoorOpen` (heading up). Otherwise pick the **nearest** stop (ties: the **lower** floor) and become `Moving` towards it.
- **Moving** (heading up or down): no stops left: become `Idle`. Otherwise move **one floor** in the heading; if the new floor is a stop, become `DoorOpen` (same heading), else stay `Moving`.
- **DoorOpen**: remove the current floor from the stops (the door closes, the stop is served). If any stop is **ahead** in the heading: `Moving` the same way. Else if any stop is **behind**: `Moving` the opposite way (reverse). Else `Idle`.

**Example** (car at 4, stops 7, 3, 9, 1):

```python
c = Car(start=4)
for f in (7, 3, 9, 1): c.add_stop(f)
served = []
while True:
    name = c.tick()
    if name == "DoorOpen": served.append(c.floor)
    if name == "Idle": break
served     # [3, 1, 7, 9]
```''',
    starter=r'''class Car:
    def __init__(self, start=0, lowest=0, highest=10):
        ...

    def add_stop(self, floor):
        ...

    def tick(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def run(car, limit=200):
    served = []
    for _ in range(limit):
        name = car.tick()
        if name == "DoorOpen":
            served.append(car.floor)
        if name == "Idle":
            return served
    raise AssertionError("did not settle")

c = Car(start=4)
assert c.state == "Idle" and c.floor == 4 and c.stops == set()
assert c.tick() == "Idle" and c.floor == 4
for f in (7, 3, 9, 1):
    c.add_stop(f)
assert run(c) == [3, 1, 7, 9] and c.floor == 9 and c.stops == set()
c = Car(start=0)
c.add_stop(0)
assert c.tick() == "DoorOpen" and c.state == "DoorOpen" and c.floor == 0
assert c.tick() == "Idle" and c.stops == set()
c = Car(start=0)
c.add_stop(2)
assert [c.tick() for _ in range(4)] == ["Moving", "Moving", "DoorOpen", "Idle"]
assert c.floor == 2
c = Car(start=5)
c.add_stop(7)
c.add_stop(3)
assert c.tick() == "Moving" and c.floor == 5 and c.state == "Moving"
assert c.tick() == "Moving" and c.floor == 4
assert run(c) == [3, 7]
c = Car(start=5)
c.add_stop(9)
assert c.tick() == "Moving"
c.stops.clear()
assert c.tick() == "Idle" and c.floor == 5
c = Car(start=5)
c.add_stop(6)
c.add_stop(4)
assert run(c) == [4, 6]
c = Car(start=5)
for f in (8, 9, 2):
    c.add_stop(f)
assert run(c) == [2, 8, 9]
c = Car(start=5)
for f in (7, 9, 2):
    c.add_stop(f)
assert run(c) == [7, 9, 2]
c = Car(start=5)
for f in (2, 1, 8):
    c.add_stop(f)
assert run(c) == [2, 1, 8]
c = Car(start=3)
c.add_stop(3)
c.add_stop(6)
assert run(c) == [3, 6]
c = Car(start=3)
c.add_stop(1)
c.add_stop(3)
c.add_stop(5)
assert run(c) == [3, 5, 1]
c = Car(start=3)
c.add_stop(5)
assert [c.tick() for _ in range(4)] == ["Moving", "Moving", "DoorOpen", "Idle"]
c.add_stop(1)
assert c.tick() == "Moving" and c.floor == 5 and c.tick() == "Moving" and c.floor == 4
c = Car(start=2)
c.add_stop(6)
c.tick()
c.tick()
c.add_stop(1)
assert run(c) == [6, 1]
c = Car(start=1, lowest=1, highest=3)
c.add_stop(1)
c.add_stop(3)
assert c.tick() == "DoorOpen" and c.tick() == "Moving" and c.floor == 1
c.tick()
assert c.floor == 2
c = Car(start=0)
c.add_stop(3)
c.add_stop(3)
assert c.stops == {3} and run(c) == [3]
for bad in (-1, 11, 1.5, True, "3", None):
    assert raises(ValueError, Car().add_stop, bad)
for bad in ((-1, 0, 10), (11, 0, 10), (5, 6, 10), (5, 0, 4), (True, 0, 10), (1.0, 0, 10), (5, "0", 10), (5, 0, None)):
    assert raises(ValueError, Car, *bad)
assert Car(0, 0, 0).state == "Idle"
n = Car(start=4)
n.add_stop(3)
n.add_stop(5)
assert run(n) == [3, 5]
m = Car(start=4)
m.add_stop(5)
m.add_stop(3)
assert run(m) == [3, 5]''',
    solution=r'''def _whole(x):
    return type(x) is int


class Car:
    def __init__(self, start=0, lowest=0, highest=10):
        if not (_whole(start) and _whole(lowest) and _whole(highest)):
            raise ValueError("floors must be whole numbers")
        if not lowest <= start <= highest:
            raise ValueError("start must be between lowest and highest")
        self.lowest, self.highest = lowest, highest
        self.floor = start
        self.stops = set()
        self.state = "Idle"
        self._heading = 1

    def add_stop(self, floor):
        if not _whole(floor) or not self.lowest <= floor <= self.highest:
            raise ValueError("floor out of range")
        self.stops.add(floor)

    def tick(self):
        if self.state == "Idle":
            if not self.stops:
                return self.state
            if self.floor in self.stops:
                self._heading = 1
                self.state = "DoorOpen"
            else:
                nearest = min(self.stops, key=lambda f: (abs(f - self.floor), f))
                self._heading = 1 if nearest > self.floor else -1
                self.state = "Moving"
        elif self.state == "Moving":
            if not self.stops:
                self.state = "Idle"
            else:
                self.floor += self._heading
                if self.floor in self.stops:
                    self.state = "DoorOpen"
        else:
            self.stops.discard(self.floor)
            ahead = any((f - self.floor) * self._heading > 0 for f in self.stops)
            behind = any((f - self.floor) * self._heading < 0 for f in self.stops)
            if ahead:
                self.state = "Moving"
            elif behind:
                self._heading = -self._heading
                self.state = "Moving"
            else:
                self.state = "Idle"
        return self.state''',
    explanation=r'''The car stores **one** state name, and each state has one rule for what the next tick does. That replaces `is_moving`, `is_door_open` and `is_idle` flags that can contradict each other: there is no way to be `Moving` and `DoorOpen` at the same time because there is only one variable. Adding a state later (`Overloaded`, `OutOfService`) is a new branch, not a new flag that every existing branch must remember to check.

The SCAN behaviour lives in `DoorOpen`: after serving the floor, keep the heading while any stop is **ahead**, reverse only when nothing is ahead but something is **behind**, and go idle when nothing is left. That is why the trace `[3, 1, 7, 9]` sweeps down once and up once, where first-come first-served would cross the building four times. A stop added mid-run is picked up naturally because the rules look at the live `stops` set on every tick.''',
    hints=[
        r'''Store `state` as a string and `_heading` as +1 or -1; branch on `state` in `tick`.''',
        r'''In `DoorOpen`, discard the current floor first, then test for stops ahead (`(f - floor) * heading > 0`) before behind.''',
        r'''Idle picks the nearest stop with `min(stops, key=lambda f: (abs(f - floor), f))`.''',
    ],
),
P(
    slug='elevator-dispatch', title='Dispatch: Which Car Answers the Call', topic='python-fundamentals', difficulty='intermediate', module=L2,
    description='Pick a car for a hall call from immutable snapshots using distance, heading and load, as a replaceable strategy function.',
    related=[
        {'slug': 'elevator-state-machine', 'why': 'The cars whose snapshots you read.'},
        {'slug': 'lld-elevator-scan', 'why': 'How a single car serves its stops.'},
    ],
    statement=r'''A controller must choose a car for a hall call **without touching live cars**: it reads immutable **snapshots**, decides on plain data, and only then sends the stop to the winner. Write the decision as a function:

`pick(cars, floor, direction)`

- `cars` is a non-empty list of snapshots `(car_id, floor, heading, pending)`: `car_id` a string (unique), `floor` a whole number, `heading` `1` (up), `-1` (down) or `None` (idle), `pending` a whole number `>= 0` (stops it still has to serve).
- `floor` is the floor of the call (a whole number); `direction` is `1` or `-1`.
- Return the `car_id` with the **lowest cost**; on equal cost the car that comes **first in the list** wins.

**Cost of a car**, with `distance = abs(car_floor - floor)`:

- **Idle** (`heading is None`): `distance`.
- **On the way**: the car's heading **equals** `direction` and the car has not yet passed the call, i.e. `(floor - car_floor) * heading >= 0`: `distance` (it will pass the call going the right way).
- **Otherwise** (moving away, or going the wrong way): `distance + 2 * pending + 4` (it has to finish its run and may turn around).

Raise `ValueError` for an empty or non-list `cars`, a snapshot that is not a 4-tuple of the right types (a `bool` is not a number), a duplicate id, `heading` not in `(1, -1, None)`, `pending < 0`, a non-whole `floor`, or `direction` not in `(1, -1)`.

**Example**

```python
cars = [("A", 7, None, 0), ("B", 10, -1, 0)]
pick(cars, 9, -1)      # 'B'   B is on the way down: cost 1 (A costs 2)
pick(cars, 9, 1)       # 'A'   B is going the wrong way: 1 + 0 + 4 = 5 (A costs 2)
```''',
    starter=r'''def pick(cars, floor, direction):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

cars = [("A", 7, None, 0), ("B", 10, -1, 0)]
assert pick(cars, 9, -1) == "B"
assert pick(cars, 9, 1) == "A"
assert pick([("A", 5, None, 0), ("B", 5, None, 0)], 3, 1) == "A"
assert pick([("B", 5, None, 0), ("A", 5, None, 0)], 3, 1) == "B"
assert pick([("A", 2, None, 0), ("B", 6, None, 0)], 5, 1) == "B"
assert pick([("A", 2, 1, 3), ("B", 8, None, 0)], 5, 1) == "A"
assert pick([("A", 2, 1, 3), ("B", 8, None, 0)], 5, -1) == "B"
assert pick([("A", 6, 1, 0), ("B", 9, None, 0)], 5, 1) == "B"
assert pick([("A", 6, -1, 0), ("B", 9, None, 0)], 5, -1) == "A"
assert pick([("A", 4, -1, 2), ("B", 9, None, 0)], 5, -1) == "B"
assert pick([("A", 4, -1, 3), ("B", 11, None, 0)], 5, 1) == "B"
assert pick([("A", 5, 1, 4)], 5, 1) == "A"
assert pick([("A", 5, 1, 4), ("B", 6, None, 0)], 5, 1) == "A"
assert pick([("A", 5, -1, 4), ("B", 6, None, 0)], 5, 1) == "B"
assert pick([("A", 1, 1, 0), ("B", 9, -1, 0)], 5, 1) == "A"
assert pick([("A", 1, 1, 0), ("B", 9, -1, 0)], 5, -1) == "B"
assert pick([("A", 0, -1, 0), ("B", 3, 1, 0)], 5, 1) == "B"
assert pick([("A", 0, -1, 0), ("B", 10, 1, 0)], 5, 1) == "A"
assert pick([("A", 3, 1, 1), ("B", 7, None, 0)], 5, 1) == "A"
assert pick([("A", 3, 1, 5), ("B", 7, None, 0)], 5, -1) == "B"
assert pick([("A", 3, -1, 1), ("B", 5, 1, 1)], 5, 1) == "B"
assert pick([("A", 8, -1, 0), ("B", 2, 1, 0)], 5, 1) == "B" and pick([("A", 8, -1, 0), ("B", 2, 1, 0)], 5, -1) == "A"
assert pick([("A", 7, -1, 6), ("B", 3, 1, 0), ("C", 5, None, 0)], 5, -1) == "C"
assert pick([("A", 9, -1, 5), ("B", 1, None, 0)], 5, -1) == "A"
assert pick([("A", 9, -1, 5), ("B", 1, None, 0)], 5, 1) == "B"
for bad in (None, [], (), "ab", {}):
    assert raises(ValueError, pick, bad, 5, 1)
for bad in (("A", 0, 2, 0), ("A", 0, 0, 0), ("A", 0, None, -1), ("A", 1.5, None, 0), ("A", True, None, 0), ("A", 0, None, True), (1, 0, None, 0), ("A", 0, None), ("A", 0, None, 0, 0), ["A", 0, None, 0], "abcd", None, ("A", 0, True, 0), ("A", 0, 1.0, 0)):
    assert raises(ValueError, pick, [bad], 5, 1)
assert raises(ValueError, pick, [("A", 0, None, 0), ("A", 4, None, 0)], 5, 1)
assert raises(ValueError, pick, (("A", 0, None, 0),), 5, 1)
for bad in (0, 2, None, True, "1", 1.0):
    assert raises(ValueError, pick, cars, 5, bad)
for bad in (1.5, True, None, "5"):
    assert raises(ValueError, pick, cars, bad, 1)
snap = [("A", 0, None, 0), ("B", 10, -1, 1)]
pick(snap, 9, 1)
assert snap == [("A", 0, None, 0), ("B", 10, -1, 1)]
assert pick([("A", 2, 1, 0), ("B", 2, 1, 0), ("C", 2, 1, 0)], 4, 1) == "A"''',
    solution=r'''def _whole(x):
    return type(x) is int


def pick(cars, floor, direction):
    if type(cars) is not list or not cars:
        raise ValueError("cars must be a non-empty list")
    if not _whole(floor):
        raise ValueError("floor must be a whole number")
    if not _whole(direction) or direction not in (1, -1):
        raise ValueError("direction must be 1 or -1")
    seen = set()
    for car in cars:
        if type(car) is not tuple or len(car) != 4:
            raise ValueError("a snapshot is (car_id, floor, heading, pending)")
        car_id, car_floor, heading, pending = car
        if type(car_id) is not str or not _whole(car_floor) or not _whole(pending) or pending < 0:
            raise ValueError("bad snapshot")
        if heading is not None and (not _whole(heading) or heading not in (1, -1)):
            raise ValueError("heading must be 1, -1 or None")
        if car_id in seen:
            raise ValueError("duplicate car id")
        seen.add(car_id)

    def cost(car):
        _, car_floor, heading, pending = car
        distance = abs(car_floor - floor)
        if heading is None:
            return distance
        if heading == direction and (floor - car_floor) * heading >= 0:
            return distance
        return distance + 2 * pending + 4

    return min(cars, key=cost)[0]''',
    explanation=r'''The function reads **snapshots**: immutable tuples captured one car at a time. That is the concurrency point of the lecture: the controller never holds two car locks, because it copies each car's facts and then decides on plain data. The snapshot may be a little stale by the time the stop is queued, and that is acceptable: the dispatch is a hint, and the car's own state machine stays the authority.

The cost model has three cases. An **idle** car costs its distance. A car **on the way** (same heading as the call, and it has not passed the floor yet) also costs only its distance, because it will pass the call anyway. Everything else pays `distance + 2 * pending + 4`: it must finish its current run and may turn around. `min` returns the first of equal costs, so ties are deterministic by list order. Because the strategy is just a function from snapshots to an id, you can swap in zoned or destination dispatch without touching the cars.''',
    hints=[
        r'''Validate every snapshot first; then compute a cost per car and take the minimum.''',
        r'''A car is "on the way" when `heading == direction` and `(floor - car_floor) * heading >= 0`.''',
        r'''`min(cars, key=cost)` already prefers the earlier car on a tie.''',
    ],
),
]
