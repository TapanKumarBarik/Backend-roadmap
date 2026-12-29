# Core Design Principles — DRY, KISS, YAGNI, Law of Demeter

<!-- hero: lld -->
**Low-Level Design · Lecture 5 · 45 minutes** · Prerequisites: [01 · Classes & Objects](../01-classes-objects-and-oop-building-blocks/README.md) and [04 · SOLID](../04-solid-principles/README.md).

> [!sixty]
> 1. **DRY means one authority for a *business rule*, not "never repeat a line".** The same VAT formula in four services will drift; `Customer` and `Vendor` having a `name` field in common is a coincidence, and merging them is the real bug.
> 2. **Rule of Three.** First copy: write it clearly. Second: tolerate it, it may be a coincidence. Third identical *domain* use: extract. **Duplication is cheaper than the wrong abstraction.**
> 3. **KISS: the simplest design that meets the requirement.** If you cannot justify a pattern in one sentence, use a plain function or a single class. Simple is not easy: easy is one more flag on the God method.
> 4. **YAGNI: build today's need.** A `PaymentPluginRegistry` for one provider is cost now and benefit never. But if the requirement already names UPI and wallets for next quarter, an interface is foresight, not speculation.
> 5. **Law of Demeter: talk to friends, not strangers.** `order.get_customer().get_wallet().deduct(50)` couples you to three classes; `customer.pay(50)` couples you to one. Tell, don't ask, and keep the checks next to the data.

> [!TIP]
> **Study pack** · [Case 05 · Separate a changing rule · PDF](/notes/lld-study-pack/lld-object-design-interviews.pdf)

## Roadmap

SOLID (Lecture 04) shapes classes. These four heuristics shape the **everyday decisions between two designs**: should these two helpers become one, should this framework exist yet, should the caller walk through that object? They show up when an interviewer says *"You have three similar payment helpers. Would you extract a base class?"*, *"Why is there a `PluginManager` here? We have one provider."*, or reads your code and asks *"What does `order.getCustomer().getWallet().deduct()` couple you to?"* They want **YAGNI, the Rule of Three, "coincidental vs essential" DRY and Tell-don't-ask**, not a list of patterns. We build each one from a small example and run it.

After this lecture you will be able to:

- tell essential duplication (one rule) from coincidental duplication (similar shape)
- apply the Rule of Three, and say why waiting is a design decision
- cut a speculative framework down to the requirement, and say when not to
- rewrite a train wreck (`a.b.c.d()`) as a call to one friend
- say when each rule is *wrong* to follow

> [!key] Ask **"is this the same rule, or does it just look the same?"** before you extract, and **"do I need this yet?"** before you build. Talk to one friend, and keep the guards next to the data.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Order → Customer → Wallet` against a single `Customer.pay()` edge, then run the Python demos below.

## A puzzle: two copies that agreed, until they did not

An invoice and a refund both add 7.5% VAT to a net amount of `10.10`. Someone "fixed" one of the rounding rules later. What do the two lines print?

```python
from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal

CENT = Decimal("0.01")
VAT_RATE = Decimal("0.075")


def invoice_vat(net):
    return (net * VAT_RATE).quantize(CENT, rounding=ROUND_HALF_UP)


def refund_vat(net):
    return (net * VAT_RATE).quantize(CENT, rounding=ROUND_DOWN)   # someone "fixed" one copy


net = Decimal("10.10")
print("invoice:", invoice_vat(net))
print("refund :", refund_vat(net))
```

Is the bug in the refund, the invoice, or in how they were written? Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
invoice: 0.76
refund : 0.75
```

**One cent apart**, and neither line is "wrong" on its own: each is a sensible rounding rule. The bug is that the *same business rule* exists in two places, so a change to one copy silently disagrees with the other. The customer is invoiced `0.76` VAT and refunded `0.75`, and nobody notices until an audit. That is what DRY protects: **one authority** for each business rule.

</details>

## When this shows up in an interview

Use this to decide *before you add a class*:

```mermaid
flowchart TD
  Q["Code looks alike"] --> Same["Same business rule?"]
  Same -->|no| Keep["Keep both (coincidental)"]
  Same -->|yes| Count["Third copy yet?"]
  Count -->|no, only 2| Wait["Tolerate it; note it"]
  Count -->|yes| Extract["Extract ONE authority"]
  Extract --> Chain["Callers walk a.b.c.d()?"]
  Chain -->|yes| Tell["Tell, don't ask: a method on the friend"]
  Chain -->|no| Done["Done"]
```

### Cheat view

| Principle | Means | Smell | Overuse failure |
| :--- | :--- | :--- | :--- |
| **DRY** | One authority for a *business* rule | Same tax formula copied in 4 services | Merging two domains that only *look* alike |
| **KISS** | Simplest design that meets the requirement | AbstractFactory-for-two-cases | Spaghetti with zero boundaries |
| **YAGNI** | Ship today's need | "Configurable plugin framework" for one caller | Refusing a known, imminent extension point |
| **Law of Demeter** | Talk to friends, not strangers | `a.getB().getC().charge()` | Dozens of empty forwarder methods |

## Step 1: DRY, essential or coincidental

### By hand

Look at two pieces of code that resemble each other and ask one question: **if the business changed this rule, would I have to change both?** If yes, the copies are one rule and must become one function (essential). If they would change for *different reasons*, the resemblance is an accident and they must stay apart (coincidental).

### Step 1: one authority

```python
from decimal import ROUND_HALF_UP, Decimal

CENT = Decimal("0.01")
VAT_RATE = Decimal("0.075")


def vat(net):
    return (net * VAT_RATE).quantize(CENT, rounding=ROUND_HALF_UP)


class InvoiceService:
    def total(self, net):
        return net + vat(net)


class RefundService:
    def refund(self, net):
        return net + vat(net)       # same RULE, so the same function


net = Decimal("10.10")
print("invoice:", InvoiceService().total(net))
print("refund :", RefundService().refund(net))
print(InvoiceService().total(net) == RefundService().refund(net))
```

```text
invoice: 10.86
refund : 10.86
True
```

Invoice and refund can no longer disagree: there is no second copy to edit. A third service (a credit note) is the moment of truth: does it call `vat()`, or write a new copy?

### Step 2: coincidental, keep apart

```python
from dataclasses import dataclass


@dataclass
class Customer:
    name: str
    address: str          # changes when a shopper moves (marketing, shipping)


@dataclass
class Vendor:
    name: str
    address: str          # changes with legal entity or tax registration rules


c, v = Customer("Asha", "12 Hill Rd"), Vendor("Hill & Co", "12 Hill Rd")
print(c.address == v.address)
print(type(c).__name__, type(v).__name__)
```

```text
True
Customer Vendor
```

Two classes with the same two fields **today**. They change for different actors (marketing and shipping versus legal and tax), so merging them would couple unrelated change rates.

> [!pitfall] **War story (compressed).** Engineers DRY'd consumer accounts and vendor accounts into one helper. Flags piled up (`isVendor`, `skipVat`, …). A tax hotfix flipped a flag and wrote vendor fields onto 12,000 consumer rows. **Fix:** separate types, and share only *proven domain rules*. Two clear classes beat one boolean jungle.

### The Rule of Three

1. **First copy:** write it clear.
2. **Second:** maybe still duplicate; it could be a coincidence.
3. **Third identical *domain* use:** extract.

## Step 2: KISS and YAGNI

### By hand

Before adding a class, say aloud what it buys *today*. "So we can add providers later" is a guess; "the requirement says UPI and wallets ship next quarter" is a fact. A guess gets a plain function, a fact gets an interface.

### Step 1: the framework nobody asked for

```python
class PaymentPluginRegistry:
    """One provider today, a framework tomorrow (that never comes)."""

    def __init__(self):
        self._plugins = {}

    def register(self, name, factory, *, priority=0, tags=()):
        self._plugins[name] = (factory, priority, tags)

    def resolve(self, name, *, context=None):
        factory, _, _ = self._plugins[name]
        return factory(context)


registry = PaymentPluginRegistry()
registry.register("card", lambda ctx: "card gateway", priority=1, tags=("eu",))
print(registry.resolve("card", context={"region": "eu"}))


def charge_card(card_token, cents):
    """What the requirement actually needs."""
    return cents > 0 and card_token.startswith("tok_")


print(charge_card("tok_abc", 500))
print(charge_card("bad", 500))
```

```text
card gateway
True
False
```

The registry has priorities, tags and a context nobody uses; the function does the job in two lines. If the interviewer *already* said "we will add UPI and wallets next quarter", a `PaymentGateway` interface is justified (the Strategy example in [04](../04-solid-principles/README.md)): that is foresight from a real requirement, not speculation.

**Simple is not easy.** Easy is "add another flag to the God method". Simple is "two small types that do not tangle".

## Step 3: the Law of Demeter

### By hand

A method may call: **itself, its own fields, its parameters, and objects it creates**. It should not reach through a friend to a friend's friend. Each extra dot in `a.b.c.d()` is a new class your code now depends on, and a new place for it to break when something in the middle changes.

```text
❌  order.get_customer().get_wallet().deduct(50)
✅  customer.pay(50)   # Customer talks to Wallet; the caller talks only to Customer
```

### Step 1: the train wreck

```python
class Wallet:
    def __init__(self, balance):
        self.balance = balance


class Customer:
    def __init__(self, wallet):
        self.wallet = wallet


class Checkout:
    def charge(self, customer, cents):
        # reaches through the customer into the wallet, and makes the rules itself
        if customer.wallet.balance >= cents:
            customer.wallet.balance -= cents
            return True
        return False


customer = Customer(Wallet(10_000))
print(Checkout().charge(customer, 4_000), customer.wallet.balance)
print(Checkout().charge(customer, 9_000), customer.wallet.balance)
customer.wallet.balance = -50                  # and anyone else can do this
print(customer.wallet.balance)
```

```text
True 6000
False 6000
-50
```

`Checkout` knows three things: the customer, that it has a wallet, and that the wallet has a public balance. And since the field is public, anyone can set it to `-50`.

### Step 2: tell the friend

```python
class Wallet:
    def __init__(self, balance_cents):
        self._balance = balance_cents

    def deduct(self, cents):
        if cents <= 0:
            raise ValueError("amount must be positive")      # policy next to the data
        if self._balance < cents:
            return False
        self._balance -= cents
        return True

    @property
    def balance(self):
        return self._balance


class Customer:
    def __init__(self, wallet):
        if wallet is None:
            raise ValueError("wallet required")              # fail at construction
        self._wallet = wallet

    def pay(self, cents):
        """Tell, don't ask: callers never touch the Wallet."""
        return self._wallet.deduct(cents)


class Checkout:
    def charge(self, customer, cents):
        if not customer.pay(cents):
            raise ValueError("insufficient funds")


c = Customer(Wallet(10_000))
Checkout().charge(c, 4_000)
print("ok")
try:
    Checkout().charge(c, 9_000)
except ValueError as e:
    print("refused:", e)
```

```text
ok
refused: insufficient funds
```

`Checkout` depends on **one** friend and one method. Swapping `Wallet` for a `CreditLine` changes `Customer` only; the checkout never learns. And the rules (positive amount, enough balance) live next to the balance, so every caller gets them for free.

### Step 3: the same design in both languages, with a lock

Real payments overlap, so the check and the debit must be **one atomic step**, otherwise two threads both see "enough" and overdraw.

````carousel
```python
import threading
from concurrent.futures import ThreadPoolExecutor


class Wallet:
    def __init__(self, balance_cents: int) -> None:
        self._balance = balance_cents
        self._lock = threading.Lock()

    def deduct(self, cents: int) -> bool:
        if cents <= 0:
            raise ValueError("amount must be positive")       # policy lives next to the data
        with self._lock:                                      # check-then-act must be atomic
            if self._balance < cents:
                return False
            self._balance -= cents
            return True

    @property
    def balance(self) -> int:
        return self._balance


class Customer:
    def __init__(self, wallet: Wallet) -> None:
        if wallet is None:
            raise ValueError("wallet required")               # fail at construction, not per call
        self._wallet = wallet

    def pay(self, cents: int) -> bool:
        """Tell, don't ask — callers never touch Wallet."""
        return self._wallet.deduct(cents)


class Checkout:
    def charge(self, customer: Customer, cents: int) -> None:
        if not customer.pay(cents):
            raise ValueError("insufficient funds")


if __name__ == "__main__":
    c = Customer(Wallet(10_000))
    Checkout().charge(c, 4_000)
    print("ok")

    # Edge: 10 concurrent payments of 2,000 against a 10,000 balance. Exactly 5 may succeed.
    shared = Customer(Wallet(10_000))
    with ThreadPoolExecutor(max_workers=10) as pool:
        results = list(pool.map(lambda _: shared.pay(2_000), range(10)))
    print(results.count(True), "succeeded")        # 5 succeeded
```
<!-- slide -->
```csharp
public sealed class Wallet
{
    private readonly object _gate = new();
    private long _balanceCents;
    public Wallet(long balanceCents) => _balanceCents = balanceCents;

    public bool Deduct(long cents)
    {
        if (cents <= 0) throw new ArgumentOutOfRangeException(nameof(cents));
        lock (_gate)                       // check-then-act must be atomic
        {
            if (_balanceCents < cents) return false;
            _balanceCents -= cents;
            return true;
        }
    }
}

public sealed class Customer
{
    private readonly Wallet _wallet;
    public Customer(Wallet wallet) =>
        _wallet = wallet ?? throw new ArgumentNullException(nameof(wallet));

    public bool Pay(long cents) => _wallet.Deduct(cents);
}

public sealed class Checkout
{
    public void Charge(Customer customer, long cents)
    {
        if (!customer.Pay(cents))
            throw new InvalidOperationException("insufficient funds");
    }
}
```
````

**Edges:** null wallets and non-positive amounts belong inside `Wallet` / `Customer`, not in every caller: that is also the Law of Demeter (hide the policy next to the data). More on the lock in [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md).

## When not to apply these religiously

| Temptation | Better move |
| :--- | :--- |
| DRY two screens that share layout by accident | Leave them; extract only shared *domain* |
| KISS so hard you inline SQL in the controller forever | Keep a thin repository when persistence will change |
| YAGNI against a stated roadmap ("must support Stripe + PayPal") | Introduce the interface now |
| LoD wrappers for every field (`getName()` becoming `customerName()`) | Only hide chains that create coupling. Fluent builders and immutable value objects (`order.total.currency`) are fine |

## Which tool?

| You see | Principle | Do this |
| :--- | :--- | :--- |
| The same tax or rounding rule in four places | DRY | One function or object that owns the rule |
| Two classes with the same fields, different owners | (not DRY) | Keep them apart |
| Three near-identical helpers differing only in numbers | DRY + KISS | One function and a table of data |
| A registry, a plugin bus, a factory for one caller | YAGNI | Delete it; write the function |
| `a.b().c().d()` in a controller | LoD | A method on the friend (`customer.pay`) |
| A stated next-quarter requirement | (not YAGNI) | Put the interface in now |

## A recipe

Before adding any abstraction, in this order:

```mermaid
flowchart TD
  A["1. State the requirement in one sentence"] --> B["2. Write the plain version first"]
  B --> C["3. Does the same RULE now exist 3 times?"]
  C -->|no| D["4. Leave the copies; add a comment"]
  C -->|yes| E["5. Extract ONE authority, named for the domain"]
  E --> F["6. Is any caller walking a.b.c()?"]
  F -->|yes| G["7. Add a method on the friend; hide the chain"]
  F -->|no| H["8. Done: say what you chose NOT to build"]
  G --> H
  D --> H
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| Flag-driven "DRY" helper (`isVendor`, `skipVat`) | Every caller's change risks everyone else | Separate types, or a Strategy per variant |
| Speculative framework for one caller | Cost now, benefit never | Delete it until a second real caller exists |
| Train wreck in the controller (`a.b.c.d()`) | The controller is coupled to three classes' internals | Push behaviour into the aggregate (`customer.pay`) |
| Extracting after the *first* copy | Locks in a guess about what varies | Rule of Three |
| A "Utils" dumping ground | Unrelated rules glued by file name | Name by domain: `Money`, `TaxPolicy` |
| A public field on the friend | Callers walk around every rule | Keep it private; expose behaviour |

## Real-world examples

- **Tax, VAT and rounding:** one `TaxPolicy` that invoices, refunds and credit notes all ask, so they cannot disagree by a cent.
- **Pricing tables:** shipping, discounts and fees as rows of data with one formula, instead of one function per row.
- **Payments:** a wallet or card object that owns its balance rules; checkout only says `pay`.
- **Early-stage products:** the team that deleted the plugin framework and shipped, then added the interface the week the second provider was signed.

## Practice

Try each item before opening the answer.

### 1. By hand

Decide *extract* or *leave* for each: (a) `validate_age` and `validate_quantity` both check `0 <= x <= 150`. (b) The same "is this order refundable" rule in checkout, support and reporting. (c) Two classes that share `name` and `address` but belong to different teams. (d) A `PluginBus` for the one payment provider you have today.

<details>
<summary>Answer</summary>

(a) **Leave**: the range is a coincidence (an age and a quantity change for different reasons). (b) **Extract** one `Order.is_refundable()` or policy: one business rule in three places. (c) **Leave**: different actors, coincidental. (d) **Delete** it: YAGNI.

</details>

### 2. Predict the output

```python
def total(prices):
    return sum(prices)


def total_with_tax(prices):
    return sum(prices) * 108 // 100


def total_with_discount(prices):
    return sum(prices) * 90 // 100


prices = [100, 200, 300]
print(total(prices), total_with_tax(prices), total_with_discount(prices))
```

Three copies of `sum(prices)`. Is this duplication worth removing?

<details>
<summary>Answer</summary>

```text
600 648 540
```

**No.** `sum(prices)` is a one-call Python built-in, not a business rule: the three functions encode three different rules (none, tax, discount) that happen to start with the same call. Removing it would add indirection for no gain (KISS). DRY is about *rules*, not about identical characters.

</details>

### 3. Find the bug

```python
class Order:
    def __init__(self, customer):
        self.customer = customer


class Customer:
    def __init__(self, wallet):
        self.wallet = wallet


class Wallet:
    def __init__(self, balance):
        self.balance = balance


order = Order(Customer(Wallet(100)))
order.customer.wallet.balance -= 500
print(order.customer.wallet.balance)
```

What is wrong, and what is the smallest fix?

<details>
<summary>Answer</summary>

```text
-400
```

The caller walked `order.customer.wallet.balance` and overdrew the wallet to `-400`: nothing guarded the rule. Fix: make the fields private and add `Customer.pay(cents)` (and `Wallet.deduct`) that checks the balance, so the caller says `order.customer.pay(500)` and cannot bypass the guard. The chain was the symptom; the missing method on the friend was the cause.

</details>

### 4. Table, not copies

Replace these two functions with one:

```python
def child_ticket(minutes):
    return 200 + 50 * ((minutes + 29) // 30)


def adult_ticket(minutes):
    return 500 + 120 * ((minutes + 29) // 30)
```

<details>
<summary>Answer</summary>

```python
RATES = {"child": (200, 50), "adult": (500, 120)}


def ticket(kind, minutes):
    base, per_block = RATES[kind]
    return base + per_block * ((minutes + 29) // 30)


print(ticket("child", 61), ticket("adult", 61))
```

```text
350 860
```

The numbers became data and the formula is written once; a new ticket kind is a new row, not a new function.

</details>

### 5. YAGNI or foresight?

Your requirement says "card payments" only. A teammate wants a `PaymentGateway` interface "in case". Another says the product manager confirmed UPI ships next quarter. What do you do?

<details>
<summary>Answer</summary>

Without a named next requirement, write the plain function (YAGNI). With the confirmed UPI date, introduce the interface **now**: it is foresight from a real requirement, so adding it later would mean editing working code. The test is whether you can point at a concrete next requirement, not whether you can imagine one.

</details>

### 6. Why a public field is a Demeter problem

`customer.wallet` is public. List two ways that hurts the design even if nobody misuses it today.

<details>
<summary>Answer</summary>

(1) Every caller that reaches through it is coupled to `Wallet`'s shape, so replacing `Wallet` with a credit line breaks all of them. (2) The rules (positive amount, enough balance) have to be repeated by every caller, and one forgotten check is a bug. Hiding the field and exposing `pay()` fixes both.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[VAT: One Authority](/practice/code/vat-one-authority/):** one policy and three services that cannot disagree by a cent.
- **[Wallet: Tell, Don't Ask](/practice/code/wallet-tell-dont-ask/):** a checkout that talks to the customer only, with the rules next to the balance.
- **[Shipping Cost Table](/practice/code/shipping-cost-table/):** the third copy has arrived, so the numbers become data and the formula is written once.

## What you'd say in two minutes

> "I'd separate coincidental from essential duplication. I won't merge Customer and Vendor just because the fields look alike, but I will keep one VAT function so invoices and refunds can't drift by a cent. I'd use the Rule of Three before extracting. I'd keep the design as small as the stated requirements, which is YAGNI, unless you've already named tomorrow's providers, in which case an interface is justified. For object graphs I'd Tell, Don't Ask so checkout never walks `customer.wallet.gateway`, and I'd keep validation and locking next to the balance so every caller gets them for free. If something looks clever, I'd ask whether a simpler version still answers the prompt."

## Mini interview Q&A

<details>
<summary><strong>1. Essential vs coincidental duplication? [BASIC]</strong></summary>

Essential = the same business rule must stay in sync, so DRY applies. Coincidental = similar shape, different actors, so keep them separate.

</details>

<details>
<summary><strong>2. What does KISS mean here? [BASIC]</strong></summary>

The fewest entangled parts that meet the requirement. Prefer clear types over clever indirection you cannot explain.

</details>

<details>
<summary><strong>3. What is YAGNI? [BASIC]</strong></summary>

Do not build speculative features. Do add extension points when the requirement (or the interviewer) already makes them real.

</details>

<details>
<summary><strong>4. State the Law of Demeter in one line. [BASIC]</strong></summary>

A method talks only to itself, its fields, its arguments and objects it creates, not to friends of friends.

</details>

<details>
<summary><strong>5. Three nearly identical validators: extract now? [SCENARIO]</strong></summary>

Ask whether they encode the *same* rule. If yes and it is the third copy, extract. If they serve different actors, leave the duplicate for now.

</details>

<details>
<summary><strong>6. Refactor `order.getCustomer().getWallet().deduct(x)`. [SCENARIO]</strong></summary>

`customer.pay(x)` or `order.charge(x)` that owns the collaboration. Checkout depends on one friend. Mention that `Wallet.deduct` must make check-and-debit atomic if payments can overlap.

</details>

<details>
<summary><strong>7. When is duplication the right call? [TRICKY]</strong></summary>

When the abstraction would couple unrelated change rates (Sandi Metz): two copies that diverge cleanly beat one shared method full of flags.

</details>

<details>
<summary><strong>8. YAGNI vs Open/Closed: is there a conflict? [TRICKY]</strong></summary>

No. OCP says *how* to extend when you extend. YAGNI says *when*. Introduce the interface when change is known or already repeating, not for imaginary plugins.

</details>

## Quiz

1. What does DRY actually protect?
   - A) Every line of code appearing once
   - B) Short files
   - C) One authority for each business rule
   - D) Fewer classes
2. When should you extract shared code, by the Rule of Three?
   - A) After the first copy
   - B) After the second copy, always
   - C) Never
   - D) At the third copy of the same domain rule
3. What is coincidental duplication?
   - A) The same tax formula in four services
   - B) Code that looks alike but changes for different reasons, so it should stay separate
   - C) A copied file
   - D) A repeated import
4. A `PaymentPluginRegistry` exists for one provider. What is the principle at stake?
   - A) DRY
   - B) Liskov substitution
   - C) YAGNI: it is speculative cost with no benefit yet
   - D) Interface segregation
5. When is an interface *not* a YAGNI violation?
   - A) When you can imagine a future provider
   - B) When the requirement already names the next providers
   - C) Never
   - D) When the team is large
6. What does `order.get_customer().get_wallet().deduct(50)` violate?
   - A) The Law of Demeter
   - B) KISS only
   - C) The Rule of Three
   - D) Nothing
7. What does "tell, don't ask" suggest instead?
   - A) Add getters for every field
   - B) Pass the wallet to the checkout
   - C) Make the field public
   - D) Call `customer.pay(50)` and let the customer decide how
8. Why is `sum(prices)` repeated in three functions NOT a DRY problem?
   - A) It is a one-call built-in, not a business rule; the three functions encode three different rules
   - B) Python forbids helpers for it
   - C) It is faster inline
   - D) DRY only applies to classes

<details>
<summary>Show Answer Key</summary>

1. **C**: one authority per business rule.
2. **D**: the third identical use.
3. **B**: similar shape, different owners.
4. **C**: speculative generality.
5. **B**: a concrete requirement is foresight.
6. **A**: a chain through friends of friends.
7. **D**: tell the friend.
8. **A**: DRY is about rules, not characters.

</details>

For more practice, take the full quiz set [Core design principles](/practice/quiz/lld-core-design-principles/) (16 questions).

## Glossary

- **DRY:** one authority for each business rule.
- **Essential duplication:** the same rule in two places that must stay in sync.
- **Coincidental duplication:** similar shape, different reasons to change.
- **Rule of Three:** extract at the third real copy, not before.
- **KISS:** the simplest design that meets the requirement.
- **YAGNI:** do not build what is not needed yet.
- **Law of Demeter:** talk to friends, not strangers.
- **Tell, don't ask:** tell an object what to do instead of reading its state and deciding outside.
- **Train wreck:** a long call chain such as `a.b().c().d()`.
- **Speculative generality:** flexibility built for a future that did not arrive.

> [!cheatsheet] Core Design Principles (DRY, KISS, YAGNI, LoD) — Master Cheat Sheet
> ### 1. The Four Principles
> - **DRY (Don't Repeat Yourself):** One place for the *same business rule*. Same-looking fields do not mean the same domain concept.
> - **KISS (Keep It Simple):** Choose the simplest design that passes the requirement and can be explained in one sentence.
> - **YAGNI (You Aren't Gonna Need It):** Build for today; introduce an interface only when a second real variant exists.
> - **LoD (Law of Demeter):** No `a.getB().getC()` chains—talk to one immediate friend and hide internal navigation.
>
> ### 2. Rules of Thumb & Ownership
> - **Rule of Three:** Wait for three real copies before extracting an abstraction.
> - **Core Motto:** Duplication is cheaper than the wrong abstraction.
> - **Guard Next to Data:** Validation, locking, and null checks live inside the owning class (`Wallet`, `Customer`), not in callers.
>
> ### 3. Design & Interview Checklist
> - [ ] Ask "is this the *same* rule, or does it just *look* the same?" before merging code
> - [ ] Cut speculative frameworks that aren't backed by an immediate requirement
> - [ ] Replace train-wreck chains (`a.b.c.d()`) with a single method on the direct collaborator
> - [ ] Place invariants, locks, and guards inside the class that owns the state

## Check yourself

> [!check]
> - I can say whether two similar pieces of code are essential or coincidental duplicates
> - I can apply the Rule of Three, and say why waiting is a decision
> - I can cut a speculative framework down to what the requirement needs
> - I can rewrite `a.b.c.d()` as a call to one friend, and keep the guards next to the data
> - I can name when each rule is wrong to follow

## Go deeper on the site

- [SOLID Principles](../04-solid-principles/README.md): the previous lecture
- [Creational Patterns](../06-creational-patterns/README.md): the next lecture, where "does this earn its complexity?" gets tested again
- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): the lock behind the atomic debit
- [Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md): a full problem to apply the rules

## Further reading

- [Sandi Metz: The Wrong Abstraction](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction)
- [Martin Fowler: Yagni](https://martinfowler.com/bliki/Yagni.html)
- [Martin Fowler: TellDontAsk](https://martinfowler.com/bliki/TellDontAsk.html)
- [Law of Demeter (Wikipedia)](https://en.wikipedia.org/wiki/Law_of_Demeter)

## Summary

- **DRY is about knowledge, not syntax:** Unify duplicated business rules, but wait for three real copies (Rule of Three) before abstracting so you don't create the wrong abstraction.
- **KISS and YAGNI curb over-engineering:** Build the simplest design that meets current requirements and add interfaces only when a real second variant arrives.
- **Follow the Law of Demeter:** Tell your immediate collaborator what to do instead of reaching through chains like `a.getB().getC()`.
- **Keep guards next to the data:** Validation, null checks, and locks belong inside the object that owns the state (`Wallet`, `Customer`), not scattered across callers.
## Next

**[06 · Creational Patterns](../06-creational-patterns/README.md)**: Singleton, Factory, Builder, Prototype, and when they earn their complexity.
