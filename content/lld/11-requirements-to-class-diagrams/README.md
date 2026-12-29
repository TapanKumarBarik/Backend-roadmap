# Requirements to Class Diagrams — The Whiteboard Playbook

<!-- hero: lld -->
**Low-Level Design · Lecture 11 · 60 minutes** · Prerequisites: [02 · OOP Foundations & UML](../02-oop-foundations-and-uml/README.md), [04 · SOLID](../04-solid-principles/README.md) and [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md).

> [!sixty]
> 1. **The prompt is one line; the first five minutes decide the other forty.** Clarify, write an **out-of-scope** list, and name the **one invariant** before you draw or type anything.
> 2. **Seven steps, in order:** clarify, actors and use cases, nouns and verbs, responsibilities, relationships, class diagram, trace with a sequence. Say your assumptions aloud at each step.
> 3. **Every noun is a candidate, not a class.** Sort each into entity (has identity), value object (defined by its values), enum, service, attribute, or discard.
> 4. **Behaviour lives with the data it needs.** The class that owns the schedule owns the no-overlap rule, and the lock ([10](../10-concurrency-safe-design/README.md)).
> 5. **Half-open ranges** `[start, end)` make back-to-back meetings legal, and the overlap test is one line: `a.start < b.end and b.start < a.end`.

## Roadmap

The whole prompt is *"Design a meeting room booking system."* There is no spec, no API, no diagram. Strong candidates do not start with `class Room`: they ask questions, draw a small diagram, and trace one flow before writing code. This lecture is the **whiteboard playbook**: the seven steps, applied to meeting rooms, with every claim backed by a small program that runs. The same playbook carries over to the parking lot, the library and the elevator in the next lectures.

After this lecture you will be able to:

- run the seven steps in about 45 minutes and say what to write and say at each
- turn a requirement paragraph into entities, value objects, services and discards
- write one-line responsibilities (CRC) and put each rule in the class that owns the data
- draw a class diagram of at most 8 boxes whose arrows you can justify
- explain why search is advisory and only `book` is authoritative
- answer the follow-ups: recurring meetings, time zones, many servers, and policies

> [!key] **Clarify first, name the invariant, keep the diagram small, and put each rule where the data lives.** If you can say "no two bookings overlap in one room" out loud, the rest of the design follows.

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** Redraw the class diagram below in [LLD Studio](/tools/lld-studio/), then add a `BookingPolicy` interface and see which arrows change. PDF: the [Machine Coding Case Studies guide](/notes/lld-study-pack/lld-machine-coding-complete-guide.pdf).

## A puzzle: do these two meetings clash?

Asha books room Atlas from 10:00 to 11:00. Ben books the same room from 11:00 to 12:00. A teammate says "they overlap at 11:00". Write the overlap test and decide who is right (times are minutes after midnight).

```python
def overlaps(a, b):
    return a[0] < b[1] and b[0] < a[1]


asha = (600, 660)    # 10:00-11:00
ben = (660, 720)     # 11:00-12:00
print(overlaps(asha, ben))
print(overlaps(asha, (630, 690)))
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
False
True
```

**They do not clash.** The range `[10:00, 11:00)` includes 10:00 but **not** 11:00, so the room is free to start again at 11:00. That is a **half-open** interval, and it is why the test uses `<` and not `<=`. A genuine overlap (`10:30-11:30`) is caught. Getting this boundary wrong double-books rooms, or refuses back-to-back meetings that real offices want.

</details>

## When this shows up in an interview

The interviewer gives one line and watches what you do for five minutes. The smells that cost you points:

- typing `class Room` before asking a single question
- twelve classes from every noun (`Building`, `Floor`, `Projector`, `Coffee`) with no use case
- a `BookingSystem` or `Manager` class that does everything
- inheritance for roles (`Admin extends User extends Person`) with no behaviour difference
- no mention of overlapping bookings, time zones or two people booking at once
- a UML diagram that does not match the code you write ten minutes later
- never stating what is **out of scope**

```mermaid
flowchart TD
  P["One-line prompt"] --> A["1. Clarify"]
  A --> B["2. Actors and use cases"]
  B --> C["3. Nouns and verbs"]
  C --> D["4. Responsibilities"]
  D --> E["5. Relationships"]
  E --> F["6. Class diagram"]
  F --> G["7. Trace and code"]
  G -.->|found a gap| D
```

### The seven steps: what to write, what to say

| # | Step | Minutes | Output on the board | Say aloud |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Clarify** | 5 | 5 to 8 requirements, 2 to 3 non-functional notes, an **out-of-scope** list | "One building, any start and end, no recurring meetings yet. OK?" |
| 2 | **Actors and use cases** | 3 | Actor → verbs table | "Employees book and cancel; admins add rooms." |
| 3 | **Nouns and verbs** | 5 | Each candidate sorted into entity, value, enum, service or discard | "Capacity is an attribute, not a class." |
| 4 | **Responsibilities** | 5 | One line per class: *knows* and *does* | "Room owns its schedule and the no-overlap rule." |
| 5 | **Relationships** | 3 | Arrows with multiplicity and a lifecycle reason | "A booking dies with its room: composition." |
| 6 | **Class diagram** | 5 | At most 8 boxes; only the methods the use cases need | "Four classes first; extensions later." |
| 7 | **Trace and code** | 15 | A sequence for the happy path and the conflict path, then code | "Walking the happy path, then the conflict." |

If the interviewer redirects you, follow them: the order matters less than saying your assumptions aloud.

```text
┌──────────────────────┬───────────────────────────────┬─────────────────────────┐
│ REQUIREMENTS         │ CLASS DIAGRAM                 │ SEQUENCE / EDGE CASES   │
│  • functional        │  (center of the board;        │  happy path             │
│  • non-functional    │   erase and redraw freely)    │  conflict path          │
│  • OUT OF SCOPE      │                               │  concurrency note       │
└──────────────────────┴───────────────────────────────┴─────────────────────────┘
```

## Step 1: clarify, and name the invariant

### By hand

Write the prompt at the top of the board and underline what you do not know. Ask only questions whose **answer changes the design**:

| Question | Why it matters | Assumption you state |
| :--- | :--- | :--- |
| One office or many? Capacity? | Scope of the model | One office, rooms have a capacity |
| Booking granularity? Max length? | Validation rules | Any start and end; end after start |
| Who can book and cancel? | Actors, permissions | Anyone books; the organizer cancels |
| Recurring meetings? | A big extension | **Out of scope**, with a plan if asked |
| Several time zones? | Data model | Store timezone-aware instants (UTC) |
| Search by time and capacity? | An extra use case | Yes: "find available rooms" |
| Two people, same slot? | The core invariant | Exactly one wins; the other gets a clear conflict |
| Many servers? | Locks or database | One process now; name the database guard for later |
| Notifications, calendar sync? | Extension hooks | Out of scope; an Observer hook |

Then write the **invariant** in one sentence: *within one room, no two active bookings overlap; back-to-back is allowed.*

### Step 1: turn the invariant into a check

An invariant you cannot test is a wish. Here it is as a function over a list of bookings:

```python
def holds(bookings):
    for i, a in enumerate(bookings):
        for b in bookings[i + 1:]:
            if a[0] < b[1] and b[0] < a[1]:
                return False
    return True


print(holds([(600, 660), (660, 720)]))
print(holds([(600, 660), (630, 690)]))
print(holds([]))
```

```text
True
False
True
```

Everything below exists to keep `holds` true. The class that can break it must be the class that guards it.

## Step 2: actors, use cases, nouns and verbs

### By hand

| Actor | Use cases |
| :--- | :--- |
| **Employee** | Find available rooms for a time window and capacity, book a room, cancel own booking, list a room's schedule |
| **Admin** | Add or remove a room, change capacity, cancel any booking |
| **System clock** | Reject bookings in the past (needs an injected clock) |

Now underline every noun in the requirements and sort it:

| Noun in the prompt | Verdict | Why |
| :--- | :--- | :--- |
| Meeting room | **Entity** `Room` | Has identity and a schedule |
| Booking, reservation | **Entity** `Booking` | Has an id; can be cancelled |
| Time slot, window | **Value object** `TimeRange` | Defined by start and end; owns `overlaps` |
| Employee, organizer | **A string id** for now | No behaviour yet: do not build a `User` hierarchy |
| Capacity | **Attribute** of `Room` | A number, not a class |
| Booking system | **Service** `BookingService` | Routes and searches; stays thin |
| Projector, coffee, building | **Discard** | No use case needs them |
| Status (active, cancelled) | **Enum** only if you keep cancelled records | Here: cancel removes the booking |

| Verb | Lives on |
| :--- | :--- |
| book, cancel, is free | `Room` (it owns the schedule and the rule) |
| find available, route by room id | `BookingService` |
| overlaps | `TimeRange` |

### Step 1: the verdicts as data

```python
nouns = {
    "room": "entity", "booking": "entity", "time slot": "value object",
    "employee": "string id", "capacity": "attribute", "booking system": "service",
    "projector": "discard", "coffee": "discard", "building": "discard",
}
classes = sorted(n for n, v in nouns.items() if v in ("entity", "value object", "service"))
print(classes)
print(len(nouns), "nouns ->", len(classes), "classes")
```

```text
['booking', 'booking system', 'room', 'time slot']
9 nouns -> 4 classes
```

Nine nouns became **four** classes (`Room`, `Booking`, `TimeRange`, `BookingService`), plus the `BookingConflict` error. That ratio is normal: the skill is what you leave out, and being able to say why.

## Step 3: responsibilities (CRC cards)

| Class | Knows | Does | Collaborates with |
| :--- | :--- | :--- | :--- |
| `TimeRange` | start, end | validates `end > start`; `overlaps(other)` | none |
| `Booking` | id, room id, organizer, window | nothing (an immutable record) | `TimeRange` |
| `Room` | id, capacity, its bookings | `book`, `cancel`, `is_free`; **enforces no-overlap atomically** | `Booking`, `TimeRange` |
| `BookingService` | rooms by id | `find_available`, `book`, `cancel` (delegates) | `Room` |

**Why the rule and the lock live in `Room`:** the room owns the schedule, so it owns the invariant ([10](../10-concurrency-safe-design/README.md): the lock goes inside the class that owns the data). Two bookings in *different* rooms never contend.

### Step 1: the room that owns the rule

```python
class Conflict(Exception):
    pass


class Room:
    def __init__(self, room_id, capacity):
        self.room_id, self.capacity, self._bookings = room_id, capacity, {}
        self._next = 1

    def is_free(self, start, end):
        return not any(start < e and s < end for s, e, _ in self._bookings.values())

    def book(self, who, start, end):
        if end <= start:
            raise ValueError("end must be after start")
        if not self.is_free(start, end):            # check and insert: one step (one lock in real code)
            raise Conflict(self.room_id + " is not free")
        booking_id = self._next
        self._next += 1
        self._bookings[booking_id] = (start, end, who)
        return booking_id

    def cancel(self, booking_id):
        return self._bookings.pop(booking_id, None) is not None


r = Room("atlas", 8)
print(r.book("asha", 600, 660), r.book("ben", 660, 720))
try:
    r.book("carl", 630, 690)
except Conflict as e:
    print("conflict:", e)
print(r.cancel(1), r.cancel(1), r.book("carl", 630, 650))
```

```text
1 2
conflict: atlas is not free
True False 3
```

Back-to-back worked, the overlap was refused with a domain error, and after the cancel the freed slot could be reused. Nothing outside `Room` can bring the schedule into an invalid state.

## Step 4: relationships and the class diagram

### By hand

Ask of each pair: *if I delete the whole, does the part survive?* A booking is meaningless without its room (**composition**). A service holds rooms that exist independently (**aggregation**). A window is just part of a booking's value (composition again). Using something briefly, such as throwing a conflict, is a **dependency**.

```mermaid
classDiagram
  direction TB
  class BookingService {
    +findAvailable()
    +book()
    +cancel()
  }
  class Room {
    -capacity
    +book()
    +isFree()
  }
  class Booking {
    +organizer
  }
  class TimeRange {
    +overlaps()
  }
  BookingService o-- Room
  Room *-- Booking
  Booking *-- TimeRange
```

The diagram keeps only the methods the use cases need (the conflict error is left out to keep it narrow). Four boxes, three arrows, each justified:

| Arrow | Reason (say it) |
| :--- | :--- |
| `BookingService o-- Room` | Rooms exist independently; the service holds references (aggregation) |
| `Room *-- Booking` | Bookings have no meaning without their room (composition) |
| `Booking *-- TimeRange` | A window is part of the booking's value |
| `Room ..> BookingConflict` | Used briefly: thrown from `book`, never stored |

Check yourself: the diagram has **no `User` class** (an id is enough), **no `Building`** (no use case), and **no `Manager`** (the service is thin). Each absence was a decision.

## Step 5: trace the main flows

A class diagram shows structure; a **sequence** proves it can do the job. Trace the happy path, then the conflict path:

```mermaid
sequenceDiagram
  actor U as Employee
  participant S as BookingService
  participant R as Room
  U->>S: book(room, who, window)
  S->>R: book(who, window)
  Note over R: lock, check overlaps
  R-->>S: Booking
  S-->>U: Booking
```

```mermaid
sequenceDiagram
  actor U as Employee
  participant S as BookingService
  participant R as Room
  U->>S: book(room, who, window)
  S->>R: book(who, window)
  Note over R: lock, overlap found
  R-->>S: BookingConflict
  S-->>U: conflict error
```

If a trace shows a missing method or state, **go back to step 3** and update the diagram, and say so ("the sequence shows I need `cancel`"). That is a strength, not a mistake.

### Search is advisory

`find_available` followed by `book` is two operations. Between them, someone else can take the slot (time of check to time of use):

```python
class Room:
    def __init__(self):
        self.taken = []

    def is_free(self, s, e):
        return not any(s < e2 and s2 < e for s2, e2 in self.taken)

    def book(self, s, e):
        if not self.is_free(s, e):
            return False
        self.taken.append((s, e))
        return True


r = Room()
suggested = r.is_free(600, 660)       # my search: free
r.book(600, 660)                      # someone else gets there first
print(suggested, r.book(600, 660))    # my booking is refused
```

```text
True False
```

My search said "free" (it was true when asked), yet my booking was refused. That is not a bug: **only `book` is atomic and authoritative.** Treat search as a suggestion, make `book` return a clear conflict, and never hold a lock across a search.

## Step 6: code for the core

**Rules to code:** `TimeRange` is half-open `[start, end)`, so `10:00-11:00` and `11:00-12:00` do **not** overlap. `Room.book` checks and inserts under one lock. `find_available` is advisory. Here are the full classes in Python and C#, with 20 threads racing for one slot (run it on a real machine; exactly one wins):

````carousel
```python
from __future__ import annotations

import threading
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Iterable


@dataclass(frozen=True)
class TimeRange:
    start: datetime
    end: datetime

    def __post_init__(self) -> None:
        if self.start.tzinfo is None or self.end.tzinfo is None:
            raise ValueError("timezone-aware datetimes required")
        if self.end <= self.start:
            raise ValueError("end must be after start")

    def overlaps(self, other: "TimeRange") -> bool:
        """Half-open [start, end): back-to-back ranges do not overlap."""
        return self.start < other.end and other.start < self.end


@dataclass(frozen=True)
class Booking:
    booking_id: str
    room_id: str
    organizer: str
    window: TimeRange


class BookingConflict(Exception):
    pass


class Room:
    def __init__(self, room_id: str, name: str, capacity: int) -> None:
        if not room_id or capacity <= 0:
            raise ValueError("room_id required and capacity must be positive")
        self._room_id = room_id
        self._name = name
        self._capacity = capacity
        self._lock = threading.Lock()                 # guards _bookings
        self._bookings: dict[str, Booking] = {}

    @property
    def room_id(self) -> str:
        return self._room_id

    @property
    def capacity(self) -> int:
        return self._capacity

    def is_free(self, window: TimeRange) -> bool:
        with self._lock:
            return self._free_locked(window)

    def book(self, organizer: str, window: TimeRange) -> Booking:
        if not organizer or not organizer.strip():
            raise ValueError("organizer is required")
        with self._lock:                               # check + insert are one step
            if not self._free_locked(window):
                raise BookingConflict(f"{self._room_id} is not free for the requested window")
            booking = Booking(uuid.uuid4().hex[:8], self._room_id, organizer, window)
            self._bookings[booking.booking_id] = booking
            return booking

    def cancel(self, booking_id: str) -> bool:
        with self._lock:
            return self._bookings.pop(booking_id, None) is not None

    def schedule(self) -> tuple[Booking, ...]:
        with self._lock:
            return tuple(sorted(self._bookings.values(), key=lambda b: b.window.start))

    def _free_locked(self, window: TimeRange) -> bool:
        return not any(b.window.overlaps(window) for b in self._bookings.values())


class BookingService:
    def __init__(self, rooms: Iterable[Room]) -> None:
        self._rooms = {r.room_id: r for r in rooms}   # built once, never mutated

    def _room(self, room_id: str) -> Room:
        try:
            return self._rooms[room_id]
        except KeyError:
            raise KeyError(f"unknown room {room_id!r}") from None

    def find_available(self, window: TimeRange, min_capacity: int = 1) -> list[Room]:
        """Advisory: a room free now may be taken before you call book()."""
        return [r for r in self._rooms.values() if r.capacity >= min_capacity and r.is_free(window)]

    def book(self, room_id: str, organizer: str, window: TimeRange) -> Booking:
        return self._room(room_id).book(organizer, window)

    def cancel(self, room_id: str, booking_id: str) -> bool:
        return self._room(room_id).cancel(booking_id)


if __name__ == "__main__":
    nine = datetime(2030, 1, 7, 9, 0, tzinfo=timezone.utc)
    def slot(h0: float, h1: float) -> TimeRange:
        return TimeRange(nine + timedelta(hours=h0), nine + timedelta(hours=h1))

    service = BookingService([Room("r1", "Atlas", 8), Room("r2", "Borealis", 4)])
    service.book("r1", "asha", slot(0, 1))                        # 09:00-10:00
    service.book("r1", "ben", slot(1, 2))                         # back-to-back is fine
    try:
        service.book("r1", "carl", slot(0.5, 1.5))                # overlaps both
    except BookingConflict as exc:
        print("conflict:", exc)
    print([r.room_id for r in service.find_available(slot(0, 1), min_capacity=2)])   # ['r2']

    # Concurrency: 20 threads race for one slot, exactly one wins.
    wins: list[str] = []
    gate = threading.Barrier(20)
    def attempt(i: int) -> None:
        gate.wait()
        try:
            service.book("r2", f"user{i}", slot(3, 4))
            wins.append(f"user{i}")                              # list.append is atomic in CPython
        except BookingConflict:
            pass
    threads = [threading.Thread(target=attempt, args=(i,)) for i in range(20)]
    for t in threads: t.start()
    for t in threads: t.join()
    print("winners:", len(wins))                                  # 1
    assert len(wins) == 1
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;

public sealed record TimeRange
{
    public DateTimeOffset Start { get; }
    public DateTimeOffset End { get; }

    public TimeRange(DateTimeOffset start, DateTimeOffset end)
    {
        if (end <= start) throw new ArgumentException("end must be after start");
        Start = start;
        End = end;
    }

    /// <summary>Half-open [Start, End): back-to-back ranges do not overlap.</summary>
    public bool Overlaps(TimeRange other) => Start < other.End && other.Start < End;
}

public sealed record Booking(string BookingId, string RoomId, string Organizer, TimeRange Window);

public sealed class BookingConflictException : InvalidOperationException
{
    public BookingConflictException(string message) : base(message) { }
}

public sealed class Room
{
    private readonly object _gate = new();                       // guards _bookings
    private readonly Dictionary<string, Booking> _bookings = new();

    public string RoomId { get; }
    public string Name { get; }
    public int Capacity { get; }

    public Room(string roomId, string name, int capacity)
    {
        if (string.IsNullOrWhiteSpace(roomId) || capacity <= 0)
            throw new ArgumentException("roomId required and capacity must be positive");
        RoomId = roomId;
        Name = name;
        Capacity = capacity;
    }

    public bool IsFree(TimeRange window)
    {
        lock (_gate) return FreeLocked(window);
    }

    public Booking Book(string organizer, TimeRange window)
    {
        if (string.IsNullOrWhiteSpace(organizer)) throw new ArgumentException("organizer is required");
        lock (_gate)                                              // check + insert are one step
        {
            if (!FreeLocked(window))
                throw new BookingConflictException($"{RoomId} is not free for the requested window");
            var booking = new Booking(Guid.NewGuid().ToString("N")[..8], RoomId, organizer, window);
            _bookings[booking.BookingId] = booking;
            return booking;
        }
    }

    public bool Cancel(string bookingId)
    {
        lock (_gate) return _bookings.Remove(bookingId);
    }

    public IReadOnlyList<Booking> Schedule()
    {
        lock (_gate) return _bookings.Values.OrderBy(b => b.Window.Start).ToList();
    }

    private bool FreeLocked(TimeRange window) => !_bookings.Values.Any(b => b.Window.Overlaps(window));
}

public sealed class BookingService
{
    private readonly IReadOnlyDictionary<string, Room> _rooms;   // built once, never mutated

    public BookingService(IEnumerable<Room> rooms) => _rooms = rooms.ToDictionary(r => r.RoomId);

    private Room RoomById(string id) =>
        _rooms.TryGetValue(id, out var r) ? r : throw new KeyNotFoundException($"unknown room '{id}'");

    /// <summary>Advisory: a room free now may be taken before you call Book().</summary>
    public IReadOnlyList<Room> FindAvailable(TimeRange window, int minCapacity = 1) =>
        _rooms.Values.Where(r => r.Capacity >= minCapacity && r.IsFree(window)).ToList();

    public Booking Book(string roomId, string organizer, TimeRange window) =>
        RoomById(roomId).Book(organizer, window);

    public bool Cancel(string roomId, string bookingId) => RoomById(roomId).Cancel(bookingId);
}

public static class Program
{
    public static void Main()
    {
        var nine = new DateTimeOffset(2030, 1, 7, 9, 0, 0, TimeSpan.Zero);
        TimeRange Slot(double h0, double h1) => new(nine.AddHours(h0), nine.AddHours(h1));

        var service = new BookingService(new[] { new Room("r1", "Atlas", 8), new Room("r2", "Borealis", 4) });
        service.Book("r1", "asha", Slot(0, 1));                   // 09:00-10:00
        service.Book("r1", "ben", Slot(1, 2));                    // back-to-back is fine
        try { service.Book("r1", "carl", Slot(0.5, 1.5)); }       // overlaps both
        catch (BookingConflictException ex) { Console.WriteLine($"conflict: {ex.Message}"); }
        Console.WriteLine(string.Join(",", service.FindAvailable(Slot(0, 1), minCapacity: 2).Select(r => r.RoomId)));   // r2

        // Concurrency: 20 threads race for one slot, exactly one wins.
        var wins = 0;
        var gate = new Barrier(20);
        var threads = Enumerable.Range(0, 20).Select(i => new Thread(() =>
        {
            gate.SignalAndWait();
            try { service.Book("r2", $"user{i}", Slot(3, 4)); Interlocked.Increment(ref wins); }
            catch (BookingConflictException) { }
        })).ToList();
        threads.ForEach(t => t.Start());
        threads.ForEach(t => t.Join());
        Console.WriteLine($"winners: {wins}");                    // 1
    }
}
```
````

**Design choices to name**

| Choice | Reason |
| :--- | :--- |
| Lock **per room** | Different rooms never contend; the invariant is per room |
| `TimeRange` owns `overlaps` | The tricky boundary rule is tested in one place |
| `Booking` immutable | No one moves a meeting by editing a field; cancel and rebook instead |
| `BookingService` thin | It routes; rules stay with the data |
| Conflict as a domain exception | Simple for a whiteboard; a `Result` is equally valid ([03](../03-generics-exceptions-and-value-objects/README.md)): state the convention |
| Rooms map built once | No structural change after construction, so reads need no lock |

## Edges interviewers push on

### Recurring meetings: an all-or-nothing series

Keep `Booking` a single occurrence. Add a **rule** that expands into occurrences, and accept either all of them or none:

```python
def book_series(taken, start, end, every, count):
    planned = []
    for i in range(count):
        s, e = start + i * every, end + i * every
        if any(s < e2 and s2 < e for s2, e2 in taken + planned):
            return None                      # one clash: nothing is stored
        planned.append((s, e))
    return planned


week = [(1500, 1530)]
print(book_series(week, 60, 90, 1440, 3))
print(book_series([], 60, 90, 1440, 3))
```

```text
None
[(60, 90), (1500, 1530), (2940, 2970)]
```

The first call fails because the **second** occurrence (1500-1530) clashes, and nothing was stored. The second succeeds. Validate everything first, then commit; check occurrences against each other too. You implement the full class in the editor below.

| Edge | What to say |
| :--- | :--- |
| **Overlap boundary** | Half-open ranges: `a.start < b.end and b.start < a.end`. Test `10-11` against `11-12` |
| **Time zones and DST** | Store timezone-aware instants (UTC). Convert only for display. Reject naive datetimes |
| **Bookings in the past** | Needs a clock; inject it so tests are deterministic |
| **Search is advisory** | `book` re-checks atomically and may still conflict |
| **Booking two rooms together** | Both locks in a global order ([10](../10-concurrency-safe-design/README.md)), or a coordinator that rolls back |
| **Many app servers** | A per-process lock does not protect a shared database: use a database exclusion constraint on `(room_id, time range)` or a transaction with row locks |
| **Many bookings** | A linear scan is fine on a whiteboard; keep a sorted list and binary-search the neighbours, or an interval tree |
| **Cancel semantics** | Remove, or soft-cancel with a status (excluded from overlap checks) |
| **Policies** | Max duration, business hours, quotas: a `BookingPolicy` interface (Strategy) |
| **Notifications** | Publish `BookingCreated` and `BookingCancelled`; subscribers are Observers |
| **Permissions** | Cancel-own versus admin: a `Role` check in the service, not scattered in entities |

## When not to over-design

| Situation | Better |
| :--- | :--- |
| The prompt is tiny | Fewer boxes: three classes beat eight |
| No behaviour differs between roles | A `role` field, not subclasses |
| One implementation of a seam | No interface yet; add one when a requirement demands it |
| The interviewer wants code | Shorten the diagram, spend the time on the core |
| Persistence is not asked | A dictionary; mention the repository as an extension |

## Which tool?

| You see | Do this |
| :--- | :--- |
| A one-line prompt | Clarify, write out-of-scope, name the invariant |
| A noun with no behaviour | Make it an attribute or discard it |
| A rule about one object's data | Put it on that object |
| A rule that spans objects | A thin service that delegates |
| "What if two people..." | Atomic check-and-act in the owner, then the database guard |
| "Add recurring / policies / alerts" | Rule expands to occurrences / Strategy / Observer |

## A recipe

```mermaid
flowchart TD
  A["Ask: scope, out-of-scope"] --> B["State the invariant"]
  B --> C["Sort nouns into classes"]
  C --> D["Write CRC lines"]
  D --> E["Draw at most 8 boxes"]
  E --> F["Trace happy and conflict paths"]
  F --> G["Code the core, name extensions"]
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| Coding before clarifying | The fastest way to build the wrong thing | Five minutes of questions |
| Every noun is a class | `Projector`, `Coffee`, `Building` with no use case | Sort and discard |
| A `BookingManager` god class | Owns data, rules, persistence and notifications | Thin service, rules in entities |
| Inheritance for roles | No behaviour difference | A role field |
| Diagram drift | Code contradicts the diagram | Update both |
| Skipping the invariant | Forgetting the boundary case | Say "no overlap" first |
| Locks in callers, or one global lock | Easy to forget; serialises everything | A lock inside `Room` |
| Interfaces before the core works | `IRepository`, `IClock`, `IPolicy`, `IEventBus` everywhere | A seam when a requirement demands it |
| No out-of-scope list | The interviewer assumes you forgot | State what you chose to skip |

## Real-world examples

- **Calendar and room systems:** half-open ranges, tz-aware instants, exclusion constraints in the database.
- **Hotel and appointment booking:** the same interval invariant per resource ([16 · Movie Ticket Booking](../16-movie-ticket-booking/README.md)).
- **Parking lot and elevator:** the same seven steps on different nouns ([12](../12-parking-lot-and-elevator/README.md)).
- **Cloud schedulers:** a resource owns its reservations and enforces non-overlap.

## Practice

Try each item before opening the answer.

### 1. By hand

Sort these nouns from "Design a library system": book, member, loan, due date, fine amount, librarian, shelf, barcode. Which are entities, which value objects, which attributes?

<details>
<summary>Answer</summary>

Entities: `Book` (or `BookCopy`), `Member`, `Loan` (it has an id and a life). Value object: the **due date** window if it has rules; otherwise an attribute of `Loan`. Attributes: fine amount, barcode. `Librarian` is a role or actor, not a class until it has behaviour. `Shelf` is discarded unless a use case needs location.

</details>

### 2. Predict the output

```python
def overlaps(a, b):
    return a[0] < b[1] and b[0] < a[1]


print(overlaps((0, 10), (10, 20)), overlaps((0, 10), (9, 20)), overlaps((5, 6), (0, 100)))
```

<details>
<summary>Answer</summary>

```text
False True True
```

Touching ranges do not overlap, a one-minute overlap does, and a range **inside** another also overlaps (the test is symmetric and covers containment).

</details>

### 3. Find the bug

```python
def overlaps(a, b):
    return a[0] <= b[1] and b[0] <= a[1]


print(overlaps((600, 660), (660, 720)))
```

What does it print, and what is wrong?

<details>
<summary>Answer</summary>

```text
True
```

`<=` treats the shared minute as an overlap, so a back-to-back meeting is refused. With half-open ranges use strict `<`.

</details>

### 4. Where does the rule live?

`BookingService.book` checks overlaps itself and `Room` just stores. What goes wrong, and what is the fix?

<details>
<summary>Answer</summary>

Anyone who calls `Room` directly can break the invariant, and two threads in the service can both pass the check before either stores (a race). Move the check and the insert into `Room.book`, under the room's lock, so the data owner enforces its own rule. The service then only routes.

</details>

### 5. Entity or value object?

`TimeRange`, `Booking`, `Money` in a booking fee. Classify each and say what is different about equality.

<details>
<summary>Answer</summary>

`TimeRange` and `Money` are **value objects**: immutable, equal when their values are equal, no identity. `Booking` is an **entity**: two bookings with the same room and window are still different bookings because each has its own id.

</details>

### 6. Many servers

Two app servers each hold their own `Room` object. Is the per-room lock enough?

<details>
<summary>Answer</summary>

No: each server locks only its own memory, so both can store overlapping bookings. The guarantee has to live in shared storage: an exclusion constraint on `(room_id, time range)` (Postgres), or a transaction that locks the room row and re-checks, mapping a violation to the same conflict error.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. All three use whole-minute ranges, so they run in the browser.

- **[Earliest Free Slot Across Rooms](/practice/code/earliest-free-slot/):** scan each room with a cursor and find the earliest start that fits.
- **[Recurring Booking, All or Nothing](/practice/code/recurring-room-booking/):** book or cancel a whole series atomically.
- **[Audit Existing Bookings for Overlaps](/practice/code/booking-audit/):** sort and sweep to find every clashing pair.

More: [Meeting Room Booking](/practice/code/lld-meeting-room-booking/), [Time Interval](/practice/code/lld-time-interval/) and [Hotel Booking](/practice/code/lld-hotel-booking-1/).

## What you'd say in two minutes

> "I'll clarify first: one office, rooms with capacity, book and cancel by a time window, search by time and capacity, no recurring meetings yet, timezone-aware timestamps. The invariant is that within a room no two active bookings overlap; back-to-back is fine, so I'll use half-open intervals. Actors are employees and admins. From the nouns I get `Room` and `Booking` as entities, `TimeRange` as a value object that owns the overlap rule, and a thin `BookingService` for routing and search; capacity is an attribute and employees are just ids for now. `Room` owns its schedule, so it owns the check-and-insert under its own lock, and different rooms never contend. The service aggregates rooms, a room composes its bookings. I'll trace the booking path and the conflict path, then code `TimeRange`, `Room` and the service. Search is advisory: only `book` is authoritative. On several servers the guarantee moves to a database exclusion constraint. Recurring meetings, policies and notifications are extension points I can sketch after the core."

## Mini interview Q&A

<details>
<summary><strong>1. What do you do in the first five minutes? [BASIC]</strong></summary>

Clarify scope and write it down: functional bullets, non-functional notes, and an **out-of-scope** list. State assumptions aloud and name the key invariant. List actors and use cases. Only then extract classes.

</details>

<details>
<summary><strong>2. How do you find classes in a requirements paragraph? [BASIC]</strong></summary>

Underline nouns and verbs. Keep only the nouns a use case needs and sort each into entity, value object, enum, service, or attribute or discard. Verbs tell you which class owns the behaviour: the one that holds the data it needs.

</details>

<details>
<summary><strong>3. Entity, value object or enum: `TimeRange`, `Booking`, `BookingStatus`? [BASIC]</strong></summary>

`TimeRange` is a value object (equal by values, immutable, owns `overlaps`). `Booking` is an entity (has an id, can be cancelled). `BookingStatus` is an enum, and only if you keep cancelled records.

</details>

<details>
<summary><strong>4. Why `Room *-- Booking` but `BookingService o-- Room`? [BASIC]</strong></summary>

A booking is meaningless without its room: composition. The service just holds references to rooms that exist independently: aggregation. The test is "if I delete the whole, does the part survive?"

</details>

<details>
<summary><strong>5. Add weekly recurring meetings. [SCENARIO]</strong></summary>

Add a `RecurrenceRule` (frequency, interval, until or count). It expands into concrete occurrences, each checked against the schedule, all accepted or none (take the lock once and validate the whole set first). Store a series id so "cancel this" and "cancel series" both work. Timezone and DST rules apply to the rule's local time.

</details>

<details>
<summary><strong>6. Two people click "book" for the same slot at once. [SCENARIO]</strong></summary>

In one process `Room.book` checks and inserts under the room's lock: exactly one wins, the other gets a conflict. Across servers, enforce it in the database with an exclusion constraint, or a transaction that locks the room row and re-checks.

</details>

<details>
<summary><strong>7. Find the earliest one-hour slot free in any room. [SCENARIO]</strong></summary>

Per room, walk the bookings sorted by start with a cursor and look for a gap of at least one hour (also the tail after the last booking). Take the minimum across rooms. The answer is a hint: book it and handle a conflict by retrying.

</details>

<details>
<summary><strong>8. `find_available` returned room 3 and then `book` failed. A bug? [TRICKY]</strong></summary>

No. Search and book are two operations; another user can take the slot in between. Only `book` is atomic and authoritative. Treat search as a suggestion, return a clear conflict, and optionally offer the next best room. Locking during search would block everyone for a read.

</details>

## Quiz

1. What should you name before drawing any class?
   - A) The database
   - B) The programming language
   - C) The invariant that must never be false
   - D) The colour scheme
2. Why is `[10:00, 11:00)` followed by `[11:00, 12:00)` legal?
   - A) Half-open ranges exclude the end, so they only touch
   - B) Rooms are free at lunch
   - C) The clock rounds up
   - D) It is not legal
3. Which of these should be a class?
   - A) `Coffee`
   - B) `Room`
   - C) `Projector`
   - D) `Building` with no use case
4. Why does `Room` own the no-overlap check?
   - A) Because services are slow
   - B) Python requires it
   - C) It owns the schedule, so it owns the rule and the lock
   - D) To make the diagram bigger
5. `Room *-- Booking` is composition because:
   - A) A booking is meaningless without its room
   - B) Rooms are expensive
   - C) The arrow looks nicer
   - D) Bookings are immutable
6. `find_available` says free, then `book` fails. This is:
   - A) A memory leak
   - B) Expected: search is advisory and only `book` is atomic
   - C) A compiler error
   - D) Always a bug in `find_available`
7. A recurring booking where the third occurrence clashes should:
   - A) Book the first two
   - B) Book all and warn
   - C) Ask the user
   - D) Reject all and change nothing
8. On two app servers, what protects the invariant?
   - A) A per-process lock
   - B) A larger heap
   - C) A bigger server
   - D) A database exclusion constraint or transaction

<details>
<summary>Show Answer Key</summary>

1. **C**: the invariant drives the design.
2. **A**: the shared minute is excluded.
3. **B**: only `Room` has a use case behind it.
4. **C**: data owner, rule owner, lock owner.
5. **A**: the lifecycle test.
6. **B**: time of check to time of use.
7. **D**: all or nothing.
8. **D**: shared storage is the guard.

</details>

For more practice, take the full quiz set [Requirements to class diagrams](/practice/quiz/lld-requirements-to-class-diagrams/) (16 questions).

## Glossary

- **Invariant:** a statement that must always be true, such as "no overlap in a room".
- **Entity:** an object with identity that lives over time.
- **Value object:** an immutable object defined by its values.
- **Service:** a thin class that routes and orchestrates without owning data.
- **CRC card:** class, responsibilities, collaborators on one line.
- **Aggregation / composition:** a "has" relationship without / with shared lifecycle.
- **Half-open range:** `[start, end)`: includes start, excludes end.
- **Advisory:** a result that may be stale by the time you act on it.
- **Exclusion constraint:** a database rule that rejects overlapping ranges.
- **Out of scope:** what you chose, aloud, not to build.

> [!cheatsheet] Requirements to Class Diagrams — Master Cheat Sheet
> ### 1. The 7-Step Whiteboard Playbook
> - **Steps 1–4:** Clarify scope → Actors & use cases → Nouns & verbs → CRC responsibilities.
> - **Steps 5–7:** Relationships → Class diagram (`<= 8` core boxes) → Sequence trace & code.
> - **Clarify First:** Scope, business rules, scale, concurrency, time zones, and explicit OUT OF SCOPE items.
>
> ### 2. Modeling, Concurrency & Extensions
> - **Name the Invariant:** State it first (e.g., half-open interval overlap: `a.start < b.end and b.start < a.end`).
> - **Classify Nouns:** Entity (identity) | Value object (`TimeRange`) | Enum | Thin service | Attribute | Discard.
> - **Behavior with Data:** The class that owns the schedule (`Room`) owns both the overlap rule and its lock.
> - **Concurrency & Scale:** Lock inside `Room`, treat search as advisory, and use DB exclusion constraints across servers.
> - **Extensions:** Policy via Strategy, notifications via Observer, recurrence via rule → occurrences, and clock injection for tests.
>
> ### 3. Design & Interview Checklist
> - [ ] State scope, assumptions, and the core invariant before drawing a single box
> - [ ] Keep the diagram focused (`<= 8` boxes) with accurate `*--`, `o--`, `..>`, and `<|..` arrows
> - [ ] Put rules and locks inside the data-owning entity rather than anemic services
> - [ ] Trace at least one end-to-end flow and show clean extension points

## Check yourself

> [!check]
> - I can run the seven steps in order and say what to write at each
> - I can sort nouns into entity, value object, enum, service, attribute or discard
> - I can write a CRC line and put each rule where the data lives
> - I can justify every arrow in a four-box diagram
> - I can explain half-open ranges and why search is advisory
> - I can answer recurring meetings, time zones and many-server follow-ups

## Go deeper on the site

- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): the previous lecture, where the room's lock comes from
- [Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md): the next lecture, the same playbook on new nouns
- [LLD Interview Playbook](../21-lld-interview-playbook/README.md): the full clock and communication protocol
- [OOP Foundations & UML](../02-oop-foundations-and-uml/README.md): arrows and multiplicities

## Further reading

- [Martin Fowler: UML Distilled](https://martinfowler.com/books/umlDistilled.html)
- [UML class diagrams overview](https://www.uml-diagrams.org/class-diagrams-overview.html)
- [Mermaid class diagrams](https://mermaid.js.org/syntax/classDiagram.html) and [sequence diagrams](https://mermaid.js.org/syntax/sequenceDiagram.html)
- [Class-responsibility-collaboration cards](https://en.wikipedia.org/wiki/Class-responsibility-collaboration_card)
- [PostgreSQL: exclusion constraints](https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-EXCLUSION)

## Summary

- **Clarify and name the invariant first:** Lock down scope, out-of-scope items, and the core rule (such as half-open interval overlap) before drawing boxes.
- **Follow the 7-step playbook:** Move systematically from actors and use cases to nouns/verbs, CRC responsibilities, relationships, a compact (`<= 8` boxes) class diagram, and a traced code flow.
- **Put behavior and locks where the data lives:** Entities like `Room` own their schedule invariant and lock, while value objects (`TimeRange`) stay immutable and services stay thin.
- **Design for scale and extensions:** Treat search as advisory, use DB exclusion constraints across servers, inject clocks for testability, and isolate policies/notifications with Strategy and Observer.
## Next

**[12 · Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md)**: apply this playbook end to end on two classic systems.
