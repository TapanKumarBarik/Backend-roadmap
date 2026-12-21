# LLD 09 (Behavioral patterns II): three problems on a lazy paginated iterator, a bounded memento history, and visitors over a cart.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-09-behavioral-ii.py
LECTURE = 'lld/09-behavioral-patterns-ii/README.md'

PROBLEMS = [
P(
    slug='paginated-iterator', title='Paginated Iterator', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a lazy generator over a paged API that fetches one page at a time, stops at a limit without an extra fetch, and refuses a cursor that does not advance.',
    related=[
        {'slug': 'bounded-undo-editor', 'why': 'Also about hiding how state is kept, behind a small interface.'},
        {'slug': 'cart-visitors', 'why': 'Also about walking over a collection without the walker knowing its layout.'},
    ],
    statement=r'''A client must read 10 million rows without loading them. The API gives pages. Write `iter_items(fetch_page, limit=None)`:

- `fetch_page(cursor)` returns a pair `(items, next_cursor)`: `items` is a list, `next_cursor` is `None` when this is the last page. The first call uses `cursor=None`.
- `iter_items` returns an **iterator** that yields every item in order, across pages.
- It is **lazy**: nothing is fetched until the first item is asked for, and the next page is fetched only after every item of the current page has been consumed.
- `limit` is `None` (no limit) or a whole number of at least 0 (a `bool` is not one). With a limit, stop after that many items **without fetching any page you do not need**: `limit=0` never calls `fetch_page`, and a limit that ends exactly at the end of a page does not fetch the next page.
- A page with no items but a `next_cursor` is skipped over (keep going).
- If a page's `next_cursor` equals the cursor that was just used, raise `ValueError` (it would loop forever).
- `fetch_page` must be callable and `limit` valid, otherwise `ValueError` is raised **immediately** (when `iter_items` is called, not on the first `next`).

**Examples**

```python
pages = {None: (["o1", "o2"], "c2"), "c2": (["o3"], None)}
list(iter_items(lambda c: pages[c]))             # ['o1', 'o2', 'o3']
list(iter_items(lambda c: pages[c], limit=2))    # ['o1', 'o2']   (page "c2" is never fetched)
```''',
    starter=r'''def iter_items(fetch_page, limit=None):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def make(pages):
    calls = []
    def fetch(cursor):
        calls.append(cursor)
        return pages[cursor]
    return fetch, calls

pages = {None: (["o1", "o2"], "c2"), "c2": (["o3"], None)}
fetch, calls = make(pages)
it = iter_items(fetch)
assert calls == []
assert next(it) == "o1" and calls == [None]
assert next(it) == "o2" and calls == [None]
assert next(it) == "o3" and calls == [None, "c2"]
assert raises(StopIteration, next, it) and calls == [None, "c2"]
fetch, calls = make(pages)
assert list(iter_items(fetch)) == ["o1", "o2", "o3"] and calls == [None, "c2"]
fetch, calls = make(pages)
assert list(iter_items(fetch, limit=2)) == ["o1", "o2"] and calls == [None]
fetch, calls = make(pages)
assert list(iter_items(fetch, limit=3)) == ["o1", "o2", "o3"] and calls == [None, "c2"]
fetch, calls = make(pages)
assert list(iter_items(fetch, limit=1)) == ["o1"] and calls == [None]
fetch, calls = make(pages)
assert list(iter_items(fetch, limit=0)) == [] and calls == []
fetch, calls = make(pages)
assert list(iter_items(fetch, limit=99)) == ["o1", "o2", "o3"] and calls == [None, "c2"]
fetch, calls = make({None: ([], None)})
assert list(iter_items(fetch)) == [] and calls == [None]
fetch, calls = make({None: ([], "a"), "a": (["x"], "b"), "b": ([], None)})
assert list(iter_items(fetch)) == ["x"] and calls == [None, "a", "b"]
fetch, calls = make({None: (["a"], "c1"), "c1": (["b"], "c1")})
it = iter_items(fetch)
assert next(it) == "a" and next(it) == "b" and raises(ValueError, next, it)
fetch, calls = make({None: (["a", "b"], "c1"), "c1": (["c"], None)})
assert list(iter_items(fetch, limit=2)) == ["a", "b"] and calls == [None]
big = {None: (list(range(3)), 1), 1: (list(range(3, 6)), 2), 2: (list(range(6, 9)), None)}
fetch, calls = make(big)
assert list(iter_items(fetch, limit=7)) == list(range(7)) and calls == [None, 1, 2]
fetch, calls = make(big)
assert list(iter_items(fetch, limit=6)) == list(range(6)) and calls == [None, 1]
for bad in (-1, 1.5, True, "2"):
    assert raises(ValueError, iter_items, fetch, bad)
assert raises(ValueError, iter_items, None) and raises(ValueError, iter_items, "not callable")
assert raises(ValueError, iter_items, fetch, -5)
fetch, calls = make(pages)
assert iter(iter_items(fetch)) is not None
gen = iter_items(fetch)
assert iter(gen) is gen''',
    solution=r'''def iter_items(fetch_page, limit=None):
    if not callable(fetch_page):
        raise ValueError("fetch_page must be callable")
    if limit is not None and (type(limit) is not int or limit < 0):
        raise ValueError("limit must be None or a whole number of at least 0")
    return _walk(fetch_page, limit)


def _walk(fetch_page, limit):
    if limit == 0:
        return
    seen = 0
    cursor = None
    while True:
        items, next_cursor = fetch_page(cursor)
        for item in items:
            yield item
            seen += 1
            if limit is not None and seen >= limit:
                return
        if next_cursor is None:
            return
        if next_cursor == cursor:
            raise ValueError("the cursor did not advance")
        cursor = next_cursor''',
    explanation=r'''The caller sees a plain iterator and never learns that pages exist: that is the Iterator pattern, and in Python a **generator** is the whole implementation. The work is split in two on purpose: `iter_items` is an ordinary function that validates its arguments **at call time**, then returns the generator from `_walk`. If the checks lived inside the generator, a bad argument would only fail on the first `next`, far from the mistake.

Laziness is what the tests count. The generator yields an item *before* it looks at whether more pages exist, so after the last wanted item it returns immediately and the next page is never requested. That is why a `limit` that ends at a page boundary costs no extra network call. The `next_cursor == cursor` check turns an infinite loop (a buggy server returning the same cursor) into a clear error.''',
    hints=[
        r'''Validate in a normal function, then return a generator from a second function, so errors appear immediately.''',
        r'''Yield each item first, then check `limit`; check `next_cursor` only after the page is finished.''',
        r'''`limit=0` returns before any fetch. Compare `next_cursor` with the cursor you just used.''',
    ],
),
P(
    slug='bounded-undo-editor', title='Bounded Undo Editor (Memento)', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write an editor that snapshots itself before each edit into a bounded history, with undo and redo, and rejects a snapshot that is not its own.',
    related=[
        {'slug': 'paginated-iterator', 'why': 'Also about keeping memory bounded while working through a lot of data.'},
        {'slug': 'cart-visitors', 'why': 'Also about operations that must not break encapsulation.'},
    ],
    statement=r'''Write an `Editor` that supports undo and redo by **snapshots** (Memento), with a history that cannot grow without limit.

- `Editor(limit)`: `limit` is a whole number of at least 1 (a `bool` is not one), otherwise `ValueError`. It holds `text` (read-only property, starts as `""`).
- `type(s)`: `s` must be a non-empty string, otherwise `ValueError`. Snapshots the text **before** appending `s`, then appends.
- `erase(n)`: removes the last `n` characters; `n` is a whole number with `1 <= n <= len(text)`, otherwise `ValueError`. Also snapshots before the edit. A **failed** edit records nothing.
- `undo()` restores the most recent snapshot and returns `True`; `False` when there is nothing to undo. `redo()` re-applies the most recently undone state and returns `True`; `False` when there is nothing to redo. Any new `type` or `erase` **clears the redo list**.
- The undo history keeps only the **last `limit` snapshots**: the oldest is dropped when it is full.
- `undo_count()` and `redo_count()` return the sizes of the two lists.
- `save()` returns an **opaque snapshot object** of the current text. `restore(snap)` puts that text back (as an edit: it is recorded and clears the redo list). A `snap` that did not come from an `Editor`'s `save()` raises `TypeError`.

**Examples**

```python
ed = Editor(limit=2)
ed.type("Hello"); ed.type(", "); ed.type("world")
ed.undo(); ed.text      # 'Hello, '
ed.undo(); ed.text      # 'Hello'
ed.undo()               # False: with limit=2 only two snapshots were kept
```''',
    starter=r'''class Editor:
    def __init__(self, limit):
        ...

    @property
    def text(self):
        ...

    def type(self, s):
        ...

    def erase(self, n):
        ...

    def undo(self):
        ...

    def redo(self):
        ...

    def undo_count(self):
        ...

    def redo_count(self):
        ...

    def save(self):
        ...

    def restore(self, snap):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

for bad in (0, -1, 1.5, True, "3", None):
    assert raises(ValueError, Editor, bad)
ed = Editor(3)
assert ed.text == "" and ed.undo_count() == 0 and ed.redo_count() == 0
assert raises(AttributeError, setattr, ed, "text", "x")
assert ed.undo() is False and ed.redo() is False
ed.type("Hello")
ed.type(", ")
ed.type("world")
assert ed.text == "Hello, world" and ed.undo_count() == 3
assert ed.undo() is True and ed.text == "Hello, " and ed.undo_count() == 2 and ed.redo_count() == 1
assert ed.undo() is True and ed.text == "Hello"
assert ed.undo() is True and ed.text == "" and ed.undo_count() == 0 and ed.redo_count() == 3
assert ed.undo() is False and ed.text == ""
assert ed.redo() is True and ed.text == "Hello"
assert ed.redo() is True and ed.text == "Hello, "
assert ed.redo() is True and ed.text == "Hello, world" and ed.redo() is False
assert ed.undo_count() == 3 and ed.redo_count() == 0
ed.undo()
ed.undo()
assert ed.text == "Hello" and ed.redo_count() == 2
ed.type("!")
assert ed.text == "Hello!" and ed.redo_count() == 0 and ed.redo() is False
small = Editor(2)
small.type("a")
small.type("b")
small.type("c")
assert small.text == "abc" and small.undo_count() == 2
assert small.undo() is True and small.text == "ab"
assert small.undo() is True and small.text == "a"
assert small.undo() is False and small.text == "a"
one = Editor(1)
one.type("x")
one.type("y")
assert one.undo_count() == 1 and one.undo() is True and one.text == "x" and one.undo() is False
for bad in ("", None, 5):
    assert raises(ValueError, ed.type, bad)
before = (ed.text, ed.undo_count(), ed.redo_count())
assert (ed.text, ed.undo_count(), ed.redo_count()) == before
e2 = Editor(5)
e2.type("hello")
assert raises(ValueError, e2.erase, 6) and raises(ValueError, e2.erase, 0) and raises(ValueError, e2.erase, -1)
assert raises(ValueError, e2.erase, 1.5) and raises(ValueError, e2.erase, True)
assert e2.text == "hello" and e2.undo_count() == 1
e2.erase(2)
assert e2.text == "hel" and e2.undo_count() == 2
e2.erase(3)
assert e2.text == "" and e2.undo_count() == 3
assert e2.undo() is True and e2.text == "hel"
e3 = Editor(5)
e3.type("keep")
snap = e3.save()
e3.type(" going")
assert e3.text == "keep going"
e3.restore(snap)
assert e3.text == "keep" and e3.undo_count() == 3
assert e3.undo() is True and e3.text == "keep going"
e3.undo()
assert e3.redo_count() >= 1
e3.restore(snap)
assert e3.redo_count() == 0
other = Editor(2)
other.type("zzz")
assert raises(TypeError, e3.restore, "keep") and raises(TypeError, e3.restore, None) and raises(TypeError, e3.restore, object())
class Fake:
    text = "hacked"
assert raises(TypeError, e3.restore, Fake())
assert e3.text == "keep"
other.restore(snap)
assert other.text == "keep"
assert not hasattr(snap, "__dict__") or "text" not in dir(Editor)''',
    solution=r'''class _Snapshot:
    __slots__ = ("_text",)

    def __init__(self, text):
        self._text = text


class Editor:
    def __init__(self, limit):
        if type(limit) is not int or limit < 1:
            raise ValueError("limit must be a whole number of at least 1")
        self._limit = limit
        self._text = ""
        self._undo = []
        self._redo = []

    @property
    def text(self):
        return self._text

    def _record(self):
        self._undo.append(self._text)
        if len(self._undo) > self._limit:
            self._undo.pop(0)
        self._redo.clear()

    def type(self, s):
        if type(s) is not str or not s:
            raise ValueError("s must be a non-empty string")
        self._record()
        self._text += s

    def erase(self, n):
        if type(n) is not int or not 1 <= n <= len(self._text):
            raise ValueError("n must be between 1 and the length of the text")
        self._record()
        self._text = self._text[:-n]

    def undo(self):
        if not self._undo:
            return False
        self._redo.append(self._text)
        self._text = self._undo.pop()
        return True

    def redo(self):
        if not self._redo:
            return False
        self._undo.append(self._text)
        self._text = self._redo.pop()
        return True

    def undo_count(self):
        return len(self._undo)

    def redo_count(self):
        return len(self._redo)

    def save(self):
        return _Snapshot(self._text)

    def restore(self, snap):
        if not isinstance(snap, _Snapshot):
            raise TypeError("not a snapshot from an Editor")
        self._record()
        self._text = snap._text''',
    explanation=r'''The editor is the **originator**: only it creates and reads a snapshot. The caretaker (here, the history lists and any outside code holding `save()` results) only stores them. `_Snapshot` has no public attribute, so outside code cannot read or edit the text inside, and `restore` rejects anything that is not one, so a forged object with a `text` attribute cannot overwrite the document.

Three rules make the history safe. It is **bounded**: dropping the oldest snapshot when `limit` is exceeded keeps memory flat, instead of 10,000 copies of the document. It is recorded **after validation**, so a failed `erase(99)` leaves no snapshot behind to be "undone". And any new edit **clears the redo list**: redo would otherwise bring back text from a timeline that no longer exists.''',
    hints=[
        r'''One private helper `_record()` pushes the current text, drops the oldest if over the limit, and clears redo. Call it after validation, before changing the text.''',
        r'''`undo` moves the current text to the redo list and pops the undo list; `redo` is the mirror.''',
        r'''Make a small private snapshot class and check `isinstance` in `restore`.''',
    ],
),
P(
    slug='cart-visitors', title='Cart Visitors', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write cart item classes with accept(), then tax, weight and label visitors, so a new operation needs no change to any item class.',
    related=[
        {'slug': 'paginated-iterator', 'why': 'Also about walking a collection without the walker knowing its layout.'},
        {'slug': 'bounded-undo-editor', 'why': 'Also about operations that must not break encapsulation.'},
    ],
    statement=r'''A cart holds different kinds of items. Tax, shipping weight and a printed label are three *operations* over them. Write them as **visitors**, so a fourth operation never edits an item class.

- `PhysicalItem(sku, price_cents, weight_g)`, `Subscription(plan, monthly_cents)` and `Gift(card_cents)`. All fields are validated: `sku`/`plan` non-empty strings, the numbers whole numbers of at least 0 (a `bool` is not a number), otherwise `ValueError`. Each item is immutable.
- Each item has `accept(visitor)`, which calls exactly one visitor method and returns its result: `visit_physical(item)`, `visit_subscription(item)` or `visit_gift(item)`.
- `TaxVisitor`: physical `price_cents * 8 // 100`, subscription `monthly_cents * 2 // 100`, gift `0`.
- `WeightVisitor`: physical `weight_g`, subscription `0`, gift `0`.
- `LabelVisitor`: physical `"sku:<sku>"`, subscription `"plan:<plan>"`, gift `"gift:<card_cents>"`.
- `run(visitor, items)` returns the list of `item.accept(visitor)` in order. `total(visitor, items)` returns their sum (only for number-returning visitors).

**Examples**

```python
cart = [PhysicalItem("book", 10000, 400), Subscription("pro", 5000), Gift(2500)]
total(TaxVisitor(), cart)        # 800 + 100 + 0 = 900
run(LabelVisitor(), cart)        # ['sku:book', 'plan:pro', 'gift:2500']
```''',
    starter=r'''class PhysicalItem:
    def __init__(self, sku, price_cents, weight_g):
        ...

    def accept(self, visitor):
        ...


class Subscription:
    def __init__(self, plan, monthly_cents):
        ...

    def accept(self, visitor):
        ...


class Gift:
    def __init__(self, card_cents):
        ...

    def accept(self, visitor):
        ...


class TaxVisitor:
    ...


class WeightVisitor:
    ...


class LabelVisitor:
    ...


def run(visitor, items):
    ...


def total(visitor, items):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

book, pro, gift = PhysicalItem("book", 10000, 400), Subscription("pro", 5000), Gift(2500)
cart = [book, pro, gift]
assert total(TaxVisitor(), cart) == 900
assert TaxVisitor().visit_physical(PhysicalItem("x", 999, 1)) == 79
assert TaxVisitor().visit_subscription(Subscription("p", 99)) == 1
assert TaxVisitor().visit_gift(gift) == 0
assert total(WeightVisitor(), cart) == 400 and total(WeightVisitor(), [book, PhysicalItem("y", 1, 250)]) == 650
assert run(LabelVisitor(), cart) == ["sku:book", "plan:pro", "gift:2500"]
assert run(TaxVisitor(), cart) == [800, 100, 0] and run(TaxVisitor(), []) == [] and total(TaxVisitor(), []) == 0
assert run(LabelVisitor(), [gift, book]) == ["gift:2500", "sku:book"]
class Calls:
    def __init__(self):
        self.seen = []
    def visit_physical(self, item):
        self.seen.append("physical")
        return 1
    def visit_subscription(self, item):
        self.seen.append("subscription")
        return 2
    def visit_gift(self, item):
        self.seen.append("gift")
        return 3
calls = Calls()
assert book.accept(calls) == 1 and pro.accept(calls) == 2 and gift.accept(calls) == 3
assert calls.seen == ["physical", "subscription", "gift"]
assert total(calls, cart) == 6 and calls.seen[3:] == ["physical", "subscription", "gift"]
class Json:
    def visit_physical(self, item):
        return {"type": "physical", "sku": item.sku}
    def visit_subscription(self, item):
        return {"type": "subscription", "plan": item.plan}
    def visit_gift(self, item):
        return {"type": "gift"}
assert run(Json(), cart)[0] == {"type": "physical", "sku": "book"} and run(Json(), cart)[2] == {"type": "gift"}
assert book.sku == "book" and book.price_cents == 10000 and book.weight_g == 400
assert pro.plan == "pro" and pro.monthly_cents == 5000 and gift.card_cents == 2500
assert raises(AttributeError, setattr, book, "price_cents", 1) and raises(AttributeError, setattr, gift, "card_cents", 1)
assert raises(AttributeError, setattr, pro, "plan", "x")
for args in (("", 1, 1), (None, 1, 1), (5, 1, 1), ("a", -1, 1), ("a", 1.5, 1), ("a", True, 1), ("a", 1, -1), ("a", 1, 2.5), ("a", 1, True)):
    assert raises(ValueError, PhysicalItem, *args)
for args in (("", 1), (None, 1), ("a", -1), ("a", 1.5), ("a", True)):
    assert raises(ValueError, Subscription, *args)
for bad in (-1, 1.5, True, "5", None):
    assert raises(ValueError, Gift, bad)
assert Gift(0).card_cents == 0 and PhysicalItem("a", 0, 0).price_cents == 0
assert raises(AttributeError, book.accept, object())
class Partial:
    def visit_physical(self, item):
        return 1
assert raises(AttributeError, pro.accept, Partial()) and book.accept(Partial()) == 1
assert raises(TypeError, total, LabelVisitor(), cart)''',
    solution=r'''def _name(value, label):
    if type(value) is not str or not value:
        raise ValueError(label + " must be a non-empty string")
    return value


def _whole(value, label):
    if type(value) is not int or value < 0:
        raise ValueError(label + " must be a whole number of at least 0")
    return value


class PhysicalItem:
    __slots__ = ("_sku", "_price", "_weight")

    def __init__(self, sku, price_cents, weight_g):
        object.__setattr__(self, "_sku", _name(sku, "sku"))
        object.__setattr__(self, "_price", _whole(price_cents, "price_cents"))
        object.__setattr__(self, "_weight", _whole(weight_g, "weight_g"))

    sku = property(lambda self: self._sku)
    price_cents = property(lambda self: self._price)
    weight_g = property(lambda self: self._weight)

    def accept(self, visitor):
        return visitor.visit_physical(self)


class Subscription:
    __slots__ = ("_plan", "_monthly")

    def __init__(self, plan, monthly_cents):
        object.__setattr__(self, "_plan", _name(plan, "plan"))
        object.__setattr__(self, "_monthly", _whole(monthly_cents, "monthly_cents"))

    plan = property(lambda self: self._plan)
    monthly_cents = property(lambda self: self._monthly)

    def accept(self, visitor):
        return visitor.visit_subscription(self)


class Gift:
    __slots__ = ("_card",)

    def __init__(self, card_cents):
        object.__setattr__(self, "_card", _whole(card_cents, "card_cents"))

    card_cents = property(lambda self: self._card)

    def accept(self, visitor):
        return visitor.visit_gift(self)


class TaxVisitor:
    def visit_physical(self, item):
        return item.price_cents * 8 // 100

    def visit_subscription(self, item):
        return item.monthly_cents * 2 // 100

    def visit_gift(self, item):
        return 0


class WeightVisitor:
    def visit_physical(self, item):
        return item.weight_g

    def visit_subscription(self, item):
        return 0

    def visit_gift(self, item):
        return 0


class LabelVisitor:
    def visit_physical(self, item):
        return "sku:" + item.sku

    def visit_subscription(self, item):
        return "plan:" + item.plan

    def visit_gift(self, item):
        return "gift:" + str(item.card_cents)


def run(visitor, items):
    return [item.accept(visitor) for item in items]


def total(visitor, items):
    return sum(run(visitor, items))''',
    explanation=r'''The item classes know **one thing** about operations: they call the visitor method that matches their own type (`visit_physical`, `visit_gift`, ...). That is double dispatch: the item picks the method, the visitor supplies the behaviour. So tax, weight and labels are three small classes, and a fourth (the `Json` and `Calls` visitors in the tests) needs **zero edits** to `PhysicalItem`, `Subscription` or `Gift`.

The cost is the mirror image, and worth saying in an interview: adding a new *item type* (say `Bundle`) forces a new `visit_bundle` into every visitor, and `Partial` in the tests shows the failure as an `AttributeError` for the type it forgot. Use Visitor when the types are **stable** and the operations keep growing; when types change often, plain methods on the items win. Immutable items with validated numbers keep a visitor from ever seeing a half-valid item.''',
    hints=[
        r'''Each `accept` is one line: `return visitor.visit_<its own type>(self)`.''',
        r'''Share two small validators (`_name`, `_whole`) so the three item classes do not repeat the checks.''',
        r'''`run` is a list comprehension over `item.accept(visitor)`; `total` is `sum(run(...))`.''',
    ],
),
]
