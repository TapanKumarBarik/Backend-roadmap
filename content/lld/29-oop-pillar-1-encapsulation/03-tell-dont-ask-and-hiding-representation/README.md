> **Track:** [29 · OOP Pillar 1: Encapsulation](../README.md) · **Part 3 of 4**

# 29.3 · Tell, Don't Ask & Hiding Representation

<!-- hero: lld -->
**Low-Level Design · Lecture 29.3 · 30 minutes** · Prerequisites: [29.2 · Properties, Defensive Copies & Immutability](../02-properties-defensive-copies-immutability/README.md).

> [!sixty]
> 1. **Ask**: the caller reads fields and decides. **Tell**: the caller says what it wants and the object decides.
> 2. Rules scattered across callers get copied wrong; rules inside the object exist once.
> 3. Hide the representation: callers should not know whether a balance is cents, a decimal or a ledger.
> 4. The **Law of Demeter**: talk to your direct collaborators, not to their internals.
> 5. Expose behaviour (`pay`) and read-only facts (`balance`), not raw setters.

> [!TIP]
> **Study pack** · [Encapsulation · shared guide · PDF](/notes/lld-study-pack/oop-01-encapsulation.pdf)

## Roadmap

A class can have private fields and still be broken by its callers, if they read the fields and make the decisions. This lecture moves rules into the object (tell, do not ask), keeps callers from reaching through objects (the Law of Demeter), explains why getters and setters on every field are not encapsulation, and shows how hiding the representation lets you change storage later.

After this lecture you will be able to:

- rewrite "ask then decide" code as one call that tells the object what you want
- explain the Law of Demeter and fix a train wreck like `order.customer.address.city`
- tell a real behaviour method from a getter and setter pair
- tell a class attribute from an instance attribute and spot the shared list
- hide how data is stored so it can change without touching callers

> [!key] **Callers say what they want; the object decides.** Expose behaviour and read-only facts, not raw setters, and keep the storage a secret.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Find an `if obj.field ... : obj.field = ...` in your own code and turn it into one method on the object.

## A puzzle: a wallet that anyone could set to minus five

An ask-style wallet lets a caller check and subtract the balance. A tell-style wallet has `pay()`. What do they show, and what can a careless caller do to each?

```python
class AskWallet:
    def __init__(self, cents):
        self.cents = cents


def ask_style(w, price):                   # the caller reads state and decides
    if w.cents >= price:
        w.cents -= price
        return True
    return False


class TellWallet:
    def __init__(self, cents):
        self._cents = cents

    def pay(self, price):                  # the object decides for itself
        if price > self._cents:
            return False
        self._cents -= price
        return True

    @property
    def balance(self):
        return self._cents


a, t = AskWallet(100), TellWallet(100)
print(ask_style(a, 30), a.cents, t.pay(30), t.balance)
a.cents = -5                               # any caller can break the rule
print(a.cents)
print(t.pay(1000), t.balance)
```

<details>
<summary>Answer</summary>

```text
True 70 True 70
-5
False 70
```

The ask-style code works while every caller remembers the rule, but `a.cents = -5` goes through because the field is public. The tell-style wallet refuses `pay(1000)` itself and the balance stays `70`: the rule exists in one place and cannot be skipped. Callers say what they want; the wallet decides whether it is allowed.

</details>

## 9. Tell, don't ask, and the Law of Demeter

### Tell, don't ask

If your code **asks** an object for its data and then **decides** outside, the rule has escaped the class.

```python
# Ask (rule lives in the caller, and will be copied into five callers)
if acct.balance >= 50:
    acct.balance = acct.balance - 50

# Tell (rule lives with the data)
acct.withdraw(50)
```

The first version only works if every caller remembers the check. The second makes it impossible to forget. Martin Fowler's [TellDontAsk](https://martinfowler.com/bliki/TellDontAsk.html) note explains the idea in a few paragraphs.

### The Law of Demeter in one page

*"Talk to your friends, not to strangers."* A method should only call methods on:

1. `self`,
2. its own fields,
3. its parameters,
4. objects it creates itself.

A "train wreck" shows the violation:

```python
city = order.customer.address.city      # you know Order has a Customer that has an Address...
```

The caller now depends on three classes and on how they are linked. If `Customer` stores `Address` differently tomorrow, this line breaks. Fix it by telling the nearest friend:

```python
class Order:
    def shipping_city(self) -> str:
        return self._customer.shipping_city()    # Order hides the path

city = order.shipping_city()
```

**Honest caveat:** this is a guideline. Chaining on **immutable values or fluent builders** (`text.strip().lower()`) is fine, because nothing is being reached into. The law targets reaching through objects to change or inspect their internals.

---

## 10. Encapsulation above the class: modules and packages

Encapsulation also works at the file and library level. Decide what a module **exports** and keep the rest internal.

```python
# pricing.py
__all__ = ["quote"]                    # the public surface of this module


def quote(base_cents: int, qty: int) -> int:
    return _apply_discount(base_cents * qty, qty)


def _apply_discount(total: int, qty: int) -> int:   # internal helper
    return total - (total // 10 if qty >= 10 else 0)


print(quote(1000, 12))
```

Output:

```text
10800
```

- `__all__` controls what `from pricing import *` brings in. It documents your intent.
- A leading underscore marks a name internal to the module. Tools and reviewers respect it.
- In a package, expose the public names in `__init__.py` and keep implementation files unexposed.

**C# equivalent:** `internal` makes a type visible only inside its assembly (project). A library exposes a few `public` types and keeps the rest `internal`. You can also nest a private class inside the class that uses it.

The principle is the same at every level: **a small public surface and a large hidden interior**. A small surface is easier to learn, test and change.

---

## 11. Getters and setters done wrong

Wrapping every field in a getter and a setter is not encapsulation. It is a public field wearing a costume.

```python
class AnemicOrder:                       # a data bag: only getters and setters
    def __init__(self):
        self._status = "new"
    def get_status(self): return self._status
    def set_status(self, s): self._status = s    # accepts "banana"


class Order:                             # behavior with rules
    def __init__(self):
        self._status = "new"

    @property
    def status(self) -> str:
        return self._status

    def ship(self) -> None:
        if self._status != "paid":
            raise ValueError("only a paid order can ship")
        self._status = "shipped"

    def cancel(self) -> None:
        if self._status == "shipped":
            raise ValueError("cannot cancel after shipping")
        self._status = "cancelled"
```

This is the **anemic domain model** anti-pattern: objects with data but no behavior, and "service" classes full of `if` statements that really belong inside the object. See Fowler's [AnemicDomainModel](https://martinfowler.com/bliki/AnemicDomainModel.html).

Use a plain getter for **reading**. For writing, prefer **named actions** over setters. Reserve a setter for the case where any value in a valid range is truly fine, and validate it (section 6).

---

## 12. Class attributes versus instance attributes

A hidden form of broken encapsulation: state that you thought belonged to one object but is shared by all.

````carousel
```python
class BadCart:
    items = []                      # class attribute: ONE list shared by every cart

    def add(self, item: str) -> None:
        self.items.append(item)


a, b = BadCart(), BadCart()
a.add("book")
print(b.items)                      # ['book']: b has an item it never added


class GoodCart:
    def __init__(self) -> None:
        self._items: list[str] = [] # instance attribute: one list per cart

    def add(self, item: str) -> None:
        self._items.append(item)


c, d = GoodCart(), GoodCart()
c.add("book")
print(d._items)                     # []
```

<!-- slide -->

```csharp
using System.Collections.Generic;

public class BadCart
{
    private static readonly List<string> Items = new();   // static: one list for the whole process
    public void Add(string item) => Items.Add(item);
}

public class GoodCart
{
    private readonly List<string> _items = new();          // instance: one list per cart
    public void Add(string item) => _items.Add(item);
}
```
````

Output of the Python side:

```text
['book']
[]
```

**Rules of thumb**

- Per-object state belongs in `__init__` (Python) or an instance field (C#).
- Class-level (`static`) members are for **constants**, pure helpers and factories.
- Be careful with assignment through an instance: `self.count = 1` creates an *instance* attribute that hides the class one. Mutating it with `.append` changes the shared object.
- Mutable defaults have the same smell: `def f(x, items=[])` shares one list across calls.

Practice this in [Class vs Instance Attributes](/practice/code/oop-class-vs-instance-attributes/).

---

## 13. Encapsulating change: hide the representation

The best reason to hide data is so that you can **change how it is stored** without touching callers.

```python
class Wallet:
    def __init__(self, opening: str = "0.00") -> None:
        self._cents = _to_cents(opening)       # stored as integer cents

    @property
    def balance(self) -> str:                  # callers see a string like "12.50"
        return f"{self._cents // 100}.{self._cents % 100:02d}"

    def add(self, amount: str) -> None:
        cents = _to_cents(amount)
        if cents <= 0:
            raise ValueError("amount must be positive")
        self._cents += cents


def _to_cents(text: str) -> int:
    whole, _, frac = text.partition(".")
    frac = (frac + "00")[:2]
    return int(whole) * 100 + int(frac)


w = Wallet("10.50")
w.add("2.25")
print(w.balance)
```

Output:

```text
12.75
```

Version 1 might have stored a `float`. Money as a `float` drifts (`0.1 + 0.2` is `0.30000000000000004`). Because callers only ever saw `balance` and `add`, switching the inside to integer cents changed **no caller**. If `_balance` had been public, every line that touched it would need a rewrite.

This is information hiding at work: *decide what is likely to change (the storage), and put a wall around it.*

---

## 14. Diagrams

The `Cart` we build in section 15. `-` means private, `+` public. The cart owns its lines; `LineItem` is an immutable value object.

**Cart and Value Ownership:**

```mermaid
classDiagram
  direction LR
  class Cart {
    -dict~string, LineItem~ lines
    -list~string~ events
    -bool closed
    +add(sku, qty, unitCents) void
    +remove(sku) void
    +checkout() LineItem[]
    +lines() LineItem[]
    +history() string[]
    +totalCents int
  }
  class LineItem {
    <<immutable value>>
    +string sku
    +int qty
    +int unitCents
    +totalCents int
  }
  Cart "1" *-- "0..*" LineItem : owns
```

**Cart Error Contract:**

```mermaid
classDiagram
  direction LR
  class Cart {
    +add(sku, qty, unitCents) void
    +remove(sku) void
    +checkout() LineItem[]
  }
  class CartClosed {
    <<exception>>
  }
  Cart ..> CartClosed : throws
```

Every call to a mutating method follows the same road. This is the "one door" idea:

**Step 1: Guard Checks**

```mermaid
flowchart TD
  Caller["cart.add('pen', 2, 500)"] --> Open{"cart open?"}
  Open -->|no| E1["raise CartClosed"]
  Open -->|yes| Valid{"args valid?"}
  Valid -->|no| E2["raise ValueError"]
  Valid -->|yes| Next["Go to Step 2"]
```

**Step 2: State Mutation**

```mermaid
flowchart TD
  Next["Guards passed"] --> Merge["merge or create LineItem (new immutable object)"]
  Merge --> Log["append event to history"]
  Log --> Done["invariants hold again"]
```


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Tell, Don't Ask: A Coupon That Decides for Itself](/practice/code/tell-coupon-redeem/):** one `redeem` call; expiry, uses and minimum spend live inside.
- **[Law of Demeter: An Order That Talks Only to Its Friend](/practice/code/demeter-ship-label/):** three classes in a chain, each calling exactly one method of the next.
- **[Hiding Representation: A Wallet Whose Storage Can Change](/practice/code/hide-wallet-cents/):** money strings outside, integer cents inside, no float anywhere.

More practice on the same ideas:

- **[Wallet: Tell, Don't Ask](/practice/code/wallet-tell-dont-ask/):** move the rule into the wallet.
- **[Anemic to Rich: An Order That Owns Its Rules](/practice/code/rich-order-lifecycle/):** give an order its own behaviour.
- **[Order Status Door](/practice/code/order-status-door/):** status changes through one door.
- **[Shopping Cart Class](/practice/code/lld-shopping-cart/):** a cart that guards itself.

For more practice, take the full quiz set [OOP pillar 1: tell, don't ask and hiding representation](/practice/quiz/oop-encapsulation-tell-dont-ask/) (16 questions).

## What you'd say in two minutes

> "Tell, don't ask: instead of reading a balance and deciding outside, I call `withdraw(50)` and the object decides, so the rule exists once and cannot be skipped. The Law of Demeter says to talk to your direct friends, so `order.shipping_city()` instead of `order.customer.address.city`. A getter and a setter on every field is a public field in a costume; I prefer named actions. And I hide the representation: callers see a balance string and `add`, while inside I store integer cents, so I can change the storage later without touching any caller."

## One-page cheat sheet

```text
Ask      if acct.balance >= 50: acct.balance -= 50     (rule escaped into the caller)
Tell     acct.withdraw(50)                              (rule lives with the data)
Demeter  talk to self, your fields, your parameters, what you create
         order.customer.address.city  ->  order.shipping_city()
Setters  get_x/set_x on every field = a public field in a costume (anemic model)
         prefer named actions: ship(), cancel(), withdraw()
Shared   class-level [] is ONE list for every object; make per-object state in __init__
Hide     store integer cents, show "12.75"; change storage, not callers
Fluent chains on immutable values (text.strip().lower()) are fine
```

## Quiz

1. **What is the core difference between "Ask" and "Tell, Don't Ask"?**
   <details><summary>Show Answer</summary>**Ask** pulls state out of an object to make decisions outside (`if acct.balance >= 50: acct.balance -= 50`). **Tell** asks the object to perform the action (`acct.withdraw(50)`) so the rule stays with the data.</details>
2. **What does the Law of Demeter forbid, and how do you fix `order.customer.address.city`?**
   <details><summary>Show Answer</summary>It forbids reaching through collaborators' internals ("train wrecks"). Fix it by delegating to your direct friend: `order.shipping_city()`.</details>
3. **Why is `text.strip().lower()` NOT a Law of Demeter violation?**
   <details><summary>Show Answer</summary>It is a fluent pipeline on immutable string values, not navigation across internal object relationships.</details>
4. **Why are blind `get_x()` / `set_x()` pairs on every field an anti-pattern?**
   <details><summary>Show Answer</summary>They are encapsulation theatre—just public fields with extra syntax—leading to an anemic domain model where rules live outside the class.</details>
5. **What does "hiding representation" buy you in practice?**
   <details><summary>Show Answer</summary>You can change internal storage (for example, from `Decimal` to integer cents or a ledger list) without changing any caller code.</details>
6. **When is a read-only `@property` fine under Tell, Don't Ask?**
   <details><summary>Show Answer</summary>When callers read a fact to display or log it (such as `acct.balance`), rather than using it to decide and mutate the object from outside.</details>

For more practice, take the full quiz set [LLD: Tell, Don't Ask & Hiding Representation](/practice/quiz/lld-core-29-03-tell-dont-ask/) (16 questions).

> [!cheatsheet] Tell, Don't Ask & Hiding Representation — Master Cheat Sheet
> ### 1. Tell, Don't Ask & Named Actions
> - **Tell:** Call `acct.withdraw(50)` instead of reading `acct.balance`, checking it outside, and writing it back.
> - **Avoid Anemic Models:** Keep business rules inside the domain class, not in external helper scripts.
> - **Named Transitions:** Prefer `order.ship()` and `order.cancel()` over `order.set_status(...)`.
>
> ### 2. Law of Demeter & Representation Hiding
> - **Talk to Friends:** Only call methods on `self`, parameters, objects you create, or direct fields—never `a.b.c.d()`.
> - **Fluent Pipelines Are Fine:** Chaining methods on immutable values (`s.strip().lower()`) does not violate Demeter.
> - **Hide Storage:** Keep internal representation (e.g., integer cents vs. `Decimal`, list vs. dict) private behind stable methods.
>
> ### 3. Refactoring Checklist
> - [ ] Replace external `if obj.field >= x: obj.field -= x` checks with a method on `obj`
> - [ ] Replace `a.b.c.d()` train wrecks with a single delegating method on `a`
> - [ ] Remove unused setters; validate inside any setter that must remain
> - [ ] Keep per-object mutable state in `__init__`, never at class scope

## Check yourself

> [!check]
> - I can rewrite "ask then decide" code as one call that tells the object what you want
> - I can explain the Law of Demeter and fix a train wreck like `order.customer.address.city`
> - I can tell a real behaviour method from a getter and setter pair
> - I can tell a class attribute from an instance attribute and spot the shared list
> - I can hide how data is stored so it can change without touching callers

## Go deeper on the site

- [29.2 · Properties, Defensive Copies & Immutability](../02-properties-defensive-copies-immutability/README.md): the previous lecture
- [29.4 · Worked Cart, Wallet Mini-Project & Interview Q&A](../04-worked-cart-and-interview-prep/README.md): the next lecture
- [Track 29 overview](../README.md)

## Further reading

- [Martin Fowler: TellDontAsk](https://martinfowler.com/bliki/TellDontAsk.html)
- [Martin Fowler: AnemicDomainModel](https://martinfowler.com/bliki/AnemicDomainModel.html)
- [Python tutorial: Class and instance variables](https://docs.python.org/3/tutorial/classes.html#class-and-instance-variables)
- [Python docs: `decimal`](https://docs.python.org/3/library/decimal.html)
- [Python FAQ: Why are floating-point calculations so inaccurate?](https://docs.python.org/3/faq/design.html#why-are-floating-point-calculations-so-inaccurate)
- [Microsoft Learn: Static members in C#](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/static-classes-and-static-class-members)

## Summary

- **Tell, don't ask:** Put decisions and invariant checks inside the object that owns the data rather than pulling fields out to decide in callers.
- **Follow the Law of Demeter:** Talk to direct collaborators (`order.shipping_city()`) instead of chaining through internal structures (`order.customer.address.city`).
- **Skip getter/setter theatre:** Prefer named domain actions (`ship()`, `withdraw()`) over blind setters that turn classes into anemic data bags.
- **Hide representation:** Keep storage choices like integer cents or internal ledgers secret so you can refactor internals without breaking callers.

## Next

**[29.4 · Worked Cart, Wallet Mini-Project & Interview Q&A](../04-worked-cart-and-interview-prep/README.md)**: a full shopping cart, a wallet that cannot be corrupted, and the interview answers.
