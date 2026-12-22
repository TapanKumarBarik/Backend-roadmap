# LLD 24.9 (Coupling, cohesion and SOLID as answers): three problems on injected collaborators, finding the responsibilities in a class and checking substitution.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-09-coupling-cohesion-solid.py
LECTURE = 'lld/24-oop-interview-questions/09-coupling-cohesion-and-solid-as-answers/README.md'

PROBLEMS = [
P(
    slug='coupling-signup-service', title='Coupling: A Signup Service You Can Test', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a signup service that is handed its store and its mailer, so tests use fakes, and a failing mailer does not undo the signup.',
    related=[
        {'slug': 'python-solid-dip-notification-port', 'why': 'Also depending on an injected port.'},
        {'slug': 'order-processor-di', 'why': 'Also injecting collaborators.'},
    ],
    statement=r'''A class that builds its own `SmtpMailer()` cannot be tested without a network. Build the version that **receives** what it uses.

`SignupService(store, mailer)`:

- `store` must have callable `has(email)` and `add(email)`, and `mailer` a callable `send(to, text)`; otherwise `ValueError`.
- `signup(email)`: `email` must be a string that, after `strip()` and lower-casing, has exactly one `"@"` with text before and after it and no spaces, otherwise `ValueError`. If the store already has that (normalised) address, raise `ValueError` and send **nothing**. Otherwise add it to the store, then call `mailer.send(address, "welcome")`.
- If the mailer **raises any `Exception`**, the signup is still valid: remember the address in `failed` and carry on. `signup` returns `True` whenever the address was registered.
- `failed` is a read-only property returning a tuple of the addresses whose welcome mail failed, in order.

The service must use **only** the two objects it was given.

**Examples**

```python
svc = SignupService(store, mailer)
svc.signup("  Ann@Example.com ")   # True; mailer got ("ann@example.com", "welcome")
svc.signup("ann@example.com")      # ValueError (already registered), no mail
```''',
    starter=r'''class SignupService:
    def __init__(self, store, mailer):
        ...

    @property
    def failed(self):
        ...

    def signup(self, email):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Store:
    def __init__(self):
        self.items = []

    def has(self, email):
        return email in self.items

    def add(self, email):
        self.items.append(email)
class Mailer:
    def __init__(self, fail=()):
        self.sent = []
        self.fail = set(fail)

    def send(self, to, text):
        if to in self.fail:
            raise ConnectionError("down")
        self.sent.append((to, text))
store, mailer = Store(), Mailer()
svc = SignupService(store, mailer)
assert svc.failed == ()
assert svc.signup("  Ann@Example.com ") is True
assert store.items == ["ann@example.com"] and mailer.sent == [("ann@example.com", "welcome")]
assert raises(ValueError, svc.signup, "ann@example.com") and raises(ValueError, svc.signup, "ANN@EXAMPLE.COM")
assert store.items == ["ann@example.com"] and mailer.sent == [("ann@example.com", "welcome")]
assert svc.signup("bob@x.io") is True and store.items == ["ann@example.com", "bob@x.io"] and len(mailer.sent) == 2
for bad in ("", "no-at", "a@@b", "@x.com", "a@", "a b@x.com", "a@x .com", "a@b@c", 5, None, ["a@b.c"]):
    assert raises(ValueError, svc.signup, bad), bad
assert store.items == ["ann@example.com", "bob@x.io"] and len(mailer.sent) == 2
m2 = Mailer(fail=["cy@x.io"])
s2 = SignupService(Store(), m2)
assert s2.signup("cy@x.io") is True and s2.failed == ("cy@x.io",)
assert s2.signup("di@x.io") is True and s2.failed == ("cy@x.io",) and m2.sent == [("di@x.io", "welcome")]
assert type(s2.failed) is tuple and raises(AttributeError, setattr, s2, 'failed', ())
st3 = Store()
s3 = SignupService(st3, Mailer(fail=["e@x.io"]))
s3.signup("e@x.io")
assert st3.items == ["e@x.io"] and raises(ValueError, s3.signup, "e@x.io")
class Boom:
    def send(self, to, text):
        raise KeyError("odd")
s4 = SignupService(Store(), Boom())
assert s4.signup("f@x.io") is True and s4.failed == ("f@x.io",)
class Spy:
    def __init__(self):
        self.log = []

    def has(self, email):
        self.log.append(("has", email))
        return False

    def add(self, email):
        self.log.append(("add", email))
sp = Spy()
SignupService(sp, Mailer()).signup("g@x.io")
assert sp.log == [("has", "g@x.io"), ("add", "g@x.io")]
assert raises(ValueError, SignupService, None, Mailer()) and raises(ValueError, SignupService, Store(), None) and raises(ValueError, SignupService, object(), Mailer()) and raises(ValueError, SignupService, Store(), object())
class Order:
    def __init__(self, store):
        self.store = store
        self.seen = None

    def send(self, to, text):
        self.seen = self.store.has(to)
o_store = Store()
o_mail = Order(o_store)
SignupService(o_store, o_mail).signup("h@x.io")
assert o_mail.seen is True
class Attr:
    has = None
    add = None
    send = "not callable"
assert raises(ValueError, SignupService, Store(), Attr()) and raises(ValueError, SignupService, Attr(), Mailer())
class HalfStore:
    def has(self, email):
        return False
assert raises(ValueError, SignupService, HalfStore(), Mailer())''',
    solution=r'''def _can(obj, *names):
    return all(callable(getattr(obj, name, None)) for name in names)


class SignupService:
    def __init__(self, store, mailer):
        if not _can(store, "has", "add") or not _can(mailer, "send"):
            raise ValueError("store needs has/add and mailer needs send")
        self._store = store
        self._mailer = mailer
        self._failed = []

    @property
    def failed(self):
        return tuple(self._failed)

    def signup(self, email):
        address = self._normalise(email)
        if self._store.has(address):
            raise ValueError("already registered")
        self._store.add(address)
        try:
            self._mailer.send(address, "welcome")
        except Exception:
            self._failed.append(address)
        return True

    @staticmethod
    def _normalise(email):
        if type(email) is not str:
            raise ValueError("email must be a string")
        address = email.strip().lower()
        parts = address.split("@")
        if len(parts) != 2 or not parts[0] or not parts[1] or " " in address:
            raise ValueError("not a valid email address")
        return address''',
    explanation=r'''`SignupService` knows only two **roles**, "something that stores addresses" and "something that sends mail", and it is given both. In production you pass the real ones; the tests pass the `Store`, `Mailer`, `Boom` and `Spy` fakes, which is why a failing mail server can be tested at all. That is dependency inversion: the service depends on the shape it needs, not on SMTP.

The order is deliberate: check, then **store**, then mail. A failing mailer cannot undo the signup, because the address is already saved; the failure is recorded in `failed` so something else can retry. Duplicates raise **before** anything is sent, so no second welcome mail goes out.''',
    hints=[
        r'''Check `callable(getattr(obj, name, None))` for each required method.''',
        r'''Normalise first, then check the store, then add, then send.''',
        r'''Wrap only the `mailer.send` call in `try/except Exception`.''',
    ],
),
P(
    slug='cohesion-find-responsibilities', title='Cohesion: Find the Hidden Classes', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Given which fields each method of a class uses, find the groups of methods that belong together; more than one group means the class has more than one job.',
    related=[
        {'slug': 'python-solid-srp-invoice-split', 'why': 'Also splitting a class by reason to change.'},
        {'slug': 'smell-report', 'why': 'Also spotting a design smell.'},
    ],
    statement=r'''Low cohesion has a simple signal: some methods of a class never touch the same fields as the others. Write `cohesion_groups(methods)`.

`methods` is a dict that maps a method name to the collection of field names that method uses. Two methods are **connected** if they share at least one field, and connection is **transitive** (if `a` shares with `b` and `b` with `c`, all three are in one group). Return the groups as a list of sorted lists of method names, ordered by the first name in each group. A method that uses no fields is a group of its own.

- `methods` must be a dict whose keys are non-empty strings and whose values are lists, tuples or sets of strings, otherwise `ValueError`. The input is not changed.
- A class is "cohesive" when the result has one group (or none, for an empty dict); more than one group is a hint to split it.

**Examples**

```python
cohesion_groups({
    "total":  {"items", "tax"},
    "add":    {"items"},
    "render": {"template"},
    "title":  {"template"},
})
# [['add', 'total'], ['render', 'title']]   -> two jobs: money and presentation
```''',
    starter=r'''def cohesion_groups(methods):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert cohesion_groups({"total": {"items", "tax"}, "add": {"items"}, "render": {"template"}, "title": {"template"}}) == [["add", "total"], ["render", "title"]]
assert cohesion_groups({}) == []
assert cohesion_groups({"only": {"x"}}) == [["only"]]
assert cohesion_groups({"a": {"x"}, "b": {"x"}, "c": {"x"}}) == [["a", "b", "c"]]
assert cohesion_groups({"a": {"x"}, "b": {"x", "y"}, "c": {"y", "z"}, "d": {"z"}}) == [["a", "b", "c", "d"]]
assert cohesion_groups({"a": {"x"}, "b": {"y"}, "c": {"z"}}) == [["a"], ["b"], ["c"]]
assert cohesion_groups({"a": set(), "b": {"x"}, "c": {"x"}}) == [["a"], ["b", "c"]]
assert cohesion_groups({"z": set(), "y": set()}) == [["y"], ["z"]]
assert cohesion_groups({"b": ["x"], "a": ("x",), "c": ["y"]}) == [["a", "b"], ["c"]]
assert cohesion_groups({"save": {"db"}, "load": {"db"}, "print": {"printer"}, "scan": {"scanner"}, "fax": {"printer", "scanner"}}) == [["fax", "print", "scan"], ["load", "save"]]
assert cohesion_groups({"m1": {"f1", "f2"}, "m2": {"f3"}, "m3": {"f2", "f3"}}) == [["m1", "m2", "m3"]]
assert cohesion_groups({"d": {"p"}, "c": {"q"}, "b": {"p"}, "a": {"q"}}) == [["a", "c"], ["b", "d"]]
src = {"a": {"x"}, "b": {"x"}}
cohesion_groups(src)
assert src == {"a": {"x"}, "b": {"x"}}
assert len(cohesion_groups({"a": {"x"}, "b": {"y"}})) == 2
assert raises(ValueError, cohesion_groups, [("a", {"x"})]) and raises(ValueError, cohesion_groups, None) and raises(ValueError, cohesion_groups, "abc")
assert raises(ValueError, cohesion_groups, {"": {"x"}}) and raises(ValueError, cohesion_groups, {5: {"x"}}) and raises(ValueError, cohesion_groups, {"a": "x"}) and raises(ValueError, cohesion_groups, {"a": {1}}) and raises(ValueError, cohesion_groups, {"a": None})
big = {f"m{i:02d}": {f"f{i // 2}"} for i in range(10)}
assert cohesion_groups(big) == [["m00", "m01"], ["m02", "m03"], ["m04", "m05"], ["m06", "m07"], ["m08", "m09"]]''',
    solution=r'''def cohesion_groups(methods):
    if not isinstance(methods, dict):
        raise ValueError("methods must be a dict")
    for name, fields in methods.items():
        if type(name) is not str or not name:
            raise ValueError("method names must be non-empty strings")
        if not isinstance(fields, (list, tuple, set, frozenset)) or any(type(f) is not str for f in fields):
            raise ValueError("fields must be a collection of strings")

    parent = {name: name for name in methods}

    def find(name):
        while parent[name] != name:
            parent[name] = parent[parent[name]]
            name = parent[name]
        return name

    owner = {}
    for name, fields in methods.items():
        for field in fields:
            if field in owner:
                parent[find(name)] = find(owner[field])
            else:
                owner[field] = name

    groups = {}
    for name in methods:
        groups.setdefault(find(name), []).append(name)
    result = [sorted(members) for members in groups.values()]
    return sorted(result, key=lambda members: members[0])''',
    explanation=r'''This is **union-find** (a disjoint-set): every method starts alone, and whenever two methods use the same field their groups are merged. `owner` remembers the first method seen for each field, so each later method that uses it is joined to that one, which makes the connection transitive without comparing every pair.

The result answers the interview question "what does low cohesion look like?" concretely: in the example the class has one group about money (`add`, `total`) and one about presentation (`render`, `title`), so it has **two reasons to change** and should be two classes. A real tool (an LCOM metric) does exactly this on real code.''',
    hints=[
        r'''Give each method its own group and merge two groups whenever they share a field.''',
        r'''Remember the first method that used each field, and union later users with it.''',
        r'''Sort each group, then sort the groups by their first name.''',
    ],
),
P(
    slug='lsp-substitution-checker', title='Liskov: A Substitution Checker', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a checker that runs the same script of calls on a parent and on a child and reports the scripts where the child breaks what the parent promised.',
    related=[
        {'slug': 'python-solid-lsp-shapes', 'why': 'Also substitutable shapes.'},
        {'slug': 'oop-multilevel-inheritance', 'why': 'Also a chain of subclasses.'},
    ],
    statement=r'''"A child must work wherever the parent is expected" can be **tested**. Write `violations(make_parent, make_child, scripts)`.

- `make_parent` and `make_child` are functions with no arguments that return a **fresh** object each time.
- `scripts` is a list of `(label, steps)`; `steps` is a list of `(method_name, args)` where `args` is a tuple.
- For each script, build a new parent and a new child and run the steps **in order** on both, comparing each step:
  - the parent returns a value and the child **raises** an exception: violation;
  - both return a value but the values are **different** (`!=`): violation;
  - the parent **raises** and the child returns: fine (a child may accept more);
  - both raise: fine.
- As soon as a script has a violation, stop that script (no later step is run) and record its label.
- Return the labels of the violating scripts, in the order of `scripts`.

**Examples**

```python
# Rect.set_width, set_height, area  versus  Square (which keeps both sides equal)
violations(Rect, Square, [("independent sides", [("set_width", (5,)), ("set_height", (3,)), ("area", ())])])
# ['independent sides']   (15 for the rectangle, 9 for the square)
```''',
    starter=r'''def violations(make_parent, make_child, scripts):
    ...''',
    tests=r'''class Rect:
    def __init__(self):
        self.w, self.h = 1, 1

    def set_width(self, w):
        self.w = w

    def set_height(self, h):
        self.h = h

    def area(self):
        return self.w * self.h
class Square(Rect):
    def set_width(self, w):
        self.w = self.h = w

    def set_height(self, h):
        self.w = self.h = h
class Fine(Rect):
    def area(self):
        return self.w * self.h
class Strict(Rect):
    def set_width(self, w):
        if w < 0:
            raise ValueError("negative")
        self.w = w
class Lax:
    def __init__(self):
        self.w = 1

    def set_width(self, w):
        if w < 0:
            raise ValueError("no")
        self.w = w

    def area(self):
        return self.w
class LaxChild(Lax):
    def set_width(self, w):
        self.w = w
script = [("independent sides", [("set_width", (5,)), ("set_height", (3,)), ("area", ())])]
assert violations(Rect, Square, script) == ["independent sides"]
assert violations(Rect, Fine, script) == []
assert violations(Rect, Rect, script) == []
assert violations(Rect, Square, [("same sides", [("set_width", (4,)), ("set_height", (4,)), ("area", ())])]) == []
multi = [("a", [("area", ())]), ("b", [("set_width", (5,)), ("set_height", (3,)), ("area", ())]), ("c", [("set_height", (1,)), ("area", ())]), ("d", [("set_width", (2,)), ("set_height", (2,)), ("area", ())])]
assert violations(Rect, Square, multi) == ["b"]
assert violations(Rect, Strict, [("neg", [("set_width", (-1,)), ("area", ())])]) == ["neg"]
assert violations(Rect, Strict, [("pos", [("set_width", (4,)), ("area", ())])]) == []
assert violations(Lax, LaxChild, [("neg", [("set_width", (-1,))])]) == []
assert violations(LaxChild, Lax, [("neg", [("set_width", (-1,))])]) == ["neg"]
assert violations(Rect, Square, []) == [] and violations(Rect, Square, [("empty", [])]) == []
class Counter:
    made = 0

    def __init__(self):
        Counter.made += 1
        self.n = 0

    def inc(self):
        self.n += 1
        return self.n
class CounterChild(Counter):
    pass
twice = [("one", [("inc", ())]), ("two", [("inc", ()), ("inc", ())])]
assert violations(Counter, CounterChild, twice) == []
class Lister:
    def items(self):
        return [1, 2]
class ListerChild(Lister):
    def items(self):
        return [1, 2]
assert violations(Lister, ListerChild, [("equal lists", [("items", ())])]) == []
class Stops(Rect):
    def set_width(self, w):
        raise RuntimeError("no")
assert violations(Rect, Stops, [("first", [("set_width", (1,)), ("area", ())]), ("second", [("area", ())])]) == ["first"]
class Different(Rect):
    def area(self):
        return -1
assert violations(Rect, Different, [("x", [("area", ())]), ("y", [("set_width", (2,)), ("area", ())])]) == ["x", "y"]''',
    solution=r'''def violations(make_parent, make_child, scripts):
    broken = []
    for label, steps in scripts:
        parent, child = make_parent(), make_child()
        for method, args in steps:
            parent_result = _call(parent, method, args)
            child_result = _call(child, method, args)
            if parent_result[0] == "value" and (child_result[0] == "error" or child_result[1] != parent_result[1]):
                broken.append(label)
                break
    return broken


def _call(obj, method, args):
    try:
        return ("value", getattr(obj, method)(*args))
    except Exception as error:
        return ("error", error)''',
    explanation=r'''The rule is the **Liskov substitution principle** turned into a test: run the *same script* on the parent and on the child, and anything the parent did that the child cannot repeat is a violation. The asymmetry is deliberate: a child that **accepts more** (the parent raised, the child returned) is fine, because callers written for the parent never rely on that error, but a child that refuses what the parent accepted (`Strict`) or returns something different (`Square`) breaks callers.

Each script gets **fresh** objects, so one script cannot affect another, and the checker stops at the first bad step of a script, because after a divergence the objects are no longer comparable. A real contract test works the same way: write the checks once against the parent and run them against every child.''',
    hints=[
        r'''Run each step on both objects and record "value" or "error" plus the result.''',
        r'''Only a parent value can be violated: the child raising or returning something different.''',
        r'''Use a fresh parent and child for every script and `break` at the first violation.''',
    ],
),
]
