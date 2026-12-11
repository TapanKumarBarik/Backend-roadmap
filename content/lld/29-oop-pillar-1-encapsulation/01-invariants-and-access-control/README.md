> **Track:** [29 · OOP Pillar 1: Encapsulation](../README.md) · **Part 1 of 4**

# 29.1 · Invariants & Access Control (Python vs. C#)

## 1. Roadmap: where this chapter sits

OOP rests on four pillars. This is the first one, and the other three lean on it.

| Pillar | Question it answers | Chapter |
| :--- | :--- | :--- |
| **1. Encapsulation** | *How do I stop my object from being broken?* | **This one** |
| 2. Abstraction | How do I let callers ignore the details? | [30](../../30-oop-pillar-2-abstraction/README.md) |
| 3. Inheritance | How do I reuse and extend a type? | [31](../../31-oop-pillar-3-inheritance/README.md) |
| 4. Polymorphism | How do I let one call do different things? | [32](../../32-oop-pillar-4-polymorphism/README.md) |

**What you can do after this chapter**

- Explain encapsulation, information hiding and abstraction without mixing them up.
- Turn a "bag of public fields" into a class that protects its own rules.
- Use Python properties and C# properties correctly, including validation.
- Stop the classic **aliasing bug** where a getter hands out your internal list.
- Use immutable types (frozen dataclass, C# `record`) where they fit.
- Spot anemic objects, shared class attributes and leaky getters in a code review.
- Give a clear two-minute answer when an interviewer says "explain encapsulation".

The teaching order is: concept, explanation, code, diagrams, practice, project, interview.

---

## 2. The concept

> [!key]
> **Encapsulation** = (1) put the data and the code that works on that data **together in one class**, and (2) **restrict direct access** to the data so every change goes through methods that check the rules. The result: an object is **valid from the moment it is created until the moment it is thrown away**.

Think of a vending machine. You cannot reach in and take a can. You press a button and put in a coin. The machine decides whether to give you a can. The inside (coins, stock, motors) is hidden. The buttons are the **public interface**.

### Three words people mix up

| Term | Plain meaning | Question it answers | Example |
| :--- | :--- | :--- | :--- |
| **Encapsulation** | Data + the methods that guard it, in one unit, with controlled access | "Who may change this, and under which rules?" | `BankAccount` keeps `_balance` and only `deposit` / `withdraw` change it |
| **Information hiding** | Keep the *design decisions that may change* secret | "What can I change later without breaking callers?" | Callers never learn that the balance is stored as integer cents |
| **Abstraction** | Show only what the caller needs, as a simple contract | "What is this thing, from the outside?" | `PaymentGateway.charge(amount)` hides every network detail |

A short way to remember them:

- **Encapsulation** is the *mechanism* (a class with a door).
- **Information hiding** is the *goal* (secrets that can change).
- **Abstraction** is the *view* (a simple face for the caller).

```mermaid
flowchart TD
    CALLER["Caller"] -->|"Simple Contract (Abstraction)"| DOOR["Public Methods (Encapsulation Door)"]
    DOOR -->|"Validates Invariants"| PRIV["Private State _balance_cents (Information Hiding)"]
```

They help each other, but they are not the same. You can have a class with private fields (encapsulation) that still leaks every detail through its method names (poor abstraction). Chapter [30](../../30-oop-pillar-2-abstraction/README.md) covers abstraction in full.

---

## 3. The disaster: before encapsulation

```python
class BadAccount:
    def __init__(self, owner):
        self.owner = owner
        self.balance = 0
        self.history = []


acct = BadAccount("Asha")
acct.balance = -500          # nobody stops you
acct.history.clear()         # the past is gone
acct.owner = None            # now what?
print(acct.balance)
```

Output:

```text
-500
```

Nothing is wrong with Python here. The class made no promises, so nothing is broken. That is exactly the problem: **every line of code in the whole project** can now corrupt an account, and a bug can come from anywhere. To find it, you must search the entire codebase.

The "after" is the same idea with a door. The balance is private, and only `deposit` and `withdraw` change it, after checking the rules:

```python
class Account:
    def __init__(self, owner: str) -> None:
        if not owner:
            raise ValueError("owner is required")
        self._owner = owner
        self._balance = 0

    @property
    def balance(self) -> int:
        return self._balance

    def deposit(self, amount: int) -> None:
        if amount <= 0:
            raise ValueError("amount must be positive")
        self._balance += amount

    def withdraw(self, amount: int) -> None:
        if amount <= 0 or amount > self._balance:
            raise ValueError("invalid amount")
        self._balance -= amount


acct = Account("Asha")
acct.deposit(100)
try:
    acct.balance = -500
except AttributeError as exc:
    print("blocked:", exc)
```

Output:

```text
blocked: property 'balance' of 'Account' object has no setter
```

A bug in the balance can now only come from **two methods**. The search area shrinks from "the whole program" to "this one class".

---

## 4. Invariants: the rules that must never break

An **invariant** is a fact that is true whenever no method of the object is running. Encapsulation exists to protect invariants.

For `Account`, the invariants are:

1. `balance >= 0`.
2. `balance == sum(history)` (the history always explains the balance).
3. `owner` is never empty.

**Who enforces an invariant?** The class itself, in exactly two places:

| Place | Job |
| :--- | :--- |
| **Constructor** | Refuse to build an object that starts invalid |
| **Every method that changes state** | Check first, change second, so a failed call changes nothing |

Two habits that make this easy:

- **Validate, then mutate.** Do all checks at the top of the method. If any check fails, raise before touching a field. Then a failed call leaves the object exactly as it was.
- **One door per change.** If two methods can change the balance, you have two places to keep correct. Better: one private helper that every public method calls.

If you cannot write down the invariants of a class, you are not ready to decide which members are private. Write the invariants first. They tell you what to hide.

---

## 5. Access control: Python versus C#

The two languages have the same goal and very different attitudes.

| Level | Python | C# | Who enforces it |
| :--- | :--- | :--- | :--- |
| Public | `balance`, `deposit()` | `public` | Nobody; anyone can use it |
| Internal to the class | `_balance` (one underscore) | `private` (the default for class members) | Python: **convention**. C#: **compiler** |
| Name-mangled | `__balance` becomes `_Account__balance` | no equivalent | Python: avoids accidental clashes |
| Class and subclasses | `_name` by convention | `protected` | C# compiler |
| Same assembly (project) | module-level `_helpers`, `__all__` | `internal` | C# compiler |
| Subclass or same assembly | no equivalent | `protected internal` | C# compiler |
| Subclass in same assembly | no equivalent | `private protected` | C# compiler |

C# defaults: members of a class are `private` unless you say otherwise. A top-level class is `internal` unless you write `public`. **Start private and open up only what you must.**

### Python: "we are all consenting adults"

Python does not stop you. It trusts you. The single underscore is a sign on the door that says *"internal, please do not touch"*. Linters and code reviews enforce it.

```python
class Counter:
    def __init__(self) -> None:
        self._count = 0       # convention: internal
        self.__secret = 42    # name-mangled

    def hit(self) -> None:
        self._count += 1


c = Counter()
c.hit()
print(c._count)               # works, but you are breaking the sign
print(c._Counter__secret)     # works too: mangling is not security
print(hasattr(c, "__secret")) # False: the plain name does not exist
```

Output:

```text
1
42
False
```

**Why does Python work this way?** Python optimises for flexibility and for trusting developers. Real privacy would stop debuggers, test tools and serialisers from working. The price is that *you* must design the public surface so that the contract is easy to keep.

**What is name mangling for?** `__x` inside `class A` is renamed `_A__x`. Its purpose is to stop a **subclass** from accidentally using the same attribute name as its parent. It is **not** a security feature. Use `_x` for "internal" and keep `__x` for the rare clash case.

### C#: the compiler enforces it

```csharp
public sealed class Counter
{
    private int _count;               // only Counter can touch this

    public void Hit() => _count++;
    public int Count => _count;       // read-only to the outside
}

// var c = new Counter();
// c._count = 5;   // compile error CS0122: inaccessible due to its protection level
```

C# `private` is a guarantee at compile time. (Reflection can still reach private members, but ordinary code cannot.)

> **Say this aloud:** "In Python, private is a convention plus tooling. In C#, it is a compiler guarantee. Either way, I decide what the public surface is, and I keep it small."

```mermaid
sequenceDiagram
    autonumber
    actor Caller
    participant Good as GoodAccount (_balance)
    Caller->>Good: withdraw(500)
    Good->>Good: Check 500 <= _balance?
    Good-->>Caller: ValueError: insufficient funds (Invariant preserved!)
```

---

## Practice Exercises

1. **Why is `account.balance = -500` impossible in a properly encapsulated class?**
   <details><summary>Show Answer</summary>The internal state (`_balance` / `_balanceCents`) is private, and every mutating method (`deposit`, `withdraw`) enforces the non-negative invariant before updating it.</details>
2. **How does Python's `_count` differ from C#'s `private int _count`?**
   <details><summary>Show Answer</summary>Python's `_count` is a convention enforced by linters/type-checkers and code review; C#'s `private` is enforced by the compiler (`CS0122`).</details>
3. **Name the difference between Encapsulation and Information Hiding in one sentence.**
   <details><summary>Show Answer</summary>Encapsulation bundles data and invariant-checking methods behind a controlled door, while information hiding keeps internal representation choices (like storing dollars vs. integer cents) secret so they can change safely.</details>

---

**Next:** [29.2 · Properties, Defensive Copies & Immutability](../02-properties-defensive-copies-immutability/README.md)
