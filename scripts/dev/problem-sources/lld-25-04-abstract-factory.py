# LLD 25.4 (Abstract Factory): a themed family of widgets, a storage family whose parts share a backend, and a guard against mixing families.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-04-abstract-factory.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/04-abstract-factory/README.md'

PROBLEMS = [
P(
    slug='abstract-factory-themes', title='Abstract Factory: Light and Dark Widget Families', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build two factories that each make a matching button and window, and a screen builder that works with any factory.',
    related=[
        {'slug': 'lld-notification-factory', 'why': 'A single factory to compare with.'},
        {'slug': 'lld-payment-adapters', 'why': 'Also a family behind one contract.'},
    ],
    statement=r'''An **abstract factory** makes a whole family of related objects, so they always match.

`ThemeFactory` is abstract (`ThemeFactory()` raises `TypeError`) with two abstract methods: `make_button(label)` and `make_window(title)`. Both products have a `theme` attribute (the factory's theme name) and a `render()` method returning a string.

| factory | theme | button renders as | window renders as |
|---|---|---|---|
| `LightFactory` | `"light"` | `[ label ]` | `+ title +` |
| `DarkFactory` | `"dark"` | `< label >` | `# title #` |

`build_screen(factory, title, label)` returns `window.render() + " " + button.render()` using **only** the factory it is given. `factory` must be a `ThemeFactory` and `title` and `label` non-empty strings, otherwise `ValueError`.

**Examples**

```python
build_screen(LightFactory(), "Home", "OK")   # '+ Home + [ OK ]'
build_screen(DarkFactory(), "Home", "OK")    # '# Home # < OK >'
```''',
    starter=r'''class ThemeFactory:
    ...


class LightFactory(ThemeFactory):
    ...


class DarkFactory(ThemeFactory):
    ...


def build_screen(factory, title, label):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, ThemeFactory)
assert build_screen(LightFactory(), "Home", "OK") == "+ Home + [ OK ]"
assert build_screen(DarkFactory(), "Home", "OK") == "# Home # < OK >"
assert build_screen(DarkFactory(), "A b", "Go on") == "# A b # < Go on >"
lf, df = LightFactory(), DarkFactory()
b, w = lf.make_button("x"), lf.make_window("y")
assert b.theme == "light" and w.theme == "light" and b.render() == "[ x ]" and w.render() == "+ y +"
b, w = df.make_button("x"), df.make_window("y")
assert b.theme == "dark" and w.theme == "dark" and b.render() == "< x >" and w.render() == "# y #"
assert lf.make_button("a") is not lf.make_button("a")
assert issubclass(LightFactory, ThemeFactory) and issubclass(DarkFactory, ThemeFactory)
class SepiaButton:
    theme = "sepia"

    def __init__(self, label):
        self.label = label

    def render(self):
        return "~" + self.label + "~"
class SepiaWindow:
    theme = "sepia"

    def __init__(self, title):
        self.title = title

    def render(self):
        return "=" + self.title + "="
class SepiaFactory(ThemeFactory):
    def make_button(self, label):
        return SepiaButton(label)

    def make_window(self, title):
        return SepiaWindow(title)
assert build_screen(SepiaFactory(), "T", "L") == "=T= ~L~"
class Half(ThemeFactory):
    def make_button(self, label):
        return SepiaButton(label)
assert raises(TypeError, Half)
class Half2(ThemeFactory):
    def make_window(self, title):
        return SepiaWindow(title)
assert raises(TypeError, Half2)
for bad in (None, "light", LightFactory, object(), 5):
    assert raises(ValueError, build_screen, bad, "t", "l"), bad
for bad in ("", None, 5, ["a"]):
    assert raises(ValueError, build_screen, lf, bad, "l") and raises(ValueError, build_screen, lf, "t", bad), bad
log = []
class Spy(ThemeFactory):
    def make_button(self, label):
        log.append(("button", label))
        return SepiaButton(label)

    def make_window(self, title):
        log.append(("window", title))
        return SepiaWindow(title)
build_screen(Spy(), "T", "L")
assert sorted(log) == [("button", "L"), ("window", "T")]''',
    solution=r'''from abc import ABC, abstractmethod


class ThemeFactory(ABC):
    @abstractmethod
    def make_button(self, label):
        """Return a button in this theme."""

    @abstractmethod
    def make_window(self, title):
        """Return a window in this theme."""


class _Widget:
    theme = ""
    left = ""
    right = ""

    def __init__(self, text):
        self.text = text

    def render(self):
        return self.left + self.text + self.right


class _LightButton(_Widget):
    theme, left, right = "light", "[ ", " ]"


class _LightWindow(_Widget):
    theme, left, right = "light", "+ ", " +"


class _DarkButton(_Widget):
    theme, left, right = "dark", "< ", " >"


class _DarkWindow(_Widget):
    theme, left, right = "dark", "# ", " #"


class LightFactory(ThemeFactory):
    def make_button(self, label):
        return _LightButton(label)

    def make_window(self, title):
        return _LightWindow(title)


class DarkFactory(ThemeFactory):
    def make_button(self, label):
        return _DarkButton(label)

    def make_window(self, title):
        return _DarkWindow(title)


def build_screen(factory, title, label):
    if not isinstance(factory, ThemeFactory):
        raise ValueError("factory must be a ThemeFactory")
    for text in (title, label):
        if type(text) is not str or not text:
            raise ValueError("title and label must be non-empty strings")
    window = factory.make_window(title)
    button = factory.make_button(label)
    return window.render() + " " + button.render()''',
    explanation=r'''The point of the pattern is in `build_screen`: it never names `Light` or `Dark`. It asks **one factory** for the window and the button, so they always come from the same family and cannot clash (no dark window with a light button). Switching theme means passing a different factory, not editing the screen code.

The `Sepia` family in the tests shows the benefit and the cost together: a new **family** is one new factory plus its products and touches nothing else, but a new **product type** (say `make_menu`) would force a change to every factory. That cost is the answer to "when would you not use it?".''',
    hints=[
        r'''Use `ABC` with two abstract methods; each concrete factory returns its own product classes.''',
        r'''Products can share one small base class that renders `left + text + right`.''',
        r'''`build_screen` only calls `make_window` and `make_button` on the factory it receives.''',
    ],
),
P(
    slug='abstract-factory-storage-family', title='Abstract Factory: A Writer and Reader That Belong Together', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write two storage families whose writer and reader share one backend, so a reader always sees what its own family wrote.',
    related=[
        {'slug': 'lld-payment-adapters', 'why': 'Also several implementations behind one contract.'},
        {'slug': 'lld-testable-order-service', 'why': 'Also swaps a real part for a test one.'},
    ],
    statement=r'''Parts of a family must **work together**. Write storage families whose writer and reader share one backend.

`StorageFactory` is abstract (`StorageFactory()` raises `TypeError`) with abstract `make_writer()` and `make_reader()`, and a `family` attribute (string). Two concrete factories:

- `MemoryStorage()` (`family = "memory"`): keeps values in a dict.
- `LineStorage()` (`family = "lines"`): keeps the text lines `"key=value"` in a list, and reads by scanning for the **last** line with that key.

Every writer and reader a factory makes uses **that factory instance's own** backend: a reader sees what writers of the same factory instance wrote, and nothing from another instance.

- `writer.write(key, value)`: `key` and `value` must be strings; `key` must be non-empty and contain no `"="` or newline, and `value` no newline (`ValueError`). A later write to the same key replaces the earlier one.
- `reader.read(key, default=None)`: the latest value, or `default` if the key was never written.
- `writer.family` and `reader.family` equal the factory's `family`.

**Examples**

```python
s = MemoryStorage()
s.make_writer().write("a", "1")
s.make_reader().read("a")                 # '1'
MemoryStorage().make_reader().read("a")   # None  (another instance, another backend)
```''',
    starter=r'''class StorageFactory:
    ...


class MemoryStorage(StorageFactory):
    ...


class LineStorage(StorageFactory):
    ...''',
    tests=r'''def raises(error, call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, StorageFactory)
for cls, fam in ((MemoryStorage, "memory"), (LineStorage, "lines")):
    s = cls()
    assert s.family == fam and issubclass(cls, StorageFactory)
    w, r = s.make_writer(), s.make_reader()
    assert w.family == fam and r.family == fam
    assert r.read("a") is None and r.read("a", "dflt") == "dflt"
    w.write("a", "1")
    assert r.read("a") == "1" and s.make_reader().read("a") == "1"
    w.write("a", "2")
    assert r.read("a") == "2"
    s.make_writer().write("b", "x y")
    assert r.read("b") == "x y" and r.read("a") == "2"
    w.write("e", "")
    assert r.read("e") == "" and r.read("e", "d") == ""
    w.write("a", "")
    assert r.read("a") == ""
    other = cls()
    assert other.make_reader().read("b") is None and other.make_reader().read("b", 0) == 0
    other.make_writer().write("b", "other")
    assert r.read("b") == "x y" and other.make_reader().read("b") == "other"
    assert s.make_writer() is not s.make_writer() and s.make_reader() is not s.make_reader()
    for bad_key in ("", "a=b", "a\nb", 5, None, ["a"]):
        assert raises(ValueError, w.write, bad_key, "v"), bad_key
    for bad_val in ("a\nb", 5, None, ["a"]):
        assert raises(ValueError, w.write, "k", bad_val), bad_val
    assert r.read("k") is None
    w.write("a=b".replace("=", "-"), "dash-key")
    assert r.read("a-b") == "dash-key"
    w.write("v", "has=equals")
    assert r.read("v") == "has=equals"
    w.write("k1", "v1")
    w.write("k10", "v10")
    assert r.read("k1") == "v1" and r.read("k10") == "v10" and r.read("k") is None
    w.write(" sp ", "pad")
    assert r.read(" sp ") == "pad" and r.read("sp") is None
m, l = MemoryStorage(), LineStorage()
m.make_writer().write("same", "m")
assert l.make_reader().read("same") is None
class Half(StorageFactory):
    family = "half"

    def make_writer(self):
        return None
assert raises(TypeError, Half)
class HalfReader(StorageFactory):
    family = "half"

    def make_reader(self):
        return None
assert raises(TypeError, HalfReader)
class Dict2(StorageFactory):
    family = "d2"

    def __init__(self):
        self.data = {}

    def make_writer(self):
        outer = self

        class W:
            family = "d2"

            def write(self, key, value):
                outer.data[key] = value
        return W()

    def make_reader(self):
        outer = self

        class R:
            family = "d2"

            def read(self, key, default=None):
                return outer.data.get(key, default)
        return R()
d2 = Dict2()
d2.make_writer().write("z", "1")
assert d2.make_reader().read("z") == "1"''',
    solution=r'''from abc import ABC, abstractmethod


class StorageFactory(ABC):
    family = ""

    @abstractmethod
    def make_writer(self):
        """Return a writer for this family's backend."""

    @abstractmethod
    def make_reader(self):
        """Return a reader for the same backend."""


def _check(key, value):
    if type(key) is not str or not key or "=" in key or "\n" in key:
        raise ValueError("key must be a non-empty string without '=' or a newline")
    if type(value) is not str or "\n" in value:
        raise ValueError("value must be a string without a newline")


class _Writer:
    def __init__(self, family, put):
        self.family = family
        self._put = put

    def write(self, key, value):
        _check(key, value)
        self._put(key, value)


class _Reader:
    def __init__(self, family, get):
        self.family = family
        self._get = get

    def read(self, key, default=None):
        return self._get(key, default)


class MemoryStorage(StorageFactory):
    family = "memory"

    def __init__(self):
        self._data = {}

    def _put(self, key, value):
        self._data[key] = value

    def _get(self, key, default):
        return self._data.get(key, default)

    def make_writer(self):
        return _Writer(self.family, self._put)

    def make_reader(self):
        return _Reader(self.family, self._get)


class LineStorage(StorageFactory):
    family = "lines"

    def __init__(self):
        self._lines = []

    def _put(self, key, value):
        self._lines.append(key + "=" + value)

    def _get(self, key, default):
        prefix = key + "="
        for line in reversed(self._lines):
            if line.startswith(prefix):
                return line[len(prefix):]
        return default

    def make_writer(self):
        return _Writer(self.family, self._put)

    def make_reader(self):
        return _Reader(self.family, self._get)''',
    explanation=r'''A "family" is more than a naming convention: the writer and the reader of a family must agree on **how data is stored**. Here the agreement is the shared backend, and each factory instance owns exactly one, so the parts it hands out cannot disagree. A reader from `LineStorage` could never be paired with a writer from `MemoryStorage`, because nothing in the design lets you ask for that mix.

The line family shows why the checks live in the shared `_check`: `"="` in a key would make `"a=b=c"` ambiguous, and a newline would split one record into two. Values may contain `"="` because the key ends at the **first** one. The trade-off to name: adding a third part (a `make_deleter`) means touching both factories.''',
    hints=[
        r'''Give each factory instance its own dict or list, and let the writer and reader it creates close over that.''',
        r'''For lines, search from the end so the latest write wins, and match on `key + "="`.''',
        r'''Validate in one shared function so both families reject the same input.''',
    ],
),
P(
    slug='abstract-factory-family-guard', title='Abstract Factory: Refuse to Mix Families', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write the guard that proves all parts of a screen come from one family, and a builder that assembles a screen from a factory.',
    related=[
        {'slug': 'lld-payment-adapters', 'why': 'Also a family of gateways.'},
        {'slug': 'uml-choose-the-relationship', 'why': 'Also about how classes relate.'},
    ],
    statement=r'''The risk an abstract factory removes is **mixing families**. Write the guard that checks for it.

`same_family(*parts)` takes any number of objects, each with a string attribute `family`, and returns that shared family name.

- At least one part is required, otherwise `ValueError`.
- A part without a string `family` raises `ValueError`.
- If the parts do not all have the **same** family, raise `ValueError` whose message lists the families **found**, sorted and separated by `", "` (for example `mixed families: dark, light`).

`Screen(button, window)` (both must have the same family, checked with `same_family`) has a `family` property, and `render()` returns `window.render() + " | " + button.render()`.

**Examples**

```python
same_family(light_button, light_window)    # 'light'
same_family(light_button, dark_window)     # ValueError: mixed families: dark, light
```''',
    starter=r'''def same_family(*parts):
    ...


class Screen:
    def __init__(self, button, window):
        ...

    @property
    def family(self):
        ...

    def render(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Part:
    def __init__(self, family, text="x"):
        self.family = family
        self.text = text

    def render(self):
        return self.text
lb, lw, db, dw = Part("light", "LB"), Part("light", "LW"), Part("dark", "DB"), Part("dark", "DW")
assert same_family(lb) == "light" and same_family(lb, lw) == "light" and same_family(db, dw, Part("dark")) == "dark"
try:
    same_family(lb, dw)
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "mixed families: dark, light"
try:
    same_family(Part("b"), Part("a"), Part("c"), Part("a"))
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "mixed families: a, b, c"
assert raises(ValueError, same_family) and raises(ValueError, same_family, lb, dw) and raises(ValueError, same_family, lb, lw, dw)
class NoFamily:
    pass
class IntFamily:
    family = 5
class NoneFamily:
    family = None
for bad in (NoFamily(), IntFamily(), NoneFamily(), "light", 5, None):
    assert raises(ValueError, same_family, bad), bad
    assert raises(ValueError, same_family, lb, bad), bad
assert raises(ValueError, same_family, Part(""), Part("x")) is True
assert same_family(Part(""), Part("")) == ""
s = Screen(lb, lw)
assert s.family == "light" and s.render() == "LW | LB"
assert Screen(db, dw).render() == "DW | DB" and Screen(db, dw).family == "dark"
assert raises(ValueError, Screen, lb, dw) and raises(ValueError, Screen, db, lw)
assert raises(ValueError, Screen, NoFamily(), lw) and raises(ValueError, Screen, lb, NoFamily())
assert raises(AttributeError, setattr, s, "family", "x")
class Sepia(Part):
    def __init__(self, text):
        super().__init__("sepia", text)
assert Screen(Sepia("b"), Sepia("w")).render() == "w | b" and same_family(Sepia("a"), Sepia("b")) == "sepia"''',
    solution=r'''def same_family(*parts):
    if not parts:
        raise ValueError("at least one part is required")
    found = set()
    for part in parts:
        family = getattr(part, "family", None)
        if type(family) is not str:
            raise ValueError("every part needs a string family")
        found.add(family)
    if len(found) != 1:
        raise ValueError("mixed families: " + ", ".join(sorted(found)))
    return found.pop()


class Screen:
    def __init__(self, button, window):
        self._family = same_family(button, window)
        self._button = button
        self._window = window

    @property
    def family(self):
        return self._family

    def render(self):
        return self._window.render() + " | " + self._button.render()''',
    explanation=r'''If you cannot avoid receiving parts from outside, check at the boundary. `same_family` collects the families into a **set**: one element means consistent, and the sorted set is exactly the information a developer needs in the error message. `Screen` calls it in its constructor, so an inconsistent screen can never exist, which is better than discovering the clash while rendering.

A real abstract factory makes this check unnecessary for anything built from one factory; the guard is for the seams where parts arrive from several places. The trade-off: a string tag is simple but only as good as the discipline of setting it, whereas a factory that is the only way to get the parts makes the mismatch impossible by construction.''',
    hints=[
        r'''Collect the `family` of each part into a set while checking its type.''',
        r'''A set of size 1 is consistent; otherwise join the sorted names into the message.''',
        r'''Call `same_family` first thing in `Screen.__init__`.''',
    ],
),
]
