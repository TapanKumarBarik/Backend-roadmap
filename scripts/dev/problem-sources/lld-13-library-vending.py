# LLD 13 (Library and vending machine): four problems. Library: the per-copy hold lifecycle with a reservation queue (invariant: available means nobody waits) and a late-fee strategy with grace, cap and closed days. Vending: the state flips before the hardware is touched, and power-loss recovery from an intent record.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-13-library-vending.py
L1 = 'lld/13-library-and-vending-machine/01-library-management-system/README.md'
L2 = 'lld/13-library-and-vending-machine/02-vending-machine-state-pattern/README.md'

PROBLEMS = [
P(
    slug='copy-hold-lifecycle', title='Library Copies: Holds and the Reservation Queue', topic='python-fundamentals', difficulty='advanced', module=L1,
    description='Track each physical copy as AVAILABLE, LOANED or ON_HOLD, queue members per title, and keep one invariant: an available copy means nobody is waiting.',
    related=[
        {'slug': 'late-fee-calendar', 'why': 'The fine policy that runs when a copy comes back.'},
        {'slug': 'lld-library-3', 'why': 'The same idea with counts instead of individual copies.'},
    ],
    statement=r'''Write a class `Library` that tracks **physical copies** and a **FIFO reservation queue per title**. Times are whole numbers of hours.

**Creating one:** `Library(hold_hours=72)` (`hold_hours` a whole number `>= 1`, otherwise `ValueError`).

**Copy status** is one of `"AVAILABLE"`, `"LOANED"`, `"ON_HOLD"`. The invariant: **an `AVAILABLE` copy means the title's queue is empty.** Every way a copy becomes free (a return, a lapsed hold, a new copy) goes through one rule, *promote*: if the queue is not empty, pop its first member and put the copy `ON_HOLD` for that member, expiring at `now + hold_hours`, and report an **event** `(member, isbn, expires)`; otherwise the copy is `AVAILABLE`.

**Methods** (`now` is the current time in hours, `>= 0`)

- `add_copy(copy_id, isbn, now)` registers a new copy and promotes it. Returns the list of events (empty or one event). A copy id used twice raises `ValueError("duplicate copy")`.
- `reserve(member, isbn, now)` adds the member to the title's queue and returns their **position** (1 = next). `ValueError("unknown title")` if no copy of that title exists; `ValueError("copy available")` if some copy of it is `AVAILABLE` (just borrow); `ValueError("already waiting")` if the member is already in the queue or holds an `ON_HOLD` copy of that title.
- `checkout(member, copy_id, now)` returns `True` and makes the copy `LOANED` to the member when the copy is `AVAILABLE`, or `ON_HOLD` for **this** member and **not expired** (`now < expires`). Otherwise `False`. A member may have at most **3** loans at once (`False` beyond that); a failed checkout changes nothing. Unknown copy: `ValueError("unknown copy")`.
- `return_copy(copy_id, now)` takes a `LOANED` copy back and promotes it; returns the events. A copy that is not `LOANED`: `ValueError("not loaned")`.
- `expire_holds(now)` lapses every `ON_HOLD` copy with `expires <= now` and promotes it (to the next in the queue or `AVAILABLE`). Process copies in the order they were added. Returns all events, in order.
- `status(copy_id)` returns `(status, member)`; `member` is the borrower or the member the copy is held for, else `None`. An unknown copy raises `ValueError("unknown copy")`.
- `queue(isbn)` returns the list of waiting members, front first.

All inputs are validated before any change: `member`, `copy_id`, `isbn` must be non-empty strings and `now` a whole number `>= 0` (a `bool` is not a number), otherwise `ValueError("bad input")`.

**Example**

```python
lib = Library()
lib.add_copy("c1", "isbn-1", 0)            # []
lib.checkout("ann", "c1", 1)               # True
lib.reserve("bob", "isbn-1", 2)            # 1
lib.return_copy("c1", 10)                  # [('bob', 'isbn-1', 82)]
lib.status("c1")                           # ('ON_HOLD', 'bob')
```''',
    starter=r'''class Library:
    def __init__(self, hold_hours=72):
        ...

    def add_copy(self, copy_id, isbn, now):
        ...

    def reserve(self, member, isbn, now):
        ...

    def checkout(self, member, copy_id, now):
        ...

    def return_copy(self, copy_id, now):
        ...

    def expire_holds(self, now):
        ...

    def status(self, copy_id):
        ...

    def queue(self, isbn):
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

def part1():
    lib = Library()
    assert lib.add_copy("c1", "i1", 0) == []
    assert lib.status("c1") == ("AVAILABLE", None)
    assert lib.checkout("ann", "c1", 1) is True and lib.status("c1") == ("LOANED", "ann")
    assert lib.checkout("bob", "c1", 1) is False
    assert lib.reserve("bob", "i1", 2) == 1 and lib.reserve("cy", "i1", 3) == 2
    assert lib.queue("i1") == ["bob", "cy"]
    assert msg(lib.reserve, "bob", "i1", 4) == "already waiting"
    assert lib.return_copy("c1", 10) == [("bob", "i1", 82)]
    assert lib.status("c1") == ("ON_HOLD", "bob") and lib.queue("i1") == ["cy"]
    assert lib.checkout("cy", "c1", 11) is False and lib.checkout("ann", "c1", 11) is False
    assert lib.checkout("bob", "c1", 82) is False
    assert lib.checkout("bob", "c1", 81) is True and lib.status("c1") == ("LOANED", "bob")
    assert lib.return_copy("c1", 90) == [("cy", "i1", 162)]
    assert lib.queue("i1") == [] and lib.status("c1") == ("ON_HOLD", "cy")
    assert lib.expire_holds(161) == [] and lib.status("c1") == ("ON_HOLD", "cy")
    assert lib.expire_holds(162) == [] and lib.status("c1") == ("AVAILABLE", None)
    assert msg(lib.return_copy, "c1", 163) == "not loaned"
    q = Library(hold_hours=10)
    q.add_copy("a", "t", 0)
    q.checkout("m0", "a", 0)
    for who in ("m1", "m2", "m3"):
        q.reserve(who, "t", 1)
    assert q.return_copy("a", 5) == [("m1", "t", 15)]
    assert q.expire_holds(14) == [] and q.expire_holds(15) == [("m2", "t", 25)]
    assert q.status("a") == ("ON_HOLD", "m2") and q.queue("t") == ["m3"]
    assert q.expire_holds(25) == [("m3", "t", 35)] and q.queue("t") == []
    assert q.expire_holds(35) == [] and q.status("a") == ("AVAILABLE", None)
    return True


def part2():
    a = Library()
    a.add_copy("x1", "t", 0)
    a.add_copy("x2", "t", 0)
    assert msg(a.reserve, "p", "t", 1) == "copy available"
    a.checkout("p", "x1", 1)
    assert msg(a.reserve, "q", "t", 1) == "copy available"
    a.checkout("q", "x2", 1)
    assert a.reserve("r", "t", 2) == 1 and a.reserve("s", "t", 2) == 2
    assert a.return_copy("x2", 3) == [("r", "t", 75)] and a.return_copy("x1", 3) == [("s", "t", 75)]
    assert msg(a.reserve, "r", "t", 4) == "already waiting"
    assert msg(a.reserve, "z", "nope", 4) == "unknown title"
    b = Library()
    b.add_copy("y1", "t", 0)
    b.checkout("m", "y1", 0)
    b.reserve("w", "t", 1)
    ev = b.add_copy("y2", "t", 2)
    assert ev == [("w", "t", 74)] and b.status("y2") == ("ON_HOLD", "w") and b.queue("t") == []
    assert msg(b.reserve, "w", "t", 3) == "already waiting"
    assert b.reserve("v", "t", 3) == 1
    assert msg(b.add_copy, "y2", "t", 5) == "duplicate copy"
    c = Library()
    for i in range(4):
        c.add_copy("k%d" % i, "u", 0)
    assert [c.checkout("lee", "k%d" % i, 1) for i in range(4)] == [True, True, True, False]
    assert c.status("k3") == ("AVAILABLE", None)
    assert c.return_copy("k0", 2) == [] and c.checkout("lee", "k3", 3) is True
    assert msg(c.checkout, "lee", "zz", 3) == "unknown copy"
    d = Library()
    d.add_copy("d1", "t1", 0)
    d.add_copy("d2", "t2", 0)
    d.checkout("a", "d1", 0)
    d.checkout("b", "d2", 0)
    d.reserve("c", "t1", 1)
    d.reserve("c", "t2", 1)
    assert d.return_copy("d1", 2) == [("c", "t1", 74)]
    assert msg(d.reserve, "c", "t1", 3) == "already waiting"
    assert d.return_copy("d2", 5) == [("c", "t2", 77)]
    e = Library()
    e.add_copy("e1", "t", 0)
    e.checkout("a", "e1", 0)
    e.reserve("b", "t", 1)
    e.return_copy("e1", 2)
    assert msg(e.reserve, "b", "t", 3) == "already waiting"
    e2 = Library()
    e2.add_copy("f1", "t", 0)
    e2.add_copy("f2", "t", 0)
    e2.checkout("a", "f1", 0)
    e2.checkout("b", "f2", 0)
    e2.reserve("c", "t", 1)
    e2.return_copy("f1", 2)
    assert msg(e2.reserve, "c", "t", 3) == "already waiting"
    assert msg(e2.reserve, "d", "t", 3) is None and e2.queue("t") == ["d"]
    return True


def part3():
    h = Library()
    for i in (1, 2, 3):
        h.add_copy("u%d" % i, "t", 0)
    h.checkout("p", "u1", 0)
    h.checkout("p", "u2", 0)
    h.checkout("q", "u3", 0)
    h.reserve("p", "t", 1)
    h.return_copy("u3", 2)
    assert h.status("u3") == ("ON_HOLD", "p") and h.checkout("p", "u3", 3) is True
    snapshot = h.queue("t")
    snapshot.append("intruder")
    assert h.queue("t") == [] and h.queue("none") == []
    f = Library()
    f.add_copy("g1", "t", 0)
    f.add_copy("g2", "t", 0)
    f.checkout("a", "g1", 0)
    f.checkout("a", "g2", 0)
    f.reserve("b", "t", 1)
    f.return_copy("g1", 5)
    f.return_copy("g2", 6)
    assert f.status("g1") == ("ON_HOLD", "b") and f.status("g2") == ("AVAILABLE", None)
    f2 = Library(hold_hours=5)
    f2.add_copy("h1", "t", 0)
    f2.add_copy("h2", "t", 0)
    f2.checkout("a", "h1", 0)
    f2.checkout("a", "h2", 0)
    f2.reserve("b", "t", 1)
    f2.reserve("c", "t", 1)
    assert f2.return_copy("h2", 2) == [("b", "t", 7)] and f2.return_copy("h1", 3) == [("c", "t", 8)]
    assert f2.expire_holds(100) == [] and f2.status("h2") == ("AVAILABLE", None) and f2.status("h1") == ("AVAILABLE", None)
    g = Library(hold_hours=5)
    g.add_copy("m1", "t", 0)
    g.add_copy("m2", "t", 0)
    g.checkout("a", "m1", 0)
    g.checkout("a", "m2", 0)
    g.reserve("b", "t", 1)
    g.reserve("c", "t", 1)
    g.reserve("d", "t", 1)
    g.return_copy("m1", 2)
    g.return_copy("m2", 3)
    assert g.expire_holds(7) == [("d", "t", 12)] and g.status("m1") == ("ON_HOLD", "d") and g.status("m2") == ("ON_HOLD", "c")
    assert g.expire_holds(8) == []
    for bad in (0, -1, 1.5, True, "72", None):
        assert raises(ValueError, Library, bad)
    t = Library()
    for call in (lambda: t.add_copy("", "i", 0), lambda: t.add_copy("c", "", 0), lambda: t.add_copy(None, "i", 0),
                 lambda: t.add_copy("c", "i", -1), lambda: t.add_copy("c", "i", 1.5), lambda: t.add_copy("c", "i", True)):
        try:
            call()
            assert False
        except ValueError as e:
            assert str(e) == "bad input"
    t.add_copy("c", "i", 0)
    for call in (lambda: t.checkout("", "c", 0), lambda: t.checkout("m", "", 0), lambda: t.checkout("m", "c", -1),
                 lambda: t.reserve("", "i", 0), lambda: t.reserve("m", "", 0), lambda: t.return_copy("", 0), lambda: t.expire_holds(-1)):
        assert raises(ValueError, call)
    assert t.status("c") == ("AVAILABLE", None) and t.queue("i") == [] and t.queue("other") == []
    assert msg(t.status, "nope") == "unknown copy"
    return True


assert part1()
assert part2()
assert part3()''',
    solution=r'''def _whole(x):
    return type(x) is int


def _text(x):
    return type(x) is str and x != ""


class Library:
    def __init__(self, hold_hours=72):
        if not _whole(hold_hours) or hold_hours < 1:
            raise ValueError("hold_hours must be a whole number >= 1")
        self._hold = hold_hours
        self._order = []
        self._copy = {}
        self._queues = {}

    @staticmethod
    def _now(now):
        if not _whole(now) or now < 0:
            raise ValueError("bad input")

    def _promote(self, copy_id, now, events):
        copy = self._copy[copy_id]
        queue = self._queues[copy["isbn"]]
        if queue:
            member = queue.pop(0)
            copy.update(status="ON_HOLD", member=member, expires=now + self._hold)
            events.append((member, copy["isbn"], copy["expires"]))
        else:
            copy.update(status="AVAILABLE", member=None, expires=None)

    def add_copy(self, copy_id, isbn, now):
        if not _text(copy_id) or not _text(isbn):
            raise ValueError("bad input")
        self._now(now)
        if copy_id in self._copy:
            raise ValueError("duplicate copy")
        self._copy[copy_id] = {"isbn": isbn, "status": "AVAILABLE", "member": None, "expires": None}
        self._order.append(copy_id)
        self._queues.setdefault(isbn, [])
        events = []
        self._promote(copy_id, now, events)
        return events

    def reserve(self, member, isbn, now):
        if not _text(member) or not _text(isbn):
            raise ValueError("bad input")
        self._now(now)
        copies = [c for c in self._copy.values() if c["isbn"] == isbn]
        if not copies:
            raise ValueError("unknown title")
        if any(c["status"] == "AVAILABLE" for c in copies):
            raise ValueError("copy available")
        if member in self._queues[isbn] or any(c["status"] == "ON_HOLD" and c["member"] == member for c in copies):
            raise ValueError("already waiting")
        self._queues[isbn].append(member)
        return len(self._queues[isbn])

    def checkout(self, member, copy_id, now):
        if not _text(member) or not _text(copy_id):
            raise ValueError("bad input")
        self._now(now)
        if copy_id not in self._copy:
            raise ValueError("unknown copy")
        copy = self._copy[copy_id]
        loans = sum(1 for c in self._copy.values() if c["status"] == "LOANED" and c["member"] == member)
        if loans >= 3:
            return False
        ok = copy["status"] == "AVAILABLE" or (copy["status"] == "ON_HOLD" and copy["member"] == member and now < copy["expires"])
        if not ok:
            return False
        copy.update(status="LOANED", member=member, expires=None)
        return True

    def return_copy(self, copy_id, now):
        if not _text(copy_id):
            raise ValueError("bad input")
        self._now(now)
        if copy_id not in self._copy or self._copy[copy_id]["status"] != "LOANED":
            raise ValueError("not loaned")
        events = []
        self._promote(copy_id, now, events)
        return events

    def expire_holds(self, now):
        self._now(now)
        events = []
        for copy_id in self._order:
            copy = self._copy[copy_id]
            if copy["status"] == "ON_HOLD" and copy["expires"] <= now:
                self._promote(copy_id, now, events)
        return events

    def status(self, copy_id):
        if copy_id not in self._copy:
            raise ValueError("unknown copy")
        copy = self._copy[copy_id]
        return (copy["status"], copy["member"])

    def queue(self, isbn):
        return list(self._queues.get(isbn, []))''',
    explanation=r'''The design rests on **one invariant**: an `AVAILABLE` copy means the queue for that title is empty. To keep it true there is exactly one place that frees a copy, `_promote`: if somebody is waiting, the copy goes `ON_HOLD` for the first member, otherwise it becomes `AVAILABLE`. A return, a lapsed hold and a brand-new copy all call it, so they cannot disagree. `reserve` refuses when a copy is `AVAILABLE` for the same reason: a queue behind a free copy would break the invariant.

Notifications are modelled as **events returned** by each command: the library collects `(member, isbn, expires)` while it is changing state and hands them back, so the caller notifies *after* the work is done. That is the "never notify inside the lock" rule of the lecture, in a form you can test. Holds carry an expiry; `checkout` refuses a lapsed one (`now < expires`) and `expire_holds` passes the copy on, processing copies in insertion order so the result is deterministic.''',
    hints=[
        r'''Write one private `_promote(copy_id, now, events)` and call it from `add_copy`, `return_copy` and `expire_holds`.''',
        r'''`reserve` must refuse when any copy of the title is `AVAILABLE`, and when the member already waits or holds a copy of that title.''',
        r'''A hold is valid while `now < expires`; it lapses at `now >= expires`.''',
    ],
),
P(
    slug='late-fee-calendar', title='Late Fee: Grace, Cap and Closed Days', topic='python-fundamentals', difficulty='intermediate', module=L1,
    description='A fine policy as a pure function: count only the days the library is open, forgive a grace period, then cap the total, all in integer cents.',
    related=[
        {'slug': 'copy-hold-lifecycle', 'why': 'The return that triggers the fine.'},
        {'slug': 'lld-library-2', 'why': 'Fines inside a lending system.'},
    ],
    statement=r'''Fines are a **strategy**: the library asks a policy "what do I charge?" and does not hard-code the rule. Write the policy as a pure function:

`late_fee(due_day, return_day, per_day_cents, grace_days=0, cap_cents=None, closed_days=())`

- Days are whole numbers (day 0, 1, 2, ...). A book is **late** on every day `d` with `due_day < d <= return_day`, **except** days listed in `closed_days` (holidays when the library is shut: they never count).
- The first `grace_days` late days are free: the number of **chargeable** days is `max(0, late_days - grace_days)`.
- The fee is `chargeable * per_day_cents`, but never more than `cap_cents` when a cap is given.
- Returned on or before the due day: fee `0`.

Money is **integer cents**. Raise `ValueError` when `due_day`, `return_day`, `per_day_cents` or `grace_days` is not a whole number `>= 0` (a `bool` is not a number), when `cap_cents` is given but is not a whole number `>= 0`, or when `closed_days` is not a tuple, list or set of whole numbers `>= 0`. Returning before the due day is allowed and costs `0`.

**Examples**

```python
late_fee(10, 14, 25)                          # 100   four late days at 25
late_fee(10, 14, 25, grace_days=2)            # 50
late_fee(10, 14, 25, cap_cents=60)            # 60
late_fee(10, 14, 25, closed_days={12, 13})    # 50    two of the four days were holidays
late_fee(10, 8, 25)                           # 0     returned early
```''',
    starter=r'''def late_fee(due_day, return_day, per_day_cents, grace_days=0, cap_cents=None, closed_days=()):
    ...''',
    tests=r'''def raises(error, call, *args, **kw):
    try:
        call(*args, **kw)
    except error:
        return True
    except Exception:
        return False
    return False

assert late_fee(10, 14, 25) == 100
assert late_fee(10, 14, 25, grace_days=2) == 50
assert late_fee(10, 14, 25, cap_cents=60) == 60
assert late_fee(10, 14, 25, closed_days={12, 13}) == 50
assert late_fee(10, 8, 25) == 0
assert late_fee(10, 10, 25) == 0
assert late_fee(10, 11, 25) == 25
assert late_fee(10, 11, 25, grace_days=1) == 0
assert late_fee(10, 11, 25, grace_days=5) == 0
assert late_fee(10, 14, 25, grace_days=4) == 0
assert late_fee(10, 14, 25, grace_days=3) == 25
assert late_fee(10, 14, 25, cap_cents=100) == 100
assert late_fee(10, 14, 25, cap_cents=101) == 100
assert late_fee(10, 14, 25, cap_cents=0) == 0
assert late_fee(10, 14, 25, cap_cents=None) == 100
assert late_fee(10, 14, 0) == 0
assert late_fee(0, 3, 10) == 30
assert late_fee(10, 14, 25, closed_days=[11, 12, 13, 14]) == 0
assert late_fee(10, 14, 25, closed_days=(10,)) == 100
assert late_fee(10, 14, 25, closed_days={10, 15, 99}) == 100
assert late_fee(10, 14, 25, closed_days={14}) == 75
assert late_fee(10, 14, 25, closed_days={11}) == 75
assert late_fee(10, 14, 25, closed_days={11, 12}, grace_days=1) == 25
assert late_fee(10, 14, 25, closed_days={11, 12}, grace_days=1, cap_cents=20) == 20
assert late_fee(10, 20, 10, grace_days=3, cap_cents=50, closed_days={12, 13}) == 50
assert late_fee(10, 20, 10, grace_days=3, closed_days={12, 13}) == 50
assert late_fee(10, 20, 10, grace_days=3, closed_days={12, 13}, cap_cents=40) == 40
assert late_fee(10, 20, 10) == 100
assert late_fee(10, 12, 7, 0, None, ()) == 14
assert late_fee(5, 365, 1) == 360
for bad in (1.5, True, None, "10", -1):
    assert raises(ValueError, late_fee, bad, 14, 25) and raises(ValueError, late_fee, 10, bad, 25)
for bad in (1.5, True, None, "25", -1):
    assert raises(ValueError, late_fee, 10, 14, bad)
for bad in (1.5, True, None, "1", -1):
    assert raises(ValueError, late_fee, 10, 14, 25, bad)
for bad in (1.5, True, "5", -1):
    assert raises(ValueError, late_fee, 10, 14, 25, 0, bad)
for bad in ("12", 12, None, {1.5}, [True], ["x"], {-1}):
    assert raises(ValueError, late_fee, 10, 14, 25, 0, None, bad)
assert late_fee(10, 14, 25, 0, None, set()) == 100 and late_fee(10, 14, 25, 0, None, []) == 100''',
    solution=r'''def _whole(x):
    return type(x) is int


def late_fee(due_day, return_day, per_day_cents, grace_days=0, cap_cents=None, closed_days=()):
    for value in (due_day, return_day, per_day_cents, grace_days):
        if not _whole(value) or value < 0:
            raise ValueError("days and cents must be whole numbers >= 0")
    if cap_cents is not None and (not _whole(cap_cents) or cap_cents < 0):
        raise ValueError("cap must be a whole number >= 0")
    if type(closed_days) not in (tuple, list, set, frozenset) or any(not _whole(d) or d < 0 for d in closed_days):
        raise ValueError("closed_days must be a collection of days")
    closed = set(closed_days)
    late_days = sum(1 for d in range(due_day + 1, return_day + 1) if d not in closed)
    fee = max(0, late_days - grace_days) * per_day_cents
    if cap_cents is not None:
        fee = min(fee, cap_cents)
    return fee''',
    explanation=r'''The fee is a **pure function** of its inputs, which is what makes it a good Strategy: no clock, no state, trivially testable. Counting runs in three steps. First count the late days, skipping closed days (a holiday is never a late day, whether or not the grace period is used up). Then forgive the grace days: `max(0, late - grace)`. Last, multiply by the daily rate and apply the cap with `min`. The order matters: the cap applies to the money, after grace, never to the day count.

Money stays in **integer cents**, so there are no rounding surprises. Swapping the rule (student versus staff, weekends free) means passing different arguments or writing a different function with the same shape; the `Library` that calls it does not change. That is Open/Closed in one line.''',
    hints=[
        r'''Late days are the days in `range(due_day + 1, return_day + 1)` that are not closed.''',
        r'''Subtract the grace days from the **count** (never below zero), then multiply by the rate.''',
        r'''Apply the cap last, to the money: `min(fee, cap)`.''',
    ],
),
P(
    slug='vending-dispense-flow', title='Vending Machine: Flip the State Before the Hardware', topic='python-fundamentals', difficulty='advanced', module=L2,
    description='A vending machine with Idle, HasMoney and Dispensing states where the state changes before the slow hardware call, so a cancel during the drop is rejected and a jam keeps the balance.',
    related=[
        {'slug': 'vending-power-recovery', 'why': 'What to do on reboot if power failed mid-dispense.'},
        {'slug': 'lld-vending-machine', 'why': 'Coins, change and stock in a simpler machine.'},
    ],
    statement=r'''Write a class `Machine` whose behaviour depends on its **state**: `"Idle"`, `"HasMoney"` or `"Dispensing"`. The slow hardware is a function passed in as a **port**, so tests can fake it.

**Creating one:** `Machine(stock, drop)` where `stock` maps a slot code to `(price, quantity)` (prices and quantities whole numbers, price `>= 1`, quantity `>= 0`) and `drop(slot)` is a function that returns `True` when the item fell and `False` for a jam. The machine keeps its own copy of the stock. Start `Idle` with balance `0`.

**Attributes:** `state` (the string above), `balance` (cents) and `jammed` (a set of slot codes).

**Methods**

- `insert(cents)` adds to the balance; `cents` must be a whole number `>= 1` (`bool` not allowed), otherwise `ValueError("bad coin")`. Allowed in `Idle` (becomes `HasMoney`) and `HasMoney`. In `Dispensing`: `RuntimeError("busy")`.
- `select(slot)` is only allowed in `HasMoney` (otherwise `RuntimeError("insert money first")` in `Idle`, `RuntimeError("busy")` in `Dispensing`). Check, in this order: unknown slot `ValueError("unknown slot")`; slot jammed or quantity `0` `ValueError("sold out")`; balance below the price `ValueError("insufficient")`. None of these changes anything.
  - Otherwise the machine goes to `Dispensing` **before** it calls `drop(slot)`. Then:
  - `drop` returned `True`: quantity decreases, the price is taken from the balance, and the machine becomes `HasMoney` if balance remains or `Idle` if it is `0`. Return `"sold"`.
  - `drop` returned `False` (jam): the slot is added to `jammed`, the balance is **kept**, the machine returns to `HasMoney`. Return `"jam"`.
  - If `drop` **raises**, treat it as a jam (same as `False`) and do not let the exception escape.
- `cancel()` in `Idle` returns `0`. In `HasMoney` it refunds: returns the balance, sets it to `0` and the state to `Idle`. In `Dispensing`: `RuntimeError("busy")`.

**Why the order matters:** `drop` may call `cancel()` or `insert()` on the same machine (a user pressing buttons while the motor runs). Because the state is already `Dispensing`, those calls are rejected.

**Example**

```python
m = Machine({"A1": (65, 2)}, drop=lambda slot: True)
m.insert(100)
m.select("A1")      # 'sold'   balance 35, state HasMoney
m.cancel()          # 35       state Idle
```''',
    starter=r'''class Machine:
    def __init__(self, stock, drop):
        ...

    def insert(self, cents):
        ...

    def select(self, slot):
        ...

    def cancel(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def msg(error, call, *args):
    try:
        call(*args)
    except error as e:
        return str(e)
    return None

m = Machine({"A1": (65, 2), "B2": (100, 1)}, drop=lambda slot: True)
assert m.state == "Idle" and m.balance == 0 and m.jammed == set()
assert m.cancel() == 0 and m.state == "Idle"
assert msg(RuntimeError, m.select, "A1") == "insert money first"
m.insert(100)
assert m.state == "HasMoney" and m.balance == 100
m.insert(50)
assert m.balance == 150 and m.state == "HasMoney"
assert m.select("A1") == "sold" and m.balance == 85 and m.state == "HasMoney"
assert m.select("A1") == "sold" and m.balance == 20 and m.state == "HasMoney"
assert msg(ValueError, m.select, "A1") == "sold out" and m.balance == 20
assert msg(ValueError, m.select, "B2") == "insufficient" and m.balance == 20
assert msg(ValueError, m.select, "ZZ") == "unknown slot"
assert m.cancel() == 20 and m.balance == 0 and m.state == "Idle"
m.insert(100)
assert m.select("B2") == "sold" and m.balance == 0 and m.state == "Idle"
assert msg(ValueError, (lambda: (m.insert(5), m.select("B2"))[1])) == "sold out"
m.cancel()
seen = []
def spy(slot):
    seen.append((m2.state, m2.balance))
    seen.append(msg(RuntimeError, m2.cancel))
    seen.append(msg(RuntimeError, m2.insert, 25))
    seen.append(msg(RuntimeError, m2.select, "A1"))
    return True
m2 = Machine({"A1": (60, 3)}, spy)
m2.insert(100)
assert m2.select("A1") == "sold"
assert seen == [("Dispensing", 100), "busy", "busy", "busy"]
assert m2.balance == 40 and m2.state == "HasMoney"
jam_calls = []
def jam(slot):
    jam_calls.append(slot)
    return False
m3 = Machine({"A1": (60, 3), "A2": (30, 1)}, jam)
m3.insert(60)
assert m3.select("A1") == "jam" and m3.state == "HasMoney" and m3.balance == 60 and m3.jammed == {"A1"}
assert msg(ValueError, m3.select, "A1") == "sold out" and jam_calls == ["A1"]
assert m3.select("A2") == "jam" and m3.jammed == {"A1", "A2"} and m3.balance == 60
assert m3.cancel() == 60 and m3.state == "Idle"
def boom(slot):
    raise RuntimeError("motor fault")
m4 = Machine({"A1": (60, 1)}, boom)
m4.insert(70)
assert m4.select("A1") == "jam" and m4.state == "HasMoney" and m4.balance == 70 and "A1" in m4.jammed
stock = {"A1": (50, 1)}
m5 = Machine(stock, lambda s: True)
m5.insert(50)
m5.select("A1")
assert stock == {"A1": (50, 1)}
m6 = Machine(stock, lambda s: True)
m6.insert(50)
assert m6.select("A1") == "sold"
m7 = Machine({"A1": (50, 0)}, lambda s: True)
m7.insert(100)
assert msg(ValueError, m7.select, "A1") == "sold out"
m8 = Machine({"A1": (50, 1)}, lambda s: True)
m8.insert(50)
assert m8.select("A1") == "sold" and m8.state == "Idle" and m8.balance == 0
for bad in (0, -5, 1.5, True, "5", None):
    assert msg(ValueError, Machine({"A1": (1, 1)}, lambda s: True).insert, bad) == "bad coin"
m9 = Machine({"A1": (50, 1)}, lambda s: True)
assert msg(ValueError, m9.insert, 0) == "bad coin" and m9.state == "Idle"
m9.insert(10)
assert msg(ValueError, m9.select, "A1") == "insufficient" and m9.state == "HasMoney"
m9.insert(39)
assert m9.balance == 49 and msg(ValueError, m9.select, "A1") == "insufficient" and m9.balance == 49
order = []
def probe(slot):
    order.append(m10.state)
    return True
m10 = Machine({"A1": (10, 1)}, probe)
m10.insert(10)
m10.select("A1")
assert order == ["Dispensing"]
for bad_stock in ({"A1": (0, 1)}, {"A1": (5, -1)}, {"A1": (1.5, 1)}, {"A1": (True, 1)}, {"A1": (5,)}, {1: (5, 1)}, [("A1", (5, 1))], None):
    assert raises(ValueError, Machine, bad_stock, lambda s: True)''',
    solution=r'''def _whole(x):
    return type(x) is int


class Machine:
    def __init__(self, stock, drop):
        if type(stock) is not dict:
            raise ValueError("stock must be a dict")
        self._stock = {}
        for slot, item in stock.items():
            if type(slot) is not str or type(item) is not tuple or len(item) != 2:
                raise ValueError("bad stock")
            price, qty = item
            if not _whole(price) or price < 1 or not _whole(qty) or qty < 0:
                raise ValueError("bad stock")
            self._stock[slot] = [price, qty]
        self._drop = drop
        self.state = "Idle"
        self.balance = 0
        self.jammed = set()

    def insert(self, cents):
        if not _whole(cents) or cents < 1:
            raise ValueError("bad coin")
        if self.state == "Dispensing":
            raise RuntimeError("busy")
        self.balance += cents
        self.state = "HasMoney"

    def select(self, slot):
        if self.state == "Idle":
            raise RuntimeError("insert money first")
        if self.state == "Dispensing":
            raise RuntimeError("busy")
        if slot not in self._stock:
            raise ValueError("unknown slot")
        price, qty = self._stock[slot]
        if slot in self.jammed or qty == 0:
            raise ValueError("sold out")
        if self.balance < price:
            raise ValueError("insufficient")
        self.state = "Dispensing"
        try:
            dropped = bool(self._drop(slot))
        except Exception:
            dropped = False
        if dropped:
            self._stock[slot][1] -= 1
            self.balance -= price
            self.state = "HasMoney" if self.balance > 0 else "Idle"
            return "sold"
        self.jammed.add(slot)
        self.state = "HasMoney"
        return "jam"

    def cancel(self):
        if self.state == "Dispensing":
            raise RuntimeError("busy")
        refund = self.balance
        self.balance = 0
        self.state = "Idle"
        return refund''',
    explanation=r'''Everything hangs on one line: `self.state = "Dispensing"` comes **before** `self._drop(slot)`. The hardware call is slow and may re-enter the machine (the user presses Cancel, a coin drops, the sensor fires). With the state already flipped, `cancel`, `insert` and `select` see `Dispensing` and are rejected, so there is no window in which the user can get both the item **and** a refund, which is the war story of the lecture. In a threaded machine the flip happens under the machine's lock and the `drop` call runs outside it, so the machine stays responsive but cannot be re-entered.

The rest is the State pattern's payoff: the same three methods mean different things per state, and the failure paths are explicit. A jam (or an exception from the port) keeps the customer's balance, marks the slot jammed so it is never sold again, and returns to `HasMoney`. The port is a plain function, which is why the tests can fake the motor, spy on the state during the drop, and make it fail on demand.''',
    hints=[
        r'''Set `self.state = "Dispensing"` first, then call `drop(slot)` inside `try/except`.''',
        r'''After the drop, choose the next state from the outcome: sold with balance left is `HasMoney`, sold with zero balance is `Idle`, a jam is `HasMoney`.''',
        r'''Check slot, sold out and balance in that order, before changing anything.''',
    ],
),
P(
    slug='vending-power-recovery', title='Vending Machine: Recover After a Power Cut', topic='python-fundamentals', difficulty='intermediate', module=L2,
    description='Write the intent record before the motor runs, and on reboot decide what to do from that record and the drop sensor instead of guessing from memory.',
    related=[
        {'slug': 'vending-dispense-flow', 'why': 'The states and the dispense flow that this recovers.'},
        {'slug': 'lld-vending-machine', 'why': 'Change and refunds.'},
    ],
    statement=r'''Before the motor starts, a machine writes an **intent record** to non-volatile storage: `(slot, price, balance)`, all in cents. If power fails mid-dispense, the machine must not guess from RAM. On reboot it reads the record and asks the **drop sensor** what happened. Write:

`recover(intent, sensor)`

- `intent` is `None` (nothing was in progress) or a tuple `(slot, price, balance)`: `slot` a non-empty string, `price` a whole number `>= 1`, `balance` a whole number `>= price`.
- `sensor` is one of `"dropped"`, `"not_dropped"`, `"jam"`.
- Return a tuple `(action, refund_cents, faulty_slot)`:
  - no intent: `("none", 0, None)` whatever the sensor says;
  - `"dropped"`: the item was delivered, so charge the price and give back the rest: `("sold", balance - price, None)`;
  - `"not_dropped"`: the motor never ran: `("retry", 0, None)` (the balance is still held);
  - `"jam"`: the item is stuck: refund everything and mark the slot faulty: `("refund", balance, slot)`.

Raise `ValueError` for an intent that is not `None` or a valid 3-tuple (a `bool` is not a number; a list is not a tuple), or a `sensor` that is not one of the three strings. Validate the sensor even when there is no intent.

**Examples**

```python
recover(("A1", 65, 100), "dropped")       # ('sold', 35, None)
recover(("A1", 65, 100), "not_dropped")   # ('retry', 0, None)
recover(("A1", 65, 100), "jam")           # ('refund', 100, 'A1')
recover(None, "dropped")                  # ('none', 0, None)
```''',
    starter=r'''def recover(intent, sensor):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert recover(("A1", 65, 100), "dropped") == ("sold", 35, None)
assert recover(("A1", 65, 100), "not_dropped") == ("retry", 0, None)
assert recover(("A1", 65, 100), "jam") == ("refund", 100, "A1")
assert recover(None, "dropped") == ("none", 0, None)
assert recover(None, "not_dropped") == ("none", 0, None)
assert recover(None, "jam") == ("none", 0, None)
assert recover(("B7", 100, 100), "dropped") == ("sold", 0, None)
assert recover(("B7", 100, 100), "jam") == ("refund", 100, "B7")
assert recover(("B7", 100, 100), "not_dropped") == ("retry", 0, None)
assert recover(("C3", 1, 250), "dropped") == ("sold", 249, None)
assert recover(("C3", 1, 250), "jam") == ("refund", 250, "C3")
assert recover(("x", 5, 5), "dropped") == ("sold", 0, None)
for bad in ("dropped ", "DROPPED", "", None, 1, True, ["jam"]):
    assert raises(ValueError, recover, ("A1", 65, 100), bad)
    assert raises(ValueError, recover, None, bad)
for bad in (("", 65, 100), (1, 65, 100), ("A1", 0, 100), ("A1", -5, 100), ("A1", 1.5, 100), ("A1", True, 100),
            ("A1", 65, 64), ("A1", 65, 1.5), ("A1", 65, True), ("A1", 1, True), ("A1", 65), ("A1", 65, 100, 1), ["A1", 65, 100], "A1", 5, {}, ()):
    assert raises(ValueError, recover, bad, "dropped")''',
    solution=r'''def _whole(x):
    return type(x) is int


def recover(intent, sensor):
    if type(sensor) is not str or sensor not in ("dropped", "not_dropped", "jam"):
        raise ValueError("unknown sensor reading")
    if intent is None:
        return ("none", 0, None)
    if type(intent) is not tuple or len(intent) != 3:
        raise ValueError("intent must be (slot, price, balance)")
    slot, price, balance = intent
    if type(slot) is not str or not slot or not _whole(price) or price < 1 or not _whole(balance) or balance < price:
        raise ValueError("bad intent")
    if sensor == "dropped":
        return ("sold", balance - price, None)
    if sensor == "jam":
        return ("refund", balance, slot)
    return ("retry", 0, None)''',
    explanation=r'''The rule is **never infer from RAM**: after a power cut the in-memory state is gone, and a guess is either free product or a lost customer. The machine writes the intent (`slot`, `price`, `balance`) *before* touching the motor, and on boot the only inputs are that durable record and the physical drop sensor. The three sensor readings give the three outcomes: the item fell, so complete the sale and return the change; it never moved, so it is safe to retry once; it jammed, so refund in full and mark the slot faulty.

The function is pure on purpose: a reconciliation step on boot is exactly the thing you want to unit-test exhaustively, because it runs rarely and in the worst moment. Validating the sensor reading first (even with no intent) stops a corrupted reading from being silently ignored.''',
    hints=[
        r'''Check the sensor value first, then handle `intent is None`.''',
        r'''For the three readings: dropped sells and gives change, jam refunds everything and flags the slot, not-dropped retries.''',
    ],
),
]
