# LLD 29.2 (Properties, defensive copies, immutability): a thermostat with a validating property, a roster that copies deeply in and out, and an immutable settings mapping that changes by copying.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-29-02-properties-defensive-copies-immutability.py
LECTURE = 'lld/29-oop-pillar-1-encapsulation/02-properties-defensive-copies-immutability/README.md'

PROBLEMS = [
P(
    slug='prop-thermostat', title='Properties: A Thermostat That Validates and Derives', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Use properties for three jobs: a setter that validates (and is used by the constructor), a read-only value, and values computed from others so they cannot go out of sync.',
    related=[
        {'slug': 'strict-percentage', 'why': 'A validating setter in its smallest form.'},
        {'slug': 'oop-wallet-encapsulation', 'why': 'State that only methods may change.'},
    ],
    statement=r'''Write the class `Thermostat` using properties.

- `Thermostat(target=21.0)` sets the target **through the `target` setter**, so the constructor and a later assignment follow the same rules.
- `target` is readable and writable. A new value must be an `int` or `float` (a `bool` is not allowed), else `TypeError`. It must be from `10` to `30` inclusive and a multiple of `0.5` (`21`, `21.5` are fine; `21.3` is not), else `ValueError`. The stored value is always a `float`. A rejected assignment leaves the old target in place.
- `current` is **read-only** and is `None` until a reading arrives. `sense(reading)` stores a reading: an `int` or `float` (no `bool`, else `TypeError`) from `-50` to `60` (else `ValueError`), stored as a `float`. It returns `None`.
- `delta` is **computed**: `target - current`, or `None` while there is no reading.
- `status` is **computed**: `"unknown"` while there is no reading; otherwise `"heating"` when `delta > 0.5`, `"cooling"` when `delta < -0.5`, else `"idle"`.
- Assigning to `current`, `delta` or `status` raises `AttributeError`.
- `repr(t)` is `Thermostat(target=21.5)`.

**Examples**

```python
t = Thermostat(21.5)
t.sense(20)
t.delta, t.status        # (1.5, 'heating')
t.target = 19            # now t.status is 'cooling'
```''',
    starter=r'''class Thermostat:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

t = Thermostat()
assert t.target == 21.0 and type(t.target) is float
assert t.current is None and t.delta is None and t.status == "unknown"
t.target = 21
assert t.target == 21.0 and type(t.target) is float
t.target = 21.5
assert t.target == 21.5
assert t.sense(20) is None and t.current == 20.0 and type(t.current) is float
assert t.delta == 1.5 and t.status == "heating"
t.sense(21.0)
assert t.delta == 0.5 and t.status == "idle"
t.sense(22.0)
assert t.delta == -0.5 and t.status == "idle"
t.sense(22.5)
assert t.delta == -1.0 and t.status == "cooling"
t.sense(21.5)
assert t.delta == 0.0 and t.status == "idle"
t.target = 19
assert t.delta == -2.5 and t.status == "cooling"
t.target = 25.5
assert t.delta == 4.0 and t.status == "heating"
assert Thermostat(10).target == 10.0 and Thermostat(30).target == 30.0 and Thermostat(10.5).target == 10.5 and Thermostat(29.5).target == 29.5
assert Thermostat(15).target == 15.0
for bad in (9.5, 9, 30.5, 31, 21.3, 21.25, 10.1, -5, 100):
    assert raises(ValueError, Thermostat, bad), bad
for bad in ("21", None, True, [21], False):
    assert raises(TypeError, Thermostat, bad), bad
t2 = Thermostat(22.5)
assert raises(ValueError, setattr, t2, "target", 40) and t2.target == 22.5
assert raises(TypeError, setattr, t2, "target", "hot") and t2.target == 22.5
assert raises(ValueError, setattr, t2, "target", 21.3) and t2.target == 22.5
for name in ("current", "delta", "status"):
    assert raises(AttributeError, setattr, t2, name, 1), name
assert t2.current is None
t3 = Thermostat(20)
for bad in (-50.5, 60.5, 100, -100):
    assert raises(ValueError, t3.sense, bad), bad
for bad in ("20", None, True, [1]):
    assert raises(TypeError, t3.sense, bad), bad
assert t3.current is None and t3.status == "unknown"
t3.sense(-50)
assert t3.current == -50.0
t3.sense(60)
assert t3.current == 60.0 and t3.status == "cooling"
t4 = Thermostat(18.5)
t4.sense(18.5)
assert repr(t4) == "Thermostat(target=18.5)" and repr(Thermostat()) == "Thermostat(target=21.0)"
a, b = Thermostat(20), Thermostat(25)
a.sense(10)
assert b.current is None and b.status == "unknown" and a.status == "heating"''',
    solution=r'''def _number(value, name):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{name} must be a number")
    return float(value)


class Thermostat:
    def __init__(self, target=21.0):
        self._current = None
        self.target = target

    @property
    def target(self):
        return self._target

    @target.setter
    def target(self, value):
        number = _number(value, "target")
        if not 10 <= number <= 30 or number * 2 != int(number * 2):
            raise ValueError("target must be from 10 to 30 in steps of 0.5")
        self._target = number

    @property
    def current(self):
        return self._current

    def sense(self, reading):
        number = _number(reading, "reading")
        if not -50 <= number <= 60:
            raise ValueError("reading must be from -50 to 60")
        self._current = number

    @property
    def delta(self):
        if self._current is None:
            return None
        return self._target - self._current

    @property
    def status(self):
        delta = self.delta
        if delta is None:
            return "unknown"
        if delta > 0.5:
            return "heating"
        if delta < -0.5:
            return "cooling"
        return "idle"

    def __repr__(self):
        return f"Thermostat(target={self._target})"''',
    explanation=r'''A property lets callers keep writing `t.target = 19` while the class runs code underneath. Three jobs show up. **Validation**: the setter checks type, range and the half-degree step, and stores the number only when every check passes, so a rejected assignment leaves the old target (the tests check this after each failure). Because `__init__` assigns through `self.target`, the constructor cannot build an invalid thermostat either: one rule, one place.

**Read-only**: `current` has a getter and no setter, so only `sense()` can change it, and it also converts to `float` and checks the range. **Derived**: `delta` and `status` are computed on every read from `target` and `current`, so they can never be out of date; storing a `status` field would invite the two to disagree. Two details: `bool` is a subclass of `int`, so it is rejected explicitly, and the step check `number * 2 == int(number * 2)` is exact because every multiple of 0.5 is exactly representable in binary floating point (21.3 is not, which is why it fails).''',
    hints=[
        r'''Assign `self.target = target` in `__init__` so the setter is used, and keep the stored value in `_target`.''',
        r'''A property without a setter is read-only; give `current`, `delta` and `status` getters only.''',
        r'''Compute `delta` and `status` from `_target` and `_current` each time they are read; do not store them.''',
    ],
),
P(
    slug='copy-defensive-roster', title='Defensive Copies: A Roster That Owns Its Members', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Members are dicts with a nested list. Copy them on the way in and on the way out so that nothing outside the roster can reach what is inside.',
    related=[
        {'slug': 'order-with-lines', 'why': 'Exposing a collection without exposing the list.'},
        {'slug': 'objects-separate-carts', 'why': 'Two objects must not share one list.'},
    ],
    statement=r'''Write the class `Roster`. A **member** is a dict with the keys `"name"` and `"role"` (both non-blank `str`) and an optional `"tags"` (a `list` of non-blank `str`).

- `Roster()` starts empty. `add(member)` stores a member and returns `None`:
  - a non-dict is a `TypeError`;
  - unknown keys, missing `name` or `role`, a blank or non-string value, a `tags` that is not a list of non-blank strings, or a name already in the roster, are each a `ValueError`;
  - `name` and `role` are stored after `strip()`; a missing `tags` becomes `[]`; each tag is stored after `strip()`.
- The roster keeps **its own copy** of what it was given: changing the dict (or its `tags` list) afterwards must not change the roster.
- `members` is a read-only property returning a **new list of new dicts** (each with its own `tags` list), in the order added. Changing what you get back never changes the roster.
- `get(name)` returns a copy of one member, or raises `KeyError` for an unknown name. `by_role(role)` returns a new list of copies of the members with that role (compared after `strip()`), in order.
- `tag(name, tag)` adds a tag (non-blank `str`, stored stripped) to a member **inside** the roster, unless the member already has it. It returns `None`; an unknown name raises `KeyError`; a bad tag raises `ValueError`.
- `len(roster)` is the number of members.

**Examples**

```python
r = Roster()
m = {"name": "Ann", "role": "dev", "tags": ["a"]}
r.add(m)
m["tags"].append("sneaky")
r.get("Ann")        # {'name': 'Ann', 'role': 'dev', 'tags': ['a']}
```''',
    starter=r'''class Roster:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

r = Roster()
m = {"name": "Ann", "role": "dev", "tags": ["a"]}
assert r.add(m) is None
m["tags"].append("sneaky")
m["role"] = "ceo"
m["name"] = "Zed"
assert r.get("Ann") == {"name": "Ann", "role": "dev", "tags": ["a"]} and len(r) == 1
out = r.get("Ann")
out["tags"].append("x")
out["role"] = "boss"
assert r.get("Ann") == {"name": "Ann", "role": "dev", "tags": ["a"]}
r.add({"name": " Raj ", "role": " ops "})
assert r.get("Raj") == {"name": "Raj", "role": "ops", "tags": []}
r.add({"name": "Lu", "role": "dev", "tags": [" b ", "c"]})
assert r.get("Lu")["tags"] == ["b", "c"]
assert len(r) == 3
listing = r.members
assert listing == [{"name": "Ann", "role": "dev", "tags": ["a"]}, {"name": "Raj", "role": "ops", "tags": []}, {"name": "Lu", "role": "dev", "tags": ["b", "c"]}]
listing.append({"name": "Fake", "role": "x", "tags": []})
listing[0]["tags"].append("hack")
listing[1]["name"] = "Changed"
listing.pop(2)
assert len(r) == 3 and r.members[0]["tags"] == ["a"] and r.members[1]["name"] == "Raj" and len(r.members) == 3
assert r.members is not r.members and r.members[0] is not r.members[0] and r.members[0]["tags"] is not r.members[0]["tags"]
assert raises(AttributeError, setattr, r, "members", [])
devs = r.by_role("dev")
assert [d["name"] for d in devs] == ["Ann", "Lu"] and r.by_role(" ops ") == [{"name": "Raj", "role": "ops", "tags": []}]
assert r.by_role("DEV") == [] and r.by_role("de") == []
devs[0]["tags"].append("hack")
devs.clear()
assert r.get("Ann")["tags"] == ["a"] and len(r.by_role("dev")) == 2 and r.by_role("nobody") == []
assert r.tag("Raj", "oncall") is None and r.get("Raj")["tags"] == ["oncall"]
r.tag("Raj", " oncall ")
r.tag("Raj", "lead")
assert r.get("Raj")["tags"] == ["oncall", "lead"] and r.get("Ann")["tags"] == ["a"]
assert raises(KeyError, r.get, "Nobody") and raises(KeyError, r.tag, "Nobody", "x") and raises(KeyError, r.get, "ann")
for bad in ("", "  ", 5, None):
    assert raises(ValueError, r.tag, "Raj", bad), bad
assert r.get("Raj")["tags"] == ["oncall", "lead"]
for bad in ([], "Ann", None, ("name", "Ann"), 5):
    assert raises(TypeError, Roster().add, bad), bad
base = {"name": "Q", "role": "r"}
for bad in ({"name": "Q"}, {"role": "r"}, {}, {**base, "extra": 1}, {"name": "", "role": "r"}, {"name": "Q", "role": "  "},
            {"name": 5, "role": "r"}, {"name": "Q", "role": None}, {**base, "tags": "abc"}, {**base, "tags": ("a",)},
            {**base, "tags": [""]}, {**base, "tags": ["ok", 5]}, {**base, "tags": None}, {**base, "tags": [["a"]]}):
    assert raises(ValueError, Roster().add, bad), bad
dup = Roster()
dup.add({"name": "Ann", "role": "dev"})
assert raises(ValueError, dup.add, {"name": " Ann ", "role": "ops"}) and len(dup) == 1
dup.add({"name": "ann", "role": "ops"})
assert len(dup) == 2 and Roster().members == [] and len(Roster()) == 0
assert Roster().add({"name": "Z", "role": "r", "tags": []}) is None''',
    solution=r'''import copy


def _text(value):
    if not isinstance(value, str) or not value.strip():
        raise ValueError("expected a non-blank string")
    return value.strip()


class Roster:
    def __init__(self):
        self._members = []

    def add(self, member):
        if not isinstance(member, dict):
            raise TypeError("a member must be a dict")
        if not set(member) <= {"name", "role", "tags"} or "name" not in member or "role" not in member:
            raise ValueError("a member needs name and role, and may have tags")
        name, role = _text(member["name"]), _text(member["role"])
        tags = member.get("tags", [])
        if not isinstance(tags, list):
            raise ValueError("tags must be a list")
        tags = [_text(tag) for tag in tags]
        if any(m["name"] == name for m in self._members):
            raise ValueError("that name is already in the roster")
        self._members.append({"name": name, "role": role, "tags": tags})

    @property
    def members(self):
        return copy.deepcopy(self._members)

    def _find(self, name):
        for member in self._members:
            if member["name"] == name:
                return member
        raise KeyError(name)

    def get(self, name):
        return copy.deepcopy(self._find(name))

    def by_role(self, role):
        role = role.strip()
        return [copy.deepcopy(m) for m in self._members if m["role"] == role]

    def tag(self, name, tag):
        member = self._find(name)
        tag = _text(tag)
        if tag not in member["tags"]:
            member["tags"].append(tag)

    def __len__(self):
        return len(self._members)''',
    explanation=r'''A "defensive copy" has to happen at **both doors**. On the way in, `add` builds a brand-new dict and a brand-new `tags` list from the argument (the comprehension creates the list), so the caller's later `m["tags"].append("sneaky")` reaches nothing. On the way out, `members`, `get` and `by_role` return deep copies, so editing the result reaches nothing either. A shallow `list(self._members)` or `dict(member)` would still share the inner `tags` list, which is exactly the leak the lesson's `Playlist` example warns about: the tests edit `["tags"]` of a returned member to prove it.

`tag()` is the only door that changes a stored member, so rules such as "no duplicate tag" live in one place. `_find` returns the stored dict (for `tag`) but `get` copies it before returning it. Validation happens before anything is appended, so a failed `add` leaves the roster as it was.''',
    hints=[
        r'''On the way in, build a new dict and a new list from the argument; never store the caller's objects.''',
        r'''On the way out, use `copy.deepcopy`, because a member holds a list and a shallow copy would share it.''',
        r'''Keep one private `_find(name)` that returns the stored member; `get` copies it, `tag` changes it.''',
    ],
),
P(
    slug='immut-settings-mapping', title='Immutability: A Settings Mapping That Changes by Copying', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a read-only mapping value object: it copies its input, refuses every kind of in-place change, is equal and hashable by content, and offers with_value and without that return new objects.',
    related=[
        {'slug': 'immutable-client-options', 'why': 'The same copy-with-change idea with fixed fields.'},
        {'slug': 'equality-immutable-coordinate', 'why': 'Equality and hash for an immutable value.'},
    ],
    statement=r'''Write the class `Settings`, an **immutable** mapping from names to values.

- `Settings(values=None)`: `values` is `None` or a `dict`; anything else is a `TypeError`. Every key must be a `str` (else `TypeError`) that is not blank (else `ValueError`). Every value must be **hashable** (else `TypeError`), so a list or a dict as a value is refused. The settings keep their **own copy**: changing the original dict later changes nothing.
- It reads like a dict: `s["a"]`, `len(s)`, `"a" in s`, iteration over the keys in insertion order, `s.get("a", default)`, `s.items()`, `s.keys()`, `s.values()`. A missing key raises `KeyError`.
- It cannot change: `s["a"] = 1` and `del s["a"]` raise `TypeError`; setting any attribute raises `AttributeError`.
- `s.as_dict()` returns a **new** `dict` each time.
- `s.with_value(key, value)` returns a **new** `Settings` with the key set (a new key goes to the end; an existing key keeps its place). `s.without(key)` returns a new `Settings` without the key (`KeyError` if it is not there). The original never changes. The same key and value rules apply.
- Equality is by content and ignores order: `Settings({"a": 1, "b": 2}) == Settings({"b": 2, "a": 1})`. A `Settings` is **never** equal to a plain `dict`. Equal settings have equal hashes, so they work in a `set` and as dict keys.
- `repr(s)` is `Settings({'a': 1})`.

**Examples**

```python
s = Settings({"theme": "dark"})
t = s.with_value("size", 12)
s.as_dict(), t.as_dict()     # ({'theme': 'dark'}, {'theme': 'dark', 'size': 12})
```''',
    starter=r'''class Settings:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

src = {"theme": "dark", "size": 12}
s = Settings(src)
src["theme"] = "light"
src["extra"] = 1
assert s["theme"] == "dark" and len(s) == 2 and "extra" not in s
assert s["size"] == 12 and "size" in s and "nope" not in s and s.get("nope") is None and s.get("nope", 5) == 5 and s.get("size", 5) == 12
assert list(s) == ["theme", "size"] and list(s.keys()) == ["theme", "size"] and list(s.values()) == ["dark", 12] and list(s.items()) == [("theme", "dark"), ("size", 12)]
assert raises(KeyError, s.__getitem__, "nope")
assert len(Settings()) == 0 and len(Settings({})) == 0 and Settings().as_dict() == {}
def setitem(obj, key, value):
    obj[key] = value
def delitem(obj, key):
    del obj[key]
assert raises(TypeError, setitem, s, "theme", "x") and raises(TypeError, setitem, s, "new", 1) and raises(TypeError, delitem, s, "theme")
assert raises(AttributeError, setattr, s, "theme", "x") and raises(AttributeError, setattr, s, "extra", 1) and raises(AttributeError, setattr, s, "_data", {})
assert s["theme"] == "dark"
d = s.as_dict()
assert d == {"theme": "dark", "size": 12} and d is not s.as_dict()
d["theme"] = "hack"
d["new"] = 1
assert s["theme"] == "dark" and "new" not in s and s.as_dict() == {"theme": "dark", "size": 12}
t = s.with_value("size", 14)
assert t.as_dict() == {"theme": "dark", "size": 14} and s["size"] == 12 and t is not s
u = s.with_value("lang", "en")
assert u.as_dict() == {"theme": "dark", "size": 12, "lang": "en"} and list(u) == ["theme", "size", "lang"] and len(s) == 2
v = s.with_value("theme", "light")
assert list(v) == ["theme", "size"] and v["theme"] == "light"
w = s.without("theme")
assert w.as_dict() == {"size": 12} and len(s) == 2 and w is not s
assert raises(KeyError, s.without, "nope")
assert Settings({"a": 1, "b": 2}) == Settings({"b": 2, "a": 1}) and Settings({"a": 1}) != Settings({"a": 2}) and Settings({"a": 1}) != Settings({"a": 1, "b": 2})
assert hash(Settings({"a": 1, "b": 2})) == hash(Settings({"b": 2, "a": 1}))
assert Settings({"a": 1}) != {"a": 1} and not (Settings({"a": 1}) == {"a": 1}) and {"a": 1} != Settings({"a": 1}) and Settings() != {} and Settings({"a": 1}) != "a"
assert len({Settings({"a": 1}), Settings({"a": 1}), Settings({"a": 2})}) == 2
cache = {Settings({"a": 1}): "hit"}
assert cache[Settings({"a": 1})] == "hit"
assert Settings({"a": (1, 2)})["a"] == (1, 2) and Settings({"a": None})["a"] is None and Settings({"a": frozenset({1})}) == Settings({"a": frozenset({1})})
assert repr(Settings({"a": 1})) == "Settings({'a': 1})" and repr(Settings()) == "Settings({})"
for bad in (["a"], "a", 5, [("a", 1)]):
    assert raises(TypeError, Settings, bad), bad
for bad in ({1: "x"}, {None: "x"}, {("a",): 1}):
    assert raises(TypeError, Settings, bad), bad
for bad in ({"": 1}, {"  ": 1}):
    assert raises(ValueError, Settings, bad), bad
for bad in ({"a": [1]}, {"a": {"b": 1}}, {"a": {1, 2}}, {"ok": 1, "a": [1]}):
    assert raises(TypeError, Settings, bad), bad
assert raises(TypeError, s.with_value, 5, 1) and raises(ValueError, s.with_value, " ", 1) and raises(TypeError, s.with_value, "a", [1]) and raises(TypeError, s.with_value, "a", {})
assert len(s) == 2''',
    solution=r'''from collections.abc import Mapping


class Settings(Mapping):
    __slots__ = ("_data",)

    def __init__(self, values=None):
        if values is None:
            values = {}
        if not isinstance(values, dict):
            raise TypeError("values must be a dict or None")
        data = {}
        for key, value in values.items():
            _check(key, value)
            data[key] = value
        object.__setattr__(self, "_data", data)

    def __setattr__(self, name, value):
        raise AttributeError("Settings cannot be changed")

    def __getitem__(self, key):
        return self._data[key]

    def __iter__(self):
        return iter(self._data)

    def __len__(self):
        return len(self._data)

    def as_dict(self):
        return dict(self._data)

    def with_value(self, key, value):
        _check(key, value)
        data = dict(self._data)
        data[key] = value
        return Settings(data)

    def without(self, key):
        data = dict(self._data)
        del data[key]
        return Settings(data)

    def __eq__(self, other):
        if not isinstance(other, Settings):
            return NotImplemented
        return self._data == other._data

    def __hash__(self):
        return hash(frozenset(self._data.items()))

    def __repr__(self):
        return f"Settings({self._data!r})"


def _check(key, value):
    if not isinstance(key, str):
        raise TypeError("keys must be strings")
    if not key.strip():
        raise ValueError("keys must not be blank")
    try:
        hash(value)
    except TypeError:
        raise TypeError("values must be hashable (immutable)") from None''',
    explanation=r'''Immutable means **no door for change**, so every route that could change the object is closed. The input dict is copied (`data[key] = value`), so the caller cannot reach in. `Mapping` provides read access only: it has no `__setitem__` or `__delitem__`, so `s["a"] = 1` raises `TypeError` by itself. `__slots__` plus a raising `__setattr__` stops attribute changes, and `as_dict()` returns a copy so the inner dict is never exposed. Values must be hashable because a list value could still be changed through a shared reference (`s["a"].append(1)`), which would defeat the point.

Change is done by **copying**: `with_value` and `without` copy the data, modify the copy and wrap it in a new `Settings`. Because the object can never change, its hash can never change, which is what makes it safe as a dict key. `__eq__` compares the dicts (dict equality ignores order) and returns `NotImplemented` for anything else; `Mapping` would otherwise make a `Settings` equal to a plain dict, and the tests require it not to be. The hash uses `frozenset` of the items so it is order-free, matching the equality.''',
    hints=[
        r'''Subclass `collections.abc.Mapping` and define `__getitem__`, `__iter__` and `__len__`; you get `get`, `items` and `in` for free.''',
        r'''Copy the dict in `__init__`, never return it, and build `with_value` and `without` from a copy.''',
        r'''Define `__eq__` (with `NotImplemented` for non-`Settings`) and a matching `__hash__` built from `frozenset(items)`.''',
    ],
),
]
