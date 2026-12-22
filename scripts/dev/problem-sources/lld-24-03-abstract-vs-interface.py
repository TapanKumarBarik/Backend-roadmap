# LLD 24.3 (Abstract class vs interface): three problems on a template with shared state, interfaces checked by shape, and adding a default method safely.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-03-abstract-vs-interface.py
LECTURE = 'lld/24-oop-interview-questions/03-abstract-class-vs-interface/README.md'

PROBLEMS = [
P(
    slug='abstract-channel-template', title='Abstract Class: A Channel With Shared State', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write an abstract Channel that owns the shared rules and the sent counter, and two channels that only decide how a message is delivered.',
    related=[
        {'slug': 'oop-abstract-report', 'why': 'Also an abstract class with shared code.'},
        {'slug': 'lld-report-template', 'why': 'Also a fixed skeleton with steps for subclasses.'},
    ],
    statement=r'''An abstract class is the right tool when the subclasses **share state or a fixed algorithm**. Build one.

- `Channel(name)` is abstract (`abc.ABC`); `name` must be a non-empty string (after `strip()`), otherwise `ValueError`. `Channel(...)` itself cannot be created (`TypeError`). `name` is a read-only property.
- `Channel` owns a counter `sent` (a read-only property, starts at 0).
- `send(user, text)` is **not** abstract: `user` and `text` must be non-empty strings (after `strip()`), otherwise `ValueError`. It calls the abstract `_deliver(user, text)`, which returns the message that went on the wire. If `_deliver` succeeds, `sent` goes up by one and `send` returns that message. If `_deliver` raises, `sent` does **not** change and the exception propagates.
- `Email()` is a `Channel` named `"email"`: `_deliver` returns `"mail to <user>: <text>"`.
- `Sms()` is a `Channel` named `"sms"`: `_deliver` returns `"sms to <user>: <text>"`, but refuses a text longer than 10 characters with `ValueError`.

**Examples**

```python
e = Email()
e.send("ann", "hello")     # 'mail to ann: hello'
e.sent                     # 1
Sms().send("ann", "this text is too long")   # ValueError, sent stays 0
```''',
    starter=r'''from abc import ABC, abstractmethod


class Channel(ABC):
    def __init__(self, name):
        ...

    @property
    def name(self):
        ...

    @property
    def sent(self):
        ...

    def send(self, user, text):
        ...

    @abstractmethod
    def _deliver(self, user, text):
        ...


class Email(Channel):
    def __init__(self):
        ...

    def _deliver(self, user, text):
        ...


class Sms(Channel):
    def __init__(self):
        ...

    def _deliver(self, user, text):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, Channel, "x")
e, s = Email(), Sms()
assert isinstance(e, Channel) and isinstance(s, Channel)
assert e.name == "email" and s.name == "sms" and e.sent == 0 and s.sent == 0
assert e.send("ann", "hello") == "mail to ann: hello" and e.sent == 1
assert e.send("bob", "again") == "mail to bob: again" and e.sent == 2 and s.sent == 0
assert s.send("ann", "short") == "sms to ann: short" and s.sent == 1 and e.sent == 2
assert s.send("ann", "0123456789") == "sms to ann: 0123456789" and s.sent == 2
assert raises(ValueError, s.send, "ann", "01234567890") and s.sent == 2
assert raises(ValueError, e.send, "", "hi") and raises(ValueError, e.send, "  ", "hi") and raises(ValueError, e.send, "ann", "") and raises(ValueError, e.send, "ann", "   ") and raises(ValueError, e.send, None, "hi") and raises(ValueError, e.send, "ann", 5)
assert e.sent == 2
assert raises(AttributeError, setattr, e, 'sent', 9) and raises(AttributeError, setattr, e, 'name', 'x')
class Odd(Channel):
    def __init__(self):
        super().__init__("odd")

    def _deliver(self, user, text):
        return "odd:" + text
o = Odd()
assert o.send("u", "t") == "odd:t" and o.sent == 1
class Broken(Channel):
    def __init__(self):
        super().__init__("broken")

    def _deliver(self, user, text):
        raise ConnectionError("down")
b = Broken()
assert raises(ConnectionError, b.send, "u", "t") and b.sent == 0
class Named(Channel):
    def _deliver(self, user, text):
        return text
assert raises(ValueError, Named, "") and raises(ValueError, Named, "  ") and raises(ValueError, Named, 5) and Named("n").name == "n"''',
    solution=r'''from abc import ABC, abstractmethod


def _text(value, label):
    if type(value) is not str or not value.strip():
        raise ValueError(f"{label} must be a non-empty string")


class Channel(ABC):
    def __init__(self, name):
        _text(name, "name")
        self._name = name
        self._sent = 0

    @property
    def name(self):
        return self._name

    @property
    def sent(self):
        return self._sent

    def send(self, user, text):
        _text(user, "user")
        _text(text, "text")
        wire = self._deliver(user, text)
        self._sent += 1
        return wire

    @abstractmethod
    def _deliver(self, user, text):
        ...


class Email(Channel):
    def __init__(self):
        super().__init__("email")

    def _deliver(self, user, text):
        return f"mail to {user}: {text}"


class Sms(Channel):
    def __init__(self):
        super().__init__("sms")

    def _deliver(self, user, text):
        if len(text) > 10:
            raise ValueError("an sms is at most 10 characters")
        return f"sms to {user}: {text}"''',
    explanation=r'''This is the case for an **abstract class**: the subclasses really share something, the counter and the order "check, deliver, count". `send` is written once in `Channel`, and each subclass fills in only the one step that differs (`_deliver`). That is the Template Method idea, and it is also why the counter only goes up **after** `_deliver` returned: if delivery raises, the line that counts is never reached.

An interface (a protocol with just `send`) could not hold the counter or the checks; the abstract class can, because it can have state and a constructor.''',
    hints=[
        r'''`send` is a normal method in `Channel`; only `_deliver` is abstract.''',
        r'''Increase the counter after `self._deliver(...)` returns, so a failure is not counted.''',
        r'''Each subclass calls `super().__init__("its name")`.''',
    ],
),
P(
    slug='abstract-capabilities-by-shape', title='Interface: Capabilities Checked by Shape', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write three tiny interfaces that any class satisfies just by having the method, and a function that lists what an object can do.',
    related=[
        {'slug': 'python-solid-isp-role-protocols', 'why': 'Also small role interfaces.'},
        {'slug': 'gateway-contract-check', 'why': 'Also checking that something meets a contract.'},
    ],
    statement=r'''An interface says what something **can do**, and in Python it can be checked by **shape**: a class that has the method counts, even if it never inherited anything. Build three such interfaces.

- `Flyer`, `Swimmer` and `Walker` are abstract classes (`abc.ABC`) that need `fly`, `swim` and `walk`. Use `__subclasshook__` so that `isinstance(obj, Flyer)` is `True` for **any** object whose class has a callable `fly` (found on the class or on one of its parents), and `False` otherwise. Nothing has to inherit from them.
- `capabilities(obj)` returns the **sorted** list of the interface names that `obj` satisfies, such as `['Flyer', 'Swimmer']`.
- `capabilities` of an object that can do nothing is `[]`.
- An attribute named `fly` that is **not callable** (for example `fly = 3`) does not count.

**Examples**

```python
class Duck:
    def fly(self): ...
    def swim(self): ...
capabilities(Duck())    # ['Flyer', 'Swimmer']
capabilities(object())  # []
```''',
    starter=r'''from abc import ABC


class Flyer(ABC):
    ...


class Swimmer(ABC):
    ...


class Walker(ABC):
    ...


def capabilities(obj):
    ...''',
    tests=r'''class Duck:
    def fly(self):
        return "flap"

    def swim(self):
        return "paddle"
class Fish:
    def swim(self):
        return "glide"
class Rock:
    pass
class Dog:
    def walk(self):
        return "trot"
class Puppy(Dog):
    pass
class Fake:
    fly = 3
class Robot:
    def fly(self):
        return 1

    def walk(self):
        return 2

    def swim(self):
        return 3
assert capabilities(Duck()) == ["Flyer", "Swimmer"]
assert capabilities(Fish()) == ["Swimmer"]
assert capabilities(Rock()) == [] and capabilities(object()) == [] and capabilities(5) == []
assert capabilities(Dog()) == ["Walker"] and capabilities(Puppy()) == ["Walker"]
assert capabilities(Fake()) == []
assert capabilities(Robot()) == ["Flyer", "Swimmer", "Walker"]
assert isinstance(Duck(), Flyer) and isinstance(Duck(), Swimmer) and not isinstance(Duck(), Walker)
assert isinstance(Fish(), Swimmer) and not isinstance(Fish(), Flyer)
assert issubclass(Dog, Walker) and issubclass(Puppy, Walker) and not issubclass(Rock, Walker)
assert not isinstance(Fake(), Flyer)
class Explicit(Walker):
    pass
assert isinstance(Explicit(), Walker)
assert capabilities(Explicit()) == ["Walker"]''',
    solution=r'''from abc import ABC


def _can(cls, name):
    for klass in cls.__mro__:
        if name in klass.__dict__:
            return callable(klass.__dict__[name])
    return False


class Flyer(ABC):
    @classmethod
    def __subclasshook__(cls, other):
        if cls is Flyer:
            return _can(other, "fly") or NotImplemented
        return NotImplemented


class Swimmer(ABC):
    @classmethod
    def __subclasshook__(cls, other):
        if cls is Swimmer:
            return _can(other, "swim") or NotImplemented
        return NotImplemented


class Walker(ABC):
    @classmethod
    def __subclasshook__(cls, other):
        if cls is Walker:
            return _can(other, "walk") or NotImplemented
        return NotImplemented


def capabilities(obj):
    found = []
    for iface in (Flyer, Swimmer, Walker):
        if isinstance(obj, iface):
            found.append(iface.__name__)
    return sorted(found)''',
    explanation=r'''`__subclasshook__` is what `isinstance` and `issubclass` ask the abstract class. Returning `True` says "yes, this class qualifies"; returning `NotImplemented` says "I have no opinion, use the normal inheritance rules", which is how `Explicit(Walker)` still works.

`_can` walks the **method resolution order** (`cls.__mro__`) so a method found on a parent counts (`Puppy` inherits `walk` from `Dog`), and checks `callable` so an attribute like `fly = 3` is not mistaken for a method. This is the Python version of a capability interface: the class never has to import or inherit it.''',
    hints=[
        r'''Look through `other.__mro__` for the name in each class's `__dict__`.''',
        r'''Return `True` when it is a callable, otherwise `NotImplemented`.''',
        r'''`capabilities` can loop over the three interfaces and keep the names where `isinstance` is true.''',
    ],
),
P(
    slug='abstract-evolving-exporter', title='Abstract Class: Adding a Default Method Safely', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write an exporter contract that gains a new method with a default, so every existing exporter keeps working.',
    related=[
        {'slug': 'oop-abstract-payment', 'why': 'Also one contract with several implementations.'},
        {'slug': 'lld-report-template', 'why': 'Also shared code in a base class.'},
    ],
    statement=r'''One real reason to pick an abstract class: you can **add a method with a default** later without breaking the classes that already implement the contract. Build it.

- `Exporter` is abstract (`abc.ABC`) with one abstract method `export(rows)` that takes a list of rows (each row a list or tuple) and returns text. `Exporter()` cannot be created.
- `Exporter.export_many(batches)` is **concrete**: it calls `self.export(batch)` for each batch in order and joins the results with the separator `"\n--\n"`. For an empty list of batches it returns `""`.
- `CsvExporter().export(rows)`: each row becomes the cells joined with `","` (using `str`), the rows joined with `"\n"`; no rows gives `""`.
- `JsonLinesExporter().export(rows)`: each row becomes `json.dumps(list(row))`, the rows joined with `"\n"`; no rows gives `""`.
- A class that implements **only** `export` must get `export_many` for free, and `export_many` must use that class's own `export`.

**Examples**

```python
CsvExporter().export([(1, "a"), (2, "b")])      # '1,a\n2,b'
JsonLinesExporter().export([(1, "a")])          # '[1, "a"]'
CsvExporter().export_many([[(1,)], [(2,)]])     # '1\n--\n2'
```''',
    starter=r'''import json
from abc import ABC, abstractmethod


class Exporter(ABC):
    @abstractmethod
    def export(self, rows):
        ...

    def export_many(self, batches):
        ...


class CsvExporter(Exporter):
    def export(self, rows):
        ...


class JsonLinesExporter(Exporter):
    def export(self, rows):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, Exporter)
c, j = CsvExporter(), JsonLinesExporter()
assert isinstance(c, Exporter) and isinstance(j, Exporter)
assert c.export([(1, "a"), (2, "b")]) == "1,a\n2,b" and c.export([]) == "" and c.export([[3]]) == "3"
assert j.export([(1, "a")]) == '[1, "a"]' and j.export([(1, "a"), [2, None]]) == '[1, "a"]\n[2, null]' and j.export([]) == ""
assert c.export_many([[(1,)], [(2,)]]) == "1\n--\n2"
assert c.export_many([[(1,)]]) == "1" and c.export_many([]) == ""
assert j.export_many([[(1, "a")], [(2, "b")], []]) == '[1, "a"]\n--\n[2, "b"]\n--\n'
class Upper(Exporter):
    def export(self, rows):
        return ";".join(str(r[0]).upper() for r in rows)
u = Upper()
assert u.export_many([[("a",), ("b",)], [("c",)]]) == "A;B\n--\nC"
class Counting(Exporter):
    def __init__(self):
        self.calls = []

    def export(self, rows):
        self.calls.append(len(rows))
        return "x" * len(rows)
n = Counting()
assert n.export_many([[1], [1, 2], []]) == "x\n--\nxx\n--\n" and n.calls == [1, 2, 0]
class Odd(Exporter):
    def export(self, rows):
        return "odd"
assert Odd().export_many([[1], [2]]) == "odd\n--\nodd"
assert c.export([("x,y", 1)]) == "x,y,1"''',
    solution=r'''import json
from abc import ABC, abstractmethod


class Exporter(ABC):
    @abstractmethod
    def export(self, rows):
        ...

    def export_many(self, batches):
        return "\n--\n".join(self.export(batch) for batch in batches)


class CsvExporter(Exporter):
    def export(self, rows):
        return "\n".join(",".join(str(cell) for cell in row) for row in rows)


class JsonLinesExporter(Exporter):
    def export(self, rows):
        return "\n".join(json.dumps(list(row)) for row in rows)''',
    explanation=r'''`export_many` lives in the base class and calls **`self.export`**, so any subclass, even one written before `export_many` existed (`Upper` and `Counting` in the tests), gets it for free and it uses that subclass's own `export`. Adding the default did not change a single existing class: that is *evolving a contract safely*.

With a pure interface in an older language you could not add a method without breaking every implementer; abstract classes (and, since C# 8, default interface methods) are the way out. `"\n--\n".join(...)` on an empty list gives `""` without a special case.''',
    hints=[
        r'''`export_many` is `"\n--\n".join(...)` over `self.export(batch)` for each batch.''',
        r'''Use `self.export`, not `CsvExporter.export`, so subclasses are respected.''',
        r'''A CSV row is `",".join(str(cell) for cell in row)`.''',
    ],
),
]
