# LLD 16 (Movie ticket booking): three problems. A sorted all-or-nothing claim over a versioned seat store; confirm with a payment grace and a refund; lazy expiry versus a sweeper.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-16-booking.py
L = 'lld/16-movie-ticket-booking/README.md'

PROBLEMS = [
P(
    slug='all-or-nothing-seat-claim', title='Claim Seats: Sorted, Versioned, All or Nothing', topic='python-fundamentals', difficulty='advanced', module=L,
    description='Claim several seats with compare-and-set on a version, in sorted order, retrying only benign version bumps and releasing your own claims when any seat is lost.',
    related=[
        {'slug': 'lld-movie-ticket-booking', 'why': 'The full theater with holds that expire.'},
        {'slug': 'confirm-with-grace-and-refund', 'why': 'What happens after the seats are held: charge, commit, refund.'},
    ],
    statement=r'''Seat availability is decided by one **atomic compare-and-set** (CAS) on a versioned row. You are given a `store` with two methods:

- `store.read(seat)` returns `(status, version, holder)`; `status` is `"free"` or `"held"`; `holder` is a user name or `None`. An unknown seat raises `KeyError`.
- `store.cas(seat, version, status, holder)` writes `(status, holder)` and bumps the version **only if the stored version still equals `version`**; it returns `True` on success and `False` otherwise.

Write `claim_seats(store, user, seats)`:

- `seats` is a non-empty list of distinct strings and `user` a non-empty string, else `ValueError`. An unknown seat is also a `ValueError`, raised **before** any `cas` call.
- Visit the seats in **sorted order** (this stops two requests in opposite order from both failing).
- For each seat: `read` it. If it is not `"free"`, the claim fails. Otherwise `cas(seat, version, "held", user)`. If the `cas` returns `False`, `read` again: if the seat is **still free** the version moved for a benign reason, so try the CAS again, at most **3 CAS attempts per seat**; if it is no longer free (or the 3 attempts are used up), the claim fails.
- When a claim fails, **release only the seats this call took** (`cas` back to `"free"`, holder `None`, re-reading the version first) and raise `RuntimeError("seat unavailable")`. Seats held by others are never touched.
- On success return the claimed seats as a **sorted list**.

**Example**

```python
claim_seats(store, "ann", ["A2", "A1"])    # ['A1', 'A2']   (A1 is claimed before A2)
```''',
    starter=r'''def claim_seats(store, user, seats):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Store:
    def __init__(self, seats, script=None):
        self.rows = {s: ["free", 0, None] for s in seats}
        self.calls = []
        self.script = script or {}
    def read(self, seat):
        st, v, h = self.rows[seat]
        return (st, v, h)
    def cas(self, seat, version, status, holder):
        self.calls.append(seat)
        hook = self.script.get(len(self.calls))
        if hook:
            hook(self)
        row = self.rows[seat]
        if row[1] != version:
            return False
        self.rows[seat] = [status, version + 1, holder]
        return True

def state(store):
    return {s: (r[0], r[2]) for s, r in store.rows.items()}

def part1():
    st = Store(["A1", "A2", "A3"])
    assert claim_seats(st, "ann", ["A2", "A1"]) == ["A1", "A2"]
    assert st.calls == ["A1", "A2"]
    assert state(st) == {"A1": ("held", "ann"), "A2": ("held", "ann"), "A3": ("free", None)}
    assert claim_seats(st, "bob", ["A3"]) == ["A3"]
    assert raises(RuntimeError, claim_seats, st, "bob", ["A1"])
    assert state(st)["A1"] == ("held", "ann") and state(st)["A3"] == ("held", "bob")
    st2 = Store(["A1", "A2", "A3"])
    assert claim_seats(st2, "ann", ["A3", "A1", "A2"]) == ["A1", "A2", "A3"]
    assert st2.calls == ["A1", "A2", "A3"]
    return True

def part2():
    st = Store(["A1", "A2", "A3"])
    st.rows["A2"] = ["held", 5, "rival"]
    assert raises(RuntimeError, claim_seats, st, "ann", ["A1", "A2", "A3"])
    assert state(st) == {"A1": ("free", None), "A2": ("held", "rival"), "A3": ("free", None)}
    assert st.calls == ["A1", "A1"]
    st = Store(["A1", "A2", "A3"])
    st.rows["A3"] = ["held", 1, "rival"]
    assert raises(RuntimeError, claim_seats, st, "ann", ["A3", "A2", "A1"])
    assert state(st) == {"A1": ("free", None), "A2": ("free", None), "A3": ("held", "rival")}
    def steal(s):
        s.rows["A2"] = ["held", s.rows["A2"][1] + 1, "rival"]
    st = Store(["A1", "A2"], {2: steal})
    assert raises(RuntimeError, claim_seats, st, "ann", ["A1", "A2"])
    assert state(st) == {"A1": ("free", None), "A2": ("held", "rival")}
    assert st.calls == ["A1", "A2", "A1"]
    def bump1(s):
        s.rows["A1"][1] += 1
    st = Store(["A1", "A2"], {2: bump1})
    st.rows["A2"] = ["held", 5, "rival"]
    assert raises(RuntimeError, claim_seats, st, "ann", ["A1", "A2"])
    assert state(st) == {"A1": ("free", None), "A2": ("held", "rival")}
    assert st.calls == ["A1", "A1", "A1"]
    return True

def part3():
    def bump(s):
        s.rows["A1"][1] += 1
    st = Store(["A1", "A2"], {1: bump})
    assert claim_seats(st, "ann", ["A1", "A2"]) == ["A1", "A2"]
    assert st.calls == ["A1", "A1", "A2"]
    assert state(st) == {"A1": ("held", "ann"), "A2": ("held", "ann")}
    st = Store(["A1", "A2"], {1: bump, 2: bump, 3: bump})
    assert raises(RuntimeError, claim_seats, st, "ann", ["A1", "A2"])
    assert st.calls[:3] == ["A1", "A1", "A1"]
    assert state(st) == {"A1": ("free", None), "A2": ("free", None)}
    st = Store(["A1", "A2"], {1: bump, 2: bump})
    assert claim_seats(st, "ann", ["A1"]) == ["A1"]
    assert st.calls == ["A1", "A1", "A1"]
    st = Store(["A1", "A2"], {2: bump})
    assert claim_seats(st, "ann", ["A1", "A2"]) == ["A1", "A2"]
    return True

def part4():
    st = Store(["A1", "A2"])
    for bad in ([], None, "A1", ("A1",), ["A1", "A1"], ["A1", 2], [""], [None]):
        assert raises(ValueError, claim_seats, st, "ann", bad)
    for bad in ("", None, 5):
        assert raises(ValueError, claim_seats, st, bad, ["A1"])
    assert raises(ValueError, claim_seats, st, "ann", ["A1", "Z9"])
    assert st.calls == []
    assert state(st) == {"A1": ("free", None), "A2": ("free", None)}
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''def _name(x):
    return type(x) is str and x != ""


def _release(store, user, claimed):
    for seat in claimed:
        for _ in range(3):
            status, version, holder = store.read(seat)
            if status != "held" or holder != user:
                break
            if store.cas(seat, version, "free", None):
                break


def claim_seats(store, user, seats):
    if not _name(user) or type(seats) is not list or not seats:
        raise ValueError("bad request")
    if any(not _name(s) for s in seats) or len(set(seats)) != len(seats):
        raise ValueError("seats must be distinct non-empty strings")
    for seat in seats:
        try:
            store.read(seat)
        except KeyError:
            raise ValueError("unknown seat")
    claimed = []
    for seat in sorted(seats):
        won = False
        for _ in range(3):
            status, version, holder = store.read(seat)
            if status != "free":
                break
            if store.cas(seat, version, "held", user):
                won = True
                break
        if not won:
            _release(store, user, claimed)
            raise RuntimeError("seat unavailable")
        claimed.append(seat)
    return claimed''',
    explanation=r'''The claim has three rules, each a lesson from the page. **Sorted order** makes two requests for `[A1, A2]` and `[A2, A1]` fight over the lowest seat first, so one wins instead of each taking a seat and both failing. **Compare-and-set** makes "is it free?" and "take it" one atomic step on the version, so a seat taken by someone else between your `read` and your write is noticed by the version moving.

A failed CAS has two causes. If a re-read still says `free`, only the version moved (a price edit, a sweeper), so a bounded retry is correct; if it says `held`, someone really took it and that is a final answer. The bound of three keeps a hot seat from turning into a retry storm. When any seat is lost the call **compensates**: it releases exactly the seats it claimed, checking the holder, and never touches anyone else's. That gives the all-or-nothing behaviour that in SQL is one `UPDATE ... WHERE ... IN (...)` plus `rowcount == n`.''',
    hints=[
        r'''Validate the whole request first, including that every seat exists, before the first `cas` call.''',
        r'''For one seat: loop at most 3 times: read; if not free, give up; try the CAS; if it worked you own it.''',
        r'''When a seat cannot be taken, release only the seats already in your `claimed` list, then raise.''',
    ],
),
P(
    slug='confirm-with-grace-and-refund', title='Confirm a Hold: Grace, Charge Once, Refund if Lost', topic='python-fundamentals', difficulty='advanced', module=L,
    description='Extend the hold, charge with the hold id as the idempotency key, commit the seats, and refund if a seat was lost during a slow payment; a replay returns the same booking.',
    related=[
        {'slug': 'all-or-nothing-seat-claim', 'why': 'How the seats were held in the first place.'},
        {'slug': 'seat-expiry-sweeper', 'why': 'Lazy expiry decides who still owns a held seat.'},
    ],
    statement=r'''A customer pays for held seats. Payment is slow, so the hold must outlive the charge, and the customer must never be charged for seats they do not own. Write a class `Checkout`:

`Checkout(gateway, grace=60)`

`confirm(rows, hold_id, seats, now)`

- `rows` maps a seat to a dict `{"status": "AVAILABLE" | "HELD" | "BOOKED", "hold_id": ..., "expires": ..., "price": cents}`. `seats` is a non-empty list of distinct seat names that all exist in `rows`; `hold_id` is a non-empty string; `now` is a number (not a `bool`). `ValueError` for bad input, before anything changes.
- **Replay:** if `hold_id` was confirmed before, return the **same booking** and do nothing else (no second charge).
- A seat is **owned** when it is `HELD` by `hold_id` and `expires > now` (a hold with `expires <= now` has expired). If any seat is not owned, raise `RuntimeError("hold expired")` with **no charge and no change**.
- **Extend:** set `expires = now + grace` on every seat, so the payment can finish.
- **Charge once:** `gateway.charge(hold_id, total)` with the sum of the prices; the hold id is the idempotency key. If `charge` raises, let the exception out and leave the seats held (they keep the extended expiry); no booking is recorded.
- **Commit:** after the charge, check again that every seat is still `HELD` by `hold_id`. If one was lost during the payment, call `gateway.refund(hold_id)`, put the seats you **still** own back to `AVAILABLE` (clear `hold_id` and `expires`), and raise `RuntimeError("hold lost")`.
- Otherwise set every seat to `BOOKED` (`expires` becomes `None`), record and return the booking `{"hold_id": ..., "seats": sorted list, "total": cents}`.

**Example**

```python
Checkout(gateway).confirm(rows, "h1", ["A2", "A1"], now=100)
# {'hold_id': 'h1', 'seats': ['A1', 'A2'], 'total': 2400}
```''',
    starter=r'''class Checkout:
    def __init__(self, gateway, grace=60):
        ...

    def confirm(self, rows, hold_id, seats, now):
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
    def __init__(self, during=None, fail=False):
        self.charges, self.refunds = [], []
        self.during, self.fail = during, fail
    def charge(self, key, cents):
        self.charges.append((key, cents))
        if self.during:
            self.during()
        if self.fail:
            raise ConnectionError("gateway down")
    def refund(self, key):
        self.refunds.append(key)

def make_rows(expires=200):
    return {
        "A1": {"status": "HELD", "hold_id": "h1", "expires": expires, "price": 1000},
        "A2": {"status": "HELD", "hold_id": "h1", "expires": expires, "price": 1400},
        "A3": {"status": "AVAILABLE", "hold_id": None, "expires": None, "price": 1000},
    }

def part1():
    g = Gateway()
    rows = make_rows()
    c = Checkout(g)
    b = c.confirm(rows, "h1", ["A2", "A1"], 100)
    assert b == {"hold_id": "h1", "seats": ["A1", "A2"], "total": 2400}
    assert g.charges == [("h1", 2400)] and g.refunds == []
    assert rows["A1"]["status"] == "BOOKED" and rows["A2"]["status"] == "BOOKED"
    assert rows["A1"]["expires"] is None and rows["A3"]["status"] == "AVAILABLE"
    again = c.confirm(rows, "h1", ["A2", "A1"], 100)
    assert again == b and g.charges == [("h1", 2400)]
    assert c.confirm(rows, "h1", ["A1", "A2"], 5000) == b
    seen = {}
    rows2 = make_rows()
    g2 = Gateway(during=lambda: seen.update(a=rows2["A1"]["expires"], b=rows2["A2"]["expires"]))
    Checkout(g2).confirm(rows2, "h1", ["A1", "A2"], 100)
    assert seen == {"a": 160, "b": 160}
    rows3 = make_rows()
    seen3 = {}
    g3 = Gateway(during=lambda: seen3.update(a=rows3["A1"]["expires"]))
    Checkout(g3, grace=10).confirm(rows3, "h1", ["A1"], 100)
    assert seen3 == {"a": 110} and g3.charges == [("h1", 1000)]
    return True

def part2():
    for expires, now in ((100, 100), (50, 100), (99, 100)):
        g = Gateway()
        rows = make_rows(expires)
        before = {s: dict(r) for s, r in rows.items()}
        assert raises(RuntimeError, Checkout(g).confirm, rows, "h1", ["A1", "A2"], now)
        assert g.charges == [] and rows == before
    g = Gateway()
    rows = make_rows()
    rows["A2"]["hold_id"] = "h9"
    before = {s: dict(r) for s, r in rows.items()}
    assert raises(RuntimeError, Checkout(g).confirm, rows, "h1", ["A1", "A2"], 100)
    assert g.charges == [] and rows == before
    rows["A2"]["hold_id"] = "h1"
    rows["A2"]["status"] = "BOOKED"
    assert raises(RuntimeError, Checkout(g).confirm, rows, "h1", ["A1", "A2"], 100)
    assert raises(RuntimeError, Checkout(g).confirm, rows, "h1", ["A3"], 100)
    assert g.charges == []
    return True

def part3():
    rows = make_rows()
    def lose():
        rows["A2"].update(status="HELD", hold_id="h9", expires=900)
    g = Gateway(during=lose)
    c = Checkout(g)
    assert raises(RuntimeError, c.confirm, rows, "h1", ["A1", "A2"], 100)
    assert g.charges == [("h1", 2400)] and g.refunds == ["h1"]
    assert rows["A1"] == {"status": "AVAILABLE", "hold_id": None, "expires": None, "price": 1000}
    assert rows["A2"]["hold_id"] == "h9" and rows["A2"]["expires"] == 900
    try:
        c.confirm(rows, "h1", ["A1", "A2"], 100)
        assert False
    except RuntimeError as e:
        assert str(e) == "hold expired"
    rows = make_rows()
    def lose2():
        rows["A1"]["status"] = "AVAILABLE"
        rows["A1"]["hold_id"] = None
    g = Gateway(during=lose2)
    try:
        Checkout(g).confirm(rows, "h1", ["A1", "A2"], 100)
        assert False
    except RuntimeError as e:
        assert str(e) == "hold lost"
    assert g.refunds == ["h1"] and rows["A2"]["status"] == "AVAILABLE" and rows["A2"]["hold_id"] is None
    rows = make_rows()
    g = Gateway(fail=True)
    c = Checkout(g)
    assert raises(ConnectionError, c.confirm, rows, "h1", ["A1", "A2"], 100)
    assert rows["A1"]["status"] == "HELD" and rows["A1"]["expires"] == 160 and g.refunds == []
    g.fail = False
    b = c.confirm(rows, "h1", ["A1", "A2"], 110)
    assert b["total"] == 2400 and len(g.charges) == 2
    assert rows["A1"]["status"] == "BOOKED"
    return True

def part4():
    g = Gateway()
    c = Checkout(g)
    rows = make_rows()
    for bad in ([], None, "A1", ["A1", "A1"], ["A1", "Z9"], [1]):
        assert raises(ValueError, c.confirm, rows, "h1", bad, 100)
    for bad in ("", None, 3):
        assert raises(ValueError, c.confirm, rows, bad, ["A1"], 100)
    for bad in ("100", None, True):
        assert raises(ValueError, c.confirm, rows, "h1", ["A1"], bad)
    assert g.charges == [] and rows == make_rows()
    assert c.confirm(rows, "h1", ["A1"], 99.5) == {"hold_id": "h1", "seats": ["A1"], "total": 1000}
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''def _name(x):
    return type(x) is str and x != ""


class Checkout:
    def __init__(self, gateway, grace=60):
        self._gateway = gateway
        self._grace = grace
        self._bookings = {}

    def confirm(self, rows, hold_id, seats, now):
        if not _name(hold_id) or type(seats) is not list or not seats:
            raise ValueError("bad request")
        if any(not _name(s) or s not in rows for s in seats) or len(set(seats)) != len(seats):
            raise ValueError("bad seats")
        if type(now) is bool or not isinstance(now, (int, float)):
            raise ValueError("bad time")
        if hold_id in self._bookings:
            return self._bookings[hold_id]

        def owned(seat):
            row = rows[seat]
            return row["status"] == "HELD" and row["hold_id"] == hold_id and row["expires"] > now

        if not all(owned(s) for s in seats):
            raise RuntimeError("hold expired")
        for s in seats:
            rows[s]["expires"] = now + self._grace
        total = sum(rows[s]["price"] for s in seats)
        self._gateway.charge(hold_id, total)
        still = [s for s in seats if rows[s]["status"] == "HELD" and rows[s]["hold_id"] == hold_id]
        if len(still) != len(seats):
            self._gateway.refund(hold_id)
            for s in still:
                rows[s].update(status="AVAILABLE", hold_id=None, expires=None)
            raise RuntimeError("hold lost")
        for s in seats:
            rows[s]["status"] = "BOOKED"
            rows[s]["expires"] = None
        booking = {"hold_id": hold_id, "seats": sorted(seats), "total": total}
        self._bookings[hold_id] = booking
        return booking''',
    explanation=r'''`confirm` is **extend, charge, commit**, in that order. Extending first means a slow payment cannot lose the hold half-way through; charging with the **hold id as the idempotency key** means a double-click or a retried webhook cannot charge twice; committing last, after re-checking ownership, catches the case where the seat was lost anyway. In that case the money is returned at once with `refund` and the seats the customer still owns are released, so nothing is left half-held.

Ownership uses **lazy expiry**: a hold with `expires <= now` is already gone, no sweeper needed. The replay check comes first and compares only the hold id, so asking again after success returns the same booking and never touches the gateway. If the gateway itself raises, the exception escapes, the seats keep their extended hold, and a retry can charge again: the booking is recorded only after a full success.''',
    hints=[
        r'''Validate first, then check for a replay, then check that every seat is owned using `expires > now`.''',
        r'''Order: extend the expiry, call `charge`, re-check ownership, then either book everything or refund.''',
        r'''Record the booking in a dict by hold id only after the commit succeeds.''',
    ],
),
P(
    slug='seat-expiry-sweeper', title='Lazy Expiry: Correct Without the Sweeper', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='Decide whether a held seat is free by reading its expiry time, list the free seats, and write a sweeper that only tidies rows without changing any answer.',
    related=[
        {'slug': 'confirm-with-grace-and-refund', 'why': 'Uses the same expiry rule to decide who owns a held seat.'},
        {'slug': 'lld-movie-ticket-booking', 'why': 'The full theater with holds that expire.'},
    ],
    statement=r'''A background sweeper may be late, down or crashed, so **correctness must not depend on it**: a held seat whose time has run out is simply *free* when you read it. Write three functions over `rows`, a dict from a seat name to `{"status": "AVAILABLE" | "HELD" | "BOOKED", "version": int, "hold_id": ..., "expires": ...}`:

- `is_free(row, now)`: `True` when the status is `AVAILABLE`, or `HELD` with `expires <= now`; `False` for `BOOKED` and for a `HELD` seat that has not expired yet.
- `available_seats(rows, now)`: the **sorted list** of seats for which `is_free` is true. It never changes `rows`.
- `sweep(rows, now)`: for every `HELD` seat that has expired, set `status` to `AVAILABLE`, `hold_id` and `expires` to `None`, and add `1` to `version`. Return **how many seats it cleaned**. `BOOKED` seats and unexpired holds are never touched, and a second sweep at the same time returns `0`.

`ValueError` for a `now` that is not a number (a `bool` is not), a `rows` that is not a dict, or a row whose status is not one of the three words.

**Example**

```python
rows = {"A1": {"status": "HELD", "version": 3, "hold_id": "h1", "expires": 100},
        "A2": {"status": "BOOKED", "version": 1, "hold_id": "h2", "expires": None}}
available_seats(rows, 100)   # ['A1']     (expires <= now: the hold has run out)
sweep(rows, 100)             # 1
```''',
    starter=r'''def is_free(row, now):
    ...


def available_seats(rows, now):
    ...


def sweep(rows, now):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def row(status, version=1, hold_id=None, expires=None):
    return {"status": status, "version": version, "hold_id": hold_id, "expires": expires}

def fresh():
    return {
        "A1": row("AVAILABLE"),
        "A2": row("HELD", 3, "h1", 100),
        "A3": row("HELD", 4, "h2", 101),
        "A4": row("BOOKED", 7, "h3", None),
        "A5": row("HELD", 2, "h4", 50),
        "B1": row("BOOKED", 1, "h5", 10),
    }

assert is_free(row("AVAILABLE"), 0) is True
assert is_free(row("HELD", 1, "h", 100), 99) is False
assert is_free(row("HELD", 1, "h", 100), 100) is True
assert is_free(row("HELD", 1, "h", 100), 101) is True
assert is_free(row("BOOKED", 1, "h", 10), 999) is False
assert is_free(row("BOOKED", 1, "h", None), 0) is False
assert is_free(row("HELD", 1, "h", 100.5), 100.25) is False
rows = fresh()
snap = {k: dict(v) for k, v in rows.items()}
assert available_seats(rows, 100) == ["A1", "A2", "A5"]
assert rows == snap
assert available_seats(rows, 101) == ["A1", "A2", "A3", "A5"]
assert available_seats(rows, 49) == ["A1"]
assert available_seats({}, 0) == []
assert available_seats({"B2": row("AVAILABLE"), "A1": row("AVAILABLE"), "A10": row("AVAILABLE")}, 0) == ["A1", "A10", "B2"]
before = available_seats(rows, 100)
assert sweep(rows, 100) == 2
assert available_seats(rows, 100) == before
assert rows["A2"] == {"status": "AVAILABLE", "version": 4, "hold_id": None, "expires": None}
assert rows["A5"] == {"status": "AVAILABLE", "version": 3, "hold_id": None, "expires": None}
assert rows["A3"] == {"status": "HELD", "version": 4, "hold_id": "h2", "expires": 101}
assert rows["A4"] == {"status": "BOOKED", "version": 7, "hold_id": "h3", "expires": None}
assert rows["B1"] == {"status": "BOOKED", "version": 1, "hold_id": "h5", "expires": 10}
assert rows["A1"] == {"status": "AVAILABLE", "version": 1, "hold_id": None, "expires": None}
assert sweep(rows, 100) == 0
assert sweep(rows, 200) == 1 and rows["A3"]["version"] == 5
assert available_seats(rows, 200) == ["A1", "A2", "A3", "A5"]
assert sweep({}, 5) == 0
late = fresh()
late["A3"]["expires"] = 100
assert sweep(late, 100) == 3
for bad in ("100", None, True, [1]):
    assert raises(ValueError, available_seats, fresh(), bad)
    assert raises(ValueError, sweep, fresh(), bad)
for bad in (None, [], "rows", [("A1", row("AVAILABLE"))]):
    assert raises(ValueError, available_seats, bad, 0)
    assert raises(ValueError, sweep, bad, 0)
weird = {"A1": row("FREE")}
assert raises(ValueError, available_seats, weird, 0) and raises(ValueError, sweep, weird, 0)
assert raises(ValueError, is_free, row("held"), 0)
assert raises(ValueError, is_free, row("HELD", 1, "h", 5), "5")''',
    solution=r'''_STATUSES = ("AVAILABLE", "HELD", "BOOKED")


def _check_now(now):
    if type(now) is bool or not isinstance(now, (int, float)):
        raise ValueError("now must be a number")


def _check_rows(rows):
    if type(rows) is not dict:
        raise ValueError("rows must be a dict")
    for r in rows.values():
        if r["status"] not in _STATUSES:
            raise ValueError("bad status")


def is_free(row, now):
    _check_now(now)
    if row["status"] not in _STATUSES:
        raise ValueError("bad status")
    if row["status"] == "AVAILABLE":
        return True
    return row["status"] == "HELD" and row["expires"] <= now


def available_seats(rows, now):
    _check_now(now)
    _check_rows(rows)
    return sorted(seat for seat, r in rows.items() if is_free(r, now))


def sweep(rows, now):
    _check_now(now)
    _check_rows(rows)
    cleaned = 0
    for r in rows.values():
        if r["status"] == "HELD" and r["expires"] <= now:
            r["status"] = "AVAILABLE"
            r["hold_id"] = None
            r["expires"] = None
            r["version"] += 1
            cleaned += 1
    return cleaned''',
    explanation=r'''The rule `HELD and expires <= now` is evaluated **at read time**, so `is_free` and `available_seats` give the right answer even if no sweeper has ever run. That is the whole point: a sweeper is an optimisation for tidy data and metrics, not a correctness mechanism. A crashed, lagging or clock-skewed sweeper then costs nothing but a few stale rows.

The tests pin the two things that make the sweeper safe to run any time: it **never changes an answer** (the list of free seats is the same before and after a sweep), and it is **idempotent** (a second sweep at the same time cleans nothing). It bumps the version of the rows it frees so an optimistic writer who read the old row loses its compare-and-set instead of overwriting the cleanup. The boundary `expires == now` counts as expired, the same rule `confirm` uses to decide a hold is gone.''',
    hints=[
        r'''A seat is free when it is `AVAILABLE`, or `HELD` and `expires <= now`. Write that once in `is_free` and reuse it.''',
        r'''`sweep` only touches `HELD` rows that have expired; remember the version bump and clearing `hold_id` and `expires`.''',
    ],
),
]
