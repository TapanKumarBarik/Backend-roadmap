# Code BookMyShow

<!-- hero: lld -->
**Track 10: LLD: Practical Software Engineering and Design · Lecture 126 of 182 · Day 140** · Prerequisites: [Design BookMyShow](../06-design-bookmyshow/README.md).

> **Shared workbook** [Bookings and shared expenses · PDF](/notes/sde-program/10-lld-practical-design/06-design-bookmyshow.pdf) · See case 07, “The clock reaches the hold deadline”.

> [!sixty]
> 1. **Clock.** A hold remains valid while now is strictly before its deadline.
> 2. **Identity.** Each new reservation gets a different hold ID.
> 3. **Confirmation.** Only the recorded owner can confirm an active hold.
> 4. **Watch for this.** If a stale callback looks up the seat alone, it can accidentally confirm another customer’s hold. Always look up the requested hold and verify its owner.
> 5. **Try it.** HOLD takes a user and one or more seats. TICK advances one minute. CONFIRM takes a user and hold ID. Watch what happens to a delayed callback.

## Roadmap

Ana has two minutes to confirm H1. At minute two Bo acquires A2. A delayed message then asks to confirm Ana’s original reservation. Track the hold object that each command can actually change.

After this lecture you will be able to do four things.

- Run a reservation transcript.
- Advance a test clock.
- Check the expiration boundary.
- Replay a confirmation.

> [!key] Use a manual clock to reproduce a late booking callback and show how a hold ID keeps two customers’ reservations separate.

## Full lessons and diagrams

- [Movie Ticket Booking: Seat Holds and Optimistic Locking](../../../lld/16-movie-ticket-booking/README.md)
- [Repository and Unit of Work](../../../lld/25-design-patterns-one-at-a-time/27-repository-and-unit-of-work/README.md)

## The clock reaches the hold deadline

Use a single show with seats A1 to A3. The controller accepts HOLD, TICK and CONFIRM. The Show model owns its clock, seat map and hold records. The view prints the response. A manual clock turns a timing race into a short repeatable transcript. CONFIRM stands in for a verified payment result.

![A2 has a new owner at the deadline. H1 can no longer confirm.](images/case.svg)

*A2 has a new owner at the deadline. H1 can no longer confirm.*

### By hand

| Minute | Command | Result |
| --- | --- | --- |
| 0 | HOLD Ana A1 A2 | H1 |
| 1 | TICK | time 1 |
| 2 | TICK | time 2 |
| 2 | HOLD Bo A2 | H2 |
| 2 | CONFIRM Ana H1 | expired |

Why can Bo take A2 even though no cleanup task has run?

<details><summary>Check your reasoning</summary>

The availability check reads the current time. At time 2 the exclusive deadline has passed. The old record can remain for history without blocking a valid new claim.

</details>

### How it works

Each booked seat points to the same hold object as its ID in the holds map. Setting paid once confirms the entire group. Replacement is allowed only after expiry and the clock never moves backward. Those rules mean an unexpired group cannot have lost a seat in this model. A system supporting early release must also check ownership or invalidate the old hold.

### Run the example

HOLD takes a user and one or more seats. TICK advances one minute. CONFIRM takes a user and hold ID. Watch what happens to a delayed callback.

````carousel

```python
class Show:
    def __init__(self):
        self.now = 0
        self.seats = {}
        self.holds = {}

    def live(self, h):
        return h["paid"] or self.now < h["until"]

    def hold(self, user, seats):
        if not seats or len(set(seats)) != len(seats):
            return "invalid"
        for s in seats:
            if s not in ("A1", "A2", "A3"):
                return "invalid"
            if s in self.seats and self.live(self.seats[s]):
                return "blocked"
        key = "H" + str(len(self.holds) + 1)
        h = {"user": user, "until": self.now + 2, "paid": False}
        self.holds[key] = h
        for s in seats:
            self.seats[s] = h
        return key

    def confirm(self, user, key):
        h = self.holds.get(key)
        if not h or user != h["user"]:
            return "denied"
        if not self.live(h):
            return "expired"
        h["paid"] = True
        return "booked " + key

def controller(line):
    p = line.split()
    if p == ["TICK"]:
        show.now += 1
        return "time " + str(show.now)
    if len(p) >= 3 and p[0] == "HOLD":
        return show.hold(p[1], p[2:])
    if len(p) == 3 and p[0] == "CONFIRM":
        return show.confirm(p[1], p[2])
    return "invalid"

show = Show()
commands = ["HOLD Ana A1 A2", "HOLD Bo A2 A3", "TICK", "TICK",
            "HOLD Bo A2", "CONFIRM Ana H1", "CONFIRM Bo H2"]
for line in commands:
    print(controller(line))
```

```text
H1
blocked
time 1
time 2
H2
expired
booked H2
```

<!-- slide -->

```javascript
class Show {
  now = 0;
  seats = new Map();
  holds = new Map();

  live(h) { return h.paid || this.now < h.until; }

  hold(user, seats) {
    if (!seats.length || new Set(seats).size !== seats.length) {
      return "invalid";
    }
    for (const s of seats) {
      if (!["A1", "A2", "A3"].includes(s)) return "invalid";
      if (this.seats.has(s) && this.live(this.seats.get(s))) return "blocked";
    }
    const key = "H" + (this.holds.size + 1);
    const h = {user, until: this.now + 2, paid: false};
    this.holds.set(key, h);
    for (const s of seats) this.seats.set(s, h);
    return key;
  }

  confirm(user, key) {
    const h = this.holds.get(key);
    if (!h || h.user !== user) return "denied";
    if (!this.live(h)) return "expired";
    h.paid = true;
    return "booked " + key;
  }
}

function controller(line) {
  const p = line.trim().split(/\s+/);
  if (p.length === 1 && p[0] === "TICK") return "time " + ++show.now;
  if (p.length >= 3 && p[0] === "HOLD") return show.hold(p[1], p.slice(2));
  if (p.length === 3 && p[0] === "CONFIRM") return show.confirm(p[1], p[2]);
  return "invalid";
}

const show = new Show();
const commands = ["HOLD Ana A1 A2", "HOLD Bo A2 A3", "TICK", "TICK",
                  "HOLD Bo A2", "CONFIRM Ana H1", "CONFIRM Bo H2"];
for (const line of commands) console.log(controller(line));
```

```text
H1
blocked
time 1
time 2
H2
expired
booked H2
```

````

### Try your own commands

[Download the cinema command-line lab · ZIP](/downloads/lld-practical/cinema.zip). Extract the files and run `python cinema.py` or `node cinema.cjs`. Type one command per line. The README includes input files and expected results. Restart to reset the in-memory session.

> [!pitfall] If a stale callback looks up the seat alone, it can accidentally confirm another customer’s hold. Always look up the requested hold and verify its owner.

## Practice

What does another CONFIRM Bo H2 do after two more ticks?

<details><summary>Reveal the answer</summary>

It returns booked H2 again. A paid reservation remains live beyond the old hold deadline. There is no second payment in this model.

</details>

## Project

Add CANCEL for an unpaid live hold. Make canceled holds impossible to confirm. Cancel H1, give its seat to H2 and deliver a delayed callback for H1.

## Interview questions

> [!interview] How would you scale this implementation to multiple servers?
> Keep the controller but move the check and write into shared transactional storage. Use one authoritative time source, a unique payment event ID and a recorded outcome for replay. Recheck the seat owners before confirming.

## Quiz

- [Idempotency and retries](/practice/quiz/idempotency-and-retries/)
- [LLD: movie ticket booking holds](/practice/quiz/lld-movie-ticket-booking-holds/)

## Glossary and cheat sheet

- **Clock** — A hold remains valid while now is strictly before its deadline.
- **Identity** — Each new reservation gets a different hold ID.
- **Confirmation** — Only the recorded owner can confirm an active hold.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Movie Tickets With Expiring Holds | Intermediate | [Solve it now](/practice/code/lld-movie-ticket-booking/) |
| Confirm a Hold: Grace, Charge Once, Refund if Lost | Advanced | [Solve it now](/practice/code/confirm-with-grace-and-refund/) |
| Movie Ticket Booking | Beginner | [Solve it now](/practice/code/movie-ticket-booking/) |

## Go deeper on the site

- [Track 10 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Movie Ticket Booking: Seat Holds and Optimistic Locking](../../../lld/16-movie-ticket-booking/README.md).

## Next

Previous: [Design BookMyShow](../06-design-bookmyshow/README.md) · Next: [Design Splitwise](../08-design-splitwise/README.md) · Track overview: [Track: LLD: Practical Software Engineering and Design](../README.md)
