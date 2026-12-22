# LLD 29.3 (Tell, don't ask, and hiding representation): a coupon that decides for itself, three classes that never reach through each other, and a wallet whose storage can change without any caller noticing.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-29-03-tell-dont-ask-and-hiding-representation.py
LECTURE = 'lld/29-oop-pillar-1-encapsulation/03-tell-dont-ask-and-hiding-representation/README.md'

PROBLEMS = [
P(
    slug='tell-coupon-redeem', title='Tell, Don\'t Ask: A Coupon That Decides for Itself', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Callers say "redeem this price today"; the coupon checks expiry, remaining uses and minimum spend, and counts a use only when it succeeded.',
    related=[
        {'slug': 'wallet-tell-dont-ask', 'why': 'The same idea with a balance.'},
        {'slug': 'rich-order-lifecycle', 'why': 'An order that owns its own rules.'},
    ],
    statement=r'''Write the class `Coupon`. A caller should **tell** it to redeem a price, not ask for its fields and decide outside.

- `Coupon(code, percent_off, max_uses, expires_day, min_spend_cents=0)`:
  - `code` is a non-blank `str`, stored `strip()`-ed and upper-case;
  - `percent_off` is an `int` from `1` to `100`; `max_uses` an `int` `>= 1`; `expires_day` an `int` `>= 0` (the **last** day it works); `min_spend_cents` an `int` `>= 0`;
  - none of the numbers may be a `bool`. Anything else raises `ValueError`.
- `redeem(price_cents, today)`: `price_cents` is an `int` `>= 1` and `today` an `int` `>= 0` (else `ValueError`). The coupon applies **its own rules**, in this order, and raises `ValueError` with exactly this message when one fails:
  1. `today > expires_day`: `"expired"`
  2. no uses left: `"used up"`
  3. `price_cents < min_spend_cents`: `"below minimum spend"`
- When all pass, it counts one use and returns the new price in cents: `price_cents - price_cents * percent_off // 100` (the discount is rounded **down**). A failed `redeem` does not count a use.
- `uses_left` is a read-only property; assigning to it raises `AttributeError`.
- `repr(c)` is `Coupon('SAVE10', 10% off, 2 uses left)`; with one use left it is `1 use left`.

**Examples**

```python
c = Coupon("save10", 10, 2, expires_day=30)
c.redeem(999, today=5)       # 900   (the discount 99.9 is rounded down to 99)
c.uses_left                  # 1
```''',
    starter=r'''class Coupon:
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

c = Coupon("save10", 10, 2, expires_day=30)
assert c.uses_left == 2
assert c.redeem(999, 5) == 900 and c.uses_left == 1
assert c.redeem(1000, 30) == 900 and c.uses_left == 0
assert message(c.redeem, 1000, 5) == "used up" and c.uses_left == 0
d = Coupon("half", 50, 5, 10)
assert d.redeem(101, 0) == 101 - 50 and d.redeem(1, 0) == 1 and d.redeem(3, 10) == 2
assert Coupon("all", 100, 1, 0).redeem(500, 0) == 0
assert Coupon("one", 1, 1, 0).redeem(99, 0) == 99 and Coupon("one", 1, 1, 0).redeem(100, 0) == 99
e = Coupon("late", 10, 3, 10)
assert message(e.redeem, 100, 11) == "expired" and e.uses_left == 3
assert e.redeem(100, 10) == 90 and e.uses_left == 2
assert message(e.redeem, 100, 11) == "expired"
f = Coupon("min", 20, 3, 10, min_spend_cents=500)
assert message(f.redeem, 499, 0) == "below minimum spend" and f.uses_left == 3
assert f.redeem(500, 0) == 400 and f.uses_left == 2
g = Coupon("both", 10, 1, 5, 100)
g.redeem(100, 0)
assert message(g.redeem, 50, 0) == "used up"
assert message(g.redeem, 50, 9) == "expired"
h = Coupon("x", 10, 1, 5, 100)
assert message(h.redeem, 50, 9) == "expired"
assert message(Coupon("y", 10, 1, 5, 100).redeem, 50, 0) == "below minimum spend"
assert raises(AttributeError, setattr, c, "uses_left", 99) and c.uses_left == 0
assert repr(Coupon("save10", 10, 2, 30)) == "Coupon('SAVE10', 10% off, 2 uses left)"
assert repr(Coupon(" a ", 5, 1, 0)) == "Coupon('A', 5% off, 1 use left)"
k = Coupon("k", 10, 3, 9)
k.redeem(100, 0)
assert repr(k) == "Coupon('K', 10% off, 2 uses left)"
l1, l2 = Coupon("a", 10, 2, 9), Coupon("a", 10, 2, 9)
l1.redeem(100, 0)
assert l2.uses_left == 2
for bad in (("", 10, 1, 1), ("  ", 10, 1, 1), (5, 10, 1, 1), (None, 10, 1, 1), ("a", 0, 1, 1), ("a", 101, 1, 1), ("a", 10.5, 1, 1), ("a", True, 1, 1),
            ("a", 10, 0, 1), ("a", 10, True, 1), ("a", 10, 1.0, 1), ("a", 10, 1, -1), ("a", 10, 1, True), ("a", 10, 1, "5"), ("a", "10", 1, 1)):
    assert raises(ValueError, Coupon, *bad), bad
assert raises(ValueError, Coupon, "a", 10, 1, 1, -1) and raises(ValueError, Coupon, "a", 10, 1, 1, True) and raises(ValueError, Coupon, "a", 10, 1, 1, 1.5)
assert Coupon("a", 1, 1, 0).uses_left == 1 and Coupon("a", 100, 1, 0).uses_left == 1 and Coupon("a", 10, 1, 0, 0).uses_left == 1
m = Coupon("m", 10, 5, 9)
for bad in ((0, 1), (-5, 1), (1.5, 1), ("9", 1), (None, 1), (True, 1), (100, -1), (100, 1.5), (100, "1"), (100, None), (100, True)):
    assert raises(ValueError, m.redeem, *bad), bad
assert m.uses_left == 5''',
    solution=r'''def _whole(value, minimum):
    return type(value) is int and value >= minimum


class Coupon:
    def __init__(self, code, percent_off, max_uses, expires_day, min_spend_cents=0):
        if not isinstance(code, str) or not code.strip():
            raise ValueError("code must be a non-blank string")
        if not _whole(percent_off, 1) or percent_off > 100:
            raise ValueError("percent_off must be from 1 to 100")
        if not _whole(max_uses, 1):
            raise ValueError("max_uses must be 1 or more")
        if not _whole(expires_day, 0):
            raise ValueError("expires_day must be 0 or more")
        if not _whole(min_spend_cents, 0):
            raise ValueError("min_spend_cents must be 0 or more")
        self._code = code.strip().upper()
        self._percent = percent_off
        self._uses_left = max_uses
        self._expires_day = expires_day
        self._min_spend = min_spend_cents

    @property
    def uses_left(self):
        return self._uses_left

    def redeem(self, price_cents, today):
        if not _whole(price_cents, 1) or not _whole(today, 0):
            raise ValueError("price_cents must be 1 or more and today 0 or more")
        if today > self._expires_day:
            raise ValueError("expired")
        if self._uses_left == 0:
            raise ValueError("used up")
        if price_cents < self._min_spend:
            raise ValueError("below minimum spend")
        self._uses_left -= 1
        return price_cents - price_cents * self._percent // 100

    def __repr__(self):
        uses = "1 use left" if self._uses_left == 1 else f"{self._uses_left} uses left"
        return f"Coupon({self._code!r}, {self._percent}% off, {uses})"''',
    explanation=r'''The caller's whole job is `coupon.redeem(price, today)`. It never reads `expires_day` or the use count, because those would be the "ask" half: a caller that checks `if today <= c.expires_day and c.uses > 0` has copied the coupon's rules, and the copies drift apart. Here all three rules live in one method, in a fixed order, so the tests can state which message wins when two rules fail (`expired` before `used up` before `below minimum spend`).

Two details make the tell-style safe. The use is counted only **after** every check passed, so a refused redeem costs nothing. And the integer arithmetic `price - price * percent // 100` rounds the discount down, so the shop never gives away a fraction of a cent (for 999 cents at 10% the discount is 99, not 99.9). The state is private and `uses_left` is read-only: the outside can see how many uses remain, but only `redeem` can spend one.''',
    hints=[
        r'''Validate the constructor arguments first, then keep them in private attributes; expose only `uses_left`.''',
        r'''In `redeem`, run the checks in the order given and change `_uses_left` only after all of them passed.''',
        r'''Use integer arithmetic: `price - price * percent // 100` rounds the discount down.''',
    ],
),
P(
    slug='demeter-ship-label', title='Law of Demeter: An Order That Talks Only to Its Friend', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Three classes in a chain must each call only the next one, through one method. The tests hand each class a fake that explodes if anything else is touched.',
    related=[
        {'slug': 'lld-shopping-cart', 'why': 'A cart that guards its own lines.'},
        {'slug': 'python-solid-dip-notification-port', 'why': 'Depending on a small contract instead of internals.'},
    ],
    statement=r'''An order has a customer, and a customer has an address. A caller must be able to write `order.shipping_label()` without knowing that chain.

Write three classes:

- `Address(city, country)`: both non-blank `str` (stored `strip()`-ed), else `ValueError`. `one_line()` returns `"Pune, IN"` (the country is stored upper-case).
- `Customer(name, address)`: `name` a non-blank `str` (stripped), else `ValueError`. `shipping_label()` returns `"Ann, Pune, IN"`: the name, then whatever the address's `one_line()` returns.
- `Order(order_id, customer)`: `order_id` an `int` `>= 1` (no `bool`), else `ValueError`. `shipping_label()` returns `"#7: Ann, Pune, IN"`: `#`, the id, `": "`, then whatever the customer's `shipping_label()` returns. `repr(order)` is `Order(7)`.

The rule being tested: **each class may call only one method of the object it holds**: `Order` only `customer.shipping_label()`, `Customer` only `address.one_line()`. They must not read `customer.name`, `customer.address`, `address.city` and so on, and must not call `isinstance` on what they were given. In the tests, the objects you receive are fakes that raise `AssertionError` for any other attribute.

**Examples**

```python
o = Order(7, Customer("Ann", Address("Pune", "in")))
o.shipping_label()       # '#7: Ann, Pune, IN'
```''',
    starter=r'''class Address:
    ...


class Customer:
    ...


class Order:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class OnlyOne:
    """A fake that allows exactly one method and fails on any other attribute."""
    def __init__(self, method, result):
        object.__setattr__(self, "_method", method)
        object.__setattr__(self, "_result", result)
        object.__setattr__(self, "calls", [])
    def __getattr__(self, name):
        if name == self._method:
            def call():
                self.calls.append(name)
                return self._result
            return call
        raise AssertionError("reached into " + name)

a = Address("Pune", "in")
assert a.one_line() == "Pune, IN"
assert Address(" Oslo ", " no ").one_line() == "Oslo, NO"
c = Customer("Ann", a)
assert c.shipping_label() == "Ann, Pune, IN"
assert Customer("  Raj ", Address("Delhi", "in")).shipping_label() == "Raj, Delhi, IN"
o = Order(7, c)
assert o.shipping_label() == "#7: Ann, Pune, IN"
assert Order(120, Customer("Zed", Address("Rome", "it"))).shipping_label() == "#120: Zed, Rome, IT"
assert repr(o) == "Order(7)" and repr(Order(12, c)) == "Order(12)"
fake_address = OnlyOne("one_line", "Nowhere, XX")
cust = Customer("Ann", fake_address)
assert cust.shipping_label() == "Ann, Nowhere, XX" and fake_address.calls == ["one_line"]
fake_customer = OnlyOne("shipping_label", "Bob, Elsewhere, YY")
order = Order(3, fake_customer)
assert order.shipping_label() == "#3: Bob, Elsewhere, YY" and fake_customer.calls == ["shipping_label"]
assert order.shipping_label() == "#3: Bob, Elsewhere, YY" and fake_customer.calls == ["shipping_label", "shipping_label"]
assert repr(order) == "Order(3)" and len(fake_customer.calls) == 2
class Rich:
    def one_line(self):
        return "Mars"
    city = "SECRET"
assert Customer("Eve", Rich()).shipping_label() == "Eve, Mars"
class Fancy:
    def shipping_label(self):
        return "X"
    name = "SECRET"
    address = "SECRET"
assert Order(1, Fancy()).shipping_label() == "#1: X"
assert raises(ValueError, Address, "", "in") and raises(ValueError, Address, "x", " ") and raises(ValueError, Address, 5, "in") and raises(ValueError, Address, "x", None)
assert raises(ValueError, Customer, "", a) and raises(ValueError, Customer, "  ", a) and raises(ValueError, Customer, 5, a) and raises(ValueError, Customer, None, a)
for bad in (0, -1, 1.5, "7", None, True):
    assert raises(ValueError, Order, bad, c), bad''',
    solution=r'''class Address:
    def __init__(self, city, country):
        if not isinstance(city, str) or not city.strip():
            raise ValueError("city must be a non-blank string")
        if not isinstance(country, str) or not country.strip():
            raise ValueError("country must be a non-blank string")
        self._city = city.strip()
        self._country = country.strip().upper()

    def one_line(self):
        return f"{self._city}, {self._country}"


class Customer:
    def __init__(self, name, address):
        if not isinstance(name, str) or not name.strip():
            raise ValueError("name must be a non-blank string")
        self._name = name.strip()
        self._address = address

    def shipping_label(self):
        return f"{self._name}, {self._address.one_line()}"


class Order:
    def __init__(self, order_id, customer):
        if type(order_id) is not int or order_id < 1:
            raise ValueError("order_id must be a whole number, 1 or more")
        self._order_id = order_id
        self._customer = customer

    def shipping_label(self):
        return f"#{self._order_id}: {self._customer.shipping_label()}"

    def __repr__(self):
        return f"Order({self._order_id})"''',
    explanation=r'''The Law of Demeter says a method should talk only to itself, its own fields, its parameters and things it creates. `Order` holds a customer, so it may call `customer.shipping_label()`, but not `customer.address.city`: that "train wreck" would make `Order` depend on three classes and on how they are linked. If the customer later stores a street, a region or a list of addresses, `Order` does not change, because it only ever asked its nearest friend for a finished answer.

The tests make this checkable. `OnlyOne` is a fake whose `__getattr__` raises for anything but one method, so a class that reaches into `.name`, `.address` or `.city` fails with `reached into ...`. `Rich` and `Fancy` carry attributes named `city`, `name` and `address` with the value `"SECRET"`: an implementation that read them would put `SECRET` into the label. Each class also does not check the type of what it holds, so any object with the one method works, which is what lets the fakes stand in.''',
    hints=[
        r'''Store the address and the customer in private fields and call exactly one method on each.''',
        r'''`Customer.shipping_label` builds its text from its own name plus `self._address.one_line()` and nothing else.''',
        r'''Do not use `isinstance` on the address or the customer: the tests pass fakes with only one method.''',
    ],
),
P(
    slug='hide-wallet-cents', title='Hiding Representation: A Wallet Whose Storage Can Change', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Callers use money strings like "12.75". Store integer cents inside so that 0.10 + 0.20 is exactly 0.30, and keep the cents out of sight.',
    related=[
        {'slug': 'lld-money-value-object', 'why': 'Money as a value object with arithmetic.'},
        {'slug': 'oop-wallet-encapsulation', 'why': 'A wallet that guards its balance.'},
    ],
    statement=r'''Write the class `Wallet`. Its callers see **strings** such as `"12.75"`; it must keep exact money inside, so floats are out.

- An **amount string** is digits, optionally followed by `.` and one or two digits: `"10"`, `"10.5"`, `"10.50"` and `"0.05"` are valid; `"-1"`, `".5"`, `"1."`, `"1.234"`, `"1,5"`, `"1e3"`, `" 5"`, `""` and `"abc"` are not. A non-`str` raises `TypeError`; an invalid string raises `ValueError`.
- `Wallet(opening="0.00")` starts with that amount (a valid amount string, zero allowed).
- `balance` is a read-only property: the balance as a string with **exactly two decimals** (`"12.75"`, `"0.30"`, `"10.00"`).
- `add(amount)`: the amount must be **greater than zero**, else `ValueError`. It returns `None`.
- `spend(amount)`: greater than zero, else `ValueError`; more than the balance raises `ValueError("insufficient funds")` and changes nothing. Spending exactly the balance is allowed. Returns `None`.
- `can_afford(amount)` returns `True` when the amount is at most the balance (a valid amount string is required; zero is allowed).
- `history` is a read-only property: a `tuple` of strings, one per successful `add` or `spend`, such as `"+2.25"` and `"-1.00"` (always two decimals, in order).
- No float may be stored in the wallet (`vars(wallet)` holds no `float`), and there must be no public attribute or property for the cents.

**Examples**

```python
w = Wallet("0.10")
w.add("0.20")
w.balance        # '0.30'   (with floats, 0.1 + 0.2 is 0.30000000000000004)
```''',
    starter=r'''class Wallet:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

w = Wallet("0.10")
w.add("0.20")
assert w.balance == "0.30"
assert Wallet().balance == "0.00" and Wallet("10").balance == "10.00" and Wallet("10.5").balance == "10.50" and Wallet("0.05").balance == "0.05" and Wallet("007.25").balance == "7.25"
w2 = Wallet("10.50")
assert w2.add("2.25") is None and w2.balance == "12.75"
assert w2.spend("12.75") is None and w2.balance == "0.00"
assert raises(ValueError, w2.spend, "0.01") and w2.balance == "0.00"
w3 = Wallet("5")
w3.spend("0.01")
assert w3.balance == "4.99"
w3.add("1000000.01")
assert w3.balance == "1000005.00"
w3.spend("1000005")
assert w3.balance == "0.00"
big = Wallet("99999999999999999.99")
big.add("0.01")
assert big.balance == "100000000000000000.00"
total = Wallet()
for _ in range(10):
    total.add("0.10")
assert total.balance == "1.00"
cnt = Wallet("1.00")
for _ in range(100):
    cnt.spend("0.01")
assert cnt.balance == "0.00"
try:
    Wallet("1").spend("2")
except ValueError as error:
    assert str(error) == "insufficient funds"
else:
    raise AssertionError("no error")
p = Wallet("3.00")
assert p.can_afford("3") and p.can_afford("3.00") and p.can_afford("2.99") and p.can_afford("0") and not p.can_afford("3.01") and not p.can_afford("100")
assert p.balance == "3.00" and p.history == ()
p.add("1.5")
p.spend("0.25")
p.add("2")
assert p.history == ("+1.50", "-0.25", "+2.00") and type(p.history) is tuple
assert raises(ValueError, p.spend, "50") and raises(ValueError, p.add, "0") and p.history == ("+1.50", "-0.25", "+2.00")
assert raises(AttributeError, setattr, p, "balance", "9.00") and raises(AttributeError, setattr, p, "history", ())
for name in ("cents", "_cents_public", "balance_cents", "total_cents", "amount", "value"):
    assert not hasattr(p, name), name
assert not any(isinstance(v, float) for v in vars(p).values())
assert not any(isinstance(v, float) for v in vars(Wallet("0.1")).values())
for bad in ("-1", ".5", "1.", "1.234", "1,5", "1e3", " 5", "5 ", "", "abc", "1.2.3", "+1", "0x10", chr(0x661)):
    assert raises(ValueError, Wallet, bad), bad
    assert raises(ValueError, Wallet().add, bad), bad
    assert raises(ValueError, Wallet("5").spend, bad), bad
    assert raises(ValueError, Wallet().can_afford, bad), bad
for bad in (5, 1.5, None, True, b"1"):
    assert raises(TypeError, Wallet, bad), bad
    assert raises(TypeError, Wallet().add, bad), bad
    assert raises(TypeError, Wallet("5").spend, bad), bad
    assert raises(TypeError, Wallet().can_afford, bad), bad
for call in (Wallet().add, Wallet("5").spend):
    assert raises(ValueError, call, "0") and raises(ValueError, call, "0.00") and raises(ValueError, call, "00")
a, b = Wallet("1"), Wallet("2")
a.add("1")
assert b.balance == "2.00" and a.balance == "2.00" and a.history == ("+1.00",) and b.history == ()''',
    solution=r'''import re

_AMOUNT = re.compile(r"[0-9]+(?:\.[0-9]{1,2})?")


def _to_cents(text):
    if not isinstance(text, str):
        raise TypeError("an amount must be a string")
    if _AMOUNT.fullmatch(text) is None:
        raise ValueError(f"not a valid amount: {text!r}")
    whole, _, fraction = text.partition(".")
    return int(whole) * 100 + int((fraction + "00")[:2])


def _show(cents):
    return f"{cents // 100}.{cents % 100:02d}"


class Wallet:
    def __init__(self, opening="0.00"):
        self._cents = _to_cents(opening)
        self._log = []

    @property
    def balance(self):
        return _show(self._cents)

    @property
    def history(self):
        return tuple(self._log)

    def add(self, amount):
        cents = _to_cents(amount)
        if cents == 0:
            raise ValueError("amount must be greater than zero")
        self._cents += cents
        self._log.append("+" + _show(cents))

    def spend(self, amount):
        cents = _to_cents(amount)
        if cents == 0:
            raise ValueError("amount must be greater than zero")
        if cents > self._cents:
            raise ValueError("insufficient funds")
        self._cents -= cents
        self._log.append("-" + _show(cents))

    def can_afford(self, amount):
        return _to_cents(amount) <= self._cents''',
    explanation=r'''Callers only ever see strings: `balance`, `add("2.25")`, `history`. That is the wall. Behind it the wallet stores **integer cents**, where `0.10 + 0.20` is `10 + 20 == 30` and nothing drifts; with floats the same sum is `0.30000000000000004`. Because no caller ever saw the cents, switching the inside from `float` to `int` changed no caller, which is the whole argument for information hiding in the lesson. The tests enforce the wall from the outside: no float in `vars(wallet)` and no public `cents` name.

All parsing goes through one function, `_to_cents`, so the rules (digits, an optional `.` and one or two digits, nothing else) exist once; `re.fullmatch` with `[0-9]` rejects `" 5"`, `"1e3"`, `"+1"` and also non-ASCII digits that `\d` would accept. A bad type is a `TypeError` and a bad string a `ValueError`, checked before any change, so a failed call leaves both the balance and the history alone. `history` returns `tuple(self._log)`, a copy, for the same reason the previous lecture gave: never hand out the inside.''',
    hints=[
        r'''Parse every amount in one helper that returns integer cents; use `re.fullmatch(r"[0-9]+(?:\.[0-9]{1,2})?", text)`.''',
        r'''Format cents back with `f"{cents // 100}.{cents % 100:02d}"`.''',
        r'''Validate the amount and the balance before you change `_cents` or append to the log.''',
    ],
),
]
