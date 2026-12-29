# 21 · LLD Interview Playbook: The 45-Minute Protocol

<!-- hero: lld -->
**Low-Level Design · Lecture 21 · 60 minutes** · Prerequisites: [11 · Requirements to Class Diagrams](../11-requirements-to-class-diagrams/README.md), [12 · Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md) and [20 · Anti-Patterns & Code Smells](../20-anti-patterns-and-code-smells/README.md).

> [!sixty]
> 1. **An LLD round is graded on how you think out loud**, not on typing speed. Silent coding scores as "unknown".
> 2. **Run a fixed clock:** clarify 5, entities 5, diagram and methods 10, core code 15, trade-offs 7, buffer 3. Say each phase change aloud.
> 3. **Write the hot method first.** Types, signatures, the one method that matters, then a three-line demo. Skip getters and docstrings (say them).
> 4. **Name your simplifications** ("a per-room lock; at scale I'd shard by room id") and the one place a lock goes.
> 5. **Rescue, don't panic:** behind at minute 30 means stub the rest and narrate; a twist means "this is the seam"; a bug you spot is a point scored.

## Roadmap

*"Design a meeting-room booking system."* You have 45 minutes, a shared editor and someone watching quietly. The interviewer scores seven signals: requirements, modelling, design judgment, correctness, code quality, communication and time management. Four of the seven are about **process**, so a fixed protocol is worth more than one more pattern. This lecture gives you the protocol, a worked board, and three small tools you can run: a clock that scales to any length, a rescue move for when you are behind, and a silence counter for your practice runs.

After this lecture you will be able to:

- split any interview length into whole-minute phases
- say the right sentence at each phase boundary
- write a hot method first, with the lock in the right class
- choose a rescue move when you are behind or challenged
- adapt the protocol to machine-coding, whiteboard and take-home formats
- run and grade a timed dry run

> [!key] **Clarify, model, write the hot method, name the lock, say what you skipped. Out loud.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** Draw your next practice problem in [LLD Studio](/tools/lld-studio/) in 7 minutes (entities, relationships, the one method that needs a lock), then run the timed dry run at the end of this page. PDF: [LLD Interview Playbook](/notes/lld-study-pack/lld-21-lld-interview-playbook.pdf) or the [Complete Guide](/notes/lld-study-pack/lld-concurrency-and-interview-guide.pdf).

## A puzzle: the meeting that "clashed" with the next one

Two bookings are back to back: 10:00 to 11:00 and 11:00 to 12:00. A candidate writes the overlap check with closed ranges. What does it say?

```python
def overlaps_closed(a, b):
    return a[0] <= b[1] and b[0] <= a[1]


def overlaps_half_open(a, b):
    return a[0] < b[1] and b[0] < a[1]


first, second = (600, 660), (660, 720)      # minutes since midnight
print(overlaps_closed(first, second), overlaps_half_open(first, second))
```

<details>
<summary>Answer</summary>

```text
True False
```

With closed ranges the two meetings "overlap" at minute 660, so a perfectly fine back-to-back booking is rejected. With **half-open** ranges `[start, end)` they do not. This is why the first clarifying question in the walkthrough is "is back-to-back allowed?", and why the answer goes on the board as an assumption: it changes the code by one character.

</details>

## When this shows up in an interview

What they actually score (know the rubric, then feed it):

| Signal | What earns it | What loses it |
| :--- | :--- | :--- |
| **Requirements** | 3 to 5 targeted questions; written assumptions | Coding on unverified guesses |
| **Modelling** | Clean entities; value objects vs entities; sensible ownership | A class for every noun; anemic data bags |
| **Design judgment** | A pattern chosen *because of a stated pain* | Pattern name-dropping |
| **Correctness** | Edge cases named; the concurrency spot identified | A race inside "it works" |
| **Code quality** | Small, readable code | 200 lines of boilerplate and no core logic |
| **Communication** | Narration, trade-offs, calm under pushback | Silence; defensiveness |
| **Time management** | A working core and a trade-off discussion | Out of time with half a class |

The smells interviewers write down: typing in the first minute, no questions, one 300-line class, "singleton" for everything, never mentioning threads, and calling the design "done" with zero trade-offs.

```mermaid
flowchart TD
  P1["0-5 Clarify"] --> P2["5-10 Entities"]
  P2 --> P3["10-20 Diagram + methods"]
  P3 --> P4["20-35 Core code"]
  P4 --> P5["35-42 Trade-offs"]
  P5 --> P6["42-45 Buffer"]
```

| Phase | Minutes | On the board | Say out loud | Common fail |
| :--- | :--- | :--- | :--- | :--- |
| **1 Clarify** | 0 to 5 | 4 to 6 requirements, 2 to 3 assumptions, out of scope | "Let me confirm scope and a few assumptions." | Jumping to code |
| **2 Entities** | 5 to 10 | Nouns marked entity / value object / drop | "This is a value object because..." | A class per noun |
| **3 Diagram + methods** | 10 to 20 | Boxes, arrows, signatures, **where the lock goes** | "The room owns its bookings, so the lock lives there." | Drawing silently |
| **4 Core code** | 20 to 35 | Types, signatures, then the **hot method** | "I'm writing the hard method first." | Boilerplate first |
| **5 Trade-offs** | 35 to 42 | 3 named simplifications, 2 extensions | "I simplified X; here is how I'd extend it." | "It's complete." |
| **6 Buffer** | 42 to 45 | One-sentence summary | "To recap: ..." | Silence |

| Aspect | Reading code (this course) | Interview code (live) |
| :--- | :--- | :--- |
| Docstrings | Full | Spoken, not written |
| Errors | A custom exception hierarchy | A guard clause and a standard exception |
| Getters and setters | Full | Public fields, records or dataclasses |
| Concurrency | Complete | One lock in the right class, **explained** |
| Tests | Suites | A three-line demo or a hand trace |

## Step 1: the clock scales

### By hand

45 minutes is one format. A machine-coding round is 60 or 90, a phone screen is 30. Scale each phase by its share: `minutes * weight / 45`. The shares are rarely whole numbers (`60 * 5 / 45 = 6.67`), and three rounded-up `6.67`s break the total, so keep the **floor** of each phase and give the leftover minutes to the phases that lost the biggest fraction.

### Step 1: scale with largest remainders

```python
PLAN = [("clarify", 5), ("entities", 5), ("diagram", 10), ("code", 15), ("tradeoffs", 7), ("buffer", 3)]


def time_plan(total, weights):
    whole = sum(w for _, w in weights)
    minutes = [total * w // whole for _, w in weights]
    remainders = [total * w % whole for _, w in weights]
    for i in sorted(range(len(weights)), key=lambda i: (-remainders[i], i))[: total - sum(minutes)]:
        minutes[i] += 1
    spans, start = [], 0
    for (name, _), n in zip(weights, minutes):
        spans.append((name, start, start + n))
        start += n
    return spans


for length in (45, 60, 30):
    print(length, [(name, end - start) for name, start, end in time_plan(length, PLAN)])
```

```text
45 [('clarify', 5), ('entities', 5), ('diagram', 10), ('code', 15), ('tradeoffs', 7), ('buffer', 3)]
60 [('clarify', 7), ('entities', 7), ('diagram', 13), ('code', 20), ('tradeoffs', 9), ('buffer', 4)]
30 [('clarify', 3), ('entities', 3), ('diagram', 7), ('code', 10), ('tradeoffs', 5), ('buffer', 2)]
```

At 45 the plan is exactly the table; at 60 the two phases that lost the most (`clarify` and `entities`, each `6.67`) get the spare minutes, giving `7, 7, 13, 20, 9, 4`; at 30 it is `3, 3, 7, 10, 5, 2`. Every length adds up exactly. The editor problem adds validation and the rule that no phase may get zero minutes.

## Step 2: the hot method first

### By hand

For the meeting-room prompt the board holds: `Room` (id, capacity, **owns its bookings and its lock**), `Booking` (an immutable record), and a `Scheduler` that picks a room. The one race is **check, then insert** on one room, so the lock lives in `Room`, not in a global scheduler lock: two requests for different rooms never block each other. Bookings stay sorted by start, so the overlap check is two neighbour comparisons after a binary search.

### Step 1: write the one method that matters

```python
import bisect


class Room:
    def __init__(self):
        self._starts, self._ends = [], []        # sorted by start; in an interview add self._lock here

    def try_book(self, start, end):
        # in an interview: `with self._lock:` wraps everything below, so check and insert are ONE step
        i = bisect.bisect_left(self._starts, start)
        if i > 0 and self._ends[i - 1] > start:             # the previous one runs into us
            return False
        if i < len(self._starts) and self._starts[i] < end:   # we run into the next one
            return False
        self._starts.insert(i, start)
        self._ends.insert(i, end)
        return True


room = Room()
print(room.try_book(600, 660), room.try_book(660, 720), room.try_book(650, 700), room.try_book(500, 601))
```

```text
True True False False
```

Back-to-back is accepted, both overlaps are refused, and a rejected request changes nothing. Notice what is **not** written: getters, docstrings, a `Booking` class, cancel. You say those out loud and keep the clock for the method that carries the marks. The lock is shown as a comment because this page runs without threads; in the interview you write `with self._lock:` around the body and say why.

## Step 3: the rescue move

### By hand

Minute 33, and you are still in `diagram`. The rule of thumb: one or two minutes over is "wrap up this phase"; three or more is the **phase-specific rescue**. In `code` it is "stub the rest and narrate the flow", in `tradeoffs` "name three simplifications and stop", anywhere earlier "write the assumption down and move on". Past the end of the whole interview: recap.

### Step 1: decide from the clock

```python
def rescue_move(spans, phase, now):
    ends = {name: end for name, _, end in spans}
    if now > spans[-1][2]:
        return "out of time: recap"
    over = now - ends[phase]
    if over <= 0:
        return "on track"
    if over <= 2:
        return "wrap up " + phase
    return {"code": "stub the rest and narrate the flow", "tradeoffs": "name three simplifications and stop"}.get(
        phase, "write assumptions and move on")


spans = [("clarify", 0, 5), ("entities", 5, 10), ("diagram", 10, 20), ("code", 20, 35), ("tradeoffs", 35, 42), ("buffer", 42, 45)]
for phase, now in [("diagram", 18), ("diagram", 21), ("code", 38), ("clarify", 46)]:
    print(phase, now, "->", rescue_move(spans, phase, now))
```

```text
diagram 18 -> on track
diagram 21 -> wrap up diagram
code 38 -> stub the rest and narrate the flow
clarify 46 -> out of time: recap
```

The order of the checks is the logic: running out of the whole interview beats any phase advice, and a small overrun is not an emergency. Say the move aloud ("I'm protecting time for trade-offs, so I'll stub the remaining methods"): a visible decision reads as seniority.

## Step 4: the dry run, count the silence

### By hand

The drill says: record yourself and count silent stretches longer than 30 seconds. Treat the recording as boundaries, `0`, every moment you spoke, and the end. Silence is the gap between two neighbouring boundaries, including the one before your first word and the one after your last.

### Step 1: gaps between boundaries

```python
def silent_stretches(times, total, limit=30):
    marks = [0] + times + [total]
    return [(a, b) for a, b in zip(marks, marks[1:]) if b - a > limit]


spoke_at = [10, 50, 60, 200]                    # seconds
print(silent_stretches(spoke_at, 300))
print(silent_stretches([30, 60], 90), silent_stretches([], 20))
```

```text
[(10, 50), (60, 200), (200, 300)]
[] []
```

A pause of exactly 30 seconds is fine (the rule is "longer than"), but the long silence while typing the middle of the solution, and the one at the end, are what the replay will show. The editor problem adds the validation.

## Step 5: the full code

The shape to practise is the same in every language: **types, signatures, the hot method, a three-line demo**. Here is the meeting-room core in several languages.

````carousel
```python
from __future__ import annotations

import threading
import uuid
from bisect import bisect_left
from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class Booking:
    id: str
    room_id: str
    start: int            # minutes; half-open interval [start, end)
    end: int


class Room:
    def __init__(self, room_id: str, capacity: int) -> None:
        self.id, self.capacity = room_id, capacity
        self._lock = threading.Lock()               # the invariant lives here, so the lock does too
        self._starts: list[int] = []                # sorted starts
        self._bookings: list[Booking] = []          # same order as _starts

    def try_book(self, b: Booking) -> bool:
        if b.start >= b.end:
            raise ValueError("end must be after start")
        with self._lock:                            # check + insert = ONE step
            i = bisect_left(self._starts, b.start)
            if i > 0 and self._bookings[i - 1].end > b.start:           # previous runs into us
                return False
            if i < len(self._bookings) and self._bookings[i].start < b.end:  # we run into next
                return False
            self._starts.insert(i, b.start)
            self._bookings.insert(i, b)
            return True

    def cancel(self, booking_id: str) -> bool:
        with self._lock:
            for i, b in enumerate(self._bookings):
                if b.id == booking_id:
                    del self._bookings[i]
                    del self._starts[i]
                    return True
            return False


class Scheduler:
    def __init__(self, rooms: list[Room]) -> None:
        self._rooms = sorted(rooms, key=lambda r: r.capacity)   # smallest fitting room first

    def book(self, attendees: int, start: int, end: int) -> Optional[Booking]:
        for room in self._rooms:
            if room.capacity < attendees:
                continue
            booking = Booking(uuid.uuid4().hex[:8], room.id, start, end)
            if room.try_book(booking):
                return booking
        return None                                  # nothing free: say "no", don't throw

    def cancel(self, booking_id: str) -> bool:
        return any(r.cancel(booking_id) for r in self._rooms)


if __name__ == "__main__":
    s = Scheduler([Room("small", 4), Room("big", 12)])
    a = s.book(3, 600, 660)             # 10:00-11:00 -> small
    b = s.book(3, 660, 720)             # back-to-back is fine -> small
    c = s.book(3, 630, 690)             # overlaps small twice -> goes to big
    print(a.room_id, b.room_id, c.room_id)          # small small big

    # 50 threads fight for the same 1-hour slot on a single room: exactly one wins.
    only = Scheduler([Room("r", 10)])
    wins: list[Booking] = []
    def go() -> None:
        got = only.book(2, 900, 960)
        if got:
            wins.append(got)
    ts = [threading.Thread(target=go) for _ in range(50)]
    for t in ts: t.start()
    for t in ts: t.join()
    print("winners:", len(wins))                     # 1
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public sealed record Booking(string Id, string RoomId, int Start, int End);   // half-open [Start, End)

public sealed class Room
{
    private static readonly Comparer<Booking> ByStart =
        Comparer<Booking>.Create((x, y) => x.Start.CompareTo(y.Start));

    private readonly object _gate = new();               // the invariant lives here, so the lock does too
    private readonly List<Booking> _bookings = new();    // sorted by Start

    public string Id { get; }
    public int Capacity { get; }
    public Room(string id, int capacity) { Id = id; Capacity = capacity; }

    public bool TryBook(Booking b)
    {
        if (b.Start >= b.End) throw new ArgumentException("end must be after start");
        lock (_gate)                                     // check + insert = ONE step
        {
            int i = _bookings.BinarySearch(b, ByStart);
            if (i >= 0) return false;                    // same start => overlap
            i = ~i;                                      // insertion point
            if (i > 0 && _bookings[i - 1].End > b.Start) return false;               // previous runs into us
            if (i < _bookings.Count && _bookings[i].Start < b.End) return false;      // we run into next
            _bookings.Insert(i, b);
            return true;
        }
    }

    public bool Cancel(string bookingId)
    {
        lock (_gate) return _bookings.RemoveAll(x => x.Id == bookingId) > 0;
    }
}

public sealed class Scheduler
{
    private readonly IReadOnlyList<Room> _rooms;
    public Scheduler(IEnumerable<Room> rooms) => _rooms = rooms.OrderBy(r => r.Capacity).ToList();

    public Booking? Book(int attendees, int start, int end)
    {
        foreach (var room in _rooms)
        {
            if (room.Capacity < attendees) continue;
            var booking = new Booking(Guid.NewGuid().ToString("N")[..8], room.Id, start, end);
            if (room.TryBook(booking)) return booking;
        }
        return null;                                     // nothing free: say "no", don't throw
    }

    public bool Cancel(string bookingId) => _rooms.Any(r => r.Cancel(bookingId));
}
```
````

**Narration while typing the hot method** (this is the part that scores):

> "Bookings per room are kept sorted by start, so I binary-search the insertion point. With half-open intervals, a new booking overlaps only if the previous one ends after it starts, or the next one starts before it ends: two neighbour checks after an O(log n) search. The lock wraps check and insert together; if I locked them separately, two threads could both pass the check."

## Walkthrough: the board for one problem

**Phase 1, clarify (what you ask, what you write):**

| You ask | Typical answer | You write |
| :--- | :--- | :--- |
| "Rooms have capacities and people book by time slot?" | Yes | Rooms have capacity; a booking is `[start, end)` |
| "One process or many servers?" | One service, many threads | In-memory, thread-safe |
| "Is back-to-back OK?" | Yes | **Half-open intervals** |
| "Recurring meetings, equipment, calendars?" | Not now | Out of scope |
| "Cancel?" | Yes | `cancel(booking_id)` |

**Phase 2, entities (noun triage):**

| Noun | Decision |
| :--- | :--- |
| `Room` | **Entity**: id, capacity, owns its bookings and its lock |
| `Booking` | Immutable record (id, room, start, end) |
| `TimeSlot` | Fold into `Booking` (two ints) |
| `User` / `Attendee` | Out of scope (just a count) |
| `Scheduler` | Orchestrator: picks a room, calls `Room.try_book` |

**Phase 3, methods and the critical section:**

| Method | Contract |
| :--- | :--- |
| `Room.try_book(booking) -> bool` | Check overlap **and** insert, atomically, under the room's lock |
| `Room.cancel(booking_id) -> bool` | Remove |
| `Scheduler.book(attendees, start, end)` | Try fitting rooms smallest first |
| `Scheduler.cancel(booking_id)` | Delegate |

**Say it:** *"The race is check-then-insert on one room, so the lock lives in `Room`, not a global lock on the scheduler. Picking the smallest fitting room is a policy; if asked I'd make it a `RoomSelectionStrategy`."*

## Edges: when the protocol bends

| Format | Adjust |
| :--- | :--- |
| **60 to 90 min machine coding (runnable code expected)** | Compress phases 1 to 3 to about 15 min; spend about 45 on working code with a `main`; write a few tests early; 10 min on extensions |
| **Whiteboard, no compiler** | Pseudocode is fine with real names and types; hand-trace one example |
| **Take-home** | The same thinking, plus tests, a README of assumptions and a "what I'd do next" list |
| **"Just design the classes"** | Spend phase 4 on sequence diagrams and invariants |
| **Language constraints** | Pick the one you type fastest; mention the equivalent idiom |
| **Very senior role** | Give trade-offs, failure modes and scaling 12 to 15 minutes |
| **Junior or new-grad** | Clean OOP, a correct core and tests; concurrency is a bonus unless asked |
| **Interviewer takes over** | Follow their path; the protocol is a safety net, not a script |

**Do not over-engineer:** if one class and a dictionary answers it, do that and say how it would grow.

## When not to use the full protocol

| Situation | Do this instead |
| :--- | :--- |
| A 15-minute "quick design" screen | Clarify in 2 minutes, one diagram, one method |
| The interviewer leads with their own structure | Follow it and use your phases as a checklist |
| A pure code-review round | Use the smell checklist from lecture 20 |
| A system-design round | Use the HLD process (APIs, data, scale), not this one |

## Which tool?

| You see | Do this |
| :--- | :--- |
| Minute 28 and half the code | Stub the rest and narrate the flow |
| "Now add VIP rooms" at minute 30 | "This is the seam": a new Strategy |
| "Why Strategy? An `if` is simpler." | Concede the true part; name the concrete pain |
| Blank mind on an API | Write the contract: inputs, outputs, failure |
| The interviewer is silent | Ask if this detail level works |
| You spot your own bug | Say it first, state the smallest fix |
| You do not know the answer | "I haven't used X; here is how I'd reason" |

## A recipe

```mermaid
flowchart TD
  A["Clarify and write assumptions"] --> B["Triage nouns"]
  B --> C["Diagram, mark the lock"]
  C --> D["Hot method first"]
  D --> E["Demo or hand trace"]
  E --> F["Name simplifications"]
```

## Tricks and traps

> [!pitfall]
> **The silent strong coder.** An engineer with eight years of experience got "design an in-memory cache with eviction". He typed a thread-safe LRU for 28 minutes without a word. At minute 35 the interviewer asked how it worked across servers; he had assumed one process and never said so. The feedback was "strong coder, no visible design process, unverified assumptions". The cause was not the code: it was **silence plus an unspoken assumption**. **Fix:** three questions up front, one diagram, narration at every phase boundary, and a closing paragraph of named simplifications. The same code would have passed.

| Anti-pattern | Why it hurts | Fix |
| :--- | :--- | :--- |
| Typing in the first minute | You solve the wrong problem | Clarify first |
| Silent coding | They cannot grade thinking they cannot hear | Narrate each phase |
| Class per noun | Looks like no judgment | Drop nouns and say why |
| Pattern bingo | Name-dropping without a pain | State the problem first |
| Gold-plating | Recurrence and payments before the core works | Core first, extensions named |
| Boilerplate first | Ten minutes of getters, none on the hot path | Hot method first |
| Ignoring "multiple users" | Misses the race | Name the critical section |
| Claiming "done" | Reads as inexperience | Name trade-offs |
| Defending instead of discussing | Pushback is a design review | Concede the valid part |
| No clock or tests mentioned | Easy credit lost | One sentence on injecting time and faking dependencies |

## Real-world examples

- **Machine-coding rounds:** 60 to 90 minutes with runnable code and a driver `main`.
- **Big-tech LLD rounds:** 45 minutes, a shared editor, and a heavy weight on narration and extension.
- **Take-home exercises:** the same design thinking graded on a README, tests and the "what next" list.
- **Design reviews at work:** the same loop of assumptions, boundaries, one critical section and named trade-offs.

## Practice

Try each item before opening the answer.

### 1. By hand

You have a 60-minute machine-coding round. Roughly how long is `code`?

<details>
<summary>Answer</summary>

20 minutes (`15/45 * 60`), after about 14 for clarify and entities and 13 for the diagram. If the format expects runnable code, shift time from the diagram to the code.

</details>

### 2. Predict the output

```python
print(sum([6, 6, 13, 20, 9, 4]), sum([7, 7, 13, 20, 9, 4]))
```

<details>
<summary>Answer</summary>

```text
58 60
```

Rounding every share down adds up to only 58 minutes, so two minutes are left over; they go to the two phases that lost the biggest fractions (`clarify` and `entities`), which makes 60.

</details>

### 3. Find the bug

A candidate writes `if self._ends[i - 1] >= start: return False` in the overlap check. What does that reject?

<details>
<summary>Answer</summary>

Back-to-back bookings: with `>=`, a booking that ends at 660 blocks one that starts at 660. With half-open intervals the correct test is `> start`. State the interval convention on the board as an assumption.

</details>

### 4. Minute 30, twist

"Now add VIP rooms." What do you say?

<details>
<summary>Answer</summary>

"Good, that is an extension point. This is the seam: `RoomSelectionStrategy`. I'd add a VIP strategy; `Room` and `Scheduler` do not change." Do not erase the board.

</details>

### 5. Push back

"Why a Strategy? An `if` would be simpler."

<details>
<summary>Answer</summary>

Agree on what is true: for one fixed rule, an `if` wins (YAGNI). Then give the concrete pain: policies change independently, must be added without editing the class, and are tested in isolation. Offer to simplify if requirements are static.

</details>

### 6. You find a bug mid-code

<details>
<summary>Answer</summary>

Say it immediately, state the smallest fix and apply it: "Check and insert must be one atomic step; I'll move both under the lock." Quick calm self-correction scores as a positive; hiding the bug reads as the opposite.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[The 45-Minute Clock](/practice/code/interview-time-plan/):** scale the plan to any length with whole minutes.
- **[Behind Schedule: Pick the Rescue Move](/practice/code/rescue-move/):** the ladder from "on track" to "recap".
- **[The Dry Run: Find the Silent Stretches](/practice/code/silent-stretches/):** gaps between the moments you spoke.

More: [Meeting Room Booking](/practice/code/lld-meeting-room-booking/) (the hot method itself) and [Recurring Booking, All or Nothing](/practice/code/recurring-room-booking/).

## What you'd say in two minutes

> "Before I design anything, let me confirm scope. I'm assuming in-memory, multiple threads, times in integer minutes, and half-open intervals so back-to-back meetings are fine. Out of scope: recurrence, auth, persistence. Tell me if that's wrong.
>
> Core entities: `Room` owns its bookings and its lock; `Booking` is an immutable record; a `Scheduler` picks a room. The one race is check-then-insert on a room, so the lock goes inside `Room`, and different rooms never contend. I'll write that method first, then a quick demo, then spend the last ten minutes on trade-offs: a coarse per-room lock, a linear room scan, and how I'd extend to recurring meetings or a selection strategy."

Practise this opener until it takes **under 90 seconds**, then swap the nouns for any problem.

## Mini interview Q&A

<details>
<summary><strong>1. How do you split 45 minutes? [BASIC]</strong></summary>

Clarify 5, entities 5, diagram and method signatures 10, core code 15, trade-offs 7, buffer 3. Adjust by format: runnable-code rounds shift time from diagrams to code.

</details>

<details>
<summary><strong>2. What do you ask in the first five minutes? [BASIC]</strong></summary>

Core use cases, scale (one process or distributed), concurrency (multiple threads?), actors, and what is out of scope. Then write three assumptions down and get a nod.

</details>

<details>
<summary><strong>3. What is a "named simplification" and why does it help? [BASIC]</strong></summary>

Explicitly saying what you skipped and what you would do instead: "I used a per-room lock; at scale I'd shard by room id across nodes." It turns an omission into a visible judgment call.

</details>

<details>
<summary><strong>4. At minute 30 you are far behind. What now? [SCENARIO]</strong></summary>

Stop writing boilerplate. Say "I'm protecting time for trade-offs", stub the remaining methods with signatures, walk through the main flow verbally, and make sure the hot method and the critical section are complete. Then do phase 5.

</details>

<details>
<summary><strong>5. The interviewer adds a big new requirement midway. [SCENARIO]</strong></summary>

Identify the seam ("this is an extension point"), name the class or interface that absorbs it (a new Strategy, State or handler), and implement it in a few minutes without rewriting existing classes. If you cannot, say what would have to change and why: that is honest and informative.

</details>

<details>
<summary><strong>6. "Why Strategy? An `if` would be simpler." [SCENARIO]</strong></summary>

Agree on what is true: for one fixed rule, `if` wins. Then give the concrete pain: policies change independently, must be added without editing the class and tested in isolation. Offer to simplify if the requirements are static.

</details>

<details>
<summary><strong>7. Should you write tests in a 45-minute interview? [TRICKY]</strong></summary>

Not a full suite. Do a three-line demo or a hand trace covering the happy path and one edge (overlap, last spot, empty input), and mention how you would test (inject the clock, fake dependencies, a many-thread test). In a runnable machine-coding round, write a couple of real tests early.

</details>

<details>
<summary><strong>8. You realise mid-code that the design has a flaw. [TRICKY]</strong></summary>

Say it out loud right away, state the smallest fix and apply it: "Check and insert must be one atomic step; I'll move both inside the lock." Interviewers read a quick calm self-correction as seniority.

</details>

## Quiz

1. What is graded most in an LLD round?
   - A) Typing speed
   - B) How you think and communicate while designing
   - C) The number of patterns used
   - D) Lines of code
2. What do you do in the first five minutes?
   - A) Write the core method
   - B) Draw the final diagram
   - C) Pick a pattern
   - D) Clarify scope and write assumptions
3. Why half-open intervals `[start, end)`?
   - A) Back-to-back bookings do not overlap
   - B) They are faster
   - C) They use less memory
   - D) Python requires them
4. Where does the lock go in the meeting-room design?
   - A) In the `Room`, around check and insert
   - B) In one global scheduler lock
   - C) In the `Booking`
   - D) Nowhere
5. What is "pattern bingo"?
   - A) A useful warm-up
   - B) A test technique
   - C) Naming patterns without a stated pain
   - D) A concurrency bug
6. You are behind at minute 30. What first?
   - A) Stop and restart
   - B) Stub the rest and narrate the flow
   - C) Ask for more time
   - D) Write more getters
7. What turns a skipped feature into a good answer?
   - A) Saying nothing
   - B) Adding it quickly
   - C) A named simplification
   - D) Apologising
8. The interviewer challenges your pattern. Best response?
   - A) Defend it harder
   - B) Drop it silently
   - C) Change the subject
   - D) Concede what is true and state the concrete pain

<details>
<summary>Show Answer Key</summary>

1. **B**: process and communication.
2. **D**: clarify and write assumptions.
3. **A**: back-to-back is allowed.
4. **A**: one room, no global contention.
5. **C**: names without a pain.
6. **B**: protect the trade-offs.
7. **C**: it shows judgment.
8. **D**: pushback is a design review.

</details>

For more practice, take the full quiz set [The LLD interview playbook](/practice/quiz/lld-interview-playbook/) (16 questions).

## Glossary

- **Protocol:** the fixed phase plan for the round.
- **Hot method:** the one method that carries the correctness and the marks.
- **Critical section:** the check-then-act that must be atomic.
- **Named simplification:** a skipped thing you state, with the extension.
- **Seam:** the place a new requirement plugs in without edits elsewhere.
- **Half-open interval:** `[start, end)`, where `end` is not included.
- **Machine coding:** a timed round where the code must run.

## One-page cheat sheet

> [!cheatsheet] LLD Interview Playbook: 45-Minute Protocol — Master Cheat Sheet
> ### 1. Timebox & Modeling
> - **Clock Budget:** `0–5` clarify | `5–10` entities | `10–20` diagram + methods | `20–35` code | `35–42` trade-offs | `42–45` buffer.
> - **Clarify First:** Ask use cases, scale (single process vs. distributed), concurrency, actors, and out-of-scope items—then write 3 explicit assumptions.
> - **Entities & Diagram:** Classify nouns into Entity (identity), Value Object (immutable), or drop; use integer cents for money and an injected clock for time. Draw boxes with 1-line responsibilities, signatures only, and mark the critical section.
>
> ### 2. Coding, Trade-Offs & Rescue Moves
> - **Hot-Path Coding:** Write types → signatures → hot method → 3-line demo; skip trivial getters and docstrings (narrate them instead).
> - **Trade-Offs:** State 3 named simplifications, 1 scale story, and 1 extension point (naming the exact class it touches).
> - **Rescue Moves:** Behind? Stub and narrate. Twist? Point to the Strategy/State seam. Pushback? Concede the true part. Bug? Call it out first.
>
> ### 3. Interview Discipline Checklist
> - [ ] Never code silently, create a class per noun, or play pattern bingo
> - [ ] Always narrate assumptions, invariants, lock boundaries, and skipped boilerplate
> - [ ] Say aloud: *"Here's my assumption... here's the invariant... here's where the lock lives... here's what I skipped."*

## Check yourself

> [!check]
> - I can recite the six phases and their minutes
> - I can scale the plan to 30, 60 and 90 minutes
> - I can write a hot method first, with the lock in the right class
> - I can name three simplifications for any design
> - I can choose a rescue move when behind or challenged
> - I can run and grade a timed dry run

## The timed dry run (once a week)

1. Pick a prompt from the table below (or ask someone to pick one).
2. Set a countdown and say each phase change aloud: "Phase 2: entities."
3. Draw the model in [LLD Studio](/tools/lld-studio/) in 7 minutes.
4. Write code at the pace of Step 2: signatures first, then the hot method.
5. Record yourself (voice is enough). In the replay, count silent stretches longer than 30 seconds.
6. Self-grade with the rubric table above and fix the lowest score first.

| Prompt | Core idea | Where to review |
| :--- | :--- | :--- |
| Parking lot / elevator | Atomic reserve per level; Strategy and State | [12](../12-parking-lot-and-elevator/README.md) |
| Library / vending machine | State machine; inventory invariants | [13](../13-library-and-vending-machine/README.md) |
| Tic-tac-toe / chess | Board model, rules per piece, win detection | [14](../14-tic-tac-toe-and-chess/README.md) |
| Splitwise | Integer cents, canonical pair ledger, greedy settle-up | [15](../15-splitwise-expense-sharing/README.md) |
| Movie tickets | Seat holds with expiry, atomic multi-seat booking | [16](../16-movie-ticket-booking/README.md) |
| Ride sharing | Matching Strategy, trip State, location indexing | [17](../17-ride-sharing/README.md) |
| LRU / LFU / rate limiter | Map and list, frequency buckets, token bucket, injected clock | [18](../18-lru-lfu-cache-and-rate-limiter/README.md) |
| SDK / library API | Fluent builders, DI, versioning | [19](../19-api-library-design-and-di/README.md) |
| Code review / smell round | Name the smell, pick the refactor | [20](../20-anti-patterns-and-code-smells/README.md) |

## Go deeper on the site

- [Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md): a full worked round
- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): where the lock goes
- [Anti-Patterns & Code Smells](../20-anti-patterns-and-code-smells/README.md): the review round

## Further reading

- [Designing Data-Intensive Applications (book site)](https://dataintensive.net/): the trade-offs vocabulary
- [Python `bisect` module](https://docs.python.org/3/library/bisect.html)
- [Refactoring.Guru: Design Patterns](https://refactoring.guru/design-patterns)

## Summary

- **Structured 45-minute pacing:** Budget time across clarification (`0–5`), entities (`5–10`), diagramming (`10–20`), hot-method coding (`20–35`), and trade-offs (`35–42`).
- **Lead with invariants & locks:** Classify entities vs. value objects early, inject time/money cleanly, and explicitly mark the critical section on your diagram before writing code.
- **Write the hot path first:** Implement core types, signatures, the hardest concurrent method, and a 3-line driver—narrating skipped boilerplate out loud.
- **Recover gracefully:** Use stubs when behind, point to Strategy/State seams when requirements shift, and close with concrete simplifications, scaling steps, and extensions.

## Next

**[22 · Capstone Project](../22-capstone-project/README.md)**: put the full protocol to work on an unguided, end-to-end design.
