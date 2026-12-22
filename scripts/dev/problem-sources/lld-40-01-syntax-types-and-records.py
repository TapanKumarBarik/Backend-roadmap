# LLD 40.1 (C# syntax, types and records): the Python version of a record value object, of nullable-safe access, and of decimal money arithmetic.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-40-01-syntax-types-and-records.py
LECTURE = 'lld/40-csharp-basics-step-by-step/01-syntax-types-and-records/README.md'

PROBLEMS = [
P(
    slug='csharp40-record-money', title='C# Record in Python: An Immutable Money Value Object', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The Python version of a C# sealed record: a frozen value object with equality by value, a hash, a with-style copy and checked fields.',
    related=[
        {'slug': 'lld-money-value-object', 'why': 'Another Money value object with its own rules.'},
        {'slug': 'equality-immutable-coordinate', 'why': 'Equality and immutability on a small value.'},
    ],
    statement=r'''This is the **Python version** of the C# idea `public sealed record Money(long Cents, string Currency)`: a small immutable value that is compared by what it holds, not by where it lives in memory.

Write `Money(cents, currency)`:

- `cents` is an `int` (not `bool`); a negative amount is allowed (a refund). `currency` is a `str` of exactly three upper-case ASCII letters, such as `"USD"`. A wrong type raises `TypeError`; a bad currency raises `ValueError`.
- `cents` and `currency` are readable. Setting or deleting any attribute raises `AttributeError`, so a `Money` can never change after it was made.
- Two `Money` values with the same cents and currency are equal and have the same hash (so they work as dict keys and set members). Comparing with a non-`Money` gives `False`.
- `with_cents(n)` is the C# `with` expression: it returns a **new** `Money` with the same currency and the new amount; the original is untouched.
- `a + b` returns a new `Money`; the currencies must match (`ValueError` otherwise); adding something that is not a `Money` raises `TypeError`.
- `str(m)` is the amount with two decimals, a space and the currency: `Money(1250, "USD")` gives `"12.50 USD"`, `Money(-5, "USD")` gives `"-0.05 USD"`.

**Example**

```python
a = Money(1250, "USD")
a.with_cents(99)                  # Money(99, "USD"), and a is still 1250
a == Money(1250, "USD")           # True (a class would compare memory addresses)
```''',
    starter=r'''class Money:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

a = Money(1250, "USD")
assert a.cents == 1250 and a.currency == "USD" and str(a) == "12.50 USD"
assert str(Money(-5, "USD")) == "-0.05 USD" and str(Money(0, "EUR")) == "0.00 EUR" and str(Money(7, "EUR")) == "0.07 EUR" and str(Money(-1250, "USD")) == "-12.50 USD"
assert str(Money(100000, "INR")) == "1000.00 INR" and str(Money(5, "JPY")) == "0.05 JPY"
assert a == Money(1250, "USD") and a != Money(1251, "USD") and a != Money(1250, "EUR")
assert (a == 1250) is False and (a == "12.50 USD") is False and (a == None) is False and (a != (1250, "USD")) is True
assert hash(a) == hash(Money(1250, "USD"))
assert len({Money(1, "USD"), Money(1, "USD"), Money(1, "EUR"), Money(2, "USD")}) == 3
assert {Money(5, "USD"): "five"}[Money(5, "USD")] == "five"
for name, value in (("cents", 5), ("currency", "EUR"), ("extra", 1), ("_x", 1)):
    assert raises(AttributeError, setattr, a, name, value), name
assert raises(AttributeError, delattr, a, "cents") and raises(AttributeError, setattr, a, "_cents", 1) and raises(AttributeError, setattr, a, "_currency", "EUR") and raises(AttributeError, delattr, a, "_cents")
assert a.cents == 1250 and a.currency == "USD"
b = a.with_cents(99)
assert b == Money(99, "USD") and a.cents == 1250 and b is not a and b.currency == "USD"
assert Money(5, "EUR").with_cents(-7) == Money(-7, "EUR")
assert raises(TypeError, a.with_cents, "9") and raises(TypeError, a.with_cents, 1.5) and raises(TypeError, a.with_cents, True) and raises(TypeError, a.with_cents, None)
total = Money(100, "USD") + Money(250, "USD")
assert total == Money(350, "USD") and type(total) is Money
assert Money(100, "USD") + Money(-100, "USD") == Money(0, "USD")
first = Money(1, "USD")
second = Money(2, "USD")
_ = first + second
assert first.cents == 1 and second.cents == 2
assert raises(ValueError, lambda: Money(1, "USD") + Money(1, "EUR"))
assert raises(TypeError, lambda: Money(1, "USD") + 5) and raises(TypeError, lambda: Money(1, "USD") + None) and raises(TypeError, lambda: Money(1, "USD") + "1")
for bad in (5.0, "5", None, True, [1]):
    assert raises(TypeError, Money, bad, "USD"), bad
for bad in (5, None, b"USD", ["USD"]):
    assert raises(TypeError, Money, 1, bad), bad
for bad in ("usd", "US", "USDX", "", "U$D", "Usd", "US1", " US", "\u00c9UR"):
    assert raises(ValueError, Money, 1, bad), bad''',
    solution=r'''class Money:
    __slots__ = ("_cents", "_currency")

    def __init__(self, cents, currency):
        if type(cents) is not int or type(currency) is not str:
            raise TypeError("cents must be an int and currency a string")
        if len(currency) != 3 or not all("A" <= ch <= "Z" for ch in currency):
            raise ValueError("currency must be three capital letters")
        object.__setattr__(self, "_cents", cents)
        object.__setattr__(self, "_currency", currency)

    def __setattr__(self, name, value):
        raise AttributeError("a Money cannot be changed")

    def __delattr__(self, name):
        raise AttributeError("a Money cannot be changed")

    @property
    def cents(self):
        return self._cents

    @property
    def currency(self):
        return self._currency

    def __eq__(self, other):
        if type(other) is not Money:
            return NotImplemented
        return (self._cents, self._currency) == (other._cents, other._currency)

    def __hash__(self):
        return hash((self._cents, self._currency))

    def with_cents(self, cents):
        return Money(cents, self._currency)

    def __add__(self, other):
        if type(other) is not Money:
            return NotImplemented
        if other._currency != self._currency:
            raise ValueError("currencies differ")
        return Money(self._cents + other._cents, self._currency)

    def __str__(self):
        sign = "-" if self._cents < 0 else ""
        whole, part = divmod(abs(self._cents), 100)
        return sign + str(whole) + "." + str(part).zfill(2) + " " + self._currency''',
    explanation=r'''In C#, a plain `class` compares by reference, so two `Money` objects holding the same amount are "different" and a `Dictionary<Money, int>` misses its keys. A `record` gives value equality, a matching hash and non-destructive copies (`with`) for free. Python has no keyword for that, so the same behaviour is written out by hand: `__eq__` and `__hash__` built from the **same fields**, no setters, and a `with_cents` that returns a new object.

Two details are worth saying aloud. `__eq__` returns `NotImplemented` for a different type, which lets Python answer `False` instead of raising. And the amount is stored as integer **cents**, never as a float, for the reason the lecture gives with `decimal`: `0.1 + 0.2` is not `0.3` in binary floating point. `divmod` on the absolute value keeps the sign of `-0.05` from being lost.''',
    hints=[
        r'''Set the fields with `object.__setattr__` in the constructor and make `__setattr__` and `__delattr__` raise.''',
        r'''Build `__eq__` and `__hash__` from the same tuple.''',
        r'''Format with `divmod(abs(cents), 100)` and put the sign in front yourself.''',
    ],
),
P(
    slug='csharp40-null-safe-access', title='C# Nullable in Python: ?. and ?? and a Required-Value Guard', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The Python version of null-conditional access, the null-coalescing operator and a required-value check, for data that arrives with missing parts.',
    related=[
        {'slug': 'email-value-object', 'why': 'Another small type that refuses bad input.'},
        {'slug': 'lld-money-value-object', 'why': 'Another value type with strict rules.'},
    ],
    statement=r'''This is the **Python version** of three C# tools for data that may be missing: the null-conditional access `customer?.Address?.City`, the null-coalescing operator `a ?? b`, and a guard that fails loudly when a required value is `null`.

Write three functions:

- `safe_get(data, path)`: `data` is any value (usually nested dicts and lists); `path` is a string of names joined by `.`, such as `"customer.address.city"`. Follow the path: for a `dict` step use the key; for a `list` step the name must be a non-negative integer index. If **any** step is missing, out of range, hits `None`, or hits a value that is not a dict or list, the whole result is `None` (this is `?.`, it never raises for missing data). A value that is present is returned as it is, even `0`, `""`, `False` or `[]`. `path` must be a non-empty `str` made of non-empty names (`TypeError` for a non-string, `ValueError` otherwise).
- `coalesce(*values)`: the first value that is not `None` (this is `??`). `0`, `""` and `False` are real values and win. With no value, or only `None` values, return `None`.
- `require(value, name)`: return `value` if it is not `None`, otherwise raise `ValueError("<name> is required")`. `name` must be a non-empty `str` (`TypeError` for a non-string, `ValueError` for an empty one), checked **before** the value.

**Example**

```python
order = {"customer": {"address": {"city": "Pune"}, "tags": ["vip"]}}
safe_get(order, "customer.address.city")   # 'Pune'
safe_get(order, "customer.tags.0")         # 'vip'
safe_get(order, "customer.phone.number")   # None
coalesce(None, 0, 5)                       # 0
```''',
    starter=r'''def safe_get(data, path):
    ...


def coalesce(*values):
    ...


def require(value, name):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

order = {"customer": {"address": {"city": "Pune", "zip": None, "floor": 0}, "tags": ["vip", "new"], "name": "", "active": False, "notes": []}, "total": 5}
assert safe_get(order, "customer.address.city") == "Pune"
assert safe_get(order, "total") == 5
assert safe_get(order, "customer.tags.0") == "vip" and safe_get(order, "customer.tags.1") == "new"
assert safe_get(order, "customer.tags.2") is None and safe_get(order, "customer.tags.-1") is None and safe_get(order, "customer.tags.x") is None
assert safe_get(order, "customer.phone.number") is None and safe_get(order, "missing") is None and safe_get(order, "customer.address.zip.code") is None
assert safe_get(order, "customer.address.zip") is None
assert safe_get(order, "customer.address.floor") == 0 and safe_get(order, "customer.name") == "" and safe_get(order, "customer.active") is False and safe_get(order, "customer.notes") == []
assert safe_get(order, "customer.address.city.length") is None and safe_get(order, "total.value") is None
assert safe_get(None, "a") is None and safe_get(5, "a") is None and safe_get("text", "a") is None and safe_get({}, "a.b") is None
assert safe_get([1, 2, 3, 4, 5], "\u0663") is None and safe_get(("a", "b"), "0") is None and safe_get({"s": "abc"}, "s.0") is None
assert safe_get([10, 20], "1") == 20 and safe_get([10, 20], "2") is None and safe_get([[1, 2], [3]], "1.0") == 3
assert safe_get({"a": {"1": "str-key"}}, "a.1") == "str-key"
assert safe_get({"a": None}, "a") is None and safe_get({"a": {"b": None}}, "a.b") is None
assert safe_get({"a": 1}, "a.b.c.d") is None
assert safe_get({"": 1}, "x") is None
assert safe_get(order, "customer") is order["customer"]
for bad in (5, None, ["a"], b"a"):
    assert raises(TypeError, safe_get, order, bad), bad
for bad in ("", ".", "a.", ".a", "a..b", "customer..address"):
    assert raises(ValueError, safe_get, order, bad), bad
assert coalesce() is None and coalesce(None) is None and coalesce(None, None) is None
assert coalesce(1) == 1 and coalesce(None, 2) == 2 and coalesce(3, 4) == 3
assert coalesce(None, 0, 5) == 0 and coalesce(None, "", "x") == "" and coalesce(None, False, True) is False and coalesce(None, [], [1]) == []
assert coalesce(None, None, "last") == "last"
marker = object()
assert coalesce(None, marker) is marker
assert require(5, "age") == 5 and require(0, "age") == 0 and require("", "name") == "" and require(False, "flag") is False
obj = object()
assert require(obj, "thing") is obj
try:
    require(None, "email")
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "email is required", str(error)
assert raises(ValueError, require, None, "x")
assert raises(ValueError, require, 5, "") and raises(ValueError, require, None, "")
for bad in (5, None, ["a"]):
    assert raises(TypeError, require, 5, bad) and raises(TypeError, require, None, bad), bad''',
    solution=r'''def safe_get(data, path):
    if type(path) is not str:
        raise TypeError("path must be a string")
    names = path.split(".")
    if any(not name for name in names):
        raise ValueError("path must be names joined by single dots")
    current = data
    for name in names:
        if type(current) is dict:
            if name not in current:
                return None
            current = current[name]
        elif type(current) is list:
            if not name.isdigit() or not name.isascii() or int(name) >= len(current):
                return None
            current = current[int(name)]
        else:
            return None
        if current is None:
            return None
    return current


def coalesce(*values):
    for value in values:
        if value is not None:
            return value
    return None


def require(value, name):
    if type(name) is not str:
        raise TypeError("name must be a string")
    if not name:
        raise ValueError("name must not be empty")
    if value is None:
        raise ValueError(name + " is required")
    return value''',
    explanation=r'''The C# compiler tracks which references may be `null` and warns about a dereference that could fail. Python has no such pass, so the same discipline is written as small functions. `safe_get` is `?.`: one step that can fail, repeated along a path, and the answer is `None` the moment anything is missing. The important line is that a **present falsy value** is returned as it is: `0`, `""`, `False` and `[]` are data, and a version that tests `if not current` would turn them into "missing".

`coalesce` has the same shape, which is the second half of the bug: `value or default` replaces `0` and `""` too, while `??` only replaces `null`. `require` is the guard for the boundary of your program: validate the name first, then fail with a message that says which input was missing, so a webhook with a missing field fails on the line that read it and not three calls later.''',
    hints=[
        r'''Use `is None` and `is not None`, never truthiness, to decide that a value is missing.''',
        r'''A list step needs `name.isdigit()` and an index below `len(current)`.''',
        r'''Validate `name` before looking at `value` in `require`.''',
    ],
),
P(
    slug='csharp40-decimal-money', title='C# decimal in Python: Exact Prices and Midpoint Rounding', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='The Python version of decimal arithmetic: add price strings exactly and round a midpoint with the banker or away-from-zero rule.',
    related=[
        {'slug': 'lld-money-value-object', 'why': 'Money kept in exact units.'},
        {'slug': 'csharp40-record-money', 'why': 'The record this arithmetic would sit inside.'},
    ],
    statement=r'''This is the **Python version** of C# `decimal` arithmetic and `Math.Round(x, 2, MidpointRounding.ToEven)` / `MidpointRounding.AwayFromZero`. Use the standard `decimal` module, never `float`.

Write two functions:

- `add_prices(prices)` takes a list of price strings such as `["0.10", "0.2"]` and returns their exact sum as a string with exactly **two** decimals. Each price must be a `str` that is a plain decimal number with at most two digits after the point (an optional leading `-` is allowed; no spaces, no exponent, no `nan` or `inf`); otherwise `ValueError`. A non-list or a non-string item raises `TypeError`. An empty list returns `"0.00"`.
- `round_money(text, mode="even")` takes a decimal string with any number of digits and rounds it to two decimals, returning a string with exactly two decimals (a result of zero is always printed `0.00`, never `-0.00`). `mode="even"` rounds a midpoint to the nearest **even** last digit (the default of C# `Math.Round`); `mode="away"` rounds a midpoint away from zero. Anything that is not exactly half is rounded to the nearest value in both modes. A bad `text` (same rules as above but any number of digits) or a `mode` other than `"even"` or `"away"` raises `ValueError`; a non-string `text` or `mode` raises `TypeError`.

**Example**

```python
add_prices(["0.1", "0.2"])      # '0.30'   (floats give 0.30000000000000004)
round_money("0.125")            # '0.12'
round_money("0.125", "away")    # '0.13'
```''',
    starter=r'''def add_prices(prices):
    ...


def round_money(text, mode="even"):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert add_prices(["0.1", "0.2"]) == "0.30"
assert add_prices([]) == "0.00" and add_prices(["5"]) == "5.00" and add_prices(["19.99"]) == "19.99"
assert add_prices(["19.99", "0.01"]) == "20.00" and add_prices(["0.10", "0.20", "0.30"]) == "0.60"
assert add_prices(["-5", "2.50"]) == "-2.50" and add_prices(["-0.05", "0.05"]) == "0.00" and add_prices(["-1.25", "-1.25"]) == "-2.50"
assert add_prices(["1000000.00", "0.01"]) == "1000000.01" and add_prices(["0.01"] * 100) == "1.00"
assert add_prices(["0.1"] * 10) == "1.00"
assert add_prices(["7.5", "7.50", "7"]) == "22.00" and add_prices(["0", "0.0", "0.00"]) == "0.00"
assert add_prices(["33.33", "33.33", "33.34"]) == "100.00"
for bad in ("0.001", "1.234", "abc", "", " 1", "1 ", "1e2", "nan", "inf", "-inf", "1,5", "--1", "+1", ".", "1.", "\u0663", "1.\u0663"):
    assert raises(ValueError, add_prices, [bad]), bad
assert raises(ValueError, add_prices, ["1", "0.005"])
for bad in ("5", None, ("1",), {"1": 1}):
    assert raises(TypeError, add_prices, bad), bad
for bad in ([1], [1.5], ["1", None], [b"1"]):
    assert raises(TypeError, add_prices, bad), bad
assert round_money("0.125") == "0.12" and round_money("0.125", "away") == "0.13"
assert round_money("0.135") == "0.14" and round_money("0.135", "away") == "0.14"
assert round_money("2.665") == "2.66" and round_money("2.665", "away") == "2.67"
assert round_money("2.675") == "2.68" and round_money("2.675", "away") == "2.68"
assert round_money("1.005") == "1.00" and round_money("1.005", "away") == "1.01"
assert round_money("-0.125") == "-0.12" and round_money("-0.125", "away") == "-0.13"
assert round_money("-2.675") == "-2.68" and round_money("-2.665", "away") == "-2.67" and round_money("-2.665") == "-2.66"
assert round_money("0.1249") == "0.12" and round_money("0.1251") == "0.13" and round_money("0.1251", "away") == "0.13" and round_money("0.1249", "away") == "0.12"
assert round_money("0.12500001") == "0.13" and round_money("0.12499999", "away") == "0.12"
assert round_money("3") == "3.00" and round_money("3.1") == "3.10" and round_money("3.14") == "3.14" and round_money("0") == "0.00"
assert round_money("0.005") == "0.00" and round_money("0.005", "away") == "0.01" and round_money("0.015") == "0.02" and round_money("0.025") == "0.02"
assert round_money("-0.005") == "0.00" and round_money("-0.004") == "0.00" and round_money("-0.004", "away") == "0.00"
assert round_money("-0.005", "away") == "-0.01"
assert round_money("0.995") == "1.00" and round_money("0.995", "away") == "1.00" and round_money("9.999") == "10.00"
assert round_money("123456789.125") == "123456789.12" and round_money("123456789.125", "away") == "123456789.13"
assert round_money("0.125", mode="even") == "0.12" and round_money("0.125", mode="away") == "0.13"
for bad in ("abc", "", " 1", "1e2", "nan", "inf", "1,5", "--1", "+1", "."):
    assert raises(ValueError, round_money, bad), bad
for bad in ("EVEN", "up", "", "half"):
    assert raises(ValueError, round_money, "1.5", bad), bad
assert raises(TypeError, round_money, "1.5", None)
for bad in (5, 1.5, None, b"1"):
    assert raises(TypeError, round_money, bad), bad
assert raises(TypeError, round_money, "1.5", 3)''',
    solution=r'''import re
from decimal import Decimal, ROUND_HALF_EVEN, ROUND_HALF_UP

_NUMBER = re.compile(r"-?[0-9]+(\.[0-9]+)?\Z")


def _parse(text, max_places):
    if type(text) is not str:
        raise TypeError("a price must be a string")
    if not _NUMBER.match(text):
        raise ValueError("not a plain decimal number: " + repr(text))
    value = Decimal(text)
    if max_places is not None and -value.as_tuple().exponent > max_places:
        raise ValueError("too many decimals: " + repr(text))
    return value


def add_prices(prices):
    if type(prices) is not list:
        raise TypeError("prices must be a list")
    total = Decimal("0")
    for text in prices:
        total += _parse(text, 2)
    return format(total.quantize(Decimal("0.01")), "f")


def round_money(text, mode="even"):
    if type(mode) is not str:
        raise TypeError("mode must be a string")
    value = _parse(text, None)
    if mode == "even":
        rule = ROUND_HALF_EVEN
    elif mode == "away":
        rule = ROUND_HALF_UP
    else:
        raise ValueError("mode must be 'even' or 'away'")
    result = value.quantize(Decimal("0.01"), rounding=rule)
    if result == 0:
        result = abs(result)
    return format(result, "f")''',
    explanation=r'''`decimal.Decimal` keeps numbers in base 10, so `0.1 + 0.2` is exactly `0.3`, as in C# `decimal`. The two things that go wrong are the **input** and the **rounding rule**. Parsing goes through a strict pattern before `Decimal` sees the text, because `Decimal` happily accepts `"nan"`, `"inf"`, `"1e2"` and surrounding spaces, and a price that came from a webhook must not.

Rounding a midpoint is a business rule, not a detail. Banker's rounding (`ROUND_HALF_EVEN`, the C# default) sends `0.125` to `0.12` and `0.135` to `0.14`, so errors cancel over many rows. Away-from-zero is `ROUND_HALF_UP` in Python's naming (the decimal module's "up" means away from zero), which sends `0.125` to `0.13`. The values in the tests are exact in `Decimal`; in `float`, `1.005` is stored as slightly less than `1.005` and rounds the wrong way, which is the bug the exercise guards against.''',
    hints=[
        r'''Validate the text with a regular expression before building a `Decimal`.''',
        r'''Python's `ROUND_HALF_UP` rounds a midpoint away from zero; `ROUND_HALF_EVEN` is the banker's rule.''',
        r'''`format(value, "f")` prints a `Decimal` without an exponent.''',
    ],
),
]
