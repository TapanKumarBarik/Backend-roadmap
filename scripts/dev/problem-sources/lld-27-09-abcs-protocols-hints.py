# LLD 27.9 (ABCs, protocols, duck typing and type hints): a structural check like a Protocol, abstract methods enforced by hand, and a call checker that reads type hints.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-09-abcs-protocols-hints.py
LECTURE = 'lld/27-python-interview/09-abcs-protocols-duck-typing-and-type-hints/README.md'

PROBLEMS = [
P(
    slug='py-protocol-check', title='Check Structurally That an Object Fits a Protocol', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write the check a Protocol stands for: does the object have the right methods that accept the right number of arguments, with no inheritance needed.',
    related=[
        {'slug': 'gateway-contract-check', 'why': 'Check an object fits a contract.'},
        {'slug': 'python-solid-isp-role-protocols', 'why': 'Small protocols for small roles.'},
    ],
    statement=r'''A `Protocol` is satisfied by **shape**, not by inheritance. Write `check_protocol(obj, spec)`.

`spec` is a dict from a method name to the number of positional arguments the method must accept (not counting `self`). Return a **sorted** list of `(name, reason)` pairs, one for each name that does not fit; an empty list means the object conforms.

- `"missing"`: the object has no attribute of that name;
- `"not callable"`: the attribute exists but cannot be called;
- `"bad signature"`: it is callable, but calling it with exactly that many positional arguments would not bind (too few required, or too many given). Use `inspect.signature` and `bind` on the **bound** attribute (`getattr(obj, name)`), so `self` is already gone. A callable whose signature cannot be inspected is accepted.

`obj` may be any object, even a module; on a **class** (not an instance) the functions are unbound, so `self` counts as an argument. `spec` must be a dict with `str` keys and `int` values of at least 0, else `TypeError`.

**Example**

```python
check_protocol(open_file, {"read": 1, "close": 0})   # [] when it has both
```''',
    starter=r'''import inspect


def check_protocol(obj, spec):
    ...''',
    tests=r'''import types

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Gateway:
    def charge(self, amount, currency):
        return True
    def refund(self, ref):
        return True
    def ping(self):
        return "ok"
    limit = 5

class Fake:
    def charge(self, amount, currency="USD", note=None):
        return True
    def refund(self, *refs):
        return True

class Strict:
    def charge(self, amount):
        return True
    def refund(self, ref, reason):
        return True
    def ping(self, extra):
        return 1

class Star:
    def charge(self, *args, **kwargs):
        return 1

spec = {"charge": 2, "refund": 1}
assert check_protocol(Gateway(), spec) == [] and check_protocol(Fake(), spec) == []
assert check_protocol(Gateway(), {}) == [] and check_protocol(object(), {}) == []
assert check_protocol(Strict(), spec) == [("charge", "bad signature"), ("refund", "bad signature")]
assert check_protocol(Gateway(), {"charge": 2, "ping": 0, "refund": 1}) == []
assert check_protocol(Gateway(), {"ping": 1}) == [("ping", "bad signature")] and check_protocol(Gateway(), {"charge": 3}) == [("charge", "bad signature")]
assert check_protocol(Gateway(), {"charge": 1}) == [("charge", "bad signature")] and check_protocol(Gateway(), {"charge": 0}) == [("charge", "bad signature")]
assert check_protocol(Fake(), {"charge": 1}) == [] and check_protocol(Fake(), {"charge": 3}) == [] and check_protocol(Fake(), {"charge": 4}) == [("charge", "bad signature")]
assert check_protocol(Fake(), {"charge": 0}) == [("charge", "bad signature")] and check_protocol(Fake(), {"refund": 0}) == [] and check_protocol(Fake(), {"refund": 9}) == []
assert check_protocol(Star(), {"charge": 0}) == [] and check_protocol(Star(), {"charge": 7}) == []
assert check_protocol(Gateway(), {"missing_one": 0, "also_missing": 1}) == [("also_missing", "missing"), ("missing_one", "missing")]
assert check_protocol(Gateway(), {"limit": 0}) == [("limit", "not callable")] and check_protocol(Gateway(), {"limit": 2}) == [("limit", "not callable")]
assert check_protocol(Gateway(), {"zzz": 0, "limit": 0, "ping": 5, "charge": 2}) == [("limit", "not callable"), ("ping", "bad signature"), ("zzz", "missing")]
assert check_protocol(Gateway, {"ping": 1}) == []
class Opaque:
    def __call__(self, *args):
        return 1
    @property
    def __signature__(self):
        raise ValueError("no signature")
holder = types.SimpleNamespace(tool=Opaque(), other=Opaque())
assert check_protocol(holder, {"tool": 3, "other": 0}) == []
mod = types.SimpleNamespace(fetch=lambda url: url, name="x")
assert check_protocol(mod, {"fetch": 1}) == [] and check_protocol(mod, {"fetch": 2}) == [("fetch", "bad signature")] and check_protocol(mod, {"name": 0}) == [("name", "not callable")]
assert check_protocol(len, {"__call__": 1}) == [] and check_protocol([], {"append": 1, "pop": 0, "sort": 0}) == [] and check_protocol([], {"nope": 1}) == [("nope", "missing")]
for bad in ([("charge", 2)], None, "charge", 5):
    assert raises(TypeError, check_protocol, Gateway(), bad), bad
for bad in ({1: 0}, {"charge": "2"}, {"charge": -1}, {"charge": 1.5}, {"charge": None}, {"charge": True}):
    assert raises(TypeError, check_protocol, Gateway(), bad), bad''',
    solution=r'''import inspect


def check_protocol(obj, spec):
    if not isinstance(spec, dict):
        raise TypeError("spec must be a dict")
    for key, count in spec.items():
        if type(key) is not str or type(count) is not int or count < 0:
            raise TypeError("spec maps method names to non-negative ints")
    problems = []
    for name in sorted(spec):
        if not hasattr(obj, name):
            problems.append((name, "missing"))
            continue
        member = getattr(obj, name)
        if not callable(member):
            problems.append((name, "not callable"))
            continue
        try:
            signature = inspect.signature(member)
        except (TypeError, ValueError):
            continue
        try:
            signature.bind(*([None] * spec[name]))
        except TypeError:
            problems.append((name, "bad signature"))
    return problems''',
    explanation=r'''`typing.Protocol` with `@runtime_checkable` only looks at **names**; a type checker is what also compares signatures. This function does both, which is the structural idea in one place: no base class, no registration, just "has it got the shape I call".

`signature.bind(None, None)` is a cheap way to ask "would this call be accepted?" without making it: it raises `TypeError` for too few or too many arguments, and `*args` or defaults make it succeed. `bool` is a subclass of `int`, so `True` as a count has to be rejected explicitly with `type(count) is not int`.''',
    hints=[
        r'''Use `hasattr`, then `callable`, then `inspect.signature(...).bind(*[None] * n)` inside a `try`.''',
        r'''Loop over `sorted(spec)` so the result is already sorted.''',
        r'''Validate the whole spec before looking at the object.''',
    ],
),
P(
    slug='py-abstract-enforcer', title='Enforce Abstract Methods Without the abc Module', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Build a small abstractmethod and Interface base class that refuse to instantiate a class that still has abstract methods, as ABC does.',
    related=[
        {'slug': 'oop-abstract-payment', 'why': 'An ABC contract.'},
        {'slug': 'oop-abstract-report', 'why': 'Shared code in an abstract base.'},
    ],
    statement=r'''Do by hand what `abc.ABC` and `@abstractmethod` do, without importing `abc`.

- `abstractmethod(func)` marks a function as abstract and returns **the same function**.
- `Interface` is the base class. A class that inherits from it is **abstract** while any name that is marked abstract anywhere in its inheritance chain still resolves (through the MRO) to an abstract function. Overriding the name with a normal function makes it concrete again, in the class or in a subclass.
- Creating an instance of a class that is still abstract raises `TypeError("Can't instantiate <ClassName> with abstract methods a, b")`, the names **sorted** and joined by `", "`.
- A class with no abstract names (including `Interface` itself) creates instances normally and passes the constructor arguments to `__init__`.
- Each class has a class attribute `abstract_names`, a `frozenset` of its still-abstract names, available **without** creating an instance.
- An abstract method may have a body, and a subclass may call it with `super()`.

Use `__init_subclass__` to compute `abstract_names` when a class is defined and `__new__` to check it.

**Example**

```python
class Shape(Interface):
    @abstractmethod
    def area(self): ...
Shape()    # TypeError: Can't instantiate Shape with abstract methods area
```''',
    starter=r'''def abstractmethod(func):
    ...


class Interface:
    abstract_names = frozenset()''',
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
    except TypeError as error:
        return str(error)
    return None

def marked(x):
    return x

assert abstractmethod(marked) is marked

class Shape(Interface):
    @abstractmethod
    def area(self):
        raise NotImplementedError

    @abstractmethod
    def name(self):
        raise NotImplementedError

    def describe(self):
        return self.name() + ":" + str(self.area())

assert Shape.abstract_names == frozenset({"area", "name"}) and isinstance(Shape.abstract_names, frozenset)
assert message(Shape) == "Can't instantiate Shape with abstract methods area, name"
class Half(Shape):
    def area(self):
        return 4
assert Half.abstract_names == frozenset({"name"}) and message(Half) == "Can't instantiate Half with abstract methods name"
class Square(Half):
    def name(self):
        return "square"
sq = Square()
assert Square.abstract_names == frozenset() and sq.describe() == "square:4" and isinstance(sq, Interface) and isinstance(sq, Shape)
class Big(Square):
    def area(self):
        return 100
assert Big().describe() == "square:100"
class Other(Interface):
    @abstractmethod
    def zeta(self):
        pass
    @abstractmethod
    def alpha(self):
        pass
    @abstractmethod
    def mid(self):
        pass
assert message(Other) == "Can't instantiate Other with abstract methods alpha, mid, zeta"
class Point(Interface):
    def __init__(self, x, y=0):
        self.x, self.y = x, y
pt = Point(1, y=2)
assert (pt.x, pt.y) == (1, 2) and Point.abstract_names == frozenset() and isinstance(Interface(), Interface)
class WithArgs(Interface):
    @abstractmethod
    def run(self):
        pass
    def __init__(self, value):
        self.value = value
assert raises(TypeError, WithArgs, 1) and raises(TypeError, WithArgs)
class Impl(WithArgs):
    def run(self):
        return self.value * 2
assert Impl(21).run() == 42
class Base(Interface):
    @abstractmethod
    def step(self):
        return ["base"]
class Child(Base):
    def step(self):
        return super().step() + ["child"]
assert Child().step() == ["base", "child"] and Child.abstract_names == frozenset()
class A(Interface):
    @abstractmethod
    def f(self):
        pass
class B(Interface):
    @abstractmethod
    def g(self):
        pass
class AB(A, B):
    pass
assert AB.abstract_names == frozenset({"f", "g"}) and message(AB) == "Can't instantiate AB with abstract methods f, g"
class AB2(A, B):
    def f(self):
        return 1
assert AB2.abstract_names == frozenset({"g"})
class Both(AB):
    def f(self):
        return 1
    def g(self):
        return 2
assert Both().f() + Both().g() == 3 and Both.abstract_names == frozenset()
class Mixin:
    def f(self):
        return "from mixin"
class WithMixin(Mixin, A):
    pass
assert WithMixin.abstract_names == frozenset() and WithMixin().f() == "from mixin"
class Reopen(Square):
    @abstractmethod
    def name(self):
        pass
assert Reopen.abstract_names == frozenset({"name"}) and message(Reopen) == "Can't instantiate Reopen with abstract methods name"
class Plain:
    pass
class Mixed(Plain, Interface):
    pass
assert Mixed().__class__ is Mixed
assert Mixed.abstract_names == frozenset() and Interface.abstract_names == frozenset()''',
    solution=r'''def abstractmethod(func):
    func.__is_abstract__ = True
    return func


class Interface:
    abstract_names = frozenset()

    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        candidates = set()
        for klass in cls.__mro__:
            for name, value in vars(klass).items():
                if getattr(value, "__is_abstract__", False):
                    candidates.add(name)
        cls.abstract_names = frozenset(
            name for name in candidates
            if getattr(getattr(cls, name, None), "__is_abstract__", False)
        )

    def __new__(cls, *args, **kwargs):
        if cls.abstract_names:
            raise TypeError("Can't instantiate " + cls.__name__ + " with abstract methods " + ", ".join(sorted(cls.abstract_names)))
        return super().__new__(cls)''',
    explanation=r'''This is nearly what `ABCMeta` does, without the metaclass: when a subclass is **defined**, work out which names are still abstract; when an instance is **created**, refuse if any are left. The name list is built from the whole MRO but then filtered by what the class actually resolves to, which is how a subclass "un-abstracts" a name by overriding it, and how a plain mixin earlier in the MRO (`WithMixin(Mixin, A)`) does it too.

Marking is just an attribute on the function, which is why `abstractmethod` can return the same function. The check happens in `__new__`, **before** `__init__`, so a half-finished class never gets as far as running its constructor.''',
    hints=[
        r'''`abstractmethod` sets an attribute on the function and returns it.''',
        r'''In `__init_subclass__`, gather names marked abstract anywhere in `cls.__mro__`, then keep those where `getattr(cls, name)` is still marked.''',
        r'''In `__new__`, raise when `cls.abstract_names` is not empty; otherwise call `super().__new__(cls)`.''',
    ],
),
P(
    slug='py-check-call-types', title='A Checker That Reads Type Hints at Run Time', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Hints are only metadata; write the function that reads them with get_type_hints and reports every argument that does not match, including inside lists, dicts and unions.',
    related=[
        {'slug': 'clamp-value', 'why': 'A function that checks its inputs.'},
        {'slug': 'strict-percentage', 'why': 'Validation instead of trust.'},
    ],
    statement=r'''Python stores hints and never checks them. Write `check_call(func, *args, **kwargs)` that returns the list of mismatches the call would have (it does **not** call `func`).

Use `inspect.signature(func).bind(*args, **kwargs)` (a call that does not fit raises `TypeError`, as usual) and `typing.get_type_hints(func)`. For every **passed** argument that has a hint, in parameter order, collect `"<name>: expected <type>, got <type of value>"`. Unannotated parameters, defaults that were not passed and `*args`/`**kwargs` are skipped.

What a hint can be:

- `int`, `str`, `bytes`, `bool` and other plain classes: `isinstance`, but `bool` does **not** satisfy `int` or `float`, and an `int` **does** satisfy `float`.
- `None` (or `type(None)`), and `typing.Any` (accepts anything).
- `list[X]`, `set[X]`: the value must be that container (exactly `list`/`set`), and each element is checked against `X`; a bad element is reported as `"<name>[<index>]: expected X, got T"` (for a set the index is the position when sorted by `repr`).
- `dict[K, V]`: exactly a `dict` (an `OrderedDict` does not count, like `list` and `set` above); a bad value is reported as `"<name>[<key repr>]: ..."`, a bad key as `"<name> key <key repr>: ..."`.
- `tuple[X, ...]` (any length) and `tuple[X, Y]` (fixed): a wrong length is reported as `"<name>: expected tuple of <n>, got <m>"`.
- `X | Y`, `Optional[X]`, `Union[...]`: the value must match one of them, otherwise `"<name>: expected X | Y, got T"`.

Type names in messages: classes by `__name__`, `None` as `None`, `list[int]` as `list[int]`, unions joined with `" | "`. For a container that fails as a whole the message is `"<name>: expected list[int], got str"`. **Inner** errors do not repeat the outer one.

**Example**

```python
def f(a: int, b: list[str] = ["d"]): ...
check_call(f, "x", [1])    # ['a: expected int, got str', 'b[0]: expected str, got int']
```''',
    starter=r'''import inspect
import typing


def check_call(func, *args, **kwargs):
    ...''',
    tests=r'''import collections
from typing import Any, Optional, Union

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def f(a: int, b: list[str] = ["d"], *rest: int, flag: bool = False, **opts: str):
    pass

assert check_call(f, 1) == [] and check_call(f, 1, ["x"]) == [] and check_call(f, 1, [], 5, 6, flag=True, zzz=1) == []
assert check_call(f, "x", [1]) == ["a: expected int, got str", "b[0]: expected str, got int"]
assert check_call(f, 1, ["ok", 2, "ok", None]) == ["b[1]: expected str, got int", "b[3]: expected str, got NoneType"]
assert check_call(f, 1, "abc") == ["b: expected list[str], got str"] and check_call(f, 1, ("a",)) == ["b: expected list[str], got tuple"]
assert check_call(f, 1, flag=1) == ["flag: expected bool, got int"] and check_call(f, 1, flag="no") == ["flag: expected bool, got str"]
assert check_call(f, True) == ["a: expected int, got bool"] and check_call(f, 1.5) == ["a: expected int, got float"] and check_call(f, None) == ["a: expected int, got NoneType"]
def two(a, b):
    pass
assert raises(TypeError, check_call, f) and raises(TypeError, lambda: check_call(f, 1, [], b=1)) and raises(TypeError, check_call, two, 1) and raises(TypeError, check_call, two, 1, 2, 3)
def g(x: float, y: Optional[int], z: Union[int, str], w: int | None = None, v: Any = 0):
    pass
assert check_call(g, 1, None, 5) == [] and check_call(g, 1.5, 3, "s", 4, object()) == [] and check_call(g, 2, None, "s", None, None) == []
assert check_call(g, True, None, 5) == ["x: expected float, got bool"]
assert check_call(g, 1, "no", 5) == ["y: expected int | None, got str"]
assert check_call(g, 1, None, 2.5) == ["z: expected int | str, got float"]
assert check_call(g, 1, None, 5, "x") == ["w: expected int | None, got str"]
assert check_call(g, "1", 1.5, None) == ["x: expected float, got str", "y: expected int | None, got float", "z: expected int | str, got NoneType"]
def h(d: dict[str, int], t: tuple[int, ...], p: tuple[int, str], s: set[int], n: None = None):
    pass
assert check_call(h, {"a": 1}, (1, 2, 3), (1, "x"), {1, 2}) == [] and check_call(h, {}, (), (0, ""), set(), None) == []
assert check_call(h, {"a": "b", "c": 2}, (), (1, "x"), set()) == ["d['a']: expected int, got str"]
assert check_call(h, {1: 1}, (), (1, "x"), set()) == ["d key 1: expected str, got int"]
assert check_call(h, [], (), (1, "x"), set()) == ["d: expected dict[str, int], got list"]
assert check_call(h, collections.OrderedDict(), (), (1, "x"), set()) == ["d: expected dict[str, int], got OrderedDict"]
assert check_call(h, {}, (1, "2", 3), (1, "x"), set()) == ["t[1]: expected int, got str"]
assert check_call(h, {}, [1], (1, "x"), set()) == ["t: expected tuple[int, ...], got list"]
assert check_call(h, {}, (), (1,), set()) == ["p: expected tuple of 2, got 1"] and check_call(h, {}, (), (1, "x", 3), set()) == ["p: expected tuple of 2, got 3"]
assert check_call(h, {}, (), ("a", 2), set()) == ["p[0]: expected int, got str", "p[1]: expected str, got int"]
assert check_call(h, {}, (), (1, "x"), {1, "a"}) == ["s[0]: expected int, got str"] and check_call(h, {}, (), (1, "x"), [1]) == ["s: expected set[int], got list"]
assert check_call(h, {}, (), (1, "x"), set(), 5) == ["n: expected None, got int"]
def nested(m: dict[str, list[int]], o: list[list[int]], q: list[int | None]):
    pass
assert check_call(nested, {"a": [1, 2]}, [[1], []], [1, None]) == []
assert check_call(nested, {"a": [1, "x"]}, [[1], ["y"]], [1, "z"]) == ["m['a'][1]: expected int, got str", "o[1][0]: expected int, got str", "q[1]: expected int | None, got str"]
def dflt(a: int = "x", b: list[int] = None):
    pass
assert check_call(dflt) == [] and check_call(dflt, 1) == []
def plain(a, b=1):
    pass
assert check_call(plain, "x", "y") == []
class K:
    def m(self, n: int, s: str = "") -> int:
        return n
assert check_call(K().m, "bad") == ["n: expected int, got str"] and check_call(K().m, 1, s="ok") == [] and check_call(K.m, K(), 1) == []
def called(a: int):
    raise AssertionError("must not be called")
assert check_call(called, 1) == []
assert raises(TypeError, check_call, 5) and raises(TypeError, check_call, None)''',
    solution=r'''import inspect
import types
import typing


def _name(tp):
    if tp is None or tp is type(None):
        return "None"
    origin = typing.get_origin(tp)
    if origin is typing.Union or origin is types.UnionType:
        return " | ".join(_name(a) for a in typing.get_args(tp))
    if origin is not None:
        args = typing.get_args(tp)
        if origin is tuple and len(args) == 2 and args[1] is Ellipsis:
            return "tuple[" + _name(args[0]) + ", ...]"
        return origin.__name__ + "[" + ", ".join(_name(a) for a in args) + "]"
    if tp is typing.Any:
        return "Any"
    return tp.__name__


def _errors(value, tp, label):
    """Mismatch messages of value against tp, labelled with label."""
    if tp is typing.Any:
        return []
    if tp is None or tp is type(None):
        return [] if value is None else [label + ": expected None, got " + type(value).__name__]
    origin = typing.get_origin(tp)
    if origin is typing.Union or origin is types.UnionType:
        if any(not _errors(value, option, label) for option in typing.get_args(tp)):
            return []
        return [label + ": expected " + _name(tp) + ", got " + type(value).__name__]
    if origin is None:
        if tp in (int, float) and type(value) is bool:
            good = False
        elif tp is float and type(value) is int:
            good = True
        else:
            good = isinstance(value, tp)
        return [] if good else [label + ": expected " + _name(tp) + ", got " + type(value).__name__]
    args = typing.get_args(tp)
    if origin is list or origin is set:
        if type(value) is not origin:
            return [label + ": expected " + _name(tp) + ", got " + type(value).__name__]
        items = list(value) if origin is list else sorted(value, key=repr)
        found = []
        for index, item in enumerate(items):
            found += _errors(item, args[0], label + "[" + str(index) + "]")
        return found
    if origin is dict:
        if type(value) is not dict:
            return [label + ": expected " + _name(tp) + ", got " + type(value).__name__]
        found = []
        for key, item in value.items():
            found += _errors(key, args[0], label + " key " + repr(key))
            found += _errors(item, args[1], label + "[" + repr(key) + "]")
        return found
    if origin is tuple:
        if type(value) is not tuple:
            return [label + ": expected " + _name(tp) + ", got " + type(value).__name__]
        if len(args) == 2 and args[1] is Ellipsis:
            found = []
            for index, item in enumerate(value):
                found += _errors(item, args[0], label + "[" + str(index) + "]")
            return found
        if len(value) != len(args):
            return [label + ": expected tuple of " + str(len(args)) + ", got " + str(len(value))]
        found = []
        for index, (item, part) in enumerate(zip(value, args)):
            found += _errors(item, part, label + "[" + str(index) + "]")
        return found
    return []


def check_call(func, *args, **kwargs):
    signature = inspect.signature(func)
    bound = signature.bind(*args, **kwargs)
    hints = typing.get_type_hints(func)
    problems = []
    for name, value in bound.arguments.items():
        kind = signature.parameters[name].kind
        if kind in (inspect.Parameter.VAR_POSITIONAL, inspect.Parameter.VAR_KEYWORD) or name not in hints:
            continue
        problems += _errors(value, hints[name], name)
    return problems''',
    explanation=r'''`typing.get_type_hints` resolves the stored annotations (including string ones) into real objects, and `typing.get_origin` / `get_args` take a generic such as `dict[str, list[int]]` apart into `dict` and `(str, list[int])`. The checker is then a small recursive function: one case for each shape, and every container recurses into its items with a longer label (`m['a'][1]`).

Nothing here is enforced by Python itself. Calling `f("x")` on `def f(a: int)` works until the body fails, and a type checker such as mypy reads the same hints **before** run time. A library like pydantic is this function made fast, with coercion and a nicer error object.''',
    hints=[
        r'''Bind first (`sig.bind`), so an impossible call fails like a normal call.''',
        r'''Write `_errors(value, tp, label)` that returns a list and recurses with `label + "[" + str(i) + "]"`.''',
        r'''`typing.get_origin(int | None)` is `types.UnionType`, while `Optional[int]` gives `typing.Union`: handle both.''',
    ],
),
]
