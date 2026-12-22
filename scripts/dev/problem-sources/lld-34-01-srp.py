# LLD 34.1 (Single Responsibility): split a stats class from its formatter, find the groups of methods inside a class by the fields they share, and find the files two teams keep editing.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-34-01-srp.py
LECTURE = 'lld/34-solid-in-depth/01-single-responsibility-principle/README.md'

PROBLEMS = [
P(
    slug='srp-readings-stats', title='SRP: Readings That Compute, a Formatter That Prints', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Split one class that stores readings, computes a summary and prints it into a class that computes and a class that formats, so a change to the output never touches the maths.',
    related=[
        {'slug': 'python-solid-srp-invoice-split', 'why': 'The same split on an invoice.'},
        {'slug': 'smell-report', 'why': 'Spot the smell before you split.'},
    ],
    statement=r'''A first version had one class that stored readings, worked out a summary and printed it, so the person who owns the report layout and the person who owns the maths edited the same file. Split it into two classes that each have one reason to change.

`Summary` is given: `Summary(count, total, low, high)`, a `namedtuple`.

**`Readings`** (the maths)

- `add(value)`: `value` must be an `int` that is not a `bool` (otherwise `TypeError`) and not negative (otherwise `ValueError`). Zero is fine.
- `summary()`: returns a `Summary` of what has been added (`count`, `total`, `low`, `high`). With no readings, raise `ValueError`.
- `Readings` must not know how a summary is printed: it has no `format` method.

**`SummaryFormatter(style)`** (the layout)

- `style` is `"line"` or `"csv"`; anything else raises `ValueError` at construction.
- `format(summary)` returns text, and raises `TypeError` unless `summary` is a `Summary`:
  - `"line"`: `n=3 total=12 low=2 high=7`
  - `"csv"`: `3,12,2,7`
- The formatter works on a `Summary` you build by hand; it never needs a `Readings`.

**Example**

```python
r = Readings()
for v in (2, 3, 7):
    r.add(v)
SummaryFormatter("line").format(r.summary())    # 'n=3 total=12 low=2 high=7'
```''',
    starter=r'''from collections import namedtuple

Summary = namedtuple("Summary", "count total low high")


class Readings:
    ...


class SummaryFormatter:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

r = Readings()
for v in (2, 3, 7):
    r.add(v)
s = r.summary()
assert s == Summary(3, 12, 2, 7) and s.count == 3 and s.total == 12 and s.low == 2 and s.high == 7
u = Readings()
for v in (9, 4, 4, 1, 6):
    u.add(v)
assert u.summary() == Summary(5, 24, 1, 9)
w = Readings()
for v in (5, 5, 5):
    w.add(v)
assert w.summary() == Summary(3, 15, 5, 5)
z = Readings()
z.add(0)
assert z.summary() == Summary(1, 0, 0, 0)
first = Readings()
second = Readings()
first.add(8)
assert raises(ValueError, second.summary) and second.summary is not None
second.add(1)
assert second.summary() == Summary(1, 1, 1, 1) and first.summary() == Summary(1, 8, 8, 8)
before = first.summary()
first.add(2)
assert before == Summary(1, 8, 8, 8) and first.summary() == Summary(2, 10, 2, 8)
assert raises(ValueError, Readings().summary)
assert raises(TypeError, Readings().add, True) and raises(TypeError, Readings().add, 2.5) and raises(TypeError, Readings().add, "3") and raises(TypeError, Readings().add, None)
assert raises(ValueError, Readings().add, -1)
bad = Readings()
raises(TypeError, bad.add, 2.5)
raises(ValueError, bad.add, -4)
assert raises(ValueError, bad.summary)
assert not hasattr(Readings, "format") and not hasattr(Readings(), "format")
line = SummaryFormatter("line")
csv = SummaryFormatter("csv")
assert line.format(Summary(3, 12, 2, 7)) == "n=3 total=12 low=2 high=7"
assert csv.format(Summary(3, 12, 2, 7)) == "3,12,2,7"
assert line.format(Summary(1, 0, 0, 0)) == "n=1 total=0 low=0 high=0" and csv.format(Summary(10, 99, 1, 40)) == "10,99,1,40"
assert csv.format(s) == "3,12,2,7"
assert raises(ValueError, SummaryFormatter, "xml") and raises(ValueError, SummaryFormatter, "")
assert raises(TypeError, line.format, (3, 12, 2, 7)) and raises(TypeError, line.format, None) and raises(TypeError, csv.format, r)
assert not hasattr(SummaryFormatter("csv"), "add") and not hasattr(SummaryFormatter("csv"), "summary")''',
    solution=r'''from collections import namedtuple

Summary = namedtuple("Summary", "count total low high")


class Readings:
    def __init__(self):
        self._values = []

    def add(self, value):
        if type(value) is not int:
            raise TypeError("a reading must be an int")
        if value < 0:
            raise ValueError("a reading cannot be negative")
        self._values.append(value)

    def summary(self):
        if not self._values:
            raise ValueError("no readings")
        return Summary(len(self._values), sum(self._values), min(self._values), max(self._values))


class SummaryFormatter:
    _STYLES = {"line": "n={} total={} low={} high={}", "csv": "{},{},{},{}"}

    def __init__(self, style):
        if style not in self._STYLES:
            raise ValueError("unknown style")
        self._style = style

    def format(self, summary):
        if not isinstance(summary, Summary):
            raise TypeError("format needs a Summary")
        return self._STYLES[self._style].format(*summary)''',
    explanation=r'''Ask who would change each class. The person who owns the maths (what counts as a reading, what a summary holds) edits `Readings`; the person who owns the layout (a new CSV column, a different label) edits `SummaryFormatter`. In the first version both edited one class, and a layout tweak could break the arithmetic.

The seam is the `Summary` value. `Readings` hands out plain data and never builds text, and the formatter takes plain data and never stores readings. That is why each can be tested alone: the formatter test builds a `Summary` by hand and needs no readings at all.''',
    hints=[
        r'''`Readings` should return a `Summary`, never a string.''',
        r'''`bool` is a subclass of `int`: compare with `type(value) is not int`.''',
        r'''Keep the two layouts in a dict from style name to template, and validate the style in `__init__`.''',
    ],
),
P(
    slug='srp-cohesion-groups', title='SRP: Find the Hidden Classes by the Fields They Share', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Given which fields each method of one class touches, group the methods that share state; a class with more than one group is hiding more than one responsibility.',
    related=[
        {'slug': 'smell-report', 'why': 'Another way to find a class doing too much.'},
        {'slug': 'python-solid-srp-invoice-split', 'why': 'Apply the groups you find as a split.'},
    ],
    statement=r'''Methods that use the same fields belong together; methods that share no state with the rest are a different class waiting to be cut out.

Write `split_groups(usage)`. `usage` is a dict from a method name to the collection of field names that method reads or writes.

Two methods are in the **same group** when they share a field, or are linked through a chain of methods that do (A shares with B, B shares with C: all three are one group). A method that touches no field is a group of its own.

Return a list of groups. Each group is a **sorted** list of method names, and the groups are ordered by their first (smallest) method name.

Raise:

- `TypeError` if `usage` is not a dict, or if a method's fields are given as a single string instead of a collection of names;
- `ValueError` for a method name or a field name that is not a non-empty string.

**Examples**

```python
split_groups({"total": ["items"], "add": ["items"], "save": ["conn"], "load": ["conn"]})
# [['add', 'total'], ['load', 'save']]
split_groups({"a": ["x"], "b": ["x", "y"], "c": ["y"], "d": []})
# [['a', 'b', 'c'], ['d']]
```''',
    starter=r'''def split_groups(usage):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert split_groups({"total": ["items"], "add": ["items"], "save": ["conn"], "load": ["conn"]}) == [["add", "total"], ["load", "save"]]
assert split_groups({"a": ["x"], "b": ["x", "y"], "c": ["y"], "d": []}) == [["a", "b", "c"], ["d"]]
assert split_groups({}) == []
assert split_groups({"only": ["f"]}) == [["only"]]
assert split_groups({"b": [], "a": []}) == [["a"], ["b"]]
assert split_groups({"zeta": ["k"], "alpha": ["k"], "mid": ["k"]}) == [["alpha", "mid", "zeta"]]
assert split_groups({"m": ["p"], "n": ["q"], "o": ["r"]}) == [["m"], ["n"], ["o"]]
assert split_groups({"z": ["a"], "y": ["b"], "x": ["a"], "w": ["b"]}) == [["w", "y"], ["x", "z"]]
chain = {"a": ["f1"], "b": ["f1", "f2"], "c": ["f2", "f3"], "d": ["f3"], "e": ["f9"]}
assert split_groups(chain) == [["a", "b", "c", "d"], ["e"]]
late = {"p": ["x"], "q": ["y"], "r": ["x", "y"]}
assert split_groups(late) == [["p", "q", "r"]]
assert split_groups({"a": ("x", "x"), "b": {"x"}}) == [["a", "b"]]
assert split_groups({"b": ["g2"], "a": ["g1"], "c": ["g2"]}) == [["a"], ["b", "c"]]
assert split_groups({"k": ["a", "b"], "l": ["c"], "m": ["b", "c"]}) == [["k", "l", "m"]]
orig = {"a": ["x"], "b": ["x"]}
split_groups(orig)
assert orig == {"a": ["x"], "b": ["x"]}
assert raises(TypeError, split_groups, [("a", ["x"])]) and raises(TypeError, split_groups, None)
assert raises(TypeError, split_groups, {"a": "xy"}) and raises(TypeError, split_groups, {"a": 5})
assert raises(ValueError, split_groups, {"": ["x"]}) and raises(ValueError, split_groups, {3: ["x"]})
assert raises(ValueError, split_groups, {"a": [""]}) and raises(ValueError, split_groups, {"a": [7]})
assert raises(ValueError, split_groups, {"a": ["x", None]})''',
    solution=r'''def split_groups(usage):
    if not isinstance(usage, dict):
        raise TypeError("usage must be a dict")
    parent = {}
    for method, fields in usage.items():
        if not isinstance(method, str) or not method:
            raise ValueError("a method name must be a non-empty string")
        if isinstance(fields, str):
            raise TypeError("fields must be a collection of names")
        parent[method] = method

    def find(x):
        while parent[x] != x:
            x = parent[x]
        return x

    owner = {}
    for method, fields in usage.items():
        for field in fields:
            if not isinstance(field, str) or not field:
                raise ValueError("a field name must be a non-empty string")
            if field in owner:
                a, b = find(owner[field]), find(method)
                if a != b:
                    parent[a] = b
            else:
                owner[field] = method
    groups = {}
    for method in usage:
        groups.setdefault(find(method), []).append(method)
    return sorted((sorted(g) for g in groups.values()), key=lambda g: g[0])''',
    explanation=r'''This is the idea behind the "lack of cohesion" smell. Draw a graph where methods are linked when they use the same field. A class whose graph is one connected piece has one job. A class whose graph falls apart into two pieces is two classes written in one file: the pieces are the new classes, and they usually match two groups of people who would ask for changes.

Linking has to be **transitive**: `a` and `c` share nothing, but both share a field with `b`, so cutting `b` away from either would break its state. A union-find makes that cheap: every shared field merges the owner's group with the current method's group. A method with no fields never merges with anything, so it stands alone (often a sign it should be a plain function).''',
    hints=[
        r'''Give every method its own group first, then merge groups whenever two methods mention the same field.''',
        r'''Remember the first method that used each field in a dict, and merge with it when you meet that field again.''',
        r'''Sort the names inside each group, then sort the groups by their first name.''',
    ],
),
P(
    slug='srp-team-hot-spots', title='SRP: Which Files Do Two Teams Keep Editing', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Read a commit history of (team, files) and report the files touched by several different teams, the places most likely to hold more than one responsibility.',
    related=[
        {'slug': 'smell-report', 'why': 'A report of smells, like this one.'},
        {'slug': 'python-solid-srp-invoice-split', 'why': 'The usual fix: split the file by team.'},
    ],
    statement=r'''One sign that a class has several reasons to change is that several teams keep editing it. Turn a commit history into a report of those files.

Write `hot_spots(history, min_teams=2)`.

- `history` is a list of commits; each commit is a `(team, files)` pair, where `team` is a non-empty string and `files` is a list of non-empty strings.
- A file's **teams** are the distinct teams that touched it in any commit. The same team editing a file ten times counts once.
- Return a list of `(file, teams)` for every file touched by at least `min_teams` teams. `teams` is a sorted list of team names. Sort the result by the number of teams, **most first**, and for equal counts by file name.
- `min_teams` must be an `int` of at least 1 (and not a `bool`), otherwise `ValueError`.
- Raise `ValueError` for a commit that is not a pair, an empty team name or an empty file name, and `TypeError` if `history` is not a list or `files` is not a list.

**Example**

```python
history = [("billing", ["invoice.py", "tax.py"]), ("ops", ["invoice.py"]), ("billing", ["invoice.py"])]
hot_spots(history)    # [('invoice.py', ['billing', 'ops'])]
```''',
    starter=r'''def hot_spots(history, min_teams=2):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

h = [("billing", ["invoice.py", "tax.py"]), ("ops", ["invoice.py"]), ("billing", ["invoice.py"])]
assert hot_spots(h) == [("invoice.py", ["billing", "ops"])]
assert hot_spots([]) == []
assert hot_spots([("a", ["x.py"])]) == []
assert hot_spots([("a", ["x.py"]), ("a", ["x.py"]), ("a", ["x.py"])]) == []
h2 = [("web", ["page.py", "cart.py"]), ("pay", ["cart.py", "pay.py"]), ("ops", ["cart.py", "page.py"]), ("pay", ["page.py"])]
assert hot_spots(h2) == [("cart.py", ["ops", "pay", "web"]), ("page.py", ["ops", "pay", "web"])]
h3 = [("b", ["z.py", "m.py"]), ("a", ["z.py"]), ("c", ["m.py", "z.py"]), ("a", ["m.py"])]
assert hot_spots(h3) == [("m.py", ["a", "b", "c"]), ("z.py", ["a", "b", "c"])]
h4 = [("a", ["one.py", "two.py"]), ("b", ["one.py", "two.py"]), ("c", ["two.py"])]
assert hot_spots(h4) == [("two.py", ["a", "b", "c"]), ("one.py", ["a", "b"])]
assert hot_spots(h4, min_teams=3) == [("two.py", ["a", "b", "c"])]
assert hot_spots(h4, min_teams=4) == []
assert hot_spots(h4, min_teams=1) == [("two.py", ["a", "b", "c"]), ("one.py", ["a", "b"])]
assert hot_spots([("a", ["q.py"]), ("b", ["p.py"])], min_teams=1) == [("p.py", ["b"]), ("q.py", ["a"])]
assert hot_spots([("a", []), ("b", ["f"])], min_teams=1) == [("f", ["b"])]
assert hot_spots([("b", ["f", "f"]), ("a", ["f"])]) == [("f", ["a", "b"])]
assert hot_spots(h) == hot_spots(h) and h[0] == ("billing", ["invoice.py", "tax.py"])
assert raises(ValueError, hot_spots, h, 0) and raises(ValueError, hot_spots, h, -1) and raises(ValueError, hot_spots, h, True) and raises(ValueError, hot_spots, h, 1.5) and raises(ValueError, hot_spots, h, "2")
assert raises(TypeError, hot_spots, ("a", ["x"])) and raises(TypeError, hot_spots, None)
assert raises(TypeError, hot_spots, [("a", "x.py")])
assert raises(ValueError, hot_spots, [("a",)]) and raises(ValueError, hot_spots, [("a", ["x"], 3)]) and raises(ValueError, hot_spots, [("", ["x"])])
assert raises(ValueError, hot_spots, [("a", [""])]) and raises(ValueError, hot_spots, [("a", [3])]) and raises(ValueError, hot_spots, ["ab"])''',
    solution=r'''def hot_spots(history, min_teams=2):
    if type(min_teams) is not int or min_teams < 1:
        raise ValueError("min_teams must be an int of at least 1")
    if not isinstance(history, list):
        raise TypeError("history must be a list")
    teams_of = {}
    for commit in history:
        if not isinstance(commit, (tuple, list)) or len(commit) != 2:
            raise ValueError("a commit is a (team, files) pair")
        team, files = commit
        if not isinstance(team, str) or not team:
            raise ValueError("a team name must be a non-empty string")
        if not isinstance(files, list):
            raise TypeError("files must be a list")
        for name in files:
            if not isinstance(name, str) or not name:
                raise ValueError("a file name must be a non-empty string")
            teams_of.setdefault(name, set()).add(team)
    rows = [(name, sorted(teams)) for name, teams in teams_of.items() if len(teams) >= min_teams]
    rows.sort(key=lambda row: (-len(row[1]), row[0]))
    return rows''',
    explanation=r'''"Merge conflicts between teams" is the most honest signal of an SRP problem, because it comes from history instead of opinion. A file two teams keep editing probably holds two reasons to change.

Count **distinct teams**, not commits: one team editing a file a hundred times is one actor and not a problem. A set per file does that. The report orders the worst offenders first (most teams), then by name so the output is stable. The usual fix is the one in the lesson: split the file along the teams, so each owns a piece.''',
    hints=[
        r'''Keep a `set` of teams for each file name.''',
        r'''Validate every commit before you use it, including each file name.''',
        r'''Sort with a key of `(-number_of_teams, file_name)`.''',
    ],
),
]
