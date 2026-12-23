# Code a Parking Lot (MVC)

<!-- hero: lld -->
**Track 10: LLD: Practical Software Engineering and Design · Lecture 124 of 182 · Day 138** · Prerequisites: [Design a Parking Lot](../04-design-a-parking-lot/README.md).

> **Shared workbook** [Objects, games and parking · PDF](/notes/sde-program/10-lld-practical-design/01-how-to-approach-design-problems-design-a-pen.pdf) · See case 05, “A late exit arrives at a reused bay”.

> [!sixty]
> 1. **Controller.** Translate a line of input into a service call.
> 2. **Service.** Enforce payment and visit transitions.
> 3. **Repository.** Store tickets, active vehicles and available bays.
> 4. **Watch for this.** An in-memory flag cannot protect a real payment gateway against a lost reply. Record a stable payment reference and reconcile uncertain outcomes before retrying.
> 5. **Try it.** Use ENTER plate size, PAY ticket and EXIT ticket. A fixed 200-cent payment succeeds locally. Replay an old exit after the bay is reused.

## Roadmap

A driver pays for ticket T1 and leaves C1. A new driver enters C1 on T2. The first gate repeats EXIT T1. A controller that simply frees the named bay could now give the same bay to a third car.

After this lecture you will be able to do four things.

- Trace a console command.
- Separate the controller from storage.
- Guard the exit transition.
- Replay an old ticket safely.

> [!key] Separate console parsing, ticket storage and parking decisions. A repeated exit must leave the next driver’s assignment intact.

## Full lessons and diagrams

- [Thread-Safe Parking Lot](../../../lld/12-parking-lot-and-elevator/01-parking-lot-thread-safe/README.md)
- [Repository and Unit of Work](../../../lld/25-design-patterns-one-at-a-time/27-repository-and-unit-of-work/README.md)
- [Public API & Library Design: Builders, Options and Dependency Injection](../../../lld/19-api-library-design-and-di/README.md)

## A late exit arrives at a reused bay

In this console version of model–view–controller, the view prints each reply. The controller checks command shapes. The service enforces the visit rules and the repository holds the model data in memory. ENTER takes a plate and a size. PAY records a simulated flat charge of 200 cents. EXIT releases the bay once.

![T1 remains closed when another driver occupies C1.](images/case.svg)

*T1 remains closed when another driver occupies C1.*

### By hand

| Action | Ticket | C1 |
| --- | --- | --- |
| ENTER A 1 | T1 open | A |
| PAY T1 | T1 paid | A |
| EXIT T1 | T1 closed | Free |
| ENTER B 1 | T2 open | B |
| EXIT T1 again | T1 closed | B |

A compact car C arrives last. Which bay should it receive?

<details><summary>Check your reasoning</summary>

C1 is still assigned to B. L1 accepts a compact vehicle, so C receives L1. Releasing C1 on the repeated exit would create two active owners.

</details>

### How it works

Keep closed tickets as evidence of completion. A second PAY on a paid visit repeats its receipt. A second EXIT finds the closed state and skips every write. An active plate set prevents simultaneous visits under one plate. This version processes commands serially and keeps all visits until the process ends.

### Run the example

Use ENTER plate size, PAY ticket and EXIT ticket. A fixed 200-cent payment succeeds locally. Replay an old exit after the bay is reused.

````carousel

```python
class LotRepository:
    def __init__(self):
        self.free = {"C1": 1, "L1": 2}
        self.tickets = {}
        self.active = set()

class Service:
    def __init__(self, repo):
        self.repo = repo

    def enter(self, plate, size):
        db = self.repo
        if plate in db.active:
            return "already parked"
        fits = [(v, s) for s, v in db.free.items() if v >= size]
        if not fits:
            return "full"
        capacity, spot = min(fits)
        key = "T" + str(len(db.tickets) + 1)
        db.tickets[key] = [plate, spot, capacity, "open"]
        db.active.add(plate)
        del db.free[spot]
        return key + " " + spot

    def finish(self, op, key):
        db = self.repo
        ticket = db.tickets.get(key)
        if not ticket:
            return "unknown"
        plate, spot, capacity, status = ticket
        if status == "closed":
            return "closed"
        if op == "PAY":
            ticket[3] = "paid"
            return "paid 200"
        if status != "paid":
            return "pay first"
        db.free[spot] = capacity
        db.active.remove(plate)
        ticket[3] = "closed"
        return "released " + spot

def controller(line):
    p = line.split()
    if len(p) == 3 and p[0] == "ENTER" and p[2] in ("1", "2"):
        return lot.enter(p[1], int(p[2]))
    if len(p) == 2 and p[0] in ("PAY", "EXIT"):
        return lot.finish(*p)
    return "invalid"

lot = Service(LotRepository())
commands = ["ENTER A 1", "EXIT T1", "PAY T1", "EXIT T1",
            "ENTER B 1", "EXIT T1", "ENTER C 1"]
for line in commands:
    print(controller(line))
```

```text
T1 C1
pay first
paid 200
released C1
T2 C1
closed
T3 L1
```

<!-- slide -->

```javascript
class LotRepository {
  free = new Map([["C1", 1], ["L1", 2]]);
  tickets = new Map();
  active = new Set();
}

class Service {
  constructor(repo) { this.repo = repo; }
  enter(plate, size) {
    const db = this.repo;
    if (db.active.has(plate)) return "already parked";
    const fits = [...db.free].filter(([s, v]) => v >= size);
    if (!fits.length) return "full";
    const [spot, capacity] = fits.sort((a, b) => a[1] - b[1])[0];
    const key = "T" + (db.tickets.size + 1);
    db.tickets.set(key, {plate, spot, capacity, status: "open"});
    db.active.add(plate);
    db.free.delete(spot);
    return key + " " + spot;
  }
  finish(op, key) {
    const db = this.repo, ticket = db.tickets.get(key);
    if (!ticket) return "unknown";
    if (ticket.status === "closed") return "closed";
    if (op === "PAY") {
      ticket.status = "paid";
      return "paid 200";
    }
    if (ticket.status !== "paid") return "pay first";
    db.free.set(ticket.spot, ticket.capacity);
    db.active.delete(ticket.plate);
    ticket.status = "closed";
    return "released " + ticket.spot;
  }
}

function controller(line) {
  const p = line.trim().split(/\s+/);
  if (p.length === 3 && p[0] === "ENTER" && ["1", "2"].includes(p[2])) {
    return lot.enter(p[1], Number(p[2]));
  }
  if (p.length === 2 && ["PAY", "EXIT"].includes(p[0])) {
    return lot.finish(...p);
  }
  return "invalid";
}

const lot = new Service(new LotRepository());
const commands = ["ENTER A 1", "EXIT T1", "PAY T1", "EXIT T1",
                  "ENTER B 1", "EXIT T1", "ENTER C 1"];
for (const line of commands) console.log(controller(line));
```

```text
T1 C1
pay first
paid 200
released C1
T2 C1
closed
T3 L1
```

````

### Try your own commands

[Download the parking command-line lab · ZIP](/downloads/lld-practical/parking.zip). Extract the files and run `python parking.py` or `node parking.cjs`. Type one command per line. The README includes input files and expected results. Restart to reset the in-memory session.

> [!pitfall] An in-memory flag cannot protect a real payment gateway against a lost reply. Record a stable payment reference and reconcile uncertain outcomes before retrying.

## Practice

Can a different view reuse the service?

<details><summary>Reveal the answer</summary>

Yes. A test or graphical interface can call enter and finish directly with validated inputs. Changing a console message should never change which spot is assigned.

</details>

## Project

Add a STATUS command that reports each active plate and bay. Verify that failed exits, repeated payment and an unknown ticket leave the assignments unchanged.

## Interview questions

> [!interview] Where would you put a time-based parking fee?
> Store entry time on the ticket. Pass a clock and a fee policy to the service. Save the amount charged with the payment so a retry after a tariff change returns the original receipt.

## Quiz

- [Design patterns: repository and unit of work](/practice/quiz/lld-pattern-repository-unit-of-work/)
- [LLD: thread-safe parking lot](/practice/quiz/lld-thread-safe-parking-lot/)

## Glossary and cheat sheet

- **Controller** — Translate a line of input into a service call.
- **Service** — Enforce payment and visit transitions.
- **Repository** — Store tickets, active vehicles and available bays.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Parking Lot: Tickets, Plates and Level Order | Intermediate | [Solve it now](/practice/code/parking-lot-tickets/) |
| Parking Lot, Step 3: Choose the Spot | Advanced | [Solve it now](/practice/code/lld-parking-lot-3/) |
| Parking Ticket | Beginner | [Solve it now](/practice/code/oop-parking-fee/) |

## Go deeper on the site

- [Track 10 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Thread-Safe Parking Lot](../../../lld/12-parking-lot-and-elevator/01-parking-lot-thread-safe/README.md).

## Next

Previous: [Design a Parking Lot](../04-design-a-parking-lot/README.md) · Next: [Design BookMyShow](../06-design-bookmyshow/README.md) · Track overview: [Track: LLD: Practical Software Engineering and Design](../README.md)
