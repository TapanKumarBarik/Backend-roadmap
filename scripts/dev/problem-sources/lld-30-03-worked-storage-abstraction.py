# LLD 30.3 (Worked storage abstraction): the abstract store with a template method and a fake, a harness that tests whether any store keeps the contract, and a wrapper that adds namespaces without changing the contract.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-30-03-worked-storage-abstraction.py
LECTURE = 'lld/30-oop-pillar-2-abstraction/03-worked-storage-abstraction/README.md'

PROBLEMS = [
P(
    slug='abs-blobstore-template', title='Storage Abstraction: A BlobStore With a Template Method and a Fake', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='An abstract store validates every key and value once, then calls three abstract steps; an in-memory fake implements them; the caller code only ever knows the abstract type.',
    related=[
        {'slug': 'gateway-contract-check', 'why': 'Checking that every implementation obeys one contract.'},
        {'slug': 'lld-repository-cache-proxy', 'why': 'A cache that wraps a store and keeps its contract.'},
    ],
    statement=r'''Write the abstract class `BlobStore` (use `ABC`), the fake `InMemoryStore`, and two functions that know only the abstract type.

`BlobStore` has three **abstract** steps: `_write(key, data)`, `_read(key)` (returns the bytes, raises `KeyError` for an unknown key) and `_remove(key)` (raises `KeyError` for an unknown key). It cannot be created, and neither can a subclass missing one of them. Its public methods are **concrete** and form the template:

- `save(key, data)` validates, then calls `_write`, then returns `key` (the handle). `load(key)` validates the key, then returns `_read(key)`. `delete(key)` validates the key, then calls `_remove(key)` and returns `None`. `exists(key)` validates the key and returns `True` or `False` (a `KeyError` from `_read` means `False`).
- A key must be a `str` that is not blank and has at most 100 characters (else `ValueError`). `data` must be `bytes` (else `TypeError`; a `str` or `bytearray` is **not** accepted). **Validation happens first**: when it fails, none of the abstract steps is called.

`InMemoryStore()` is the fake for tests: it implements the three steps with a dict. Its read-only property `size` is the number of stored keys.

The caller code:

- `archive_report(store, title, text)`: `store` must be a `BlobStore` (`TypeError`); `title` a non-blank `str` and `text` a `str` (`ValueError` / `TypeError`). The key is the title in lower case with the words joined by `-`, then `.txt` (`"Q3  Sales Report"` gives `"q3-sales-report.txt"`). The text is saved as UTF-8 bytes. It returns the handle from `save`.
- `read_report(store, key)`: `store` must be a `BlobStore` (`TypeError`); it loads the key and returns the text decoded from UTF-8.

**Examples**

```python
store = InMemoryStore()
handle = archive_report(store, "Q3 Sales", "ok")   # 'q3-sales.txt'
read_report(store, handle)                        # 'ok'
```''',
    starter=r'''from abc import ABC, abstractmethod


class BlobStore(ABC):
    ...


class InMemoryStore(BlobStore):
    ...


def archive_report(store, title, text):
    ...


def read_report(store, key):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, BlobStore)
class NoRemove(BlobStore):
    def _write(self, key, data): pass
    def _read(self, key): return b""
class NoRead(BlobStore):
    def _write(self, key, data): pass
    def _remove(self, key): pass
class NoWrite(BlobStore):
    def _read(self, key): return b""
    def _remove(self, key): pass
assert raises(TypeError, NoRemove) and raises(TypeError, NoRead) and raises(TypeError, NoWrite)

class Spy(InMemoryStore):
    def __init__(self):
        super().__init__()
        self.calls = []
    def _write(self, key, data):
        self.calls.append(("write", key))
        super()._write(key, data)
    def _read(self, key):
        self.calls.append(("read", key))
        return super()._read(key)
    def _remove(self, key):
        self.calls.append(("remove", key))
        super()._remove(key)

s = Spy()
assert isinstance(s, BlobStore) and s.size == 0
assert s.save("k", b"v") == "k" and s.load("k") == b"v" and s.size == 1
assert s.calls == [("write", "k"), ("read", "k")]
assert s.save("k", b"w") == "k" and s.load("k") == b"w" and s.size == 1
s.save("A", b"upper")
s.save("a", b"lower")
assert s.load("A") == b"upper" and s.load("a") == b"lower" and s.size == 3
assert s.save(" spaced ", b"x") == " spaced " and s.load(" spaced ") == b"x"
assert s.save("x" * 100, b"") == "x" * 100 and s.load("x" * 100) == b""
assert s.exists("k") is True and s.exists("zzz") is False and s.exists(" spaced ") is True
assert s.size == 5
assert s.delete("k") is None and s.exists("k") is False and s.size == 4
assert raises(KeyError, s.load, "k") and raises(KeyError, s.delete, "k") and raises(KeyError, s.load, "never") and raises(KeyError, s.delete, "never")
fresh = Spy()
for bad in ("", "   ", "\t\n", 5, None, b"k", ["k"], "x" * 101):
    for call in (lambda k: fresh.save(k, b"v"), fresh.load, fresh.delete, fresh.exists):
        assert raises(ValueError, call, bad), bad
assert fresh.calls == [] and fresh.size == 0
for bad in ("text", bytearray(b"x"), None, 5, [1], memoryview(b"x")):
    assert raises(TypeError, fresh.save, "k", bad), bad
assert fresh.calls == [] and fresh.size == 0
assert fresh.save("ok", b"") == "ok" and fresh.calls == [("write", "ok")]
class Sub(bytes):
    pass
assert fresh.save("sub", Sub(b"z")) == "sub"
store = InMemoryStore()
assert archive_report(store, "Q3  Sales Report", "numbers") == "q3-sales-report.txt"
assert read_report(store, "q3-sales-report.txt") == "numbers" and store.size == 1
assert archive_report(store, "  Annual\tReview  ", "x") == "annual-review.txt" and archive_report(store, "Report", "") == "report.txt"
assert read_report(store, "report.txt") == "" and archive_report(store, "Caf\u00e9 Menu", "caf\u00e9 cr\u00e8me") == "caf\u00e9-menu.txt"
assert read_report(store, "caf\u00e9-menu.txt") == "caf\u00e9 cr\u00e8me" 
assert store.load("caf\u00e9-menu.txt") == "caf\u00e9 cr\u00e8me".encode("utf-8")
archive_report(store, "Report", "second")
assert read_report(store, "report.txt") == "second"
spy = Spy()
archive_report(spy, "Plain", "t")
assert spy.calls == [("write", "plain.txt")]
assert raises(KeyError, read_report, store, "missing.txt")
for bad in (None, {}, "store", object(), InMemoryStore):
    assert raises(TypeError, archive_report, bad, "T", "x"), bad
for bad in ("", "  ", 5, None):
    assert raises(ValueError, archive_report, store, bad, "x"), bad
for bad in (5, None, b"x", ["x"]):
    assert raises(TypeError, archive_report, store, "T", bad), bad
assert raises(ValueError, read_report, store, "") and raises(TypeError, read_report, None, "k")
other = InMemoryStore()
assert other.size == 0 and store.size > 0
assert raises(AttributeError, setattr, other, "size", 5)''',
    solution=r'''from abc import ABC, abstractmethod


def _check_key(key):
    if not isinstance(key, str) or not key.strip() or len(key) > 100:
        raise ValueError("a key must be a non-blank string of at most 100 characters")


class BlobStore(ABC):
    @abstractmethod
    def _write(self, key, data):
        ...

    @abstractmethod
    def _read(self, key):
        ...

    @abstractmethod
    def _remove(self, key):
        ...

    def save(self, key, data):
        _check_key(key)
        if not isinstance(data, bytes):
            raise TypeError("data must be bytes")
        self._write(key, data)
        return key

    def load(self, key):
        _check_key(key)
        return self._read(key)

    def delete(self, key):
        _check_key(key)
        self._remove(key)

    def exists(self, key):
        _check_key(key)
        try:
            self._read(key)
        except KeyError:
            return False
        return True


class InMemoryStore(BlobStore):
    def __init__(self):
        self._data = {}

    @property
    def size(self):
        return len(self._data)

    def _write(self, key, data):
        self._data[key] = data

    def _read(self, key):
        return self._data[key]

    def _remove(self, key):
        del self._data[key]


def archive_report(store, title, text):
    if not isinstance(store, BlobStore):
        raise TypeError("store must be a BlobStore")
    if not isinstance(title, str) or not title.strip():
        raise ValueError("title must be a non-blank string")
    if not isinstance(text, str):
        raise TypeError("text must be a string")
    key = "-".join(title.lower().split()) + ".txt"
    return store.save(key, text.encode("utf-8"))


def read_report(store, key):
    if not isinstance(store, BlobStore):
        raise TypeError("store must be a BlobStore")
    return store.load(key).decode("utf-8")''',
    explanation=r'''`BlobStore` is a **template method**: `save`, `load`, `delete` and `exists` are written once and do the part that must be identical for every store (check the key, check the data type) before they call one abstract step. A new store, say a bucket or a file system, has to write only `_write`, `_read` and `_remove` and gets the validation for free, and no implementation can forget it. The tests prove the order with `Spy`: when validation fails, the call log stays empty, so a bad key never reaches storage.

The caller functions `archive_report` and `read_report` show the point of the whole lecture: they know only `BlobStore`, never `InMemoryStore` or a file path. `save` returns the key as an **opaque handle**, so a caller can `load` it later without knowing how it is stored; compare the lesson's `LeakyStorage`, whose `save` returned a path. The fake makes the callers testable without a disk or a network. Subtle points: `isinstance(data, bytes)` rejects `bytearray` and `memoryview` (they are mutable views), the key limit counts characters, and `exists` is a concrete method built on `_read`, so even it cannot skip validation.''',
    hints=[
        r'''Declare `_write`, `_read` and `_remove` with `@abstractmethod`, and write `save`, `load`, `delete` and `exists` as ordinary methods that validate first.''',
        r'''Put the key check in one helper so all four public methods share it.''',
        r'''`"-".join(title.lower().split())` collapses any run of white space; add `.txt` and encode the text with `.encode("utf-8")`.''',
    ],
),
P(
    slug='abs-store-contract-harness', title='Storage Abstraction: A Harness That Tests Whether a Store Keeps the Contract', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Every implementation must behave the same, not just have the same method names. Write the checker that runs the seven contract rules against any store and reports which ones it breaks.',
    related=[
        {'slug': 'gateway-contract-check', 'why': 'The same idea for payment gateways.'},
        {'slug': 'lld-payment-adapters', 'why': 'Several vendors behind one port.'},
    ],
    statement=r'''A **store** is any object with `save(key, data)`, `load(key)` and `delete(key)`. Its contract has seven rules:

1. After `save("k", b"v")`, `load("k")` returns `b"v"`.
2. `load` of an unknown key raises `KeyError`.
3. Saving the same key twice **replaces** the value (`b"1"` then `b"2"` loads as `b"2"`).
4. Keys are **case-sensitive**: `"A"` and `"a"` are two different keys that keep their own values.
5. A blank key (`""` or `"   "`) raises `ValueError` from `save`.
6. Data that is not `bytes` (a `str`, a `bytearray`) raises `TypeError` from `save`, and nothing is stored (a later `load` of that key raises `KeyError`).
7. `delete("k")` removes a saved key (a later `load` raises `KeyError`), and `delete` of a key that is not there (also a second delete) raises `KeyError`.

Write `contract_failures(factory)`. `factory` is a callable that returns a **new, empty store** each time it is called (anything else: `TypeError`). The function gets a fresh store for each rule, runs the rule, and returns a **sorted list of the rule numbers the store breaks** (`[]` for a store that keeps all seven).

A rule counts as broken when the store gives a wrong answer **or** raises an exception other than the one the rule expects (for example a `RuntimeError` in `load`). `contract_failures` itself must never raise because of what a store does.

**Examples**

```python
contract_failures(MemoryStore)       # []
contract_failures(CaseInsensitive)   # [4]
```''',
    starter=r'''def contract_failures(factory):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Good:
    def __init__(self):
        self.d = {}
    def _key(self, key):
        if not isinstance(key, str) or not key.strip():
            raise ValueError("bad key")
        return key
    def save(self, key, data):
        key = self._key(key)
        if type(data) is not bytes:
            raise TypeError("bytes only")
        self.d[key] = data
        return key
    def load(self, key):
        return self.d[self._key(key)]
    def delete(self, key):
        del self.d[self._key(key)]

class NoReplace(Good):
    def save(self, key, data):
        key = self._key(key)
        if type(data) is not bytes:
            raise TypeError("bytes only")
        self.d.setdefault(key, data)
        return key
class CaseBlind(Good):
    def _key(self, key):
        return super()._key(key).lower()
class AcceptsBlank(Good):
    def _key(self, key):
        if not isinstance(key, str):
            raise ValueError("bad key")
        return key
class AcceptsText(Good):
    def save(self, key, data):
        self.d[self._key(key)] = data
class SilentMissing(Good):
    def load(self, key):
        return self.d.get(self._key(key))
class SilentDelete(Good):
    def delete(self, key):
        self.d.pop(self._key(key), None)
class NeverDeletes(Good):
    def delete(self, key):
        self._key(key)
        if key not in self.d:
            raise KeyError(key)
class Forgetful(Good):
    def save(self, key, data):
        super().save(key, data[:-1])
class WrongError(Good):
    def load(self, key):
        try:
            return super().load(key)
        except KeyError:
            raise LookupError("not found") from None
class Exploding(Good):
    def load(self, key):
        raise RuntimeError("boom")
class Stubborn(Good):
    def save(self, key, data):
        raise RuntimeError("cannot save")
class Silent(Good):
    def delete(self, key):
        pass
class AcceptsSpaces(Good):
    def _key(self, key):
        if not isinstance(key, str) or not key:
            raise ValueError("bad key")
        return key
class AcceptsBytearray(Good):
    def save(self, key, data):
        key = self._key(key)
        if not isinstance(data, (bytes, bytearray)):
            raise TypeError("bytes only")
        self.d[key] = data
class StoresThenFails(Good):
    def save(self, key, data):
        key = self._key(key)
        self.d[key] = data
        if type(data) is not bytes:
            raise TypeError("bytes only")
class ForgivesSecondDelete(Good):
    def __init__(self):
        super().__init__()
        self.gone = set()
    def delete(self, key):
        if key in self.gone:
            return
        super().delete(key)
        self.gone.add(key)
class ForgivesNeverSaved(Good):
    def __init__(self):
        super().__init__()
        self.gone = set()
    def delete(self, key):
        if key not in self.d and key not in self.gone:
            return
        super().delete(key)
        self.gone.add(key)

assert contract_failures(Good) == []
assert contract_failures(NoReplace) == [3]
assert contract_failures(CaseBlind) == [4]
assert contract_failures(AcceptsBlank) == [5]
assert contract_failures(AcceptsText) == [6]
assert contract_failures(SilentMissing) == [2, 6, 7]
assert contract_failures(SilentDelete) == [7]
assert contract_failures(NeverDeletes) == [7]
assert contract_failures(Forgetful) == [1, 3, 4]
assert contract_failures(WrongError) == [2, 6, 7]
assert contract_failures(Exploding) == [1, 2, 3, 4, 6, 7]
assert contract_failures(Stubborn) == [1, 3, 4, 5, 6, 7]
assert contract_failures(Silent) == [7]
assert contract_failures(AcceptsSpaces) == [5]
assert contract_failures(AcceptsBytearray) == [6]
assert contract_failures(StoresThenFails) == [6]
assert contract_failures(ForgivesSecondDelete) == [7]
assert contract_failures(ForgivesNeverSaved) == [7]
result = contract_failures(NoReplace)
assert isinstance(result, list) and all(type(n) is int for n in result)
assert contract_failures(Forgetful) == sorted(contract_failures(Forgetful))
made = []
def counting():
    store = Good()
    made.append(store)
    return store
assert contract_failures(counting) == []
assert len(made) == 7 and len({id(x) for x in made}) == 7
for bad in (None, 5, "Good", Good(), [Good], {}):
    assert raises(TypeError, contract_failures, bad), bad
class BrokenFactory:
    pass
assert raises(TypeError, contract_failures, BrokenFactory())
assert contract_failures(lambda: Good()) == []''',
    solution=r'''def _expects(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False


def _rule_1(s):
    s.save("k", b"v")
    return s.load("k") == b"v"


def _rule_2(s):
    return _expects(KeyError, s.load, "missing")


def _rule_3(s):
    s.save("k", b"1")
    s.save("k", b"2")
    return s.load("k") == b"2"


def _rule_4(s):
    s.save("A", b"upper")
    s.save("a", b"lower")
    return s.load("A") == b"upper" and s.load("a") == b"lower"


def _rule_5(s):
    return _expects(ValueError, s.save, "", b"v") and _expects(ValueError, s.save, "   ", b"v")


def _rule_6(s):
    return (_expects(TypeError, s.save, "k", "text")
            and _expects(TypeError, s.save, "k", bytearray(b"x"))
            and _expects(KeyError, s.load, "k"))


def _rule_7(s):
    s.save("k", b"v")
    s.delete("k")
    return (_expects(KeyError, s.load, "k")
            and _expects(KeyError, s.delete, "k")
            and _expects(KeyError, s.delete, "never"))


_RULES = ((1, _rule_1), (2, _rule_2), (3, _rule_3), (4, _rule_4), (5, _rule_5), (6, _rule_6), (7, _rule_7))


def contract_failures(factory):
    if not callable(factory):
        raise TypeError("factory must be callable")
    failed = []
    for number, rule in _RULES:
        try:
            ok = rule(factory())
        except Exception:
            ok = False
        if not ok:
            failed.append(number)
    return sorted(failed)''',
    explanation=r'''The lesson says that every implementation must keep the same **behaviour**, not just the same method names. A harness like this is how that sentence becomes a test: seven rules written once, run against any store. Each rule gets a **fresh** store from `factory()`, so one broken rule cannot spill into another, and every rule is wrapped so that a store that raises the wrong exception (a `RuntimeError`, or a `LookupError` where `KeyError` is promised) is simply reported as breaking that rule instead of crashing the harness. Note that `LookupError` is the *parent* of `KeyError`, so `except KeyError` does not catch it, which is why `WrongError` fails rules 2, 6 and 7.

Rules that expect an exception use a small helper that returns `True` only for the **expected** exception type; "raised nothing" and "raised something else" are both failures. Rule 6 also checks that nothing was stored after the bad call, which catches stores that accept the data and then complain. In real projects this is a *contract test suite*: write it once per abstraction and run it against `InMemoryStore`, `FileStore`, `BucketStore` and every future store. The expected results in the tests (for example `[1, 3, 4]` for the store that drops the last byte, since rules 1, 3 and 4 all compare saved bytes) come from running the reference solution.''',
    hints=[
        r'''Write one tiny helper `_expects(error, call, *args)` that is `True` only when exactly that exception type is raised.''',
        r'''Run each rule in its own `try/except Exception` with a store from a new `factory()` call, and collect the numbers of the rules that fail.''',
        r'''For rule 6, also check that `load("k")` raises `KeyError` after the rejected saves.''',
    ],
),
P(
    slug='abs-namespaced-store', title='Storage Abstraction: A Namespace Wrapper That Keeps the Contract', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='One store, many tenants: a wrapper prefixes every key with its namespace, passes everything else through, and shows the caller only its own keys, never the prefixed ones.',
    related=[
        {'slug': 'lld-repository-cache-proxy', 'why': 'Another wrapper around a store.'},
        {'slug': 'lld-text-decorators', 'why': 'Wrapping an object in the same interface.'},
    ],
    statement=r'''A **store** is any object with `save(key, data)`, `load(key)` and `delete(key)`; `save` returns the key, `load` returns the bytes or raises `KeyError`, `delete` raises `KeyError` for an unknown key.

Write `NamespacedStore(inner, namespace)`, a wrapper that is itself a store:

- `inner` must have callable `save`, `load` and `delete` (else `TypeError`). `namespace` must be a non-blank `str` of at most 20 characters with no `/` in it (else `ValueError`); it is stored `strip()`-ed and is available as the read-only property `namespace`.
- `save(key, data)`: `key` must be a non-blank `str` (else `ValueError`), `data` must be `bytes` (else `TypeError`). These checks come **before** any call to `inner`. It then calls `inner.save("<namespace>/<key>", data)` and returns `key` (the caller's own key, **not** the prefixed one).
- `load(key)` and `delete(key)` check the key the same way and call `inner.load` / `inner.delete` with the prefixed key. `load` returns what `inner` returned; `delete` returns `None`.
- If `inner` raises `KeyError`, the wrapper raises `KeyError(key)` with the **caller's** key, so the prefix never leaks. Any other exception from `inner` passes through unchanged.
- Two wrappers on the same inner store with different namespaces do not see each other's keys; with the same namespace they share them.
- `repr(store)` is `NamespacedStore('tenant-a')`.

**Examples**

```python
a = NamespacedStore(inner, "tenant-a")
a.save("report", b"1")     # inner.save("tenant-a/report", b"1"), returns 'report'
```''',
    starter=r'''class NamespacedStore:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Inner:
    def __init__(self):
        self.d = {}
        self.calls = []
    def save(self, key, data):
        self.calls.append(("save", key))
        self.d[key] = data
        return key
    def load(self, key):
        self.calls.append(("load", key))
        return self.d[key]
    def delete(self, key):
        self.calls.append(("delete", key))
        del self.d[key]

inner = Inner()
a = NamespacedStore(inner, "tenant-a")
b = NamespacedStore(inner, "tenant-b")
assert a.save("report", b"A") == "report" and inner.d == {"tenant-a/report": b"A"}
assert b.save("report", b"B") == "report" and inner.d == {"tenant-a/report": b"A", "tenant-b/report": b"B"}
assert a.load("report") == b"A" and b.load("report") == b"B"
assert inner.calls[-2:] == [("load", "tenant-a/report"), ("load", "tenant-b/report")]
a.save("report", b"A2")
assert a.load("report") == b"A2" and b.load("report") == b"B"
twin = NamespacedStore(inner, "tenant-a")
assert twin.load("report") == b"A2"
assert a.delete("report") is None and "tenant-a/report" not in inner.d and "tenant-b/report" in inner.d
assert inner.calls[-1] == ("delete", "tenant-a/report")
try:
    a.load("report")
except KeyError as error:
    assert error.args == ("report",)
else:
    raise AssertionError("no error")
try:
    a.delete("ghost")
except KeyError as error:
    assert error.args == ("ghost",)
else:
    raise AssertionError("no error")
assert raises(KeyError, b.load, "nope") and raises(KeyError, a.load, "report")
assert a.namespace == "tenant-a" and NamespacedStore(inner, "  x  ").namespace == "x"
assert repr(a) == "NamespacedStore('tenant-a')" and repr(NamespacedStore(inner, " t ")) == "NamespacedStore('t')"
assert raises(AttributeError, setattr, a, "namespace", "other") and a.namespace == "tenant-a"
quiet = Inner()
q = NamespacedStore(quiet, "q")
for bad in ("", "   ", 5, None, b"k", ["k"]):
    assert raises(ValueError, q.save, bad, b"v"), bad
    assert raises(ValueError, q.load, bad), bad
    assert raises(ValueError, q.delete, bad), bad
for bad in ("text", bytearray(b"x"), None, 5, [1]):
    assert raises(TypeError, q.save, "k", bad), bad
assert quiet.calls == []
assert q.save("a/b", b"slash") == "a/b" and quiet.d == {"q/a/b": b"slash"} and q.load("a/b") == b"slash"
assert q.save(" padded ", b"p") == " padded " and "q/ padded " in quiet.d
class Failing:
    def save(self, key, data):
        raise OSError("disk full")
    def load(self, key):
        raise PermissionError("denied")
    def delete(self, key):
        raise RuntimeError("boom")
f = NamespacedStore(Failing(), "f")
assert raises(OSError, f.save, "k", b"v") and raises(PermissionError, f.load, "k") and raises(RuntimeError, f.delete, "k")
assert not raises(KeyError, f.load, "k")
class Missing:
    def save(self, key, data): pass
    def load(self, key): pass
class NoSave:
    def load(self, key): pass
    def delete(self, key): pass
class NoLoad:
    def save(self, key, data): pass
    def delete(self, key): pass
class NotCallable:
    save = 1
    load = 2
    delete = 3
for bad in (Missing(), NoSave(), NoLoad(), NotCallable(), None, 5, "inner", object()):
    assert raises(TypeError, NamespacedStore, bad, "ns"), bad
for bad in ("", "   ", "a/b", "/", "x" * 21, 5, None, b"ns"):
    assert raises(ValueError, NamespacedStore, inner, bad), bad
assert NamespacedStore(inner, "x" * 20).namespace == "x" * 20
nested = NamespacedStore(NamespacedStore(inner, "outer"), "inner")
nested.save("k", b"deep")
assert "outer/inner/k" in inner.d and nested.load("k") == b"deep" and raises(KeyError, nested.load, "none")''',
    solution=r'''def _check_key(key):
    if not isinstance(key, str) or not key.strip():
        raise ValueError("a key must be a non-blank string")


class NamespacedStore:
    def __init__(self, inner, namespace):
        for name in ("save", "load", "delete"):
            if not callable(getattr(inner, name, None)):
                raise TypeError(f"inner needs a {name} method")
        if not isinstance(namespace, str) or not namespace.strip() or len(namespace.strip()) > 20 or "/" in namespace:
            raise ValueError("namespace must be a short non-blank string without '/'")
        self._inner = inner
        self._namespace = namespace.strip()

    @property
    def namespace(self):
        return self._namespace

    def _full(self, key):
        _check_key(key)
        return f"{self._namespace}/{key}"

    def save(self, key, data):
        full = self._full(key)
        if not isinstance(data, bytes):
            raise TypeError("data must be bytes")
        self._inner.save(full, data)
        return key

    def load(self, key):
        full = self._full(key)
        try:
            return self._inner.load(full)
        except KeyError:
            raise KeyError(key) from None

    def delete(self, key):
        full = self._full(key)
        try:
            self._inner.delete(full)
        except KeyError:
            raise KeyError(key) from None

    def __repr__(self):
        return f"NamespacedStore({self._namespace!r})"''',
    explanation=r'''`NamespacedStore` keeps the **same contract** as the store it wraps, so any code that works with a store works with the wrapper, and wrappers nest (the last test stacks one on another and the inner store sees `outer/inner/k`). It changes exactly one thing: the keys the inner store sees. The caller still speaks in its own keys: `save` returns the caller's key, and a `KeyError` carries the caller's key too, because `raise KeyError(key) from None` replaces the inner error. Otherwise the message would leak `tenant-a/report`, which is exactly the "leaky return value" anti-pattern of the lesson, only in an error.

Validation is repeated in the wrapper and happens **before** any call to the inner store, so a bad key or bad data never reaches storage (the `quiet.calls == []` test). Only `KeyError` is translated: a disk error or a permission error from the inner store is a different problem and must pass through unchanged. The namespace rules (no `/`, at most 20 characters) are what keep tenants apart: with a `/` allowed, namespace `a/b` plus key `c` would collide with namespace `a` plus key `b/c`.''',
    hints=[
        r'''Check that `inner` has callable `save`, `load` and `delete`; build the prefixed key in one helper that also validates the key.''',
        r'''Validate key and data before calling `inner`; return the caller's `key`, not the prefixed one, from `save`.''',
        r'''Catch only `KeyError` around `inner.load` and `inner.delete` and re-raise `KeyError(key) from None`.''',
    ],
),
]
