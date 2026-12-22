# LLD 27.16 (Metaclasses, Descriptors and @property): a validating descriptor, a plugin registry built with __init_subclass__, and a cached_property written from scratch.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-16-metaclasses-descriptors-property.py
LECTURE = 'lld/27-python-interview/16-metaclasses-descriptors-and-property/README.md'

PROBLEMS = [
P(
    slug='meta-typed-field', title='Descriptors: A Validating Field with __set_name__', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write one descriptor class that checks type and range on assignment, keeps each instance\'s value on the instance itself, and learns its own attribute name from the class body.',
    related=[
        {'slug': 'strict-percentage', 'why': 'The same idea with a property.'},
        {'slug': 'oop-wallet-encapsulation', 'why': 'Guarding state behind attribute access.'},
    ],
    statement=r'''Write the descriptor class `Typed(kind, minimum=None, maximum=None)`, used like this:

```python
class Person:
    name = Typed(str)
    age = Typed(int, minimum=0, maximum=150)
```

- `kind` must be a class, else `TypeError` when the descriptor is created. `minimum` and `maximum` are optional bounds for numbers.
- The descriptor learns its attribute name in `__set_name__`. The value of each instance is stored **on that instance** (not on the descriptor), so two instances never share a value.
- Reading from the **class** (`Person.age`) returns the descriptor itself. Reading from an instance returns its value, or raises `AttributeError` if nothing was assigned yet.
- Assigning checks the value:
  - not an instance of `kind` raises `TypeError` with the message `"age must be int"` (the attribute name and `kind.__name__`);
  - a `bool` is **not** accepted where `kind` is `int` or `float` (`TypeError`);
  - below `minimum` raises `ValueError("age must be >= 0")`; above `maximum` raises `ValueError("age must be <= 150")`.
  - a rejected assignment leaves the old value untouched.
- `del person.age` removes the value (so reading raises `AttributeError` again); deleting a value that is not set raises `AttributeError`.
- The same descriptor class can be used for several attributes of one class, each with its own name.''',
    starter=r'''class Typed:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Person:
    name = Typed(str)
    age = Typed(int, minimum=0, maximum=150)
    score = Typed(float, minimum=0.5)
p = Person()
p.name = "Ada"
p.age = 36
assert p.name == "Ada" and p.age == 36
assert isinstance(Person.age, Typed) and isinstance(Person.name, Typed) and Person.age is not Person.name
q = Person()
q.age = 5
assert p.age == 36 and q.age == 5
assert raises(AttributeError, lambda: q.name)
for bad in ("36", 3.5, None, [1], True, False):
    assert raises(TypeError, setattr, p, "age", bad), bad
assert p.age == 36
try:
    p.age = "x"
except TypeError as error:
    assert str(error) == "age must be int"
try:
    p.name = 5
except TypeError as error:
    assert str(error) == "name must be str"
try:
    p.age = -1
except ValueError as error:
    assert str(error) == "age must be >= 0"
try:
    p.age = 151
except ValueError as error:
    assert str(error) == "age must be <= 150"
assert p.age == 36
p.age = 0
assert p.age == 0
p.age = 150
assert p.age == 150
assert raises(TypeError, setattr, p, "score", 1)
assert raises(TypeError, setattr, p, "score", True)
assert raises(ValueError, setattr, p, "score", 0.25)
p.score = 0.5
assert p.score == 0.5
assert "age" in p.__dict__ and p.__dict__["age"] == 150
del p.age
assert raises(AttributeError, lambda: p.age) and "age" not in p.__dict__
assert raises(AttributeError, delattr, p, "age")
p.age = 7
assert p.age == 7
assert q.age == 5
class Flags:
    on = Typed(bool)
    items = Typed(list)
f = Flags()
f.on = True
f.items = [1]
assert f.on is True and f.items == [1]
assert raises(TypeError, setattr, f, "on", 1)
assert raises(TypeError, setattr, f, "items", (1,))
class Child(Person):
    pass
c = Child()
c.age = 9
assert c.age == 9 and raises(TypeError, setattr, c, "age", "9")
class Shout(str):
    pass
p.name = Shout("ADA")
assert p.name == "ADA"
assert raises(TypeError, Typed, "int")
assert raises(TypeError, Typed, None)
assert raises(TypeError, Typed, 5)''',
    solution=r'''class Typed:
    def __init__(self, kind, minimum=None, maximum=None):
        if not isinstance(kind, type):
            raise TypeError("kind must be a class")
        self.kind = kind
        self.minimum = minimum
        self.maximum = maximum
        self.name = None

    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner=None):
        if instance is None:
            return self
        try:
            return instance.__dict__[self.name]
        except KeyError:
            raise AttributeError(f"{self.name} is not set") from None

    def __set__(self, instance, value):
        if not isinstance(value, self.kind) or (isinstance(value, bool) and self.kind in (int, float)):
            raise TypeError(f"{self.name} must be {self.kind.__name__}")
        if self.minimum is not None and value < self.minimum:
            raise ValueError(f"{self.name} must be >= {self.minimum}")
        if self.maximum is not None and value > self.maximum:
            raise ValueError(f"{self.name} must be <= {self.maximum}")
        instance.__dict__[self.name] = value

    def __delete__(self, instance):
        try:
            del instance.__dict__[self.name]
        except KeyError:
            raise AttributeError(f"{self.name} is not set") from None''',
    explanation=r'''A class that defines `__set__` (or `__delete__`) is a **data descriptor**: it wins over the instance `__dict__`, so storing the value in `instance.__dict__[name]` is safe and keeps every instance's value on the instance. `__set_name__` (Python 3.6+) is called when the class body finishes, which is how the descriptor learns that it was called `age` without being told twice. Returning `self` when `instance is None` is what lets `Person.age` show the descriptor, as `property` does. Validation happens before the store, so a rejected value cannot damage the old one.''',
    hints=[
        r'''Implement `__set_name__`, `__get__`, `__set__` and `__delete__`. Keep the value in `instance.__dict__[self.name]`.''',
        r'''`isinstance(True, int)` is `True`, so test for `bool` explicitly.''',
        r'''Run all checks before writing the value.''',
    ],
),
P(
    slug='meta-plugin-registry', title='Class Hooks: A Plugin Registry with __init_subclass__', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Register every subclass automatically by name when its class statement runs, reject duplicates, and create instances by name, with no metaclass.',
    related=[
        {'slug': 'sender-registry', 'why': 'A registry of implementations by key.'},
        {'slug': 'lld-notification-factory', 'why': 'Creating the right class from a name.'},
    ],
    statement=r'''Write `Plugin`, a base class whose subclasses register themselves. Use `__init_subclass__`; do not use a metaclass.

```python
class Csv(Plugin): ...                      # registered as "csv"
class Json(Plugin, name="js"): ...          # registered as "js"
class Base(Plugin, abstract=True): ...      # not registered
class Xml(Base): ...                        # registered as "xml"
```

- A subclass is registered when its `class` statement runs, under `name` if given, otherwise under `cls.__name__.lower()`. `name` must be a non-empty `str`, else `TypeError`.
- `abstract=True` skips registration of that class (its subclasses still register, unless they say `abstract=True` too).
- The registry is shared by the whole hierarchy. Registering a name that is already taken raises `ValueError` **while the class statement runs**, and the registry stays as it was.
- Other keyword arguments in the class statement are passed on to `super().__init_subclass__`, so an unknown one raises `TypeError`.
- `Plugin.create(name, *args, **kwargs)` returns a new instance of the registered class built with those arguments; an unknown name raises `KeyError`.
- `Plugin.registered()` returns the sorted list of names; `Plugin.clear()` empties the registry. `Plugin` itself is never registered.''',
    starter=r'''class Plugin:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

Plugin.clear()
assert Plugin.registered() == []
class Csv(Plugin):
    def __init__(self, sep=","):
        self.sep = sep
class Json(Plugin, name="js"):
    pass
assert Plugin.registered() == ["csv", "js"]
class Base(Plugin, abstract=True):
    pass
assert Plugin.registered() == ["csv", "js"]
class Xml(Base):
    pass
assert Plugin.registered() == ["csv", "js", "xml"]
assert type(Plugin.create("csv")) is Csv and Plugin.create("csv", sep=";").sep == ";" and Plugin.create("csv", "|").sep == "|"
assert type(Plugin.create("js")) is Json and type(Plugin.create("xml")) is Xml
assert isinstance(Plugin.create("xml"), Base) and isinstance(Plugin.create("xml"), Plugin)
assert Csv.create("js").__class__ is Json
assert raises(KeyError, Plugin.create, "yaml")
assert raises(KeyError, Plugin.create, "Csv")
assert raises(KeyError, Plugin.create, "base")
def define_duplicate():
    class Again(Plugin, name="csv"):
        pass
assert raises(ValueError, define_duplicate)
assert Plugin.registered() == ["csv", "js", "xml"] and type(Plugin.create("csv")) is Csv
class Sub(Csv):
    pass
assert "sub" in Plugin.registered() and type(Plugin.create("sub")) is Sub
class Hidden(Sub, abstract=True):
    pass
class Shown(Hidden):
    pass
assert "hidden" not in Plugin.registered() and "shown" in Plugin.registered()
class Named(Plugin, name="a-b c"):
    pass
assert "a-b c" in Plugin.registered()
for bad in ("", 5, ["x"]):
    def define(bad=bad):
        class Bad(Plugin, name=bad):
            pass
    assert raises(TypeError, define), bad
def define_unknown():
    class Odd(Plugin, flavour="spicy"):
        pass
assert raises(TypeError, define_unknown)
assert "odd" not in Plugin.registered()
before = Plugin.registered()
def define_abstract_dup():
    class Csv(Plugin, abstract=True):
        pass
define_abstract_dup()
assert Plugin.registered() == before
assert "plugin" not in Plugin.registered()
Plugin.clear()
assert Plugin.registered() == [] and raises(KeyError, Plugin.create, "csv")
class Csv2(Plugin, name="csv"):
    pass
assert Plugin.registered() == ["csv"] and type(Plugin.create("csv")) is Csv2
Csv2.clear()
assert Plugin.registered() == []''',
    solution=r'''class Plugin:
    _registry = {}

    def __init_subclass__(cls, name=None, abstract=False, **kwargs):
        super().__init_subclass__(**kwargs)
        if name is not None and (type(name) is not str or not name):
            raise TypeError("name must be a non-empty str")
        if abstract:
            return
        key = name if name is not None else cls.__name__.lower()
        if key in Plugin._registry:
            raise ValueError(f"plugin name {key!r} is already registered")
        Plugin._registry[key] = cls

    @classmethod
    def create(cls, name, *args, **kwargs):
        return Plugin._registry[name](*args, **kwargs)

    @classmethod
    def registered(cls):
        return sorted(Plugin._registry)

    @classmethod
    def clear(cls):
        Plugin._registry.clear()''',
    explanation=r'''`__init_subclass__` runs once for every subclass, right after its class body, so the registration needs no decorator and no metaclass. It is the middle step of the lecture's "simplest tool first" ladder. Keyword arguments in the `class` line arrive as parameters; the rest must be passed to `super().__init_subclass__`, otherwise a typo in a keyword is silently ignored. The duplicate check happens before the class is stored, so a failed `class` statement leaves the registry unchanged. Note that the registry lives on `Plugin`, not on `cls`, otherwise every subclass would get its own.''',
    hints=[
        r'''Define `__init_subclass__(cls, name=None, abstract=False, **kwargs)` and call `super().__init_subclass__(**kwargs)`.''',
        r'''Keep the dict on `Plugin` itself (`Plugin._registry`), not on `cls`.''',
        r'''Check for the duplicate before inserting.''',
    ],
),
P(
    slug='meta-lazy-attribute', title='Descriptors: Write cached_property Yourself', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a non-data descriptor that computes an attribute once per instance and then steps out of the way, because the value now lives in the instance dict.',
    related=[
        {'slug': 'oop-wallet-encapsulation', 'why': 'Properties guard attribute access.'},
        {'slug': 'lifetime-container', 'why': 'Create once, then reuse.'},
    ],
    statement=r'''Write `lazy`, a decorator class like `functools.cached_property`.

```python
class Report:
    @lazy
    def total(self):
        ...      # runs once per instance
```

- `lazy(func)`: `func` must be callable, else `TypeError`.
- `__set_name__` records the attribute name.
- Reading from the **class** returns the `lazy` object. Reading from an instance calls `func(instance)` once, stores the result in `instance.__dict__` under the attribute name and returns it. Later reads must give the same value **without calling `func` again**.
- The cache is per instance. If `func` raises, nothing is cached and the error propagates.
- Assigning `obj.total = 5` just sets the value; `del obj.total` removes the cached value, so the next read computes again. Deleting an attribute that was never computed raises `AttributeError`. (This means `lazy` must **not** define `__set__` or `__delete__`.)
- `lazy.reset(obj)` is a static method: it removes every cached `lazy` value of `obj` (looking through its class and base classes) and returns how many it removed.''',
    starter=r'''class lazy:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

calls = []
class Report:
    def __init__(self, rows):
        self.rows = rows
    @lazy
    def total(self):
        calls.append("total")
        return sum(self.rows)
    @lazy
    def count(self):
        calls.append("count")
        return len(self.rows)
r = Report([1, 2, 3])
assert calls == []
assert r.total == 6 and calls == ["total"]
assert r.total == 6 and r.total == 6 and calls == ["total"]
assert r.__dict__["total"] == 6 and "count" not in r.__dict__
assert r.count == 3 and calls == ["total", "count"]
other = Report([10])
assert other.total == 10 and r.total == 6 and calls == ["total", "count", "total"]
assert isinstance(Report.total, lazy) and isinstance(Report.count, lazy) and Report.total is not Report.count
r.rows.append(100)
assert r.total == 6
del r.total
assert "total" not in r.__dict__
assert r.total == 106 and calls[-1] == "total"
assert raises(AttributeError, delattr, Report([1]), "total")
r.total = 5
assert r.total == 5 and r.__dict__["total"] == 5
class Flaky:
    state = {"fail": True}
    @lazy
    def value(self):
        if Flaky.state["fail"]:
            raise ValueError("not ready")
        return 42
f = Flaky()
assert raises(ValueError, lambda: f.value) and "value" not in f.__dict__
Flaky.state["fail"] = False
assert f.value == 42 and f.value == 42
assert not hasattr(lazy, "__set__") and not hasattr(lazy, "__delete__")
class Base:
    @lazy
    def a(self):
        calls.append("a")
        return "a"
class Derived(Base):
    @lazy
    def b(self):
        calls.append("b")
        return "b"
d = Derived()
assert d.a == "a" and d.b == "b"
assert lazy.reset(d) == 2 and "a" not in d.__dict__ and "b" not in d.__dict__
assert lazy.reset(d) == 0
d.a
assert lazy.reset(d) == 1 and d.__dict__ == {}
plain = Report([1])
plain.rows = [4, 5]
assert lazy.reset(plain) == 0 and plain.rows == [4, 5]
plain.total
assert lazy.reset(plain) == 1 and plain.__dict__ == {"rows": [4, 5]}
class WithLabel:
    label = "class default"
    @lazy
    def size(self):
        return 3
wl = WithLabel()
wl.label = "own"
wl.size
assert lazy.reset(wl) == 1 and wl.label == "own" and "size" not in wl.__dict__
assert raises(TypeError, lazy, 5)
assert raises(TypeError, lazy, "total")''',
    solution=r'''class lazy:
    def __init__(self, func):
        if not callable(func):
            raise TypeError("lazy needs a callable")
        self.func = func
        self.name = None

    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner=None):
        if instance is None:
            return self
        value = self.func(instance)
        instance.__dict__[self.name] = value
        return value

    @staticmethod
    def reset(obj):
        removed = 0
        for cls in type(obj).__mro__:
            for name, member in vars(cls).items():
                if isinstance(member, lazy) and name in obj.__dict__:
                    del obj.__dict__[name]
                    removed += 1
        return removed''',
    explanation=r'''`lazy` has `__get__` but no `__set__`, so it is a **non-data descriptor**: an entry in the instance `__dict__` takes priority over it. That is the whole trick. The first read runs `__get__`, which stores the answer under the same name; every later read finds the instance entry and never reaches the descriptor, so there is no `if cached` check on the hot path. For the same reason `del obj.total` or `obj.total = 5` need no code: they act on the instance dict. `reset` walks the MRO because a `lazy` may be defined on a base class.''',
    hints=[
        r'''Define `__get__` only. Do not define `__set__` or `__delete__`, or the instance dict loses its priority.''',
        r'''In `__get__`, return `self` when `instance is None`, otherwise compute and store in `instance.__dict__[self.name]`.''',
        r'''`reset` can walk `type(obj).__mro__` and look at `vars(cls)` for `lazy` objects whose name is in `obj.__dict__`.''',
    ],
),
]
