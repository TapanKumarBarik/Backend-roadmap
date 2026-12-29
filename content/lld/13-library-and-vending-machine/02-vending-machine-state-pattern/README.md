> **Track:** [13 · Library Management & Vending Machine](../README.md) · **Part 2 of 2**

# 13.2 · Vending Machine (State Pattern) & Interview Prep

<!-- hero: lld -->
**Low-Level Design · Lecture 13.2 · 60 minutes** · Prerequisites: [13.1 · Library Management System](../01-library-management-system/README.md), [08 · Behavioral Patterns I](../../08-behavioral-patterns-i/README.md) (State) and [10 · Concurrency-Safe Design](../../10-concurrency-safe-design/README.md).

> [!sixty]
> 1. **Use State when the same methods behave differently per mode.** In `Idle`, `HasMoney` and `Dispensing`, `insert`, `select` and `cancel` each do something different. That is the signal; a status label with guards is not.
> 2. **The context owns data, states own behaviour.** The machine holds the balance, the slots and the lock; states are small stateless objects that decide what each input does and what comes next.
> 3. **Flip to `Dispensing` before touching the hardware.** If you start the motor first, a `Cancel` in that window refunds the balance while the item still drops (the war story below).
> 4. **The slow call runs outside the lock.** The machine stays responsive; in `Dispensing` the only legal input is the sensor result.
> 5. **Failures are states, not surprises.** A jam keeps the balance and marks the slot faulty; a power cut is recovered from a durable intent record and the sensor, never from memory.

## Roadmap

*"Design a vending machine: insert money, pick a slot, get the item and change."* It is the textbook State-pattern problem and the textbook place to apply it too eagerly. This lecture builds the machine from a transition table, shows the one ordering rule that prevents a famous bug, and handles the failure modes (jam, power cut) the interviewer will push on.

After this lecture you will be able to:

- tell when State is worth it, and when an enum with guards is enough
- draw the transition table and turn it into states
- place the state flip and the lock correctly around slow hardware
- explain why a jam keeps the balance
- recover after a power cut from a durable intent
- say why `SoldOut` is data on a slot, not a machine state

> [!key] **Flip the state first, call the slow hardware outside the lock, and make every failure path an explicit transition.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `VendingMachine → VendingState` with `Idle`, `HasMoney`, `Dispensing`. PDF: [Library & Vending Machine case study](/notes/lld-study-pack/lld-case-13-library-and-vending-machine.pdf). More hands-on: [Vending Machine](/practice/code/lld-vending-machine/).

## A puzzle: cancel while the motor runs

A kiosk starts the dispense motor asynchronously and only moves the machine to `Dispensing` after the motor acknowledges. A user presses **Cancel** between the two. What does the user end up with?

```python
state, balance, item_dropped, refund = "HasMoney", 100, False, 0

item_dropped = True          # motor started: the item will drop
# cancel arrives before the state flipped:
if state == "HasMoney":
    refund, balance, state = balance, 0, "Idle"
print(item_dropped, refund, state)
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
True 100 Idle
```

**The item and the refund.** The state was still `HasMoney`, so `cancel` was legal and refunded the whole balance while the motor dropped the item. Repeat it across a fleet and stock drains. The fix is an *ordering rule*, not a cleverer cancel: the state must already be `Dispensing` when the hardware is touched.

</details>

## When this shows up in an interview

| Question to ask | Why it changes the design |
| :--- | :--- |
| Coins, bills, cards? Change? | The scope of money handling |
| Is the dispensing hardware slow or fallible? | Drives the `Dispensing` state and jam handling |
| Are inputs concurrent (keypad, coin slot, cancel, sensor)? | One lock and rejected inputs per state |
| What if power fails mid-dispense? | A durable intent and a recovery step |

```mermaid
flowchart TD
  M["VendingMachine: context"] --> S["VendingState"]
  S -.-> Idle["Idle"]
  S -.-> Has["HasMoney"]
  S -.-> Disp["Dispensing"]
  M --> H["Hardware port"]
```

| Concept | Class | Idea |
| :--- | :--- | :--- |
| Mode of the machine | `Idle`, `HasMoney`, `Dispensing` | State (stateless singletons) |
| Balance, slots, selected slot | `VendingMachine` | The context owns data; states own behaviour |
| Physical drop | `Hardware.drop(slot)` | A port: fakeable in tests |
| Mutual exclusion | One lock on the machine | Coin slot, keypad, cancel all serialise |

## Step 1: the transition table

### By hand

Write what each input does in each state. The *table* is the design; the classes are just its columns.

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> HasMoney: insert
  HasMoney --> HasMoney: insert
  HasMoney --> Idle: cancel
  HasMoney --> Dispensing: select ok
  Dispensing --> HasMoney: sold or jam
  Dispensing --> Idle: sold, zero left
```

| Input | `Idle` | `HasMoney` | `Dispensing` |
| :--- | :--- | :--- | :--- |
| `insert(c)` | balance += c, go `HasMoney` | balance += c | **reject** (busy) |
| `select(s)` | reject (insert money first) | check slot, price; go `Dispensing` | **reject** (busy) |
| `cancel()` | nothing to refund | refund balance, go `Idle` | **reject** (busy) |
| sensor result | not expected | not expected | sold: back to `HasMoney` or `Idle`; jam: back to `HasMoney` |

Notice the **third column is almost all rejections**. That is fine: it is exactly the guarantee we want, and it is why the state has to be set *before* the hardware runs.

## Step 2: enum with a switch, or State objects?

### Step 1: the switch version

```python
def insert(state, balance, cents):
    if state == "Idle":
        return "HasMoney", balance + cents
    if state == "HasMoney":
        return "HasMoney", balance + cents
    if state == "Dispensing":
        raise RuntimeError("busy")


print(insert("Idle", 0, 100), insert("HasMoney", 100, 50))
```

```text
('HasMoney', 100) ('HasMoney', 150)
```

With three states and three inputs that is nine branches spread over three methods, and adding `OutOfService` means touching all three. The State pattern turns the **columns** of the table into classes, so each state's behaviour lives together:

### Step 2: the State version

```python
class Idle:
    def insert(self, m, cents):
        m.balance += cents
        m.state = HasMoney()

    def cancel(self, m):
        return 0


class HasMoney:
    def insert(self, m, cents):
        m.balance += cents

    def cancel(self, m):
        refund, m.balance = m.balance, 0
        m.state = Idle()
        return refund


class Dispensing:
    def insert(self, m, cents):
        raise RuntimeError("busy")

    def cancel(self, m):
        raise RuntimeError("busy")


class Machine:
    def __init__(self):
        self.balance, self.state = 0, Idle()


m = Machine()
m.state.insert(m, 100)
m.state.insert(m, 50)
print(type(m.state).__name__, m.balance)
m.state = Dispensing()
try:
    m.state.cancel(m)
except RuntimeError as e:
    print("cancel ->", e)
m.state = HasMoney()
print(m.state.cancel(m), type(m.state).__name__)
```

```text
HasMoney 150
cancel -> busy
150 Idle
```

Adding `OutOfService` is one new class. The machine (context) owns `balance`; the states own behaviour and hold no data of their own, so they can be shared singletons.

**Do not overdo it:** if most of your state classes only throw `InvalidState`, you have an enum and a transition table dressed up as classes. The library's copy status ([13.1](../01-library-management-system/README.md)) is that case.

## Step 3: flip first, then the hardware

### By hand

`select` has three phases: **validate** (slot exists, in stock, enough balance), **flip** to `Dispensing`, then **drop**. The slow drop runs after the flip and (in threaded code) outside the lock, so the machine stays responsive but cannot be re-entered.

### Step 1: a drop that tries to cancel

```python
class Machine:
    def __init__(self, drop):
        self.state, self.balance, self.drop = "HasMoney", 100, drop

    def cancel(self):
        if self.state == "Dispensing":
            raise RuntimeError("busy")
        refund, self.balance, self.state = self.balance, 0, "Idle"
        return refund

    def select(self, price):
        self.state = "Dispensing"                       # 1. flip FIRST
        sold = self.drop()                              # 2. then the slow hardware
        self.balance -= price if sold else 0
        self.state = "HasMoney" if self.balance else "Idle"
        return "sold" if sold else "jam"


def impatient_user():
    try:
        m.cancel()                                      # pressed during the motor run
    except RuntimeError as e:
        print("cancel during drop ->", e)
    return True


m = Machine(impatient_user)
print(m.select(60), m.balance, m.state)
print(m.cancel(), m.state)
```

```text
cancel during drop -> busy
sold 40 HasMoney
40 Idle
```

The cancel pressed mid-drop was **rejected**, the sale completed, the 40 cents of change were still refundable afterwards, and the user never got item and refund together. Compare it with the puzzle, which had the same two events in the opposite order. You build the full machine in the editor below.

### Step 2: a jam keeps the money

If `drop` reports a jam (or raises), the sale did not happen. Keep the **balance**, mark the slot jammed so it is never sold again, and return to `HasMoney` so the customer can pick another item or cancel for a full refund. A watchdog covers a sensor that never reports: no event in N seconds counts as a jam.

## Step 4: power loss mid-dispense

RAM is gone after a power cut, so the machine must never infer what happened from memory. **Write the intent first**, to non-volatile storage, *before* the motor starts: `(slot, price, balance)`. On boot, read it and ask the drop sensor.

### Step 1: three readings, three outcomes

```python
def recover(intent, sensor):
    if intent is None:
        return ("none", 0, None)
    slot, price, balance = intent
    if sensor == "dropped":
        return ("sold", balance - price, None)
    if sensor == "jam":
        return ("refund", balance, slot)
    return ("retry", 0, None)


print(recover(("A1", 65, 100), "dropped"))
print(recover(("A1", 65, 100), "not_dropped"))
print(recover(("A1", 65, 100), "jam"))
print(recover(None, "dropped"))
```

```text
('sold', 35, None)
('retry', 0, None)
('refund', 100, 'A1')
('none', 0, None)
```

The item fell: complete the sale and give back 35. It never moved: retry once, the balance is still held. It jammed: refund everything and flag the slot. With no intent record there is nothing to do. This is a good function to test exhaustively because it only runs in the worst moment. You write it in the editor below.

## Step 5: the full threaded code

````carousel
```python
from __future__ import annotations

import threading
from abc import ABC, abstractmethod
from dataclasses import dataclass


class IllegalAction(Exception):
    pass


class Hardware(ABC):  # port: the optical drop sensor is real; tests fake it
    @abstractmethod
    def drop(self, slot_id: str) -> bool: ...


@dataclass
class Slot:
    price_cents: int
    qty: int
    jammed: bool = False


class VendingState(ABC):
    """Default = reject. Concrete states override only what they allow."""

    def insert(self, m: "VendingMachine", cents: int) -> None:
        raise IllegalAction(f"{type(self).__name__}: cannot insert")

    def select(self, m: "VendingMachine", slot_id: str) -> None:
        raise IllegalAction(f"{type(self).__name__}: cannot select")

    def cancel(self, m: "VendingMachine") -> int:
        raise IllegalAction(f"{type(self).__name__}: cannot cancel")

    def on_drop_result(self, m: "VendingMachine", ok: bool) -> None:
        raise IllegalAction(f"{type(self).__name__}: unexpected sensor event")


class IdleState(VendingState):
    def insert(self, m, cents):
        m.balance += cents
        m.state = HAS_MONEY

    def cancel(self, m):
        return 0  # nothing to refund


class HasMoneyState(VendingState):
    def insert(self, m, cents):
        m.balance += cents

    def select(self, m, slot_id):
        slot = m.slots.get(slot_id)
        if slot is None or slot.qty <= 0 or slot.jammed:
            raise IllegalAction("slot unavailable")
        if m.balance < slot.price_cents:
            raise IllegalAction(f"need {slot.price_cents - m.balance} more cents")
        m.selected = slot_id
        m.state = DISPENSING  # flip BEFORE any hardware call

    def cancel(self, m):
        refund, m.balance = m.balance, 0
        m.state = IDLE
        return refund


class DispensingState(VendingState):
    def on_drop_result(self, m, ok):
        slot = m.slots[m.selected]
        if ok:
            slot.qty -= 1
            m.balance -= slot.price_cents
        else:
            slot.jammed = True  # customer keeps their balance
        m.selected = None
        m.state = HAS_MONEY if m.balance > 0 else IDLE


IDLE, HAS_MONEY, DISPENSING = IdleState(), HasMoneyState(), DispensingState()  # stateless singletons


class VendingMachine:
    def __init__(self, hardware: Hardware, slots: dict[str, Slot]) -> None:
        self._hw, self.slots = hardware, slots
        self._lock = threading.Lock()
        self.balance, self.selected, self.state = 0, None, IDLE

    def insert(self, cents: int) -> None:
        if cents <= 0:
            raise ValueError("coin must be positive")
        with self._lock:
            self.state.insert(self, cents)

    def cancel(self) -> int:
        with self._lock:
            return self.state.cancel(self)

    def select(self, slot_id: str) -> bool:
        with self._lock:
            self.state.select(self, slot_id)  # already Dispensing when this returns
            job = self.selected
        ok = self._hw.drop(job)  # slow I/O outside the lock
        with self._lock:
            self.state.on_drop_result(self, ok)
        return ok


if __name__ == "__main__":
    class FakeHardware(Hardware):
        def __init__(self, ok: bool = True) -> None:
            self.ok, self.during_drop = ok, None

        def drop(self, slot_id: str) -> bool:
            if self.during_drop:
                self.during_drop()  # a button press mid-motor
            return self.ok

    hw = FakeHardware()
    vm = VendingMachine(hw, {"A1": Slot(150, 2), "B1": Slot(100, 1)})

    vm.insert(100)
    vm.insert(100)
    try:
        vm.select("ZZ")
        raise SystemExit("unknown slot must fail")
    except IllegalAction:
        pass

    blocked = []

    def press_cancel() -> None:
        try:
            vm.cancel()
        except IllegalAction:
            blocked.append(True)

    hw.during_drop = press_cancel
    assert vm.select("A1") is True
    assert blocked == [True], "cancel mid-dispense must be rejected"
    assert vm.cancel() == 50, "change after a 150c item from 200c"
    assert vm.slots["A1"].qty == 1

    hw.during_drop, hw.ok = None, False  # jam
    vm.insert(100)
    assert vm.select("B1") is False and vm.slots["B1"].jammed
    assert vm.cancel() == 100, "jam keeps the customer's money"
    print("vending ok")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;

namespace Lld.Vending;

public sealed class IllegalActionException(string message) : Exception(message);

public interface IHardware
{
    bool Drop(string slotId); // true = drop sensor saw the item fall
}

public sealed class Slot(int priceCents, int qty)
{
    public int PriceCents { get; } = priceCents;
    public int Qty { get; set; } = qty;
    public bool Jammed { get; set; }
}

public abstract class VendingState
{
    public virtual void Insert(VendingMachine m, int cents) => Reject("insert");
    public virtual void Select(VendingMachine m, string slotId) => Reject("select");
    public virtual int Cancel(VendingMachine m) { Reject("cancel"); return 0; }
    public virtual void OnDropResult(VendingMachine m, bool ok) => Reject("sensor event");

    private void Reject(string action) =>
        throw new IllegalActionException($"{GetType().Name}: cannot {action}");
}

public sealed class IdleState : VendingState
{
    public override void Insert(VendingMachine m, int cents)
    {
        m.Balance += cents;
        m.State = VendingMachine.HasMoney;
    }

    public override int Cancel(VendingMachine m) => 0;
}

public sealed class HasMoneyState : VendingState
{
    public override void Insert(VendingMachine m, int cents) => m.Balance += cents;

    public override void Select(VendingMachine m, string slotId)
    {
        if (!m.Slots.TryGetValue(slotId, out var slot) || slot.Qty <= 0 || slot.Jammed)
            throw new IllegalActionException("slot unavailable");
        if (m.Balance < slot.PriceCents)
            throw new IllegalActionException($"need {slot.PriceCents - m.Balance} more cents");

        m.Selected = slotId;
        m.State = VendingMachine.Dispensing; // flip BEFORE any hardware call
    }

    public override int Cancel(VendingMachine m)
    {
        var refund = m.Balance;
        m.Balance = 0;
        m.State = VendingMachine.Idle;
        return refund;
    }
}

public sealed class DispensingState : VendingState
{
    public override void OnDropResult(VendingMachine m, bool ok)
    {
        var slot = m.Slots[m.Selected!];
        if (ok)
        {
            slot.Qty--;
            m.Balance -= slot.PriceCents;
        }
        else
        {
            slot.Jammed = true; // customer keeps their balance
        }
        m.Selected = null;
        m.State = m.Balance > 0 ? VendingMachine.HasMoney : VendingMachine.Idle;
    }
}

public sealed class VendingMachine(IHardware hardware, Dictionary<string, Slot> slots)
{
    public static readonly VendingState Idle = new IdleState();
    public static readonly VendingState HasMoney = new HasMoneyState();
    public static readonly VendingState Dispensing = new DispensingState();

    private readonly object _gate = new();

    public Dictionary<string, Slot> Slots { get; } = slots;
    public VendingState State { get; set; } = Idle;
    public int Balance { get; set; }
    public string? Selected { get; set; }

    public void Insert(int cents)
    {
        if (cents <= 0) throw new ArgumentOutOfRangeException(nameof(cents));
        lock (_gate) State.Insert(this, cents);
    }

    public int Cancel()
    {
        lock (_gate) return State.Cancel(this);
    }

    public bool Select(string slotId)
    {
        string job;
        lock (_gate)
        {
            State.Select(this, slotId); // already Dispensing when this returns
            job = Selected!;
        }

        var ok = hardware.Drop(job); // slow I/O outside the lock

        lock (_gate) State.OnDropResult(this, ok);
        return ok;
    }
}

public static class Program
{
    private sealed class FakeHardware : IHardware
    {
        public bool Ok = true;
        public Action? DuringDrop;

        public bool Drop(string slotId)
        {
            DuringDrop?.Invoke(); // a button press mid-motor
            return Ok;
        }
    }

    public static void Main()
    {
        var hw = new FakeHardware();
        var vm = new VendingMachine(hw, new() { ["A1"] = new Slot(150, 2), ["B1"] = new Slot(100, 1) });

        vm.Insert(100);
        vm.Insert(100);
        try { vm.Select("ZZ"); throw new Exception("unknown slot must fail"); }
        catch (IllegalActionException) { }

        var blocked = false;
        hw.DuringDrop = () =>
        {
            try { vm.Cancel(); }
            catch (IllegalActionException) { blocked = true; }
        };
        if (!vm.Select("A1")) throw new Exception("drop failed");
        if (!blocked) throw new Exception("cancel mid-dispense must be rejected");
        if (vm.Cancel() != 50) throw new Exception("change");
        if (vm.Slots["A1"].Qty != 1) throw new Exception("stock");

        hw.DuringDrop = null;
        hw.Ok = false; // jam
        vm.Insert(100);
        if (vm.Select("B1") || !vm.Slots["B1"].Jammed) throw new Exception("jam handling");
        if (vm.Cancel() != 100) throw new Exception("jam keeps the money");
        Console.WriteLine("vending ok");
    }
}
```
````

**Why `SoldOut` is not a state here:** "slot empty" is data on a `Slot`, not a different *mode of the machine*. A global sold-out state only helps if the whole machine behaves differently (for example, refuses coins). Say that trade-off aloud: it shows you are not hunting for patterns.

## Concurrency and edge cases

| # | Scenario | Risk | Mitigation |
| :--- | :--- | :--- | :--- |
| 1 | Cancel during dispense | Item **and** refund | The state flips first; `Dispensing.cancel` rejects |
| 2 | Hardware jams | Money taken, no item | `on_drop_result(False)` keeps the balance, marks the slot jammed |
| 3 | Power loss mid-dispense | Unknown outcome on reboot | Write the intent to durable storage first; reconcile with the sensor on boot |
| 4 | Coin value of zero or less, or a float | A negative balance, rounding | Validate the input; store **integer cents** |
| 5 | Two inputs at once (coin and keypad) | A race on the balance | One lock on the machine; states are stateless |
| 6 | The sensor never reports | The machine stuck in `Dispensing` | A watchdog: no event in N seconds counts as a jam |

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| Only two states with trivial rules | A boolean or an enum and a switch |
| Most state classes just throw | An enum plus a transition table, or a workflow engine |
| One input, one output | A function |
| The "state" is really data (slot empty) | A field on the slot |

## Which tool?

| You see | Do this |
| :--- | :--- |
| The same input means different things per mode | State objects |
| A slow, fallible device | A port (an interface) and an explicit `Dispensing` state |
| "What if the user cancels during the drop?" | Flip the state first; reject in `Dispensing` |
| "What if the machine loses power?" | A durable intent and a recovery step |
| "Add card payments" | A `PaymentMethod` strategy crediting the same balance |

## A recipe

```mermaid
flowchart TD
  A["Clarify money, hardware, concurrency"] --> B["Write the transition table"]
  B --> C["Context owns data, states own behaviour"]
  C --> D["Flip to Dispensing before hardware"]
  D --> E["Drop outside the lock"]
  E --> F["Jam and power loss as transitions"]
```

## Tricks and traps

| Smell | Fix |
| :--- | :--- |
| State pattern for `AVAILABLE` and `LOANED` | An enum and guards: states that only throw are noise |
| A `switch (status)` in every vending method | State objects: one class per mode |
| States hold the balance | The context owns data; states stay stateless |
| Starting the motor, then changing state | Flip the state first, under the lock |
| Calling the hardware while holding the lock | Do the slow call outside; reject inputs by state |
| Float money | Integer cents |
| Inferring state after a reboot from RAM | A durable intent and the sensor |

> [!pitfall] **War story: refund while the motor runs.** A kiosk fleet fired the dispense motor asynchronously and moved the machine to `Dispensing` only **after** the hardware acknowledged. Pressing **Cancel** inside that window ran `HasMoney.cancel()`: the balance was refunded to the card while the motor still dropped the item. Videos went viral and stock drained across campuses. **Fix:** transition to `Dispensing` **synchronously, under the lock, before** touching the hardware; `Dispensing.cancel` throws; only the sensor callback may leave that state; add a watchdog that treats silence as a jam.

## Real-world examples

- **Payment terminals:** `Idle`, `Authorising`, `Capturing`, with the card reader as a fallible port.
- **Order lifecycles:** `Created`, `Paid`, `Shipped`: a State when each step changes what the operations do.
- **Printers and 3D printers:** `Idle`, `Printing`, `Paused`, `Error`, where *pause* only makes sense in one state.
- **Traffic lights and turnstiles:** the classic state machines.

## Practice

Try each item before opening the answer.

### 1. By hand

Using the table, what happens if the user inserts a coin while the machine is `Dispensing`?

<details>
<summary>Answer</summary>

The insert is **rejected** (busy): the coin slot is locked out while the motor runs, so the balance cannot change under the sale in progress. The coin is returned by the hardware or never accepted.

</details>

### 2. Predict the output

```python
state, balance = "HasMoney", 70


def cancel():
    global state, balance
    if state == "Dispensing":
        raise RuntimeError("busy")
    refund, balance, state = balance, 0, "Idle"
    return refund


print(cancel(), state, balance)
```

<details>
<summary>Answer</summary>

```text
70 Idle 0
```

In `HasMoney` a cancel refunds the whole balance and returns to `Idle`.

</details>

### 3. Find the bug

```python
state = "HasMoney"


def select(drop):
    global state
    ok = drop()
    state = "Dispensing"
    return ok


print(select(lambda: state))
```

What does it print, and what is wrong with the order?

<details>
<summary>Answer</summary>

```text
HasMoney
```

While `drop()` ran the state was still `HasMoney`, so a cancel at that moment would have been legal (item and refund). The state must be set to `Dispensing` **before** the hardware is called.

</details>

### 4. Is `SoldOut` a state?

An interviewer suggests a `SoldOut` state when every slot is empty. Do you agree?

<details>
<summary>Answer</summary>

Only if the whole machine behaves differently, for example refuses coins. Usually "slot empty" is **data** on a slot, and `select` just reports "sold out". Adding the state would be pattern-hunting; say that out loud and offer it only if the requirement says the machine should stop accepting money.

</details>

### 5. A jam

The drop sensor reports a jam after the user paid 100 for a 65-cent item. What happens to the 100?

<details>
<summary>Answer</summary>

It is **kept as the balance**. The slot is marked jammed (never sold again), the state returns to `HasMoney`, and the user can pick another item or cancel for a full 100 refund.

</details>

### 6. Power cut

Power fails right after the motor starts. What state does the machine boot into, and how does it know?

<details>
<summary>Answer</summary>

It reads the durable intent record `(slot, price, balance)` written before the motor started, then asks the drop sensor: *dropped* means complete the sale and return change; *not dropped* means retry once; *jam* means refund and flag the slot. Never infer from RAM.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Vending Machine: Flip the State Before the Hardware](/practice/code/vending-dispense-flow/):** three states, a hardware port that tries to cancel, and a jam that keeps the balance.
- **[Vending Machine: Recover After a Power Cut](/practice/code/vending-power-recovery/):** decide the outcome from the intent record and the sensor.

More: [Vending Machine](/practice/code/lld-vending-machine/) and [State Machine Vending Flow](/practice/code/python-pattern-state-vending/).

## What you'd say in two minutes

> "The vending machine is where State pays off: `insert`, `select` and `cancel` genuinely mean different things in `Idle`, `HasMoney` and `Dispensing`, so I'd use State objects with the machine as the context owning balance and slots. States are stateless, everything serialises on one lock, and money is integer cents. The key rule is to flip to `Dispensing` *before* touching the hardware, with the slow drop call outside the lock, so a Cancel mid-motor is rejected: that is the refund-plus-item bug. A jam keeps the balance and marks the slot faulty. For power loss I'd write an intent record to durable storage before the motor runs and reconcile with the drop sensor on boot. And I'd say that `SoldOut` is data on a slot, not a machine state, and that the library copy was an enum because its methods did not change per status."

## Mini interview Q&A

<details>
<summary><strong>1. Why State here and an enum in the library? [BASIC]</strong></summary>

A copy's status mostly gates *whether* an action is allowed; the code for checkout is the same. The machine changes what `insert`, `select` and `cancel` *do* per mode. State when behaviour diverges, an enum when it is a label.

</details>

<details>
<summary><strong>2. User presses Cancel as the motor starts. [SCENARIO]</strong></summary>

The state is `Dispensing` before hardware is touched, under the machine lock. `Dispensing.cancel` throws. The hardware call itself runs outside the lock, so the machine stays responsive but cannot be re-entered.

</details>

<details>
<summary><strong>3. How would you add card payments? [SCENARIO]</strong></summary>

A `PaymentMethod` strategy or port that credits the same `balance`, or an `AwaitingAuthorization` state if authorisation is asynchronous. Existing states do not change; only a transition from `Idle` is added.

</details>

<details>
<summary><strong>4. Power fails mid-dispense. [TRICKY]</strong></summary>

Persist an intent record before actuating. On boot read it and check the sensor: dropped completes the sale and returns change; not dropped retries once; jam refunds and marks the slot faulty. Never infer from RAM.

</details>

<details>
<summary><strong>5. When does State become an anti-pattern? [TRICKY]</strong></summary>

When most state classes throw `InvalidState` and the differences are just allowed-transition rules (an order workflow with a dozen statuses). Use an enum plus a transition table, or a workflow engine.

</details>

<details>
<summary><strong>6. Why do states hold no data? [BASIC]</strong></summary>

The context owns the balance and slots, so states can be shared singletons and the data has one owner (and one lock).

</details>

<details>
<summary><strong>7. Where does the lock go and what runs outside it? [TRICKY]</strong></summary>

One lock on the machine covers validation, the state flip and the result handling. The slow hardware call runs outside it; while it runs the state is `Dispensing`, which rejects every input except the sensor result.

</details>

<details>
<summary><strong>8. The sensor never reports. [SCENARIO]</strong></summary>

A watchdog: no sensor event in N seconds is treated as a jam. Refund (or keep the balance) and mark the slot faulty so the machine does not stay stuck in `Dispensing`.

</details>

## Quiz

1. When is the State pattern justified?
   - A) Whenever there is a status field
   - B) When the same methods behave differently per mode
   - C) Only with hardware
   - D) Never
2. In the vending machine, who owns the balance?
   - A) Each state
   - B) The coin slot
   - C) The context (the machine)
   - D) The hardware
3. What is the famous bug?
   - A) Cancel during the motor run refunds while the item drops
   - B) Coins are counted twice
   - C) The sign flickers
   - D) Slots are renumbered
4. What is the fix?
   - A) Disable the cancel button
   - B) Flip to `Dispensing` before touching the hardware, under the lock
   - C) Delay the motor
   - D) Refund twice
5. Where does the slow hardware call run?
   - A) Inside the lock
   - B) Outside the lock, after the state has flipped
   - C) Before the state flips
   - D) In a state constructor
6. A jam happens. What happens to the balance?
   - A) It is lost
   - B) It is refunded to the card automatically
   - C) It is kept, the slot is marked jammed, and the user can choose again or cancel
   - D) It is doubled
7. How does the machine recover from a power cut?
   - A) From RAM
   - B) From a durable intent record and the drop sensor
   - C) By guessing
   - D) By rebooting twice
8. Why is `SoldOut` not a machine state?
   - A) States are expensive
   - B) The hardware forbids it
   - C) It would need a new thread
   - D) A slot being empty is data on the slot, not a different mode of the whole machine

<details>
<summary>Show Answer Key</summary>

1. **B**: the signal is divergent behaviour.
2. **C**: the context owns data.
3. **A**: item and refund.
4. **B**: flip first.
5. **B**: outside the lock, after the flip.
6. **C**: a jam is not a sale.
7. **B**: durable intent plus the sensor.
8. **D**: data, not a mode.

</details>

For more practice, take the full quiz set [Vending machine and the State pattern](/practice/quiz/lld-vending-machine-state/) (16 questions).

## Glossary

- **State pattern:** an object delegates behaviour to its current state, which also chooses the next state.
- **Context:** the object that owns the data and holds the current state.
- **Port:** an interface to a device, so tests can fake it.
- **Intent record:** a durable note of what was about to happen.
- **Watchdog:** a timer that treats silence as failure.
- **Idempotent:** doing it twice has the same effect as once.
- **Jam:** the item did not drop; the sale did not happen.

## One-page cheat sheet

> [!cheatsheet] Vending Machine (State Pattern) — Master Cheat Sheet
> ### 1. State Machine & Context
> - **Stateless Singletons:** `Idle → HasMoney → Dispensing → HasMoney | Idle` with `balance`, `slots`, `selected`, and `lock` held on the machine context.
> - **Data vs. State:** `SoldOut` is slot data (quantity `0`), not a machine-wide state.
> - **Enum vs. State Test:** Ask *"Do the same methods behave differently per status?"*—no → `Enum` + guards; yes → `State` objects.
>
> ### 2. Hardware I/O & Failure Paths
> - **Flip Before Hardware:** Transition to `Dispensing` inside the lock, then release the lock before calling slow motor/dispenser hardware.
> - **Explicit Failure Transitions:** Reject `cancel` while `Dispensing`; on jam, preserve `balance` and mark the slot jammed; recover from power loss via an intent log + sensor check.
> - **Exact Money:** Track all balances and prices in integer cents.
>
> ### 3. Interview Verification Checklist
> - [ ] Flip state to `Dispensing` *before* releasing the lock for hardware I/O
> - [ ] Reject concurrent `cancel()` or `insert_coin()` calls during `Dispensing`
> - [ ] Handle motor jams and power-loss recovery explicitly without losing user balance

## Check yourself

> [!check]
> - I can tell when State is justified and when an enum is enough
> - I can draw the transition table and derive the states
> - I can place the state flip and the lock around slow hardware
> - I can explain why a jam keeps the balance
> - I can recover after a power cut from an intent record
> - I can say why `SoldOut` is data, not a state

## Go deeper on the site

- [13.1 · Library Management System](../01-library-management-system/README.md): the enum-with-guards counterpart
- [Behavioral Patterns I](../../08-behavioral-patterns-i/README.md): State in isolation
- [12.2 · Elevator System](../../12-parking-lot-and-elevator/02-elevator-state-and-strategy/README.md): another state machine, with a strategy over it
- [Tic-Tac-Toe & Chess](../../14-tic-tac-toe-and-chess/README.md): the next lecture

## Further reading

- [Refactoring Guru: State](https://refactoring.guru/design-patterns/state)
- [Wikipedia: Finite-state machine](https://en.wikipedia.org/wiki/Finite-state_machine)
- [Martin Fowler: Money pattern](https://martinfowler.com/eaaCatalog/money.html)

## Summary

- **State pattern for changing behavior:** Model `Idle`, `HasMoney`, and `Dispensing` as stateless state singletons because operations like `cancel()` and `select()` behave differently in each state.
- **Lock-free hardware calls:** Flip the machine state to `Dispensing` under the lock, release the lock, run the slow dispenser motor, then re-acquire the lock to finalize.
- **Explicit failure paths:** Reject cancellations during `Dispensing`, preserve user balance on slot jams, and use an intent log plus drop-sensor check for power-loss recovery.
- **Clean boundaries:** Keep `SoldOut` as per-slot inventory data rather than a machine state, and represent all currency in integer cents.

## Next

**[14 · Tic-Tac-Toe & Chess](../../14-tic-tac-toe-and-chess/README.md)**: games with rules, turns and move legality.
