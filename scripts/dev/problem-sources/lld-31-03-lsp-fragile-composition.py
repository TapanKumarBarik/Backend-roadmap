# LLD 31.3 (LSP, Fragile Base Class and Composition): a contract-narrowing detector, a counting set built by composition, and a hierarchy smell checker.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-31-03-lsp-fragile-composition.py
LECTURE = 'lld/31-oop-pillar-3-inheritance/03-lsp-fragile-base-and-composition/README.md'

PROBLEMS = [
P(
    slug='inheritance-contract-narrowing-detector', title='Inheritance: Detect a Child That Narrows the Contract', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a detector that compares a parent method and a child method on sample inputs and reports where the child refuses inputs or breaks a promise the parent made.',
    related=[
        {'slug': 'lsp-substitution-checker', 'why': 'The same idea with a script of calls on objects.'},
        {'slug': 'python-solid-lsp-shapes', 'why': 'The classic Square and Rectangle trap.'},
    ],
    statement=r'''A child may **accept more** than its parent and **promise at least as much**; it breaks Liskov when it does the opposite. Write `contract_report(parent_fn, child_fn, samples, post=None)`.

- `samples` is a list or tuple of argument tuples; each is called as `fn(*args)` on both functions.
- A sample is **skipped** when the parent raises any `Exception` (the parent made no promise there).
- It is **rejected** when the parent succeeds and the child raises any `Exception`.
- It is **broken** when both succeed, `post` is given, and `post(args, parent_result)` is true but `post(args, child_result)` is not true.
- Return `{"rejected": [...], "broken": [...]}`: the **indexes** of the samples, each list ascending.
- If either function is not callable, or `post` is neither `None` nor callable, or `samples` is not a list or tuple of tuples, raise `TypeError`.

**Examples**

```python
report = contract_report(lambda x: x, lambda x: x if x > 0 else 1 / 0, [(1,), (-1,)])
# {'rejected': [1], 'broken': []}
```''',
    starter=r'''def contract_report(parent_fn, child_fn, samples, post=None):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def parent(x):
    return x * 2
def narrower(x):
    if x < 0:
        raise ValueError("negative")
    return x * 2
def wider(x):
    return x * 2 if x != 0 else 0
samples = [(1,), (-1,), (0,), (5,)]
assert contract_report(parent, parent, samples) == {"rejected": [], "broken": []}
assert contract_report(parent, narrower, samples) == {"rejected": [1], "broken": []}
assert contract_report(parent, wider, samples) == {"rejected": [], "broken": []}
def strict_parent(x):
    if x < 0:
        raise ValueError("no")
    return x
def lenient_child(x):
    return x
assert contract_report(strict_parent, lenient_child, [(-1,), (2,)]) == {"rejected": [], "broken": []}
def is_even(args, result):
    return result % 2 == 0
def odd_child(x):
    return x * 2 + (1 if x > 3 else 0)
assert contract_report(parent, odd_child, samples, is_even) == {"rejected": [], "broken": [3]}
assert contract_report(parent, odd_child, samples) == {"rejected": [], "broken": []}
def bad_both(x):
    if x == 5:
        raise KeyError("five")
    return x + 1
assert contract_report(parent, bad_both, samples, is_even) == {"rejected": [3], "broken": [2]}
assert contract_report(parent, lambda x: 7, samples, lambda a, r: r > 0) == {"rejected": [], "broken": []}
assert contract_report(parent, lambda x: 7, samples, lambda a, r: r != 7) == {"rejected": [], "broken": [0, 1, 2, 3]}
assert contract_report(lambda x: 3, lambda x: 4, [(0,)], lambda a, r: r == 3) == {"rejected": [], "broken": [0]}
assert contract_report(lambda x: 3, lambda x: 4, [(0,)], lambda a, r: r == 3 or None) == {"rejected": [], "broken": [0]}
assert contract_report(lambda x: 3, lambda x: 3, [(0,)], lambda a, r: r == 3) == {"rejected": [], "broken": []}
assert contract_report(lambda x: 3, lambda x: 4, [(0,)], lambda a, r: r == 5) == {"rejected": [], "broken": []}
def rectangle(w, h):
    return w * h
def square(w, h):
    return w * w
def area_of(args, r):
    return r == args[0] * args[1]
assert contract_report(rectangle, square, [(2, 2), (2, 3), (3, 2), (4, 4)], area_of) == {"rejected": [], "broken": [1, 2]}
assert contract_report(parent, parent, []) == {"rejected": [], "broken": []} and contract_report(parent, parent, ()) == {"rejected": [], "broken": []}
assert contract_report(parent, parent, [(1,), (2,)]) == {"rejected": [], "broken": []}
assert contract_report(strict_parent, lenient_child, [(-1,), (2,)], lambda a, r: r is None) == {"rejected": [], "broken": []}
assert raises(TypeError, contract_report, parent, parent, [], 5)
assert raises(TypeError, contract_report, 5, parent, samples) and raises(TypeError, contract_report, parent, None, samples)
assert raises(TypeError, contract_report, parent, parent, "ab") and raises(TypeError, contract_report, parent, parent, [1, 2]) and raises(TypeError, contract_report, parent, parent, samples, 5)''',
    solution=r'''def contract_report(parent_fn, child_fn, samples, post=None):
    if not callable(parent_fn) or not callable(child_fn):
        raise TypeError("both functions must be callable")
    if post is not None and not callable(post):
        raise TypeError("post must be callable")
    if not isinstance(samples, (list, tuple)) or not all(isinstance(s, tuple) for s in samples):
        raise TypeError("samples must be a list of argument tuples")
    rejected, broken = [], []
    for i, args in enumerate(samples):
        try:
            expected = parent_fn(*args)
        except Exception:
            continue
        try:
            actual = child_fn(*args)
        except Exception:
            rejected.append(i)
            continue
        if post is not None and post(args, expected) and not post(args, actual):
            broken.append(i)
    return {"rejected": rejected, "broken": broken}''',
    explanation=r'''Liskov has two halves and the report keeps them apart. **Rejected** is a narrowed precondition: the parent took this input and the child refuses it. **Broken** is a weakened postcondition: both took it, but the child's answer fails a property the parent's answer had. A sample the parent itself refuses says nothing about the child, so it is skipped, and a child that accepts *more* is fine.

The `Rectangle` and `Square` example shows why: for `(2, 3)` the parent returns 6 and the child 4, a failed `area == w * h`, even though no exception is raised. Only a property check (`post`) can see that kind of breakage.''',
    hints=[
        r'''Call the parent first and `continue` when it raises.''',
        r'''Put the child's call in its own `try`: an exception there means "rejected".''',
        r'''A broken sample needs the post-condition true for the parent's result and not true for the child's.''',
    ],
),
P(
    slug='inheritance-counting-set-by-composition', title='Inheritance: A Counting Set Built by Composition', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Count every item offered to a set without subclassing it, so add and add_all can never be counted twice, and expose only the methods you choose.',
    related=[
        {'slug': 'oop-multilevel-inheritance', 'why': 'What inheritance chains look like when they are safe.'},
        {'slug': 'lld-address-book', 'why': 'Another small container class that hides its storage.'},
    ],
    statement=r'''Subclassing `set` and overriding `add` to count items is fragile: `update` does not call `add`, so the count depends on how the parent works inside. Build `CountingSet` by **composition** instead: hold a container, do not inherit from `set`.

- `add(item)`: add the item; return `True` if it was new, `False` if it was already there. Counts one offer.
- `add_all(items)`: add every item of an iterable; return how many were **new**. Counts one offer per item. If any item is unhashable (`TypeError`), **nothing** is added or counted (all or nothing). A non-iterable raises `TypeError`.
- `discard(item)`: remove if present, no error if absent; returns `None`.
- `offered`: an attribute with the number of items offered to `add` and `add_all` so far (duplicates included, failures not).
- `item in s`, `len(s)` and `iter(s)` work; iteration is in **insertion order**.
- `repr(s)` is `CountingSet([1, 2])` with the items in insertion order.
- It must **not** be a `set`, and must not offer `pop`, `clear`, `update` or `remove`.

**Examples**

```python
s = CountingSet()
s.add(1); s.add_all([1, 2, 2])
(s.offered, len(s))     # (4, 2)
```''',
    starter=r'''class CountingSet:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = CountingSet()
assert s.offered == 0 and len(s) == 0 and list(s) == []
assert s.add(1) is True and s.add(1) is False and s.add(2) is True
assert s.offered == 3 and len(s) == 2
assert s.add_all([2, 3, 3, 4]) == 2
assert s.offered == 7 and len(s) == 4 and list(s) == [1, 2, 3, 4]
assert 3 in s and 9 not in s
assert s.discard(3) is None and 3 not in s and len(s) == 3
assert s.discard(99) is None and len(s) == 3
assert s.offered == 7
assert repr(s) == "CountingSet([1, 2, 4])"
assert repr(CountingSet()) == "CountingSet([])"
t = CountingSet()
assert t.add_all("abca") == 3 and t.offered == 4 and list(t) == ["a", "b", "c"]
assert t.add_all(iter([])) == 0 and t.add_all([]) == 0 and t.offered == 4
u = CountingSet()
u.add(1)
assert raises(TypeError, u.add_all, [2, [3], 4])
assert len(u) == 1 and u.offered == 1 and 2 not in u
assert raises(TypeError, u.add, [1]) and u.offered == 1 and len(u) == 1
assert raises(TypeError, u.add_all, 5) and u.offered == 1
assert u.add_all(x for x in (7, 8, 7)) == 2 and u.offered == 4
assert not isinstance(u, set)
for name in ("pop", "clear", "update", "remove", "union", "copy"):
    assert not hasattr(u, name), name
o = CountingSet()
o.add_all([3, 1])
o.add(2)
assert list(o) == [3, 1, 2] and repr(o) == "CountingSet([3, 1, 2])"
a, b = CountingSet(), CountingSet()
a.add(1)
assert b.offered == 0 and len(b) == 0 and 1 not in b
assert a.add(None) is True and None in a and a.add(None) is False
assert a.add(1.0) is False and a.add(True) is False and len(a) == 2''',
    solution=r'''class CountingSet:
    def __init__(self):
        self._items = {}
        self.offered = 0

    def add(self, item):
        hash(item)
        self.offered += 1
        if item in self._items:
            return False
        self._items[item] = None
        return True

    def add_all(self, items):
        batch = list(items)
        for item in batch:
            hash(item)
        self.offered += len(batch)
        new = 0
        for item in batch:
            if item not in self._items:
                self._items[item] = None
                new += 1
        return new

    def discard(self, item):
        self._items.pop(item, None)

    def __contains__(self, item):
        return item in self._items

    def __len__(self):
        return len(self._items)

    def __iter__(self):
        return iter(list(self._items))

    def __repr__(self):
        return f"CountingSet({list(self._items)!r})"''',
    explanation=r'''A `set` subclass that counts in `add` quietly depends on whether `update`, `|=` or the constructor call `add`. They do not, so the count is wrong in ways that change between Python versions: that is the fragile base class. Holding a dict inside and writing the three methods yourself removes the question, because there is exactly one path in.

Composition also makes the interface *smaller*: there is no `pop`, `clear` or `union` to keep consistent with `offered`. `add_all` hashes everything first so a bad item cannot leave a half-done update behind, which is the all-or-nothing rule in the statement.''',
    hints=[
        r'''Keep a dict inside (keys keep insertion order) and do not inherit from `set`.''',
        r'''In `add_all`, turn the iterable into a list and call `hash(item)` on every item before changing anything.''',
        r'''Only count an offer after it is accepted: a `TypeError` must leave `offered` as it was.''',
    ],
),
P(
    slug='inheritance-hierarchy-smell-checker', title='Inheritance: A Smell Checker for a Class Hierarchy', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a lint that reads a hierarchy and reports children that refuse what a parent promises, trees that are too deep and classes with too many bases.',
    related=[
        {'slug': 'lsp-substitution-checker', 'why': 'The run-time version of the refuse-the-parent smell.'},
        {'slug': 'oop-multiple-inheritance-mro', 'why': 'Several parents, and why to count them.'},
    ],
    statement=r'''Write `design_smells(classes)` for a hierarchy described as a dict `{name: spec}` where `spec` may have `"bases"` (list of class names, default `[]`), `"methods"` (the names the class defines itself, default `[]`) and `"refuses"` (the methods this class defines only to raise "not supported", default `[]`).

Return a **sorted list of unique strings**:

- `"X.m refuses what P promises"`: `X` lists `m` in `refuses` and some ancestor defines `m`. `P` is the **nearest** ancestor that defines `m`: search `X`'s bases in order, each base before its own ancestors (depth first), and take the first that lists `m` in `methods`. If no ancestor defines it, report nothing.
- `"X is N levels deep (limit 3)"`: the depth of `X` (a class with no bases is 1; otherwise 1 plus the deepest base) is more than 3.
- `"X has N bases (limit 2)"`: `X` lists more than 2 bases.

Raise `ValueError` for an unknown base (`"X: unknown base B"`), for a `refuses` name that is not in the class's own `methods` (`"X: refuses m but does not define it"`) and for an inheritance cycle (`"cycle at X"`). A non-dict raises `TypeError`.

**Examples**

```python
design_smells({"Bird": {"methods": ["fly"]}, "Penguin": {"bases": ["Bird"], "methods": ["fly"], "refuses": ["fly"]}})
# ['Penguin.fly refuses what Bird promises']
```''',
    starter=r'''def design_smells(classes):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def text_of(call, *args):
    try:
        call(*args)
    except ValueError as error:
        return str(error)
    return None

assert design_smells({}) == []
bird = {"Bird": {"methods": ["fly", "eat"]}, "Duck": {"bases": ["Bird"], "methods": ["swim"]}, "Penguin": {"bases": ["Bird"], "methods": ["fly"], "refuses": ["fly"]}}
assert design_smells(bird) == ["Penguin.fly refuses what Bird promises"]
mid = {"Bird": {"methods": ["fly"]}, "Mid": {"bases": ["Bird"], "methods": ["fly"]}, "Penguin": {"bases": ["Mid"], "methods": ["fly"], "refuses": ["fly"]}}
assert design_smells(mid) == ["Penguin.fly refuses what Mid promises"]
own = {"Bird": {"methods": ["eat"]}, "Penguin": {"bases": ["Bird"], "methods": ["dive"], "refuses": ["dive"]}}
assert design_smells(own) == []
skip = {"A": {"methods": ["go"]}, "B": {"bases": ["A"]}, "C": {"bases": ["B"], "methods": ["go"], "refuses": ["go"]}}
assert design_smells(skip) == ["C.go refuses what A promises"]
two = {"X": {"methods": ["run"]}, "Y": {"methods": ["run"]}, "Z": {"bases": ["Y", "X"], "methods": ["run"], "refuses": ["run"]}}
assert design_smells(two) == ["Z.run refuses what Y promises"]
deep_first = {"R": {"methods": ["run"]}, "P1": {"bases": ["R"]}, "P2": {"methods": ["run"]}, "K": {"bases": ["P1", "P2"], "methods": ["run"], "refuses": ["run"]}}
assert design_smells(deep_first) == ["K.run refuses what R promises"]
chain = {"A": {}, "B": {"bases": ["A"]}, "C": {"bases": ["B"]}}
assert design_smells(chain) == []
chain["D"] = {"bases": ["C"]}
assert design_smells(chain) == ["D is 4 levels deep (limit 3)"]
chain["E"] = {"bases": ["D"]}
assert design_smells(chain) == ["D is 4 levels deep (limit 3)", "E is 5 levels deep (limit 3)"]
diamond = {"A": {}, "B": {"bases": ["A"]}, "C": {"bases": ["A"]}, "D": {"bases": ["B", "C"]}}
assert design_smells(diamond) == []
lopsided = {"A": {}, "B": {"bases": ["A"]}, "R": {}, "M": {"bases": ["R", "B"]}}
assert design_smells(lopsided) == []
lopsided["N"] = {"bases": ["R", "M"]}
assert design_smells(lopsided) == ["N is 4 levels deep (limit 3)"]
many = {"A": {}, "B": {}, "C": {}, "M": {"bases": ["A", "B", "C"]}, "N": {"bases": ["A", "B"]}}
assert design_smells(many) == ["M has 3 bases (limit 2)"]
combo = {"A": {"methods": ["f"]}, "B": {}, "C": {}, "M": {"bases": ["A", "B", "C"], "methods": ["f"], "refuses": ["f"]}}
assert design_smells(combo) == ["M has 3 bases (limit 2)", "M.f refuses what A promises"]
many2 = {"A": {}, "B": {"bases": ["A"]}, "C": {"bases": ["B"]}, "D": {"bases": ["C"]}, "E": {"bases": ["D"]}, "F": {"bases": ["E"]}, "G": {"bases": ["A", "B", "C"]}, "H": {"bases": ["A", "B", "C"]}}
assert design_smells(many2) == ["D is 4 levels deep (limit 3)", "E is 5 levels deep (limit 3)", "F is 6 levels deep (limit 3)", "G has 3 bases (limit 2)", "G is 4 levels deep (limit 3)", "H has 3 bases (limit 2)", "H is 4 levels deep (limit 3)"]
assert text_of(design_smells, {"A": {"bases": ["Nope"]}}) == "A: unknown base Nope"
assert text_of(design_smells, {"A": {"methods": ["x"], "refuses": ["y"]}}) == "A: refuses y but does not define it"
assert text_of(design_smells, {"A": {"bases": ["B"]}, "B": {"bases": ["A"]}}) == "cycle at A"
assert raises(ValueError, design_smells, {"A": {"bases": ["A"]}})
assert raises(TypeError, design_smells, []) and raises(TypeError, design_smells, None)''',
    solution=r'''def design_smells(classes):
    if not isinstance(classes, dict):
        raise TypeError("classes must be a dict")
    for name, spec in classes.items():
        for base in spec.get("bases", []):
            if base not in classes:
                raise ValueError(f"{name}: unknown base {base}")
        for method in spec.get("refuses", []):
            if method not in spec.get("methods", []):
                raise ValueError(f"{name}: refuses {method} but does not define it")

    depths = {}

    def depth(name, trail=()):
        if name in trail:
            raise ValueError(f"cycle at {name}")
        if name not in depths:
            bases = classes[name].get("bases", [])
            depths[name] = 1 + max((depth(b, trail + (name,)) for b in bases), default=0)
        return depths[name]

    def ancestors(name):
        found = []
        for base in classes[name].get("bases", []):
            for item in [base] + ancestors(base):
                if item not in found:
                    found.append(item)
        return found

    smells = set()
    for name, spec in classes.items():
        if depth(name) > 3:
            smells.add(f"{name} is {depth(name)} levels deep (limit 3)")
        bases = spec.get("bases", [])
        if len(bases) > 2:
            smells.add(f"{name} has {len(bases)} bases (limit 2)")
        for method in spec.get("refuses", []):
            for ancestor in ancestors(name):
                if method in classes[ancestor].get("methods", []):
                    smells.add(f"{name}.{method} refuses what {ancestor} promises")
                    break
    return sorted(smells)''',
    explanation=r'''Each rule is a small question you can ask of a tree: *does a child take away a parent's promise* (the Penguin that cannot `fly`), *how deep is this* and *how many parents*. The nearest-ancestor rule matters because the message should name the class whose contract was broken, which is the first one in lookup order that actually defines the method.

Depth uses the longest chain (`1 + max`), so a diamond is only three deep. The cycle check is part of the depth walk: coming back to a class that is already on the current path means the hierarchy is circular and cannot have a depth.''',
    hints=[
        r'''Validate first (unknown bases, `refuses` not in `methods`), then compute depths with a recursive helper that carries the current path.''',
        r'''Build the ancestor list depth first: for each base, the base itself and then its own ancestors, without repeats.''',
        r'''Collect messages in a `set` and return `sorted(...)`.''',
    ],
),
]
