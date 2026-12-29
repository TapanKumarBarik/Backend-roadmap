> **Track:** [29 · OOP Pillar 1: Encapsulation](../README.md) · **Part 4 of 4**

# 29.4 · Worked Cart, Wallet Mini-Project & Interview Q&A

<!-- hero: lld -->
**Low-Level Design · Lecture 29.4 · 40 minutes** · Prerequisites: [29.3 · Tell, Don't Ask & Hiding Representation](../03-tell-dont-ask-and-hiding-representation/README.md).

> [!sixty]
> 1. A cart owns its lines; callers add and remove only through methods.
> 2. Store money as **integer cents** and compute the total from the lines.
> 3. Reject bad input (`qty < 1`, negative price, removing more than exists).
> 4. Return copies of internal data so editing the result cannot change the cart.
> 5. Explain it in order: invariants, the methods that guard them, what is exposed.

> [!TIP]
> **Study pack** · [Encapsulation · shared guide · PDF](/notes/lld-study-pack/oop-01-encapsulation.pdf)

## Roadmap

This is the lecture where the whole pillar comes together. You build a shopping cart that guards its own rules, meet the edge cases interviewers push on, list the anti-patterns, and finish with a wallet mini-project and the interview answers.

After this lecture you will be able to:

- build a cart whose lines are immutable and whose total is computed
- make every method validate before it changes anything
- name the edge cases interviewers push on, such as leaky getters and shallow copies
- list the common encapsulation anti-patterns and their fixes
- give a clear two-minute answer to "explain encapsulation"

> [!key] **Write down what must always be true, then give every change exactly one door.** Invariants, validate-then-mutate, copies out, and nothing stored that can be computed.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Build the `Wallet` mini-project below, then run its acceptance tests; try to break it from outside with a bad amount, a leaked list and a direct write.

## A puzzle: a cart that did not change when you edited its lines

A cart takes lines for two products, removes some, and rejects an impossible removal. Then the caller edits the lines it was given. What do the totals show?

```python
class Cart:
    def __init__(self):
        self._lines = {}                   # sku -> [unit_cents, qty]

    def add(self, sku, unit_cents, qty=1):
        if qty < 1 or unit_cents < 0:
            raise ValueError("bad line")
        line = self._lines.setdefault(sku, [unit_cents, 0])
        line[1] += qty

    def remove(self, sku, qty=1):
        if sku not in self._lines or qty > self._lines[sku][1]:
            raise ValueError("cannot remove")
        self._lines[sku][1] -= qty
        if self._lines[sku][1] == 0:
            del self._lines[sku]

    @property
    def total(self):
        return sum(u * q for u, q in self._lines.values())

    @property
    def lines(self):
        return {sku: tuple(v) for sku, v in self._lines.items()}


c = Cart()
c.add("pen", 150, 2)
c.add("pad", 400)
c.add("pen", 150)
print(c.total, c.lines)
c.remove("pen", 3)
print(c.total, c.lines)
try:
    c.remove("pen")
except ValueError as e:
    print("rejected:", e)
c.lines["pad"] = (0, 0)                    # a copy: the cart is unchanged
print(c.total)
```

<details>
<summary>Answer</summary>

```text
850 {'pen': (150, 3), 'pad': (400, 1)}
400 {'pad': (400, 1)}
rejected: cannot remove
400
```

Adding the pen twice merges into one line of quantity 3, so the total is `850` cents (`3 x 150 + 400`). After removing three pens the line disappears and the total is `400`. Removing a pen that is no longer there raises `cannot remove`. Editing the dict returned by `lines` changes nothing, because the cart returned a **copy**.

</details>

## 15. Full worked example: a shopping `Cart`

**Requirements (small):** add items (merging repeats), remove items, show the total, show the lines and history safely, and check out once.

**Invariants:**

1. Every line has a non-empty `sku`, `qty >= 1` and `unitCents >= 0`.
2. One line per `sku`; repeated adds merge, and the price must match.
3. `totalCents` is always the sum of the lines (it is **computed**, never stored).
4. After checkout, nothing can change.
5. A failed call changes nothing.

````carousel
```python
from __future__ import annotations

from dataclasses import dataclass


class CartClosed(Exception):
    pass


@dataclass(frozen=True)
class LineItem:
    sku: str
    qty: int
    unit_cents: int

    @property
    def total_cents(self) -> int:
        return self.qty * self.unit_cents


class Cart:
    def __init__(self) -> None:
        self._lines: dict[str, LineItem] = {}
        self._events: list[str] = []
        self._closed = False

    # ---- commands: the only doors that change state ----
    def add(self, sku: str, qty: int, unit_cents: int) -> None:
        self._require_open()
        if not sku:
            raise ValueError("sku is required")
        if isinstance(qty, bool) or not isinstance(qty, int) or qty < 1:
            raise ValueError("qty must be a whole number >= 1")
        if isinstance(unit_cents, bool) or not isinstance(unit_cents, int) or unit_cents < 0:
            raise ValueError("unit_cents must be a whole number >= 0")
        existing = self._lines.get(sku)
        if existing is not None and existing.unit_cents != unit_cents:
            raise ValueError("price differs from the existing line")
        new_qty = qty + (existing.qty if existing else 0)
        self._lines[sku] = LineItem(sku, new_qty, unit_cents)
        self._events.append(f"add {sku} x{qty}")

    def remove(self, sku: str) -> None:
        self._require_open()
        if sku not in self._lines:
            raise KeyError(sku)
        del self._lines[sku]
        self._events.append(f"remove {sku}")

    def checkout(self) -> tuple[LineItem, ...]:
        self._require_open()
        if not self._lines:
            raise ValueError("cannot check out an empty cart")
        self._closed = True
        self._events.append("checkout")
        return self.lines()

    # ---- queries: safe to call any time, leak nothing ----
    @property
    def total_cents(self) -> int:
        return sum(line.total_cents for line in self._lines.values())

    def lines(self) -> tuple[LineItem, ...]:
        return tuple(self._lines.values())

    def history(self) -> tuple[str, ...]:
        return tuple(self._events)

    def _require_open(self) -> None:
        if self._closed:
            raise CartClosed("cart is closed")


# ---- tests ----
cart = Cart()
cart.add("pen", 2, 500)
cart.add("pen", 3, 500)                       # merges into qty 5
cart.add("book", 1, 24900)
assert cart.total_cents == 27400
for bad in [("", 1, 10), ("x", 0, 10), ("x", 1, -1), ("x", 1.5, 10), ("pen", 1, 600)]:
    try:
        cart.add(*bad)
        raise SystemExit("should have failed: %r" % (bad,))
    except ValueError:
        pass
assert cart.total_cents == 27400              # failed calls changed nothing
try:
    cart.lines()[0].qty = 99                  # frozen line
    raise SystemExit("frozen line was changed")
except AttributeError:
    pass
cart.checkout()
try:
    cart.add("pen", 1, 500)
    raise SystemExit("closed cart accepted an add")
except CartClosed:
    pass
print(cart.history())
print("all checks passed")
```

<!-- slide -->

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public sealed class CartClosedException : InvalidOperationException
{
    public CartClosedException() : base("cart is closed") { }
}

public sealed record LineItem(string Sku, int Qty, long UnitCents)
{
    public long TotalCents => Qty * UnitCents;
}

public sealed class Cart
{
    private readonly Dictionary<string, LineItem> _lines = new();
    private readonly List<string> _events = new();
    private bool _closed;

    public long TotalCents => _lines.Values.Sum(l => l.TotalCents);
    public IReadOnlyList<LineItem> Lines => _lines.Values.ToArray();   // snapshot
    public IReadOnlyList<string> History => _events.ToArray();          // snapshot

    public void Add(string sku, int qty, long unitCents)
    {
        RequireOpen();
        if (string.IsNullOrWhiteSpace(sku)) throw new ArgumentException("sku is required", nameof(sku));
        if (qty < 1) throw new ArgumentOutOfRangeException(nameof(qty), "qty must be >= 1");
        if (unitCents < 0) throw new ArgumentOutOfRangeException(nameof(unitCents));

        _lines.TryGetValue(sku, out var existing);
        if (existing is not null && existing.UnitCents != unitCents)
            throw new ArgumentException("price differs from the existing line", nameof(unitCents));

        var newQty = qty + (existing?.Qty ?? 0);
        _lines[sku] = new LineItem(sku, newQty, unitCents);
        _events.Add($"add {sku} x{qty}");
    }

    public void Remove(string sku)
    {
        RequireOpen();
        if (!_lines.Remove(sku)) throw new KeyNotFoundException(sku);
        _events.Add($"remove {sku}");
    }

    public IReadOnlyList<LineItem> Checkout()
    {
        RequireOpen();
        if (_lines.Count == 0) throw new InvalidOperationException("cannot check out an empty cart");
        _closed = true;
        _events.Add("checkout");
        return Lines;
    }

    private void RequireOpen()
    {
        if (_closed) throw new CartClosedException();
    }
}

````

The Python side prints the history tuple and then `all checks passed`.

**What each choice bought you**

| Choice | Invariant it protects |
| :--- | :--- |
| `_lines` private; commands are the only doors | Rules 1, 2 and 4 cannot be bypassed |
| Validation first, mutation last | A failed call changes nothing (rule 5) |
| `total_cents` computed from the lines | The total can never disagree with the lines (rule 3) |
| `LineItem` frozen / `record` | A returned line cannot be edited behind the cart's back |
| `lines()` / `history()` return a snapshot | Callers cannot reach the dictionary or the list |
| `_closed` flag checked in every command | Nothing changes after checkout (rule 4) |
| Integer cents | No floating point drift |

**Extension point.** Interviewer says "add a discount code." Add one method, `apply_discount(code)`. It goes through `_require_open()`, validates the code, and updates a private `_discount_cents`. `total_cents` stays computed, so it still cannot disagree with the lines. No caller changes and no invariant breaks, because there is still only one door. If they ask for persistence, return an immutable snapshot, never the internal dict.

---

## 16. Edge cases interviewers push on

| Edge | What goes wrong | What to say |
| :--- | :--- | :--- |
| **Leaky getter** | `return self._items` gives callers the real list | Return a tuple or copy (Python), `IReadOnlyList` wrapper or `ToArray()` (C#). Say whether it is a snapshot or a live view |
| **Leaky setter / constructor** | The constructor stores the caller's list without copying | Copy on the way in as well: `list(items)` |
| **Shallow copy** | Tuple of mutable objects; items can still change | Make the items immutable, or deep copy |
| **`__x` is not private** | `obj._Account__x` still works | Mangling avoids subclass clashes; it is not security |
| **Reflection and serializers** | JSON and ORM tools can set private fields | Fine at the boundary; keep the invariants inside constructors and factories that mappers use |
| **Validation only in the constructor** | Valid at birth, corrupted later through a setter | Every mutator re-checks the same rules |
| **Subclass breaks the rules** | A subclass touches `_balance` directly | Make fields private; give subclasses protected *methods*, not protected fields. Or seal the class |
| **Thread safety** | Check-then-act races: two threads both pass the balance check | Encapsulation is not thread safety. Put a lock *inside* the class (see [10](../../10-concurrency-safe-design/README.md)) |
| **`with` on records / `replace` on dataclasses** | A copy can skip a custom setter or validation in some designs | Put validation in `__post_init__` (Python) or the constructor and make members get-only |
| **Mutable default argument** | `def f(items=[])` shares one list across calls | Use `None` and create the list inside |
| **Equality and hashing of mutable objects** | A mutable key changes inside a `dict` or `set` | Use immutable keys, or hash on an immutable id |

---

## 17. Anti-patterns

1. **Public mutable fields.** Every caller is a possible corrupter.
2. **Getter and setter for every field.** A public field in a costume (section 11).
3. **Anemic domain model.** Data in objects, rules in services. The rules get copied.
4. **Leaking collections.** Returning the internal list, dict or set (section 7).
5. **Half-built objects.** `obj = Thing(); obj.init(...)`: the object is invalid between the two lines.
6. **Shared mutable class state.** A class-level list or a `static` field holding per-object data (section 12).
7. **Protected fields in a base class.** Subclasses become a second group of people who can break your invariants.
8. **Over-hiding.** Hiding things nobody needs to protect, then adding twenty accessors. Encapsulation is about *rules*, not about the keyword `private`.
9. **Stored duplicates.** Keeping `total` next to `lines` and updating both by hand. Compute it.
10. **`float` for money.** Drift, and a different answer on every machine.

---

## What you'd say in two minutes
> "Encapsulation means bundling data with the methods that operate on it, and restricting direct access so the object can protect its own rules. The rules are the invariants, for example a balance never goes below zero, and the object enforces them in the constructor and in every method that changes state. So I make fields private, expose read-only state through properties, and give callers named actions like `withdraw` or `ship` instead of setters.
>
> It is related to information hiding, which is the goal of keeping design decisions secret so I can change them later. For example, I store money as integer cents and no caller knows. And it is different from abstraction, which is about giving callers a simple contract.
>
> In Python privacy is a convention, a leading underscore, because the language trusts the developer. Double underscore is name mangling, not security. In C#, `private` is enforced by the compiler. In both I watch for leaks: I never return the internal list, I return a tuple or a read-only view, and I copy on the way in. Where I can, I use immutable types, like a frozen dataclass or a record. And I follow tell-don't-ask: the object does the work, the caller does not pull data out and decide."

---

## One-page cheat sheet
| Topic | Remember |
| :--- | :--- |
| **Definition** | Data + guarding methods in one unit, with controlled access |
| **Goal** | Objects that are valid from construction to the end |
| **Invariant** | A fact always true between method calls; enforce it in the constructor and every mutator |
| **Validate, then mutate** | A failed call must change nothing |
| **Python** | `_x` convention; `__x` mangling (not security); `@property`; `__all__` |
| **C#** | `private` (default), `protected`, `internal`, `public`; `{ get; private set; }`, `init`, `record` |
| **Collections** | Never return the internal one. Snapshot or read-only view. Copy in as well |
| **Immutability** | Frozen dataclass or record. No door to guard |
| **Tell, don't ask** | `acct.withdraw(50)`, not "read balance, decide, write balance" |
| **Demeter** | Do not reach through `a.b.c.d`; ask the nearest friend |
| **Setters** | Prefer named actions. A setter must validate |
| **Class vs instance** | Per-object state in `__init__`; class-level only for constants and helpers |
| **Hide change** | Store the part that may change (cents) behind a stable API |
| **Not the same as** | Abstraction (the simple view) and thread safety (locks) |

```text
Interview opener: "What must always be true about this object, and who is allowed to change it?"
```

---

## 20. Practice

Do the exercises in order. Open the answer only after you have tried.

**Platform problems**

- [Encapsulated Wallet](/practice/code/oop-wallet-encapsulation/) — a wallet that cannot go negative.
- [Class vs Instance Attributes](/practice/code/oop-class-vs-instance-attributes/) — find the shared-state bug.
- [Rectangle Class](/practice/code/oop-rectangle-basics/) — validate width and height.
- [Movie Ticket Counter](/practice/code/oop-movie-ticket-counter/) — a counter that cannot oversell.
- [Bank Account With Overdraft and Freeze](/practice/code/lld-bank-account/) — one door, many rules.

**Concept check:** the [OOP four pillars questions](/practice/interview/oop-four-pillars/) interview set.

**Written exercises**

**Exercise 1.** `Rectangle` has public `width` and `height`. Make it reject zero or negative values, even when they are set after construction.

<details>
<summary>Answer</summary>

```python
class Rectangle:
    def __init__(self, width: float, height: float) -> None:
        self.width = width
        self.height = height

    @property
    def width(self) -> float:
        return self._width

    @width.setter
    def width(self, value: float) -> None:
        if value <= 0:
            raise ValueError("width must be positive")
        self._width = value

    @property
    def height(self) -> float:
        return self._height

    @height.setter
    def height(self, value: float) -> None:
        if value <= 0:
            raise ValueError("height must be positive")
        self._height = value

    @property
    def area(self) -> float:
        return self._width * self._height


r = Rectangle(3, 4)
print(r.area)
r.width = 5
print(r.area)
try:
    r.height = 0
except ValueError as exc:
    print(exc)
```

The constructor assigns through the setters, so the rule exists once. `area` is computed.

</details>

**Exercise 2.** What does this print, and how do you fix it?

```python
class Team:
    def __init__(self, members):
        self._members = members
    def members(self):
        return self._members

names = ["Asha", "Ben"]
t = Team(names)
names.append("Zed")
t.members().remove("Ben")
print(t.members())
```

<details>
<summary>Answer</summary>

It prints `['Asha', 'Zed']`. Two leaks: the constructor kept the caller's list (so `names.append` changed the team), and `members()` returned the real list (so `.remove` changed it). Fix both:

```python
class Team:
    def __init__(self, members):
        self._members = list(members)      # copy in
    def members(self):
        return tuple(self._members)        # copy out

names = ["Asha", "Ben"]
t = Team(names)
names.append("Zed")
print(t.members())                         # ('Asha', 'Ben')
```

</details>

**Exercise 3.** Fix the shared-state bug and explain it in one sentence.

```python
class Student:
    courses = []
    def enroll(self, c):
        self.courses.append(c)
```

<details>
<summary>Answer</summary>

`courses` is a class attribute, so every `Student` shares one list. Create it per instance:

```python
class Student:
    def __init__(self) -> None:
        self._courses: list[str] = []

    def enroll(self, course: str) -> None:
        self._courses.append(course)

    def courses(self) -> tuple[str, ...]:
        return tuple(self._courses)


a, b = Student(), Student()
a.enroll("Math")
print(a.courses(), b.courses())
```

</details>

**Exercise 4.** Rewrite using tell-don't-ask: `if cart.is_closed() == False and cart.item_count() < 10: cart.items.append(x)`.

<details>
<summary>Answer</summary>

Put the rule in the cart and expose one action:

```python
class Cart:
    MAX_ITEMS = 10

    def __init__(self) -> None:
        self._items: list[str] = []
        self._closed = False

    def add(self, item: str) -> None:
        if self._closed:
            raise ValueError("cart is closed")
        if len(self._items) >= self.MAX_ITEMS:
            raise ValueError("cart is full")
        self._items.append(item)


c = Cart()
c.add("pen")
```

Callers no longer need to know *how* "can add" is decided.

</details>

**Exercise 5.** Make `Point(x, y)` immutable, then produce a copy moved 5 to the right.

<details>
<summary>Answer</summary>

```python
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Point:
    x: int
    y: int


p = Point(1, 2)
q = replace(p, x=p.x + 5)
print(p, q)
```

In C#: `public sealed record Point(int X, int Y);` and `var q = p with { X = p.X + 5 };`.

</details>

**Exercise 6.** Predict the output.

```python
class A:
    def __init__(self):
        self.__v = 1
        self._w = 2

a = A()
print(hasattr(a, "__v"), hasattr(a, "_A__v"), hasattr(a, "_w"))
```

<details>
<summary>Answer</summary>

`False True True`. `__v` was renamed to `_A__v`; the plain `__v` does not exist. `_w` is an ordinary attribute with a convention sign on it.

</details>

---

## 21. Mini project: a `Wallet` that cannot be corrupted

**Goal:** Build a `Wallet` that no outside code can push into an illegal state, in Python (and in C# if you can).

**Requirements**

1. `Wallet(owner, opening_cents=0)` raises for an empty owner or a negative opening balance.
2. `balance_cents` is read-only.
3. `deposit(cents)` and `spend(cents)`: amounts must be whole positive integers; `spend` cannot exceed the balance. A failed call changes nothing.
4. A daily limit: `spend` total per `day` cannot exceed `limit_cents` (set in the constructor, default 50000). `spend(cents, day)` takes a day string.
5. `history()` returns a **tuple** of immutable entries (frozen dataclass: kind, cents, day). It cannot be used to change the wallet.
6. `freeze()` / `unfreeze()`: while frozen, `spend` and `deposit` raise `WalletFrozen`.
7. Invariant: `balance_cents == sum of deposits - sum of spends`, always.

**Acceptance tests (write these first)**

```python
w = Wallet("Asha", 1000)
w.deposit(500)
w.spend(300, "mon")
assert w.balance_cents == 1200
for bad in (0, -5, 2.5, True):
    for op in (w.deposit, lambda c: w.spend(c, "mon")):
        try:
            op(bad)
            raise SystemExit("accepted a bad amount")
        except ValueError:
            pass
assert w.balance_cents == 1200
h = w.history()
assert isinstance(h, tuple) and len(h) == 3
w.freeze()
try:
    w.deposit(1)
    raise SystemExit("frozen wallet accepted a deposit")
except WalletFrozen:
    pass
```

**Stretch goals**

- Add a lock so two threads cannot overspend.
- Store money as a `Money` value object.
- Write a test that proves `history()` cannot change the wallet.
- Compare your solution with the platform problem [Encapsulated Wallet](/practice/code/oop-wallet-encapsulation/).

**Self-review checklist:** no public mutable field; no setter; every mutator validates before it changes anything; no method returns an internal collection; the invariant is stated in a comment at the top of the class.

---

## 22. Interview questions

<details>
<summary><strong>1. What is encapsulation? [BASIC]</strong></summary>

Bundling data and the methods that act on it into one class, and restricting direct access to the data so the object can enforce its own rules. The aim is that an object is always in a valid state. Callers use a small public interface; the representation stays hidden.

</details>

<details>
<summary><strong>2. Encapsulation versus abstraction versus information hiding? [BASIC]</strong></summary>

Encapsulation is the mechanism: data and methods together, with guarded access. Information hiding is the goal: keep the decisions that may change secret. Abstraction is the view: expose a simple contract of *what* the thing does and hide *how*. A class can encapsulate well and still abstract badly, for example private fields but method names that expose the database schema.

</details>

<details>
<summary><strong>3. Are getters and setters encapsulation? [BASIC]</strong></summary>

Not by themselves. A setter that accepts anything is a public field with extra typing. Real encapsulation exposes behavior that preserves invariants (`withdraw`, `ship`) and read-only state. Setters should be rare, and when they exist they must validate.

</details>

<details>
<summary><strong>4. How does Python do "private"? [BASIC]</strong></summary>

By convention. A single underscore means "internal, do not touch". A double underscore triggers name mangling (`__x` becomes `_Class__x`), which avoids accidental clashes in subclasses but is not security. Python trusts the developer; reviewers and linters enforce the convention. `@property` gives controlled access.

</details>

<details>
<summary><strong>5. Why does a private list with a getter still leak? [TRICKY]</strong></summary>

Because the getter returns a reference to the same list. The caller holds an alias and can add, remove or clear items, bypassing every rule. Fix it by returning a copy (a tuple in Python, `ToArray()` in C#) or a read-only view (`AsReadOnly()`, `MappingProxyType`). Also copy collections passed *into* the constructor.

</details>

<details>
<summary><strong>6. Snapshot or live read-only view? [SCENARIO]</strong></summary>

A snapshot is safe to keep and to iterate while the owner changes, at O(n) cost per call. A live view is O(1) but shows later changes, and enumerating it during a change may fail. I choose deliberately and document which. Under concurrency I prefer a snapshot taken under the object's lock.

</details>

<details>
<summary><strong>7. When would you make a class immutable? [SCENARIO]</strong></summary>

When the object is a *value*: money, coordinates, dates, ids, ledger entries, configuration. Immutability removes the need for a door: no change, no corruption, safe sharing, safe use as dictionary keys, and no locking. I use a frozen dataclass in Python and a `record` or `init`-only properties in C#. Things with a real lifecycle (an order) stay mutable behind named methods, but their parts are immutable.

</details>

<details>
<summary><strong>8. Does encapsulation make a class thread safe? [TRICKY]</strong></summary>

No. It protects against *invalid* state, not against *concurrent* access. Two threads can both pass a balance check before either subtracts. Thread safety needs a lock, an atomic operation or immutability, placed inside the class so callers cannot forget it. Encapsulation makes this possible because there is one place to put the lock.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Worked Example: A Cart That Closes at Checkout](/practice/code/enc-cart-checkout-closes/):** immutable lines, a computed total, a history nobody can edit and a cart that locks after checkout.
- **[Mini-Project: A Wallet With a Daily Limit and a Freeze](/practice/code/enc-wallet-daily-limit/):** validated amounts, a limit per day, freeze, immutable history and an invariant that always holds.
- **[Interview Q&A: A Batch That Applies Fully or Not at All](/practice/code/enc-atomic-batch/):** validate a whole list of operations on the side before changing anything.

More practice on the same ideas:

- **[Shopping Cart](/practice/code/shopping-cart/):** lines, totals and removal.
- **[Shopping Cart Class](/practice/code/lld-shopping-cart/):** a cart class with rules.
- **[Order with Lines](/practice/code/order-with-lines/):** lines owned by an order.
- **[Bank Account With Overdraft and Freeze](/practice/code/lld-bank-account/):** another guarded object.

For more practice, take the full quiz set [OOP pillar 1: worked cart and interview prep](/practice/quiz/oop-encapsulation-worked-cart/) (16 questions).

## Quiz

1. **Why does the worked `Cart` store money as integer cents and compute `total_cents` on demand?**
   <details><summary>Show Answer</summary>Integer cents avoid binary float rounding errors, and computing `total_cents` from `_lines` prevents a stored total from ever drifting out of sync.</details>
2. **Why should `CartLine` be immutable (`@dataclass(frozen=True)`) when returned in `cart.lines()`?**
   <details><summary>Show Answer</summary>Even if you return a new tuple/list, mutable `CartLine` objects inside it could still be edited by callers; freezing `CartLine` closes that leak.</details>
3. **What edge cases do interviewers commonly test on `Cart` and `Wallet`?**
   <details><summary>Show Answer</summary>Zero/negative amounts, `bool` passed as `int`, removing more than exists, self-transfer (`self is other`), and mutating returned collections.</details>
4. **What must be true after a failed `withdraw()` or `add_item()` call?**
   <details><summary>Show Answer</summary>The object's state and history must be 100% unchanged because validation runs before any mutation.</details>
5. **In what order should you present an encapsulated design in an interview?**
   <details><summary>Show Answer</summary>1) State the **invariants**, 2) show the **constructor and mutating methods** that guard them, and 3) explain **what is exposed** safely.</details>
6. **Does encapsulation alone make `Wallet` thread-safe?**
   <details><summary>Show Answer</summary>No. Encapsulation protects invariants in single-threaded execution; concurrent threads still need locks or atomic check-and-debit.</details>

For more practice, take the full quiz set [LLD: Worked Cart, Wallet Mini-Project & Interview Q&A](/practice/quiz/lld-core-29-04-worked-cart-prep/) (16 questions).

> [!cheatsheet] Worked Cart & Encapsulation Interview Prep — Master Cheat Sheet
> ### 1. Worked Cart & Wallet Invariants
> - **Money & Quantities:** Store integer cents; require `qty >= 1` and `price_cents >= 0`; reject `bool` disguised as `int`.
> - **Derived Totals:** Compute `total_cents` from `_lines`—never store a duplicate cached total.
> - **Atomic Failures:** Validate before mutating so rejected calls leave balances and lines untouched.
>
> ### 2. Boundary & Edge-Case Defense
> - **Copy In & Out:** Copy mutable inputs; return `tuple(...)` of frozen value objects (`CartLine`).
> - **Edge Cases:** Handle zero/negative amounts, removing missing SKUs, over-removal, and `self is other` transfers.
> - **Concurrency Note:** Encapsulation != thread safety; mention locks when asked about concurrent debits.
>
> ### 3. Interview Walkthrough Checklist
> - [ ] Lead by stating the class invariants out loud
> - [ ] Show how `__init__` and mutators enforce every invariant ("one door")
> - [ ] Explain how internal representation (cents, `_lines`) is hidden behind read-only properties
> - [ ] Call out edge cases (`bool`, `float`, self-transfer, returned-list mutation) proactively

## Check yourself

> [!check]
> - I can build a cart whose lines are immutable and whose total is computed
> - I can make every method validate before it changes anything
> - I can name the edge cases interviewers push on, such as leaky getters and shallow copies
> - I can list the common encapsulation anti-patterns and their fixes
> - I can give a clear two-minute answer to "explain encapsulation"

## Go deeper on the site

- [29.3 · Tell, Don't Ask & Hiding Representation](../03-tell-dont-ask-and-hiding-representation/README.md): the previous lecture
- [30 · OOP Pillar 2: Abstraction](../../30-oop-pillar-2-abstraction/README.md): the next lecture
- [Class vs Instance Attributes (practice)](/practice/code/oop-class-vs-instance-attributes/)
- [Track 29 overview](../README.md)

## Further reading

- [Python Data Model](https://docs.python.org/3/reference/datamodel.html) — attribute access, descriptors and `__slots__`
- [Python tutorial: Private Variables](https://docs.python.org/3/tutorial/classes.html#private-variables) — the underscore convention and name mangling
- [Python `property`](https://docs.python.org/3/library/functions.html#property) — getters, setters and read-only properties
- [Python `dataclasses`](https://docs.python.org/3/library/dataclasses.html) — `frozen=True` and `replace`
- [C# properties](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/properties) — `get`, `set`, `init`
- [C# access modifiers](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/access-modifiers)
- [C# records](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/record)
- [Martin Fowler: TellDontAsk](https://martinfowler.com/bliki/TellDontAsk.html)
- [Martin Fowler: AnemicDomainModel](https://martinfowler.com/bliki/AnemicDomainModel.html)

## Summary

- **Design around invariants:** State what must always hold (`qty >= 1`, `balance >= 0`, integer cents) and enforce it in `__init__` and every mutator.
- **Compute derived state:** Calculate `total_cents` from `_lines` on demand so cached totals can never go stale.
- **Close every leak:** Return tuples of frozen value objects (`CartLine`) and reject invalid inputs (`<= 0`, `bool`, self-transfer) before mutating.
- **Structure your interview answer:** Present invariants first, guarding methods second, and read-only exposure + concurrency caveats third.

## Next

**[30 · OOP Pillar 2: Abstraction](../../30-oop-pillar-2-abstraction/README.md)**: now that your objects guard themselves, learn how to give callers a simple contract and hide the details.
