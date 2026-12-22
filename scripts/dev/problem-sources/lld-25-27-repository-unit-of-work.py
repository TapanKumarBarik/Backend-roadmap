# LLD 25.27 (Repository and Unit of Work): a user repository that hands out copies, an all-or-nothing unit of work over account balances, and a session with an identity map and change tracking.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-27-repository-unit-of-work.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/27-repository-and-unit-of-work/README.md'

PROBLEMS = [
P(
    slug='repo-user-collection-copies', title='Repository: A User Collection That Hands Out Copies', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write an in-memory repository with add, get, update, remove and a lookup by e-mail, where stored data cannot be changed from outside.',
    related=[
        {'slug': 'typed-repository', 'why': 'A repository with a type contract.'},
        {'slug': 'lld-repository-cache-proxy', 'why': 'A cache placed in front of a repository.'},
    ],
    statement=r'''Write `UserRepository`, a collection-like store of user records. A user is a `dict` with at least an `id` and an `email`; other keys (for example `name` or a `tags` list) are kept as they are.

- Validation, for `add` and `update`: the argument must be a `dict` (`TypeError` otherwise); `id` must be an `int` greater than 0, and not a `bool` (`ValueError`); `email` must be a `str` containing `@` (`ValueError`).
- `add(user)`: `ValueError` if the id exists, or if another user already has the same e-mail **ignoring case**.
- `get(id)`: the user, or `None`. `find_by_email(email)`: the same, matching ignoring case; an e-mail that is not a `str` simply finds nothing (`None`).
- `update(user)`: replaces the stored record; `KeyError` if the id is unknown; `ValueError` if the new e-mail belongs to a **different** user (keeping your own e-mail is fine).
- `remove(id)`: returns `True` if it removed something, else `False`; the e-mail becomes free again.
- `all()`: a list of users sorted by id; `len(repo)` is the count.
- **Copies:** the repository must keep its own copy of what you add or update, and every `get`, `find_by_email` and `all` result is a fresh copy, so changing a returned record (even a list inside it) never changes the store.''',
    starter=r'''import copy


class UserRepository:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

repo = UserRepository()
assert len(repo) == 0 and repo.all() == [] and repo.get(1) is None and repo.find_by_email("a@x.io") is None
ann = {"id": 2, "email": "Ann@X.io", "name": "Ann", "tags": ["a"]}
repo.add(ann)
repo.add({"id": 1, "email": "bob@x.io"})
assert len(repo) == 2 and [u["id"] for u in repo.all()] == [1, 2]
assert repo.get(2) == ann and repo.find_by_email("ANN@x.IO") == ann and repo.find_by_email("bob@x.io")["id"] == 1
assert repo.find_by_email(5) is None and repo.find_by_email(None) is None

ann["name"] = "changed"
ann["tags"].append("b")
assert repo.get(2)["name"] == "Ann" and repo.get(2)["tags"] == ["a"]
got = repo.get(2)
got["tags"].append("z")
got["name"] = "zed"
assert repo.get(2) == {"id": 2, "email": "Ann@X.io", "name": "Ann", "tags": ["a"]}
assert repo.get(2) is not repo.get(2)
listing = repo.all()
listing[0]["email"] = "hacked@x.io"
listing.pop()
repo_all = repo.all()
repo_all[1]["tags"].append("w")
assert repo.get(2)["tags"] == ["a"]
assert len(repo) == 2 and repo.get(1)["email"] == "bob@x.io"
found = repo.find_by_email("ann@x.io")
found["tags"].append("q")
assert repo.get(2)["tags"] == ["a"]

assert raises(ValueError, repo.add, {"id": 2, "email": "other@x.io"})
assert raises(ValueError, repo.add, {"id": 9, "email": "ANN@x.io"})
assert raises(ValueError, repo.add, {"id": 9, "email": "bob@X.IO"})
assert len(repo) == 2 and repo.get(9) is None

repo.update({"id": 2, "email": "ann@x.io", "name": "Ann B"})
assert repo.get(2) == {"id": 2, "email": "ann@x.io", "name": "Ann B"}
assert raises(ValueError, repo.update, {"id": 2, "email": "bob@x.io"})
assert raises(KeyError, repo.update, {"id": 7, "email": "new@x.io"})
assert repo.get(2)["email"] == "ann@x.io" and repo.get(7) is None
new = {"id": 1, "email": "bob2@x.io", "tags": []}
repo.update(new)
new["tags"].append("late")
assert repo.get(1)["tags"] == []
assert repo.find_by_email("bob@x.io") is None and repo.find_by_email("bob2@x.io")["id"] == 1

assert repo.remove(2) is True and repo.remove(2) is False and repo.remove(99) is False
assert len(repo) == 1 and repo.get(2) is None and repo.find_by_email("ann@x.io") is None
repo.add({"id": 3, "email": "ann@x.io"})
assert repo.find_by_email("ann@x.io")["id"] == 3

for bad in ("x", [], None, 5, ("id", 1)):
    assert raises(TypeError, repo.add, bad) and raises(TypeError, repo.update, bad), bad
for bad_id in (0, -3, 1.5, "1", None, True):
    assert raises(ValueError, repo.add, {"id": bad_id, "email": "q@x.io"}), bad_id
    assert raises(ValueError, repo.update, {"id": bad_id, "email": "q@x.io"}), bad_id
for bad_email in ("nope", "", 5, None, ["a@b"]):
    assert raises(ValueError, repo.add, {"id": 50, "email": bad_email}), bad_email
    assert raises(ValueError, repo.update, {"id": 3, "email": bad_email}), bad_email
assert raises(ValueError, repo.add, {"email": "q@x.io"}) and raises(ValueError, repo.add, {"id": 51})
assert len(repo) == 2''',
    solution=r'''import copy


class UserRepository:
    def __init__(self):
        self._users = {}

    def _check(self, user):
        if not isinstance(user, dict):
            raise TypeError("a user must be a dict")
        uid = user.get("id")
        if type(uid) is not int or uid <= 0:
            raise ValueError("id must be a positive int")
        email = user.get("email")
        if type(email) is not str or "@" not in email:
            raise ValueError("email must be a string with @")
        return uid, email.lower()

    def _owner_of(self, lowered):
        for uid, user in self._users.items():
            if user["email"].lower() == lowered:
                return uid
        return None

    def add(self, user):
        uid, lowered = self._check(user)
        if uid in self._users:
            raise ValueError("duplicate id")
        if self._owner_of(lowered) is not None:
            raise ValueError("duplicate email")
        self._users[uid] = copy.deepcopy(user)

    def update(self, user):
        uid, lowered = self._check(user)
        if uid not in self._users:
            raise KeyError(uid)
        owner = self._owner_of(lowered)
        if owner is not None and owner != uid:
            raise ValueError("email belongs to another user")
        self._users[uid] = copy.deepcopy(user)

    def get(self, uid):
        user = self._users.get(uid)
        return copy.deepcopy(user) if user is not None else None

    def find_by_email(self, email):
        if type(email) is not str:
            return None
        owner = self._owner_of(email.lower())
        return self.get(owner) if owner is not None else None

    def remove(self, uid):
        return self._users.pop(uid, None) is not None

    def all(self):
        return [copy.deepcopy(self._users[uid]) for uid in sorted(self._users)]

    def __len__(self):
        return len(self._users)''',
    explanation=r'''A repository makes a store look like a **collection of domain objects**, so the code that uses it never sees SQL, files or dictionaries. The part interviewers probe is the boundary: if `get` returned the stored dict itself, any caller could change the store without going through `update`, bypassing the e-mail rule. Copying in (`add`, `update`) and out (`get`, `all`, `find_by_email`) is what makes the rules in the repository the only way in. A shallow `dict(user)` is not enough as soon as a record holds a list, which is why the tests mutate `tags`.

The uniqueness rule is the second lesson: it belongs in the repository, next to the data, and it compares **ignoring case** and against *other* ids only, so an update that keeps its own e-mail does not collide with itself.''',
    hints=[
        r'''Store `copy.deepcopy(user)` on the way in and return `copy.deepcopy(...)` on the way out.''',
        r'''For the e-mail check, find the id that owns the lower-cased address; a clash is an owner that is not you.''',
        r'''`type(x) is not int` rejects `True` as an id.''',
    ],
),
P(
    slug='uow-bank-all-or-nothing', title='Unit of Work: Transfers That Apply Together or Not at All', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Stage account operations, validate the whole batch on commit against a working copy, and leave the store untouched when any step fails.',
    related=[
        {'slug': 'lld-kv-transactions', 'why': 'Commit and rollback on a key-value store.'},
        {'slug': 'lld-idempotency-store', 'why': 'A store that must not apply the same change twice.'},
    ],
    statement=r'''Write `UnitOfWork(store)` where `store` is a `dict` from account name to an `int` balance (`TypeError` if it is not a dict).

Staging methods only **record** the operation; nothing touches the store until `commit()`. Each returns `self`. Arguments are checked immediately: a name must be a non-empty `str`, an amount an `int` greater than 0 (not a `bool`), an opening balance an `int` of at least 0, else `ValueError`.

- `open(name, balance=0)`, `deposit(name, amount)`, `withdraw(name, amount)`.
- `pending()`: how many operations are staged.
- `rollback()`: forget the staged operations.
- `commit()`: apply the staged operations **in order** to a working copy of the store. If every one succeeds, copy the result into the **same** `store` dict and return the number of operations; if one fails, raise `ValueError` and leave the store exactly as it was. Either way the staged list is empty afterwards. Failures: `"unknown account: NAME"` (deposit or withdraw), `"already exists: NAME"` (open, counting accounts opened earlier in the same batch), `"insufficient funds: NAME"` (a withdrawal larger than the balance **at that point of the batch**).
- Context manager: `with UnitOfWork(store) as uow:` commits when the block ends normally, and rolls back when it raises (the exception continues).

**Example**

```python
store = {"ann": 50}
uow = UnitOfWork(store)
uow.withdraw("ann", 30).deposit("bob", 30)
uow.commit()      # ValueError: unknown account: bob; store is still {"ann": 50}
```''',
    starter=r'''class UnitOfWork:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def fails(uow, message):
    try:
        uow.commit()
    except ValueError as error:
        return str(error) == message
    return False

store = {"ann": 50, "bob": 10}
uow = UnitOfWork(store)
assert uow.withdraw("ann", 30) is uow and uow.deposit("bob", 30) is uow and uow.open("cy", 5) is uow
assert uow.pending() == 3 and store == {"ann": 50, "bob": 10}
assert uow.commit() == 3
assert store == {"ann": 20, "bob": 40, "cy": 5} and uow.pending() == 0
assert uow.commit() == 0 and store == {"ann": 20, "bob": 40, "cy": 5}

same = store
UnitOfWork(store).deposit("ann", 1).commit()
assert same is store and store["ann"] == 21

s2 = {"ann": 50}
u2 = UnitOfWork(s2)
u2.withdraw("ann", 30).deposit("bob", 30)
assert fails(u2, "unknown account: bob")
assert s2 == {"ann": 50} and u2.pending() == 0
assert u2.commit() == 0

s3 = {"ann": 50}
u3 = UnitOfWork(s3)
u3.deposit("ann", 10).withdraw("ann", 60)
assert u3.commit() == 2 and s3 == {"ann": 0}
u3.withdraw("ann", 1)
assert fails(u3, "insufficient funds: ann") and s3 == {"ann": 0}
u3.withdraw("ann", 60).deposit("ann", 100)
s3["ann"] = 50
assert fails(u3, "insufficient funds: ann") and s3 == {"ann": 50}

s4 = {"ann": 10}
u4 = UnitOfWork(s4)
u4.open("bob", 20).withdraw("bob", 15).deposit("bob", 1)
assert u4.commit() == 3 and s4 == {"ann": 10, "bob": 6}
u4.open("ann")
assert fails(u4, "already exists: ann")
u4.open("zed", 1).open("zed", 2)
assert fails(u4, "already exists: zed") and "zed" not in s4
u4.open("new").deposit("new", 4)
u4.commit()
assert s4["new"] == 4

s5 = {"ann": 10}
u5 = UnitOfWork(s5)
u5.deposit("ann", 5).deposit("ann", 5)
u5.rollback()
assert u5.pending() == 0 and u5.commit() == 0 and s5 == {"ann": 10}

s6 = {"ann": 10}
with UnitOfWork(s6) as u6:
    u6.deposit("ann", 7)
    assert s6 == {"ann": 10}
assert s6 == {"ann": 17}

s7 = {"ann": 10}
def body_raises():
    with UnitOfWork(s7) as u7:
        u7.deposit("ann", 7)
        raise KeyError("boom")
assert raises(KeyError, body_raises) and s7 == {"ann": 10}

s8 = {"ann": 10}
def commit_fails_on_exit():
    with UnitOfWork(s8) as u8:
        u8.withdraw("ann", 99)
assert raises(ValueError, commit_fails_on_exit) and s8 == {"ann": 10}

s9 = {"ann": 5}
u9 = UnitOfWork(s9)
for bad in ("", 5, None):
    assert raises(ValueError, u9.open, bad) and raises(ValueError, u9.deposit, bad, 1) and raises(ValueError, u9.withdraw, bad, 1), bad
for bad in (0, -1, 1.5, "2", None, True):
    assert raises(ValueError, u9.deposit, "ann", bad) and raises(ValueError, u9.withdraw, "ann", bad), bad
for bad in (-1, 1.5, "2", None, True):
    assert raises(ValueError, u9.open, "q", bad), bad
assert u9.pending() == 0
assert raises(TypeError, UnitOfWork, [("a", 1)]) and raises(TypeError, UnitOfWork, None)''',
    solution=r'''class UnitOfWork:
    def __init__(self, store):
        if not isinstance(store, dict):
            raise TypeError("store must be a dict")
        self._store = store
        self._ops = []

    @staticmethod
    def _name(name):
        if type(name) is not str or not name:
            raise ValueError("name must be a non-empty string")

    @staticmethod
    def _positive(amount):
        if type(amount) is not int or amount <= 0:
            raise ValueError("amount must be a positive int")

    def open(self, name, balance=0):
        self._name(name)
        if type(balance) is not int or balance < 0:
            raise ValueError("balance must be an int of at least 0")
        self._ops.append(("open", name, balance))
        return self

    def deposit(self, name, amount):
        self._name(name)
        self._positive(amount)
        self._ops.append(("deposit", name, amount))
        return self

    def withdraw(self, name, amount):
        self._name(name)
        self._positive(amount)
        self._ops.append(("withdraw", name, amount))
        return self

    def pending(self):
        return len(self._ops)

    def rollback(self):
        self._ops = []

    def commit(self):
        ops, self._ops = self._ops, []
        work = dict(self._store)
        for kind, name, amount in ops:
            if kind == "open":
                if name in work:
                    raise ValueError("already exists: " + name)
                work[name] = amount
                continue
            if name not in work:
                raise ValueError("unknown account: " + name)
            if kind == "deposit":
                work[name] += amount
            elif work[name] < amount:
                raise ValueError("insufficient funds: " + name)
            else:
                work[name] -= amount
        self._store.update(work)
        return len(ops)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        if exc_type is None:
            self.commit()
        else:
            self.rollback()
        return False''',
    explanation=r'''A unit of work is "collect the changes, then apply them as one": until `commit` the store is not touched, so a half-finished batch is impossible by construction. The mechanism is a **working copy**. Every rule is checked against the copy as the batch advances, which is why a withdrawal can use money deposited earlier in the same batch, and why `open` followed by `deposit` works. Only when the last operation passes is the result copied into the real store.

Two details matter in an interview. The staged list is cleared whether the commit succeeds or not, so a failed unit cannot be committed again by accident. And the context manager commits on a clean exit but rolls back when the block raised, then lets the exception continue: swallowing it would hide the bug from the caller. Real units of work (a database transaction, an ORM session) do the same with a transaction in place of the dict copy.''',
    hints=[
        r'''Record tuples like `("deposit", name, amount)` in a list and do nothing else until `commit`.''',
        r'''Copy the store with `dict(store)`, run every operation on the copy, then `store.update(copy)`.''',
        r'''Empty the staged list at the start of `commit`, before anything can fail.''',
    ],
),
P(
    slug='repo-session-identity-map', title='Session: Identity Map and Change Tracking', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a session that returns the same object for the same id, notices which loaded objects you changed, and writes only those on flush.',
    related=[
        {'slug': 'repo-user-collection-copies', 'why': 'The repository this session would sit on.'},
        {'slug': 'uow-bank-all-or-nothing', 'why': 'The staging half of a unit of work.'},
    ],
    statement=r'''Write `Session(store)`, a small unit of work with an identity map. `store` is a `dict` from a `str` id to a record `dict` (`TypeError` otherwise); the session works on **copies** and writes back only on `flush()`.

- `get(id)`: the record for that id, or `None`. The first call copies the record out of the store; later calls return the **same object** (`is`). A record deleted in this session returns `None`.
- `add(id, record)`: `id` is a non-empty `str` and `record` a `dict` (`ValueError`/`TypeError`). `ValueError` if the id already exists in the store or in the session (a record deleted but not yet flushed still counts as existing). Returns the record object the session now tracks, and later `get` returns that same object.
- `delete(id)`: `KeyError` if no such record. Deleting a record that was only added in this session just forgets it. Otherwise it is removed from the store on flush.
- `flush()`: write the session to the store and return `{"inserted": n, "updated": n, "deleted": n}`. Added records are inserted (copies), deleted ones removed, and a loaded record is **updated only if it now differs** from what was loaded. After a flush the session has nothing left to write, so a second `flush()` returns zeros. The store must hold copies: changing a tracked object after a flush does not change the store until the next flush.''',
    starter=r'''import copy


class Session:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

store = {"a": {"n": 1, "tags": []}, "b": {"n": 2, "tags": []}, "c": {"n": 3, "tags": []}, "e": {"n": 5, "tags": []}}
s = Session(store)
a = s.get("a")
assert a == {"n": 1, "tags": []} and s.get("a") is a and a is not store["a"] and s.get("zzz") is None and s.get("zzz") is None
assert s.flush() == {"inserted": 0, "updated": 0, "deleted": 0}

a["tags"].append("x")
assert store["a"]["tags"] == []
b = s.get("b")
b["n"] = 2
assert s.flush() == {"inserted": 0, "updated": 1, "deleted": 0}
assert store["a"] == {"n": 1, "tags": ["x"]} and store["b"] == {"n": 2, "tags": []}
assert s.flush() == {"inserted": 0, "updated": 0, "deleted": 0}
a["n"] = 10
assert store["a"]["n"] == 1
assert s.flush()["updated"] == 1 and store["a"]["n"] == 10
assert store["a"] is not a and store["a"]["tags"] is not a["tags"]
a["tags"].append("y")
assert store["a"]["tags"] == ["x"]
assert s.flush()["updated"] == 1 and store["a"]["tags"] == ["x", "y"]

new = s.add("d", {"n": 4})
assert s.get("d") is new and "d" not in store
new["n"] = 40
assert s.flush() == {"inserted": 1, "updated": 0, "deleted": 0}
assert store["d"] == {"n": 40} and store["d"] is not new
new["n"] = 41
assert s.flush() == {"inserted": 0, "updated": 1, "deleted": 0} and store["d"]["n"] == 41

s.delete("c")
assert s.get("c") is None and "c" in store
assert raises(ValueError, s.add, "c", {"n": 9})
assert s.flush() == {"inserted": 0, "updated": 0, "deleted": 1} and "c" not in store and s.get("c") is None
s.add("c", {"n": 33})
assert raises(ValueError, s.add, "c", {"n": 34})
assert s.flush()["inserted"] == 1 and store["c"] == {"n": 33}

s.add("tmp", {"x": 1})
s.delete("tmp")
assert s.get("tmp") is None and s.flush() == {"inserted": 0, "updated": 0, "deleted": 0} and "tmp" not in store

loaded = s.get("b")
loaded["n"] = 99
s.delete("b")
assert s.flush() == {"inserted": 0, "updated": 0, "deleted": 1} and "b" not in store

assert raises(ValueError, s.add, "e", {"n": 1}) and raises(ValueError, s.add, "a", {"n": 1}) and raises(ValueError, s.add, "d", {"n": 1})
assert raises(KeyError, s.delete, "nope") and raises(KeyError, s.delete, "b")
for bad in ("", 5, None):
    assert raises(ValueError, s.add, bad, {"n": 1}), bad
for bad in ("x", [], None, 5):
    assert raises(TypeError, s.add, "q", bad), bad
assert raises(TypeError, Session, [("a", {})]) and raises(TypeError, Session, None)

s2 = Session({"p": {"v": 1}})
s2.add("m", {"v": 1})
s2.add("n", {"v": 2})
s2.get("p")["v"] = 5
assert s2.flush() == {"inserted": 2, "updated": 1, "deleted": 0}''',
    solution=r'''import copy


class Session:
    def __init__(self, store):
        if not isinstance(store, dict):
            raise TypeError("store must be a dict")
        self._store = store
        self._objs = {}
        self._snap = {}
        self._new = set()
        self._deleted = set()

    def get(self, key):
        if key in self._deleted:
            return None
        if key in self._objs:
            return self._objs[key]
        if key in self._store:
            obj = copy.deepcopy(self._store[key])
            self._objs[key] = obj
            self._snap[key] = copy.deepcopy(obj)
            return obj
        return None

    def add(self, key, record):
        if type(key) is not str or not key:
            raise ValueError("id must be a non-empty string")
        if not isinstance(record, dict):
            raise TypeError("record must be a dict")
        if key in self._objs or key in self._store:
            raise ValueError("already exists: " + key)
        self._objs[key] = record
        self._new.add(key)
        return record

    def delete(self, key):
        if self.get(key) is None:
            raise KeyError(key)
        if key in self._new:
            self._new.discard(key)
            del self._objs[key]
        else:
            self._deleted.add(key)

    def flush(self):
        counts = {"inserted": 0, "updated": 0, "deleted": 0}
        for key in sorted(self._deleted):
            del self._store[key]
            del self._objs[key]
            del self._snap[key]
            counts["deleted"] += 1
        self._deleted = set()
        for key in sorted(self._new):
            self._store[key] = copy.deepcopy(self._objs[key])
            self._snap[key] = copy.deepcopy(self._objs[key])
            counts["inserted"] += 1
        self._new = set()
        for key, obj in self._objs.items():
            if obj != self._snap[key]:
                self._store[key] = copy.deepcopy(obj)
                self._snap[key] = copy.deepcopy(obj)
                counts["updated"] += 1
        return counts''',
    explanation=r'''This is the heart of how an ORM session works, in forty lines. The **identity map** (`_objs`) guarantees that asking twice for the same row gives the same object, so two parts of a request cannot hold two different versions of one record. **Change tracking** is the snapshot: when a record is loaded the session keeps a deep copy, and `flush` compares each live object with its snapshot, so you never have to say "save this one"; mutating the object is enough.

The order inside `flush` matters. Deleted records leave the identity map first, so they are never compared as "changed", and inserted records get a snapshot immediately, so they are not counted again as updates in the same flush. The store receives **copies**, which is what makes the session a boundary: nothing you do to a tracked object reaches the store before `flush`. The cost to name in an interview is exactly this bookkeeping: memory for snapshots, and the surprise when someone forgets to flush.''',
    hints=[
        r'''Keep two dicts: the live objects handed to callers, and a deep-copy snapshot taken when each was loaded.''',
        r'''In `flush`, handle deletes first, then inserts (snapshot them), then compare the rest with their snapshots.''',
        r'''A record that was added and deleted in the same session never reaches the store, so it must not count as a delete.''',
    ],
),
]
