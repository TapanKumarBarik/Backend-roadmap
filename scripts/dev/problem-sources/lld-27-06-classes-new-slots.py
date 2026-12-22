# LLD 27.6 (Classes, __init__, __new__ and __slots__): a flyweight built with __new__, a slotted value class with a slotted subclass, and a class with alternative constructors.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-06-classes-new-slots.py
LECTURE = 'lld/27-python-interview/06-classes-init-new-and-slots/README.md'

PROBLEMS = [
P(
    slug='py-color-flyweight', title='__new__ Returns the Same Object: A Flyweight', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Use __new__ to hand back one shared instance per name, and guard __init__, which Python runs again on every call.',
    related=[
        {'slug': 'lifetime-container', 'why': 'Control creation, as __new__ can.'},
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'What is on the class and what is on the instance.'},
    ],
    statement=r'''Write `Color(name)` so that equal names give **the same object**.

- The name is normalised with `strip()` and `lower()`: `Color("Red") is Color(" red ")`.
- `name` must be a `str` (`TypeError`) of ASCII letters only after normalising, at least 1 and at most 20 (`ValueError`).
- `color.name` is the normalised name; assigning it raises `AttributeError`.
- The class attribute `Color.created` counts how many **distinct** plain `Color` objects exist; the class method `known()` returns the names of the objects of the class it is called on, sorted. A subclass gets its own objects (`Dark("red")` is not `Color("red")`).
- Python calls `__init__` again every time `Color(...)` returns an instance of the class, even a cached one. Your `__init__` must therefore do its work **only once per object**.
- `repr(Color("red"))` is `Color('red')`.

Keep the cache on the class; a bad name must not leave anything in the cache.

**Example**

```python
Color("Red") is Color(" red ")    # True
Color.created                     # 1
```''',
    starter=r'''class Color:
    created = 0

    def __new__(cls, name):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert Color.created == 0 and Color.known() == []
r = Color("Red")
assert Color("red") is r and Color(" RED ") is r and Color("Red") is r
assert r.name == "red" and Color.created == 1 and Color.known() == ["red"]
b = Color("blue")
assert b is not r and b.name == "blue" and Color.created == 2 and Color.known() == ["blue", "red"]
assert Color("Blue") is b and Color.created == 2
assert repr(r) == "Color('red')" and repr(b) == "Color('blue')"
assert raises(AttributeError, setattr, r, "name", "green") and r.name == "red"
assert raises(TypeError, Color, 5) and raises(TypeError, Color, None) and raises(TypeError, Color, b"red")
for bad in ("", "   ", "re d", "red1", "r-d", "a" * 21, "caf\u00e9"):
    assert raises(ValueError, Color, bad), bad
assert Color.created == 2 and Color.known() == ["blue", "red"]
assert Color("a" * 20).name == "a" * 20 and Color("x").name == "x" and Color.created == 4
before = Color.created
for _ in range(5):
    Color("red")
assert Color.created == before and type(Color("red")) is Color
class Dark(Color):
    pass
d = Dark("red")
assert type(d) is Dark and d is not r and d.name == "red"
assert Color("red") is r and Dark("red") is d
other = Color("green")
assert Color.known() == ["a" * 20, "blue", "green", "red", "x"] and Dark.known() == ["red"]
assert other.name == "green" and Color("GREEN") is other''',
    solution=r'''class Color:
    created = 0
    _cache = {}

    def __new__(cls, name):
        if type(name) is not str:
            raise TypeError("name must be a string")
        key = name.strip().lower()
        if not key.isalpha() or not key.isascii() or len(key) > 20:
            raise ValueError("name must be 1 to 20 letters")
        cache_key = (cls, key)
        if cache_key not in Color._cache:
            self = super().__new__(cls)
            self._name = key
            self._ready = False
            Color._cache[cache_key] = self
        return Color._cache[cache_key]

    def __init__(self, name):
        if self._ready:
            return
        self._ready = True
        Color.created += 1

    @property
    def name(self):
        return self._name

    @classmethod
    def known(cls):
        return sorted(key for (kind, key) in Color._cache if kind is cls)

    def __repr__(self):
        return "Color(" + repr(self._name) + ")"''',
    explanation=r'''Calling a class is `__new__` (make or find the object) followed by `__init__` (set it up) **whenever `__new__` returned an instance of that class**. For a cached object that means `__init__` runs again and again, so the work is guarded by a flag that `__new__` sets to `False` only when it creates the object.

The cache key includes `cls`, so a subclass gets its own objects instead of being handed a `Color`. The name check runs **before** the cache is touched, which is why a bad name leaves nothing behind.''',
    hints=[
        r'''Validate and normalise first, then look in a dict on the class.''',
        r'''Create the object with `super().__new__(cls)` only when the key is not in the dict.''',
        r'''Use a flag set in `__new__` to make `__init__` do its work once.''',
    ],
),
P(
    slug='py-slotted-vector', title='A Value Class With __slots__ and a Slotted Subclass', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a small immutable-style vector with __slots__, then extend it so the subclass does not quietly get a __dict__ back.',
    related=[
        {'slug': 'money-value-object', 'why': 'Another small value class with equality and hashing.'},
        {'slug': 'guarded-locker', 'why': 'State that only the class itself changes.'},
    ],
    statement=r'''Write `Vec2(x, y)` and its subclass `Vec3(x, y, z)`.

- `Vec2` declares `__slots__ = ("x", "y")`: instances have **no** `__dict__`, and assigning a new attribute raises `AttributeError`.
- `Vec3` adds **only** `z` to the slots (`__slots__ = ("z",)`) and also has no `__dict__`.
- The constructor (and `moved`) accept only `int` or `float`, not `bool`, else `TypeError`. After creation `x`, `y` and `z` can simply be assigned: slots do not validate.
- `repr` is `Vec2(1, 2)` / `Vec3(1, 2, 3)` (use the class name and `repr` of each value).
- Equality compares the class **and** the coordinates: `Vec2(1, 2) != Vec3(1, 2, 3)`; equal vectors have equal hashes, and (in these tests) different vectors hash differently. As the coordinates can change, `hash` is only for use while you do not change them.
- `moved(dx, dy)` returns a new `Vec2` (a `Vec3` returns a new `Vec3` with the same `z`), and leaves the original alone.

**Example**

```python
v = Vec2(1, 2)
v.zz = 3     # AttributeError, no __dict__ to hold it
```''',
    starter=r'''class Vec2:
    __slots__ = ("x", "y")

    def __init__(self, x, y):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

v = Vec2(1, 2)
assert (v.x, v.y) == (1, 2) and repr(v) == "Vec2(1, 2)" and Vec2(1.5, -2).y == -2
assert Vec2.__slots__ == ("x", "y") and not hasattr(v, "__dict__")
assert raises(AttributeError, setattr, v, "zz", 3) and raises(AttributeError, setattr, v, "z", 3)
v.x = 10
assert v.x == 10
v.y = 7
assert (v.x, v.y) == (10, 7)
for bad in (("1", 2), (1, "2"), (True, 2), (1, False), (None, 1), ([1], 2)):
    assert raises(TypeError, Vec2, *bad), bad
w = Vec3(1, 2, 3)
assert (w.x, w.y, w.z) == (1, 2, 3) and repr(w) == "Vec3(1, 2, 3)" and isinstance(w, Vec2)
assert Vec3.__slots__ == ("z",) and not hasattr(w, "__dict__")
assert raises(AttributeError, setattr, w, "extra", 1) and raises(TypeError, Vec3, 1, 2, "3") and raises(TypeError, Vec3, 1, 2, True)
w.z = 4.5
assert w.z == 4.5
assert Vec2(1, 2) == Vec2(1, 2) and Vec2(1, 2) != Vec2(1, 3) and Vec2(1, 2) == Vec2(1.0, 2.0)
assert Vec3(1, 2, 3) == Vec3(1, 2, 3) and Vec3(1, 2, 3) != Vec3(1, 2, 4)
assert Vec2(1, 2) != Vec3(1, 2, 3) and Vec3(1, 2, 3) != Vec2(1, 2) and Vec2(1, 2) != (1, 2) and Vec2(1, 2) != "Vec2(1, 2)"
assert hash(Vec2(1, 2)) == hash(Vec2(1, 2)) and hash(Vec3(1, 2, 3)) == hash(Vec3(1, 2, 3))
assert hash(Vec2(1, 2)) != hash(Vec2(2, 1)) and hash(Vec2(1, 2)) != hash(Vec2(1, 3)) and hash(Vec3(1, 2, 3)) != hash(Vec3(1, 2, 4))
assert len({Vec2(1, 2), Vec2(1, 2), Vec2(2, 1), Vec3(1, 2, 3)}) == 3
base = Vec2(1, 2)
m = base.moved(3, -1)
assert (base.x, base.y) == (1, 2) and raises(TypeError, base.moved, True, 1) and raises(TypeError, base.moved, 1, None)
assert (m.x, m.y) == (4, 1) and type(m) is Vec2
orig = Vec3(1, 2, 3)
m3 = orig.moved(1, 1)
assert type(m3) is Vec3 and (m3.x, m3.y, m3.z) == (2, 3, 3) and (orig.x, orig.y, orig.z) == (1, 2, 3)
assert raises(TypeError, orig.moved, "1", 1) and (orig.x, orig.y) == (1, 2)
assert raises(AttributeError, getattr, Vec2.__new__(Vec2), "x")''',
    solution=r'''def _num(value):
    if type(value) not in (int, float):
        raise TypeError("a coordinate must be an int or a float")
    return value


class Vec2:
    __slots__ = ("x", "y")

    def __init__(self, x, y):
        self.x = _num(x)
        self.y = _num(y)

    def _parts(self):
        return (self.x, self.y)

    def __repr__(self):
        return type(self).__name__ + "(" + ", ".join(repr(p) for p in self._parts()) + ")"

    def __eq__(self, other):
        if type(other) is not type(self):
            return NotImplemented
        return self._parts() == other._parts()

    def __hash__(self):
        return hash((type(self).__name__, self._parts()))

    def moved(self, dx, dy):
        return Vec2(self.x + _num(dx), self.y + _num(dy))


class Vec3(Vec2):
    __slots__ = ("z",)

    def __init__(self, x, y, z):
        super().__init__(x, y)
        self.z = _num(z)

    def _parts(self):
        return (self.x, self.y, self.z)

    def moved(self, dx, dy):
        return Vec3(self.x + _num(dx), self.y + _num(dy), self.z)''',
    explanation=r'''`__slots__` replaces the per-instance dictionary with fixed storage, so there is no place to put a typo'd attribute: `v.zz = 3` fails with `AttributeError`, which is also the memory saving. The subtle part is the **subclass**: a subclass that does not declare `__slots__` quietly gets a `__dict__` again and loses the benefit, and one that repeats `x` and `y` wastes memory. Listing only the **new** name is the rule.

Slots do not validate on assignment (that would need a property, and a slot and a property cannot share a name), so the check lives in the constructor and in `moved`. Equality uses `type(other) is not type(self)` and returns `NotImplemented`, so `Vec2(1, 2) == Vec3(1, 2, 3)` is `False` instead of comparing a prefix.''',
    hints=[
        r'''Declare `__slots__ = ("x", "y")` and validate in `__init__`.''',
        r'''`Vec3.__slots__` lists only `z`: the other slots are inherited.''',
        r'''In `__eq__` compare `type(other) is type(self)` and return `NotImplemented` otherwise.''',
    ],
),
P(
    slug='py-temperature-constructors', title='Alternative Constructors With @classmethod', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a Temperature with from_fahrenheit, from_kelvin and from_string class methods that also work for subclasses, plus a static helper.',
    related=[
        {'slug': 'strict-percentage', 'why': 'Validation in the initializer.'},
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'Class level things and instance level things.'},
    ],
    statement=r'''Write `Temperature`, stored internally in degrees Celsius.

- `Temperature(celsius)`: `int` or `float` (not `bool`, else `TypeError`); below absolute zero, `-273.15`, raises `ValueError`; `-273.15` itself is allowed.
- Class methods `from_celsius(c)`, `from_fahrenheit(f)` (`(f - 32) * 5 / 9`) and `from_kelvin(k)` (`k - 273.15`) build an instance **of the class they are called on**; round the converted Celsius value to 6 decimals with `round(value, 6)`.
- `from_string(text)` reads a number followed by a unit letter `C`, `F` or `K` (any case, spaces allowed around and between): `"21.5C"`, `" 70 f "`, `"300k"`, `"-5c"`. Anything else raises `ValueError`; a non-string raises `TypeError`.
- Static method `valid_unit(letter)` returns `True` for `"C"`, `"F"`, `"K"` in any case, and `False` for anything else (including a longer string and non-strings).
- Properties `celsius`, `fahrenheit` and `kelvin` (the last two rounded to 2 decimals); `==` compares Celsius values; `repr` is `Temperature(100.0)` (use the class name and the stored value as a float).

**Example**

```python
Temperature.from_fahrenheit(212).celsius    # 100.0
```''',
    starter=r'''import re


class Temperature:
    def __init__(self, celsius):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

t = Temperature(100)
assert t.celsius == 100 and t.fahrenheit == 212.0 and t.kelvin == 373.15 and repr(t) == "Temperature(100.0)"
assert Temperature(0).fahrenheit == 32.0 and Temperature(0).kelvin == 273.15 and Temperature(-40).fahrenheit == -40.0
assert Temperature(-273.15).kelvin == 0.0 and Temperature(21.5).celsius == 21.5
assert Temperature(36.6).fahrenheit == 97.88 and Temperature(10.7).kelvin == 283.85
assert raises(ValueError, Temperature, -273.16) and raises(ValueError, Temperature, -300)
assert raises(TypeError, Temperature, "5") and raises(TypeError, Temperature, None) and raises(TypeError, Temperature, True)
assert Temperature.from_celsius(5).celsius == 5 and Temperature.from_fahrenheit(212).celsius == 100.0 and Temperature.from_fahrenheit(32).celsius == 0.0
assert Temperature.from_fahrenheit(14).celsius == -10.0 and Temperature.from_fahrenheit(70).celsius == 21.111111
assert Temperature.from_kelvin(300).celsius == 26.85 and Temperature.from_kelvin(0).celsius == -273.15 and raises(ValueError, Temperature.from_kelvin, -1)
assert raises(ValueError, Temperature.from_fahrenheit, -460) and raises(TypeError, Temperature.from_fahrenheit, "5")
assert Temperature.from_string("21.5C").celsius == 21.5 and Temperature.from_string(" 70 f ").celsius == 21.111111
assert Temperature.from_string("300k").celsius == 26.85 and Temperature.from_string("-5c").celsius == -5.0 and Temperature.from_string("0 K").celsius == -273.15
assert Temperature.from_string(".5C").celsius == 0.5 and Temperature.from_string("5.C").celsius == 5.0 and Temperature.from_string("0.5 c").celsius == 0.5
assert Temperature.from_string("212F") == Temperature(100) and Temperature.from_string("+10C").celsius == 10
for bad in ("", "abc", "5", "C", "5X", "5 CC", "1.2.3C", "--5C", "5C 5", "five C", "5 Celsius"):
    assert raises(ValueError, Temperature.from_string, bad), bad
assert raises(TypeError, Temperature.from_string, 5) and raises(TypeError, Temperature.from_string, None)
assert raises(ValueError, Temperature.from_string, "-300C") and raises(ValueError, Temperature.from_string, "-1K")
assert [Temperature.valid_unit(u) for u in ("C", "f", "K", "x", "", "CC", 5, None)] == [True, True, True, False, False, False, False, False]
assert Temperature(1) == Temperature(1.0) and Temperature(1) != Temperature(2) and Temperature(1) != 1 and Temperature(100) == Temperature.from_kelvin(373.15)
class Weather(Temperature):
    pass
for made in (Weather.from_celsius(1), Weather.from_fahrenheit(50), Weather.from_kelvin(280), Weather.from_string("10C"), Weather.from_string("50F"), Weather.from_string("280K")):
    assert type(made) is Weather, type(made)
assert type(Temperature.from_celsius(1)) is Temperature and repr(Weather.from_celsius(1)) == "Weather(1.0)"
assert isinstance(Temperature.__dict__["valid_unit"], staticmethod) and isinstance(Temperature.__dict__["from_string"], classmethod)
assert Weather.valid_unit("c") and Temperature(5).valid_unit("K")
assert isinstance(Temperature(3).celsius, (int, float)) and Temperature(3).fahrenheit == 37.4''',
    solution=r'''import re


class Temperature:
    _TEXT = re.compile(r"\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*([cCfFkK])\s*")

    def __init__(self, celsius):
        if type(celsius) not in (int, float):
            raise TypeError("celsius must be an int or a float")
        if celsius < -273.15:
            raise ValueError("below absolute zero")
        self._celsius = float(celsius)

    @classmethod
    def from_celsius(cls, c):
        return cls(c)

    @classmethod
    def from_fahrenheit(cls, f):
        if type(f) not in (int, float):
            raise TypeError("fahrenheit must be a number")
        return cls(round((f - 32) * 5 / 9, 6))

    @classmethod
    def from_kelvin(cls, k):
        if type(k) not in (int, float):
            raise TypeError("kelvin must be a number")
        return cls(round(k - 273.15, 6))

    @classmethod
    def from_string(cls, text):
        if type(text) is not str:
            raise TypeError("text must be a string")
        match = cls._TEXT.fullmatch(text)
        if match is None:
            raise ValueError("cannot read a temperature from " + repr(text))
        value, unit = float(match.group(1)), match.group(2).upper()
        if unit == "F":
            return cls.from_fahrenheit(value)
        if unit == "K":
            return cls.from_kelvin(value)
        return cls.from_celsius(value)

    @staticmethod
    def valid_unit(letter):
        return type(letter) is str and letter.upper() in ("C", "F", "K")

    @property
    def celsius(self):
        return self._celsius

    @property
    def fahrenheit(self):
        return round(self._celsius * 9 / 5 + 32, 2)

    @property
    def kelvin(self):
        return round(self._celsius + 273.15, 2)

    def __eq__(self, other):
        if not isinstance(other, Temperature):
            return NotImplemented
        return self._celsius == other._celsius

    def __hash__(self):
        return hash(self._celsius)

    def __repr__(self):
        return type(self).__name__ + "(" + repr(self._celsius) + ")"''',
    explanation=r'''A class method receives the class (`cls`), not an instance, and building with `cls(...)` instead of `Temperature(...)` is what makes `Weather.from_string("10C")` return a `Weather`. Writing the class name in the body would silently return the parent type for every subclass, which is the usual mistake.

A static method gets neither `self` nor `cls`: `valid_unit` is just a function that lives in the class because it belongs there, and it works on the class or on an instance. The string parser accepts only the whole text (`fullmatch`), so `"5C 5"` or `"5 CC"` are rejected rather than half-read.''',
    hints=[
        r'''Every `from_*` method ends with `cls(...)`, never with `Temperature(...)`.''',
        r'''Use `re.fullmatch` with a number, optional spaces and one unit letter.''',
        r'''Round the converted Celsius value with `round(value, 6)` before building the object.''',
    ],
),
]
