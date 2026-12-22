# LLD 24.4 (Overloading, overriding and polymorphism): three problems on choosing by argument type, choosing by the real object, and a small overload table.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-04-overloading-overriding.py
LECTURE = 'lld/24-oop-interview-questions/04-overloading-overriding-and-polymorphism/README.md'

PROBLEMS = [
P(
    slug='overload-describe-by-type', title='Overloading: describe() by Argument Type', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Python has no overloading, so build the closest thing with functools.singledispatch: one function name, a different body for each argument type.',
    related=[
        {'slug': 'oop-overloading-in-python', 'why': 'Also overload-like behaviour in Python.'},
        {'slug': 'shapes-polymorphism', 'why': 'Also one call with different behaviour.'},
    ],
    statement=r'''In C# you can write `Describe(int)` and `Describe(string)`. In Python a later `def` replaces the earlier one, so you ask `functools.singledispatch` to choose by the type of the **first argument**.

Write `describe(x)`:

- an `int` gives `"int:<x>"` (for example `"int:5"`);
- a `bool` gives `"bool:yes"` or `"bool:no"` (a `bool` is also an `int`, but the more specific rule must win);
- a `str` gives `"str:<repr>"` (for example `"str:'hi'"`);
- a `list` gives `"list[...]"` with the description of each item inside, separated by `", "` (so `[1, "a"]` gives `"list[int:1, str:'a']"`; an empty list gives `"list[]"`);
- a `dict` gives `"dict:<number of keys>"`;
- anything else (a `float`, `None`, a tuple, ...) gives `"object"`.

A subclass of one of these types uses that type's rule.

**Examples**

```python
describe(5)            # 'int:5'
describe(True)         # 'bool:yes'
describe([1, "a"])     # "list[int:1, str:'a']"
describe(2.5)          # 'object'
```''',
    starter=r'''from functools import singledispatch


@singledispatch
def describe(x):
    ...''',
    tests=r'''assert describe(5) == "int:5" and describe(-3) == "int:-3" and describe(0) == "int:0"
assert describe(True) == "bool:yes" and describe(False) == "bool:no"
assert describe("hi") == "str:'hi'" and describe("") == "str:''"
assert describe([]) == "list[]" and describe([1, "a"]) == "list[int:1, str:'a']"
assert describe([True, [2, []]]) == "list[bool:yes, list[int:2, list[]]]"
assert describe({}) == "dict:0" and describe({"a": 1, "b": 2}) == "dict:2"
assert describe(2.5) == "object" and describe(None) == "object" and describe((1, 2)) == "object" and describe({1, 2}) == "object"
class MyList(list):
    pass
class MyInt(int):
    pass
class MyStr(str):
    pass
assert describe(MyList([1])) == "list[int:1]" and describe(MyInt(7)) == "int:7" and describe(MyStr("z")) == "str:'z'"
assert describe([None, 1.5]) == "list[object, object]"
assert describe([[1], [2, 3]]) == "list[list[int:1], list[int:2, int:3]]"''',
    solution=r'''from functools import singledispatch


@singledispatch
def describe(x):
    return "object"


@describe.register
def _(x: int):
    return f"int:{x}"


@describe.register
def _(x: bool):
    return "bool:yes" if x else "bool:no"


@describe.register
def _(x: str):
    return f"str:{x!r}"


@describe.register
def _(x: list):
    return "list[" + ", ".join(describe(item) for item in x) + "]"


@describe.register
def _(x: dict):
    return f"dict:{len(x)}"''',
    explanation=r'''`singledispatch` looks at the type of the **first argument** and picks the most specific registered function, walking the type's parents (its MRO). That is why `bool` wins over `int` when both are registered, and why a `MyList` subclass still uses the `list` rule. The function you decorate first is the default for every other type.

This is the honest Python answer to "does Python have overloading?": not by signature, but you can choose by the type of one argument, or use default arguments and `*args`. Note it is decided at **run time**, unlike C# overloading, which the compiler decides.''',
    hints=[
        r'''Start with `@singledispatch def describe(x): return "object"`, then add `@describe.register` functions with a type annotation.''',
        r'''Register both `int` and `bool`; the more specific class is chosen automatically.''',
        r'''For lists, call `describe` again on each item.''',
    ],
),
P(
    slug='override-late-binding-pay', title='Overriding: The Base Class Calls the Subclass', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write employees where a method defined once in the base class uses the bonus of whatever kind of employee it really is.',
    related=[
        {'slug': 'oop-employee-payroll', 'why': 'Also employees with a different pay rule each.'},
        {'slug': 'oop-vehicle-super', 'why': 'Also overriding and super().'},
    ],
    statement=r'''Overriding is chosen **at run time from the real object**, even when the call is made inside a base-class method. Build it.

- `Employee(name)`: `name` must be a non-empty string (after `strip()`), otherwise `ValueError`. The class has a class attribute `base = 1000`.
- `bonus()` returns `0` in `Employee`.
- `pay()` returns `self.base + self.bonus()` (written **once**, in `Employee`, and not overridden).
- `payslip()` returns `"<name>: <pay>"` and uses `pay()`.
- `Manager` has `base = 2000` and `bonus()` returns `500`.
- `Director` is a `Manager`; its `bonus()` is **double the manager's bonus** (call `super()`; do not write 500 again).
- `Intern` has `base = 300` and does not override anything.
- `total_pay(staff)` returns the sum of `pay()` for a list of employees without asking their type.

**Examples**

```python
Employee("ann").pay()         # 1000
Manager("bob").pay()          # 2500
Director("cy").payslip()      # 'cy: 3000'
total_pay([Employee("a"), Manager("b"), Intern("c")])   # 3800
```''',
    starter=r'''class Employee:
    base = 1000

    def __init__(self, name):
        ...

    def bonus(self):
        ...

    def pay(self):
        ...

    def payslip(self):
        ...


class Manager(Employee):
    ...


class Director(Manager):
    ...


class Intern(Employee):
    ...


def total_pay(staff):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert Employee("ann").pay() == 1000 and Employee("ann").bonus() == 0
assert Manager("bob").bonus() == 500 and Manager("bob").pay() == 2500
assert Director("cy").bonus() == 1000 and Director("cy").pay() == 3000
assert Intern("di").pay() == 300 and Intern("di").bonus() == 0
assert Employee("ann").payslip() == "ann: 1000" and Manager("bob").payslip() == "bob: 2500" and Director("cy").payslip() == "cy: 3000" and Intern("di").payslip() == "di: 300"
staff = [Employee("a"), Manager("b"), Intern("c"), Director("d")]
assert total_pay(staff) == 1000 + 2500 + 300 + 3000
assert total_pay([]) == 0
assert 'pay' not in vars(Manager) and 'pay' not in vars(Director) and 'payslip' not in vars(Manager) and 'pay' not in vars(Intern)
class Contractor(Employee):
    def bonus(self):
        return 77
assert Contractor("k").pay() == 1077 and Contractor("k").payslip() == "k: 1077"
assert total_pay([Contractor("k"), Intern("i")]) == 1377
class Boss(Manager):
    base = 5000
assert Boss("z").pay() == 5500 and Boss("z").bonus() == 500
assert isinstance(Director("x"), Manager) and isinstance(Director("x"), Employee) and not isinstance(Intern("x"), Manager)
assert raises(ValueError, Employee, "") and raises(ValueError, Employee, "  ") and raises(ValueError, Manager, None) and raises(ValueError, Intern, 5)
assert Employee.base == 1000 and Manager.base == 2000 and Intern.base == 300 and Director.base == 2000
def doubled_after_change():
    original = Manager.bonus
    Manager.bonus = lambda self: 700
    try:
        return Director("q").bonus()
    finally:
        Manager.bonus = original
assert doubled_after_change() == 1400 and Director("q").bonus() == 1000''',
    solution=r'''class Employee:
    base = 1000

    def __init__(self, name):
        if type(name) is not str or not name.strip():
            raise ValueError("name must be a non-empty string")
        self.name = name

    def bonus(self):
        return 0

    def pay(self):
        return self.base + self.bonus()

    def payslip(self):
        return f"{self.name}: {self.pay()}"


class Manager(Employee):
    base = 2000

    def bonus(self):
        return 500


class Director(Manager):
    def bonus(self):
        return super().bonus() * 2


class Intern(Employee):
    base = 300


def total_pay(staff):
    return sum(person.pay() for person in staff)''',
    explanation=r'''`pay()` and `payslip()` are written **once**, in `Employee`, and they call `self.bonus()`. Which `bonus` runs depends on the **real type of `self`**, not on the class where `pay` was written. That is run-time dispatch, and it is why `Contractor`, a class the solution never saw, also works with no change.

`Director.bonus` calls `super().bonus() * 2`, so it reuses the manager's rule instead of copying the number. `base` is a class attribute: each subclass overrides the **data** the same way it overrides methods, and `self.base` finds the nearest one.''',
    hints=[
        r'''`pay` should be `self.base + self.bonus()` and appear only in `Employee`.''',
        r'''`Director.bonus` is `super().bonus() * 2`.''',
        r'''`total_pay` is a `sum` over `person.pay()`; no `isinstance`.''',
    ],
),
P(
    slug='overload-table-by-types', title='Overloading: A Small Overload Table', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a dispatcher where you register one function for each combination of argument types and calls choose the best match.',
    related=[
        {'slug': 'overload-describe-by-type', 'why': 'Also choosing a function by argument type.'},
        {'slug': 'oop-overloading-in-python', 'why': 'Also overload-like behaviour in Python.'},
    ],
    statement=r'''Overloading means "same name, different signatures". Build a tiny table that does it at run time.

- `Dispatcher()` starts with no overloads.
- `register(*types)` is a decorator factory: `@d.register(int, int)` stores the function for that tuple of types and returns the function **unchanged**. Registering the **same** tuple of types twice raises `ValueError`. Every item in `types` must be a class, otherwise `ValueError`. Zero types is allowed (a call with no arguments).
- Calling `d(*args)` picks the function:
  1. first, one registered for **exactly** the types of the arguments (`type(arg) is t` for every argument);
  2. otherwise the **first registered** one that is compatible (`isinstance(arg, t)` for every argument and the same number of arguments);
  3. otherwise `TypeError`.

  It returns what that function returns.

**Examples**

```python
d = Dispatcher()

@d.register(int, int)
def add_ints(a, b): return a + b

@d.register(str, str)
def add_strs(a, b): return a + "+" + b

d(1, 2)          # 3
d("a", "b")      # 'a+b'
d(1, "b")        # TypeError
```''',
    starter=r'''class Dispatcher:
    def __init__(self):
        ...

    def register(self, *types):
        ...

    def __call__(self, *args):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

d = Dispatcher()
@d.register(int, int)
def add_ints(a, b):
    return a + b
@d.register(str, str)
def add_strs(a, b):
    return a + "+" + b
@d.register()
def nothing():
    return "none"
@d.register(object)
def anything(x):
    return "obj"
@d.register(float)
def a_float(x):
    return "float"
assert add_ints(2, 3) == 5 and add_strs("x", "y") == "x+y"
assert d(1, 2) == 3 and d("a", "b") == "a+b" and d() == "none"
assert d(2.5) == "float" and d(7) == "obj" and d([1]) == "obj" and d(None) == "obj"
assert raises(TypeError, d, 1, "b") and raises(TypeError, d, "a", 1) and raises(TypeError, d, 1, 2, 3) and raises(TypeError, d, 1, 2.5) and raises(TypeError, d, "a", 2.5)
h = Dispatcher()
@h.register(object)
def wide2(x):
    return "wide"
@h.register(int)
def narrow2(x):
    return "narrow"
assert h(True) == "wide" and h(5) == "narrow"
assert d(True, False) == 1 and d(True, 2) == 3
class MyStr(str):
    pass
assert d(MyStr("a"), "b") == "a+b"
e = Dispatcher()
@e.register(int)
def first(x):
    return "first"
@e.register(object)
def second(x):
    return "second"
assert e(5) == "first" and e("s") == "second"
@e.register(bool)
def third(x):
    return "third"
assert e(True) == "third" and e(5) == "first"
f = Dispatcher()
@f.register(object)
def wide(x):
    return "wide"
@f.register(int)
def narrow(x):
    return "narrow"
assert f(5) == "narrow"
g = Dispatcher()
@g.register(int)
def one(x):
    return "one"
@g.register(float)
def two(x):
    return "two"
def dup():
    g.register(int)(lambda x: 0)
assert raises(ValueError, dup)
assert g(3) == "one" and g(3.0) == "two"
assert raises(ValueError, g.register, "int") and raises(ValueError, g.register, int, 5)
assert raises(TypeError, Dispatcher(), 1)''',
    solution=r'''class Dispatcher:
    def __init__(self):
        self._table = []

    def register(self, *types):
        if not all(isinstance(t, type) for t in types):
            raise ValueError("every item must be a class")

        def decorate(function):
            if any(known == types for known, _ in self._table):
                raise ValueError("these types are already registered")
            self._table.append((types, function))
            return function

        return decorate

    def __call__(self, *args):
        for types, function in self._table:
            if len(types) == len(args) and all(type(a) is t for a, t in zip(args, types)):
                return function(*args)
        for types, function in self._table:
            if len(types) == len(args) and all(isinstance(a, t) for a, t in zip(args, types)):
                return function(*args)
        raise TypeError("no overload matches these arguments")''',
    explanation=r'''The table is a list in registration order. A call first looks for an **exact** type match (`type(a) is t`); only if there is none does it fall back to the first **compatible** one (`isinstance`). That order is why `d(True, False)` goes to `add_ints` (a `bool` is an `int` for `isinstance`, and nothing matches exactly) and why `f(5)` picks the narrow `int` overload even though the wide `object` one was registered first.

The check for duplicates and for non-classes happens when you **register**, which is the closest this gets to a compile-time error: bad tables fail early, bad calls fail at run time with `TypeError`.''',
    hints=[
        r'''Keep a list of `(types, function)` pairs and check the exact types before trying `isinstance`.''',
        r'''Compare the number of arguments with `len(types)` first.''',
        r'''`register` returns a decorator that appends the pair and returns the function itself.''',
    ],
),
]
