# LLD 24.5 (Inheritance, composition and the diamond): three problems on swapping behaviour by composition, cooperative mixins and the C3 order.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-05-inheritance-composition.py
LECTURE = 'lld/24-oop-interview-questions/05-inheritance-composition-and-the-diamond-problem/README.md'

PROBLEMS = [
P(
    slug='compose-duck-behaviours', title='Composition: A Duck That Changes How It Flies', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a duck that holds a flying behaviour as a part, so the behaviour can be swapped while the program runs, which a subclass could not do.',
    related=[
        {'slug': 'oop-discount-polymorphism', 'why': 'Also behaviour chosen by an object that is held, not inherited.'},
        {'slug': 'lld-shipping-strategies', 'why': 'Also strategies instead of subclasses.'},
    ],
    statement=r'''"Prefer composition over inheritance" means: **hold** a part and delegate to it. A subclass is chosen when the code is written; a held part can change at run time. Build it.

- `WingFly()` has `fly()` returning `"flaps"`. `NoFly()` has `fly()` returning `"stays"`.
- `RocketFly(fuel)` (`fuel` a whole number of at least 0, otherwise `ValueError`) has `fly()`: if fuel is left it uses one unit and returns `"whoosh"`, otherwise it returns `"out of fuel"`. `fuel` is a read-only property.
- `Duck(name, behaviour)`: `name` is a non-empty string and `behaviour` must have a callable `fly`, otherwise `ValueError`.
- `perform()` returns `"<name>: <what the behaviour's fly() returned>"`.
- `set_behaviour(new)` swaps the behaviour (same check as the constructor) and returns `None`.

The duck must not inherit from any of the behaviours.

**Examples**

```python
d = Duck("Don", WingFly())
d.perform()                    # 'Don: flaps'
d.set_behaviour(RocketFly(1))
d.perform()                    # 'Don: whoosh'
d.perform()                    # 'Don: out of fuel'
```''',
    starter=r'''class WingFly:
    def fly(self):
        ...


class NoFly:
    def fly(self):
        ...


class RocketFly:
    def __init__(self, fuel):
        ...

    @property
    def fuel(self):
        ...

    def fly(self):
        ...


class Duck:
    def __init__(self, name, behaviour):
        ...

    def perform(self):
        ...

    def set_behaviour(self, new):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert WingFly().fly() == "flaps" and NoFly().fly() == "stays"
r = RocketFly(2)
assert r.fuel == 2 and r.fly() == "whoosh" and r.fuel == 1 and r.fly() == "whoosh" and r.fuel == 0
assert r.fly() == "out of fuel" and r.fuel == 0
assert RocketFly(0).fly() == "out of fuel"
assert raises(ValueError, RocketFly, -1) and raises(ValueError, RocketFly, 1.5) and raises(ValueError, RocketFly, True)
assert raises(AttributeError, setattr, r, 'fuel', 9)
d = Duck("Don", WingFly())
assert d.perform() == "Don: flaps"
assert d.set_behaviour(RocketFly(1)) is None
assert d.perform() == "Don: whoosh" and d.perform() == "Don: out of fuel"
d.set_behaviour(NoFly())
assert d.perform() == "Don: stays"
other = Duck("Dot", NoFly())
assert other.perform() == "Dot: stays" and d.perform() == "Don: stays"
shared = WingFly()
a, b = Duck("A", shared), Duck("B", shared)
assert a.perform() == "A: flaps" and b.perform() == "B: flaps"
class Custom:
    def fly(self):
        return "custom"
assert Duck("C", Custom()).perform() == "C: custom"
assert raises(ValueError, Duck, "", WingFly()) and raises(ValueError, Duck, "  ", WingFly()) and raises(ValueError, Duck, 5, WingFly())
assert raises(ValueError, Duck, "x", None) and raises(ValueError, Duck, "x", "wings") and raises(ValueError, Duck, "x", object())
class NotCallable:
    fly = 3
assert raises(ValueError, Duck, "x", NotCallable())
assert raises(ValueError, d.set_behaviour, None) and raises(ValueError, d.set_behaviour, object())
assert d.perform() == "Don: stays"
assert not issubclass(Duck, (WingFly, NoFly, RocketFly)) and not any(issubclass(Duck, k) for k in (WingFly, NoFly, RocketFly))''',
    solution=r'''def _check_behaviour(behaviour):
    if not callable(getattr(behaviour, "fly", None)):
        raise ValueError("a behaviour needs a fly() method")


class WingFly:
    def fly(self):
        return "flaps"


class NoFly:
    def fly(self):
        return "stays"


class RocketFly:
    def __init__(self, fuel):
        if type(fuel) is not int or fuel < 0:
            raise ValueError("fuel must be a whole number of at least 0")
        self._fuel = fuel

    @property
    def fuel(self):
        return self._fuel

    def fly(self):
        if self._fuel == 0:
            return "out of fuel"
        self._fuel -= 1
        return "whoosh"


class Duck:
    def __init__(self, name, behaviour):
        if type(name) is not str or not name.strip():
            raise ValueError("name must be a non-empty string")
        _check_behaviour(behaviour)
        self._name = name
        self._behaviour = behaviour

    def perform(self):
        return f"{self._name}: {self._behaviour.fly()}"

    def set_behaviour(self, new):
        _check_behaviour(new)
        self._behaviour = new''',
    explanation=r'''The duck **has a** behaviour (`self._behaviour`) instead of **being** a flying kind of duck, so `set_behaviour` can change what it does while the program runs. With inheritance you would need a new subclass for each kind of duck, and an object cannot change its own class.

Any object with a callable `fly` works, even a `Custom` class the solution never saw: the duck depends on the **shape** of the part, not its type. Two ducks can hold the same behaviour object, or each their own, so state such as `RocketFly.fuel` lives in the part and not in the duck.''',
    hints=[
        r'''Store the behaviour in a private field and have `perform` call `self._behaviour.fly()`.''',
        r'''Check with `callable(getattr(obj, "fly", None))` in one helper used by both the constructor and `set_behaviour`.''',
        r'''The rocket uses a unit of fuel only when it actually flies.''',
    ],
),
P(
    slug='mixin-save-pipeline', title='Mixins: Order Changes the Result', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write two cooperative mixins that each add a step to save(), and show that the order of the base classes decides the order of the steps.',
    related=[
        {'slug': 'oop-multiple-inheritance-mro', 'why': 'Also reading the method resolution order.'},
        {'slug': 'lld-request-middleware', 'why': 'Also steps that wrap each other in order.'},
    ],
    statement=r'''A **mixin** adds one small ability and is meant to be combined. With `super()` they cooperate, and Python's method resolution order (MRO) runs them left to right. Build three small classes.

- `Base.save()` returns the list `["base"]`.
- `ValidateMixin.save()` first checks `self.valid()` (a method the final class defines): if it is false it raises `ValueError("invalid")` **before anything else runs**. Otherwise it returns `["validate"] + super().save()`.
- `AuditMixin.save()` returns `["audit"] + super().save()`.
- Neither mixin may mention the other, or `Base`, by name; they only call `super().save()`.

The tests build classes such as `class A(ValidateMixin, AuditMixin, Base)` and `class B(AuditMixin, ValidateMixin, Base)`, each defining `valid()`.

**Examples**

```python
class A(ValidateMixin, AuditMixin, Base):
    def valid(self): return True

A().save()      # ['validate', 'audit', 'base']
```''',
    starter=r'''class Base:
    def save(self):
        ...


class ValidateMixin:
    def save(self):
        ...


class AuditMixin:
    def save(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert Base().save() == ["base"]
class A(ValidateMixin, AuditMixin, Base):
    def valid(self):
        return True
class B(AuditMixin, ValidateMixin, Base):
    def valid(self):
        return True
assert A().save() == ["validate", "audit", "base"]
assert B().save() == ["audit", "validate", "base"]
class OnlyAudit(AuditMixin, Base):
    pass
assert OnlyAudit().save() == ["audit", "base"]
class OnlyValidate(ValidateMixin, Base):
    def valid(self):
        return True
assert OnlyValidate().save() == ["validate", "base"]
class Bad(ValidateMixin, AuditMixin, Base):
    ran = []

    def valid(self):
        return False
assert raises(ValueError, Bad().save)
class BadLast(AuditMixin, ValidateMixin, Base):
    def valid(self):
        return False
assert raises(ValueError, BadLast().save)
class Spy(Base):
    def __init__(self):
        self.reached = False

    def save(self):
        self.reached = True
        return super().save()
class Guarded(ValidateMixin, AuditMixin, Spy):
    def valid(self):
        return False
g = Guarded()
assert raises(ValueError, g.save) and g.reached is False
class Ok(ValidateMixin, AuditMixin, Spy):
    def valid(self):
        return True
o = Ok()
assert o.save() == ["validate", "audit", "base"] and o.reached is True
assert [k.__name__ for k in A.__mro__[:4]] == ["A", "ValidateMixin", "AuditMixin", "Base"]
assert not {"Base", "AuditMixin"} & set(ValidateMixin.save.__code__.co_names) and not {"Base", "ValidateMixin"} & set(AuditMixin.save.__code__.co_names)''',
    solution=r'''class Base:
    def save(self):
        return ["base"]


class ValidateMixin:
    def save(self):
        if not self.valid():
            raise ValueError("invalid")
        return ["validate"] + super().save()


class AuditMixin:
    def save(self):
        return ["audit"] + super().save()''',
    explanation=r'''Neither mixin knows about the other. Each one does its own step and then calls `super().save()`, which means "the **next class in the MRO**", and the MRO is decided by the order the final class lists its bases. So `A(ValidateMixin, AuditMixin, Base)` runs validate, then audit, then base; swap the bases and the steps swap with them.

The validation raises **before** calling `super()`, so when the object is invalid the later steps (and `Spy.save`) never run. The mixin calls `self.valid()` without defining it: it relies on the final class, which is the usual (and slightly fragile) contract of a mixin, and the reason to keep mixins small.''',
    hints=[
        r'''Each `save` returns its own step plus `super().save()`.''',
        r'''Validate before calling `super()`, so nothing later runs for an invalid object.''',
        r'''Do not name the other mixin or `Base`; `super()` finds the next one.''',
    ],
),
P(
    slug='diamond-c3-linearization', title='Diamond: Compute the C3 Order', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write the C3 linearization that Python uses to order the classes in a diamond, and refuse the orders that cannot be made consistent.',
    related=[
        {'slug': 'oop-multiple-inheritance-mro', 'why': 'Also the method resolution order.'},
        {'slug': 'course-schedule', 'why': 'Also an ordering that cannot exist when constraints conflict.'},
    ],
    statement=r'''Python resolves a diamond with **C3 linearization**. Write it yourself.

`linearize(graph, name)` takes a dict that maps each class name to the list of its direct base names (in order) and returns the list of names in method resolution order, starting with `name` itself. The root `object` is **not** part of the graph or the result.

The rule: `L(C) = [C] + merge(L(B1), L(B2), ..., [B1, B2, ...])`, where `merge` repeatedly takes the first name of the first list that does **not appear in the tail** (everything after the first item) of any list, appends it to the result and removes it from the front of every list. A class with no bases has `L(C) = [C]`.

- If at some point no name can be taken, the order is inconsistent: raise `ValueError`.
- A name that is not in the graph (as the class itself or as a base) raises `KeyError`.
- A cycle in the graph raises `ValueError`.

**Examples**

```python
graph = {"A": [], "B": ["A"], "C": ["A"], "D": ["B", "C"]}
linearize(graph, "D")    # ['D', 'B', 'C', 'A']
```''',
    starter=r'''def linearize(graph, name):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def real(graph, name, made=None):
    made = {} if made is None else made
    if name not in made:
        bases = tuple(real(graph, b, made) for b in graph[name])
        made[name] = type(name, bases or (object,), {})
    return made[name]
def python_order(graph, name):
    return [k.__name__ for k in real(graph, name).__mro__ if k is not object]
diamond = {"A": [], "B": ["A"], "C": ["A"], "D": ["B", "C"]}
assert linearize(diamond, "D") == ["D", "B", "C", "A"]
assert linearize(diamond, "A") == ["A"] and linearize(diamond, "B") == ["B", "A"]
assert linearize({"A": [], "B": [], "C": ["A", "B"]}, "C") == ["C", "A", "B"]
assert linearize({"A": [], "B": [], "C": ["B", "A"]}, "C") == ["C", "B", "A"]
deep = {"O": [], "A": ["O"], "B": ["O"], "C": ["O"], "D": ["O"], "E": ["O"], "K1": ["A", "B", "C"], "K2": ["D", "B", "E"], "K3": ["D", "A"], "Z": ["K1", "K2", "K3"]}
assert linearize(deep, "Z") == ["Z", "K1", "K2", "K3", "D", "A", "B", "C", "E", "O"]
for graph, name in ((diamond, "D"), (deep, "Z"), (deep, "K1"), (deep, "K2"), (deep, "K3")):
    assert linearize(graph, name) == python_order(graph, name)
chain = {"A": [], "B": ["A"], "C": ["B"], "D": ["C"]}
assert linearize(chain, "D") == ["D", "C", "B", "A"]
mixed = {"M1": [], "M2": [], "Base": [], "X": ["M1", "Base"], "Y": ["M2", "Base"], "Z": ["X", "Y"]}
assert linearize(mixed, "Z") == python_order(mixed, "Z") == ["Z", "X", "M1", "Y", "M2", "Base"]
bad = {"A": [], "B": [], "X": ["A", "B"], "Y": ["B", "A"], "Z": ["X", "Y"]}
assert raises(ValueError, linearize, bad, "Z")
local = {"B": [], "C": ["B"], "D": ["B", "C"]}
assert raises(ValueError, linearize, local, "D") and linearize(local, "C") == ["C", "B"]
assert linearize({"B": [], "C": ["B"], "D": ["C", "B"]}, "D") == ["D", "C", "B"]
assert linearize(bad, "X") == ["X", "A", "B"] and linearize(bad, "Y") == ["Y", "B", "A"]
assert raises(KeyError, linearize, diamond, "Nope") and raises(KeyError, linearize, {"A": ["Ghost"]}, "A")
assert raises(ValueError, linearize, {"A": ["B"], "B": ["A"]}, "A") and raises(ValueError, linearize, {"A": ["A"]}, "A")
original = {"A": [], "B": ["A"], "C": ["A"], "D": ["B", "C"]}
linearize(original, "D")
assert original == {"A": [], "B": ["A"], "C": ["A"], "D": ["B", "C"]}''',
    solution=r'''def linearize(graph, name):
    return _linearize(graph, name, ())


def _linearize(graph, name, path):
    if name not in graph:
        raise KeyError(name)
    if name in path:
        raise ValueError("the class graph has a cycle")
    bases = graph[name]
    if not bases:
        return [name]
    path = path + (name,)
    lists = [_linearize(graph, base, path) for base in bases] + [list(bases)]
    return [name] + _merge(lists)


def _merge(lists):
    lists = [list(items) for items in lists if items]
    result = []
    while lists:
        for items in lists:
            head = items[0]
            if not any(head in other[1:] for other in lists):
                break
        else:
            raise ValueError("no consistent order exists")
        result.append(head)
        for other in lists:
            if other[0] == head:
                del other[0]
        lists = [other for other in lists if other]
    return result''',
    explanation=r'''`_merge` is the heart of C3: it looks for a **good head**, the first name of some list that is not in the **tail** of any list, because a name in somebody's tail still has a class that must come before it. The first good head is taken and removed from the front of every list that starts with it. If no list has a good head, the constraints contradict each other (class `X` wants `A` before `B`, class `Y` wants `B` before `A`), and C3 refuses: that is the `ValueError`, the same case where Python raises `TypeError` when you write `class Z(X, Y)`.

Adding the list of the direct bases as a last list is what keeps the **local order** (`class D(B, C)` means `B` before `C`). The `path` tuple is how a cycle is noticed on the way down.''',
    hints=[
        r'''`L(C) = [C] + merge(L of each base, then the list of bases)`.''',
        r'''A good head is a name that appears in no other list after its first position.''',
        r'''If no list has a good head, raise `ValueError`.''',
    ],
),
]
