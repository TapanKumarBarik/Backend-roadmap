> **Track:** [13 · Library Management & Vending Machine](../README.md) · **Part 2 of 2**

# 13.2 · Vending Machine (State Pattern) & Interview Prep

## 4. Walkthrough B — Vending machine (State pattern)

**Requirements**

1. Insert money, pick a slot, receive the item, keep the change.
2. `cancel` refunds the balance — but **never** once the motor is running.
3. The drop sensor can report failure (jam); the customer keeps their balance.
4. All inputs (coin slot, keypad, cancel button, sensor callback) are concurrent hardware interrupts.

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> HasMoney: insert(cents)
  HasMoney --> HasMoney: insert(cents)
  HasMoney --> Idle: cancel() / refund
  HasMoney --> Dispensing: select(slot) [ok]
  Dispensing: Dispensing<br/>(rejects insert, select, cancel)
  Dispensing --> HasMoney: drop ok, balance left
  Dispensing --> Idle: drop ok, balance zero
  Dispensing --> HasMoney: jam, slot jammed
```

**The one rule that prevents the famous bug:** the state flips to `Dispensing` **before** the hardware is touched, under the same lock that `cancel()` takes. The slow hardware call runs *outside* the lock so the machine stays responsive, but while in `Dispensing` the only legal input is the sensor result.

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

**Why `SoldOut` is not a state here:** "slot empty" is data on `Slot`, not a different *mode of the machine*. A global sold-out state only helps if the whole machine behaves differently (for example, refuses coins). Say that trade-off aloud — it shows you are not pattern-hunting.

---

## 5. Concurrency & edge cases

| # | Scenario | Risk | Mitigation |
| :--- | :--- | :--- | :--- |
| 1 | Two members check out the same copy | Both see `AVAILABLE` | One lock around read-check-write; status flip inside it |
| 2 | Return + reserve interleave | Member queued behind an already-free copy | Invariant: `AVAILABLE ⇒ queue empty`; `reserve` rejects when a copy is free |
| 3 | Observer is slow or throws | Library lock held; checkout stalls | Collect events under the lock, fire **after** release |
| 4 | Hold lapses while nobody calls the library | Copy stuck `ON_HOLD` | Lazy `_expire_holds` on every command **plus** a periodic sweeper |
| 5 | Same member reserves twice | Double queue entry | Reject if in queue **or** already holding a copy |
| 6 | Fine uses wall clock | Untestable, DST bugs | Inject `clock` / `TimeProvider`; store UTC |
| 7 | Cancel during dispense | Item **and** refund (see war story) | State flips first; `Dispensing.cancel` rejects |
| 8 | Hardware jams | Money taken, no item | `on_drop_result(False)` keeps balance, marks slot jammed |
| 9 | Power loss mid-dispense | Unknown outcome on reboot | Write intent (`PENDING_DISPENSE`, slot, balance) to non-volatile storage before the motor; reconcile with the drop sensor on boot |
| 10 | Coin value ≤ 0 or float money | Negative balance, rounding | Validate input; store **integer cents** |

---

## 6. War story — refund while the motor runs

A kiosk fleet fired the dispense motor asynchronously and moved the machine to `Dispensing` only **after** the hardware ACK. Pressing **Cancel** inside that window ran `HasMoneyState.cancel()` — the balance was refunded to the card while the motor still dropped the item. Videos went viral; stock drained across campuses.

**Step 1: Async Motor Start Leaves State Stale**

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant M as Machine
  participant S as HasMoneyState

  U->>M: select(A1)
  M->>S: select
  S->>S: start motor (async)
  Note over M,S: state still HasMoney (bug)
```

**Step 2: Concurrent Cancel Refunds While Motor Drops**

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant S as HasMoneyState
  participant HW as Motor / Payments

  U->>S: cancel() via Machine
  S->>HW: refund full balance (Payments)
  HW-->>U: item drops (Motor)
  Note over U,HW: item AND refund
```

**Fix:** transition to `Dispensing` **synchronously, under the lock, before** touching hardware; `Dispensing.cancel` throws. Only the sensor callback may leave that state. Add a watchdog: no sensor event in N seconds → treat as jam → refund and mark the slot faulty.

---

## 7. Anti-patterns

| Smell | Fix |
| :--- | :--- |
| State pattern for `AVAILABLE / LOANED` | Enum + guards; states that only throw are noise |
| `switch (status)` in every vending method | State objects; one class per mode |
| `Library` calls `EmailService` directly | Observer interface; add channels without editing `Library` |
| Notifying inside the lock | Collect events, release, then fire |
| Hard-coded `0.50` per day | `FinePolicy` strategy; money as integer cents |
| `datetime.now()` sprinkled everywhere | Inject the clock; tests control time |
| `Book` class with `status` and `isbn` per copy | Split `Title` (shared) from `Copy` (state) |
| States hold the balance | Context owns data; states own behavior and stay stateless |

---

## 8. What you'd say in two minutes

> "I'd split the problem. In the library, a **Title** is shared metadata and a **Copy** carries status, so reservations are per title and checkouts per copy. Status has four labels with simple accept/reject rules, so I'd keep an **enum with guards** — a State class per label would just be classes that throw. Returns, expiry and new copies all go through one `_promote` that preserves the invariant *available means nobody is waiting*. Fines are a **Strategy**, notifications an **Observer** fired *after* the lock, and the clock is injected.
>
> The vending machine is different: insert, select and cancel genuinely mean different things in Idle, HasMoney and Dispensing, so I'd use the **State pattern** with the machine as the context owning balance and slots. Everything serializes on one lock. The key rule is flipping to Dispensing *before* touching hardware, with the slow drop call outside the lock, so Cancel mid-motor is rejected — that is the refund-plus-item bug. Jam keeps the balance; money is integer cents."

---

## 9. Interview questions

<details>
<summary><strong>1. Why enum for the library but State pattern for the vending machine? [BASIC]</strong></summary>

A copy's status mostly gates *whether* an action is allowed; the code for checkout is the same. The vending machine changes what `insert`, `select` and `cancel` *do* per mode. Use State when behavior diverges, an enum when it is a label.

</details>

<details>
<summary><strong>2. Why separate `Title` from `Copy`? [BASIC]</strong></summary>

Reservations apply to any copy of a title; checkouts and holds apply to one physical copy. Splitting avoids duplicated metadata and models who is waiting for *what*.

</details>

<details>
<summary><strong>3. Where do you notify the member, and why not inside `return_copy`'s lock? [TRICKY]</strong></summary>

Collect `(member, title, expires)` under the lock and fire after releasing it. An email gateway that takes seconds or throws would otherwise block every checkout and could deadlock if an observer calls back into the library.

</details>

<details>
<summary><strong>4. A member never collects their hold. What happens? [SCENARIO]</strong></summary>

`hold_expires` is stored with the copy. Every command lazily calls `_expire_holds`, and a scheduled sweeper does it proactively. The lapsed member is dropped and `_promote` offers the copy to the next in the FIFO queue or marks it `AVAILABLE`.

</details>

<details>
<summary><strong>5. User presses Cancel as the motor starts. [SCENARIO]</strong></summary>

State is `Dispensing` before hardware is touched, under the machine lock. `Dispensing.cancel` throws `IllegalAction`. The hardware call itself runs outside the lock, so the machine stays responsive but cannot be re-entered.

</details>

<details>
<summary><strong>6. How would you add card payments to the vending machine? [SCENARIO]</strong></summary>

Add a `PaymentMethod` strategy/port feeding `insert`-equivalent credit into the same `balance`, or add an `AwaitingAuthorization` state if authorization is asynchronous. Existing states do not change — only a transition from `Idle`.

</details>

<details>
<summary><strong>7. Power fails mid-dispense. What state does the machine boot into? [TRICKY]</strong></summary>

Persist an intent record before actuating (`PENDING_DISPENSE`, slot, balance). On boot, read it, check the drop sensor: item dropped → charge and return change; not dropped → retry once; jam → refund and mark the slot faulty. Never infer from RAM.

</details>

<details>
<summary><strong>8. When does State become an anti-pattern? [TRICKY]</strong></summary>

When most state classes throw `InvalidState` and differences are just allowed-transition rules (an order workflow with a dozen statuses). Use an enum plus a transition table, or a workflow engine; keep State classes where polymorphism removes real branching.

</details>

---

## 10. One-page cheat sheet

```text
LIBRARY
  Title (shared, immutable)  vs  Copy (status, held_for, hold_expires)
  Queue per ISBN (FIFO)      Reserve only if no copy AVAILABLE
  Invariant                  AVAILABLE  =>  queue empty
  Every free-up path         -> _promote(copy, events)
  Locking                    one lock; collect events; notify AFTER release
  Policies                   FinePolicy (strategy), clock injected, money in cents

VENDING
  Context        balance, slots, selected, lock
  States         Idle -> HasMoney -> Dispensing -> HasMoney|Idle   (stateless singletons)
  Rule           flip to Dispensing BEFORE hardware; slow I/O OUTSIDE the lock
  Cancel         refunds only in Idle/HasMoney; rejected in Dispensing
  Jam            keep balance, mark slot jammed;  power loss -> intent log + sensor

Decision test:  "Do the same methods behave differently per status?"
                no  -> enum + guards        yes -> State objects
```

---

## Further reading

- GoF: State, Observer, Strategy
- Refactoring.Guru: [State](https://refactoring.guru/design-patterns/state), [Observer](https://refactoring.guru/design-patterns/observer)
- Martin Fowler, *Patterns of Enterprise Application Architecture* — Lock granularity and transactions

## Next

**[14 · Tic-Tac-Toe & Chess](../../14-tic-tac-toe-and-chess/README.md)** — Board vs rules, Strategy-based win checking, and polymorphic chess pieces.


---

**Back to track:** [13 · Library Management & Vending Machine](../README.md)
