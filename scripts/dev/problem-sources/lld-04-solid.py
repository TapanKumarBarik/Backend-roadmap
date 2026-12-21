# LLD 04 (SOLID principles): three problems on injected collaborators, a Liskov contract check, and adding behaviour by registering instead of editing.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-04-solid.py
LECTURE = 'lld/04-solid-principles/README.md'

PROBLEMS = [
P(
    slug='order-processor-di', title='Order Processor with Injected Parts', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write an OrderProcessor that gets its repository, notifier and tax rule from outside, checks input before touching any of them, and stops when a step fails.',
    related=[
        {'slug': 'tax-by-region', 'why': 'Adds behaviour by registering, with no edit to the calculator.'},
        {'slug': 'gateway-contract-check', 'why': 'Tests that every implementation keeps the same contract.'},
    ],
    statement=r'''`OrderProcessor` orchestrates a checkout but owns no database, no mail code and no tax rule: it **receives** them (dependency injection). The three parts are any objects with these methods:

- `repository.save(order_id, total)` stores the order.
- `notifier.send(email, message)` tells the customer.
- `tax.calculate(subtotal)` returns the tax for a subtotal (whole cents).

Write `OrderProcessor(repository, notifier, tax)`:

- If any of the three is `None`, raise `ValueError` straight away (fail at wiring time).
- `process(order_id, email, subtotal)`: `subtotal` is a whole number of cents, at least 0, otherwise `ValueError` **before any of the three parts is called**.
- Then: `total = subtotal + tax.calculate(subtotal)`, then `repository.save(order_id, total)`, then `notifier.send(email, f"Order {order_id} confirmed: {total}")`, in that order, and return `total`.
- If a step raises, the error is **not** swallowed, and the later steps do **not** run (a customer is never told about an order that was not saved).

**Examples**

```python
processor = OrderProcessor(repo, notifier, tax)   # tax adds 8 %
processor.process("o-1", "a@b.com", 10000)         # 10800
# repo.save("o-1", 10800) then notifier.send("a@b.com", "Order o-1 confirmed: 10800")
```''',
    starter=r'''class OrderProcessor:
    def __init__(self, repository, notifier, tax):
        ...

    def process(self, order_id, email, subtotal):
        ...''',
    tests=r'''class Log:
    def __init__(self):
        self.calls = []

class Repo:
    def __init__(self, log, fail=False):
        self.log, self.fail = log, fail
    def save(self, order_id, total):
        self.log.calls.append(("save", order_id, total))
        if self.fail:
            raise RuntimeError("db down")

class Notifier:
    def __init__(self, log):
        self.log = log
    def send(self, email, message):
        self.log.calls.append(("send", email, message))

class Tax:
    def __init__(self, log, percent=8):
        self.log, self.percent = log, percent
    def calculate(self, subtotal):
        self.log.calls.append(("tax", subtotal))
        return subtotal * self.percent // 100

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

log = Log()
p = OrderProcessor(Repo(log), Notifier(log), Tax(log))
assert p.process("o-1", "a@b.com", 10000) == 10800
assert log.calls == [("tax", 10000), ("save", "o-1", 10800), ("send", "a@b.com", "Order o-1 confirmed: 10800")]
log2 = Log()
free = OrderProcessor(Repo(log2), Notifier(log2), Tax(log2, percent=0))
assert free.process("o-2", "x@y.z", 500) == 500 and log2.calls[1] == ("save", "o-2", 500)
assert OrderProcessor(Repo(Log()), Notifier(Log()), Tax(Log())).process("z", "e", 0) == 0
bad = Log()
q = OrderProcessor(Repo(bad), Notifier(bad), Tax(bad))
assert raises(ValueError, q.process, "o", "e", -1) and raises(ValueError, q.process, "o", "e", 1.5) and raises(ValueError, q.process, "o", "e", True)
assert bad.calls == []
assert raises(ValueError, OrderProcessor, None, Notifier(bad), Tax(bad))
assert raises(ValueError, OrderProcessor, Repo(bad), None, Tax(bad))
assert raises(ValueError, OrderProcessor, Repo(bad), Notifier(bad), None)
broken = Log()
r = OrderProcessor(Repo(broken, fail=True), Notifier(broken), Tax(broken))
assert raises(RuntimeError, r.process, "o-3", "e", 100)
assert broken.calls == [("tax", 100), ("save", "o-3", 108)]
class BrokenTax:
    def calculate(self, subtotal):
        raise KeyError("no rate")
l3 = Log()
t = OrderProcessor(Repo(l3), Notifier(l3), BrokenTax())
assert raises(KeyError, t.process, "o-4", "e", 100) and l3.calls == []
l4 = Log()
a, b = Repo(l4), Repo(Log())
assert OrderProcessor(a, Notifier(l4), Tax(l4)).process("o-5", "e", 100) == 108 and len(b.log.calls) == 0''',
    solution=r'''class OrderProcessor:
    def __init__(self, repository, notifier, tax):
        if repository is None or notifier is None or tax is None:
            raise ValueError("repository, notifier and tax are all required")
        self._repository = repository
        self._notifier = notifier
        self._tax = tax

    def process(self, order_id, email, subtotal):
        if type(subtotal) is not int or subtotal < 0:
            raise ValueError("subtotal must be a whole number of cents, at least 0")
        total = subtotal + self._tax.calculate(subtotal)
        self._repository.save(order_id, total)
        self._notifier.send(email, f"Order {order_id} confirmed: {total}")
        return total''',
    explanation=r'''The processor only knows the **shape** of its three parts (`save`, `send`, `calculate`), never a concrete database or mail class, so a test can hand it recording fakes, and production can hand it the real thing. That is dependency inversion, and wiring the concrete parts is the job of the program's start-up code, not of this class.

Input is checked **before** any collaborator is called, so a bad subtotal causes no tax lookup, no save and no message. The three steps run in a fixed order and nothing catches an exception, so when `save` raises, `send` never runs: the customer is never told about an order that was not stored. Checking the parts for `None` in the constructor moves a wiring mistake to start-up instead of the first real order.''',
    hints=[
        r'''Store the three parts in private attributes; check for `None` in `__init__`.''',
        r'''Validate the subtotal first, then call tax, then save, then send. Do not use `try`/`except`.''',
        r'''`type(subtotal) is not int` rejects floats and `True`.''',
    ],
),
P(
    slug='gateway-contract-check', title='Gateway Contract Check', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write the contract test from the Liskov lesson: run the same probes against any gateway and report which ones broke the contract.',
    related=[
        {'slug': 'order-processor-di', 'why': 'Also about code that works with any object that keeps a contract.'},
        {'slug': 'tax-by-region', 'why': 'Also about adding implementations without editing the caller.'},
    ],
    statement=r'''A **payment gateway** is any object with `charge(user_id, cents)`. Its contract: for any input it **returns a `bool`** (a decline is `False`); it never raises for an ordinary decline.

Write `violations(gateway, probes)`:

- `probes` is a list of `(user_id, cents)` pairs.
- Call `gateway.charge(user_id, cents)` for **every** probe, in order. Do not stop at the first problem.
- A probe is a **violation** when the call raises any exception, or when the result is not exactly a `bool` (`True` or `False`; a number, text or `None` counts as a violation).
- Return a list of `(user_id, cents, reason)` for each violation, in probe order, where `reason` is `"raised"` or `"not a bool"`. An empty list means the gateway keeps the contract.

**Examples**

```python
probes = [("kyc_1", 100), ("anon", 100)]
violations(StripeGateway(), probes)      # []
violations(StrictCrypto(), probes)       # [('anon', 100, 'raised')]
```''',
    starter=r'''def violations(gateway, probes):
    ...''',
    tests=r'''class Good:
    def charge(self, user_id, cents):
        return 0 < cents <= 500
class Strict:
    def charge(self, user_id, cents):
        if not user_id.startswith("kyc_"):
            raise RuntimeError("KYC missing")
        return True
class Sloppy:
    def charge(self, user_id, cents):
        if cents == 0:
            return None
        if cents < 0:
            return 0
        if cents == 7:
            return "yes"
        return True
class Counting:
    def __init__(self):
        self.seen = []
    def charge(self, user_id, cents):
        self.seen.append((user_id, cents))
        return len(self.seen) > 1

probes = [("kyc_1", 100), ("anon", 100), ("kyc_1", 10**9), ("anon", 0)]
assert violations(Good(), probes) == []
assert violations(Strict(), probes) == [("anon", 100, "raised"), ("anon", 0, "raised")]
assert violations(Sloppy(), [("u", 5), ("u", 0), ("u", -1), ("u", 7), ("u", 9)]) == [("u", 0, "not a bool"), ("u", -1, "not a bool"), ("u", 7, "not a bool")]
assert violations(Good(), []) == []
c = Counting()
assert violations(c, probes) == [] and c.seen == probes
class OnlyFalse:
    def charge(self, user_id, cents):
        return False
assert violations(OnlyFalse(), probes) == []
class Mixed:
    def charge(self, user_id, cents):
        if user_id == "boom":
            raise ValueError("x")
        if user_id == "num":
            return 1
        return True
assert violations(Mixed(), [("ok", 1), ("boom", 1), ("num", 1), ("ok", 2), ("boom", 2)]) == [("boom", 1, "raised"), ("num", 1, "not a bool"), ("boom", 2, "raised")]
class KeyFail:
    def charge(self, user_id, cents):
        raise KeyError("missing")
assert violations(KeyFail(), [("a", 1)]) == [("a", 1, "raised")]
res = violations(Strict(), [("anon", 1)])
assert isinstance(res, list) and isinstance(res[0], tuple) and len(res[0]) == 3''',
    solution=r'''def violations(gateway, probes):
    found = []
    for user_id, cents in probes:
        try:
            result = gateway.charge(user_id, cents)
        except Exception:
            found.append((user_id, cents, "raised"))
            continue
        if type(result) is not bool:
            found.append((user_id, cents, "not a bool"))
    return found''',
    explanation=r'''This is how Liskov substitution is **tested**: write the contract once, and run the same probes against every implementation. A subtype that raises where the base promised a return value, or returns something other than a `bool`, is not substitutable, and the list says exactly which input broke it.

The `try` is inside the loop so one raising probe does not hide the rest, and `continue` skips the type check for a call that already failed. `type(result) is not bool` is deliberate: `isinstance(1, bool)` is false but `isinstance(True, int)` is true, so comparing the exact type is the only way to reject `1` and `0` while accepting `True` and `False`.''',
    hints=[
        r'''Loop over the probes. Put the `try`/`except` inside the loop, around one `charge` call.''',
        r'''Use `continue` after recording a raise, so you do not also check the type.''',
        r'''`type(result) is not bool` rejects `1`, `0` and `None`.''',
    ],
),
P(
    slug='tax-by-region', title='Tax by Region', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a tax calculator where a new region is added by registering a rate, never by editing the calculator.',
    related=[
        {'slug': 'order-processor-di', 'why': 'The processor there takes a rule like this one from outside.'},
        {'slug': 'gateway-contract-check', 'why': 'Also about adding implementations without editing the caller.'},
    ],
    statement=r'''A shop sells in several regions, each with its own tax rate in whole percent. Today the code is a ladder of `if region == "EU": ... elif region == "US": ...`. Write a `TaxCalculator` where a **new region is a call, not an edit**:

- `TaxCalculator()` starts with no regions.
- `register(region, percent)` adds a region. `region` is non-empty text and `percent` a whole number from 0 to 100, otherwise `ValueError`. Registering a region that already exists raises `ValueError` (and changes nothing).
- `tax(region, subtotal)` returns the tax in cents for a subtotal in cents (a whole number of at least 0, otherwise `ValueError`), **rounded half up** using whole-number arithmetic: `(subtotal * percent + 50) // 100`. An unknown region raises `KeyError`.
- `regions()` returns a **sorted tuple** of the registered region names.

**Examples**

```python
calc = TaxCalculator()
calc.register("US", 8)
calc.register("DE", 19)
calc.tax("US", 10000)     # 800
calc.tax("DE", 1050)      # 200   (199.5 rounds up)
calc.regions()            # ('DE', 'US')
```''',
    starter=r'''class TaxCalculator:
    def __init__(self):
        ...

    def register(self, region, percent):
        ...

    def tax(self, region, subtotal):
        ...

    def regions(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

calc = TaxCalculator()
assert calc.regions() == ()
calc.register("US", 8)
calc.register("DE", 19)
assert calc.tax("US", 10000) == 800
assert calc.tax("DE", 1050) == 200
assert calc.tax("US", 0) == 0
assert calc.regions() == ("DE", "US") and isinstance(calc.regions(), tuple)
calc.register("AE", 0)
assert calc.tax("AE", 99999) == 0 and calc.regions() == ("AE", "DE", "US")
assert calc.tax("US", 6) == 0 and calc.tax("US", 7) == 1
assert calc.tax("US", 62) == 5 and calc.tax("US", 63) == 5
calc.register("FULL", 100)
assert calc.tax("FULL", 1234) == 1234
assert raises(KeyError, calc.tax, "XX", 100)
assert raises(ValueError, calc.register, "US", 9) and calc.tax("US", 10000) == 800
assert raises(ValueError, calc.register, "", 5) and raises(ValueError, calc.register, 5, 5)
assert raises(ValueError, calc.register, "NEW", -1) and raises(ValueError, calc.register, "NEW", 101) and raises(ValueError, calc.register, "NEW", 7.5) and raises(ValueError, calc.register, "NEW", True)
assert "NEW" not in calc.regions()
assert raises(ValueError, calc.tax, "US", -1) and raises(ValueError, calc.tax, "US", 1.5) and raises(ValueError, calc.tax, "US", True)
assert raises(KeyError, calc.tax, "NEW", 100)
other = TaxCalculator()
assert other.regions() == ()
other.register("US", 10)
assert other.tax("US", 100) == 10 and calc.tax("US", 100) == 8
assert calc.tax("DE", 100) == 19
assert calc.tax("DE", 5) == 1''',
    solution=r'''class TaxCalculator:
    def __init__(self):
        self._rates = {}

    def register(self, region, percent):
        if not isinstance(region, str) or not region:
            raise ValueError("region must be non-empty text")
        if type(percent) is not int or not 0 <= percent <= 100:
            raise ValueError("percent must be a whole number from 0 to 100")
        if region in self._rates:
            raise ValueError(f"{region} is already registered")
        self._rates[region] = percent

    def tax(self, region, subtotal):
        if type(subtotal) is not int or subtotal < 0:
            raise ValueError("subtotal must be a whole number of cents, at least 0")
        percent = self._rates[region]
        return (subtotal * percent + 50) // 100

    def regions(self):
        return tuple(sorted(self._rates))''',
    explanation=r'''The calculator contains **no region names**. The rates live in a dictionary that callers fill with `register`, so supporting a new region is a new call at start-up and `tax` is never edited: that is the open/closed principle with the smallest possible mechanism (a data table). If a region needed a rule that is not a percentage, the next step would be a rule **object** with a `calculate` method, as in the lecture's `TaxStrategy`.

`(subtotal * percent + 50) // 100` rounds half up using only whole numbers, so there is no float to drift: `1050 * 19 = 19950`, plus 50 is 20000, divided by 100 is 200. `register` checks everything before it stores, so a refused call changes nothing, and `self._rates[region]` raises `KeyError` by itself for an unknown region.''',
    hints=[
        r'''Keep a private dictionary from region to percent. `tax` is one lookup and one expression.''',
        r'''Check all the arguments in `register` before you store anything.''',
        r'''Use the exact expression `(subtotal * percent + 50) // 100`.''',
    ],
),
]
