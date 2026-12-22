# LLD 38.1 (Transactional KV store): nested layers with tombstones, O(1) value counts across transactions, and a small script interpreter.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-38-01-transactional-kv-store.py
LECTURE = 'lld/38-transactional-kv-and-order-state-machine/01-transactional-kv-store/README.md'

PROBLEMS = [
P(
    slug='kv38-nested-layers', title='Transactional KV: Layers and Tombstones', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a key-value store whose begin, commit and rollback work on a stack of change layers, with a tombstone so a delete hides a key below it.',
    related=[
        {'slug': 'lld-kv-transactions', 'why': 'The same store with a command-style interface.'},
        {'slug': 'lld-lru-cache', 'why': 'Another small store with strict rules for each operation.'},
    ],
    statement=r'''Write `TxKV`, a string-to-string store with nested transactions.

- `set(key, value)` and `get(key)`; `get` returns `None` for a key that is missing or deleted.
- `delete(key)` returns `True` if the key was visible and `False` if it was not.
- `begin()` opens a transaction (they nest). `depth` is the number of open transactions.
- `rollback()` throws away the innermost transaction. `commit()` folds the innermost one into the one below it (or into the store itself when it is the outermost).
- `keys()` returns the visible keys in sorted order.
- `rollback()` or `commit()` with no open transaction raises `RuntimeError`.
- A key must be a non-empty `str` (`TypeError` for a non-string, `ValueError` for an empty string); a value must be a `str` (`TypeError`).

A delete inside a transaction must hide the key even when a lower layer holds it, and a rollback of that delete must show the key again. A delete that is committed down to the store must really remove the key.

**Example**

```python
kv = TxKV()
kv.set("a", "1")
kv.begin()
kv.delete("a")
kv.get("a")      # None
kv.rollback()
kv.get("a")      # '1'
```''',
    starter=r'''class TxKV:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

kv = TxKV()
assert kv.get("a") is None and kv.depth == 0 and kv.keys() == []
kv.set("a", "1")
assert kv.get("a") == "1" and kv.keys() == ["a"]
assert kv.delete("a") is True and kv.get("a") is None and kv.delete("a") is False and kv.keys() == []
kv.set("a", "1")
kv.set("b", "2")
kv.begin()
assert kv.depth == 1 and kv.get("a") == "1"
kv.set("a", "9")
kv.set("c", "3")
assert kv.get("a") == "9" and kv.keys() == ["a", "b", "c"]
kv.begin()
assert kv.depth == 2 and kv.get("a") == "9"
assert kv.delete("a") is True and kv.get("a") is None and kv.keys() == ["b", "c"]
assert kv.delete("a") is False
kv.rollback()
assert kv.depth == 1 and kv.get("a") == "9" and kv.keys() == ["a", "b", "c"]
kv.begin()
kv.set("a", "inner")
assert kv.get("a") == "inner"
kv.rollback()
assert kv.get("a") == "9"
kv.begin()
kv.delete("a")
kv.set("b", "20")
kv.commit()
assert kv.depth == 1 and kv.get("a") is None and kv.get("b") == "20" and kv.keys() == ["b", "c"]
kv.commit()
assert kv.depth == 0 and kv.get("a") is None and kv.get("b") == "20" and kv.get("c") == "3" and kv.keys() == ["b", "c"]
kv.begin()
kv.delete("b")
kv.set("b", "again")
assert kv.get("b") == "again"
kv.rollback()
assert kv.get("b") == "20"
kv.begin()
kv.set("z", "1")
kv.rollback()
assert kv.get("z") is None and kv.keys() == ["b", "c"]
kv.begin()
kv.begin()
kv.set("q", "1")
kv.commit()
assert kv.get("q") == "1"
kv.rollback()
assert kv.get("q") is None and kv.depth == 0
kv.begin()
kv.set("n", "1")
assert kv.delete("n") is True
kv.commit()
assert kv.get("n") is None and kv.keys() == ["b", "c"]
kv.begin()
kv.delete("c")
kv.commit()
assert kv.get("c") is None and kv.keys() == ["b"]
kv.begin()
kv.set("e", "")
kv.commit()
assert kv.get("e") == "" and kv.keys() == ["b", "e"]
fresh = TxKV()
assert raises(RuntimeError, fresh.rollback) and raises(RuntimeError, fresh.commit)
fresh.begin()
fresh.rollback()
assert raises(RuntimeError, fresh.rollback) and raises(RuntimeError, fresh.commit)
assert raises(ValueError, fresh.set, "", "v") and raises(ValueError, fresh.get, "") and raises(ValueError, fresh.delete, "")
for bad in (5, None, ("a",)):
    assert raises(TypeError, fresh.set, bad, "v") and raises(TypeError, fresh.get, bad) and raises(TypeError, fresh.delete, bad)
for bad in (5, None, 1.5):
    assert raises(TypeError, fresh.set, "k", bad)
assert fresh.keys() == []
order = TxKV()
for name in ("m", "c", "x", "a"):
    order.set(name, "v")
assert order.keys() == ["a", "c", "m", "x"]
order.begin()
order.set("b", "v")
assert order.keys() == ["a", "b", "c", "m", "x"]''',
    solution=r'''_GONE = object()


class TxKV:
    def __init__(self):
        self._base = {}
        self._layers = []

    @property
    def depth(self):
        return len(self._layers)

    def _check_key(self, key):
        if type(key) is not str:
            raise TypeError("key must be a string")
        if not key:
            raise ValueError("key must not be empty")

    def _find(self, key):
        for layer in reversed(self._layers):
            if key in layer:
                return layer[key]
        return self._base.get(key, _GONE)

    def get(self, key):
        self._check_key(key)
        value = self._find(key)
        return None if value is _GONE else value

    def set(self, key, value):
        self._check_key(key)
        if type(value) is not str:
            raise TypeError("value must be a string")
        (self._layers[-1] if self._layers else self._base)[key] = value

    def delete(self, key):
        self._check_key(key)
        existed = self._find(key) is not _GONE
        if self._layers:
            self._layers[-1][key] = _GONE
        else:
            self._base.pop(key, None)
        return existed

    def keys(self):
        merged = dict(self._base)
        for layer in self._layers:
            for key, value in layer.items():
                if value is _GONE:
                    merged.pop(key, None)
                else:
                    merged[key] = value
        return sorted(merged)

    def begin(self):
        self._layers.append({})

    def rollback(self):
        if not self._layers:
            raise RuntimeError("no transaction")
        self._layers.pop()

    def commit(self):
        if not self._layers:
            raise RuntimeError("no transaction")
        top = self._layers.pop()
        if self._layers:
            self._layers[-1].update(top)
            return
        for key, value in top.items():
            if value is _GONE:
                self._base.pop(key, None)
            else:
                self._base[key] = value''',
    explanation=r'''Each `begin()` pushes one small dict that holds only what changed inside that transaction, so `begin` and `rollback` cost nothing like a copy of the whole store. A read walks the layers from the newest to the oldest and stops at the first layer that mentions the key.

The delete is the trap. If a deleted key were written as `None`, it would be indistinguishable from "not touched here", so the read would fall through to a lower layer and bring the key back. A private sentinel (`_GONE`) says "deleted in this layer" and ends the search. `commit` has two cases: into a layer below the tombstone simply travels with the other changes, and into the store itself it must actually remove the key.''',
    hints=[
        r'''Keep the store as one dict plus a list of dicts, one per open transaction.''',
        r'''Use a private `object()` as the "deleted" marker and stop the search at the first layer that has the key.''',
        r'''On the outermost commit, a tombstone must pop the key from the store instead of copying the marker.''',
    ],
),
P(
    slug='kv38-count-values', title='Transactional KV: Count Values in O(1) Across Transactions', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Add count(value) to a transactional store so it stays correct through nested begin, commit and rollback without scanning the keys.',
    related=[
        {'slug': 'kv38-nested-layers', 'why': 'The store this problem extends.'},
        {'slug': 'lld-kv-transactions', 'why': 'The same store with a command-style interface.'},
    ],
    statement=r'''Write `CountingKV`: a string-to-string store with `set`, `get`, `delete`, `begin`, `commit`, `rollback` and one more method:

- `count(value)` returns how many keys **currently** hold `value` (`0` if none). It must not scan all keys.

Rules:

- `get` returns `None` for a missing key. `delete(key)` returns `True` if the key existed, else `False`.
- `set` on a key that already holds a value moves the key from the old value's count to the new one's; setting the same value again changes nothing.
- A `rollback` restores every count to what it was at the matching `begin`; a `commit` keeps the counts as they are.
- Transactions nest. `rollback` or `commit` with no open transaction raises `RuntimeError`.
- Keys and values are `str` (`TypeError` otherwise); `count` also needs a `str`.

**Example**

```python
kv = CountingKV()
kv.set("a", "x")
kv.set("b", "x")
kv.begin()
kv.set("a", "y")
kv.count("x"), kv.count("y")   # (1, 1)
kv.rollback()
kv.count("x")                  # 2
```''',
    starter=r'''class CountingKV:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

kv = CountingKV()
assert kv.count("x") == 0 and kv.get("a") is None
kv.set("a", "x")
kv.set("b", "x")
kv.set("c", "y")
assert kv.count("x") == 2 and kv.count("y") == 1 and kv.count("z") == 0
kv.set("a", "x")
assert kv.count("x") == 2
kv.set("a", "y")
assert kv.count("x") == 1 and kv.count("y") == 2 and kv.get("a") == "y"
assert kv.delete("b") is True and kv.count("x") == 0 and kv.delete("b") is False and kv.count("x") == 0
kv.set("b", "x")
kv.begin()
kv.set("a", "x")
kv.delete("c")
assert kv.count("x") == 2 and kv.count("y") == 0
kv.begin()
kv.set("d", "x")
kv.set("b", "z")
assert kv.count("x") == 2 and kv.count("z") == 1
assert kv.delete("d") is True and kv.count("x") == 1
kv.set("d", "x")
kv.rollback()
assert kv.count("x") == 2 and kv.count("z") == 0 and kv.get("d") is None and kv.get("b") == "x"
kv.begin()
kv.set("e", "z")
kv.delete("a")
kv.commit()
assert kv.count("z") == 1 and kv.count("x") == 1 and kv.get("a") is None
kv.rollback()
assert kv.count("z") == 0 and kv.count("x") == 1 and kv.count("y") == 2 and kv.get("a") == "y" and kv.get("c") == "y"
kv.begin()
kv.set("a", "w")
kv.begin()
kv.set("a", "v")
kv.commit()
assert kv.count("w") == 0 and kv.count("v") == 1
kv.rollback()
assert kv.count("v") == 0 and kv.count("w") == 0 and kv.count("y") == 2 and kv.get("a") == "y"
kv.begin()
kv.set("a", "n")
kv.commit()
assert kv.count("n") == 1 and kv.count("y") == 1
kv.begin()
kv.delete("a")
kv.set("a", "n")
kv.rollback()
assert kv.count("n") == 1
fresh = CountingKV()
assert raises(RuntimeError, fresh.rollback) and raises(RuntimeError, fresh.commit)
fresh.begin()
fresh.set("k", "v")
fresh.commit()
assert raises(RuntimeError, fresh.commit) and fresh.count("v") == 1
nest = CountingKV()
nest.begin()
nest.set("k", "one")
nest.begin()
nest.set("k", "two")
assert nest.get("k") == "two" and nest.count("one") == 0 and nest.count("two") == 1
nest.rollback()
assert nest.get("k") == "one" and nest.count("one") == 1 and nest.count("two") == 0
for bad in (5, None):
    assert raises(TypeError, fresh.set, bad, "v") and raises(TypeError, fresh.set, "k", bad) and raises(TypeError, fresh.count, bad)
    assert raises(TypeError, fresh.get, bad) and raises(TypeError, fresh.delete, bad)''',
    solution=r'''_GONE = object()


class CountingKV:
    def __init__(self):
        self._base = {}
        self._layers = []
        self._counts = {}

    def _check(self, *items):
        for item in items:
            if type(item) is not str:
                raise TypeError("keys and values must be strings")

    def _find(self, key):
        for writes, _delta in reversed(self._layers):
            if key in writes:
                return writes[key]
        return self._base.get(key, _GONE)

    def _bump(self, value, step):
        self._counts[value] = self._counts.get(value, 0) + step
        if self._layers:
            delta = self._layers[-1][1]
            delta[value] = delta.get(value, 0) + step

    def count(self, value):
        self._check(value)
        return self._counts.get(value, 0)

    def get(self, key):
        self._check(key)
        value = self._find(key)
        return None if value is _GONE else value

    def set(self, key, value):
        self._check(key, value)
        old = self._find(key)
        if old is not _GONE:
            self._bump(old, -1)
        self._bump(value, 1)
        (self._layers[-1][0] if self._layers else self._base)[key] = value

    def delete(self, key):
        self._check(key)
        old = self._find(key)
        if old is _GONE:
            return False
        self._bump(old, -1)
        if self._layers:
            self._layers[-1][0][key] = _GONE
        else:
            del self._base[key]
        return True

    def begin(self):
        self._layers.append(({}, {}))

    def rollback(self):
        if not self._layers:
            raise RuntimeError("no transaction")
        _writes, delta = self._layers.pop()
        for value, change in delta.items():
            self._counts[value] -= change

    def commit(self):
        if not self._layers:
            raise RuntimeError("no transaction")
        writes, delta = self._layers.pop()
        if self._layers:
            parent_writes, parent_delta = self._layers[-1]
            parent_writes.update(writes)
            for value, change in delta.items():
                parent_delta[value] = parent_delta.get(value, 0) + change
            return
        for key, value in writes.items():
            if value is _GONE:
                self._base.pop(key, None)
            else:
                self._base[key] = value''',
    explanation=r'''The expensive way to answer `count(v)` is to scan every key. The cheap way is to keep the answer **up to date** in a running dict: every `set` and `delete` moves one key out of its old value's count and into the new one's.

The hard part is transactions. A rollback must put the counts back, so each layer records its own **delta** (how much each count changed while that layer was open). Rollback subtracts the layer's delta; commit adds it to the layer below, because the counts are already right and the lower layer must be able to undo them too. The same tombstone rule as in the plain store applies to the values.''',
    hints=[
        r'''Keep one running `counts` dict that always describes what `get` would show right now.''',
        r'''Each layer needs a second dict: how much every count moved while that layer was open.''',
        r'''Rollback subtracts the layer's changes; commit hands them to the layer below.''',
    ],
),
P(
    slug='kv38-run-script', title='Transactional KV: Run a Command Script', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write the interpreter that reads SET, GET, DELETE, BEGIN, COMMIT and ROLLBACK lines and returns what each GET printed.',
    related=[
        {'slug': 'kv38-nested-layers', 'why': 'The store the commands run against.'},
        {'slug': 'lld-kv-transactions', 'why': 'The same idea with a command-style interface.'},
    ],
    statement=r'''Write `run_script(lines)`, which runs a list of text commands against a fresh transactional store and returns a list of output strings.

Commands (the word is case-insensitive; tokens are separated by any amount of whitespace; blank lines are skipped):

- `SET key value`: store a value (no output).
- `GET key`: output the value, or `NULL` if the key is missing or deleted.
- `DELETE key`: remove the key (no output).
- `BEGIN`: open a transaction (no output).
- `ROLLBACK`: throw away the innermost transaction. With none open, output `NO TRANSACTION`.
- `COMMIT`: fold the innermost transaction into the one below it (or into the store). With none open, output `NO TRANSACTION`.

A line with an unknown command or the wrong number of tokens raises `ValueError` (the whole run stops). `lines` must be a list of strings (`TypeError` otherwise).

Transactions nest, and a delete inside a transaction must hide the key until it is rolled back.

**Example**

```python
run_script(["SET a 1", "BEGIN", "DELETE a", "GET a", "ROLLBACK", "GET a"])   # ['NULL', '1']
```''',
    starter=r'''def run_script(lines):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert run_script([]) == []
assert run_script(["GET a"]) == ["NULL"]
assert run_script(["SET a 1", "BEGIN", "DELETE a", "GET a", "ROLLBACK", "GET a"]) == ["NULL", "1"]
assert run_script(["SET a 1", "GET a", "DELETE a", "GET a"]) == ["1", "NULL"]
assert run_script(["SET a 1", "set a 2", "get a"]) == ["2"]
assert run_script(["  SET   a    1  ", "", "   ", "GET\ta"]) == ["1"]
assert run_script(["ROLLBACK"]) == ["NO TRANSACTION"]
assert run_script(["COMMIT"]) == ["NO TRANSACTION"]
assert run_script(["BEGIN", "SET a 1", "COMMIT", "COMMIT", "GET a"]) == ["NO TRANSACTION", "1"]
assert run_script(["BEGIN", "SET a 1", "ROLLBACK", "ROLLBACK", "GET a"]) == ["NO TRANSACTION", "NULL"]
assert run_script(["SET a 1", "BEGIN", "SET a 2", "BEGIN", "DELETE a", "GET a", "ROLLBACK", "GET a", "COMMIT", "GET a"]) == ["NULL", "2", "2"]
assert run_script(["SET a 1", "BEGIN", "BEGIN", "DELETE a", "COMMIT", "GET a", "COMMIT", "GET a"]) == ["NULL", "NULL"]
assert run_script(["SET a 1", "BEGIN", "BEGIN", "DELETE a", "COMMIT", "GET a", "ROLLBACK", "GET a"]) == ["NULL", "1"]
assert run_script(["BEGIN", "SET a 1", "BEGIN", "SET a 2", "COMMIT", "ROLLBACK", "GET a"]) == ["NULL"]
assert run_script(["BEGIN", "SET a 1", "DELETE a", "COMMIT", "GET a"]) == ["NULL"]
assert run_script(["SET a 1", "BEGIN", "DELETE a", "SET a 5", "GET a", "COMMIT", "GET a"]) == ["5", "5"]
assert run_script(["SET a 1", "SET b 2", "BEGIN", "SET a 3", "GET b", "GET a", "ROLLBACK", "GET a"]) == ["2", "3", "1"]
assert run_script(["SET a 1", "BEGIN", "SET a 2"]) == []
assert run_script(["SET A 1", "GET a", "GET A"]) == ["NULL", "1"]
assert run_script(["SET a NULL", "GET a"]) == ["NULL"]
first = run_script(["SET a 1"])
assert run_script(["GET a"]) == ["NULL"] and first == []
for bad in (["FLY a"], ["SET a"], ["SET a 1 2"], ["GET"], ["GET a b"], ["DELETE"], ["DELETE a b"], ["BEGIN now"], ["COMMIT 1"], ["ROLLBACK x"]):
    assert raises(ValueError, run_script, bad), bad
assert raises(ValueError, run_script, ["GET a", "oops"])
for bad in ("GET a", None, 5, ["GET a", 7], [None]):
    assert raises(TypeError, run_script, bad), bad''',
    solution=r'''def run_script(lines):
    if type(lines) is not list or any(type(line) is not str for line in lines):
        raise TypeError("lines must be a list of strings")
    gone = object()
    store = {}
    layers = []
    out = []

    def find(key):
        for layer in reversed(layers):
            if key in layer:
                return layer[key]
        return store.get(key, gone)

    for line in lines:
        parts = line.split()
        if not parts:
            continue
        cmd, args = parts[0].upper(), parts[1:]
        if cmd == "SET" and len(args) == 2:
            (layers[-1] if layers else store)[args[0]] = args[1]
        elif cmd == "GET" and len(args) == 1:
            value = find(args[0])
            out.append("NULL" if value is gone else value)
        elif cmd == "DELETE" and len(args) == 1:
            if layers:
                layers[-1][args[0]] = gone
            else:
                store.pop(args[0], None)
        elif cmd == "BEGIN" and not args:
            layers.append({})
        elif cmd in ("ROLLBACK", "COMMIT") and not args:
            if not layers:
                out.append("NO TRANSACTION")
            elif cmd == "ROLLBACK":
                layers.pop()
            else:
                top = layers.pop()
                if layers:
                    layers[-1].update(top)
                else:
                    for key, value in top.items():
                        if value is gone:
                            store.pop(key, None)
                        else:
                            store[key] = value
        else:
            raise ValueError("bad line: " + line)
    return out''',
    explanation=r'''The interpreter is the store from the lecture with a thin parser on top. The parser rules are the part that interviews like to probe: normalise the command word (`upper()`), split on any whitespace, skip blank lines, and **reject** a wrong token count instead of guessing, so `SET a` fails loudly rather than storing something odd.

Two details decide most wrong answers. `GET` must stop at the first layer that mentions the key, even when that mention is a tombstone, and a `COMMIT` of the outermost layer must pop a tombstoned key from the store. A value that is literally the text `NULL` is a normal value; only the search result "not found" prints it by coincidence, which is why the interpreter keeps a private marker instead of comparing text.''',
    hints=[
        r'''Use `line.split()` to ignore extra whitespace and skip lines with no tokens.''',
        r'''Fall through to one `raise ValueError` for any command and token count you did not handle.''',
        r'''A private `object()` marks "deleted"; do not use `None` or the text `NULL` for it.''',
    ],
),
]
