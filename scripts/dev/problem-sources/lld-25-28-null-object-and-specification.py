# LLD 25.28 (Null Object and Specification): a null logger that removes every `if logger`, a Spec class with &, | and ~ that short-circuits, and a compiler from a rules dict to a specification.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-28-null-object-and-specification.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/28-null-object-and-specification/README.md'

PROBLEMS = [
P(
    slug='null-object-silent-logger', title='Null Object: A Logger That Does Nothing, and Only Nothing', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a NullLogger and a service that uses it when no logger is given, so the service has no "if logger" anywhere and still fails loudly.',
    related=[
        {'slug': 'lld-logger-framework', 'why': 'A fuller logger where a null logger belongs.'},
        {'slug': 'lld-testable-report-mailer', 'why': 'Another service whose collaborator is injected.'},
    ],
    statement=r'''Write three things.

1. `NullLogger`: has `info`, `warning` and `error`, each accepting `(message, *args, **fields)`, doing nothing and returning `None`. It is a **singleton**: `NullLogger() is NullLogger()`. Its `repr` is `"NullLogger()"`.
2. `NULL_LOGGER = NullLogger()`.
3. `PaymentService(logger=None)`:
   - With `logger=None` the service uses `NULL_LOGGER` (so `service.logger is NULL_LOGGER`). Any other logger must have callable `info`, `warning` and `error`, else `TypeError`. The service never tests whether the logger is `None` after the constructor.
   - `charge(amount)`: `amount` must be an `int` greater than 0 (a `bool` is not accepted). If it is not, call `logger.error("rejected: " + repr(amount))` and raise `ValueError`. Otherwise call `logger.info("charged: 5")` (with the amount) and return `"receipt-5"`.
   - `refund(amount)`: the same check, with the same error line; on success call `logger.warning("refund: 5")` and return `"refund-5"`.

A null object removes the `if`, not the **errors**: with the null logger a bad amount still raises `ValueError`.''',
    starter=r'''class NullLogger:
    ...


NULL_LOGGER = None


class PaymentService:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Recorder:
    def __init__(self):
        self.lines = []
    def info(self, message, *args, **fields):
        self.lines.append(("info", message))
    def warning(self, message, *args, **fields):
        self.lines.append(("warning", message))
    def error(self, message, *args, **fields):
        self.lines.append(("error", message))

assert NullLogger() is NullLogger() and NullLogger() is NULL_LOGGER and isinstance(NULL_LOGGER, NullLogger)
assert repr(NULL_LOGGER) == "NullLogger()"
assert NULL_LOGGER.info("a", 1, x=2) is None and NULL_LOGGER.info("a") is None and NULL_LOGGER.warning("a", 1, 2) is None and NULL_LOGGER.error("a", user="x", code=3) is None

quiet = PaymentService()
assert quiet.logger is NULL_LOGGER and PaymentService(None).logger is NULL_LOGGER
assert quiet.charge(5) == "receipt-5" and quiet.refund(7) == "refund-7"
assert raises(ValueError, quiet.charge, 0) and raises(ValueError, quiet.refund, -2)

rec = Recorder()
loud = PaymentService(rec)
assert loud.logger is rec
assert loud.charge(5) == "receipt-5" and loud.refund(2) == "refund-2"
assert rec.lines == [("info", "charged: 5"), ("warning", "refund: 2")]
rec.lines.clear()
for bad in (0, -1, 1.5, "5", None, True):
    assert raises(ValueError, loud.charge, bad) and raises(ValueError, loud.refund, bad), bad
assert rec.lines[0] == ("error", "rejected: 0") and rec.lines[1] == ("error", "rejected: 0")
assert rec.lines[2] == ("error", "rejected: -1")
assert ("error", "rejected: '5'") in rec.lines and ("error", "rejected: None") in rec.lines and ("error", "rejected: 1.5") in rec.lines
assert len(rec.lines) == 12 and all(kind == "error" for kind, _ in rec.lines)

class OnlyInfo:
    def info(self, message):
        pass

class NotCallable:
    info = warning = error = "nope"

class NoInfo(Recorder):
    info = None

class NoWarning(Recorder):
    warning = None

class NoError(Recorder):
    error = None

for bad_logger in (OnlyInfo(), NotCallable(), 5, "log", object(), NoInfo(), NoWarning(), NoError()):
    assert raises(TypeError, PaymentService, bad_logger), bad_logger

class FalsyLogger(Recorder):
    def __bool__(self):
        return False

falsy = FalsyLogger()
assert PaymentService(falsy).logger is falsy''',
    solution=r'''class NullLogger:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def info(self, message, *args, **fields):
        return None

    def warning(self, message, *args, **fields):
        return None

    def error(self, message, *args, **fields):
        return None

    def __repr__(self):
        return "NullLogger()"


NULL_LOGGER = NullLogger()


class PaymentService:
    def __init__(self, logger=None):
        if logger is None:
            logger = NULL_LOGGER
        for name in ("info", "warning", "error"):
            if not callable(getattr(logger, name, None)):
                raise TypeError("logger needs a callable " + name)
        self.logger = logger

    def _check(self, amount):
        if type(amount) is not int or amount <= 0:
            self.logger.error("rejected: " + repr(amount))
            raise ValueError("amount must be a positive int")

    def charge(self, amount):
        self._check(amount)
        self.logger.info("charged: " + str(amount))
        return "receipt-" + str(amount)

    def refund(self, amount):
        self._check(amount)
        self.logger.warning("refund: " + str(amount))
        return "refund-" + str(amount)''',
    explanation=r'''A null object is a **real object of the same type that does the neutral thing**, so every caller can use it without asking "is there a logger?". The saving is not only the `if`: it is the `if` that someone forgets in the one branch that matters. Here the service never mentions `None` after the constructor, where the null logger is swapped in once.

Two limits make it safe. It is only right where "do nothing" is the correct behaviour (logging, metrics, a disabled notifier), and it must not hide failures: the service still raises `ValueError` for a bad amount, the logger is not asked whether to. Note the check is `logger is None`, not `if not logger`: a logger that happens to define `__bool__` as false is still a logger, which the last test checks.''',
    hints=[
        r'''Replace `None` by `NULL_LOGGER` once, in the constructor, and use `self.logger` everywhere else.''',
        r'''Make the singleton with `__new__`, keeping the first instance on the class.''',
        r'''Use `logger is None`, not `if not logger`.''',
    ],
),
P(
    slug='spec-combinators-short-circuit', title='Specification: and, or, not, and Stop as Soon as You Know', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a Spec class that combines with &, | and ~, plus all_of and any_of, and does not evaluate the right side when the left side already decides.',
    related=[
        {'slug': 'lld-product-filters', 'why': 'Filters combined by rule objects.'},
        {'slug': 'lld-checkout-discounts', 'why': 'Rules that plug into one flow.'},
    ],
    statement=r'''Write `Spec`, a rule you can combine, and the helpers `all_of` and `any_of`.

- `Spec(predicate)`: `predicate` is a callable taking one item (`TypeError` if it is not callable). `spec.is_satisfied_by(item)` returns **exactly** `True` or `False` (not the predicate's raw return value).
- `a & b`, `a | b`: a new `Spec`. They **short-circuit**: `a & b` does not ask `b` when `a` is false; `a | b` does not ask `b` when `a` is true. The left side is always asked first.
- `~a`: a new `Spec` that is true when `a` is false.
- Combining with something that is not a `Spec` (`spec & 5`) raises `TypeError`.
- `all_of(*specs)`: true when every spec holds (**no specs: true**); `any_of(*specs)`: true when at least one holds (**no specs: false**). Both stop at the first spec that decides, in the order given, and raise `TypeError` straight away if an argument is not a `Spec`.
- Specs never change: combining creates new objects and leaves the originals working as before.''',
    starter=r'''class Spec:
    ...


def all_of(*specs):
    pass


def any_of(*specs):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def logged(name, answer, log):
    def predicate(item):
        log.append(name)
        return answer
    return Spec(predicate)

positive, even, small = Spec(lambda n: n > 0), Spec(lambda n: n % 2 == 0), Spec(lambda n: n < 10)
assert positive.is_satisfied_by(3) is True and positive.is_satisfied_by(-3) is False
assert Spec(lambda n: "yes").is_satisfied_by(1) is True and Spec(lambda n: 0).is_satisfied_by(1) is False and Spec(lambda n: None).is_satisfied_by(1) is False

both = positive & even
assert [both.is_satisfied_by(n) for n in (4, 3, -4, -3)] == [True, False, False, False]
either = positive | even
assert [either.is_satisfied_by(n) for n in (4, 3, -4, -3)] == [True, True, True, False]
neg = ~positive
assert [neg.is_satisfied_by(n) for n in (4, 0, -3)] == [False, True, True]
assert (~~positive).is_satisfied_by(5) is True and (~~positive).is_satisfied_by(-5) is False
assert isinstance(both, Spec) and isinstance(either, Spec) and isinstance(neg, Spec)

grid = range(-12, 13)
de_morgan = [(~(positive & even)).is_satisfied_by(n) == ((~positive) | (~even)).is_satisfied_by(n) for n in grid]
assert all(de_morgan)
mixed = (positive & even) | (~small & ~even)
assert [n for n in grid if mixed.is_satisfied_by(n)] == [n for n in grid if (n > 0 and n % 2 == 0) or (not n < 10 and not n % 2 == 0)]
assert positive.is_satisfied_by(3) is True and even.is_satisfied_by(3) is False

log = []
f, t = logged("f", False, log), logged("t", True, log)
assert (f & t).is_satisfied_by(1) is False and log == ["f"]
log.clear()
assert (t & f).is_satisfied_by(1) is False and log == ["t", "f"]
log.clear()
assert (t | f).is_satisfied_by(1) is True and log == ["t"]
log.clear()
assert (f | t).is_satisfied_by(1) is True and log == ["f", "t"]
log.clear()
assert (~f).is_satisfied_by(1) is True and log == ["f"]

for build_spec, expected in ((all_of, True), (any_of, False)):
    assert build_spec().is_satisfied_by(object()) is expected
assert all_of(positive).is_satisfied_by(1) is True and any_of(positive).is_satisfied_by(-1) is False
log.clear()
a, b, c = logged("a", True, log), logged("b", False, log), logged("c", True, log)
assert all_of(a, b, c).is_satisfied_by(0) is False and log == ["a", "b"]
log.clear()
assert any_of(b, a, c).is_satisfied_by(0) is True and log == ["b", "a"]
log.clear()
assert all_of(a, c).is_satisfied_by(0) is True and log == ["a", "c"]
log.clear()
assert any_of(b, b).is_satisfied_by(0) is False and log == ["b", "b"]
assert all_of(positive, even, small).is_satisfied_by(8) is True and all_of(positive, even, small).is_satisfied_by(12) is False
assert any_of(positive, even).is_satisfied_by(-2) is True and any_of(positive, even).is_satisfied_by(-3) is False

assert raises(TypeError, Spec, 5) and raises(TypeError, Spec, None) and raises(TypeError, Spec, "x")
assert raises(TypeError, lambda: positive & 5) and raises(TypeError, lambda: positive | None) and raises(TypeError, lambda: 5 & positive)
assert raises(TypeError, all_of, positive, lambda n: True) and raises(TypeError, any_of, 5)
assert raises(TypeError, all_of, positive, 5, even) and raises(TypeError, any_of, even, "x", positive)''',
    solution=r'''class Spec:
    def __init__(self, predicate):
        if not callable(predicate):
            raise TypeError("predicate must be callable")
        self._predicate = predicate

    def is_satisfied_by(self, item):
        return bool(self._predicate(item))

    def __and__(self, other):
        if not isinstance(other, Spec):
            return NotImplemented
        return Spec(lambda item: self.is_satisfied_by(item) and other.is_satisfied_by(item))

    def __or__(self, other):
        if not isinstance(other, Spec):
            return NotImplemented
        return Spec(lambda item: self.is_satisfied_by(item) or other.is_satisfied_by(item))

    def __invert__(self):
        return Spec(lambda item: not self.is_satisfied_by(item))


def _check(specs):
    for spec in specs:
        if not isinstance(spec, Spec):
            raise TypeError("every argument must be a Spec")
    return specs


def all_of(*specs):
    _check(specs)
    return Spec(lambda item: all(spec.is_satisfied_by(item) for spec in specs))


def any_of(*specs):
    _check(specs)
    return Spec(lambda item: any(spec.is_satisfied_by(item) for spec in specs))''',
    explanation=r'''A specification turns a condition into a **value**: you can name it, pass it around, combine it and test it on its own, instead of burying it in an `if` inside a loop. The operators give the combinators the shape of the maths (`&`, `|`, `~`), and because each returns a new `Spec` the originals stay usable, which is why one `positive` appears in many combinations in the test.

Short-circuiting is more than speed. Rules often guard each other (`has_account & balance_ok`): if the right side ran when the left is false, it could fail on exactly the item the left side rejected. The tests record the order of evaluation to pin this down. Returning `NotImplemented` for foreign operands lets Python raise its normal `TypeError`, and converting to `bool` keeps callers from depending on whatever a predicate happened to return.''',
    hints=[
        r'''`and` and `or` already short-circuit; use them inside the lambda and call `is_satisfied_by` on each side.''',
        r'''Return `NotImplemented` from `__and__` and `__or__` when the other side is not a `Spec`.''',
        r'''`all(... for spec in specs)` stops at the first false; an empty `all` is true and an empty `any` is false.''',
    ],
),
P(
    slug='spec-compile-rules-dict', title='Specification: Compile a Rules Dictionary Into a Filter', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write compile_rules, which turns a plain dict such as {"price": {"lt": 10}, "any": [...], "not": {...}} into a function that tests an item.',
    related=[
        {'slug': 'spec-combinators-short-circuit', 'why': 'The Spec class this compiler could build on.'},
        {'slug': 'lld-testable-feature-flags', 'why': 'Rules you can switch and test.'},
    ],
    statement=r'''Write `compile_rules(rules)`, which checks the rules once and returns a function `matches(item)` returning `True` or `False`.

`rules` is a `dict` (`TypeError` otherwise). Every key is one of:

- a **field name** whose value is a dict of conditions, `{operator: operand, ...}`; all of them must hold. Operators: `eq`, `ne`, `lt`, `le`, `gt`, `ge` (the usual comparisons), `in` (the item's value is in the operand, which must be a list, tuple or set), `contains` (the operand is in the item's value, for example a tag in a list or a word in a string);
- `"any"`: a list of rule dicts; true when **at least one** matches (an empty list never matches);
- `"not"`: one rule dict; true when it does **not** match.

All keys must hold together, so `{}` matches every item.

Rules for edge cases:

- A condition on a field the item does not have is **false**, whatever the operator (so `ne` means "present and different").
- A comparison between values that Python cannot compare (a `str` with an `int`) is false, not an error.
- A bad rule is reported when compiling, not when matching: an unknown operator is `ValueError("unknown operator: foo")`; `in` with an operand that is not a list, tuple or set is `ValueError`; a field's conditions that are not a dict, or `any` that is not a list of dicts, is `TypeError`.
- `matches(item)` raises `TypeError` if the item is not a `dict`.

**Example**

```python
m = compile_rules({"price": {"lt": 10}, "tag": {"in": ["a", "b"]}})
m({"price": 5, "tag": "a"})    # True
m({"price": 50, "tag": "a"})   # False
```''',
    starter=r'''import operator


def compile_rules(rules):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

m = compile_rules({"price": {"lt": 10}, "tag": {"in": ["a", "b"]}})
assert m({"price": 5, "tag": "a"}) is True and m({"price": 50, "tag": "a"}) is False and m({"price": 5, "tag": "z"}) is False and m({"price": 9.5, "tag": "b", "extra": 1}) is True
assert compile_rules({})({"x": 1}) is True and compile_rules({})({}) is True

item = {"n": 5}
for op, operand, expected in (("eq", 5, True), ("eq", 6, False), ("ne", 5, False), ("ne", 6, True), ("lt", 5, False), ("lt", 6, True), ("le", 5, True), ("le", 4, False), ("gt", 5, False), ("gt", 4, True), ("ge", 5, True), ("ge", 6, False)):
    assert compile_rules({"n": {op: operand}})(item) is expected, (op, operand)

assert compile_rules({"n": {"gt": 1, "lt": 10}})({"n": 5}) is True
assert compile_rules({"n": {"gt": 1, "lt": 10}})({"n": 10}) is False and compile_rules({"n": {"gt": 1, "lt": 10}})({"n": 1}) is False
assert compile_rules({"a": {"eq": 1}, "b": {"eq": 2}})({"a": 1, "b": 2}) is True
assert compile_rules({"a": {"eq": 1}, "b": {"eq": 2}})({"a": 1, "b": 3}) is False and compile_rules({"a": {"eq": 1}, "b": {"eq": 2}})({"a": 0, "b": 2}) is False
assert compile_rules({"n": {}})({}) is True

for ops in ("ne", "eq", "lt", "in", "contains"):
    operand = [1] if ops == "in" else 1
    assert compile_rules({"missing": {ops: operand}})({"other": 1}) is False, ops
assert compile_rules({"s": {"lt": 5}})({"s": "abc"}) is False and compile_rules({"s": {"ge": 5}})({"s": None}) is False
assert compile_rules({"s": {"in": ["a"]}})({"s": ["a"]}) is False

assert compile_rules({"c": {"in": ("x", "y")}})({"c": "y"}) is True and compile_rules({"c": {"in": {"x", "y"}}})({"c": "x"}) is True
assert compile_rules({"c": {"in": [None, "x"]}})({}) is False and compile_rules({"c": {"in": {"a"}}})({"c": ["a"]}) is False
assert compile_rules({"c": {"in": []}})({"c": "x"}) is False
assert compile_rules({"tags": {"contains": "sale"}})({"tags": ["new", "sale"]}) is True and compile_rules({"tags": {"contains": "sale"}})({"tags": ["new"]}) is False
assert compile_rules({"name": {"contains": "nan"}})({"name": "banana"}) is True and compile_rules({"name": {"contains": "x"}})({"name": "banana"}) is False
assert compile_rules({"n": {"contains": 1}})({"n": 5}) is False

anyr = compile_rules({"any": [{"a": {"eq": 1}}, {"b": {"eq": 2}}]})
assert anyr({"a": 1}) is True and anyr({"b": 2}) is True and anyr({"a": 0, "b": 0}) is False and anyr({}) is False
assert compile_rules({"any": []})({"a": 1}) is False
combined = compile_rules({"k": {"eq": "x"}, "any": [{"a": {"eq": 1}}, {"b": {"eq": 2}}]})
assert combined({"k": "x", "b": 2}) is True and combined({"k": "y", "b": 2}) is False and combined({"k": "x"}) is False

notr = compile_rules({"not": {"a": {"eq": 1}}})
assert notr({"a": 2}) is True and notr({"a": 1}) is False and notr({}) is True
assert compile_rules({"not": {}})({"a": 1}) is False
nested = compile_rules({"price": {"lt": 100}, "not": {"any": [{"tag": {"eq": "old"}}, {"stock": {"eq": 0}}]}})
assert nested({"price": 5, "tag": "new", "stock": 3}) is True and nested({"price": 5, "tag": "old", "stock": 3}) is False and nested({"price": 5, "tag": "new", "stock": 0}) is False and nested({"price": 500, "tag": "new", "stock": 3}) is False

for bad_rules in ({"n": {"bogus": 1}}, {"n": {"eq": 1, "wat": 2}}, {"not": {"n": {"zzz": 1}}}, {"any": [{"n": {"zzz": 1}}]}):
    assert raises(ValueError, compile_rules, bad_rules), bad_rules
try:
    compile_rules({"n": {"foo": 1}})
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "unknown operator: foo", str(error)
assert raises(ValueError, compile_rules, {"n": {"in": 5}}) and raises(ValueError, compile_rules, {"n": {"in": "abc"}}) and raises(ValueError, compile_rules, {"n": {"in": None}})
for bad_rules in (None, [], "x", 5):
    assert raises(TypeError, compile_rules, bad_rules), bad_rules
assert raises(TypeError, compile_rules, {"n": 5}) and raises(TypeError, compile_rules, {"n": ["eq", 1]}) and raises(TypeError, compile_rules, {"any": {"a": {"eq": 1}}}) and raises(TypeError, compile_rules, {"any": [5]}) and raises(TypeError, compile_rules, {"any": ({"a": {"eq": 1}},)}) and raises(TypeError, compile_rules, {"not": 5})
for bad_item in (None, [], "x", 5, (("a", 1),)):
    assert raises(TypeError, m, bad_item), bad_item''',
    solution=r'''import operator

_COMPARE = {"eq": operator.eq, "ne": operator.ne, "lt": operator.lt, "le": operator.le, "gt": operator.gt, "ge": operator.ge}


def _condition(field, op, operand):
    if op in _COMPARE:
        compare = _COMPARE[op]

        def check(item):
            if field not in item:
                return False
            try:
                return bool(compare(item[field], operand))
            except TypeError:
                return False
    elif op == "in":
        if not isinstance(operand, (list, tuple, set)):
            raise ValueError("in needs a list, tuple or set")

        def check(item):
            if field not in item:
                return False
            try:
                return item[field] in operand
            except TypeError:
                return False
    elif op == "contains":
        def check(item):
            if field not in item:
                return False
            try:
                return operand in item[field]
            except TypeError:
                return False
    else:
        raise ValueError("unknown operator: " + str(op))
    return check


def compile_rules(rules):
    if not isinstance(rules, dict):
        raise TypeError("rules must be a dict")
    checks = []
    for key, value in rules.items():
        if key == "any":
            if not isinstance(value, list) or not all(isinstance(v, dict) for v in value):
                raise TypeError("any needs a list of rule dicts")
            subs = [compile_rules(v) for v in value]
            checks.append(lambda item, subs=subs: any(sub(item) for sub in subs))
        elif key == "not":
            sub = compile_rules(value)
            checks.append(lambda item, sub=sub: not sub(item))
        else:
            if not isinstance(value, dict):
                raise TypeError("conditions for " + str(key) + " must be a dict")
            for op, operand in value.items():
                checks.append(_condition(key, op, operand))

    def matches(item):
        if not isinstance(item, dict):
            raise TypeError("item must be a dict")
        return all(check(item) for check in checks)

    return matches''',
    explanation=r'''This is the step from a specification **class** to a specification **language**: the rule is data (it can come from JSON, a config file or a database row) and `compile_rules` turns it into a function once. Compiling first is the point of the exercise. A typo in an operator is reported when the rules are loaded, not at 3 a.m. when the first item that reaches that rule arrives, and the work of reading the dict is not repeated for every item.

The edge cases are decisions you should state out loud. A missing field makes every condition false, including `ne`, so that "price is not 5" cannot match an item that has no price at all. Incomparable values (`"abc" < 5`) are a failed condition rather than a crash, because a filter over messy data should not stop at the first odd row. `any` and `not` are the OR and NOT of the pattern, and `not` of an empty rule dict is false because the empty rule matches everything.''',
    hints=[
        r'''Build one small function per condition with a helper, and collect them in a list; `matches` is `all(...)` over that list.''',
        r'''Check `field not in item` first and return `False`, then wrap the comparison in `try/except TypeError`.''',
        r'''Handle `any` and `not` by compiling the nested dicts recursively, at compile time.''',
    ],
),
]
