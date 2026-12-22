# LLD 20 (Anti-patterns and code smells): three problems. A validated value object; a rich order that owns its rules; naming smells as smell -> principle -> refactoring.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-20-smells.py
L = 'lld/20-anti-patterns-and-code-smells/README.md'

PROBLEMS = [
P(
    slug='strict-email-address', title='Primitive Obsession: An EmailAddress Value Object', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='Replace a raw string with a small immutable value object that validates once, normalises, and compares by value.',
    related=[
        {'slug': 'rich-order-lifecycle', 'why': 'The second smell: rules that belong inside the entity.'},
        {'slug': 'immutable-client-options', 'why': 'Another frozen, validated value.'},
    ],
    statement=r'''A raw `str` for an email is **primitive obsession**: it gets re-validated in five places and nothing stops a bad one travelling. Write a class `EmailAddress`:

`EmailAddress(text)` validates **once**, at construction, and raises `ValueError` otherwise.

Rules (after stripping surrounding whitespace):

- `text` must be a string, with **exactly one** `"@"`.
- The **local** part (before `@`) is 1 to 64 characters from letters, digits and `. _ + -`; it must not start or end with `.` and must not contain `..`.
- The **domain** (after `@`) has **at least two** dot-separated labels; each label is 1 to 63 characters of letters, digits and `-`, and does not start or end with `-`. The whole domain is at most 253 characters.

The address is **normalised to lower case**. Attributes: `local`, `domain`, and `str(email)` returns `"local@domain"`.

It is **immutable** (assigning to an attribute raises `AttributeError`), compares **by value** (`EmailAddress("Ann@Example.com") == EmailAddress("ann@example.com")`), is hashable, and is never equal to a plain string.

**Example**

```python
e = EmailAddress("  Ann.Lee+news@Example.COM ")
(e.local, e.domain, str(e))       # ('ann.lee+news', 'example.com', 'ann.lee+news@example.com')
```''',
    starter=r'''class EmailAddress:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def part1():
    e = EmailAddress("  Ann.Lee+news@Example.COM ")
    assert (e.local, e.domain, str(e)) == ("ann.lee+news", "example.com", "ann.lee+news@example.com")
    assert str(EmailAddress("a@b.co")) == "a@b.co"
    assert EmailAddress("Ann@Example.com") == EmailAddress("ann@example.com")
    assert EmailAddress("a@b.co") != EmailAddress("a@b.com")
    assert EmailAddress("a@b.co") != "a@b.co" and EmailAddress("a@b.co") != None
    assert hash(EmailAddress("A@B.co")) == hash(EmailAddress("a@b.co"))
    assert len({EmailAddress("A@B.co"), EmailAddress("a@b.co"), EmailAddress("c@d.co")}) == 2
    assert str(EmailAddress("a_b-c.d@sub.example-site.org")) == "a_b-c.d@sub.example-site.org"
    assert str(EmailAddress("1@2.io")) == "1@2.io"
    assert EmailAddress("x@y.zz").domain == "y.zz"
    assert str(EmailAddress("\tbob@mail.example.com\n")) == "bob@mail.example.com"
    return True

def part2():
    e = EmailAddress("a@b.co")
    for name in ("local", "domain", "extra", "_local", "_domain"):
        assert raises(AttributeError, setattr, e, name, "x")
    assert str(e) == "a@b.co"
    return True

def part3():
    bad = ["", " ", "ann", "ann@", "@example.com", "ann@@example.com", "a@b@example.com", "ann@example", "ann@.com", "ann@example.",
           "ann@exa mple.com", "an n@example.com", "ann@-example.com", "ann@example-.com", "ann@exa..mple.com", ".ann@example.com",
           "ann.@example.com", "an..n@example.com", "ann!@example.com", "ann@exa_mple.com", "ann@exämple.com", "añn@example.com"]
    for text in bad:
        assert raises(ValueError, EmailAddress, text), text
    for text in (None, 5, b"a@b.co", ["a@b.co"], 1.5):
        assert raises(ValueError, EmailAddress, text)
    return True

def part4():
    assert str(EmailAddress("a" * 64 + "@b.co")) == "a" * 64 + "@b.co"
    assert raises(ValueError, EmailAddress, "a" * 65 + "@b.co")
    label = "x" * 63
    assert str(EmailAddress("a@" + label + ".co")) == "a@" + label + ".co"
    assert raises(ValueError, EmailAddress, "a@" + "x" * 64 + ".co")
    long_ok = ".".join(["a" * 61] * 4) + ".bc"
    assert len(long_ok) == 4 * 61 + 3 + 3 == 250 and str(EmailAddress("a@" + long_ok)) == "a@" + long_ok
    too_long = ".".join(["a" * 63] * 4)
    assert len(too_long) == 255 and raises(ValueError, EmailAddress, "a@" + too_long)
    just = ".".join(["a" * 63, "a" * 63, "a" * 63, "a" * 61])
    assert len(just) == 253 and str(EmailAddress("a@" + just)) == "a@" + just
    over = ".".join(["a" * 63, "a" * 63, "a" * 63, "a" * 62])
    assert len(over) == 254 and raises(ValueError, EmailAddress, "a@" + over)
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''import re

_LOCAL = re.compile(r"[A-Za-z0-9._+-]{1,64}")
_LABEL = re.compile(r"[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?")


class EmailAddress:
    __slots__ = ("_local", "_domain")

    def __init__(self, text):
        if type(text) is not str:
            raise ValueError("email must be a string")
        text = text.strip().lower()
        if text.count("@") != 1:
            raise ValueError("exactly one @ required")
        local, domain = text.split("@")
        if not _LOCAL.fullmatch(local) or local[0] == "." or local[-1] == "." or ".." in local:
            raise ValueError("bad local part")
        labels = domain.split(".")
        if len(domain) > 253 or len(labels) < 2 or not all(_LABEL.fullmatch(x) for x in labels):
            raise ValueError("bad domain")
        object.__setattr__(self, "_local", local)
        object.__setattr__(self, "_domain", domain)

    @property
    def local(self):
        return self._local

    @property
    def domain(self):
        return self._domain

    def __setattr__(self, name, value):
        raise AttributeError("EmailAddress is immutable")

    def __str__(self):
        return self._local + "@" + self._domain

    def __eq__(self, other):
        return isinstance(other, EmailAddress) and str(self) == str(other)

    def __hash__(self):
        return hash(str(self))''',
    explanation=r'''A value object turns "a string that is hopefully an email" into a **type that is always valid**. Validation happens once, in the constructor, so every function that receives an `EmailAddress` can trust it and none needs its own regular expression: the five scattered checks of the smell become one. Normalising to lower case at construction also means `Ann@Example.com` and `ann@example.com` are the same value, which is what a user-facing system wants for lookups.

The class is **immutable** (the properties have no setters and `__setattr__` refuses writes), compares and hashes **by value** (so it works in sets and as a dictionary key) and is deliberately not equal to a plain string, so a raw `str` cannot silently stand in for a validated email. The labels are matched with a strict pattern (letters, digits, inner hyphens, at most 63 characters), and the length limits (64 for the local part, 253 for the domain) are tested at their exact boundaries.''',
    hints=[
        r'''Strip and lower-case first, then require exactly one `@`; validate the local part and each domain label with a regular expression.''',
        r'''Store the two parts and block assignment in `__setattr__`; define `__eq__` and `__hash__` on the normalised string.''',
    ],
),
P(
    slug='rich-order-lifecycle', title='Anemic to Rich: An Order That Owns Its Rules', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='Move the status rules into the Order so that no caller can force an invalid state: pay, ship and cancel are methods that check, not fields anyone can set.',
    related=[
        {'slug': 'strict-email-address', 'why': 'The first smell: primitive obsession.'},
        {'slug': 'smell-report', 'why': 'Naming the anemic model as a smell.'},
    ],
    statement=r'''In an **anemic** model any caller can write `order.status = "SHIPPED"`. A **rich** model makes invalid states unrepresentable. Write:

```python
class IllegalState(Exception): ...

class Order:
    def __init__(self, items): ...
```

- `items` is a non-empty list of `(name, price_cents, quantity)` tuples: `name` a non-empty string, `price_cents` a whole number `> 0`, `quantity` a whole number `>= 1` (`bool` is not a number). Otherwise `ValueError`. The order keeps its **own copy**.
- Properties (read-only; assigning raises `AttributeError`): `status`, `total` (sum of `price * quantity`), `refund_due` (cents, `0` unless cancelled after payment), `items` (a new list of tuples each time) and `history` (a new list of the statuses visited, starting with `"NEW"`).
- `pay(amount)`: allowed only from `NEW`; `amount` must equal `total` exactly, otherwise `ValueError("wrong amount")`; then status `PAID`.
- `ship()`: allowed only from `PAID`; then `SHIPPED`.
- `cancel()`: from `NEW` gives `CANCELLED` with no refund; from `PAID` gives `CANCELLED` and `refund_due = total`; from `SHIPPED` or `CANCELLED` is illegal.
- Any call from a state that does not allow it raises `IllegalState` and **changes nothing** (the history stays as it was).

**Example**

```python
o = Order([("pen", 150, 2), ("ink", 400, 1)])
o.pay(700); o.ship()
o.status        # 'SHIPPED'
o.cancel()      # IllegalState
```''',
    starter=r'''class IllegalState(Exception):
    pass


class Order:
    def __init__(self, items):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def part1():
    o = Order([("pen", 150, 2), ("ink", 400, 1)])
    assert (o.status, o.total, o.refund_due, o.history) == ("NEW", 700, 0, ["NEW"])
    assert o.items == [("pen", 150, 2), ("ink", 400, 1)]
    o.pay(700)
    assert o.status == "PAID" and o.history == ["NEW", "PAID"]
    o.ship()
    assert o.status == "SHIPPED" and o.history == ["NEW", "PAID", "SHIPPED"] and o.refund_due == 0
    return True

def part2():
    one = Order([("a", 1, 1)])
    assert raises(ValueError, one.pay, True) and raises(ValueError, one.pay, 1.0) and one.status == "NEW"
    o = Order([("a", 100, 1)])
    assert raises(IllegalState, o.ship)
    assert raises(ValueError, o.pay, 99) and raises(ValueError, o.pay, 101) and raises(ValueError, o.pay, "100")
    assert o.status == "NEW" and o.history == ["NEW"]
    o.pay(100)
    assert raises(IllegalState, o.pay, 100)
    assert raises(IllegalState, o.pay, 5)
    assert o.status == "PAID" and o.history == ["NEW", "PAID"]
    o.ship()
    for call in (o.ship, o.cancel, lambda: o.pay(100)):
        assert raises(IllegalState, call)
    assert o.status == "SHIPPED" and o.history == ["NEW", "PAID", "SHIPPED"]
    return True

def part3():
    o = Order([("a", 100, 3)])
    o.cancel()
    assert o.status == "CANCELLED" and o.refund_due == 0 and o.history == ["NEW", "CANCELLED"]
    for call in (o.cancel, o.ship, lambda: o.pay(300)):
        assert raises(IllegalState, call)
    assert o.history == ["NEW", "CANCELLED"]
    p = Order([("a", 250, 2)])
    p.pay(500)
    p.cancel()
    assert p.status == "CANCELLED" and p.refund_due == 500 and p.history == ["NEW", "PAID", "CANCELLED"]
    assert raises(IllegalState, p.ship)
    return True

def part4():
    o = Order([("a", 100, 1)])
    for name in ("status", "total", "refund_due", "items", "history"):
        assert raises(AttributeError, setattr, o, name, 1)
    h = o.history
    h.append("HACKED")
    assert o.history == ["NEW"]
    it = o.items
    it.append(("x", 1, 1))
    assert o.items == [("a", 100, 1)]
    src = [("a", 100, 1)]
    o2 = Order(src)
    src.append(("b", 5, 5))
    src[0] = ("z", 1, 1)
    assert o2.total == 100 and o2.items == [("a", 100, 1)]
    for bad in ([], None, "abc", (("a", 1, 1),), [("a", 1)], [("a", 1, 1, 1)], [("", 1, 1)], [(5, 1, 1)], [("a", 0, 1)],
                [("a", -1, 1)], [("a", 1.5, 1)], [("a", True, 1)], [("a", 1, 0)], [("a", 1, 1.5)], [("a", 1, True)], ["ab"], [["a", 1, 1]]):
        assert raises(ValueError, Order, bad)
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''class IllegalState(Exception):
    pass


def _whole(x):
    return type(x) is int


class Order:
    def __init__(self, items):
        if type(items) is not list or not items:
            raise ValueError("items must be a non-empty list")
        clean = []
        for item in items:
            if type(item) is not tuple or len(item) != 3:
                raise ValueError("an item is (name, price_cents, quantity)")
            name, price, qty = item
            if type(name) is not str or name == "" or not _whole(price) or price <= 0 or not _whole(qty) or qty < 1:
                raise ValueError("bad item")
            clean.append((name, price, qty))
        self._items = clean
        self._total = sum(p * q for _, p, q in clean)
        self._status = "NEW"
        self._history = ["NEW"]
        self._refund_due = 0

    @property
    def status(self):
        return self._status

    @property
    def total(self):
        return self._total

    @property
    def refund_due(self):
        return self._refund_due

    @property
    def items(self):
        return list(self._items)

    @property
    def history(self):
        return list(self._history)

    def _move(self, allowed, new):
        if self._status not in allowed:
            raise IllegalState("cannot go from %s to %s" % (self._status, new))
        self._status = new
        self._history.append(new)

    def pay(self, amount):
        if self._status != "NEW":
            raise IllegalState("cannot pay in state %s" % self._status)
        if not _whole(amount) or amount != self._total:
            raise ValueError("wrong amount")
        self._move(("NEW",), "PAID")

    def ship(self):
        self._move(("PAID",), "SHIPPED")

    def cancel(self):
        refund = self._total if self._status == "PAID" else 0
        self._move(("NEW", "PAID"), "CANCELLED")
        self._refund_due = refund''',
    explanation=r'''The status rules live **next to the data they protect**. There is no public setter, so the only way to change state is a method that checks the current state first: `ship()` is legal only from `PAID`, `cancel()` only before shipping, and a refund is owed exactly when a paid order is cancelled. That is "tell, don't ask": the caller says `order.ship()`, instead of reading `status`, deciding, and writing it back, which duplicates the rule in every caller.

An illegal call raises `IllegalState` **before** anything changes, so a rejected request leaves the history exactly as it was. The order copies its items on the way in and returns fresh lists on the way out, so neither the constructor argument nor a returned list can be used to reach the internals. The order of the checks in `pay` is a contract: state first (an `IllegalState`), then the amount (a `ValueError`). A data transfer object may stay a bag of fields; the smell is **domain rules living outside the entity**.''',
    hints=[
        r'''Keep `_status` private and expose read-only properties. One private `_move(allowed, new)` checks the state, then changes it and records the history.''',
        r'''In `cancel`, compute the refund (`total` if paid) before the move, and store it only after the move succeeded.''',
    ],
),
P(
    slug='smell-report', title='Name the Smell: Smell, Principle, Refactoring', topic='python-fundamentals', difficulty='advanced', module=L,
    description='Turn class metrics into the three-beat answer interviewers want: the smell, the principle it breaks and the refactoring, with DTOs excused.',
    related=[
        {'slug': 'rich-order-lifecycle', 'why': 'The fix for an anemic model.'},
        {'slug': 'strict-email-address', 'why': 'The fix for primitive obsession.'},
    ],
    statement=r'''"This is messy" is not an answer. Write `smell_report(classes)` that names each smell, the principle it breaks and the refactoring.

`classes` is a list of dicts with the keys `name` (unique string), `kind` (`"entity"`, `"dto"` or `"service"`), and the non-negative whole numbers `methods`, `setters`, `behaviour_methods`, `responsibilities`, `max_chain` (the longest `a.b().c().d()` chain), `primitive_fields` and `flag_params`.

Check each class for these smells, **in this order**:

1. **God Object**: `methods >= 30` **or** `responsibilities >= 4` → principle `SRP` → `Extract Class`.
2. **Anemic Domain Model**: `kind` is `"entity"` **and** `setters >= 3` **and** `behaviour_methods == 0` → `Encapsulation` → `Move Method`. (A `"dto"` is allowed to be a data bag.)
3. **Train Wreck**: `max_chain >= 4` → `Law of Demeter` → `Hide Delegate`.
4. **Primitive Obsession**: `primitive_fields >= 3` → `Type safety` → `Value Object`.
5. **Flag Argument**: `flag_params >= 1` → `SRP` → `Split Method`.

Return a list of strings `"<name>: <smell> (<principle>) -> <refactoring>"`, classes in input order and each class's smells in the order above. Classes with no smell are left out.

`ValueError` for bad input: a non-list, a non-dict item, a missing or extra key, a duplicate or non-string name, an unknown `kind`, or a count that is negative, not a whole number or a `bool`.

**Example**

```python
smell_report([{"name": "UserManager", "kind": "service", "methods": 34, "setters": 0, "behaviour_methods": 34,
               "responsibilities": 4, "max_chain": 1, "primitive_fields": 5, "flag_params": 0}])
# ['UserManager: God Object (SRP) -> Extract Class', 'UserManager: Primitive Obsession (Type safety) -> Value Object']
```''',
    starter=r'''def smell_report(classes):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def c(name, kind="service", methods=5, setters=0, behaviour=5, resp=1, chain=1, prim=0, flags=0):
    return {"name": name, "kind": kind, "methods": methods, "setters": setters, "behaviour_methods": behaviour,
            "responsibilities": resp, "max_chain": chain, "primitive_fields": prim, "flag_params": flags}

def part1():
    assert smell_report([]) == []
    assert smell_report([c("Clean")]) == []
    got = smell_report([c("UserManager", methods=34, behaviour=34, resp=4, prim=5)])
    assert got == ["UserManager: God Object (SRP) -> Extract Class", "UserManager: Primitive Obsession (Type safety) -> Value Object"]
    assert smell_report([c("A", methods=30)]) == ["A: God Object (SRP) -> Extract Class"]
    assert smell_report([c("A", methods=29)]) == []
    assert smell_report([c("A", resp=4)]) == ["A: God Object (SRP) -> Extract Class"]
    assert smell_report([c("A", resp=3)]) == []
    assert smell_report([c("A", methods=40, resp=9)]) == ["A: God Object (SRP) -> Extract Class"]
    return True

def part2():
    assert smell_report([c("Order", "entity", setters=3, behaviour=0)]) == ["Order: Anemic Domain Model (Encapsulation) -> Move Method"]
    assert smell_report([c("Order", "entity", setters=2, behaviour=0)]) == []
    assert smell_report([c("Order", "entity", setters=3, behaviour=1)]) == []
    assert smell_report([c("OrderDto", "dto", setters=9, behaviour=0)]) == []
    assert smell_report([c("OrderService", "service", setters=9, behaviour=0)]) == []
    assert smell_report([c("T", chain=4)]) == ["T: Train Wreck (Law of Demeter) -> Hide Delegate"]
    assert smell_report([c("T", chain=3)]) == []
    assert smell_report([c("P", prim=3)]) == ["P: Primitive Obsession (Type safety) -> Value Object"]
    assert smell_report([c("P", prim=2)]) == []
    assert smell_report([c("F", flags=1)]) == ["F: Flag Argument (SRP) -> Split Method"]
    assert smell_report([c("F", flags=0)]) == []
    assert smell_report([c("F", flags=5)]) == ["F: Flag Argument (SRP) -> Split Method"]
    return True

def part3():
    everything = c("Blob", "entity", methods=31, setters=4, behaviour=0, resp=5, chain=6, prim=7, flags=2)
    assert smell_report([everything]) == [
        "Blob: God Object (SRP) -> Extract Class",
        "Blob: Anemic Domain Model (Encapsulation) -> Move Method",
        "Blob: Train Wreck (Law of Demeter) -> Hide Delegate",
        "Blob: Primitive Obsession (Type safety) -> Value Object",
        "Blob: Flag Argument (SRP) -> Split Method",
    ]
    mixed = [c("Zed", flags=1), c("Clean"), c("Amy", chain=4, prim=3), c("Bob", "entity", setters=3, behaviour=0)]
    assert smell_report(mixed) == [
        "Zed: Flag Argument (SRP) -> Split Method",
        "Amy: Train Wreck (Law of Demeter) -> Hide Delegate",
        "Amy: Primitive Obsession (Type safety) -> Value Object",
        "Bob: Anemic Domain Model (Encapsulation) -> Move Method",
    ]
    snap = [dict(x) for x in mixed]
    smell_report(mixed)
    assert mixed == snap
    return True

def part4():
    for bad in (None, "x", (c("A"),), [5], ["A"], [c("A"), c("A")], [{"name": "A"}]):
        assert raises(ValueError, smell_report, bad)
    extra = c("A")
    extra["colour"] = 1
    assert raises(ValueError, smell_report, [extra])
    missing = c("A")
    del missing["flag_params"]
    assert raises(ValueError, smell_report, [missing])
    assert raises(ValueError, smell_report, [c(5)])
    assert raises(ValueError, smell_report, [c("A", kind="module")])
    for key, value in (("methods", -1), ("setters", 1.5), ("behaviour_methods", True), ("responsibilities", "2"),
                       ("max_chain", None), ("primitive_fields", -3), ("flag_params", 0.0)):
        bad = c("A")
        bad[key] = value
        assert raises(ValueError, smell_report, [bad]), key
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''_KEYS = {"name", "kind", "methods", "setters", "behaviour_methods", "responsibilities",
         "max_chain", "primitive_fields", "flag_params"}
_COUNTS = ("methods", "setters", "behaviour_methods", "responsibilities", "max_chain", "primitive_fields", "flag_params")


def smell_report(classes):
    if type(classes) is not list:
        raise ValueError("classes must be a list")
    seen = set()
    for item in classes:
        if type(item) is not dict or set(item) != _KEYS:
            raise ValueError("bad class description")
        if type(item["name"]) is not str or item["name"] in seen:
            raise ValueError("names must be unique strings")
        seen.add(item["name"])
        if item["kind"] not in ("entity", "dto", "service"):
            raise ValueError("unknown kind")
        for key in _COUNTS:
            if type(item[key]) is not int or item[key] < 0:
                raise ValueError("counts must be whole numbers >= 0")
    lines = []
    for item in classes:
        name = item["name"]
        found = []
        if item["methods"] >= 30 or item["responsibilities"] >= 4:
            found.append(("God Object", "SRP", "Extract Class"))
        if item["kind"] == "entity" and item["setters"] >= 3 and item["behaviour_methods"] == 0:
            found.append(("Anemic Domain Model", "Encapsulation", "Move Method"))
        if item["max_chain"] >= 4:
            found.append(("Train Wreck", "Law of Demeter", "Hide Delegate"))
        if item["primitive_fields"] >= 3:
            found.append(("Primitive Obsession", "Type safety", "Value Object"))
        if item["flag_params"] >= 1:
            found.append(("Flag Argument", "SRP", "Split Method"))
        for smell, principle, fix in found:
            lines.append("%s: %s (%s) -> %s" % (name, smell, principle, fix))
    return lines''',
    explanation=r'''The function encodes the three-beat answer from the lecture: **smell, principle, refactoring**. Each rule is a measurable symptom that can be spotted in ten seconds (thirty methods or four reasons to change, a data bag with no behaviour, a chain four hops long, three raw primitives, a boolean flag), mapped to the principle it breaks and to the standard fix. The order is fixed so the report is stable and testable.

Two points are the interview content. A **DTO is excused** from the anemic-model rule: a data bag is fine at a boundary, and the smell is only *domain rules living outside an entity*, which is why the rule requires `kind == "entity"`. And thresholds like `>= 30` are judgment calls: say that out loud, and say what you would **not** touch yet. Validating the whole input first (including that a `bool` is not a count) means a bad record fails loudly before any partial report is returned.''',
    hints=[
        r'''Validate every record first. Then for each class build a list of `(smell, principle, refactoring)` in the fixed order and format each one.''',
        r'''The anemic rule needs all three conditions: `entity`, `setters >= 3`, and `behaviour_methods == 0`.''',
    ],
),
]
