# LLD 25.9 (Bridge): shapes over any renderer, remote controls over any device, and reports over any output format.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-09-bridge.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/09-bridge/README.md'

PROBLEMS = [
P(
    slug='bridge-shapes-renderers', title='Bridge: Shapes That Draw Through Any Renderer', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write the shape side of a bridge: circles and rectangles that validate their size and draw by calling whatever renderer they hold.',
    related=[
        {'slug': 'lld-shipping-strategies', 'why': 'Strategy, the close cousin of bridge.'},
        {'slug': 'lld-text-decorators', 'why': 'Another way to vary behaviour without subclass-per-combination.'},
    ],
    statement=r'''A **renderer** is any object with two methods: `circle(r)` and `rect(w, h)`, each returning a string. Renderers are written elsewhere (the tests define some); you write the **shape** side.

Write `Shape(renderer)`, `Circle(renderer, r)` and `Rect(renderer, w, h)`, where `Circle` and `Rect` are subclasses of `Shape`.

- The renderer must have callable `circle` and `rect`, else `TypeError`. It is available as `shape.renderer`.
- Sizes (`r`, `w`, `h`) must be an `int` or `float` (not `bool`) greater than 0, else `ValueError`.
- `draw()` calls exactly **one** renderer method with the shape's own numbers (`circle(r)` or `rect(w, h)`) and returns its result.
- `with_renderer(new)` returns a **new shape of the same class and size** that draws through `new`; the old shape is unchanged and still uses its old renderer.
- `scaled(k)` (`k` an `int` or `float`, not `bool`, greater than 0, else `ValueError`) returns a new shape of the same class and renderer with **every size multiplied by `k`**.
- A shape never inspects which renderer it has: a renderer class that did not exist when the shapes were written must work.

**Example**

```python
Circle(SvgRenderer(), 3).draw()                 # whatever SvgRenderer.circle(3) returns
Circle(SvgRenderer(), 3).with_renderer(Ascii())  # the same circle, drawn by Ascii
```''',
    starter=r'''class Shape:
    ...


class Circle(Shape):
    ...


class Rect(Shape):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Svg:
    def circle(self, r):
        return "<circle r=%s>" % r
    def rect(self, w, h):
        return "<rect w=%s h=%s>" % (w, h)

class Ascii:
    def circle(self, r):
        return "(o) r=%s" % r
    def rect(self, w, h):
        return "[] %sx%s" % (w, h)

class Recorder:
    def __init__(self):
        self.calls = []
    def circle(self, r):
        self.calls.append(("circle", r))
        return "c"
    def rect(self, w, h):
        self.calls.append(("rect", w, h))
        return "r"

svg, ascii_ = Svg(), Ascii()
c = Circle(svg, 3)
assert isinstance(c, Shape) and isinstance(Rect(svg, 1, 2), Shape) and c.renderer is svg
assert c.draw() == "<circle r=3>" and Circle(ascii_, 3).draw() == "(o) r=3"
assert Rect(svg, 2, 5).draw() == "<rect w=2 h=5>" and Rect(ascii_, 2.5, 5).draw() == "[] 2.5x5"
rec = Recorder()
assert Circle(rec, 4).draw() == "c" and Rect(rec, 6, 7).draw() == "r"
assert rec.calls == [("circle", 4), ("rect", 6, 7)]
rec.calls.clear()
Circle(rec, 1)
Rect(rec, 1, 1)
assert rec.calls == []
swapped = c.with_renderer(ascii_)
assert type(swapped) is Circle and swapped is not c and swapped.draw() == "(o) r=3" and c.draw() == "<circle r=3>" and c.renderer is svg and swapped.renderer is ascii_
rs = Rect(svg, 2, 5).with_renderer(ascii_)
assert type(rs) is Rect and rs.draw() == "[] 2x5"
class Latex:
    def circle(self, r):
        return "\\circle{%s}" % r
    def rect(self, w, h):
        return "\\rect{%s,%s}" % (w, h)
assert Circle(Latex(), 2).draw() == "\\circle{2}" and Rect(Latex(), 1, 3).draw() == "\\rect{1,3}"
s = Circle(svg, 3).scaled(2)
assert type(s) is Circle and s.draw() == "<circle r=6>" and s.renderer is svg
assert Rect(ascii_, 2, 3).scaled(2).draw() == "[] 4x6" and Rect(ascii_, 2, 3).scaled(0.5).draw() == "[] 1.0x1.5"
orig = Rect(svg, 2, 3)
orig.scaled(10)
assert orig.draw() == "<rect w=2 h=3>"
assert Circle(svg, 2.5).scaled(2).draw() == "<circle r=5.0>"
for bad in (0, -1, True, False, "3", None, 0.0):
    assert raises(ValueError, Circle, svg, bad), bad
    assert raises(ValueError, Rect, svg, bad, 1) and raises(ValueError, Rect, svg, 1, bad), bad
    assert raises(ValueError, c.scaled, bad), bad
for bad in (object(), None, "svg"):
    assert raises(TypeError, Circle, bad, 1) and raises(TypeError, Rect, bad, 1, 1), bad
class OnlyCircle:
    def circle(self, r):
        return ""
class WeirdRect:
    circle = lambda self, r: ""
    rect = 5
assert raises(TypeError, Circle, OnlyCircle(), 1) and raises(TypeError, Rect, OnlyCircle(), 1, 1) and raises(TypeError, Circle, WeirdRect(), 1)
class OnlyRect:
    def rect(self, w, h):
        return ""
assert raises(TypeError, Circle, OnlyRect(), 1) and raises(TypeError, Rect, OnlyRect(), 1, 1)
assert raises(TypeError, c.with_renderer, object())''',
    solution=r'''def _size(value):
    if type(value) not in (int, float) or not value > 0:
        raise ValueError("a size must be a number greater than 0")
    return value


class Shape:
    def __init__(self, renderer):
        if not callable(getattr(renderer, "circle", None)) or not callable(getattr(renderer, "rect", None)):
            raise TypeError("a renderer needs circle and rect methods")
        self.renderer = renderer

    def draw(self):
        raise NotImplementedError

    def with_renderer(self, renderer):
        return self._rebuild(renderer, self._sizes())

    def scaled(self, k):
        k = _size(k)
        return self._rebuild(self.renderer, [s * k for s in self._sizes()])


class Circle(Shape):
    def __init__(self, renderer, r):
        super().__init__(renderer)
        self.r = _size(r)

    def draw(self):
        return self.renderer.circle(self.r)

    def _sizes(self):
        return [self.r]

    def _rebuild(self, renderer, sizes):
        return Circle(renderer, *sizes)


class Rect(Shape):
    def __init__(self, renderer, w, h):
        super().__init__(renderer)
        self.w = _size(w)
        self.h = _size(h)

    def draw(self):
        return self.renderer.rect(self.w, self.h)

    def _sizes(self):
        return [self.w, self.h]

    def _rebuild(self, renderer, sizes):
        return Rect(renderer, *sizes)''',
    explanation=r'''The point of a bridge is that the shape holds a renderer and **only calls its methods**; nothing in `Circle` or `Rect` names `Svg` or `Ascii`. That is why the `Latex` renderer, written after the shapes, works unchanged, and why there is no `SvgCircle` class: two shape classes and N renderers are 2 + N classes, not 2 x N.

`with_renderer` and `scaled` return **new** objects built through the constructors, so the validation runs again and the old shape is never modified. `_rebuild` is the one thing each shape knows about itself; everything else lives once in `Shape`.''',
    hints=[
        r'''Check the renderer once, in `Shape.__init__`, with `callable(getattr(...))` for both methods.''',
        r'''`type(value) in (int, float)` rejects `bool`; then require `value > 0`.''',
        r'''Give each shape a way to list its sizes and to rebuild itself with a new renderer and new sizes.''',
    ],
),
P(
    slug='bridge-remote-devices', title='Bridge: One Remote for Every Device', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a basic remote and an advanced remote with mute that both work with any device that offers power and volume.',
    related=[
        {'slug': 'lld-shipping-strategies', 'why': 'Strategy, the close cousin of bridge.'},
        {'slug': 'uml-choose-the-relationship', 'why': 'The has-a link between the two sides.'},
    ],
    statement=r'''A **device** is any object with: `is_on()`, `power(on)` (turn on or off), `volume()`, `set_volume(v)` and an attribute `max_volume`. Devices are written elsewhere (the tests define a TV and a radio with different limits); you write the **remote** side.

Write `Remote(device)` and `AdvancedRemote(Remote)`:

- The device must have those members (else `TypeError`).
- `Remote.toggle_power()` turns an on device off and an off device on, and returns the new state (`True` for on).
- `Remote.volume_up(step=1)` and `volume_down(step=1)` change the volume by `step`, **clamped** to `0 .. device.max_volume`, call `device.set_volume` with the new value and return it. `step` must be an `int` of at least 1, not `bool` (`ValueError`). If the device is off, raise `RuntimeError("device is off")` and change nothing.
- `AdvancedRemote.mute()`: when not muted, remember the current volume, set the volume to 0 and return `True`; when muted, restore the remembered volume and return `False`. Off device: `RuntimeError`.
- While muted, `volume_up` / `volume_down` first **unmute** (restore the remembered volume) and then change it as usual.
- Turning the device off while muted first restores the remembered volume, then powers off, so the next power-on is not silent.

**Example**

```python
remote = AdvancedRemote(tv)
remote.volume_up(3)   # 3
remote.mute()         # True; the tv is at 0
remote.mute()         # False; the tv is back at 3
```''',
    starter=r'''class Remote:
    ...


class AdvancedRemote(Remote):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Tv:
    max_volume = 10
    def __init__(self, on=False, volume=0):
        self._on, self._volume, self.sets = on, volume, []
    def is_on(self):
        return self._on
    def power(self, on):
        self._on = on
    def volume(self):
        return self._volume
    def set_volume(self, v):
        self.sets.append(v)
        self._volume = v

class Radio(Tv):
    max_volume = 3

tv = Tv()
r = Remote(tv)
assert r.toggle_power() is True and tv.is_on() is True
assert r.toggle_power() is False and tv.is_on() is False
assert raises(RuntimeError, r.volume_up) and raises(RuntimeError, r.volume_down) and tv.sets == [] and tv.volume() == 0
try:
    r.volume_up()
except RuntimeError as error:
    assert str(error) == "device is off"
r.toggle_power()
assert r.volume_up() == 1 and r.volume_up(4) == 5 and tv.volume() == 5 and tv.sets == [1, 5]
assert r.volume_down() == 4 and r.volume_down(2) == 2
assert r.volume_up(100) == 10 and tv.volume() == 10
assert r.volume_down(100) == 0 and tv.volume() == 0
assert r.volume_down() == 0
radio = Radio(on=True)
assert Remote(radio).volume_up(2) == 2 and Remote(radio).volume_up(5) == 3 and radio.volume() == 3
for bad in (0, -1, True, 1.5, "1", None):
    assert raises(ValueError, r.volume_up, bad) and raises(ValueError, r.volume_down, bad), bad
assert tv.volume() == 0
for bad in (object(), None, 5):
    assert raises(TypeError, Remote, bad) and raises(TypeError, AdvancedRemote, bad), bad
class NoMax:
    is_on = power = volume = set_volume = lambda *a: None
assert raises(TypeError, Remote, NoMax())
for missing in ("is_on", "power", "volume", "set_volume"):
    parts = {"is_on": lambda self: True, "power": lambda self, on: None, "volume": lambda self: 0, "set_volume": lambda self, v: None, "max_volume": 5}
    del parts[missing]
    assert raises(TypeError, Remote, type("Partial", (), parts)()), missing
adv_tv = Tv(on=True)
a = AdvancedRemote(adv_tv)
assert isinstance(a, Remote)
assert a.volume_up(3) == 3
assert a.mute() is True and adv_tv.volume() == 0
assert a.mute() is False and adv_tv.volume() == 3
assert a.mute() is True and a.mute() is False and adv_tv.volume() == 3
assert a.mute() is True and a.volume_up() == 4 and adv_tv.volume() == 4
assert a.mute() is True and a.mute() is False and adv_tv.volume() == 4
assert a.mute() is True and raises(ValueError, a.volume_up, 0) and adv_tv.volume() == 0 and a.mute() is False and adv_tv.volume() == 4
assert a.mute() is True and a.volume_down(2) == 2 and adv_tv.volume() == 2
a.volume_up(100)
assert a.mute() is True and a.volume_up(100) == 10
adv_tv.set_volume(0)
assert a.mute() is True and a.mute() is False and adv_tv.volume() == 0
a.volume_up(6)
assert a.mute() is True
assert a.toggle_power() is False and adv_tv.volume() == 6 and adv_tv.is_on() is False
assert raises(RuntimeError, a.mute) and raises(RuntimeError, a.volume_up)
assert a.toggle_power() is True and adv_tv.volume() == 6
assert a.mute() is True and a.mute() is False and adv_tv.volume() == 6
assert a.toggle_power() is False and a.toggle_power() is True and adv_tv.volume() == 6
other = Radio(on=True)
b = AdvancedRemote(other)
b.volume_up(2)
assert b.mute() is True and b.mute() is False and other.volume() == 2 and adv_tv.volume() == 6
old = Remote(Tv(on=True))
assert old.volume_up(2) == 2 and not hasattr(old, "mute")''',
    solution=r'''class Remote:
    def __init__(self, device):
        for name in ("is_on", "power", "volume", "set_volume"):
            if not callable(getattr(device, name, None)):
                raise TypeError("a device needs " + name)
        if not hasattr(device, "max_volume"):
            raise TypeError("a device needs max_volume")
        self._device = device

    def toggle_power(self):
        on = not self._device.is_on()
        self._device.power(on)
        return on

    def _change(self, delta):
        if not self._device.is_on():
            raise RuntimeError("device is off")
        volume = max(0, min(self._device.max_volume, self._device.volume() + delta))
        self._device.set_volume(volume)
        return volume

    @staticmethod
    def _step(step):
        if type(step) is not int or step < 1:
            raise ValueError("step must be an int of at least 1")
        return step

    def volume_up(self, step=1):
        return self._change(self._step(step))

    def volume_down(self, step=1):
        return self._change(-self._step(step))


class AdvancedRemote(Remote):
    def __init__(self, device):
        super().__init__(device)
        self._saved = None

    def _unmute(self):
        if self._saved is not None:
            self._device.set_volume(self._saved)
            self._saved = None

    def mute(self):
        if not self._device.is_on():
            raise RuntimeError("device is off")
        if self._saved is None:
            self._saved = self._device.volume()
            self._device.set_volume(0)
            return True
        self._unmute()
        return False

    def volume_up(self, step=1):
        self._step(step)
        self._unmute()
        return super().volume_up(step)

    def volume_down(self, step=1):
        self._step(step)
        self._unmute()
        return super().volume_down(step)

    def toggle_power(self):
        if self._device.is_on():
            self._unmute()
        return super().toggle_power()''',
    explanation=r'''Here the two hierarchies are **remotes** (basic, advanced) and **devices** (TV, radio, anything with those five members). `AdvancedRemote` adds behaviour on the abstraction side without a `MuteTvRemote` and a `MuteRadioRemote`; a new device needs no new remote. The only thing the remotes know about a device is its small interface, including the limit `max_volume`, which is why the radio clamps at 3 and the TV at 10 with the same code.

The muted state lives in the **remote**, not the device: the device only knows its volume. That is a design choice to notice, since two remotes for one device would not see each other's mute. The order in `volume_up` matters too: check the step first, then unmute, then change, so a bad step leaves the mute alone.''',
    hints=[
        r'''Keep the device in one attribute and call only its five members.''',
        r'''`max(0, min(device.max_volume, current + delta))` clamps both ends in one line.''',
        r'''In `AdvancedRemote`, remember the volume in `self._saved`; `None` means not muted.''',
    ],
),
P(
    slug='bridge-report-outputs', title='Bridge: Reports and Output Formats That Vary Separately', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write two output formats (CSV, Markdown) and two reports (table, totals) so that every report works with every format.',
    related=[
        {'slug': 'lld-payment-adapters', 'why': 'Several implementations behind one port.'},
        {'slug': 'lld-shipping-strategies', 'why': 'Strategy, the close cousin of bridge.'},
    ],
    statement=r'''An **output** has three methods: `heading(text)`, `row(cells)` and `result()`. A **report** builds a document by calling them. Write both sides.

**Outputs** (every cell is converted with `str`):

- `CsvOutput`: `heading(text)` adds the line `# text`. `row(cells)` adds the cells joined with `,`, where a cell that contains `,`, `"` or a newline is wrapped in double quotes with every inner `"` doubled.
- `MarkdownOutput`: `heading(text)` adds `## text`. The **first** `row` after a heading adds `| a | b |` and then the separator `| --- | --- |` (one `---` per cell); later rows add `| x | y |`. A `|` inside a cell is written `\|`. A `row` with no heading before it is a plain row line.
- `result()` returns all lines joined with `"\n"` and then **resets** the output, so the same output object can be used for another report.

**Reports** (both take `output` first, a non-empty `str` title, and have `render()`; an output without the three methods raises `TypeError`, a bad title `ValueError`):

- `TableReport(output, title, header, rows)`: `render()` calls `heading(title)`, `row(header)`, one `row` per row, and returns `output.result()`.
- `TotalsReport(output, title, rows)`: `rows` are `(label, amount)` pairs (`label` a non-empty `str`, `amount` an `int`, not `bool`, else `ValueError`). `render()` writes the heading, the row `["label", "total"]`, one row per **distinct label in order of first appearance** with the sum of its amounts, and a last row `["TOTAL", grand total]`.

**Example**

```python
TableReport(CsvOutput(), "Sales", ["item", "qty"], [["pen", 2]]).render()
# '# Sales\nitem,qty\npen,2'
```''',
    starter=r'''class CsvOutput:
    ...


class MarkdownOutput:
    ...


class TableReport:
    ...


class TotalsReport:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert TableReport(CsvOutput(), "Sales", ["item", "qty"], [["pen", 2]]).render() == "# Sales\nitem,qty\npen,2"
assert TableReport(MarkdownOutput(), "Sales", ["item", "qty"], [["pen", 2], ["ink", 10]]).render() == "## Sales\n| item | qty |\n| --- | --- |\n| pen | 2 |\n| ink | 10 |"
assert TableReport(CsvOutput(), "T", ["a"], []).render() == "# T\na"
assert TableReport(MarkdownOutput(), "T", ["a", "b", "c"], []).render() == "## T\n| a | b | c |\n| --- | --- | --- |"
csv = CsvOutput()
csv.row(["plain", 1, None, 2.5, True])
assert csv.result() == "plain,1,None,2.5,True"
csv.row(["a,b", 'say "hi"', "line\nbreak", "ok"])
assert csv.result() == '"a,b","say ""hi""","line\nbreak",ok'
csv.row(["", "x"])
assert csv.result() == ",x"
assert csv.result() == ""
csv.heading("H")
csv.row([1])
csv.row([2])
assert csv.result() == "# H\n1\n2" and csv.result() == ""
md = MarkdownOutput()
md.row(["x", "y"])
md.row(["z", "w"])
assert md.result() == "| x | y |\n| z | w |"
md.heading("A")
md.row(["a|b", "c"])
md.row(["d", "e"])
md.heading("B")
md.row(["only"])
assert md.result() == "## A\n| a\\|b | c |\n| --- | --- |\n| d | e |\n## B\n| only |\n| --- |"
assert md.result() == ""
md.heading("X")
assert md.result() == "## X"
md.row(["p"])
assert md.result() == "| p |"
rows = [["pen", 2], ["ink", 10]]
head = ["item", "qty"]
later = TableReport(CsvOutput(), "L", head, rows)
rows.append(["new", 1])
rows[0][1] = 99
head[0] = "changed"
assert later.render() == "# L\nitem,qty\npen,2\nink,10"
rows = [["pen", 2], ["ink", 10]]
for make in (CsvOutput, MarkdownOutput):
    out = make()
    report = TableReport(out, "R", ["item", "qty"], rows)
    assert report.render() == report.render()
    assert rows == [["pen", 2], ["ink", 10]]
assert TotalsReport(CsvOutput(), "Totals", [("pen", 2), ("ink", 10), ("pen", 5)]).render() == "# Totals\nlabel,total\npen,7\nink,10\nTOTAL,17"
assert TotalsReport(MarkdownOutput(), "Totals", [("b", 1), ("a", 2), ("b", -4)]).render() == "## Totals\n| label | total |\n| --- | --- |\n| b | -3 |\n| a | 2 |\n| TOTAL | -1 |"
assert TotalsReport(CsvOutput(), "Empty", []).render() == "# Empty\nlabel,total\nTOTAL,0"
assert TotalsReport(CsvOutput(), "One", [("a,b", 1)]).render() == '# One\nlabel,total\n"a,b",1\nTOTAL,1'
class Spy:
    def __init__(self):
        self.calls = []
    def heading(self, text):
        self.calls.append(("heading", text))
    def row(self, cells):
        self.calls.append(("row", list(cells)))
    def result(self):
        self.calls.append(("result",))
        return "done"
spy = Spy()
assert TableReport(spy, "S", ["h"], [["a"], ["b"]]).render() == "done"
assert spy.calls == [("heading", "S"), ("row", ["h"]), ("row", ["a"]), ("row", ["b"]), ("result",)]
spy2 = Spy()
assert TotalsReport(spy2, "S", [("x", 1), ("x", 2)]).render() == "done"
assert spy2.calls == [("heading", "S"), ("row", ["label", "total"]), ("row", ["x", 3]), ("row", ["TOTAL", 3]), ("result",)]
for bad_output in (object(), None, "csv"):
    assert raises(TypeError, TableReport, bad_output, "T", [], []) and raises(TypeError, TotalsReport, bad_output, "T", []), bad_output
class NoResult:
    def heading(self, text): pass
    def row(self, cells): pass
assert raises(TypeError, TableReport, NoResult(), "T", [], [])
class Attr:
    heading = 1
    row = 2
    result = 3
assert raises(TypeError, TableReport, Attr(), "T", [], []) and raises(TypeError, TotalsReport, Attr(), "T", [])
for bad_title in ("", 5, None):
    assert raises(ValueError, TableReport, CsvOutput(), bad_title, [], []) and raises(ValueError, TotalsReport, CsvOutput(), bad_title, []), bad_title
for bad_rows in ([("", 1)], [(5, 1)], [("a", "1")], [("a", 1.5)], [("a", True)], [("a", None)]):
    assert raises(ValueError, TotalsReport, CsvOutput(), "T", bad_rows), bad_rows''',
    solution=r'''def _check(output, title):
    for name in ("heading", "row", "result"):
        if not callable(getattr(output, name, None)):
            raise TypeError("an output needs " + name)
    if type(title) is not str or not title:
        raise ValueError("title must be a non-empty string")


class CsvOutput:
    def __init__(self):
        self._lines = []

    @staticmethod
    def _cell(value):
        text = str(value)
        if any(ch in text for ch in ',"\n'):
            return '"' + text.replace('"', '""') + '"'
        return text

    def heading(self, text):
        self._lines.append("# " + text)

    def row(self, cells):
        self._lines.append(",".join(self._cell(c) for c in cells))

    def result(self):
        text = "\n".join(self._lines)
        self._lines = []
        return text


class MarkdownOutput:
    def __init__(self):
        self._lines = []
        self._header_next = False

    def heading(self, text):
        self._lines.append("## " + text)
        self._header_next = True

    def row(self, cells):
        parts = [str(c).replace("|", "\\|") for c in cells]
        self._lines.append("| " + " | ".join(parts) + " |")
        if self._header_next:
            self._lines.append("| " + " | ".join("---" for _ in parts) + " |")
            self._header_next = False

    def result(self):
        text = "\n".join(self._lines)
        self._lines = []
        self._header_next = False
        return text


class TableReport:
    def __init__(self, output, title, header, rows):
        _check(output, title)
        self._output = output
        self._title = title
        self._header = list(header)
        self._rows = [list(r) for r in rows]

    def render(self):
        self._output.heading(self._title)
        self._output.row(self._header)
        for r in self._rows:
            self._output.row(r)
        return self._output.result()


class TotalsReport:
    def __init__(self, output, title, rows):
        _check(output, title)
        totals = {}
        for label, amount in rows:
            if type(label) is not str or not label or type(amount) is not int:
                raise ValueError("a row is a (label, int amount) pair")
            totals[label] = totals.get(label, 0) + amount
        self._output = output
        self._title = title
        self._totals = totals

    def render(self):
        self._output.heading(self._title)
        self._output.row(["label", "total"])
        for label, amount in self._totals.items():
            self._output.row([label, amount])
        self._output.row(["TOTAL", sum(self._totals.values())])
        return self._output.result()''',
    explanation=r'''Two things vary independently: **what the report says** (a table, a totals summary) and **how it is written** (CSV, Markdown). The reports know only the three-method output interface; the outputs know nothing about tables or totals. Two reports and two outputs are four classes that give four combinations, and a third format (HTML, say) is one new class that works with both reports.

Notice where each rule lives. Quoting and `|` escaping are properties of the **format**, so they are in the outputs; summing by label is a property of the **report**, so it is in `TotalsReport`. The `Spy` test output shows the contract: the reports call `heading`, `row`, `row`..., then `result`, in that order. And `result()` resets the output, so rendering twice gives the same text instead of a document that grows.''',
    hints=[
        r'''Write one small helper for the output interface check and one for the title, and use them in both reports.''',
        r'''For Markdown, remember with a flag that the next row is the header row; the heading sets it.''',
        r'''A `dict` keeps first-appearance order, so totals by label need no extra sorting.''',
    ],
),
]
