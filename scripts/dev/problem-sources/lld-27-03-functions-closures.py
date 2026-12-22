# LLD 27.3 (Functions, *args, **kwargs, closures and scope): an argument binder, a LEGB scope chain with global and nonlocal, and an LRU memoizer built on a closure.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-03-functions-closures.py
LECTURE = 'lld/27-python-interview/03-functions-args-kwargs-closures-and-scope/README.md'

PROBLEMS = [
P(
    slug='py-bind-arguments', title='Bind Arguments to Parameters (the Rules Behind *args and **kwargs)', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write the binder that decides which argument goes to which parameter, collects the extras, and rejects the calls Python rejects.',
    related=[
        {'slug': 'clamp-value', 'why': 'A function with clean arguments.'},
        {'slug': 'fresh-tag-list', 'why': 'Defaults are part of binding too.'},
    ],
    statement=r'''Write `bind_arguments(params, args, kwargs)`, a small version of `inspect.Signature.bind`.

`params` is a list, in signature order, of `(name, kind)` or `(name, kind, default)`. The kinds are `"pos_only"`, `"normal"`, `"var_pos"` (`*args`), `"kw_only"` and `"var_kw"` (`**kwargs`). A 2-tuple has **no** default.

Return a dict from each parameter name to its value, in the order of `params`; `*args` is a `tuple` (empty when nothing was left) and `**kwargs` is a `dict`.

The rules:

1. Positional arguments fill `pos_only` and `normal` parameters in order. Extra ones go to `var_pos`; without `var_pos` raise `TypeError`.
2. A keyword fills a `normal` or `kw_only` parameter by name. If the name is a `pos_only` parameter, or does not exist, it goes into `var_kw`; without `var_kw` raise `TypeError`.
3. A `normal` parameter that already got a positional value and is named again raises `TypeError` ("multiple values").
4. A parameter still empty takes its default; with no default, raise `TypeError` (message starting with `missing:` and the names joined by `, `).

**Example**

```python
ps = [("a", "normal"), ("b", "normal", 2), ("rest", "var_pos"), ("opt", "kw_only", None), ("extra", "var_kw")]
bind_arguments(ps, (1, 5, 6), {"opt": 3, "z": 0})
# {'a': 1, 'b': 5, 'rest': (6,), 'opt': 3, 'extra': {'z': 0}}
```''',
    starter=r'''def bind_arguments(params, args, kwargs):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

ps = [("a", "normal"), ("b", "normal", 2), ("rest", "var_pos"), ("opt", "kw_only", None), ("extra", "var_kw")]
r = bind_arguments(ps, (1, 5, 6), {"opt": 3, "z": 0})
assert r == {"a": 1, "b": 5, "rest": (6,), "opt": 3, "extra": {"z": 0}} and list(r) == ["a", "b", "rest", "opt", "extra"]
assert bind_arguments(ps, (1,), {}) == {"a": 1, "b": 2, "rest": (), "opt": None, "extra": {}}
assert bind_arguments(ps, (), {"a": 9, "b": 8}) == {"a": 9, "b": 8, "rest": (), "opt": None, "extra": {}}
assert bind_arguments(ps, (1, 2, 3, 4, 5), {}) ["rest"] == (3, 4, 5)
simple = [("x", "normal"), ("y", "normal")]
assert bind_arguments(simple, (1, 2), {}) == {"x": 1, "y": 2} and bind_arguments(simple, (1,), {"y": 7}) == {"x": 1, "y": 7}
assert raises(TypeError, bind_arguments, simple, (1, 2, 3), {})
assert raises(TypeError, bind_arguments, simple, (1,), {"x": 5, "y": 2})
assert raises(TypeError, bind_arguments, simple, (1,), {"z": 5, "y": 2})
assert raises(TypeError, bind_arguments, simple, (), {"x": 1})
for call, msg in ((lambda: bind_arguments(simple, (), {}), "missing: x, y"), (lambda: bind_arguments(simple, (1,), {}), "missing: y")):
    try:
        call()
        raise AssertionError("no error")
    except TypeError as error:
        assert str(error).startswith("missing:") and str(error) == msg, str(error)
po = [("p", "pos_only"), ("q", "normal"), ("kw", "var_kw")]
assert bind_arguments(po, (1, 2), {}) == {"p": 1, "q": 2, "kw": {}}
assert bind_arguments(po, (1,), {"q": 2, "p": 99}) == {"p": 1, "q": 2, "kw": {"p": 99}}
assert raises(TypeError, bind_arguments, [("p", "pos_only"), ("q", "normal")], (1, 2), {"p": 3})
assert raises(TypeError, bind_arguments, [("p", "pos_only")], (), {"p": 3})
only_kw = [("flag", "kw_only"), ("n", "kw_only", 0)]
assert bind_arguments(only_kw, (), {"flag": True}) == {"flag": True, "n": 0}
assert raises(TypeError, bind_arguments, only_kw, (True,), {}) and raises(TypeError, bind_arguments, only_kw, (), {})
assert bind_arguments([("a", "normal", None)], (), {"a": 0}) == {"a": 0} and bind_arguments([("a", "normal", None)], (), {}) == {"a": None}
assert bind_arguments([("va", "var_pos")], ("x",), {}) == {"va": ("x",)} and bind_arguments([], (), {}) == {}
assert raises(TypeError, bind_arguments, [], (1,), {}) and raises(TypeError, bind_arguments, [], (), {"k": 1})
kws = {"a": 1}
out = bind_arguments([("**k", "var_kw")], (), kws)
assert out == {"**k": {"a": 1}} and out["**k"] is not kws
assert bind_arguments([("d", "normal", [])], (), {})["d"] == []''',
    solution=r'''def bind_arguments(params, args, kwargs):
    positional = [p for p in params if p[1] in ("pos_only", "normal")]
    var_pos = next((p[0] for p in params if p[1] == "var_pos"), None)
    var_kw = next((p[0] for p in params if p[1] == "var_kw"), None)
    bound = {}
    for index, value in enumerate(args):
        if index < len(positional):
            bound[positional[index][0]] = value
        elif var_pos is not None:
            continue
        else:
            raise TypeError("too many positional arguments")
    extra_kw = {}
    names = {p[0] for p in params if p[1] in ("normal", "kw_only")}
    for name, value in kwargs.items():
        if name in names:
            if name in bound:
                raise TypeError("multiple values for " + name)
            bound[name] = value
        elif var_kw is not None:
            extra_kw[name] = value
        else:
            raise TypeError("unexpected keyword " + name)
    result = {}
    missing = []
    for param in params:
        name, kind = param[0], param[1]
        if kind == "var_pos":
            result[name] = tuple(args[len(positional):])
        elif kind == "var_kw":
            result[name] = extra_kw
        elif name in bound:
            result[name] = bound[name]
        elif len(param) == 3:
            result[name] = param[2]
        else:
            missing.append(name)
    if missing:
        raise TypeError("missing: " + ", ".join(missing))
    return result''',
    explanation=r'''The order of the steps is the whole answer to "why is that a TypeError". Positional values are placed first, so a keyword that names a parameter that already has one is a **multiple values** error. Keywords for positional-only names are not errors when there is a `**kwargs`: the name simply lands in the dict, which is why `def f(a, /, **kw)` can be called as `f(1, a=2)`.

Defaults are applied last, only to parameters that are still empty, and the default object is handed out as it is (the same one every time): that is the mutable default trap from the previous lessons, seen from the inside.''',
    hints=[
        r'''Handle positionals first and remember which names they filled.''',
        r'''A keyword that matches a `pos_only` name is not a match: it belongs to `**kwargs` or is an error.''',
        r'''Build the result in `params` order at the end, filling gaps with defaults and collecting the names that are still missing.''',
    ],
),
P(
    slug='py-scope-chain', title='LEGB Name Lookup With global and nonlocal', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Model Local, Enclosing, Global and Built-in lookup, and the two declarations that change where an assignment goes.',
    related=[
        {'slug': 'make-counter', 'why': 'A counter is the `nonlocal` case.'},
        {'slug': 'python-decorators-and-closures', 'why': 'Closures are the enclosing scope kept alive.'},
    ],
    statement=r'''Write `ScopeChain`, a model of how Python looks names up and where it stores them.

- `ScopeChain(builtins=None)`: the module scope starts empty (`globals`, a dict attribute); `builtins` is a dict of built-in names.
- `push(**names)` enters a function: a new local scope with those names (the arguments); `pop()` leaves it and forgets its declarations; `pop()` with no function raises `RuntimeError`.
- `lookup(name)` searches **L**ocal (the innermost function), then **E**nclosing functions from the inside out, then **G**lobal, then **B**uilt-in; if nothing has it, raise `NameError`.
- A name declared `global` in the current function is read from the module scope (then the built-ins), whatever the functions around it hold.
- `scope_of(name)` returns `"L"`, `"E"`, `"G"` or `"B"` for where `lookup` would find it, or `None`.
- `declare_global(name)` and `declare_nonlocal(name)` apply to the **current** function only. `declare_nonlocal` raises `SyntaxError` if no *enclosing* function has the name (and also outside any function).
- `assign(name, value)` stores a name: in the module scope if declared global (or when there is no function), in the nearest enclosing function that has the name if declared nonlocal, otherwise in the **local** scope.

**Example**

```python
s = ScopeChain()
s.globals["x"] = 1
s.push(); s.assign("x", 2)   # a new local x
s.globals["x"]               # 1
```''',
    starter=r'''class ScopeChain:
    def __init__(self, builtins=None):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = ScopeChain({"len": "builtin-len", "x": "builtin-x"})
assert s.globals == {} and s.lookup("len") == "builtin-len" and s.scope_of("len") == "B"
assert raises(NameError, s.lookup, "zzz") and s.scope_of("zzz") is None
s.globals["x"] = 1
assert s.lookup("x") == 1 and s.scope_of("x") == "G"
s.push(y=10)
assert s.lookup("y") == 10 and s.scope_of("y") == "L" and s.lookup("x") == 1
s.assign("x", 2)
assert s.lookup("x") == 2 and s.scope_of("x") == "L" and s.globals["x"] == 1
s.push(z=3)
assert s.scope_of("y") == "E" and s.scope_of("x") == "E" and s.scope_of("z") == "L" and s.lookup("y") == 10
s.assign("y", 11)
assert s.lookup("y") == 11 and s.scope_of("y") == "L"
s.pop()
assert s.lookup("y") == 10 and raises(NameError, s.lookup, "z")
s.push()
s.declare_nonlocal("y")
s.assign("y", 12)
assert s.lookup("y") == 12 and s.scope_of("y") == "E"
s.pop()
assert s.lookup("y") == 12
s.push()
s.declare_global("g")
s.assign("g", 5)
assert s.globals["g"] == 5 and s.scope_of("g") == "G"
s.declare_global("x")
s.assign("x", 99)
assert s.globals["x"] == 99 and s.lookup("x") == 99 and s.scope_of("x") == "G"
s.pop()
s.pop()
assert s.lookup("x") == 99 and s.lookup("g") == 5
assert raises(RuntimeError, s.pop)
s.assign("top", 1)
assert s.globals["top"] == 1 and s.scope_of("top") == "G"
assert raises(SyntaxError, s.declare_nonlocal, "top")
s.push(a=1)
assert raises(SyntaxError, s.declare_nonlocal, "a") and raises(SyntaxError, s.declare_nonlocal, "top")
s.push()
s.declare_nonlocal("a")
s.declare_global("top")
s.assign("a", 2)
s.assign("top", 3)
s.pop()
assert s.lookup("a") == 2 and s.globals["top"] == 3
s.push()
s.assign("a", "shadow")
assert s.scope_of("a") == "L" and s.lookup("a") == "shadow"
s.pop()
assert s.lookup("a") == 2
s.pop()
s.push()
assert raises(NameError, s.lookup, "a")
shared = {"len": 1}
sb = ScopeChain(shared)
shared["new"] = 2
assert raises(NameError, sb.lookup, "new") and sb.lookup("len") == 1
deep = ScopeChain()
deep.push(v="outer")
deep.push(v="middle")
deep.push()
deep.declare_nonlocal("v")
deep.assign("v", "changed")
deep.pop()
assert deep.lookup("v") == "changed"
deep.pop()
assert deep.lookup("v") == "outer"
inner_decl = ScopeChain()
inner_decl.push(n=0)
inner_decl.push()
inner_decl.declare_nonlocal("n")
inner_decl.pop()
inner_decl.push()
inner_decl.assign("n", 5)
assert inner_decl.scope_of("n") == "L" and inner_decl.lookup("n") == 5
inner_decl.pop()
assert inner_decl.lookup("n") == 0''',
    solution=r'''class ScopeChain:
    def __init__(self, builtins=None):
        self.globals = {}
        self._builtins = dict(builtins or {})
        self._frames = []

    def push(self, **names):
        self._frames.append({"names": dict(names), "global": set(), "nonlocal": set()})

    def pop(self):
        if not self._frames:
            raise RuntimeError("not inside a function")
        self._frames.pop()

    def _visible_frames(self, name):
        if self._frames and name in self._frames[-1]["global"]:
            return []
        return self._frames

    def scope_of(self, name):
        frames = self._visible_frames(name)
        if frames and name in frames[-1]["names"]:
            return "L"
        if any(name in frame["names"] for frame in frames[:-1]):
            return "E"
        if name in self.globals:
            return "G"
        if name in self._builtins:
            return "B"
        return None

    def lookup(self, name):
        for frame in reversed(self._visible_frames(name)):
            if name in frame["names"]:
                return frame["names"][name]
        if name in self.globals:
            return self.globals[name]
        if name in self._builtins:
            return self._builtins[name]
        raise NameError("name '" + name + "' is not defined")

    def declare_global(self, name):
        if self._frames:
            self._frames[-1]["global"].add(name)

    def declare_nonlocal(self, name):
        if not any(name in frame["names"] for frame in self._frames[:-1]):
            raise SyntaxError("no binding for nonlocal '" + name + "' found")
        self._frames[-1]["nonlocal"].add(name)

    def assign(self, name, value):
        if not self._frames:
            self.globals[name] = value
            return
        current = self._frames[-1]
        if name in current["global"]:
            self.globals[name] = value
        elif name in current["nonlocal"]:
            for frame in reversed(self._frames[:-1]):
                if name in frame["names"]:
                    frame["names"][name] = value
                    return
        else:
            current["names"][name] = value''',
    explanation=r'''LEGB is a search order, and it is a search **for reading**. Writing is different: an assignment inside a function always makes a **local** name unless `global` or `nonlocal` said otherwise. That is the reason `x += 1` on a global fails with `UnboundLocalError`: the `+=` makes `x` local for the whole function, and the read happens before any local `x` exists.

`nonlocal` is checked when the declaration is read (a `SyntaxError`), not when the code runs, and it only looks at **enclosing functions**, never at the module scope, which is what `global` is for.''',
    hints=[
        r'''Keep a stack of frames; each frame has its own names and the sets of names declared global and nonlocal.''',
        r'''`lookup` walks the stack from the innermost frame outwards, then module globals, then built-ins.''',
        r'''`declare_nonlocal` must search the frames **below** the current one only.''',
    ],
),
P(
    slug='py-lru-memoize', title='A Memoizer With an LRU Limit, Built on a Closure', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write functools.lru_cache by hand: the cache and the counters live in the closure, and the oldest unused result is dropped first.',
    related=[
        {'slug': 'make-counter', 'why': 'State kept in a closure with nonlocal.'},
        {'slug': 'python-decorators-and-closures', 'why': 'A wrapper that keeps the original name.'},
    ],
    statement=r'''Write `memoize(func, maxsize=None)` that returns a wrapper around `func`.

- The wrapper returns the stored result when it has seen the same arguments, otherwise it calls `func`, stores and returns the result. The key is the positional arguments plus the keyword arguments **sorted by name**, so `f(1, b=2, a=3)` and `f(1, a=3, b=2)` are one entry, but `f(1, 2)` and `f(1, b=2)` are different.
- `maxsize=None` keeps everything; a number keeps at most that many results and drops the **least recently used** one first (a hit counts as a use). `maxsize=0` stores nothing. A negative or non-integer `maxsize` raises `ValueError`.
- `wrapper.cache_info()` returns the tuple `(hits, misses, size)`; `wrapper.cache_clear()` empties the cache and sets both counters to 0.
- Arguments that cannot be hashed raise `TypeError` (let it happen); if `func` raises, the error goes on and **nothing** is stored.
- The wrapper keeps `func.__name__` and `__doc__`.

Keep the cache and the counters inside the function, in a closure (`nonlocal`).

**Example**

```python
calls = []
f = memoize(lambda n: calls.append(n) or n * n)
f(3); f(3); f.cache_info()   # (1, 1, 1)
```''',
    starter=r'''import functools
from collections import OrderedDict


def memoize(func, maxsize=None):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

calls = []

def square(n):
    """Square it."""
    calls.append(n)
    return n * n

f = memoize(square)
assert f(3) == 9 and f(3) == 9 and calls == [3] and f.cache_info() == (1, 1, 1)
assert f(4) == 16 and f.cache_info() == (1, 2, 2) and f.__name__ == "square" and f.__doc__ == "Square it."
f.cache_clear()
assert f.cache_info() == (0, 0, 0) and f(3) == 9 and calls == [3, 4, 3]
g = memoize(lambda a, b=0, c=0: calls.append((a, b, c)) or a + b + c)
del calls[:]
assert g(1, b=2, c=3) == 6 and g(1, c=3, b=2) == 6 and calls == [(1, 2, 3)]
assert g(1, 2) == 3 and g(1, b=2) == 3 and len(calls) == 3
assert g.cache_info() == (1, 3, 3)
lru = memoize(lambda n: calls.append(n) or n, maxsize=2)
del calls[:]
lru(1)
lru(2)
lru(1)
lru(3)
assert lru.cache_info() == (1, 3, 2)
lru(1)
assert calls == [1, 2, 3] and lru.cache_info() == (2, 3, 2)
lru(2)
assert calls == [1, 2, 3, 2] and lru.cache_info() == (2, 4, 2)
none = memoize(lambda n: calls.append(n) or n, maxsize=0)
del calls[:]
none(1)
none(1)
assert calls == [1, 1] and none.cache_info() == (0, 2, 0)
one = memoize(lambda n: n, maxsize=1)
one(1)
one(2)
assert one.cache_info() == (0, 2, 1) and (one(2), one.cache_info()) == (2, (1, 2, 1))
assert raises(ValueError, memoize, square, -1) and raises(ValueError, memoize, square, 1.5) and raises(ValueError, memoize, square, "2") and raises(ValueError, memoize, square, True)
h = memoize(lambda xs: len(xs))
assert raises(TypeError, h, [1, 2]) and h((1, 2)) == 2
fail = []

def flaky(n):
    fail.append(n)
    if len(fail) == 1:
        raise RuntimeError("first")
    return n

fl = memoize(flaky)
assert raises(RuntimeError, fl, 1) and fl.cache_info() == (0, 0, 0)
assert fl(1) == 1 and fl(1) == 1 and fail == [1, 1] and fl.cache_info() == (1, 1, 1)
a = memoize(square)
b = memoize(square)
a(7)
assert a.cache_info() == (0, 1, 1) and b.cache_info() == (0, 0, 0)
zero = memoize(lambda x: x - x)
assert zero(5) == 0 and zero(5) == 0 and zero(5) is not None
u = memoize(lambda x: x)
assert u(None) is None and u(None) is None and u.cache_info() == (1, 1, 1)''',
    solution=r'''import functools
from collections import OrderedDict


def memoize(func, maxsize=None):
    if maxsize is not None and (type(maxsize) is not int or maxsize < 0):
        raise ValueError("maxsize must be None or a non-negative int")
    cache = OrderedDict()
    hits = 0
    misses = 0

    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        nonlocal hits, misses
        key = (args, tuple(sorted(kwargs.items())))
        if key in cache:
            hits += 1
            cache.move_to_end(key)
            return cache[key]
        result = func(*args, **kwargs)
        misses += 1
        if maxsize != 0:
            cache[key] = result
            if maxsize is not None and len(cache) > maxsize:
                cache.popitem(last=False)
        return result

    def cache_info():
        return (hits, misses, len(cache))

    def cache_clear():
        nonlocal hits, misses
        cache.clear()
        hits = 0
        misses = 0

    wrapper.cache_info = cache_info
    wrapper.cache_clear = cache_clear
    return wrapper''',
    explanation=r'''The two counters are plain integers, so the inner functions need `nonlocal` to **rebind** them; the cache is a dict that is only mutated, which is why it needs no declaration. That difference is the exact point of the lesson: `nonlocal` is for rebinding a name, not for changing an object.

A miss is counted only **after** `func` returns, so a call that raises is not a miss and stores nothing. `OrderedDict.move_to_end` makes a hit the newest entry, and `popitem(last=False)` removes the oldest one: that is the whole of LRU.''',
    hints=[
        r'''Keep the cache in an `OrderedDict` and the two counters as plain ints that the inner functions rebind with `nonlocal`.''',
        r'''The key is `(args, tuple(sorted(kwargs.items())))`.''',
        r'''On a hit call `move_to_end`; after an insert, if the cache is too big call `popitem(last=False)`.''',
    ],
),
]
