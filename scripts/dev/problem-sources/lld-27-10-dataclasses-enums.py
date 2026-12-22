# LLD 27.10 (dataclasses, NamedTuple, Enum and pydantic): a small @dataclass written by hand, a validator that coerces untrusted input like pydantic, and a namedtuple factory.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-10-dataclasses-enums.py
LECTURE = 'lld/27-python-interview/10-dataclasses-namedtuples-enums-and-pydantic/README.md'

PROBLEMS = [
P(
    slug='py-mini-dataclass', title='Write @dataclass Yourself: init, repr, eq, frozen and order', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Read the class annotations and generate __init__, __repr__, __eq__, an optional frozen and ordered behaviour, and reject the shared-mutable-default mistake.',
    related=[
        {'slug': 'immutable-client-options', 'why': 'A frozen record with copy-with-change.'},
        {'slug': 'money-value-object', 'why': 'A value object like a frozen dataclass.'},
    ],
    statement=r'''Write the decorator `record` (a small `@dataclass`) and the helpers `factory`, `fields` and `replace`.

```python
@record
class Point:
    x: int
    y: int = 0
```

`record(cls=None, *, frozen=False, order=False)` works bare (`@record`) and with arguments (`@record(frozen=True)`). It reads the class's **own** annotations, in order, as the fields, and adds:

- `__init__(self, *args, **kwargs)`: positional and keyword arguments fill the fields like a function would; a missing field, an extra or repeated one raises `TypeError`.
- A field's default is the class attribute with the same name. A default that is a `list`, `dict` or `set` raises `ValueError` **when the class is decorated**; `factory(function)` marks a field whose default is `function()` called afresh for every instance (`items: list = factory(list)`).
- A `factory` field leaves **no** class attribute behind (`hasattr(Basket, "items")` is `False`); a plain default stays as a class attribute.
- A field without a default after one with a default raises `TypeError` at decoration.
- `__repr__`: `Point(x=1, y=0)` with `repr` of each value.
- `__eq__`: equal when the **same class** and all fields equal; otherwise `NotImplemented`. Without `frozen`, the class is unhashable (`__hash__ = None`).
- `frozen=True`: assigning or deleting an attribute raises `AttributeError`, and `hash` is defined from the fields.
- `order=True`: `<`, `<=`, `>`, `>=` compare the field tuples of the same class (`NotImplemented` for others).
- `fields(x)` returns the tuple of field names for a record class or instance (`TypeError` for anything else); `replace(obj, **changes)` returns a new object with some fields changed (`TypeError` for an unknown field).

**Example**

```python
Point(1) == Point(1, 0)      # True
```''',
    starter=r'''import inspect


def factory(function):
    ...


def record(cls=None, *, frozen=False, order=False):
    ...


def fields(x):
    ...


def replace(obj, **changes):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

@record
class Point:
    x: int
    y: int = 0

p = Point(1)
assert (p.x, p.y) == (1, 0) and repr(p) == "Point(x=1, y=0)" and repr(Point(y=5, x=2)) == "Point(x=2, y=5)" and repr(Point(1, 2)) == "Point(x=1, y=2)"
assert Point(1) == Point(1, 0) and Point(1, 2) != Point(1, 3) and Point(1) != (1, 0) and Point(1) != "Point(x=1, y=0)"
assert Point(1).__eq__("x") is NotImplemented and Point(1).__eq__((1, 0)) is NotImplemented and raises(TypeError, lambda: Point(1) < Point(2)) and raises(TypeError, lambda: Point(1) >= Point(2))
p.x = 9
assert p.x == 9 and p != Point(1)
assert raises(TypeError, Point) and raises(TypeError, Point, 1, 2, 3) and raises(TypeError, lambda: Point(1, x=2)) and raises(TypeError, lambda: Point(1, z=3)) and raises(TypeError, lambda: Point(y=1))
try:
    hash(Point(1))
    raise AssertionError("hashable")
except TypeError:
    pass
assert fields(Point) == ("x", "y") and fields(p) == ("x", "y")
assert raises(TypeError, fields, int) and raises(TypeError, fields, 5) and raises(TypeError, fields, None)

@record(frozen=True)
class Money:
    amount: int
    currency: str = "EUR"

m = Money(5)
assert repr(m) == "Money(amount=5, currency='EUR')" and m == Money(5, "EUR") and hash(m) == hash(Money(5)) and hash(m) != hash(Money(6))
assert raises(AttributeError, setattr, m, "amount", 1) and raises(AttributeError, setattr, m, "other", 1) and raises(AttributeError, delattr, m, "amount") and m.amount == 5
assert {m: "a"}[Money(5)] == "a" and len({Money(1), Money(1), Money(2)}) == 2
assert replace(m, amount=7) == Money(7) and replace(m, currency="USD").currency == "USD" and replace(m) == m and replace(m) is not m and m.amount == 5
assert raises(TypeError, lambda: replace(m, nope=1)) and raises(TypeError, replace, 5) and raises(TypeError, lambda: replace(None, x=1))
assert raises(TypeError, lambda: replace(Money, amount=1)) and raises(TypeError, lambda: replace(Point, x=1))
class Other:
    pass
assert raises(TypeError, lambda: replace(Other(), x=1))

@record
class Basket:
    owner: str
    items: list = factory(list)
    tags: dict = factory(dict)

b1, b2 = Basket("a"), Basket("b")
b1.items.append(1)
assert b2.items == [] and b1.items == [1] and b1.tags is not b2.tags and Basket("c", [1, 2]).items == [1, 2]
assert not hasattr(Basket, "items") and not hasattr(Basket, "tags") and hasattr(Point, "y") and Point.y == 0
assert repr(b1) == "Basket(owner='a', items=[1], tags={})" and fields(Basket) == ("owner", "items", "tags")

@record(order=True)
class Version:
    major: int
    minor: int = 0

assert not Version(1, 2) > Version(1, 2) and not Version(1, 2) < Version(1, 2) and Version(1, 3) > Version(1, 2) and not Version(1, 1) >= Version(1, 2)
assert Version(1, 2) < Version(1, 3) and Version(2) > Version(1, 9) and Version(1, 2) <= Version(1, 2) and Version(1, 2) >= Version(1, 2) and not Version(1) < Version(1)
assert sorted([Version(2), Version(1, 5), Version(1, 1)]) == [Version(1, 1), Version(1, 5), Version(2)] and max(Version(1), Version(0, 9)) == Version(1)
assert raises(TypeError, lambda: Version(1) < (1, 0)) and raises(TypeError, lambda: Version(1) < Point(1)) and Version(1) != Point(1)
class_order = record(order=True, frozen=True)
@class_order
class Both:
    a: int
assert Both(1) < Both(2) and hash(Both(1)) == hash(Both(1)) and raises(AttributeError, setattr, Both(1), "a", 3)
for build in (lambda: record(type("L", (), {"__annotations__": {"a": list}, "a": []})), lambda: record(type("D", (), {"__annotations__": {"a": dict}, "a": {}})), lambda: record(type("S", (), {"__annotations__": {"a": set}, "a": set()}))):
    assert raises(ValueError, build)
assert raises(TypeError, record, type("O", (), {"__annotations__": {"a": int, "b": int}, "a": 1}))
Fine = record(type("Fine", (), {"__annotations__": {"a": int, "b": int}, "b": 2}))
assert Fine(1) == Fine(1, 2) and repr(Fine(0)) == "Fine(a=0, b=2)"
@record
class Empty:
    pass
assert Empty() == Empty() and repr(Empty()) == "Empty()" and fields(Empty) == () and raises(TypeError, Empty, 1)
@record
class Shared:
    t: tuple = ()
    n: int = 3
assert Shared().t == () and Shared(n=4).n == 4 and Shared((1,)).t == (1,)
@record
class Named:
    value: int
    def double(self):
        return self.value * 2
assert Named(4).double() == 8 and isinstance(Named(1), Named) and Named.__name__ == "Named"''',
    solution=r'''import inspect


class _Factory:
    def __init__(self, function):
        self.function = function


def factory(function):
    return _Factory(function)


_MISSING = object()


def record(cls=None, *, frozen=False, order=False):
    def wrap(cls):
        names = list(inspect.get_annotations(cls))
        defaults = {}
        seen_default = False
        for name in names:
            value = cls.__dict__.get(name, _MISSING)
            if value is _MISSING:
                if seen_default:
                    raise TypeError("non-default argument " + repr(name) + " follows default argument")
                continue
            seen_default = True
            if isinstance(value, (list, dict, set)):
                raise ValueError("mutable default for " + name + ": use factory")
            defaults[name] = value
            if isinstance(value, _Factory):
                delattr(cls, name)

        def __init__(self, *args, **kwargs):
            if len(args) > len(names):
                raise TypeError("too many positional arguments")
            values = dict(zip(names, args))
            for key, value in kwargs.items():
                if key not in names:
                    raise TypeError("unexpected argument " + key)
                if key in values:
                    raise TypeError("multiple values for " + key)
                values[key] = value
            for name in names:
                if name not in values:
                    if name not in defaults:
                        raise TypeError("missing argument " + name)
                    default = defaults[name]
                    values[name] = default.function() if isinstance(default, _Factory) else default
                object.__setattr__(self, name, values[name])

        def _values(self):
            return tuple(getattr(self, name) for name in names)

        def __repr__(self):
            return type(self).__name__ + "(" + ", ".join(n + "=" + repr(getattr(self, n)) for n in names) + ")"

        def __eq__(self, other):
            if other.__class__ is not self.__class__:
                return NotImplemented
            return _values(self) == _values(other)

        cls.__init__ = __init__
        cls.__repr__ = __repr__
        cls.__eq__ = __eq__
        cls._record_fields = tuple(names)
        if frozen:
            def __setattr__(self, name, value):
                raise AttributeError("cannot assign to field " + repr(name))

            def __delattr__(self, name):
                raise AttributeError("cannot delete field " + repr(name))

            cls.__setattr__ = __setattr__
            cls.__delattr__ = __delattr__
            cls.__hash__ = lambda self: hash(_values(self))
        else:
            cls.__hash__ = None
        if order:
            def make(op):
                def compare(self, other):
                    if other.__class__ is not self.__class__:
                        return NotImplemented
                    return op(_values(self), _values(other))
                return compare
            import operator
            cls.__lt__ = make(operator.lt)
            cls.__le__ = make(operator.le)
            cls.__gt__ = make(operator.gt)
            cls.__ge__ = make(operator.ge)
        return cls

    if cls is None:
        return wrap
    return wrap(cls)


def fields(x):
    cls = x if isinstance(x, type) else type(x)
    if "_record_fields" not in cls.__dict__:
        raise TypeError("not a record")
    return cls._record_fields


def replace(obj, **changes):
    names = fields(obj)
    if isinstance(obj, type):
        raise TypeError("replace needs an instance")
    for key in changes:
        if key not in names:
            raise TypeError("unknown field " + key)
    values = {name: getattr(obj, name) for name in names}
    values.update(changes)
    return type(obj)(**values)''',
    explanation=r'''`dataclasses` is a decorator that **reads annotations and writes methods**. The class body is executed first, so the decorator sees `__annotations__` (the field names and their order) and the plain class attributes (the defaults), and installs `__init__`, `__repr__` and `__eq__` on the class.

Three design rules from the real library show up in the tests. A list default is rejected at decoration because a default is evaluated **once**, so every instance would share one list: that is why `factory(list)` exists. Setting `__eq__` makes Python drop `__hash__`, so a mutable record is unhashable, and a frozen one must define `__hash__` again. And `NotImplemented` (not `False`) in `__eq__` and the ordering methods lets Python fall back to its default answer for other types.''',
    hints=[
        r'''`inspect.get_annotations(cls)` gives the field names in order; `cls.__dict__.get(name)` gives a default.''',
        r'''Check mutable defaults and the "non-default after default" rule while decorating, not when an instance is made.''',
        r'''Use `object.__setattr__` in `__init__` so a frozen class can still set its own fields.''',
    ],
),
P(
    slug='py-validate-input', title='Validate and Coerce Untrusted Input Like pydantic', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Turn loose data (strings from JSON or a form) into typed values against a schema, collect every error at once and reject unknown fields.',
    related=[
        {'slug': 'email-value-object', 'why': 'A validated, immutable value.'},
        {'slug': 'strict-percentage', 'why': 'Validation at the boundary.'},
    ],
    statement=r'''Write `ValidationError` and `validate(schema, data, strict=False)`.

`schema` maps a field name to a dict with `"type"` (one of `int`, `float`, `str`, `bool`) and optional `"default"`, `"min"`, `"max"`. `data` is a dict of untrusted input. `validate` returns a **new dict** with every schema field, in schema order, or raises `ValidationError`, which is a subclass of `ValueError` with an attribute `errors`: a list of `(field, message)` pairs, **all** of them, in this order: schema fields in schema order, then unknown fields sorted by name.

For each schema field:

1. Not in `data`: the default if there is one (used as it is, not checked), else error `"missing"`.
2. Otherwise coerce the value to the type. In **strict** mode there is no coercion: the value must already have the type (an `int` is still accepted for `float`, a `bool` is never an `int`).
   - `int`: an `int` (not `bool`); a `float` that `is_integer()`; a `str` that, after `strip()`, is an optional sign followed by digits.
   - `float`: an `int` or `float` (not `bool`); a `str` that `float()` accepts and that is finite (`"nan"`, `"inf"` are not).
   - `bool`: a `bool`; the ints `0` and `1`; a `str` that lowercases to `true`, `false`, `yes`, `no`, `1` or `0` (after `strip()`).
   - `str`: only a `str` (never converted from numbers).
   - If it cannot be coerced the error is `"expected <typename>"` and the range checks are skipped.
3. Range: for `int` and `float` the value must be within `min` and `max` (inclusive): `"must be >= <min>"`, `"must be <= <max>"`; for `str` the **length**: `"length must be >= <min>"`, `"length must be <= <max>"`.

A field in `data` that is not in the schema is the error `"unexpected field"`. `schema` and `data` must be dicts (`TypeError`).

**Example**

```python
validate({"age": {"type": int, "min": 0}}, {"age": " 42 "})   # {'age': 42}
```''',
    starter=r'''class ValidationError(ValueError):
    ...


def validate(schema, data, strict=False):
    ...''',
    tests=r'''import math

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def errors(schema, data, **kw):
    try:
        validate(schema, data, **kw)
    except ValidationError as error:
        return error.errors
    return None

assert issubclass(ValidationError, ValueError)
schema = {
    "name": {"type": str, "min": 2, "max": 5},
    "age": {"type": int, "min": 0, "max": 130},
    "score": {"type": float, "default": 0.5},
    "active": {"type": bool, "default": True},
}
assert validate(schema, {"name": "Ann", "age": "42"}) == {"name": "Ann", "age": 42, "score": 0.5, "active": True}
assert list(validate(schema, {"active": "no", "age": 7.0, "name": "Bob", "score": "1.5"})) == ["name", "age", "score", "active"]
assert validate(schema, {"active": "no", "age": 7.0, "name": "Bob", "score": "1.5"}) == {"name": "Bob", "age": 7, "score": 1.5, "active": False}
out = validate(schema, {"name": "Ann", "age": 1})
assert out is not schema and out["score"] == 0.5 and out["age"] == 1 and type(out["age"]) is int
assert errors(schema, {}) == [("name", "missing"), ("age", "missing")]
assert errors(schema, {"name": "A", "age": 200}) == [("name", "length must be >= 2"), ("age", "must be <= 130")]
assert errors(schema, {"name": "Abcdef", "age": -1}) == [("name", "length must be <= 5"), ("age", "must be >= 0")]
assert errors(schema, {"name": "Ann", "age": "x1", "score": "abc", "active": "maybe"}) == [("age", "expected int"), ("score", "expected float"), ("active", "expected bool")]
assert errors(schema, {"name": 5, "age": 1}) == [("name", "expected str")] and errors(schema, {"name": "Ann", "age": 1, "extra": 1, "aaa": 2}) == [("aaa", "unexpected field"), ("extra", "unexpected field")]
assert errors(schema, {"name": "A", "age": "x", "zzz": 1}) == [("name", "length must be >= 2"), ("age", "expected int"), ("zzz", "unexpected field")]
assert errors(schema, {"name": "Ann", "age": 0}) is None and errors(schema, {"name": "Ann", "age": 130}) is None and errors(schema, {"name": "Ab", "age": 1}) is None and errors(schema, {"name": "Abcde", "age": 1}) is None
s = {"i": {"type": int}}
for ok, expected in ((5, 5), ("7", 7), (" -3 ", -3), ("+4", 4), (6.0, 6), ("007", 7), (-0.0, 0)):
    assert validate(s, {"i": ok}) == {"i": expected} and type(validate(s, {"i": ok})["i"]) is int, ok
for bad in (True, False, 1.5, "1.5", "", " ", "1e3", "--1", "1-", "a", None, [1], "1 2", "\u0661", "+\u0662", "\u00b2"):
    assert errors(s, {"i": bad}) == [("i", "expected int")], bad
f = {"f": {"type": float}}
for ok, expected in ((1, 1.0), (2.5, 2.5), ("2.5", 2.5), (" 3 ", 3.0), ("-1e2", -100.0), (".5", 0.5)):
    assert validate(f, {"f": ok}) == {"f": expected} and type(validate(f, {"f": ok})["f"]) is float, ok
for bad in (True, "nan", "inf", "-inf", float("nan"), float("inf"), "", "x", None, [1.0]):
    assert errors(f, {"f": bad}) == [("f", "expected float")], bad
b = {"b": {"type": bool}}
for ok, expected in ((True, True), (False, False), (1, True), (0, False), ("true", True), (" FALSE ", False), ("Yes", True), ("no", False), ("1", True), ("0", False)):
    assert validate(b, {"b": ok}) == {"b": expected} and type(validate(b, {"b": ok})["b"]) is bool, ok
for bad in (2, -1, 1.0, "t", "on", "", None, "truee"):
    assert errors(b, {"b": bad}) == [("b", "expected bool")], bad
t = {"t": {"type": str}}
assert validate(t, {"t": ""}) == {"t": ""} and errors(t, {"t": 5}) == [("t", "expected str")] and errors(t, {"t": None}) == [("t", "expected str")] and errors(t, {"t": b"x"}) == [("t", "expected str")]
assert errors({"i": {"type": int, "min": 5}}, {"i": "3"}) == [("i", "must be >= 5")] and errors({"i": {"type": int, "min": 5}}, {"i": "x"}) == [("i", "expected int")]
assert errors({"i": {"type": int, "min": 1, "max": 3}}, {"i": 2}) is None and errors({"f": {"type": float, "max": 1.5}}, {"f": "1.6"}) == [("f", "must be <= 1.5")]
assert validate({"d": {"type": int, "default": "not checked", "min": 5}}, {}) == {"d": "not checked"} and validate({"d": {"type": int, "default": None}}, {}) == {"d": None}
assert validate({}, {}) == {} and errors({}, {"a": 1}) == [("a", "unexpected field")]
strict = {"i": {"type": int}, "f": {"type": float}, "b": {"type": bool}, "s": {"type": str}}
assert validate(strict, {"i": 1, "f": 2, "b": True, "s": "x"}, strict=True) == {"i": 1, "f": 2.0, "b": True, "s": "x"}
assert errors(strict, {"i": "1", "f": "2", "b": "true", "s": 5}, strict=True) == [("i", "expected int"), ("f", "expected float"), ("b", "expected bool"), ("s", "expected str")]
assert errors(strict, {"i": 1.0, "f": 2.5, "b": 1, "s": "x"}, strict=True) == [("i", "expected int"), ("b", "expected bool")]
assert errors(strict, {"i": True, "f": False, "b": True, "s": "x"}, strict=True) == [("i", "expected int"), ("f", "expected float")]
assert validate(strict, {"i": "1", "f": "2", "b": "true", "s": "x"}) == {"i": 1, "f": 2.0, "b": True, "s": "x"}
e = None
try:
    validate(schema, {})
except ValueError as caught:
    e = caught
assert isinstance(e, ValidationError) and isinstance(e.errors, list) and e.errors[0] == ("name", "missing")
data = {"name": "Ann", "age": "42"}
before = dict(data)
validate(schema, data)
assert data == before
assert raises(TypeError, validate, [], {}) and raises(TypeError, validate, {}, []) and raises(TypeError, validate, None, None) and raises(TypeError, validate, schema, "x")''',
    solution=r'''import math


class ValidationError(ValueError):
    def __init__(self, errors):
        super().__init__("; ".join(name + ": " + message for name, message in errors))
        self.errors = errors


_BOOL_TEXT = {"true": True, "yes": True, "1": True, "false": False, "no": False, "0": False}


def _coerce(value, kind, strict):
    if kind is bool:
        if type(value) is bool:
            return value
        if strict:
            raise ValueError
        if type(value) is int and value in (0, 1):
            return bool(value)
        if type(value) is str and value.strip().lower() in _BOOL_TEXT:
            return _BOOL_TEXT[value.strip().lower()]
        raise ValueError
    if kind is str:
        if type(value) is str:
            return value
        raise ValueError
    if kind is int:
        if type(value) is int:
            return value
        if strict:
            raise ValueError
        if type(value) is float and value.is_integer():
            return int(value)
        if type(value) is str:
            text = value.strip()
            digits = text[1:] if text[:1] in "+-" and text else text
            if digits.isascii() and digits.isdigit():
                return int(text)
        raise ValueError
    if kind is float:
        if type(value) in (int, float):
            return float(value) if math.isfinite(value) else _reject()
        if strict:
            raise ValueError
        if type(value) is str:
            try:
                number = float(value)
            except ValueError:
                raise ValueError from None
            if math.isfinite(number):
                return number
        raise ValueError
    raise ValueError


def _reject():
    raise ValueError


def validate(schema, data, strict=False):
    if not isinstance(schema, dict) or not isinstance(data, dict):
        raise TypeError("schema and data must be dicts")
    errors = []
    result = {}
    for name, spec in schema.items():
        if name not in data:
            if "default" in spec:
                result[name] = spec["default"]
            else:
                errors.append((name, "missing"))
            continue
        kind = spec["type"]
        try:
            value = _coerce(data[name], kind, strict)
        except ValueError:
            errors.append((name, "expected " + kind.__name__))
            continue
        measure = len(value) if kind is str else value
        prefix = "length must be " if kind is str else "must be "
        if "min" in spec and measure < spec["min"]:
            errors.append((name, prefix + ">= " + str(spec["min"])))
        elif "max" in spec and measure > spec["max"]:
            errors.append((name, prefix + "<= " + str(spec["max"])))
        else:
            result[name] = value
    for name in sorted(k for k in data if k not in schema):
        errors.append((name, "unexpected field"))
    if errors:
        raise ValidationError(errors)
    return result''',
    explanation=r'''The point of pydantic is the **boundary**: data that arrives from outside (JSON, a form, a query string) is text and guesses, and it is turned into trusted typed values in one place, with every problem reported together instead of failing on the first. Inside the program you then use plain objects and trust the types, because Python itself will not check hints.

`strict` mode is the other policy a library offers: do not guess, reject `"42"` for an `int`. The two details the tests insist on are the same ones real libraries get bitten by: `bool` is a subclass of `int` (so `True` must not pass as `1` or `1.0`), and `float("nan")` parses fine but is not a usable number, so non-finite values are refused.''',
    hints=[
        r'''Write `_coerce(value, kind, strict)` that returns the value or raises `ValueError`; catch it in the loop and record `expected <typename>`.''',
        r'''Collect errors in a list in the loop, then add unknown fields sorted, then raise once.''',
        r'''A `bool` is an `int` in Python: test `type(value) is int` rather than `isinstance`.''',
    ],
),
P(
    slug='py-namedrecord-factory', title='Build collections.namedtuple by Hand', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Create a tuple subclass at run time with named fields, defaults, _replace, _asdict and _make, and see why it is still just a tuple.',
    related=[
        {'slug': 'lld-time-interval', 'why': 'A small comparable record.'},
        {'slug': 'email-value-object', 'why': 'An immutable value.'},
    ],
    statement=r'''Write `namedrecord(typename, field_names, defaults=())` that returns a **new class**, like `collections.namedtuple` (do not import it).

- `field_names` is a list/tuple of names, or one `str` with names separated by spaces and/or commas. Each name must be a valid identifier, not a Python keyword (`keyword.iskeyword`), must **not** start with `_`, and must be unique: otherwise `ValueError`. `typename` must be a valid identifier too.
- The class is a subclass of `tuple` with `__slots__ = ()` (no instance `__dict__`), has `_fields` (tuple of names) and `__name__ == typename`.
- Construction like a function: `P(1, 2)`, `P(x=1, y=2)`, mixed; a missing, extra or repeated argument raises `TypeError`. `defaults` is a sequence of default values for the **last** fields (more defaults than fields: `TypeError`).
- Fields are read-only attributes backed by the tuple (so `p.x is p[0]`); assigning raises `AttributeError`.
- `repr` is `P(x=1, y=2)`. Equality, hashing, unpacking, indexing and slicing are the **tuple's**: `P(1, 2) == (1, 2)`.
- `p._asdict()` returns a dict in field order; `p._replace(**changes)` returns a **new** record (`ValueError` for an unknown name); `P._make(iterable)` builds one from any iterable (`TypeError` on a wrong length).

**Example**

```python
P = namedrecord("P", "x y", defaults=[0])
P(1)    # P(x=1, y=0)
```''',
    starter=r'''import keyword


def namedrecord(typename, field_names, defaults=()):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

P = namedrecord("P", "x y")
p = P(1, 2)
assert isinstance(p, tuple) and issubclass(P, tuple) and P.__name__ == "P" and P._fields == ("x", "y") and P.__slots__ == ()
assert (p.x, p.y) == (1, 2) and p[0] == 1 and p[-1] == 2 and tuple(p) == (1, 2) and len(p) == 2 and p[:1] == (1,)
assert repr(p) == "P(x=1, y=2)" and repr(P(x=3, y=4)) == "P(x=3, y=4)" and repr(P(5, y=6)) == "P(x=5, y=6)" and repr(P(y=1, x=0)) == "P(x=0, y=1)"
assert p == (1, 2) and (1, 2) == p and p == P(1, 2) and p != P(2, 1) and p != (1, 2, 3) and hash(p) == hash((1, 2)) and {p: "a"}[(1, 2)] == "a"
a, b = p
assert (a, b) == (1, 2) and list(p) == [1, 2] and p.index(2) == 1 and p.count(1) == 1 and sorted([P(2, 1), P(1, 9)]) == [P(1, 9), P(2, 1)]
assert raises(AttributeError, setattr, p, "x", 5) and raises(AttributeError, setattr, p, "z", 5) and not hasattr(p, "__dict__") and not hasattr(p, "__setitem__")
assert raises(TypeError, P) and raises(TypeError, P, 1) and raises(TypeError, P, 1, 2, 3) and raises(TypeError, lambda: P(1, x=2)) and raises(TypeError, lambda: P(1, z=2)) and raises(TypeError, lambda: P(x=1))
d = p._asdict()
assert d == {"x": 1, "y": 2} and list(d) == ["x", "y"] and type(d) is dict
r = p._replace(y=9)
assert r == (1, 9) and type(r) is P and p == (1, 2) and r is not p and p._replace() == p and p._replace() is not p and p._replace(x=0, y=0) == (0, 0)
assert raises(ValueError, lambda: p._replace(z=1)) and raises(ValueError, lambda: p._replace(x=1, nope=2))
m = P._make([7, 8])
assert m == (7, 8) and type(m) is P and P._make((i for i in (1, 2))) == (1, 2) and P._make("ab") == ("a", "b")
assert raises(TypeError, P._make, [1]) and raises(TypeError, P._make, [1, 2, 3]) and raises(TypeError, P._make, 5)
D = namedrecord("D", ["a", "b", "c"], defaults=[10, 20])
assert raises(TypeError, lambda: D(1, zzz=5)) and raises(TypeError, lambda: D(1, a=2)) and raises(TypeError, lambda: D(1, 2, b=3))
assert repr(P("a", "b")) == "P(x='a', y='b')"
assert D(1) == (1, 10, 20) and D(1, 2) == (1, 2, 20) and D(1, c=3) == (1, 10, 3) and D(a=0, b=0, c=0) == (0, 0, 0) and raises(TypeError, D)
assert raises(TypeError, lambda: D(b=1)) and repr(D(1)) == "D(a=1, b=10, c=20)"
assert namedrecord("E", "a b", defaults=(1, 2))() == (1, 2) and namedrecord("E", "a b", defaults=(2,))(1) == (1, 2)
assert namedrecord("F", "a, b,c")._fields == ("a", "b", "c") and namedrecord("F", "a,b  c")._fields == ("a", "b", "c") and namedrecord("F", ("a", "b"))._fields == ("a", "b") and namedrecord("F", ["only"])._fields == ("only",)
assert namedrecord("Z", "").__name__ == "Z" and namedrecord("Z", [])._fields == () and namedrecord("Z", "")() == ()
for bad in ("a a", "a 1b", "a def", "_a b", "a b-c", ["a", "class"], ["a", "a"], "x y x", ["a b"], ["a", ""], ["a", 5]):
    assert raises(ValueError, namedrecord, "T", bad), bad
for bad in ("", "1T", "T T", "class", "T-1", "a.b"):
    assert raises(ValueError, namedrecord, bad, "a"), bad
assert raises(TypeError, namedrecord, "T", "a b", [1, 2, 3]) and raises(TypeError, namedrecord, "T", "a", [1, 2])
assert namedrecord("T", "a b", [1, 2])() == (1, 2) and namedrecord("T", "a b", ())._fields == ("a", "b")
Q = namedrecord("Q", "x y")
assert Q(1, 2) == P(1, 2) and type(Q(1, 2)) is not type(P(1, 2)) and P is not Q
class Sub(P):
    __slots__ = ()
    def norm1(self):
        return abs(self.x) + abs(self.y)
assert Sub(-1, 2).norm1() == 3 and repr(Sub(1, 2)) == "Sub(x=1, y=2)" and Sub(1, 2) == P(1, 2) and Sub._make([3, 4]).norm1() == 7''',
    solution=r'''import keyword
import operator


def _identifier(name):
    return isinstance(name, str) and name.isidentifier() and not keyword.iskeyword(name)


def namedrecord(typename, field_names, defaults=()):
    if not _identifier(typename):
        raise ValueError("typename must be a valid identifier")
    if isinstance(field_names, str):
        field_names = field_names.replace(",", " ").split()
    names = list(field_names)
    for name in names:
        if not _identifier(name) or name.startswith("_"):
            raise ValueError("invalid field name: " + repr(name))
    if len(set(names)) != len(names):
        raise ValueError("field names must be unique")
    defaults = tuple(defaults)
    if len(defaults) > len(names):
        raise TypeError("more defaults than fields")
    default_map = dict(zip(names[len(names) - len(defaults):], defaults))

    def __new__(cls, *args, **kwargs):
        if len(args) > len(names):
            raise TypeError("too many arguments")
        values = dict(zip(names, args))
        for key, value in kwargs.items():
            if key not in names:
                raise TypeError("unexpected argument " + key)
            if key in values:
                raise TypeError("multiple values for " + key)
            values[key] = value
        row = []
        for name in names:
            if name in values:
                row.append(values[name])
            elif name in default_map:
                row.append(default_map[name])
            else:
                raise TypeError("missing argument " + name)
        return tuple.__new__(cls, row)

    def __repr__(self):
        return type(self).__name__ + "(" + ", ".join(n + "=" + repr(v) for n, v in zip(names, self)) + ")"

    def _asdict(self):
        return dict(zip(names, self))

    def _replace(self, **changes):
        for key in changes:
            if key not in names:
                raise ValueError("unknown field " + key)
        values = self._asdict()
        values.update(changes)
        return type(self)(**values)

    @classmethod
    def _make(cls, iterable):
        row = tuple(iterable)
        if len(row) != len(names):
            raise TypeError("expected " + str(len(names)) + " values, got " + str(len(row)))
        return tuple.__new__(cls, row)

    namespace = {
        "__slots__": (),
        "_fields": tuple(names),
        "__new__": __new__,
        "__repr__": __repr__,
        "_asdict": _asdict,
        "_replace": _replace,
        "_make": _make,
    }
    for index, name in enumerate(names):
        namespace[name] = property(operator.itemgetter(index))
    return type(typename, (tuple,), namespace)''',
    explanation=r'''A named tuple is **a tuple with names on top**: the data lives in the tuple, and each field is a property that is just `operator.itemgetter(i)`. That is why it unpacks, indexes, hashes and compares like a tuple (and equals a plain tuple with the same items), and why it has no per-instance `__dict__` (`__slots__ = ()`): it costs the same memory as a tuple.

`type(name, bases, namespace)` is the three-argument form of the `class` statement, so a class can be built at run time from data. `__new__` (not `__init__`) is used because a tuple is immutable: its contents must be fixed when the object is created.''',
    hints=[
        r'''Split a string of names on commas and spaces; check each name with `str.isidentifier()` and `keyword.iskeyword`.''',
        r'''Build the class with `type(typename, (tuple,), namespace)` and give each field `property(operator.itemgetter(i))`.''',
        r'''Write `__new__` yourself to bind positional, keyword and default values, and return `tuple.__new__(cls, row)`.''',
    ],
),
]
