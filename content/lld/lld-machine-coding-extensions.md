# 35 · A file in the middle of a path

A tree contains /app/logs/a.txt and /app/b.txt. Start in /app/logs and resolve ../b.txt. Now try to continue through b.txt to another name.

```mermaid
flowchart LR
  A["Root"] --> B["Find file"] --> C["Reject child"]
```

## Design decision

Walk the path one component at a time. An ordinary name requires the current node to be a directory. A file is a valid final target for reading but cannot supply another child. Validate the complete target before changing the working directory.

### Trace it by hand

Try changing directory to ../b.txt, then list the current directory.

**Expected behaviour.** Reject the change. The working directory remains /app/logs and still lists a.txt.

## Coding drills

| Exercise | What to implement |
|---|---|
| In-Memory File System | Build a file system in memory with directories, files, sizes and removal, using the Composite idea. |
| Address Book | Keep contacts with normalised phones and emails, reject duplicates, update atomically and search across fields. |

### Interview check

**What does the Composite pattern let you do?**

Treat a single item and a group of items the same way. File and Directory both are Nodes.

**What is the size of a directory here?**

The sum of its children's sizes. 5 + 2 = 7.

# 36.01 · Logging without wasted work

A service spends time assembling large debugging messages even when only warnings are enabled.

```mermaid
flowchart LR
  A["Level"] --> B["Format"] --> C["Sink"]
```

## Design decision

Decide eligibility before evaluating an expensive message factory. Attach structured context once and send the resulting event to the eligible sinks. Define whether one failing sink should prevent another from receiving the event.

### Trace it by hand

Record factory invocations for a suppressed debug message and an accepted warning.

**Expected behaviour.** Only the warning needs formatting. If two sinks accept it, both can share the same immutable event.

## Coding drills

| Exercise | What to implement |
|---|---|
| Logging: A Level Filter With Per-Logger Overrides | Decide whether a record is kept from a default level and overrides on dotted logger names, where the most specific override wins. |
| Logging: Build the Message Only If the Line Is Kept | Write a logger that compares the level first and builds the message only afterwards, so a dropped debug line never runs the expensive function, and a bad message cannot break the caller. |

### Interview check

**What should a logger check first?**

Whether the level is high enough. Before any work.

**What does a lazy message mean?**

A function that builds the text only when needed. Pass a callable.

# 36.02 · Retry only the failing channel

A booking confirmation reaches email but the SMS provider fails. A job retry currently sends both messages again.

```mermaid
flowchart LR
  A["Email sent"] --> B["SMS failed"] --> C["SMS retry"]
```

## Design decision

Track delivery by notification ID and channel. Persist each outcome independently. Carry a stable idempotency key to a provider that supports it and reconcile ambiguous responses before assuming a send failed.

### Trace it by hand

The second SMS attempt succeeds.

**Expected behaviour.** Email has one successful delivery. SMS has two attempts and one confirmed delivery. A new job replay finds no pending channel.

## Coding drills

| Exercise | What to implement |
|---|---|
| Notifications: Retry Only What Can Succeed Later | Run a send with a list of waits between attempts: retry a transient failure, stop at once on a permanent one, and give up with an error that says how many tries were made. |
| Notifications: The Second Request With the Same Key Sends Nothing | Wrap a send function so a repeated idempotency key returns the first result without sending again, and so a failed send leaves the key free to retry. |

### Interview check

**What is an idempotency key?**

A unique id that makes repeats safe. Same key, same effect.

**What happens with a repeated key?**

The second request is ignored. Duplicate ignored.

# 37.01 · Unsubscribe during delivery

Listener A removes listener B while processing the first event. The broker walks the live subscriber list.

```mermaid
flowchart LR
  A["Snapshot"] --> B["Deliver"] --> C["Next event"]
```

## Design decision

Specify snapshot semantics. Copy the subscribed callbacks under a lock and invoke the snapshot outside it. Changes become visible on the next publication. Decide separately how callback failures are isolated.

### Trace it by hand

Publish twice with A and B initially subscribed.

**Expected behaviour.** Both see the first event. Only A sees the second. Avoid holding the subscription lock while calling user code.

## Coding drills

| Exercise | What to implement |
|---|---|
| Pub-Sub: Match a Topic Against a Wildcard Pattern | Decide whether a dotted topic matches a subscription pattern where * is exactly one segment and # is any number of segments, including none. |
| Pub-Sub: An Append-Only Log With Consumer Offsets | Store messages in an append-only log and let each consumer keep its own offset, with poll, commit, redelivery before commit, seek and lag. |

### Interview check

**What does a bus map?**

A topic to its subscribers. Topic to handlers.

**What does `publish` do?**

Calls every subscriber of the topic. Fan-out.

# 37.02 · Equal deadlines in a scheduler

Jobs B and C are due at minute five. Earlier job A is cancelled. The queue should still produce a predictable order.

```mermaid
flowchart LR
  A["Due time"] --> B["Sequence"] --> C["Execute"]
```

## Design decision

Order entries by deadline and then insertion sequence. Keep a cancellation token or version per job. Discard obsolete entries when they reach the head. Extract work before calling the user callback.

### Trace it by hand

Insert B before C and advance a fake clock to five.

**Expected behaviour.** B runs before C and A never runs. Advancing to five again should not repeat completed one-shot jobs.

## Coding drills

| Exercise | What to implement |
|---|---|
| Scheduler: Run Tasks in Order on a Clock You Control | Build a scheduler whose time is a number you advance by hand, so tie-breaking, tasks in the past and tasks that schedule more tasks are all testable without sleeping. |
| Scheduler: What Is Due, What Was Missed, and When Next | Work out the runs of a fixed-rate recurring job that are due at a given moment, with a policy to catch up on every missed run or to skip to the latest, and the time of the next one. |

### Interview check

**Which structure gives the next task fastest?**

A min-heap. O(log n) push and pop.

**What is the heap keyed by?**

Run time. Earliest first.

# 38.01 · Deleting inside a transaction

A key contains blue. A transaction deletes it, reads it and then rolls back. A naive lookup falls through to the original value.

```mermaid
flowchart LR
  A["Base value"] --> B["Delete marker"] --> C["Rollback"]
```

## Design decision

Distinguish an absent entry in the transaction layer from a deletion marker. Search from the newest layer outwards. A marker ends the search. Rollback discards the layer and commit applies the changes to its parent.

### Trace it by hand

Delete blue and then roll back.

**Expected behaviour.** The transactional read is missing. The later read returns blue. Committing the deletion instead removes the base value.

## Coding drills

| Exercise | What to implement |
|---|---|
| Transactional KV: Layers and Tombstones | Build a key-value store whose begin, commit and rollback work on a stack of change layers, with a tombstone so a delete hides a key below it. |
| Transactional KV: Count Values in O(1) Across Transactions | Add count(value) to a transactional store so it stays correct through nested begin, commit and rollback without scanning the keys. |

### Interview check

**What does `begin` do in the layered design?**

Pushes a new layer of changes. Cheap.

**Where does `get` look first?**

In the top layer. Newest wins.

# 38.02 · A duplicate payment callback

An order receives the same payment callback twice before a warehouse worker ships it.

```mermaid
flowchart LR
  A["Pending"] --> B["Paid"] --> C["Ship"]
```

## Design decision

A transition table names legal moves. Validate the payment ID against the order and record processed event IDs with the state change. Shipment needs a separate durable operation key. A different payment for an already paid order requires reconciliation.

### Trace it by hand

Replay the same callback after shipping.

**Expected behaviour.** The duplicate produces no new shipment and never moves the order back to paid.

## Coding drills

| Exercise | What to implement |
|---|---|
| Order State Machine: A Table, Duplicate Events and History | Write an order whose legal moves live in one table, whose repeated events are ignored, and whose history records every move. |
| Order Store: Optimistic Version Check on Every Save | Write a store that only accepts a state change from a caller who saw the current version, so two writers cannot both win. |

### Interview check

**What is a state machine?**

States plus the allowed moves between them. A table of transitions.

**Where do you keep the allowed moves?**

In a table from state to allowed next states. One place.

# 39.01 · A jump on the last turn

A board ends at 30. A player stands on 24 and rolls four. A ladder runs from 28 to 30. When is victory checked?

```mermaid
flowchart LR
  A["Roll"] --> B["Land"] --> C["Jump"]
```

## Design decision

Write the turn contract before implementing the board. In this version an overshoot stays in place, a legal landing resolves one jump, then victory is tested. Inject the die so a test can prescribe the turn.

### Trace it by hand

Repeat from 29 with a roll of three.

**Expected behaviour.** The first example wins via the ladder. The second overshoots and remains on 29. Other house rules require different tests.

## Coding drills

| Exercise | What to implement |
|---|---|
| Snake and Ladder: A Board That Rejects Bad Jumps | Validate every jump when the board is built, reject cycles, and resolve a square to the square where a piece finally rests. |
| Snake and Ladder: Turns, Jumps and the Exact Finish | Run a game one roll at a time: rotate players, apply a jump, stay put on an overshoot, and stop when someone lands exactly on the last square. |

### Interview check

**How is the board best represented?**

A dict of jump squares. Square to target.

**What does a ladder do?**

Moves the player up. To a higher square.

# 39.02 · Deal the last hand safely

A deck has three cards left and a caller asks for five. The old implementation removes cards until it fails.

```mermaid
flowchart LR
  A["Check count"] --> B["Draw"] --> C["Commit hand"]
```

## Design decision

Choose an all-or-nothing contract. Validate the hand size before removing anything and ensure one owner controls the deck during the deal. Test a deterministic order separately from shuffle quality.

### Trace it by hand

Request five cards, then three.

**Expected behaviour.** The failed deal leaves three cards available. The second returns all three exactly once and the deck becomes empty.

## Coding drills

| Exercise | What to implement |
|---|---|
| Deck of Cards: A Card That Cannot Change | Write an immutable Card value object with checked rank and suit, equality by value, a hash, a text form and a parser. |
| Deck of Cards: Fisher-Yates Shuffle With an Injected Random Source | Shuffle a sequence into a new list so that every order is possible, using a random function passed in so a test can script it. |

### Interview check

**What is a value object?**

An object equal by its values and not changed. Card('A','S').

**Why freeze the Card?**

So it is hashable and safe to share. Set membership.

# 41.01 · Expiry without sleeping

A promotion expires at a fixed instant. A real-time test sleeps and sometimes sees an unexpected result.

```mermaid
flowchart LR
  A["Clock"] --> B["Boundary"] --> C["Spy"]
```

## Design decision

Pass a controllable clock and a recording sender. Define validity as strictly earlier than expiry. A stub supplies a known input and the spy records the observable effect. Start each case with fresh state.

### Trace it by hand

Call just before expiry, exactly at expiry and immediately after.

**Expected behaviour.** Only the first call sends a promotion. Inspect the recorded recipient as well as the number of calls.

## Coding drills

| Exercise | What to implement |
|---|---|
| Testability: A Fake Clock and a TTL Cache That Uses It | Write a FakeClock that tests can move by hand and a cache that asks an injected clock for the time, so expiry is tested without sleeping. |
| Testability: Write a Spy Test Double | Build a small test double that records every call, plays scripted answers and failures, and can check what it was called with. |

### Interview check

**How does pytest find tests?**

Functions named `test_*` in `test_*.py` files. Naming convention.

**What does a test usually use to check results?**

A plain `assert`. Pytest rewrites for good messages.

# 41.02 · An event after a successful change

An order raises a paid event but the storage write can fail. A listener starts fulfilment before the payment is durable.

```mermaid
flowchart LR
  A["Pay"] --> B["Record event"] --> C["Publish"]
```

## Design decision

Record the event as part of the successful operation. For reliable external delivery, persist an outbox entry in the same transaction as the order. A dispatcher can retry and handlers should recognise duplicate event IDs.

### Trace it by hand

Fail the transaction, then retry successfully.

**Expected behaviour.** The failed attempt leaves no durable event. A successful retry records one logical event. Delivery attempts may still occur more than once.

## Coding drills

| Exercise | What to implement |
|---|---|
| Domain Events: An In-Process Event Bus With Isolated Handlers | Write a bus where handlers subscribe by event type, run in order, cannot break each other, and can be removed again. |
| Domain Events: An Order That Records Its Own Events | Write immutable event classes, an order that records an event for each legal change, and a service that publishes them only after the change succeeded. |

### Interview check

**What does Mediator do?**

Routes communication between peers so they do not know each other. A central coordinator.

**How many links do 3 users have through a mediator?**

3. One per user instead of each pair.
