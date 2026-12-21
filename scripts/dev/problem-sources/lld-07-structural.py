# LLD 07 (Structural patterns): three problems on an adapter that translates a vendor SDK, stackable decorators whose order matters, and a composite file tree.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-07-structural.py
LECTURE = 'lld/07-structural-patterns/README.md'

PROBLEMS = [
P(
    slug='payment-adapter', title='Payment Adapter', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write an adapter that lets a checkout call charge(user, cents) while a vendor SDK wants a token and float dollars.',
    related=[
        {'slug': 'retry-logging-decorators', 'why': 'Also about wrapping, but keeping the same interface instead of changing it.'},
        {'slug': 'file-tree-composite', 'why': 'Also about a shared interface, for a tree of parts.'},
    ],
    statement=r'''Your checkout knows one interface, `PaymentGateway.charge(user_id, amount_cents) -> bool`. The vendor SDK is not yours and looks different: `make_transaction(token, dollars) -> str`, and it raises `VendorError` when it fails. Write the **adapter**.

- `PaymentGateway` is an abstract base class with `charge(user_id, amount_cents)`.
- `PaymentError` is the error **your** code raises (a subclass of `Exception`). `VendorError` is provided in the starter: it is the vendor's, and must **not** leak out of the adapter.
- `StripeAdapter(vendor)` is a `PaymentGateway`. `vendor` is the SDK object; `None` raises `ValueError`.
- `charge(user_id, amount_cents)`:
  - `user_id` must be a non-empty string and `amount_cents` a whole number greater than 0 (a `bool` is not a number here), otherwise `ValueError`, and the vendor is **not** called.
  - Calls `vendor.make_transaction("tok_" + user_id, amount_cents / 100)`.
  - Returns `True` when the result is a string starting with `"tx_success"`, otherwise `False` (a declined payment is not an error).
  - If the vendor raises `VendorError`, raise `PaymentError` whose message starts with `vendor failed`. Any other exception passes through untouched.

**Examples**

```python
adapter = StripeAdapter(real_sdk)
adapter.charge("42", 1999)       # calls make_transaction("tok_42", 19.99), returns True
```''',
    starter=r'''from abc import ABC, abstractmethod


class VendorError(Exception):
    pass


class PaymentError(Exception):
    pass


class PaymentGateway(ABC):
    @abstractmethod
    def charge(self, user_id, amount_cents):
        ...


class StripeAdapter(PaymentGateway):
    def __init__(self, vendor):
        ...

    def charge(self, user_id, amount_cents):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class FakeVendor:
    def __init__(self, result="tx_success_99", error=None):
        self.result, self.error, self.calls = result, error, []
    def make_transaction(self, token, dollars):
        self.calls.append((token, dollars))
        if self.error is not None:
            raise self.error
        return self.result

vendor = FakeVendor()
adapter = StripeAdapter(vendor)
assert isinstance(adapter, PaymentGateway)
assert issubclass(PaymentError, Exception) and not issubclass(PaymentError, VendorError)
assert adapter.charge("42", 1999) is True
assert vendor.calls == [("tok_42", 19.99)]
assert adapter.charge("a", 5000) is True and vendor.calls[-1] == ("tok_a", 50.0)
assert adapter.charge("a", 1) is True and vendor.calls[-1] == ("tok_a", 0.01)
assert adapter.charge("a", 250) is True and vendor.calls[-1] == ("tok_a", 2.5)
assert StripeAdapter(FakeVendor("tx_success")).charge("u", 100) is True
assert StripeAdapter(FakeVendor("tx_declined")).charge("u", 100) is False
assert StripeAdapter(FakeVendor("")).charge("u", 100) is False
assert StripeAdapter(FakeVendor(None)).charge("u", 100) is False
assert StripeAdapter(FakeVendor(200)).charge("u", 100) is False
assert StripeAdapter(FakeVendor("ok tx_success")).charge("u", 100) is False
calls_before = len(vendor.calls)
for bad_user in ("", None, 5):
    assert raises(ValueError, adapter.charge, bad_user, 100)
for bad_amount in (0, -5, 1.5, True, "100", None):
    assert raises(ValueError, adapter.charge, "u", bad_amount)
assert len(vendor.calls) == calls_before
assert raises(ValueError, StripeAdapter, None)
broken = StripeAdapter(FakeVendor(error=VendorError("card network down")))
assert raises(PaymentError, broken.charge, "u", 100)
try:
    broken.charge("u", 100)
except PaymentError as e:
    assert str(e).startswith("vendor failed") and "card network down" in str(e)
assert not raises(VendorError, broken.charge, "u", 100)
assert raises(KeyError, StripeAdapter(FakeVendor(error=KeyError("x"))).charge, "u", 100)
assert raises(TimeoutError, StripeAdapter(FakeVendor(error=TimeoutError())).charge, "u", 100)''',
    solution=r'''from abc import ABC, abstractmethod


class VendorError(Exception):
    pass


class PaymentError(Exception):
    pass


class PaymentGateway(ABC):
    @abstractmethod
    def charge(self, user_id, amount_cents):
        ...


class StripeAdapter(PaymentGateway):
    def __init__(self, vendor):
        if vendor is None:
            raise ValueError("a vendor SDK is required")
        self._vendor = vendor

    def charge(self, user_id, amount_cents):
        if type(user_id) is not str or not user_id:
            raise ValueError("user_id must be a non-empty string")
        if type(amount_cents) is not int or amount_cents <= 0:
            raise ValueError("amount_cents must be a whole number greater than 0")
        try:
            result = self._vendor.make_transaction("tok_" + user_id, amount_cents / 100)
        except VendorError as e:
            raise PaymentError("vendor failed: " + str(e)) from None
        return isinstance(result, str) and result.startswith("tx_success")''',
    explanation=r'''The checkout depends on `PaymentGateway`, the interface **your** domain owns. The adapter is the only class that knows the vendor's shape: it builds the token (`"tok_" + user_id`), converts cents to dollars, reads the vendor's string result as a yes or no, and turns the vendor's exception into your own `PaymentError`. Nothing about the SDK reaches the checkout, so replacing Stripe means writing a second adapter, not editing callers (dependency inversion).

Two decisions are the ones to explain. A **decline is not an error**: the vendor answered, so `charge` returns `False`, and `PaymentError` is reserved for "we could not ask". And the inputs are checked **before** the vendor call, so a bad amount never costs a network request. A `bool` is rejected on purpose, because `True` is an `int` in Python and would charge one cent.''',
    hints=[
        r'''The adapter holds the vendor and translates three things: the arguments, the result, and the exception.''',
        r'''Check `user_id` and `amount_cents` first, then call `make_transaction("tok_" + user_id, amount_cents / 100)`.''',
        r'''Catch only `VendorError` and raise `PaymentError("vendor failed: ...")`; let every other exception pass.''',
    ],
),
P(
    slug='retry-logging-decorators', title='Retry and Logging Decorators', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write two decorators around the same Repository interface and see that the order you stack them in changes what is logged.',
    related=[
        {'slug': 'payment-adapter', 'why': 'Also about wrapping, but changing the interface instead of keeping it.'},
        {'slug': 'file-tree-composite', 'why': 'Also about code that treats different objects through one interface.'},
    ],
    statement=r'''Add retries and logging around a repository **without editing it**. Every wrapper has the **same interface** as the thing it wraps and only ever calls **inward**.

- `Repository` is an abstract base class with `get(key)`.
- `DictRepository(data)`: `get(key)` returns `data[key]` and lets `KeyError` pass.
- `LoggingRepository(inner, log)`: `log` is a list. `get(key)` first appends `"get " + key` to the log, then returns `inner.get(key)` (the entry is written even if the call fails). A `None` inner or a `log` that is not a list raises `ValueError`.
- `RetryRepository(inner, attempts)`: `attempts` is a whole number of at least 1 (a `bool` is not a number), otherwise `ValueError`. `get(key)` calls the inner repository up to `attempts` times in total, and **only `ConnectionError` is retried**. When the last attempt also fails, that `ConnectionError` is raised. Any other exception passes through immediately, with no retry. A `None` inner raises `ValueError`.
- Both are `Repository`s, so they can wrap each other in either order.

**Examples**

```python
log = []
repo = RetryRepository(LoggingRepository(flaky, log), 3)     # flaky fails twice, then works
repo.get("a")      # log == ['get a', 'get a', 'get a']   (each attempt is logged)

log = []
repo = LoggingRepository(RetryRepository(flaky2, 3), log)
repo.get("a")      # log == ['get a']                      (one call from outside)
```''',
    starter=r'''from abc import ABC, abstractmethod


class Repository(ABC):
    @abstractmethod
    def get(self, key):
        ...


class DictRepository(Repository):
    def __init__(self, data):
        ...

    def get(self, key):
        ...


class LoggingRepository(Repository):
    def __init__(self, inner, log):
        ...

    def get(self, key):
        ...


class RetryRepository(Repository):
    def __init__(self, inner, attempts):
        ...

    def get(self, key):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Flaky(Repository):
    def __init__(self, fail_times, error=ConnectionError):
        self.fail_times, self.error, self.calls = fail_times, error, 0
    def get(self, key):
        self.calls += 1
        if self.calls <= self.fail_times:
            raise self.error("down")
        return "value-" + key

core = DictRepository({"a": 1, "b": 2})
assert isinstance(core, Repository) and core.get("a") == 1 and raises(KeyError, core.get, "zzz")
log = []
logged = LoggingRepository(core, log)
assert isinstance(logged, Repository) and logged.get("b") == 2 and log == ["get b"]
assert raises(KeyError, logged.get, "q") and log == ["get b", "get q"]
assert raises(ValueError, LoggingRepository, None, []) and raises(ValueError, LoggingRepository, core, None) and raises(ValueError, LoggingRepository, core, "log")
assert raises(ValueError, RetryRepository, None, 3)
for bad in (0, -1, 1.5, True, "3", None):
    assert raises(ValueError, RetryRepository, core, bad)
inner = Flaky(2)
retry = RetryRepository(inner, 3)
assert isinstance(retry, Repository) and retry.get("a") == "value-a" and inner.calls == 3
inner = Flaky(3)
assert raises(ConnectionError, RetryRepository(inner, 3).get, "a") and inner.calls == 3
inner = Flaky(1)
assert raises(ConnectionError, RetryRepository(inner, 1).get, "a") and inner.calls == 1
inner = Flaky(0)
assert RetryRepository(inner, 5).get("k") == "value-k" and inner.calls == 1
inner = Flaky(5, error=ValueError)
assert raises(ValueError, RetryRepository(inner, 3).get, "a") and inner.calls == 1
inner = Flaky(5, error=KeyError)
assert raises(KeyError, RetryRepository(inner, 3).get, "a") and inner.calls == 1
log = []
stack = RetryRepository(LoggingRepository(Flaky(2), log), 3)
assert stack.get("a") == "value-a" and log == ["get a", "get a", "get a"]
log = []
stack = LoggingRepository(RetryRepository(Flaky(2), 3), log)
assert stack.get("a") == "value-a" and log == ["get a"]
log = []
stack = LoggingRepository(RetryRepository(Flaky(9), 3), log)
assert raises(ConnectionError, stack.get, "a") and log == ["get a"]
log = []
stack = RetryRepository(LoggingRepository(Flaky(9), log), 2)
assert raises(ConnectionError, stack.get, "a") and log == ["get a", "get a"]
log = []
deep = LoggingRepository(LoggingRepository(core, log), log)
assert deep.get("a") == 1 and log == ["get a", "get a"]
log1, log2 = [], []
two = LoggingRepository(LoggingRepository(core, log1), log2)
two.get("b")
assert log1 == ["get b"] and log2 == ["get b"]
assert RetryRepository(RetryRepository(Flaky(3), 2), 2).get("x") == "value-x"''',
    solution=r'''from abc import ABC, abstractmethod


class Repository(ABC):
    @abstractmethod
    def get(self, key):
        ...


class DictRepository(Repository):
    def __init__(self, data):
        self._data = data

    def get(self, key):
        return self._data[key]


class LoggingRepository(Repository):
    def __init__(self, inner, log):
        if inner is None:
            raise ValueError("an inner repository is required")
        if not isinstance(log, list):
            raise ValueError("log must be a list")
        self._inner = inner
        self._log = log

    def get(self, key):
        self._log.append("get " + key)
        return self._inner.get(key)


class RetryRepository(Repository):
    def __init__(self, inner, attempts):
        if inner is None:
            raise ValueError("an inner repository is required")
        if type(attempts) is not int or attempts < 1:
            raise ValueError("attempts must be a whole number of at least 1")
        self._inner = inner
        self._attempts = attempts

    def get(self, key):
        for attempt in range(self._attempts):
            try:
                return self._inner.get(key)
            except ConnectionError:
                if attempt == self._attempts - 1:
                    raise''',
    explanation=r'''Both wrappers **are** a `Repository` and **hold** a `Repository`, so they can be stacked in any order and the caller cannot tell. Each one adds exactly one behaviour and only ever calls `self._inner`: that is what keeps a decorator chain from recursing into itself.

The order is the lesson. `Retry(Logging(core))` retries *around* the logger, so the logger sees every attempt (three log lines). `Logging(Retry(core))` logs the one call that came from outside (one line). Neither is wrong; they answer different questions ("how many times did we hit the database?" versus "how many requests did we get?"), so you choose the order on purpose. Retrying only `ConnectionError` matters too: retrying a `KeyError` or a `ValueError` would only repeat a bug that cannot fix itself.''',
    hints=[
        r'''Each wrapper stores `inner` and only ever calls `self._inner.get(key)`.''',
        r'''For the retry, loop `attempts` times and catch only `ConnectionError`; re-raise on the last attempt.''',
        r'''The logger appends before it calls the inner repository, so a failed call is still logged.''',
    ],
),
P(
    slug='file-tree-composite', title='File Tree (Composite)', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write File and Directory that share one interface, so size and file counts work without checking which is which, and cycles are refused.',
    related=[
        {'slug': 'payment-adapter', 'why': 'Also about hiding differences behind one interface.'},
        {'slug': 'retry-logging-decorators', 'why': 'Also about objects that share an interface and hold each other.'},
    ],
    statement=r'''A file and a directory should both answer `size()`, so the client never writes `if isinstance(node, Directory)`. Write the **composite**:

- `Node` is an abstract base class with `name` (a read-only property), `size()`, `count()` (the number of files at or below the node) and `paths()` (a **sorted** list of the `/`-joined paths of every file at or below it, starting with the node's own name).
- `File(name, size_bytes)`: `name` is a non-empty string without `/`, and `size_bytes` a whole number of at least 0 (a `bool` is not a number), otherwise `ValueError`. `size()` is `size_bytes`, `count()` is `1`, `paths()` is `[name]`.
- `Directory(name)`: same name rule. `add(node)` returns the directory so calls chain, and raises `ValueError` when:
  - `node` is not a `Node`,
  - a child with the **same name** is already in this directory,
  - adding it would create a **cycle**: `node` is this directory, or `node` contains this directory somewhere below it.
- `Directory.size()` is the sum of its children's sizes, `count()` the sum of their counts (0 when empty), `paths()` the children's paths with the directory's own name in front, the whole list sorted.

**Examples**

```python
root = Directory("root").add(File("a.txt", 100)).add(Directory("docs").add(File("b.md", 50)))
root.size()      # 150
root.count()     # 2
root.paths()     # ['root/a.txt', 'root/docs/b.md']
```''',
    starter=r'''from abc import ABC, abstractmethod


class Node(ABC):
    @property
    @abstractmethod
    def name(self):
        ...

    @abstractmethod
    def size(self):
        ...

    @abstractmethod
    def count(self):
        ...

    @abstractmethod
    def paths(self):
        ...


class File(Node):
    def __init__(self, name, size_bytes):
        ...


class Directory(Node):
    def __init__(self, name):
        ...

    def add(self, node):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

f = File("a.txt", 100)
assert isinstance(f, Node) and f.name == "a.txt" and f.size() == 100 and f.count() == 1 and f.paths() == ["a.txt"]
assert File("empty", 0).size() == 0
assert raises(AttributeError, setattr, f, "name", "x")
for bad in ("", None, 5, "a/b"):
    assert raises(ValueError, File, bad, 1) and raises(ValueError, Directory, bad)
for bad in (-1, 1.5, True, "5", None):
    assert raises(ValueError, File, "x", bad)
root = Directory("root")
assert isinstance(root, Node) and root.size() == 0 and root.count() == 0 and root.paths() == [] and root.name == "root"
docs = Directory("docs").add(File("b.md", 50)).add(File("c.md", 25))
assert root.add(File("a.txt", 100)) is root
root.add(docs)
assert root.size() == 175 and root.count() == 3
assert root.paths() == ["root/a.txt", "root/docs/b.md", "root/docs/c.md"]
assert docs.size() == 75 and docs.paths() == ["docs/b.md", "docs/c.md"]
deep = Directory("x").add(Directory("y").add(Directory("z").add(File("f", 7))))
assert deep.size() == 7 and deep.count() == 1 and deep.paths() == ["x/y/z/f"]
sorted_dir = Directory("d").add(File("b", 1)).add(File("a", 1)).add(Directory("c").add(File("a", 1)))
assert sorted_dir.paths() == ["d/a", "d/b", "d/c/a"]
assert raises(ValueError, root.add, File("a.txt", 5)) and raises(ValueError, root.add, Directory("docs"))
assert root.size() == 175
assert raises(ValueError, root.add, "not a node") and raises(ValueError, root.add, None)
assert raises(ValueError, root.add, root)
child = Directory("child")
parent = Directory("parent").add(child)
assert raises(ValueError, child.add, parent)
grand = Directory("grand").add(parent)
assert raises(ValueError, child.add, grand) and raises(ValueError, child.add, parent)
assert child.size() == 0 and child.paths() == []
shared = File("s", 3)
one, two = Directory("one").add(shared), Directory("two").add(shared)
assert one.size() == 3 and two.size() == 3
sibling = Directory("sib")
parent.add(sibling)
assert parent.count() == 0
sibling.add(File("z", 1))
assert parent.count() == 1 and parent.size() == 1 and grand.size() == 1
big = Directory("big")
for i in range(50):
    big.add(File("f" + str(i), i))
assert big.size() == sum(range(50)) and big.count() == 50 and len(big.paths()) == 50''',
    solution=r'''from abc import ABC, abstractmethod


def _check_name(name):
    if type(name) is not str or not name or "/" in name:
        raise ValueError("name must be a non-empty string without '/'")
    return name


class Node(ABC):
    @property
    @abstractmethod
    def name(self):
        ...

    @abstractmethod
    def size(self):
        ...

    @abstractmethod
    def count(self):
        ...

    @abstractmethod
    def paths(self):
        ...


class File(Node):
    def __init__(self, name, size_bytes):
        self._name = _check_name(name)
        if type(size_bytes) is not int or size_bytes < 0:
            raise ValueError("size_bytes must be a whole number of at least 0")
        self._size = size_bytes

    @property
    def name(self):
        return self._name

    def size(self):
        return self._size

    def count(self):
        return 1

    def paths(self):
        return [self._name]


class Directory(Node):
    def __init__(self, name):
        self._name = _check_name(name)
        self._children = []

    @property
    def name(self):
        return self._name

    def _contains(self, target):
        for child in self._children:
            if child is target:
                return True
            if isinstance(child, Directory) and child._contains(target):
                return True
        return False

    def add(self, node):
        if not isinstance(node, Node):
            raise ValueError("only a File or Directory can be added")
        if any(child.name == node.name for child in self._children):
            raise ValueError("a child named " + node.name + " already exists")
        if node is self or (isinstance(node, Directory) and node._contains(self)):
            raise ValueError("a directory cannot contain itself")
        self._children.append(node)
        return self

    def size(self):
        return sum(child.size() for child in self._children)

    def count(self):
        return sum(child.count() for child in self._children)

    def paths(self):
        return sorted(self._name + "/" + p for child in self._children for p in child.paths())''',
    explanation=r'''`File` and `Directory` share the `Node` interface, and `Directory` **holds `Node`s**: it never asks "is this a file or a directory?". `size()` on a directory is just the sum of its children's `size()`, and each child decides for itself, so the tree can be any depth with no branching in the client. That is the whole pattern: *the client recurses on the component interface*.

The edge worth saying aloud is the **cycle**. `add` refuses `node is self` and also any `node` that already contains `self` somewhere below it, because `a.add(b)` after `b.add(a)` would make `size()` recurse forever. The check walks the node being added (`node._contains(self)`), which is cheap compared with a stack overflow in production. Duplicate names are refused for the same reason `paths()` must be unambiguous: two children called `a.txt` would make a path point at two files.''',
    hints=[
        r'''Give `Node` the four methods, then let `Directory` call the same method on each child; there is no `isinstance` in `size`, `count` or `paths`.''',
        r'''A cycle exists if the node you add is `self`, or contains `self` anywhere below it. A recursive `_contains(target)` on `Directory` answers that.''',
        r'''`paths()` of a directory is each child's paths with `name + "/"` in front, then sorted.''',
    ],
),
]
