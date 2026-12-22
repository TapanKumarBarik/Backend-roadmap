# LLD 27.4 (Decorators): one decorator used with and without arguments, a decorator that enforces annotations, and a registry decorator that returns the function unchanged.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-04-decorators.py
LECTURE = 'lld/27-python-interview/04-decorators/README.md'

PROBLEMS = [
P(
    slug='py-counted-decorator', title='A Decorator You Can Write With or Without Parentheses', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write @counted and @counted(label="x") as one decorator that counts calls and failures, keeps the original metadata and works on methods.',
    related=[
        {'slug': 'python-decorators-and-closures', 'why': 'The retry decorator: arguments and wraps.'},
        {'slug': 'retry-logging-decorators', 'why': 'Two decorators stacked.'},
    ],
    statement=r'''Write `counted`, usable in two ways:

```python
@counted
def f(): ...

@counted(label="slow-path")
def g(): ...
```

The wrapper must:

- call the original with every argument and return its result;
- have `calls` (every call, including ones that fail) and `errors` (calls that raised; the exception goes on to the caller) as integer attributes, and `label`, which is the `label` argument or else the function's name;
- have `reset()` that sets `calls` and `errors` back to 0;
- keep `__name__`, `__doc__` and `__wrapped__` of the original (use `functools.wraps`);
- work on methods: the count belongs to the **function**, so it is shared by all instances.

Errors: `@counted(5)` or any first argument that is neither a callable nor omitted raises `TypeError`; `label` must be a non-empty string when given, else `ValueError`.

**Example**

```python
@counted
def add(a, b): return a + b
add(1, 2); add.calls     # 1
```''',
    starter=r'''import functools


def counted(func=None, *, label=None):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

@counted
def add(a, b=0):
    """Add two numbers."""
    return a + b

assert add.calls == 0 and add.errors == 0 and add.label == "add"
assert add(1, 2) == 3 and add(5) == 5 and add(a=1, b=1) == 2 and add.calls == 3
assert add.__name__ == "add" and add.__doc__ == "Add two numbers." and add.__wrapped__(1, 1) == 2 and add.calls == 3

@counted(label="slow-path")
def boom(n):
    if n:
        raise ValueError("bad")
    return "ok"

assert boom.label == "slow-path" and boom(0) == "ok"
assert raises(ValueError, boom, 1) and boom.calls == 2 and boom.errors == 1
try:
    boom(1)
except ValueError as error:
    assert str(error) == "bad"
assert boom.calls == 3 and boom.errors == 2 and boom.__name__ == "boom"
boom.reset()
assert boom.calls == 0 and boom.errors == 0 and add.calls == 3

@counted()
def plain():
    return 1

assert plain() == 1 and plain.label == "plain" and plain.calls == 1

class Svc:
    @counted
    def work(self, x):
        return x * 2

    @counted(label="m")
    def other(self):
        return self

a, b = Svc(), Svc()
assert a.work(2) == 4 and b.work(3) == 6 and Svc.work.calls == 2 and a.other() is a and Svc.other.label == "m"
assert raises(TypeError, counted, 5) and raises(TypeError, counted, "name") and raises(TypeError, counted, [])
assert raises(ValueError, lambda: counted(label="")) and raises(ValueError, lambda: counted(label=7)) and raises(ValueError, lambda: counted(label="  "))
assert callable(counted(label="ok")) and callable(counted())
two = counted(lambda: 0)
other_one = counted(lambda: 0)
two()
assert two.calls == 1 and other_one.calls == 0''',
    solution=r'''import functools


def counted(func=None, *, label=None):
    if label is not None and (type(label) is not str or not label.strip()):
        raise ValueError("label must be a non-empty string")
    if func is not None and not callable(func):
        raise TypeError("counted needs a function")

    def decorate(f):
        @functools.wraps(f)
        def wrapper(*args, **kwargs):
            wrapper.calls += 1
            try:
                return f(*args, **kwargs)
            except BaseException:
                wrapper.errors += 1
                raise

        def reset():
            wrapper.calls = 0
            wrapper.errors = 0

        wrapper.calls = 0
        wrapper.errors = 0
        wrapper.label = label if label is not None else f.__name__
        wrapper.reset = reset
        return wrapper

    if func is not None:
        return decorate(func)
    return decorate''',
    explanation=r'''The trick is one extra question at the top: **did Python hand me the function?** `@counted` calls `counted(func)`, while `@counted(label="x")` calls `counted(label="x")` first and applies the result to the function. So the same name returns either the wrapper or a decorator, depending on whether `func` is there, and the keyword-only `label` makes the two forms impossible to confuse.

Keeping the counters as attributes of the wrapper (not as variables in the closure) lets callers read them as plain `add.calls`, and the wrapper is an ordinary function, so on a method it still becomes a bound method; the count belongs to the function and is therefore shared by every instance.''',
    hints=[
        r'''`func=None` is the signal: if it is set, decorate it now; if not, return the decorator.''',
        r'''Store `calls`, `errors`, `label` and `reset` on the wrapper after creating it.''',
        r'''Catch the exception only to count it, then `raise` again.''',
    ],
),
P(
    slug='py-enforce-annotations', title='A Decorator That Enforces Type Annotations', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Bind the call to the signature, check each annotated argument and the return value, and keep the original function metadata.',
    related=[
        {'slug': 'python-decorators-and-closures', 'why': 'The same wrapper shape.'},
        {'slug': 'clamp-value', 'why': 'A function that checks its inputs.'},
    ],
    statement=r'''Python does not enforce annotations; write `enforce_types` that does, for plain classes.

Use `inspect.signature(func)` and `sig.bind(*args, **kwargs)` (a call that does not fit the signature raises `TypeError` there, as usual).

- For every **bound** argument whose parameter is annotated with a class (`int`, `str`, `list`, your own class...), check it with `isinstance`; on failure raise `TypeError("<name> must be <class>, got <type of value>")`, for example `x must be int, got str`.
- `bool` is **not** accepted where `int` or `float` is annotated, and an `int` **is** accepted where `float` is annotated.
- Annotations that are not classes (strings, `typing` generics, `list[int]`) and unannotated parameters are not checked; defaults that were not passed are not checked; `*args` and `**kwargs` are not checked.
- After the call, check the result against the return annotation the same way: `TypeError("return must be <class>, got <type>")`. A return annotation of `None` means the result must be `None`.
- Keep `__name__` and `__doc__`.

**Example**

```python
@enforce_types
def double(x: int) -> int: return x * 2
double("a")    # TypeError: x must be int, got str
```''',
    starter=r'''import functools
import inspect


def enforce_types(func):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def message(call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except TypeError as error:
        return str(error)
    return None

@enforce_types
def double(x: int) -> int:
    """Double it."""
    return x * 2

assert double(4) == 8 and double.__name__ == "double" and double.__doc__ == "Double it."
assert message(double, "a") == "x must be int, got str"
assert message(double, 2.5) == "x must be int, got float"
assert message(double, True) == "x must be int, got bool"
assert message(double, x=None) == "x must be int, got NoneType"
assert raises(TypeError, double) and raises(TypeError, double, 1, 2) and raises(TypeError, lambda: double(y=1))

@enforce_types
def scale(v: float, k: float = 1.0) -> float:
    return v * k

assert scale(2) == 2 and scale(2, 3) == 6 and scale(1.5, k=2) == 3.0
assert message(scale, True) == "v must be float, got bool" and message(scale, 1, "2") == "k must be float, got str"

@enforce_types
def mixed(a, b: str, *rest: int, flag: bool = False, **opts: str) -> str:
    return b

assert mixed(1, "x", 1, 2, flag=True, extra=object()) == "x" and mixed(object(), "y") == "y"
assert message(mixed, 1, 2) == "b must be str, got int" and message(mixed, 1, "x", flag=1) == "flag must be bool, got int"

@enforce_types
def bad_return(x: int) -> int:
    return str(x)

assert message(bad_return, 1) == "return must be int, got str"

@enforce_types
def nothing(x) -> None:
    return x

assert nothing(None) is None and message(nothing, 3) == "return must be NoneType, got int"

@enforce_types
def skipped(items: list[int], name: "str" = 5, other: "Undefined" = None):
    return items

assert skipped(["not", "ints"]) == ["not", "ints"] and skipped([1], name=3) == [1]

class Point:
    pass

class Sub(Point):
    pass

@enforce_types
def where(p: Point) -> Point:
    return p

s = Sub()
assert where(s) is s and message(where, 3) == "p must be Point, got int"
calls = []

@enforce_types
def lazy(x: int = "default-not-checked"):
    calls.append(x)
    return x

assert lazy() == "default-not-checked" and lazy(2) == 2 and calls == ["default-not-checked", 2]
assert message(lazy, "no") == "x must be int, got str" and calls == ["default-not-checked", 2]''',
    solution=r'''import functools
import inspect


def _check(label, value, annotation):
    if annotation is None:
        annotation = type(None)
    if not isinstance(annotation, type) or getattr(annotation, "__origin__", None) is not None:
        return
    if annotation in (int, float) and type(value) is bool:
        ok = False
    elif annotation is float and type(value) is int:
        ok = True
    else:
        ok = isinstance(value, annotation)
    if not ok:
        raise TypeError(label + " must be " + annotation.__name__ + ", got " + type(value).__name__)


def enforce_types(func):
    sig = inspect.signature(func)

    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        bound = sig.bind(*args, **kwargs)
        for name, value in bound.arguments.items():
            param = sig.parameters[name]
            if param.kind in (param.VAR_POSITIONAL, param.VAR_KEYWORD):
                continue
            if param.annotation is not param.empty:
                _check(name, value, param.annotation)
        result = func(*args, **kwargs)
        if sig.return_annotation is not sig.empty:
            _check("return", result, sig.return_annotation)
        return result

    return wrapper''',
    explanation=r'''`sig.bind` does the hard part: it turns `(args, kwargs)` into a name-to-value mapping and raises the same `TypeError` Python would for a bad call. `bound.arguments` holds **only what the caller passed**, which is why defaults are never checked (a default of `"default-not-checked"` on an `int` parameter is allowed to exist).

Two traps are in the rules. `bool` is a subclass of `int`, so `isinstance(True, int)` is true and needs a special case. And `float` annotations conventionally accept an `int`, as type checkers do. Annotations such as `list[int]` are not classes you can pass to `isinstance`, so they are skipped here; a real library walks them.''',
    hints=[
        r'''`bound = sig.bind(*args, **kwargs)`, then loop over `bound.arguments.items()`.''',
        r'''Write one `_check(label, value, annotation)` and use it for arguments and for the result.''',
        r'''Reject `True`/`False` for `int` and `float` before calling `isinstance`; accept an `int` for `float`.''',
    ],
),
P(
    slug='py-handler-registry', title='A Registry Decorator That Returns the Function Unchanged', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Register functions by name at definition time, with a decorator that works bare, with a name, or with replace=True.',
    related=[
        {'slug': 'python-solid-strategy-registry', 'why': 'A registry of interchangeable behaviours.'},
        {'slug': 'lld-text-decorators', 'why': 'Decorating without changing the callable.'},
    ],
    statement=r'''Write `Registry`: a decorator that **records** a function and gives it back untouched.

- `register` works three ways: `@reg.register` (name is the function's `__name__`), `@reg.register()` and `@reg.register("name")`, and takes `replace=False` as a keyword. In every case it returns the **very same function object**.
- Registering a name that exists raises `ValueError`, unless `replace=True`. A name must be a non-empty string (`ValueError`); a thing that is not callable raises `TypeError`.
- `get(name)` returns the function (`KeyError` if unknown); `call(name, *args, **kwargs)` calls it; `names()` returns the sorted names; `in` and `len` work; `unregister(name)` removes one (`KeyError` if unknown).
- Registration happens when the `def` is executed, not when the function is called.

**Example**

```python
reg = Registry()
@reg.register("hi")
def greet(): return "hello"
reg.call("hi")    # 'hello'
```''',
    starter=r'''class Registry:
    def __init__(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

reg = Registry()
assert len(reg) == 0 and reg.names() == []

@reg.register
def alpha():
    return "a"

@reg.register()
def beta(x=1):
    return x

@reg.register("gamma-name")
def gamma(x, y):
    return x + y

assert alpha() == "a" and beta(5) == 5 and gamma.__name__ == "gamma"
assert reg.names() == ["alpha", "beta", "gamma-name"] and len(reg) == 3
assert "alpha" in reg and "gamma-name" in reg and "gamma" not in reg
assert reg.get("alpha") is alpha and reg.get("gamma-name") is gamma
assert reg.call("gamma-name", 1, y=2) == 3 and reg.call("beta") == 1
assert raises(KeyError, reg.get, "nope") and raises(KeyError, reg.call, "nope") and raises(KeyError, reg.unregister, "nope")
def dup():
    @reg.register("alpha")
    def other():
        return "other"
assert raises(ValueError, dup) and reg.get("alpha") is alpha

@reg.register("alpha", replace=True)
def newer():
    return "new"

assert reg.get("alpha") is newer and reg.call("alpha") == "new" and len(reg) == 3
assert raises(ValueError, reg.register, "") and raises(ValueError, reg.register, 5) and raises(ValueError, reg.register, "  ")
assert raises(TypeError, reg.register("x"), 42) and raises(TypeError, reg.register("x"), "text") and "x" not in reg
reg.unregister("beta")
assert "beta" not in reg and reg.names() == ["alpha", "gamma-name"] and len(reg) == 2
order = []
other_reg = Registry()
order.append("before")

@other_reg.register("first")
def first():
    order.append("called")

order.append("after-def")
assert order == ["before", "after-def"] and "first" in other_reg
other_reg.call("first")
assert order == ["before", "after-def", "called"] and "alpha" not in other_reg
class K:
    def m(self):
        return 1
r2 = Registry()
m = r2.register("meth")(K.m)
assert m is K.m and r2.call("meth", K()) == 1
assert len(r2) == 1''',
    solution=r'''class Registry:
    def __init__(self):
        self._items = {}

    def register(self, name=None, *, replace=False):
        if callable(name):
            return self._add(name.__name__, name, replace)
        if name is not None and (type(name) is not str or not name.strip()):
            raise ValueError("a name must be a non-empty string")

        def decorator(func):
            return self._add(name if name is not None else getattr(func, "__name__", None), func, replace)

        return decorator

    def _add(self, name, func, replace):
        if not callable(func):
            raise TypeError("only callables can be registered")
        if type(name) is not str or not name.strip():
            raise ValueError("a name must be a non-empty string")
        if name in self._items and not replace:
            raise ValueError("already registered: " + name)
        self._items[name] = func
        return func

    def get(self, name):
        return self._items[name]

    def call(self, name, *args, **kwargs):
        return self._items[name](*args, **kwargs)

    def unregister(self, name):
        del self._items[name]

    def names(self):
        return sorted(self._items)

    def __contains__(self, name):
        return name in self._items

    def __len__(self):
        return len(self._items)''',
    explanation=r'''A registration decorator is the simplest decorator because it **does not wrap**: it stores the function and returns the same object, so the function stays directly callable, keeps its own name and is easy to test. That is why `_add` returns `func`.

The `callable(name)` test at the top of `register` is how one name serves `@reg.register` (Python passes the function as the first argument) and `@reg.register("x")` (a string comes first). Registration runs when the `def` statement is executed, which is exactly the "decoration happens at definition time" fact from the lecture.''',
    hints=[
        r'''If the first argument is callable, the decorator was used without parentheses: register it right away.''',
        r'''Return the original function from the decorator; do not build a wrapper.''',
        r'''Check for a duplicate name before storing, and let `replace=True` skip that check.''',
    ],
),
]
