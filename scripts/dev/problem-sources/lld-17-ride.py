# LLD 17 (Ride-sharing): three problems. A ranking strategy list; an expiring single-use fare quote in integer cents; a claim-then-offer waterfall over drivers.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-17-ride.py
L = 'lld/17-ride-sharing/README.md'

PROBLEMS = [
P(
    slug='rank-drivers-strategies', title='Rank Drivers: Nearest or Scored, as a List', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='Return a ranked list of the available drivers near a pickup, by a nearest-first or a distance-and-rating rule, so a decline can fall through to the next one.',
    related=[
        {'slug': 'driver-claim-waterfall', 'why': 'Offer to the ranked drivers one by one, claiming each atomically.'},
        {'slug': 'lld-ride-matching', 'why': 'The whole ride service with matching and fares.'},
    ],
    statement=r'''Matching is a **strategy** that returns a **ranked list**, not one driver, so a decline or a timeout can fall through to the next candidate without searching again. Write:

`rank_drivers(drivers, pickup, strategy, k)`

- `drivers` is a list of dicts `{"id": str, "x": int, "y": int, "rating": 1..5, "status": str}`; `status` is one of `"AVAILABLE"`, `"RESERVED"`, `"ON_TRIP"`, `"OFFLINE"`. Ids are unique.
- `pickup` is a tuple `(x, y)` of ints. **Distance** is `abs(dx) + abs(dy)`.
- Only `AVAILABLE` drivers are ranked.
- `strategy` is `"nearest"` or `"scored"`:
  - **nearest**: smallest distance first; ties by id.
  - **scored**: smallest `10 * distance - 4 * rating` first (a better rating buys distance); ties by distance, then id.
- Return at most `k` driver **ids**, best first. `k` is a whole number `>= 1` (`bool` is not a number).

`ValueError` for any malformed input: a non-list, a driver that is not a dict with those five keys, a duplicate id, a non-string id, non-integer coordinates or rating, a rating outside `1..5`, an unknown status or strategy, a `pickup` that is not two ints, or a bad `k`.

**Example**

```python
drivers = [{"id": "a", "x": 0, "y": 0, "rating": 5, "status": "AVAILABLE"},
           {"id": "b", "x": 1, "y": 0, "rating": 1, "status": "AVAILABLE"}]
rank_drivers(drivers, (1, 0), "nearest", 2)   # ['b', 'a']
rank_drivers(drivers, (1, 0), "scored", 2)    # ['a', 'b']
```''',
    starter=r'''def rank_drivers(drivers, pickup, strategy, k):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def d(i, x, y, r, s="AVAILABLE"):
    return {"id": i, "x": x, "y": y, "rating": r, "status": s}

fleet = [d("a", 0, 0, 5), d("b", 1, 0, 1), d("c", 0, 3, 5), d("d", 5, 5, 4, "OFFLINE"), d("e", 2, 2, 3, "RESERVED"), d("f", 0, 0, 2, "ON_TRIP")]
assert rank_drivers(fleet, (0, 0), "nearest", 10) == ["a", "b", "c"]
assert rank_drivers(fleet, (0, 0), "nearest", 2) == ["a", "b"]
assert rank_drivers(fleet, (0, 0), "nearest", 1) == ["a"]
assert rank_drivers(fleet, (1, 0), "nearest", 3) == ["b", "a", "c"]
assert rank_drivers(fleet, (1, 0), "scored", 3) == ["a", "b", "c"]
assert rank_drivers(fleet, (0, 0), "scored", 10) == ["a", "b", "c"]
assert rank_drivers(fleet, (9, 9), "nearest", 5) == ["c", "b", "a"]
assert rank_drivers(fleet, (9, 9), "scored", 5) == ["c", "a", "b"]
tie = [d("y", 1, 0, 3), d("x", 0, 1, 3), d("z", -1, 0, 3)]
assert rank_drivers(tie, (0, 0), "nearest", 3) == ["x", "y", "z"]
assert rank_drivers(tie, (0, 0), "scored", 3) == ["x", "y", "z"]
mix = [d("p", 2, 0, 5), d("q", 1, 0, 1), d("r", 3, 0, 5)]
assert rank_drivers(mix, (0, 0), "scored", 3) == ["p", "q", "r"]
assert rank_drivers(mix, (0, 0), "nearest", 3) == ["q", "p", "r"]
same = [d("m", 2, 0, 5), d("n", 1, 0, 2)]
assert rank_drivers(same, (0, 0), "scored", 2) == ["m", "n"]
assert rank_drivers(same, (0, 0), "nearest", 2) == ["n", "m"]
negs = [d("u", -3, -4, 3), d("v", 4, 4, 3)]
assert rank_drivers(negs, (0, 0), "nearest", 2) == ["u", "v"]
assert rank_drivers([], (0, 0), "nearest", 3) == []
assert rank_drivers([d("o", 0, 0, 5, "OFFLINE")], (0, 0), "scored", 3) == []
snap = [dict(x) for x in fleet]
rank_drivers(fleet, (0, 0), "scored", 3)
assert fleet == snap
for bad in (None, "abc", (d("a", 0, 0, 1),), [d("a", 0, 0, 1), d("a", 1, 1, 1)], [5], [{"id": "a"}], [d(1, 0, 0, 1)],
            [d("a", 0.5, 0, 1)], [d("a", 0, True, 1)], [d("a", 0, 0, 0)], [d("a", 0, 0, 6)], [d("a", 0, 0, 2.5)], [d("a", 0, 0, 1, "BUSY")]):
    assert raises(ValueError, rank_drivers, bad, (0, 0), "nearest", 1)
extra = d("a", 0, 0, 1)
extra["note"] = "x"
assert raises(ValueError, rank_drivers, [extra], (0, 0), "nearest", 1)
for bad in ("fastest", None, "NEAREST"):
    assert raises(ValueError, rank_drivers, fleet, (0, 0), bad, 1)
for bad in ((0,), (0, 0, 0), [0, 0], (0.5, 1), (True, 0), None, "00"):
    assert raises(ValueError, rank_drivers, fleet, bad, "nearest", 1)
for bad in (0, -1, 1.5, True, "2", None):
    assert raises(ValueError, rank_drivers, fleet, (0, 0), "nearest", bad)''',
    solution=r'''_STATUSES = ("AVAILABLE", "RESERVED", "ON_TRIP", "OFFLINE")
_KEYS = {"id", "x", "y", "rating", "status"}


def _int(x):
    return type(x) is int


def rank_drivers(drivers, pickup, strategy, k):
    if type(drivers) is not list:
        raise ValueError("drivers must be a list")
    if strategy not in ("nearest", "scored"):
        raise ValueError("unknown strategy")
    if not _int(k) or k < 1:
        raise ValueError("k must be a whole number >= 1")
    if type(pickup) is not tuple or len(pickup) != 2 or not all(_int(c) for c in pickup):
        raise ValueError("pickup must be (x, y)")
    seen = set()
    candidates = []
    for dr in drivers:
        if type(dr) is not dict or set(dr) != _KEYS:
            raise ValueError("bad driver")
        if type(dr["id"]) is not str or dr["id"] in seen:
            raise ValueError("ids must be unique strings")
        seen.add(dr["id"])
        if not _int(dr["x"]) or not _int(dr["y"]) or not _int(dr["rating"]) or not 1 <= dr["rating"] <= 5:
            raise ValueError("bad coordinates or rating")
        if dr["status"] not in _STATUSES:
            raise ValueError("bad status")
        if dr["status"] == "AVAILABLE":
            dist = abs(dr["x"] - pickup[0]) + abs(dr["y"] - pickup[1])
            candidates.append((dist, dr))
    if strategy == "nearest":
        candidates.sort(key=lambda c: (c[0], c[1]["id"]))
    else:
        candidates.sort(key=lambda c: (10 * c[0] - 4 * c[1]["rating"], c[0], c[1]["id"]))
    return [dr["id"] for _, dr in candidates[:k]]''',
    explanation=r'''The ranking rule is a **strategy** and the result is a **list**: `Dispatcher` never does distance math and never asks for "the" driver. A decline, a timeout or a lost claim then costs one list step instead of a new search. Distances are integers (Manhattan here) so every test is exact; in production the distance would come from a spatial index, which is only a hint, and the ranking runs on that snapshot without any lock.

`scored` trades distance for rating: each rating point is worth `4 / 10` of a distance unit, so a five-star driver two cells away can beat a one-star driver on the doorstep, while `nearest` ignores rating entirely. Ties are broken by id so the order is stable and testable. The function copies nothing and mutates nothing: the input list is the caller's, and ranking must never change driver state, because **claiming** is a separate atomic step.''',
    hints=[
        r'''Validate everything first, even drivers that are not available, then keep only the `AVAILABLE` ones with their distance.''',
        r'''Sort with a key tuple: for `nearest` it is `(distance, id)`; for `scored` it is `(10 * distance - 4 * rating, distance, id)`.''',
    ],
),
P(
    slug='quote-surge-expiry', title='Fare Quote: Integer Cents, Round Once, Expire, Use Once', topic='python-fundamentals', difficulty='advanced', module=L,
    description='Price a ride in integer cents with a minimum fare and a surge in basis points rounded once, issue an expiring quote and let it be redeemed exactly once.',
    related=[
        {'slug': 'driver-claim-waterfall', 'why': 'After the price is locked, find and claim a driver.'},
        {'slug': 'lld-ride-matching', 'why': 'The whole ride service with matching and fares.'},
    ],
    statement=r'''The rider must pay the price they were shown, even if surge moves seconds later. Write a class `QuoteDesk`:

`QuoteDesk(base=250, per_km=120, per_min=30, minimum=500, ttl=120)`: all money in **integer cents**, `ttl` in seconds.

- `quote(km, minutes, surge_bp, now)`: `km` and `minutes` are whole numbers `>= 0`; `surge_bp` is the surge in **basis points** (`10000` is 1x) and must be a whole number `>= 10000`; `now` is a number. The fare is `max(minimum, base + per_km * km + per_min * minutes)`, then the surge is applied **once**: `amount = (fare * surge_bp + 5000) // 10000` (round half up). Returns `{"id": "q1", "amount": cents, "surge_bp": surge_bp, "expires": now + ttl}`; ids are `q1`, `q2`, ... in order.
- `redeem(quote_id, now)`: returns the quote's `amount` and **consumes** it. A quote is valid while `now < expires`.
  - Unknown, or already redeemed: `ValueError("unknown quote")`.
  - Expired: `RuntimeError("quote expired")`; the expired quote is removed, so asking again says unknown.
- `open_quotes`: a property, the number of quotes issued and neither redeemed nor expired-and-removed.

`ValueError` for bad numbers (`bool` is not a number), raised before a quote is created.

**Example**

```python
desk = QuoteDesk()
q = desk.quote(10, 20, 15000, now=0)    # fare 2050, surge 1.5x
q["amount"]                              # 3075
desk.redeem("q1", now=60)                # 3075
desk.redeem("q1", now=61)                # ValueError: unknown quote
```''',
    starter=r'''class QuoteDesk:
    def __init__(self, base=250, per_km=120, per_min=30, minimum=500, ttl=120):
        ...

    def quote(self, km, minutes, surge_bp, now):
        ...

    def redeem(self, quote_id, now):
        ...

    @property
    def open_quotes(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def part1():
    desk = QuoteDesk()
    q = desk.quote(10, 20, 15000, 0)
    assert q == {"id": "q1", "amount": 3075, "surge_bp": 15000, "expires": 120}
    assert desk.open_quotes == 1
    assert desk.quote(1, 1, 10000, 5)["amount"] == 500
    assert desk.quote(10, 20, 10000, 5)["amount"] == 2050
    assert desk.quote(10, 20, 12500, 5)["amount"] == 2563
    assert desk.quote(0, 0, 10000, 5)["amount"] == 500
    assert desk.quote(0, 0, 20000, 5)["amount"] == 1000
    assert desk.quote(1, 1, 10010, 5)["amount"] == 501
    assert desk.quote(1, 1, 10009, 5)["amount"] == 500
    assert desk.quote(1, 1, 10001, 5)["amount"] == 500
    last = desk.quote(3, 4, 10000, 7)
    assert last["id"] == "q10" and last["amount"] == 250 + 360 + 120 and last["expires"] == 127
    assert desk.open_quotes == 10
    return True

def part2():
    desk = QuoteDesk()
    q = desk.quote(10, 20, 15000, 100)
    assert desk.redeem(q["id"], 219) == 3075
    assert desk.open_quotes == 0
    assert raises(ValueError, desk.redeem, q["id"], 219)
    q2 = desk.quote(2, 2, 10000, 0)
    assert raises(RuntimeError, desk.redeem, q2["id"], 120)
    assert raises(ValueError, desk.redeem, q2["id"], 0)
    assert desk.open_quotes == 0
    q3 = desk.quote(2, 2, 10000, 0)
    assert desk.redeem(q3["id"], 119) == 550
    assert raises(ValueError, desk.redeem, "q99", 0)
    assert raises(ValueError, desk.redeem, 5, 0)
    assert raises(ValueError, desk.redeem, [], 0)
    keep = desk.quote(3, 3, 10000, 0)
    keep["amount"] = 1
    assert desk.redeem(keep["id"], 1) == 700
    try:
        desk.redeem("nope", 0)
        assert False
    except ValueError as e:
        assert str(e) == "unknown quote"
    q4 = desk.quote(1, 1, 10000, 0)
    try:
        desk.redeem(q4["id"], 500)
        assert False
    except RuntimeError as e:
        assert str(e) == "quote expired"
    return True

def part3():
    custom = QuoteDesk(base=100, per_km=50, per_min=10, minimum=300, ttl=10)
    q = custom.quote(4, 5, 10000, 1000)
    assert q["amount"] == 350 and q["expires"] == 1010
    assert custom.redeem(q["id"], 1009) == 350
    q = custom.quote(0, 0, 10000, 1000)
    assert q["amount"] == 300
    assert raises(RuntimeError, custom.redeem, q["id"], 1010)
    desk = QuoteDesk()
    for args in ((-1, 1, 10000, 0), (1, -1, 10000, 0), (1.5, 1, 10000, 0), (1, 1.5, 10000, 0), (True, 1, 10000, 0),
                 (1, True, 10000, 0), (1, 1, 9999, 0), (1, 1, 10000.0, 0), (1, 1, True, 0), (1, 1, 10000, "0"),
                 (1, 1, 10000, None), (1, 1, 10000, True), ("1", 1, 10000, 0)):
        assert raises(ValueError, desk.quote, *args)
    assert desk.open_quotes == 0
    assert desk.quote(1, 1, 10000, 0)["id"] == "q1"
    assert desk.quote(1, 1, 10000, 0.5)["expires"] == 120.5
    a = QuoteDesk()
    b = QuoteDesk()
    a.quote(1, 1, 10000, 0)
    assert b.quote(1, 1, 10000, 0)["id"] == "q1"
    return True

assert part1()
assert part2()
assert part3()''',
    solution=r'''def _whole(x):
    return type(x) is int


class QuoteDesk:
    def __init__(self, base=250, per_km=120, per_min=30, minimum=500, ttl=120):
        self._base, self._per_km, self._per_min = base, per_km, per_min
        self._minimum, self._ttl = minimum, ttl
        self._quotes = {}
        self._n = 0

    def quote(self, km, minutes, surge_bp, now):
        if not _whole(km) or km < 0 or not _whole(minutes) or minutes < 0:
            raise ValueError("km and minutes must be whole numbers >= 0")
        if not _whole(surge_bp) or surge_bp < 10000:
            raise ValueError("surge must be whole basis points >= 10000")
        if type(now) is bool or not isinstance(now, (int, float)):
            raise ValueError("now must be a number")
        fare = max(self._minimum, self._base + self._per_km * km + self._per_min * minutes)
        amount = (fare * surge_bp + 5000) // 10000
        self._n += 1
        quote = {"id": "q%d" % self._n, "amount": amount, "surge_bp": surge_bp, "expires": now + self._ttl}
        self._quotes[quote["id"]] = quote
        return dict(quote)

    def redeem(self, quote_id, now):
        quote = self._quotes.get(quote_id) if type(quote_id) is str else None
        if quote is None:
            raise ValueError("unknown quote")
        del self._quotes[quote_id]
        if now >= quote["expires"]:
            raise RuntimeError("quote expired")
        return quote["amount"]

    @property
    def open_quotes(self):
        return len(self._quotes)''',
    explanation=r'''Three rules make the price trustworthy. **Integer cents, rounded once:** the fare is summed in whole cents and surge, expressed in basis points, is applied at the very end with a single half-up rounding. Rounding each component separately would let the same ride cost different amounts depending on the order of the steps. **Lock the price before the search:** the quote is immutable and carries its own expiry, so a surge that moves four seconds later cannot change what the rider accepted; the charge at the end of the trip is the quote's `amount`, never a recomputation.

**Single use:** `redeem` deletes the quote whether it is valid or expired, so a replayed or duplicated request cannot buy a second ride at the old price, and an expired quote is simply gone. Quotes are returned as copies so a caller cannot edit the stored amount. In a service the dictionary becomes a table with a unique quote id and the delete becomes a conditional update.''',
    hints=[
        r'''Validate the numbers first; a `bool` is not a whole number here. Compute `fare = max(minimum, base + per_km*km + per_min*minutes)`.''',
        r'''Apply surge once at the end: `(fare * surge_bp + 5000) // 10000`.''',
        r'''`redeem` must delete the quote in every case where it was found, valid or expired.''',
    ],
),
P(
    slug='driver-claim-waterfall', title='Claim, Then Offer: The Driver Waterfall', topic='python-fundamentals', difficulty='advanced', module=L,
    description='Walk a ranked list of drivers: reserve one atomically, offer the ride, and release it on a decline or timeout, until one accepts or the list runs out.',
    related=[
        {'slug': 'rank-drivers-strategies', 'why': 'Where the ranked list comes from.'},
        {'slug': 'quote-surge-expiry', 'why': 'The price that was locked before the search.'},
    ],
    statement=r'''The index only suggests drivers; the **driver's own status** decides who gets one. Write:

`dispatch(drivers, ranked, gateway)`

- `drivers` maps a driver id to a dict `{"status": ...}` with status `"AVAILABLE"`, `"RESERVED"`, `"ON_TRIP"` or `"OFFLINE"`.
- `ranked` is the list of driver ids, best first (distinct, all present in `drivers`, else `ValueError` **before** anything changes).
- `gateway.offer(driver_id)` asks the driver: `True` accepts, `False` declines, or it raises `TimeoutError`.

For each id in order:

1. If the driver is not `AVAILABLE` (another rider claimed it, or it went offline) **skip** it without offering.
2. **Claim** it: set the status to `RESERVED`.
3. Offer the ride. A `TimeoutError` counts as a decline. Any other exception must **release** the driver and then propagate.
4. On an accept, if the driver is **still `RESERVED`**, set it to `"ON_TRIP"` and return the id. (If someone changed it during the offer, the accept is void: carry on.)
5. On a decline, or a void accept, **release**: set `AVAILABLE`, but only if the status is still `RESERVED`; never overwrite a status someone else set.

Return `None` when the list is exhausted. At most one driver is ever left `RESERVED` or `ON_TRIP` by this call.

**Example**

```python
dispatch(drivers, ["d1", "d2", "d3"], gateway)   # d1 declines, d2 times out, d3 accepts -> 'd3'
```''',
    starter=r'''def dispatch(drivers, ranked, gateway):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Gateway:
    def __init__(self, answers, hook=None):
        self.answers, self.hook, self.offered = answers, hook, []
    def offer(self, driver_id):
        self.offered.append(driver_id)
        if self.hook:
            self.hook(driver_id)
        a = self.answers[driver_id]
        if isinstance(a, BaseException):
            raise a
        return a

def fleet(*ids, **status):
    return {i: {"status": status.get(i, "AVAILABLE")} for i in ids}

def st(d):
    return {i: v["status"] for i, v in d.items()}

def part1():
    d = fleet("d1", "d2", "d3")
    g = Gateway({"d1": False, "d2": TimeoutError(), "d3": True})
    assert dispatch(d, ["d1", "d2", "d3"], g) == "d3"
    assert g.offered == ["d1", "d2", "d3"]
    assert st(d) == {"d1": "AVAILABLE", "d2": "AVAILABLE", "d3": "ON_TRIP"}
    d = fleet("d1", "d2")
    g = Gateway({"d1": True, "d2": True})
    assert dispatch(d, ["d1", "d2"], g) == "d1"
    assert g.offered == ["d1"] and st(d) == {"d1": "ON_TRIP", "d2": "AVAILABLE"}
    d = fleet("d1", "d2")
    g = Gateway({"d1": False, "d2": TimeoutError()})
    assert dispatch(d, ["d1", "d2"], g) is None
    assert st(d) == {"d1": "AVAILABLE", "d2": "AVAILABLE"}
    d = fleet("d1")
    assert dispatch(d, [], Gateway({})) is None and st(d) == {"d1": "AVAILABLE"}
    return True

def part2():
    d = fleet("d1", "d2", "d3", d2="RESERVED", d3="OFFLINE")
    g = Gateway({"d1": False, "d2": True, "d3": True})
    assert dispatch(d, ["d2", "d3", "d1"], g) is None
    assert g.offered == ["d1"]
    assert st(d) == {"d1": "AVAILABLE", "d2": "RESERVED", "d3": "OFFLINE"}
    d = fleet("d1", "d2", d1="ON_TRIP")
    g = Gateway({"d2": True})
    assert dispatch(d, ["d1", "d2"], g) == "d2" and g.offered == ["d2"]
    assert st(d) == {"d1": "ON_TRIP", "d2": "ON_TRIP"}
    d = fleet("d1", "d2")
    def rival(driver_id):
        if driver_id == "d1":
            d["d2"]["status"] = "RESERVED"
    g = Gateway({"d1": False, "d2": True}, rival)
    assert dispatch(d, ["d1", "d2"], g) is None
    assert g.offered == ["d1"] and st(d) == {"d1": "AVAILABLE", "d2": "RESERVED"}
    return True

def part3():
    d = fleet("d1", "d2")
    def offline(driver_id):
        if driver_id == "d1":
            d["d1"]["status"] = "OFFLINE"
    g = Gateway({"d1": False, "d2": True}, offline)
    assert dispatch(d, ["d1", "d2"], g) == "d2"
    assert st(d) == {"d1": "OFFLINE", "d2": "ON_TRIP"}
    d = fleet("d1", "d2")
    def cancelled(driver_id):
        if driver_id == "d1":
            d["d1"]["status"] = "AVAILABLE"
    g = Gateway({"d1": True, "d2": True}, cancelled)
    assert dispatch(d, ["d1", "d2"], g) == "d2"
    assert g.offered == ["d1", "d2"] and st(d) == {"d1": "AVAILABLE", "d2": "ON_TRIP"}
    d = fleet("d1", "d2")
    g = Gateway({"d1": ConnectionError("down"), "d2": True})
    assert raises(ConnectionError, dispatch, d, ["d1", "d2"], g)
    assert g.offered == ["d1"] and st(d) == {"d1": "AVAILABLE", "d2": "AVAILABLE"}
    d = fleet("d1", "d2")
    def flip(driver_id):
        d["d1"]["status"] = "OFFLINE"
    g = Gateway({"d1": ConnectionError("down"), "d2": True}, flip)
    assert raises(ConnectionError, dispatch, d, ["d1", "d2"], g)
    assert st(d) == {"d1": "OFFLINE", "d2": "AVAILABLE"}
    d = fleet("d1")
    seen = []
    g = Gateway({"d1": True}, lambda i: seen.append(d[i]["status"]))
    dispatch(d, ["d1"], g)
    assert seen == ["RESERVED"]
    return True

def part4():
    d = fleet("d1", "d2")
    g = Gateway({"d1": True, "d2": True})
    for bad in (None, "d1", ("d1",), ["d1", "d1"], ["d1", "zz"], [1], ["d1", None]):
        assert raises(ValueError, dispatch, d, bad, g)
    assert g.offered == [] and st(d) == {"d1": "AVAILABLE", "d2": "AVAILABLE"}
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''def dispatch(drivers, ranked, gateway):
    if type(ranked) is not list or len(set(map(str, ranked))) != len(ranked) \
            or any(type(i) is not str or i not in drivers for i in ranked):
        raise ValueError("ranked must be distinct known driver ids")
    for driver_id in ranked:
        driver = drivers[driver_id]
        if driver["status"] != "AVAILABLE":
            continue
        driver["status"] = "RESERVED"
        try:
            try:
                accepted = gateway.offer(driver_id)
            except TimeoutError:
                accepted = False
            if accepted and driver["status"] == "RESERVED":
                driver["status"] = "ON_TRIP"
                return driver_id
        except BaseException:
            if driver["status"] == "RESERVED":
                driver["status"] = "AVAILABLE"
            raise
        if driver["status"] == "RESERVED":
            driver["status"] = "AVAILABLE"
    return None''',
    explanation=r'''The dispatcher never trusts the index: for every candidate it **claims first** (`AVAILABLE -> RESERVED`) and only then offers. While an offer is outstanding the driver is invisible to every other rider, which is what prevents a double assignment without any fleet-wide lock. A driver that is no longer `AVAILABLE` when the loop reaches it is simply skipped, which is how a stale ranked list stays harmless.

Every exit path **releases what this call reserved**, but only if the status is still `RESERVED`: a driver who went offline or whose ride was cancelled during the offer must keep the status someone else set. A timeout is a decline; an unexpected error releases the driver and propagates, so a gateway outage cannot strand a driver in `RESERVED`. An accept that arrives after the reservation was lost is void, and the waterfall moves on. In production the status flip is a conditional update in shared storage and the offer carries its own deadline.''',
    hints=[
        r'''Skip drivers that are not `AVAILABLE`; otherwise set `RESERVED` before calling `offer`.''',
        r'''Treat `TimeoutError` as a decline; for any other exception release the driver and re-raise.''',
        r'''Only ever release or confirm when the status is still `RESERVED`.''',
    ],
),
]
