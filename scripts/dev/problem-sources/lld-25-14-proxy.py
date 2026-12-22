# LLD 25.14 (Proxy): a virtual proxy that loads on first use, a protection proxy that rate-limits, and a proxy that retries a flaky call.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-14-proxy.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/14-proxy/README.md'

PROBLEMS = [
P(
    slug='proxy-lazy-image', title='Proxy: A Lazy Image That Loads on First Use', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='A virtual proxy knows its path at once but runs the expensive load only when the content is needed, once, and never caches a failure.',
    related=[
        {'slug': 'lld-repository-cache-proxy', 'why': 'A proxy that stands in front of a slow repository.'},
        {'slug': 'singleton-lazy-holder', 'why': 'Another way to postpone an expensive creation.'},
    ],
    statement=r'''Write `LazyImage`, a **virtual proxy** for an expensive load.

- `LazyImage(path, loader)`: `path` is a non-empty string (`ValueError` otherwise; a string of only spaces counts as empty) and `loader` must be callable (`TypeError`). Creating the proxy **does not call** `loader`.
- `path` is a read-only property that never triggers a load.
- `is_loaded()` tells whether the content is held.
- `render()` returns the content. The first call runs `loader(path)`; later calls return the stored content without calling the loader again. If the loader returns anything but a `str`, raise `ValueError` and keep nothing.
- `size()` is the length of the content (it loads first if needed).
- If the loader raises, the error is passed to the caller **unchanged**, nothing is stored, and the next `render()` tries again.
- `unload()` drops the content so the next use loads again. It is safe to call when nothing is loaded.

**Example**

```python
img = LazyImage("cat.png", lambda p: "pixels of " + p)
img.is_loaded()   # False
img.render()      # 'pixels of cat.png'
img.is_loaded()   # True
```''',
    starter=r'''class LazyImage:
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
def loader(path):
    calls.append(path)
    return "pixels of " + path

img = LazyImage("cat.png", loader)
assert calls == [] and img.path == "cat.png" and calls == [] and img.is_loaded() is False
assert img.render() == "pixels of cat.png" and calls == ["cat.png"] and img.is_loaded() is True
assert img.render() == "pixels of cat.png" and img.size() == 17 and calls == ["cat.png"]
assert raises(AttributeError, setattr, img, "path", "dog.png")
img.unload()
assert img.is_loaded() is False and calls == ["cat.png"]
assert img.size() == 17 and calls == ["cat.png", "cat.png"] and img.is_loaded() is True
img.unload()
img.unload()
assert img.is_loaded() is False
other = LazyImage("a.png", loader)
assert other.size() == 15 and calls[-1] == "a.png" and img.is_loaded() is False
attempts = []
def flaky(path):
    attempts.append(path)
    if len(attempts) < 3:
        raise ConnectionError("down")
    return "ok"
f = LazyImage("x", flaky)
assert raises(ConnectionError, f.render) and f.is_loaded() is False
try:
    f.size()
    raise AssertionError("no error")
except ConnectionError as error:
    assert str(error) == "down"
assert len(attempts) == 2 and f.is_loaded() is False
assert f.render() == "ok" and len(attempts) == 3 and f.render() == "ok" and len(attempts) == 3
bad = LazyImage("b", lambda p: None)
assert raises(ValueError, bad.render) and bad.is_loaded() is False and raises(ValueError, bad.size)
wrong = LazyImage("c", lambda p: 42)
assert raises(ValueError, wrong.render) and wrong.is_loaded() is False
assert raises(ValueError, LazyImage("c", lambda p: 42).render) and raises(ValueError, LazyImage("c", lambda p: b"x").render)
assert LazyImage("e", lambda p: "").render() == "" and LazyImage("e", lambda p: "").size() == 0
empty = []
e = LazyImage("e", lambda p: empty.append(p) or "")
e.render()
e.render()
e.size()
assert empty == ["e"] and e.is_loaded() is True
for bad_path in ("", "   ", None, 5):
    assert raises(ValueError, LazyImage, bad_path, loader), bad_path
for bad_loader in (None, "load", 5):
    assert raises(TypeError, LazyImage, "p", bad_loader), bad_loader
assert LazyImage(" p ", loader).path == " p "''',
    solution=r'''class LazyImage:
    def __init__(self, path, loader):
        if type(path) is not str or not path.strip():
            raise ValueError("path must be a non-empty string")
        if not callable(loader):
            raise TypeError("loader must be callable")
        self._path = path
        self._loader = loader
        self._content = None

    @property
    def path(self):
        return self._path

    def is_loaded(self):
        return self._content is not None

    def render(self):
        if self._content is None:
            content = self._loader(self._path)
            if type(content) is not str:
                raise ValueError("loader must return a string")
            self._content = content
        return self._content

    def size(self):
        return len(self.render())

    def unload(self):
        self._content = None''',
    explanation=r'''A virtual proxy has the same job as the real object, but it postpones the cost. Two lines carry the idea: `render` loads only when `_content` is empty, and `size` goes through `render`, so any use of the content triggers the load while `path` does not.

Note what the code checks with `is None` and not with truthiness. An empty string is a perfectly good loaded value; a test that treats `""` as "not loaded" would call the loader again and again. The other rule is what you do on failure: the content is assigned only after the loader returned and was checked, so a failed load leaves the proxy in its unloaded state and the next call retries, instead of caching a failure.''',
    hints=[
        r'''Keep `None` for "not loaded" and test with `is None`: an empty string is a valid content.''',
        r'''Assign `self._content` only after the loader returned and the type check passed.''',
        r'''`size()` can simply be `len(self.render())`.''',
    ],
),
P(
    slug='proxy-rate-limited', title='Proxy: A Rate-Limiting Protection Proxy', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Wrap any object so that method calls are forwarded only while the caller is within a sliding-window limit; everything else passes straight through.',
    related=[
        {'slug': 'access-guard-proxy', 'why': 'A protection proxy that checks who may call.'},
        {'slug': 'circuit-breaker-state-machine', 'why': 'Another guard that stops calls to a target.'},
    ],
    statement=r'''Write `RateLimitProxy(target, limit, window, clock)`: a protection proxy that stands in for `target`.

- `limit` is an `int` of at least 1 (not a `bool`) and `window` is a number (`int` or `float`, not a `bool`) greater than 0: otherwise `ValueError`. `clock` must be callable (`TypeError`); `clock()` returns the current time as a number.
- Reading an attribute of the proxy returns the target's attribute. A missing attribute raises `AttributeError`. A **non-callable** attribute (data) is returned as it is and is **not** limited.
- A **callable** attribute (a method) comes back wrapped. Calling it, with any positional and keyword arguments:
  - counts the calls that were allowed at times `t` with `t > now - window` (a call made exactly `window` seconds ago has expired);
  - if that count is already `limit`, raises `RuntimeError("rate limit exceeded")` **without calling** the target, and the rejected call is **not** recorded;
  - otherwise records `now`, calls the target, and returns its result. If the target raises, that error reaches the caller unchanged, and the call still counts.

**Example**

```python
p = RateLimitProxy(service, 2, 10, clock)
p.fetch(1); p.fetch(2)   # allowed
p.fetch(3)               # RuntimeError: rate limit exceeded
```''',
    starter=r'''class RateLimitProxy:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Service:
    name = "svc"
    def __init__(self):
        self.n = 0
    def fetch(self, x, scale=1):
        self.n += 1
        return x * 2 * scale
    def boom(self):
        self.n += 1
        raise KeyError("boom")

now = [0.0]
clock = lambda: now[0]
svc = Service()
p = RateLimitProxy(svc, 2, 10, clock)
assert p.name == "svc"
for _ in range(5):
    assert p.name == "svc"
assert p.fetch(1) == 2 and p.fetch(2, scale=3) == 12 and svc.n == 2
for _ in range(2):
    try:
        p.fetch(3)
        raise AssertionError("no error")
    except RuntimeError as error:
        assert str(error) == "rate limit exceeded"
assert svc.n == 2
now[0] = 9.9
assert raises(RuntimeError, p.fetch, 4) and svc.n == 2
now[0] = 10.0
assert p.fetch(5) == 10 and p.fetch(6) == 12 and svc.n == 4
assert raises(RuntimeError, p.fetch, 7) and svc.n == 4
now[0] = 19.9
assert raises(RuntimeError, p.fetch, 8) and svc.n == 4
now[0] = 20.0
assert p.fetch(9) == 18 and svc.n == 5
now[0] = 25.0
assert p.fetch(10) == 20 and svc.n == 6
now[0] = 26.0
assert raises(RuntimeError, p.fetch, 11) and svc.n == 6
assert raises(AttributeError, getattr, p, "missing")
assert callable(p.fetch) and p.fetch is not svc.fetch
svc2 = Service()
now[0] = 100.0
q = RateLimitProxy(svc2, 1, 5, clock)
try:
    q.boom()
    raise AssertionError("no error")
except KeyError as error:
    assert error.args == ("boom",)
assert raises(RuntimeError, q.fetch, 1) and svc2.n == 1
now[0] = 105.0
assert q.fetch(1) == 2
r = RateLimitProxy(Service(), 1, 1.5, clock)
now[0] = 0.0
assert r.fetch(1) == 2 and raises(RuntimeError, r.fetch, 1)
now[0] = 1.4
assert raises(RuntimeError, r.fetch, 1)
now[0] = 1.5
assert r.fetch(1) == 2
a, b = Service(), Service()
now[0] = 0.0
pa, pb = RateLimitProxy(a, 1, 10, clock), RateLimitProxy(b, 1, 10, clock)
pa.fetch(1)
assert pb.fetch(1) == 2 and raises(RuntimeError, pa.fetch, 1) and raises(RuntimeError, pb.fetch, 1)
for bad in (0, -1, 1.5, "2", None, True):
    assert raises(ValueError, RateLimitProxy, svc, bad, 10, clock), bad
for bad in (0, -1, "5", None, False, True):
    assert raises(ValueError, RateLimitProxy, svc, 1, bad, clock), bad
assert RateLimitProxy(svc, 1, 0.5, clock) is not None
for bad in (None, 5, "clock"):
    assert raises(TypeError, RateLimitProxy, svc, 1, 10, bad), bad''',
    solution=r'''class RateLimitProxy:
    def __init__(self, target, limit, window, clock):
        if type(limit) is not int or limit < 1:
            raise ValueError("limit must be an int of at least 1")
        if type(window) not in (int, float) or window <= 0:
            raise ValueError("window must be a number above 0")
        if not callable(clock):
            raise TypeError("clock must be callable")
        self._target = target
        self._limit = limit
        self._window = window
        self._clock = clock
        self._times = []

    def __getattr__(self, name):
        value = getattr(self._target, name)
        if not callable(value):
            return value

        def limited(*args, **kwargs):
            now = self._clock()
            self._times = [t for t in self._times if t > now - self._window]
            if len(self._times) >= self._limit:
                raise RuntimeError("rate limit exceeded")
            self._times.append(now)
            return value(*args, **kwargs)

        return limited''',
    explanation=r'''A protection proxy decides whether a call may reach the target. Here the rule is a sliding window: keep the times of the calls that were allowed, drop the ones older than `window`, and refuse when `limit` remain. Two boundary rules are the ones people get wrong. A call exactly `window` seconds old has expired (`t > now - window`, strict), and a **rejected** call is not recorded; recording it would let a caller who keeps hammering the proxy keep it closed for ever.

`__getattr__` is only used for names the proxy itself does not have, so every method of the target is reached through it, and data attributes are returned untouched. The window list lives on the proxy, not on the wrapper, so all methods of one target share one budget, and two proxies never share one.''',
    hints=[
        r'''Python calls `__getattr__` only when normal lookup fails, so set your own fields in `__init__` and forward the rest.''',
        r'''Keep a list of call times; before each call keep only those with `t > now - window`.''',
        r'''Append the time only after the limit check passed, and before calling the target (so a failing target still counts).''',
    ],
),
P(
    slug='proxy-retrying-client', title='Proxy: A Proxy That Retries a Flaky Call', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='A remote-style proxy that retries only connection failures, passes every other error through, and keeps statistics.',
    related=[
        {'slug': 'circuit-breaker-state-machine', 'why': 'What to add when retrying is not enough.'},
        {'slug': 'access-guard-proxy', 'why': 'Another proxy that wraps every method call.'},
    ],
    statement=r'''Write `RetryProxy(target, attempts)`.

- `attempts` is an `int` of at least 1 (not a `bool`): otherwise `ValueError`.
- A non-callable attribute of the target is returned as it is; a missing one raises `AttributeError`. A callable attribute comes back wrapped.
- Calling a wrapped method calls the target with the same arguments (positional and keyword) and returns its result. If it raises `ConnectionError` (or a subclass such as `ConnectionResetError`) it is called again, up to `attempts` calls in all. When the last attempt fails, that last `ConnectionError` is raised. Any **other** exception (for example `TimeoutError` or `ValueError`) is raised at once, with no retry.
- `stats()` returns a new dict `{"calls": ..., "retries": ..., "failures": ...}`: `calls` is the number of wrapped-method calls made by the user, `retries` the number of extra attempts made, `failures` the number of calls that ended by raising.

**Example**

```python
p = RetryProxy(client, 3)
p.get("/x")     # retried on ConnectionError, at most 3 attempts
p.stats()       # {'calls': 1, 'retries': 2, 'failures': 0}
```''',
    starter=r'''class RetryProxy:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Client:
    host = "api.test"
    def __init__(self, script):
        self.script = list(script)
        self.seen = []
    def get(self, path, retries=0):
        self.seen.append((path, retries))
        step = self.script.pop(0) if self.script else "ok"
        if step == "ok":
            return "data:" + path
        raise step

c = Client([ConnectionError("a"), ConnectionError("b")])
p = RetryProxy(c, 3)
assert p.host == "api.test" and p.stats() == {"calls": 0, "retries": 0, "failures": 0}
assert p.get("/x", retries=7) == "data:/x"
assert c.seen == [("/x", 7), ("/x", 7), ("/x", 7)]
assert p.stats() == {"calls": 1, "retries": 2, "failures": 0}
assert p.get("/y") == "data:/y" and p.stats() == {"calls": 2, "retries": 2, "failures": 0}
c = Client([ConnectionError("1"), ConnectionError("2"), ConnectionError("3"), "ok"])
p = RetryProxy(c, 3)
try:
    p.get("/z")
    raise AssertionError("no error")
except ConnectionError as error:
    assert str(error) == "3"
assert len(c.seen) == 3 and p.stats() == {"calls": 1, "retries": 2, "failures": 1}
assert p.get("/z") == "data:/z" and len(c.seen) == 4
assert p.stats() == {"calls": 2, "retries": 2, "failures": 1}
c = Client([TimeoutError("slow"), "ok"])
p = RetryProxy(c, 5)
assert raises(TimeoutError, p.get, "/t") and len(c.seen) == 1
assert p.stats() == {"calls": 1, "retries": 0, "failures": 1}
c = Client([ValueError("bad")])
p = RetryProxy(c, 5)
assert raises(ValueError, p.get, "/v") and len(c.seen) == 1
c = Client([ConnectionResetError("reset"), BrokenPipeError("pipe"), "ok"])
p = RetryProxy(c, 3)
assert p.get("/s") == "data:/s" and len(c.seen) == 3 and p.stats()["retries"] == 2
c = Client([ConnectionError("x"), "ok"])
p = RetryProxy(c, 1)
assert raises(ConnectionError, p.get, "/one") and len(c.seen) == 1 and p.stats() == {"calls": 1, "retries": 0, "failures": 1}
c = Client([ConnectionError("x"), ConnectionError("y"), "ok"])
p = RetryProxy(c, 2)
assert raises(ConnectionError, p.get, "/two") and len(c.seen) == 2
stats = p.stats()
stats["calls"] = 99
assert p.stats()["calls"] == 1
assert raises(AttributeError, getattr, p, "missing")
c1, c2 = Client([ConnectionError("q")]), Client([])
pa, pb = RetryProxy(c1, 2), RetryProxy(c2, 2)
pa.get("/a")
assert pa.stats()["retries"] == 1 and pb.stats() == {"calls": 0, "retries": 0, "failures": 0}
for bad in (0, -1, 1.5, "3", None, True):
    assert raises(ValueError, RetryProxy, c1, bad), bad''',
    solution=r'''class RetryProxy:
    def __init__(self, target, attempts):
        if type(attempts) is not int or attempts < 1:
            raise ValueError("attempts must be an int of at least 1")
        self._target = target
        self._attempts = attempts
        self._calls = 0
        self._retries = 0
        self._failures = 0

    def stats(self):
        return {"calls": self._calls, "retries": self._retries, "failures": self._failures}

    def __getattr__(self, name):
        value = getattr(self._target, name)
        if not callable(value):
            return value

        def call(*args, **kwargs):
            self._calls += 1
            try:
                for attempt in range(self._attempts):
                    try:
                        return value(*args, **kwargs)
                    except ConnectionError:
                        if attempt == self._attempts - 1:
                            raise
                        self._retries += 1
            except Exception:
                self._failures += 1
                raise

        return call''',
    explanation=r'''The proxy is invisible to its caller: same method names, same arguments, same results. What it adds is a policy, and the policy has three rules worth testing separately. Retry only errors that mean "try again" (`ConnectionError` and its subclasses), never a `ValueError`, because repeating a bad request only repeats the failure. Stop after `attempts` and raise the **last** error, so the caller sees the real cause. And keep the numbers: a retry count that stays high is the signal that the dependency is sick.

The counters show one more subtlety: `failures` counts calls, not attempts. A call that needed three attempts and then failed is one failure and two retries, which is why `calls`, `retries` and `failures` can all be told apart in the test.''',
    hints=[
        r'''Catch `ConnectionError` inside a `for attempt in range(attempts)` loop; on the last attempt re-raise.''',
        r'''Count `retries` only when you are really going to try again.''',
        r'''Wrap the whole loop in an outer `try/except Exception` that adds one to `failures` and re-raises.''',
    ],
),
]
