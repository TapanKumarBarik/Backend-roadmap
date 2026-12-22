# LLD 27.17 (Modules, Packages and Imports): the import system in miniature (cache, run once, cycles, failure), an import-order and cycle detector, and relative-name resolution.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-17-modules-packages-imports.py
LECTURE = 'lld/27-python-interview/17-modules-packages-and-imports/README.md'

PROBLEMS = [
P(
    slug='imp-mini-importer', title='Imports: A Tiny Import System', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write the import machinery in miniature: look in the cache, run the module source once, register the module before running it so cycles see a half-built one, and forget a module whose import failed.',
    related=[
        {'slug': 'sender-registry', 'why': 'A registry that modules can add to.'},
        {'slug': 'lld-notification-factory', 'why': 'Finding an implementation by name.'},
    ],
    statement=r'''Write `MiniImporter(sources)`. `sources` is a dict from module name to the module's **source code** (a `str`; otherwise `TypeError`).

`import_module(name)`:

1. If `name` is already in `importer.modules` (a dict of module objects), return that module. Module code never runs twice.
2. If `name` is not in `sources`, raise `ModuleNotFoundError` (give it `name=name`).
3. Otherwise create a `types.ModuleType(name)` and put it in `importer.modules` **before** running its code. Then run the source in the module's own namespace, count the run in `importer.runs[name]`, and return the module.
4. The namespace of every module contains `import_module` (this importer's function, so sources can import others) and `log(message)` which appends to `importer.log`. The module's `__name__` is its name.
5. If running the code raises, remove the module from `importer.modules` again (a half-built module must not stay), and let the error propagate. The next import tries again, and `runs` counts that attempt too.

Because of step 3, a circular import returns the **partially initialised** module instead of recursing forever.

`reload(name)` runs the source again **in the same module object** (the identity stays, old names stay unless the new code replaces them), counts the run and returns the module. A module that is not imported yet raises `ImportError`.

The importer keeps its own copy of `sources` (changing the dict afterwards changes nothing).

`importer.runs` is a `dict` from name to how many times its code ran (a module never run has no entry).''',
    starter=r'''class MiniImporter:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

sources = {
    "config": 'log("config runs")\nDEBUG = True\nLEVEL = 3',
    "app": 'log("app runs")\nconfig = import_module("config")\nSETTING = config.LEVEL * 2',
    "other": 'log("other runs")\nconfig = import_module("config")',
    "main": 'log("name is " + __name__)',
}
imp = MiniImporter(sources)
assert imp.modules == {} and imp.runs == {} and imp.log == []
config = imp.import_module("config")
assert config.DEBUG is True and config.LEVEL == 3 and config.__name__ == "config"
assert imp.import_module("config") is config and imp.runs == {"config": 1} and imp.log == ["config runs"]
app = imp.import_module("app")
assert app.SETTING == 6 and app.config is config and imp.modules["app"] is app
assert imp.import_module("other").config is config
assert imp.runs == {"config": 1, "app": 1, "other": 1}
assert imp.log == ["config runs", "app runs", "other runs"]
imp.import_module("main")
assert imp.log[-1] == "name is main" and imp.modules["main"].__name__ == "main"
assert sorted(imp.modules) == ["app", "config", "main", "other"]
mine = {"m": "VALUE = 1"}
copy_importer = MiniImporter(mine)
mine["m"] = "VALUE = 2"
assert copy_importer.import_module("m").VALUE == 1
other = MiniImporter(sources)
assert other.import_module("config") is not config and other.runs == {"config": 1}
try:
    imp.import_module("missing")
except ModuleNotFoundError as error:
    assert error.name == "missing"
else:
    raise AssertionError("an unknown module must not import")
assert "missing" not in imp.modules and "missing" not in imp.runs
cycle = MiniImporter({
    "a": 'log("a start")\nx = 1\nb = import_module("b")\ny = 2\nlog("a end")',
    "b": 'log("b start")\na = import_module("a")\nseen = (hasattr(a, "x"), hasattr(a, "y"))\nlog("b end")',
})
a = cycle.import_module("a")
assert cycle.log == ["a start", "b start", "b end", "a end"]
assert a.b.seen == (True, False) and a.b.a is a and a.y == 2
assert cycle.runs == {"a": 1, "b": 1}
failing = MiniImporter({"bad": 'log("bad runs")\nraise ValueError("broken module")', "uses": 'bad = import_module("bad")'})
assert raises(ValueError, failing.import_module, "bad")
assert "bad" not in failing.modules and failing.runs == {"bad": 1}
assert raises(ValueError, failing.import_module, "bad")
assert failing.runs == {"bad": 2} and failing.log == ["bad runs", "bad runs"]
assert raises(ValueError, failing.import_module, "uses")
assert "uses" not in failing.modules and "bad" not in failing.modules
partial = MiniImporter({"p": 'x = 1\nraise KeyError("late")'})
assert raises(KeyError, partial.import_module, "p")
assert partial.modules == {}
state = MiniImporter({"counter": 'COUNT = globals().get("COUNT", 0) + 1\nOTHER = 5'})
counter = state.import_module("counter")
assert counter.COUNT == 1
counter.EXTRA = "kept"
assert state.reload("counter") is counter
assert counter.COUNT == 2 and counter.EXTRA == "kept" and state.runs == {"counter": 2}
assert state.import_module("counter") is counter and state.runs == {"counter": 2}
assert raises(ImportError, state.reload, "never")
assert raises(ImportError, MiniImporter({"x": "pass"}).reload, "x")
assert raises(TypeError, MiniImporter, {"x": 5})
assert raises(TypeError, MiniImporter, {"x": None})
assert raises(TypeError, MiniImporter, {"x": b"pass"})''',
    solution=r'''import types


class MiniImporter:
    def __init__(self, sources):
        for name, source in sources.items():
            if type(source) is not str:
                raise TypeError("the source of " + str(name) + " must be a str")
        self.sources = dict(sources)
        self.modules = {}
        self.runs = {}
        self.log = []

    def _run(self, name, module):
        namespace = module.__dict__
        namespace["import_module"] = self.import_module
        namespace["log"] = self.log.append
        self.runs[name] = self.runs.get(name, 0) + 1
        exec(compile(self.sources[name], name, "exec"), namespace)

    def import_module(self, name):
        if name in self.modules:
            return self.modules[name]
        if name not in self.sources:
            raise ModuleNotFoundError(f"No module named {name!r}", name=name)
        module = types.ModuleType(name)
        self.modules[name] = module
        try:
            self._run(name, module)
        except BaseException:
            self.modules.pop(name, None)
            raise
        return module

    def reload(self, name):
        if name not in self.modules:
            raise ImportError(f"module {name!r} not in modules")
        self._run(name, self.modules[name])
        return self.modules[name]''',
    explanation=r'''This is what `import x` does in CPython, minus the file search. The cache lookup is why module code runs once and why a module behaves like a singleton. Registering the module **before** running it is what makes a circular import finish: the second importer gets the module object that is still being built, and sees only the names defined so far (`seen == (True, False)`). That is the reason cycles produce `AttributeError` or `ImportError` ("partially initialised module") rather than an infinite loop. A failed import must be removed from the cache, otherwise the next `import` would return a broken module. `reload` reuses the same module dict, so objects holding a reference to the module see the new code.''',
    hints=[
        r'''Keep `self.modules` as the cache; check it first.''',
        r'''Insert the new `types.ModuleType(name)` into the cache before `exec`, and remove it in an `except` that re-raises.''',
        r'''Use `exec(compile(source, name, "exec"), module.__dict__)`, after putting `import_module` and `log` into that dict.''',
    ],
),
P(
    slug='imp-import-order-cycles', title='Imports: Import Order and Circular Import Detection', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='From a map of who imports whom, produce an order in which every module comes after the modules it imports, or report the exact import cycle.',
    related=[
        {'slug': 'semver-bump-and-caret', 'why': 'Another problem about what depends on what.'},
        {'slug': 'lld-task-scheduler', 'why': 'Ordering work with dependencies.'},
    ],
    statement=r'''Write `ImportCycle` and `import_order(deps)`.

`deps` maps each module name to the **list** of module names it imports. Every imported name must also be a key of `deps`; a value that is not a list, or an unknown module, raises `ValueError`.

Return a list of all modules in an order where **every module appears after the modules it imports**. Make the result deterministic: visit the modules in **sorted** order of name, and for each module visit its imports in the **listed** order, adding a module to the result after all its imports are in.

If the imports contain a cycle, raise `ImportCycle`, a subclass of `Exception` with an attribute `cycle`: the list of module names along the cycle that the walk meets first, starting and ending with the same name, for example `["a", "b", "a"]`, and the message `"circular import: a -> b -> a"`. A module that imports itself is a cycle `["a", "a"]`.

(The walk is a depth-first search: when it reaches a module that is still being visited, the cycle is the part of the current path from that module to the end, plus that module again.)

**Example**

```python
import_order({"app": ["db", "log"], "db": ["log"], "log": []})   # ['log', 'db', 'app']
```''',
    starter=r'''class ImportCycle(Exception):
    ...


def import_order(deps):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert import_order({}) == []
assert import_order({"a": []}) == ["a"]
assert import_order({"app": ["db", "log"], "db": ["log"], "log": []}) == ["log", "db", "app"]
assert import_order({"b": [], "a": []}) == ["a", "b"]
assert import_order({"a": ["c", "b"], "b": [], "c": []}) == ["c", "b", "a"]
assert import_order({"a": ["b"], "b": ["c"], "c": []}) == ["c", "b", "a"]
assert import_order({"top": ["x", "y"], "x": ["base"], "y": ["base"], "base": []}) == ["base", "x", "y", "top"]
assert import_order({"a": ["b", "b"], "b": []}) == ["b", "a"]
order = import_order({"z": ["m"], "m": ["a"], "a": [], "q": []})
assert order == ["a", "m", "q", "z"]
diamond = {"d": ["b", "c"], "b": ["a"], "c": ["a"], "a": []}
assert import_order(diamond) == ["a", "b", "c", "d"]
try:
    import_order({"a": ["b"], "b": ["a"]})
except ImportCycle as error:
    assert error.cycle == ["a", "b", "a"] and str(error) == "circular import: a -> b -> a"
    assert isinstance(error, Exception)
else:
    raise AssertionError("a cycle must be reported")
try:
    import_order({"a": ["a"]})
except ImportCycle as error:
    assert error.cycle == ["a", "a"] and str(error) == "circular import: a -> a"
else:
    raise AssertionError("a self import is a cycle")
try:
    import_order({"a": ["b"], "b": ["c"], "c": ["b"]})
except ImportCycle as error:
    assert error.cycle == ["b", "c", "b"]
else:
    raise AssertionError("the cycle must not include the module that leads into it")
try:
    import_order({"x": ["y"], "y": ["z"], "z": ["x"], "ok": []})
except ImportCycle as error:
    assert error.cycle == ["x", "y", "z", "x"]
else:
    raise AssertionError("a three module cycle")
try:
    import_order({"ok": [], "b": ["c"], "c": ["d"], "d": ["b", "ok"]})
except ImportCycle as error:
    assert error.cycle == ["b", "c", "d", "b"]
else:
    raise AssertionError("a cycle that ends at a module with another import")
try:
    import_order({"a": ["b", "c"], "b": [], "c": ["a"]})
except ImportCycle as error:
    assert error.cycle == ["a", "c", "a"]
else:
    raise AssertionError("a finished import is not part of the cycle")
deps = {"a": ["b"], "b": []}
import_order(deps)
assert deps == {"a": ["b"], "b": []}
assert raises(ValueError, import_order, {"a": ["missing"]})
assert raises(ValueError, import_order, {"a": "b", "b": []})
assert raises(ValueError, import_order, {"a": ("b",), "b": []})
assert raises(ValueError, import_order, {"a": None})
assert raises(ValueError, import_order, ["a", "b"])''',
    solution=r'''class ImportCycle(Exception):
    def __init__(self, cycle):
        super().__init__("circular import: " + " -> ".join(cycle))
        self.cycle = cycle


def import_order(deps):
    if type(deps) is not dict:
        raise ValueError("deps must be a dict")
    for name, imports in deps.items():
        if type(imports) is not list or any(i not in deps for i in imports):
            raise ValueError("bad imports for " + str(name))
    order = []
    done = set()
    path = []

    def visit(name):
        if name in done:
            return
        if name in path:
            raise ImportCycle(path[path.index(name):] + [name])
        path.append(name)
        for imported in deps[name]:
            visit(imported)
        path.pop()
        done.add(name)
        order.append(name)

    for name in sorted(deps):
        visit(name)
    return order''',
    explanation=r'''This is a depth-first topological sort. A module is added to the result only after everything it imports, which is the order Python would need to execute them in. The "path" is the set of modules currently being visited: meeting one of them again means a cycle, and slicing the path from that module gives the cycle without the modules that merely lead into it (`b -> c -> b`, not `a -> b -> c -> b`). The usual fixes for the cycle are the ones in the lecture: move the shared code to a third module, or import inside the function that needs it.''',
    hints=[
        r'''Visit modules in sorted order; keep `done` (finished) and `path` (being visited).''',
        r'''If you reach a name that is in `path`, the cycle is `path[path.index(name):] + [name]`.''',
        r'''Append a module to the result only after all its imports were visited.''',
    ],
),
P(
    slug='imp-resolve-relative-import', title='Imports: Resolve a Relative Import Name', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Turn "from . import x" and "from ..utils import y" into absolute module names given the package of the importing module, and refuse to climb above the top package.',
    related=[
        {'slug': 'semver-bump-and-caret', 'why': 'Parsing a small string format with strict rules.'},
        {'slug': 'load-scores', 'why': 'Working with files and paths.'},
    ],
    statement=r'''Write `resolve_name(name, package)`, which behaves like `importlib.util.resolve_name`.

- `name` is the module name as written after `from` (or in `import_module`): `"os.path"` is absolute, `".sibling"` and `"..utils"` are relative. `package` is the dotted name of the **package that contains the importing module**, for a module in `app/models/user.py` that is `"app.models"`.
- An absolute `name` is returned unchanged (even when `package` is `None`).
- A relative name starts with `level` dots (`.` is level 1, `..` is level 2). One dot means "this package", each extra dot goes up one package. The result is that package, a dot, and the rest of the name; if nothing follows the dots, the result is the package itself.
- If `package` is `None` or empty for a relative name, raise `ImportError` ("no known parent package"). If there are more dots than the package has levels (you would climb above the top package), raise `ImportError`.
- `name` must be a `str`, otherwise `TypeError`; an empty `name` raises `ValueError`; `package` must be `None` or a `str`, else `TypeError`.

**Examples**

```python
resolve_name(".sibling", "app.models")   # 'app.models.sibling'
resolve_name("..utils", "app.models")    # 'app.utils'
resolve_name("..", "app.models")         # 'app'
```''',
    starter=r'''def resolve_name(name, package):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert resolve_name("os.path", "app") == "os.path"
assert resolve_name("os.path", None) == "os.path"
assert resolve_name("json", "") == "json"
assert resolve_name(".sibling", "app.models") == "app.models.sibling"
assert resolve_name(".", "app.models") == "app.models"
assert resolve_name("..utils", "app.models") == "app.utils"
assert resolve_name("..", "app.models") == "app"
assert resolve_name("..utils.fmt", "app.models") == "app.utils.fmt"
assert resolve_name("...top", "a.b.c") == "a.top"
assert resolve_name("...", "a.b.c") == "a"
assert resolve_name(".x", "top") == "top.x"
assert resolve_name(".", "top") == "top"
assert resolve_name(".deep.name", "pkg") == "pkg.deep.name"
assert resolve_name("..x", "a.b") == "a.x"
assert resolve_name("....x", "a.b.c.d") == "a.x"
for call in ((".x", None), (".x", ""), ("..x", None), (".", None)):
    assert raises(ImportError, resolve_name, *call), call
for call in (("..x", "top"), ("...x", "a.b"), ("....x", "a.b.c"), ("..", "top"), ("...", "a.b")):
    assert raises(ImportError, resolve_name, *call), call
for bad in (5, None, [".x"], b".x"):
    assert raises(TypeError, resolve_name, bad, "app"), bad
assert raises(ValueError, resolve_name, "", "app")
assert raises(TypeError, resolve_name, ".x", 5)
assert raises(TypeError, resolve_name, "x", ["app"])''',
    solution=r'''def resolve_name(name, package):
    if type(name) is not str:
        raise TypeError("name must be a str")
    if package is not None and type(package) is not str:
        raise TypeError("package must be a str or None")
    if not name:
        raise ValueError("name must not be empty")
    if not name.startswith("."):
        return name
    if not package:
        raise ImportError("no known parent package")
    level = len(name) - len(name.lstrip("."))
    parts = package.rsplit(".", level - 1)
    if len(parts) < level:
        raise ImportError("attempted relative import beyond top-level package")
    base = parts[0]
    rest = name[level:]
    return f"{base}.{rest}" if rest else base''',
    explanation=r'''A relative import is resolved against `__package__`, not against the file system. One dot is the package itself, so `package.rsplit(".", level - 1)` drops `level - 1` trailing parts; if the package does not have that many parts, the import would leave the top-level package, which Python refuses. Absolute names never need the package, which is why `None` is fine for them. This is also why a script run directly (no package) cannot use relative imports.''',
    hints=[
        r'''Count the leading dots: `len(name) - len(name.lstrip("."))`.''',
        r'''`package.rsplit(".", level - 1)` splits off `level - 1` trailing parts; check you got enough pieces.''',
        r'''With nothing after the dots the result is just the base package.''',
    ],
),
]
