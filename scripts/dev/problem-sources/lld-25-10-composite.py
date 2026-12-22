# LLD 25.10 (Composite): an org chart that refuses cycles, an expression tree that prints and evaluates itself, and folder totals built from a flat list of paths.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-10-composite.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/10-composite/README.md'

PROBLEMS = [
P(
    slug='composite-org-chart', title='Composite: An Org Chart That Refuses Cycles', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Employees and managers share one interface for salary, headcount, depth and search, and a manager cannot be added under itself or under its own report.',
    related=[
        {'slug': 'file-tree-composite', 'why': 'The same shape with files and folders.'},
        {'slug': 'lld-menu-composite', 'why': 'A menu of items and submenus.'},
    ],
    statement=r'''Write `Employee(name, salary)` (a leaf) and `Manager(name, salary)` (a composite). A name is a non-empty `str`, a salary an `int` of at least 0 (not `bool`); otherwise `ValueError`.

Both classes have the **same methods**, so a caller never asks which kind it has:

- `total_salary()`: the node's salary plus, for a manager, everything below.
- `headcount()`: the number of people in the subtree **including itself** (an employee has 1).
- `depth()`: an employee has depth 1; a manager has 1 plus the largest depth among its reports (a manager with no reports has depth 1).
- `find(name)`: the list of names on the path **from this node down to the first person called `name`** in depth-first, insertion order (this node included, so `find` of its own name is `[name]`), or `None` if nobody has that name.
- `parent`: the manager it was added to, or `None`.

Manager only:

- `add(person)`: `person` must be an `Employee` or `Manager` (`TypeError`). It must not already have a parent (`ValueError`), must not be the manager itself and must not be one of the manager's **ancestors** (`ValueError`, it would make a cycle). It returns the manager, so calls chain. An `Employee` has no `add`: calling it raises `AttributeError` as for any missing method.
- `remove(person)`: detaches a direct report (its `parent` becomes `None`); `ValueError` if the person is not a direct report.
- `reports`: a **new list** of the direct reports each time it is read.

**Example**

```python
boss = Manager("Ann", 100).add(Employee("Bo", 50))
boss.total_salary()    # 150
```''',
    starter=r'''class Employee:
    ...


class Manager:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

solo = Employee("Zed", 40)
assert solo.total_salary() == 40 and solo.headcount() == 1 and solo.depth() == 1 and solo.parent is None
assert solo.find("Zed") == ["Zed"] and solo.find("x") is None
assert not hasattr(solo, "add")
ceo = Manager("Ann", 100)
assert ceo.total_salary() == 100 and ceo.headcount() == 1 and ceo.depth() == 1 and ceo.reports == [] and ceo.find("Ann") == ["Ann"]
cto, cfo = Manager("Cy", 80), Manager("Di", 70)
dev1, dev2, acct = Employee("Eve", 50), Employee("Flo", 45), Employee("Gus", 30)
assert ceo.add(cto) is ceo
ceo.add(cfo)
cto.add(dev1).add(dev2)
cfo.add(acct)
assert ceo.reports == [cto, cfo] and cto.reports == [dev1, dev2] and dev1.parent is cto and cto.parent is ceo and ceo.parent is None
assert ceo.total_salary() == 100 + 80 + 70 + 50 + 45 + 30 and cto.total_salary() == 175 and cfo.total_salary() == 100
assert ceo.headcount() == 6 and cto.headcount() == 3 and cfo.headcount() == 2 and dev1.headcount() == 1
assert ceo.depth() == 3 and cto.depth() == 2 and cfo.depth() == 2 and dev2.depth() == 1
assert ceo.find("Gus") == ["Ann", "Di", "Gus"] and ceo.find("Flo") == ["Ann", "Cy", "Flo"] and cto.find("Gus") is None and ceo.find("Cy") == ["Ann", "Cy"]
twin_a, twin_b = Employee("Twin", 1), Employee("Twin", 2)
cfo.add(twin_a)
cto.add(twin_b)
assert ceo.find("Twin") == ["Ann", "Cy", "Twin"]
shown = ceo.reports
shown.append("junk")
assert len(ceo.reports) == 2
assert raises(ValueError, ceo.add, ceo) and raises(ValueError, cto.add, ceo) and raises(ValueError, dev1.parent.add, ceo)
deep = Manager("Deep", 1)
cto.add(deep)
assert raises(ValueError, deep.add, ceo) and raises(ValueError, deep.add, cto) and raises(ValueError, deep.add, deep)
assert raises(ValueError, cfo.add, dev1) and raises(ValueError, cto.add, dev1)
assert raises(TypeError, ceo.add, "bob") and raises(TypeError, ceo.add, None) and raises(TypeError, ceo.add, 5)
free = Manager("Free", 5)
deep.add(free)
assert free.parent is deep
before = ceo.headcount()
cto.remove(deep)
assert deep.parent is None and ceo.headcount() == before - 2 and deep.reports == [free]
assert raises(ValueError, cto.remove, deep) and raises(ValueError, ceo.remove, dev1) and raises(ValueError, ceo.remove, "x")
ceo.add(deep)
assert deep.parent is ceo and ceo.depth() == 3
moved = Manager("Moved", 3)
free.add(moved)
assert ceo.depth() == 4 and raises(ValueError, moved.add, deep)
cfo.remove(acct)
assert acct.parent is None
cto.add(acct)
assert acct.parent is cto and cfo.total_salary() == 70 + 1
for bad in ("", 5, None):
    assert raises(ValueError, Employee, bad, 1) and raises(ValueError, Manager, bad, 1), bad
for bad in (-1, 1.5, True, "5", None):
    assert raises(ValueError, Employee, "a", bad) and raises(ValueError, Manager, "a", bad), bad
assert Employee("zero", 0).total_salary() == 0''',
    solution=r'''def _check(name, salary):
    if type(name) is not str or not name:
        raise ValueError("name must be a non-empty string")
    if type(salary) is not int or salary < 0:
        raise ValueError("salary must be an int of at least 0")


class Employee:
    def __init__(self, name, salary):
        _check(name, salary)
        self.name = name
        self.salary = salary
        self.parent = None

    def total_salary(self):
        return self.salary

    def headcount(self):
        return 1

    def depth(self):
        return 1

    def find(self, name):
        return [self.name] if self.name == name else None


class Manager(Employee):
    def __init__(self, name, salary):
        super().__init__(name, salary)
        self._reports = []

    @property
    def reports(self):
        return list(self._reports)

    def add(self, person):
        if not isinstance(person, Employee):
            raise TypeError("only an Employee or a Manager can be added")
        if person.parent is not None:
            raise ValueError("already has a manager")
        node = self
        while node is not None:
            if node is person:
                raise ValueError("this would make a cycle")
            node = node.parent
        person.parent = self
        self._reports.append(person)
        return self

    def remove(self, person):
        if not any(r is person for r in self._reports):
            raise ValueError("not a direct report")
        self._reports = [r for r in self._reports if r is not person]
        person.parent = None

    def total_salary(self):
        return self.salary + sum(r.total_salary() for r in self._reports)

    def headcount(self):
        return 1 + sum(r.headcount() for r in self._reports)

    def depth(self):
        return 1 + max((r.depth() for r in self._reports), default=0)

    def find(self, name):
        if self.name == name:
            return [self.name]
        for r in self._reports:
            path = r.find(name)
            if path is not None:
                return [self.name] + path
        return None''',
    explanation=r'''The composite part is that `Manager` and `Employee` answer the same four questions, and `Manager` answers them by asking its reports the same question: `total_salary`, `headcount`, `depth` and `find` all recurse, and the base case is the leaf. The caller of `ceo.total_salary()` never checks a type.

Because a composite is a tree you build by hand, **the tree must stay a tree**. `add` therefore walks up from the manager through `parent` and refuses the person if it meets them, which covers adding itself, adding an ancestor, and (through the `parent is not None` check) adding someone who already has a boss. Without those two checks a cycle would make `total_salary` recurse until Python raised `RecursionError`.''',
    hints=[
        r'''Let `Manager` extend `Employee` so every method exists on both; the manager adds recursion over its reports.''',
        r'''To refuse a cycle, walk from the manager up through `parent` and compare with `is`.''',
        r'''`find` returns the path of names: on a match return `[self.name]`, otherwise prepend your name to a child's path.''',
    ],
),
P(
    slug='composite-expression-tree', title='Composite: An Expression Tree That Prints and Evaluates Itself', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Build Num, Var, Add, Mul and Neg nodes that share evaluate(), str() with only the parentheses that are needed, and variables().',
    related=[
        {'slug': 'file-tree-composite', 'why': 'The same recursion over files and folders.'},
        {'slug': 'lld-tree-iterator', 'why': 'Walking a tree without recursion in the caller.'},
    ],
    statement=r'''Write five node classes with the same interface: `Num(value)`, `Var(name)`, `Add(*terms)`, `Mul(*factors)` and `Neg(operand)`.

- `Num(value)`: an `int` or `float` (not `bool`), else `ValueError`. `Var(name)`: a non-empty `str` that is an identifier (`str.isidentifier()`), else `ValueError`.
- `Add` and `Mul` take **at least two** operands, every one a node, else `ValueError`. `Neg` takes one node. A non-node operand raises `TypeError`.
- `evaluate(env=None)`: `Num` gives its value; `Var` gives `env[name]` and raises `ValueError("unbound: <name>")` when it is missing (`env` may be `None`); `Add` sums, `Mul` multiplies, `Neg` negates.
- `str(node)`: `Num` is `str(value)`; `Var` is its name; `Add` joins its operands with `" + "`; `Mul` joins with `" * "`, but wraps an operand **that is an `Add`** in parentheses; `Neg` is `"-"` followed by its operand, wrapped in parentheses when the operand is an `Add` or a `Mul`. Nothing else is parenthesised.
- `variables()`: the sorted list of distinct variable names used in the tree.
- `size()`: the number of nodes in the tree, itself included.

**Example**

```python
e = Mul(Add(Num(1), Var("x")), Num(3))
str(e)                   # '(1 + x) * 3'
e.evaluate({"x": 2})     # 9
```''',
    starter=r'''class Num:
    ...


class Var:
    ...


class Add:
    ...


class Mul:
    ...


class Neg:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

n, x, y = Num(3), Var("x"), Var("y")
assert n.evaluate() == 3 and str(n) == "3" and n.variables() == [] and n.size() == 1
assert str(Num(2.5)) == "2.5" and str(Num(-4)) == "-4" and Num(2.5).evaluate({"x": 1}) == 2.5
assert x.evaluate({"x": 7}) == 7 and x.evaluate({"x": 7, "y": 1}) == 7 and str(x) == "x" and x.variables() == ["x"] and x.size() == 1
for env in (None, {}, {"y": 1}):
    try:
        x.evaluate(env)
        raise AssertionError("no error")
    except ValueError as error:
        assert str(error) == "unbound: x", str(error)
e = Mul(Add(Num(1), Var("x")), Num(3))
assert str(e) == "(1 + x) * 3" and e.evaluate({"x": 2}) == 9 and e.variables() == ["x"] and e.size() == 5
assert str(Add(Num(1), Mul(Num(2), Var("x")))) == "1 + 2 * x" and Add(Num(1), Mul(Num(2), Var("x"))).evaluate({"x": 5}) == 11
assert str(Add(Num(1), Num(2), Num(3))) == "1 + 2 + 3" and Add(Num(1), Num(2), Num(3)).evaluate() == 6
assert str(Mul(Num(2), Num(3), Num(4))) == "2 * 3 * 4" and Mul(Num(2), Num(3), Num(4)).evaluate() == 24
assert str(Add(Add(Num(1), Num(2)), Num(3))) == "1 + 2 + 3"
assert str(Mul(Add(Num(1), Num(2)), Add(Num(3), Num(4)))) == "(1 + 2) * (3 + 4)"
assert str(Mul(Mul(Num(1), Num(2)), Num(3))) == "1 * 2 * 3"
assert str(Mul(Num(2), Neg(Var("x")))) == "2 * -x" and Mul(Num(2), Neg(Var("x"))).evaluate({"x": 5}) == -10
assert str(Neg(Num(3))) == "-3" and Neg(Num(3)).evaluate() == -3 and str(Neg(Var("x"))) == "-x"
assert str(Neg(Add(Num(1), Num(2)))) == "-(1 + 2)" and Neg(Add(Num(1), Num(2))).evaluate() == -3
assert str(Neg(Mul(Num(2), Var("x")))) == "-(2 * x)" and Neg(Mul(Num(2), Var("x"))).evaluate({"x": 4}) == -8
assert str(Neg(Neg(Var("x")))) == "--x" and Neg(Neg(Num(2))).evaluate() == 2
assert str(Add(Neg(Var("x")), Num(1))) == "-x + 1"
assert str(Add(Num(-1), Var("x"))) == "-1 + x"
big = Add(Mul(Var("b"), Var("b")), Neg(Mul(Num(4), Mul(Var("a"), Var("c")))))
assert str(big) == "b * b + -(4 * a * c)" and big.evaluate({"a": 1, "b": 5, "c": 2}) == 17 and big.variables() == ["a", "b", "c"] and big.size() == 10
assert Add(Var("z"), Var("a"), Var("z")).variables() == ["a", "z"]
assert Mul(Var("x"), Var("x")).size() == 3 and Neg(Num(1)).size() == 2 and Add(Num(1), Num(2), Num(3)).size() == 4
assert Add(Num(0.5), Num(0.25)).evaluate() == 0.75
tree = Add(Var("x"), Num(1))
tree.evaluate({"x": 1})
assert tree.evaluate({"x": 10}) == 11 and str(tree) == "x + 1"
for bad in (True, "3", None, [1], 1 + 2j):
    assert raises(ValueError, Num, bad), bad
for bad in ("", "1x", "a b", "x-y", 5, None):
    assert raises(ValueError, Var, bad), bad
assert raises(ValueError, Add, Num(1)) and raises(ValueError, Add) and raises(ValueError, Mul, Num(1)) and raises(ValueError, Mul)
assert raises(TypeError, Add, Num(1), 2) and raises(TypeError, Mul, "a", Num(1)) and raises(TypeError, Neg, 5) and raises(TypeError, Neg, None) and raises(TypeError, Add, Num(1), None)''',
    solution=r'''class _Node:
    def variables(self):
        return sorted(self._names())

    def _names(self):
        return set()

    def size(self):
        return 1


def _need_nodes(operands):
    for operand in operands:
        if not isinstance(operand, _Node):
            raise TypeError("an operand must be a node")


class Num(_Node):
    def __init__(self, value):
        if type(value) not in (int, float):
            raise ValueError("a number must be an int or a float")
        self.value = value

    def evaluate(self, env=None):
        return self.value

    def __str__(self):
        return str(self.value)


class Var(_Node):
    def __init__(self, name):
        if type(name) is not str or not name.isidentifier():
            raise ValueError("a variable name must be an identifier")
        self.name = name

    def evaluate(self, env=None):
        if not env or self.name not in env:
            raise ValueError("unbound: " + self.name)
        return env[self.name]

    def _names(self):
        return {self.name}

    def __str__(self):
        return self.name


class _Many(_Node):
    def __init__(self, *operands):
        if len(operands) < 2:
            raise ValueError("at least two operands are needed")
        _need_nodes(operands)
        self.operands = operands

    def _names(self):
        return set().union(*(o._names() for o in self.operands))

    def size(self):
        return 1 + sum(o.size() for o in self.operands)


class Add(_Many):
    def evaluate(self, env=None):
        return sum(o.evaluate(env) for o in self.operands)

    def __str__(self):
        return " + ".join(str(o) for o in self.operands)


class Mul(_Many):
    def evaluate(self, env=None):
        result = 1
        for o in self.operands:
            result *= o.evaluate(env)
        return result

    def __str__(self):
        return " * ".join("(" + str(o) + ")" if isinstance(o, Add) else str(o) for o in self.operands)


class Neg(_Node):
    def __init__(self, operand):
        _need_nodes([operand])
        self.operand = operand

    def evaluate(self, env=None):
        return -self.operand.evaluate(env)

    def _names(self):
        return self.operand._names()

    def size(self):
        return 1 + self.operand.size()

    def __str__(self):
        text = str(self.operand)
        return "-(" + text + ")" if isinstance(self.operand, (Add, Mul)) else "-" + text''',
    explanation=r'''Every node answers `evaluate`, `str`, `variables` and `size`, and every composite answers by asking its children: the tree is walked by the nodes themselves, there is no `isinstance` ladder in a visitor function. `size` is the cleanest picture of it: a leaf is `1`, a composite is `1` plus the sum over its operands.

The printing rules are the interesting part, because **parentheses carry meaning**. `1 + 2 * x` needs none (multiplication binds tighter), but `(1 + x) * 3` does, so only `Mul` wraps an `Add` operand, and only `Neg` wraps an `Add` or a `Mul`. Adding parentheses everywhere would be simpler and also wrong in the sense of the tests: they pin down that nothing else is wrapped. The check `not env or ...` treats `None` and `{}` the same way: a variable with nothing to look in is unbound.''',
    hints=[
        r'''Give the base class `variables` (sorted) and `size`, and let each node report its own names and size.''',
        r'''Only `Mul` needs to look at its operand's type, to wrap an `Add` in parentheses.''',
        r'''`type(value) in (int, float)` keeps `bool` out.''',
    ],
),
P(
    slug='composite-folder-sizes', title='Composite: Folder Totals From a Flat List of Files', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Given a flat dict of file paths and sizes, build the implied folders and return the total size of every folder including the root.',
    related=[
        {'slug': 'lld-in-memory-file-system', 'why': 'A fuller tree with paths.'},
        {'slug': 'file-tree-composite', 'why': 'The same totals with real node classes.'},
    ],
    statement=r'''Write `folder_sizes(files)`. `files` is a dict from a file path to its size in bytes. A path is made of segments joined by `"/"` (`"docs/a.txt"`); sizes are `int`s of at least 0, not `bool`.

Return a dict that has one entry for **every folder** that is implied by the paths, with the total size of all files below it (at any depth). The root folder is the key `"/"`; the other folders are written like `"docs"` and `"docs/img"`, without a leading or trailing slash. Files are **not** keys. The keys are in **sorted order** (`list(result)` equals `sorted(result)`).

Raise `ValueError` for: a path that is not a non-empty `str`, a path with an empty segment (a leading, trailing or doubled `/`), a segment that is `"."` or `".."`, a size that is not a valid size, and a path that is **both a file and a folder** (for example `"a"` and `"a/b"` together). `files` must be a `dict`, else `TypeError`. The input is not changed.

**Example**

```python
folder_sizes({"a/b/c.txt": 5, "a/d.txt": 3, "e.txt": 1})
# {'/': 9, 'a': 8, 'a/b': 5}
```''',
    starter=r'''def folder_sizes(files):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert folder_sizes({}) == {"/": 0}
assert folder_sizes({"e.txt": 1}) == {"/": 1}
assert folder_sizes({"a/b/c.txt": 5, "a/d.txt": 3, "e.txt": 1}) == {"/": 9, "a": 8, "a/b": 5}
assert folder_sizes({"docs/a.txt": 10, "docs/img/p.png": 200, "docs/img/q.png": 300, "src/main.py": 40, "src/lib/x.py": 7}) == {"/": 557, "docs": 510, "docs/img": 500, "src": 47, "src/lib": 7}
assert folder_sizes({"x/y/z/w.txt": 4}) == {"/": 4, "x": 4, "x/y": 4, "x/y/z": 4}
assert folder_sizes({"a/f": 0, "b/g": 0}) == {"/": 0, "a": 0, "b": 0}
r = folder_sizes({"b/z": 1, "a/y": 2, "a/b/x": 3, "c": 4})
assert list(r) == sorted(r) == ["/", "a", "a/b", "b"] and r == {"/": 10, "a": 5, "a/b": 3, "b": 1}
assert folder_sizes({"a/b": 1, "a/c": 2, "ab/c": 4}) == {"/": 7, "a": 3, "ab": 4}
assert folder_sizes({"a.txt": 1, "a/b.txt": 2}) == {"/": 3, "a": 2}
src = {"d/f": 1, "d/e/g": 2}
before = dict(src)
folder_sizes(src)
assert src == before
assert folder_sizes({"a b/c d.txt": 2}) == {"/": 2, "a b": 2}
assert folder_sizes({"d/f.txt": 1, "d/f.txt.bak": 2}) == {"/": 3, "d": 3}
assert folder_sizes({"d/e": 1, "d/e2/f": 2}) == {"/": 3, "d": 3, "d/e2": 2}
assert raises(ValueError, folder_sizes, {"a": 1, "a/b": 2}) and raises(ValueError, folder_sizes, {"a/b": 1, "a": 2})
assert raises(ValueError, folder_sizes, {"a/b/c": 1, "a/b": 2}) and raises(ValueError, folder_sizes, {"a/b": 1, "a/b/c/d": 2})
for bad in ("", "/", "/a", "a/", "a//b", "//", "./a", "a/./b", "../a", "a/..", "a/../b", ".", ".."):
    assert raises(ValueError, folder_sizes, {bad: 1}), bad
for bad in (5, None, b"a", ("a",)):
    assert raises(ValueError, folder_sizes, {bad: 1}), bad
for bad in (-1, 1.5, True, "5", None):
    assert raises(ValueError, folder_sizes, {"a/b": bad}), bad
for bad in ([], [("a", 1)], None, "a", 5):
    assert raises(TypeError, folder_sizes, bad), bad
assert folder_sizes({"ok": 1, "a/b": 2}) == {"/": 3, "a": 2} and raises(ValueError, folder_sizes, {"ok": 1, "bad//x": 2})
assert folder_sizes({"a..b/c": 1, "...": 2}) == {"/": 3, "a..b": 1}''',
    solution=r'''def folder_sizes(files):
    if type(files) is not dict:
        raise TypeError("files must be a dict")
    totals = {"/": 0}
    folders = set()
    leaves = set()
    for path, size in files.items():
        if type(path) is not str or not path:
            raise ValueError("a path is a non-empty string")
        if type(size) is not int or size < 0:
            raise ValueError("a size is an int of at least 0")
        parts = path.split("/")
        for part in parts:
            if part in ("", ".", ".."):
                raise ValueError("bad segment in " + path)
        leaves.add(path)
        for i in range(1, len(parts)):
            folders.add("/".join(parts[:i]))
    clash = leaves & folders
    if clash:
        raise ValueError("both a file and a folder: " + min(clash))
    for folder in folders:
        totals[folder] = 0
    for path, size in files.items():
        parts = path.split("/")
        totals["/"] += size
        for i in range(1, len(parts)):
            totals["/".join(parts[:i])] += size
    return {key: totals[key] for key in sorted(totals)}''',
    explanation=r'''The input is flat, but the answer is about a **tree** nobody built: each path adds its size to every folder on the way down, which is exactly "a folder's total is the sum of what is below it" without creating node classes. Walking the prefixes of each path (`parts[:1]`, `parts[:2]`, ...) is the composite recursion turned into a loop.

The validation is the real exercise. A name cannot be a file and a folder at the same time, so the set of file paths and the set of implied folders must not overlap; segments such as `""`, `"."` and `".."` are rejected because they would give two spellings of one folder. Everything is checked **before** any total is built, so a bad path late in the dict cannot leave a half-result.''',
    hints=[
        r'''For `"a/b/c.txt"` the folders are `"a"` and `"a/b"`: the joined prefixes of the segments except the last.''',
        r'''Collect all file paths and all implied folders first; if the two sets share a name, raise.''',
        r'''Return `{key: totals[key] for key in sorted(totals)}` so the order is stable.''',
    ],
),
]
