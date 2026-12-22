# LLD 31.4 (Worked Payroll): pay in integer cents across a hierarchy, report plugins that register themselves, and a payroll run that isolates failures.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-31-04-worked-payroll.py
LECTURE = 'lld/31-oop-pillar-3-inheritance/04-worked-payroll-and-interview-prep/README.md'

PROBLEMS = [
P(
    slug='payroll-pay-in-cents', title='Payroll: Four Kinds of Employee, Paid in Whole Cents', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write an Employee base and four subclasses that override only pay(), with money in integer cents and every division rounded half up.',
    related=[
        {'slug': 'oop-employee-payroll', 'why': 'The first version of this hierarchy.'},
        {'slug': 'lld-employee-payroll', 'why': 'The same idea behind an abstract base.'},
    ],
    statement=r'''All money is an `int` number of **cents**; never use floats. Write:

- `Employee(name)`: `name` a non-empty string (after `strip()`), else `ValueError`. `pay()` raises `NotImplementedError`. `summary()` returns `"<name>: <pay as dollars>"` with exactly two decimals, e.g. `1150000` cents is `"11500.00"`. `Employee` is a plain base: it does not know any subclass.
- `Salaried(name, annual)`: `annual` cents. `pay()` is the **monthly** pay: `annual / 12` rounded half up.
- `Hourly(name, rate, hours)`: `pay()` is `rate` for each of the first 160 hours and `rate * 1.5` for each hour beyond 160, with the overtime part rounded half up.
- `Commission(name, base, sales, bp)`: `bp` is **basis points** (1% is 100). `pay()` is `base` plus `sales * bp / 10000` rounded half up.
- `Manager(Salaried)`: `Manager(name, annual, team_size)`; `pay()` is the salaried pay (use `super()`) plus 50000 cents for each team member.

Every number argument must be an `int` (not `bool`) and not negative, else `ValueError`.

Two functions that must **not** look at types: `total_payroll(staff)` returns the sum of `pay()`; `payslips(staff)` returns the list of `summary()` strings sorted by employee name.

**Examples**

```python
Salaried("Ann", 12_000_000).pay()      # 1000000
Hourly("Bob", 1001, 161).pay()         # 161662   (160 * 1001 + 1501.5 rounded up)
```''',
    starter=r'''class Employee:
    ...


class Salaried(Employee):
    ...


class Hourly(Employee):
    ...


class Commission(Employee):
    ...


class Manager(Salaried):
    ...


def total_payroll(staff):
    ...


def payslips(staff):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert Salaried("Ann", 12_000_000).pay() == 1_000_000
assert Salaried("t", 18).pay() == 2 and Salaried("t", 17).pay() == 1 and Salaried("t", 19).pay() == 2 and Salaried("t", 17).pay() == 1 and Salaried("t", 0).pay() == 0
assert Salaried("t", 5).pay() == 0 and Salaried("t", 6).pay() == 1
assert Hourly("Bob", 2000, 10).pay() == 20_000
assert Hourly("Bob", 2000, 160).pay() == 320_000
assert Hourly("Bob", 2000, 170).pay() == 350_000
assert Hourly("Bob", 1001, 161).pay() == 161_662
assert Hourly("Bob", 1000, 161).pay() == 161_500 and Hourly("Bob", 1001, 162).pay() == 160_160 + 3003 and Hourly("Bob", 1001, 0).pay() == 0
assert Commission("Cy", 100_000, 1, 5000).pay() == 100_001
assert Commission("Cy", 100_000, 1_234_567, 250).pay() == 130_864
assert Commission("Cy", 0, 1000, 50).pay() == 5 and Commission("Cy", 7, 0, 0).pay() == 7
assert Commission("Cy", 0, 3, 1666).pay() == 0 and Commission("Cy", 0, 3, 1667).pay() == 1
m = Manager("Mo", 12_000_000, 3)
assert m.pay() == 1_150_000 and Manager("Mo", 12_000_000, 0).pay() == 1_000_000
assert isinstance(m, Salaried) and isinstance(m, Employee) and not isinstance(Salaried("s", 1), Manager)
assert m.summary() == "Mo: 11500.00" and Salaried("Ann", 12).summary() == "Ann: 0.01" and Salaried("Z", 1200).summary() == "Z: 1.00" and Salaried("Z", 0).summary() == "Z: 0.00"
assert raises(NotImplementedError, Employee("x").pay)
assert Employee("x").name == "x"
staff = [Hourly("Bob", 2000, 10), Salaried("Ann", 12_000_000), Manager("Cat", 12_000_000, 1), Commission("Dee", 0, 100_000, 100)]
assert total_payroll(staff) == 20_000 + 1_000_000 + 1_050_000 + 1_000
assert total_payroll([]) == 0
assert payslips(staff) == ["Ann: 10000.00", "Bob: 200.00", "Cat: 10500.00", "Dee: 10.00"]
class Intern(Employee):
    def pay(self):
        return 5000
assert total_payroll(staff + [Intern("Eve")]) == total_payroll(staff) + 5000 and payslips([Intern("Eve")]) == ["Eve: 50.00"]
for bad in ("", "  ", 5, None):
    assert raises(ValueError, Employee, bad), bad
for bad in (-1, 1.5, True, "5", None):
    assert raises(ValueError, Salaried, "x", bad), bad
    assert raises(ValueError, Hourly, "x", bad, 1), bad
    assert raises(ValueError, Hourly, "x", 1, bad), bad
    assert raises(ValueError, Commission, "x", bad, 1, 1), bad
    assert raises(ValueError, Commission, "x", 1, bad, 1), bad
    assert raises(ValueError, Commission, "x", 1, 1, bad), bad
    assert raises(ValueError, Manager, "x", 1, bad), bad
assert raises(ValueError, Manager, "", 1, 1) and raises(ValueError, Manager, "x", -5, 1)''',
    solution=r'''def _cents(value):
    if type(value) is not int or value < 0:
        raise ValueError("amounts must be non-negative ints")
    return value


class Employee:
    def __init__(self, name):
        if type(name) is not str or not name.strip():
            raise ValueError("name must be a non-empty string")
        self.name = name

    def pay(self):
        raise NotImplementedError("subclasses must implement pay")

    def summary(self):
        cents = self.pay()
        return f"{self.name}: {cents // 100}.{cents % 100:02d}"


class Salaried(Employee):
    def __init__(self, name, annual):
        super().__init__(name)
        self.annual = _cents(annual)

    def pay(self):
        return (self.annual + 6) // 12


class Hourly(Employee):
    def __init__(self, name, rate, hours):
        super().__init__(name)
        self.rate = _cents(rate)
        self.hours = _cents(hours)

    def pay(self):
        regular = min(self.hours, 160)
        extra = max(self.hours - 160, 0)
        return self.rate * regular + (self.rate * 3 * extra + 1) // 2


class Commission(Employee):
    def __init__(self, name, base, sales, bp):
        super().__init__(name)
        self.base = _cents(base)
        self.sales = _cents(sales)
        self.bp = _cents(bp)

    def pay(self):
        return self.base + (self.sales * self.bp + 5000) // 10000


class Manager(Salaried):
    def __init__(self, name, annual, team_size):
        super().__init__(name, annual)
        self.team_size = _cents(team_size)

    def pay(self):
        return super().pay() + 50000 * self.team_size


def total_payroll(staff):
    return sum(e.pay() for e in staff)


def payslips(staff):
    return [e.summary() for e in sorted(staff, key=lambda e: e.name)]''',
    explanation=r'''The design is the one from the lecture: the base class holds what is shared (`name`, `summary`), each subclass overrides **only** `pay`, and the two functions at the bottom never ask what kind of employee they have. `Manager` calls `super().pay()` so a change to the way a salary is divided reaches managers too.

Money is where hierarchies like this go wrong quietly. Integer cents plus an explicit half-up rule (`(x + half) // whole`) gives the same answer on every machine, while `0.1 * 3`-style float maths does not. `type(x) is int` keeps `True` from slipping in as a one-cent amount.''',
    hints=[
        r'''Round a division half up with integers: `(numerator + denominator // 2) // denominator`.''',
        r'''Overtime is `rate * 3 * extra / 2`: do the multiplication first and round once.''',
        r'''`Manager` should call `super().pay()` and add its own part.''',
    ],
),
P(
    slug='payroll-report-plugins-register-themselves', title='Payroll: Report Plugins That Register Themselves', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a Report base class with a template method and an __init_subclass__ hook, so adding a report is writing one subclass and nothing else.',
    related=[
        {'slug': 'lld-report-template', 'why': 'The template method behind render().'},
        {'slug': 'whiteboard-plugin-registry', 'why': 'A registry written by hand.'},
    ],
    statement=r'''Write `Report`, a base class for report plugins.

**Registration** (when a subclass is *defined*): a subclass that defines its **own** class attribute `name` (looked up in the class's own `__dict__`, not inherited) is registered under that name. A subclass without its own `name` (an intermediate base, or a child of a plugin) is not registered. A name must be a string matching `[a-z][a-z0-9_]*`, else `ValueError`; a second class with a name that is already taken raises `ValueError("duplicate report name: <name>")`. A failed registration must not change the registry.

**Class methods**

- `Report.names()`: the sorted list of registered names.
- `Report.create(name, *args, **kwargs)`: build an instance of the plugin; an unknown name raises `ValueError("unknown report: <name>; known: a, b")` with the known names sorted and joined by `", "`.

**Template method** `render(rows)` on instances: the output is the lines joined with `"\n"`, in this order: `header(rows)` if it returns something other than `None`, then `line(row)` for each row, then `footer(rows)` if not `None`. `header` and `footer` return `None` by default; `line(row)` raises `NotImplementedError` by default. `rows` must be a list or tuple, else `TypeError`.

**Examples**

```python
class Csv(Report):
    name = "csv"
    def line(self, row): return ",".join(map(str, row))
Report.create("csv").render([(1, 2), (3, 4)])    # '1,2\n3,4'
```''',
    starter=r'''class Report:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def text_of(call, *args):
    try:
        call(*args)
    except Exception as error:
        return type(error).__name__ + ": " + str(error)
    return None

def make(name, **extra):
    return type("Made", (Report,), dict(name=name, **extra))

assert Report.names() == []
class Csv(Report):
    name = "csv"
    def line(self, row):
        return ",".join(str(x) for x in row)
class Table(Report):
    name = "table"
    def header(self, rows):
        return "== %d rows ==" % len(rows)
    def line(self, row):
        return " | ".join(str(x) for x in row)
    def footer(self, rows):
        return "== end =="
assert Report.names() == ["csv", "table"]
assert isinstance(Report.create("csv"), Csv) and type(Report.create("table")) is Table
assert Report.create("csv").render([(1, 2), (3, 4)]) == "1,2\n3,4"
assert Report.create("table").render([("a", 1), ("b", 2)]) == "== 2 rows ==\na | 1\nb | 2\n== end =="
assert Csv().render([]) == "" and Table().render(()) == "== 0 rows ==\n== end =="
assert Csv().render(((9,),)) == "9"
class Fancy(Csv):
    pass
class Loud(Csv):
    name = "loud"
    def line(self, row):
        return Csv.line(self, row).upper()
assert Report.names() == ["csv", "loud", "table"] and Report.create("loud").render([("a", "b")]) == "A,B"
class Base(Report):
    pass
class Child(Base):
    name = "child"
    def line(self, row):
        return "x"
assert Report.names() == ["child", "csv", "loud", "table"] and Report.create("child").render([1, 2]) == "x\nx"
assert Fancy.name == "csv" and Report.create("csv").__class__ is Csv
assert text_of(make, "csv") == "ValueError: duplicate report name: csv"
assert Report.names() == ["child", "csv", "loud", "table"]
for bad in ("Bad", "9lives", "has space", "dash-ed", "", "\\u00fcn"):
    assert raises(ValueError, make, bad), bad
for bad in (5, None, ["x"]):
    assert raises(ValueError, make, bad), bad
assert Report.names() == ["child", "csv", "loud", "table"]
class Snake(Report):
    name = "snake_case_2"
assert "snake_case_2" in Report.names()
assert text_of(Report.create, "nope") == "ValueError: unknown report: nope; known: child, csv, loud, snake_case_2, table"
assert raises(ValueError, Report.create, None) and raises(ValueError, Report.create, "CSV")
assert raises(NotImplementedError, Report.create("snake_case_2").render, [1])
assert Report.create("snake_case_2").render([]) == ""
assert raises(TypeError, Csv().render, "ab") and raises(TypeError, Csv().render, None) and raises(TypeError, Csv().render, {1: 2})
class WithArgs(Report):
    name = "with_args"
    def __init__(self, sep=",", upper=False):
        self.sep, self.upper = sep, upper
    def line(self, row):
        text = self.sep.join(str(x) for x in row)
        return text.upper() if self.upper else text
assert Report.create("with_args", ";", upper=True).render([("a", "b")]) == "A;B"
assert Report.create("with_args").render([("a", "b")]) == "a,b"
class Blank(Report):
    name = "blank"
    def header(self, rows):
        return ""
    def line(self, row):
        return str(row)
assert Report.create("blank").render([1]) == "\n1" and Report.create("blank").render([]) == ""''',
    solution=r'''import re


class Report:
    _registry = {}

    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        if "name" not in cls.__dict__:
            return
        name = cls.__dict__["name"]
        if type(name) is not str or not re.fullmatch(r"[a-z][a-z0-9_]*", name):
            raise ValueError("a report name must match [a-z][a-z0-9_]*")
        if name in Report._registry:
            raise ValueError(f"duplicate report name: {name}")
        Report._registry[name] = cls

    @classmethod
    def names(cls):
        return sorted(Report._registry)

    @classmethod
    def create(cls, name, *args, **kwargs):
        if name not in Report._registry:
            raise ValueError(f"unknown report: {name}; known: " + ", ".join(sorted(Report._registry)))
        return Report._registry[name](*args, **kwargs)

    def header(self, rows):
        return None

    def footer(self, rows):
        return None

    def line(self, row):
        raise NotImplementedError("subclasses must implement line")

    def render(self, rows):
        if not isinstance(rows, (list, tuple)):
            raise TypeError("rows must be a list or tuple")
        parts = [self.header(rows)]
        parts += [self.line(row) for row in rows]
        parts.append(self.footer(rows))
        return "\n".join(p for p in parts if p is not None)''',
    explanation=r'''`__init_subclass__` runs once for every class that inherits from `Report`, at the moment it is defined. That is the registry: a new report is one `class ...(Report)` with a `name`, and the code that lists or creates reports never changes (open for extension, closed for modification).

Two details carry the lesson. Checking `"name" in cls.__dict__` (not `cls.name`) keeps a child of a plugin from re-registering its parent's name, and `render` is a template method: it fixes the order (header, lines, footer) and subclasses fill in the steps. The name is validated before it is stored, so a bad plugin cannot leave a half-registered entry.''',
    hints=[
        r'''Use `cls.__dict__` to see whether the subclass defines `name` itself.''',
        r'''Validate the name and check for a duplicate **before** writing to the registry.''',
        r'''In `render`, build a list of parts and join only those that are not `None`.''',
    ],
),
P(
    slug='payroll-run-isolates-failures', title='Payroll: One Bad Employee Must Not Stop the Run', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a payroll run that calls pay() on anything with a name and a pay method, records failures one by one, and still returns everyone who could be paid.',
    related=[
        {'slug': 'notification-dispatcher', 'why': 'The same shape: one call per object, failures collected.'},
        {'slug': 'oop-employee-payroll', 'why': 'The employee classes this run can be used with.'},
    ],
    statement=r'''Write `run_payroll(staff)` for an iterable of objects that have a `name` and a `pay()` method. It never checks the **class** of an employee (duck typing), and it never lets one employee stop the run.

For each employee, in order:

1. If `name` is missing or is not a non-empty string, record a failure `("<unnamed>", "TypeError: employee needs a name")`.
2. If that name was already seen **before in this run** (paid or failed), record `(name, "ValueError: duplicate name")` and do not call `pay()`.
3. If there is no callable `pay`, record `(name, "TypeError: no pay method")`.
4. Call `pay()`. If it raises, record `(name, "<ErrorTypeName>: <message>")`.
5. If the result is not an `int` (a `bool` is not) or is negative, record `(name, "ValueError: pay must be a non-negative int")`.
6. Otherwise the employee is paid `(name, amount)`.

Return a dict `{"paid": [...], "failed": [...], "total": n}`: `paid` sorted by name, `failed` in the order they were found, `total` the sum of the amounts paid. If `staff` is not iterable, raise `TypeError`.

**Examples**

```python
class E:
    def __init__(self, name, amount): self.name, self.amount = name, amount
    def pay(self): return self.amount
run_payroll([E("b", 5), E("a", 3)])   # {'paid': [('a', 3), ('b', 5)], 'failed': [], 'total': 8}
```''',
    starter=r'''def run_payroll(staff):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class E:
    def __init__(self, name, amount):
        self.name, self.amount = name, amount
    def pay(self):
        if isinstance(self.amount, Exception):
            raise self.amount
        return self.amount
assert run_payroll([E("b", 5), E("a", 3)]) == {"paid": [("a", 3), ("b", 5)], "failed": [], "total": 8}
assert run_payroll([]) == {"paid": [], "failed": [], "total": 0}
r = run_payroll([E("a", 3), E("bad", ValueError("negative hours")), E("c", 4)])
assert r["paid"] == [("a", 3), ("c", 4)] and r["failed"] == [("bad", "ValueError: negative hours")] and r["total"] == 7
r = run_payroll([E("x", ZeroDivisionError("division by zero")), E("y", KeyError("k"))])
assert r["failed"] == [("x", "ZeroDivisionError: division by zero"), ("y", "KeyError: 'k'")] and r["total"] == 0 and r["paid"] == []
r = run_payroll([E("a", 1), E("a", 2), E("b", 3)])
assert r["paid"] == [("a", 1), ("b", 3)] and r["failed"] == [("a", "ValueError: duplicate name")] and r["total"] == 4
r = run_payroll([E("a", ValueError("x")), E("a", 5)])
assert r["failed"] == [("a", "ValueError: x"), ("a", "ValueError: duplicate name")] and r["paid"] == [] and r["total"] == 0
class Nameless:
    def pay(self):
        return 5
class NoPay:
    name = "nopay"
class NotCallable:
    name = "nc"
    pay = 5
r = run_payroll([Nameless(), NoPay(), NotCallable()])
assert r["failed"] == [("<unnamed>", "TypeError: employee needs a name"), ("nopay", "TypeError: no pay method"), ("nc", "TypeError: no pay method")] and r["total"] == 0
for bad in ("", "  ", 5, None):
    assert run_payroll([E(bad, 1)])["failed"] == [("<unnamed>", "TypeError: employee needs a name")], bad
for amount in (-1, 1.5, True, "5", None, 2.0):
    assert run_payroll([E("z", amount)])["failed"] == [("z", "ValueError: pay must be a non-negative int")], amount
assert run_payroll([E("z", 0)]) == {"paid": [("z", 0)], "failed": [], "total": 0}
assert run_payroll(e for e in [E("g", 2), E("f", 1)]) == {"paid": [("f", 1), ("g", 2)], "failed": [], "total": 3}
assert run_payroll((E("t", 9),))["paid"] == [("t", 9)]
r = run_payroll([E("d", 1), E("A", 2), E("c", 3)])
assert r["paid"] == [("A", 2), ("c", 3), ("d", 1)]
assert raises(TypeError, run_payroll, 5) and raises(TypeError, run_payroll, None)''',
    solution=r'''def run_payroll(staff):
    paid, failed, seen = [], [], set()
    for employee in staff:
        name = getattr(employee, "name", None)
        if type(name) is not str or not name.strip():
            failed.append(("<unnamed>", "TypeError: employee needs a name"))
            continue
        if name in seen:
            failed.append((name, "ValueError: duplicate name"))
            continue
        seen.add(name)
        pay = getattr(employee, "pay", None)
        if not callable(pay):
            failed.append((name, "TypeError: no pay method"))
            continue
        try:
            amount = pay()
        except Exception as error:
            failed.append((name, f"{type(error).__name__}: {error}"))
            continue
        if type(amount) is not int or amount < 0:
            failed.append((name, "ValueError: pay must be a non-negative int"))
            continue
        paid.append((name, amount))
    paid.sort()
    return {"paid": paid, "failed": failed, "total": sum(amount for _, amount in paid)}''',
    explanation=r'''The run asks only "do you have a name and a `pay`?", which is the polymorphism the pillar is about: new employee types need no change here. The `try` sits around the single call that can fail, so one bad employee is a line in `failed` and the loop moves on.

Two choices are easy to get wrong. A name is added to `seen` before `pay()` is called, so a duplicate is reported even if the first one failed, and `paid.sort()` sorts by name only because names are unique within a run (a tie cannot happen).''',
    hints=[
        r'''Wrap only the call `pay()` in `try/except Exception`.''',
        r'''Add the name to a `seen` set before you look at `pay`, so later duplicates are caught either way.''',
        r'''Use `type(amount) is not int` so `True` is not accepted as an amount.''',
    ],
),
]
