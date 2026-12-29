# Behavioral Patterns I — Strategy, Observer, Command, State, Template Method

<!-- hero: lld -->
**Low-Level Design · Lecture 8 · 55 minutes** · Prerequisites: [02 · OOP & UML](../02-oop-foundations-and-uml/README.md), [04 · SOLID](../04-solid-principles/README.md) and [07 · Structural Patterns](../07-structural-patterns/README.md).

> [!sixty]
> 1. **Behavioral patterns decide how objects collaborate.** Creational patterns build objects, structural ones connect them, these ones decide *who does what, and when*.
> 2. **Strategy swaps an algorithm, and the caller picks it.** `Checkout` holds a `PaymentStrategy` and calls `pay`; a new rail is a new class and `Checkout` is never edited. **State** looks the same in a diagram, but the *machine* flips the behaviour after an event.
> 3. **Observer broadcasts one change to many listeners.** Its three real bugs are the live-list iteration (a listener that unsubscribes makes the loop skip a neighbour), the bad listener that starves the others, and the listener nobody ever unsubscribes.
> 4. **Command turns an action into an object** you can queue, log and undo. Record a command only *after* `execute()` succeeds, and make `undo` reverse what `execute` actually did.
> 5. **Template Method fixes the skeleton in a base class** and lets subclasses fill the steps. Mark `run` final, and switch to Strategy when the hierarchy gets deep.

## Roadmap

You can now build objects (06) and connect them (07). This lecture is about **behaviour**: swapping an algorithm, telling many listeners, undoing an action, moving through a state machine. They show up when an interviewer says *"Support card, UPI and wallet pricing without editing the checkout"*, *"Add undo for the last seat booking"*, *"Model an elevator that goes Idle, Moving, DoorOpen"*, or *"Notify the UI, the risk engine and the audit log when a price changes."* We build each pattern from the smallest example and run it.

After this lecture you will be able to:

- replace a payment or pricing `if` chain with injected strategies
- say how Strategy differs from State, in one sentence
- write an observer that survives unsubscribing during a notification and a failing listener
- write commands with undo and redo, and say what a history must never record
- model a small state machine where each state owns its legal events
- name when each of the five is the wrong tool

> [!key] Ask **"who chooses the next behaviour?"** The caller: Strategy. The state machine itself: State. Something that must be broadcast: Observer. Something that must be undone or queued: Command. Something with a fixed order and varying steps: Template Method.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw Strategy and State side by side (same shape, different arrow), then run the Python demos below.

> [!tip] **PDF Study Pack (Python Edition):** [Behavioral Design Patterns — Complete Guide (Python PDF)](/notes/lld-study-pack/patterns-behavioral-complete-guide.pdf). One pattern per lesson: [25 · Design Patterns One at a Time](../25-design-patterns-one-at-a-time/README.md).

## A puzzle: the listener that skipped its neighbour

Two listeners are subscribed. The first unsubscribes itself after it runs. What does this print, and is `other` ever called?

```python
subs = []


def once():
    print("once")
    subs.remove(once)


def other():
    print("other")


subs.extend([once, other])
for fn in subs:
    fn()
print(len(subs))
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
once
1
```

`other` is **never called**. The loop walks the list by position: after `once` removes itself, `other` slides into position 0, and the loop moves on to position 1, which no longer exists. No error, no warning: a listener silently misses an event. The fix is one word, **iterate a copy** (`for fn in list(subs)`), and it is why every real Observer does exactly that.

</details>

## When this shows up in an interview

```mermaid
flowchart TD
  Q["Behaviour varies"] --> W{"Shape?"}
  W -->|"pick algorithm"| ST["Strategy"]
  W -->|"many listeners"| OB["Observer"]
  W -->|"undo or queue"| CM["Command"]
  W -->|"a mode"| SM["State"]
  W -->|"fixed order"| TM["Template"]
```

### Cheat view

| Pattern | Problem | Who picks the behaviour? | Production cue |
| :--- | :--- | :--- | :--- |
| **Strategy** | Many algorithms, one job | The **caller** (or DI) injects it | Shipping rates, sort, compression, pricing |
| **Observer** | Many listeners on one change | The subject notifies all | Domain events, UI binding, market ticks |
| **Command** | Queue, log, undo, schedule | The invoker runs `execute` / `undo` | Job queues, editors, macros |
| **State** | Behaviour depends on a mode | The **states** transition the context | Orders, elevators, vending machines |
| **Template Method** | Same steps, different hooks | The base class owns the skeleton | ETL pipelines, report generators |

```text
Strategy  An external caller selects the algorithm. Usually stable for the request.
State     The current state object (or context) transitions after events. The personality changes.
```

## Step 1: Strategy, swap the algorithm

### By hand

Find the `if` that chooses *how* something is done (`if method == "card" ... elif method == "upi" ...`). Each branch is an algorithm with the same job. Give them one interface, put each in its own class, and hand the right one to the code that needs it.

### Step 1: the chain in checkout

```python
class Checkout:
    def complete(self, method, cents):
        if method == "card":
            return f"card charged {cents}"
        elif method == "upi":
            return f"upi charged {cents}"
        raise ValueError(f"unknown method: {method}")


print(Checkout().complete("card", 2500))
print(Checkout().complete("upi", 999))
```

```text
card charged 2500
upi charged 999
```

Every new payment rail edits `Checkout`, which is the code that is already tested and in production.

### Step 2: inject the algorithm

```python
from abc import ABC, abstractmethod


class PaymentStrategy(ABC):
    @abstractmethod
    def pay(self, cents): ...


class CardStrategy(PaymentStrategy):
    def pay(self, cents):
        return f"card charged {cents}"


class UpiStrategy(PaymentStrategy):
    def pay(self, cents):
        return f"upi charged {cents}"


class Checkout:
    def __init__(self, strategy):
        self._strategy = strategy

    def set_strategy(self, strategy):
        self._strategy = strategy

    def complete(self, cents):
        return self._strategy.pay(cents)           # knows no payment names


checkout = Checkout(CardStrategy())
print(checkout.complete(2500))
checkout.set_strategy(UpiStrategy())
print(checkout.complete(999))


class CryptoStrategy(PaymentStrategy):             # a new rail: ONE new class
    def pay(self, cents):
        return f"crypto charged {cents}"


print(Checkout(CryptoStrategy()).complete(100))
```

```text
card charged 2500
upi charged 999
crypto charged 100
```

`Checkout` never changed for crypto: that is the open/closed idea from [04](../04-solid-principles/README.md). Two contract questions to settle up front. A **declined** payment is a normal outcome, so `pay` returns a result (`True` or `False`) instead of raising; an exception means "we could not ask". And the strategy is chosen by the *caller*, which is the whole difference from State.

## Step 2: Observer, one change, many listeners

### By hand

Write down who must hear about a price change: the UI, the risk engine, the audit log. If `PriceFeed.publish` calls each by name, the feed knows all three. Instead the feed keeps a list of functions and calls each one. Now the work is three things: **add a listener, remove a listener, call all of them safely.**

### Step 1: the naive version fails in two ways

```python
class NaiveFeed:
    def __init__(self):
        self.subs = []

    def subscribe(self, fn):
        self.subs.append(fn)

    def publish(self, price):
        for fn in self.subs:                       # iterating the LIVE list
            fn(price)


feed = NaiveFeed()
seen = []


def once(price):
    seen.append(("once", price))
    feed.subs.remove(once)                         # unsubscribes during the notification


feed.subscribe(once)
feed.subscribe(lambda p: seen.append(("after", p)))
feed.publish(1000)
print(seen)

feed2 = NaiveFeed()
feed2.subscribe(lambda p: 1 / 0)                   # one broken listener
feed2.subscribe(lambda p: print("never reached"))
try:
    feed2.publish(1)
except ZeroDivisionError:
    print("publish crashed")
```

```text
[('once', 1000)]
publish crashed
```

Two bugs, both silent in a demo. The `after` listener missed the event (the live-list bug from the puzzle), and one broken listener took the whole publish down, so the second listener never ran.

### Step 2: a snapshot, isolation and a handle

```python
class PriceFeed:
    def __init__(self):
        self._subs = []

    def subscribe(self, fn):
        self._subs.append(fn)

        def unsubscribe():                         # the handle: the caller can always detach
            if fn in self._subs:
                self._subs.remove(fn)

        return unsubscribe

    def publish(self, symbol, cents):
        for fn in list(self._subs):                # a COPY: listeners may unsubscribe while we notify
            try:
                fn(symbol, cents)
            except Exception as exc:               # one bad listener must not starve the others
                print(f"  listener failed: {exc!r}")


feed, log = PriceFeed(), []
feed.subscribe(lambda s, c: log.append((s, c)))
feed.subscribe(lambda s, c: 1 / 0)                 # a bad listener
handle = []


def once(s, c):
    log.append(("once", c))
    handle[0]()                                    # unsubscribes during the notification


handle.append(feed.subscribe(once))
feed.subscribe(lambda s, c: log.append(("last", c)))
feed.publish("ACME", 1000)
feed.publish("ACME", 1010)
print(log)
```

```text
  listener failed: ZeroDivisionError('division by zero')
  listener failed: ZeroDivisionError('division by zero')
[('ACME', 1000), ('once', 1000), ('last', 1000), ('ACME', 1010), ('last', 1010)]
```

Every listener ran on the first publish, including the one after `once`; the broken listener was reported and skipped; and `once` is gone on the second publish. Returning the **unsubscribe handle** from `subscribe` kills the lapsed-listener leak at the API level. The remaining edges to say aloud:

| Risk | Mitigation |
| :--- | :--- |
| A lapsed listener (never unsubscribed) leaks memory | Return a handle; unsubscribe on dispose; weak references or scoped lifetimes |
| A listener changes the list during notify | Notify a snapshot |
| A slow listener blocks the feed | An async queue or fan-out workers |
| Ordering assumptions | Document "no order guarantee", or use a priority bus |
| A shared feed across threads | A lock around the list, but never held while listeners run |

> [!pitfall] **War story (compressed).** A market feed kept strong references to dashboards. Users closed their tabs, the observers stayed subscribed, and the heap grew for days until the service ran out of memory. **Fix:** an explicit detach on session end, plus weak events or DI scoped lifetimes.

## Step 3: Command, an action as an object

### By hand

To undo something you must know **what it did**. Write each action as a small object with two methods, `execute` and `undo`, holding what it needs for both. Undo is then "take the last object off a stack and call `undo`".

### Step 1: commands and a history

```python
from abc import ABC, abstractmethod


class SeatMap:
    def __init__(self):
        self.reserved = set()

    def reserve(self, seat):
        if seat in self.reserved:
            raise ValueError(f"{seat} taken")
        self.reserved.add(seat)

    def release(self, seat):
        self.reserved.discard(seat)


class Command(ABC):
    @abstractmethod
    def execute(self): ...

    @abstractmethod
    def undo(self): ...


class ReserveSeatCommand(Command):
    def __init__(self, seats, seat):
        self._seats, self._seat = seats, seat

    def execute(self):
        self._seats.reserve(self._seat)

    def undo(self):
        self._seats.release(self._seat)


class CommandBus:
    def __init__(self):
        self._history = []

    def run(self, cmd):
        cmd.execute()                              # record only AFTER it succeeded
        self._history.append(cmd)

    def undo_last(self):
        if not self._history:
            return False
        self._history.pop().undo()
        return True


seats, bus = SeatMap(), CommandBus()
bus.run(ReserveSeatCommand(seats, "A1"))
print("reserved", sorted(seats.reserved))

try:
    bus.run(ReserveSeatCommand(seats, "A1"))       # taken: must NOT enter the history
except ValueError as e:
    print("refused:", e)

bus.undo_last()
print("after undo", sorted(seats.reserved), "| undo again:", bus.undo_last())
```

```text
reserved ['A1']
refused: A1 taken
after undo [] | undo again: False
```

The second `run` raised before it was recorded, so there is nothing to undo that never happened. If the history had recorded first, the "undo" of the failed command would have **released a seat someone else holds**. The other edges:

- Undo must reverse what `execute` *actually did*. If `reserve` later becomes idempotent (no error when the seat is already held), `undo` would release a seat this command never took, so record what changed inside the command. (The editor problem below does exactly that for a delete.)
- `SeatMap` is not thread-safe: two concurrent `reserve("A1")` calls can both pass the membership check. See [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md).
- **Redo** is a second stack, cleared whenever a new command runs.

### Step 2: Strategy and Command, in both languages

````carousel
```python
from abc import ABC, abstractmethod


class PaymentStrategy(ABC):
    @abstractmethod
    def pay(self, amount_cents): ...


class CardStrategy(PaymentStrategy):
    def pay(self, amount_cents):
        return True


class Checkout:
    def __init__(self, strategy):
        self._strategy = strategy

    def complete(self, amount_cents):
        return self._strategy.pay(amount_cents)    # a decline is False, not an exception


class SeatMap:
    def __init__(self):
        self.reserved = set()


class ReserveSeatCommand:
    def __init__(self, seats, seat):
        self._seats, self._seat = seats, seat

    def execute(self):
        if self._seat in self._seats.reserved:
            raise ValueError(f"{self._seat} taken")
        self._seats.reserved.add(self._seat)

    def undo(self):
        self._seats.reserved.discard(self._seat)


if __name__ == "__main__":
    print(Checkout(CardStrategy()).complete(2500))
    seats = SeatMap()
    cmd = ReserveSeatCommand(seats, "A1")
    cmd.execute()
    print(sorted(seats.reserved))
    cmd.undo()
    print(sorted(seats.reserved))
```
<!-- slide -->
```csharp
public interface IPaymentStrategy
{
    bool Pay(int amountCents);
}

public sealed class Checkout
{
    private IPaymentStrategy _strategy;
    public Checkout(IPaymentStrategy strategy) => _strategy = strategy;
    public void SetStrategy(IPaymentStrategy strategy) => _strategy = strategy;
    public bool Complete(int amountCents) => _strategy.Pay(amountCents);
}

public interface ICommand
{
    void Execute();
    void Undo();
}

public sealed class ReserveSeatCommand : ICommand
{
    private readonly SeatMap _seats;
    private readonly string _seat;

    public ReserveSeatCommand(SeatMap seats, string seat)
    {
        _seats = seats;
        _seat = seat;
    }

    public void Execute() => _seats.Reserve(_seat);
    public void Undo() => _seats.Release(_seat);
}
```
````

## Step 4: State, the behaviour is the mode

### By hand

Draw the machine first: the **states** (circles) and the **events** that move between them (arrows). Then ask, for each state, "which events are legal here, and what do they do?" Each state object answers that for itself, so there is no `switch (status)` anywhere.

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Moving: request
  Moving --> DoorOpen: arrived
  DoorOpen --> Idle: door_closed
  DoorOpen --> Moving: door_closed with pending
```

### Step 1: a state object per mode

```python
class IllegalTransition(Exception):
    pass


class ElevatorState:
    def request(self, e, floor): ...

    def arrived(self, e):
        raise IllegalTransition(f"{type(self).__name__} cannot handle 'arrived'")

    def door_closed(self, e):
        raise IllegalTransition(f"{type(self).__name__} cannot handle 'door_closed'")


class Idle(ElevatorState):
    def request(self, e, floor):
        if floor == e.floor:
            e.set_state(DoorOpen())
        else:
            e.target = floor
            e.set_state(Moving())


class Moving(ElevatorState):
    def request(self, e, floor):
        e.pending.append(floor)                    # queue it, do not teleport

    def arrived(self, e):
        e.floor = e.target
        e.set_state(DoorOpen())


class DoorOpen(ElevatorState):
    def request(self, e, floor):
        e.pending.append(floor)

    def door_closed(self, e):
        if e.pending:
            e.target = e.pending.pop(0)
            e.set_state(Moving())
        else:
            e.set_state(Idle())


class Elevator:
    def __init__(self):
        self.state = Idle()
        self.floor, self.target = 0, 0
        self.pending = []

    def set_state(self, s):
        print(f"  {type(self.state).__name__} -> {type(s).__name__}")
        self.state = s

    def request(self, floor):
        self.state.request(self, floor)

    def arrived(self):
        self.state.arrived(self)

    def door_closed(self):
        self.state.door_closed(self)


e = Elevator()
e.request(3)
e.arrived()
e.request(1)
e.door_closed()
e.arrived()
e.door_closed()
print("  floor", e.floor)
try:
    e.door_closed()
except IllegalTransition as ex:
    print("  rejected:", ex)
```

```text
  Idle -> Moving
  Moving -> DoorOpen
  DoorOpen -> Moving
  Moving -> DoorOpen
  DoorOpen -> Idle
  floor 1
  rejected: Idle cannot handle 'door_closed'
```

Each state owns its legal events, and an illegal one (`door_closed` while `Idle`) **raises** instead of silently corrupting the machine. A request that arrives while the car is moving is queued, not dropped. If the graph grows large, move the transitions into one table (state, event, next state) so a state does not need to know every other state.

**Strategy or State?** The diagrams look the same. In Strategy the **caller** injects `FastestRoute` and it usually stays for the request. In State the object **changes itself**: `DoorOpen` decides what happens on `door_closed`, and the elevator's behaviour changes over time. The interview line: *"Strategy: I inject FastestRoute. State: DoorOpen decides what Close means."*

## Step 5: Template Method, the skeleton in the base class

### By hand

Write the algorithm once with the steps as gaps: **extract, transform, load**. The base class fixes the order and calls the gaps; each subclass fills only the gaps.

### Step 1: a final `run`, steps filled in

```python
from abc import ABC, abstractmethod
from typing import final


class Etl(ABC):
    @final
    def run(self):                                 # the skeleton: subclasses fill steps, never reorder them
        rows = [self.transform(r) for r in self.extract()]
        self.load(rows)
        return len(rows)

    @abstractmethod
    def extract(self): ...

    @abstractmethod
    def transform(self, raw): ...

    @abstractmethod
    def load(self, rows): ...


class CsvEtl(Etl):
    def __init__(self):
        self.sink = []

    def extract(self):
        return ["a,1", "b,2"]

    def transform(self, raw):
        name, qty = raw.split(",")
        return {"name": name, "qty": int(qty)}

    def load(self, rows):
        self.sink.extend(rows)


job = CsvEtl()
print(job.run(), job.sink)
```

```text
2 [{'name': 'a', 'qty': 1}, {'name': 'b', 'qty': 2}]
```

`run()` is the one place that knows the order, and `@final` (in C#, a non-virtual method) says subclasses may not change it. The cost is **inheritance**: a 12-hook base class is a fragile API, and two jobs that share only a step cannot share a parent. Say that trade-off out loud, and move to a Strategy pipeline (the steps passed in as objects) when the hierarchy gets awkward.

## When not to use these

| Temptation | Better |
| :--- | :--- |
| Strategy for one algorithm | A plain function or method |
| Observer for two hard-wired collaborators | A direct call, or one domain event |
| Command for every method | Only when you need queue, undo or log |
| State for two booleans | An enum and a clear transition check |
| A deep Template Method hierarchy | Strategy hooks, or pipeline stages |

## Which tool?

| You see | Pattern | Do this |
| :--- | :--- | :--- |
| `if method == "card" ... elif "upi"` in a service | Strategy | One class per rule; inject it |
| "Tell the UI, risk and audit when it changes" | Observer | Subscribe with a handle; notify a snapshot |
| "Undo the last edit", "queue this for later" | Command | `execute` and `undo`; record after success |
| Order, elevator, vending machine, a lifecycle | State | A class per state, or a transition table |
| Same pipeline, different steps (ETL, reports) | Template Method | A final `run`; override the steps |
| Several of these at once | Combine | Strategy inside a state, Command on a queue |

## A recipe

```mermaid
flowchart TD
  A["1. What varies?"] --> B{"Algorithm?"}
  B -->|yes| C["2. Strategy"]
  B -->|no| D{"A mode?"}
  D -->|yes| E["3. State"]
  D -->|no| F{"Many listeners?"}
  F -->|yes| G["4. Observer"]
  F -->|no| H{"Undo or queue?"}
  H -->|yes| I["5. Command"]
  H -->|no| J["6. Template or function"]
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| Iterating the live subscriber list | A listener that unsubscribes makes the loop skip a neighbour | Iterate `list(subs)` |
| One failing listener stops `publish` | The rest never hear the event | Isolate each call; return or log the errors |
| No way to unsubscribe | Lapsed listeners leak memory | `subscribe` returns a handle |
| A History that records before `execute` | A failed command can be "undone" and undo something that never happened | Execute first, then record |
| A command whose `undo` re-derives state | Undo is wrong when `execute` was a no-op | Store what `execute` actually changed |
| A new command that keeps the old redo list | Redo replays onto a document that moved on | Clear redo on every new command |
| A God Observer doing UI, persistence and email | One failure, many causes | One small listener per concern |
| State objects that know every other state | A change touches every class | A central transition table |

## Real-world examples

- **Pricing and payments:** a Strategy per rail or discount, chosen by the order and swapped at runtime.
- **Domain events and UI binding:** an Observer so the order service does not know the email service exists.
- **Editors, job queues and macros:** Commands with undo, redo, and an audit trail.
- **Orders, elevators, vending machines, TCP-like protocols:** State machines that reject illegal events.
- **ETL and report generators:** a Template Method base class with the pipeline fixed.

## Practice

Try each item before opening the answer.

### 1. By hand

Name the pattern: (a) `Sorter(compare=by_price)` where `by_price` can be swapped. (b) A `Document.on_change` that three widgets subscribe to. (c) `Macro([bold, italic]).undo()`. (d) An `Order` whose `ship()` works when `PAID` and raises when `CANCELLED`.

<details>
<summary>Answer</summary>

(a) **Strategy** (the caller injects the comparison). (b) **Observer** (one change, three listeners). (c) **Command** (actions as objects, with undo). (d) **State** (behaviour depends on the mode).

</details>

### 2. Predict the output

```python
class Counter:
    def __init__(self):
        self.listeners = []

    def fire(self):
        for fn in list(self.listeners):
            fn()


c = Counter()
out = []


def first():
    out.append("first")
    c.listeners.append(second)


def second():
    out.append("second")


c.listeners.append(first)
c.fire()
c.fire()
print(out)
```

<details>
<summary>Answer</summary>

```text
['first', 'first', 'second']
```

The first `fire` iterates a **snapshot** taken before `second` was added, so only `first` runs (and it adds `second`). The second `fire` snapshots `[first, second]`: `first` runs again (and adds *another* `second`, which is not in this snapshot), then `second` runs once. So the output is `first, first, second`. (Subscribing from inside a listener is legal, and with a snapshot it takes effect on the *next* notification, never halfway through this one.)

</details>

### 3. Find the bug

```python
class History:
    def __init__(self):
        self.done = []

    def run(self, cmd):
        self.done.append(cmd)
        cmd()


h = History()
log = []
h.run(lambda: log.append("ok"))
try:
    h.run(lambda: 1 / 0)
except ZeroDivisionError:
    pass
print(len(h.done), log)
```

What does it print, and what is the fix?

<details>
<summary>Answer</summary>

```text
2 ['ok']
```

Two commands are in the history, but the second one **never happened**: it was recorded before it ran. An undo would now reverse something that did nothing. Fix: call the command first and append only after it returns (`cmd()` then `self.done.append(cmd)`), so the history contains only what really occurred.

</details>

### 4. Strategy or State?

An `Order` has the statuses `NEW`, `PAID`, `SHIPPED`, `CANCELLED`, and `ship()` behaves differently in each. A teammate wants a `ShippingStrategy` per status. What do you say?

<details>
<summary>Answer</summary>

That is **State**, not Strategy. Nobody outside *chooses* the behaviour: the order moves itself from `NEW` to `PAID` to `SHIPPED`, and each status decides which events are legal. A Strategy would make the caller track the status and pick the right strategy, which is the `switch` we started with, moved. Use a state class per status (or a transition table) and let the order hold the current one.

</details>

### 5. Where does the cut go?

Your `PaymentStrategy.pay` raises an exception when the card is declined, and `Checkout` has `try/except` around it. What would you change, and why?

<details>
<summary>Answer</summary>

Return a result (`True`/`False`, or a small result object) for a **decline**, and keep exceptions for "we could not ask" (network down, bad input). A decline is a normal business outcome that every strategy must report the same way; if one strategy raises and another returns `False`, `Checkout` cannot treat them alike, which breaks substitution ([04](../04-solid-principles/README.md)).

</details>

### 6. Why not hold the lock during `publish`?

A teammate wraps the whole `publish` loop in a lock "to be thread-safe". What goes wrong?

<details>
<summary>Answer</summary>

A slow listener now blocks every `subscribe` and every other `publish`, and a listener that tries to subscribe or unsubscribe from inside the callback **deadlocks** on a non-reentrant lock. Hold the lock only to copy the list, release it, and call the listeners outside it.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Pricing Strategies](/practice/code/pricing-strategies/):** interchangeable discounts and a `Pricer` that never names them.
- **[Price Feed (Observer)](/practice/code/price-feed-observer/):** unsubscribe handles, a snapshot, and one bad listener that does not starve the rest.
- **[Undo and Redo Commands](/practice/code/undo-redo-commands/):** insert and delete commands over a document, with a history that never records a failure.

For State and Template Method: [Order State Machine](/practice/code/lld-order-state-machine/), [Media Player State](/practice/code/lld-media-player-state/) and [Report Template](/practice/code/lld-report-template/).

## What you'd say in two minutes

> "I'd inject a `PaymentStrategy` so checkout does not grow a switch: a new rail is a new class, which is Open/Closed. A declined card is a return value, not an exception. Seat booking becomes a Command with `execute` and `undo`, and the history records a command only after it succeeded, so a failed one can never be undone. For fan-out I'd use an Observer with a handle to unsubscribe, a snapshot so a listener can remove itself, and isolation so one bad listener cannot starve the others. If the behaviour depends on a mode, like an elevator Idle, Moving, DoorOpen, I'd write an explicit State machine where each state owns its legal events; and I'd say Strategy is chosen from outside, State moves itself. For a fixed pipeline with varying steps I'd use a Template Method with a final `run`, and move to Strategy if the hierarchy grows."

## Mini interview Q&A

<details>
<summary><strong>1. Strategy vs State? [BASIC]</strong></summary>

Strategy: the caller selects the algorithm, usually for one task. State: the current state changes after events and alters later behaviour; the object moves itself.

</details>

<details>
<summary><strong>2. What problem does Command solve? [BASIC]</strong></summary>

It treats an operation as an object, so you can queue it, log it, undo it, or send it across a process boundary.

</details>

<details>
<summary><strong>3. Observer failure modes in long-lived subjects? [BASIC]</strong></summary>

Lapsed listeners (a forgotten unsubscribe leaks memory and notifies dead UI), live-list iteration, and one failing listener starving the rest. Return a handle, notify a snapshot, isolate each call.

</details>

<details>
<summary><strong>4. Template Method vs Strategy? [BASIC]</strong></summary>

Template Method: an inheritance skeleton with hooks. Strategy: composed, replaceable algorithms. Prefer Strategy when reuse crosses unrelated types.

</details>

<details>
<summary><strong>5. Add crypto payments without editing Checkout. [SCENARIO]</strong></summary>

A `CryptoStrategy` implementing `PaymentStrategy`, injected or selected at runtime. Checkout only calls `pay`.

</details>

<details>
<summary><strong>6. Model an elevator Idle / Moving / DoorOpen. [SCENARIO]</strong></summary>

State: one class per state, events `request`, `arrived`, `door_closed` handled by the current state, illegal events rejected, requests queued while moving.

</details>

<details>
<summary><strong>7. Undo the last three editor operations. [SCENARIO]</strong></summary>

A stack of Commands with `undo`; redo is a second stack, cleared on every new command. Each command stores what it actually changed.

</details>

<details>
<summary><strong>8. Can Observer replace a message queue? [TRICKY]</strong></summary>

No. In-process Observer is not durable cross-service messaging. Queues add persistence, backpressure and competing consumers. Use Observer inside a process and queues between services.

</details>

## Quiz

1. Who chooses the behaviour in Strategy?
   - A) The state machine
   - B) The caller, or DI
   - C) The base class
   - D) The compiler
2. A declined card in a `PaymentStrategy` should usually be...
   - A) A returned result, because it is a normal outcome
   - B) A crash
   - C) Ignored
   - D) A global flag
3. Why does a listener that unsubscribes itself make a naive `for fn in subs` skip the next listener?
   - A) Python forbids it
   - B) The list shifts under the loop's index
   - C) Listeners run in parallel
   - D) The garbage collector runs
4. What is the cure for the live-list bug?
   - A) Sort the list
   - B) Use a global lock
   - C) Iterate a copy
   - D) Call each listener twice
5. When should a command history record a command?
   - A) Before `execute`, to be safe
   - B) Only after `execute` succeeded
   - C) Never
   - D) Only on undo
6. What must a new command do to the redo list?
   - A) Keep it
   - B) Reverse it
   - C) Sort it
   - D) Clear it
7. The diagrams of Strategy and State look alike. What differs?
   - A) The number of classes
   - B) The programming language
   - C) Who changes the behaviour: the caller or the object itself
   - D) Nothing
8. Why mark a Template Method's `run` final?
   - A) So subclasses cannot reorder the steps
   - B) To make it faster
   - C) Python requires it
   - D) To allow overriding

<details>
<summary>Show Answer Key</summary>

1. **B**: the caller injects it.
2. **A**: a decline is a normal outcome; exceptions are for "could not ask".
3. **B**: removing shifts the following items left, past the loop's position.
4. **C**: a snapshot.
5. **B**: otherwise a failed command can be "undone".
6. **D**: redo would replay onto a document that moved on.
7. **C**: Strategy is chosen from outside, State moves itself.
8. **A**: the base class owns the order.

</details>

For more practice, take the full quiz set [Behavioral patterns I](/practice/quiz/lld-behavioral-patterns-i/) (16 questions).

## Glossary

- **Strategy:** an interchangeable algorithm behind one interface, chosen by the caller.
- **Observer:** a subject that notifies many listeners without knowing them.
- **Subscription handle:** the function `subscribe` returns, which removes that subscription.
- **Snapshot:** a copy of the listener list taken before notifying.
- **Lapsed listener:** a listener that was never unsubscribed and keeps being called (and kept alive).
- **Command:** an action as an object with `execute` and `undo`.
- **History:** the stack of executed commands; redo is a second stack.
- **State:** one of the modes of a machine, with its own legal events.
- **Template Method:** a base class that fixes the order of steps and lets subclasses fill them.
- **Receiver:** the object a command acts on (the `SeatMap`).

> [!cheatsheet] Behavioral Patterns I — Master Cheat Sheet
> ### 1. Pattern Selection by Control Flow
> - **Strategy:** Swap an algorithm; the caller injects it (declines/failures return a typed result).
> - **Observer:** `1 -> N` broadcast; return an unsubscribe handle, notify a snapshot of listeners, and isolate failures.
> - **Command:** Action as an object (`execute` / `undo`); record history *after* success and clear the redo stack on a new command.
> - **State:** A state machine where each state owns its legal events and illegal events raise.
> - **Template Method:** `final run()` fixes the skeleton order while subclasses fill steps (prefer composition if inheritance grows deep).
>
> ### 2. Key Distinction
> - **Who chooses next?** Caller injects → **Strategy**. State machine transitions itself → **State**.
>
> ### 3. Design & Interview Checklist
> - [ ] Inject Strategy instead of branching on mode/algorithm flags
> - [ ] Iterate a snapshot in Observer so unsubscribing during notification never skips a listener
> - [ ] Record Commands only after `execute()` succeeds, and clear redo on new actions
> - [ ] Reject illegal transitions explicitly inside each State class

## Check yourself

> [!check]
> - I can replace an `if method == ...` chain with injected strategies
> - I can say how Strategy differs from State in one sentence
> - I can write an observer that survives unsubscribe-during-notify and a failing listener
> - I can write commands with undo and redo, recording only after success
> - I can model a small state machine where each state owns its events
> - I can say when each pattern is the wrong tool

## Go deeper on the site

- [Structural Patterns](../07-structural-patterns/README.md): the previous lecture
- [Behavioral Patterns II](../09-behavioral-patterns-ii/README.md): the next lecture
- [Design Patterns One at a Time](../25-design-patterns-one-at-a-time/README.md): each pattern with full UML
- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): the lock behind a thread-safe feed or seat map
- [Movie Ticket Booking](../16-movie-ticket-booking/README.md) and [Library & Vending Machine](../13-library-and-vending-machine/README.md): the patterns in full problems

## Further reading

- [Refactoring.Guru: Behavioral patterns](https://refactoring.guru/design-patterns/behavioral-patterns)
- [Refactoring.Guru: State vs Strategy](https://refactoring.guru/design-patterns/state)
- [Martin Fowler: Event Sourcing and Command](https://martinfowler.com/eaaDev/EventSourcing.html)
- [Python docs: typing.final](https://docs.python.org/3/library/typing.html#typing.final)

## Summary

- **Strategy vs State:** Ask who chooses the next behavior—if the caller injects the algorithm, use **Strategy**; if the object transitions itself based on current mode and rejects illegal events, use **State**.
- **Safe Observer broadcasts:** Return an unsubscribe handle, iterate over a snapshot of subscribers so mid-broadcast removals don't skip neighbors, and isolate per-listener exceptions.
- **Undoable Command history:** Encapsulate actions as objects with `execute` and `undo`, push to history only after `execute` succeeds, and clear the redo stack on any new command.
- **Fixed skeletons (Template Method):** Lock the step order in a `final run()` method and let subclasses fill hooks, switching to Strategy composition if the hierarchy deepens.
## Next

**[09 · Behavioral Patterns II](../09-behavioral-patterns-ii/README.md)**: Iterator, Chain of Responsibility, Mediator, Memento, Visitor.
