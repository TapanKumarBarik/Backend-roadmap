# 19 · Public API & Library Design: Builders, Options and Dependency Injection

<!-- hero: lld -->
**Low-Level Design · Lecture 19 · 60 minutes** · Prerequisites: [04 · SOLID](../04-solid-principles/README.md), [06 · Creational Patterns](../06-creational-patterns/README.md) and [18 · LRU/LFU Cache & Rate Limiter](../18-lru-lfu-cache-and-rate-limiter/README.md).

> [!sixty]
> 1. **A public API is a promise to strangers.** Make objects hard to construct wrongly and safe to share.
> 2. **Required collaborators go in the constructor**, typed as small interfaces, so the object is valid from the first instant and tests inject fakes.
> 3. **Optional settings go in a named, immutable options object with defaults**, validated once; add a builder only for ordering or cross-field validation.
> 4. **Wire everything in one composition root.** Domain classes never `new` their own network client; a Service Locator hides dependencies and is an anti-pattern.
> 5. **Change the surface only with a version number that tells the truth:** PATCH fixes, MINOR adds (with defaults), MAJOR breaks, and deprecate before you remove.

## Roadmap

*"Design a small HTTP client library other teams will import. It needs timeouts, retries and headers, and it must be easy to test."* The interviewer probes three things at once: can I **construct** it without a nine-argument call full of booleans, does the business class **receive** its network client or create it, and if you add a setting next quarter do **three hundred services break**? This lecture answers each with runnable code.

After this lecture you will be able to:

- design an options object that never exists half-valid
- use constructor injection and test with fakes
- choose between options object, builder and fluent API
- explain why a Service Locator and setter injection hurt
- avoid mutable defaults and captive dependencies
- decide the next version number and read a caret range

> [!key] **Required in the constructor, optional in an options object, wired at the root.**

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Sketch `BillingService → PaymentGateway / Metrics` in [LLD Studio](/tools/lld-studio/). PDF: [API, Library Design & DI](/notes/lld-study-pack/lld-19-api-library-design-and-di.pdf) or the [Complete Guide](/notes/lld-study-pack/lld-machine-coding-complete-guide.pdf).

## A puzzle: the default that remembered

A library author writes a constructor with a default list of tags. Two callers each create a client and add a tag. How many tags does the second client have?

```python
class Client:
    def __init__(self, tags=[]):
        self.tags = tags


a = Client()
a.tags.append("billing")
b = Client()
b.tags.append("search")
print(a.tags, b.tags, a.tags is b.tags)
```

<details>
<summary>Answer</summary>

```text
['billing', 'search'] ['billing', 'search'] True
```

Both clients share **one** list: Python creates the default once, when the function is defined, so every instance that uses the default mutates the same object. A public API must not have this trap. Use `tags=None` and build a fresh list inside, or better, a **frozen options object** that nobody can mutate.

</details>

## When this shows up in an interview

They are probing:

1. **Construction ergonomics.** Can I build it without a 9-argument constructor and a call like `HttpClient("https://api", "POST", None, 30, 3, True, False, "{}")`?
2. **Dependency direction.** Does the business class create its own network client, or receive one?
3. **Evolvability.** If you add a setting next quarter, do 300 services break?

The smells that give it away:

```text
HttpClient("https://api", "POST", None, 30, 3, True, False, "{}")   # boolean blindness
class Billing:  def __init__(self): self.gw = StripeGateway()        # hidden concrete dependency
client = PaymentClient(); client.charge(100)                          # forgot set_api_key() -> crash
```

```mermaid
flowchart TD
  subgraph Root["Composition root"]
    Cfg["ClientOptions (frozen)"]
    Stripe["StripeGateway"]
    Dd["DatadogMetrics"]
  end
  Root --> Billing["BillingService"]
  Billing --> G["PaymentGateway (interface)"]
  Billing --> M["Metrics (interface)"]
```

| Problem | Tool | Why |
| :--- | :--- | :--- |
| Many optional settings | **Options object** (frozen) or a **fluent builder** | Self-documenting, order-free, a new field breaks nobody |
| Settings validated together | A builder whose `build()` validates | The object can never exist half-configured |
| A class needs a network, DB or clock | **Constructor injection** of an interface | Visible dependencies, trivially faked |
| Six or more collaborators | Split the class (SRP), **not** a locator | A long constructor is a smell, not a reason to hide dependencies |
| Old callers must keep working | **SemVer** and a deprecation window | Breaking is MAJOR, additive is MINOR |

| DI flavour | How | Verdict |
| :--- | :--- | :--- |
| **Constructor injection** | Dependencies are `__init__` parameters | The default: valid from the first instant |
| **Setter or method injection** | `set_gateway(g)` after construction | Temporal coupling; only for truly optional collaborators |
| **Service Locator** | `Locator.get(IGateway)` inside the class | Hidden dependencies and runtime-only failure: avoid |
| **Container (framework)** | Registers types and builds the graph | Fine, if classes stay container-agnostic |

## Step 1: an options object that cannot be wrong

### By hand

Settings are independent and have defaults, so make them one **frozen** value: `timeout`, `retries`, `user_agent`, and tomorrow `idempotency_prefix`. Validate them **once**, when the object is created, so an invalid `ClientOptions` can never exist. Because it is frozen, change means *copy with change*.

### Step 1: freeze, validate, copy

```python
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class ClientOptions:
    timeout: float = 30
    retries: int = 3
    user_agent: str = "sdk/1.0"

    def __post_init__(self):
        if self.timeout <= 0 or not 0 <= self.retries <= 10:
            raise ValueError("bad options")

    def with_(self, **changes):
        return replace(self, **changes)


base = ClientOptions()
fast = base.with_(timeout=5, retries=0)
print(base, fast, base == ClientOptions())
try:
    base.timeout = 1
except AttributeError as error:
    print("frozen:", type(error).__name__)
try:
    base.with_(retries=99)
except ValueError as error:
    print("rejected:", error)
```

```text
ClientOptions(timeout=30, retries=3, user_agent='sdk/1.0') ClientOptions(timeout=5, retries=0, user_agent='sdk/1.0') True
frozen: FrozenInstanceError
rejected: bad options
```

The original is untouched, the copy is validated by the same rules, equal values compare equal, and assigning to a field is an error. Adding `idempotency_prefix=""` tomorrow is a MINOR change: every existing call keeps working. You write the full version in the editor below.

## Step 2: receive your collaborators

### By hand

`BillingService` needs a gateway and metrics. It declares them in its **constructor**, as the small interfaces it uses (`charge`, `increment`), and creates nothing. Production passes Stripe and Datadog; a test passes two ten-line fakes.

### Step 1: inject and fake

```python
class FakeGateway:
    def __init__(self):
        self.calls = []

    def charge(self, key, cents):
        self.calls.append((key, cents))
        return "ch_1"


class FakeMetrics:
    def __init__(self):
        self.names = []

    def increment(self, name):
        self.names.append(name)


class Billing:
    def __init__(self, gateway, metrics):
        self._gateway, self._metrics = gateway, metrics

    def process(self, invoice_id, cents):
        charge_id = self._gateway.charge("inv-" + invoice_id, cents)
        self._metrics.increment("charge.ok")
        return charge_id


gateway, metrics = FakeGateway(), FakeMetrics()
print(Billing(gateway, metrics).process("7", 1999))
print(gateway.calls, metrics.names)
```

```text
ch_1
[('inv-7', 1999)] ['charge.ok']
```

No network, no mocking library: the test passes in microseconds and asserts on what the fakes recorded. Had `Billing` written `self.gw = StripeGateway()` inside its constructor, this test could not exist. You write the version with retries and a stable idempotency key in the editor below.

## Step 3: the composition root

### By hand

Somewhere the concrete classes have to be chosen. Do it in **one place**, `main` (or a container), and nowhere else: domain code never calls `new Stripe...`. Swapping Stripe for Adyen is then a one-line change at the root.

### Step 1: wiring in one place

```python
class FakeGateway:
    def charge(self, key, cents):
        return "ch_1"


class FakeMetrics:
    def increment(self, name):
        pass


class Billing:
    def __init__(self, gateway, metrics):
        self._gateway, self._metrics = gateway, metrics


def build_service(env):
    gateway = FakeGateway() if env == "test" else None       # a real gateway in production
    if gateway is None:
        raise RuntimeError("configure a real gateway")
    return Billing(gateway, FakeMetrics())


service = build_service("test")
print(type(service).__name__, type(service._gateway).__name__)
```

```text
Billing FakeGateway
```

`Billing` has no idea which gateway it holds. A container such as a DI framework only automates this wiring; the classes themselves stay free of any container, so they work without one in tests.

## Step 4: the version number tells the truth

### By hand

| Change | Bump | Example |
| :--- | :--- | :--- |
| A bug fix, internals only | PATCH `1.4.x` | Fix a race inside the cache |
| A backward-compatible addition | MINOR `1.x.0` | A new optional `idempotency_prefix` with a default |
| Remove, rename, change a signature or its meaning | MAJOR `x.0.0` | `charge(int)` becomes `charge(Money)` |

### Step 1: compute it

```python
def bump(version, changes):
    major, minor, patch = map(int, version.split("."))
    if "breaking" in changes:
        return f"{major + 1}.0.0"
    if "feature" in changes:
        return f"{major}.{minor + 1}.0"
    return f"{major}.{minor}.{patch + 1}"


print(bump("1.4.2", ["fix"]), bump("1.4.2", ["fix", "feature"]), bump("1.4.2", ["breaking", "fix"]))
print("1.10.0" < "1.9.0", (1, 10, 0) < (1, 9, 0))
```

```text
1.4.3 1.5.0 2.0.0
True False
```

The largest change decides, so one breaking change makes the whole release a MAJOR. The last line is a classic trap: comparing versions as **text** says `1.10.0 < 1.9.0`; compare them as tuples of numbers. The editor problem adds the pre-1.0 rule and caret ranges.

## Step 5: the full code

````carousel
```python
from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Protocol


# ── Options object: immutable, defaults for everything optional ─────────
@dataclass(frozen=True)
class ClientOptions:
    timeout_s: float = 30.0
    retries: int = 3
    user_agent: str = "billing/1.0"

    def __post_init__(self) -> None:
        if self.timeout_s <= 0:
            raise ValueError("timeout_s must be > 0")
        if self.retries < 0:
            raise ValueError("retries must be >= 0")

    def with_(self, **changes) -> "ClientOptions":
        return replace(self, **changes)  # re-runs validation


# ── Optional fluent builder over the options (nice for many settings) ───
class ClientOptionsBuilder:
    def __init__(self) -> None:
        self._values: dict = {}

    def timeout(self, seconds: float) -> "ClientOptionsBuilder":
        self._values["timeout_s"] = seconds
        return self

    def retries(self, count: int) -> "ClientOptionsBuilder":
        self._values["retries"] = count
        return self

    def build(self) -> ClientOptions:
        return ClientOptions(**self._values)  # validation happens here


# ── Abstractions the business code depends on (DIP) ─────────────────────
class PaymentGateway(Protocol):
    def charge(self, amount_cents: int, options: ClientOptions) -> str: ...


class Metrics(Protocol):
    def increment(self, name: str, value: int = 1) -> None: ...


class BillingService:
    """Receives collaborators; never constructs them."""

    def __init__(
        self,
        gateway: PaymentGateway,
        metrics: Metrics,
        options: ClientOptions | None = None,
    ) -> None:
        self._gateway = gateway
        self._metrics = metrics
        self._options = options or ClientOptions()

    def process_invoice(self, invoice_id: str, amount_cents: int) -> str:
        tx = self._gateway.charge(amount_cents, self._options)
        self._metrics.increment("invoices.processed")
        return f"{invoice_id}:{tx}"


# ── Test doubles (fakes) ────────────────────────────────────────────────
class FakeGateway:
    def __init__(self) -> None:
        self.calls: list[tuple[int, ClientOptions]] = []

    def charge(self, amount_cents: int, options: ClientOptions) -> str:
        self.calls.append((amount_cents, options))
        return f"tx_{len(self.calls)}"


class FakeMetrics:
    def __init__(self) -> None:
        self.counts: dict[str, int] = {}

    def increment(self, name: str, value: int = 1) -> None:
        self.counts[name] = self.counts.get(name, 0) + value


if __name__ == "__main__":
    # Composition root: the ONLY place that knows concrete types.
    gateway, metrics = FakeGateway(), FakeMetrics()
    opts = ClientOptionsBuilder().timeout(5).retries(2).build()
    billing = BillingService(gateway, metrics, opts)

    print(billing.process_invoice("inv-1", 9900))
    print(metrics.counts)
    print(gateway.calls[0][1])

    try:
        ClientOptionsBuilder().timeout(-1).build()
    except ValueError as err:
        print("rejected:", err)

    # Frozen: mutation is impossible, copy-with-change is the way
    try:
        opts.retries = 9  # type: ignore[misc]
    except Exception as err:
        print("frozen:", type(err).__name__)
    print(opts.with_(retries=5).retries, opts.retries)
```
<!-- slide -->
```csharp
public sealed record ClientOptions
{
    public TimeSpan Timeout { get; init; } = TimeSpan.FromSeconds(30);
    public int Retries { get; init; } = 3;
    public string UserAgent { get; init; } = "billing/1.0";
}

public sealed class ClientOptionsBuilder
{
    private TimeSpan _timeout = TimeSpan.FromSeconds(30);
    private int _retries = 3;

    public ClientOptionsBuilder WithTimeout(TimeSpan t)
    {
        if (t <= TimeSpan.Zero) throw new ArgumentOutOfRangeException(nameof(t));
        _timeout = t;
        return this;
    }

    public ClientOptionsBuilder WithRetries(int n)
    {
        if (n < 0) throw new ArgumentOutOfRangeException(nameof(n));
        _retries = n;
        return this;
    }

    public ClientOptions Build() => new() { Timeout = _timeout, Retries = _retries };
}

public interface IPaymentGateway
{
    Task<string> ChargeAsync(int amountCents, ClientOptions options);
}

public interface IMetrics
{
    void Increment(string name, int value = 1);
}

public sealed class BillingService
{
    private readonly IPaymentGateway _gateway;
    private readonly IMetrics _metrics;
    private readonly ClientOptions _options;

    public BillingService(IPaymentGateway gateway, IMetrics metrics, ClientOptions? options = null)
    {
        _gateway = gateway ?? throw new ArgumentNullException(nameof(gateway));
        _metrics = metrics ?? throw new ArgumentNullException(nameof(metrics));
        _options = options ?? new ClientOptions();
    }

    public async Task<string> ProcessInvoiceAsync(string invoiceId, int amountCents)
    {
        var tx = await _gateway.ChargeAsync(amountCents, _options);
        _metrics.Increment("invoices.processed");
        return $"{invoiceId}:{tx}";
    }
}

// Composition root (Program.cs) — idiomatic .NET exposes one extension method:
public static class BillingRegistration
{
    public static IServiceCollection AddBilling(
        this IServiceCollection services, Action<ClientOptionsBuilder>? configure = null)
    {
        var builder = new ClientOptionsBuilder();
        configure?.Invoke(builder);
        services.AddSingleton(builder.Build());
        services.AddScoped<BillingService>();
        return services;
    }
}
```
````

**What this buys you**

| Decision | Payoff |
| :--- | :--- |
| `frozen=True` options | Safe to share across threads; no caller can mutate shared config |
| Validation in `__post_init__` or `Build()` | An invalid `ClientOptions` can never exist |
| Protocols for gateway and metrics | Tests inject fakes; no mocking framework needed |
| One composition root | Swapping Stripe for Adyen is a one-line change in `main` |
| Defaulted fields | A new option is a MINOR release; old callers are untouched |

## Edges: where this goes wrong

- **Setter injection and temporal coupling.** `client = PaymentClient(); client.charge(100)` with a forgotten `set_api_key` fails at the *worst* time. Mandatory things go in the constructor; if there are too many, the class has too many jobs.
- **Service Locator.** `Locator.get(IDatabase)` inside a method hides dependencies and fails at runtime; tests must set global state.
- **Mutable default arguments.** `def __init__(self, headers={})` shares one dict across all instances (the puzzle).
- **Captive dependency (containers).** A *scoped* service registered inside a *singleton* freezes the first request's instance forever. A service may only depend on services with the same or a longer lifetime.
- **Optional parameters are not binary-safe (C#).** Adding `compress = false` to `Export(path)` is source-compatible but changes the compiled signature; already-built callers throw `MissingMethodException`. Keep the old overload and delegate.
- **Over-abstraction.** One implementation and no test pain? A plain class is fine. Add the interface when you have a second implementation or need a fake.
- **Leaky builders.** A builder whose `build()` can return a half-valid object is a setter bag with extra steps.

**Illustrative failure (a common pattern, not a named incident):** a shared auth SDK added a *required* `region` constructor argument and shipped it as a PATCH. Every service on `^1.4.0` picked it up on the next build; about 240 pipelines failed at once and restarting pods crash-looped. Fixes: an options object with defaults, a CI check that diffs the public API against the last release, and a MAJOR bump with a deprecation window for anything truly breaking.

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| A private helper used in one file | A plain function; no options object |
| One implementation and no test pain | A concrete class; add the interface later |
| Two optional settings, ever | Keyword arguments with defaults |
| An internal service not published | Skip SemVer ceremony; keep the deprecation habit |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "A constructor with nine arguments" | An options object or builder |
| "Forgot to call `set_x()`" | Move it into the constructor |
| "Cannot unit test it, it calls Stripe" | Inject a gateway interface |
| "Add a setting without breaking callers" | A defaulted field, a MINOR release |
| "Constructor takes seven collaborators" | Split the class (SRP) |
| "Singleton returns stale data" | A captive dependency: inject a factory |

## A recipe

```mermaid
flowchart TD
  A["List required collaborators"] --> B["Constructor, small interfaces"]
  B --> C["Optional settings: frozen options"]
  C --> D["Validate once"]
  D --> E["Wire in one root"]
  E --> F["Version with SemVer"]
```

## Tricks and traps

> [!pitfall]
> **The PATCH that broke 240 pipelines.** A shared SDK made a new `region` argument required and released it as a patch. Everything pinned to `^1.4.0` accepted it automatically, and the next build of every service failed. The cause was not the argument: it was **a version number that lied** (a breaking change shipped as a PATCH) and a constructor with no defaults. **Fix:** new settings are optional with a default (MINOR), anything breaking is a MAJOR, and the public API is diffed against the last release in CI so the number is checked by a machine.

| Anti-pattern | Why it hurts | Fix |
| :--- | :--- | :--- |
| A telescoping constructor with positional booleans | Unreadable, order-sensitive | An options object or builder with named fields |
| `self.gw = StripeGateway()` inside the service | Untestable, welded to a vendor | Inject `PaymentGateway` |
| Service Locator in domain code | Hidden dependencies, runtime failures | Constructor injection |
| Mutable shared config | One caller changes timeouts for everyone | `frozen=True` and `with_()` |
| A breaking change in a PATCH | Mass build failures | SemVer and an API-diff gate |
| An interface for every noun | Noise and indirection | Interfaces at real boundaries only |

## Real-world examples

- **AWS and Stripe SDKs:** a client object configured once with defaults, plus per-call options.
- **Java and .NET containers (Spring, ASP.NET Core):** constructor injection and lifetimes (singleton, scoped, transient).
- **npm and PyPI:** caret and compatible-release ranges depend entirely on honest SemVer.
- **Go's `http.Client` and functional options:** the same "defaults plus named options" idea.

## Practice

Try each item before opening the answer.

### 1. By hand

A library is at `2.3.1`. The next release contains a bug fix, a new optional parameter with a default, and a removed deprecated method. What is the version?

<details>
<summary>Answer</summary>

`3.0.0`: removing a method is breaking, the largest change decides, and MINOR and PATCH reset to `0`.

</details>

### 2. Predict the output

```python
print((1, 10, 0) > (1, 9, 0), "1.10.0" > "1.9.0")
```

<details>
<summary>Answer</summary>

```text
True False
```

As numbers `1.10.0` is newer; as text `"1.1"` sorts before `"1.9"`, so the string comparison is wrong. Always compare parsed numbers.

</details>

### 3. Find the bug

```python
class Billing:
    def __init__(self):
        self.gateway = StripeGateway()
```

What is wrong, and how do you test `Billing` today?

<details>
<summary>Answer</summary>

The class creates its own concrete collaborator, so a test would call the real vendor (or need monkeypatching). Accept the gateway in the constructor, typed by the methods `Billing` needs, and create `StripeGateway` once, in the composition root.

</details>

### 4. Builder or options object?

<details>
<summary>Answer</summary>

An options object (a frozen dataclass or record) when the settings are independent and defaulted. A builder when you need ordering, cross-field validation or a readable multi-step construction. A builder can produce an options object.

</details>

### 5. A singleton depends on a scoped DB context

<details>
<summary>Answer</summary>

A captive dependency: the singleton keeps the first scope's instance forever and returns stale data. Make the consumer scoped, or inject a factory and create a short-lived instance per operation.

</details>

### 6. Adding a required setting

<details>
<summary>Answer</summary>

Do not make it required in a minor. Add it with a default (MINOR). If it truly must be required, ship a MAJOR, keep the old path with a deprecation warning for at least two minors, and publish a migration note.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Immutable Options Object with Copy-With-Change](/practice/code/immutable-client-options/):** frozen, validated at creation, changed by copying.
- **[Billing Service: Injected Gateway, Retries, Idempotency Key](/practice/code/constructor-injection-billing/):** constructor injection tested with fakes.
- **[Semantic Versions: Bump Rules and Caret Ranges](/practice/code/semver-bump-and-caret/):** the number that tells the truth.

More: [Server Config Builder](/practice/code/lld-config-builder/) (the fluent builder version).

## What you'd say in two minutes

> "I'd make construction impossible to get wrong. Required collaborators, the gateway and metrics, are constructor parameters typed as small interfaces, so the service is valid the moment it exists and tests can inject fakes. Optional settings live in an immutable options object with defaults, optionally built through a fluent builder that validates in `build()`. That way adding a setting is a MINOR release and old callers keep working.
>
> All the concrete wiring happens in one composition root, so swapping Stripe for Adyen is one line and the domain never calls `new`. I avoid setter injection for mandatory dependencies (temporal coupling) and Service Locator (hidden dependencies, runtime failures), and I watch for mutable defaults and captive dependencies. I version with SemVer, deprecate before removing, and diff the public API in CI so a breaking change cannot ship as a patch."

## Mini interview Q&A

<details>
<summary><strong>1. Why prefer constructor injection over setter injection? [BASIC]</strong></summary>

It makes the object valid from the first instant and makes dependencies visible in the signature. Setter injection allows half-configured objects and temporal coupling (`charge()` before `set_api_key()`).

</details>

<details>
<summary><strong>2. DIP versus IoC versus DI? [BASIC]</strong></summary>

**DIP** is the design rule: depend on abstractions. **IoC** means a framework or caller owns control flow or object creation. **DI** is the technique that supplies the concrete collaborators, usually through the constructor.

</details>

<details>
<summary><strong>3. Builder or options object? [BASIC]</strong></summary>

Options object when settings are independent and defaulted. Builder when you need ordering, cross-field validation or a readable multi-step construction. A builder can produce an options object.

</details>

<details>
<summary><strong>4. Why is Service Locator an anti-pattern? [TRICKY]</strong></summary>

The constructor no longer reveals what the class needs, missing registrations fail at runtime inside a method, and tests must mutate global state.

</details>

<details>
<summary><strong>5. You must add a required setting to a published SDK. How? [SCENARIO]</strong></summary>

Add it as an optional field with a default (MINOR). If it truly must be required, ship a MAJOR with a deprecation period and a migration note.

</details>

<details>
<summary><strong>6. A singleton returns stale data from a scoped DB context. Why? [SCENARIO]</strong></summary>

A captive dependency. Make the consumer scoped, or inject a factory and create a short-lived instance per operation.

</details>

<details>
<summary><strong>7. Why does `def __init__(self, tags=[])` bite? [TRICKY]</strong></summary>

The default list is created once and shared by every instance. Use `None` and build a fresh list, or a frozen options object.

</details>

<details>
<summary><strong>8. Your constructor takes seven collaborators. [SCENARIO]</strong></summary>

An SRP smell: split the class by responsibility or group cohesive collaborators behind a facade. A service locator only hides the symptom.

</details>

## Quiz

1. Where do required collaborators belong?
   - A) In a setter
   - B) In a global
   - C) In the constructor
   - D) In a config file
2. Where do optional settings belong?
   - A) In a frozen options object with defaults
   - B) In many positional booleans
   - C) In globals
   - D) In setters called in any order
3. Why validate in `__post_init__` or `build()`?
   - A) It is faster
   - B) An invalid object can then never exist
   - C) Python requires it
   - D) To log errors
4. What is a composition root?
   - A) A base class
   - B) The one place that chooses and wires concrete classes
   - C) A database table
   - D) A design pattern for trees
5. What is wrong with Service Locator?
   - A) It is slow
   - B) It needs threads
   - C) It cannot be typed
   - D) It hides dependencies and fails at runtime
6. A backward-compatible new option is which release?
   - A) PATCH
   - B) MINOR
   - C) MAJOR
   - D) None
7. What does `^1.4.0` accept?
   - A) Only 1.4.0
   - B) Anything newer
   - C) 1.4.0 up to but not including 2.0.0
   - D) 1.x and 2.x
8. What is a captive dependency?
   - A) A singleton that holds a scoped instance forever
   - B) A required argument
   - C) A frozen object
   - D) A private method

<details>
<summary>Show Answer Key</summary>

1. **C**: valid from the first instant.
2. **A**: named, immutable, defaulted.
3. **B**: validate once.
4. **B**: one wiring place.
5. **D**: hidden and runtime-only.
6. **B**: additive with a default.
7. **C**: compatible means the major is unchanged.
8. **A**: stale scoped data.

</details>

For more practice, take the full quiz set [Public API and DI design](/practice/quiz/lld-api-library-design-di/) (16 questions).

## Glossary

- **Options object:** a named, immutable bundle of settings with defaults.
- **Constructor injection:** dependencies supplied as constructor parameters.
- **Composition root:** the single place where concrete classes are wired.
- **Service Locator:** a global registry classes pull dependencies from; an anti-pattern.
- **SemVer:** `MAJOR.MINOR.PATCH` with a promise about compatibility.
- **Deprecation:** announcing a removal before doing it.
- **Captive dependency:** a long-lived object holding a short-lived one.

## One-page cheat sheet

> [!cheatsheet] Public API & Library Design — Master Cheat Sheet
> ### 1. Constructors, Options & Composition Root
> - **Required Collaborators:** Pass mandatory dependencies in the constructor, typed as small interfaces (`Protocol` / `interface`).
> - **Immutable Options:** Group optional settings in a frozen options object (`frozen=True` / `record`, updated via `replace()` / `with`); add a fluent builder only when validation or ordering matters.
> - **Single Composition Root:** Wire everything in one place (`main` / DI container); domain objects never `new` their own collaborators.
>
> ### 2. Pitfalls & Versioning
> - **Anti-Patterns to Avoid:** Setter injection for mandatory dependencies, Service Locator, mutable default arguments, and captive dependencies (a singleton depending on a scoped service).
> - **SemVer & Binary Compatibility:** `PATCH` for fixes, `MINOR` for additive changes, `MAJOR` for breaking changes (deprecate first); in C#, keep old overloads because optional parameters bake into call sites.
>
> ### 3. Interview Verification Checklist
> - [ ] Pass required dependencies via constructor interfaces, not Service Locator
> - [ ] Freeze options objects with safe defaults and zero mutable defaults
> - [ ] Keep all wiring in the composition root and check lifetime scopes
> - [ ] Say aloud: *"Required in the constructor, optional in an options object, wired at the root."*

## Check yourself

> [!check]
> - I can design a frozen, validated options object
> - I can inject collaborators and test with fakes
> - I can choose between options object and builder
> - I can say why a Service Locator hurts
> - I can name mutable defaults and captive dependencies
> - I can decide the next version number

## Go deeper on the site

- [SOLID Principles](../04-solid-principles/README.md): the Dependency Inversion Principle
- [Creational Patterns](../06-creational-patterns/README.md): Builder
- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): immutability and sharing

## Further reading

- [Semantic Versioning 2.0.0](https://semver.org/)
- [Martin Fowler: Inversion of Control Containers and the Dependency Injection pattern](https://martinfowler.com/articles/injection.html)
- [Mark Seemann: Service Locator is an Anti-Pattern](https://blog.ploeh.dk/2010/02/03/ServiceLocatorisanAnti-Pattern/)

## Summary

- **Constructor + options split:** Require mandatory collaborators as small constructor interfaces (`Protocol`/`interface`) and group optional knobs in an immutable options object with defaults.
- **One composition root:** Wire implementations at the application boundary (`main` or DI container) so domain code stays decoupled and testable with fakes.
- **Avoid wiring traps:** Never hide dependencies behind Service Locators, mutable defaults, or captive dependencies (singletons holding scoped services).
- **Honest versioning:** Follow SemVer strictly (`PATCH` / `MINOR` / `MAJOR`), deprecating before removing and preserving overloads where optional parameters bake into callers.

## Next

**[20 · Anti-Patterns & Code Smells](../20-anti-patterns-and-code-smells/README.md)**: god objects, anemic models, train wrecks, and how to name the principle you are fixing.
