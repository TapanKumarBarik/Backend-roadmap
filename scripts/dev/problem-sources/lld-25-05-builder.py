# LLD 25.5 (Builder): an HTTP request builder with an immutable result, a SQL select builder that keeps values out of the text, and a profile builder that names what is missing.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-05-builder.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/05-builder/README.md'

PROBLEMS = [
P(
    slug='builder-http-request', title='Builder: An HTTP Request That Cannot Change Afterwards', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a request step by step, validate the whole of it in build(), and return an object that no later builder step can affect.',
    related=[
        {'slug': 'lld-config-builder', 'why': 'Also named steps, defaults and validation.'},
        {'slug': 'immutable-client-options', 'why': 'The immutable cousin of a builder.'},
    ],
    statement=r'''Write `RequestBuilder` and the `Request` it builds.

Builder steps (each returns the builder so calls chain; each validates at once and raises `ValueError`):

- `method(m)`: a string; stored in upper case; must be one of `GET`, `POST`, `PUT`, `DELETE`.
- `url(u)`: a string starting with `http://` or `https://` and containing no space.
- `header(name, value)`: two non-empty strings (after `strip()`); the name is lower-cased and stripped; the same name again **replaces** the value.
- `query(name, value)`: two strings (the name non-empty); pairs are kept **in order**, and a name may repeat.
- `body(text)`: a string.

`build()` returns a `Request`:

- `method` and `url` are required: if missing, raise `ValueError("missing: method, url")` listing only the missing names, sorted.
- `GET` and `DELETE` must **not** have a body (`ValueError`).
- `Request` has `method`, `url`, `body` (`None` if not set), `headers` (a **new dict** each time it is read) and `full_url`: the url, then `?` and the query pairs as `name=value` joined by `&`, each name and value percent-encoded with `urllib.parse.quote(text, safe="")`. Without query pairs, `full_url` equals `url`.
- A `Request` cannot be changed (setting an attribute raises `AttributeError`), and later calls on the builder do **not** change a request that was already built.

**Examples**

```python
r = RequestBuilder().method("get").url("https://x.io/a").query("q", "a b").build()
r.full_url      # 'https://x.io/a?q=a%20b'
```''',
    starter=r'''class Request:
    ...


class RequestBuilder:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

r = RequestBuilder().method("get").url("https://x.io/a").query("q", "a b").build()
assert r.method == "GET" and r.url == "https://x.io/a" and r.body is None and r.headers == {} and r.full_url == "https://x.io/a?q=a%20b"
b = RequestBuilder()
assert b.method("post") is b and b.url("http://h") is b and b.header("A", "1") is b and b.query("k", "v") is b and b.body("x") is b
p = RequestBuilder().method("POST").url("http://h.io/x").header(" Content-Type ", "text/plain").header("X-Id", "7").body("hello").build()
assert p.headers == {"content-type": "text/plain", "x-id": "7"} and p.body == "hello" and p.full_url == "http://h.io/x"
assert RequestBuilder().method("PUT").url("http://h").header("a", "1").header("A", "2").build().headers == {"a": "2"}
q = RequestBuilder().method("GET").url("http://h/s").query("tag", "a").query("tag", "b").query("q", "x&y=z")
assert q.build().full_url == "http://h/s?tag=a&tag=b&q=x%26y%3Dz"
assert RequestBuilder().method("GET").url("http://h").query("n", "").build().full_url == "http://h?n="
assert RequestBuilder().method("GET").url("http://h").query("na me", "\u00e9/").build().full_url == "http://h?na%20me=%C3%A9%2F"
h = r.headers
h["x"] = "y"
assert r.headers == {}
assert raises(AttributeError, setattr, r, "method", "POST") and raises(AttributeError, setattr, r, "body", "x") and raises(AttributeError, setattr, r, "extra", 1)
b2 = RequestBuilder().method("POST").url("http://h").header("a", "1")
first = b2.build()
b2.header("a", "2").header("b", "3").body("late").url("http://other")
assert first.headers == {"a": "1"} and first.body is None and first.url == "http://h"
second = b2.build()
assert second is not first and second.headers == {"a": "2", "b": "3"} and second.url == "http://other"
for call, msg in ((lambda: RequestBuilder().build(), "missing: method, url"), (lambda: RequestBuilder().url("http://h").build(), "missing: method"), (lambda: RequestBuilder().method("GET").build(), "missing: url")):
    try:
        call()
        raise AssertionError("no error")
    except ValueError as error:
        assert str(error) == msg, str(error)
assert raises(ValueError, RequestBuilder().method("GET").url("http://h").body("x").build) and raises(ValueError, RequestBuilder().method("DELETE").url("http://h").body("x").build)
assert RequestBuilder().method("DELETE").url("http://h").build().body is None
assert raises(ValueError, RequestBuilder().method("GET").url("http://h").body("").build)
assert RequestBuilder().method("POST").url("http://h").body("").build().body == ""
for bad in ("PATCH", "", "get it", 5, None):
    assert raises(ValueError, RequestBuilder().method, bad), bad
for bad in ("ftp://h", "h.io", "http://a b", "", 5, None, "HTTP://h"):
    assert raises(ValueError, RequestBuilder().url, bad), bad
for bad in (("", "v"), ("  ", "v"), ("n", ""), ("n", "  "), (5, "v"), ("n", 5), (None, None)):
    assert raises(ValueError, RequestBuilder().header, *bad), bad
for bad in (("", "v"), (5, "v"), ("n", 5), ("n", None)):
    assert raises(ValueError, RequestBuilder().query, *bad), bad
assert raises(ValueError, RequestBuilder().body, 5) and raises(ValueError, RequestBuilder().body, None)''',
    solution=r'''from urllib.parse import quote


class Request:
    __slots__ = ("_method", "_url", "_body", "_headers", "_full_url")

    def __init__(self, method, url, body, headers, full_url):
        for name, value in (("_method", method), ("_url", url), ("_body", body), ("_headers", dict(headers)), ("_full_url", full_url)):
            object.__setattr__(self, name, value)

    def __setattr__(self, name, value):
        raise AttributeError("a Request cannot be changed")

    @property
    def method(self):
        return self._method

    @property
    def url(self):
        return self._url

    @property
    def body(self):
        return self._body

    @property
    def headers(self):
        return dict(self._headers)

    @property
    def full_url(self):
        return self._full_url


class RequestBuilder:
    def __init__(self):
        self._method = None
        self._url = None
        self._body = None
        self._headers = {}
        self._query = []

    def method(self, m):
        if type(m) is not str or m.upper() not in ("GET", "POST", "PUT", "DELETE"):
            raise ValueError("method must be GET, POST, PUT or DELETE")
        self._method = m.upper()
        return self

    def url(self, u):
        if type(u) is not str or not u.startswith(("http://", "https://")) or " " in u:
            raise ValueError("url must start with http:// or https:// and have no spaces")
        self._url = u
        return self

    def header(self, name, value):
        if type(name) is not str or type(value) is not str or not name.strip() or not value.strip():
            raise ValueError("a header needs a name and a value")
        self._headers[name.strip().lower()] = value
        return self

    def query(self, name, value):
        if type(name) is not str or type(value) is not str or not name:
            raise ValueError("a query pair needs a name and a string value")
        self._query.append((name, value))
        return self

    def body(self, text):
        if type(text) is not str:
            raise ValueError("body must be a string")
        self._body = text
        return self

    def build(self):
        missing = [name for name, value in (("method", self._method), ("url", self._url)) if value is None]
        if missing:
            raise ValueError("missing: " + ", ".join(missing))
        if self._body is not None and self._method in ("GET", "DELETE"):
            raise ValueError("GET and DELETE cannot have a body")
        full_url = self._url
        if self._query:
            full_url += "?" + "&".join(quote(n, safe="") + "=" + quote(v, safe="") for n, v in self._query)
        return Request(self._method, self._url, self._body, self._headers, full_url)''',
    explanation=r'''A builder earns its place when an object has many optional parts and rules that span several of them. Each step validates **immediately**, so the error points at the line that was wrong; the rules that need more than one part (a required method and url, no body on a GET) can only be checked in `build()`, and that is also where the missing names are collected into one message.

The result is deliberately a different class from the builder: `Request` copies the header dict on the way in and out, and has no setters, so the builder can be reused (`second` above) without ever reaching back into something already handed out. Chaining by `return self` is just style; the pattern is the separate builder and the finished, validated product.''',
    hints=[
        r'''Keep the query as a list of pairs so names can repeat and order is kept.''',
        r'''Collect the missing required names in a list and raise one `ValueError` after the loop.''',
        r'''Give `Request` read-only properties and copy the headers when you build it.''',
    ],
),
P(
    slug='builder-sql-select', title='Builder: A SELECT That Keeps Values Out of the Text', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Build a SQL SELECT from steps, check identifiers, and send every value as a parameter instead of pasting it into the text.',
    related=[
        {'slug': 'lld-config-builder', 'why': 'Also named steps with validation.'},
        {'slug': 'notification-builder', 'why': 'Also chained construction.'},
    ],
    statement=r'''Write `SelectBuilder`, a query builder whose result is `(sql, params)`.

Steps (each returns the builder; invalid input raises `ValueError`):

- `select(*cols)`: at least one column; each is `"*"` or an identifier. Several calls **add** columns.
- `table(name)`: an identifier; a later call replaces it.
- `where(condition, *params)`: `condition` is a non-empty string that must **not** contain `'`, `"`, `;` or `--` (values belong in params); the number of `?` in it must equal `len(params)`. Calls add conditions.
- `order_by(col, descending=False)`: `col` an identifier; calls add terms in order.
- `limit(n)`: an `int` that is at least 0 (not `bool`); a later call replaces it.

An **identifier** is letters, digits and underscores, not starting with a digit, optionally with one dotted part: `users`, `u.name`, `_x1`.

`build()` returns `(sql, params)`:

`SELECT a, b FROM t WHERE (c1) AND (c2) ORDER BY a ASC, b DESC LIMIT 5`

where `WHERE`, `ORDER BY` and `LIMIT` appear only if used, and `params` is a tuple of all where-parameters in order. If `select` or `table` was never called, raise `ValueError("missing: select, table")` (only the missing ones, in that order).

**Examples**

```python
SelectBuilder().select("id", "name").table("users").where("age > ?", 18).order_by("name").limit(5).build()
# ('SELECT id, name FROM users WHERE (age > ?) ORDER BY name ASC LIMIT 5', (18,))
```''',
    starter=r'''class SelectBuilder:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

q = SelectBuilder().select("id", "name").table("users").where("age > ?", 18).order_by("name").limit(5).build()
assert q == ("SELECT id, name FROM users WHERE (age > ?) ORDER BY name ASC LIMIT 5", (18,))
assert SelectBuilder().select("*").table("t").build() == ("SELECT * FROM t", ())
assert SelectBuilder().select("a").select("b", "c").table("t").build()[0] == "SELECT a, b, c FROM t"
assert SelectBuilder().select("a").table("t1").table("t2").build()[0] == "SELECT a FROM t2"
b = SelectBuilder()
assert b.select("a") is b and b.table("t") is b and b.where("x = ?", 1) is b and b.order_by("a") is b and b.limit(1) is b
w = SelectBuilder().select("a").table("t").where("x = ?", 1).where("y BETWEEN ? AND ?", 2, 3).where("z IS NULL").build()
assert w == ("SELECT a FROM t WHERE (x = ?) AND (y BETWEEN ? AND ?) AND (z IS NULL)", (1, 2, 3))
assert SelectBuilder().select("a").table("t").order_by("a").order_by("b", True).order_by("c", descending=False).build()[0] == "SELECT a FROM t ORDER BY a ASC, b DESC, c ASC"
assert SelectBuilder().select("a").table("t").limit(0).build()[0] == "SELECT a FROM t LIMIT 0"
assert SelectBuilder().select("a").table("t").limit(5).limit(7).build()[0] == "SELECT a FROM t LIMIT 7"
assert SelectBuilder().select("u.name", "_x1").table("db.users").build()[0] == "SELECT u.name, _x1 FROM db.users"
full = SelectBuilder().select("a").table("t").where("a = ?", "x").order_by("a", True).limit(2).build()
assert full[0] == "SELECT a FROM t WHERE (a = ?) ORDER BY a DESC LIMIT 2" and full[1] == ("x",) and type(full[1]) is tuple
assert SelectBuilder().select("a").table("t").where("a = ?", None).build()[1] == (None,)
for call, msg in ((lambda: SelectBuilder().build(), "missing: select, table"), (lambda: SelectBuilder().select("a").build(), "missing: table"), (lambda: SelectBuilder().table("t").build(), "missing: select")):
    try:
        call()
        raise AssertionError("no error")
    except ValueError as error:
        assert str(error) == msg, str(error)
for bad in ("", "1a", "a b", "a;b", "a-b", "a.b.c", "a.", ".a", "*x", 5, None, "a'b", "a,b"):
    assert raises(ValueError, SelectBuilder().table, bad), bad
    assert raises(ValueError, SelectBuilder().order_by, bad), bad
    if bad != "*x":
        assert raises(ValueError, SelectBuilder().select, bad), bad
assert raises(ValueError, SelectBuilder().select) and raises(ValueError, SelectBuilder().select, "a", "b c")
for bad in ("", "  ", 5, None, "x = 'a'", 'x = "a"', "x = 1; DROP", "x = 1 -- c"):
    assert raises(ValueError, SelectBuilder().where, bad), bad
assert raises(ValueError, SelectBuilder().where, "x = ?") and raises(ValueError, SelectBuilder().where, "x = 1", 1) and raises(ValueError, SelectBuilder().where, "x = ? AND y = ?", 1) and raises(ValueError, SelectBuilder().where, "x = ?", 1, 2)
for bad in (-1, 1.5, "3", None, True):
    assert raises(ValueError, SelectBuilder().limit, bad), bad
assert raises(ValueError, SelectBuilder().order_by, "a'", True)
base = SelectBuilder().select("a").table("t")
one = base.build()
base.where("x = ?", 1)
assert one == ("SELECT a FROM t", ()) and base.build()[0] == "SELECT a FROM t WHERE (x = ?)"
evil = SelectBuilder().select("a").table("t").where("name = ?", "x'; DROP TABLE t; --").build()
assert evil == ("SELECT a FROM t WHERE (name = ?)", ("x'; DROP TABLE t; --",))''',
    solution=r'''import re

_IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?")


def _ident(name):
    if type(name) is not str or not _IDENT.fullmatch(name):
        raise ValueError("not a valid identifier")
    return name


class SelectBuilder:
    def __init__(self):
        self._cols = []
        self._table = None
        self._where = []
        self._params = []
        self._order = []
        self._limit = None

    def select(self, *cols):
        if not cols:
            raise ValueError("select needs at least one column")
        checked = [col if col == "*" else _ident(col) for col in cols]
        self._cols.extend(checked)
        return self

    def table(self, name):
        self._table = _ident(name)
        return self

    def where(self, condition, *params):
        if type(condition) is not str or not condition.strip():
            raise ValueError("condition must be a non-empty string")
        if any(bad in condition for bad in ("'", '"', ";", "--")):
            raise ValueError("put values in params, not in the condition")
        if condition.count("?") != len(params):
            raise ValueError("the number of ? must match the number of params")
        self._where.append(condition)
        self._params.extend(params)
        return self

    def order_by(self, col, descending=False):
        self._order.append(_ident(col) + (" DESC" if descending else " ASC"))
        return self

    def limit(self, n):
        if type(n) is not int or n < 0:
            raise ValueError("limit must be an int that is not negative")
        self._limit = n
        return self

    def build(self):
        missing = [name for name, value in (("select", self._cols), ("table", self._table)) if not value]
        if missing:
            raise ValueError("missing: " + ", ".join(missing))
        sql = "SELECT " + ", ".join(self._cols) + " FROM " + self._table
        if self._where:
            sql += " WHERE " + " AND ".join("(" + c + ")" for c in self._where)
        if self._order:
            sql += " ORDER BY " + ", ".join(self._order)
        if self._limit is not None:
            sql += " LIMIT " + str(self._limit)
        return sql, tuple(self._params)''',
    explanation=r'''The builder's job here is to make the **safe way the only way**. Identifiers (which cannot be sent as parameters) are checked against a strict pattern; values travel in a separate `params` tuple and never touch the SQL text, so the last test's `'; DROP TABLE t; --` is just data. The `?` count check catches the classic mistake of passing the wrong number of values before the database does.

Order matters too: the SQL is assembled in the fixed clause order whatever order the steps were called, which is exactly what a positional constructor with eight arguments cannot give you. The trade-off to name: this builder knows one tiny dialect, so a real query builder or ORM earns its keep once joins and subqueries appear.''',
    hints=[
        r'''Check identifiers with `re.fullmatch` and keep one helper for table, columns and order terms.''',
        r'''Reject `'`, `"`, `;` and `--` in conditions, and compare `condition.count("?")` with `len(params)`.''',
        r'''Assemble the string in fixed clause order, adding `WHERE`, `ORDER BY` and `LIMIT` only when used.''',
    ],
),
P(
    slug='builder-profile-missing-fields', title='Builder: Say Exactly What Is Missing', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a profile from optional and required steps, report every missing required field at once, and start a new builder from an existing profile.',
    related=[
        {'slug': 'immutable-client-options', 'why': 'Also copy-with-change.'},
        {'slug': 'strict-percentage', 'why': 'Also validates every value.'},
    ],
    statement=r'''Write `ProfileBuilder` and `Profile`.

Steps (each returns the builder; invalid input raises `ValueError` immediately):

- `name(text)`: a non-empty string after `strip()`; stored stripped. **Required.**
- `age(n)`: an `int` from 0 to 150 (not `bool`). **Required.**
- `email(text)`: a string with exactly one `@` that has text on both sides, no spaces. Optional.
- `add_tag(tag)`: a non-empty string after `strip()`, lower-cased and stripped; a tag already added is ignored (no duplicate). Optional.

`build()` returns a `Profile`; if required fields are missing it raises `ValueError` with the message `missing: ` followed by **all** missing names, sorted and joined with `", "` (for example `missing: age, name`).

`Profile` is immutable (setting an attribute raises `AttributeError`) with `name`, `age`, `email` (`None` if unset), `tags` (a tuple, in the order added) and `as_dict()` returning `{"name", "age", "email", "tags"}` (tags as a list).

`ProfileBuilder.from_profile(profile)` returns a new builder pre-filled from a `Profile`, so it can be changed and rebuilt without touching the original; anything other than a `Profile` raises `ValueError`.

**Examples**

```python
ProfileBuilder().name(" Ann ").age(30).add_tag("Dev").build().as_dict()
# {'name': 'Ann', 'age': 30, 'email': None, 'tags': ['dev']}
ProfileBuilder().build()    # ValueError: missing: age, name
```''',
    starter=r'''class Profile:
    ...


class ProfileBuilder:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

p = ProfileBuilder().name(" Ann ").age(30).add_tag("Dev").build()
assert p.as_dict() == {"name": "Ann", "age": 30, "email": None, "tags": ["dev"]}
assert p.name == "Ann" and p.age == 30 and p.email is None and p.tags == ("dev",) and type(p.tags) is tuple
b = ProfileBuilder()
assert b.name("x") is b and b.age(1) is b and b.email("a@b.c") is b and b.add_tag("t") is b
for call, msg in ((lambda: ProfileBuilder().build(), "missing: age, name"), (lambda: ProfileBuilder().name("a").build(), "missing: age"), (lambda: ProfileBuilder().age(3).build(), "missing: name")):
    try:
        call()
        raise AssertionError("no error")
    except ValueError as error:
        assert str(error) == msg, str(error)
assert ProfileBuilder().name("a").age(0).build().age == 0 and ProfileBuilder().name("a").age(150).build().age == 150
full = ProfileBuilder().name("Bo").age(41).email("bo@x.io").add_tag("A").add_tag(" b ").add_tag("a").add_tag("B").build()
assert full.email == "bo@x.io" and full.tags == ("a", "b") and full.as_dict() == {"name": "Bo", "age": 41, "email": "bo@x.io", "tags": ["a", "b"]}
d = full.as_dict()
d["tags"].append("z")
assert full.tags == ("a", "b") and full.as_dict()["tags"] == ["a", "b"]
assert raises(AttributeError, setattr, full, "name", "x") and raises(AttributeError, setattr, full, "tags", ()) and raises(AttributeError, setattr, full, "extra", 1)
assert ProfileBuilder().name("a").age(1).name("b").age(2).build().as_dict()["name"] == "b"
assert ProfileBuilder().name("a").age(1).email("p@q.r").email("s@t.u").build().email == "s@t.u"
for bad in ("", "   ", 5, None, ["a"]):
    assert raises(ValueError, ProfileBuilder().name, bad), bad
    assert raises(ValueError, ProfileBuilder().add_tag, bad), bad
for bad in (-1, 151, 1.5, "30", None, True, False):
    assert raises(ValueError, ProfileBuilder().age, bad), bad
for bad in ("", "a", "@b", "a@", "a@@b", "a@b@c", "a b@c", "a@b c", 5, None):
    assert raises(ValueError, ProfileBuilder().email, bad), bad
base = ProfileBuilder().name("Cy").age(20).email("cy@x.io").add_tag("one").build()
copy = ProfileBuilder.from_profile(base).age(21).add_tag("two").build()
assert copy.as_dict() == {"name": "Cy", "age": 21, "email": "cy@x.io", "tags": ["one", "two"]}
assert base.as_dict() == {"name": "Cy", "age": 20, "email": "cy@x.io", "tags": ["one"]}
again = ProfileBuilder.from_profile(base).build()
assert again is not base and again.as_dict() == base.as_dict()
nb = ProfileBuilder.from_profile(base)
nb.add_tag("three")
assert base.tags == ("one",) and ProfileBuilder.from_profile(base).build().tags == ("one",)
for bad in (None, {}, "Cy", 5):
    assert raises(ValueError, ProfileBuilder.from_profile, bad), bad
shared = ProfileBuilder().name("S").age(5)
first = shared.build()
shared.add_tag("late").name("T")
assert first.tags == () and first.name == "S" and shared.build().name == "T" and shared.build().tags == ("late",)
assert ProfileBuilder().name("a").age(1).build().tags == ()
assert ProfileBuilder().name("a").age(1).add_tag("z").add_tag("m").add_tag("a").build().tags == ("z", "m", "a")
assert ProfileBuilder().name("\u00e9").age(1).build().name == "\u00e9"''',
    solution=r'''class Profile:
    __slots__ = ("_name", "_age", "_email", "_tags")

    def __init__(self, name, age, email, tags):
        object.__setattr__(self, "_name", name)
        object.__setattr__(self, "_age", age)
        object.__setattr__(self, "_email", email)
        object.__setattr__(self, "_tags", tuple(tags))

    def __setattr__(self, name, value):
        raise AttributeError("a Profile cannot be changed")

    @property
    def name(self):
        return self._name

    @property
    def age(self):
        return self._age

    @property
    def email(self):
        return self._email

    @property
    def tags(self):
        return self._tags

    def as_dict(self):
        return {"name": self._name, "age": self._age, "email": self._email, "tags": list(self._tags)}


class ProfileBuilder:
    def __init__(self):
        self._name = None
        self._age = None
        self._email = None
        self._tags = []

    @classmethod
    def from_profile(cls, profile):
        if not isinstance(profile, Profile):
            raise ValueError("from_profile needs a Profile")
        builder = cls()
        builder._name = profile.name
        builder._age = profile.age
        builder._email = profile.email
        builder._tags = list(profile.tags)
        return builder

    def name(self, text):
        if type(text) is not str or not text.strip():
            raise ValueError("name must be a non-empty string")
        self._name = text.strip()
        return self

    def age(self, n):
        if type(n) is not int or not 0 <= n <= 150:
            raise ValueError("age must be an int from 0 to 150")
        self._age = n
        return self

    def email(self, text):
        if type(text) is not str or " " in text or text.count("@") != 1:
            raise ValueError("not a valid email address")
        local, domain = text.split("@")
        if not local or not domain:
            raise ValueError("not a valid email address")
        self._email = text
        return self

    def add_tag(self, tag):
        if type(tag) is not str or not tag.strip():
            raise ValueError("a tag must be a non-empty string")
        tag = tag.strip().lower()
        if tag not in self._tags:
            self._tags.append(tag)
        return self

    def build(self):
        missing = [field for field, value in (("age", self._age), ("name", self._name)) if value is None]
        if missing:
            raise ValueError("missing: " + ", ".join(missing))
        return Profile(self._name, self._age, self._email, self._tags)''',
    explanation=r'''Collecting **all** missing fields into one message is the builder's advantage over a constructor: a constructor stops at the first missing argument, and the user fixes one problem per attempt. Required checks live in `build()` because only there are all the steps known; each step still validates its own value at once so the stack trace points at the bad line.

`from_profile` is the builder's answer to "change one field of an immutable object": it starts a **new** builder from the old value and copies the tag list, so `copy` and `base` can never share state (the test appends to the new builder and checks the original). That gives you the safety of an immutable object with the convenience of step-by-step construction.''',
    hints=[
        r'''Keep tags in a list for order and check `tag not in list` to ignore duplicates.''',
        r'''Collect the missing required names in sorted order and raise once.''',
        r'''In `from_profile`, copy the tags with `list(...)` so the two never share a list.''',
    ],
),
]
