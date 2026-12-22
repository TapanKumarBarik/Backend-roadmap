# LLD 30.1 (Contracts): reading a contract without instantiating anything, a template method whose run() cannot be overridden, and shapes behind one abstract class with an abstract property.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-30-01-contracts-and-visual-diagrams.py
LECTURE = 'lld/30-oop-pillar-2-abstraction/01-contracts-and-visual-diagrams/README.md'

PROBLEMS = [
P(
    slug='abs-contract-checker', title='Contracts: Read a Contract Without Creating the Object', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Three small functions that answer "does this class meet the contract?" by shape (a protocol check) and by the abstract methods it still owes (an ABC check), without ever calling the constructor.',
    related=[
        {'slug': 'abstract-capabilities-by-shape', 'why': 'Matching by shape in a larger exercise.'},
        {'slug': 'oop-abstract-payment', 'why': 'An abstract class with concrete subclasses.'},
    ],
    statement=r'''Write three functions. The first two work on a class **or** an instance; none of them may create an object or call a constructor.

- `missing_members(candidate, required)` checks a contract **by shape**. `required` is an iterable of member names. It returns a **sorted list** (no repeats) of the names that `candidate` does **not** offer as a callable. A name that is missing, or whose value is not callable (for example an attribute that holds `5`), is reported. `required` itself must not be a plain `str` (`TypeError`, a common mistake: `"save"` would be read letter by letter); every name in it must be a `str` (else `TypeError`) and not blank (else `ValueError`).
- `abstract_left(cls)` returns the **sorted list** of abstract method and property names that the class `cls` has **not yet implemented**. A class that is not abstract at all, or is fully implemented, gives `[]`. A non-class raises `TypeError`.
- `can_create(cls)` is `True` when `cls` is a class with nothing abstract left (so `cls()` would not fail with the abstract-class error), and `False` otherwise. It must **not** call `cls()` or `cls.__init__`. A non-class raises `TypeError`.

**Examples**

```python
class Half:
    def save(self, k, v): ...
missing_members(Half, ["save", "load"])      # ['load']
```''',
    starter=r'''def missing_members(candidate, required):
    ...


def abstract_left(cls):
    ...


def can_create(cls):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

from abc import ABC, abstractmethod

class Memory:
    def save(self, k, v): pass
    def load(self, k): pass
    def delete(self, k): pass

class Half:
    def save(self, k, v): pass

class Odd:
    load = 5
    save = None
    @property
    def delete(self):
        return lambda k: None

assert missing_members(Memory, ["save", "load"]) == [] and missing_members(Memory(), ["save", "load", "delete"]) == []
assert missing_members(Half, ["save", "load"]) == ["load"] and missing_members(Half(), ["load", "delete", "save"]) == ["delete", "load"]
assert missing_members(Half, []) == [] and missing_members(Half, ()) == [] and missing_members(Half, iter(["save"])) == []
assert missing_members(Half, ["zeta", "alpha", "zeta", "alpha"]) == ["alpha", "zeta"]
assert missing_members(Odd, ["load", "save"]) == ["load", "save"] and missing_members(Odd(), ["load", "save"]) == ["load", "save"]
assert missing_members(Odd(), ["delete"]) == [] and missing_members(Odd, ["delete"]) == ["delete"]
assert missing_members(Half, ("save", "load")) == ["load"] and missing_members(Half, {"load", "save"}) == ["load"]
assert missing_members(Half, (n for n in ["load"])) == ["load"] and missing_members(len, ["__call__"]) == []
assert missing_members(None, ["load"]) == ["load"] and missing_members(5, ["bit_length", "nope"]) == ["nope"]
for bad in ("save", "", b"save"):
    assert raises(TypeError, missing_members, Half, bad), bad
for bad in ([5], ["save", None], ["save", ("load",)], [b"x"]):
    assert raises(TypeError, missing_members, Half, bad), bad
for bad in ([""], ["  "], ["save", ""]):
    assert raises(ValueError, missing_members, Half, bad), bad
assert raises(TypeError, missing_members, Half, 5) and raises(TypeError, missing_members, Half, None)

class Storage(ABC):
    @abstractmethod
    def save(self, key, value): ...
    @abstractmethod
    def load(self, key): ...
    def has(self, key):
        return self.load(key) is not None

class Partial(Storage):
    def save(self, key, value):
        pass

class Full(Partial):
    def load(self, key):
        return None

class WithProp(ABC):
    @property
    @abstractmethod
    def name(self): ...
    @abstractmethod
    def area(self): ...

class PropDone(WithProp):
    @property
    def name(self):
        return "x"
    def area(self):
        return 1

class Plain:
    def go(self): pass

assert abstract_left(Storage) == ["load", "save"] and abstract_left(Partial) == ["load"] and abstract_left(Full) == []
assert abstract_left(WithProp) == ["area", "name"] and abstract_left(PropDone) == []
assert abstract_left(Plain) == [] and abstract_left(object) == [] and abstract_left(int) == []
for bad in (Full(), 5, None, "Storage", Storage.save):
    assert raises(TypeError, abstract_left, bad), bad
    assert raises(TypeError, can_create, bad), bad

created = []
class Counting:
    def __init__(self):
        created.append(1)
        raise RuntimeError("must not be called")

class CountingAbstract(ABC):
    def __init__(self):
        created.append(2)
    @abstractmethod
    def go(self): ...

assert can_create(Full) is True and can_create(Partial) is False and can_create(Storage) is False
assert can_create(PropDone) is True and can_create(WithProp) is False
assert can_create(Plain) is True and can_create(object) is True and can_create(Counting) is True and can_create(CountingAbstract) is False
assert created == []
assert can_create(Full) is True and abstract_left(Full) == []
assert raises(TypeError, Storage) and raises(TypeError, Partial) and not raises(TypeError, Full)''',
    solution=r'''import inspect


def missing_members(candidate, required):
    if isinstance(required, (str, bytes)):
        raise TypeError("required must be a collection of names, not one string")
    names = set()
    for name in required:
        if not isinstance(name, str):
            raise TypeError("every name must be a string")
        if not name.strip():
            raise ValueError("names must not be blank")
        names.add(name)
    return sorted(name for name in names if not callable(getattr(candidate, name, None)))


def abstract_left(cls):
    if not inspect.isclass(cls):
        raise TypeError("cls must be a class")
    return sorted(getattr(cls, "__abstractmethods__", ()))


def can_create(cls):
    return not abstract_left(cls)''',
    explanation=r'''Python keeps the contract of an abstract class where you can read it: `ABCMeta` stores the names that are still unimplemented in `cls.__abstractmethods__` (a `frozenset`, empty once every abstract name has an override). Reading that set answers "could I create this?" without calling the constructor, and the failure the lesson shows (`TypeError` on `Half()`) happens for exactly the classes where the set is not empty. A plain class has no such attribute, so `getattr(..., ())` gives `[]`.

The shape check is the Protocol idea written by hand: look up each name with `getattr(candidate, name, None)` and ask only whether it is callable. That is why an attribute holding `5` counts as missing, and why it works for a class and for an instance alike. The input checks matter too: passing the single string `"save"` as `required` would otherwise be read letter by letter, so a `str` is rejected up front. Names go through a `set` first, which removes repeats, and the result is sorted so callers get a stable report.''',
    hints=[
        r'''An abstract class keeps the names it still owes in `cls.__abstractmethods__`; use `getattr(cls, "__abstractmethods__", ())`.''',
        r'''For the shape check, `callable(getattr(candidate, name, None))` is `False` for a missing name and for a plain value.''',
        r'''Reject a `str` or `bytes` as `required` before you loop, and collect the names in a `set` to drop repeats.''',
    ],
),
P(
    slug='abs-template-job', title='Contracts: A Template Method That Cannot Be Overridden', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='An abstract Job fixes the order setup, execute, teardown in run(), always tears down, records the outcome, and refuses a subclass that tries to replace run().',
    related=[
        {'slug': 'abstract-channel-template', 'why': 'A template method for sending messages.'},
        {'slug': 'lld-report-template', 'why': 'Template method in a report generator.'},
    ],
    statement=r'''Write the abstract class `Job` (use `ABC`).

- `execute(self, payload)` is **abstract**: subclasses must implement it. `Job()` itself, and a subclass that has not implemented `execute`, cannot be created (`TypeError`).
- `setup(self)` and `teardown(self)` are **hooks**: ordinary methods that do nothing by default, which a subclass may override.
- `run(self, payload)` is the **template method**. It does, in this order:
  1. `setup()`. If it raises, the exception propagates; `execute` and `teardown` are **not** called.
  2. `execute(payload)`.
  3. `teardown()`, **always**, whether `execute` returned or raised.
  Then it returns what `execute` returned. If `execute` raised, that exception propagates after `teardown` ran. If `teardown` itself raises after a successful `execute`, that exception propagates.
- `runs` (read-only property) counts the runs in which `execute` returned normally. `last_error` (read-only property) is the exception from the most recent `run` that raised (from `setup`, `execute` or `teardown`), or `None` if the most recent run succeeded or there has been no run.
- **`run` is final**: a subclass that defines its own `run` raises `TypeError` when the class is **defined** (not when it is used). A subclass may still define `execute`, `setup`, `teardown` and anything else.

**Examples**

```python
class Upper(Job):
    def execute(self, payload):
        return payload.upper()

Upper().run("hi")      # 'HI'
```''',
    starter=r'''from abc import ABC, abstractmethod


class Job(ABC):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Upper(Job):
    def execute(self, payload):
        return payload.upper()

j = Upper()
assert j.run("hi") == "HI" and j.runs == 1 and j.last_error is None
assert j.run("x") == "X" and j.runs == 2
assert raises(TypeError, Job)
class NoExecute(Job):
    pass
assert raises(TypeError, NoExecute)
assert raises(AttributeError, setattr, j, "runs", 5) and raises(AttributeError, setattr, j, "last_error", None) and j.runs == 2

class Traced(Job):
    def __init__(self, fail=None):
        super().__init__()
        self.log = []
        self.fail = fail
    def setup(self):
        self.log.append("setup")
        if self.fail == "setup":
            raise KeyError("setup failed")
    def execute(self, payload):
        self.log.append("execute " + str(payload))
        if self.fail == "execute":
            raise ValueError("execute failed")
        return payload * 2
    def teardown(self):
        self.log.append("teardown")
        if self.fail == "teardown":
            raise RuntimeError("teardown failed")

t = Traced()
assert t.run(21) == 42 and t.log == ["setup", "execute 21", "teardown"] and t.runs == 1 and t.last_error is None
t2 = Traced("execute")
assert raises(ValueError, t2.run, 1)
assert t2.log == ["setup", "execute 1", "teardown"] and t2.runs == 0
assert type(t2.last_error) is ValueError and str(t2.last_error) == "execute failed"
t3 = Traced("setup")
assert raises(KeyError, t3.run, 1)
assert t3.log == ["setup"] and t3.runs == 0 and type(t3.last_error) is KeyError
t4 = Traced("teardown")
assert raises(RuntimeError, t4.run, 1)
assert t4.log == ["setup", "execute 1", "teardown"] and t4.runs == 0 and type(t4.last_error) is RuntimeError
t5 = Traced()
t5.fail = "execute"
assert raises(ValueError, t5.run, 1) and t5.runs == 0 and t5.last_error is not None
t5.fail = None
assert t5.run(2) == 4 and t5.runs == 1 and t5.last_error is None
t5.fail = "execute"
assert raises(ValueError, t5.run, 3) and t5.runs == 1 and t5.last_error is not None
t5.fail = None
t5.run(4)
assert t5.runs == 2 and t5.last_error is None
t6 = Traced()
t6.fail = "execute"
try:
    t6.run(9)
except ValueError as error:
    assert error is t6.last_error
class Plain(Job):
    def execute(self, payload):
        return payload
assert Plain().run(None) is None and Plain().last_error is None
p = Plain()
p.run(1)
assert p.runs == 1
a, b = Upper(), Upper()
a.run("x")
assert b.runs == 0 and a.runs == 1
for body in ("def run(self, payload):\n        return 1", "run = None", "run = staticmethod(lambda p: p)"):
    source = "class Bad(Job):\n    def execute(self, payload):\n        return payload\n    " + body + "\n"
    namespace = {"Job": Job}
    try:
        exec(source, namespace)
    except TypeError:
        pass
    else:
        raise AssertionError("a subclass defined run: " + body)
class Fine(Job):
    def execute(self, payload):
        return payload + 1
    def helper(self):
        return "ok"
    def setup(self):
        pass
assert Fine().run(1) == 2 and Fine().helper() == "ok"
class Deeper(Upper):
    def teardown(self):
        pass
assert Deeper().run("a") == "A"
for body in ("def run(self, payload):\n        return 1",):
    source = "class Worse(Upper):\n    " + body + "\n"
    try:
        exec(source, {"Upper": Upper})
    except TypeError:
        pass
    else:
        raise AssertionError("a grandchild defined run")''',
    solution=r'''from abc import ABC, abstractmethod


class Job(ABC):
    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        if "run" in cls.__dict__:
            raise TypeError("run() is final: override execute() instead")

    def __init__(self):
        self._runs = 0
        self._last_error = None

    @property
    def runs(self):
        return self._runs

    @property
    def last_error(self):
        return self._last_error

    @abstractmethod
    def execute(self, payload):
        ...

    def setup(self):
        pass

    def teardown(self):
        pass

    def run(self, payload):
        try:
            self.setup()
            try:
                result = self.execute(payload)
            finally:
                self.teardown()
        except BaseException as error:
            self._last_error = error
            raise
        self._runs += 1
        self._last_error = None
        return result''',
    explanation=r'''The template method is the one place that knows the **order**: `setup`, `execute`, `teardown`. Subclasses fill in the steps but never decide the sequence, so the guarantee "teardown always runs after a successful setup" is written once. In `run` it is the inner `try/finally`: `teardown` runs whether `execute` returned or raised, and it sits **inside** the outer `try` so that a failure in `setup` skips both `execute` and `teardown` (nothing was set up, so there is nothing to tear down). If `execute` raised and `teardown` raises too, the `teardown` exception replaces it, which is normal `finally` behaviour.

Two details turn this into a real contract. `execute` is an `@abstractmethod`, so `Job()` and an incomplete subclass fail with the `TypeError` from the lesson. And `run` is "final": Python has no `final` keyword, so `__init_subclass__` (called whenever a class is defined with `Job` anywhere in its bases) rejects any class whose own `__dict__` contains `run`. That check is why the tests build classes with `exec` and expect the error at definition time. The counters are updated only after the whole template succeeded, so `runs` counts complete runs only.''',
    hints=[
        r'''Put `setup()` before an inner `try/finally` around `execute` and `teardown`, so a failed setup skips both.''',
        r'''Wrap the whole sequence in `try/except BaseException` to record `last_error`, then re-raise with a bare `raise`.''',
        r'''Use `__init_subclass__` and check `"run" in cls.__dict__` to make `run` final; call `super().__init_subclass__(**kwargs)` first.''',
    ],
),
P(
    slug='abs-shape-abc', title='Contracts: Shapes Behind One Abstract Class', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='An abstract Shape with an abstract method and an abstract property, a concrete describe() that relies on them, three implementations, and a function that works with any Shape.',
    related=[
        {'slug': 'oop-abstract-report', 'why': 'An abstract report with concrete steps.'},
        {'slug': 'python-solid-lsp-shapes', 'why': 'When a subclass keeps the contract of its parent.'},
    ],
    statement=r'''Write the abstract class `Shape` (with `ABC`), three implementations, and the function `largest(shapes)`.

`Shape`:

- `area()` is an **abstract method**; `name` is an **abstract read-only property**. `Shape()` cannot be created, and neither can a subclass that implements only one of the two (`TypeError`).
- `describe()` is **concrete**: `"rectangle: area 6.00"` (the `name`, then `": area "`, then the area with two decimals). It uses `name` and `area()`, so every subclass gets it.
- Comparing with `<` and `>` compares **areas**, between any two shapes. Comparing a shape with a number (or anything that is not a `Shape`) raises `TypeError`.

Implementations (each checks its numbers: an `int` or `float`, not a `bool`, and greater than `0`; else `ValueError`):

- `Rect(width, height)`: name `"rectangle"`, area `width * height`.
- `Circle(radius)`: name `"circle"`, area `math.pi * radius ** 2`.
- `Triangle(base, height)`: name `"triangle"`, area `base * height / 2`.

`largest(shapes)` returns the shape with the biggest area (the first one on a tie). `shapes` is an iterable. An empty one raises `ValueError`; an element that is not a `Shape` raises `TypeError`.

**Examples**

```python
Rect(2, 3).describe()                 # 'rectangle: area 6.00'
largest([Rect(1, 1), Circle(1)]).name # 'circle'
```''',
    starter=r'''from abc import ABC, abstractmethod
import math


class Shape(ABC):
    ...


class Rect(Shape):
    ...


class Circle(Shape):
    ...


class Triangle(Shape):
    ...


def largest(shapes):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

import math
assert raises(TypeError, Shape)
class OnlyArea(Shape):
    def area(self):
        return 1.0
class OnlyName(Shape):
    @property
    def name(self):
        return "x"
assert raises(TypeError, OnlyArea) and raises(TypeError, OnlyName)
class Square(Shape):
    def __init__(self, side):
        self.side = side
    @property
    def name(self):
        return "square"
    def area(self):
        return self.side * self.side
sq = Square(3)
assert sq.describe() == "square: area 9.00" and sq.area() == 9 and sq.name == "square"
assert raises(AttributeError, setattr, sq, "name", "other")
r = Rect(2, 3)
assert r.name == "rectangle" and r.area() == 6 and r.describe() == "rectangle: area 6.00"
assert Rect(1.5, 2).area() == 3.0 and Rect(1.5, 2).describe() == "rectangle: area 3.00"
c = Circle(1)
assert c.name == "circle" and c.area() == math.pi and c.describe() == "circle: area 3.14"
assert Circle(2).describe() == "circle: area 12.57" and Circle(0.5).describe() == "circle: area 0.79"
t = Triangle(5, 3)
assert t.name == "triangle" and t.area() == 7.5 and t.describe() == "triangle: area 7.50" and Triangle(3, 4).area() == 6
assert isinstance(r, Shape) and isinstance(c, Shape) and isinstance(t, Shape)
assert Rect(1, 1) < Circle(1) and Circle(1) > Rect(1, 1) and not Circle(1) < Rect(1, 1) and not Rect(2, 3) < Triangle(3, 4) and not Rect(2, 3) > Triangle(3, 4)
assert sq > r and r < sq and Triangle(5, 3) > r
assert sorted([Circle(2), Rect(1, 1), Triangle(3, 4)])[0].name == "rectangle"
for other in (5, 2.5, "x", None, (1, 2)):
    assert raises(TypeError, lambda o=other: r < o), other
    assert raises(TypeError, lambda o=other: r > o), other
assert largest([Rect(1, 1), Circle(1), Triangle(1, 1)]).name == "circle"
assert largest([Rect(2, 3), Triangle(3, 4)]).name == "rectangle"
assert largest([Triangle(3, 4), Rect(2, 3)]).name == "triangle"
assert largest(iter([Rect(1, 1), Rect(3, 3), Rect(2, 2)])).area() == 9
assert largest(s for s in [Rect(1, 1)]).area() == 1
assert largest([sq, r, c]) is sq
assert raises(ValueError, largest, []) and raises(ValueError, largest, ())
assert raises(TypeError, largest, [Rect(1, 1), 5]) and raises(TypeError, largest, [5]) and raises(TypeError, largest, ["x", Rect(1, 1)])
for ctor, args in ((Rect, (0, 1)), (Rect, (1, 0)), (Rect, (-1, 1)), (Rect, (True, 1)), (Rect, (1, "2")), (Rect, (None, 1)),
                   (Circle, (0,)), (Circle, (-2,)), (Circle, (True,)), (Circle, ("1",)), (Triangle, (0, 1)), (Triangle, (1, -1)), (Triangle, (1, True)), (Triangle, (None, 1))):
    assert raises(ValueError, ctor, *args), (ctor, args)''',
    solution=r'''import math
from abc import ABC, abstractmethod


class Shape(ABC):
    @property
    @abstractmethod
    def name(self):
        ...

    @abstractmethod
    def area(self):
        ...

    def describe(self):
        return f"{self.name}: area {self.area():.2f}"

    def __lt__(self, other):
        if not isinstance(other, Shape):
            return NotImplemented
        return self.area() < other.area()

    def __gt__(self, other):
        if not isinstance(other, Shape):
            return NotImplemented
        return self.area() > other.area()


def _positive(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value <= 0:
        raise ValueError("a size must be a number greater than 0")
    return value


class Rect(Shape):
    def __init__(self, width, height):
        self._width = _positive(width)
        self._height = _positive(height)

    @property
    def name(self):
        return "rectangle"

    def area(self):
        return self._width * self._height


class Circle(Shape):
    def __init__(self, radius):
        self._radius = _positive(radius)

    @property
    def name(self):
        return "circle"

    def area(self):
        return math.pi * self._radius ** 2


class Triangle(Shape):
    def __init__(self, base, height):
        self._base = _positive(base)
        self._height = _positive(height)

    @property
    def name(self):
        return "triangle"

    def area(self):
        return self._base * self._height / 2


def largest(shapes):
    best = None
    for shape in shapes:
        if not isinstance(shape, Shape):
            raise TypeError("every item must be a Shape")
        if best is None or shape > best:
            best = shape
    if best is None:
        raise ValueError("no shapes")
    return best''',
    explanation=r'''`Shape` is the contract: two abstract members, and everything else is written in terms of them. `describe()` is concrete, but it only calls `self.name` and `self.area()`, which is why every subclass gets it for free and why a class that forgets either abstract member cannot be created at all (`TypeError`, the `ABC` rule from the lesson). The abstract **property** is declared with `@property` on top of `@abstractmethod`, in that order; the tests check that a subclass with only `area()` or only `name` fails.

Comparing areas is also part of the contract, so it lives in the base class and works between *different* implementations, which is what polymorphism buys (`Rect(1, 1) < Circle(1)`). Returning `NotImplemented` for a non-shape makes Python raise `TypeError` for `shape < 5` instead of comparing nonsense. `largest` never asks what kind of shape it holds: it uses only `isinstance(shape, Shape)` and `>`, so a new `Square` that the author never saw (it is defined in the tests) works unchanged. Keeping the **first** one on a tie follows from using a strict `>`.''',
    hints=[
        r'''Declare the property as `@property` over `@abstractmethod`, and put `describe()` in the base class using `self.name` and `self.area()`.''',
        r'''Return `NotImplemented` from `__lt__` and `__gt__` when `other` is not a `Shape`.''',
        r'''In `largest`, replace the best only when the new shape is strictly greater, so the first one wins a tie.''',
    ],
),
]
