# LLD 08 (Behavioral patterns I): three problems on swappable pricing strategies, an observer feed that survives bad listeners, and undo/redo commands.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-08-behavioral-i.py
LECTURE = 'lld/08-behavioral-patterns-i/README.md'

PROBLEMS = [
P(
    slug='pricing-strategies', title='Pricing Strategies', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write interchangeable pricing strategies and a Pricer that never names them, so a new discount is a new class and nothing else.',
    related=[
        {'slug': 'price-feed-observer', 'why': 'Also about collaborating objects, for one-to-many instead of one chosen algorithm.'},
        {'slug': 'undo-redo-commands', 'why': 'Also about turning behaviour into objects you can pass around.'},
    ],
    statement=r'''Checkout must price a basket in different ways without a growing `if discount == ...`. Write the **strategies** and the class that uses them. All money is whole cents.

Every strategy has `apply(subtotal, qty)` and returns the total to pay (a whole number):

- `NoDiscount()`: returns `subtotal`.
- `PercentOff(percent)`: `percent` is a whole number from 0 to 100, otherwise `ValueError`. Discount is `subtotal * percent // 100` (rounded **down**, so the customer pays the rounding), and the total is `subtotal - discount`.
- `AmountOff(cents)`: `cents` is a whole number of at least 0, otherwise `ValueError`. Returns `subtotal - cents`, but never less than 0.
- `BulkPercent(min_qty, percent)`: `min_qty` is a whole number of at least 1 and `percent` follows the `PercentOff` rule (otherwise `ValueError`). When `qty >= min_qty` it behaves like `PercentOff(percent)`; otherwise it returns `subtotal`.

`Pricer(strategy)` holds one strategy (`None` raises `ValueError`):

- `total(unit_cents, qty)`: `unit_cents` a whole number of at least 0, `qty` a whole number of at least 1 (a `bool` is not a number), otherwise `ValueError`. Returns `strategy.apply(unit_cents * qty, qty)`.
- `set_strategy(strategy)` swaps it (`None` raises `ValueError`).
- `Pricer` must not mention any strategy class: it only calls `apply`.

**Examples**

```python
pricer = Pricer(NoDiscount())
pricer.total(1000, 3)                     # 3000
pricer.set_strategy(BulkPercent(3, 10))
pricer.total(1000, 3)                     # 2700
```''',
    starter=r'''class NoDiscount:
    def apply(self, subtotal, qty):
        ...


class PercentOff:
    def __init__(self, percent):
        ...

    def apply(self, subtotal, qty):
        ...


class AmountOff:
    def __init__(self, cents):
        ...

    def apply(self, subtotal, qty):
        ...


class BulkPercent:
    def __init__(self, min_qty, percent):
        ...

    def apply(self, subtotal, qty):
        ...


class Pricer:
    def __init__(self, strategy):
        ...

    def set_strategy(self, strategy):
        ...

    def total(self, unit_cents, qty):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert NoDiscount().apply(1234, 5) == 1234
assert PercentOff(10).apply(3000, 3) == 2700
assert PercentOff(0).apply(999, 1) == 999 and PercentOff(100).apply(999, 1) == 0
assert PercentOff(15).apply(999, 1) == 999 - 149 and PercentOff(33).apply(100, 1) == 67
assert PercentOff(50).apply(1, 1) == 1 and PercentOff(50).apply(0, 1) == 0
for bad in (-1, 101, 5.5, True, "10", None):
    assert raises(ValueError, PercentOff, bad)
assert AmountOff(500).apply(3000, 3) == 2500 and AmountOff(500).apply(500, 1) == 0 and AmountOff(500).apply(100, 1) == 0
assert AmountOff(0).apply(700, 1) == 700
for bad in (-1, 2.5, True, "5", None):
    assert raises(ValueError, AmountOff, bad)
bulk = BulkPercent(3, 10)
assert bulk.apply(3000, 3) == 2700 and bulk.apply(2000, 2) == 2000 and bulk.apply(5000, 5) == 4500
assert BulkPercent(1, 20).apply(1000, 1) == 800
for bad in ((0, 10), (-1, 10), (1.5, 10), (True, 10), (3, -1), (3, 101), (3, 2.5), (None, 10)):
    assert raises(ValueError, BulkPercent, *bad)
pricer = Pricer(NoDiscount())
assert pricer.total(1000, 3) == 3000 and pricer.total(0, 4) == 0
pricer.set_strategy(BulkPercent(3, 10))
assert pricer.total(1000, 3) == 2700 and pricer.total(1000, 2) == 2000
pricer.set_strategy(AmountOff(500))
assert pricer.total(1000, 3) == 2500
pricer.set_strategy(PercentOff(25))
assert pricer.total(1000, 4) == 3000
class Doubler:
    def apply(self, subtotal, qty):
        return subtotal * 2
pricer.set_strategy(Doubler())
assert pricer.total(10, 3) == 60
class Recorder:
    def __init__(self):
        self.seen = []
    def apply(self, subtotal, qty):
        self.seen.append((subtotal, qty))
        return 1
rec = Recorder()
assert Pricer(rec).total(250, 4) == 1 and rec.seen == [(1000, 4)]
assert raises(ValueError, Pricer, None) and raises(ValueError, pricer.set_strategy, None)
for bad in ((-1, 1), (1.5, 1), (True, 1), ("5", 1), (100, 0), (100, -2), (100, 1.5), (100, True), (100, None)):
    assert raises(ValueError, pricer.total, *bad)
assert rec.seen == [(1000, 4)]
keep = Pricer(NoDiscount())
assert raises(ValueError, keep.set_strategy, None) and keep.total(10, 2) == 20''',
    solution=r'''class NoDiscount:
    def apply(self, subtotal, qty):
        return subtotal


class PercentOff:
    def __init__(self, percent):
        if type(percent) is not int or not 0 <= percent <= 100:
            raise ValueError("percent must be a whole number from 0 to 100")
        self._percent = percent

    def apply(self, subtotal, qty):
        return subtotal - subtotal * self._percent // 100


class AmountOff:
    def __init__(self, cents):
        if type(cents) is not int or cents < 0:
            raise ValueError("cents must be a whole number of at least 0")
        self._cents = cents

    def apply(self, subtotal, qty):
        return max(0, subtotal - self._cents)


class BulkPercent:
    def __init__(self, min_qty, percent):
        if type(min_qty) is not int or min_qty < 1:
            raise ValueError("min_qty must be a whole number of at least 1")
        self._min_qty = min_qty
        self._inner = PercentOff(percent)

    def apply(self, subtotal, qty):
        if qty >= self._min_qty:
            return self._inner.apply(subtotal, qty)
        return subtotal


class Pricer:
    def __init__(self, strategy):
        if strategy is None:
            raise ValueError("a pricing strategy is required")
        self._strategy = strategy

    def set_strategy(self, strategy):
        if strategy is None:
            raise ValueError("a pricing strategy is required")
        self._strategy = strategy

    def total(self, unit_cents, qty):
        if type(unit_cents) is not int or unit_cents < 0:
            raise ValueError("unit_cents must be a whole number of at least 0")
        if type(qty) is not int or qty < 1:
            raise ValueError("qty must be a whole number of at least 1")
        return self._strategy.apply(unit_cents * qty, qty)''',
    explanation=r'''Each pricing rule is a class with one method, and `Pricer` only ever calls `apply`. Adding a rule (a loyalty tier, a coupon) is a **new class**; `Pricer` is closed for modification and open for extension. The test with `Doubler` and `Recorder` is the proof: they are not in the solution at all, yet `Pricer` works with them.

`BulkPercent` **reuses** `PercentOff` instead of repeating the formula, so the rounding rule exists once (DRY from [05](../05-core-design-principles/README.md)). The percent rounds **down** on purpose: `subtotal * percent // 100` is a whole-number floor, so the rule never produces half a cent and the shop never gives away a cent it did not mean to. The strategy is chosen by the **caller** (`set_strategy`), which is the difference from State, where the object moves itself between behaviours.''',
    hints=[
        r'''Give every strategy the same method `apply(subtotal, qty)`; `Pricer` just forwards to it.''',
        r'''`PercentOff`: `subtotal - subtotal * percent // 100`. Let `BulkPercent` hold a `PercentOff` instead of copying the formula.''',
        r'''`AmountOff` must never return less than 0.''',
    ],
),
P(
    slug='price-feed-observer', title='Price Feed (Observer)', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a feed that notifies many listeners, lets one unsubscribe while being notified, and does not let one bad listener starve the rest.',
    related=[
        {'slug': 'pricing-strategies', 'why': 'Also about behaviour behind a small interface, but one chosen algorithm instead of many listeners.'},
        {'slug': 'undo-redo-commands', 'why': 'Also about holding callables and running them later.'},
    ],
    statement=r'''A market feed must tell every listener about every price, with three real-world safeguards. Write `PriceFeed`:

- `subscribe(fn)`: `fn` must be callable (otherwise `ValueError`). Returns an **unsubscribe handle**, a function with no arguments. Calling the handle removes **that subscription** only, and calling it again does nothing.
- Subscribing the same function twice makes **two subscriptions** (it is called twice per publish); each handle removes only its own.
- `publish(symbol, cents)` calls `fn(symbol, cents)` for every subscription **in subscription order** and returns a list of the exceptions that listeners raised (in order, empty if none).
  - It notifies a **snapshot**: a listener that unsubscribes itself (or another) during the notification does not skip anybody in the current publish, and a listener subscribed *during* a publish is first called on the **next** publish.
  - One listener raising must not stop the others.
- `count()` returns the number of current subscriptions.

**Examples**

```python
feed = PriceFeed()
seen = []
unsubscribe = feed.subscribe(lambda s, c: seen.append((s, c)))
feed.publish("ACME", 1000)       # []
unsubscribe()
feed.publish("ACME", 1010)       # [], and seen still has one entry
```''',
    starter=r'''class PriceFeed:
    def __init__(self):
        ...

    def subscribe(self, fn):
        ...

    def publish(self, symbol, cents):
        ...

    def count(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

feed = PriceFeed()
assert feed.count() == 0 and feed.publish("ACME", 1) == []
seen = []
off = feed.subscribe(lambda s, c: seen.append((s, c)))
assert callable(off) and feed.count() == 1
assert feed.publish("ACME", 1000) == [] and seen == [("ACME", 1000)]
off()
assert feed.count() == 0 and feed.publish("ACME", 1010) == [] and seen == [("ACME", 1000)]
off()
assert feed.count() == 0
for bad in (None, 5, "fn", [1]):
    assert raises(ValueError, feed.subscribe, bad)
order = []
feed = PriceFeed()
feed.subscribe(lambda s, c: order.append("a"))
feed.subscribe(lambda s, c: order.append("b"))
feed.subscribe(lambda s, c: order.append("c"))
feed.publish("X", 1)
assert order == ["a", "b", "c"]
feed = PriceFeed()
got = []
def boom(s, c):
    raise RuntimeError("bad listener")
feed.subscribe(lambda s, c: got.append("first"))
feed.subscribe(boom)
feed.subscribe(lambda s, c: got.append("last"))
errors = feed.publish("X", 1)
assert got == ["first", "last"] and len(errors) == 1 and isinstance(errors[0], RuntimeError) and str(errors[0]) == "bad listener"
errors = feed.publish("X", 2)
assert got == ["first", "last", "first", "last"] and len(errors) == 1
feed = PriceFeed()
two = []
def zero(s, c):
    1 / 0
def key(s, c):
    {}["x"]
feed.subscribe(zero)
feed.subscribe(key)
errors = feed.publish("X", 1)
assert [type(e) for e in errors] == [ZeroDivisionError, KeyError]
feed = PriceFeed()
calls = []
handle = []
def once(s, c):
    calls.append(("once", c))
    handle[0]()
handle.append(feed.subscribe(once))
feed.subscribe(lambda s, c: calls.append(("after", c)))
feed.publish("X", 1)
feed.publish("X", 2)
assert calls == [("once", 1), ("after", 1), ("after", 2)] and feed.count() == 1
feed = PriceFeed()
log = []
handles = {}
def kill_next(s, c):
    log.append("kill")
    handles["b"]()
handles["a"] = feed.subscribe(kill_next)
handles["b"] = feed.subscribe(lambda s, c: log.append("b"))
feed.publish("X", 1)
assert log == ["kill", "b"]
feed.publish("X", 2)
assert log == ["kill", "b", "kill"]
feed = PriceFeed()
late = []
def adder(s, c):
    late.append("adder")
    feed.subscribe(lambda s2, c2: late.append("late"))
feed.subscribe(adder)
feed.publish("X", 1)
assert late == ["adder"] and feed.count() == 2
feed.publish("X", 2)
assert late == ["adder", "adder", "late"] and feed.count() == 3
feed = PriceFeed()
hits = []
def listener(s, c):
    hits.append(c)
h1 = feed.subscribe(listener)
h2 = feed.subscribe(listener)
assert feed.count() == 2
feed.publish("X", 7)
assert hits == [7, 7]
h1()
assert feed.count() == 1
feed.publish("X", 8)
assert hits == [7, 7, 8]
h1()
assert feed.count() == 1
h2()
assert feed.count() == 0
other = PriceFeed()
other_seen = []
other.subscribe(lambda s, c: other_seen.append(c))
feed.publish("X", 9)
assert other_seen == []''',
    solution=r'''class PriceFeed:
    def __init__(self):
        self._subs = []
        self._next_id = 0

    def subscribe(self, fn):
        if not callable(fn):
            raise ValueError("a listener must be callable")
        token = self._next_id
        self._next_id += 1
        self._subs.append((token, fn))

        def unsubscribe():
            self._subs = [(t, f) for (t, f) in self._subs if t != token]

        return unsubscribe

    def publish(self, symbol, cents):
        snapshot = list(self._subs)
        errors = []
        for _, fn in snapshot:
            try:
                fn(symbol, cents)
            except Exception as e:
                errors.append(e)
        return errors

    def count(self):
        return len(self._subs)''',
    explanation=r'''Three safeguards, each one a real production bug. **A snapshot** (`list(self._subs)`) is what `publish` iterates, so a listener that unsubscribes during the loop cannot make the loop skip its neighbour, and a listener added during a publish waits for the next one. **Isolation** (`try/except` around each call) means one broken dashboard cannot stop the risk engine from seeing the price; the errors are returned, so nothing is hidden. And a **handle with its own token** removes exactly one subscription, so subscribing the same function twice and unsubscribing once leaves one, instead of removing both by accident.

Returning the unsubscribe handle from `subscribe` is the API-level cure for the lapsed-listener leak: whoever subscribes holds the means to stop, so a closed tab can detach itself.''',
    hints=[
        r'''Keep `(token, fn)` pairs. The handle removes by token, so two subscriptions of the same function stay independent.''',
        r'''Iterate over `list(self._subs)`, not `self._subs`, so changes during the loop do not affect the current publish.''',
        r'''Wrap each call in `try/except Exception` and collect the exceptions to return.''',
    ],
),
P(
    slug='undo-redo-commands', title='Undo and Redo Commands', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write insert and delete commands over a text document, and a history with undo and redo that never records a failed command.',
    related=[
        {'slug': 'pricing-strategies', 'why': 'Also about behaviour as a small object with one method.'},
        {'slug': 'price-feed-observer', 'why': 'Also about passing behaviour around and calling it later.'},
    ],
    statement=r'''An editor must undo and redo. Make each edit an **object** that knows how to reverse itself. Write:

- `Document(text="")`: `text` is a read-only property. `insert(pos, s)` puts `s` at `pos` (`0 <= pos <= len(text)`, otherwise `ValueError`). `delete(pos, n)` removes `n` characters starting at `pos` (`n >= 1`, `0 <= pos` and `pos + n <= len(text)`, otherwise `ValueError`) and **returns the removed text**. Positions and counts are whole numbers (a `bool` is not one) and `s` must be a non-empty string, otherwise `ValueError`.
- `InsertCommand(doc, pos, text)`: `execute()` inserts, `undo()` removes exactly what it inserted.
- `DeleteCommand(doc, pos, length)`: `execute()` deletes and **remembers the removed text**; `undo()` puts that text back at `pos`.
- `History()`:
  - `run(cmd)` executes the command and records it. If `execute()` raises, the error passes through and **nothing is recorded**. A new command **clears the redo list**.
  - `undo()` reverses the most recent command, moves it to the redo list, and returns `True`; with nothing to undo it returns `False`.
  - `redo()` executes the most recently undone command again and returns `True`; with nothing to redo it returns `False`.

**Examples**

```python
doc, history = Document("hello"), History()
history.run(InsertCommand(doc, 5, " world"))     # doc.text == 'hello world'
history.run(DeleteCommand(doc, 0, 6))            # doc.text == 'world'
history.undo()                                   # doc.text == 'hello world'
history.redo()                                   # doc.text == 'world'
```''',
    starter=r'''class Document:
    def __init__(self, text=""):
        ...

    @property
    def text(self):
        ...

    def insert(self, pos, s):
        ...

    def delete(self, pos, n):
        ...


class InsertCommand:
    def __init__(self, doc, pos, text):
        ...

    def execute(self):
        ...

    def undo(self):
        ...


class DeleteCommand:
    def __init__(self, doc, pos, length):
        ...

    def execute(self):
        ...

    def undo(self):
        ...


class History:
    def __init__(self):
        ...

    def run(self, cmd):
        ...

    def undo(self):
        ...

    def redo(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

doc = Document("hello")
assert doc.text == "hello" and Document().text == ""
assert raises(AttributeError, setattr, doc, "text", "x")
doc.insert(5, " world")
assert doc.text == "hello world"
doc.insert(0, ">")
assert doc.text == ">hello world"
assert doc.delete(0, 1) == ">" and doc.text == "hello world"
assert doc.delete(5, 6) == " world" and doc.text == "hello"
assert doc.delete(0, 5) == "hello" and doc.text == ""
d = Document("abc")
for pos, s in ((-1, "x"), (4, "x"), (1.5, "x"), (True, "x"), (0, ""), (0, 5), (0, None)):
    assert raises(ValueError, d.insert, pos, s)
for pos, n in ((-1, 1), (0, 0), (0, 4), (3, 1), (2, 2), (0.5, 1), (0, 1.5), (True, 1), (0, True)):
    assert raises(ValueError, d.delete, pos, n)
assert d.text == "abc"
doc, h = Document("hello"), History()
assert h.undo() is False and h.redo() is False
h.run(InsertCommand(doc, 5, " world"))
assert doc.text == "hello world"
h.run(DeleteCommand(doc, 0, 6))
assert doc.text == "world"
assert h.undo() is True and doc.text == "hello world"
assert h.undo() is True and doc.text == "hello"
assert h.undo() is False and doc.text == "hello"
assert h.redo() is True and doc.text == "hello world"
assert h.redo() is True and doc.text == "world"
assert h.redo() is False and doc.text == "world"
assert h.undo() is True and h.undo() is True and doc.text == "hello"
h.run(InsertCommand(doc, 0, "!"))
assert doc.text == "!hello" and h.redo() is False
assert h.undo() is True and doc.text == "hello" and h.undo() is False
doc, h = Document("abcdef"), History()
h.run(DeleteCommand(doc, 1, 3))
assert doc.text == "aef"
h.run(DeleteCommand(doc, 0, 1))
assert doc.text == "ef"
h.undo()
assert doc.text == "aef"
h.undo()
assert doc.text == "abcdef"
h.redo()
h.redo()
assert doc.text == "ef"
doc, h = Document("abc"), History()
h.run(InsertCommand(doc, 1, "XY"))
assert raises(ValueError, h.run, DeleteCommand(doc, 0, 99))
assert doc.text == "aXYbc"
assert h.undo() is True and doc.text == "abc" and h.undo() is False
doc, h = Document("abc"), History()
assert raises(ValueError, h.run, InsertCommand(doc, 9, "x"))
assert h.undo() is False and doc.text == "abc"
doc, h = Document("one two"), History()
h.run(DeleteCommand(doc, 3, 4))
assert doc.text == "one"
h.undo()
assert doc.text == "one two"
h.run(InsertCommand(doc, 0, "> "))
assert doc.text == "> one two"
h.undo()
assert doc.text == "one two" and h.redo() is True and doc.text == "> one two"
a, b = Document("aa"), Document("bb")
ha, hb = History(), History()
ha.run(InsertCommand(a, 0, "1"))
hb.run(InsertCommand(b, 2, "2"))
ha.undo()
assert a.text == "aa" and b.text == "bb2"''',
    solution=r'''class Document:
    def __init__(self, text=""):
        self._text = text

    @property
    def text(self):
        return self._text

    def insert(self, pos, s):
        if type(pos) is not int or not 0 <= pos <= len(self._text):
            raise ValueError("pos is outside the document")
        if type(s) is not str or not s:
            raise ValueError("text must be a non-empty string")
        self._text = self._text[:pos] + s + self._text[pos:]

    def delete(self, pos, n):
        if type(pos) is not int or type(n) is not int or n < 1 or pos < 0 or pos + n > len(self._text):
            raise ValueError("the range is outside the document")
        removed = self._text[pos:pos + n]
        self._text = self._text[:pos] + self._text[pos + n:]
        return removed


class InsertCommand:
    def __init__(self, doc, pos, text):
        self._doc, self._pos, self._text = doc, pos, text

    def execute(self):
        self._doc.insert(self._pos, self._text)

    def undo(self):
        self._doc.delete(self._pos, len(self._text))


class DeleteCommand:
    def __init__(self, doc, pos, length):
        self._doc, self._pos, self._length = doc, pos, length
        self._removed = None

    def execute(self):
        self._removed = self._doc.delete(self._pos, self._length)

    def undo(self):
        self._doc.insert(self._pos, self._removed)


class History:
    def __init__(self):
        self._undo = []
        self._redo = []

    def run(self, cmd):
        cmd.execute()
        self._undo.append(cmd)
        self._redo.clear()

    def undo(self):
        if not self._undo:
            return False
        cmd = self._undo.pop()
        cmd.undo()
        self._redo.append(cmd)
        return True

    def redo(self):
        if not self._redo:
            return False
        cmd = self._redo.pop()
        cmd.execute()
        self._undo.append(cmd)
        return True''',
    explanation=r'''An edit becomes an object with `execute` and `undo`, so history is just two lists of those objects. The important design point is **who remembers what**. `InsertCommand` already knows what it inserted, so its undo is "delete that many characters". `DeleteCommand` does not know what it will remove until it runs, so `execute` **stores the removed text** and `undo` puts it back. Undo reverses what `execute` *actually did*, not what was asked.

Two history rules prevent real bugs. `run` calls `execute()` **first** and records afterwards, so a command that raises (`DeleteCommand(doc, 0, 99)`) is never in the history and cannot be undone by mistake. And a new `run` **clears the redo list**: after you undo and then type something new, "redo" would replay an edit onto a document that has moved on.''',
    hints=[
        r'''`History` keeps two lists: commands that can be undone and commands that can be redone.''',
        r'''Call `cmd.execute()` before appending, so a failing command is never recorded.''',
        r'''`DeleteCommand.execute` must store what `doc.delete` returned; `undo` re-inserts exactly that.''',
    ],
),
]
