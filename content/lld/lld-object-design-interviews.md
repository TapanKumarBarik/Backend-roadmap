# 03 · Money that cannot mix currencies

A checkout receives amounts in two currencies. The existing helper adds decimal values and supplies the first currency on the receipt. Which invalid value becomes representable?

```mermaid
flowchart LR
  A["USD 20"] --> B["EUR 10"] --> C["Reject sum"]
```

## Design decision

Keep amount and currency in a value object. Validate both before arithmetic. Addition of two amounts in one currency returns a new value. Reject mixed currencies explicitly unless the caller supplies a rate with the required date and rounding policy.

### Trace it by hand

Add USD 20 and USD 10, then attempt USD 20 plus EUR 10.

**Expected behaviour.** The first result is USD 30. The second produces a domain error without changing either input.

## Coding drills

| Exercise | What to implement |
|---|---|
| Email Value Object | Write an Email value object that is valid from the moment it exists, equal by value, and has a parse that reports a reason instead of raising. |
| Money Value Object | Write an immutable Money in whole cents with a currency, where adding two currencies is a programmer error with its own exception type. |

### Interview check

**What does `@dataclass(frozen=True)` NOT protect against?**

Changing a `list` stored inside a field. `frozen` stops rebinding, not mutation of a mutable object inside; use a `tuple`.

**What is primitive obsession?**

Passing raw strings and numbers where a small self-checking type belongs. Wrap `email: str` and `price: float` in `Email` and `Money`.

# 05 · Separate a changing rule

Three delivery zones have different fees. A fourth zone is coming, but logging and receipt formatting should remain unchanged. Which part of the design needs a new reason to change?

```mermaid
flowchart LR
  A["Subtotal"] --> B["Policy"] --> C["Quote"]
```

## Design decision

Keep one calculation boundary accepting a subtotal and a fee policy. Introduce a separate policy only when its rules vary independently. The caller selects it and records the resulting quote. A simple table is sufficient when the only variation is a number.

### Trace it by hand

Replace a flat fee of 5 with free delivery from 50 inclusive.

**Expected behaviour.** Test 49, 50 and 51. Fees are 5, 0 and 0. The receipt formatter should consume the result without rechecking the threshold.

## Coding drills

| Exercise | What to implement |
|---|---|
| VAT: One Authority | Write one VatPolicy and three services that use it, so invoices, refunds and credit notes can never disagree by a cent. |
| Wallet: Tell, Don't Ask | Write Wallet, Customer and Checkout so the checkout talks to the customer only, never reaching through to the wallet. |

### Interview check

**What does DRY actually protect?**

One authority for each business rule. Same rule in two places will drift; same-looking characters are not the point.

**By the Rule of Three, when do you extract shared code?**

At the third copy of the same domain rule. The first two copies may be a coincidence.

# 24.01 · The four pillars in one refund

A buyer requests a partial refund. Explain four design ideas without listing definitions.

```mermaid
flowchart LR
  A["Invoice"] --> B["Refund rule"] --> C["Gateway"]
```

## Design decision

Encapsulation protects the remaining refundable balance. An abstraction describes the payment operation. Separate gateway implementations supply polymorphic behaviour. A subtype must honour the same refund contract as its parent. There is no need to create a hierarchy just to demonstrate inheritance.

### Trace it by hand

Refund 30 and then request 80 on an original charge of 100.

**Expected behaviour.** The second operation fails before contacting the gateway. Each successful adapter must leave the same remaining balance.

## Coding drills

| Exercise | What to implement |
|---|---|
| Four Pillars: Payment Checkout | One small payment design that shows all four pillars: guarded balances, an abstract contract, two subclasses and a checkout that never checks types. |
| Four Pillars: A Playlist That Does Not Leak | Write a playlist whose list of tracks cannot be changed from outside, so its total always matches what it holds. |

### Interview check

**What does encapsulation protect?**

The object's invariants. Private fields are only the means; the goal is that no outside code can put the object in an illegal state.

**What does abstraction give the caller?**

A small contract that says what, not how. Abstraction is about the interface a caller needs; encapsulation is about guarding the inside.

# 24.02 · Construct a usable reservation

An object is created with a room but no checkout date. Another component sees the unfinished reservation and charges for zero nights.

```mermaid
flowchart LR
  A["Dates"] --> B["Validate"] --> C["Reserve"]
```

## Design decision

Collect required dates before construction. For a half-open stay require the end after the start. Keep persistence outside the constructor so failed validation has no external effect. Make draft bookings explicit if partial state is legitimate.

### Trace it by hand

Create a stay from Tuesday to Tuesday, then Tuesday to Thursday.

**Expected behaviour.** Reject the first stay. The second occupies Tuesday and Wednesday nights.

## Coding drills

| Exercise | What to implement |
|---|---|
| Objects: Carts That Do Not Share | Write a Cart whose items belong to each cart, with a class-level counter that only counts carts that were really created. |
| Objects: Valid From the First Moment | Write a Temperature that cannot be created below absolute zero, with a classmethod factory that also works for subclasses. |

### Interview check

**What is the difference between a class and an object?**

A class is the blueprint, an object is one instance with its own state. One class, many objects, each with its own field values.

**`class Cart: items = []` then two carts call `add`. What happens?**

Both carts share one list, because it belongs to the class. Create the list in `__init__` so every object gets its own.

# 24.03 · A narrow interface for storage

A report exporter inherits a large class because it needs a single write operation. The base class also opens sockets during construction.

```mermaid
flowchart LR
  A["Exporter"] --> B["Writer"] --> C["Disk"]
```

## Design decision

Extract a write contract. File and memory implementations can satisfy it independently. Keep common buffering in a shared helper. An abstract base is justified only if its construction and shared behaviour suit all intended implementations.

### Trace it by hand

Replace disk with a recording writer.

**Expected behaviour.** Verify one complete document with the expected name. No file system setup should be required to exercise the export logic.

## Coding drills

| Exercise | What to implement |
|---|---|
| Abstract Class: A Channel With Shared State | Write an abstract Channel that owns the shared rules and the sent counter, and two channels that only decide how a message is delivered. |
| Interface: Capabilities Checked by Shape | Write three tiny interfaces that any class satisfies just by having the method, and a function that lists what an object can do. |

### Interview check

**What does an interface describe?**

A capability: what an object can do. Interface = can-do; abstract class = is-a.

**When is an abstract class the better choice?**

When subclasses genuinely share fields, constructors or a template algorithm. Shared state and a template workflow are what an interface cannot hold.

# 24.04 · Which method runs?

A formatter has overloads accepting object and string. The argument is declared as object but contains a string. A derived formatter overrides the object overload.

```mermaid
flowchart LR
  A["Declared type"] --> B["Signature"] --> C["Override"]
```

## Design decision

For a statically typed C# call, overload selection uses the declared argument type. Virtual dispatch then chooses the implementation for that signature using the runtime receiver. Treat these as two decisions.

### Trace it by hand

Cast the argument to string before the call.

**Expected behaviour.** The string overload becomes applicable and is preferred. The override of the object signature no longer determines this call.

## Coding drills

| Exercise | What to implement |
|---|---|
| Overloading: describe() by Argument Type | Python has no overloading, so build the closest thing with functools.singledispatch: one function name, a different body for each argument type. |
| Overriding: The Base Class Calls the Subclass | Write employees where a method defined once in the base class uses the bonus of whatever kind of employee it really is. |

### Interview check

**What chooses the method in overloading?**

The number and types of the arguments, at compile time. Overloads are resolved statically in C#.

**What chooses the method in overriding?**

The actual object's type, at runtime. That is dynamic dispatch (vtable or MRO).

# 24.05 · Replace the inheritance diamond

A report needs auditing and compression. Both old base classes implement save and each assumes it owns the final write.

```mermaid
flowchart LR
  A["Document"] --> B["Audit"] --> C["Store"]
```

## Design decision

Compose a single writer with a compression step and one audit callback. Define whether the audit describes input or stored bytes and record completion only after a successful write. Avoid running two inherited save paths for one action.

### Trace it by hand

Make storage fail after compression.

**Expected behaviour.** The operation reports failure. The audit must never claim a completed save. Repeating the call should not produce two logical documents.

## Coding drills

| Exercise | What to implement |
|---|---|
| Composition: A Duck That Changes How It Flies | Write a duck that holds a flying behaviour as a part, so the behaviour can be swapped while the program runs, which a subclass could not do. |
| Mixins: Order Changes the Result | Write two cooperative mixins that each add a step to save(), and show that the order of the base classes decides the order of the steps. |

### Interview check

**What does inheritance model?**

An is-a relationship. A `Car` is a `Vehicle`.

**What does composition model?**

A has-a relationship where a part is held and used. A `Car` has an `Engine`.

# 24.06 · An inventory boundary

An order reserves two of five items. A dashboard can write the available count directly and sets it to ten.

```mermaid
flowchart LR
  A["On hand"] --> B["Reserve"] --> C["Available"]
```

## Design decision

Store the authoritative quantities privately. Expose available as a derived value and make reserve and release the only operations that alter the reservation count. Reject a release larger than the outstanding reservation.

### Trace it by hand

Reserve two, try to release three, then release one.

**Expected behaviour.** Availability goes from five to three, remains three after the rejected request and ends at four.

## Coding drills

| Exercise | What to implement |
|---|---|
| Properties: A Speaker With Rules | Write a speaker whose volume is a property that validates on write, with a read-only effective volume and a mute that follows real-world rules. |
| Access: A Guard in Front of an Object | Python only has naming conventions, so write a guard object that really allows some names to be read, some to be written and refuses everything else. |

### Interview check

**What is the goal of encapsulation?**

Keep the object's invariants true. Private fields are only a means.

**What does a single leading underscore mean in Python?**

Internal by convention, not enforced. The language will not stop access.

# 24.07 · Static state across requests

A currency helper stores the current customer’s currency in a static field. Two requests overlap.

```mermaid
flowchart LR
  A["Tenant A"] --> B["Shared field"] --> C["Tenant B"]
```

## Design decision

The shared field has no customer boundary. Pass the currency explicitly or bind it to a request-owned formatter. A pure static function taking all its inputs is easy to test and avoids hidden mutable state.

### Trace it by hand

Interleave a pound quote with a euro quote before displaying either.

**Expected behaviour.** Each quote retains its own currency. Run both call orders to expose a hidden dependency on the last update.

## Coding drills

| Exercise | What to implement |
|---|---|
| Static: A Counter for Each Class | Write tickets that number themselves with a class-level counter, where every subclass counts on its own and refused tickets use no number. |
| Static: Replace the Clock You Cannot Control | Write a session that gets "now" from a clock it is given instead of calling a global one, so its expiry can be tested without waiting. |

### Interview check

**What does 'static' mean for a member?**

It belongs to the class, with one shared copy. No instance is needed to reach it.

**What does a Python `@staticmethod` receive automatically?**

Nothing, no self and no cls. It behaves like a plain function in the class namespace.

# 24.08 · A key that moves

A dictionary key compares by its editable email address. An account owner changes the address while the key is stored.

```mermaid
flowchart LR
  A["Insert"] --> B["Mutate"] --> C["Lookup"]
```

## Design decision

A hash table relies on stable equality and hashing during membership. Use an immutable account ID as the key and keep editable profile data in the value. Separate identity from display attributes.

### Trace it by hand

Store two objects representing the same account ID.

**Expected behaviour.** Choose update or rejection explicitly. Both objects must produce equal hashes if they compare equal.

## Coding drills

| Exercise | What to implement |
|---|---|
| Equality: An Immutable Coordinate | Write a value object that is equal by its numbers, hashes consistently, cannot be changed, and gives you a new one instead of editing itself. |
| Equality: Remove Duplicates by Value | Write a de-duplicator that keeps the first of each equal item, using a set where it can and plain comparison where the items cannot be hashed. |

### Interview check

**What does reference equality test?**

Whether two variables point to the same object. In Python that is the `is` operator.

**What does value equality test?**

Whether the contents are equal. It is what `__eq__` defines.

# 24.09 · Cohesion in an invoice service

A tax change, a database migration and an email template update all touch the same method.

```mermaid
flowchart LR
  A["Price"] --> B["Persist"] --> C["Deliver"]
```

## Design decision

Give the price calculator a narrow input and deterministic output. Let a coordinator persist the quote and request delivery. Keep failure policy in the coordinator so delivery can retry without recalculating historical prices.

### Trace it by hand

The email provider fails after the invoice is saved.

**Expected behaviour.** Retry the delivery for the saved invoice ID. A second invoice would violate the business operation.

## Coding drills

| Exercise | What to implement |
|---|---|
| Coupling: A Signup Service You Can Test | Write a signup service that is handed its store and its mailer, so tests use fakes, and a failing mailer does not undo the signup. |
| Cohesion: Find the Hidden Classes | Given which fields each method of a class uses, find the groups of methods that belong together; more than one group means the class has more than one job. |

### Interview check

**What is coupling?**

How much one module depends on the details of another. Lower is easier to change.

**What is cohesion?**

How closely the parts of one class belong together. Higher is better.

# 24.10 · Three rapid design choices

A panel asks for a value, a service boundary and a lifecycle decision in one minute.

```mermaid
flowchart LR
  A["Question"] --> B["Constraint"] --> C["Example"]
```

## Design decision

Use a date range to demonstrate immutable values. Put external scheduling behind a calendar interface. Keep the booking session request-scoped. In each answer mention a concrete operation the design prevents or makes simpler.

### Trace it by hand

A different calendar provider is introduced.

**Expected behaviour.** Replace the adapter. Existing range validation still applies and a booking session must continue to belong to a single request.

## Coding drills

| Exercise | What to implement |
|---|---|
| Rapid Fire: A Basket With No Shared State | Build a class that survives the mutable default argument and aliasing traps: every basket owns its list and never changes the list you gave it. |
| Rapid Fire: Where Is This Attribute Defined? | Reproduce Python's attribute lookup order by hand and report whether a name comes from the instance or from a class in the MRO. |

### Interview check

**What does `b = a` do for a list?**

Makes both names point to the same list. Mutation through one name shows through the other.

**Why do both calls to `add(item, bag=[])` return the same list?**

The default is created once at definition time. Use `None` and build inside.

# 24.11 · Whiteboard a library

A book has several physical copies. Two readers want the same title at different desks.

```mermaid
flowchart LR
  A["Book"] --> B["Copy"] --> C["Loan"]
```

## Design decision

Store catalogue data on the book and availability on each copy. A loan joins a member and one copy for a period. Enforce at most one active loan per copy at the shared write boundary. A title alone cannot identify the borrowed item.

### Trace it by hand

Two desks attempt to lend the last copy.

**Expected behaviour.** One transaction succeeds. The loser receives an unavailable result. Returning that copy allows a later loan.

## Coding drills

| Exercise | What to implement |
|---|---|
| Whiteboard: A Mixer With Many Channels | Build the prompt from the lecture: an abstract Channel, thin subclasses, and a Mixer that holds many channels and treats them all the same. |
| Whiteboard: A Thin Vehicle Hierarchy | Model a vehicle fleet with one abstract base, subclasses that only supply rates, and a fleet that prices trips without checking types. |

### Interview check

**What do you extract first from a whiteboard prompt?**

The nouns as candidate entities and the verbs as responsibilities. That gives classes and methods.

**What belongs in an abstract base class?**

The shared contract and any template method. Subclasses fill the steps.

# 28.08 · Reading a stream once

A generator yields prices 2, 5 and 8. A report consumes it to calculate a sum and then tries to list the remaining values.

```mermaid
flowchart LR
  A["Numbers"] --> B["Filter"] --> C["Total"]
```

## Design decision

A generator is a one-pass iterator. Calculate the total while collecting the small filtered subset if both are needed. For a large stream, maintain only the aggregates or recreate the input deliberately.

### Trace it by hand

Keep prices above 3 and sum them before asking for another item.

**Expected behaviour.** The total is 13. The filtered iterator is exhausted. A materialised collection would support another traversal.

## Coding drills

| Exercise | What to implement |
|---|---|
| Lambda, Comprehensions & Pipeline Transform | Transform, filter, and index records cleanly using Python comprehensions and lambda keys. |
| Lazy Generator Batching | Write a memory-efficient Python generator that yields fixed-size chunks from any iterable. |

### Interview check

**What does `[n * n for n in nums]` build?**

A new list of squares. Square brackets make a list.

**What does a trailing `if` in a comprehension do?**

Filters items out. `[n for n in nums if n % 2 == 0]`.

# 28.11 · A shared default surprises two users

Two new carts use the same list created as a default argument. The first shopper adds tea. The second shopper sees it too.

```mermaid
flowchart LR
  A["New cart"] --> B["Add tea"] --> C["Read cart B"]
```

## Design decision

Create mutable state per instance. For an optional items argument, use a missing-value sentinel and copy provided values when independent membership is required. Test both default construction and construction from the same list.

### Trace it by hand

Create two carts, add tea to one and compare their contents.

**Expected behaviour.** The first contains tea and the second stays empty. Their storage objects should be different.

## Coding drills

| Exercise | What to implement |
|---|---|
| Movie Ticket Counter | Write a Movie class that books tickets, refuses a booking when the seats run out, and prints its status. |
| Rectangle Class | A first class with attributes, methods that compute values, a method that changes the object and a validation rule. |

### Interview check

**What is a class?**

A blueprint for objects. Objects are built from it.

**What is an object?**

One instance built from a class. With its own values.
