# Monitors and Condition Variables

A worker waits until a queue has an item. It should sleep while the queue is empty and wake when a producer adds work.

<!-- hero: program -->

**Track 03: Synchronization and Deadlock · Lecture 21 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Condition variables coordinate sleeping.
> - **Useful model:** Write down the predicate before writing the wait. Notify after changing state so the predicate may have become true; waiters re-check it while holding the monitor lock.
> - **Main risk:** A notification means “check again,” not “the condition is yours.”
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  the mutex protects the predicate.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/03-synchronization-and-deadlock/03-monitors-and-condition-variables.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Condition variables coordinate sleeping.** A monitor groups shared state with operations that preserve its invariants.

## A concrete situation

A worker waits until a queue has an item. It should sleep while the queue is empty and wake when a producer adds work. A monitor groups shared state with operations that preserve its invariants. A condition variable lets a thread sleep while holding a logical predicate such as “queue is nonempty.” The waiter releases the monitor lock as it sleeps and reacquires it before continuing. Always wait in a loop because wakeups can be spurious or another worker can consume the item first.

```mermaid
flowchart TD
  A[Lock monitor] --> B{Predicate true?}
  B -->|no| C[Wait and release lock] --> A
  B -->|yes| D[Use state, then unlock]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### The predicate is the contract

A condition variable does not remember a signal for a future waiter. The durable truth is a predicate protected by a mutex, such as "the queue contains an item" Correct waiting acquires the mutex, checks the predicate in a loop, and sleeps by atomically releasing the mutex as it waits. On wakeup it reacquires the mutex and checks the predicate again before using the state.

The atomic release-and-sleep transition prevents a lost wakeup: without it, a producer could insert an item and notify after a consumer checks "empty" but before it goes to sleep. The loop also handles spurious wakeups and competition; a second consumer might remove the item first. Notification means the state may have changed, not that the awakened thread owns a resource. For a bounded queue, separate not-empty and not-full conditions make the predicates clear. Notify one waiter when one item or slot becomes available; broadcast may fit shutdown or a transition that enables many waiters, though it can wake threads that immediately contend for the same mutex. Every access to the predicate must obey the monitor's locking protocol.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
let queue = [];
function takeIfAvailable() {
  while (queue.length === 0) return "wait";
  return queue.shift();
}
queue.push("job-1");
console.log("consumer:", takeIfAvailable());
```

Verified output:

```text
consumer: job-1
```

A condition variable lets a thread sleep while holding a logical predicate such as “queue is nonempty.” The waiter releases the monitor lock as it sleeps and reacquires it before continuing. Always wait in a loop because wakeups can be spurious or another worker can consume the item first.

> [!model]
> Write down the predicate before writing the wait. Notify after changing state so the predicate may have become true; waiters re-check it while holding the monitor lock.

> [!pitfall]
> **Common mistake:** Checking the predicate once in an if statement is unsafe: a wakeup does not reserve the condition for the awakened thread. A notification means “check again,” not “the condition is yours.”

## The predicate is the source of truth

A condition variable does not store a notification for the future. It lets a thread sleep until another thread may have changed shared state. The durable fact is the predicate protected by the mutex: queue-not-empty, capacity-available, or shutdown-requested. The waiter locks, checks the predicate, and calls a wait operation that releases the lock while sleeping. When woken, it reacquires the lock and checks the predicate again. The loop handles spurious wakeups and races with another waiter that may consume the condition first.

This atomic release-and-wait step prevents a lost wakeup. If a consumer checked `queue.empty()` without holding the mutex, a producer could enqueue and signal before the consumer actually sleeps. The consumer would then sleep after the signal and miss the already available item. Holding the same mutex for predicate check and state change closes that gap. The notifier should update state under the mutex before signaling so that wakeups correspond to a visible condition.

## Choose signal, broadcast, and shutdown behavior

Signal one waiter when one unit of work becomes available and any waiting consumer can proceed. Broadcast when the state change could enable several waiters or when all waiters need to reevaluate a shared condition. A broadcast can create a thundering herd: many threads wake, contend for one mutex, and most go back to sleep. Some APIs or monitor designs offer stronger handoff semantics than others, so follow the exact contract rather than assuming the awakened thread runs immediately.

For shutdown, a worker's predicate may be `queue has work OR closed`. The worker exits only when `closed AND queue empty`, which drains accepted work. If shutdown should discard queued work, clear it under the lock and define how callers learn their tasks were dropped. In both cases, notify all waiters after publishing the shutdown state; otherwise an idle worker can remain asleep forever. Correctness is about both safety (no item lost or duplicated) and liveness (a worker eventually wakes to observe work or shutdown).

## Translate a condition wait into a correct protocol

Suppose a worker waits until a queue is non-empty. The condition variable does not store “the queue is ready”; the queue state does. The worker locks the queue mutex, checks whether the queue is empty, and waits in a loop while it remains empty. Waiting atomically releases the mutex as the thread blocks. When signalled, the worker reacquires the mutex and checks again before removing an item.

The loop handles both spurious wakeups and ordinary races. A signal means that some state may have changed, not that the awakened worker owns an item. Another worker may consume it first. Likewise, a producer can add one item and signal one worker, while a shutdown path may broadcast to all workers because every one must inspect the stopping flag. The state predicate and the lock make the decision; the notification only prompts another check.

### Prevent lost notifications and shutdown hangs

The producer must change the queue while holding the same mutex used by the waiter's predicate check. Otherwise, this timing is possible: the worker observes an empty queue, the producer inserts and signals, then the worker starts waiting after the signal has already been lost. With the shared mutex and atomic release-and-wait operation, the producer cannot slip between the predicate check and the wait transition.

Shutdown is another predicate, often `stopping || !queue.empty()`. Set the flag under the mutex, broadcast, and let each worker decide whether to drain remaining items or exit. Define that policy explicitly. If workers exit as soon as `stopping` becomes true, queued work may be abandoned; if they drain first, shutdown may take longer but preserves accepted work.

## Practice

**Scenario:** A worker waits until a queue has an item. It should sleep while the queue is empty and wake when a producer adds work.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Write down the predicate before writing the wait. Notify after changing state so the predicate may have become true; waiters re-check it while holding the monitor lock. The condition can become false before the awakened thread reacquires the lock, and wakeups may be spurious.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why is condition waiting written as a while loop?**
>
> The condition can become false before the awakened thread reacquires the lock, and wakeups may be spurious.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What protects the predicate while a thread checks and waits?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. The monitor mutex, with the condition-wait operation releasing and reacquiring it atomically as specified by the runtime.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Monitor:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/)
- [Track overview](../README.md)

# Supplementary Study Notes

## Extended analysis: monitor semantics and shutdown

Many common condition-variable APIs use Mesa-style semantics: a notifier changes state and signals while holding the mutex, but the awakened waiter competes to reacquire it later. This is why the waiter must loop and re-check the condition. Some theoretical monitor descriptions use Hoare-style semantics where control transfers immediately to the waiter; application APIs typically require following their own documented contract rather than assuming this idealized handoff.

Shutdown is a predicate too. A worker might wait while the queue is empty and shutdown is false. A producer sets shutdown under the same mutex and broadcasts to all waiters; each wakes, checks both conditions, and exits if there is no more work. Signaling only one worker can leave the rest asleep forever after the queue is drained.

### Lost wakeup checklist

The state predicate, its mutex, and the condition variable form one protocol. Change the predicate while holding the mutex, notify after the change, and have waiters check in a loop under that mutex. If notification is sent without the same state discipline, the wakeup may not correspond to a durable condition.

## Avoid a lost wakeup

Suppose a consumer checks `queue.empty()` without holding the mutex, then prepares to sleep. A producer can enqueue and signal in the gap between that check and the consumer actually waiting. The consumer may then sleep although work is available. A condition variable's wait operation coordinates releasing the associated mutex with beginning the wait. The producer changes the predicate under that same mutex and signals after making the state true.

For a worker pool, make the predicate explicit: wake if the queue has work, or if shutdown has been requested. Stop only when shutdown is active and the queue is empty; otherwise dequeue one item. This policy drains accepted work during orderly shutdown. A different service may discard queued work, but that is an API decision to state. Signals are hints to re-check state, not stored permits; if no waiter exists, a signal can disappear without violating correctness because the predicate remains the source of truth.

## Cheat Sheet

> [!cheatsheet]
> Monitors and Condition Variables — Master Cheat Sheet
>
> ### Core terms
> - Condition variables coordinate sleeping
> - the mutex protects the predicate
>
> ### Rule to remember
> Condition variables coordinate sleeping; the mutex protects the predicate.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../04-classic-problems-producer-consumer-readers-writers-dining-philosophers/README.md).
