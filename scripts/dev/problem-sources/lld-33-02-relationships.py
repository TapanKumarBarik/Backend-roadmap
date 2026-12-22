# LLD 33.2 (Dependency, Association, Aggregation and Composition): relationships read from source code, every dependency cycle in a graph, and what survives when a whole is deleted.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-33-02-relationships.py
LECTURE = 'lld/33-uml-class-diagram-relationships/02-dependency-association-aggregation-composition/README.md'

PROBLEMS = [
P(
    slug='uml-relationships-from-source', title='UML: Read the Relationships Out of Python Source', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a classifier that reads class definitions with ast and reports composition, aggregation, association, dependency and inheritance between the classes it finds.',
    related=[
        {'slug': 'uml-choose-the-relationship', 'why': 'The same choice, made by hand.'},
        {'slug': 'uml-composition-house-rooms', 'why': 'The composition rule you are detecting.'},
    ],
    statement=r'''Write `find_relationships(source)` that parses Python source text with `ast` and returns a **sorted list** of `(owner, kind, other)` tuples. Only classes defined at the **top level** of the module count (call them *known* classes).

For each known class `C`, and for each method (`def`) in its body:

- **composition** `(C, "composition", X)`: in `__init__`, a statement `self.attr = value` (or `self.attr: T = value`) where `value` creates a known class `X` by calling it: `X(...)`, or a list or tuple whose items call known classes, or a list comprehension whose item calls one.
- **association** `(C, "association", X)`: a parameter annotated with a known class `X` that the method stores with `self.attr = param`.
- **aggregation** `(C, "aggregation", X)`: the same, but the parameter is annotated `list[X]` or `List[X]`.
- **dependency** `(C, "dependency", X)`: a parameter annotated `X` or `list[X]` / `List[X]` that is **not** stored with `self.attr = param` in that method (`self` is skipped; unannotated parameters are ignored).
- **inheritance** `(C, "inheritance", X)`: `X` is a known class named as a base of `C` (`class C(X)`).

Rules: relationships of a class to **itself** are ignored. If the same pair `(C, X)` gets several of the four kinds above, keep only the **strongest**: composition, then aggregation, then association, then dependency. Inheritance is reported **in addition**, never merged.

A non-`str` raises `TypeError`; source that does not parse raises `ValueError`.

**Examples**

```python
find_relationships("class Room: pass\nclass House:\n    def __init__(self):\n        self.rooms = [Room(), Room()]\n")
# [('House', 'composition', 'Room')]
```''',
    starter=r'''def find_relationships(source):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

HOUSE = """class Room:
    pass


class House:
    def __init__(self):
        self.rooms = [Room(), Room()]
        self.door = Door()


class Door:
    pass
"""
assert find_relationships(HOUSE) == [("House", "composition", "Door"), ("House", "composition", "Room")]
TEAM = """class Player: pass
class Coach: pass
class Team:
    def __init__(self, players: list[Player], coach: Coach):
        self.players = players
        self.coach = coach
"""
assert find_relationships(TEAM) == [("Team", "aggregation", "Player"), ("Team", "association", "Coach")]
assert find_relationships(TEAM.replace("list[Player]", "List[Player]")) == [("Team", "aggregation", "Player"), ("Team", "association", "Coach")]
PRINTER = """class Report: pass
class Printer:
    def print_report(self, report: Report):
        return str(report)
    def archive(self, reports: list[Report], count: int):
        self.last = len(reports)
"""
assert find_relationships(PRINTER) == [("Printer", "dependency", "Report")]
INHERIT = """class Vehicle: pass
class Engine: pass
class Car(Vehicle):
    def __init__(self):
        self.engine = Engine()
class Truck(Vehicle, Other, object):
    pass
"""
assert find_relationships(INHERIT) == [("Car", "composition", "Engine"), ("Car", "inheritance", "Vehicle"), ("Truck", "inheritance", "Vehicle")]
STRONGEST = """class B: pass
class A:
    def __init__(self, b: B):
        self.b = b
    def use(self, b: B):
        return b
class C:
    def __init__(self, b: B):
        self.b = B()
class D:
    def __init__(self, bs: list[B]):
        self.bs = bs
    def one(self, b: B):
        self.last = b
"""
assert find_relationships(STRONGEST) == [("A", "association", "B"), ("C", "composition", "B"), ("D", "aggregation", "B")]
COMP_FORMS = """class P: pass
class Q: pass
class R: pass
class W:
    def __init__(self):
        self.a = (P(), Q())
        self.b = [R() for _ in range(3)]
        self.c: P = P()
class V:
    def helper(self):
        self.p = P()
class U:
    def __init__(self):
        self.p = make_p()
        other.p = P()
        self.q = [1, 2]
        local = P()
"""
assert find_relationships(COMP_FORMS) == [("W", "composition", "P"), ("W", "composition", "Q"), ("W", "composition", "R")]
SELF = """class Node:
    def __init__(self, nxt: Node):
        self.nxt = nxt
        self.kids = [Node()]
class Tree(Node):
    pass
"""
assert find_relationships(SELF) == [("Tree", "inheritance", "Node")]
IGNORED = """class Known: pass
def helper(k: Known):
    return k
class Outer:
    class Inner:
        def __init__(self):
            self.k = Known()
    def method(self, plain, other: Unknown, num: int):
        self.plain = plain
"""
assert find_relationships(IGNORED) == []
STORE_ELSEWHERE = """class T: pass
class S:
    def __init__(self, t: T):
        pass
    def set_t(self, t: T):
        self.t = t
"""
assert find_relationships(STORE_ELSEWHERE) == [("S", "association", "T")]
KWONLY = """class T: pass
class S:
    def f(self, *, t: T):
        pass
class V:
    def g(self, a: T, /, b):
        pass
class W:
    async def run(self, t: T):
        pass
class X:
    def __init__(self):
        self.t: T = T()
class Y:
    def f(self: T):
        pass
class Z:
    def f(self, many: list[Ghost]):
        pass
class BOTH:
    def __init__(self, ts: list[T]):
        self.ts = ts
        self.more = [T()]
class Loop(Loop):
    pass
"""
assert find_relationships(KWONLY) == [("BOTH", "composition", "T"), ("S", "dependency", "T"), ("V", "dependency", "T"), ("W", "dependency", "T"), ("X", "composition", "T")]
assert find_relationships("") == [] and find_relationships("x = 1\n") == [] and find_relationships("class A: pass\n") == []
MANY = """class A: pass
class B: pass
class Z:
    def __init__(self, a: A, b: B):
        self.a = a
        self.b = B()
class Y:
    def run(self, b: B, a: A):
        pass
"""
assert find_relationships(MANY) == [("Y", "dependency", "A"), ("Y", "dependency", "B"), ("Z", "association", "A"), ("Z", "composition", "B")]
assert raises(ValueError, find_relationships, "class A(:\n") and raises(ValueError, find_relationships, "def f(:\n")
assert raises(TypeError, find_relationships, None) and raises(TypeError, find_relationships, b"class A: pass") and raises(TypeError, find_relationships, 5)''',
    solution=r'''import ast

_RANK = {"dependency": 0, "association": 1, "aggregation": 2, "composition": 3}


def find_relationships(source):
    if not isinstance(source, str):
        raise TypeError("source must be a string")
    try:
        tree = ast.parse(source)
    except SyntaxError:
        raise ValueError("source does not parse")
    classes = {node.name: node for node in tree.body if isinstance(node, ast.ClassDef)}

    def annotation(node):
        if isinstance(node, ast.Name) and node.id in classes:
            return node.id, False
        if (isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and node.value.id in ("list", "List")
                and isinstance(node.slice, ast.Name) and node.slice.id in classes):
            return node.slice.id, True
        return None

    def created(node):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in classes:
            return {node.func.id}
        if isinstance(node, (ast.List, ast.Tuple)):
            found = set()
            for item in node.elts:
                found |= created(item)
            return found
        if isinstance(node, ast.ListComp):
            return created(node.elt)
        return set()

    best = {}

    def note(owner, kind, other):
        if owner == other:
            return
        key = (owner, other)
        if key not in best or _RANK[kind] > _RANK[best[key]]:
            best[key] = kind

    inheritance = set()
    for name, cls in classes.items():
        for base in cls.bases:
            if isinstance(base, ast.Name) and base.id in classes and base.id != name:
                inheritance.add((name, "inheritance", base.id))
        for function in cls.body:
            if not isinstance(function, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            params = {}
            for arg in function.args.posonlyargs + function.args.args + function.args.kwonlyargs:
                if arg.arg == "self" or arg.annotation is None:
                    continue
                found = annotation(arg.annotation)
                if found:
                    params[arg.arg] = found
            stored = set()
            for node in ast.walk(function):
                if isinstance(node, ast.Assign):
                    targets, value = node.targets, node.value
                elif isinstance(node, ast.AnnAssign) and node.value is not None:
                    targets, value = [node.target], node.value
                else:
                    continue
                if not any(isinstance(t, ast.Attribute) and isinstance(t.value, ast.Name) and t.value.id == "self" for t in targets):
                    continue
                if isinstance(value, ast.Name) and value.id in params:
                    stored.add(value.id)
                    other, is_list = params[value.id]
                    note(name, "aggregation" if is_list else "association", other)
                if function.name == "__init__":
                    for other in created(value):
                        note(name, "composition", other)
            for param, (other, _) in params.items():
                if param not in stored:
                    note(name, "dependency", other)
    result = [(owner, kind, other) for (owner, other), kind in best.items()] + list(inheritance)
    return sorted(result)''',
    explanation=r'''The four non-inheritance relationships are separated by what the code does with the other class, which is exactly the lecture's test. **Created inside `__init__`** means the whole owns the lifetime (composition). **Handed in and stored** means it holds a reference to something that lives elsewhere (association, or aggregation when it is a collection of parts). **Handed in and not stored** is only a use (dependency).

Each pair keeps its strongest relationship because one class can be seen to do several of these: a class that stores a `B` in `__init__` and also takes a `B` in another method has one association with `B`, not an association plus a dependency. Walking the function with `ast.walk` finds assignments anywhere in the body, and checking `self` as the target keeps `other.p = P()` and local variables out.''',
    hints=[
        r'''Collect the top-level class names first; every other check asks "is this a known class?".''',
        r'''For each method, remember which annotated parameters were stored with `self.attr = param`; the rest are dependencies.''',
        r'''Keep a dict `(owner, other) -> kind` and only replace a kind with a stronger one.''',
    ],
),
P(
    slug='uml-find-dependency-cycles', title='UML: List Every Dependency Cycle', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a checker that finds every elementary cycle in a dependency graph of classes, each reported once and starting at its smallest name.',
    related=[
        {'slug': 'lld-task-dependency-graph', 'why': 'Refusing a cycle when it is added.'},
        {'slug': 'di-container-lifetimes-cycles', 'why': 'Why a cycle of dependencies cannot be built.'},
    ],
    statement=r'''Classes that depend on each other in a circle cannot be built or tested apart. Write `find_cycles(graph)`.

- `graph` is a dict `{name: dependencies}`; `dependencies` is a list, tuple or set of names (a plain `str` there is a `TypeError`). Names must be strings (`TypeError` otherwise). A dependency that is not a key of `graph` is allowed: it is a class with no dependencies of its own.
- Return **every elementary cycle** (a closed path that visits no class twice), each **once**, as a list of names rotated so it **starts at its smallest name** (plain string order). `A -> B -> A` is `["A", "B"]`. A class that depends on itself is the cycle `["A"]`.
- Repeated dependencies in a list count once.
- Sort the cycles by **length first, then alphabetically** (compare the lists).
- A graph with no cycles gives `[]`. A non-dict raises `TypeError`.

**Examples**

```python
find_cycles({"A": ["B"], "B": ["C"], "C": ["A"], "D": ["A"]})
# [['A', 'B', 'C']]
```''',
    starter=r'''def find_cycles(graph):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert find_cycles({}) == [] and find_cycles({"A": []}) == [] and find_cycles({"A": ["B"], "B": []}) == []
assert find_cycles({"A": ["B"], "B": ["C"], "C": ["A"], "D": ["A"]}) == [["A", "B", "C"]]
assert find_cycles({"C": ["A"], "A": ["B"], "B": ["C"]}) == [["A", "B", "C"]]
assert find_cycles({"B": ["C"], "C": ["B"]}) == [["B", "C"]]
assert find_cycles({"A": ["A"]}) == [["A"]] and find_cycles({"A": ["A", "A"], "B": []}) == [["A"]]
assert find_cycles({"A": ["B"], "B": ["A"]}) == [["A", "B"]]
assert find_cycles({"A": ["B", "C"], "B": ["A"], "C": ["A"]}) == [["A", "B"], ["A", "C"]]
assert find_cycles({"A": ["B"], "B": ["A", "C"], "C": ["A"]}) == [["A", "B"], ["A", "B", "C"]]
full = {"A": ["B", "C"], "B": ["A", "C"], "C": ["A", "B"]}
assert find_cycles(full) == [["A", "B"], ["A", "C"], ["B", "C"], ["A", "B", "C"], ["A", "C", "B"]]
assert find_cycles({"A": ["B", "B", "B"], "B": ["A"]}) == [["A", "B"]]
assert find_cycles({"A": ["B"], "B": ["A"], "C": ["D"], "D": ["C"], "E": ["E"]}) == [["E"], ["A", "B"], ["C", "D"]]
assert find_cycles({"A": ("B",), "B": {"A"}}) == [["A", "B"]]
assert find_cycles({"A": ["Ghost"], "B": ["A"]}) == [] and find_cycles({"A": ["B"], "B": ["Ghost", "A"]}) == [["A", "B"]]
assert find_cycles({"Z": ["Y"], "Y": ["X"], "X": ["Z"]}) == [["X", "Z", "Y"]]
assert find_cycles({"m": ["B"], "B": ["m"]}) == [["B", "m"]]
chain = {f"N{i}": [f"N{i + 1}"] for i in range(5)}
assert find_cycles(chain) == []
chain["N5"] = ["N0"]
assert find_cycles(chain) == [["N0", "N1", "N2", "N3", "N4", "N5"]]
diamond = {"A": ["B", "C"], "B": ["D"], "C": ["D"], "D": []}
assert find_cycles(diamond) == []
diamond["D"] = ["A"]
assert find_cycles(diamond) == [["A", "B", "D"], ["A", "C", "D"]]
g = {"A": ["B"], "B": ["A"]}
find_cycles(g)
assert g == {"A": ["B"], "B": ["A"]}
assert raises(TypeError, find_cycles, []) and raises(TypeError, find_cycles, None) and raises(TypeError, find_cycles, [("A", "B")])
assert raises(TypeError, find_cycles, {1: []}) and raises(TypeError, find_cycles, {"A": "B"}) and raises(TypeError, find_cycles, {"A": None}) and raises(TypeError, find_cycles, {"A": 5})
assert raises(TypeError, find_cycles, {1: ["A"]}) and raises(TypeError, find_cycles, {"A": [1]}) and raises(TypeError, find_cycles, {"A": ["B", None]})''',
    solution=r'''def find_cycles(graph):
    if not isinstance(graph, dict):
        raise TypeError("graph must be a dict")
    adjacent = {}
    for node, deps in graph.items():
        if type(node) is not str:
            raise TypeError("names must be strings")
        if not isinstance(deps, (list, tuple, set, frozenset)):
            raise TypeError("dependencies must be a list, tuple or set")
        for dep in deps:
            if type(dep) is not str:
                raise TypeError("names must be strings")
        adjacent[node] = sorted(set(deps))
    cycles = []
    for start in sorted(adjacent):
        def walk(node, path):
            for nxt in adjacent.get(node, []):
                if nxt == start:
                    cycles.append(list(path))
                elif nxt > start and nxt not in path:
                    walk(nxt, path + [nxt])
        walk(start, [start])
    return sorted(cycles, key=lambda cycle: (len(cycle), cycle))''',
    explanation=r'''Reporting every cycle once needs a canonical form, and "start at the smallest name" is the cheapest one. The search runs from each `start` and only walks through names **greater** than `start`, so a cycle is found exactly once, from its smallest member, and never as a rotation of itself. The `path` check stops a walk from visiting a class twice, which is what makes the cycle elementary.

Direction matters: `A -> B -> C -> A` and `A -> C -> B -> A` are different cycles (the complete graph has both), and a class missing from the dict simply has no outgoing edges. Sorting by `(length, cycle)` makes the output stable and puts the short, most worrying cycles first.''',
    hints=[
        r'''Start a depth-first walk from every name, but only step onto names larger than the start.''',
        r'''When a step reaches the start name, record a copy of the current path; skip names already on the path.''',
        r'''Sort the result with the key `(len(cycle), cycle)`.''',
    ],
),
P(
    slug='uml-cascade-delete-survivors', title='UML: What Survives When a Whole Is Deleted?', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a function that deletes some objects from a model and removes the composition parts with them, leaving aggregated and associated objects alive.',
    related=[
        {'slug': 'uml-composition-house-rooms', 'why': 'Parts that die with the whole.'},
        {'slug': 'uml-aggregation-team-players', 'why': 'Parts that outlive the whole.'},
    ],
    statement=r'''Write `survivors(objects, edges, deleted)`.

- `objects`: an iterable of unique names (strings).
- `edges`: an iterable of `(whole, kind, part)` tuples where `kind` is `"composition"`, `"aggregation"`, `"association"` or `"dependency"`; both names must be in `objects`.
- `deleted`: an iterable of names from `objects` to delete.

**Deleting an object also deletes every part it composes**, and the parts of those parts, and so on. No other kind of edge causes a deletion: aggregated, associated and used objects survive. Deleting a part never deletes its whole.

Return the sorted list of the names that **survive**.

Errors (all `ValueError`): an unknown name in `edges` or `deleted` (`"unknown object: <name>"`); an unknown `kind`; a part composed by **two different** wholes (`"<part> has two owners"`, the same edge twice is fine); a composition cycle, including a class composing itself (`"composition cycle"`); an edge that is not a 3-tuple.

**Examples**

```python
survivors(["house", "room", "team", "ann"], [("house", "composition", "room"), ("team", "aggregation", "ann")], ["house", "team"])
# ['ann']
```''',
    starter=r'''def survivors(objects, edges, deleted):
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

assert survivors(["house", "room", "team", "ann"], [("house", "composition", "room"), ("team", "aggregation", "ann")], ["house", "team"]) == ["ann"]
assert survivors(["a", "b", "c"], [], []) == ["a", "b", "c"] and survivors([], [], []) == []
assert survivors(["c", "a", "b"], [], ["b"]) == ["a", "c"]
tree = [("car", "composition", "engine"), ("engine", "composition", "piston"), ("car", "composition", "wheel")]
names = ["car", "engine", "piston", "wheel", "driver"]
assert survivors(names, tree, ["car"]) == ["driver"]
assert survivors(names, tree, ["engine"]) == ["car", "driver", "wheel"]
assert survivors(names, tree, ["piston"]) == ["car", "driver", "engine", "wheel"]
assert survivors(names, tree, ["wheel", "piston"]) == ["car", "driver", "engine"]
assert survivors(names, tree, []) == sorted(names)
for kind in ("aggregation", "association", "dependency"):
    assert survivors(["w", "p"], [("w", kind, "p")], ["w"]) == ["p"]
    assert survivors(["w", "p"], [("w", kind, "p")], ["p"]) == ["w"]
assert survivors(["w", "p"], [("w", "composition", "p")], ["p"]) == ["w"]
mixed = [("team", "composition", "badge"), ("team", "aggregation", "player"), ("player", "composition", "boots"), ("player", "association", "coach")]
assert survivors(["team", "badge", "player", "boots", "coach"], mixed, ["team"]) == ["boots", "coach", "player"]
assert survivors(["team", "badge", "player", "boots", "coach"], mixed, ["team", "player"]) == ["coach"]
assert survivors(["a", "b"], [("a", "composition", "b"), ("a", "composition", "b")], ["a"]) == []
assert survivors(["a", "b"], [("a", "composition", "b")], ["a", "a", "b"]) == []
assert survivors(["a", "b", "c"], [("a", "composition", "b"), ("b", "aggregation", "c")], ["a"]) == ["c"]
assert survivors(iter(["x", "y"]), iter([("x", "composition", "y")]), iter(["x"])) == []
assert survivors(("x", "y"), (("x", "dependency", "y"),), ("x",)) == ["y"]
assert text_of(survivors, ["a", "b", "c"], [("a", "composition", "c"), ("b", "composition", "c")], []) == "c has two owners"
assert survivors(["a", "b", "c"], [("a", "composition", "c"), ("b", "aggregation", "c")], ["a"]) == ["b"]
assert survivors(["a", "b", "c"], [("a", "composition", "c"), ("b", "association", "c")], ["a"]) == ["b"]
assert text_of(survivors, ["a", "b"], [("a", "composition", "b"), ("b", "composition", "a")], []) == "composition cycle"
assert text_of(survivors, ["a"], [("a", "composition", "a")], []) == "composition cycle"
assert text_of(survivors, ["a", "b", "c"], [("a", "composition", "b"), ("b", "composition", "c"), ("c", "composition", "a")], ["a"]) == "composition cycle"
assert survivors(["a", "b"], [("a", "aggregation", "b"), ("b", "aggregation", "a")], ["a"]) == ["b"]
assert text_of(survivors, ["a"], [("a", "composition", "ghost")], []) == "unknown object: ghost"
assert text_of(survivors, ["a"], [("ghost", "composition", "a")], []) == "unknown object: ghost"
assert text_of(survivors, ["a"], [], ["ghost"]) == "unknown object: ghost"
assert raises(ValueError, survivors, ["a", "b"], [("a", "owns", "b")], []) and raises(ValueError, survivors, ["a", "b"], [("a", "COMPOSITION", "b")], [])
assert raises(ValueError, survivors, ["a", "b"], [("a", "composition")], []) and raises(ValueError, survivors, ["a", "b"], [("a", "composition", "b", "x")], []) and raises(ValueError, survivors, ["a", "b"], ["ab"], [])
assert raises(ValueError, survivors, ["a", "a"], [], []) and raises(ValueError, survivors, ["a", "b"], [["a", "composition", "b"]], [])''',
    solution=r'''def survivors(objects, edges, deleted):
    names = list(objects)
    if len(set(names)) != len(names):
        raise ValueError("object names must be unique")
    known = set(names)
    owners, parts = {}, {}
    for edge in edges:
        if not isinstance(edge, tuple) or len(edge) != 3:
            raise ValueError("an edge is (whole, kind, part)")
        whole, kind, part = edge
        if kind not in ("composition", "aggregation", "association", "dependency"):
            raise ValueError(f"unknown kind: {kind}")
        for name in (whole, part):
            if name not in known:
                raise ValueError(f"unknown object: {name}")
        if kind == "composition":
            if part in owners and owners[part] != whole:
                raise ValueError(f"{part} has two owners")
            owners[part] = whole
            parts.setdefault(whole, [])
            if part not in parts[whole]:
                parts[whole].append(part)
    for start in known:
        current, seen = start, {start}
        while current in owners:
            current = owners[current]
            if current in seen:
                raise ValueError("composition cycle")
            seen.add(current)
    gone = set()
    pending = []
    for name in deleted:
        if name not in known:
            raise ValueError(f"unknown object: {name}")
        pending.append(name)
    while pending:
        name = pending.pop()
        if name in gone:
            continue
        gone.add(name)
        pending.extend(parts.get(name, []))
    return sorted(known - gone)''',
    explanation=r'''Composition is the only relationship that gives the whole **control of the part's lifetime**, so it is the only edge that cascades: when a whole goes, its parts go, and their parts, which is a walk down the composition edges. Aggregation, association and dependency leave the other object alone, which is the answer to the lecture's single question ("if the whole is deleted, do the parts still exist?").

The checks protect the model rather than the walk: a part with two owners could not die with both, and a composition cycle has no "whole" to start from. Detecting the cycle by following `owners` upward works because every part has at most one owner, so each object has at most one path to the top.''',
    hints=[
        r'''Store composition edges as `parts[whole] = [part, ...]` and `owners[part] = whole`.''',
        r'''To delete: put the deleted names on a stack, mark each as gone, and push its composed parts.''',
        r'''Check for two owners while reading the edges; check for cycles by walking `owners` upward from every object.''',
    ],
),
]
