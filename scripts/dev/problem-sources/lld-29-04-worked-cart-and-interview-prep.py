# LLD 29.4 (Worked cart, wallet mini-project, interview prep): a cart that closes at checkout, the wallet mini-project with a daily limit and a freeze, and an account that applies a whole batch of operations or none.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-29-04-worked-cart-and-interview-prep.py
LECTURE = 'lld/29-oop-pillar-1-encapsulation/04-worked-cart-and-interview-prep/README.md'

PROBLEMS = [
P(
    slug='enc-cart-checkout-closes', title='Worked Example: A Cart That Closes at Checkout', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Lines are immutable values, the total is computed, history cannot be edited from outside, and after checkout nothing may change.',
    related=[
        {'slug': 'lld-shopping-cart', 'why': 'Another cart with its own set of rules.'},
        {'slug': 'order-with-lines', 'why': 'Exposing lines without exposing the container.'},
    ],
    statement=r'''Write `LineItem`, `CartClosed` and `Cart`.

- `LineItem(sku, qty, unit_cents)` is a **frozen dataclass** (no changes after creation, equal by value) with a computed property `total_cents` (`qty * unit_cents`).
- `CartClosed` is an exception class (a subclass of `Exception`).
- `Cart()` starts empty and open.
  - `add(sku, qty, unit_cents)`: `sku` a non-blank `str` (stored `strip()`-ed), `qty` an `int` `>= 1`, `unit_cents` an `int` `>= 0`; no `bool`; else `ValueError`. Adding a `sku` that is already in the cart **merges** the quantity, but only if the price is the same, else `ValueError`. History gets `"add SKU xQTY"` (for example `"add pen x2"`, using the qty of *this* call).
  - `remove(sku, qty=None)`: an unknown `sku` raises `KeyError`. With `qty=None` the whole line goes (history `"remove SKU"`). With an `int` `qty >= 1` (else `ValueError`, no `bool`) that many units go; more than the line holds raises `ValueError`; removing all of them removes the line (history `"remove SKU xQTY"`).
  - `checkout()`: raises `ValueError` for an empty cart; otherwise **closes** the cart, adds `"checkout"` to the history and returns `lines()`.
  - After checkout, `add`, `remove` and `checkout` all raise `CartClosed` (this check comes first, even before argument checks).
- Queries: `total_cents` (a property, computed from the lines, never stored), `lines()` (a `tuple` of `LineItem`, in the order the skus were first added), `history()` (a `tuple` of strings) and `closed` (a read-only property).
- A call that fails changes **nothing**, including the history.

**Examples**

```python
c = Cart()
c.add("pen", 2, 150)
c.add("pen", 1, 150)
c.lines()          # (LineItem(sku='pen', qty=3, unit_cents=150),)
c.total_cents      # 450
```''',
    starter=r'''class LineItem:
    ...


class CartClosed(Exception):
    ...


class Cart:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

c = Cart()
assert c.lines() == () and c.history() == () and c.total_cents == 0 and c.closed is False
c.add("pen", 2, 150)
c.add("pen", 1, 150)
assert c.lines() == (LineItem("pen", 3, 150),) and c.total_cents == 450
c.add("ink", 1, 0)
c.add(" cap ", 4, 25)
assert c.lines() == (LineItem("pen", 3, 150), LineItem("ink", 1, 0), LineItem("cap", 4, 25)) and c.total_cents == 550
assert c.history() == ("add pen x2", "add pen x1", "add ink x1", "add cap x4")
line = c.lines()[0]
assert line.total_cents == 450 and line.sku == "pen" and line.qty == 3 and line.unit_cents == 150
assert raises(AttributeError, setattr, line, "qty", 99) and c.lines()[0].qty == 3
assert LineItem("a", 1, 2) == LineItem("a", 1, 2) and hash(LineItem("a", 1, 2)) == hash(LineItem("a", 1, 2)) and LineItem("a", 1, 2) != LineItem("a", 2, 2)
assert isinstance(c.lines(), tuple) and isinstance(c.history(), tuple)
assert raises(AttributeError, setattr, c, "total_cents", 1) and raises(AttributeError, setattr, c, "closed", True)
before_lines, before_history = c.lines(), c.history()
for bad in (("", 1, 1), ("  ", 1, 1), (5, 1, 1), (None, 1, 1), ("x", 0, 1), ("x", -1, 1), ("x", 1.5, 1), ("x", True, 1), ("x", "1", 1),
            ("x", 1, -1), ("x", 1, 1.5), ("x", 1, True), ("x", 1, None), ("pen", 1, 151), ("pen", 1, 149)):
    assert raises(ValueError, c.add, *bad), bad
assert c.lines() == before_lines and c.history() == before_history
c.remove("ink")
assert c.lines() == (LineItem("pen", 3, 150), LineItem("cap", 4, 25)) and c.history()[-1] == "remove ink"
c.remove("pen", 1)
assert c.lines()[0] == LineItem("pen", 2, 150) and c.history()[-1] == "remove pen x1"
c.remove("cap", 4)
assert c.lines() == (LineItem("pen", 2, 150),) and c.history()[-1] == "remove cap x4"
assert raises(KeyError, c.remove, "ghost") and raises(KeyError, c.remove, "cap") and raises(KeyError, c.remove, "ghost", 1)
before_lines, before_history = c.lines(), c.history()
for bad in (3, 0, -1, 1.5, "1", True):
    assert raises(ValueError, c.remove, "pen", bad), bad
assert c.lines() == before_lines and c.history() == before_history
c.add("cap", 1, 99)
assert c.lines() == (LineItem("pen", 2, 150), LineItem("cap", 1, 99))
c.remove("pen")
c.add("pen", 1, 10)
assert c.lines() == (LineItem("cap", 1, 99), LineItem("pen", 1, 10))
single = Cart()
single.add("t", 1, 5)
for bad in (True, 1.0, "1", 0):
    assert raises(ValueError, single.remove, "t", bad), bad
assert single.lines() == (LineItem("t", 1, 5),) and single.history() == ("add t x1",)
assert raises(ValueError, Cart().checkout) and Cart().closed is False
e = Cart()
assert raises(ValueError, e.checkout) and e.closed is False and e.history() == ()
e.add("a", 1, 100)
done = e.checkout()
assert done == (LineItem("a", 1, 100),) and e.closed is True and e.history() == ("add a x1", "checkout") and e.total_cents == 100
assert raises(CartClosed, e.add, "b", 1, 1) and raises(CartClosed, e.remove, "a") and raises(CartClosed, e.checkout)
assert raises(CartClosed, e.add, "", 0, -1) and raises(CartClosed, e.remove, "ghost")
assert e.lines() == (LineItem("a", 1, 100),) and e.history() == ("add a x1", "checkout") and e.total_cents == 100
assert issubclass(CartClosed, Exception) and not issubclass(CartClosed, ValueError)
x, y = Cart(), Cart()
x.add("a", 1, 1)
assert y.lines() == () and y.history() == ()''',
    solution=r'''from dataclasses import dataclass


class CartClosed(Exception):
    pass


@dataclass(frozen=True)
class LineItem:
    sku: str
    qty: int
    unit_cents: int

    @property
    def total_cents(self):
        return self.qty * self.unit_cents


def _whole(value, minimum):
    return type(value) is int and value >= minimum


class Cart:
    def __init__(self):
        self._lines = {}
        self._events = []
        self._closed = False

    @property
    def closed(self):
        return self._closed

    def _require_open(self):
        if self._closed:
            raise CartClosed("cart is closed")

    def add(self, sku, qty, unit_cents):
        self._require_open()
        if not isinstance(sku, str) or not sku.strip():
            raise ValueError("sku is required")
        sku = sku.strip()
        if not _whole(qty, 1):
            raise ValueError("qty must be a whole number, 1 or more")
        if not _whole(unit_cents, 0):
            raise ValueError("unit_cents must be a whole number, 0 or more")
        existing = self._lines.get(sku)
        if existing is not None and existing.unit_cents != unit_cents:
            raise ValueError("price differs from the existing line")
        total = qty + (existing.qty if existing else 0)
        self._lines[sku] = LineItem(sku, total, unit_cents)
        self._events.append(f"add {sku} x{qty}")

    def remove(self, sku, qty=None):
        self._require_open()
        if sku not in self._lines:
            raise KeyError(sku)
        line = self._lines[sku]
        if qty is None or qty == line.qty and _whole(qty, 1):
            del self._lines[sku]
            self._events.append(f"remove {sku}" if qty is None else f"remove {sku} x{qty}")
            return
        if not _whole(qty, 1):
            raise ValueError("qty must be a whole number, 1 or more")
        if qty > line.qty:
            raise ValueError("cannot remove more than the line holds")
        self._lines[sku] = LineItem(sku, line.qty - qty, line.unit_cents)
        self._events.append(f"remove {sku} x{qty}")

    def checkout(self):
        self._require_open()
        if not self._lines:
            raise ValueError("cannot check out an empty cart")
        self._closed = True
        self._events.append("checkout")
        return self.lines()

    @property
    def total_cents(self):
        return sum(line.total_cents for line in self._lines.values())

    def lines(self):
        return tuple(self._lines.values())

    def history(self):
        return tuple(self._events)''',
    explanation=r'''Every rule from the lesson's invariant list is in one place. `LineItem` is a frozen dataclass, so the tuples that `lines()` returns hold values nobody can change, and returning `tuple(...)` of them means a caller cannot reach the dict. `total_cents` is **computed** from the lines on every read, so it cannot drift from them (a stored total would need updating in `add`, `remove` and merges). `closed` is read-only and only `checkout()` can set it.

The order of checks is the other lesson: `_require_open()` comes first, so a closed cart says `CartClosed` even for bad arguments, and then each method validates everything before it changes anything, so a failed call leaves lines and history alone (the tests compare both after a long list of bad calls). In `remove`, a `KeyError` for an unknown sku is checked before the quantity, and removing exactly the whole quantity deletes the line instead of leaving a line with `qty == 0`, which would break the "every line has `qty >= 1`" rule.''',
    hints=[
        r'''Use `@dataclass(frozen=True)` for `LineItem`, keep lines in a dict by sku, and return `tuple(self._lines.values())`.''',
        r'''Call a small `_require_open()` first in every command, and validate before you change anything.''',
        r'''In `remove`, deleting the line when the whole quantity goes keeps the rule `qty >= 1` for every line.''',
    ],
),
P(
    slug='enc-wallet-daily-limit', title='Mini-Project: A Wallet With a Daily Limit and a Freeze', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='The lesson\'s wallet that no outside code can corrupt: validated amounts, a spend limit per day, freeze and unfreeze, immutable history entries, and an invariant that always holds.',
    related=[
        {'slug': 'oop-wallet-encapsulation', 'why': 'The smaller wallet to start from.'},
        {'slug': 'lld-bank-account', 'why': 'Overdraft and freeze on a bank account.'},
    ],
    statement=r'''Write `Entry`, `WalletFrozen` and `Wallet`.

- `Entry(kind, cents, day)` is a **frozen dataclass**: `kind` is `"deposit"` or `"spend"`, `cents` the amount, `day` a string (`""` for deposits).
- `WalletFrozen` is an exception class (a subclass of `Exception`, not of `ValueError`).
- `Wallet(owner, opening_cents=0, limit_cents=50000)`:
  - `owner` is a non-blank `str` (stored stripped); `opening_cents` an `int` `>= 0`; `limit_cents` an `int` `>= 1`; no `bool`; else `ValueError`.
  - An opening balance above zero is recorded as the first history entry, a deposit with day `""`.
- `owner`, `balance_cents`, `limit_cents` and `frozen` are **read-only** properties.
- `deposit(cents)`: `cents` an `int` `>= 1` (no `bool`), else `ValueError`.
- `spend(cents, day)`: `cents` as above; `day` a non-blank `str` (stored stripped), else `ValueError`. A spend larger than the balance raises `ValueError("insufficient funds")`. A spend that would take the total spent **on that day** above `limit_cents` raises `ValueError("daily limit")`. (Insufficient funds is checked first.) The limit is for each day separately.
- `spent_on(day)` returns the total spent on that day (`0` if none).
- `freeze()` and `unfreeze()` switch a flag. While frozen, `deposit` and `spend` raise `WalletFrozen`; this check comes **before** any argument check.
- `history()` returns a `tuple` of `Entry` objects, in order; it cannot be used to change the wallet.
- **Invariant:** `balance_cents` equals the sum of the deposits minus the sum of the spends, always. A failed call changes nothing.

**Examples**

```python
w = Wallet("Asha", 1000)
w.deposit(500)
w.spend(300, "mon")
w.balance_cents      # 1200
```''',
    starter=r'''class Entry:
    ...


class WalletFrozen(Exception):
    ...


class Wallet:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def message(call, *args):
    try:
        call(*args)
    except ValueError as error:
        return str(error)
    return None

w = Wallet("Asha", 1000)
assert w.owner == "Asha" and w.balance_cents == 1000 and w.limit_cents == 50000 and w.frozen is False
w.deposit(500)
w.spend(300, "mon")
assert w.balance_cents == 1200
h = w.history()
assert isinstance(h, tuple) and len(h) == 3
assert (h[0].kind, h[0].cents, h[0].day) == ("deposit", 1000, "") and (h[1].kind, h[1].cents, h[1].day) == ("deposit", 500, "") and (h[2].kind, h[2].cents, h[2].day) == ("spend", 300, "mon")
assert raises(AttributeError, setattr, h[0], "cents", 1) and h[0].cents == 1000
assert Entry("spend", 5, "mon") == Entry("spend", 5, "mon") and Entry("spend", 5, "mon") != Entry("spend", 6, "mon")
assert Wallet("Bo").history() == () and Wallet("Bo").balance_cents == 0 and Wallet("Bo", 0).history() == ()
assert Wallet(" Bo ").owner == "Bo"
for bad in (0, -5, 2.5, True, "5", None):
    assert raises(ValueError, w.deposit, bad), bad
    assert raises(ValueError, w.spend, bad, "mon"), bad
assert w.balance_cents == 1200 and len(w.history()) == 3
for bad in ("", "  ", 5, None):
    assert raises(ValueError, w.spend, 1, bad), bad
assert w.balance_cents == 1200 and len(w.history()) == 3
assert message(w.spend, 5000, "tue") == "insufficient funds" and w.balance_cents == 1200
assert w.spend(1200, "tue") is None and w.balance_cents == 0
assert message(w.spend, 1, "tue") == "insufficient funds"
d = Wallet("D", 200000, limit_cents=1000)
d.spend(600, "mon")
assert d.spent_on("mon") == 600 and d.spent_on("tue") == 0
assert message(d.spend, 401, "mon") == "daily limit" and d.balance_cents == 199400 and d.spent_on("mon") == 600
d.spend(400, "mon")
assert d.spent_on("mon") == 1000 and message(d.spend, 1, "mon") == "daily limit"
d.spend(1000, " tue ")
assert d.spent_on("tue") == 1000 and d.balance_cents == 198000
d.deposit(5000)
assert message(d.spend, 1, "mon") == "daily limit" and d.balance_cents == 203000
low = Wallet("L", 10, limit_cents=5)
assert message(low.spend, 20, "mon") == "insufficient funds" and message(low.spend, 6, "mon") == "daily limit"
low.spend(5, "mon")
assert low.balance_cents == 5
w2 = Wallet("F", 100)
assert w2.freeze() is None and w2.frozen is True
assert raises(WalletFrozen, w2.deposit, 1) and raises(WalletFrozen, w2.spend, 1, "mon")
assert raises(WalletFrozen, w2.deposit, -5) and raises(WalletFrozen, w2.spend, 0, "")
assert w2.balance_cents == 100 and len(w2.history()) == 1
assert w2.unfreeze() is None and w2.frozen is False
w2.deposit(1)
assert w2.balance_cents == 101
assert issubclass(WalletFrozen, Exception) and not issubclass(WalletFrozen, ValueError)
for name in ("owner", "balance_cents", "limit_cents", "frozen"):
    assert raises(AttributeError, setattr, w2, name, 1), name
assert w2.balance_cents == 101
assert not hasattr(w2.history(), "append")
for bad in (("", 0), ("  ", 0), (5, 0), (None, 0), ("a", -1), ("a", 1.5), ("a", True), ("a", "5"), ("a", None)):
    assert raises(ValueError, Wallet, *bad), bad
for bad in (0, -1, 1.5, True, "9", None):
    assert raises(ValueError, Wallet, "a", 0, bad), bad
assert Wallet("a", 0, 1).limit_cents == 1
import random
rng = random.Random(11)
x = Wallet("R", 500, limit_cents=300)
deposits, spends = 500, 0
for step in range(400):
    kind = rng.choice(["deposit", "spend", "spend", "freeze"])
    n = rng.randint(1, 200)
    try:
        if kind == "deposit":
            x.deposit(n)
            deposits += n
        elif kind == "spend":
            x.spend(n, rng.choice(["mon", "tue", "wed"]))
            spends += n
        else:
            if x.frozen:
                x.unfreeze()
            else:
                x.freeze()
    except (ValueError, WalletFrozen):
        pass
    assert x.balance_cents == deposits - spends >= 0
    assert x.balance_cents == sum(e.cents if e.kind == "deposit" else -e.cents for e in x.history())
    assert all(x.spent_on(day) <= 300 for day in ("mon", "tue", "wed"))''',
    solution=r'''from dataclasses import dataclass


class WalletFrozen(Exception):
    pass


@dataclass(frozen=True)
class Entry:
    kind: str
    cents: int
    day: str


def _whole(value, minimum):
    return type(value) is int and value >= minimum


class Wallet:
    def __init__(self, owner, opening_cents=0, limit_cents=50000):
        if not isinstance(owner, str) or not owner.strip():
            raise ValueError("owner is required")
        if not _whole(opening_cents, 0):
            raise ValueError("opening_cents must be 0 or more")
        if not _whole(limit_cents, 1):
            raise ValueError("limit_cents must be 1 or more")
        self._owner = owner.strip()
        self._balance = opening_cents
        self._limit = limit_cents
        self._frozen = False
        self._entries = []
        if opening_cents > 0:
            self._entries.append(Entry("deposit", opening_cents, ""))

    @property
    def owner(self):
        return self._owner

    @property
    def balance_cents(self):
        return self._balance

    @property
    def limit_cents(self):
        return self._limit

    @property
    def frozen(self):
        return self._frozen

    def freeze(self):
        self._frozen = True

    def unfreeze(self):
        self._frozen = False

    def _require_active(self):
        if self._frozen:
            raise WalletFrozen("the wallet is frozen")

    def deposit(self, cents):
        self._require_active()
        if not _whole(cents, 1):
            raise ValueError("cents must be a whole number, 1 or more")
        self._balance += cents
        self._entries.append(Entry("deposit", cents, ""))

    def spend(self, cents, day):
        self._require_active()
        if not _whole(cents, 1):
            raise ValueError("cents must be a whole number, 1 or more")
        if not isinstance(day, str) or not day.strip():
            raise ValueError("day is required")
        day = day.strip()
        if cents > self._balance:
            raise ValueError("insufficient funds")
        if self.spent_on(day) + cents > self._limit:
            raise ValueError("daily limit")
        self._balance -= cents
        self._entries.append(Entry("spend", cents, day))

    def spent_on(self, day):
        return sum(e.cents for e in self._entries if e.kind == "spend" and e.day == day)

    def history(self):
        return tuple(self._entries)''',
    explanation=r'''The lesson's mini-project is a list of rules, and the way to meet all of them is **one door per change**. `deposit` and `spend` are the only code that touches `_balance` and `_entries`, and each follows the same order: frozen check, argument checks, business checks (insufficient funds, then the daily limit), and only then the change. That order is the contract: a frozen wallet says `WalletFrozen` even for a bad amount, and a failed call leaves balance and history exactly as they were.

The invariant `balance == deposits - spends` is easy to keep because the balance changes in exactly two lines, each paired with the `Entry` that explains it. The daily total is **computed** from the entries by `spent_on` instead of kept in a second counter, which cannot drift (the lesson's "stored duplicates" anti-pattern). `Entry` is a frozen dataclass and `history()` returns a tuple, so the history is read-only from outside. The random run at the end of the tests checks the invariant, the limit and the history sum after every one of 400 mixed operations.''',
    hints=[
        r'''Keep the balance and a list of `Entry` objects private; `deposit` and `spend` are the only code that changes them.''',
        r'''Check in this order: frozen, argument types, insufficient funds, daily limit; change state last.''',
        r'''Compute the day's total from the history in `spent_on` instead of storing a second number.''',
    ],
),
P(
    slug='enc-atomic-batch', title='Interview Q&A: A Batch That Applies Fully or Not at All', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Validate, then mutate, for a whole list of operations: replay them on the side first, so that one bad operation in the middle leaves the account and its history exactly as they were.',
    related=[
        {'slug': 'lld-kv-transactions', 'why': 'All-or-nothing changes to a store.'},
        {'slug': 'lld-bank-account', 'why': 'A guarded account to compare with.'},
    ],
    statement=r'''Write the class `Account`, whose `apply(ops)` changes the account **all at once or not at all**.

- `Account(opening=0)`: `opening` an `int` `>= 0` (no `bool`), else `ValueError`.
- `balance` and `history` are read-only properties. `history` is a `tuple` of the operations applied so far, each as a tuple `(kind, amount)`.
- `apply(ops)` takes an iterable of operations. An operation is a tuple `(kind, amount)` where `kind` is `"deposit"` or `"withdraw"` and `amount` is an `int` `>= 1` (no `bool`).
  - The operations are applied **in order**, and the balance may never go below zero at any step (`withdraw` takes money out at that point in the sequence).
  - If **every** operation is valid, all of them are applied (and added to the history) and the new balance is returned.
  - If any operation is invalid (not a 2-tuple, an unknown kind, a bad amount, or a withdrawal that would take the balance below zero at that step), raise `ValueError` whose message starts with `"op N: "` where `N` is the **position** of the first bad operation, counting from `0`. **Nothing** is applied, and `history` and `balance` stay exactly as they were.
  - `ops` is read **once**, so a generator works. An empty batch is valid and returns the balance.

**Examples**

```python
a = Account(100)
a.apply([("deposit", 50), ("withdraw", 120)])   # 30
a.apply([("withdraw", 10), ("withdraw", 50)])   # ValueError: op 1: ...
a.balance                                        # 30 (the first withdraw was not applied)
```''',
    starter=r'''class Account:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def failure(call, *args):
    try:
        call(*args)
    except ValueError as error:
        return str(error)
    return None

a = Account(100)
assert a.balance == 100 and a.history == ()
assert a.apply([("deposit", 50), ("withdraw", 120)]) == 30
assert a.balance == 30 and a.history == (("deposit", 50), ("withdraw", 120))
msg = failure(a.apply, [("withdraw", 10), ("withdraw", 50)])
assert msg is not None and msg.startswith("op 1: ")
assert a.balance == 30 and a.history == (("deposit", 50), ("withdraw", 120))
assert failure(a.apply, [("withdraw", 31)]).startswith("op 0: ") and a.balance == 30
assert a.apply([("withdraw", 30)]) == 0 and a.balance == 0
assert failure(a.apply, [("deposit", 5), ("deposit", 5), ("withdraw", 11)]).startswith("op 2: ") and a.balance == 0
assert a.apply([("deposit", 5), ("deposit", 5), ("withdraw", 10)]) == 0
assert len(a.history) == 6 and a.history[-1] == ("withdraw", 10)
b = Account(10)
assert b.apply([]) == 10 and b.apply(()) == 10 and b.history == ()
assert b.apply(iter([("deposit", 1)])) == 11
assert b.apply(op for op in [("deposit", 4), ("withdraw", 5)]) == 10
assert b.history == (("deposit", 1), ("deposit", 4), ("withdraw", 5))
c = Account(5)
assert c.apply([("withdraw", 5), ("deposit", 7), ("withdraw", 7)]) == 0
d = Account(0)
assert failure(d.apply, [("withdraw", 1)]).startswith("op 0: ")
assert failure(d.apply, [("deposit", 3), ("withdraw", 4)]).startswith("op 1: ") and d.balance == 0 and d.history == ()
bad_ops = [
    ("transfer", 5), ("Deposit", 5), (5, 5), (None, 5), ("deposit", 0), ("deposit", -1), ("deposit", 1.5), ("deposit", "5"), ("deposit", True), ("deposit", None),
    ("deposit",), ("deposit", 5, 6), (), "ab", ["deposit", 5], None, 5, {"deposit": 5},
]
for bad in bad_ops:
    e = Account(20)
    msg = failure(e.apply, [("deposit", 1), bad, ("deposit", 100)])
    assert msg is not None and msg.startswith("op 1: "), (bad, msg)
    assert e.balance == 20 and e.history == (), bad
    e2 = Account(20)
    assert failure(e2.apply, [bad]).startswith("op 0: "), bad
first_bad = Account(20)
assert failure(first_bad.apply, [("deposit", 1), ("oops", 1), ("withdraw", 999)]).startswith("op 1: ")
f = Account(1)
assert raises(AttributeError, setattr, f, "balance", 99) and raises(AttributeError, setattr, f, "history", ())
f.apply([("deposit", 1)])
h = f.history
assert isinstance(h, tuple) and h == (("deposit", 1),) and f.history == h
calls = []
def stream():
    for op in [("deposit", 5), ("withdraw", 1), ("withdraw", 100), ("deposit", 7)]:
        calls.append(op)
        yield op
g = Account(0)
assert failure(g.apply, stream()).startswith("op 2: ") and g.balance == 0 and g.history == ()
assert raises(ValueError, g.apply, [("withdraw", 100)])
for bad in (-1, 1.5, "5", None, True):
    assert raises(ValueError, Account, bad), bad
assert Account(0).balance == 0 and len(Account().history) == 0
m, n = Account(1), Account(2)
m.apply([("deposit", 9)])
assert n.balance == 2 and n.history == () and m.balance == 10''',
    solution=r'''def _bad(op):
    if not isinstance(op, tuple) or len(op) != 2:
        return "an operation must be a (kind, amount) tuple"
    kind, amount = op
    if kind not in ("deposit", "withdraw"):
        return f"unknown kind {kind!r}"
    if type(amount) is not int or amount < 1:
        return "amount must be a whole number, 1 or more"
    return None


class Account:
    def __init__(self, opening=0):
        if type(opening) is not int or opening < 0:
            raise ValueError("opening must be a whole number, 0 or more")
        self._balance = opening
        self._log = []

    @property
    def balance(self):
        return self._balance

    @property
    def history(self):
        return tuple(self._log)

    def apply(self, ops):
        running = self._balance
        accepted = []
        for position, op in enumerate(ops):
            problem = _bad(op)
            if problem is None:
                kind, amount = op
                running += amount if kind == "deposit" else -amount
                if running < 0:
                    problem = "the balance would go below zero"
            if problem is not None:
                raise ValueError(f"op {position}: {problem}")
            accepted.append(op)
        self._balance = running
        self._log.extend(accepted)
        return self._balance''',
    explanation=r'''"Validate, then mutate" works for one call; for a **batch** the whole batch is the unit. The trick is to replay the operations on a *local* variable, `running`, and collect them in `accepted`. Nothing on `self` is touched while the loop runs, so any `raise` leaves the account exactly as it was. Only after the loop has passed every operation do the last two lines commit: one assignment for the balance and one `extend` for the history. There is no moment where the object is half-updated.

The check "never below zero **at that step**" is why the replay must follow the order: `[("withdraw", 10), ("deposit", 50)]` on an empty account fails at op 0 even though the end balance would be fine. The error carries the position of the first bad operation, found with `enumerate`, and the generator test shows `ops` is read once and the loop stops at the failure. Everything outside sees only `balance` and a tuple copy of the history.''',
    hints=[
        r'''Keep a local `running` balance and a local list; assign to `self` only after the loop has finished without an error.''',
        r'''Use `enumerate(ops)` so the error can say which position failed first.''',
        r'''Check that the operation is a 2-tuple before you unpack it, then the kind, then the amount, then the running balance.''',
    ],
),
]
