# LLD 03 (Generics, exceptions and value objects): three problems on a value object that validates itself, money that cannot mix currencies, and a repository with typed errors.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-03-value-objects-errors.py
LECTURE = 'lld/03-generics-exceptions-and-value-objects/README.md'

PROBLEMS = [
P(
    slug='email-value-object', title='Email Value Object', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write an Email value object that is valid from the moment it exists, equal by value, and has a parse that reports a reason instead of raising.',
    related=[
        {'slug': 'money-value-object', 'why': 'Also an immutable value that checks itself in the constructor.'},
        {'slug': 'typed-repository', 'why': 'Also about telling a caller exactly what went wrong.'},
    ],
    statement=r'''Passing a raw string around means everyone re-checks it. Write a class `Email` so that **an invalid one cannot exist**:

- `Email(raw)` strips spaces from both ends and lowercases the text, then checks it. It is valid when it has **exactly one `@`**, something before the `@`, a domain after it that contains a `.` which is **neither its first nor its last character**, and **no spaces** anywhere. Otherwise raise `ValueError`. (`raw` that is not text also raises `ValueError`.)
- `value` is a read-only property: the cleaned text.
- Two emails with the same cleaned text are equal (`==`) and hash the same, so they work in a set. An `Email` is never equal to a plain string.
- `str(email)` is the cleaned text.
- `Email.parse(raw)` is a class method that **never raises**. It returns a pair `(email, error)`: on success `(Email, None)`, on failure `(None, "invalid email")`.

**Examples**

```python
Email("  Asha@Example.com ").value        # 'asha@example.com'
Email("a@b.co") == Email("A@B.CO")        # True
Email.parse("nope")                        # (None, 'invalid email')
Email.parse("a@b.co")[1]                   # None
```''',
    starter=r'''class Email:
    def __init__(self, raw):
        ...

    @property
    def value(self):
        ...

    @classmethod
    def parse(cls, raw):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert Email("  Asha@Example.com ").value == "asha@example.com"
assert str(Email("A@B.CO")) == "a@b.co"
assert Email("a@b.co") == Email("A@B.CO") and Email("a@b.co") != Email("c@b.co")
assert Email("a@b.co") != "a@b.co"
assert len({Email("a@b.co"), Email("A@b.co"), Email("x@y.io")}) == 2
assert raises(ValueError, Email, "nope") and raises(ValueError, Email, "")
assert raises(ValueError, Email, "a@b") and raises(ValueError, Email, "@b.co") and raises(ValueError, Email, "a@")
assert raises(ValueError, Email, "a@@b.co") and raises(ValueError, Email, "a@b@c.co")
assert raises(ValueError, Email, "a b@c.co") and raises(ValueError, Email, "a@b .co")
assert raises(ValueError, Email, "a@.co") and raises(ValueError, Email, "a@b.")
assert raises(ValueError, Email, None) and raises(ValueError, Email, 42)
assert Email("first.last+tag@sub.example.org").value == "first.last+tag@sub.example.org"
assert raises(AttributeError, setattr, Email("a@b.co"), "value", "x@y.zz")
assert Email.parse("A@B.CO")[1] is None and Email.parse("A@B.CO")[0] == Email("a@b.co")
assert Email.parse("nope") == (None, "invalid email")
assert Email.parse(None) == (None, "invalid email") and Email.parse("a@b") == (None, "invalid email")
assert isinstance(Email.parse("a@b.co")[0], Email)
assert Email.parse(" a@b.co ")[0].value == "a@b.co"''',
    solution=r'''class Email:
    def __init__(self, raw):
        if not isinstance(raw, str):
            raise ValueError("email must be text")
        text = raw.strip().lower()
        local, at, domain = text.partition("@")
        valid = (
            at == "@"
            and local != ""
            and "@" not in domain
            and " " not in text
            and "." in domain
            and not domain.startswith(".")
            and not domain.endswith(".")
        )
        if not valid:
            raise ValueError(f"invalid email: {raw!r}")
        self._value = text

    @property
    def value(self):
        return self._value

    @classmethod
    def parse(cls, raw):
        try:
            return cls(raw), None
        except ValueError:
            return None, "invalid email"

    def __eq__(self, other):
        return isinstance(other, Email) and self._value == other._value

    def __hash__(self):
        return hash(self._value)

    def __str__(self):
        return self._value''',
    explanation=r'''All the checking is in `__init__`, so the rest of a program that holds an `Email` never has to ask "is this valid?". The text is cleaned **first** (strip, lowercase), and then checked, so `"  Asha@Example.com "` and `"asha@example.com"` are the same value.

`partition("@")` splits at the first `@`; checking `"@" not in domain` then rules out a second one. A value object is equal **by value**, so `__eq__` compares the cleaned text and `__hash__` hashes it (defining `__eq__` removes the default hash). Comparing with `isinstance(other, Email)` is why an `Email` never equals a plain string.

`parse` is the "expected failure" door: it catches the constructor's `ValueError` and returns a pair with a reason, so a form handler can show the message without a `try`.''',
    hints=[
        r'''Clean the text first, then check it, and keep the cleaned text in a private attribute.''',
        r'''`text.partition("@")` gives you `(before, "@" or "", after)` in one step.''',
        r'''`parse` can call the constructor inside a `try` and turn a `ValueError` into `(None, "invalid email")`.''',
    ],
),
P(
    slug='money-value-object', title='Money Value Object', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write an immutable Money in whole cents with a currency, where adding two currencies is a programmer error with its own exception type.',
    related=[
        {'slug': 'email-value-object', 'why': 'Also validated once, in the constructor.'},
        {'slug': 'typed-repository', 'why': 'Also about an error type that callers can catch precisely.'},
    ],
    statement=r'''Write the class `Money` and an error class `CurrencyMismatch`:

- `CurrencyMismatch` is a subclass of `ValueError`.
- `Money(cents, currency)`: `cents` is a whole number of at least 0 and `currency` is exactly **three upper-case letters** (`"USD"`). Otherwise raise `ValueError`. (A `bool` is not a whole number here.)
- `cents` and `currency` are read-only properties.
- `add(other)` returns a **new** `Money` with the cents added. If the currencies differ it raises `CurrencyMismatch`. If `other` is not a `Money`, raise `TypeError`.
- `times(qty)` returns a new `Money` with the cents multiplied. `qty` must be a whole number of at least 0, otherwise `ValueError`.
- Two `Money` are equal when cents and currency are equal; they hash the same and can be put in a set.
- `str(money)` is the amount with two decimals, a space, and the currency: `Money(1250, "USD")` gives `"12.50 USD"`.

**Examples**

```python
price = Money(1999, "USD")
price.times(3) == Money(5997, "USD")      # True
str(price.add(Money(1, "USD")))            # '20.00 USD'
price.add(Money(1, "EUR"))                  # raises CurrencyMismatch
```''',
    starter=r'''class CurrencyMismatch(ValueError):
    pass


class Money:
    def __init__(self, cents, currency):
        ...

    @property
    def cents(self):
        ...

    @property
    def currency(self):
        ...

    def add(self, other):
        ...

    def times(self, qty):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert issubclass(CurrencyMismatch, ValueError)
price = Money(1999, "USD")
assert price.cents == 1999 and price.currency == "USD"
assert price.times(3) == Money(5997, "USD") and price.times(0) == Money(0, "USD")
assert price.add(Money(1, "USD")) == Money(2000, "USD")
assert price == Money(1999, "USD") and price != Money(1999, "EUR") and price != Money(2000, "USD")
assert price != 1999
assert str(Money(1250, "USD")) == "12.50 USD" and str(Money(5, "EUR")) == "0.05 EUR" and str(Money(0, "GBP")) == "0.00 GBP"
assert str(Money(123456, "USD")) == "1234.56 USD"
assert raises(CurrencyMismatch, price.add, Money(1, "EUR"))
assert raises(TypeError, price.add, 5) and raises(TypeError, price.add, None)
assert raises(ValueError, Money, -1, "USD") and raises(ValueError, Money, 1.5, "USD") and raises(ValueError, Money, True, "USD")
assert raises(ValueError, Money, 1, "usd") and raises(ValueError, Money, 1, "US") and raises(ValueError, Money, 1, "USDD")
assert raises(ValueError, Money, 1, "U5D") and raises(ValueError, Money, 1, None) and raises(ValueError, Money, 1, 5)
assert raises(ValueError, price.times, -1) and raises(ValueError, price.times, 1.5) and raises(ValueError, price.times, True)
assert raises(AttributeError, setattr, price, "cents", 1) and raises(AttributeError, setattr, price, "currency", "EUR")
assert price.cents == 1999
a = price.add(Money(1, "USD"))
assert a is not price and price.cents == 1999
assert len({Money(5, "USD"), Money(5, "USD"), Money(5, "EUR")}) == 2
assert {Money(5, "USD"): "five"}[Money(5, "USD")] == "five"''',
    solution=r'''class CurrencyMismatch(ValueError):
    pass


class Money:
    def __init__(self, cents, currency):
        if type(cents) is not int or cents < 0:
            raise ValueError("cents must be a whole number of at least 0")
        if not (isinstance(currency, str) and len(currency) == 3 and currency.isascii() and currency.isalpha() and currency.isupper()):
            raise ValueError("currency must be three upper-case letters")
        self._cents = cents
        self._currency = currency

    @property
    def cents(self):
        return self._cents

    @property
    def currency(self):
        return self._currency

    def add(self, other):
        if not isinstance(other, Money):
            raise TypeError("can only add Money to Money")
        if other._currency != self._currency:
            raise CurrencyMismatch(f"{self._currency} vs {other._currency}")
        return Money(self._cents + other._cents, self._currency)

    def times(self, qty):
        if type(qty) is not int or qty < 0:
            raise ValueError("qty must be a whole number of at least 0")
        return Money(self._cents * qty, self._currency)

    def __eq__(self, other):
        return isinstance(other, Money) and (self._cents, self._currency) == (other._cents, other._currency)

    def __hash__(self):
        return hash((self._cents, self._currency))

    def __str__(self):
        return f"{self._cents // 100}.{self._cents % 100:02d} {self._currency}"''',
    explanation=r'''Money is a **value object**: it checks itself once in the constructor, has no setters, and every "change" (`add`, `times`) builds a **new** object, so two places holding the same price can never disturb each other.

Mixing currencies is a **programmer error**, not something a correct caller should expect, so it raises, with its own subclass `CurrencyMismatch` so a caller who wants to can catch exactly that. `type(x) is not int` also rejects `True`, which `isinstance(True, int)` would let through.

Cents are stored as an `int`, so `str` uses integer division: `1250 // 100` is `12` and `1250 % 100` is `50`, formatted with two digits. No float is involved, so there is nothing to drift.''',
    hints=[
        r'''Store `cents` and `currency` in private attributes with read-only properties.''',
        r'''Define `__eq__` and `__hash__` together, both based on the pair `(cents, currency)`.''',
        r'''For the text, use `cents // 100` and `cents % 100` with `:02d`, not a float.''',
    ],
),
P(
    slug='typed-repository', title='Typed Repository', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a repository for any entity that has an id, whose two error types carry the id, and where a failed add changes nothing.',
    related=[
        {'slug': 'email-value-object', 'why': 'Also about reporting an expected problem precisely.'},
        {'slug': 'money-value-object', 'why': 'Also about error classes callers can catch on purpose.'},
    ],
    statement=r'''An **entity** is any object with an `id` attribute. Write two error classes and a repository that stores any entity by its id:

- `DuplicateId(Exception)` and `NotFound(Exception)`. Each takes the id and keeps it as `entity_id`. `str(error)` for either one contains the id.
- `Repository()` starts empty.
- `add(entity)` stores it under `entity.id`. If that id is already stored it raises `DuplicateId` and **changes nothing**.
- `get(entity_id)` returns the stored entity, or raises `NotFound`.
- `find(entity_id)` returns the stored entity, or `None` when there is no such id (it never raises).
- `remove(entity_id)` removes and returns the entity, or raises `NotFound`.
- `all()` returns a **tuple** of the entities in the order they were added (a copy).
- `len(repo)` is the number of stored entities.

The repository must work for **any** kind of entity, and must not check what type it holds.

**Examples**

```python
repo = Repository()
repo.add(customer)               # customer.id == "c1"
repo.get("c1") is customer       # True
repo.add(customer)               # raises DuplicateId (entity_id == "c1")
repo.find("zz")                  # None
```''',
    starter=r'''class DuplicateId(Exception):
    def __init__(self, entity_id):
        ...


class NotFound(Exception):
    def __init__(self, entity_id):
        ...


class Repository:
    def __init__(self):
        ...

    def add(self, entity):
        ...

    def get(self, entity_id):
        ...

    def find(self, entity_id):
        ...

    def remove(self, entity_id):
        ...

    def all(self):
        ...

    def __len__(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Customer:
    def __init__(self, id, name):
        self.id = id
        self.name = name

class Product:
    def __init__(self, id):
        self.id = id

repo = Repository()
assert len(repo) == 0 and repo.all() == ()
c1, c2 = Customer("c1", "Asha"), Customer("c2", "Ravi")
repo.add(c1)
repo.add(c2)
assert len(repo) == 2 and repo.get("c1") is c1 and repo.get("c2") is c2
assert repo.all() == (c1, c2) and isinstance(repo.all(), tuple)
assert raises(DuplicateId, repo.add, Customer("c1", "Other")) and repo.get("c1") is c1 and len(repo) == 2
assert repo.all() == (c1, c2)
try:
    repo.add(Customer("c2", "X"))
except DuplicateId as e:
    assert e.entity_id == "c2" and "c2" in str(e)
assert repo.find("c1") is c1 and repo.find("zz") is None
assert raises(NotFound, repo.get, "zz")
try:
    repo.get("zz")
except NotFound as e:
    assert e.entity_id == "zz" and "zz" in str(e)
assert not issubclass(NotFound, DuplicateId) and not issubclass(DuplicateId, NotFound)
assert repo.remove("c1") is c1 and len(repo) == 1 and repo.find("c1") is None
assert raises(NotFound, repo.remove, "c1") and len(repo) == 1
assert repo.all() == (c2,)
repo.add(c1)
assert repo.all() == (c2, c1)
mixed = Repository()
mixed.add(Product("p1"))
mixed.add(Customer("p2", "Z"))
assert len(mixed) == 2 and mixed.get("p1").id == "p1"
snap = mixed.all()
mixed.add(Product("p3"))
assert len(snap) == 2 and len(mixed.all()) == 3
other = Repository()
assert len(other) == 0 and len(repo) == 2
assert issubclass(DuplicateId, Exception) and issubclass(NotFound, Exception)
n = Repository()
n.add(Product(7))
assert n.get(7).id == 7 and n.find("7") is None''',
    solution=r'''class DuplicateId(Exception):
    def __init__(self, entity_id):
        super().__init__(f"duplicate id {entity_id}")
        self.entity_id = entity_id


class NotFound(Exception):
    def __init__(self, entity_id):
        super().__init__(f"no entity with id {entity_id}")
        self.entity_id = entity_id


class Repository:
    def __init__(self):
        self._items = {}

    def add(self, entity):
        if entity.id in self._items:
            raise DuplicateId(entity.id)
        self._items[entity.id] = entity

    def get(self, entity_id):
        if entity_id not in self._items:
            raise NotFound(entity_id)
        return self._items[entity_id]

    def find(self, entity_id):
        return self._items.get(entity_id)

    def remove(self, entity_id):
        if entity_id not in self._items:
            raise NotFound(entity_id)
        return self._items.pop(entity_id)

    def all(self):
        return tuple(self._items.values())

    def __len__(self):
        return len(self._items)''',
    explanation=r'''The repository only ever uses `entity.id`, so it works for customers, products and anything else with an `id`: one implementation, no per-entity copies. (In a typed language you would write `Repository[T]` with a bound such as `HasId`; Python's duck typing gives you the same result without declaring it.)

Each error type carries the **data** (`entity_id`) as well as a message, so a caller can react to it instead of parsing text, and the two types are separate so a caller can catch exactly the one it expects. `add` checks **before** it stores, so a refused call leaves the repository untouched. `get` raises because "not there" is a bug when you expected it; `find` returns `None` for the callers who think absence is normal. `all()` returns a tuple copy, so nobody can edit the inside.''',
    hints=[
        r'''Store the entities in a private dictionary keyed by `entity.id`. A dictionary also remembers insertion order.''',
        r'''Give each error class an `__init__` that calls `super().__init__(message)` and sets `self.entity_id`.''',
        r'''In `add`, raise before you store anything. `dict.get` returns `None` for a missing key, which is all `find` needs.''',
    ],
),
]
