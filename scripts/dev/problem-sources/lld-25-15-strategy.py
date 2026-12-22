# LLD 25.15 (Strategy): a password policy made of swappable rules, a chooser that picks a strategy by rules, and a record merge with a strategy per field.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-15-strategy.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/15-strategy/README.md'

PROBLEMS = [
P(
    slug='strategy-password-policy', title='Strategy: A Password Policy Built From Swappable Rules', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Each rule is a small strategy; the policy only runs them in order and collects the messages, and adding a rule makes a new policy.',
    related=[
        {'slug': 'lld-checkout-discounts', 'why': 'Plug different rules into one checkout.'},
        {'slug': 'pricing-strategies', 'why': 'Choose a pricing rule by name.'},
    ],
    statement=r'''A **rule** is a function `rule(password)` that returns `None` when the password passes and any other value (a message) when it fails. Write the rule factories and `PasswordPolicy`.

Rule factories (each returns a rule):

- `min_length(n)`: `n` is an `int` of at least 1 (not a `bool`), else `ValueError`. Fails with `"at least n characters"` when `len(password) < n`.
- `has_digit()`: fails with `"needs a digit"` when there is no character `0` to `9`.
- `no_spaces()`: fails with `"no spaces allowed"` when the password contains a space.
- `max_repeat(k)`: `k` is an `int` of at least 1 (not a `bool`), else `ValueError`. Fails with `"no more than k repeated characters"` when the same character appears more than `k` times **in a row**.

`PasswordPolicy(rules=())`:

- every rule must be callable (`TypeError`); the policy keeps its **own copy** of the list.
- `check(password)` returns the list of failure messages, in rule order (empty when all rules pass). `password` must be a `str` (`TypeError`).
- `is_valid(password)` is `True` when `check` finds nothing.
- `with_rule(rule)` returns a **new** policy with the rule added at the end; the original is not changed.
- `rule_count()` is the number of rules.

**Example**

```python
policy = PasswordPolicy([min_length(8), has_digit()])
policy.check("abc")   # ['at least 8 characters', 'needs a digit']
```''',
    starter=r'''def min_length(n):
    ...


def has_digit():
    ...


def no_spaces():
    ...


def max_repeat(k):
    ...


class PasswordPolicy:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

policy = PasswordPolicy([min_length(8), has_digit(), no_spaces()])
assert policy.check("abc") == ["at least 8 characters", "needs a digit"]
assert policy.check("abcdefg1") == [] and policy.is_valid("abcdefg1") is True
assert policy.check("ab c") == ["at least 8 characters", "needs a digit", "no spaces allowed"]
assert policy.check("correct horse 9") == ["no spaces allowed"] and policy.is_valid("correct horse 9") is False
assert policy.check("abcdefg") == ["at least 8 characters", "needs a digit"]
assert policy.check("abcdefg9") == []
assert policy.rule_count() == 3
assert PasswordPolicy().check("anything") == [] and PasswordPolicy().rule_count() == 0 and PasswordPolicy().is_valid("")
assert min_length(1)("") == "at least 1 characters" and min_length(1)("a") is None
assert min_length(3)("ab") == "at least 3 characters" and min_length(3)("abc") is None and min_length(3)("abcd") is None
assert has_digit()("a0") is None and has_digit()("9") is None and has_digit()("abc") == "needs a digit" and has_digit()("") == "needs a digit"
assert no_spaces()("a\tb") is None
assert no_spaces()("a b") == "no spaces allowed" and no_spaces()("ab") is None and no_spaces()(" ") == "no spaces allowed"
assert max_repeat(2)("aaa") == "no more than 2 repeated characters"
assert max_repeat(2)("aabaa") is None and max_repeat(2)("") is None and max_repeat(2)("a") is None and max_repeat(2)("aa") is None
assert max_repeat(1)("aa") == "no more than 1 repeated characters" and max_repeat(1)("abab") is None
assert max_repeat(3)("xxxx") == "no more than 3 repeated characters" and max_repeat(3)("xxx-xxx") is None
assert max_repeat(2)("abbbc") is not None and max_repeat(2)("abcccc") is not None
p2 = policy.with_rule(max_repeat(2))
assert p2 is not policy and policy.rule_count() == 3 and p2.rule_count() == 4
assert p2.check("aaaaaaa1") == ["no more than 2 repeated characters"] and policy.check("aaaaaaa1") == []
assert p2.check("aaa") == ["at least 8 characters", "needs a digit", "no more than 2 repeated characters"]
rules = [has_digit()]
shared = PasswordPolicy(rules)
rules.append(no_spaces())
assert shared.rule_count() == 1 and shared.check("a b") == ["needs a digit"]
custom = PasswordPolicy([lambda pw: "bad start" if pw.startswith("x") else None, lambda pw: 0 if pw == "zero" else None])
assert custom.check("xyz") == ["bad start"] and custom.check("zero") == [0] and custom.check("fine") == []
assert PasswordPolicy(iter([has_digit()])).rule_count() == 1
for bad in (0, -2, 1.5, "8", None, True):
    assert raises(ValueError, min_length, bad), bad
    assert raises(ValueError, max_repeat, bad), bad
assert raises(TypeError, PasswordPolicy, [has_digit(), "not a rule"]) and raises(TypeError, PasswordPolicy, [None])
assert raises(TypeError, policy.with_rule, "rule") and policy.rule_count() == 3
for bad in (5, None, b"abc", ["a"]):
    assert raises(TypeError, policy.check, bad), bad''',
    solution=r'''def min_length(n):
    if type(n) is not int or n < 1:
        raise ValueError("n must be an int of at least 1")

    def rule(password):
        return None if len(password) >= n else "at least " + str(n) + " characters"

    return rule


def has_digit():
    def rule(password):
        return None if any(ch in "0123456789" for ch in password) else "needs a digit"

    return rule


def no_spaces():
    def rule(password):
        return "no spaces allowed" if " " in password else None

    return rule


def max_repeat(k):
    if type(k) is not int or k < 1:
        raise ValueError("k must be an int of at least 1")

    def rule(password):
        run = 0
        previous = None
        for ch in password:
            run = run + 1 if ch == previous else 1
            previous = ch
            if run > k:
                return "no more than " + str(k) + " repeated characters"
        return None

    return rule


class PasswordPolicy:
    def __init__(self, rules=()):
        self._rules = list(rules)
        for rule in self._rules:
            if not callable(rule):
                raise TypeError("every rule must be callable")

    def check(self, password):
        if type(password) is not str:
            raise TypeError("password must be a string")
        messages = []
        for rule in self._rules:
            result = rule(password)
            if result is not None:
                messages.append(result)
        return messages

    def is_valid(self, password):
        return not self.check(password)

    def with_rule(self, rule):
        return PasswordPolicy(self._rules + [rule])

    def rule_count(self):
        return len(self._rules)''',
    explanation=r'''Each rule is a strategy in its smallest form: a function with one agreed signature. The policy knows nothing about digits or spaces; it only runs the rules in order and collects what they return. That is why a new rule (even a lambda, as the test shows) needs no change to `PasswordPolicy`, which is the open/closed point of the pattern.

Two design choices are worth saying aloud in an interview. First, the policy copies the list it is given and `with_rule` builds a **new** policy, so nobody can change the rules of a policy that is already in use. Second, the checks compare with `is not None`, not with truthiness, so a rule may return any value as its message, including a falsy one such as `0`.''',
    hints=[
        r'''A rule is just a function from a string to `None` or a message; the policy loops over them.''',
        r'''Copy the rules with `list(rules)` in the constructor and build a new policy in `with_rule`.''',
        r'''For `max_repeat`, keep the length of the current run of equal characters and reset it to 1 when the character changes.''',
    ],
),
P(
    slug='strategy-chooser-by-rules', title='Strategy: Pick the Strategy by Ordered Rules', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Choose which strategy to run with a first-match list of conditions, a default, and a check that every name exists before anything runs.',
    related=[
        {'slug': 'pricing-strategies', 'why': 'Choose a pricing rule by name.'},
        {'slug': 'rank-drivers-strategies', 'why': 'Swap the ranking algorithm behind one call.'},
    ],
    statement=r'''Write `StrategyChooser(strategies, rules, default)`.

- `strategies` is a non-empty `dict` from a name (a string) to a callable (the strategy). A bad `strategies` raises `ValueError` (empty, a non-string name) or `TypeError` (not a dict, or a value that is not callable).
- `rules` is a list of `(predicate, name)` pairs. Each predicate must be callable (`TypeError`) and each name must exist in `strategies` (`ValueError`). `default` is the name used when no rule matches; it must exist too (`ValueError`).
- The chooser keeps its **own copy** of the dict and the list: changing them afterwards changes nothing.
- `choose(order)` returns the name of the **first** rule whose predicate returns a truthy value for `order`, else `default`. Predicates after the first match are not called.
- `apply(order)` runs the chosen strategy on `order` and returns its result.
- `names()` returns the sorted list of the strategy names.

**Example**

```python
chooser = StrategyChooser(
    {"free": lambda o: 0, "flat": lambda o: 5},
    [(lambda o: o["total"] >= 100, "free")],
    "flat",
)
chooser.apply({"total": 120})   # 0
chooser.apply({"total": 20})    # 5
```''',
    starter=r'''class StrategyChooser:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

strategies = {"free": lambda o: 0, "flat": lambda o: 5, "heavy": lambda o: o["kg"] * 2}
rules = [(lambda o: o["total"] >= 100, "free"), (lambda o: o["kg"] > 10, "heavy")]
chooser = StrategyChooser(strategies, rules, "flat")
assert chooser.choose({"total": 120, "kg": 20}) == "free"
assert chooser.choose({"total": 50, "kg": 20}) == "heavy"
assert chooser.choose({"total": 50, "kg": 2}) == "flat"
assert chooser.apply({"total": 120, "kg": 20}) == 0 and chooser.apply({"total": 50, "kg": 20}) == 40 and chooser.apply({"total": 50, "kg": 2}) == 5
assert chooser.choose({"total": 100, "kg": 1}) == "free" and chooser.choose({"total": 99, "kg": 10}) == "flat"
assert chooser.names() == ["flat", "free", "heavy"]
strategies["new"] = lambda o: 99
rules.append((lambda o: True, "new"))
strategies["flat"] = lambda o: -1
assert chooser.names() == ["flat", "free", "heavy"] and chooser.choose({"total": 1, "kg": 1}) == "flat" and chooser.apply({"total": 1, "kg": 1}) == 5
seen = []
def spy(name, answer):
    def predicate(order):
        seen.append(name)
        return answer
    return predicate
c2 = StrategyChooser({"a": len, "b": len, "c": len}, [(spy("p1", False), "a"), (spy("p2", 1), "b"), (spy("p3", True), "c")], "a")
assert c2.choose("xy") == "b" and seen == ["p1", "p2"]
assert c2.apply("xyz") == 3
assert StrategyChooser({"only": len}, [], "only").choose("anything") == "only"
assert StrategyChooser({"a": len, "b": len}, [(lambda o: 0, "b"), (lambda o: "", "b"), (lambda o: None, "b"), (lambda o: [], "b")], "a").choose(1) == "a"
assert StrategyChooser({"a": len, "b": len}, [(lambda o: "x", "b")], "a").choose(1) == "b"
def boom(order):
    raise KeyError("predicate failed")
assert raises(KeyError, StrategyChooser({"a": len}, [(boom, "a")], "a").choose, 1)
assert raises(ValueError, StrategyChooser, {}, [], "a")
assert raises(ValueError, StrategyChooser, {"a": len}, [], "missing")
assert raises(ValueError, StrategyChooser, {"a": len}, [(lambda o: True, "missing")], "a")
assert raises(ValueError, StrategyChooser, {5: len}, [], 5)
assert raises(TypeError, StrategyChooser, [("a", len)], [], "a") and raises(TypeError, StrategyChooser, None, [], "a")
assert raises(TypeError, StrategyChooser, {"a": "not callable"}, [], "a")
assert raises(TypeError, StrategyChooser, {"a": len}, [("not callable", "a")], "a") and raises(TypeError, StrategyChooser, {"a": len}, [(None, "a")], "a")''',
    solution=r'''class StrategyChooser:
    def __init__(self, strategies, rules, default):
        if type(strategies) is not dict:
            raise TypeError("strategies must be a dict")
        if not strategies:
            raise ValueError("strategies must not be empty")
        for name, strategy in strategies.items():
            if type(name) is not str:
                raise ValueError("strategy names must be strings")
            if not callable(strategy):
                raise TypeError("every strategy must be callable")
        self._strategies = dict(strategies)
        self._rules = []
        for predicate, name in rules:
            if not callable(predicate):
                raise TypeError("every predicate must be callable")
            if name not in self._strategies:
                raise ValueError("unknown strategy: " + str(name))
            self._rules.append((predicate, name))
        if default not in self._strategies:
            raise ValueError("unknown default strategy: " + str(default))
        self._default = default

    def choose(self, order):
        for predicate, name in self._rules:
            if predicate(order):
                return name
        return self._default

    def apply(self, order):
        return self._strategies[self.choose(order)](order)

    def names(self):
        return sorted(self._strategies)''',
    explanation=r'''The strategies are the algorithms; the chooser is the small piece that decides which one runs. Keeping that decision as data (an ordered list of condition and name) means a new business rule is one more line in the list, not another branch in a function that already has five.

All the checking happens in the constructor on purpose: a rule that names a strategy that does not exist should fail when the chooser is built, not at 3 a.m. when the first order of that kind arrives. The copy of the dict and the list is what makes the chooser safe to share: the test changes the originals afterwards and the chooser must not notice. First match wins and later predicates are never called, which matters when a predicate is expensive or has a side effect.''',
    hints=[
        r'''Validate everything in `__init__`: names are strings, values are callable, every rule name and the default exist.''',
        r'''`dict(strategies)` and a new list of pairs give the chooser its own copy.''',
        r'''Return from the loop at the first truthy predicate so the later ones never run.''',
    ],
),
P(
    slug='strategy-merge-records', title='Strategy: Merge Two Records With One Strategy per Field', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write the pure function where each field has its own merge strategy chosen from a table, with a default and an up-front check of the names.',
    related=[
        {'slug': 'python-solid-strategy-registry', 'why': 'Look strategies up by name in a registry.'},
        {'slug': 'pricing-strategies', 'why': 'Choose a rule by name.'},
    ],
    statement=r'''Two systems hold a record for the same customer and you must merge them. Write `merge_records(old, new, strategies, default="new")`.

Built-in merge strategies, chosen **by name**, each called with the old and the new value of a field that both records have:

| name | result |
|---|---|
| `"new"` | the new value |
| `"old"` | the old value |
| `"sum"` | `old + new` |
| `"max"` | the larger |
| `"min"` | the smaller |
| `"longer"` | the one with the larger `len`; on a tie the **old** one |

Rules:

- `old` and `new` are dicts (`TypeError` otherwise). `strategies` is a dict from field name to strategy name; fields it does not list use `default`.
- Every strategy name used (in `strategies` and `default`) must be one of the six, else `ValueError`, **even for a field that neither record has**.
- The result is a **new** dict. Its keys are the keys of `old` in their order, then the keys only `new` has. A field only one record has is copied as it is (no strategy runs). A field in both is merged with its strategy.
- The inputs are not changed. Errors raised by the operation itself (for example `sum` on a string and a number) pass through.

**Example**

```python
merge_records({"name": "Ann", "visits": 3}, {"name": "Anna", "visits": 2}, {"visits": "sum"})
# {'name': 'Anna', 'visits': 5}
```''',
    starter=r'''def merge_records(old, new, strategies, default="new"):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert merge_records({"name": "Ann", "visits": 3}, {"name": "Anna", "visits": 2}, {"visits": "sum"}) == {"name": "Anna", "visits": 5}
old = {"a": 1, "b": 2, "c": 3}
new = {"c": 30, "d": 40, "a": 10}
result = merge_records(old, new, {})
assert result == {"a": 10, "b": 2, "c": 30, "d": 40} and list(result) == ["a", "b", "c", "d"]
assert merge_records(old, new, {}, "old") == {"a": 1, "b": 2, "c": 3, "d": 40}
assert merge_records(old, new, {"a": "sum", "c": "max"}, "old") == {"a": 11, "b": 2, "c": 30, "d": 40}
assert merge_records({"x": 5}, {"x": 9}, {"x": "min"}) == {"x": 5} and merge_records({"x": 9}, {"x": 5}, {"x": "min"}) == {"x": 5}
assert merge_records({"x": 5}, {"x": 9}, {"x": "max"}) == {"x": 9} and merge_records({"x": 9}, {"x": 5}, {"x": "max"}) == {"x": 9}
assert type(merge_records({"x": 1}, {"x": 1.0}, {"x": "max"})["x"]) is int and type(merge_records({"x": 1}, {"x": 1.0}, {"x": "min"})["x"]) is int
assert merge_records({"s": "ab"}, {"s": "abc"}, {"s": "longer"}) == {"s": "abc"}
assert merge_records({"s": "abc"}, {"s": "ab"}, {"s": "longer"}) == {"s": "abc"}
assert merge_records({"s": "ab"}, {"s": "cd"}, {"s": "longer"}) == {"s": "ab"}
assert merge_records({"l": [1]}, {"l": [2, 3]}, {"l": "sum"}) == {"l": [1, 2, 3]}
assert merge_records({"s": "a"}, {"s": "b"}, {"s": "sum"}) == {"s": "ab"}
assert merge_records({}, {}, {}) == {} and merge_records({"a": 1}, {}, {}) == {"a": 1} and merge_records({}, {"a": 1}, {"a": "sum"}) == {"a": 1}
assert merge_records({"a": 1}, {}, {"a": "sum"}) == {"a": 1}
assert merge_records({"a": None}, {"a": 5}, {}) == {"a": 5} and merge_records({"a": 5}, {"a": None}, {}) == {"a": None}
assert merge_records({"a": 0}, {"a": 0}, {"a": "sum"}) == {"a": 0}
merged = merge_records({"k": [1]}, {"j": [2]}, {})
assert merged == {"k": [1], "j": [2]}
before_old, before_new = {"a": 1, "b": [1]}, {"a": 2, "c": 3}
merge_records(before_old, before_new, {"a": "sum"})
assert before_old == {"a": 1, "b": [1]} and before_new == {"a": 2, "c": 3}
out = merge_records(before_old, before_new, {})
out["z"] = 1
assert "z" not in before_old and "z" not in before_new
assert raises(ValueError, merge_records, {"a": 1}, {"a": 2}, {"a": "avg"})
assert raises(ValueError, merge_records, {"a": 1}, {"a": 2}, {"zzz": "avg"})
assert raises(ValueError, merge_records, {"a": 1}, {"a": 2}, {}, "avg")
assert raises(ValueError, merge_records, {}, {}, {"a": 5}) and raises(ValueError, merge_records, {}, {}, {}, None)
assert raises(TypeError, merge_records, [("a", 1)], {}, {}) and raises(TypeError, merge_records, {}, None, {}) and raises(TypeError, merge_records, {}, {}, None)
assert raises(TypeError, merge_records, {"a": "x"}, {"a": 1}, {"a": "sum"})
assert raises(TypeError, merge_records, {"a": 1}, {"a": "x"}, {"a": "max"})''',
    solution=r'''STRATEGIES = {
    "new": lambda old, new: new,
    "old": lambda old, new: old,
    "sum": lambda old, new: old + new,
    "max": lambda old, new: new if new > old else old,
    "min": lambda old, new: new if new < old else old,
    "longer": lambda old, new: new if len(new) > len(old) else old,
}


def merge_records(old, new, strategies, default="new"):
    if type(old) is not dict or type(new) is not dict or type(strategies) is not dict:
        raise TypeError("old, new and strategies must be dicts")
    for name in list(strategies.values()) + [default]:
        if name not in STRATEGIES:
            raise ValueError("unknown strategy: " + str(name))
    merged = {}
    for key, value in old.items():
        if key in new:
            merged[key] = STRATEGIES[strategies.get(key, default)](value, new[key])
        else:
            merged[key] = value
    for key, value in new.items():
        if key not in old:
            merged[key] = value
    return merged''',
    explanation=r'''The table `STRATEGIES` is the whole pattern: a name maps to a function with one signature, and `merge_records` never says what "sum" or "longer" means. Adding a seventh strategy is one line in the table and does not touch the merge loop.

Look at the validation order. The names are checked **before** any record is read, so a typo such as `"avg"` fails at once, even for a field that is absent today; otherwise the bug would stay hidden until the day a record with that field arrives. Also note that a field present in only one record is copied without running a strategy: there is nothing to merge, and running `sum` on `None` would only fail. The comparison `new > old` and `len(new) > len(old)` (strict) is what makes a tie keep the old value.''',
    hints=[
        r'''A dict from strategy name to a two-argument function is the strategy table.''',
        r'''Check every name in `strategies.values()` and the default before you touch the records.''',
        r'''Walk `old` first (merging when the key is in `new`), then add the keys only `new` has.''',
    ],
),
]
