# LLD 34.4 (Interface Segregation): cut a fat interface into roles by who uses each method, device roles with no stubbed methods, and a narrow read-only view.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-34-04-isp.py
LECTURE = 'lld/34-solid-in-depth/04-interface-segregation-principle/README.md'

PROBLEMS = [
P(
    slug='isp-segregate-by-usage', title='ISP: Cut a Fat Interface by Who Uses Each Method', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Given an interface and which methods each client calls, group the methods used by exactly the same clients into roles, and list the methods nobody uses.',
    related=[
        {'slug': 'python-solid-isp-role-protocols', 'why': 'Write the role interfaces this function suggests.'},
        {'slug': 'smell-report', 'why': 'Another report about design smells.'},
    ],
    statement=r'''A fat interface is cut by its **callers**, not by taste: methods that are used by exactly the same set of clients belong in one role.

Write `segregate(interface, usage)`.

- `interface` is a list or tuple of method names (non-empty strings, no repeats).
- `usage` is a dict from a client name (non-empty string) to the collection of method names that client calls.
- Return a list of roles. Each role is a pair `(methods, clients)`: `methods` is a sorted list of the methods in that role, `clients` is a sorted list of the clients that use **all** of them. Two methods are in the same role exactly when the same set of clients uses them.
- A method nobody uses forms a role with `clients == []` (and it shares that role with every other unused method).
- Order the roles by their first (smallest) method name.

Raise `TypeError` if `interface` is not a list or tuple, `usage` is not a dict, or a client's methods are given as one string. Raise `ValueError` for a repeated or non-string or empty name, or for a method in `usage` that is not in `interface`.

**Example**

```python
iface = ["read", "write", "delete", "export"]
use = {"viewer": ["read"], "editor": ["read", "write"], "admin": ["read", "write", "delete"]}
segregate(iface, use)
# [(['delete'], ['admin']), (['export'], []), (['read'], ['admin', 'editor', 'viewer']), (['write'], ['admin', 'editor'])]
```''',
    starter=r'''def segregate(interface, usage):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

iface = ["read", "write", "delete", "export"]
use = {"viewer": ["read"], "editor": ["read", "write"], "admin": ["read", "write", "delete"]}
assert segregate(iface, use) == [(["delete"], ["admin"]), (["export"], []), (["read"], ["admin", "editor", "viewer"]), (["write"], ["admin", "editor"])]
assert segregate([], {}) == []
assert segregate(["a"], {}) == [(["a"], [])]
assert segregate(["a", "b"], {"c1": ["a", "b"], "c2": ["a", "b"]}) == [(["a", "b"], ["c1", "c2"])]
assert segregate(["b", "a"], {"c": ["a", "b"]}) == [(["a", "b"], ["c"])]
assert segregate(["z", "y", "x", "w"], {"p": ["z", "y"], "q": ["z"]}) == [(["w", "x"], []), (["y"], ["p"]), (["z"], ["p", "q"])]
assert segregate(["m", "n"], {"b": ["m"], "a": ["n"]}) == [(["m"], ["b"]), (["n"], ["a"])]
assert segregate(["m", "n", "o"], {"a": ["m", "o"], "b": ["m", "o"], "c": ["n"]}) == [(["m", "o"], ["a", "b"]), (["n"], ["c"])]
assert segregate(("a", "b"), {"x": ("a",)}) == [(["a"], ["x"]), (["b"], [])]
assert segregate(["a", "b"], {"x": ["a", "a"]}) == [(["a"], ["x"]), (["b"], [])]
assert segregate(["a", "b"], {"idle": []}) == [(["a", "b"], [])]
assert segregate(["a", "b", "c"], {"x": {"c", "a"}, "y": {"a"}}) == [(["a"], ["x", "y"]), (["b"], []), (["c"], ["x"])]
big = ["f1", "f2", "f3", "f4"]
assert segregate(big, {"s1": ["f1", "f2"], "s2": ["f3"], "s3": ["f2", "f3"]}) == [(["f1"], ["s1"]), (["f2"], ["s1", "s3"]), (["f3"], ["s2", "s3"]), (["f4"], [])]
assert raises(TypeError, segregate, "ab", {}) and raises(TypeError, segregate, None, {}) and raises(TypeError, segregate, {"a"}, {})
assert raises(TypeError, segregate, ["a"], [("c", ["a"])]) and raises(TypeError, segregate, ["a"], None)
assert raises(TypeError, segregate, ["a", "b"], {"c": "ab"})
assert raises(ValueError, segregate, ["a", "a"], {}) and raises(ValueError, segregate, ["a", ""], {}) and raises(ValueError, segregate, ["a", 3], {})
assert raises(ValueError, segregate, ["a"], {"": ["a"]}) and raises(ValueError, segregate, ["a"], {3: ["a"]})
assert raises(ValueError, segregate, ["a"], {"c": ["zzz"]}) and raises(ValueError, segregate, ["a"], {"c": ["a", "zzz"]})''',
    solution=r'''def segregate(interface, usage):
    if not isinstance(interface, (list, tuple)):
        raise TypeError("interface must be a list or a tuple")
    if not isinstance(usage, dict):
        raise TypeError("usage must be a dict")
    for name in interface:
        if not isinstance(name, str) or not name:
            raise ValueError("a method name must be a non-empty string")
    if len(set(interface)) != len(interface):
        raise ValueError("a method name is repeated")
    users = {name: set() for name in interface}
    for client, methods in usage.items():
        if not isinstance(client, str) or not client:
            raise ValueError("a client name must be a non-empty string")
        if isinstance(methods, str):
            raise TypeError("a client's methods must be a collection of names")
        for method in methods:
            if method not in users:
                raise ValueError("unknown method " + str(method))
            users[method].add(client)
    groups = {}
    for name in interface:
        groups.setdefault(frozenset(users[name]), []).append(name)
    roles = [(sorted(methods), sorted(clients)) for clients, methods in groups.items()]
    roles.sort(key=lambda role: role[0][0])
    return roles''',
    explanation=r'''This is Interface Segregation as a computation. A client that calls only `read` depends on `write` and `delete` for nothing if they live in the same interface, and it breaks when they change. The cut that removes every unnecessary dependency is: **methods used by exactly the same clients stay together**; any other split would leave some client depending on a method it never calls.

Grouping by the *set of users* does that in one pass: build, for each method, the set of clients that call it, then group methods whose sets are equal. The unused methods all have the empty set, so they land in one role with no clients: a prompt to ask whether they should exist at all. The roles you get (`read`, `write`, `delete`) can still be composed back on one class, so segregating costs the implementer nothing.''',
    hints=[
        r'''Build `users[method] = set of clients` first.''',
        r'''Group methods in a dict keyed by `frozenset(users[method])`.''',
        r'''Sort the methods and the clients inside each role, then sort the roles by their first method.''',
    ],
),
P(
    slug='isp-device-roles', title='ISP: Printers, Scanners and an Office That Needs Neither Stub', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Define Printer and Scanner as separate roles, so a plain printer never has to write a scan() that raises, and let an Office find devices by role.',
    related=[
        {'slug': 'python-solid-isp-role-protocols', 'why': 'Role protocols for the same idea.'},
        {'slug': 'notification-dispatcher', 'why': 'Another caller that picks objects by what they can do.'},
    ],
    statement=r'''One fat `Machine` interface with `print_page` and `scan` forces a plain printer to write a `scan` that raises. Use **two roles** instead.

- `Printer` is an abstract base class (use `abc`) with the abstract method `print_page(text)`.
- `Scanner` is an abstract base class with the abstract method `scan()`.
- Neither can be created directly, and a subclass that does not implement the abstract method cannot be created either (Python raises `TypeError`). Printer has no `scan`, and Scanner has no `print_page`.
- `Office` keeps the devices that were added to it:
  - `add(device)`: the device must be an instance of `Printer`, of `Scanner`, or of both (else `TypeError`). Adding the same object twice raises `ValueError`. Returns the office.
  - `printers()` and `scanners()`: lists of the devices with that role, in the order they were added. An all-in-one device appears in both.
  - `print_text(text)`: sends the text to the **first** printer and returns what its `print_page` returned; with no printer raise `LookupError`.
  - `scan()`: returns what the first scanner's `scan()` returns; `LookupError` with no scanner.

**Example**

```python
class Laser(Printer):
    def print_page(self, text):
        return "laser:" + text

Office().add(Laser()).print_text("hi")      # 'laser:hi'
```''',
    starter=r'''class Printer:
    ...


class Scanner:
    ...


class Office:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Laser(Printer):
    def print_page(self, text):
        return "laser:" + text

class Inkjet(Printer):
    def print_page(self, text):
        return "ink:" + text

class Flatbed(Scanner):
    def scan(self):
        return "flatbed-scan"

class Combo(Printer, Scanner):
    def print_page(self, text):
        return "combo:" + text

    def scan(self):
        return "combo-scan"

class Lazy(Printer):
    pass

class Plain:
    def print_page(self, text):
        return "duck:" + text

assert raises(TypeError, Printer) and raises(TypeError, Scanner) and raises(TypeError, Lazy)
assert issubclass(Laser, Printer) and not issubclass(Laser, Scanner) and issubclass(Combo, Printer) and issubclass(Combo, Scanner)
assert not hasattr(Laser(), "scan") and not hasattr(Flatbed(), "print_page") and not hasattr(Printer, "scan") and not hasattr(Scanner, "print_page")
laser, ink, flat, combo = Laser(), Inkjet(), Flatbed(), Combo()
o = Office()
assert o.printers() == [] and o.scanners() == []
assert raises(LookupError, o.print_text, "x") and raises(LookupError, o.scan)
assert o.add(laser) is o
assert o.printers() == [laser] and o.scanners() == []
assert o.print_text("hi") == "laser:hi" and raises(LookupError, o.scan)
o.add(flat).add(combo).add(ink)
assert o.printers() == [laser, combo, ink] and o.scanners() == [flat, combo]
assert o.print_text("go") == "laser:go" and o.scan() == "flatbed-scan"
p = Office().add(combo)
assert p.print_text("z") == "combo:z" and p.scan() == "combo-scan" and p.printers() == [combo] and p.scanners() == [combo]
q = Office().add(flat).add(ink)
assert q.print_text("t") == "ink:t" and q.scan() == "flatbed-scan" and q.printers() == [ink] and q.scanners() == [flat]
assert raises(ValueError, o.add, laser) and raises(ValueError, o.add, combo) and o.printers() == [laser, combo, ink]
assert raises(TypeError, Office().add, Plain()) and raises(TypeError, Office().add, "printer") and raises(TypeError, Office().add, None) and raises(TypeError, Office().add, Laser)
r = Office()
raises(TypeError, r.add, Plain())
assert r.printers() == [] and raises(LookupError, r.print_text, "x")
two = Office().add(Laser()).add(Laser())
assert len(two.printers()) == 2
other = Office()
assert other.printers() == [] and o.printers() != []
got = o.printers()
got.append("junk")
assert o.printers() == [laser, combo, ink]''',
    solution=r'''from abc import ABC, abstractmethod


class Printer(ABC):
    @abstractmethod
    def print_page(self, text):
        ...


class Scanner(ABC):
    @abstractmethod
    def scan(self):
        ...


class Office:
    def __init__(self):
        self._devices = []

    def add(self, device):
        if not isinstance(device, (Printer, Scanner)):
            raise TypeError("a device must be a Printer or a Scanner")
        if any(device is known for known in self._devices):
            raise ValueError("device already added")
        self._devices.append(device)
        return self

    def printers(self):
        return [d for d in self._devices if isinstance(d, Printer)]

    def scanners(self):
        return [d for d in self._devices if isinstance(d, Scanner)]

    def print_text(self, text):
        found = self.printers()
        if not found:
            raise LookupError("no printer")
        return found[0].print_page(text)

    def scan(self):
        found = self.scanners()
        if not found:
            raise LookupError("no scanner")
        return found[0].scan()''',
    explanation=r'''With one fat `Machine` interface the plain printer has to write a `scan` that raises or returns nothing: a promise it cannot keep, which the interface forced on it. Two small roles remove the problem. A printer implements `Printer` only, a flatbed implements `Scanner` only, and an all-in-one implements both, because one class may play several roles.

The callers gain too. `Office.print_text` needs a `Printer`, so it asks for one and never has to wonder whether `scan` is a real scan or a stub. Using `abc` makes the contract enforceable: forgetting the abstract method fails when the object is created, not later in production.''',
    hints=[
        r'''Use `ABC` and `@abstractmethod`; a class that skips the method cannot be instantiated.''',
        r'''Filter one list of devices with `isinstance` to answer `printers()` and `scanners()`.''',
        r'''Reject an object you already hold by comparing identity (`is`), and return `self` from `add`.''',
    ],
),
P(
    slug='isp-read-only-view', title='ISP: Hand a Client Only the Methods It Needs', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Wrap a repository in a view that exposes only chosen methods, so a reporting client cannot even see save() or delete().',
    related=[
        {'slug': 'python-solid-isp-role-protocols', 'why': 'Narrow roles instead of a wide interface.'},
        {'slug': 'order-processor-di', 'why': 'Hand each part only what it needs.'},
    ],
    statement=r'''A reporting screen only reads. Giving it the whole repository means it depends on `save` and `delete` too. Write `read_only(repo, allowed=("get", "all"))`, which returns a **view** that exposes only the allowed methods of `repo`.

- `allowed` is a tuple or list of method names. A single string is a `TypeError`; an empty collection is a `ValueError`; a name that is not a non-empty string is a `ValueError`; a name for which `repo` has no callable attribute is a `ValueError`.
- `view.<name>` for an allowed name works like `repo.<name>` and calls through to `repo`, so the view always shows the repository's **current** data.
- Any other attribute of the view (`save`, `delete`, anything) raises `AttributeError`, so `hasattr(view, "save")` is `False`.
- The view cannot be changed: setting or deleting an attribute on it raises `AttributeError`.
- The view is not an instance of `repo`'s class.

**Example**

```python
view = read_only(repo)
view.get("a")         # same as repo.get("a")
view.save("b", 1)     # AttributeError
```''',
    starter=r'''def read_only(repo, allowed=("get", "all")):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Repo:
    def __init__(self):
        self.data = {}
        self.writes = 0

    def get(self, key):
        return self.data.get(key)

    def all(self):
        return dict(self.data)

    def save(self, key, value):
        self.writes += 1
        self.data[key] = value

    def delete(self, key):
        del self.data[key]

repo = Repo()
repo.save("a", 1)
view = read_only(repo)
assert view.get("a") == 1 and view.get("zz") is None and view.all() == {"a": 1}
repo.save("b", 2)
assert view.get("b") == 2 and view.all() == {"a": 1, "b": 2}
assert not hasattr(view, "save") and not hasattr(view, "delete") and not hasattr(view, "data") and not hasattr(view, "writes")
assert raises(AttributeError, getattr, view, "save") and raises(AttributeError, getattr, view, "delete") and raises(AttributeError, getattr, view, "nothing")
assert repo.writes == 2
assert raises(AttributeError, setattr, view, "get", None) and raises(AttributeError, setattr, view, "extra", 1) and raises(AttributeError, delattr, view, "get")
assert view.get("a") == 1
assert not isinstance(view, Repo)
v2 = read_only(repo, ("get",))
assert v2.get("a") == 1 and not hasattr(v2, "all") and not hasattr(v2, "save")
v3 = read_only(repo, ["save", "all"])
v3.save("c", 3)
assert repo.get("c") == 3 and v3.all()["c"] == 3 and not hasattr(v3, "get") and not hasattr(v3, "delete")
v4 = read_only(repo, allowed=("delete", "get", "get"))
v4.delete("c")
assert repo.get("c") is None and v4.get("a") == 1
first, second = Repo(), Repo()
first.save("only", 1)
vf, vs = read_only(first), read_only(second)
assert vf.get("only") == 1 and vs.get("only") is None
assert raises(TypeError, read_only, repo, "get") and raises(TypeError, read_only, repo, None)
assert raises(ValueError, read_only, repo, ()) and raises(ValueError, read_only, repo, [])
assert raises(ValueError, read_only, repo, ("missing",)) and raises(ValueError, read_only, repo, ("get", "missing"))
assert raises(ValueError, read_only, repo, ("",)) and raises(ValueError, read_only, repo, (3,)) and raises(ValueError, read_only, repo, ("data",))
assert raises(ValueError, read_only, Repo(), ("__init__x",))
assert raises(ValueError, read_only, object(), ("get", "all"))''',
    solution=r'''def read_only(repo, allowed=("get", "all")):
    if isinstance(allowed, str) or not isinstance(allowed, (list, tuple)):
        raise TypeError("allowed must be a list or a tuple of names")
    names = tuple(allowed)
    if not names:
        raise ValueError("allow at least one method")
    for name in names:
        if not isinstance(name, str) or not name:
            raise ValueError("a method name must be a non-empty string")
        if not callable(getattr(repo, name, None)):
            raise ValueError(name + " is not a method of the repository")

    class ReadOnlyView:
        def __getattr__(self, name):
            if name in names:
                return getattr(repo, name)
            raise AttributeError(name)

        def __setattr__(self, name, value):
            raise AttributeError("a view cannot be changed")

        def __delattr__(self, name):
            raise AttributeError("a view cannot be changed")

    return ReadOnlyView()''',
    explanation=r'''The client gets only the part of the interface it uses, which is Interface Segregation applied at the call site: the reporting code can no longer depend on `save` or `delete`, because it cannot reach them. A mistake such as `view.delete(...)` stops being a design discussion and becomes an `AttributeError`.

The view **delegates** instead of copying: `view.all()` calls the repository's current method, so it never goes stale. Each name is checked when the view is built, so a typo fails immediately and not on the first request. And because the view blocks `__setattr__`, a client cannot give itself more access by assigning a method onto it.''',
    hints=[
        r'''Validate `allowed` and each name against `repo` before building anything.''',
        r'''`__getattr__` is called only when normal lookup fails; return `getattr(repo, name)` for allowed names and raise `AttributeError` otherwise.''',
        r'''Override `__setattr__` and `__delattr__` to raise `AttributeError`.''',
    ],
),
]
