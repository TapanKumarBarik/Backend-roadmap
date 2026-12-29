> **Track:** [24 · OOP Interview Questions](../README.md) · **Part 8 of 11**

# 24.8 · Value vs Reference, Equality and Immutability

<!-- hero: lld -->
**Low-Level Design · Lecture 24.8 · 25 minutes** · Prerequisites: [24.7 · Static Members, Static Classes, and When Static Is a Smell](../07-static-members-and-static-classes/README.md).

> [!sixty]
> 1. **Reference equality** asks "same object?"; **value equality** asks "same contents?".
> 2. Override `__eq__` and `__hash__` together (C#: `Equals` and `GetHashCode`). Equal objects must have equal hashes.
> 3. Python sets `__hash__` to None when you define `__eq__` alone, so the object becomes unhashable.
> 4. A mutable hash key can get lost in a dict or set; make value objects immutable.
> 5. A frozen dataclass (or C# record) gives you value equality, hashing and immutability.

> [!TIP]
> **Study pack** · [Case 24.08 · A key that moves · PDF](/notes/lld-study-pack/lld-object-design-interviews.pdf)

## Roadmap

"Is `a == b` the same as `a is b`?" starts a chain: equality, hashing, dictionary keys and immutability. The failure you are being tested for is a **lost key**: an object changes after it went into a set and the set can no longer find it. The cure is a small immutable value object.

After this lecture you will be able to:

- say the difference between "same object" and "same contents"
- override `__eq__` and `__hash__` together (and `Equals` with `GetHashCode` in C#)
- explain why Python makes a class unhashable when you only define `__eq__`
- show how a mutable hash key gets lost in a set
- build a value object with a frozen dataclass or a C# record

> [!key] **If two objects are equal, their hashes must be equal, and a hash key must not change.** Make value objects immutable.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Point` as a frozen value object and `Account` as an entity with an id, and mark how each is compared.


## A puzzle: the point that was equal to itself only

Two `Point(1, 2)` objects are compared. Then a class defines `__eq__` and goes into a set. Then a frozen dataclass is tried. What happens each time?

```python
from dataclasses import dataclass


class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y


print(Point(1, 2) == Point(1, 2))     # identity, not value


class Pt:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __eq__(self, other):
        return (self.x, self.y) == (other.x, other.y)


print(Pt(1, 2) == Pt(1, 2))
try:
    {Pt(1, 2)}
except TypeError as e:
    print("unhashable:", e)


@dataclass(frozen=True)
class P:
    x: int
    y: int


print(P(1, 2) == P(1, 2), len({P(1, 2), P(1, 2)}))
try:
    P(1, 2).x = 5
except Exception as e:
    print(type(e).__name__)
```

<details>
<summary>Answer</summary>

```text
False
True
unhashable: unhashable type: 'Pt'
True 1
FrozenInstanceError
```

A plain class compares by **identity**, so two equal-looking points are `False`. Defining `__eq__` gives value equality, but Python then removes `__hash__`, so `{Pt(1, 2)}` raises `TypeError: unhashable`. A `frozen=True` dataclass writes `__eq__` and `__hash__` for you (the set keeps one element) and rejects assignment with `FrozenInstanceError`, which is exactly the value-object shape.

</details>

---

## 1. Why This Matters: The Interview Trap

Few interview questions uncover the difference between surface-level coders and senior engineers like equality contracts and memory semantics:
> *"Why did my `HashSet.Contains()` return `false` right after I inserted an identical object?"*  
> *"What is the danger of passing `def append_item(item, items=[])` in Python?"*  
> *"When should you choose a `struct` over a `class` in C#?"*

### The Junior Answer
- *"A struct is stored on the stack and a class is stored on the heap. You use structs when you want small things.*
- *If you override `Equals`, you override `GetHashCode` just because the compiler gives you a warning if you don't.*
- *In Python, `is` checks if things are the same and `==` checks values. Default arguments just give default values when nothing is passed."*

These answers overlook the underlying mechanics:
1. Structs are not always on the stack; when embedded in a class, they live on the managed heap. The true distinction is **copy-by-value vs. copy-by-reference semantics**.
2. Failing to override `GetHashCode` breaks the **hash table bucket invariant**: equal objects land in different hash buckets, rendering hash lookups non-functional.
3. Python evaluates default arguments **once at definition time**, binding mutable references permanently to the function's closure.

### The Senior Answer
- *"In C#, value types (`struct`) exhibit value semantics: assignment and argument passing perform bitwise copies. Reference types (`class`) allocate on the managed heap, with variable bindings passing 8-byte reference pointers. Equality represents two distinct operations: reference identity (same memory address) versus structural equivalence (matching values).*
- *The hash contract mandates that $a == b \implies \text{hash}(a) == \text{hash}(b)$. If two objects evaluate as equal but produce differing hash codes, hash-based collections (`HashSet<T>`, `Dictionary<TKey, TValue>`) route lookups to the wrong bucket.*
- *In Python, all variables are pointers to heap objects. `is` checks memory address identity via `id(a) == id(b)`, while `==` invokes `__eq__`. Mutable default arguments are evaluated once during module compilation, binding a single shared instance across every future invocation unless protected by a `None` sentinel."*

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Breaks)

An engineer models `Money(Amount, Currency)` as a mutable `class` and overrides `Equals()` without overriding `GetHashCode()`. They insert `new Money(100, "USD")` into a `HashSet<Money>`. Later, looking up an identical `new Money(100, "USD")` returns `false` because the default hash code uses memory address identity, routing the lookup to the wrong bucket. Worse, another function mutates `price.Amount = 200` *after* inserting it into a dictionary—now the key sits in the bucket for `100` while its value says `200`, making it permanently unreachable (a silent memory leak and data corruption).

### Real-World Analogy

Think of a **Library Book with an Erasable Cover vs. a Sealed Dollar Bill**:
- **A mutable hash key** is like filing a book under `"M"` for `"Money: $100"` and then erasing the title on the cover to `"$200"` without moving the book. A librarian searching for `"$200"` checks the `"2"` shelf and swears the book does not exist, while the book sits orphaned on the `"M"` shelf forever.
- **An immutable Value Object** is like a sealed `$100` bill. You never erase `100` and write `200` on the same paper; you exchange it for a new bill, and any two `$100` bills are equal by value regardless of serial number.

### Visual Problem -> Solution Diagram

**Before: Mutable Key and Broken Hash**

```mermaid
flowchart TD
    BInsert["Insert Money(100) into Bucket 2"] --> BMutate["Mutate price.Amount = 200 in-place"]
    BMutate --> BLookup["Lookup Money(200) checks Bucket 3"]
    BLookup --> BFail["Not Found: Orphaned Entry in Bucket 2"]
```

**After: Immutable Value Object**

```mermaid
flowchart TD
    AObj["Money(100, USD) (Frozen / Record)"] --> AHash["Consistent Value Hash -> Bucket 2"]
    AObj -->|"Non-destructive update (with / replace)"| ANew["New Money(200, USD) -> Bucket 3"]
    AHash --> AFound["Lookup Always Succeeds"]
```

### Where It Is Used & Progressive Buildup

| Ecosystem / Context | Real-World Usage |
| :--- | :--- |
| **.NET** | `record class`, `readonly record struct`, `HashCode.Combine()`, `with` non-destructive mutation |
| **Python** | `@dataclass(frozen=True)`, `NamedTuple`, `dataclasses.replace()`, `None` sentinel for default args |
| **Go** | Comparable value structs as `map` keys, value vs pointer receivers |
| **TypeScript** | `Readonly<T>`, value-object `equals()` methods, immutable state updates in Redux/Zustand |
| **LLD Interviews** | Splitwise `Money` / `Currency`, Chess `Position(row, col)`, RateLimiter `WindowKey`, Cache keys |

**3-Step Progressive Buildup:**
1. **Step 1 (Simple):** Separate reference identity (`is` / `ReferenceEquals`) from structural value equality (`==` / `Equals`).
2. **Step 2 (Growing):** Enforce the hash contract ($a == b \implies \text{hash}(a) == \text{hash}(b)$) and keep all hash-contributing fields immutable.
3. **Step 3 (Production):** Use language-native immutable value types (`record`, `readonly record struct`, `@dataclass(frozen=True)`) with non-destructive copies (`with` / `replace`) for thread-safe sharing and reliable hash collections.

---

## 2. Visual Mental Model / Taxonomic Comparison

### Memory Layout: Stack vs. Managed Heap in C#

**Value Types on the Stack**

```mermaid
flowchart TD
    P1["Stack: PointStruct p1 [X=10, Y=20]"]
    P2["Stack: PointStruct p2 [X=10, Y=20] (Bitwise Copy)"]
```

**Reference Types (Stack Pointer -> Managed Heap)**

```mermaid
flowchart TD
    RefA["Stack: PointClass refA (0x00A1)"] --> Obj["Managed Heap: PointClass (0x00A1)\nMethodTable + SyncBlock + X=10, Y=20"]
    RefB["Stack: PointClass refB (0x00A1)"] --> Obj
```

### The Hash Table Bucket Invariant Failure

What happens when `Equals` is overridden without overriding `GetHashCode`:

**Step 1: Insert `item1` (Name='Alice', Hash=102)**

```mermaid
flowchart TD
    HashCalc1["102 % 4 = Bucket 2"] --> Bucket2["Bucket 2: [item1 (Alice)]"]
```

**Step 2: Lookup `item2` (Name='Alice', Hash=507)**

```mermaid
flowchart TD
    HashCalc2["507 % 4 = Bucket 3"] --> Bucket3["Bucket 3: Empty!"]
    Bucket3 --> Result["Result: 'Not Found' (Even though item1.Equals(item2) is True!)"]
```

### Type Mechanics Comparison Matrix

| Architectural Feature | C# `class` | C# `struct` | C# `record class` | C# `readonly record struct` | Python `@dataclass(frozen=True)` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Allocation** | Managed Heap | Inline (Stack or Parent) | Managed Heap | Inline (Stack or Parent) | Managed Heap (PyObject) |
| **Copy Semantics** | Reference pointer | Bitwise value copy | Reference pointer | Bitwise value copy | Reference pointer |
| **Default Equality** | Reference Identity | Value (Reflection) | Value (Synthesized) | Value (Synthesized) | Value (Synthesized `__eq__`) |
| **Hash Code** | Runtime memory hash | Value (Reflection) | Value (Synthesized) | Value (Synthesized) | Synthesized `__hash__` |
| **Immutability** | Opt-in | Opt-in | Opt-in (Default positional) | Enforced by compiler | Enforced at runtime |
| **Non-Destructive Mutation** | Manual cloning | Manual copying | `with` expression | `with` expression | `dataclasses.replace()` |
| **Inheritance** | Single class | Interfaces only | Single record class | Interfaces only | Single/Multiple classes |

---

## 3. Code Implementation

The following implementation models an immutable financial `Money` value object and a transaction ledger. It demonstrates:
1. Value equality versus reference identity.
2. The hash code contract enabling safe dictionary and hash set lookups.
3. Non-destructive mutation (`with` in C# vs. `replace` in Python).
4. The Python mutable default argument trap and its idiomatic sentinel solution.

````carousel
```python
"""
Lesson 08: Value vs Reference, Equality, and Immutability (Python)
Demonstrating value equality, hash contracts, frozen dataclasses, and default arg safety.
"""

from dataclasses import dataclass, replace
from typing import List, Optional


# 1. IMMUTABLE VALUE OBJECT (Frozen Dataclass)
# Automatically synthesizes __eq__, __hash__, and prevents attribute mutation
@dataclass(frozen=True)
class Money:
  amount: float
  currency: str

  def __repr__(self) -> str:
    return f"{self.amount:.2f} {self.currency}"


# 2. SAFE DEFAULT ARGUMENT PATTERN
# Antipattern: def add_transaction(desc: str, ledger: List[str] = [])
# That would share a single list across every invocation!
def add_transaction(
    description: str, ledger: Optional[List[str]] = None
) -> List[str]:
  if ledger is None:
    ledger = []  # Fresh instance allocated per invocation
  ledger.append(description)
  return ledger


def main() -> None:
  print("=== 1. Value vs Reference Equality ===")
  m1 = Money(100.0, "USD")
  m2 = Money(100.0, "USD")
  print(f"m1: {m1} | m2: {m2}")

  # Value equality checks structural equivalence via __eq__
  print(f"Value Equality (m1 == m2): {m1 == m2}")
  # Reference identity checks whether memory addresses match via id()
  print(f"Reference Identity (m1 is m2): {m1 is m2}")

  print("=== 2. Hash Code & Dictionary Lookup ===")
  # Because Money is frozen, it is hashable and safe as a dictionary key
  budget_map = {m1: "Q1 Operations Budget"}
  lookup_result = budget_map.get(m2, "Not Found")
  print(f"Lookup using m2 key: '{lookup_result}'")
  print(f"Hash match verified: {hash(m1) == hash(m2)}")

  print("=== 3. Immutability & Non-Destructive Mutation ===")
  # Creating a modified copy without altering original instance
  m3 = replace(m1, amount=80.0)
  print(f"Original m1 unchanged: {m1}")
  print(f"New modified copy m3: {m3}")

  print("=== 4. Mutable Default Argument Fix ===")
  call1 = add_transaction("Payment received")
  call2 = add_transaction("Refund issued")
  print(f"Call 1 ledger size: {len(call1)} | Items: {call1}")
  print(f"Call 2 ledger size: {len(call2)} | Items: {call2}")
  print(f"Ledgers independent: {call1 is not call2}")


if __name__ == "__main__":
  main()
```
<!-- slide -->
```csharp
/**
 * Lesson 08: Value vs Reference, Equality, and Immutability (C#)
 * Demonstrating C# records, value equality, GetHashCode contract, and defensive copies.
 */

using System;
using System.Collections.Generic;

namespace OopInterviewPrep.Lesson08
{
    // 1. IMMUTABLE RECORD: Compiler synthesizes value equality, GetHashCode, ToString, and 'with'
    public record Money(decimal Amount, string Currency)
    {
        public override string ToString() => $"{Amount:F2} {Currency}";
    }

    public class Program
    {
        // 2. SAFE OPTIONAL PARAMETER PATTERN
        // C# requires optional parameter defaults to be compile-time constants (null)
        public static List<string> AddTransaction(string description, List<string>? ledger = null)
        {
            ledger ??= new List<string>(); // Fresh allocation if omitted
            ledger.Add(description);
            return ledger;
        }

        public static void Main()
        {
            Console.WriteLine("=== 1. Value vs Reference Equality ===");
            var m1 = new Money(100.0m, "USD");
            var m2 = new Money(100.0m, "USD");
            Console.WriteLine($"m1: {m1} | m2: {m2}");

            // Value equality synthesized by C# record
            Console.WriteLine($"Value Equality (m1 == m2): {m1 == m2}");
            // Reference identity check
            Console.WriteLine($"Reference Identity (m1 is m2): {object.ReferenceEquals(m1, m2)}");

            Console.WriteLine("=== 2. Hash Code & Dictionary Lookup ===");
            var budgetMap = new Dictionary<Money, string>
            {
                [m1] = "Q1 Operations Budget"
            };

            // Lookup succeeds because m1 and m2 yield identical hash codes and evaluate as equal
            string lookupResult = budgetMap.TryGetValue(m2, out var val) ? val : "Not Found";
            Console.WriteLine($"Lookup using m2 key: '{lookupResult}'");
            Console.WriteLine($"Hash match verified: {m1.GetHashCode() == m2.GetHashCode()}");

            Console.WriteLine("=== 3. Immutability & Non-Destructive Mutation ===");
            // 'with' expression synthesizes a clone constructor call with mutated properties
            var m3 = m1 with { Amount = 80.0m };
            Console.WriteLine($"Original m1 unchanged: {m1}");
            Console.WriteLine($"New modified copy m3: {m3}");

            Console.WriteLine("=== 4. Mutable Default Argument Fix ===");
            var call1 = AddTransaction("Payment received");
            var call2 = AddTransaction("Refund issued");
            Console.WriteLine($"Call 1 ledger size: {call1.Count} | Items: ['{string.Join("', '", call1)}']");
            Console.WriteLine($"Call 2 ledger size: {call2.Count} | Items: ['{string.Join("', '", call2)}']");
            Console.WriteLine($"Ledgers independent: {!object.ReferenceEquals(call1, call2)}");
        }
    }
}
```
````

**Expected Output (Both Languages):**
```text
=== 1. Value vs Reference Equality ===
m1: 100.00 USD | m2: 100.00 USD
Value Equality (m1 == m2): True
Reference Identity (m1 is m2): False
=== 2. Hash Code & Dictionary Lookup ===
Lookup using m2 key: 'Q1 Operations Budget'
Hash match verified: True
=== 3. Immutability & Non-Destructive Mutation ===
Original m1 unchanged: 100.00 USD
New modified copy m3: 80.00 USD
=== 4. Mutable Default Argument Fix ===
Call 1 ledger size: 1 | Items: ['Payment received']
Call 2 ledger size: 1 | Items: ['Refund issued']
Ledgers independent: True
```

---

## 4. Where You Already Use It

### In .NET / C#
- **Primitive Value Types (`struct`):**
  - `int`, `double`, `bool`, `char`, `decimal`, `DateTime`, `Guid`, and `TimeSpan` are all value types. Passing an `int` copies 4 bytes directly; passing a `Guid` copies 16 bytes.
- **Reference Types with Overridden Value Equality:**
  - `System.String`: A reference type allocated on the managed heap, but `==` and `.Equals()` are overloaded to evaluate string character sequence equivalence. Strings are immutable and interned by the CLR.
- **`System.HashCode.Combine()`:**
  - Modern .NET utility method for generating well-distributed, collision-resistant hash codes across multiple struct or class fields.
- **C# Records in Production:**
  - Widely used as Data Transfer Objects (DTOs), CQRS Commands and Queries, API contracts, and Domain Events in MediatR pipelines.

### In Python
- **Immutable Builtins:**
  - `int`, `float`, `str`, `tuple`, `frozenset`, and `bytes` are immutable. When you write `s = s + "!"`, Python allocates an entirely new string on the heap.
- **Dictionary Key Invariant (`collections.abc.Hashable`):**
  - Python dictionaries only accept hashable objects. Mutable collections (`list`, `dict`, `set`) lack `__hash__`; attempting `{ [1, 2]: "val" }` immediately raises `TypeError: unhashable type: 'list'`.
- **String and Integer Interning:**
  - CPython pre-allocates and caches small integers from $-5$ through $256$. Python also automatically interns string literals that look like valid identifiers.

---

## 5. Pitfalls and When Not to Use It

### 1. The Mutating Hash Key Trap (The "Lost Object" Bug)
If a mutable object is used as a dictionary key or placed inside a `HashSet`, and one of its fields subsequently changes:
```csharp
var person = new Person { Id = 101, Name = "Alice" };
set.Add(person); // Placed in Bucket 3 based on HashCode(101, "Alice")

person.Name = "Alicia"; // HashCode recalculates to Bucket 7!

bool exists = set.Contains(person); // Calculates Bucket 7 -> Empty! Returns FALSE!
```
- **Consequence:** `set.Contains()` returns `false`, `set.Remove()` fails, and the object can never be deleted from the collection, causing a catastrophic memory leak in long-running services.
- **Rule:** Never use a mutable type as a dictionary key or set element. Always use immutable types (`record`, `readonly struct`, `frozen dataclass`).

### 2. Struct Boxing and GC Pressure
When a value type (`struct`) is assigned to an `object` reference or an interface, the runtime allocates a box on the heap and copies the value into it:
```csharp
struct Point { public int X, Y; }

Point p = new Point { X = 1, Y = 2 };
object boxed = p; // BOXING: Allocates 24 bytes on managed heap!
Point unboxed = (Point)boxed; // UNBOXING: Unpacks back to stack
```
- **Consequence:** Casting structs inside tight loops (e.g., calling non-generic `ArrayList` or unconstrained interface methods) causes high GC allocation rates and frequent Generation 0 garbage collections.
- **Fix:** Always implement `IEquatable<T>` on structs to avoid boxing during equality checks.

### 3. Relying on `is` for Value Equality in Python
```python
a = 1000
b = 1000
print(a is b)  # Might be False! CPython only caches integers between -5 and 256.
```
- **Trap:** Code using `is` for integers or strings may pass in local testing (due to temporary compiler string interning) but fail in production when values exceed cache boundaries.
- **Rule:** Use `is` **only** for checking identity against singletons (`x is None`, `x is True`, `x is False`). Always use `==` for values.

---

## 6. Exercises & Practical Drills

### Exercise 1: Spot the Hash Contract Breach
Review this C# class:
```csharp
public class DeviceId
{
    public string SerialNumber { get; set; }

    public override bool Equals(object? obj)
    {
        return obj is DeviceId other && SerialNumber == other.SerialNumber;
    }
}
```
What happens when you add two `DeviceId` instances with `SerialNumber = "DEV-999"` into a `HashSet<DeviceId>`?

<details>
<summary>Answer</summary>

Both instances will be inserted into the `HashSet`, resulting in **duplicate entries**!

Because `GetHashCode()` was not overridden, the class inherits `object.GetHashCode()`, which computes a hash based on the object's physical memory address. Even though `d1.Equals(d2)` is `true`, `d1.GetHashCode()` and `d2.GetHashCode()` produce completely different integers. 

The `HashSet` places `d1` and `d2` into different buckets without ever comparing them via `Equals`.

**Fix:**
```csharp
public override int GetHashCode() => HashCode.Combine(SerialNumber);
```
Or simply convert `DeviceId` to a `public record DeviceId(string SerialNumber);`.
</details>

### Exercise 2: The Shared Default Argument Mystery
Explain what this Python code outputs and why:
```python
def create_profile(username: str, roles: list = []) -> dict:
  roles.append("Viewer")
  return {"user": username, "roles": roles}


p1 = create_profile("Alice")
p2 = create_profile("Bob")
print(p1["roles"])
print(p2["roles"])
```

<details>
<summary>Answer</summary>

**Output:**
```python
['Viewer', 'Viewer']
['Viewer', 'Viewer']
```

**Explanation:**
Python evaluates the default argument `roles: list = []` exactly once, when the `def` statement executes during module load. That empty list object is stored in the function's internal metadata (`create_profile.__defaults__`). 

When `create_profile("Alice")` runs, it appends `"Viewer"` to that shared list. When `create_profile("Bob")` runs, it receives that same shared list (which already contains `"Viewer"`) and appends a second `"Viewer"`. Both `p1` and `p2` point to the identical list in memory.

**Fix:**
```python
def create_profile(username: str, roles: list | None = None) -> dict:
  if roles is None:
    roles = []
  roles.append("Viewer")
  return {"user": username, "roles": roles}
```
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. What is the difference between a struct and a class? [BASIC]</strong></summary>

In C#, the fundamental difference is **value semantics versus reference semantics**:
1. **Memory Allocation:** A `struct` is a value type (`System.ValueType`), allocated inline where declared—on the stack for local variables, or embedded directly within the containing object if inside a class. A `class` is a reference type (`System.Object`), whose storage always resides on the managed GC heap while callers hold an 8-byte pointer.
2. **Assignment:** Assigning a `struct` copies the entire memory payload bit-by-bit. Modifying the copy has zero effect on the original. Assigning a `class` copies only the reference pointer; both variables point to the same object on the heap.
3. **Default Equality:** Classes default to reference identity (`ReferenceEquals`). Structs default to value equality, but because `ValueType.Equals` uses runtime reflection to compare fields, it is slow unless explicitly overridden with `IEquatable<T>`.
4. **Inheritance & Boxing:** Structs cannot participate in class inheritance (they can only implement interfaces). When a struct is cast to an `object` or interface, the CLR performs **boxing**, allocating an object wrapper on the heap and incurring GC overhead.

</details>

<details>
<summary><strong>2. Why must `GetHashCode` change when you override `Equals`? [TRICKY]</strong></summary>

Overriding `Equals` without overriding `GetHashCode` violates the fundamental **Hash Contract**:
$$\text{If } a.\text{Equals}(b) == \text{true}, \text{ then } a.\text{GetHashCode}() \text{ MUST equal } b.\text{GetHashCode}()$$

Hash-based collections like `Dictionary<TKey, TValue>` and `HashSet<T>` rely on a two-step lookup algorithm:
1. Compute `hash = key.GetHashCode()`.
2. Map `hash` to a bucket array index via `hash % BucketCount`.
3. Search that specific bucket for an existing element where `existing.Equals(key)` is true.

If `Equals` is overridden based on field values, but `GetHashCode` is left to `object.GetHashCode()` (which returns a value based on memory address), two identical objects will produce different hash codes and map to completely different buckets. Lookups will return 'key not found', and sets will insert duplicate records.

Additionally, any fields used to compute `GetHashCode` **must be immutable**; mutating a key inside a hash table alters its hash code, leaving the element permanently stranded in the wrong bucket.

</details>

<details>
<summary><strong>3. What is the difference between `is` and `==` in Python? [BASIC]</strong></summary>

In Python:
- **`is`** checks **identity**: it evaluates whether two variables point to the exact same physical object in memory by comparing their memory addresses (`id(a) == id(b)`).
- **`==`** checks **value equality**: it evaluates whether two objects represent equivalent content by invoking the left operand's `__eq__()` dunder method (`a.__eq__(b)`).

A common interview trap involves small integers and strings: CPython pre-caches integers between $-5$ and $256$ and interns certain string literals, so `a = 100; b = 100; a is b` evaluates to `True`. However, for numbers outside this range, like `a = 1000; b = 1000; a is b`, it evaluates to `False`.

Therefore, `is` should strictly be reserved for comparisons against memory singletons (such as `if val is None:`), while `==` must always be used for evaluating data values.

</details>

<details>
<summary><strong>4. Why is a list a bad default argument in Python? [TRICKY]</strong></summary>

In Python, default arguments are evaluated **once**, at function definition time when the module is compiled and imported, rather than dynamically on each invocation.

If a mutable object like a `list` (`def add_item(item, items=[]):`) or `dict` is passed as a default, Python instantiates that list once and binds it to the function object's `__defaults__` attribute. Every caller that omits that parameter receives a reference to that **exact same list in memory**. Modifying the list inside the function mutates the default argument for all subsequent invocations throughout the application lifecycle.

The senior pattern is to use an immutable sentinel (`None`) and perform defensive allocation inside the function body:
`def add_item(item, items=None):`
`    if items is None: items = []`

</details>

<details>
<summary><strong>5. What is a `record` in C#? [BASIC]</strong></summary>

Introduced in C# 9, a `record` (or `record class`) is a compiler-enhanced reference type specifically designed for immutable data modeling and value semantics.

When you declare a positional record, such as `public record Money(decimal Amount, string Currency);`, the C# compiler automatically synthesizes:
1. **Init-only properties:** `{ get; init; }` ensuring the object cannot be mutated after construction.
2. **Value-based equality:** Overridden `Equals(object)`, strongly typed `IEquatable<T>.Equals`, `operator ==`, and `operator !=` comparing all properties by value instead of memory reference.
3. **Consistent HashCode:** Overridden `GetHashCode()` factoring in all properties according to the hash contract.
4. **Non-destructive mutation:** A hidden copy constructor enabling the **`with` expression** (`var discounted = original with { Amount = 80m };`), which shallow-clones the record while updating specified properties.
5. **Formatted string output:** An overridden `ToString()` displaying readable property names and values.

In C# 10, Microsoft also introduced `record struct` to provide the same value-based synthesis and `with` expressions for value types.

</details>

<details>
<summary><strong>6. You use a mutable object as a dictionary key and later change a field. What happens? [TRICKY]</strong></summary>

Its hash changes, so lookups probe the wrong bucket and the entry appears lost (or is stranded). Keys must be immutable, or at least have hash/equality based only on fields that never change. This is why `list` is unhashable in Python.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Equality: An Immutable Coordinate](/practice/code/equality-immutable-coordinate/):** equality, hash and immutability that agree, and a copy-with-change instead of an edit.
- **[Equality: Remove Duplicates by Value](/practice/code/equality-unique-by-value/):** use a set where items hash, and plain comparison where they cannot.
- **[Equality: Entity by Id, Value by Content](/practice/code/equality-entity-and-address/):** a customer equal by id and an address equal by content, both safe in sets.

More practice on the same ideas:

- **[Money Value Object](/practice/code/money-value-object/):** equality, hashing and arithmetic on an immutable value.
- **[Fraction Value Object](/practice/code/lld-fraction/):** normalize so equal fractions compare equal.
- **[Email Value Object](/practice/code/email-value-object/):** a validated, comparable, immutable value.
- **[Immutable Options Object with Copy-With-Change](/practice/code/immutable-client-options/):** change by copying instead of mutating.

For more practice, take the full quiz set [OOP interview: value vs reference equality and immutability](/practice/quiz/lld-oop-equality-immutability/) (16 questions).

---

## Try it

Run this: `==` vs `is`, the equality/hash contract, and the mutable-default trap. Then model `Money` as a value object in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) has the immutability follow-ups.

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Money:                                    # value equality + hash for free
    amount: int
    cur: str

assert Money(5, "INR") == Money(5, "INR")
assert Money(5, "INR") is not Money(5, "INR")
assert len({Money(5, "INR"), Money(5, "INR")}) == 1   # hash consistent with eq

def add(x, bag=[]):                              # BUG: shared default
    bag.append(x); return bag
add(1); assert add(2) == [1, 2]
```

---

## What you'd say in two minutes

> "Reference equality asks whether it is the same object; value equality asks whether the contents match. If I override equality I must override the hash too, so equal objects hash the same: `__eq__` and `__hash__` in Python, `Equals` and `GetHashCode` in C#. If I only define `__eq__`, Python sets the hash to None and the object becomes unhashable. A mutable key can change after it enters a set and get lost, so I make value objects immutable with a frozen dataclass or a C# record."

## One-page cheat sheet

```text
Python:  is = same object      == = equal value (__eq__)
C#:      ReferenceEquals / == on class = identity ; record/struct = value
Contract: a == b  =>  hash(a) == hash(b)   (override both or neither)
Mutable key in dict/set -> lost entries     Immutable: frozen dataclass, record, readonly
struct = value, copied on assign, may live on stack ; class = reference, heap
record (C#) = reference type with value equality + `with`
Mutable default arg: use None sentinel, create inside
Boxing: value type -> object (alloc!)
```

---

## Check yourself

> [!check]
> - I can say the difference between "same object" and "same contents"
> - I can override `__eq__` and `__hash__` together (and `Equals` with `GetHashCode` in C#)
> - I can explain why Python makes a class unhashable when you only define `__eq__`
> - I can show how a mutable hash key gets lost in a set
> - I can build a value object with a frozen dataclass or a C# record

> [!cheatsheet] Value vs Reference Equality & Immutability — Master Cheat Sheet
> ### 1. Identity vs. Value
> - **Reference Equality:** "Same object in memory?" (Python `is`, C# `ReferenceEquals` / default `class ==`).
> - **Value Equality:** "Same contents?" (Python `==` / `__eq__`, C# `record` / `struct` / overridden `Equals`).
> - **Hash Contract:** `a == b` MUST imply `hash(a) == hash(b)`. Override `__eq__` + `__hash__` (or `Equals` + `GetHashCode`) together.
>
> ### 2. Immutability & Pitfalls Checklist
> - [ ] Know that defining `__eq__` alone in Python sets `__hash__ = None`, making instances unhashable
> - [ ] Make dictionary/set keys immutable (`@dataclass(frozen=True)`, C# `record`, `readonly struct`) so entries never get lost
> - [ ] Avoid mutable default arguments in Python (`def f(items=None):`)—defaults are evaluated once at function definition
> - [ ] Watch for C# boxing when casting a value type (`struct`) to `object` or an interface

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Value vs Reference Equality & Immutability Quiz](/practice/quiz/lld-oop-08-equality-immutability/).

<details>
<summary><strong>1. What is the difference between <code>is</code> and <code>==</code> in Python?</strong></summary>

<code>is</code> checks reference identity (same object address in memory), while <code>==</code> calls <code>__eq__</code> to check value equality.
</details>

<details>
<summary><strong>2. What happens in Python if you define <code>__eq__</code> on a class without defining <code>__hash__</code>?</strong></summary>

Python automatically sets <code>__hash__ = None</code>, making instances unhashable so they raise <code>TypeError</code> when used as dict keys or in sets.
</details>

<details>
<summary><strong>3. Why must value objects used as dictionary or set keys be immutable?</strong></summary>

If a key's fields change after insertion, its hash bucket changes—making the entry unreachable ("lost") during future lookups.
</details>

<details>
<summary><strong>4. What is the core hash contract in both Python and C#?</strong></summary>

If two objects are equal (<code>a == b</code> / <code>a.Equals(b)</code>), they must return the exact same hash code (<code>hash(a) == hash(b)</code> / <code>GetHashCode()</code>).
</details>

<details>
<summary><strong>5. How do C# <code>record</code> types differ from standard <code>class</code> types?</strong></summary>

A C# <code>record</code> is a reference type that provides built-in value-based equality, a matching <code>GetHashCode</code>, and non-destructive mutation via <code>with</code> expressions.
</details>

<details>
<summary><strong>6. What is "boxing" in C# and why does it matter?</strong></summary>

Boxing wraps a stack-allocated value type (like an <code>int</code> or <code>struct</code>) inside a heap-allocated <code>object</code> when cast to <code>object</code> or an interface, causing extra heap allocations and GC pressure.
</details>

---

## Summary

- **Reference equality** (`is`, `ReferenceEquals`) checks memory identity; **value equality** (`==`, `Equals`) checks contents.
- Always pair `__eq__` with `__hash__` (or `Equals` with `GetHashCode`): equal objects must produce equal hashes.
- **Mutable hash keys get lost** in sets and dicts; model value objects with `@dataclass(frozen=True)` in Python or `record` / `readonly struct` in C#.
- Avoid Python mutable default arguments (`None` sentinel instead) and watch for C# value-type boxing allocations.

## Go deeper on the site

- [24.7 · Static Members, Static Classes, and When Static Is a Smell](../07-static-members-and-static-classes/README.md): the previous lecture
- [24.9 · Coupling, Cohesion and SOLID as Interview Answers](../09-coupling-cohesion-and-solid-as-answers/README.md): the next lecture
- [Track 24 overview](../README.md)

## Further reading

- [Microsoft Learn: Structure Types (C# Reference)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/struct)
- [Microsoft Learn: Records (C# Reference)](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/records)
- [Microsoft Learn: Guidelines for Overriding Equals() and GetHashCode()](https://learn.microsoft.com/en-us/dotnet/api/system.object.gethashcode)
- [Python 3 Documentation: The Standard Type Hierarchy and Data Model](https://docs.python.org/3/reference/datamodel.html)
- [PEP 557: Data Classes](https://peps.python.org/pep-0557/)
- [Python Common Gotchas: Mutable Default Arguments](https://docs.python-guide.org/writing/gotchas/#mutable-default-arguments)


## Next

**[24.9 · Coupling, Cohesion and SOLID as Interview Answers](../09-coupling-cohesion-and-solid-as-answers/README.md)**: coupling, cohesion and SOLID as answers you can say out loud.
