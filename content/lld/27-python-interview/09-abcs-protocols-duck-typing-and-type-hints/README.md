> **Track:** [27 · Python Interview Questions](../README.md) · **Part 9 of 20**

# 27.9 · ABCs, Protocols, Duck Typing and Type Hints

<!-- hero: lld -->
**Low-Level Design · Lecture 27.9 · 22 minutes** · Prerequisites: [27.8 · Inheritance and the MRO](../08-inheritance-super-and-the-mro/README.md) and [LLD 24 · Abstract Class vs Interface](../../24-oop-interview-questions/03-abstract-class-vs-interface/README.md).

> [!sixty]
> 1. **Duck typing**: if it has the method, it works; Python checks at call time.
> 2. **ABC**: nominal contract; instantiating a class with missing abstract methods raises `TypeError`.
> 3. **Protocol**: structural contract checked by static tools (and by `isinstance` if `@runtime_checkable`).
> 4. **Type hints** are not enforced at runtime; use mypy or pyright.
> 5. Pick Protocol for "can do", ABC for shared code and enforcement.

> [!TIP]
> **Study pack** · [Python interview guide · PDF](/notes/lld-study-pack/lld-27-python-interview.pdf)

## Roadmap

Python has three ways to say "this must support these methods": **duck typing** (just call it), **ABCs** (*nominal* — you must inherit or register, and abstract methods are enforced at instantiation), and **Protocols** (*structural* — any class with the right methods qualifies, checked by type checkers). Type hints are metadata; Python does **not** enforce them at run time.

After this lecture you will be able to:

- tell duck typing, an ABC and a Protocol apart
- explain when an abstract method is enforced
- write a small Protocol at the boundary you want to fake
- say what type hints do and do not do at run time
- choose between LBYL and EAFP

> [!key] **Golden rule:** Depend on a **small Protocol** at the boundary you want to fake or swap (gateway, clock, repository); use an **ABC** when subclasses share real implementation (a template-method skeleton) or you need runtime enforcement of abstract methods.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the section 3 file, then `python -m mypy` on it. Even unmodified it reports three errors — the three lines that misuse things on purpose (`Broken()`, `Report()`, `typed("not an int")`). Now replace `FakeGateway.charge` with some other method: mypy adds a **fourth** error on the `Checkout(gw)` line (`incompatible type ... expected "PaymentGateway"`). Python itself would only fail when `.charge()` is finally called. Then run the [protocol lab](#try-it--protocol-lab-runnable) below. Draw `Checkout → PaymentGateway ⇠ Stripe / Fake` in [LLD Studio](/tools/lld-studio/).


## A puzzle: hints that did not stop anything

`double(x: int)` is called with a string. A class with `speak()` is used where a `Speaker` protocol is expected. An ABC with a missing method is instantiated. What happens each time?

```python
from abc import ABC, abstractmethod
from typing import Protocol


def double(x: int) -> int:
    return x * 2


print(double("ab"))                      # hints are not enforced at runtime


class Speaker(Protocol):
    def speak(self) -> str: ...


class Dog:
    def speak(self):
        return "woof"


def talk(s: Speaker):
    return s.speak()


print(talk(Dog()))


class Base(ABC):
    @abstractmethod
    def run(self): ...


try:
    Base()
except TypeError as e:
    print("blocked:", type(e).__name__)
```

<details>
<summary>Answer</summary>

```text
abab
woof
blocked: TypeError
```

The call `double("ab")` returns `abab`: type hints are **documentation for tools**, not runtime checks. `Dog` works as a `Speaker` without inheriting anything because it has the right method (structural typing). The ABC refuses to be instantiated (`TypeError`) because `run` is abstract: that is enforced at runtime, but only for ABCs.

</details>

---

## 1. The smell: how this gets asked

- *"Does Python have interfaces?"*
- *"ABC vs Protocol — when each?"*
- *"What is duck typing? What's its downside?"*
- *"Do type hints affect runtime? How would you validate input?"*
- *"Why do dependency-injected services in Python often take a `Protocol`?"*

**Step 1: Shared Implementation Check**

```mermaid
flowchart TD
  Need["Need 'something with .charge()'"] --> Q1["Share implementation or state?"]
  Q1 -- yes --> ABC["ABC + abstractmethod (nominal)"]
  Q1 -- no --> Next["Check structural typing"]
```

**Step 2: Structural vs Duck Typing**

```mermaid
flowchart TD
  Next["No shared base needed"] --> Q2["Third-party classes must qualify?"]
  Q2 -- yes --> Proto["Protocol (structural, mypy/pyright)"]
  Q2 -- no --> Duck["Plain duck typing + docs/tests"]
```

---

## 2. Reference

| | Duck typing | `abc.ABC` | `typing.Protocol` |
| :--- | :--- | :--- | :--- |
| Typing style | Implicit | **Nominal** (inherit or `register`) | **Structural** (shape matches) |
| Enforced when | At the failing call | **At instantiation** (`TypeError`) | By type checkers (static); `@runtime_checkable` for `isinstance` (names only) |
| Shared code | None | Yes (concrete methods, state) | No (interface only) |
| Third-party classes | Work | Need `register()` | Work automatically |
| Best for | Scripts, small code | Framework base classes, template method | DI boundaries, fakes, callbacks |

| Hint feature | Meaning | Runtime effect |
| :--- | :--- | :--- |
| `x: int` | Annotation | Stored in `__annotations__`; **ignored** by the interpreter |
| `list[str]`, `dict[str, int]` | Generic builtins (3.9+) | None |
| `X \| None` (3.10+), `Optional[X]` | Union | None |
| `Callable[[int], str]` | Callable type | None |
| `TypeVar`, `Generic[T]` | Generic functions/classes | None |
| `Literal["a", "b"]`, `Final`, `TypedDict` | Narrow/constrain | None (checkers only) |

Enforcement at run time needs *code*: `isinstance`, pydantic, `beartype`, or explicit validation.

---

## 3. Walkthrough: a payment gateway, three ways

**Requirements:** `Checkout` charges via a gateway. Production uses `Stripe`; tests use a fake; a third-party `LegacyBank` class (which we can't edit) must also work.

1. **Protocol** `PaymentGateway` with `charge(amount_cents) -> str`.
2. `Checkout` takes the protocol — knows nothing else.
3. `LegacyBank` has a matching method but no inheritance → still accepted.
4. **ABC** version for a template-method base (`Report`) where subclasses fill in steps and inherit shared code.
5. Hints are inspected, not enforced — show `get_type_hints` and a runtime check.

````carousel
```python
from abc import ABC, abstractmethod
from typing import Protocol, get_type_hints, runtime_checkable


# ── Structural: a Protocol at the DI boundary ────────────────────────
@runtime_checkable
class PaymentGateway(Protocol):
    def charge(self, amount_cents: int) -> str: ...


class Stripe:
    def charge(self, amount_cents: int) -> str:
        return f"stripe:{amount_cents}"


class LegacyBank:                       # unrelated third-party class: no inheritance
    def charge(self, amount_cents: int) -> str:
        return f"legacy:{amount_cents}"


class FakeGateway:
    def __init__(self) -> None:
        self.calls: list[int] = []

    def charge(self, amount_cents: int) -> str:
        self.calls.append(amount_cents)
        return "fake-tx"


class Checkout:
    def __init__(self, gateway: PaymentGateway) -> None:
        self._gateway = gateway

    def pay(self, amount_cents: int) -> str:
        return self._gateway.charge(amount_cents)


# ── Nominal: an ABC with shared implementation (template method) ─────
class Report(ABC):
    def render(self) -> str:                         # concrete, shared
        return f"{self.header()}\n{self.body()}"

    def header(self) -> str:
        return "== REPORT =="

    @abstractmethod
    def body(self) -> str: ...                       # must be implemented


class SalesReport(Report):
    def body(self) -> str:
        return "sales: 42"


class Broken(Report):                                # forgot body()
    pass


def typed(a: int, b: "list[str] | None" = None) -> bool:
    return True


def main() -> None:
    for gw in (Stripe(), LegacyBank(), FakeGateway()):
        print(type(gw).__name__, "->", Checkout(gw).pay(500))

    print(isinstance(Stripe(), PaymentGateway), isinstance(object(), PaymentGateway))  # True False
    print(SalesReport().render())

    try:
        Broken()
    except TypeError as err:
        print("TypeError:", err)
    try:
        Report()
    except TypeError as err:
        print("TypeError:", str(err)[:48])

    # Hints are metadata only
    print(get_type_hints(typed))
    print(typed("not an int"))                       # runs fine: Python does not enforce hints

    # Runtime validation is something YOU add
    def validated(a):
        if not isinstance(a, int):
            raise TypeError(f"expected int, got {type(a).__name__}")
        return a

    try:
        validated("x")
    except TypeError as err:
        print("TypeError:", err)

    # Duck typing: anything with .read() works
    import io
    for src in (io.StringIO("abc"), open(__file__, encoding="utf-8")):
        print(type(src).__name__, len(src.read(3)))
        src.close()


if __name__ == "__main__":
    main()
```
<!-- slide -->
```csharp
// C#: nominal typing. A class must DECLARE `: IPaymentGateway` (no structural matching).
public interface IPaymentGateway { string Charge(int amountCents); }

public sealed class Stripe : IPaymentGateway
{
    public string Charge(int amountCents) => $"stripe:{amountCents}";
}

// A third-party class that doesn't implement the interface needs an ADAPTER:
public sealed class LegacyBank { public string Charge(int c) => $"legacy:{c}"; }
public sealed class LegacyBankAdapter(LegacyBank inner) : IPaymentGateway
{
    public string Charge(int amountCents) => inner.Charge(amountCents);
}

// abstract class: shared implementation + abstract members, enforced at compile time
public abstract class Report
{
    public string Render() => $"== REPORT ==\n{Body()}";
    protected abstract string Body();
}
// Types ARE enforced: passing a string where int is expected is a compile error.
```
````

Expected output of the Python tab (the abstract-class wording is Python 3.12+; older versions say `with abstract method body`; `get_type_hints` on the string annotation needs 3.10+):

```text
Stripe -> stripe:500
LegacyBank -> legacy:500
FakeGateway -> fake-tx
True False
== REPORT ==
sales: 42
TypeError: Can't instantiate abstract class Broken without an implementation for abstract method 'body'
TypeError: Can't instantiate abstract class Report without 
{'a': <class 'int'>, 'b': list[str] | None, 'return': <class 'bool'>}
True
TypeError: expected int, got str
StringIO 3
TextIOWrapper 3
```

---

## 4. Edges

- **`isinstance` with a Protocol** requires `@runtime_checkable` (otherwise `TypeError`) and only checks that the *methods exist* — not their signatures or return types (lab probes 1–2).
- **Protocols aren't enforced at run time.** A fake missing a method fails when called, not when passed — rely on mypy/pyright in CI.
- **ABC enforcement is at instantiation,** not class definition: `class Broken(Report): pass` is fine until `Broken()`.
- **`@abstractmethod` can have a body** (callable via `super()`), and abstract properties/classmethods are supported.
- **`abc.ABC.register(cls)`** makes a *virtual* subclass for `isinstance` without inheritance — for third-party types. It is a promise, not a check: a registered class that lacks the abstract methods still passes `isinstance` (probe 7).
- **Hints and performance.** No runtime cost beyond annotation storage (unless you use `from __future__ import annotations`/strings, which defer evaluation); libraries like pydantic and FastAPI *read* hints to validate/inject.
- **`Any` and gradual typing.** One `Any` can silently switch off checking downstream.
- **Over-specifying parameters.** Accept the narrowest protocol you need (`Iterable[str]`, `Sequence`, `Mapping`) and return concrete types — more reusable.
- **Duck-typing downside:** errors appear late and far from the cause; mitigate with tests, Protocols, and small interfaces.
- **Mutable defaults in annotated signatures** are still shared (lesson 02).

### Try it — protocol lab (runnable)

The follow-ups interviewers use after ABC vs Protocol. Save as `protocol_lab.py`; every probe is an `assert` (or a printed error message). Probe 10 runs `mypy` if it is installed and is skipped otherwise.

```python
import importlib.util, subprocess, sys, typing
from abc import ABC, abstractmethod
from typing import Protocol, runtime_checkable

# 1) A Protocol without @runtime_checkable cannot be used with isinstance
class Closer(Protocol):
    def close(self) -> None: ...
try:
    isinstance(object(), Closer)
except TypeError as e:
    print("1:", str(e)[:60])

# 2) @runtime_checkable checks NAMES only: a wrong signature still passes
@runtime_checkable
class Gateway(Protocol):
    def charge(self, amount_cents: int) -> str: ...
class WrongSig:
    def charge(self) -> None: ...                # different parameters AND return type
assert isinstance(WrongSig(), Gateway)           # True: only "has .charge" was checked

# 3) issubclass() is refused for protocols with data members
@runtime_checkable
class HasName(Protocol):
    name: str
class Named:
    def __init__(self): self.name = "n"
assert isinstance(Named(), HasName)              # instance check works (attribute exists)
try:
    issubclass(Named, HasName)
except TypeError as e:
    print("3:", str(e)[:60])

# 4) ABC enforcement happens at instantiation, not at class definition
class Shape(ABC):
    @abstractmethod
    def area(self) -> float: ...
class Half(Shape): pass                          # no error here
try:
    Half()
except TypeError as e:
    print("4:", str(e)[:48])

# 5) An abstract method can have a body and be reached through super()
class Base(ABC):
    @abstractmethod
    def greet(self): return "base"
class Impl(Base):
    def greet(self): return "impl+" + super().greet()
assert Impl().greet() == "impl+base"

# 6) Abstract properties are enforced the same way
class HasId(ABC):
    @property
    @abstractmethod
    def ident(self) -> int: ...
try:
    HasId()
except TypeError:
    pass
class Concrete(HasId):
    ident = 7                                    # a plain class attribute satisfies it
assert Concrete().ident == 7

# 7) register(): a virtual subclass passes isinstance but inherits nothing and is NOT checked
class ThirdParty:
    pass
Shape.register(ThirdParty)
tp = ThirdParty()
assert isinstance(tp, Shape) and not hasattr(tp, "area")     # "is a Shape" with no area()!

# 8) Protocol classes cannot be instantiated, but you CAN inherit from one explicitly
class Greeter(Protocol):
    def greet(self) -> str: return "default hello"       # protocols may carry default bodies
class English(Greeter): pass                             # explicit subclass inherits the default
assert English().greet() == "default hello"
try:
    Greeter()
except TypeError as e:
    print("8:", e)

# 9) Hints are stored, not enforced; get_type_hints resolves strings
def f(a: int, b: "list[str] | None" = None) -> bool:
    return True
assert f.__annotations__["a"] is int and f("not an int") is True
assert typing.get_type_hints(f)["b"] == (list[str] | None)

# 10) Nothing is checked at call time, yet a type checker catches it (skipped if mypy is absent)
if importlib.util.find_spec("mypy"):
    snippet = "def f(a: int) -> int:\n    return a\nf('x')\n"
    r = subprocess.run([sys.executable, "-m", "mypy", "-c", snippet], capture_output=True, text=True)
    assert r.returncode == 1 and "incompatible type" in r.stdout
    print("10: mypy flagged the call that Python happily runs")
else:
    print("10: mypy not installed - skipped")

# 11) Duck typing, LBYL vs EAFP
class Duck:
    def quack(self): return "quack"
def lbyl(x): return x.quack() if hasattr(x, "quack") else "n/a"
def eafp(x):
    try:
        return x.quack()
    except AttributeError:
        return "n/a"
assert lbyl(Duck()) == eafp(Duck()) == "quack" and lbyl(1) == eafp(1) == "n/a"
print("abc/protocol lab ok")
```

Expected output:

```text
1: Instance and class checks can only be used with @runtime_che
3: Protocols with non-method members don't support issubclass()
4: Can't instantiate abstract class Half without an
8: Protocols cannot be instantiated
10: mypy flagged the call that Python happily runs
abc/protocol lab ok
```

---

## 5. What you'd say in two minutes

> "Python doesn't have an `interface` keyword; it has three tools. Plain duck typing — if it has the method, call it — is flexible but fails late. `abc.ABC` is nominal: subclasses inherit and, if they leave an `@abstractmethod` unimplemented, instantiation raises `TypeError`; I use it when subclasses share real implementation, like a template-method base. `typing.Protocol` is structural: any class with the right methods satisfies it, even a third-party one I can't edit, and mypy or pyright checks that — I use it at dependency-injection boundaries so tests can pass a fake. Type hints themselves are just metadata in `__annotations__`; the interpreter ignores them, so if I need runtime validation I add `isinstance` checks or a library like pydantic. Compared to C#, which is nominal and compile-time checked, Python trades some safety for flexibility, and I recover it with a type checker in CI."

---

## 6. Anti-patterns

| Anti-pattern | Why it fails | Fix |
| :--- | :--- | :--- |
| ABC for an interface with no shared code | Forces inheritance, blocks third-party types | Protocol |
| `isinstance(x, SomeConcreteClass)` everywhere | Defeats duck typing, hurts testing | Program to a Protocol/behaviour |
| Fat Protocol with 15 methods | Fakes become huge (ISP) | Role-sized protocols |
| Trusting hints for input validation | They aren't enforced | Validate at boundaries (pydantic) |
| `Any` sprinkled to "make mypy pass" | Silent holes | Narrow types, `object`, generics |
| `hasattr` chains instead of a contract | Brittle | Protocol + type checker |

---

## 7. Interview questions

<details>
<summary><strong>1. Does Python have interfaces? [BASIC]</strong></summary>

Not as a keyword. You express interfaces with duck typing, `abc.ABC` with abstract methods (nominal), or `typing.Protocol` (structural, static).

</details>

<details>
<summary><strong>2. ABC vs Protocol? [BASIC]</strong></summary>

ABC: inheritance-based, can hold shared implementation, enforced at instantiation. Protocol: structural — matching methods suffice, no inheritance needed, enforced by type checkers (and shallowly by `runtime_checkable`). Use Protocol for boundaries, ABC for shared skeletons.

</details>

<details>
<summary><strong>3. What is duck typing? [BASIC]</strong></summary>

"If it walks like a duck": suitability is determined by the presence of the needed methods/attributes at call time, not the class. EAFP style: try it and handle `AttributeError`/`TypeError`.

</details>

<details>
<summary><strong>4. Do type hints change behaviour? [BASIC]</strong></summary>

No — the interpreter stores but ignores them. Tools (mypy, pyright, IDEs) and libraries (pydantic, FastAPI, dataclasses) read them. To validate at run time you must write or use code that does.

</details>

<details>
<summary><strong>5. When does an ABC raise its error? [TRICKY]</strong></summary>

On instantiation of a class with unimplemented abstract methods (`TypeError: Can't instantiate abstract class …`), not when the subclass is defined.

</details>

<details>
<summary><strong>6. How do you make a third-party class satisfy your ABC? [SCENARIO]</strong></summary>

`MyABC.register(ThirdParty)` for `isinstance` purposes, or write an adapter that subclasses the ABC and delegates. With a Protocol you need nothing — if the methods match, it already qualifies.

</details>

<details>
<summary><strong>7. What does `@runtime_checkable` actually check? [TRICKY]</strong></summary>

Only that the attributes/methods named in the protocol exist on the object — not signatures, argument types or return types. `isinstance` works for data members (it checks the attribute exists on the instance) but `issubclass` is refused for protocols that have non-method members. It's a convenience, not a contract.

</details>

<details>
<summary><strong>8. How would you test `Checkout` without calling Stripe? [SCENARIO]</strong></summary>

Inject a fake that satisfies the `PaymentGateway` protocol (records calls, returns canned values). No patching required — this is why DI boundaries are typed with Protocols.

</details>

---

## 8. One-page cheat sheet

```text
Duck typing   call it; fail late; EAFP.            Good for small scopes.
ABC           class X(ABC) + @abstractmethod       nominal; TypeError at instantiation; shared code; register() for 3rd-party
Protocol      class P(Protocol): def m(self)...    structural; checked by mypy/pyright; no inheritance needed
@runtime_checkable  isinstance(obj, P) -> names only, not signatures
Hints         stored in __annotations__, IGNORED at runtime; get_type_hints(f) to read
Validate      isinstance / pydantic / beartype at the boundaries
Choose        shared implementation -> ABC | boundary to fake/swap -> Protocol | tiny script -> duck typing
Accept wide (Iterable, Mapping), return concrete; small role-sized protocols
```

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Check Structurally That an Object Fits a Protocol](/practice/code/py-protocol-check/):** Write the check a Protocol stands for: does the object have the right methods that accept the right number of arguments, with no inheritance needed.
- **[Enforce Abstract Methods Without the abc Module](/practice/code/py-abstract-enforcer/):** Build a small abstractmethod and Interface base class that refuse to instantiate a class that still has abstract methods, as ABC does.
- **[A Checker That Reads Type Hints at Run Time](/practice/code/py-check-call-types/):** Hints are only metadata; write the function that reads them with get_type_hints and reports every argument that does not match, including inside lists, dicts and unions.

More practice on the same ideas:

- **[Abstract Payment Methods](/practice/code/oop-abstract-payment/):** an ABC contract.
- **[Abstract Class With Shared Code](/practice/code/oop-abstract-report/):** ABC with shared code.
- **[SOLID ISP: Segregated Printer & Scanner Roles](/practice/code/python-solid-isp-role-protocols/):** small protocols.
- **[Gateway Contract Check](/practice/code/gateway-contract-check/):** check an object fits a contract.

For more practice, take the full quiz set [Python interview: ABCs, protocols, duck typing and type hints](/practice/quiz/python-interview-abcs-protocols-typing/) (16 questions).

## Quiz

<details>
<summary><strong>1. Do Python type hints enforce types at runtime?</strong></summary>

No. Python stores annotations in `__annotations__` and ignores them during calls. Static type checkers (`mypy`, `pyright`) or runtime validators (`pydantic`) must check them.

</details>

<details>
<summary><strong>2. When does an `abc.ABC` with an unimplemented `@abstractmethod` raise `TypeError`?</strong></summary>

At **instantiation** time (`Broken()`), not when the subclass `class Broken(Base):` is defined.

</details>

<details>
<summary><strong>3. What is the difference between an `ABC` and a `typing.Protocol`?</strong></summary>

An `ABC` is **nominal** (requires inheritance or `.register()` and can hold shared code); a `Protocol` is **structural** (any class with matching methods qualifies without inheriting).

</details>

<details>
<summary><strong>4. What does `@runtime_checkable` on a `Protocol` actually check?</strong></summary>

`isinstance(obj, Proto)` only checks that the named attributes/methods exist on `obj` — it does **not** check parameter types, signatures, or return types.

</details>

<details>
<summary><strong>5. What is the difference between LBYL and EAFP?</strong></summary>

**LBYL** (Look Before You Leap) checks `hasattr`/`isinstance` before acting; **EAFP** (Easier to Ask Forgiveness than Permission) tries the call and catches `AttributeError`/`TypeError`.

</details>

<details>
<summary><strong>6. What is the catch with `MyABC.register(ThirdParty)`?</strong></summary>

It makes `isinstance(tp, MyABC)` return `True` as a virtual subclass, but it does **not** inherit any methods or verify that `ThirdParty` actually implements the abstract methods.

</details>

For more practice, take the full 16-question quiz: [ABCs, Protocols, Duck Typing and Type Hints](/practice/quiz/lld-py-09-abcs-protocols-typing/).

> [!cheatsheet] ABCs, Protocols, Duck Typing & Type Hints — Master Cheat Sheet
> ### 1. Three Ways to Express Contracts
> - **Duck Typing:** Call the method and handle `AttributeError` (EAFP); flexible but fails late.
> - **`abc.ABC` (Nominal):** Subclasses inherit or `.register()`; enforces `@abstractmethod` at instantiation; ideal for shared template-method code.
> - **`typing.Protocol` (Structural):** Any object with matching methods satisfies it without inheritance; checked statically by `mypy`/`pyright`.
>
> ### 2. Type Hints & Runtime Reality
> - **Metadata Only:** Hints live in `__annotations__` (resolve string/forward refs with `typing.get_type_hints()`), never enforced at call time.
> - **`@runtime_checkable`:** Checks attribute/method *names* only, not signatures; `issubclass` fails on protocols with non-method members.
> - **DI Boundaries:** Type dependencies (gateways, clocks, repos) as small, role-sized `Protocol`s so tests can pass lightweight fakes.
>
> ### 3. Interview Checklist
> - [ ] Pick `Protocol` for "can do" boundaries and `ABC` for shared skeletons
> - [ ] Keep protocols small (Interface Segregation Principle)
> - [ ] Validate untrusted external data at boundaries (`pydantic` / explicit checks)
> - [ ] Run `mypy` or `pyright` in CI rather than sprinkling `Any`

## Check yourself

> [!check]
> - I can tell duck typing, an ABC and a Protocol apart
> - I can explain when an abstract method is enforced
> - I can write a small Protocol at the boundary you want to fake
> - I can say what type hints do and do not do at run time
> - I can choose between LBYL and EAFP

## Go deeper on the site

- [27.8 · Inheritance, `super()` and the MRO](../08-inheritance-super-and-the-mro/README.md): the previous lecture
- [27.10 · `dataclasses`, `NamedTuple`, `Enum` and pydantic](../10-dataclasses-namedtuples-enums-and-pydantic/README.md): the next lecture
- [Track 27 overview](../README.md)

## Further reading

- [PEP 544: Protocols — structural subtyping](https://peps.python.org/pep-0544/)
- [`abc` — Abstract Base Classes](https://docs.python.org/3/library/abc.html)
- [typing documentation](https://docs.python.org/3/library/typing.html) · [mypy cheat sheet](https://mypy.readthedocs.io/en/stable/cheat_sheet_py3.html)

## Summary

- **Duck typing vs ABC vs Protocol:** Duck typing checks at call time (EAFP), `ABC` enforces nominal inheritance at instantiation, and `Protocol` gives structural subtyping checked by static tools.
- **Hints are metadata:** Python stores type annotations in `__annotations__` without runtime enforcement; use `mypy`/`pyright` in CI and validate untrusted inputs at boundaries.
- **Small boundary protocols:** Depend on role-sized `Protocol`s for gateways, clocks, and repositories so tests can pass simple fakes without monkeypatching.
- **`@runtime_checkable` limits:** It only verifies attribute names exist, not method signatures or types.

## Next

**[27.10 · `dataclasses`, `NamedTuple`, `Enum` and pydantic](../10-dataclasses-namedtuples-enums-and-pydantic/README.md)**: the right tool for a small data object.
