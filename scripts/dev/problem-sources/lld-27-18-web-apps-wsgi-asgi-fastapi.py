# LLD 27.18 (Web apps: app.run, WSGI, ASGI and FastAPI): a WSGI router called with a plain dict, an ASGI app driven by hand, and a FastAPI-style Depends resolver. No server, no network.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-18-web-apps-wsgi-asgi-fastapi.py
LECTURE = 'lld/27-python-interview/18-web-apps-app-run-wsgi-asgi-and-fastapi/README.md'

PROBLEMS = [
P(
    slug='web-wsgi-router', title='WSGI: A Router You Call with a Dict', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a WSGI application object with a route decorator: match paths with <name> parts, answer 404 and 405 correctly, turn a crashing handler into a 500, and call start_response exactly once.',
    related=[
        {'slug': 'lld-request-middleware', 'why': 'What a framework wraps around the app.'},
        {'slug': 'lld-url-shortener', 'why': 'A small web-style service.'},
    ],
    statement=r'''A WSGI application is a callable `app(environ, start_response)` that returns an iterable of `bytes`. A server calls it for every request; here the tests call it with a dict.

Write `App`.

`@app.route(path, methods=("GET",))` registers a handler and returns the handler unchanged.

- `path` must start with `/`, else `ValueError`. A part written `<name>` matches exactly one non-empty segment (no `/`) and is passed to the handler as the **string** keyword argument `name`. `<name>` must be a valid identifier, else `ValueError`.
- `methods` is a tuple of HTTP methods, each one of `GET`, `POST`, `PUT`, `PATCH`, `DELETE` (upper case), else `ValueError`. Registering the same `(path, method)` twice raises `ValueError`.

`app(environ, start_response)` uses `environ["REQUEST_METHOD"]` and `environ["PATH_INFO"]`:

- Routes are tried in the order they were registered; the first route whose path **and** method match is called as `handler(environ, **params)`. Paths must match exactly (`/a` and `/a/` are different).
- The handler returns a `str` (status 200), or `(status, body)`, or `(status, body, headers)` where `status` is an `int` and `headers` a dict. Anything else (a status that is not an `int`, a body that is not a `str`, headers that are not a dict, or a status that is not a real HTTP status code), or an exception from the handler, produces status 500 with the body `"Internal Server Error"`.
- If some route matches the **path** but none matches the method: status `405 Method Not Allowed` with the header `Allow` listing the allowed methods, sorted and joined with `", "`. If no route matches the path: `404 Not Found`, body `"Not Found"`.
- `start_response(status_line, headers)` is called **exactly once**, before the app returns: `status_line` is like `"200 OK"` (use `http.HTTPStatus(code).phrase`), `headers` a list of `(name, value)` pairs that always contains `Content-Type: text/plain; charset=utf-8` (a handler header may replace it) and `Content-Length` (the number of **bytes** of the body, encoded as UTF-8).
- The app returns `[body_bytes]`.''',
    starter=r'''class App:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def call(app, method, path):
    seen = []
    def start_response(status, headers):
        seen.append((status, headers))
    body = app({"REQUEST_METHOD": method, "PATH_INFO": path}, start_response)
    assert len(seen) == 1, "start_response must be called exactly once"
    status, headers = seen[0]
    return status, dict(headers), b"".join(body), headers

app = App()
@app.route("/")
def index(environ):
    return "home"
@app.route("/users/<user_id>")
def user(environ, user_id):
    return "user " + user_id
@app.route("/users/<user_id>/posts/<post_id>", methods=("GET", "DELETE"))
def post(environ, user_id, post_id):
    return (200, user_id + ":" + post_id)
@app.route("/items", methods=("GET", "POST"))
def items(environ):
    if environ["REQUEST_METHOD"] == "POST":
        return (201, "created", {"Location": "/items/1"})
    return "list"
@app.route("/boom")
def boom(environ):
    raise RuntimeError("secret detail")
@app.route("/weird")
def weird(environ):
    return 42
@app.route("/badstatus")
def badstatus(environ):
    return ("200", "x")
@app.route("/unknownstatus")
def unknownstatus(environ):
    return (999, "x")
@app.route("/badheaders")
def badheaders(environ):
    return (200, "x", [("A", "b")])
@app.route("/len")
def length(environ):
    return (200, "abc", {"Content-Length": "999"})
@app.route("/pt")
def tricky(environ):
    return (200, "caf\u00e9", {"Content-Type": "text/html"})
assert callable(index) and index({}) == "home"
status, headers, body, raw = call(app, "GET", "/")
assert status == "200 OK" and body == b"home"
assert headers["Content-Type"] == "text/plain; charset=utf-8" and headers["Content-Length"] == "4"
assert isinstance(raw, list) and all(type(pair) is tuple for pair in raw)
status, headers, body, raw = call(app, "GET", "/users/42")
assert status == "200 OK" and body == b"user 42"
assert call(app, "GET", "/users/ada")[2] == b"user ada"
assert call(app, "GET", "/users/1/posts/9")[2] == b"1:9"
assert call(app, "DELETE", "/users/1/posts/9")[0] == "200 OK"
status, headers, body, raw = call(app, "POST", "/items")
assert status == "201 Created" and body == b"created" and headers["Location"] == "/items/1"
assert call(app, "GET", "/items")[2] == b"list"
status, headers, body, raw = call(app, "GET", "/nothing")
assert status == "404 Not Found" and body == b"Not Found" and headers["Content-Length"] == "9"
assert call(app, "GET", "/users")[0] == "404 Not Found"
assert call(app, "GET", "/users/")[0] == "404 Not Found"
assert call(app, "GET", "/users/1/")[0] == "404 Not Found"
assert call(app, "GET", "/users/1/posts")[0] == "404 Not Found"
assert call(app, "GET", "/users/1/extra/9")[0] == "404 Not Found"
status, headers, body, raw = call(app, "POST", "/users/1")
assert status == "405 Method Not Allowed" and headers["Allow"] == "GET" and body == b"Method Not Allowed"
for hidden in ("/badstatus", "/unknownstatus", "/badheaders"):
    assert call(app, "GET", hidden)[0] == "500 Internal Server Error", hidden
status, headers, body, raw = call(app, "GET", "/len")
assert body == b"abc" and headers["Content-Length"] == "3" and [name for name, _ in raw].count("Content-Length") == 1
status, headers, body, raw = call(app, "PUT", "/items")
assert status == "405 Method Not Allowed" and headers["Allow"] == "GET, POST"
assert call(app, "POST", "/users/1/posts/2")[1]["Allow"] == "DELETE, GET"
status, headers, body, raw = call(app, "GET", "/boom")
assert status == "500 Internal Server Error" and body == b"Internal Server Error" and b"secret" not in body
status, headers, body, raw = call(app, "GET", "/weird")
assert status == "500 Internal Server Error"
status, headers, body, raw = call(app, "GET", "/pt")
assert body == "caf\u00e9".encode("utf-8") and headers["Content-Length"] == "5" and headers["Content-Type"] == "text/html"
assert [name for name, _ in raw].count("Content-Type") == 1
order = App()
@order.route("/a/<x>")
def first(environ, x):
    return "param " + x
@order.route("/a/fixed")
def second(environ):
    return "fixed"
assert call(order, "GET", "/a/fixed")[2] == b"param fixed"
assert call(order, "GET", "/a/")[0] == "404 Not Found"
empty = App()
assert call(empty, "GET", "/")[0] == "404 Not Found"
def bad_route(path, methods=("GET",)):
    def register():
        bad = App()
        bad.route(path, methods)(lambda environ: "x")
    return register
assert raises(ValueError, bad_route("users"))
assert raises(ValueError, bad_route("/<1bad>"))
assert raises(ValueError, bad_route("/x", ("get",)))
assert raises(ValueError, bad_route("/x", ("FETCH",)))
assert raises(ValueError, bad_route("/x", ("GET", "GET")))
assert raises(ValueError, bad_route("/x", ()))
assert raises(ValueError, bad_route("/x", "GET"))
dup = App()
dup.route("/d")(lambda environ: "1")
assert raises(ValueError, dup.route("/d"), lambda environ: "2")
dup.route("/d", ("POST",))(lambda environ: "3")
assert call(dup, "POST", "/d")[2] == b"3"
assert call(dup, "PUT", "/d")[1]["Allow"] == "GET, POST"''',
    solution=r'''import http

_METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE")


def _status_line(code):
    return f"{code} {http.HTTPStatus(code).phrase}"


class App:
    def __init__(self):
        self.routes = []

    def route(self, path, methods=("GET",)):
        if type(path) is not str or not path.startswith("/"):
            raise ValueError("a path must start with /")
        parts = path.split("/")[1:]
        for part in parts:
            if part.startswith("<") and part.endswith(">") and not part[1:-1].isidentifier():
                raise ValueError("bad parameter name in " + path)
        if type(methods) is not tuple or not methods or any(m not in _METHODS for m in methods) or len(set(methods)) != len(methods):
            raise ValueError("methods must be a tuple of GET, POST, PUT, PATCH, DELETE")

        def register(handler):
            for existing_path, existing_methods, _ in self.routes:
                if existing_path == path and set(existing_methods) & set(methods):
                    raise ValueError("route already registered")
            self.routes.append((path, methods, handler))
            return handler
        return register

    @staticmethod
    def _match(path, request_path):
        pattern = path.split("/")[1:]
        actual = request_path.split("/")[1:]
        if len(pattern) != len(actual):
            return None
        params = {}
        for want, got in zip(pattern, actual):
            if want.startswith("<") and want.endswith(">"):
                if not got:
                    return None
                params[want[1:-1]] = got
            elif want != got:
                return None
        return params

    def __call__(self, environ, start_response):
        method = environ["REQUEST_METHOD"]
        request_path = environ["PATH_INFO"]
        allowed = set()
        chosen = None
        for path, methods, handler in self.routes:
            params = self._match(path, request_path)
            if params is None:
                continue
            allowed.update(methods)
            if chosen is None and method in methods:
                chosen = (handler, params)
        status, body, extra = 404, "Not Found", {}
        if chosen is not None:
            handler, params = chosen
            try:
                status, body, extra = self._normalise(handler(environ, **params))
            except Exception:
                status, body, extra = 500, "Internal Server Error", {}
        elif allowed:
            status, body, extra = 405, "Method Not Allowed", {"Allow": ", ".join(sorted(allowed))}
        payload = body.encode("utf-8")
        headers = {"Content-Type": "text/plain; charset=utf-8"}
        headers.update(extra)
        headers["Content-Length"] = str(len(payload))
        start_response(_status_line(status), list(headers.items()))
        return [payload]

    @staticmethod
    def _normalise(result):
        if type(result) is str:
            return 200, result, {}
        if type(result) is tuple and len(result) in (2, 3):
            status, body = result[0], result[1]
            headers = result[2] if len(result) == 3 else {}
            if type(status) is int and type(body) is str and type(headers) is dict:
                http.HTTPStatus(status)
                return status, body, headers
        raise ValueError("bad handler result")''',
    explanation=r'''WSGI is only a calling convention. The server builds `environ` (a dict) and a `start_response` function, calls your object, and sends what it returns, so a framework is a callable that picks a handler. The three answers every router must get right are in the tests: **404** when the path matches nothing, **405** (with `Allow`) when the path exists but not for that method, and **500** without leaking the exception text. `Content-Length` counts bytes, which is why the accented example is 5 and not 4. This is also why `app.run()` is only a development server: it just calls this object in a loop.''',
    hints=[
        r'''Split the route and the request path on `/`; a `<name>` segment matches any non-empty segment.''',
        r'''Collect the methods of every route whose path matches: if none of them matches the request method, that set is the `Allow` header.''',
        r'''Build the headers in one dict so a handler's `Content-Type` replaces the default, and compute `Content-Length` from the encoded bytes.''',
    ],
),
P(
    slug='web-asgi-echo-app', title='ASGI: An App You Drive By Hand', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write an async ASGI application (scope, receive, send): read a request body that arrives in chunks, answer with the start and body messages, handle disconnects and the lifespan protocol.',
    related=[
        {'slug': 'lld-request-middleware', 'why': 'What wraps an app like this.'},
        {'slug': 'lld-cooperative-event-loop', 'why': 'What runs await underneath.'},
    ],
    statement=r'''An ASGI application is `async def app(scope, receive, send)`. The server passes a `scope` dict, an awaitable `receive()` that returns the next incoming message, and an awaitable `send(message)`.

Write `app`.

**HTTP** (`scope["type"] == "http"`; `scope` also has `"method"` and `"path"`):

- Read the body: call `receive()` until a message has no `more_body` (or `more_body` is false), concatenating the `"body"` bytes of every `{"type": "http.request", ...}` message (`"body"` may be missing). If a `{"type": "http.disconnect"}` message arrives instead, **return at once without sending anything**.
- `GET`, and any method, to `/health`: only `GET` is allowed there. Answer `GET` with status 200 and body `b"ok"` (`content-type: text/plain`); any other method with status 405 and the header `allow: GET`, body `b"method not allowed"`.
- Any other path: if the body is not valid UTF-8, status 400 with body `b"bad body"` (`text/plain`). Otherwise status 200, `content-type: application/json` and a JSON body (from `json.dumps`) with the keys `"method"`, `"path"`, `"length"` (the number of **bytes** of the body) and `"body"` (the decoded text).
- Send exactly two messages: `{"type": "http.response.start", "status": ..., "headers": [(b"name", b"value"), ...]}` with lower-case byte-string header names, including `content-length`, then `{"type": "http.response.body", "body": ...}`.

**Lifespan** (`scope["type"] == "lifespan"`): loop on `receive()`: for `"lifespan.startup"` send `{"type": "lifespan.startup.complete"}`; for `"lifespan.shutdown"` send `{"type": "lifespan.shutdown.complete"}` and return.

Any other scope type raises `ValueError`.''',
    starter=r'''async def app(scope, receive, send):
    ...''',
    tests=r'''import json

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def drive(scope, messages):
    sent = []
    queue = list(messages)
    async def receive():
        return queue.pop(0)
    async def send(message):
        sent.append(message)
    coroutine = app(scope, receive, send)
    try:
        coroutine.send(None)
    except StopIteration:
        pass
    else:
        raise AssertionError("the app waited for something that never arrives")
    return sent, queue

def http(method, path, messages):
    return drive({"type": "http", "method": method, "path": path}, messages)

sent, left = http("POST", "/echo", [{"type": "http.request", "body": b"hello", "more_body": False}])
assert [m["type"] for m in sent] == ["http.response.start", "http.response.body"] and left == []
start, body = sent
assert start["status"] == 200
headers = dict(start["headers"])
assert all(type(k) is bytes and type(v) is bytes for k, v in start["headers"])
assert headers[b"content-type"] == b"application/json" and headers[b"content-length"] == str(len(body["body"])).encode()
assert json.loads(body["body"]) == {"method": "POST", "path": "/echo", "length": 5, "body": "hello"}
sent, left = http("POST", "/chunks", [
    {"type": "http.request", "body": b"he", "more_body": True},
    {"type": "http.request", "body": b"ll", "more_body": True},
    {"type": "http.request", "body": b"o", "more_body": False},
])
assert left == [] and json.loads(sent[1]["body"])["body"] == "hello" and json.loads(sent[1]["body"])["length"] == 5
sent, left = http("GET", "/x", [{"type": "http.request"}])
assert json.loads(sent[1]["body"]) == {"method": "GET", "path": "/x", "length": 0, "body": ""}
sent, left = http("GET", "/x", [{"type": "http.request", "body": b"", "more_body": True}, {"type": "http.request", "body": b"z"}])
assert left == [] and json.loads(sent[1]["body"])["body"] == "z"
sent, left = http("POST", "/u", [{"type": "http.request", "body": "caf\u00e9".encode("utf-8")}])
data = json.loads(sent[1]["body"])
assert data["body"] == "caf\u00e9" and data["length"] == 5
assert dict(sent[0]["headers"])[b"content-length"] == str(len(sent[1]["body"])).encode()
sent, left = http("POST", "/u", [{"type": "http.request", "body": b"\xff\xfe"}])
assert sent[0]["status"] == 400 and sent[1]["body"] == b"bad body" and dict(sent[0]["headers"])[b"content-type"] == b"text/plain"
assert dict(sent[0]["headers"])[b"content-length"] == b"8"
sent, left = http("GET", "/health", [{"type": "http.request"}])
assert sent[0]["status"] == 200 and sent[1]["body"] == b"ok" and dict(sent[0]["headers"])[b"content-type"] == b"text/plain"
assert dict(sent[0]["headers"])[b"content-length"] == b"2"
sent, left = http("POST", "/health", [{"type": "http.request", "body": b"x"}])
assert sent[0]["status"] == 405 and dict(sent[0]["headers"])[b"allow"] == b"GET" and sent[1]["body"] == b"method not allowed" and len(sent) == 2
sent, left = http("GET", "/healthz", [{"type": "http.request"}])
assert json.loads(sent[1]["body"])["path"] == "/healthz" and len(sent) == 2
sent, left = http("GET", "/", [{"type": "http.request"}])
assert json.loads(sent[1]["body"])["path"] == "/"
sent, left = http("POST", "/health", [{"type": "http.request", "body": b"ab", "more_body": True}, {"type": "http.request", "body": b"cd"}])
assert sent[0]["status"] == 405 and left == []
sent, left = http("POST", "/echo", [{"type": "http.request", "body": b"par", "more_body": True}, {"type": "http.disconnect"}])
assert sent == [] and left == []
sent, left = http("POST", "/echo", [{"type": "http.disconnect"}, {"type": "http.request", "body": b"late"}])
assert sent == [] and len(left) == 1
sent, left = drive({"type": "lifespan"}, [{"type": "lifespan.startup"}, {"type": "lifespan.shutdown"}])
assert sent == [{"type": "lifespan.startup.complete"}, {"type": "lifespan.shutdown.complete"}] and left == []
sent, left = drive({"type": "lifespan"}, [{"type": "lifespan.startup"}, {"type": "lifespan.shutdown"}, {"type": "lifespan.startup"}])
assert len(sent) == 2 and len(left) == 1
sent, left = drive({"type": "lifespan"}, [{"type": "lifespan.shutdown"}])
assert sent == [{"type": "lifespan.shutdown.complete"}]
assert raises(ValueError, drive, {"type": "websocket", "path": "/ws"}, [])
assert raises(ValueError, drive, {"type": "other"}, [])''',
    solution=r'''import json


async def _respond(send, status, headers, body):
    headers = list(headers) + [(b"content-length", str(len(body)).encode())]
    await send({"type": "http.response.start", "status": status, "headers": headers})
    await send({"type": "http.response.body", "body": body})


async def app(scope, receive, send):
    kind = scope["type"]
    if kind == "lifespan":
        while True:
            message = await receive()
            if message["type"] == "lifespan.startup":
                await send({"type": "lifespan.startup.complete"})
            elif message["type"] == "lifespan.shutdown":
                await send({"type": "lifespan.shutdown.complete"})
                return
    if kind != "http":
        raise ValueError("unsupported scope type: " + str(kind))
    body = b""
    while True:
        message = await receive()
        if message["type"] == "http.disconnect":
            return
        body += message.get("body", b"")
        if not message.get("more_body", False):
            break
    text_plain = [(b"content-type", b"text/plain")]
    if scope["path"] == "/health":
        if scope["method"] == "GET":
            await _respond(send, 200, text_plain, b"ok")
        else:
            await _respond(send, 405, text_plain + [(b"allow", b"GET")], b"method not allowed")
        return
    try:
        text = body.decode("utf-8")
    except UnicodeDecodeError:
        await _respond(send, 400, text_plain, b"bad body")
        return
    payload = json.dumps({"method": scope["method"], "path": scope["path"], "length": len(body), "body": text}).encode("utf-8")
    await _respond(send, 200, [(b"content-type", b"application/json")], payload)''',
    explanation=r'''ASGI is the async cousin of WSGI: the server calls `app(scope, receive, send)` once per connection, and the app talks to it in messages. Because `receive` and `send` are awaitables, one event loop can serve many connections while this coroutine waits. Here they never really wait, so the test can step the coroutine once with `.send(None)`, which also shows that an `async def` is just a coroutine object until something drives it. Three details are interview material: a request body can arrive in several messages (`more_body`), a client may disconnect half-way (stop quietly), and the lifespan scope is how startup and shutdown hooks reach the app.''',
    hints=[
        r'''Loop on `await receive()`; stop when the message has no `more_body`; return when it is `http.disconnect`.''',
        r'''Write one helper that sends the start message (with `content-length`) and then the body message.''',
        r'''The lifespan scope is a loop that answers startup and shutdown messages until shutdown.''',
    ],
),
P(
    slug='web-depends-resolver', title='FastAPI: A Dependency Resolver (Depends)', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Build the core of FastAPI dependency injection: read a function signature, resolve nested Depends once per request, tear down yield dependencies in reverse, and allow overrides for tests.',
    related=[
        {'slug': 'constructor-injection-billing', 'why': 'Injecting collaborators instead of creating them.'},
        {'slug': 'lld-testable-order-service', 'why': 'Swapping a dependency for a fake.'},
    ],
    statement=r'''FastAPI calls your endpoint after resolving its `Depends(...)` parameters. Write that engine.

`Depends(dependency, use_cache=True)`: `dependency` must be callable, else `TypeError`. It is used as a **default value** in a signature: `def endpoint(db=Depends(get_db)): ...`.

`solve(func, params=None, overrides=None)` calls `func` and returns its result. For every parameter of `func` (use `inspect.signature`):

- default is a `Depends`: resolve it (below) and pass the value;
- otherwise, if the name is in `params` (a dict of request values), pass that value;
- otherwise, if the parameter has a default, leave it out;
- otherwise raise `TypeError` ("missing value for <name>").

Resolving a `Depends` (the same rules apply to the dependency's own parameters, recursively):

- Call the dependency with its own resolved arguments. If it is a **generator function**, the value is its first `yield`.
- **Cache per `solve` call**: the same dependency function used twice (anywhere in the tree) is called **once** and the value is shared, unless that `Depends` has `use_cache=False`, which calls it again each time.
- **Teardown**: after `func` returns or raises, resume every generator dependency (the ones that were started) in **reverse** order of when they were started. A generator that yields a second time raises `RuntimeError`. The exception of `func`, if any, still propagates after the teardown.
- `overrides` is a dict `{original_dependency: replacement}`: wherever `Depends(original)` appears, use the replacement instead (and resolve the replacement's own parameters).
- A dependency that depends on itself, directly or through others, raises `ValueError("circular dependency")`.''',
    starter=r'''class Depends:
    ...


def solve(func, params=None, overrides=None):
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
def get_config():
    log.append("config")
    return {"url": "db://prod"}
def get_db(config=Depends(get_config)):
    log.append("db")
    return "db:" + config["url"]
def get_user(token, db=Depends(get_db)):
    log.append("user")
    return "user-of-" + token + "-on-" + db
def endpoint(user=Depends(get_user), q="all"):
    return (user, q)
assert solve(endpoint, {"token": "t1"}) == ("user-of-t1-on-db:db://prod", "all")
assert log == ["config", "db", "user"]
log.clear()
assert solve(endpoint, {"token": "t2", "q": "x"}) == ("user-of-t2-on-db:db://prod", "x")
def twice(a=Depends(get_db), b=Depends(get_db), c=Depends(get_config)):
    return (a, b, c)
log.clear()
assert solve(twice) == ("db:db://prod", "db:db://prod", {"url": "db://prod"}) and log == ["config", "db"]
def fresh(a=Depends(get_config), b=Depends(get_config, use_cache=False)):
    return a is b
log.clear()
assert solve(fresh) is False and log == ["config", "config"]
log.clear()
solve(twice)
assert log == ["config", "db"]
assert solve(endpoint, {"token": "t", "user": "given"}) == ("user-of-t-on-db:db://prod", "all")
def mixed(a=Depends(get_config, use_cache=False), b=Depends(get_config), c=Depends(get_config)):
    return (a, b, c)
log.clear()
solve(mixed)
assert log == ["config", "config"]
def nothing():
    return "plain"
assert solve(nothing) == "plain"
def with_default(x=5):
    return x
assert solve(with_default) == 5 and solve(with_default, {"x": 6}) == 6
assert solve(with_default, {"unrelated": 1}) == 5
def needs(name):
    return name
assert raises(TypeError, solve, needs)
assert raises(TypeError, solve, endpoint)
assert raises(TypeError, solve, endpoint, {})
events = []
def conn():
    events.append("open conn")
    yield "CONN"
    events.append("close conn")
def session(c=Depends(conn)):
    events.append("open session")
    yield "SESSION(" + c + ")"
    events.append("close session")
def handler(s=Depends(session), c=Depends(conn)):
    events.append("handler")
    return (s, c)
assert solve(handler) == ("SESSION(CONN)", "CONN")
assert events == ["open conn", "open session", "handler", "close session", "close conn"]
events.clear()
def failing(s=Depends(session)):
    events.append("fails")
    raise KeyError("endpoint failed")
try:
    solve(failing)
except KeyError as error:
    assert str(error) == "'endpoint failed'"
else:
    raise AssertionError("the endpoint error must propagate")
assert events == ["open conn", "open session", "fails", "close session", "close conn"]
def bad_dep():
    events.append("bad setup")
    raise ValueError("setup failed")
def uses_bad(c=Depends(conn), b=Depends(bad_dep)):
    return "unreachable"
events.clear()
assert raises(ValueError, solve, uses_bad)
assert events == ["open conn", "bad setup", "close conn"]
def two_yields():
    yield 1
    yield 2
def uses_two(v=Depends(two_yields)):
    return v
assert raises(RuntimeError, solve, uses_two)
def fake_db(config=Depends(get_config)):
    return "fake-db"
log.clear()
assert solve(endpoint, {"token": "t"}, overrides={get_db: fake_db}) == ("user-of-t-on-fake-db", "all")
assert log == ["config", "user"]
def fake_config():
    return {"url": "memory"}
log.clear()
assert solve(endpoint, {"token": "t"}, {get_config: fake_config}) == ("user-of-t-on-db:memory", "all")
assert log == ["db", "user"]
assert solve(endpoint, {"token": "t"}, overrides={}) == ("user-of-t-on-db:db://prod", "all")
def make_cycle():
    def alpha(x=None):
        return 1
    def beta(x=Depends(alpha)):
        return 2
    alpha.__defaults__ = (Depends(beta),)
    return alpha
assert raises(ValueError, solve, make_cycle())
def make_self():
    def me(x=None):
        return 1
    me.__defaults__ = (Depends(me),)
    return me
assert raises(ValueError, solve, make_self())
assert raises(TypeError, Depends, 5)
assert raises(TypeError, Depends, "get_db")
assert raises(TypeError, Depends, None)''',
    solution=r'''import inspect


class Depends:
    def __init__(self, dependency, use_cache=True):
        if not callable(dependency):
            raise TypeError("a dependency must be callable")
        self.dependency = dependency
        self.use_cache = use_cache


def solve(func, params=None, overrides=None):
    params = {} if params is None else params
    overrides = {} if overrides is None else overrides
    cache = {}
    started = []
    stack = []

    def call(fn):
        if fn in stack:
            raise ValueError("circular dependency")
        stack.append(fn)
        try:
            kwargs = {}
            for name, parameter in inspect.signature(fn).parameters.items():
                default = parameter.default
                if isinstance(default, Depends):
                    kwargs[name] = resolve(default)
                elif name in params:
                    kwargs[name] = params[name]
                elif default is inspect.Parameter.empty:
                    raise TypeError("missing value for " + name)
            return fn(**kwargs)
        finally:
            stack.pop()

    def resolve(depends):
        fn = overrides.get(depends.dependency, depends.dependency)
        if depends.use_cache and fn in cache:
            return cache[fn]
        value = call(fn)
        if inspect.isgeneratorfunction(fn):
            generator = value
            value = next(generator)
            started.append(generator)
        if depends.use_cache:
            cache[fn] = value
        return value

    try:
        return call(func)
    finally:
        for generator in reversed(started):
            try:
                next(generator)
            except StopIteration:
                pass
            else:
                raise RuntimeError("a dependency must yield only once")''',
    explanation=r'''FastAPI reads the endpoint's signature, finds the parameters whose default is `Depends(...)`, builds each dependency (recursively, so `get_user` can depend on `get_db`), and only then calls the endpoint. Three behaviours matter in interviews. **Caching**: the same dependency is built once per request, so two parameters get the same connection. **`yield` dependencies** are set up before the endpoint and torn down after it, in reverse order, even if the endpoint fails; that is the context-manager idea applied to requests. **Overrides** are how a test replaces `get_db` with a fake without touching the endpoint, which is the "inject first" rule of the testing lecture.''',
    hints=[
        r'''`inspect.signature(fn).parameters` gives name and default; a default that is a `Depends` is a dependency.''',
        r'''Keep a `cache` dict keyed by the function, and a list of started generators to close in reverse in a `finally`.''',
        r'''Keep a stack of functions being built to spot a cycle.''',
    ],
),
]
