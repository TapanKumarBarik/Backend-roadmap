# LLD 25.30 (Patterns Inside ASP.NET Core and Python): a middleware pipeline with next(), a service provider with singleton/scoped/transient lifetimes, and a decorator-based router.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-30-patterns-inside-frameworks.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/30-patterns-inside-aspnet-core-and-python/README.md'

PROBLEMS = [
P(
    slug='fw-middleware-next-pipeline', title='Framework Patterns: A Middleware Pipeline With next()', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a pipeline where each middleware receives the request and a next function, can short-circuit, can change the request, and sees what comes back.',
    related=[
        {'slug': 'lld-request-middleware', 'why': 'A request pipeline of a different shape.'},
        {'slug': 'python-pattern-chain-middleware', 'why': 'The chain of responsibility behind it.'},
    ],
    statement=r'''Write `Pipeline`, the middleware idea of ASP.NET Core in a few lines.

- `use(middleware)`: add a middleware to the end of the pipeline and return the pipeline so calls chain. A middleware is a callable `middleware(request, next_)`; anything not callable is a `TypeError`.
- `run(request, endpoint)`: `endpoint` is a callable `endpoint(request)` (`TypeError` if not). The middlewares run **in the order they were added**; each decides what to do by calling `next_(new_request)`, which runs the rest of the chain and returns its result, so a middleware can change the request it passes on, act **after** `next_` returns, change the response, or **not call** `next_` at all (the rest, including the endpoint, is then skipped). The value `run` returns is whatever the first middleware returns (or the endpoint's result when there are no middlewares).
- Calling `next_` a second time inside the same middleware raises `RuntimeError("next called twice")`.
- An exception raised anywhere inside reaches the middlewares around it, which may catch it (an error-handling middleware) or let it pass.
- Each `run` is independent: the same pipeline can be run again and again, a middleware added later takes part in later runs only, and one run's `next_` state never affects another's.''',
    starter=r'''class Pipeline:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

log = []
def tag(name):
    def mw(request, next_):
        log.append(name + ":in")
        response = next_(request)
        log.append(name + ":out")
        return response
    return mw

def endpoint(request):
    log.append("endpoint")
    return "hello " + request["user"]

p = Pipeline()
assert p.use(tag("a")) is p
p.use(tag("b")).use(tag("c"))
assert p.run({"user": "ann"}, endpoint) == "hello ann"
assert log == ["a:in", "b:in", "c:in", "endpoint", "c:out", "b:out", "a:out"]

assert Pipeline().run({"user": "bob"}, endpoint) == "hello bob"

def auth(request, next_):
    if not request.get("token"):
        return "401"
    return next_(request)

log.clear()
guarded = Pipeline().use(tag("a")).use(auth).use(tag("c"))
assert guarded.run({"user": "ann"}, endpoint) == "401" and log == ["a:in", "a:out"]
log.clear()
assert guarded.run({"user": "ann", "token": "t"}, endpoint) == "hello ann" and log == ["a:in", "c:in", "endpoint", "c:out", "a:out"]

def add_role(request, next_):
    return next_({**request, "role": "admin"})
def show_role(request, next_):
    return next_(request) + "/" + request.get("role", "none")
seen = []
def spy(request):
    seen.append(dict(request))
    return "ok"
original = {"user": "x"}
assert Pipeline().use(show_role).use(add_role).run(original, spy) == "ok/none"
assert seen == [{"user": "x", "role": "admin"}] and original == {"user": "x"}

def shout(request, next_):
    return next_(request).upper()
def exclaim(request, next_):
    return next_(request) + "!"
assert Pipeline().use(shout).use(exclaim).run({"user": "ann"}, endpoint) == "HELLO ANN!"
def suffix(text):
    return lambda request, next_: next_(request) + text
assert Pipeline().use(suffix("1")).use(suffix("2")).run({}, lambda r: "x") == "x21"
assert Pipeline().use(suffix("2")).use(suffix("1")).run({}, lambda r: "x") == "x12"

def reader(request, next_):
    return request.get("role", "none")
assert Pipeline().use(add_role).use(reader).run({"user": "x"}, spy) == "admin"
assert Pipeline().use(add_role).use(add_role).use(reader).run({}, spy) == "admin"

def greedy(request, next_):
    next_(request)
    return next_(request)
assert raises(RuntimeError, Pipeline().use(greedy).run, {"user": "a"}, endpoint)
try:
    Pipeline().use(greedy).run({"user": "a"}, endpoint)
except RuntimeError as error:
    assert str(error) == "next called twice"

def handler(request, next_):
    try:
        return next_(request)
    except KeyError as error:
        return "500 missing " + error.args[0]
assert Pipeline().use(handler).run({}, endpoint) == "500 missing user"
assert raises(KeyError, Pipeline().use(tag("a")).run, {}, endpoint)
log.clear()
assert raises(KeyError, Pipeline().use(tag("a")).run, {}, endpoint) and log == ["a:in", "endpoint"]

def bad(request, next_):
    raise ValueError("middleware broke")
log.clear()
assert raises(ValueError, Pipeline().use(handler).use(bad).run, {"user": "a"}, endpoint) and log == []

count = []
def counting(request, next_):
    count.append(1)
    return next_(request)
shared = Pipeline().use(counting)
assert shared.run({"user": "a"}, endpoint) == "hello a" and shared.run({"user": "b"}, endpoint) == "hello b" and len(count) == 2
shared.use(shout)
assert shared.run({"user": "c"}, endpoint) == "HELLO C" and len(count) == 3

def reenter(request, next_):
    first = next_(request)
    return first
runs = Pipeline().use(reenter)
assert runs.run({"user": "a"}, endpoint) == "hello a" and runs.run({"user": "a"}, endpoint) == "hello a"

late = Pipeline().use(counting)
def adds_during_run(request, next_):
    late.use(shout)
    return next_(request)
late.use(adds_during_run)
assert late.run({"user": "a"}, endpoint) == "hello a"
assert late.run({"user": "a"}, endpoint) == "HELLO A"

assert raises(TypeError, Pipeline().use, 5) and raises(TypeError, Pipeline().use, None) and raises(TypeError, Pipeline().use, "mw")
assert raises(TypeError, Pipeline().use(auth).run, {}, None) and raises(TypeError, Pipeline().use(auth).run, {}, "endpoint")
assert raises(TypeError, Pipeline().run, {"user": "a"}, "endpoint") and raises(TypeError, Pipeline().run, {"user": "a"}, None)''',
    solution=r'''class Pipeline:
    def __init__(self):
        self._middlewares = []

    def use(self, middleware):
        if not callable(middleware):
            raise TypeError("a middleware must be callable")
        self._middlewares.append(middleware)
        return self

    def run(self, request, endpoint):
        if not callable(endpoint):
            raise TypeError("endpoint must be callable")
        chain = list(self._middlewares)

        def dispatch(index, current):
            if index == len(chain):
                return endpoint(current)
            called = []

            def next_(new_request):
                if called:
                    raise RuntimeError("next called twice")
                called.append(True)
                return dispatch(index + 1, new_request)

            return chain[index](current, next_)

        return dispatch(0, request)''',
    explanation=r'''This is **chain of responsibility** with one twist that makes middleware useful: each link receives `next_` as a function, so the code before the call runs on the way in and the code after it runs on the way out, like layers of an onion. That single shape gives you authentication (return early), request rewriting (pass a changed request), response shaping (change the return value) and error handling (a `try` around `next_`) without the framework knowing any of them.

Details worth stating: the chain is **copied at the start of `run`**, so a middleware that registers another one mid-request cannot change the request that is already running; the "called" flag lives inside each dispatch step, so two requests never share it; and a second `next_` call is an error because running the rest of the chain twice would repeat side effects such as a database write. ASP.NET Core raises the same kind of error for the same reason.''',
    hints=[
        r'''Write one recursive `dispatch(index, request)` that returns `endpoint(request)` when the index is past the end.''',
        r'''Create the `called` flag inside `dispatch`, so each middleware invocation has its own.''',
        r'''Copy the middleware list at the start of `run`.''',
    ],
),
P(
    slug='fw-service-provider-scopes', title='Framework Patterns: Singleton, Scoped and Transient Services', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a service provider with three lifetimes and per-request scopes, forbid a singleton from capturing a scoped service, and dispose things in reverse order.',
    related=[
        {'slug': 'lifetime-container', 'why': 'Another container, about lifetimes.'},
        {'slug': 'di-container-lifetimes-cycles', 'why': 'A container with cycle detection.'},
    ],
    statement=r'''Write `ServiceProvider`, the container behind ASP.NET Core's `AddSingleton`, `AddScoped` and `AddTransient`.

Registration (each returns the provider): `add_singleton(name, factory)`, `add_scoped(name, factory)`, `add_transient(name, factory)`. `name` must be a non-empty `str` (`ValueError`), `factory` callable (`TypeError`), and a name can be registered only once (`ValueError`). A factory is called as `factory(resolver)`; it gets its own parts with `resolver.get("other")`.

- `provider.get(name)` resolves from the **root**; `provider.create_scope()` returns a `Scope` with its own `get(name)` (and `dispose()`).
- **Singleton**: built once, the same object from the root and every scope. Its factory always receives the **root** provider as the resolver.
- **Scoped**: built once **per scope**; two scopes get different objects. Asking for it from the root raises `ValueError("scoped service 'NAME' needs a scope")`. Because singletons are built from the root, a singleton that asks for a scoped service gets that same error (no captive dependencies).
- **Transient**: built on every `get`. In a scope its factory receives the scope, from the root it receives the root.
- An unknown name is a `KeyError`.
- **Disposal**: an object with a callable `dispose` attribute, created by a scope (scoped and transient ones), is disposed when `scope.dispose()` runs, **newest first**, each exactly once (calling `dispose()` on the scope again does nothing). Singletons, and transients made at the root, are disposed by `provider.dispose()` the same way. After disposing, `get` raises `RuntimeError("scope disposed")` (scope) or `RuntimeError("provider disposed")` (provider), and `create_scope()` on a disposed provider raises the provider error. Disposing a provider does not dispose scopes.''',
    starter=r'''class Scope:
    ...


class ServiceProvider:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def message(call, *args):
    try:
        call(*args)
    except Exception as error:
        return type(error).__name__ + ": " + str(error)
    return None

events = []

class Thing:
    count = 0
    def __init__(self, name, *parts):
        Thing.count += 1
        self.name, self.parts = name, parts
    def dispose(self):
        events.append("dispose " + self.name)

class Plain:
    pass

sp = ServiceProvider()
assert sp.add_singleton("config", lambda r: Thing("config")) is sp
sp.add_scoped("db", lambda r: Thing("db", r.get("config")))
sp.add_transient("mailer", lambda r: Thing("mailer", r.get("db")))
sp.add_transient("plain", lambda r: Plain())

assert sp.get("config") is sp.get("config")
s1, s2 = sp.create_scope(), sp.create_scope()
assert isinstance(s1, Scope) and s1.get("config") is sp.get("config") and s2.get("config") is sp.get("config")
assert s1.get("db") is s1.get("db") and s1.get("db") is not s2.get("db")
assert s1.get("db").parts[0] is sp.get("config")
assert s1.get("mailer") is not s1.get("mailer")
assert s1.get("mailer").parts[0] is s1.get("db") and s2.get("mailer").parts[0] is s2.get("db")
assert s1.get("mailer").parts[0] is not s2.get("db")

assert message(sp.get, "db") == "ValueError: scoped service 'db' needs a scope"
assert raises(ValueError, sp.get, "mailer") and message(sp.get, "mailer") == "ValueError: scoped service 'db' needs a scope"
assert raises(KeyError, sp.get, "nope") and raises(KeyError, s1.get, "nope")
assert sp.get("plain") is not sp.get("plain")

captive = ServiceProvider()
captive.add_scoped("db", lambda r: Thing("db"))
captive.add_singleton("cache", lambda r: Thing("cache", r.get("db")))
cs = captive.create_scope()
assert message(cs.get, "cache") == "ValueError: scoped service 'db' needs a scope"
assert message(captive.get, "cache") == "ValueError: scoped service 'db' needs a scope"
captive.add_singleton("fine", lambda r: Plain())
assert cs.get("fine") is captive.get("fine")

sp2 = ServiceProvider()
events.clear()
sp2.add_singleton("s", lambda r: Thing("s"))
sp2.add_scoped("a", lambda r: Thing("a"))
sp2.add_scoped("b", lambda r: Thing("b", r.get("a")))
sp2.add_transient("t", lambda r: Thing("t"))
sp2.add_scoped("plain", lambda r: Plain())
sp2.add_scoped("blank", lambda r: object())
sp2.add_scoped("brokendispose", lambda r: type("X", (), {"dispose": 5})())
scope = sp2.create_scope()
scope.get("b")
scope.get("t")
scope.get("plain")
scope.get("blank")
scope.get("brokendispose")
scope.get("a")
scope.get("t")
assert events == []
scope.dispose()
assert events == ["dispose t", "dispose t", "dispose b", "dispose a"]
scope.dispose()
assert len(events) == 4
assert message(scope.get, "a") == "RuntimeError: scope disposed" and message(scope.get, "nope") == "RuntimeError: scope disposed"
other = sp2.create_scope()
other.get("a")
assert events == ["dispose t", "dispose t", "dispose b", "dispose a"]

events.clear()
sp3 = ServiceProvider()
sp3.add_singleton("one", lambda r: Thing("one"))
sp3.add_singleton("two", lambda r: Thing("two", r.get("one")))
sp3.add_transient("rt", lambda r: Thing("rt"))
sp3.add_scoped("sc", lambda r: Thing("sc"))
sp3.get("two")
sp3.get("rt")
live_scope = sp3.create_scope()
live_scope.get("sc")
assert events == []
sp3.dispose()
assert events == ["dispose rt", "dispose two", "dispose one"]
sp3.dispose()
assert len(events) == 3
assert message(sp3.get, "one") == "RuntimeError: provider disposed" and message(sp3.create_scope) == "RuntimeError: provider disposed"
live_scope.dispose()
assert events[-1] == "dispose sc" and len(events) == 4

Thing.count = 0
sp4 = ServiceProvider()
sp4.add_singleton("lazy", lambda r: Thing("lazy"))
assert Thing.count == 0
sp4.get("lazy")
sp4.get("lazy")
sp4.create_scope().get("lazy")
assert Thing.count == 1

dup = ServiceProvider()
dup.add_transient("x", lambda r: 1)
for adder in (dup.add_singleton, dup.add_scoped, dup.add_transient):
    assert raises(ValueError, adder, "x", lambda r: 2)
    assert raises(ValueError, adder, "", lambda r: 2) and raises(ValueError, adder, 5, lambda r: 2) and raises(ValueError, adder, None, lambda r: 2)
    assert raises(TypeError, adder, "y", "factory") and raises(TypeError, adder, "y", None)
assert dup.get("x") == 1 and raises(KeyError, dup.get, "y")''',
    solution=r'''class Scope:
    def __init__(self, provider):
        self._provider = provider
        self._instances = {}
        self._disposables = []
        self._disposed = False

    def get(self, name):
        if self._disposed:
            raise RuntimeError("scope disposed")
        return self._provider._resolve(name, self)

    def dispose(self):
        if self._disposed:
            return
        self._disposed = True
        _dispose_all(self._disposables)


def _track(disposables, obj):
    if callable(getattr(obj, "dispose", None)):
        disposables.append(obj)


def _dispose_all(disposables):
    items = list(reversed(disposables))
    del disposables[:]
    for obj in items:
        obj.dispose()


class ServiceProvider:
    def __init__(self):
        self._registry = {}
        self._singletons = {}
        self._disposables = []
        self._disposed = False

    def _add(self, name, factory, lifetime):
        if type(name) is not str or not name:
            raise ValueError("name must be a non-empty string")
        if not callable(factory):
            raise TypeError("factory must be callable")
        if name in self._registry:
            raise ValueError("already registered: " + name)
        self._registry[name] = (factory, lifetime)
        return self

    def add_singleton(self, name, factory):
        return self._add(name, factory, "singleton")

    def add_scoped(self, name, factory):
        return self._add(name, factory, "scoped")

    def add_transient(self, name, factory):
        return self._add(name, factory, "transient")

    def get(self, name):
        return self._resolve(name, None)

    def create_scope(self):
        if self._disposed:
            raise RuntimeError("provider disposed")
        return Scope(self)

    def dispose(self):
        if self._disposed:
            return
        self._disposed = True
        _dispose_all(self._disposables)

    def _resolve(self, name, scope):
        if scope is None and self._disposed:
            raise RuntimeError("provider disposed")
        if name not in self._registry:
            raise KeyError(name)
        factory, lifetime = self._registry[name]
        if lifetime == "singleton":
            if name not in self._singletons:
                obj = factory(self)
                self._singletons[name] = obj
                _track(self._disposables, obj)
            return self._singletons[name]
        if lifetime == "scoped":
            if scope is None:
                raise ValueError("scoped service '" + name + "' needs a scope")
            if name not in scope._instances:
                obj = factory(scope)
                scope._instances[name] = obj
                _track(scope._disposables, obj)
            return scope._instances[name]
        obj = factory(scope if scope is not None else self)
        _track(scope._disposables if scope is not None else self._disposables, obj)
        return obj''',
    explanation=r'''The three lifetimes are three answers to "how long may this object be shared?". A singleton lives as long as the provider, a scoped service as long as one request, a transient not at all. The rule that catches people is the **captive dependency**: a singleton that holds a scoped service keeps a request's object alive for the life of the process, and shares it between users. The solution trick is small: singletons are built from the **root**, which has no scope, so asking for a scoped service from inside a singleton fails with the same error as asking from the root, and no extra rule is needed.

Disposal follows the same ownership idea: whoever created the object disposes it, newest first (a service may use the ones built before it, so it must go before them). The `_dispose_all` helper empties the list as it goes, which also makes a second `dispose()` harmless. This is the part of a DI container that ASP.NET Core does for you and Python frameworks usually leave to you, which is a good thing to say when asked how the two compare.''',
    hints=[
        r'''Keep one `_resolve(name, scope)` that branches on the lifetime; `scope is None` means "from the root".''',
        r'''Pass the root provider to singleton factories, never the scope, and the scoped check does the rest.''',
        r'''Dispose in reverse creation order and empty the list while doing it.''',
    ],
),
P(
    slug='fw-route-decorator-router', title='Framework Patterns: A Router Built With Decorators', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a router whose route decorator registers handlers, matches {param} segments, prefers static paths, and answers 404 and 405 like a framework.',
    related=[
        {'slug': 'fw-middleware-next-pipeline', 'why': 'The pipeline a router usually sits at the end of.'},
        {'slug': 'lld-request-middleware', 'why': 'Another request-handling shape.'},
    ],
    statement=r'''Write `Router`, the decorator style of Flask and FastAPI.

- `@router.route(path, methods=("GET",))` registers the function and **returns it unchanged**. `path` must be a `str` starting with `/` and with no empty segment (`ValueError`). A segment such as `{id}` is a **parameter**: its name must be letters, digits or `_`, not start with a digit and appear only once in the path (else `ValueError`); every other segment is literal. `methods` is a non-empty list or tuple of `GET`, `POST`, `PUT`, `DELETE` in any case (else `ValueError`). A trailing slash does not matter (`/users/` is `/users`; `/` is the root).
- Registering the same method on the same **shape** twice raises `ValueError("duplicate route: METHOD PATH")` at the `route(...)` call, with the new path written without its trailing slash (shape: `/users/{id}` and `/users/{uid}` are the same shape). One shape can have different methods on different handlers.
- `router.dispatch(method, path)` returns a `(status, body)` tuple. `method` must be a `str` and `path` must start with `/` (`ValueError` otherwise); the method is matched ignoring case, trailing slashes are ignored, and a parameter matches exactly one **non-empty** segment.
  - a match calls the handler with the parameters as keyword arguments, named as in the path, and returns `(200, result)`;
  - when several patterns match the path and allow the method, the **most specific** one wins: at the first segment where they differ, a literal beats a parameter, whatever the registration order;
  - the path matches some pattern but none allows the method: `(405, [...])`, the allowed methods of all matching patterns, sorted, without repeats;
  - nothing matches the path: `(404, "not found")`;
  - a handler that raises `ValueError` gives `(400, str(error))`; any other exception passes through.''',
    starter=r'''class Router:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

r = Router()

@r.route("/")
def home():
    return "home"

@r.route("/users")
def users():
    return "all users"

@r.route("/users/{id}", methods=["GET", "put"])
def user(id):
    return "user " + id

@r.route("/users/me")
def me():
    return "me"

@r.route("/users/{id}/posts/{post}", methods=("GET",))
def post(id, post):
    return id + "/" + post

@r.route("/users/{id}", methods=("DELETE",))
def delete_user(id):
    return "deleted " + id

@r.route("/boom")
def boom():
    raise ValueError("bad input")

@r.route("/crash")
def crash():
    raise KeyError("oops")

@r.route("/a/{x}/c")
def with_c(x):
    return "c " + x

@r.route("/a/b/{y}")
def with_b(y):
    return "b " + y

assert home() == "home" and user("7") == "user 7"
assert r.dispatch("GET", "/") == (200, "home")
assert r.dispatch("get", "/users") == (200, "all users") and r.dispatch("GET", "/users/") == (200, "all users")
assert r.dispatch("GET", "/users/42") == (200, "user 42") and r.dispatch("PUT", "/users/42") == (200, "user 42") and r.dispatch("Put", "/users/42/") == (200, "user 42")
assert r.dispatch("GET", "/users/me") == (200, "me")
assert r.dispatch("DELETE", "/users/me") == (200, "deleted me")
assert r.dispatch("DELETE", "/users/42") == (200, "deleted 42")
assert r.dispatch("GET", "/users/9/posts/abc") == (200, "9/abc")
assert r.dispatch("GET", "/users/9/posts") == (404, "not found")
assert r.dispatch("GET", "/nope") == (404, "not found") and r.dispatch("GET", "/users/1/posts/2/3") == (404, "not found")
assert r.dispatch("GET", "/users//posts/1") == (404, "not found")
assert r.dispatch("POST", "/users") == (405, ["GET"])
assert r.dispatch("POST", "/users/42") == (405, ["DELETE", "GET", "PUT"])
assert r.dispatch("POST", "/users/me") == (405, ["DELETE", "GET", "PUT"])
assert r.dispatch("PUT", "/users/me") == (200, "user me")
assert r.dispatch("POST", "/") == (405, ["GET"])
assert r.dispatch("DELETE", "/users/9/posts/1") == (405, ["GET"])
assert r.dispatch("PATCH", "/users") == (405, ["GET"])
assert r.dispatch("GET", "/boom") == (400, "bad input")
assert raises(KeyError, r.dispatch, "GET", "/crash")
assert r.dispatch("GET", "/a/b/c") == (200, "b c")
assert r.dispatch("GET", "/a/z/c") == (200, "c z")
assert r.dispatch("GET", "/a/b/q") == (200, "b q")
assert raises(ValueError, r.dispatch, "GET", "users") and raises(ValueError, r.dispatch, "GET", "") and raises(ValueError, r.dispatch, "GET", None)
assert raises(ValueError, r.dispatch, None, "/users") and raises(ValueError, r.dispatch, 5, "/users")

r2 = Router()
@r2.route("/x/{a}/{b}")
def first(a, b):
    return a + b
@r2.route("/x/{a}/lit")
def second(a):
    return "lit " + a
@r2.route("/x/lit/{b}")
def third(b):
    return "third " + b
assert r2.dispatch("GET", "/x/lit/lit") == (200, "third lit")
assert r2.dispatch("GET", "/x/q/lit") == (200, "lit q")
assert r2.dispatch("GET", "/x/q/r") == (200, "qr")

r3 = Router()
@r3.route("/p/{id}", methods=["GET"])
def one(id):
    return "one"
@r3.route("/p/{other}", methods=["POST"])
def two(other):
    return "two " + other
assert r3.dispatch("GET", "/p/1") == (200, "one") and r3.dispatch("POST", "/p/1") == (200, "two 1") and r3.dispatch("PUT", "/p/1") == (405, ["GET", "POST"])
for path, methods, text in (("/p/{id}/", ["GET"], "duplicate route: GET /p/{id}"), ("/p/{q}", ["post", "DELETE"], "duplicate route: POST /p/{q}"), ("/p/{zzz}", ["GET"], "duplicate route: GET /p/{zzz}")):
    try:
        r3.route(path, methods)
        raise AssertionError("no error")
    except ValueError as error:
        assert str(error) == text, str(error)
r3.route("/p/{id}", methods=["DELETE"])(lambda id: "gone")
assert r3.dispatch("DELETE", "/p/1") == (200, "gone") and r3.dispatch("PUT", "/p/1") == (405, ["DELETE", "GET", "POST"])

r4 = Router()
@r4.route("/only", methods=["POST"])
def only():
    return "posted"
@r4.route("/swap/{a}/{b}")
def swap(b, a):
    return a + "-" + b
@r4.route("/m/me", methods=["POST"])
def m_me():
    return "post me"
@r4.route("/m/{id}", methods=["GET"])
def m_id(id):
    return "get " + id
assert r4.dispatch("GET", "/only") == (405, ["POST"]) and r4.dispatch("POST", "/only") == (200, "posted")
assert r4.dispatch("GET", "/swap/1/2") == (200, "1-2")
assert r4.dispatch("PUT", "/m/me") == (405, ["GET", "POST"]) and r4.dispatch("GET", "/m/me") == (200, "get me") and r4.dispatch("POST", "/m/me") == (200, "post me")

untouched = Router()
untouched.route("/ghost")
assert untouched.dispatch("GET", "/ghost") == (404, "not found")

for bad_path in ("users", "", "x/y", None, 5, "/a//b", "/a/{x}/{x}"):
    assert raises(ValueError, Router().route, bad_path), bad_path
for bad_name in ("/u/{}", "/u/{1a}", "/u/{a-b}", "/u/{a b}", "/u/{ id }"):
    assert raises(ValueError, Router().route, bad_name), bad_name
for bad_methods in ([], (), ["PATCH"], ["GET", "TRACE"], "GET", {"GET"}, None, [5]):
    assert raises(ValueError, Router().route, "/ok", bad_methods), bad_methods
assert Router().route("/ok", ["get", "Post"])(len) is len
assert Router().dispatch("GET", "/") == (404, "not found")''',
    solution=r'''import re

_METHODS = ("GET", "POST", "PUT", "DELETE")
_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")


def _segments(path):
    if type(path) is not str or not path.startswith("/"):
        raise ValueError("path must start with /")
    trimmed = path.rstrip("/")
    return trimmed.split("/")[1:] if trimmed else []


class Router:
    def __init__(self):
        self._routes = {}

    def route(self, path, methods=("GET",)):
        parts = _segments(path)
        if "" in parts:
            raise ValueError("a path cannot have an empty segment")
        shape, names = [], []
        for part in parts:
            if part.startswith("{") and part.endswith("}"):
                name = part[1:-1]
                if not _NAME.fullmatch(name) or name in names:
                    raise ValueError("bad parameter name: " + part)
                shape.append(None)
                names.append(name)
            else:
                shape.append(part)
        if not isinstance(methods, (list, tuple)) or not methods:
            raise ValueError("methods must be a non-empty list or tuple")
        chosen = []
        for method in methods:
            if type(method) is not str or method.upper() not in _METHODS:
                raise ValueError("unknown method: " + repr(method))
            chosen.append(method.upper())
        key = tuple(shape)
        for method in chosen:
            if method in self._routes.get(key, {}):
                raise ValueError("duplicate route: " + method + " /" + "/".join(parts))

        def register(handler):
            entry = self._routes.setdefault(key, {})
            for method in chosen:
                entry[method] = (handler, names)
            return handler

        return register

    def dispatch(self, method, path):
        if type(method) is not str:
            raise ValueError("method must be a string")
        parts = _segments(path)
        method = method.upper()
        matching = []
        for key in self._routes:
            if len(key) != len(parts):
                continue
            if all((p != "") if k is None else (k == p) for k, p in zip(key, parts)):
                matching.append(key)
        if not matching:
            return 404, "not found"
        allowing = [key for key in matching if method in self._routes[key]]
        if not allowing:
            return 405, sorted({m for key in matching for m in self._routes[key]})
        best = min(allowing, key=lambda key: tuple(1 if k is None else 0 for k in key))
        handler, names = self._routes[best][method]
        values = [p for k, p in zip(best, parts) if k is None]
        try:
            return 200, handler(**dict(zip(names, values)))
        except ValueError as error:
            return 400, str(error)''',
    explanation=r'''A decorator-based router is the **registry pattern** with a nice spelling. `@router.route(...)` does not wrap the function; it records it and hands it back unchanged, which is why `home()` still works as an ordinary function in a unit test. The work is in the table behind it: routes are stored by their **shape** (literal segments and holes), so `/users/{id}` and `/users/{uid}` collide even though the names differ, and each shape holds one handler per method.

Dispatch separates three outcomes that interview answers often blur. No pattern fits the path: `404`. Some pattern fits but not for this method: `405` with the methods that would work, which is the `Allow` header of HTTP. And when several patterns fit, a literal beats a parameter at the first segment where they differ, so `/users/me` is never swallowed by `/users/{id}` just because it was registered second. Mapping `ValueError` to `400` is a policy choice you should name: a framework usually has its own exception class for it.''',
    hints=[
        r'''Store routes as `{shape_tuple: {METHOD: (handler, names)}}` where a parameter is `None` in the tuple.''',
        r'''Rank the matching shapes with a key like `(1 if param else 0, ...)` per segment and take the smallest.''',
        r'''Check duplicates when `route(...)` is called, but add the handler only inside the returned decorator.''',
    ],
),
]
