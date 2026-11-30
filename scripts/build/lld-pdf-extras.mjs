/**
 * Additional Python-first deep-dive sections appended to SOLID & OOP PDFs
 * to make every standalone PDF and complete guide a 10/10 offline study pack.
 */

export const SOLID_EXTRAS = {
  srp: `
## 9. Production War Story (SEV-1): The God Service Timeout Cascade

In a billing backend, \`InvoiceService.finalize()\` validated tax rules, wrote to PostgreSQL, rendered a PDF via WeasyPrint, and sent an SMTP email inside one transaction. When the SMTP relay stalled for 12 seconds, database connections stayed pinned for 12 seconds per checkout, exhausting the 50-connection pool and taking down all payments.

> [!WARNING]
> **Root Cause:** Three independent actors (Accounting tax rules, Document rendering, Notification delivery) shared one class and one synchronous failure domain.

**Pythonic Fix:** Split into cohesive collaborators coordinated by a thin application use-case, emitting an outbox event for async email/PDF work:

\`\`\`python
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Invoice:
    invoice_id: str
    subtotal_cents: int
    tax_cents: int


class TaxCalculator(Protocol):
    def compute_tax(self, subtotal_cents: int, region: str) -> int: ...


class InvoiceRepository(Protocol):
    def save(self, invoice: Invoice) -> None: ...


class OutboxPublisher(Protocol):
    def enqueue_receipt(self, invoice_id: str) -> None: ...


class FinalizeInvoiceUseCase:
    def __init__(self, tax: TaxCalculator, repo: InvoiceRepository, outbox: OutboxPublisher) -> None:
        self._tax = tax
        self._repo = repo
        self._outbox = outbox

    def execute(self, invoice_id: str, subtotal_cents: int, region: str) -> Invoice:
        tax_cents = self._tax.compute_tax(subtotal_cents, region)
        invoice = Invoice(invoice_id=invoice_id, subtotal_cents=subtotal_cents, tax_cents=tax_cents)
        self._repo.save(invoice)
        self._outbox.enqueue_receipt(invoice.invoice_id)
        return invoice
\`\`\`

## 10. Over-Engineering Guardrails: When NOT to Split

| Signal | Keep Together | Split Now |
| :--- | :--- | :--- |
| Cohesion | Methods share the same private state & invariants | Methods touch disjoint subsets of fields |
| Change cadence | Always edited in the same PR for the same stakeholder | Edited by different teams or for different reasons |
| Testing | Easy to test with 1–2 unit tests | Requires mocking 5 unrelated subsystems |
| Readability | Splitting creates 1-line pass-through wrappers | Each extracted class has a clear domain name |

## 11. Senior Interview Follow-Ups

<details>
<summary><strong>[SCENARIO] How does SRP apply to Python modules and functions, not just classes?</strong></summary>

In Python, a module (\`.py\` file) or a pure function is often the natural unit of responsibility. Separating pure domain calculations (e.g., \`pricing.py\`) from I/O adapters (\`stripe_client.py\`, \`pg_repo.py\`) gives you SRP without forcing unnecessary wrapper classes.

</details>

<details>
<summary><strong>[TRICKY] Does "Single Responsibility" mean a class should only have one public method?</strong></summary>

No. A \`BankAccount\` class with \`deposit()\`, \`withdraw()\`, and \`balance\` has multiple methods that all serve **one actor** (account ledger invariants). Splitting every method into \`Depositor\` and \`Withdrawer\` destroys cohesion and leaks invariants.

</details>
`,

  ocp: `
## 9. Production War Story (SEV-1): The Black Friday \`if/elif\` Regression

A checkout service routed discounts through a 180-line \`calculate_discount(promo_type, cart)\` function with nested \`if/elif\` branches. Adding a \`FLASH_SALE\` branch on Black Friday accidentally shadowed \`VIP_TIER\` ordering, granting 40% stacked discounts for 22 minutes.

**Pythonic Fix (Registry + \`Protocol\`):** Each discount rule is an isolated, unit-tested class registered by key—adding a new rule requires **zero edits** to the engine:

\`\`\`python
from typing import Protocol


class DiscountRule(Protocol):
    def apply(self, subtotal_cents: int) -> int: ...


class PercentageRule:
    def __init__(self, pct: int) -> None:
        self._pct = pct

    def apply(self, subtotal_cents: int) -> int:
        return subtotal_cents - (subtotal_cents * self._pct // 100)


class DiscountRegistry:
    def __init__(self) -> None:
        self._rules: dict[str, DiscountRule] = {}

    def register(self, code: str, rule: DiscountRule) -> None:
        self._rules[code] = rule

    def price_after(self, code: str, subtotal_cents: int) -> int:
        rule = self._rules.get(code)
        if rule is None:
            raise KeyError(f"Unknown promo code: {code}")
        return rule.apply(subtotal_cents)
\`\`\`

> [!TIP]
> **Python Built-in OCP Tool:** For pure functions dispatching on argument type, \`@functools.singledispatch\` lets external modules register new handlers without modifying the base function.

## 10. Over-Engineering Guardrails: Rule of Three

Do not introduce plugin registries or abstract factories for a single \`if/else\` that has never changed. Wait until a **second or third** variant arrives, or when variants are owned by separate teams.

<details>
<summary><strong>[SCENARIO] How do you test an OCP plugin architecture in pytest?</strong></summary>

Write a shared **contract test suite** (parametrized over all registered implementations) verifying invariants such as non-negative output, idempotency, and error types, so every newly registered plugin is automatically verified.

</details>
`,

  lsp: `
## 9. Production War Story: The \`NoOpCache\` That Broke Rate Limiting

A team replaced \`RedisCache\` with \`NoOpCache\` in staging/dev where \`get()\` always returned \`None\` and \`incr()\` returned \`0\`. An anti-abuse guard assumed \`cache.incr(key) > limit\` would trip after 5 retries—so \`NoOpCache\` silently disabled brute-force protection when accidentally enabled by a misconfigured env var.

> [!CAUTION]
> **LSP Violation:** \`NoOpCache\` weakened the postcondition of \`incr()\` (monotonic counter persistence), breaking callers that relied on the contract.

**Pythonic Fix:** Enforce behavioral contracts with \`Protocol\` + explicit contract tests rather than silent no-ops:

\`\`\`python
from typing import Protocol


class CounterStore(Protocol):
    def incr(self, key: str, ttl_seconds: int) -> int:
        """Increment key atomically and return the new count (>= 1)."""
        ...


class InMemoryCounterStore:
    def __init__(self) -> None:
        self._counts: dict[str, int] = {}

    def incr(self, key: str, ttl_seconds: int) -> int:
        self._counts[key] = self._counts.get(key, 0) + 1
        return self._counts[key]
\`\`\`

## 10. Python Variance Cheat Sheet (mypy / pyright)

| Type | Variance | LSP Meaning |
| :--- | :--- | :--- |
| \`Sequence[T]\` | Covariant | Safe to pass \`list[Dog]\` where \`Sequence[Animal]\` is expected (read-only) |
| \`list[T]\` | Invariant | Unsafe to pass \`list[Dog]\` as \`list[Animal]\` because caller could append \`Cat\` |
| \`Callable[[Arg], Ret]\` | Contravariant in \`Arg\`, Covariant in \`Ret\` | Subtype can accept a **broader** input and return a **narrower** output |

<details>
<summary><strong>[TRICKY] Why does overriding a method to raise NotImplementedError violate LSP?</strong></summary>

Callers typed against the base class expect the method to succeed under the base preconditions. Raising \`NotImplementedError\` strengthens preconditions / breaks postconditions at runtime, turning a compile-time contract into a surprise crash. Split the capability into a separate \`Protocol\` instead (ISP + LSP).

</details>
`,

  isp: `
## 9. Pythonic ISP with \`typing.Protocol\` (Structural Subtyping)

Unlike Java or C#, Python does **not** require a class to explicitly inherit from an interface to satisfy it. With \`typing.Protocol\`, **clients** define tiny role interfaces right where they need them:

\`\`\`python
from typing import Protocol


class UserReader(Protocol):
    def get_email(self, user_id: str) -> str: ...


class UserWriter(Protocol):
    def deactivate(self, user_id: str) -> None: ...


class SqlUserStore:
    """Implements both protocols without inheriting from either."""
    def get_email(self, user_id: str) -> str:
        return f"{user_id}@example.com"

    def deactivate(self, user_id: str) -> None:
        print(f"Deactivated {user_id}")


def send_welcome(reader: UserReader, user_id: str) -> None:
    email = reader.get_email(user_id)
    print(f"Sending welcome to {email}")
\`\`\`

> [!TIP]
> **Why this is 10/10 in Python:** \`send_welcome\` only depends on \`get_email\`. In \`pytest\`, you can pass a 2-line fake object with only \`get_email\`—no giant mock objects needed.

## 10. Fat-Interface Smell Checklist

- You see \`raise NotImplementedError\` in 3+ methods of a subclass.
- Unit tests mock 6 methods just to test 1 function.
- Changing an unrelated method signature forces recompilation/type-check errors across 12 unrelated modules.

<details>
<summary><strong>[SCENARIO] How do ISP and SRP relate?</strong></summary>

SRP is **producer-side** (keep one class focused on one actor). ISP is **consumer-side** (let each caller depend only on the narrow slice of methods it actually calls). Together, they prevent "god interfaces" and brittle test mocks.

</details>
`,

  dip: `
## 9. Composition Root Pattern in Python (Zero Magic)

Dependency Inversion does **not** require a heavy DI framework. In Python, wire concrete dependencies once at the **composition root** (\`main.py\` / \`app.py\`) and inject them via \`__init__\`:

\`\`\`python
from dataclasses import dataclass
from typing import Protocol


class Clock(Protocol):
    def now_epoch(self) -> int: ...


class TokenRepo(Protocol):
    def save_token(self, user_id: str, expires_at: int) -> None: ...


@dataclass
class AuthService:
    clock: Clock
    repo: TokenRepo
    ttl_seconds: int = 3600

    def issue_session(self, user_id: str) -> int:
        expires_at = self.clock.now_epoch() + self.ttl_seconds
        self.repo.save_token(user_id, expires_at)
        return expires_at
\`\`\`

\`\`\`python
# Unit test with deterministic fake clock (0 ms, no monkeypatch needed)
class FakeClock:
    def now_epoch(self) -> int:
        return 1_700_000_000


class InMemoryTokenRepo:
    def __init__(self) -> None:
        self.saved: dict[str, int] = {}

    def save_token(self, user_id: str, expires_at: int) -> None:
        self.saved[user_id] = expires_at


def test_issue_session() -> None:
    repo = InMemoryTokenRepo()
    svc = AuthService(clock=FakeClock(), repo=repo, ttl_seconds=60)
    assert svc.issue_session("u-1") == 1_700_000_060
    assert repo.saved["u-1"] == 1_700_000_060
\`\`\`

> [!IMPORTANT]
> **DIP vs DI:** Dependency Inversion is the **architecture rule** (domain owns the \`Protocol\`, infrastructure implements it). Dependency Injection is the **wiring technique** (passing the concrete object into \`__init__\`).

<details>
<summary><strong>[TRICKY] Why is monkeypatching boto3/requests worse than injecting a Protocol?</strong></summary>

\`unittest.mock.patch("module.requests.post")\` couples tests to private import paths and implementation details. Injecting a \`Protocol\` makes the dependency explicit in the signature and lets static type-checkers verify your test fakes.

</details>
`,

  drills: `
## 7. Rapid Diagnosis Cheat Sheet for Refactoring Interviews

| Code Smell You See | Principle Violated | First Refactoring Move |
| :--- | :--- | :--- |
| Class imports \`sqlite3\`, \`smtplib\`, AND \`jinja2\` | **SRP** + **DIP** | Extract \`Repository\`, \`Renderer\`, \`Notifier\` protocols |
| Giant \`if kind == ... elif kind == ...\` chain | **OCP** | Replace branches with a \`dict[str, StrategyProtocol]\` registry |
| Subclass overrides method with \`pass\` or \`raise NotImplementedError\` | **LSP** + **ISP** | Split capability into a narrower \`Protocol\` |
| Test needs 8 \`MagicMock\` stubs to test 1 method | **ISP** + **DIP** | Shrink parameter type to a 1-2 method \`Protocol\` |
| Domain class instantiates \`PostgresClient()\` inside \`__init__\` | **DIP** | Accept \`RepoProtocol\` in \`__init__\`; wire in \`main.py\` |

<details>
<summary><strong>[SCENARIO] In a 45-minute LLD interview, in what order should you apply SOLID?</strong></summary>

1. **SRP** first: identify actors and split domain entities from I/O services.
2. **DIP + ISP** second: define minimal \`Protocol\` boundaries at the edges (DB, payment, queue).
3. **OCP** third: introduce strategy/registry hooks only where requirements explicitly vary.
4. **LSP** check last: verify every concrete implementation honors preconditions, postconditions, and exceptions.

</details>
`,

  solidMaster: `
# Master SOLID Reference & 1-Page Cheat Sheet (Python)

## Principle-by-Principle Comparison Matrix

| Principle | Core Question | Python Tooling | Primary Anti-Pattern |
| :--- | :--- | :--- | :--- |
| **S — SRP** | *Who can ask this module to change?* | Separate modules, \`@dataclass\`, thin use-cases | God class mixing SQL + HTTP + business rules |
| **O — OCP** | *Can I add a variant without editing tested core?* | \`Protocol\` + \`dict\` registry, \`@singledispatch\` | Growing \`if/elif\` chains on enum/type tags |
| **L — LSP** | *Can any subtype replace the base without surprises?* | Variance-aware typing, contract tests | \`Square(Rectangle)\`, \`NotImplementedError\` overrides |
| **I — ISP** | *Is any caller forced to depend on unused methods?* | Small client-owned \`Protocol\`s | Fat \`Repository\` / \`Service\` ABCs with 15 methods |
| **D — DIP** | *Does business policy import infrastructure details?* | Constructor injection + composition root | Hard-coded \`boto3\` / \`psycopg2\` inside domain |

## 30-Second Interview Summary

> "SOLID in Python is about **managing change and testability**: **SRP** groups code by actor, **ISP** keeps \`Protocol\` boundaries minimal for each caller, **DIP** keeps domain policy independent of I/O, **OCP** lets us add new behaviors via registries or plugins, and **LSP** guarantees every implementation honors the behavioral contract."
`,

  oopMaster: `
# Python OOP Mastery Appendix & 1-Page Cheat Sheet

## 1. Python-Specific OOP Mechanics Interviewers Test

| Mechanism | Purpose | Key Trade-off |
| :--- | :--- | :--- |
| \`@dataclass(frozen=True)\` | Immutable value objects with auto \`__eq__\`, \`__hash__\`, \`__repr__\` | Cannot mutate fields; use \`dataclasses.replace()\` |
| \`__slots__ = (...)\` | Eliminates per-instance \`__dict__\` (~40–60% less RAM) | Blocks dynamic attributes unless \`__dict__\` is included |
| \`@property\` | Computed attributes & invariant validation without breaking callers | Keep getters O(1) and side-effect free |
| \`abc.ABC\` vs \`typing.Protocol\` | Nominal inheritance vs structural duck-typing | Use \`ABC\` for shared base logic; \`Protocol\` for decoupled ports |
| \`C3 MRO\` (\`Class.__mro__\`) | Deterministic method lookup in multiple inheritance | Prefer mixins or composition over deep diamond hierarchies |

## 2. Quick Python Pattern: Immutable Value Object + Composition

\`\`\`python
from dataclasses import dataclass, replace
from typing import Protocol


@dataclass(frozen=True, slots=True)
class Money:
    cents: int
    currency: str = "USD"

    def __post_init__(self) -> None:
        if self.cents < 0:
            raise ValueError("Money cannot be negative")

    def add(self, other: "Money") -> "Money":
        if self.currency != other.currency:
            raise ValueError("Currency mismatch")
        return replace(self, cents=self.cents + other.cents)


class PaymentGateway(Protocol):
    def charge(self, amount: Money) -> str: ...
\`\`\`

## 3. UML Relationship Mapping in Python

| UML Relationship | Lifetime Coupling | Python Implementation |
| :--- | :--- | :--- |
| **Association** | Independent | Reference stored as attribute (\`self.customer = customer\`) |
| **Aggregation** (\`o--\`) | Child outlives parent | Collection of injected objects (\`self.players: list[Player]\`) |
| **Composition** (\`*--\`) | Child dies with parent | Created & owned exclusively inside parent (\`self._items = []\`) |
| **Dependency** (\`..>\`) | Temporary (method call) | Parameter or local import (\`def export(self, fmt: Formatter)\`) |
| **Generalization** (\`--|>\`) | Is-A inheritance | \`class Dog(Animal):\` |
| **Realization** (\`..|>\`) | Implements contract | \`class StripeGateway:\` matching \`PaymentGateway(Protocol)\` |
`
};
