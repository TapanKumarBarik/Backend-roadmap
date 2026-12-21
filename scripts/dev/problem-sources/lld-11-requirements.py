# LLD 11 (Requirements to class diagrams): three problems on the meeting-room case: earliest free slot, atomic recurring series, audit of existing bookings.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-11-requirements.py
LECTURE = 'lld/11-requirements-to-class-diagrams/README.md'

PROBLEMS = [
P(
    slug='earliest-free-slot', title='Earliest Free Slot Across Rooms', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Find the earliest start time at which any room is free for a given duration, scanning each room once with a cursor.',
    related=[
        {'slug': 'recurring-room-booking', 'why': 'Same room schedule, but booking a whole series atomically.'},
        {'slug': 'booking-audit', 'why': 'The same half-open overlap rule, used to audit existing data.'},
    ],
    statement=r'''Each room has a list of bookings `(start, end)` in whole minutes, **half-open** (a booking ending at `60` does not clash with one starting at `60`). The lists are not sorted. Write:

`earliest_free_slot(schedules, duration, not_before=0, day_end=1440)`

- `schedules` maps a room id (a string) to its list of `(start, end)` pairs.
- Return `(room_id, start)` for the **earliest start** `>= not_before` at which some room is free for `duration` minutes, and the slot must **end by `day_end`** (`start + duration <= day_end`).
- If several rooms offer the same earliest start, return the one whose id sorts first. If nothing fits, return `None`.
- Raise `ValueError` when `duration` is not a positive whole number, `not_before` is not a whole number `>= 0`, `day_end` is not a whole number greater than `not_before`, `schedules` is not a dict, or a booking is not a pair of whole numbers with `start < end`. (`bool` is not a number.)

**Examples**

```python
rooms = {"b": [(0, 60)], "a": [(0, 30), (60, 90)]}
earliest_free_slot(rooms, 30)                  # ('a', 30)   room a is free 30-60
earliest_free_slot(rooms, 31)                  # ('b', 60)   a's gaps are only 30 minutes; b is free from 60
earliest_free_slot(rooms, 30, not_before=100)  # ('a', 100)
```''',
    starter=r'''def earliest_free_slot(schedules, duration, not_before=0, day_end=1440):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

rooms = {"b": [(0, 60)], "a": [(0, 30), (60, 90)]}
assert earliest_free_slot(rooms, 30) == ("a", 30)
assert earliest_free_slot(rooms, 31) == ("b", 60)
assert earliest_free_slot(rooms, 30, not_before=100) == ("a", 100)
assert earliest_free_slot(rooms, 30, not_before=30) == ("a", 30)
assert earliest_free_slot({"a": [(0, 60)], "b": [(0, 60)]}, 10) == ("a", 60)
assert earliest_free_slot({"z": [], "m": []}, 10) == ("m", 0)
assert earliest_free_slot({}, 10) is None
assert earliest_free_slot({"a": []}, 10) == ("a", 0)
assert earliest_free_slot({"a": [(0, 10)]}, 10) == ("a", 10)
assert earliest_free_slot({"a": [(10, 20)]}, 10) == ("a", 0)
assert earliest_free_slot({"a": [(10, 20)]}, 11) == ("a", 20)
assert earliest_free_slot({"a": [(0, 100)]}, 50, 0, 150) == ("a", 100)
assert earliest_free_slot({"a": [(0, 100)]}, 51, 0, 150) is None
assert earliest_free_slot({"a": [(0, 100)]}, 50, 0, 149) is None
assert earliest_free_slot({"a": []}, 100, 0, 100) == ("a", 0)
assert earliest_free_slot({"a": []}, 101, 0, 100) is None
assert earliest_free_slot({"a": [(50, 60), (0, 10), (20, 30)]}, 10) == ("a", 10)
assert earliest_free_slot({"a": [(50, 60), (0, 10), (20, 30)]}, 11) == ("a", 30)
assert earliest_free_slot({"a": [(0, 50), (10, 20)]}, 10) == ("a", 50)
assert earliest_free_slot({"a": [(0, 50), (10, 70)]}, 10) == ("a", 70)
assert earliest_free_slot({"a": [(5, 10)], "b": [(0, 20)]}, 5, 5) == ("a", 10)
assert earliest_free_slot({"a": [(0, 30)], "b": [(0, 20)]}, 5) == ("b", 20)
assert earliest_free_slot({"a": [(0, 30)], "b": [(0, 20)]}, 5, 25) == ("b", 25)
assert earliest_free_slot({"a": [(0, 30)]}, 5, 40) == ("a", 40)
for bad in (0, -5, 1.5, True, "5", None):
    assert raises(ValueError, earliest_free_slot, {"a": []}, bad)
for bad in (-1, 1.5, True, None, "0"):
    assert raises(ValueError, earliest_free_slot, {"a": []}, 5, bad)
for bad in (0, 1.5, True, None, "9"):
    assert raises(ValueError, earliest_free_slot, {"a": []}, 5, 0, bad)
assert raises(ValueError, earliest_free_slot, {"a": []}, 5, 10, 10)
assert raises(ValueError, earliest_free_slot, [("a", [])], 5)
for bad in ([(5, 5)], [(6, 5)], [(1.5, 3)], [(True, 3)], [(1,)], [(1, 2, 3)], ["ab"], [None]):
    assert raises(ValueError, earliest_free_slot, {"a": bad}, 5)
assert rooms == {"b": [(0, 60)], "a": [(0, 30), (60, 90)]}''',
    solution=r'''def _whole(x):
    return type(x) is int


def earliest_free_slot(schedules, duration, not_before=0, day_end=1440):
    if not _whole(duration) or duration <= 0:
        raise ValueError("duration must be a positive whole number")
    if not _whole(not_before) or not_before < 0:
        raise ValueError("not_before must be a whole number >= 0")
    if not _whole(day_end) or day_end <= not_before:
        raise ValueError("day_end must be a whole number after not_before")
    if type(schedules) is not dict:
        raise ValueError("schedules must be a dict")
    for bookings in schedules.values():
        for b in bookings:
            if type(b) is not tuple or len(b) != 2 or not _whole(b[0]) or not _whole(b[1]) or b[0] >= b[1]:
                raise ValueError("a booking must be (start, end) with start < end")
    best = None
    for room in sorted(schedules):
        cursor = not_before
        for start, end in sorted(schedules[room]):
            if start - cursor >= duration:
                break
            cursor = max(cursor, end)
        if cursor + duration <= day_end:
            candidate = (cursor, room)
            if best is None or candidate < best:
                best = candidate
    return None if best is None else (best[1], best[0])''',
    explanation=r'''Per room, sort the bookings by start and keep a **cursor**: the earliest time the room could still be free. For each booking, if the gap `start - cursor` already fits the duration, the answer for this room is the cursor; otherwise move the cursor to `max(cursor, end)`. The `max` matters when bookings are nested (`(0, 50)` then `(10, 20)`): the second one must not pull the cursor back. After the loop the **tail** after the last booking is also a candidate, provided it ends by `day_end`.

Take the smallest `(cursor, room)` over all rooms: a tuple comparison gives "earliest start, then room id" for free. The cost is O(R · b log b) for the sorts. Remember what this answer is: a **hint**. By the time you call `book`, another user may have taken it, and only `book` is authoritative.''',
    hints=[
        r'''Work one room at a time: sort its bookings and walk them with a `cursor` that starts at `not_before`.''',
        r'''A gap fits when `start - cursor >= duration`; otherwise set `cursor = max(cursor, end)`.''',
        r'''Do not forget the free time after the last booking, and the `day_end` limit.''',
    ],
),
P(
    slug='recurring-room-booking', title='Recurring Booking, All or Nothing', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Book a weekly-style series in one room atomically: either every occurrence fits or nothing changes, and cancel one meeting or the whole series.',
    related=[
        {'slug': 'earliest-free-slot', 'why': 'Find where a series could start before you try to book it.'},
        {'slug': 'booking-audit', 'why': 'Audit that the invariant (no overlap) still holds after many series.'},
    ],
    statement=r'''Write a class `Room` that stores bookings as half-open minute ranges `[start, end)` and never lets two overlap.

- `Room()` starts empty. Booking ids are `1, 2, 3, ...` in the order bookings are **created**; a failed call does not use up ids.
- `book(organizer, start, end)` stores one booking and returns its id.
- `book_series(organizer, start, end, every, count)` books `count` occurrences: occurrence `i` is `[start + i*every, end + i*every)`. It returns the list of ids in occurrence order. **All or nothing**: if any occurrence overlaps an existing booking *or another occurrence of the same series*, raise `ValueError("conflict")` and change nothing.
- `cancel(booking_id)` removes that booking; returns `True` if it existed, else `False`.
- `cancel_series(booking_id)` removes every booking created by the same `book_series` call as `booking_id` and returns how many were removed (`0` if the id is unknown). For a single `book`, it removes just that booking.
- `schedule()` returns a list of `(start, end, organizer, booking_id)` sorted by start.

`book` and `book_series` raise `ValueError("conflict")` on an overlap. They raise `ValueError("bad booking")` when `organizer` is empty or whitespace-only (or not a string), `start`/`end`/`every` are not whole numbers (`bool` is not), `start >= end`, `every <= 0`, or `count` is not a whole number `>= 1`. Check these **before** looking for conflicts.

**Example**

```python
r = Room()
r.book_series("ana", 60, 90, 1440, 3)    # [1, 2, 3]  the same slot on three days
r.book("ben", 100, 130)                  # 4
r.book_series("cy", 100, 130, 1440, 2)   # ValueError: conflict (first occurrence clashes with ben)
r.cancel_series(2)                       # 3
```''',
    starter=r'''class Room:
    def __init__(self):
        ...

    def book(self, organizer, start, end):
        ...

    def book_series(self, organizer, start, end, every, count):
        ...

    def cancel(self, booking_id):
        ...

    def cancel_series(self, booking_id):
        ...

    def schedule(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

r = Room()
assert r.schedule() == []
assert r.book("ana", 10, 20) == 1
assert r.book("ben", 20, 30) == 2
assert raises(ValueError, r.book, "cy", 15, 25)
assert r.book("cy", 0, 10) == 3
assert r.book("dee", 30, 31) == 4
assert r.schedule() == [(0, 10, "cy", 3), (10, 20, "ana", 1), (20, 30, "ben", 2), (30, 31, "dee", 4)]
try:
    r.book("x", 5, 12)
except ValueError as e:
    assert str(e) == "conflict"
assert r.cancel(1) is True and r.cancel(1) is False and r.cancel(99) is False
assert r.book("eve", 10, 20) == 5
s = Room()
assert s.book_series("ana", 60, 90, 1440, 3) == [1, 2, 3]
assert s.schedule() == [(60, 90, "ana", 1), (1500, 1530, "ana", 2), (2940, 2970, "ana", 3)]
assert s.book("ben", 100, 130) == 4
before = s.schedule()
try:
    s.book_series("cy", 100, 130, 1440, 2)
    assert False
except ValueError as e:
    assert str(e) == "conflict"
assert s.schedule() == before
assert s.book("zed", 200, 210) == 5
try:
    s.book_series("cy", 0, 30, 1500, 3)
    assert False
except ValueError as e:
    assert str(e) == "conflict"
assert s.schedule() == sorted(before + [(200, 210, "zed", 5)])
assert s.book_series("cy", 0, 30, 1000, 2) == [6, 7]
assert s.cancel_series(2) == 3 and s.cancel_series(1) == 0 and s.cancel_series(7) == 2 and s.cancel_series(4) == 1
t = Room()
ids = t.book_series("ana", 0, 10, 100, 4)
assert ids == [1, 2, 3, 4]
assert t.cancel_series(3) == 4 and t.schedule() == []
assert t.cancel_series(3) == 0
assert t.book("ben", 0, 10) == 5
assert t.cancel_series(5) == 1 and t.schedule() == []
u = Room()
assert u.book_series("a", 0, 10, 10, 3) == [1, 2, 3]
assert u.book("b", 100, 110) == 4
assert u.cancel(2) is True
assert u.cancel_series(1) == 2
assert u.schedule() == [(100, 110, "b", 4)]
w = Room()
assert raises(ValueError, w.book_series, "a", 0, 10, 5, 2)
assert w.schedule() == [] and w.book("a", 0, 1) == 1
assert w.book_series("b", 5, 6, 1, 1) == [2]
assert raises(ValueError, w.book_series, "b", 5, 6, 1, 1)
assert w.book_series("c", 10, 20, 10, 3) == [3, 4, 5]
assert raises(ValueError, w.book_series, "d", 10, 20, 9, 2)
assert raises(ValueError, w.book_series, "d", 100, 110, 5, 2)
assert w.book_series("e", 100, 110, 10, 2) == [6, 7]
assert w.book_series("f", 120, 130, 10, 2) == [8, 9]
q = Room()
for bad in ("", "  ", None, 5):
    assert raises(ValueError, q.book, bad, 0, 10) and raises(ValueError, q.book_series, bad, 0, 10, 5, 2)
for bad in (1.5, True, None, "1"):
    assert raises(ValueError, q.book, "a", bad, 10) and raises(ValueError, q.book, "a", 0, bad)
    assert raises(ValueError, q.book_series, "a", bad, 10, 5, 2) and raises(ValueError, q.book_series, "a", 0, bad, 5, 2)
    assert raises(ValueError, q.book_series, "a", 0, 10, bad, 2) and raises(ValueError, q.book_series, "a", 0, 10, 5, bad)
assert raises(ValueError, q.book, "a", 10, 10) and raises(ValueError, q.book, "a", 10, 5)
assert raises(ValueError, q.book_series, "a", 10, 10, 5, 2)
assert raises(ValueError, q.book_series, "a", 0, 10, 0, 2) and raises(ValueError, q.book_series, "a", 0, 10, -5, 2)
assert raises(ValueError, q.book_series, "a", 0, 10, 5, 0) and raises(ValueError, q.book_series, "a", 0, 10, 5, -1)
try:
    q.book("", 0, 10)
except ValueError as e:
    assert str(e) == "bad booking"
try:
    Room().book_series("a", 0, 10, 0, 2)
except ValueError as e:
    assert str(e) == "bad booking"
assert q.schedule() == [] and q.book("ok", 0, 10) == 1
a = Room()
a.book("x", 50, 60)
try:
    a.book_series("", 50, 60, 5, 2)
except ValueError as e:
    assert str(e) == "bad booking"
a2 = Room()
a2.book_series("a", 0, 10, 1000, 2)
assert a2.book_series("b", 10, 20, 1000, 2) == [3, 4]
assert a2.cancel_series(3) == 2 and a2.cancel_series(1) == 2''',
    solution=r'''def _whole(x):
    return type(x) is int


class Room:
    def __init__(self):
        self._next = 1
        self._bookings = {}

    @staticmethod
    def _check(organizer, start, end, every=1, count=1):
        if type(organizer) is not str or not organizer.strip():
            raise ValueError("bad booking")
        if not (_whole(start) and _whole(end) and _whole(every) and _whole(count)):
            raise ValueError("bad booking")
        if start >= end or every <= 0 or count < 1:
            raise ValueError("bad booking")

    def book(self, organizer, start, end):
        return self.book_series(organizer, start, end, 1, 1)[0]

    def book_series(self, organizer, start, end, every, count):
        self._check(organizer, start, end, every, count)
        planned = []
        for i in range(count):
            s, e = start + i * every, end + i * every
            taken = [(b[0], b[1]) for b in self._bookings.values()] + planned
            if any(s < other_end and other_start < e for other_start, other_end in taken):
                raise ValueError("conflict")
            planned.append((s, e))
        series = self._next
        ids = []
        for s, e in planned:
            self._bookings[self._next] = (s, e, organizer, series)
            ids.append(self._next)
            self._next += 1
        return ids

    def cancel(self, booking_id):
        return self._bookings.pop(booking_id, None) is not None

    def cancel_series(self, booking_id):
        booking = self._bookings.get(booking_id)
        if booking is None:
            return 0
        doomed = [i for i, b in self._bookings.items() if b[3] == booking[3]]
        for i in doomed:
            del self._bookings[i]
        return len(doomed)

    def schedule(self):
        return sorted(((s, e, o, i) for i, (s, e, o, _) in self._bookings.items()), key=lambda x: x[0])''',
    explanation=r'''The trick is **validate everything, then commit**. `book_series` first expands the rule into concrete occurrences, then checks each one against the stored bookings *and the occurrences already planned*, so a series that overlaps itself (`every` shorter than the meeting) is rejected too. Only when every occurrence passes does it assign ids and store them; a conflict raises before any state changes, so the room is untouched and ids are not wasted.

Each stored booking remembers the id of the first booking of its series, which makes `cancel_series` a simple filter: remove everything with the same series id. A single `book` is a series of one. This is the shape the lecture describes: keep `Booking` single-occurrence, and let a *rule* expand into occurrences that are each checked and stored independently, atomically.''',
    hints=[
        r'''Build the list of occurrences first; do not touch `self._bookings` until all of them pass.''',
        r'''Check each occurrence against stored bookings **and** the ones you have already planned.''',
        r'''Store a series id (the first booking's id) on each booking so `cancel_series` can find its siblings.''',
    ],
),
P(
    slug='booking-audit', title='Audit Existing Bookings for Overlaps', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Given bookings from many rooms, report every pair that breaks the no-overlap rule, using sort-and-sweep per room.',
    related=[
        {'slug': 'recurring-room-booking', 'why': 'The class that is supposed to keep this rule true.'},
        {'slug': 'earliest-free-slot', 'why': 'Same sorted-schedule idea, looking for a gap instead of a clash.'},
    ],
    statement=r'''The database says "no two bookings in the same room overlap", but data from an old import may break it. Write `audit(bookings)`.

`bookings` is a list of `(booking_id, room_id, start, end)`: ids are unique strings, room ids are strings, `start` and `end` are whole minutes forming a **half-open** range `[start, end)`.

Return a list of `(id_a, id_b)` pairs, one for every pair of bookings **in the same room** whose ranges overlap. Each pair is ordered so that `id_a < id_b`, and the list is sorted. Bookings in different rooms never clash. Touching ranges (`end == other.start`) do not overlap.

Raise `ValueError` when `bookings` is not a list, an entry is not a 4-tuple of `(str, str, int, int)` with `start < end` (a `bool` is not an int), or an id appears twice.

Aim for **sort and sweep** per room (about O(n log n + k) for k clashes), not a comparison of every pair.

**Example**

```python
audit([("a", "r1", 0, 60), ("b", "r1", 30, 90), ("c", "r1", 90, 100), ("d", "r2", 0, 60)])
# [('a', 'b')]    c touches b at 90; d is in another room
```''',
    starter=r'''def audit(bookings):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert audit([("a", "r1", 0, 60), ("b", "r1", 30, 90), ("c", "r1", 90, 100), ("d", "r2", 0, 60)]) == [("a", "b")]
assert audit([]) == []
assert audit([("a", "r", 0, 10)]) == []
assert audit([("a", "r", 0, 10), ("b", "r", 10, 20)]) == []
assert audit([("a", "r", 0, 10), ("b", "r", 9, 20)]) == [("a", "b")]
assert audit([("b", "r", 0, 10), ("a", "r", 5, 20)]) == [("a", "b")]
assert audit([("a", "r", 0, 10), ("b", "q", 0, 10)]) == []
assert audit([("a", "r", 0, 100), ("b", "r", 10, 20), ("c", "r", 30, 40)]) == [("a", "b"), ("a", "c")]
assert audit([("c", "r", 30, 40), ("b", "r", 10, 20), ("a", "r", 0, 100)]) == [("a", "b"), ("a", "c")]
assert audit([("a", "r", 0, 100), ("b", "r", 10, 50), ("c", "r", 20, 30)]) == [("a", "b"), ("a", "c"), ("b", "c")]
assert audit([("a", "r", 0, 10), ("b", "r", 5, 15), ("c", "r", 10, 20)]) == [("a", "b"), ("b", "c")]
assert audit([("a", "r", 0, 10), ("a2", "r", 0, 10)]) == [("a", "a2")]
assert audit([("a", "r", 5, 10), ("b", "r", 0, 6), ("c", "r", 9, 12)]) == [("a", "b"), ("a", "c")]
assert audit([("a", "r", 0, 10), ("b", "s", 5, 15), ("c", "r", 5, 6), ("d", "s", 14, 20)]) == [("a", "c"), ("b", "d")]
assert audit([("z", "r", 0, 10), ("y", "r", 0, 10), ("x", "r", 0, 10)]) == [("x", "y"), ("x", "z"), ("y", "z")]
assert audit([("c", "s", 0, 10), ("d", "s", 5, 6), ("a", "r", 0, 10), ("b", "r", 5, 6)]) == [("a", "b"), ("c", "d")]
assert audit([("a", "r", 0, 1), ("b", "r", 1, 2), ("c", "r", 2, 3)]) == []
assert audit([("a", "r", 0, 3), ("b", "r", 1, 2)]) == [("a", "b")]
assert audit([("b", "r", 0, 3), ("a", "r", 1, 2)]) == [("a", "b")]
data = [("a", "r", 0, 10), ("b", "r", 5, 15)]
audit(data)
assert data == [("a", "r", 0, 10), ("b", "r", 5, 15)]
assert raises(ValueError, audit, "abc") and raises(ValueError, audit, None) and raises(ValueError, audit, (("a", "r", 0, 1),))
for bad in (("a", "r", 5, 5), ("a", "r", 6, 5), ("a", "r", 1.5, 3), ("a", "r", True, 3), ("a", "r", 0, True), (1, "r", 0, 5), ("a", 1, 0, 5), ("a", "r", 0), ("a", "r", 0, 5, 6), ["a", "r", 0, 5], "abcd", None):
    assert raises(ValueError, audit, [bad])
assert raises(ValueError, audit, [("a", "r", 0, 5), ("a", "s", 10, 15)])
big = [("b%03d" % i, "r", i * 10, i * 10 + 10) for i in range(300)]
assert audit(big) == []
big2 = [("b%03d" % i, "r", i * 10, i * 10 + 11) for i in range(300)]
assert audit(big2) == [("b%03d" % i, "b%03d" % (i + 1)) for i in range(299)]''',
    solution=r'''def audit(bookings):
    if type(bookings) is not list:
        raise ValueError("bookings must be a list")
    seen = set()
    by_room = {}
    for b in bookings:
        if type(b) is not tuple or len(b) != 4:
            raise ValueError("a booking must be (id, room, start, end)")
        booking_id, room, start, end = b
        if type(booking_id) is not str or type(room) is not str:
            raise ValueError("id and room must be strings")
        if type(start) is not int or type(end) is not int or start >= end:
            raise ValueError("start and end must be whole numbers with start < end")
        if booking_id in seen:
            raise ValueError("duplicate booking id")
        seen.add(booking_id)
        by_room.setdefault(room, []).append((start, end, booking_id))
    clashes = []
    for items in by_room.values():
        items.sort()
        for i, (start, end, id_a) in enumerate(items):
            j = i + 1
            while j < len(items) and items[j][0] < end:
                id_b = items[j][2]
                clashes.append((id_a, id_b) if id_a < id_b else (id_b, id_a))
                j += 1
    return sorted(clashes)''',
    explanation=r'''Group by room (rooms never interact), sort each room's bookings by start, and for each booking look only at the following ones that **start before it ends**. Because the list is sorted, the first booking that starts at or after `end` ends the scan: nothing later can overlap either. That is the sweep: O(n log n) for the sort plus O(k) for the k clashes it reports, instead of comparing every pair.

Two details are classic traps. The comparison is `items[j][0] < end` (strict): half-open ranges that only touch are fine. And a booking nested inside a long one (`(1, 2)` inside `(0, 3)`) is found because the scan continues past it for the *long* booking's `end`, not the short one's. Finally order each pair by id and sort the result so the report is deterministic.''',
    hints=[
        r'''Bucket the bookings by room id first.''',
        r'''Sort each bucket by start; for each booking, keep going while the next start is `< end`.''',
        r'''Order each pair by id before adding it, and sort the final list.''',
    ],
),
]
