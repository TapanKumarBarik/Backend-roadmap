# LLD 05 (Core design principles): three problems on one authority for a rule, telling instead of asking, and one table instead of three copies.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-05-core-principles.py
LECTURE = 'lld/05-core-design-principles/README.md'

PROBLEMS = [
P(
    slug='vat-one-authority', title='VAT: One Authority', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write one VatPolicy and three services that use it, so invoices, refunds and credit notes can never disagree by a cent.',
    related=[
        {'slug': 'wallet-tell-dont-ask', 'why': 'Also about putting a rule next to the thing that owns it.'},
        {'slug': 'shipping-cost-table', 'why': 'Also about replacing copies with one place that holds the rule.'},
    ],
    statement=r'''Invoices, refunds and credit notes must all add the **same** VAT, rounded the **same** way. Today each one has its own copy of the formula and they have drifted. Write one authority and three services that use it. Amounts are whole cents; a rate is in **tenths of a percent** (`75` means 7.5 %).

- `VatPolicy(rate)`: `rate` is a whole number from 0 to 1000, otherwise `ValueError`. `vat(net)` returns the VAT on a net amount (a whole number of at least 0, otherwise `ValueError`), **rounded half up**, using whole-number arithmetic: `(net * rate + 500) // 1000`.
- `InvoiceService(policy).total(net)` returns `net + policy.vat(net)`.
- `RefundService(policy).refund(net)` returns `net + policy.vat(net)` (the money given back includes the VAT).
- `CreditNoteService(policy).amount(net)` returns `net + policy.vat(net)`.
- Each service must **ask the policy**: none of them may hold a rate or a rounding rule of its own. Each rejects a policy that is `None` with `ValueError`.

**Examples**

```python
policy = VatPolicy(75)                      # 7.5 %
InvoiceService(policy).total(1010)          # 1086   (vat 76)
RefundService(policy).refund(1010)          # 1086
CreditNoteService(policy).amount(1010)      # 1086
```''',
    starter=r'''class VatPolicy:
    def __init__(self, rate):
        ...

    def vat(self, net):
        ...


class InvoiceService:
    def __init__(self, policy):
        ...

    def total(self, net):
        ...


class RefundService:
    def __init__(self, policy):
        ...

    def refund(self, net):
        ...


class CreditNoteService:
    def __init__(self, policy):
        ...

    def amount(self, net):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

policy = VatPolicy(75)
assert policy.vat(1010) == 76 and policy.vat(0) == 0 and policy.vat(1000) == 75
assert policy.vat(6) == 0 and policy.vat(7) == 1
assert VatPolicy(0).vat(99999) == 0 and VatPolicy(1000).vat(1234) == 1234
assert VatPolicy(200).vat(1050) == 210 and VatPolicy(190).vat(1050) == 200
assert InvoiceService(policy).total(1010) == 1086
assert RefundService(policy).refund(1010) == 1086
assert CreditNoteService(policy).amount(1010) == 1086
for net in (0, 1, 6, 7, 13, 14, 99, 1010, 5555, 10**6):
    expected = net + policy.vat(net)
    assert InvoiceService(policy).total(net) == RefundService(policy).refund(net) == CreditNoteService(policy).amount(net) == expected
other = VatPolicy(200)
assert InvoiceService(other).total(1000) == 1200 and RefundService(other).refund(1000) == 1200 and CreditNoteService(other).amount(1000) == 1200
class Fixed:
    def vat(self, net):
        return 5
assert InvoiceService(Fixed()).total(100) == 105 and RefundService(Fixed()).refund(100) == 105 and CreditNoteService(Fixed()).amount(100) == 105
assert raises(ValueError, VatPolicy, -1) and raises(ValueError, VatPolicy, 1001) and raises(ValueError, VatPolicy, 7.5) and raises(ValueError, VatPolicy, True)
assert raises(ValueError, policy.vat, -1) and raises(ValueError, policy.vat, 1.5) and raises(ValueError, policy.vat, True)
assert raises(ValueError, InvoiceService, None) and raises(ValueError, RefundService, None) and raises(ValueError, CreditNoteService, None)
assert isinstance(policy.vat(1010), int) and isinstance(InvoiceService(policy).total(1010), int)''',
    solution=r'''class VatPolicy:
    def __init__(self, rate):
        if type(rate) is not int or not 0 <= rate <= 1000:
            raise ValueError("rate must be a whole number from 0 to 1000")
        self._rate = rate

    def vat(self, net):
        if type(net) is not int or net < 0:
            raise ValueError("net must be a whole number of cents, at least 0")
        return (net * self._rate + 500) // 1000


class _UsesPolicy:
    def __init__(self, policy):
        if policy is None:
            raise ValueError("a VAT policy is required")
        self._policy = policy

    def _gross(self, net):
        return net + self._policy.vat(net)


class InvoiceService(_UsesPolicy):
    def total(self, net):
        return self._gross(net)


class RefundService(_UsesPolicy):
    def refund(self, net):
        return self._gross(net)


class CreditNoteService(_UsesPolicy):
    def amount(self, net):
        return self._gross(net)''',
    explanation=r'''The **rule** (what the rate is and how it is rounded) lives in exactly one place, `VatPolicy.vat`. The three services are three *uses* of that rule, and they share even the "add the VAT" step in one helper, so there is nothing left to drift: change the policy and all three change together, and no copy can be "fixed" by itself.

This is **essential** duplication (the same business rule), which is the kind DRY removes. The rounding uses whole numbers: `(net * rate + 500) // 1000` is "add half, then drop the remainder", so `1010 * 75 = 75750`, plus 500 is 76250, divided by 1000 is 76. A float would make the cent depend on how the number happened to be stored.''',
    hints=[
        r'''Only `VatPolicy` may contain the rate and the rounding. The services just call `policy.vat(net)`.''',
        r'''The three services do the same thing; a small shared base class (or helper) keeps even that in one place.''',
        r'''Round half up with whole numbers: `(net * rate + 500) // 1000`.''',
    ],
),
P(
    slug='wallet-tell-dont-ask', title='Wallet: Tell, Don\'t Ask', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write Wallet, Customer and Checkout so the checkout talks to the customer only, never reaching through to the wallet.',
    related=[
        {'slug': 'vat-one-authority', 'why': 'Also about keeping a rule in one place.'},
        {'slug': 'shipping-cost-table', 'why': 'Also about keeping the design as simple as the requirement.'},
    ],
    statement=r'''`order.get_customer().get_wallet().deduct(50)` couples the caller to three classes. Write the version where the caller **talks only to the customer**:

- `Wallet(balance)`: `balance` is a whole number of cents, at least 0, otherwise `ValueError`. `balance` is a read-only property.
- `Wallet.deduct(cents)`: `cents` must be a whole number greater than 0, otherwise `ValueError` (the wallet owns this rule). If the balance is enough, subtract it and return `True`; otherwise change nothing and return `False`.
- `Wallet.refund(cents)`: same input rule; adds the amount back.
- `Customer(wallet)`: raises `ValueError` if `wallet` is `None`. `pay(cents)` returns `wallet.deduct(cents)`. `refund(cents)` adds back. `Customer` has **no public `wallet` attribute and no `balance`**: the outside world cannot reach through it.
- `Checkout().charge(customer, cents)`: calls `customer.pay(cents)`; if that returns `False`, raise `InsufficientFunds`, a subclass of `ValueError`. It uses nothing but `customer.pay`.

**Examples**

```python
customer = Customer(Wallet(10_000))
Checkout().charge(customer, 4_000)       # fine
Checkout().charge(customer, 9_000)       # raises InsufficientFunds
```''',
    starter=r'''class InsufficientFunds(ValueError):
    pass


class Wallet:
    def __init__(self, balance):
        ...

    @property
    def balance(self):
        ...

    def deduct(self, cents):
        ...

    def refund(self, cents):
        ...


class Customer:
    def __init__(self, wallet):
        ...

    def pay(self, cents):
        ...

    def refund(self, cents):
        ...


class Checkout:
    def charge(self, customer, cents):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert issubclass(InsufficientFunds, ValueError)
w = Wallet(10000)
assert w.balance == 10000
assert w.deduct(4000) is True and w.balance == 6000
assert w.deduct(7000) is False and w.balance == 6000
assert w.deduct(6000) is True and w.balance == 0
assert w.deduct(1) is False and w.balance == 0
assert raises(ValueError, w.deduct, 0) and raises(ValueError, w.deduct, -5) and raises(ValueError, w.deduct, 1.5) and raises(ValueError, w.deduct, True)
w.refund(250)
assert w.balance == 250
assert raises(ValueError, w.refund, 0) and raises(ValueError, w.refund, -1) and w.balance == 250
assert raises(ValueError, Wallet, -1) and raises(ValueError, Wallet, 1.5) and raises(ValueError, Wallet, True)
assert Wallet(0).balance == 0
assert raises(AttributeError, setattr, w, "balance", 5)
inner = Wallet(10000)
c = Customer(inner)
assert c.pay(4000) is True and inner.balance == 6000
assert c.pay(9000) is False and inner.balance == 6000
c.refund(500)
assert inner.balance == 6500
assert raises(ValueError, Customer, None)
assert not hasattr(c, "wallet") and not hasattr(c, "balance") and not hasattr(c, "get_wallet")
shop = Customer(Wallet(10000))
Checkout().charge(shop, 4000)
assert raises(InsufficientFunds, Checkout().charge, shop, 9000)
assert raises(ValueError, Checkout().charge, shop, 9000)
Checkout().charge(shop, 6000)
assert raises(InsufficientFunds, Checkout().charge, shop, 1)
class FakeCustomer:
    def __init__(self, result):
        self.result = result
        self.paid = []
    def pay(self, cents):
        self.paid.append(cents)
        return self.result
yes, no = FakeCustomer(True), FakeCustomer(False)
assert Checkout().charge(yes, 70) is None and yes.paid == [70]
assert raises(InsufficientFunds, Checkout().charge, no, 70) and no.paid == [70]
assert raises(ValueError, Checkout().charge, Customer(Wallet(5)), 0)''',
    solution=r'''class InsufficientFunds(ValueError):
    pass


def _whole_positive(cents):
    if type(cents) is not int or cents <= 0:
        raise ValueError("amount must be a whole number of cents greater than 0")


class Wallet:
    def __init__(self, balance):
        if type(balance) is not int or balance < 0:
            raise ValueError("balance must be a whole number of cents, at least 0")
        self._balance = balance

    @property
    def balance(self):
        return self._balance

    def deduct(self, cents):
        _whole_positive(cents)
        if self._balance < cents:
            return False
        self._balance -= cents
        return True

    def refund(self, cents):
        _whole_positive(cents)
        self._balance += cents


class Customer:
    def __init__(self, wallet):
        if wallet is None:
            raise ValueError("a wallet is required")
        self._wallet = wallet

    def pay(self, cents):
        return self._wallet.deduct(cents)

    def refund(self, cents):
        self._wallet.refund(cents)


class Checkout:
    def charge(self, customer, cents):
        if not customer.pay(cents):
            raise InsufficientFunds("insufficient funds")''',
    explanation=r'''`Checkout` calls exactly one method on exactly one friend, `customer.pay`. It never learns that a wallet exists, so swapping the wallet for a credit line later changes `Customer` only. That is the Law of Demeter, and "tell, don't ask": the caller **tells** the customer to pay instead of **asking** for the wallet and deciding itself.

The rules live **next to the data**: the wallet checks the amount and the balance, and the customer checks that it has a wallet at construction, so no caller has to repeat those checks. The test that `Customer` has no `wallet` attribute is the point of the exercise: a public `wallet` is a door that lets callers walk around the rules again.''',
    hints=[
        r'''Keep the wallet in `self._wallet` and give `Customer` no property that returns it.''',
        r'''`Wallet.deduct` checks the amount, then the balance, and only then subtracts.''',
        r'''`Checkout.charge` should be two lines: call `customer.pay`, and raise if it returned `False`.''',
    ],
),
P(
    slug='shipping-cost-table', title='Shipping Cost Table', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Replace three nearly identical shipping functions with one calculator driven by a table of rates.',
    related=[
        {'slug': 'vat-one-authority', 'why': 'Also about one place for a rule instead of copies.'},
        {'slug': 'wallet-tell-dont-ask', 'why': 'Also about keeping a design as simple as the requirement.'},
    ],
    statement=r'''Three functions `standard_cost`, `express_cost` and `overnight_cost` each do the same sum with different numbers. That is the third copy, so it is time to extract. Write `ShippingCalculator` where the **numbers are data**:

- Costs are in whole cents. Each speed has a **base** price and a **per-step** price, and a step is **500 grams or part of it**: `steps = ceil(grams / 500)`.

| speed | base | per step |
| :--- | ---: | ---: |
| `standard` | 500 | 100 |
| `express` | 1200 | 250 |
| `overnight` | 2500 | 400 |

- `cost(speed, grams)`: `grams` is a whole number greater than 0 (otherwise `ValueError`). Returns `base + per_step * steps`. An unknown `speed` raises `KeyError`.
- `speeds()` returns a **sorted tuple** of the speed names.
- Use whole-number arithmetic only (no `math` or floats needed: `-(-grams // 500)` is a ceiling).

**Examples**

```python
calc = ShippingCalculator()
calc.cost("standard", 500)      # 600   (1 step)
calc.cost("standard", 501)      # 700   (2 steps)
calc.cost("express", 1200)      # 1950  (3 steps)
calc.speeds()                   # ('express', 'overnight', 'standard')
```''',
    starter=r'''class ShippingCalculator:
    def cost(self, speed, grams):
        ...

    def speeds(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

calc = ShippingCalculator()
assert calc.cost("standard", 500) == 600
assert calc.cost("standard", 501) == 700
assert calc.cost("standard", 1) == 600
assert calc.cost("standard", 1000) == 700 and calc.cost("standard", 1001) == 800
assert calc.cost("express", 1200) == 1950 and calc.cost("express", 500) == 1450 and calc.cost("express", 501) == 1700
assert calc.cost("overnight", 500) == 2900 and calc.cost("overnight", 2500) == 4500 and calc.cost("overnight", 2501) == 4900
assert calc.cost("standard", 10**6) == 500 + 100 * 2000
assert calc.speeds() == ("express", "overnight", "standard") and isinstance(calc.speeds(), tuple)
assert raises(KeyError, calc.cost, "teleport", 100) and raises(KeyError, calc.cost, "Standard", 100)
assert raises(ValueError, calc.cost, "standard", 0) and raises(ValueError, calc.cost, "standard", -5)
assert raises(ValueError, calc.cost, "standard", 1.5) and raises(ValueError, calc.cost, "standard", True) and raises(ValueError, calc.cost, "standard", "500")
assert raises(ValueError, calc.cost, "teleport", 0)
other = ShippingCalculator()
assert other.cost("express", 1) == calc.cost("express", 1) == 1450
assert all(isinstance(calc.cost(s, 750), int) for s in calc.speeds())''',
    solution=r'''class ShippingCalculator:
    _RATES = {
        "standard": (500, 100),
        "express": (1200, 250),
        "overnight": (2500, 400),
    }

    def cost(self, speed, grams):
        if type(grams) is not int or grams <= 0:
            raise ValueError("grams must be a whole number greater than 0")
        base, per_step = self._RATES[speed]
        steps = -(-grams // 500)
        return base + per_step * steps

    def speeds(self):
        return tuple(sorted(self._RATES))''',
    explanation=r'''The three functions differed only in **numbers**, so the numbers become a table and the logic is written once. A new speed is one new row; the formula never changes. This is DRY at the right moment (the third copy) and KISS: a dictionary of tuples, no class per speed, because nothing about a speed needs behaviour of its own.

`-(-grams // 500)` is a whole-number ceiling: floor division rounds toward minus infinity, so negating before and after turns "round down" into "round up". 500 g is `-(-500 // 500) = 1` step, 501 g is `-(-501 // 500) = 2`. The input is checked before the table lookup, so a bad weight fails with `ValueError` even for an unknown speed.''',
    hints=[
        r'''Put each speed's `(base, per_step)` in a dictionary, and write the formula once.''',
        r'''A ceiling with whole numbers: `-(-grams // 500)`.''',
        r'''Check `grams` first; a dictionary lookup on a missing speed already raises `KeyError`.''',
    ],
),
]
