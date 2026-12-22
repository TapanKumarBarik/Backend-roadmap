# LLD 24.6 (Access modifiers, properties and encapsulation): three problems on a validating property, access by a guard object and a cached property.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-06-access-properties.py
LECTURE = 'lld/24-oop-interview-questions/06-access-modifiers-properties-and-encapsulation/README.md'

PROBLEMS = [
P(
    slug='access-speaker-volume', title='Properties: A Speaker With Rules', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a speaker whose volume is a property that validates on write, with a read-only effective volume and a mute that follows real-world rules.',
    related=[
        {'slug': 'strict-percentage', 'why': 'Also a value that refuses anything outside its range.'},
        {'slug': 'oop-wallet-encapsulation', 'why': 'Also state that only methods may change.'},
    ],
    statement=r'''A property looks like a field but runs code, so you can add rules **without changing how callers use it**. Build a speaker.

- `Speaker(volume=30)`. `volume` is a property: reading returns the number; assigning checks it first. It must be a whole number from 0 to 100 (a `bool` is not accepted), otherwise `ValueError` and the old value stays. The constructor uses the same rule.
- `muted` is a read-only property, `False` at the start. `mute()` and `unmute()` return `None`.
- `effective` is a read-only property: `0` while muted, otherwise the volume.
- `step(delta)` (a whole number, not a `bool`, otherwise `ValueError`) moves the volume by `delta`, **clamped** to 0..100, and returns the new volume. A positive `delta` also **unmutes** the speaker; a zero or negative one leaves the mute as it is.

**Examples**

```python
s = Speaker()
s.volume = 80
s.mute()
s.effective        # 0
s.step(5)          # 85, and the speaker is unmuted
s.effective        # 85
s.volume = 101     # ValueError
```''',
    starter=r'''class Speaker:
    def __init__(self, volume=30):
        ...

    @property
    def volume(self):
        ...

    @volume.setter
    def volume(self, value):
        ...

    @property
    def muted(self):
        ...

    def mute(self):
        ...

    def unmute(self):
        ...

    @property
    def effective(self):
        ...

    def step(self, delta):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = Speaker()
assert s.volume == 30 and s.muted is False and s.effective == 30
s.volume = 80
assert s.volume == 80
s.volume = 0
assert s.volume == 0
s.volume = 100
assert s.volume == 100
assert raises(ValueError, setattr, s, 'volume', 101) and raises(ValueError, setattr, s, 'volume', -1) and raises(ValueError, setattr, s, 'volume', 5.5) and raises(ValueError, setattr, s, 'volume', "9") and raises(ValueError, setattr, s, 'volume', True)
assert s.volume == 100
assert Speaker(0).volume == 0 and Speaker(100).volume == 100
assert raises(ValueError, Speaker, 101) and raises(ValueError, Speaker, -1) and raises(ValueError, Speaker, 1.5) and raises(ValueError, Speaker, True)
t = Speaker(40)
assert t.mute() is None and t.muted is True and t.effective == 0 and t.volume == 40
assert t.unmute() is None and t.muted is False and t.effective == 40
assert raises(AttributeError, setattr, t, 'muted', True) and raises(AttributeError, setattr, t, 'effective', 5)
u = Speaker(40)
u.mute()
assert u.step(5) == 45 and u.muted is False and u.effective == 45
v = Speaker(40)
v.mute()
assert v.step(-5) == 35 and v.muted is True and v.effective == 0
w = Speaker(40)
w.mute()
assert w.step(0) == 40 and w.muted is True
x = Speaker(95)
assert x.step(20) == 100 and x.volume == 100
y = Speaker(5)
assert y.step(-20) == 0 and y.volume == 0
z = Speaker(50)
assert z.step(10) == 60 and z.step(-30) == 30 and z.volume == 30
assert raises(ValueError, z.step, 1.5) and raises(ValueError, z.step, True) and raises(ValueError, z.step, "1") and z.volume == 30
a, b = Speaker(10), Speaker(20)
a.mute()
assert b.muted is False and b.effective == 20''',
    solution=r'''class Speaker:
    def __init__(self, volume=30):
        self._volume = self._checked(volume)
        self._muted = False

    @staticmethod
    def _checked(value):
        if type(value) is not int or not 0 <= value <= 100:
            raise ValueError("volume must be a whole number from 0 to 100")
        return value

    @property
    def volume(self):
        return self._volume

    @volume.setter
    def volume(self, value):
        self._volume = self._checked(value)

    @property
    def muted(self):
        return self._muted

    def mute(self):
        self._muted = True

    def unmute(self):
        self._muted = False

    @property
    def effective(self):
        return 0 if self._muted else self._volume

    def step(self, delta):
        if type(delta) is not int:
            raise ValueError("delta must be a whole number")
        self._volume = max(0, min(100, self._volume + delta))
        if delta > 0:
            self._muted = False
        return self._volume''',
    explanation=r'''`speaker.volume = 80` looks like a plain field, but it runs `_checked`, so the rule is in **one** place and the constructor reuses it: no way to create a speaker that a later assignment would have refused. Because the check happens before the assignment, a refused value leaves the old one in place.

`muted` and `effective` have **no setter**, so they are read-only; `effective` is derived (it is not stored), so it cannot go out of date. `step` clamps with `max(0, min(100, ...))` and applies the one real-world rule (turning the volume up unmutes) in the object, not in every caller.''',
    hints=[
        r'''Put the 0..100 check in one helper and call it from the constructor and the setter.''',
        r'''A property without a setter is read-only.''',
        r'''`max(0, min(100, volume + delta))` clamps.''',
    ],
),
P(
    slug='access-guard-proxy', title='Access: A Guard in Front of an Object', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Python only has naming conventions, so write a guard object that really allows some names to be read, some to be written and refuses everything else.',
    related=[
        {'slug': 'lld-repository-cache-proxy', 'why': 'Also a stand-in in front of another object.'},
        {'slug': 'guarded-locker', 'why': 'Also controlled access to state.'},
    ],
    statement=r'''C# enforces `private`; Python only has the `_name` convention. When you need real enforcement you can put a **guard** in front of the object. Write it.

`Guard(target, readable=(), writable=())`:

- Any name that starts with an underscore listed in `readable` or `writable` is a mistake: raise `ValueError`.
- Reading `guard.name` returns `getattr(target, name)` **only** if `name` is in `readable` or in `writable`; otherwise it raises `AttributeError`. Names that start with an underscore are always refused, even if the target has them.
- Assigning `guard.name = value` sets it on the **target** only if `name` is in `writable`; otherwise `AttributeError`. The guard must not store the value on itself.
- Deleting any attribute through the guard raises `AttributeError`.
- Methods listed in `readable` can be read and called, and act on the target.

**Examples**

```python
class Account:
    def __init__(self): self.owner = "ann"; self.balance = 10; self._pin = 1234
    def deposit(self, n): self.balance += n

g = Guard(Account(), readable=["owner", "balance", "deposit"], writable=["owner"])
g.owner = "bob"       # allowed
g.deposit(5)          # allowed, g.balance is now 15
g.balance = 0         # AttributeError
g._pin                # AttributeError
```''',
    starter=r'''class Guard:
    def __init__(self, target, readable=(), writable=()):
        ...

    def __getattr__(self, name):
        ...

    def __setattr__(self, name, value):
        ...

    def __delattr__(self, name):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Account:
    def __init__(self):
        self.owner = "ann"
        self.balance = 10
        self.note = "x"
        self._pin = 1234

    def deposit(self, n):
        self.balance += n
        return self.balance

    def _secret(self):
        return "s"
acc = Account()
g = Guard(acc, readable=["owner", "balance", "deposit"], writable=["owner", "note"])
assert g.owner == "ann" and g.balance == 10 and g.note == "x"
g.owner = "bob"
assert acc.owner == "bob" and g.owner == "bob"
g.note = "y"
assert acc.note == "y" and g.note == "y"
assert g.deposit(5) == 15 and acc.balance == 15 and g.balance == 15
assert raises(AttributeError, setattr, g, 'balance', 0) and acc.balance == 15
assert raises(AttributeError, setattr, g, 'deposit', None)
assert raises(AttributeError, getattr, g, '_pin') and raises(AttributeError, getattr, g, '_secret') and raises(AttributeError, getattr, g, 'missing')
assert raises(AttributeError, setattr, g, '_pin', 1) and acc._pin == 1234
assert raises(AttributeError, setattr, g, 'other', 1) and not hasattr(acc, 'other') and not hasattr(g, 'other')
assert raises(AttributeError, delattr, g, 'owner') and raises(AttributeError, delattr, g, 'balance') and raises(AttributeError, delattr, g, 'zzz')
assert acc.owner == "bob"
h = Guard(acc, writable=["owner"])
assert h.owner == "bob"
h.owner = "cy"
assert acc.owner == "cy"
assert raises(AttributeError, getattr, h, 'balance')
none = Guard(acc)
assert raises(AttributeError, getattr, none, 'owner') and raises(AttributeError, setattr, none, 'owner', 1)
assert raises(ValueError, Guard, acc, ["_pin"]) and raises(ValueError, Guard, acc, [], ["_pin"]) and raises(ValueError, Guard, acc, ["owner", "_x"])
g2 = Guard(Account(), readable=["owner"])
g3 = Guard(Account(), readable=["owner"], writable=["owner"])
g3.owner = "dee"
assert g2.owner == "ann" and g3.owner == "dee"
assert "owner" not in vars(g3) and "balance" not in vars(g3)
assert not hasattr(g, 'zzz') and hasattr(g, 'owner') and not hasattr(g, '_pin')''',
    solution=r'''class Guard:
    def __init__(self, target, readable=(), writable=()):
        for name in list(readable) + list(writable):
            if name.startswith("_"):
                raise ValueError("a name that starts with an underscore cannot be exposed")
        object.__setattr__(self, "_target", target)
        object.__setattr__(self, "_readable", frozenset(readable) | frozenset(writable))
        object.__setattr__(self, "_writable", frozenset(writable))

    def __getattr__(self, name):
        if name.startswith("_") or name not in self._readable:
            raise AttributeError(name)
        return getattr(self._target, name)

    def __setattr__(self, name, value):
        if name.startswith("_") or name not in self._writable:
            raise AttributeError(name)
        setattr(self._target, name, value)

    def __delattr__(self, name):
        raise AttributeError(name)''',
    explanation=r'''`__getattr__` runs only when normal lookup **fails**, so the guard's own fields (`_target`, `_readable`, `_writable`) are found normally and never go through it, and every other name is forwarded only if it is on the list. `__setattr__` runs on **every** assignment, so the guard writes to the target itself and never stores the value on the guard (the `vars(g3)` test). The constructor uses `object.__setattr__` to set its own fields, because the guard's `__setattr__` would refuse them.

This is the Proxy pattern used for **protection**. It is real enforcement only against code that goes through the guard: anyone who holds `acc` directly can still read `_pin`, which is why Python's answer to "does it have private?" is "by convention, or by a proxy like this".''',
    hints=[
        r'''Set the guard's own fields with `object.__setattr__` so your own `__setattr__` does not refuse them.''',
        r'''`__getattr__` is only called for names that are not found normally; refuse underscores and unlisted names.''',
        r'''`__setattr__` must write to the target, not to `self`.''',
    ],
),
P(
    slug='access-cached-area', title='Properties: A Cached Value That Stays Correct', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a box whose area is computed once and cached, and thrown away exactly when a side changes.',
    related=[
        {'slug': 'lld-hit-counter', 'why': 'Also state that must stay consistent when inputs change.'},
        {'slug': 'oop-rectangle-basics', 'why': 'Also a rectangle class.'},
    ],
    statement=r'''Properties let you hide **how** a value is produced: stored, computed, or cached. Build a box with a cached area.

- `Box(width, height)`: both are whole numbers of at least 1 (a `bool` is not accepted), otherwise `ValueError`.
- `width` and `height` are properties with the same rule on assignment. A refused value leaves the box unchanged.
- `area` is a read-only property equal to `width * height`. It is computed **only when needed and only once** for the same sides: reading it again does not compute again.
- `computations` is a read-only property: how many times the area has actually been computed so far (0 for a new box).
- Assigning a **different** value to a side makes the cached area stale, so the next read computes again. Assigning the **same** value does not.
- `scale(k)` (`k` a whole number of at least 1, otherwise `ValueError`) multiplies both sides by `k` and returns `None`; the area is recomputed on the next read (once, even though two sides changed).

**Examples**

```python
b = Box(2, 3)
b.area             # 6, computations == 1
b.area             # 6, computations is still 1
b.width = 4
b.area             # 12, computations == 2
```''',
    starter=r'''class Box:
    def __init__(self, width, height):
        ...

    @property
    def width(self):
        ...

    @width.setter
    def width(self, value):
        ...

    @property
    def height(self):
        ...

    @height.setter
    def height(self, value):
        ...

    @property
    def area(self):
        ...

    @property
    def computations(self):
        ...

    def scale(self, k):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

b = Box(2, 3)
assert b.width == 2 and b.height == 3 and b.computations == 0
assert b.area == 6 and b.computations == 1
assert b.area == 6 and b.area == 6 and b.computations == 1
b.width = 4
assert b.computations == 1
assert b.area == 12 and b.computations == 2
b.width = 4
assert b.area == 12 and b.computations == 2
b.height = 5
assert b.area == 20 and b.computations == 3
b.height = 5
assert b.area == 20 and b.computations == 3
assert b.scale(2) is None and b.width == 8 and b.height == 10
assert b.computations == 3
assert b.area == 80 and b.computations == 4
assert b.area == 80 and b.computations == 4
c = Box(1, 1)
assert c.computations == 0
c.width = 2
assert c.computations == 0
assert c.area == 2 and c.computations == 1
assert raises(ValueError, setattr, c, 'width', 0) and raises(ValueError, setattr, c, 'width', -1) and raises(ValueError, setattr, c, 'width', 1.5) and raises(ValueError, setattr, c, 'width', True)
assert raises(ValueError, setattr, c, 'height', 0) and raises(ValueError, setattr, c, 'height', "2")
assert c.width == 2 and c.height == 1 and c.area == 2 and c.computations == 1
assert raises(ValueError, Box, 0, 1) and raises(ValueError, Box, 1, 0) and raises(ValueError, Box, 1.5, 1) and raises(ValueError, Box, 1, True)
assert raises(ValueError, c.scale, 0) and raises(ValueError, c.scale, -2) and raises(ValueError, c.scale, 1.5) and raises(ValueError, c.scale, True)
assert c.width == 2 and c.height == 1 and c.area == 2 and c.computations == 1
assert raises(AttributeError, setattr, c, 'area', 5) and raises(AttributeError, setattr, c, 'computations', 5)
d = Box(3, 3)
d.scale(1)
assert d.area == 9 and d.computations == 1
d.scale(1)
assert d.area == 9 and d.computations == 2
e, f = Box(2, 2), Box(5, 5)
assert e.area == 4 and f.area == 25 and e.computations == 1 and f.computations == 1''',
    solution=r'''class Box:
    def __init__(self, width, height):
        self._width = self._checked(width)
        self._height = self._checked(height)
        self._area = None
        self._computations = 0

    @staticmethod
    def _checked(value):
        if type(value) is not int or value < 1:
            raise ValueError("a side must be a whole number of at least 1")
        return value

    @property
    def width(self):
        return self._width

    @width.setter
    def width(self, value):
        value = self._checked(value)
        if value != self._width:
            self._width = value
            self._area = None

    @property
    def height(self):
        return self._height

    @height.setter
    def height(self, value):
        value = self._checked(value)
        if value != self._height:
            self._height = value
            self._area = None

    @property
    def area(self):
        if self._area is None:
            self._area = self._width * self._height
            self._computations += 1
        return self._area

    @property
    def computations(self):
        return self._computations

    def scale(self, k):
        if type(k) is not int or k < 1:
            raise ValueError("k must be a whole number of at least 1")
        self._width *= k
        self._height *= k
        self._area = None''',
    explanation=r'''The cache is the private `_area`: `None` means "not computed yet or stale". The **only** places that change a side set it back to `None`, and the only place that fills it is the `area` getter, so the value can never be stale. Callers cannot tell whether `area` is stored, computed or cached, and that freedom to change the inside is exactly what a property buys you.

Both setters first validate, then compare with `!=`, so a refused value changes nothing and assigning the same value does not throw away a good cache. `scale` clears the cache once, whatever the number of sides it changed.''',
    hints=[
        r'''Keep `_area = None` for "stale"; compute and store it in the `area` getter.''',
        r'''In each setter, validate first, and clear the cache only when the value really changes.''',
        r'''Count a computation only inside the getter's `if self._area is None:` branch.''',
    ],
),
]
