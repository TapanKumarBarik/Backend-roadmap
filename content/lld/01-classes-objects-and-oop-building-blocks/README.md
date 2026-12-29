# Classes, Objects & OOP Building Blocks

<!-- hero: lld -->
**Low-Level Design · Lecture 1 · 45 minutes** · Prerequisites: the [Python Refresher](/learn/00-python-refresher/), especially [names and references](/learn/00-python-refresher/06-names-references-and-mutability/) and the [capstone](/learn/00-python-refresher/08-capstone-expense-tracker/), where a list of functions first asked to become a class.

> [!sixty]
> 1. **A class is a blueprint; an object is one thing built from it.** Two `BankAccount`s share the same code but each has its own `self` and its own balance.
> 2. **A good class is a guardian of invariants.** An invariant is a fact that must always be true between method calls, such as `balance >= 0`. If a caller can break it without calling one of your methods, the class is not finished.
> 3. **Keep state private and give every change one door.** `_balance` plus a read-only `@property`, and `deposit` / `withdraw` that **check first and change second**, so a failed call changes nothing.
> 4. **Build objects that are valid from the first line.** Check everything in the constructor and raise if it cannot hold. No `init()` afterwards, and never `float` for money.
> 5. **Never leak the inside.** Return a tuple copy (Python) or a read-only view (C#), not your own list, and say whether it is a snapshot or a live view. Tell the object what to do (`account.withdraw(50)`); do not pull its state out and decide elsewhere.

## Roadmap

You can already write functions and dictionaries. This lecture is the first one where you **design** a class the way an interviewer expects: not "a bag of fields", but an object that protects its own rules. The running example is the one you will be asked in a machine-coding round: a **bank account** with deposit, withdraw and a history. We build it one step at a time, and every step is a small program you can run.

After this lecture you will be able to:

- explain class, object, field, method, constructor, property and static member in one sentence each
- name the invariants of a class and show where each one is enforced
- replace a public field and a setter with intent-revealing methods
- write a constructor that never leaves a half-built object
- return collections safely, and know when a snapshot or a live view is the right choice
- spot the smells that cost points: anemic model, getters and setters, `float` money, static state

> [!key] A class is a **guardian of invariants**, not a bag of fields. Keep the state private, make every object valid from the moment its constructor returns, and let every change pass through **one validated method**.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Sketch `BankAccount` and `Transaction` in [LLD Studio](/tools/lld-studio/), then run the ledger below and try to break the invariant from outside.

> [!tip] **PDF Study Pack (Python Edition):** [Object-Oriented Programming, Complete Study Guide (Python)](/notes/lld-study-pack/oop-complete-guide.pdf).

## A puzzle: the balance nobody asked to change

An interviewer shows you this account and asks what the last two lines print:

```python
class BadAccount:
    def __init__(self):
        self.balance = 0.0
        self.history = []

    def deposit(self, amount):
        self.balance += amount
        self.history.append(("deposit", amount))


acct = BadAccount()
acct.deposit(100)
acct.balance -= 490
acct.history.clear()
print(acct.balance)
print(acct.history)
```

Before you open the answer: how many of these did the class get to say no to?

<details>
<summary>Answer</summary>

```text
-390.0
[]
```

**None.** The balance is now `-390.0`, there is no ledger entry that explains it, and the history is empty, so the past is gone. Every line that did damage ran **outside** the class, because the fields are public. This is the whole lecture: move the rules *into* the class, then remove the doors that let anyone around them.

</details>

## When this shows up in an interview

Interviewer: *"Design a `BankAccount` (or `Wallet`, `Locker`, `Order`). Deposit, withdraw, show history."* It sounds easy, which is the point: they are watching for **encapsulation instincts**. The smells that cost you points:

- `public decimal Balance { get; set; }`, or `self.balance` edited from outside.
- `getBalance()` / `setBalance()` pairs: encapsulation theatre, because the setter accepts anything.
- An `AccountService` that holds all the rules while `Account` is a data bag (the **anemic domain model**).
- A constructor that leaves the object half-built and needs `init()` afterwards.
- `float` for money; `static` fields holding per-account or per-request state.
- Returning the internal history list, so callers can rewrite the past.

The design we are heading towards:

```mermaid
classDiagram
  direction TB
  class BankAccount {
    -string accountId
    -Decimal balance
    -List~Transaction~ history
    +deposit(amount) void
    +withdraw(amount) void
    +balance Decimal
    +history() Transaction[]
  }
  class Transaction {
    <<value object>>
    +TxKind kind
    +Decimal amount
    +datetime at
  }
  class TxKind {
    <<enumeration>>
    DEPOSIT
    WITHDRAWAL
  }
  BankAccount "1" *-- "0..*" Transaction : owns ledger
  Transaction --> TxKind
```

## Building blocks

The vocabulary you must use precisely:

| Term | Meaning | Interview line |
| :--- | :--- | :--- |
| **Class** | Blueprint: fields + methods + constructors | "The class defines what is legal." |
| **Object / instance** | One allocation of that blueprint with its own field values | "Two accounts, same class, separate state." |
| **Field** | Data stored per instance | Keep it private. |
| **Method** | Behaviour that works on the instance through hidden `this` / explicit `self` | "Behaviour lives next to the data it protects." |
| **Constructor** | Runs once; must leave the object valid | "No half-initialised objects." |
| **Property** | Controlled field access (`@property`, `{ get; private set; }`) | "Read freely, write through intent-revealing methods." |
| **Static / class member** | One copy per class (per process), not per object | "Process-wide state: avoid it for anything mutable." |
| **Invariant** | A condition that is true whenever no method is mid-execution | "`balance >= 0` and balance equals the sum of the ledger." |
| **Tell, don't ask** | Tell the object what to do, do not pull its state out and decide outside | "Rules live with the data." |

### Access control: Python and C#

| Level | Python | C# | Enforced by |
| :--- | :--- | :--- | :--- |
| Public API | `balance`, `deposit()` | `public` | nothing |
| Internal use | `_balance` (one underscore) | `private` (the default for members) | Python: **convention only**; C#: the compiler |
| Name-mangled | `__balance` becomes `_BankAccount__balance` | none | Python avoids accidental subclass clashes; **not** security |
| Subclass-visible | `_name` by convention | `protected` | the C# compiler |
| Assembly-visible | module-level helpers with `_` | `internal` | the C# compiler |
| Read-only after construction | `@property` with no setter; `frozen=True` dataclass | `{ get; }`, `init`, `readonly` | runtime / compiler |

**Say this aloud:** *"In Python 'private' is a social contract plus tooling; in C# it is a compiler guarantee. Either way I design the public surface so the contract is easy to keep."*

## Step 1: a class and its objects

### By hand

Before any code: a class is a **form**, and an object is **one filled-in copy**. Two paper forms from the same pad have the same boxes, but different handwriting. In Python the form is the `class`, the copy is made by calling it, and `self` is "the copy I am working on right now".

### Step 1: the smallest class

```python
class Account:
    def __init__(self, owner):
        self.owner = owner
        self.balance = 0

    def deposit(self, amount):
        self.balance += amount


a = Account("Asha")
b = Account("Ravi")
a.deposit(100)
print(a.owner, a.balance)
print(b.owner, b.balance)
print(type(a).__name__, a is b)
```

```text
Asha 100
Ravi 0
Account False
```

Two objects from one class, each with its **own** `balance`: `deposit` changed `a` only, because the call `a.deposit(100)` hands `a` to the method as `self`. This is the whole difference between a class and an object.

> [!pitfall] The version above works, but it is exactly the `BadAccount` of the puzzle: `a.balance = -5` is legal. The next steps close those doors, one at a time.

## Step 2: private state, read-only property

### By hand

Python cannot lock a field; it can only **say** "do not touch this" and offer a proper way to read it. Start the name with an underscore (`_balance`) and publish a `@property` with **no setter**. Reading `acct.balance` still works, but `acct.balance = 5` now fails.

### Step 1: the property

```python
class Account:
    def __init__(self, owner):
        self._owner = owner
        self._balance = 0

    @property
    def balance(self):
        return self._balance

    def deposit(self, amount):
        self._balance += amount


a = Account("Asha")
a.deposit(100)
print(a.balance)
try:
    a.balance = -490
except AttributeError as e:
    print("blocked:", type(e).__name__)
print(a.balance)
```

```text
100
blocked: AttributeError
100
```

The normal way in is closed. (`a._balance = -490` still works: a leading underscore is a request, not a lock. That is why the *next* step matters more than the underscore.)

## Step 3: one door per change

### By hand

Every change to the balance must go through a method that asks two questions **before it touches anything**: is the amount valid, and is the move allowed? Only then does it change the state. Because the checks come first, a failed call leaves the object exactly as it was.

### Step 1: validate, then change

```python
class InsufficientFunds(Exception):
    pass


class Account:
    def __init__(self):
        self._balance = 0

    @property
    def balance(self):
        return self._balance

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("amount must be positive")
        self._balance += amount

    def withdraw(self, amount):
        if amount <= 0:
            raise ValueError("amount must be positive")
        if amount > self._balance:
            raise InsufficientFunds(f"balance {self._balance}, requested {amount}")
        self._balance -= amount


acct = Account()
acct.deposit(100)
acct.withdraw(30)
print(acct.balance)
for bad in (500, -5):
    try:
        acct.withdraw(bad)
    except (InsufficientFunds, ValueError) as e:
        print("rejected:", e)
print(acct.balance)
```

```text
70
rejected: balance 70, requested 500
rejected: amount must be positive
70
```

Both bad calls were refused and the balance is still `70`. **The raise comes before the change**, and that single habit is what "a failed call changes nothing" means.

### Step 2: the same idea, said once

Notice that `deposit` and `withdraw` repeat the amount check. The next steps move it into one private helper, so a rule exists in exactly one place.

## Step 4: valid on construction

### By hand

An object that exists is an object that is valid. If the constructor cannot make a valid object, it **raises**, and no object is created at all. The alternative, `acct = Account()` then `acct.init(...)`, leaves a window where the object is half-built and anyone can use it. That window is called **temporal coupling**.

### Step 1: check in the constructor

```python
class Account:
    def __init__(self, account_id, opening_balance=0):
        if not account_id or not account_id.strip():
            raise ValueError("account_id is required")
        if opening_balance < 0:
            raise ValueError("opening balance cannot be negative")
        self._account_id = account_id
        self._balance = opening_balance

    @property
    def balance(self):
        return self._balance


print(Account("ACC-1", 100).balance)
for args in (("", 10), ("ACC-2", -5)):
    try:
        Account(*args)
    except ValueError as e:
        print("not created:", e)
```

```text
100
not created: account_id is required
not created: opening balance cannot be negative
```

### Step 2: a named factory when there are several ways in

When an object can be built in different ways, or construction can fail, keep one constructor and add **named factories**: `Account.open_with_deposit(...)` in Python (a `@classmethod`), `Account.Open(...)` in C# (a `static` method). The name says what the call means, which an overloaded constructor cannot.

```python
class Account:
    def __init__(self, account_id, balance=0):
        self._account_id = account_id
        self._balance = balance

    @classmethod
    def open_with_deposit(cls, account_id, first_deposit):
        if first_deposit <= 0:
            raise ValueError("a new account needs a positive first deposit")
        return cls(account_id, first_deposit)

    @property
    def balance(self):
        return self._balance


print(Account.open_with_deposit("ACC-9", 250).balance)
```

```text
250
```

> [!pitfall] **No virtual calls in constructors.** In C#, a base constructor that calls a `virtual` method runs the *override* before the derived constructor body, while the derived fields are still default. Python has the same hazard with overridden methods. Seal the class (`sealed`) unless inheritance is part of the design.

## Step 5: money is not a float

### By hand

You met this in Module 00: `0.1 + 0.2` is `0.30000000000000004`. A ledger must add up to the cent, so money is stored as `Decimal` (or whole cents, as the capstone did). The class should also **refuse a `float`** outright, so the mistake shows up on day one instead of in the audit.

### Step 1: show the drift

```python
from decimal import Decimal

total = 0.0
for _ in range(10):
    total += 0.1
print(total)
print(total == 1.0)

exact = Decimal("0")
for _ in range(10):
    exact += Decimal("0.1")
print(exact)
print(exact == Decimal("1.0"))
```

```text
0.9999999999999999
False
1.0
True
```

### Step 2: a money check that is part of the class

```python
from decimal import Decimal


def require_money(amount):
    if not isinstance(amount, Decimal):
        raise TypeError("amount must be Decimal, not float")
    if amount <= 0:
        raise ValueError("amount must be positive")
    if amount != amount.quantize(Decimal("0.01")):
        raise ValueError("amount has more than 2 decimal places")


for value in (Decimal("19.99"), 19.99, Decimal("0"), Decimal("1.005")):
    try:
        require_money(value)
        print("ok      ", value)
    except (TypeError, ValueError) as e:
        print("rejected", value, "->", e)
```

```text
ok       19.99
rejected 19.99 -> amount must be Decimal, not float
rejected 0 -> amount must be positive
rejected 1.005 -> amount has more than 2 decimal places
```

`quantize(Decimal("0.01"))` rounds to two places, so comparing it with the original catches `1.005`. In C#, `decimal` is already exact for money, and `decimal.Round(amount, 2) != amount` is the same check.

## Step 6: the ledger, and not leaking it

### By hand

The account needs a history that **explains the balance**: the balance must always equal deposits minus withdrawals. Each ledger entry is a `Transaction` that never changes after it is created (a frozen dataclass). And when the account hands the history out, it hands out a **copy**: a tuple. If it returned its own list, any caller could `append` a fake entry or `clear()` the past, which is the puzzle again.

### Step 1: a frozen entry and a snapshot

```python
from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True)
class Transaction:
    kind: str
    amount: Decimal


class Ledger:
    def __init__(self):
        self._entries = []

    def add(self, entry):
        self._entries.append(entry)

    def entries(self):
        return tuple(self._entries)          # a copy, not the inside


ledger = Ledger()
ledger.add(Transaction("deposit", Decimal("50")))
snapshot = ledger.entries()
ledger.add(Transaction("withdrawal", Decimal("20")))
print(len(snapshot), len(ledger.entries()))

try:
    snapshot[0].amount = Decimal("999")
except Exception as e:
    print("entry is frozen:", type(e).__name__)
print(snapshot[0].amount)
```

```text
1 2
entry is frozen: FrozenInstanceError
50
```

The snapshot still has 1 entry after a second one was added, and an entry cannot be edited. A caller can *read* the past; they cannot rewrite it.

### Snapshot or live view?

| | Snapshot (`tuple(self._entries)`) | Live read-only view (C# `AsReadOnly()`) |
| :--- | :--- | :--- |
| Cost per call | O(n) copy | O(1) |
| Sees later changes? | No | Yes |
| Safe to iterate while others add? | Yes | Can throw if another thread appends |

Pick one on purpose and say which. For concurrent use, take a snapshot **under the account's lock**.

## The complete program

Now every step together: validation in the constructor and in one helper, money as `Decimal`, a frozen ledger, a snapshot history, and an injected clock so tests are deterministic. The Python runs on the page; the C# version beside it is the same design.

````carousel
```python
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum
from typing import Callable


class TxKind(Enum):
    DEPOSIT = "deposit"
    WITHDRAWAL = "withdrawal"


@dataclass(frozen=True)
class Transaction:
    kind: TxKind
    amount: Decimal
    at: datetime


class InsufficientFunds(Exception):
    def __init__(self, balance: Decimal, requested: Decimal) -> None:
        super().__init__(f"balance {balance}, requested {requested}")
        self.balance = balance
        self.requested = requested


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class BankAccount:
    def __init__(
        self,
        account_id: str,
        opening_balance: Decimal = Decimal("0"),
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        if not account_id or not account_id.strip():
            raise ValueError("account_id is required")
        if opening_balance != 0:
            self._require_money(opening_balance)
        self._account_id = account_id
        self._clock = clock
        self._balance = Decimal("0")
        self._history: list[Transaction] = []
        if opening_balance > 0:
            self._post(TxKind.DEPOSIT, opening_balance)

    @property
    def account_id(self) -> str:
        return self._account_id

    @property
    def balance(self) -> Decimal:
        return self._balance

    def deposit(self, amount: Decimal) -> None:
        self._require_money(amount)
        self._post(TxKind.DEPOSIT, amount)

    def withdraw(self, amount: Decimal) -> None:
        self._require_money(amount)
        if amount > self._balance:
            raise InsufficientFunds(self._balance, amount)
        self._post(TxKind.WITHDRAWAL, amount)

    def history(self) -> tuple[Transaction, ...]:
        """Snapshot. Later transactions do not appear in a tuple you already hold."""
        return tuple(self._history)

    # -- private helpers ----------------------------------------------------
    def _post(self, kind: TxKind, amount: Decimal) -> None:
        delta = amount if kind is TxKind.DEPOSIT else -amount
        self._balance += delta
        self._history.append(Transaction(kind, amount, self._clock()))

    @staticmethod
    def _require_money(amount: Decimal) -> None:
        if not isinstance(amount, Decimal):
            raise TypeError("amount must be Decimal, not float")
        if amount <= 0:
            raise ValueError("amount must be positive")
        if amount != amount.quantize(Decimal("0.01")):
            raise ValueError("amount has more than 2 decimal places")


if __name__ == "__main__":
    acct = BankAccount("ACC-1", Decimal("100.00"))
    acct.deposit(Decimal("50.00"))
    acct.withdraw(Decimal("30.00"))
    print(acct.balance)                                   # 120.00

    try:
        acct.withdraw(Decimal("500.00"))
    except InsufficientFunds as exc:
        print("rejected:", exc)
    assert acct.balance == Decimal("120.00")               # failed op changed nothing

    ledger = acct.history()
    assert len(ledger) == 3
    assert sum(t.amount if t.kind is TxKind.DEPOSIT else -t.amount for t in ledger) == acct.balance
    try:
        ledger[0].amount = Decimal("999")                  # type: ignore[misc]
    except Exception as exc:
        print("ledger entry is frozen:", type(exc).__name__)
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;

public enum TxKind { Deposit, Withdrawal }

public sealed record Transaction(TxKind Kind, decimal Amount, DateTimeOffset At);

public sealed class InsufficientFundsException : InvalidOperationException
{
    public decimal Balance { get; }
    public decimal Requested { get; }

    public InsufficientFundsException(decimal balance, decimal requested)
        : base($"balance {balance}, requested {requested}")
    {
        Balance = balance;
        Requested = requested;
    }
}

public sealed class BankAccount
{
    private readonly List<Transaction> _history = new();
    private readonly Func<DateTimeOffset> _clock;

    public string AccountId { get; }
    public decimal Balance { get; private set; }

    // Live, read-only view. Caller cannot mutate it, but it reflects later changes.
    public IReadOnlyList<Transaction> History => _history.AsReadOnly();

    public BankAccount(string accountId, decimal openingBalance = 0m, Func<DateTimeOffset>? clock = null)
    {
        if (string.IsNullOrWhiteSpace(accountId))
            throw new ArgumentException("accountId is required", nameof(accountId));
        if (openingBalance != 0m) RequireMoney(openingBalance, nameof(openingBalance));

        AccountId = accountId;
        _clock = clock ?? (() => DateTimeOffset.UtcNow);
        if (openingBalance > 0m) Post(TxKind.Deposit, openingBalance);
    }

    public void Deposit(decimal amount)
    {
        RequireMoney(amount, nameof(amount));
        Post(TxKind.Deposit, amount);
    }

    public void Withdraw(decimal amount)
    {
        RequireMoney(amount, nameof(amount));
        if (amount > Balance) throw new InsufficientFundsException(Balance, amount);
        Post(TxKind.Withdrawal, amount);
    }

    private void Post(TxKind kind, decimal amount)
    {
        Balance += kind == TxKind.Deposit ? amount : -amount;
        _history.Add(new Transaction(kind, amount, _clock()));
    }

    private static void RequireMoney(decimal amount, string name)
    {
        if (amount <= 0m) throw new ArgumentOutOfRangeException(name, "amount must be positive");
        if (decimal.Round(amount, 2) != amount)
            throw new ArgumentException("amount has more than 2 decimal places", name);
    }
}

public static class Program
{
    public static void Main()
    {
        var acct = new BankAccount("ACC-1", 100.00m);
        acct.Deposit(50.00m);
        acct.Withdraw(30.00m);
        Console.WriteLine(acct.Balance);                       // 120.00

        try { acct.Withdraw(500.00m); }
        catch (InsufficientFundsException ex) { Console.WriteLine($"rejected: {ex.Message}"); }

        Console.WriteLine(acct.Balance == 120.00m);            // True: failed op changed nothing
        Console.WriteLine(acct.History.Count);                 // 3
    }
}
```
````

**What each choice bought you**

| Choice | Invariant it protects |
| :--- | :--- |
| `balance` has no public setter | Balance can only change via `deposit` / `withdraw` |
| Validation before `_post` | A failed call leaves balance and ledger untouched |
| `Transaction` is frozen / a `record` | History entries cannot be edited after the fact |
| `Decimal` and the two-decimal rule | No float drift; no sub-cent amounts |
| Injected `clock` | Tests are deterministic; no `sleep` or `freeze_time` needed |

## Which tool?

| You need | Use | Why |
| :--- | :--- | :--- |
| An object with rules that must always hold | A **class** with private state and checked methods | The class is the only place the rules can live |
| A fixed bundle of values with no rules of its own | A `@dataclass` (add `frozen=True` if it must not change) | Less code, and `==` and `repr` for free |
| A value that must never change after creation | `frozen=True` dataclass / C# `record` | A ledger entry cannot be edited later |
| Behaviour with no state | A plain function (or a `@staticmethod`) | Not everything needs `self` |
| Several ways to create the same object | Named factories (`@classmethod` / `static`) | The name says what the call means |
| Time, randomness, or anything else a test must control | **Inject it** (a `clock` argument) | Tests give it a fixed value |

## A recipe

Design any "guardian" class (Wallet, Locker, Order, Seat) in this order:

```mermaid
flowchart TD
  A["1. List the invariants: what must ALWAYS be true?"] --> B["2. Make the state private"]
  B --> C["3. Constructor: check everything, raise if it cannot hold"]
  C --> D["4. One method per intent: deposit, cancel, ship"]
  D --> E["5. In each method: validate first, change second"]
  E --> F["6. Expose read-only state; copy collections you hand out"]
  F --> G["7. Inject time and other outside things"]
```

## Tricks and traps

| Edge | What goes wrong | What to say |
| :--- | :--- | :--- |
| **Collection getters** | `return self._history` lets callers append fake entries | Return a tuple / copy (Python) or an `IReadOnlyList` view (C#); say whether it is a snapshot or a live view |
| **Static mutable state** | `static int totalAccounts`, `static User current` shared across requests and tests | Per-process state is global state: it breaks tests and is a data race under threads; use instances and DI |
| **Entity vs value equality** | Two `BankAccount` objects with the same ID: equal or not? | Entities compare by **ID**; value objects by **all fields** ([03](../03-generics-exceptions-and-value-objects/README.md)) |
| **Constructor validates, setter does not** | Object valid at birth, corrupted later | Route every write through a method that re-checks the same rules |
| **Python `__x` is not private** | `acct._BankAccount__balance = -1` works | Mangling prevents accidental clashes; it is not a security boundary |
| **Reflection / serialisation** | ORMs and JSON can set private fields | Fine at the boundary, but keep invariants in the constructors and factories the mappers use |
| **Concurrent `withdraw`** | Check balance, then subtract: two threads can both pass the check | This class is **not** thread-safe; see [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md) |
| **Idempotency** | A retried `deposit` credits twice | Real APIs carry an idempotency key; in LLD say it and keep the class simple |
| **Over-encapsulating** | A getter and a setter for every private field | Expose *behaviour* and read-only state, not field-by-field accessors |

Anti-patterns to name out loud: public mutable fields; an **anemic domain model** (`Order` with only getters and setters while `OrderService` owns every rule; put `order.cancel()` on `Order`); half-built objects; a God constructor with twelve parameters (group them into value objects or use a builder, see [06](../06-creational-patterns/README.md)); static state for instance concerns; leaking internals; `float` for money; getters that ask while services decide.

## Real-world examples

- **Banking and wallets:** every balance change is a ledger entry, and the balance is derived from the ledger, so it can always be audited.
- **Order systems:** `order.cancel()` is refused once the order has shipped. The rule lives in `Order`, not in the five controllers that call it (you build this in the problems below).
- **Locker, seat and slot booking:** capacity and "already taken" are invariants, and a failed booking must leave the state untouched.
- **Configuration objects:** validated once in the constructor, then immutable, so the rest of the program can trust them.

## Practice

Try each item before opening the answer.

### 1. By hand

For this class, list the invariant, then name **one line outside the class** that breaks it and **one change to the class** that stops it.

```python
class Wallet:
    def __init__(self):
        self.coins = 0

    def spend(self, n):
        self.coins -= n
```

<details>
<summary>Answer</summary>

The invariant is `coins >= 0`. `w.coins = -9`, or `w.spend(50)` on an empty wallet, breaks it. The fix has three parts: make the field private (`_coins`), expose a read-only `coins` property, and make `spend` raise before it changes anything when `n > self._coins` (and when `n <= 0`).

</details>

### 2. Predict the output

```python
class Counter:
    def __init__(self):
        self._n = 0

    @property
    def n(self):
        return self._n

    def bump(self):
        self._n += 1


a = Counter()
b = Counter()
a.bump()
a.bump()
b.bump()
print(a.n, b.n)
```

<details>
<summary>Answer</summary>

```text
2 1
```

Each object has its own `_n`. `self` is whichever object the method was called on.

</details>

### 3. Find the bug

```python
class Stack:
    def __init__(self):
        self._items = []

    def push(self, x):
        self._items.append(x)

    def items(self):
        return self._items


s = Stack()
s.push(1)
s.items().append(99)
print(s.items())
```

What is wrong with the design, and how do you fix it?

<details>
<summary>Answer</summary>

```text
[1, 99]
```

`items()` returns the **inside list**, so the caller just pushed `99` without going through `push`. Return `tuple(self._items)` (a snapshot), or provide the specific behaviour callers need (`peek`, `size`) instead of the list.

</details>

### 4. Make it refuse

Write `Seat` with `reserve(name)` that raises `ValueError` if the seat is already taken, and `holder` as a read-only property (`None` when free).

<details>
<summary>Answer</summary>

```python
class Seat:
    def __init__(self):
        self._holder = None

    @property
    def holder(self):
        return self._holder

    def reserve(self, name):
        if self._holder is not None:
            raise ValueError("seat already taken")
        self._holder = name


s = Seat()
s.reserve("Asha")
try:
    s.reserve("Ravi")
except ValueError as e:
    print("refused:", e)
print(s.holder)
```

```text
refused: seat already taken
Asha
```

The check comes first, so the refused call leaves `holder` as `Asha`.

</details>

### 5. Snapshot or live?

A screen shows the history while deposits keep arriving from another thread. Which do you return, and why?

<details>
<summary>Answer</summary>

A **snapshot** (a tuple copy taken under the account's lock). It is safe to iterate and cannot change under the reader, at the price of an O(n) copy per call. A live view is O(1) but reflects later changes, and enumerating it while another thread appends can throw.

</details>

### 6. Why a clock argument?

You must test "interest posts at month end". What do you change in the class to make that test easy?

<details>
<summary>Answer</summary>

Inject time: accept a `clock` callable (C#: `Func<DateTimeOffset>` or `TimeProvider`) and call it instead of `datetime.now()`. The test passes a function that returns a fixed date, so there is no `sleep` and no monkey-patching.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. Each one is a guardian class.

- **[Guarded Locker](/practice/code/guarded-locker/):** a capacity, `put` and `take` that check before they change, and a snapshot of the contents.
- **[Strict Percentage](/practice/code/strict-percentage/):** an object that can never be built invalid, with a named factory and no setter.
- **[Order Status Door](/practice/code/order-status-door/):** replace a status setter with `ship`, `deliver` and `cancel` that allow only the legal moves.

More on the same ideas: [Bank Account](/practice/code/bank-account/) and [Wallet Encapsulation](/practice/code/oop-wallet-encapsulation/).

## What you'd say in two minutes

> "I'd model `BankAccount` as an entity identified by `account_id`, with a private balance and a private ledger of immutable `Transaction` value objects. The constructor validates the ID and the opening balance, so no account is ever half-built. The only ways to change state are `deposit` and `withdraw`; both validate that the amount is a positive `Decimal` with at most two places, `withdraw` also checks sufficient funds, and a failed call leaves everything unchanged. The ledger always explains the balance, which is my second invariant. History is returned as a tuple in Python or a read-only view in C#, so callers cannot rewrite it. I inject a clock for deterministic tests. It is not thread-safe; if two gates call `withdraw` concurrently I would put a lock inside the account, not in the callers. I would avoid static state, and avoid getters and setters that just mirror fields."

## Mini interview Q&A

<details>
<summary><strong>1. Are getters and setters encapsulation? [BASIC]</strong></summary>

Not by themselves. A setter that accepts any value is just a public field with extra typing. Encapsulation is hiding the representation and exposing **behaviour that preserves invariants**: `withdraw(amount)`, not `setBalance(x)`.

</details>

<details>
<summary><strong>2. Class vs object, and what are `this` / `self`? [BASIC]</strong></summary>

A class is the blueprint; an object is one instance with its own field values. Methods are shared code; the runtime passes the target instance as a hidden first argument (`this` in C#, explicit `self` in Python), so `acct.deposit(10)` touches only that account's fields.

</details>

<details>
<summary><strong>3. What is an invariant, and where do you enforce it? [BASIC]</strong></summary>

A condition that must hold whenever no method is mid-flight (for example `balance >= 0`). Enforce it in the **constructor** (so the object starts valid) and in **every method that mutates state**, before changing anything. If you must mutate in several steps, validate first so a failure leaves state untouched.

</details>

<details>
<summary><strong>4. Static vs instance members: when is static fine? [BASIC]</strong></summary>

Static is one copy per process. Fine for constants, pure functions (`Money.parse`) and factory methods. Dangerous for mutable data: it is shared across requests and tests, and is a data race under threads.

</details>

<details>
<summary><strong>5. `Order.setStatus(String)` exists; new rule: you cannot cancel after it ships. Refactor. [SCENARIO]</strong></summary>

Remove the setter; add `cancel()`, `ship()` and `deliver()` that check the current status and transition it. Illegal moves raise a domain error. Callers cannot skip the rule because there is no other door. If the transitions are numerous, introduce a state machine ([08 · State](../08-behavioral-patterns-i/README.md)).

</details>

<details>
<summary><strong>6. `history()` is called from a UI while deposits keep arriving. Snapshot or live view? [SCENARIO]</strong></summary>

A **snapshot** (tuple copy) is safe to iterate and cannot change under the reader; the cost is O(n) per call. A **live read-only view** (C# `AsReadOnly()`) is O(1) but reflects later changes, and enumerating it while another thread appends can throw. Pick one deliberately and say which; for concurrent use prefer a snapshot taken under the account's lock.

</details>

<details>
<summary><strong>7. You must unit-test "interest posts at month end". How does the design help? [SCENARIO]</strong></summary>

Inject time. Pass a `clock` callable / `Func<DateTimeOffset>` / `TimeProvider` into the account or service so tests supply a fixed clock: no `sleep`, no monkey-patching `datetime.now`.

</details>

<details>
<summary><strong>8. Is Python's `__balance` really private? [TRICKY]</strong></summary>

No. It is name-mangled to `_BankAccount__balance`, so `acct._BankAccount__balance` still works. The goal is avoiding accidental clashes in subclasses. Python's privacy is convention (`_balance`) enforced by reviewers and linters; C# `private` is enforced by the compiler (though reflection can still reach it).

</details>

## Quiz

1. What makes an invariant different from an ordinary check?
   - A) It is only checked in tests
   - B) It must be true whenever no method is running
   - C) It only applies to numbers
   - D) It is checked once, at program start
2. Why is `account.balance = -490` a design failure and not a user mistake?
   - A) Python forbids negative numbers
   - B) Because balances are floats
   - C) Because the class allowed a caller to put it into an illegal state without calling any of its methods
   - D) Because it is slow
3. In `withdraw`, why does `raise InsufficientFunds` come before the balance is changed?
   - A) A failed call must leave the object exactly as it was
   - B) Exceptions are faster before assignments
   - C) Python requires it
   - D) So the history stays short
4. What does a `@property` with no setter give you?
   - A) A private field
   - B) A faster attribute
   - C) A field that is hidden from `dir()`
   - D) Read access, and an `AttributeError` on assignment
5. What is the problem with `return self._history` from a getter?
   - A) It is slower than a tuple
   - B) The caller gets the inside list and can change it without any of your checks
   - C) It returns `None`
   - D) It is not allowed in a class
6. Why store money as `Decimal` (or whole cents) and refuse `float`?
   - A) Floats are not numbers
   - B) `Decimal` is shorter to type
   - C) Float drift (`0.1 + 0.2`) breaks the rule that the ledger explains the balance
   - D) Python cannot add floats
7. What is "temporal coupling" in a constructor?
   - A) An object that is only valid after you call a second method such as `init()`
   - B) Two objects created at the same time
   - C) A constructor that takes the current time
   - D) A constructor with a timeout
8. When is a `static` member fine?
   - A) For a counter of all accounts
   - B) For the current user
   - C) For a cache keyed by nothing
   - D) For constants, pure helpers and factory methods

<details>
<summary>Show Answer Key</summary>

1. **B**: it holds between method calls, not just at one moment.
2. **C**: the class let outside code break its own rule.
3. **A**: check first, change second.
4. **D**: reading works, assigning raises.
5. **B**: it leaks the representation.
6. **C**: exact arithmetic keeps the ledger honest.
7. **A**: the object exists, but is not yet valid.
8. **D**: shared mutable data is the danger, not static itself.

</details>

For more practice, take the full quiz set [Classes, objects and OOP building blocks](/practice/quiz/lld-classes-objects-and-building-blocks/) (16 questions).

## Glossary

- **Class:** a blueprint: fields, methods and constructors.
- **Object / instance:** one thing built from a class, with its own field values.
- **Invariant:** a fact that is true whenever no method is mid-execution.
- **Encapsulation:** hiding the representation and exposing behaviour that keeps the invariants.
- **Constructor:** the code that runs once and must leave the object valid.
- **Property:** controlled access to a field (`@property`, `{ get; private set; }`).
- **Snapshot:** a copy taken now, which later changes do not affect.
- **Anemic domain model:** an object that is only data, with all the rules living in services.
- **Tell, don't ask:** tell the object what to do instead of reading its state and deciding outside.
- **Temporal coupling:** an object that is valid only after a second call.

> [!cheatsheet] Classes, Objects & OOP Building Blocks — Master Cheat Sheet
> ### 1. Core Building Blocks
> - **Class & Object:** Class is the blueprint; an object is one instance with its own `self` and state.
> - **Invariant:** A fact that is always true between method calls—protect it in the constructor and every mutator.
> - **One Door:** State changes only through intent-revealing methods (`deposit`, `withdraw`, `cancel`), never public setters.
> - **Construct Valid:** Valid on return from `__init__` / constructor; no `init()` afterwards; use named factories for variants.
>
> ### 2. Exposure, Money & Language Rules
> - **Expose Safely:** Return read-only properties and `tuple` / copy / read-only views for collections.
> - **Money & Equality:** Use `Decimal` or integer cents (never `float`); entities compare by ID, value objects by all fields.
> - **Static & Privacy:** `static` is for constants, pure helpers, and factories—not shared mutable state. Python `_x` is convention (`__x` is mangling); C# `private` is compiler-enforced.
>
> ### 3. Design & Interview Checklist
> - [ ] Name every invariant and where it is enforced before writing methods
> - [ ] Check preconditions first and mutate state second so failed calls change nothing
> - [ ] Never return a mutable internal list or dictionary directly
> - [ ] Note single-threaded scope explicitly (locks go *inside* the class when shared across threads)

## Check yourself

> [!check]
> - I can say what an invariant is and name two for a bank account
> - I can explain why a failed call must change nothing, and write the check-first order
> - I can replace a public field and a setter with a read-only property and an intent-revealing method
> - I can explain why money is not a `float`
> - I can return a collection safely, and say whether it is a snapshot or a live view
> - I can name three smells that cost points in an LLD round

## Go deeper on the site

- [OOP Foundations & UML](../02-oop-foundations-and-uml/README.md): the next lecture, on inheritance, composition and class diagrams
- [Python Refresher: names, references and mutability](/learn/00-python-refresher/06-names-references-and-mutability/): why returning your own list is dangerous
- [Python Refresher: the capstone](/learn/00-python-refresher/08-capstone-expense-tracker/): the program that asked to become a class
- [Object-oriented programming guide](/topics/oop-python/)

## Further reading

- [Python tutorial: Classes](https://docs.python.org/3/tutorial/classes.html) (private variables, name mangling)
- [C# access modifiers](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/access-modifiers)
- [Martin Fowler: AnemicDomainModel](https://martinfowler.com/bliki/AnemicDomainModel.html)
- [Martin Fowler: TellDontAsk](https://martinfowler.com/bliki/TellDontAsk.html)
- [Python `dataclasses`](https://docs.python.org/3/library/dataclasses.html) and [C# records](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/record)

## Summary

- **Classes guard invariants:** A class is not a bag of fields; its constructor and mutators must keep every domain rule true between calls.
- **One validated door:** Keep state private (`_balance` + read-only `@property`) and funnel changes through intent-revealing methods that check first and mutate second.
- **Valid from line one:** Validate everything in the constructor (no post-init `init()` temporal coupling) and use `Decimal` or whole cents instead of `float` for money.
- **Never leak internals:** Return snapshots (`tuple`, copy) or read-only views for collections, and tell objects what to do instead of pulling state out to decide elsewhere.
- **Avoid common LLD smells:** Watch out for anemic domain models, public setters, mutable `static` state, and accidental exposure of internal representation.
## Next

**[02 · OOP Foundations & UML](../02-oop-foundations-and-uml/README.md)**: inheritance vs composition, polymorphism, and drawing class diagrams.
