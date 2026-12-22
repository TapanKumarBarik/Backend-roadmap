# LLD 33.5 (Practice, Mini Library and Interview Q&A): the library from the lecture with a hold queue, a late fee, and a validator for the state of the whole model.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-33-05-mini-library.py
LECTURE = 'lld/33-uml-class-diagram-relationships/05-practice-mini-library-and-interview/README.md'

PROBLEMS = [
P(
    slug='uml-library-hold-queue', title='UML: A Library With a Hold Queue', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a Library class where members borrow copies, wait in a queue when none is free, and the freed copy is kept for the first one waiting.',
    related=[
        {'slug': 'uml-library-capstone', 'why': 'The same library, with the diagram checked.'},
        {'slug': 'library-lending', 'why': 'Lending without a queue.'},
    ],
    statement=r'''Write a class `Library(limit=2)`. `limit` is the most titles one member may have on loan at once (an `int` that is not a `bool`, else `TypeError`; below 1 is a `ValueError`).

- `add_copy(title)` adds one copy of `title` (a `str`, stripped; empty is a `ValueError`, a non-`str` is a `TypeError`) and returns how many copies of it the library now has.
- `borrow(member, title)` (`member` a non-empty `str`, `title` a `str`; wrong types are `TypeError`, an empty member is `ValueError`). Check in this order and raise `ValueError` with the message shown:
  1. the title has no copies: `unknown title`;
  2. this member already has it on loan: `already borrowed`;
  3. this member is at the limit: `limit reached`;
  4. a copy is free **and** someone is waiting for the title **and** that is not this member: `held for <first member>`;
  5. a copy is free (and nobody waits, or this member is first in the queue): the member leaves the queue if they were in it, the loan is recorded and the result is `"borrowed"`;
  6. no copy is free and this member is already waiting: `already waiting`;
  7. no copy is free: the member joins the **end** of the queue and the result is `"queued <position>"`, positions counted from 1.
- `give_back(member, title)`: the member must have it on loan (`ValueError("not borrowed")`). The copy becomes free. Returns the name of the member first in the queue for that title (the copy is kept for them), or `None` when nobody waits.
- `leave_queue(member, title)` removes a waiting member (`ValueError("not waiting")` when they are not in the queue, `ValueError("unknown title")` for a title with no copies).
- `loans(member)` is the sorted list of the titles on loan to the member; `waiting(title)` is a **new list** of the members waiting, in order (empty for an unknown title).

A failed call changes nothing.

**Example**

```python
lib = Library()
lib.add_copy("Dune")
lib.borrow("ann", "Dune")   # "borrowed"
lib.borrow("bob", "Dune")   # "queued 1"
lib.give_back("ann", "Dune")  # "bob"
```''',
    starter=r'''class Library:
    def __init__(self, limit=2):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def text_of(call, *args):
    try:
        call(*args)
    except ValueError as error:
        return str(error)
    return None

lib = Library(2)
assert lib.add_copy("Dune") == 1 and lib.add_copy("Emma") == 1 and lib.add_copy("Ulysses") == 1 and lib.add_copy("Odyssey") == 1
assert lib.add_copy(" Emma ") == 2 and lib.add_copy("Emma") == 3
lib.borrow("ann", "Emma"), lib.borrow("bob", "Emma"), lib.borrow("cy", "Emma")
assert lib.borrow("dee", "Dune") == "borrowed"
assert lib.borrow("ann", "Dune") == "queued 1"
assert lib.borrow("bob", "Dune") == "queued 2"
assert lib.borrow("cy", "Dune") == "queued 3"
assert lib.waiting("Dune") == ["ann", "bob", "cy"]
assert text_of(lib.borrow, "bob", "Dune") == "already waiting"
assert lib.give_back("dee", "Dune") == "ann"
assert text_of(lib.borrow, "bob", "Dune") == "held for ann"
assert text_of(lib.borrow, "zed", "Dune") == "held for ann"
assert lib.waiting("Dune") == ["ann", "bob", "cy"]
assert lib.borrow("ann", "Dune") == "borrowed" and lib.waiting("Dune") == ["bob", "cy"]
assert lib.loans("ann") == ["Dune", "Emma"] and lib.loans("dee") == [] and lib.loans("nobody") == []
assert text_of(lib.borrow, "ann", "Emma") == "already borrowed"
assert text_of(lib.borrow, "ann", "Ulysses") == "limit reached"
assert text_of(lib.borrow, "ann", "Nope") == "unknown title"
assert lib.give_back("ann", "Emma") is None and lib.loans("ann") == ["Dune"]
assert lib.waiting("Emma") == []
assert lib.borrow("ann", "Ulysses") == "borrowed" and lib.loans("ann") == ["Dune", "Ulysses"]
assert text_of(lib.give_back, "zed", "Dune") == "not borrowed" and text_of(lib.give_back, "ann", "Emma") == "not borrowed"
assert text_of(lib.give_back, "ann", "Nope") == "not borrowed"
queue = lib.waiting("Dune")
queue.append("hacker")
assert lib.waiting("Dune") == ["bob", "cy"] and lib.waiting("Nope") == []
assert lib.leave_queue("bob", "Dune") is None and lib.waiting("Dune") == ["cy"]
assert text_of(lib.leave_queue, "bob", "Dune") == "not waiting" and text_of(lib.leave_queue, "bob", "Nope") == "unknown title"
assert lib.give_back("ann", "Dune") == "cy" and lib.borrow("cy", "Dune") == "borrowed" and lib.waiting("Dune") == []
two = Library()
two.add_copy("X")
two.add_copy("X")
assert two.borrow("a", "X") == "borrowed" and two.borrow("b", "X") == "borrowed" and two.borrow("c", "X") == "queued 1"
assert two.give_back("a", "X") == "c"
assert text_of(two.borrow, "d", "X") == "held for c"
assert two.borrow("c", "X") == "borrowed" and two.borrow("d", "X") == "queued 1"
assert two.give_back("b", "X") == "d" and two.give_back("c", "X") == "d"
assert two.borrow("d", "X") == "borrowed" and two.waiting("X") == []
late = Library()
late.add_copy("w")
late.borrow("a", "w")
assert late.borrow("b", "w") == "queued 1" and late.add_copy("w") == 2 and late.waiting("w") == ["b"]
assert text_of(late.borrow, "c", "w") == "held for b" and late.borrow("b", "w") == "borrowed"
three = Library()
for title in ("p", "q", "r"):
    three.add_copy(title)
assert three.borrow("m", "p") == "borrowed" and three.borrow("m", "q") == "borrowed" and text_of(three.borrow, "m", "r") == "limit reached"
many = Library(limit=9)
for title in ("t7", "t2", "t9", "t1", "t5", "t3", "t8"):
    many.add_copy(title)
    many.borrow("m", title)
assert many.loans("m") == ["t1", "t2", "t3", "t5", "t7", "t8", "t9"]
big = Library(limit=3)
for title in ("p", "q", "r", "s"):
    big.add_copy(title)
assert [big.borrow("m", title) for title in ("p", "q", "r")] == ["borrowed"] * 3 and text_of(big.borrow, "m", "s") == "limit reached"
one = Library(1)
one.add_copy("k")
one.add_copy("z")
one.borrow("m", "k")
before = (one.loans("m"), one.waiting("z"))
assert text_of(one.borrow, "m", "z") == "limit reached" and (one.loans("m"), one.waiting("z")) == before
assert raises(TypeError, Library, True) and raises(TypeError, Library, "2") and raises(TypeError, Library, 2.0) and raises(ValueError, Library, 0) and raises(ValueError, Library, -1)
assert raises(TypeError, lib.add_copy, 5) and raises(ValueError, lib.add_copy, "  ") and raises(ValueError, lib.add_copy, "")
assert raises(TypeError, lib.borrow, 5, "Dune") and raises(TypeError, lib.borrow, "a", 5) and raises(ValueError, lib.borrow, "", "Dune")
assert raises(TypeError, lib.give_back, None, "Dune") and raises(TypeError, lib.leave_queue, "a", 5)''',
    solution=r'''class Library:
    def __init__(self, limit=2):
        if isinstance(limit, bool) or not isinstance(limit, int):
            raise TypeError("limit must be an int")
        if limit < 1:
            raise ValueError("limit must be at least 1")
        self._limit = limit
        self._copies = {}
        self._loans = {}
        self._queues = {}

    @staticmethod
    def _member(member):
        if not isinstance(member, str):
            raise TypeError("member must be a string")
        if not member:
            raise ValueError("member must not be empty")
        return member

    @staticmethod
    def _title(title):
        if not isinstance(title, str):
            raise TypeError("title must be a string")
        return title

    def _out(self, title):
        return sum(1 for titles in self._loans.values() if title in titles)

    def add_copy(self, title):
        title = self._title(title).strip()
        if not title:
            raise ValueError("title must not be empty")
        self._copies[title] = self._copies.get(title, 0) + 1
        self._queues.setdefault(title, [])
        return self._copies[title]

    def borrow(self, member, title):
        member = self._member(member)
        title = self._title(title)
        if title not in self._copies:
            raise ValueError("unknown title")
        mine = self._loans.get(member, set())
        if title in mine:
            raise ValueError("already borrowed")
        if len(mine) >= self._limit:
            raise ValueError("limit reached")
        queue = self._queues[title]
        if self._copies[title] - self._out(title) > 0:
            if queue and queue[0] != member:
                raise ValueError(f"held for {queue[0]}")
            if queue:
                queue.pop(0)
            self._loans.setdefault(member, set()).add(title)
            return "borrowed"
        if member in queue:
            raise ValueError("already waiting")
        queue.append(member)
        return f"queued {len(queue)}"

    def give_back(self, member, title):
        member = self._member(member)
        title = self._title(title)
        if title not in self._loans.get(member, ()):
            raise ValueError("not borrowed")
        self._loans[member].remove(title)
        queue = self._queues[title]
        return queue[0] if queue else None

    def leave_queue(self, member, title):
        member = self._member(member)
        title = self._title(title)
        if title not in self._copies:
            raise ValueError("unknown title")
        if member not in self._queues[title]:
            raise ValueError("not waiting")
        self._queues[title].remove(member)

    def loans(self, member):
        return sorted(self._loans.get(member, ()))

    def waiting(self, title):
        return list(self._queues.get(title, []))''',
    explanation=r'''The queue is the part of the model that turns "a book can be borrowed" into a rule with an order. Two ideas keep it honest. A copy that is free while someone waits is not free for everyone: it is **kept for the first in line**, so `borrow` has to check the queue even when a copy is on the shelf. And the checks run in a fixed order, so the same bad call always gives the same message: a member who already has the title at the limit hears "already borrowed", not "limit reached".

Failures change nothing because every check happens before the first change to the state, which is also why `borrow` looks at `self._loans.get(...)` first and only creates the member's set when the loan really happens.''',
    hints=[
        r'''Keep `copies[title]`, `loans[member] = set of titles` and `queues[title] = [members]`; a copy is free when the copies exceed the members holding the title.''',
        r'''Do every check before changing anything, in the order of the statement.''',
        r'''`give_back` does not hand the copy to anyone, it only returns who is first in the queue; that member's next `borrow` takes it.''',
    ],
),
P(
    slug='uml-library-late-fee', title='UML: The Library Late Fee', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write fine_cents, which counts the days a book is late from two ISO dates, optionally skipping the Sundays the library is closed, and caps the fee.',
    related=[
        {'slug': 'uml-library-capstone', 'why': 'The library the fee belongs to.'},
        {'slug': 'lld-bank-account', 'why': 'Money as whole cents.'},
    ],
    statement=r'''Write `fine_cents(borrowed_on, returned_on, loan_days=14, rate_cents=25, cap_cents=2000, closed_sundays=False)` that returns the late fee in whole cents.

- `borrowed_on` and `returned_on` are dates written `YYYY-MM-DD` (exactly four, two and two ASCII digits). A `str` that does not look like that, or is not a real calendar date (`2023-02-29`), is a `ValueError`; a non-`str` is a `TypeError`.
- The book is **due** `loan_days` days after `borrowed_on`. Returning on the due date is on time.
- Every day **after** the due date up to and including `returned_on` is a late day. With `closed_sundays=True` the Sundays are not counted.
- The fee is `late_days * rate_cents`, but never more than `cap_cents`.
- `loan_days` must be at least 1, `rate_cents` and `cap_cents` at least 0; each must be an `int` (not a `bool`), otherwise `TypeError`, below the minimum `ValueError`. `closed_sundays` must be a `bool` (`TypeError`).
- Returning **before** `borrowed_on` is a `ValueError`; a due date beyond the calendar (huge `loan_days`) is a `ValueError`.

**Examples**

```python
fine_cents("2024-01-01", "2024-01-16")   # 25  (due on the 15th, one day late)
fine_cents("2024-01-01", "2024-01-22", closed_sundays=True)  # 150 (7 days late, one is a Sunday)
```''',
    starter=r'''def fine_cents(borrowed_on, returned_on, loan_days=14, rate_cents=25, cap_cents=2000, closed_sundays=False):
    ...''',
    tests=r'''def raises(error, call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except error:
        return True
    except Exception:
        return False
    return False

assert fine_cents("2024-01-01", "2024-01-01") == 0 and fine_cents("2024-01-01", "2024-01-14") == 0 and fine_cents("2024-01-01", "2024-01-15") == 0
assert fine_cents("2024-01-01", "2024-01-16") == 25
assert fine_cents("2024-01-01", "2024-01-31") == 400
assert fine_cents("2024-01-01", "2024-04-10") == 2000 and fine_cents("2024-01-01", "2024-04-01") == 1925
assert fine_cents("2024-01-01", "2024-01-31", cap_cents=100) == 100 and fine_cents("2024-01-01", "2024-01-31", cap_cents=400) == 400 and fine_cents("2024-01-01", "2024-01-31", cap_cents=399) == 399
assert fine_cents("2024-01-01", "2024-01-31", cap_cents=0) == 0 and fine_cents("2024-01-01", "2024-01-31", rate_cents=0) == 0
assert fine_cents("2024-01-01", "2024-01-31", rate_cents=10) == 160
assert fine_cents("2024-01-01", "2024-01-10", loan_days=7) == 50 and fine_cents("2024-01-01", "2024-01-08", loan_days=7) == 0 and fine_cents("2024-01-01", "2024-01-09", loan_days=7) == 25
assert fine_cents("2024-01-01", "2024-01-22", closed_sundays=True) == 150 and fine_cents("2024-01-01", "2024-01-22") == 175
assert fine_cents("2024-01-01", "2024-01-20", closed_sundays=True) == 125 and fine_cents("2024-01-01", "2024-01-20") == 125
assert fine_cents("2024-01-01", "2024-01-21", closed_sundays=True) == 125 and fine_cents("2024-01-01", "2024-01-21") == 150
assert fine_cents("2024-01-01", "2024-01-16", 14, 25, 2000, False) == 25
assert fine_cents("2024-01-06", "2024-01-08", loan_days=1, closed_sundays=True) == 25 and fine_cents("2024-01-06", "2024-01-09", loan_days=1, closed_sundays=True) == 50
assert fine_cents("2024-01-06", "2024-01-08", loan_days=1) == 25 and fine_cents("2024-01-06", "2024-01-09", loan_days=1) == 50
assert fine_cents("2024-01-01", "2024-02-26", closed_sundays=True) == 25 * (42 - 6)
assert fine_cents("2024-02-20", "2024-03-05") == 0 and fine_cents("2024-02-20", "2024-03-06") == 25
assert fine_cents("2023-02-20", "2023-03-06") == 0 and fine_cents("2023-02-20", "2023-03-07") == 25
assert fine_cents("2023-12-25", "2024-01-09") == 25 and fine_cents("2023-12-25", "2024-01-08") == 0
assert fine_cents("2024-02-29", "2024-03-14") == 0 and fine_cents("2024-02-29", "2024-03-15") == 25
assert raises(ValueError, fine_cents, "2024-01-10", "2024-01-09") and fine_cents("2024-01-10", "2024-01-10") == 0
for bad in ["", "2024-1-01", "2024-01-1", "24-01-01", "20240101", " 2024-01-01", "2024-01-01 ", "2024-01-01x", "2023-02-29", "2024-13-01", "2024-00-10", "2024-01-00", "2024-04-31", "\u0662024-01-01", "2024/01/01", "abcd-ef-gh"]:
    assert raises(ValueError, fine_cents, bad, "2025-01-01"), bad
    assert raises(ValueError, fine_cents, "2024-01-01", bad), bad
assert raises(TypeError, fine_cents, None, "2024-01-01") and raises(TypeError, fine_cents, "2024-01-01", None) and raises(TypeError, fine_cents, 20240101, "2024-01-01") and raises(TypeError, fine_cents, "2024-01-01", b"2024-01-02")
assert raises(TypeError, fine_cents, "2024-01-01", "2024-01-16", loan_days=True) and raises(TypeError, fine_cents, "2024-01-01", "2024-01-16", loan_days=14.0) and raises(ValueError, fine_cents, "2024-01-01", "2024-01-16", loan_days=0) and raises(ValueError, fine_cents, "2024-01-01", "2024-01-16", loan_days=-1)
assert raises(TypeError, fine_cents, "2024-01-01", "2024-01-16", rate_cents=2.5) and raises(TypeError, fine_cents, "2024-01-01", "2024-01-16", rate_cents=True) and raises(ValueError, fine_cents, "2024-01-01", "2024-01-16", rate_cents=-1)
assert raises(TypeError, fine_cents, "2024-01-01", "2024-01-16", cap_cents="2000") and raises(TypeError, fine_cents, "2024-01-01", "2024-01-16", cap_cents=False) and raises(ValueError, fine_cents, "2024-01-01", "2024-01-16", cap_cents=-1)
assert raises(TypeError, fine_cents, "2024-01-01", "2024-01-16", closed_sundays=1) and raises(TypeError, fine_cents, "2024-01-01", "2024-01-16", closed_sundays=None)
assert raises(ValueError, fine_cents, "2024-01-01", "2024-01-02", loan_days=10**9) and raises(ValueError, fine_cents, "9999-12-31", "9999-12-31", loan_days=1)''',
    solution=r'''import re
from datetime import date, timedelta

_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")


def _day(text):
    if not isinstance(text, str):
        raise TypeError("a date is a string")
    if not _DATE.fullmatch(text):
        raise ValueError(f"not a date: {text!r}")
    try:
        return date(int(text[0:4]), int(text[5:7]), int(text[8:10]))
    except ValueError:
        raise ValueError(f"not a real date: {text!r}")


def _whole(value, name, minimum):
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{name} must be an int")
    if value < minimum:
        raise ValueError(f"{name} must be at least {minimum}")
    return value


def fine_cents(borrowed_on, returned_on, loan_days=14, rate_cents=25, cap_cents=2000, closed_sundays=False):
    start = _day(borrowed_on)
    end = _day(returned_on)
    loan_days = _whole(loan_days, "loan_days", 1)
    rate_cents = _whole(rate_cents, "rate_cents", 0)
    cap_cents = _whole(cap_cents, "cap_cents", 0)
    if not isinstance(closed_sundays, bool):
        raise TypeError("closed_sundays must be a bool")
    if end < start:
        raise ValueError("returned before it was borrowed")
    try:
        due = start + timedelta(days=loan_days)
    except OverflowError:
        raise ValueError("the due date is beyond the calendar")
    late = 0
    day = due
    while day < end:
        day += timedelta(days=1)
        if not (closed_sundays and day.weekday() == 6):
            late += 1
    return min(late * rate_cents, cap_cents)''',
    explanation=r'''A late fee is three small rules that are easy to get wrong at the edges: returning **on** the due date is on time, the late days are the days **after** it up to and including the return day, and the cap applies to the total, not to each day. Counting days one by one, rather than subtracting dates, is what lets the Sunday rule work: each day is asked "do I count?" instead of trying to correct a total afterwards.

Working in whole cents keeps the arithmetic exact (the lecture's bank-account problems use the same idea), and parsing the date strictly means `"2024-1-01"` is rejected instead of being guessed at.''',
    hints=[
        r'''Parse both dates first with a strict pattern, then build `datetime.date` objects.''',
        r'''Start at the due date and step one day at a time until you reach the return day, counting each day that is not a closed Sunday.''',
        r'''`date.weekday()` is 6 on Sunday. Apply the cap with `min(...)` after multiplying.''',
    ],
),
P(
    slug='uml-library-state-validator', title='UML: Check the Library for Broken Rules', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write check_library, which looks at a library given as plain data and lists every rule the loans and holds break.',
    related=[
        {'slug': 'uml-library-capstone', 'why': 'The model whose rules you are checking.'},
        {'slug': 'lld-address-book', 'why': 'A container that guards its own rules.'},
    ],
    statement=r'''Write `check_library(state)` that returns a **sorted list of unique strings**, one per broken rule; an empty list means the state is fine.

`state` is a dict with exactly the keys

- `"books"`: `{book_id: {"copies": n}}` (extra keys inside are ignored);
- `"members"`: `{name: {"limit": n}}`;
- `"loans"`: a list or tuple of `(member, book_id)` pairs (lists of two are fine too);
- `"holds"`: the same, people waiting for a book.

**Rules** (kind is `loan` or `hold`):

1. `<kind> by unknown member M` and `<kind> of unknown book B` (a pair can break both). A pair that breaks one of these is **ignored by every other rule**.
2. `duplicate <kind> M B`: the same pair appears more than once (reported once).
3. `M has too many loans`: more loan pairs (duplicates count) than the member's `limit`.
4. `B has more loans than copies`: more loan pairs than `copies`.
5. `M holds B while borrowing it`: the same pair is in both loans and holds.
6. `B has holds but a free copy`: someone waits for `B` while fewer loans than copies exist.

Errors: a non-dict `state` is a `TypeError`. A `ValueError` for: keys that are not exactly the four above, `books` or `members` that are not dicts, a book without an `int` `copies` of 0 or more, a member without an `int` `limit` of 0 or more (a `bool` is not an `int`), `loans` or `holds` that are not a list or tuple, and an entry that is not a pair of `str`.''',
    starter=r'''def check_library(state):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

STATE = {
    "books": {"b1": {"title": "Dune", "copies": 2}, "b2": {"title": "Emma", "copies": 1}},
    "members": {"ann": {"limit": 2}, "bob": {"limit": 1}},
    "loans": [("ann", "b1"), ("bob", "b2")],
    "holds": [("ann", "b2")],
}
def make(**changes):
    return dict(STATE, **changes)

assert check_library(STATE) == []
assert check_library({"books": {}, "members": {}, "loans": [], "holds": []}) == []
assert check_library(make(loans=[("ann", "b1"), ("ann", "b1"), ("bob", "b2")])) == ["duplicate loan ann b1"]
assert check_library(make(holds=[("ann", "b2"), ("ann", "b2")])) == ["duplicate hold ann b2"]
assert check_library(make(loans=[("ann", "b1"), ("bob", "b2"), ("bob", "b1")])) == ["bob has too many loans"]
assert check_library(make(loans=[("ann", "b1"), ("bob", "b2"), ("ann", "b2")])) == ["ann holds b2 while borrowing it", "b2 has more loans than copies"]
assert check_library(make(loans=[("ann", "b1"), ("bob", "b2"), ("zed", "b1"), ("ann", "b9"), ("zed", "b9")])) == ["loan by unknown member zed", "loan of unknown book b9"]
assert check_library(make(holds=[("zed", "b2"), ("ann", "b9")])) == ["hold by unknown member zed", "hold of unknown book b9"]
assert check_library(make(holds=[("ann", "b2"), ("bob", "b2")])) == ["bob holds b2 while borrowing it"]
assert check_library(make(holds=[("ann", "b2"), ("bob", "b1")])) == ["b1 has holds but a free copy"]
assert check_library(make(holds=[("bob", "b1"), ("ann", "b1")])) == ["ann holds b1 while borrowing it", "b1 has holds but a free copy"]
assert check_library(make(loans=[], holds=[("ann", "b2")])) == ["b2 has holds but a free copy"]
assert check_library(make(loans=[("ann", "b1"), ("bob", "b1"), ("bob", "b2")], holds=[("ann", "b1")])) == ["ann holds b1 while borrowing it", "bob has too many loans"]
assert check_library(make(loans=[("ann", "b1"), ("bob", "b2")], holds=[("ann", "b2"), ("zed", "b1")])) == ["hold by unknown member zed"]
messy = make(
    loans=[("ann", "b1"), ("ann", "b1"), ("ann", "b2"), ("bob", "b2"), ("bob", "b1"), ("zed", "b1")],
    holds=[("ann", "b2"), ("ann", "b2"), ("bob", "b1"), ("bob", "b9")],
)
assert check_library(messy) == [
    "ann has too many loans",
    "ann holds b2 while borrowing it",
    "b1 has more loans than copies",
    "b2 has more loans than copies",
    "bob has too many loans",
    "bob holds b1 while borrowing it",
    "duplicate hold ann b2",
    "duplicate loan ann b1",
    "hold of unknown book b9",
    "loan by unknown member zed",
]
zero = {"books": {"b": {"copies": 0}}, "members": {"m": {"limit": 0}}, "loans": [], "holds": [("m", "b")]}
assert check_library(zero) == []
assert check_library(dict(zero, loans=[("m", "b")], holds=[])) == ["b has more loans than copies", "m has too many loans"]
assert check_library(make(loans=(("ann", "b1"), ("bob", "b2")), holds=(["ann", "b2"],))) == []
assert check_library(make(loans=[["ann", "b1"], ["bob", "b2"]])) == []
seen = make(loans=[("ann", "b1"), ("ann", "b1"), ("bob", "b2")])
check_library(seen)
assert seen["loans"] == [("ann", "b1"), ("ann", "b1"), ("bob", "b2")]
assert raises(TypeError, check_library, []) and raises(TypeError, check_library, None) and raises(TypeError, check_library, "state")
assert raises(ValueError, check_library, {}) and raises(ValueError, check_library, {"books": {}, "members": {}, "loans": []})
assert raises(ValueError, check_library, dict(STATE, extra=[])) and raises(ValueError, check_library, make(books=[])) and raises(ValueError, check_library, make(members=[]))
assert raises(ValueError, check_library, make(books={"b": {"copies": -1}})) and raises(ValueError, check_library, make(books={"b": {"copies": True}})) and raises(ValueError, check_library, make(books={"b": {"copies": "2"}})) and raises(ValueError, check_library, make(books={"b": {}})) and raises(ValueError, check_library, make(books={"b": 3}))
assert raises(ValueError, check_library, make(members={"m": {"limit": -1}})) and raises(ValueError, check_library, make(members={"m": {"limit": False}})) and raises(ValueError, check_library, make(members={"m": {}})) and raises(ValueError, check_library, make(members={"m": 1}))
assert raises(ValueError, check_library, make(loans="ab")) and raises(ValueError, check_library, make(holds={("ann", "b2")})) and raises(ValueError, check_library, make(loans=None))
assert raises(ValueError, check_library, make(loans=[("ann", "b1", "x")])) and raises(ValueError, check_library, make(loans=[("ann",)])) and raises(ValueError, check_library, make(loans=["ab"])) and raises(ValueError, check_library, make(holds=[("ann", 5)])) and raises(ValueError, check_library, make(holds=[(1, "b1")]))''',
    solution=r'''from collections import Counter


def _count(value):
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def check_library(state):
    if not isinstance(state, dict):
        raise TypeError("state must be a dict")
    if set(state) != {"books", "members", "loans", "holds"}:
        raise ValueError("state needs books, members, loans and holds")
    books, members = state["books"], state["members"]
    if not isinstance(books, dict) or not isinstance(members, dict):
        raise ValueError("books and members must be dicts")
    for book in books.values():
        if not isinstance(book, dict) or not _count(book.get("copies")):
            raise ValueError("a book needs copies, a whole number of 0 or more")
    for member in members.values():
        if not isinstance(member, dict) or not _count(member.get("limit")):
            raise ValueError("a member needs a limit, a whole number of 0 or more")
    for key in ("loans", "holds"):
        if not isinstance(state[key], (list, tuple)):
            raise ValueError(f"{key} must be a list or tuple")
        for entry in state[key]:
            if not isinstance(entry, (tuple, list)) or len(entry) != 2 or not all(isinstance(part, str) for part in entry):
                raise ValueError(f"every entry of {key} is a (member, book) pair of strings")
    problems = set()
    valid = {"loan": [], "hold": []}
    for kind, key in (("loan", "loans"), ("hold", "holds")):
        for member, book in state[key]:
            known = True
            if member not in members:
                problems.add(f"{kind} by unknown member {member}")
                known = False
            if book not in books:
                problems.add(f"{kind} of unknown book {book}")
                known = False
            if known:
                valid[kind].append((member, book))
    for kind, pairs in valid.items():
        for pair, times in Counter(pairs).items():
            if times > 1:
                problems.add(f"duplicate {kind} {pair[0]} {pair[1]}")
    per_member = Counter(member for member, _ in valid["loan"])
    per_book = Counter(book for _, book in valid["loan"])
    for member, count in per_member.items():
        if count > members[member]["limit"]:
            problems.add(f"{member} has too many loans")
    for book, count in per_book.items():
        if count > books[book]["copies"]:
            problems.add(f"{book} has more loans than copies")
    for member, book in set(valid["loan"]) & set(valid["hold"]):
        problems.add(f"{member} holds {book} while borrowing it")
    for book in {book for _, book in valid["hold"]}:
        if per_book[book] < books[book]["copies"]:
            problems.add(f"{book} has holds but a free copy")
    return sorted(problems)''',
    explanation=r'''A model with several collections (books, members, loans, holds) can be wrong in ways no single class sees: each rule is about a relationship between two of them. The checker states each rule once and counts, which is the same thinking as reading a multiplicity off a diagram: `1..*` loans per member is a limit, one copy is at most one loan.

Pairs that name an unknown member or book are reported and then left out of every other rule, otherwise one typo would be reported three times. The messages are collected in a set and sorted, so the result does not depend on the order the entries were written in.''',
    hints=[
        r'''Validate the shape of the state first; only then look at the rules.''',
        r'''Split the entries into valid and unknown ones in a single pass; use `collections.Counter` for loans per member, loans per book and duplicate pairs.''',
        r'''Collect messages in a `set` and return `sorted(...)`.''',
    ],
),
]
