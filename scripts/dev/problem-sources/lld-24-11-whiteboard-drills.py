# LLD 24.11 (Whiteboard drills): three problems that follow the interview loop: a manager with many parts, a thin hierarchy, and an extension without editing existing code.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-11-whiteboard-drills.py
LECTURE = 'lld/24-oop-interview-questions/11-whiteboard-drills-design-a-class-hierarchy/README.md'

PROBLEMS = [
P(
    slug='whiteboard-mixer-channels', title='Whiteboard: A Mixer With Many Channels', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build the prompt from the lecture: an abstract Channel, thin subclasses, and a Mixer that holds many channels and treats them all the same.',
    related=[
        {'slug': 'abstract-channel-template', 'why': 'Also an abstract channel base.'},
        {'slug': 'lld-gradebook', 'why': 'Also a manager holding many parts.'},
    ],
    statement=r'''"Design a mixer with several channels." Write the classes you would draw.

- `Channel(name)` is **abstract**: `Channel("x")` raises `TypeError`. `name` must be a non-empty string (`ValueError`). `process(sample)` is the abstract method; it takes a number and returns a number.
- `Gain(name, factor)`: `sample * factor`.
- `Clip(name, limit)`: the sample limited to `-limit .. limit`; `limit` must be a number above 0 (`ValueError`).
- `Mute(name)`: always `0.0`.
- `Mixer()`:
  - `add(channel)` accepts only a `Channel` (else `ValueError`) with a name not used yet (else `ValueError`) and returns the mixer.
  - `remove(name)` removes it, or raises `KeyError` if there is none.
  - `names` is a tuple of the channel names in the order they were added.
  - `mix(inputs)`: `inputs` is a dict from channel name to a sample. Every channel processes **its own** sample (`0.0` if the name is missing from `inputs`) and the results are **added**. An input name that is not a channel raises `KeyError`.

`Mixer` must not know which kinds of channel exist.

**Examples**

```python
m = Mixer().add(Gain("vocals", 0.5)).add(Clip("drums", 1.0)).add(Mute("old"))
m.mix({"vocals": 4.0, "drums": 3.0, "old": 9.0})   # 2.0 + 1.0 + 0.0 = 3.0
```''',
    starter=r'''class Channel:
    ...


class Gain(Channel):
    ...


class Clip(Channel):
    ...


class Mute(Channel):
    ...


class Mixer:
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
for bad in ("", 5, None):
    assert raises(ValueError, Gain, bad, 1.0) and raises(ValueError, Mute, bad)
assert raises(ValueError, Clip, "c", 0) and raises(ValueError, Clip, "c", -1) and raises(ValueError, Clip, "c", "1")
assert issubclass(Gain, Channel) and issubclass(Clip, Channel) and issubclass(Mute, Channel)
assert Gain("g", 0.5).process(4.0) == 2.0 and Gain("g", -2).process(3) == -6
c = Clip("c", 1.0)
assert c.process(3.0) == 1.0 and c.process(-3.0) == -1.0 and c.process(0.25) == 0.25 and c.process(1.0) == 1.0 and c.process(-1.0) == -1.0
assert Mute("m").process(9.0) == 0.0
assert Gain("vocals", 1).name == "vocals"
m = Mixer()
assert m.names == () and m.mix({}) == 0.0
assert m.add(Gain("vocals", 0.5)) is m
m.add(Clip("drums", 1.0)).add(Mute("old"))
assert m.names == ("vocals", "drums", "old") and type(m.names) is tuple
assert m.mix({"vocals": 4.0, "drums": 3.0, "old": 9.0}) == 3.0
assert m.mix({"vocals": 4.0}) == 2.0 and m.mix({}) == 0.0
assert raises(KeyError, m.mix, {"ghost": 1.0}) and raises(KeyError, m.mix, {"vocals": 1.0, "ghost": 1.0})
assert raises(ValueError, m.add, Gain("vocals", 2)) and m.names == ("vocals", "drums", "old")
assert raises(ValueError, m.add, "vocals") and raises(ValueError, m.add, None) and raises(ValueError, m.add, Gain)
m.remove("vocals")
assert m.names == ("drums", "old") and m.mix({"drums": 5.0}) == 1.0
assert raises(KeyError, m.remove, "vocals")
m.add(Gain("vocals", 3))
assert m.names == ("drums", "old", "vocals") and m.mix({"vocals": 1.0}) == 3.0
class Echo(Channel):
    def process(self, sample):
        return sample * 2 + 1
m.add(Echo("echo"))
assert m.mix({"echo": 1.0}) == 3.0 and m.mix({"echo": 0.0, "drums": 0.5}) == 1.5
class Broken(Channel):
    pass
assert raises(TypeError, Broken, "b")
assert m.mix({}) == 1.0
other = Mixer().add(Mute("only"))
assert other.names == ("only",) and m.names != other.names
src = {"drums": 0.5}
m.mix(src)
assert src == {"drums": 0.5}''',
    solution=r'''from abc import ABC, abstractmethod


def _is_number(value):
    return type(value) in (int, float)


class Channel(ABC):
    def __init__(self, name):
        if type(name) is not str or not name:
            raise ValueError("a channel needs a non-empty name")
        self.name = name

    @abstractmethod
    def process(self, sample):
        """Return the processed sample."""


class Gain(Channel):
    def __init__(self, name, factor):
        super().__init__(name)
        self._factor = factor

    def process(self, sample):
        return sample * self._factor


class Clip(Channel):
    def __init__(self, name, limit):
        super().__init__(name)
        if not _is_number(limit) or limit <= 0:
            raise ValueError("limit must be a number above 0")
        self._limit = limit

    def process(self, sample):
        return max(-self._limit, min(self._limit, sample))


class Mute(Channel):
    def process(self, sample):
        return 0.0


class Mixer:
    def __init__(self):
        self._channels = {}

    @property
    def names(self):
        return tuple(self._channels)

    def add(self, channel):
        if not isinstance(channel, Channel):
            raise ValueError("only a Channel can be added")
        if channel.name in self._channels:
            raise ValueError("duplicate channel name")
        self._channels[channel.name] = channel
        return self

    def remove(self, name):
        del self._channels[name]

    def mix(self, inputs):
        for name in inputs:
            if name not in self._channels:
                raise KeyError(name)
        return sum(channel.process(inputs.get(name, 0.0)) for name, channel in self._channels.items())''',
    explanation=r'''This is the loop from the lecture applied to the prompt. **Nouns:** mixer, channel. **What varies:** how a channel changes a sample, so that is the one abstract method; the name and the validation live once in the base. **Subclasses stay thin:** each is one line of behaviour.

`Mixer` only ever calls `channel.process(...)`, so the test's `Echo` class, which the mixer has never seen, works without editing the mixer: that is the extension demo an interviewer waits for. The trade-off to say aloud: a dict keyed by name gives fast lookup and unique names, but it fixes mixing to one input per channel.''',
    hints=[
        r'''Put the name check in `Channel.__init__` and mark only `process` abstract.''',
        r'''Keep channels in a dict keyed by name: it keeps order, forbids duplicates and makes `remove` easy.''',
        r'''In `mix`, validate every input name first, then sum `channel.process(inputs.get(name, 0.0))`.''',
    ],
),
P(
    slug='whiteboard-fleet-hierarchy', title='Whiteboard: A Thin Vehicle Hierarchy', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Model a vehicle fleet with one abstract base, subclasses that only supply rates, and a fleet that prices trips without checking types.',
    related=[
        {'slug': 'lld-employee-payroll', 'why': 'Also a hierarchy priced by one method.'},
        {'slug': 'abstract-capabilities-by-shape', 'why': 'Also abstract classes with capabilities.'},
    ],
    statement=r'''"Model a vehicle fleet." Keep the base class doing the common work and the subclasses thin.

- `Vehicle(plate)` is **abstract**: `Vehicle("A")` raises `TypeError`. `plate` must be a non-empty string (`ValueError`).
- The abstract methods are `base_fee()` and `rate_per_km()`.
- `cost(km)` is **shared** (defined once in `Vehicle`): `base_fee() + rate_per_km() * km`. `km` must be a number that is not negative (`ValueError`).
- `Car(plate)`: base fee 5, rate 2. `Bike(plate)`: base fee 1, rate 1. `Truck(plate, tons)`: base fee 20, rate `5 + tons`; `tons` must be a number above 0 (`ValueError`).
- `Fleet()`:
  - `add(vehicle)` takes a `Vehicle` (else `ValueError`) with an unused plate (else `ValueError`) and returns the fleet.
  - `total_cost(trips)`: `trips` is a list of `(plate, km)`; the sum of each vehicle's `cost(km)`. An unknown plate raises `KeyError`.
  - `cheapest(km)`: the plate with the lowest `cost(km)`, ties broken by the smaller plate; `ValueError` if the fleet is empty.

**Examples**

```python
f = Fleet().add(Car("C1")).add(Bike("B1")).add(Truck("T1", 3))
f.total_cost([("C1", 10), ("T1", 2)])   # 25 + 36 = 61
f.cheapest(10)                          # 'B1'  (11)
```''',
    starter=r'''class Vehicle:
    ...


class Car(Vehicle):
    ...


class Bike(Vehicle):
    ...


class Truck(Vehicle):
    ...


class Fleet:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, Vehicle, "A")
for bad in ("", 5, None):
    assert raises(ValueError, Car, bad) and raises(ValueError, Bike, bad) and raises(ValueError, Truck, bad, 2)
assert raises(ValueError, Truck, "T", 0) and raises(ValueError, Truck, "T", -1) and raises(ValueError, Truck, "T", "2")
assert issubclass(Car, Vehicle) and issubclass(Bike, Vehicle) and issubclass(Truck, Vehicle)
assert Car("C").cost(10) == 25 and Car("C").cost(0) == 5
assert Bike("B").cost(10) == 11 and Bike("B").cost(0) == 1
assert Truck("T", 3).cost(2) == 36 and Truck("T", 1).cost(1) == 26 and Truck("T", 0.5).cost(2) == 31.0
assert Car("C").base_fee() == 5 and Car("C").rate_per_km() == 2 and Truck("T", 3).rate_per_km() == 8 and Truck("T", 3).base_fee() == 20
assert Car("C").plate == "C"
for bad in (-1, "5", None, True):
    assert raises(ValueError, Car("C").cost, bad), bad
assert "cost" not in Car.__dict__ and "cost" not in Bike.__dict__ and "cost" not in Truck.__dict__ and "cost" in Vehicle.__dict__
f = Fleet()
assert f.add(Car("C1")) is f
f.add(Bike("B1")).add(Truck("T1", 3))
assert f.total_cost([("C1", 10), ("T1", 2)]) == 61 and f.total_cost([]) == 0
assert f.total_cost([("B1", 1), ("B1", 1)]) == 4
assert raises(KeyError, f.total_cost, [("C1", 1), ("X", 1)])
assert f.cheapest(10) == "B1" and f.cheapest(0) == "B1"
assert raises(ValueError, f.add, Car("C1")) and raises(ValueError, f.add, "C9") and raises(ValueError, f.add, None) and raises(ValueError, f.add, Car)
assert raises(ValueError, Fleet().cheapest, 5)
g = Fleet().add(Car("Z")).add(Car("A"))
assert g.cheapest(7) == "A"
h = Fleet().add(Bike("B")).add(Car("C"))
assert h.cheapest(4) == "B" and h.cheapest(0) == "B"
assert raises(ValueError, h.cheapest, -1)
class Boat(Vehicle):
    def base_fee(self):
        return 100

    def rate_per_km(self):
        return 0
assert Boat("W").cost(50) == 100 and Fleet().add(Boat("W")).total_cost([("W", 9)]) == 100
class Half(Vehicle):
    def base_fee(self):
        return 1
assert raises(TypeError, Half, "H")
class Half2(Vehicle):
    def rate_per_km(self):
        return 1
assert raises(TypeError, Half2, "H")
t = Fleet().add(Truck("T9", 1))
assert t.cheapest(1) == "T9" and t.total_cost([("T9", 1)]) == 26
tie = Fleet().add(Bike("b2")).add(Bike("b1"))
assert tie.cheapest(3) == "b1"''',
    solution=r'''from abc import ABC, abstractmethod


def _number(value):
    return type(value) in (int, float)


class Vehicle(ABC):
    def __init__(self, plate):
        if type(plate) is not str or not plate:
            raise ValueError("a vehicle needs a plate")
        self.plate = plate

    @abstractmethod
    def base_fee(self):
        """Fixed fee for any trip."""

    @abstractmethod
    def rate_per_km(self):
        """Price of one kilometre."""

    def cost(self, km):
        if not _number(km) or km < 0:
            raise ValueError("km must be a number that is not negative")
        return self.base_fee() + self.rate_per_km() * km


class Car(Vehicle):
    def base_fee(self):
        return 5

    def rate_per_km(self):
        return 2


class Bike(Vehicle):
    def base_fee(self):
        return 1

    def rate_per_km(self):
        return 1


class Truck(Vehicle):
    def __init__(self, plate, tons):
        super().__init__(plate)
        if not _number(tons) or tons <= 0:
            raise ValueError("tons must be a number above 0")
        self._tons = tons

    def base_fee(self):
        return 20

    def rate_per_km(self):
        return 5 + self._tons


class Fleet:
    def __init__(self):
        self._vehicles = {}

    def add(self, vehicle):
        if not isinstance(vehicle, Vehicle):
            raise ValueError("only a Vehicle can be added")
        if vehicle.plate in self._vehicles:
            raise ValueError("duplicate plate")
        self._vehicles[vehicle.plate] = vehicle
        return self

    def total_cost(self, trips):
        return sum(self._vehicles[plate].cost(km) for plate, km in trips)

    def cheapest(self, km):
        if not self._vehicles:
            raise ValueError("the fleet is empty")
        return min(self._vehicles.values(), key=lambda v: (v.cost(km), v.plate)).plate''',
    explanation=r'''The base class owns everything common: the plate, the validation and `cost`, a **template method** that calls two abstract hooks. Subclasses only answer "what is your fee and your rate", so adding `Boat` in the tests needs no change anywhere else, and a subclass that forgets a hook cannot even be built (`Half`).

`Fleet` never asks what kind a vehicle is; it calls `cost`. That is composition over type checks. The trade-off to name: a rate that depends on more than one number (weight, season) would make the two hooks too small, and you would move to a pricing strategy object that the vehicle holds.''',
    hints=[
        r'''Mark `base_fee` and `rate_per_km` abstract and write `cost` once, in `Vehicle`.''',
        r'''`Truck` is the only subclass with its own constructor: call `super().__init__(plate)` first.''',
        r'''`cheapest` is `min` with the key `(cost, plate)`.''',
    ],
),
P(
    slug='whiteboard-plugin-registry', title='Whiteboard: Add a Type Without Editing the Core', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Build a registry that creates parts by name, so a new part type is one registration and no edit to the code that uses it.',
    related=[
        {'slug': 'python-solid-strategy-registry', 'why': 'Also an open/closed registry.'},
        {'slug': 'abstract-evolving-exporter', 'why': 'Also adding formats without edits.'},
    ],
    statement=r'''The final step of the whiteboard loop is "show one extension". Build the piece that makes it a one-liner.

`Registry(base)`: `base` must be a class (else `ValueError`).

- `register(name, cls)`: `name` is a non-empty string; `cls` must be a **subclass of `base`** (else `ValueError`); a name already used raises `ValueError`. It returns `cls` unchanged.
- `create(name, *args, **kwargs)` builds `cls(*args, **kwargs)`; an unknown name raises `KeyError`.
- `names` is a sorted tuple of the registered names.
- `register_as(name)` returns a decorator that registers the class under `name` and returns the class.
- `unregister(name)` removes a name (`KeyError` if unknown). Names can then be reused.

**Examples**

```python
reg = Registry(Shape)
@reg.register_as("square")
class Square(Shape): ...
reg.create("square", 3)
```''',
    starter=r'''class Registry:
    def __init__(self, base):
        ...

    @property
    def names(self):
        ...

    def register(self, name, cls):
        ...

    def register_as(self, name):
        ...

    def create(self, name, *args, **kwargs):
        ...

    def unregister(self, name):
        ...''',
    tests=r'''def raises(error, call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except error:
        return True
    except Exception:
        return False
    return False

class Shape:
    pass
class Square(Shape):
    def __init__(self, side=1):
        self.side = side
class Circle(Shape):
    def __init__(self, r, unit="cm"):
        self.r, self.unit = r, unit
class Other:
    pass
for bad in (5, "Shape", None, Shape()):
    assert raises(ValueError, Registry, bad), bad
reg = Registry(Shape)
assert reg.names == () and type(reg.names) is tuple
assert reg.register("square", Square) is Square
assert reg.register("circle", Circle) is Circle
assert reg.names == ("circle", "square")
s = reg.create("square", 3)
assert isinstance(s, Square) and s.side == 3
assert reg.create("square").side == 1
c = reg.create("circle", 2, unit="mm")
assert isinstance(c, Circle) and c.r == 2 and c.unit == "mm"
assert reg.create("square") is not reg.create("square")
assert raises(KeyError, reg.create, "ghost")
assert raises(ValueError, reg.register, "square", Circle) and reg.create("square").side == 1
assert raises(ValueError, reg.register, "other", Other) and raises(ValueError, reg.register, "inst", Square()) and raises(ValueError, reg.register, "str", "Square")
assert raises(ValueError, reg.register, "", Square) and raises(ValueError, reg.register, 5, Square) and raises(ValueError, reg.register, None, Square)
assert reg.names == ("circle", "square")
assert reg.register("shape", Shape) is Shape and isinstance(reg.create("shape"), Shape)
@reg.register_as("tri")
class Tri(Shape):
    def __init__(self, a=3):
        self.a = a
assert Tri.__name__ == "Tri" and reg.create("tri", 4).a == 4 and "tri" in reg.names
assert raises(ValueError, reg.register_as("tri"), Tri) and raises(ValueError, reg.register_as("bad"), Other)
reg.unregister("tri")
assert "tri" not in reg.names and raises(KeyError, reg.create, "tri") and raises(KeyError, reg.unregister, "tri")
reg.register("tri", Square)
assert isinstance(reg.create("tri"), Square)
other = Registry(Shape)
assert other.names == () and "square" in reg.names
class Wide(Shape):
    pass
class Wider(Wide):
    pass
reg.register("wider", Wider)
assert isinstance(reg.create("wider"), Wider)
assert raises(TypeError, reg.create, "square", 1, 2, 3)
assert Registry(object).register("o", Other) is Other
assert Registry(Shape).register_as("zz")(Square) is Square''',
    solution=r'''class Registry:
    def __init__(self, base):
        if not isinstance(base, type):
            raise ValueError("base must be a class")
        self._base = base
        self._classes = {}

    @property
    def names(self):
        return tuple(sorted(self._classes))

    def register(self, name, cls):
        if type(name) is not str or not name:
            raise ValueError("name must be a non-empty string")
        if not isinstance(cls, type) or not issubclass(cls, self._base):
            raise ValueError("cls must be a subclass of the base")
        if name in self._classes:
            raise ValueError("name already registered")
        self._classes[name] = cls
        return cls

    def register_as(self, name):
        def decorator(cls):
            return self.register(name, cls)
        return decorator

    def create(self, name, *args, **kwargs):
        return self._classes[name](*args, **kwargs)

    def unregister(self, name):
        del self._classes[name]''',
    explanation=r'''This is the **open/closed principle** as a data structure: the code that creates parts calls `create("tri")` and is closed to change, while the system is open to extension because a new type is one `register` call (or one decorator line), not an edit to an `if/elif` chain.

The checks are where interviews probe: only subclasses of the base are accepted, so a typo can not put a random class into the system; duplicate names are refused instead of silently replacing a part; and `register` returns the class unchanged, which is what lets the decorator form leave `Tri` a normal class. The trade-off to name: names are strings, so a misspelled name fails at runtime (`KeyError`), not when the code is written.''',
    hints=[
        r'''Store `name -> class` in a dict; `create` is just `self._classes[name](*args, **kwargs)`.''',
        r'''Check `isinstance(cls, type)` before `issubclass`, which raises for non-classes.''',
        r'''`register_as` returns a function that calls `register` and returns the class.''',
    ],
),
]
