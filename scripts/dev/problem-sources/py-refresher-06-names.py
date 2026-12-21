# Python Refresher, lesson 06 (Names, references and mutability): three problems on copies, input that must not change, and identity.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/py-refresher-06-names.py
LECTURE = 'learn/00-python-refresher/06-names-references-and-mutability/README.md'

PROBLEMS = [
P(
    slug='independent-settings', title='Independent Settings', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Give each user their own copy of nested default settings, so that changing one user never changes another, with a deep copy.',
    related=[
        {'slug': 'top-scores', 'why': 'Also about not changing what the caller gave you.'},
        {'slug': 'count-distinct-objects', 'why': 'Asks what is the same object and what only looks the same.'},
    ],
    statement=r'''Every new user starts from the same default settings, which hold lists and dictionaries inside a dictionary. Write `new_user_settings(defaults, **changes)` which returns a **new** settings dictionary:

- it starts as a copy of `defaults`, and **no inner list or dictionary is shared** with `defaults` or with any other user,
- then every key in `changes` replaces the key of the same name (`new_user_settings(d, theme="dark")`),
- `defaults` is never changed.

**Examples**

```python
defaults = {"theme": "light", "tags": ["new"]}
asha = new_user_settings(defaults)
asha["tags"].append("admin")
defaults["tags"]                                  # ['new']
new_user_settings(defaults, theme="dark")["theme"]  # 'dark'
```''',
    starter=r'''def new_user_settings(defaults, **changes):
    """Return an independent copy of defaults with the changes applied."""
    ...''',
    tests=r'''defaults = {"theme": "light", "tags": ["new"], "limits": {"files": [1, 2]}}
asha = new_user_settings(defaults)
ravi = new_user_settings(defaults)
assert asha == defaults and ravi == defaults
asha["tags"].append("admin")
assert defaults["tags"] == ["new"] and ravi["tags"] == ["new"]
asha["limits"]["files"].append(3)
assert defaults["limits"]["files"] == [1, 2] and ravi["limits"]["files"] == [1, 2]
assert asha is not defaults and asha["tags"] is not defaults["tags"] and asha["limits"] is not defaults["limits"]
dark = new_user_settings(defaults, theme="dark")
assert dark["theme"] == "dark" and defaults["theme"] == "light"
extra = new_user_settings(defaults, theme="dark", beta=True)
assert extra["beta"] is True and "beta" not in defaults
assert new_user_settings({}) == {}
assert new_user_settings({"a": 1}, a=2) == {"a": 2}
shared = ["x"]
mine = new_user_settings({"a": 1}, tags=shared)
assert mine["tags"] == ["x"]
assert defaults == {"theme": "light", "tags": ["new"], "limits": {"files": [1, 2]}}
deep = {"a": {"b": {"c": [0]}}}
copy_of = new_user_settings(deep)
copy_of["a"]["b"]["c"].append(1)
assert deep == {"a": {"b": {"c": [0]}}}''',
    solution=r'''import copy


def new_user_settings(defaults, **changes):
    settings = copy.deepcopy(defaults)
    settings.update(changes)
    return settings''',
    explanation=r'''`defaults.copy()` is **shallow**: it makes a new outer dictionary, but the inner lists and dictionaries are the same objects, so `asha["tags"].append(...)` would change everyone's tags. `copy.deepcopy` copies all the way down, so each user gets their own inner objects.

The changes are applied **after** the copy, to the copy. `update` replaces keys of the same name. Doing it the other way round (updating `defaults` and then copying) would change the defaults for everybody.''',
    hints=[
        r'''`defaults.copy()` copies only one level. What is shared after it?''',
        r'''The `copy` module has a function that copies everything all the way down.''',
        r'''Apply `changes` to the copy, never to `defaults`. `dict.update` can do it.''',
    ],
),
P(
    slug='top-scores', title='Top Scores', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Return the best n scores from a list without sorting or otherwise changing the list the caller passed in.',
    related=[
        {'slug': 'independent-settings', 'why': 'Also about handing back something new instead of changing the input.'},
        {'slug': 'count-distinct-objects', 'why': 'Asks which names point at the same object.'},
    ],
    statement=r'''Write `top_scores(scores, n)` which returns a **new list** with the `n` biggest scores, biggest first.

- If there are fewer than `n` scores, return all of them (still biggest first). `n >= 0`.
- The list `scores` must come back **exactly as it was**: same items in the same order. `scores.sort()` would change it.
- Equal scores can both appear.

**Examples**

```python
marks = [70, 95, 60, 88, 91]
top_scores(marks, 3)    # [95, 91, 88]
marks                   # [70, 95, 60, 88, 91]   (unchanged)
top_scores([5, 5, 1], 2)    # [5, 5]
```''',
    starter=r'''def top_scores(scores, n):
    """Return the n biggest scores, biggest first, without changing scores."""
    ...''',
    tests=r'''marks = [70, 95, 60, 88, 91]
assert top_scores(marks, 3) == [95, 91, 88]
assert marks == [70, 95, 60, 88, 91]
assert top_scores([5, 5, 1], 2) == [5, 5]
assert top_scores([3, 1, 2], 10) == [3, 2, 1]
assert top_scores([3, 1, 2], 0) == []
assert top_scores([], 3) == []
assert top_scores([1], 1) == [1]
assert top_scores([-1, -5, -3], 2) == [-1, -3]
assert top_scores([2.5, 2, 3.5], 2) == [3.5, 2.5]
data = [4, 2, 9, 7]
out = top_scores(data, 4)
assert data == [4, 2, 9, 7] and out == [9, 7, 4, 2] and out is not data
out.append(0)
assert data == [4, 2, 9, 7]
frozen = (3, 1, 2)
assert top_scores(frozen, 2) == [3, 2]
big = [(i * 7919) % 100003 for i in range(100000)]
keep = big[:]
assert top_scores(big, 3) == sorted(big, reverse=True)[:3] and big == keep''',
    solution=r'''def top_scores(scores, n):
    return sorted(scores, reverse=True)[:n]''',
    explanation=r'''`sorted(scores, reverse=True)` returns a **new** list, so the caller's list is left alone, and a slice `[:n]` takes the first `n` (a slice never raises, so asking for more than there are is fine). `scores.sort(reverse=True)` would sort the caller's list in place, which is a change nobody asked for, and it returns `None`.

It also works for a tuple, because `sorted` accepts anything you can loop over.''',
    hints=[
        r'''Which one makes a new list: `list.sort` or `sorted`?''',
        r'''Take the first `n` of the sorted list with a slice. What does a slice do when `n` is too big?''',
        r'''Make sure `scores` is the same after the call as before it.''',
    ],
),
P(
    slug='count-distinct-objects', title='Count Distinct Objects', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Count how many different objects a set of names points at, using identity (id) and not equality.',
    related=[
        {'slug': 'independent-settings', 'why': 'The reason a shallow copy shares inner objects.'},
        {'slug': 'top-scores', 'why': 'Another job about what is shared and what is new.'},
    ],
    statement=r'''Write `distinct_objects(*items)` which returns how many **different objects** the arguments are. Two arguments that are the very same object count once, even if they are passed twice; two **equal** but separate objects count twice.

- Compare by identity, the question `is` asks, and not by `==`.
- Do not use `set(items)`: lists cannot go in a set, and a set uses `==` for items that can.
- Any objects can be passed, including lists, dictionaries and numbers.

**Examples**

```python
a = [1]
b = a
c = [1]
distinct_objects(a, b, c)     # 2   (a and b are one list, c is another)
distinct_objects()            # 0
distinct_objects(a, a, a)     # 1
```''',
    starter=r'''def distinct_objects(*items):
    """Return how many different objects (by identity) were passed in."""
    ...''',
    tests=r'''a = [1]
b = a
c = [1]
assert distinct_objects(a, b, c) == 2
assert distinct_objects() == 0
assert distinct_objects(a, a, a) == 1
assert distinct_objects([], []) == 2
assert distinct_objects({}, {}, {}) == 3
d = {"k": [1]}
assert distinct_objects(d, d["k"], d["k"], d) == 2
assert distinct_objects(None, None) == 1
assert distinct_objects(a, c, [1], [1]) == 4
e = [1]
f = [e, e]
assert distinct_objects(f, f[0], f[1], e) == 2
assert distinct_objects(*[a] * 1000) == 1
assert distinct_objects(*[[i] for i in range(1000)]) == 1000
one = [0]
assert distinct_objects(*([one] * 500 + [[0]] * 1)) == 2
assert distinct_objects(True, True) == 1''',
    solution=r'''def distinct_objects(*items):
    return len({id(item) for item in items})''',
    explanation=r'''`id(obj)` is a number that is the same for the same object and different for two objects that are alive at the same time. So collecting the `id`s in a set and counting them counts objects by identity. A set of the objects themselves would ask `==` and `hash`, which fails for lists and would merge `[1]` and `[1]` in other cases.

All the arguments are alive during the call, so no two of them can share an `id` unless they are the same object.''',
    hints=[
        r'''`is` asks "same object?". Which built-in gives a number for that?''',
        r'''Collect those numbers in a set: a set drops repeats.''',
        r'''Do not put the objects themselves in the set: lists are not hashable.''',
    ],
),
]
