# LLD 40.2 (C# collections, LINQ and generics): the Python version of a lazy LINQ chain, of GroupBy/Sum/OrderByDescending, and of a typed read-only list.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-40-02-collections-linq-and-generics.py
LECTURE = 'lld/40-csharp-basics-step-by-step/02-collections-linq-and-generics/README.md'

PROBLEMS = [
P(
    slug='csharp40-lazy-query', title='LINQ in Python: A Lazy Query Chain', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='The Python version of LINQ deferred execution: build Where, Select, OrderBy and Take steps that run only when you ask for the result.',
    related=[
        {'slug': 'middleware-pipeline', 'why': 'Another chain of small steps.'},
        {'slug': 'csharp40-group-summary', 'why': 'The group-and-sum side of LINQ.'},
    ],
    statement=r'''This is the **Python version** of the C# idea that a LINQ query such as `source.Where(...).Select(...).Take(2)` is only a *description*: nothing runs until you call `ToList()`, `Count()` or `First()`.

Write `Query(source)`, where `source` is any iterable (`TypeError` otherwise). Each step returns a **new** `Query` and runs nothing:

- `where(pred)`: keep the items for which `pred(item)` is true.
- `select(fn)`: replace each item with `fn(item)`.
- `take(n)`: at most the first `n` items (`n` an `int` of at least `0`, not `bool`; `TypeError` / `ValueError`). It must not ask the source for an item after the last one it needs.
- `order_by(key=None, descending=False)`: sort by `key(item)` (or by the item itself when `key` is `None`). The sort is **stable**: equal items keep their original order, also when `descending` is true.

`pred`, `fn` and a given `key` must be callable (`TypeError`, raised when the step is **built**).

Terminal operations run the whole chain, from the source again each time:

- `to_list()` returns a list; `count()` returns how many items there are.
- `first(default=...)` returns the first item; on an empty result it returns `default` when one was given and raises `ValueError` when not.

The chain works item by item: with `where` then `select`, each item goes through both steps before the next item is read. `order_by` is the exception: it has to read everything first. The source is not iterated, and no function is called, until a terminal operation runs.

**Example**

```python
q = Query([5, 2, 8, 3]).where(lambda x: x > 2).select(lambda x: x * 10)
q.to_list()    # [50, 80, 30]
```''',
    starter=r'''class Query:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

q = Query([5, 2, 8, 3]).where(lambda x: x > 2).select(lambda x: x * 10)
assert q.to_list() == [50, 80, 30] and q.count() == 3 and q.first() == 50
assert q.to_list() == [50, 80, 30]
assert Query([]).to_list() == [] and Query([]).count() == 0 and Query([3, 1, 2]).to_list() == [3, 1, 2]
assert Query(range(5)).select(lambda x: x * x).to_list() == [0, 1, 4, 9, 16] and Query("abc").to_list() == ["a", "b", "c"] and Query({"k": 1}).to_list() == ["k"]
assert Query((1, 2, 3)).where(lambda x: x != 2).to_list() == [1, 3]
base = Query([1, 2, 3, 4, 5, 6])
evens = base.where(lambda x: x % 2 == 0)
assert base.to_list() == [1, 2, 3, 4, 5, 6] and evens.to_list() == [2, 4, 6] and evens is not base
assert evens.select(lambda x: -x).to_list() == [-2, -4, -6] and evens.to_list() == [2, 4, 6]
log = []
def pred(x):
    log.append(("w", x))
    return x % 2 == 0
def fn(x):
    log.append(("s", x))
    return x * 10
chain = Query([1, 2, 3, 4]).where(pred).select(fn)
assert log == []
assert chain.to_list() == [20, 40]
assert log == [("w", 1), ("w", 2), ("s", 2), ("w", 3), ("w", 4), ("s", 4)]
class Source:
    def __init__(self, items):
        self.items = items
        self.iterations = 0
        self.pulled = 0
    def __iter__(self):
        self.iterations += 1
        for item in self.items:
            self.pulled += 1
            yield item
src = Source([1, 2, 3, 4, 5])
lazy = Query(src).where(lambda x: x > 1).select(lambda x: x + 1).take(2).order_by(lambda x: -x)
assert src.iterations == 0 and src.pulled == 0
assert lazy.to_list() == [4, 3] and src.iterations == 1 and src.pulled == 3
src2 = Source([1, 2, 3, 4, 5])
assert Query(src2).take(2).to_list() == [1, 2] and src2.pulled == 2
src3 = Source([1, 2, 3])
assert Query(src3).take(0).to_list() == [] and src3.pulled == 0
src4 = Source([1, 2, 3])
assert Query(src4).take(10).to_list() == [1, 2, 3]
src5 = Source([7, 8, 9])
assert Query(src5).first() == 7 and src5.pulled == 1
src6 = Source([1, 2, 3])
qq = Query(src6)
assert qq.count() == 3 and qq.to_list() == [1, 2, 3] and src6.iterations == 2
items = [1, 2]
deferred = Query(items).select(lambda x: x * 2)
items.append(3)
assert deferred.to_list() == [2, 4, 6]
gen = Query(x for x in [1, 2, 3])
assert gen.to_list() == [1, 2, 3] and gen.to_list() == []
assert Query([3, 1, 2]).order_by().to_list() == [1, 2, 3] and Query([3, 1, 2]).order_by(descending=True).to_list() == [3, 2, 1]
words = ["pear", "fig", "apple", "kiwi", "plum", "date"]
assert Query(words).order_by(len).to_list() == ["fig", "pear", "kiwi", "plum", "date", "apple"]
assert Query(words).order_by(len, descending=True).to_list() == ["apple", "pear", "kiwi", "plum", "date", "fig"]
assert Query(words).order_by(key=lambda w: w[0]).to_list() == ["apple", "date", "fig", "kiwi", "pear", "plum"]
assert Query(words).order_by(len).take(2).to_list() == ["fig", "pear"]
assert Query(words).take(2).order_by(len).to_list() == ["fig", "pear"]
assert Query(words).take(3).order_by(len, descending=True).to_list() == ["apple", "pear", "fig"]
assert Query(words).where(lambda w: len(w) == 4).order_by(descending=True).first() == "plum"
data = [3, 1, 2]
Query(data).order_by().to_list()
assert data == [3, 1, 2]
assert Query([]).first(default=0) == 0 and Query([1]).where(lambda x: x > 5).first(None) is None and Query([2]).first(default=9) == 2
assert raises(ValueError, Query([]).first) and raises(ValueError, Query([1]).where(lambda x: False).first)
for bad in (5, None, 3.5, object()):
    assert raises(TypeError, Query, bad), bad
for method in ("where", "select"):
    for bad in (None, 5, "f"):
        assert raises(TypeError, getattr(Query([1]), method), bad), (method, bad)
for bad in (5, "k"):
    assert raises(TypeError, Query([1]).order_by, bad), bad
for bad in ("2", 1.5, None, True):
    assert raises(TypeError, Query([1]).take, bad), bad
assert raises(ValueError, Query([1]).take, -1)''',
    solution=r'''from collections.abc import Iterable
from itertools import islice

_MISSING = object()


class Query:
    def __init__(self, source):
        if not isinstance(source, Iterable):
            raise TypeError("source must be iterable")
        self._make = lambda: iter(source)

    @classmethod
    def _chain(cls, make):
        query = cls([])
        query._make = make
        return query

    def where(self, pred):
        if not callable(pred):
            raise TypeError("pred must be callable")
        make = self._make
        return Query._chain(lambda: (x for x in make() if pred(x)))

    def select(self, fn):
        if not callable(fn):
            raise TypeError("fn must be callable")
        make = self._make
        return Query._chain(lambda: (fn(x) for x in make()))

    def take(self, n):
        if type(n) is not int:
            raise TypeError("n must be an int")
        if n < 0:
            raise ValueError("n must not be negative")
        make = self._make
        return Query._chain(lambda: islice(make(), n))

    def order_by(self, key=None, descending=False):
        if key is not None and not callable(key):
            raise TypeError("key must be callable")
        make = self._make
        return Query._chain(lambda: iter(sorted(make(), key=key, reverse=descending)))

    def to_list(self):
        return list(self._make())

    def count(self):
        return sum(1 for _ in self._make())

    def first(self, default=_MISSING):
        for item in self._make():
            return item
        if default is _MISSING:
            raise ValueError("the query is empty")
        return default''',
    explanation=r'''Every step stores a **recipe** (a function that makes a fresh iterator) instead of a result. `where` wraps the previous recipe in a generator, so items flow one at a time through the whole chain, and `take` uses `islice`, which stops after its last item without asking the source for one more. That is why the log in the test alternates between `w` and `s`, and why a source that is expensive to read is read only as far as `first()` needs.

The two traps in the lecture are both visible. A query is **not** a list: it re-runs from the source every time, so data added after the query was built appears in its next result, and a generator source, which can only be read once, gives an empty second answer. `order_by` is the one step that must read everything before it can answer, and `reverse=True` in Python's `sorted` still keeps equal items in their original order, which matches `OrderByDescending` in C#.''',
    hints=[
        r'''Store in each query a function that returns a fresh iterator, and wrap the previous one in a generator expression.''',
        r'''Use `itertools.islice` for `take` so no extra item is pulled.''',
        r'''Return a *new* query from every step and leave the old one unchanged.''',
    ],
),
P(
    slug='csharp40-group-summary', title='LINQ in Python: Group, Sum and Order the Customers', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The Python version of GroupBy, Sum, Count and OrderByDescending: total each customer\'s orders and rank the customers, even when their orders are scattered.',
    related=[
        {'slug': 'csharp40-lazy-query', 'why': 'The lazy side of LINQ.'},
        {'slug': 'sessionize-events', 'why': 'Another exercise on grouping events.'},
    ],
    statement=r'''This is the **Python version** of the C# query
`orders.GroupBy(o => o.Customer).Select(g => new { g.Key, Total = g.Sum(o => o.Cents), Count = g.Count() }).OrderByDescending(x => x.Total).ThenBy(x => x.Key)`.

Write `summarize(orders, top=None)`.

- `orders` is a list of `(customer, cents)` tuples. `customer` is a non-empty `str`; `cents` is an `int` of at least `0` (not `bool`). A wrong type raises `TypeError`; an empty customer or a negative amount raises `ValueError`. An item that is not a 2-tuple raises `TypeError`.
- The result is a list of `(customer, total_cents, order_count)` tuples, one per customer: the sum of that customer's amounts and the number of their orders. The orders of one customer may be **anywhere** in the list, not next to each other.
- Sort by `total_cents` from the largest, and customers with the same total by name in ascending order.
- `top` is `None` (all customers) or an `int` of at least `1` (not `bool`): keep only the first `top` rows. `TypeError` for a wrong type, `ValueError` for `0` or less.
- Do not change `orders`.

**Example**

```python
summarize([("bo", 500), ("al", 300), ("bo", 100), ("al", 300)])
# [('al', 600, 2), ('bo', 600, 2)]  <- equal totals: by name
```''',
    starter=r'''def summarize(orders, top=None):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert summarize([]) == [] and summarize([], top=3) == []
assert summarize([("al", 300)]) == [("al", 300, 1)]
assert summarize([("bo", 500), ("al", 300), ("bo", 100), ("al", 300)]) == [("al", 600, 2), ("bo", 600, 2)]
assert summarize([("bo", 100), ("al", 300), ("cy", 700), ("bo", 900), ("al", 50)]) == [("bo", 1000, 2), ("cy", 700, 1), ("al", 350, 2)]
assert summarize([("b", 5), ("a", 5), ("c", 5)]) == [("a", 5, 1), ("b", 5, 1), ("c", 5, 1)]
assert summarize([("x", 0), ("y", 0), ("x", 0)]) == [("x", 0, 2), ("y", 0, 1)]
scattered = [("a", 1), ("b", 2), ("c", 3), ("a", 4), ("b", 5), ("c", 6), ("a", 7)]
assert summarize(scattered) == [("a", 12, 3), ("c", 9, 2), ("b", 7, 2)]
assert [r[0] for r in summarize([("a", 1), ("b", 1), ("a", 1), ("b", 1), ("a", 1)])] == ["a", "b"]
assert summarize([("a", 1), ("b", 2), ("a", 3), ("b", 4)]) == [("b", 6, 2), ("a", 4, 2)]
big = [("u%d" % (i % 7), i) for i in range(70)]
res = summarize(big)
assert len(res) == 7 and sum(r[1] for r in res) == sum(range(70)) and sum(r[2] for r in res) == 70
assert [r[1] for r in res] == sorted((r[1] for r in res), reverse=True)
assert summarize(scattered, top=1) == [("a", 12, 3)] and summarize(scattered, top=2) == [("a", 12, 3), ("c", 9, 2)]
assert summarize(scattered, top=3) == summarize(scattered) and summarize(scattered, top=99) == summarize(scattered)
assert summarize(scattered, None) == summarize(scattered)
src = [("b", 2), ("a", 1), ("b", 3)]
copy = list(src)
summarize(src)
assert src == copy
assert type(summarize(src)[0]) is tuple and type(summarize(src)) is list
assert summarize([("A", 1), ("a", 1)]) == [("A", 1, 1), ("a", 1, 1)]
assert summarize([("a b", 1), ("a", 2)]) == [("a", 2, 1), ("a b", 1, 1)]
for bad in ("al", None, 5, (("a", 1),), {"a": 1}):
    assert raises(TypeError, summarize, bad), bad
for bad in ([("a",)], [("a", 1, 2)], [["a", 1]], ["ab"], [None], [5], [("a", 1), "x"]):
    assert raises(TypeError, summarize, bad), bad
for bad in ([(1, 5)], [(None, 5)], [("a", "5")], [("a", 1.5)], [("a", None)], [("a", True)]):
    assert raises(TypeError, summarize, bad), bad
assert raises(ValueError, summarize, [("", 5)]) and raises(ValueError, summarize, [("a", -1)]) and raises(ValueError, summarize, [("a", 1), ("b", -5)])
for bad in ("1", 1.5, True):
    assert raises(TypeError, summarize, scattered, bad), bad
for bad in (0, -1):
    assert raises(ValueError, summarize, scattered, bad), bad''',
    solution=r'''from itertools import groupby


def summarize(orders, top=None):
    if type(orders) is not list:
        raise TypeError("orders must be a list")
    for item in orders:
        if type(item) is not tuple or len(item) != 2:
            raise TypeError("each order must be a (customer, cents) tuple")
        customer, cents = item
        if type(customer) is not str or type(cents) is not int:
            raise TypeError("customer must be a string and cents an int")
        if not customer:
            raise ValueError("customer must not be empty")
        if cents < 0:
            raise ValueError("cents must not be negative")
    if top is not None:
        if type(top) is not int:
            raise TypeError("top must be an int or None")
        if top < 1:
            raise ValueError("top must be at least 1")
    rows = []
    for customer, group in groupby(sorted(orders, key=lambda o: o[0]), key=lambda o: o[0]):
        amounts = [cents for _name, cents in group]
        rows.append((customer, sum(amounts), len(amounts)))
    rows.sort(key=lambda r: (-r[1], r[0]))
    return rows if top is None else rows[:top]''',
    explanation=r'''`itertools.groupby` is the Python cousin of `GroupBy`, with one sharp difference: it only groups **neighbours**. C# collects all equal keys, while `groupby` starts a new group whenever the key changes, so unsorted input silently gives two rows for the same customer. Sorting by the key first fixes it, and the scattered list in the tests is there to catch exactly that.

The order has two keys: the total from the largest (a minus sign on the number does that) and then the name, which is `OrderByDescending(...).ThenBy(...)`. Because Python sorts are stable and compare tuples item by item, one `sort` with the key `(-total, name)` is enough. The checks run on the whole input **before** any work starts, so one bad row fails the call instead of producing a half-right report.''',
    hints=[
        r'''`groupby` only joins neighbouring items: sort by the customer first.''',
        r'''A sort key of `(-total, name)` gives "largest first, then by name".''',
        r'''Validate every row before you start grouping.''',
    ],
),
P(
    slug='csharp40-typed-list', title='C# Generics in Python: A Typed List With a Read-Only View', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The Python version of List<T> inside a class and IReadOnlyList<T> outside it: a list that checks its item type and hands out a copy it cannot be changed through.',
    related=[
        {'slug': 'isp-read-only-view', 'why': 'Another collection that protects its inside.'},
        {'slug': 'csharp40-record-money', 'why': 'An immutable value that fits well in a typed list.'},
    ],
    statement=r'''This is the **Python version** of two C# ideas from the lecture: `List<T>` (a list whose item type is fixed, so a wrong item is rejected at once) and exposing it as `IReadOnlyList<T>` (callers can read the items but cannot change the list behind your back).

Write `TypedList(item_type)`:

- `item_type` must be a class (`TypeError` otherwise).
- `add(item)` appends the item. An item that is not an instance of `item_type` raises `TypeError`. A `bool` is **not** accepted as an `int` item: `True` is a `bool`, and the list says so (`TypeError` for `TypedList(int).add(True)`); a `TypedList(bool)` accepts bools.
- `add_all(items)` adds every item of an iterable (`TypeError` if it is not iterable), but is **all or nothing**: if any item is of the wrong type, no item is added.
- `items` returns a **tuple** with the current items (a read-only view). Changing the list afterwards does not change a tuple that was already returned.
- `len(lst)` is the number of items; `lst[i]` returns the i-th item (negative indexes work, a bad index raises `IndexError`); `item in lst` and iteration work.
- `remove(item)` removes the first equal item, or raises `ValueError` if there is none.
- `item_type` is readable.

**Example**

```python
nums = TypedList(int)
nums.add(3)
nums.add("4")                   # TypeError, nothing was added
view = nums.items               # (3,)
nums.add(5)
view, nums.items                # ((3,), (3, 5))
```''',
    starter=r'''class TypedList:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

nums = TypedList(int)
assert nums.item_type is int and nums.items == () and len(nums) == 0
nums.add(3)
assert raises(TypeError, nums.add, "4") and raises(TypeError, nums.add, 4.5) and raises(TypeError, nums.add, None) and raises(TypeError, nums.add, True)
assert nums.items == (3,) and len(nums) == 1
view = nums.items
nums.add(5)
assert view == (3,) and nums.items == (3, 5) and type(nums.items) is tuple
assert nums[0] == 3 and nums[1] == 5 and nums[-1] == 5 and nums[-2] == 3
assert raises(IndexError, lambda: nums[2]) and raises(IndexError, lambda: nums[-3])
assert 3 in nums and 4 not in nums and "3" not in nums
assert list(nums) == [3, 5] and [x for x in nums] == [3, 5] and sum(nums) == 8
nums.add_all([7, 8, 9])
assert nums.items == (3, 5, 7, 8, 9)
assert raises(TypeError, nums.add_all, [10, "11", 12]) and nums.items == (3, 5, 7, 8, 9)
assert raises(TypeError, nums.add_all, [10, 11, None]) and len(nums) == 5
assert raises(TypeError, nums.add_all, [True]) and len(nums) == 5
assert raises(TypeError, nums.add_all, 5) and raises(TypeError, nums.add_all, None) and len(nums) == 5
nums.add_all([])
nums.add_all(x for x in (20, 21))
nums.add_all((22,))
assert nums.items == (3, 5, 7, 8, 9, 20, 21, 22)
gen_log = []
def gen():
    for x in (1, 2, "bad", 4):
        gen_log.append(x)
        yield x
assert raises(TypeError, nums.add_all, gen()) and len(nums) == 8
nums.remove(7)
assert nums.items == (3, 5, 8, 9, 20, 21, 22)
dup = TypedList(int)
dup.add_all([1, 2, 1, 3, 1])
dup.remove(1)
assert dup.items == (2, 1, 3, 1)
assert raises(ValueError, dup.remove, 99) and raises(ValueError, dup.remove, "1") and dup.items == (2, 1, 3, 1)
flags = TypedList(bool)
flags.add(True)
flags.add(False)
assert flags.items == (True, False) and raises(TypeError, flags.add, 1) and raises(TypeError, flags.add, 0)
words = TypedList(str)
words.add("a")
assert raises(TypeError, words.add, 5) and raises(TypeError, words.add, b"a") and words.items == ("a",)
class Animal:
    pass
class Dog(Animal):
    pass
animals = TypedList(Animal)
animals.add(Dog())
animals.add(Animal())
assert len(animals) == 2 and raises(TypeError, animals.add, object()) and raises(TypeError, animals.add, "dog")
dogs = TypedList(Dog)
assert raises(TypeError, dogs.add, Animal()) and len(dogs) == 0
mixed = TypedList(object)
mixed.add_all([1, "a", None, 2.5, True])
assert len(mixed) == 5
a, b = TypedList(int), TypedList(int)
a.add(1)
assert b.items == () and a.items == (1,)
for bad in (5, "int", None, int(), [int], (int, str), 3.5):
    assert raises(TypeError, TypedList, bad), bad
assert raises(AttributeError, setattr, nums, "item_type", str) and nums.item_type is int''',
    solution=r'''class TypedList:
    def __init__(self, item_type):
        if not isinstance(item_type, type):
            raise TypeError("item_type must be a class")
        self._item_type = item_type
        self._items = []

    @property
    def item_type(self):
        return self._item_type

    def _accepts(self, item):
        if type(item) is bool and self._item_type is not bool and self._item_type is not object:
            return False
        return isinstance(item, self._item_type)

    def add(self, item):
        if not self._accepts(item):
            raise TypeError("expected " + self._item_type.__name__)
        self._items.append(item)

    def add_all(self, items):
        try:
            batch = list(items)
        except TypeError:
            raise TypeError("items must be iterable") from None
        if not all(self._accepts(item) for item in batch):
            raise TypeError("expected " + self._item_type.__name__)
        self._items.extend(batch)

    @property
    def items(self):
        return tuple(self._items)

    def remove(self, item):
        self._items.remove(item)

    def __len__(self):
        return len(self._items)

    def __getitem__(self, index):
        return self._items[index]

    def __iter__(self):
        return iter(tuple(self._items))

    def __contains__(self, item):
        return item in self._items''',
    explanation=r'''C# generics are checked by the compiler, so `List<int>` rejects a string before the program runs. Python has no such pass, so the same promise is kept at the one place items enter: `add` and `add_all` test `isinstance`. The twist is `bool`: it is a subclass of `int`, so a naive `isinstance(True, int)` lets flags into a list of numbers. C# would never allow that, so the check says no unless the list is *of* `bool` (or of `object`).

`add_all` is all-or-nothing because it turns the input into a list and checks **every** item before the first one is stored; checking while appending would leave half the batch in the list when the third item is bad. `items` returns a tuple, which is the Python `IReadOnlyList<T>`: the caller reads a snapshot and cannot reach the real list through it.''',
    hints=[
        r'''Copy the incoming iterable into a list and check every item before adding any.''',
        r'''`isinstance(True, int)` is true, so test for `bool` separately.''',
        r'''Return `tuple(self._items)` so nothing outside can change the real list.''',
    ],
),
]
