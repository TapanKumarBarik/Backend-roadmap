# LLD 31.1 (Lookup, Constructors and Overriding): an attribute lookup tracer, a constructor chain that validates parent first, and an override map.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-31-01-lookup-constructors-overriding.py
LECTURE = 'lld/31-oop-pillar-3-inheritance/01-lookup-constructors-and-overriding/README.md'

PROBLEMS = [
P(
    slug='inheritance-attribute-lookup-trace', title='Inheritance: Trace Where an Attribute Is Found', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write the function that follows Python\'s lookup order: the instance first, then each class in the MRO, and report where a name was found.',
    related=[
        {'slug': 'oop-multiple-inheritance-mro', 'why': 'The same lookup order, seen from the diamond.'},
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'What lives on the object and what lives on the class.'},
    ],
    statement=r'''Write `lookup(obj, name)` that reports how Python would find the attribute `name` on `obj`.

The order is: the **instance** (its own `__dict__`), then each class in `type(obj).__mro__` in order, looking only at the names that class defines itself (`vars(cls)`).

It returns a tuple `(owner, checked)`:

- `owner` is `"instance"` if the instance itself holds the name, otherwise the `__name__` of the first class that defines it.
- `checked` is the list of places looked at, in order, up to and **including** the owner: `"instance"` first, then class names.

Rules:

- If nothing holds the name, raise `AttributeError(name)`.
- If `name` is not a `str`, raise `TypeError`.
- An object with no `__dict__` (such as `5`) simply has nothing on its instance; `"instance"` is still the first place checked.
- Ignore descriptors and `__getattr__`: this is the plain order.

**Examples**

```python
class A: x = 1
class B(A): pass
lookup(B(), "x")      # ('A', ['instance', 'B', 'A'])
```''',
    starter=r'''def lookup(obj, name):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class A:
    x = 1
    def hello(self):
        return "A"
class B(A):
    y = 2
class C(B):
    def hello(self):
        return "C"
c = C()
assert lookup(c, "hello") == ("C", ["instance", "C"])
assert lookup(c, "x") == ("A", ["instance", "C", "B", "A"])
assert lookup(c, "y") == ("B", ["instance", "C", "B"])
assert lookup(c, "__str__") == ("object", ["instance", "C", "B", "A", "object"])
c.x = 10
assert lookup(c, "x") == ("instance", ["instance"])
assert lookup(C(), "x") == ("A", ["instance", "C", "B", "A"])
class L:
    who = "L"
class R:
    who = "R"
    only_r = 1
class D(L, R):
    pass
assert lookup(D(), "who") == ("L", ["instance", "D", "L"])
assert lookup(D(), "only_r") == ("R", ["instance", "D", "L", "R"])
d = D()
d.only_r = 0
assert lookup(d, "only_r") == ("instance", ["instance"])
assert lookup(5, "real") == ("int", ["instance", "int"])
assert lookup(5, "__class__")[1][0] == "instance"
assert raises(AttributeError, lookup, c, "missing")
assert raises(AttributeError, lookup, 5, "nope")
assert raises(TypeError, lookup, c, 5)
assert raises(TypeError, lookup, c, None)''',
    solution=r'''def lookup(obj, name):
    if not isinstance(name, str):
        raise TypeError("name must be a string")
    checked = ["instance"]
    if name in getattr(obj, "__dict__", {}):
        return "instance", checked
    for cls in type(obj).__mro__:
        checked.append(cls.__name__)
        if name in vars(cls):
            return cls.__name__, checked
    raise AttributeError(name)''',
    explanation=r'''The whole idea fits in one loop: look at the instance, then walk `__mro__` and stop at the first class whose **own** namespace (`vars(cls)`) has the name. Using `dir(cls)` instead would be wrong, because `dir` already includes inherited names and would report the first class every time.

The list `checked` is what makes the order visible: for a diamond `D(L, R)` it shows `D, L, R` and not `D, R, L`. Real Python adds one more rule (data descriptors beat the instance), which the exercise leaves out on purpose.''',
    hints=[
        r'''Check `getattr(obj, "__dict__", {})` before you look at any class.''',
        r'''Loop over `type(obj).__mro__` and append the class name **before** testing, so the owner is in `checked`.''',
        r'''Use `vars(cls)`, not `dir(cls)`: you want what the class defines itself.''',
    ],
),
P(
    slug='inheritance-vehicle-constructor-chain', title='Inheritance: A Constructor Chain That Validates Parent First', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build Vehicle, Car and SportsCar so each __init__ calls super() first, validates only its own arguments and records the order in which the constructors finished.',
    related=[
        {'slug': 'oop-vehicle-super', 'why': 'Extending a parent constructor with super().'},
        {'slug': 'oop-multilevel-inheritance', 'why': 'A three-level chain of constructors.'},
    ],
    statement=r'''Write three classes, each calling `super().__init__` **first** and then checking its own arguments (so an error in the parent's part is raised before the child's part is looked at):

- `Vehicle(name, wheels)`: `name` a non-empty string (not only spaces) else `ValueError("name must be a non-empty string")`; `wheels` an `int` (not `bool`) of at least 1 else `ValueError("wheels must be a positive int")`. Sets `name`, `wheels` and `init_log = ["Vehicle"]`.
- `Car(name, doors)`: always 4 wheels; `doors` an `int` (not `bool`) from 2 to 5 else `ValueError("doors must be an int from 2 to 5")`. Sets `doors` and appends `"Car"` to `init_log`.
- `SportsCar(name, doors, top_speed)`: `top_speed` an `int` (not `bool`) above 0 else `ValueError("top_speed must be a positive int")`. Sets `top_speed` and appends `"SportsCar"`.

Each class also has:

- a class attribute `kind`: `"vehicle"`, `"car"`, `"sports car"`.
- `describe()`: `Vehicle` returns `"<name> on <wheels> wheels"`; `Car` extends it with `", <doors> doors"`; `SportsCar` extends that with `", top speed <top_speed>"`. Use `super().describe()`, do not copy the text.

Every instance has its **own** `init_log`.

**Examples**

```python
SportsCar("Z", 2, 300).describe()   # 'Z on 4 wheels, 2 doors, top speed 300'
SportsCar("Z", 2, 300).init_log     # ['Vehicle', 'Car', 'SportsCar']
```''',
    starter=r'''class Vehicle:
    ...


class Car(Vehicle):
    ...


class SportsCar(Car):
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

v = Vehicle("bike", 2)
assert (v.name, v.wheels, v.init_log, v.kind) == ("bike", 2, ["Vehicle"], "vehicle")
assert v.describe() == "bike on 2 wheels"
c = Car("fiat", 3)
assert (c.wheels, c.doors, c.init_log, c.kind) == (4, 3, ["Vehicle", "Car"], "car")
assert c.describe() == "fiat on 4 wheels, 3 doors"
s = SportsCar("Z", 2, 300)
assert s.init_log == ["Vehicle", "Car", "SportsCar"] and s.kind == "sports car" and s.top_speed == 300
assert s.describe() == "Z on 4 wheels, 2 doors, top speed 300"
assert isinstance(s, Car) and isinstance(s, Vehicle) and not isinstance(c, SportsCar)
a, b = Car("a", 2), Car("b", 2)
a.init_log.append("x")
assert b.init_log == ["Vehicle", "Car"] and s.init_log == ["Vehicle", "Car", "SportsCar"]
class Taxi(Car):
    pass
assert Taxi("t", 4).init_log == ["Vehicle", "Car"] and Taxi("t", 4).describe() == "t on 4 wheels, 4 doors"
assert message(SportsCar, "", 9, 0) == "name must be a non-empty string"
assert message(SportsCar, "x", 9, 0) == "doors must be an int from 2 to 5"
assert message(SportsCar, "x", 2, 0) == "top_speed must be a positive int"
assert message(Car, "  ", 2) == "name must be a non-empty string"
assert message(Vehicle, "x", 0) == "wheels must be a positive int"
assert message(Vehicle, "x", True) == "wheels must be a positive int"
assert message(Vehicle, "x", 2.0) == "wheels must be a positive int"
assert message(Vehicle, 5, 2) == "name must be a non-empty string"
for doors in (1, 6, True, "4", None, 2.5):
    assert raises(ValueError, Car, "x", doors), doors
for speed in (0, -1, True, "9", None, 1.5):
    assert raises(ValueError, SportsCar, "x", 2, speed), speed
assert Car("x", 2).doors == 2 and Car("x", 5).doors == 5 and SportsCar("x", 2, 1).top_speed == 1''',
    solution=r'''class Vehicle:
    kind = "vehicle"

    def __init__(self, name, wheels):
        if type(name) is not str or not name.strip():
            raise ValueError("name must be a non-empty string")
        if type(wheels) is not int or wheels < 1:
            raise ValueError("wheels must be a positive int")
        self.name = name
        self.wheels = wheels
        self.init_log = ["Vehicle"]

    def describe(self):
        return f"{self.name} on {self.wheels} wheels"


class Car(Vehicle):
    kind = "car"

    def __init__(self, name, doors):
        super().__init__(name, 4)
        if type(doors) is not int or not 2 <= doors <= 5:
            raise ValueError("doors must be an int from 2 to 5")
        self.doors = doors
        self.init_log.append("Car")

    def describe(self):
        return super().describe() + f", {self.doors} doors"


class SportsCar(Car):
    kind = "sports car"

    def __init__(self, name, doors, top_speed):
        super().__init__(name, doors)
        if type(top_speed) is not int or top_speed <= 0:
            raise ValueError("top_speed must be a positive int")
        self.top_speed = top_speed
        self.init_log.append("SportsCar")

    def describe(self):
        return super().describe() + f", top speed {self.top_speed}"''',
    explanation=r'''Calling `super().__init__` first has two effects you can see in the tests. The parent's state exists before the child touches it (`init_log` is created in `Vehicle` and extended by the children), and a bad `name` is reported even when the child's own arguments are also wrong, because the parent's check runs earlier.

`describe` shows the other half of the lecture: a child **extends** with `super().describe() + ...` instead of copying the parent's text, so a change to the parent's wording reaches every child. Note `type(x) is not int`: `True` is an `int` in Python, so `isinstance` would let `wheels=True` through.''',
    hints=[
        r'''Call `super().__init__(...)` as the first line, then validate the child's own arguments.''',
        r'''Create `init_log` in `Vehicle.__init__` and append to it in each child, so every instance has its own list.''',
        r'''Use `type(x) is int` so `True` is refused.''',
    ],
),
P(
    slug='inheritance-override-map', title='Inheritance: Which Methods Does a Class Override?', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a checker that reads a class and its parents and lists every public method defined in more than one class, in lookup order.',
    related=[
        {'slug': 'oop-multilevel-inheritance', 'why': 'A chain of overrides to read with your checker.'},
        {'slug': 'override-late-binding-pay', 'why': 'What an override changes at run time.'},
    ],
    statement=r'''Write `override_map(cls)` that returns a dict `{name: [class names]}` for every **public callable** (a name not starting with `_`, whose value is a function, `staticmethod` or `classmethod`) that is defined in **two or more** classes of `cls.__mro__`.

- The list holds the `__name__` of each defining class **in MRO order**: the first one is the version that runs, the rest are the ones it overrides.
- Only what a class defines itself counts (`vars(klass)`), and `object` is ignored.
- Plain data attributes and properties are not callables and are left out, even if several classes define them.
- Names defined by just one class are left out.
- If `cls` is not a class, raise `TypeError`.

**Examples**

```python
class A:
    def go(self): ...
class B(A):
    def go(self): ...
override_map(B)     # {'go': ['B', 'A']}
```''',
    starter=r'''def override_map(cls):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class A:
    rate = 1
    def go(self): pass
    def stop(self): pass
    def _hidden(self): pass
class B(A):
    rate = 2
    def go(self): pass
    def _hidden(self): pass
class C(B):
    def go(self): pass
    def extra(self): pass
assert override_map(A) == {}
assert override_map(B) == {"go": ["B", "A"]}
assert override_map(C) == {"go": ["C", "B", "A"]}
assert list(override_map(C)["go"]) == ["C", "B", "A"]
class P:
    @staticmethod
    def make(): pass
    @classmethod
    def build(cls): pass
    @property
    def size(self): return 1
    def run(self): pass
class Q(P):
    @staticmethod
    def make(): pass
    @classmethod
    def build(cls): pass
    @property
    def size(self): return 2
    run = 5
assert override_map(Q) == {"make": ["Q", "P"], "build": ["Q", "P"]}
class L:
    def who(self): pass
    def only_l(self): pass
class R:
    def who(self): pass
    def only_r(self): pass
class D(L, R):
    def who(self): pass
assert override_map(D) == {"who": ["D", "L", "R"]}
class E(L, R):
    pass
assert override_map(E) == {"who": ["L", "R"]}
class Top:
    def a(self): pass
class Mid(Top):
    pass
class Low(Mid):
    def a(self): pass
assert override_map(Low) == {"a": ["Low", "Top"]}
assert override_map(object) == {} and override_map(int) == {}
assert raises(TypeError, override_map, A()) and raises(TypeError, override_map, "A") and raises(TypeError, override_map, None)''',
    solution=r'''def override_map(cls):
    if not isinstance(cls, type):
        raise TypeError("cls must be a class")
    found = {}
    for klass in cls.__mro__:
        if klass is object:
            continue
        for name, value in vars(klass).items():
            if name.startswith("_"):
                continue
            if isinstance(value, (staticmethod, classmethod)):
                value = value.__func__
            if callable(value):
                found.setdefault(name, []).append(klass.__name__)
    return {name: owners for name, owners in found.items() if len(owners) > 1}''',
    explanation=r'''Reading a hierarchy for overrides is the same walk as a lookup, but you collect instead of stop: for each class in the MRO, take the names it defines itself and remember which classes defined each. A name found in more than one class is an override, and the order of the list is the order Python would try them in.

`staticmethod` and `classmethod` are wrapper objects, so you unwrap `__func__` before asking whether the value is callable. A property or a plain number is not callable, which is why `size` and `run = 5` do not appear.''',
    hints=[
        r'''Use `vars(klass)` for each class in `cls.__mro__`, so inherited names are not counted twice.''',
        r'''Unwrap `staticmethod` and `classmethod` with `.__func__` before testing `callable`.''',
        r'''Collect owners in a dict of lists and keep only the names with at least two owners.''',
    ],
),
]
