> **Track:** [29 · OOP Pillar 1: Encapsulation](../README.md) · **Part 2 of 4**

# 29.2 · Properties, Defensive Copies & Immutability

<!-- hero: lld -->
**Low-Level Design · Lecture 29.2 · 30 minutes** · Prerequisites: [29.1 · Invariants & Access Control (Python vs. C#)](../01-invariants-and-access-control/README.md).

> [!sixty]
> 1. Returning an internal list lets callers change it behind your back.
> 2. Return a **tuple** (read-only view) or a **copy** so changes cannot reach the object.
> 3. Take a copy of mutable arguments you store, too.
> 4. A `frozen=True` dataclass cannot be changed after creation.
> 5. Immutable values are safe to share and to use as dict keys.

> [!TIP]
> **Study pack** · [Encapsulation · shared guide · PDF](/notes/lld-study-pack/oop-01-encapsulation.pdf)

## Roadmap

A private field is not enough if a getter hands out the list inside it. This lecture covers the three tools that close those leaks: properties that validate, copies (or read-only views) on the way in and out, and immutable values that cannot change at all.

After this lecture you will be able to:

- write a property with a validating setter and a read-only property
- derive a value instead of storing a second copy
- spot a getter that leaks an internal list or dict
- return a tuple or a defensive copy, and copy mutable arguments too
- choose a frozen dataclass for a small value object

> [!key] **Never hand out the inside.** Return a copy or a read-only view, copy mutable arguments you keep, and make small values immutable.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Take any class of yours with a getter that returns a list. Append to the result from outside and see whether the object changed.

## A puzzle: the list that anyone could edit

One class returns its internal list, another returns a tuple and a copy. A frozen dataclass is also tried. What does each show?

```python
from dataclasses import dataclass


class Leaky:
    def __init__(self):
        self._items = ["a"]

    def items(self):
        return self._items                 # hands out the internal list


class Safe:
    def __init__(self):
        self._items = ["a"]

    def items(self):
        return tuple(self._items)          # an immutable view

    def items_copy(self):
        return list(self._items)           # a defensive copy


l, s = Leaky(), Safe()
l.items().append("hacked")
print(l.items())
copy = s.items_copy()
copy.append("hacked")
print(s.items(), copy)


@dataclass(frozen=True)
class Point:
    x: int
    y: int


p = Point(1, 2)
try:
    p.x = 9
except Exception as e:
    print(type(e).__name__)
print(Point(1, 2) == p, p)
```

<details>
<summary>Answer</summary>

```text
['a', 'hacked']
('a',) ['a', 'hacked']
FrozenInstanceError
True Point(x=1, y=2)
```

The leaky class returned its own list, so appending to the result changed the object (`['a', 'hacked']`). The safe class returns a tuple (`('a',)`) and a separate copy, so editing the copy leaves the original untouched. The frozen dataclass refuses assignment (`FrozenInstanceError`) while still comparing equal by value.

</details>

## 6. Properties: controlled access with validation

```mermaid
flowchart TD
    SET["t.celsius = -300"] --> PROP["@celsius.setter"]
    PROP -->|"< -273.15"| ERR["Raises ValueError (Invariant Safe)"]
    PROP -->|">= -273.15"| STORE["Stores _celsius"]
```

A **property** looks like a field to the caller but runs code underneath. It is the tool that lets you start simple and add rules later **without changing a single caller**.

````carousel
```python
class Temperature:
    ABSOLUTE_ZERO_C = -273.15

    def __init__(self, celsius: float) -> None:
        self.celsius = celsius          # goes through the setter, so it is validated

    @property
    def celsius(self) -> float:
        return self._celsius

    @celsius.setter
    def celsius(self, value: float) -> None:
        if value < self.ABSOLUTE_ZERO_C:
            raise ValueError("below absolute zero")
        self._celsius = float(value)

    @property
    def fahrenheit(self) -> float:      # computed, read-only: no setter
        return self._celsius * 9 / 5 + 32


t = Temperature(25)
print(t.celsius, t.fahrenheit)
t.celsius = 100
print(t.fahrenheit)
for bad in (-300,):
    try:
        t.celsius = bad
    except ValueError as exc:
        print("rejected:", exc)
try:
    t.fahrenheit = 50
except AttributeError:
    print("fahrenheit is read-only")
```

<!-- slide -->

```csharp
using System;

public sealed class Temperature
{
    public const double AbsoluteZeroC = -273.15;
    private double _celsius;

    public Temperature(double celsius) => Celsius = celsius;   // validated via the setter

    public double Celsius
    {
        get => _celsius;
        set
        {
            if (value < AbsoluteZeroC)
                throw new ArgumentOutOfRangeException(nameof(value), "below absolute zero");
            _celsius = value;
        }
    }

    public double Fahrenheit => _celsius * 9 / 5 + 32;         // computed, get-only
}

public static class Program
{
    public static void Main()
    {
        var t = new Temperature(25);
        Console.WriteLine($"{t.Celsius} {t.Fahrenheit}");
        t.Celsius = 100;
        Console.WriteLine(t.Fahrenheit);
        try { t.Celsius = -300; }
        catch (ArgumentOutOfRangeException ex) { Console.WriteLine("rejected: " + ex.ParamName); }
    }
}
```
````

Notice three things:

1. The constructor assigns through the **setter**, so the rule lives in one place.
2. `fahrenheit` is **derived**, so it cannot go out of sync with `celsius`. No stored copy means no inconsistency.
3. The caller writes `t.celsius = 100` in both the "plain field" and the "validated" version. You can upgrade later.

### C# property flavours

| Syntax | Meaning | Use for |
| :--- | :--- | :--- |
| `{ get; }` | Set only in the constructor | Values fixed for the object's life |
| `{ get; private set; }` | Callers read; only the class writes | State the class manages itself |
| `{ get; init; }` | Set in the constructor or an object initializer, then frozen | Immutable data objects |
| `{ get; set; }` | Anyone reads and writes | **Rarely**. This is a public field with extra syntax |
| `required` modifier | Caller must set it at creation | Forcing valid construction with `init` |

Python equivalents: a read-only `@property` (no setter), a validating setter (above), and `@dataclass(frozen=True)` for init-only data.

> **Rule:** do not add a setter just because the language makes it easy. Ask whether callers truly need to set the value freely. Often the right answer is a **method with a meaningful name** (`rename`, `withdraw`, `ship`) and no setter.

---

## 7. Read-only views and defensive copies

This is the leak that catches the most people. The class has a private list and a getter. It *looks* safe.

```python
class Playlist:
    def __init__(self) -> None:
        self._songs: list[str] = []

    def add(self, song: str) -> None:
        if not song:
            raise ValueError("song required")
        self._songs.append(song)

    def songs(self):                 # BUG: returns the internal list itself
        return self._songs


p = Playlist()
p.add("Alpha")
leaked = p.songs()
leaked.append("")                    # the rule in add() is bypassed
leaked.clear()                       # the data is wiped
print(len(p.songs()))
```

Output:

```text
0
```

This is **aliasing**. `leaked` and `p._songs` are two names for **one** list in memory. Making the field private did nothing, because the getter handed out the key.

**Fix: never return the internal mutable object.** Return a copy, or a read-only view.

````carousel
```python
class Playlist:
    def __init__(self) -> None:
        self._songs: list[str] = []

    def add(self, song: str) -> None:
        if not song:
            raise ValueError("song required")
        self._songs.append(song)

    def songs(self) -> tuple[str, ...]:
        return tuple(self._songs)       # a snapshot: a new, immutable tuple


p = Playlist()
p.add("Alpha")
snapshot = p.songs()
try:
    snapshot.append("x")                # tuples have no append
except AttributeError:
    print("cannot change the snapshot")
p.add("Beta")
print(snapshot)                         # still the old content
print(p.songs())
```

<!-- slide -->

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public sealed class Playlist
{
    private readonly List<string> _songs = new();

    public void Add(string song)
    {
        if (string.IsNullOrWhiteSpace(song)) throw new ArgumentException("song required");
        _songs.Add(song);
    }

    // Live read-only view: cheap, but it reflects later changes.
    public IReadOnlyList<string> Songs => _songs.AsReadOnly();

    // Snapshot: safe to keep, costs a copy.
    public string[] Snapshot() => _songs.ToArray();
}
```
````

### Snapshot or live view?

A **snapshot** (`tuple(x)`, `ToArray()`) is safe to keep and costs O(n) per call. A **live read-only view** (`AsReadOnly()`, `MappingProxyType`) is O(1) but shows later changes. Choose on purpose and say which.

**Two traps**

- **Shallow copies.** A tuple of *mutable* objects protects the list, not the objects inside it. If the items can change, make them immutable too (next section), or copy them as well.
- **Returning `List<T>` typed as `IReadOnlyList<T>`.** In C#, a caller can cast it back to `List<T>`. `AsReadOnly()` wraps the list, so the cast fails. Prefer the wrapper or a snapshot.

The same rule applies on the way **in**. If a constructor takes a list, copy it: `self._items = list(items)`. Otherwise the caller keeps a second key to your private data.

---

## 8. Immutability: the strongest encapsulation

An **immutable** object cannot change after it is built. There is no door to guard, because there is no change. If you can make a class immutable, do it: you get thread safety, safe sharing and simple reasoning for free.

````carousel
```python
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Money:
    cents: int
    currency: str = "INR"

    def __post_init__(self) -> None:
        if self.cents < 0:
            raise ValueError("money cannot be negative")

    def plus(self, other: "Money") -> "Money":
        if other.currency != self.currency:
            raise ValueError("currency mismatch")
        return Money(self.cents + other.cents, self.currency)


a = Money(500)
b = a.plus(Money(250))               # a new object; a is untouched
print(a.cents, b.cents)
print(replace(a, currency="USD"))
try:
    a.cents = 1
except Exception as exc:
    print(type(exc).__name__)
```

<!-- slide -->

```csharp
using System;

public sealed record Money
{
    public long Cents { get; }
    public string Currency { get; }

    public Money(long cents, string currency = "INR")
    {
        if (cents < 0) throw new ArgumentOutOfRangeException(nameof(cents));
        Cents = cents;
        Currency = currency;
    }

    public Money Plus(Money other)
    {
        if (other.Currency != Currency) throw new InvalidOperationException("currency mismatch");
        return new Money(Cents + other.Cents, Currency);
    }
}
```
````

Output of the Python side:

```text
500 750
Money(cents=500, currency='USD')
FrozenInstanceError
```

Good candidates for immutability: money, dates, coordinates, ids, ledger entries, configuration. Poor candidates: things with a life story that really change (an order moving to "shipped"). For those, use encapsulated mutation with a validated door, and keep their *parts* immutable.

```mermaid
sequenceDiagram
    autonumber
    actor Caller
    participant Obj as Team (private _members)
    Caller->>Obj: members()
    Obj-->>Caller: Returns tuple(self._members) (Defensive Copy)
    Note over Caller: Caller cannot mutate Obj._members!
```

---

## Practice Exercises

1. **What is the Aliasing Bug?**
   <details><summary>Show Answer</summary>Returning a direct reference to an internal mutable `list`/`dict` lets the caller call `.append()` or `.clear()` and bypass all class validation.</details>
2. **Why store `Temperature` with a validated `@property` setter instead of a raw public attribute?**
   <details><summary>Show Answer</summary>Callers keep using `t.celsius = 100` syntax while the setter enforces `>= -273.15` on every write.</details>
3. **When should you choose `@dataclass(frozen=True)` / C# `record` over a mutable class?**
   <details><summary>Show Answer</summary>For small value objects like `Money`, `DateRange`, `Coordinate`, or `OrderId` where equality is by value and instances should never change after creation.</details>


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Properties: A Thermostat That Validates and Derives](/practice/code/prop-thermostat/):** a validating setter used by the constructor, a read-only value and computed values.
- **[Defensive Copies: A Roster That Owns Its Members](/practice/code/copy-defensive-roster/):** copy nested dicts and lists on the way in and on the way out.
- **[Immutability: A Settings Mapping That Changes by Copying](/practice/code/immut-settings-mapping/):** a read-only mapping with equality, a hash, and `with_value` / `without`.

More practice on the same ideas:

- **[Immutable Options Object with Copy-With-Change](/practice/code/immutable-client-options/):** change by copying.
- **[Order with Lines](/practice/code/order-with-lines/):** expose lines without exposing the list.
- **[Money Value Object](/practice/code/money-value-object/):** an immutable value.
- **[Time Interval](/practice/code/lld-time-interval/):** a small immutable record.

For more practice, take the full quiz set [OOP pillar 1: properties, defensive copies and immutability](/practice/quiz/oop-encapsulation-properties-copies-immutability/) (16 questions).

## What you'd say in two minutes

> "A property looks like a field but runs code, so I can validate on every write and later add rules without changing callers. The classic leak is a getter that returns the internal list: the caller can change it behind my back. So I return a tuple or a copy, and I copy mutable arguments when I store them. For small values like money or a date range I use a frozen dataclass, so an instance can never change and is safe to share and to use as a dict key."

## One-page cheat sheet

```text
@property            reads like a field, runs code; no setter = read-only
Validating setter    check, then store; the constructor should assign through it too
Derived value        compute it from the stored fields; never store a second copy
Getter leak          return self._items  ->  caller can append behind your back
Fix                  return tuple(self._items) | list(self._items) | a read-only view
Copy in too          self._items = list(items), not the caller's list
Nested data          copy.deepcopy when items hold lists or dicts
Immutable value      @dataclass(frozen=True) | C# record; equal by value, safe as a key
Change by copying    dataclasses.replace(obj, field=new) returns a new object
```

## Quiz

1. **Why is `return self._items` a bug when `_items` is a list?**
   <details><summary>Show Answer</summary>It leaks a reference to the internal list, allowing callers to `append`, `pop`, or `clear` it without going through your class methods.</details>
2. **Why must you also copy mutable arguments passed *into* `__init__`?**
   <details><summary>Show Answer</summary>Because the caller still holds a reference to the list they passed in and could mutate it later, corrupting your object's state.</details>
3. **When is a shallow copy (`list(self._items)`) not enough?**
   <details><summary>Show Answer</summary>When the items inside the list are themselves mutable (such as dicts or nested lists); use `copy.deepcopy()` or immutable elements.</details>
4. **Why should `__init__` assign `self.x = x` when a validating `@x.setter` exists?**
   <details><summary>Show Answer</summary>So construction and later updates share one validation path and cannot drift out of sync.</details>
5. **Why should derived values (like `total`) be computed rather than stored?**
   <details><summary>Show Answer</summary>Storing a second copy risks stale data if any mutator forgets to update it; computing it via `@property` keeps it always accurate.</details>
6. **How do you "update" a `@dataclass(frozen=True)` value object?**
   <details><summary>Show Answer</summary>You do not mutate it; you create a new instance with `dataclasses.replace(obj, field=new_value)` (like C#'s `with` expression).</details>

For more practice, take the full quiz set [LLD: Properties, Defensive Copies & Immutability](/practice/quiz/lld-core-29-02-properties-immutability/) (16 questions).

> [!cheatsheet] Properties, Defensive Copies & Immutability — Master Cheat Sheet
> ### 1. Properties & Derived Values
> - **Read-Only Property:** `@property` without a setter exposes state safely.
> - **Validating Setter:** Route `__init__` through `self.prop = val` so validation lives in one place.
> - **Derived Data:** Compute totals/counts from source fields instead of storing duplicate state that can drift.
>
> ### 2. Defensive Copying (In & Out)
> - **Copy In:** `self._items = list(items)` so caller mutations to the input list do not affect you.
> - **Copy Out:** Return `tuple(self._items)` or a copy—never return `self._items` directly.
> - **Nested Mutables:** Use `copy.deepcopy()` or store immutable elements when items are mutable.
>
> ### 3. Immutability Checklist
> - [ ] Use `@dataclass(frozen=True)` (Python) or `record` (C#) for small value objects
> - [ ] Store `tuple` rather than `list` inside frozen dataclasses
> - [ ] Use `dataclasses.replace(obj, ...)` to return updated copies
> - [ ] Distinguish clearly between a point-in-time snapshot and a live read-only view

## Check yourself

> [!check]
> - I can write a property with a validating setter and a read-only property
> - I can derive a value instead of storing a second copy
> - I can spot a getter that leaks an internal list or dict
> - I can return a tuple or a defensive copy, and copy mutable arguments too
> - I can choose a frozen dataclass for a small value object

## Go deeper on the site

- [29.1 · Invariants & Access Control (Python vs. C#)](../01-invariants-and-access-control/README.md): the previous lecture
- [29.3 · Tell, Don't Ask & Hiding Representation](../03-tell-dont-ask-and-hiding-representation/README.md): the next lecture
- [Track 29 overview](../README.md)

## Further reading

- [Python docs: `property`](https://docs.python.org/3/library/functions.html#property)
- [Python docs: `dataclasses` (frozen instances)](https://docs.python.org/3/library/dataclasses.html#frozen-instances)
- [Python docs: `copy` (shallow and deep copy)](https://docs.python.org/3/library/copy.html)
- [Real Python: Python property()](https://realpython.com/python-property/)
- [Microsoft Learn: Records in C#](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/record)
- [Microsoft Learn: ReadOnlyCollection and read-only views](https://learn.microsoft.com/en-us/dotnet/api/system.collections.objectmodel.readonlycollection-1)

## Summary

- **Properties guard access without breaking callers:** Use `@property` for read-only views, validating setters, and computed derived values.
- **Defend both boundaries:** Copy mutable collections on the way into `__init__` and return tuples or copies on the way out.
- **Avoid stale derived state:** Compute totals and summaries from the source data rather than storing a second copy.
- **Immutability eliminates mutating doors:** `@dataclass(frozen=True)` and C# `record` types are valid from construction and safe as dict keys.

## Next

**[29.3 · Tell, Don't Ask & Hiding Representation](../03-tell-dont-ask-and-hiding-representation/README.md)**: tell objects what to do instead of asking for their data, and hide how it is stored.
