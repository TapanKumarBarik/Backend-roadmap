> **Track:** [29 · OOP Pillar 1: Encapsulation](../README.md) · **Part 2 of 4**

# 29.2 · Properties, Defensive Copies & Immutability

> [!TIP]
> **The Golden Rule:** Never return a mutable internal `list` or `dict` directly from a getter—return a **defensive copy** (`tuple` / `IReadOnlyList<T>`) or make value objects **immutable** (`@dataclass(frozen=True)` / C# `record`).

> [!sixty]
> 1. Returning an internal list lets callers change it behind your back.
> 2. Return a **tuple** (read-only view) or a **copy** so changes cannot reach the object.
> 3. Take a copy of mutable arguments you store, too.
> 4. A `frozen=True` dataclass cannot be changed after creation.
> 5. Immutable values are safe to share and to use as dict keys.

---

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

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Immutable Options Object with Copy-With-Change](/practice/code/immutable-client-options/):** change by copying.
- **[Order with Lines](/practice/code/order-with-lines/):** expose lines without exposing the list.
- **[Money Value Object](/practice/code/money-value-object/):** an immutable value.
- **[Time Interval](/practice/code/lld-time-interval/):** a small immutable record.

For more practice, take the full quiz set [OOP pillar 1: properties, defensive copies and immutability](/practice/quiz/oop-encapsulation-properties-copies-immutability/) (16 questions).

---

**Next:** [29.3 · Tell, Don't Ask & Hiding Representation](../03-tell-dont-ask-and-hiding-representation/README.md)
