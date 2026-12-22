# LLD 34.6 (SOLID refactoring drills): diagnose a smell from source, record behaviour before a refactor and replay it after, and spot classes that were split too far.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-34-06-drills.py
LECTURE = 'lld/34-solid-in-depth/06-solid-refactoring-drills/README.md'

PROBLEMS = [
P(
    slug='solid-smell-scan', title='SOLID Drill: Diagnose the Principle From the Source', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Read Python source with ast and name the SOLID principles it breaks, in the order the lesson says to fix them: S, D, O, I, L.',
    related=[
        {'slug': 'smell-report', 'why': 'A broader smell report.'},
        {'slug': 'lsp-substitution-checker', 'why': 'Check the L in the list.'},
    ],
    statement=r'''The symptom table of the lesson, as a program. Write `diagnose(source)`, which parses Python source text with `ast` and returns the principles it finds, as a list of one-letter strings in the **fix order** `S, D, O, I, L` (each at most once).

- **`S`**: a class with methods whose first word (the part of the name before the first `_`) falls into **three or more different groups**. The groups: `calc` and `compute` (rules); `save` and `load` (storage); `render`, `format` and `print` (layout); `send` and `notify` (delivery). Methods with other prefixes are ignored.
- **`D`**: a call that reads the outside world directly: any call to an attribute named `now`, `today`, `utcnow`, `random` or `randint`; a call to `time.time()` (the attribute `time` on a name `time`); or a call to the built-in `open`.
- **`O`**: an `if` / `elif` chain of **three or more** branches in which **every** test is `<same expression> == <constant>`. Independent `if` statements, other comparisons, or tests on different expressions do not count.
- **`I`**: a class **with at least one base class** that has a method whose whole body is `pass` or `...`.
- **`L`**: a class **with at least one base class** that has a method whose whole body is `raise NotImplementedError` (with or without arguments).

A class without a base is an abstract base or a plain class, so it never triggers `I` or `L`.

Raise `TypeError` if `source` is not a string, and `ValueError` if it is not valid Python.''',
    starter=r'''def diagnose(source):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

god = """
class Order:
    def calc_total(self): return 1
    def save_order(self): return 2
    def render_order(self): return 3
"""
assert diagnose(god) == ["S"]
two = """
class Order:
    def calc_total(self): return 1
    def compute_tax(self): return 2
    def save_order(self): return 3
    def load_order(self): return 4
"""
assert diagnose(two) == []
four = """
class Mega:
    def compute(self): pass
    def notify_all(self): pass
    def print_it(self): pass
    def helper(self): pass
"""
assert diagnose(four) == ["S"]
assert diagnose("class A:\n    def other(self): return 1\n    def misc(self): return 2\n") == []
assert diagnose("def f():\n    return datetime.now()\n") == ["D"]
assert diagnose("def f():\n    return time.time()\n") == ["D"]
assert diagnose("def f():\n    return random.random()\n") == ["D"]
assert diagnose("def f():\n    return random.randint(1, 6)\n") == ["D"]
assert diagnose("def f():\n    return date.today()\n") == ["D"]
assert diagnose("def f():\n    return datetime.utcnow()\n") == ["D"]
assert diagnose("def f(path):\n    return open(path).read()\n") == ["D"]
assert diagnose("def f():\n    time.sleep(1)\n") == []
assert diagnose("def f():\n    return foo.time()\n") == []
assert diagnose("def f(clock):\n    return clock()\n") == []
assert diagnose("def f(x):\n    return x.read()\n") == []
chain = """
def price(kind):
    if kind == "a":
        return 1
    elif kind == "b":
        return 2
    elif kind == "c":
        return 3
"""
assert diagnose(chain) == ["O"]
with_else = chain + "    else:\n        return 0\n"
assert diagnose(with_else) == ["O"]
assert diagnose("def p(k):\n    if k == 1:\n        return 1\n    elif k == 2:\n        return 2\n") == []
assert diagnose("def p(k):\n    if k == 1:\n        return 1\n    if k == 2:\n        return 2\n    if k == 3:\n        return 3\n") == []
assert diagnose("def p(k, j):\n    if k == 1:\n        return 1\n    elif j == 2:\n        return 2\n    elif k == 3:\n        return 3\n") == []
assert diagnose("def p(k):\n    if k < 1:\n        return 1\n    elif k < 2:\n        return 2\n    elif k < 3:\n        return 3\n") == []
assert diagnose("def p(k):\n    if k == 1:\n        return 1\n    elif k == 2:\n        return 2\n    elif k > 3:\n        return 3\n") == []
assert diagnose("def p(k):\n    if k.kind == 1:\n        return 1\n    elif k.kind == 2:\n        return 2\n    elif k.kind == 3:\n        return 3\n") == ["O"]
assert diagnose("def p(k):\n    if k == 'a':\n        return 1\n    elif k == 'b':\n        return 2\n    elif k == 'c':\n        return 3\n    elif k == 'd':\n        return 4\n") == ["O"]
assert diagnose("def p(k, a, b, c):\n    if k == a:\n        return 1\n    elif k == b:\n        return 2\n    elif k == c:\n        return 3\n") == []
assert diagnose("def p(k):\n    if k:\n        return 1\n    elif k == 2:\n        return 2\n    elif k == 3:\n        return 3\n") == []
assert diagnose("def p(k):\n    if k == 1 == 1:\n        return 1\n    elif k == 2 == 2:\n        return 2\n    elif k == 3 == 3:\n        return 3\n") == []
assert diagnose("class A(Base):\n    def f(self):\n        pass\n        return 1\n") == []
assert diagnose("class A(Base):\n    def f(self):\n        raise NotImplementedError\n        return 1\n") == []
assert diagnose("class A(Base):\n    def f(self): pass\n") == ["I"]
assert diagnose("class A(Base):\n    def f(self): ...\n") == ["I"]
assert diagnose("class A(Base):\n    def f(self):\n        'doc'\n        return 1\n") == []
assert diagnose("class A:\n    def f(self): pass\n") == []
assert diagnose("class A(Base):\n    def f(self):\n        raise NotImplementedError\n") == ["L"]
assert diagnose("class A(Base):\n    def f(self):\n        raise NotImplementedError('no')\n") == ["L"]
assert diagnose("class A:\n    def f(self):\n        raise NotImplementedError\n") == []
assert diagnose("class A(Base):\n    def f(self):\n        raise ValueError('no')\n") == []
assert diagnose("class A(Base):\n    def f(self):\n        print(1)\n        raise NotImplementedError\n") == []
both = "class A(Base):\n    def f(self): pass\n    def g(self):\n        raise NotImplementedError\n"
assert diagnose(both) == ["I", "L"]
everything = god + "\ndef now_():\n    return datetime.now()\n" + chain + "\nclass B(Base):\n    def f(self): pass\n    def g(self):\n        raise NotImplementedError\n"
assert diagnose(everything) == ["S", "D", "O", "I", "L"]
assert diagnose("") == [] and diagnose("x = 1\n") == [] and diagnose("# only a comment\n") == []
assert diagnose("class A(Base):\n    def f(self): pass\n    def g(self): pass\n") == ["I"]
assert raises(ValueError, diagnose, "def broken(:\n") and raises(ValueError, diagnose, "class\n")
assert raises(TypeError, diagnose, None) and raises(TypeError, diagnose, 5) and raises(TypeError, diagnose, ["x = 1"]) and raises(TypeError, diagnose, b"x = 1")''',
    solution=r'''import ast

_GROUPS = {"calc": "rules", "compute": "rules", "save": "storage", "load": "storage", "render": "layout", "format": "layout", "print": "layout", "send": "delivery", "notify": "delivery"}
_WORLD = {"now", "today", "utcnow", "random", "randint"}


def _empty_body(body):
    if len(body) != 1:
        return False
    node = body[0]
    if isinstance(node, ast.Pass):
        return True
    return isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant) and node.value.value is Ellipsis


def _not_implemented(body):
    if len(body) != 1 or not isinstance(body[0], ast.Raise):
        return False
    exc = body[0].exc
    if isinstance(exc, ast.Call):
        exc = exc.func
    return isinstance(exc, ast.Name) and exc.id == "NotImplementedError"


def _chain_length(node):
    count = 0
    left = None
    while isinstance(node, ast.If):
        test = node.test
        if not (isinstance(test, ast.Compare) and len(test.ops) == 1 and isinstance(test.ops[0], ast.Eq) and isinstance(test.comparators[0], ast.Constant)):
            return 0
        key = ast.dump(test.left)
        if left is None:
            left = key
        elif key != left:
            return 0
        count += 1
        if len(node.orelse) == 1 and isinstance(node.orelse[0], ast.If):
            node = node.orelse[0]
        else:
            break
    return count


def diagnose(source):
    if not isinstance(source, str):
        raise TypeError("source must be a string")
    try:
        tree = ast.parse(source)
    except SyntaxError:
        raise ValueError("not valid Python")
    found = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef):
            methods = [m for m in node.body if isinstance(m, ast.FunctionDef)]
            groups = {_GROUPS[m.name.split("_")[0]] for m in methods if m.name.split("_")[0] in _GROUPS}
            if len(groups) >= 3:
                found.add("S")
            if node.bases:
                for method in methods:
                    if _empty_body(method.body):
                        found.add("I")
                    elif _not_implemented(method.body):
                        found.add("L")
        elif isinstance(node, ast.Call):
            func = node.func
            if isinstance(func, ast.Attribute):
                if func.attr in _WORLD or (func.attr == "time" and isinstance(func.value, ast.Name) and func.value.id == "time"):
                    found.add("D")
            elif isinstance(func, ast.Name) and func.id == "open":
                found.add("D")
        elif isinstance(node, ast.If) and _chain_length(node) >= 3:
            found.add("O")
    return [letter for letter in "SDOIL" if letter in found]''',
    explanation=r'''Each rule is the symptom table of the lesson turned into a check on the syntax tree. A class edited by many teams shows up as methods from several unrelated jobs (`S`). A direct call to `datetime.now()`, `random` or `open` is a dependency on the outside world hidden inside business code (`D`). A chain of `== constant` tests on one expression is the `if/elif` over a type that grows with every sprint (`O`). A child with empty methods (`I`) or methods that raise `NotImplementedError` (`L`) is the sign of a base class that asks for more than the child can give.

The result is deliberately in **fix order**: split the jobs first (S), make each replaceable (D), open the variation (O), and keep the interfaces slim and honest (I, L). A scan like this finds suspects, not verdicts; a human still decides whether the split is worth its cost, which is the point of the "when to stop" section of the lesson.''',
    hints=[
        r'''`ast.parse` raises `SyntaxError`; turn that into a `ValueError`.''',
        r'''Walk the tree with `ast.walk` and look at `ClassDef`, `Call` and `If` nodes.''',
        r'''For the `elif` chain, follow `node.orelse[0]` while it is an `If`, and compare `ast.dump(test.left)` to see that the tests share one expression.''',
    ],
),
P(
    slug='solid-behaviour-recording', title='SOLID Drill: Record the Behaviour Before You Refactor', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Wrap the old function so every call is recorded with its result or its error, then replay those inputs on the refactored version and list where it differs.',
    related=[
        {'slug': 'order-processor-di', 'why': 'A refactored order processor to compare.'},
        {'slug': 'smell-report', 'why': 'The smells that tell you to refactor.'},
    ],
    statement=r'''"Change the structure, never the behaviour" needs proof. Write `Recording`, a small tool that records what the old code does and checks that the new code does the same.

`Recording(func)`: `func` must be callable (`TypeError`).

- `call(*args)`: calls `func(*args)` and returns its result, **recording** the call. If `func` raises an exception, record it too and let the **same exception** propagate.
- `cases()`: a list of the recorded argument tuples, in order (a new list each time).
- `len(recording)`: the number of recorded calls.
- `verify(other)`: replays every recorded call on `other` (a callable, else `TypeError`) and returns the list of **indexes** of the recorded calls where `other` behaves differently. Two behaviours are the same when both return equal values (`==`), or both raise an exception of the **same class name**. A call that returned a value is different from one that raised. Replaying does not add to the recording.

**Example**

```python
rec = Recording(lambda a, b: a + b)
rec.call(1, 2); rec.call(2, 2)
rec.verify(lambda a, b: a * b)    # [0]   (2 * 2 == 2 + 2, but 1 * 2 != 1 + 2)
```''',
    starter=r'''class Recording:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

rec = Recording(lambda a, b: a + b)
assert len(rec) == 0 and rec.cases() == [] and rec.verify(lambda a, b: a + b) == []
assert rec.call(1, 2) == 3 and rec.call(2, 2) == 4
assert len(rec) == 2 and rec.cases() == [(1, 2), (2, 2)]
assert rec.verify(lambda a, b: a * b) == [0]
assert rec.verify(lambda a, b: b + a) == []
assert rec.verify(lambda a, b: a - b) == [0, 1]
assert len(rec) == 2 and rec.cases() == [(1, 2), (2, 2)]
cs = rec.cases()
cs.append("junk")
assert rec.cases() == [(1, 2), (2, 2)]

def old_price(qty):
    if qty < 0:
        raise ValueError("negative")
    return qty * 10

r = Recording(old_price)
assert r.call(2) == 20 and raises(ValueError, r.call, -1) and r.call(0) == 0
assert len(r) == 3 and r.cases() == [(2,), (-1,), (0,)]
def same(qty):
    if qty < 0:
        raise ValueError("different message")
    return qty * 10
assert r.verify(same) == []
def raises_other(qty):
    if qty < 0:
        raise KeyError("negative")
    return qty * 10
assert r.verify(raises_other) == [1]
def never_raises(qty):
    return qty * 10
assert r.verify(never_raises) == [1]
def always_raises(qty):
    raise ValueError("x")
assert r.verify(always_raises) == [0, 2]
def child_error(qty):
    class Special(ValueError):
        pass
    if qty < 0:
        raise Special("sub")
    return qty * 10
assert r.verify(child_error) == [1]
try:
    r.call(-5)
    assert False
except ValueError as err:
    assert str(err) == "negative"
assert len(r) == 4 and r.cases()[-1] == (-5,)
kw = Recording(lambda: "const")
assert kw.call() == "const" and kw.cases() == [()] and kw.verify(lambda: "const") == [] and kw.verify(lambda: "other") == [0]
tup = Recording(lambda x: [x, x])
assert tup.call(1) == [1, 1] and tup.verify(lambda x: [x, x]) == [] and tup.verify(lambda x: (x, x)) == [0]
nn = Recording(lambda x: None)
nn.call(1)
assert nn.verify(lambda x: None) == [] and nn.verify(lambda x: 0) == [0]
two = Recording(lambda x: x)
assert two.call("a") == "a"
other = Recording(lambda x: x)
assert len(other) == 0 and len(two) == 1
assert raises(TypeError, Recording, "f") and raises(TypeError, Recording, None) and raises(TypeError, rec.verify, 5) and raises(TypeError, rec.verify, None)''',
    solution=r'''class Recording:
    def __init__(self, func):
        if not callable(func):
            raise TypeError("func must be callable")
        self._func = func
        self._cases = []

    def call(self, *args):
        try:
            result = self._func(*args)
        except Exception as err:
            self._cases.append((args, ("error", type(err).__name__)))
            raise
        self._cases.append((args, ("ok", result)))
        return result

    def cases(self):
        return [args for args, _ in self._cases]

    def __len__(self):
        return len(self._cases)

    def verify(self, other):
        if not callable(other):
            raise TypeError("other must be callable")
        different = []
        for index, (args, expected) in enumerate(self._cases):
            try:
                actual = ("ok", other(*args))
            except Exception as err:
                actual = ("error", type(err).__name__)
            if actual != expected:
                different.append(index)
        return different''',
    explanation=r'''A refactor is only a refactor if behaviour stayed the same, and "it still looks right" is not evidence. The recording turns the old code into a set of examples: the inputs people actually used, with what came back, **including the errors**. Replaying them on the new code is the characterization test the lesson calls for, and it takes seconds to run after every step.

Two details matter. Errors are part of behaviour, so a call that raised `ValueError` must still raise `ValueError` and a call that returned a value must still return it. And the comparison uses the exception **class name**, not the message: reworded messages are allowed in a refactor, but swapping `ValueError` for `KeyError` changes what a caller can catch.''',
    hints=[
        r'''Store `(args, ("ok", result))` or `(args, ("error", type(err).__name__))` for each call.''',
        r'''Use a bare `raise` inside `except` so the original exception continues.''',
        r'''Build the same pair for the replay and compare the two pairs with `!=`.''',
    ],
),
P(
    slug='solid-merge-candidates', title='SOLID Drill: Which Classes Were Split Too Far', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='From a history of which classes each commit changed, find the pairs that always change together; those are over-split and should be merged back.',
    related=[
        {'slug': 'srp-team-hot-spots', 'why': 'The opposite smell: a file too many teams edit.'},
        {'slug': 'smell-report', 'why': 'More design smells.'},
    ],
    statement=r'''The last drill of the lesson is about **over-engineering**: tiny classes that always change together should be one class. Find them from history.

Write `merge_candidates(history, min_commits=2)`.

- `history` is a list of commits; each commit is a list, tuple or set of class names (non-empty strings) that the commit changed.
- Two classes are a **pair to merge** when the set of commits that touched one is **exactly** the set of commits that touched the other, and that set has at least `min_commits` commits. (A class that is never changed is in no commit, so it is never a candidate.)
- Return the pairs as `(a, b)` tuples with `a < b`, sorted.
- `min_commits` must be an `int` of at least 1 and not a `bool` (`ValueError`). `history` must be a list and every commit a list, tuple or set (`TypeError`); a class name that is not a non-empty string raises `ValueError`.

**Example**

```python
history = [["Tax", "TaxRule"], ["Tax", "TaxRule", "Invoice"], ["Invoice"]]
merge_candidates(history)    # [('Tax', 'TaxRule')]
```''',
    starter=r'''def merge_candidates(history, min_commits=2):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

h = [["Tax", "TaxRule"], ["Tax", "TaxRule", "Invoice"], ["Invoice"]]
assert merge_candidates(h) == [("Tax", "TaxRule")]
assert merge_candidates([]) == [] and merge_candidates([[]]) == [] and merge_candidates([["A"]]) == []
assert merge_candidates([["A", "B"]]) == []
assert merge_candidates([["A", "B"]], min_commits=1) == [("A", "B")]
assert merge_candidates([["B", "A"], ["A", "B"]]) == [("A", "B")]
assert merge_candidates([["A", "B"], ["A"]]) == []
assert merge_candidates([["A", "B"], ["B"]]) == []
assert merge_candidates([["A", "B"], ["A", "B"], ["B"]]) == []
three = [["C", "A", "B"], ["B", "C", "A"]]
assert merge_candidates(three) == [("A", "B"), ("A", "C"), ("B", "C")]
assert merge_candidates([["A", "B", "C"], ["A", "B"], ["A", "B"]]) == [("A", "B")]
assert merge_candidates([["A", "B"], ["A", "B"], ["C", "D"], ["C", "D"]]) == [("A", "B"), ("C", "D")]
assert merge_candidates([["x", "y"], ["x", "y"], ["z"], ["z"]]) == [("x", "y")]
assert merge_candidates([["x", "y"], ["x", "y"], ["z"], ["z"]], min_commits=2) == [("x", "y")]
assert merge_candidates([["x", "y"], ["x", "y"], ["x", "y"]], min_commits=3) == [("x", "y")]
assert merge_candidates([["x", "y"], ["x", "y"], ["x", "y"]], min_commits=4) == []
assert merge_candidates([["x", "x", "y"], ["y", "x"]]) == [("x", "y")]
assert merge_candidates([{"a", "b"}, ("b", "a")]) == [("a", "b")]
assert merge_candidates([["a", "b"], ["a", "b"], ["c"], ["d"]]) == [("a", "b")]
assert merge_candidates([["b", "a"], ["a", "b"], ["c", "d"], ["d", "c"]], 1) == [("a", "b"), ("c", "d")]
assert merge_candidates([["Zed", "Alpha"], ["Alpha", "Zed"]]) == [("Alpha", "Zed")]
assert merge_candidates([["a1", "a2"], ["a1", "a2"]], min_commits=2) == [("a1", "a2")]
assert merge_candidates([["p", "q"], ["r"], ["p", "q"], ["s"]]) == [("p", "q")]
orig = [["A", "B"], ["A", "B"]]
merge_candidates(orig)
assert orig == [["A", "B"], ["A", "B"]]
assert raises(ValueError, merge_candidates, h, 0) and raises(ValueError, merge_candidates, h, -1) and raises(ValueError, merge_candidates, h, True) and raises(ValueError, merge_candidates, h, 2.0) and raises(ValueError, merge_candidates, h, "2")
assert raises(TypeError, merge_candidates, "ab") and raises(TypeError, merge_candidates, None) and raises(TypeError, merge_candidates, (["A"],))
assert raises(TypeError, merge_candidates, ["AB"]) and raises(TypeError, merge_candidates, [5]) and raises(TypeError, merge_candidates, [None]) and raises(TypeError, merge_candidates, [{"a": 1}, 3])
assert raises(ValueError, merge_candidates, [[""]]) and raises(ValueError, merge_candidates, [[3]]) and raises(ValueError, merge_candidates, [["A", None]])''',
    solution=r'''def merge_candidates(history, min_commits=2):
    if type(min_commits) is not int or min_commits < 1:
        raise ValueError("min_commits must be an int of at least 1")
    if not isinstance(history, list):
        raise TypeError("history must be a list")
    where = {}
    for index, commit in enumerate(history):
        if not isinstance(commit, (list, tuple, set)):
            raise TypeError("a commit must be a list, a tuple or a set")
        for name in commit:
            if not isinstance(name, str) or not name:
                raise ValueError("a class name must be a non-empty string")
            where.setdefault(name, set()).add(index)
    names = sorted(where)
    pairs = []
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            a, b = names[i], names[j]
            if where[a] == where[b] and len(where[a]) >= min_commits:
                pairs.append((a, b))
    return pairs''',
    explanation=r'''Splitting a class is a cost: another file, another name, another thing to open. It pays only when the pieces change for different reasons. If two classes were touched by exactly the same commits, every time, they have behaved as **one** reason to change, and the split has bought nothing but indirection: the "shotgun surgery" of the lesson.

"Exactly the same set of commits" is the strict test: if `A` also changes alone sometimes, it has a reason of its own and stays separate. The `min_commits` guard keeps one lucky commit from looking like a pattern. Treat the output as a list of questions for a human, not a command: a pair that changes together today may be split on purpose for a team boundary.''',
    hints=[
        r'''For each class name, collect the set of commit indexes that touched it.''',
        r'''Compare the sets with `==` and require at least `min_commits` entries.''',
        r'''Go through the sorted names with two nested loops so each pair appears once as `(a, b)` with `a < b`.''',
    ],
),
]
