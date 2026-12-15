# Classic Problems: Producer-Consumer, Readers-Writers, Dining Philosophers

These classic scenarios turn synchronization rules into small models: a finite buffer, shared readers and writers, and agents competing for neighboring resources.

<!-- hero: program -->

**Track 03: Synchronization and Deadlock · Lecture 22 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Model the resource graph and policy before choosing synchronization primitives..
> - **Useful model:** Break circular wait by assigning a total order to resources and acquiring them only in increasing order. For a bounded buffer, pair a queue mutex with capacity and item counts.
> - **Main risk:** A deadlock-free acquisition order prevents cycles, but does not by itself guarantee fairness.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Model the resource graph and policy before choosing synchronization primitives.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/03-synchronization-and-deadlock/04-classic-problems-producer-consumer-readers-writers-dining-philosophers.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Model the resource graph and policy before choosing synchronization primitives..** Producer-consumer tests capacity and wakeups.

## A concrete situation

These classic scenarios turn synchronization rules into small models: a finite buffer, shared readers and writers, and agents competing for neighboring resources. Producer-consumer tests capacity and wakeups. Readers-writers tests policy as well as exclusion: reader preference can starve writers, while writer preference may delay readers. Dining philosophers shows how acquiring multiple locks in inconsistent orders can form a cycle. A robust design makes the resource policy explicit.

```mermaid
flowchart TD
  A[Producer waits for capacity] --> B[Mutex protects queue] --> C[Consumer waits for item] --> D[Policy controls fairness]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### What each classic problem tests

Producer-consumer checks capacity, queue integrity, and wakeup behavior. A useful invariant is queued items plus available slots equals the fixed capacity. Shutdown adds another state: sleeping workers must be awakened even if no more items will arrive.

Readers-writers requires a policy as well as exclusion. Readers can share a read-only phase, but a writer needs exclusive access. Reader preference can starve a writer under a continuous stream of readers; writer preference can delay readers. A fair queueing policy can bound bypass, usually with some throughput cost. State fairness in terms of who can be postponed and for how long.

Dining philosophers exposes circular wait. If everyone holds the left fork and waits for the right, every resource is held and awaited. A total ordering breaks the cycle: assign each fork a rank and acquire lower rank first. A waiter that grants both forks together is another option, trading concurrency for simpler reasoning. The same bug appears when service code takes account, cache, and index locks in inconsistent orders. A lock-order table makes the dependency cycle visible during review.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const order = ["left fork", "right fork"];
const globalOrder = [...order].sort();
console.log("consistent acquisition order:", globalOrder.join(" then "));
```

Verified output:

```text
consistent acquisition order: left fork then right fork
```

Readers-writers tests policy as well as exclusion: reader preference can starve writers, while writer preference may delay readers. Dining philosophers shows how acquiring multiple locks in inconsistent orders can form a cycle. A robust design makes the resource policy explicit.

> [!model]
> Break circular wait by assigning a total order to resources and acquiring them only in increasing order. For a bounded buffer, pair a queue mutex with capacity and item counts.

> [!pitfall]
> **Common mistake:** There is no one “fair” readers-writers lock policy; fairness depends on the contract and workload. A deadlock-free acquisition order prevents cycles, but does not by itself guarantee fairness.

## Compare the classic problems by invariant

Producer-consumer focuses on a bounded resource. The queue size must stay between zero and capacity; a producer waits when full, and a consumer waits when empty. Semaphores can represent free and occupied slots, while a mutex protects the queue's data structure. The protocol must preserve both counts when an exception or cancellation interrupts a producer between reserving capacity and inserting the item.

Readers-writers focuses on compatibility: multiple readers can safely inspect immutable state at once, but a writer needs exclusive access. Reader preference improves read throughput but can starve writers. Writer preference limits writer delay but can starve readers under a constant write stream. A FIFO policy gives a more explicit order but may reduce throughput. The right policy depends on whether freshness, write latency, or read throughput matters most; the name "read-write lock" alone does not reveal the fairness guarantee.

Dining philosophers focuses on cyclic resource acquisition. If every philosopher grabs one fork then waits for the other, all can hold one and none can progress. A global ordering prevents a cycle because every wait edge points from a lower-ranked fork to a higher-ranked fork. A waiter that allocates both forks atomically eliminates hold-and-wait. Allowing only N-1 philosophers to compete prevents all N from holding one fork, though fairness still needs a separate argument.

## Map each solution to safety and liveness

For each algorithm, state its safety property first: no buffer overflow, no concurrent writer conflict, or no fork shared by adjacent eaters. Then state the progress property: every waiting producer eventually inserts, every writer eventually enters, or each philosopher eventually eats. Mutual exclusion can prove safety while a bad queue policy still permits starvation. Deadlock freedom proves that the system is not permanently stuck in a cycle, but it does not prove bounded waiting. Test the invariants after every state transition in a small simulation before relying on a more complex implementation.

## Compare solutions by safety and progress

The bounded producer-consumer queue asks two different questions. Safety means a consumer never removes an item that was not inserted and producers never exceed capacity. Progress means a producer or consumer that can proceed is not blocked forever by the protocol. A design can satisfy safety and still deadlock if it holds a lock while waiting for a condition that another thread can only establish by taking that lock.

Readers-writers adds a fairness choice. Letting new readers enter whenever no writer currently owns the lock can starve a writer if readers arrive continuously. Preventing new readers after a writer queues can avoid writer starvation, but may delay readers behind a steady stream of writers. “Readers-writers lock” therefore describes a family of policies; check the runtime's documented fairness behavior before relying on one.

Dining philosophers is a compact model of competing for multiple resources. If every philosopher acquires the left fork and waits for the right, the circular wait forms. A global ordering on fork identifiers prevents that cycle: acquire the lower-numbered fork first, then the higher-numbered fork. This prevents deadlock, though it does not by itself guarantee fairness. One philosopher might repeatedly lose the race and starve.

### Write the proof obligation before the code

For each solution, state the invariant and the progress goal separately. For the queue, the item count remains between zero and capacity. For readers-writers, readers never overlap a writer, while the chosen admission policy defines whose wait is bounded. For dining philosophers, adjacent philosophers never eat simultaneously, and the strategy should state whether a hungry philosopher eventually gets both forks.

Then trace the smallest difficult case: a full queue with several producers, a writer arriving during many readers, or all philosophers requesting forks together. A short state trace often reveals whether a protocol is safe but unfair, deadlock-free but prone to starvation, or simply incorrect.

## Practice

**Scenario:** These classic scenarios turn synchronization rules into small models: a finite buffer, shared readers and writers, and agents competing for neighboring resources.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Break circular wait by assigning a total order to resources and acquiring them only in increasing order. For a bounded buffer, pair a queue mutex with capacity and item counts. Every dependency points toward a higher-ranked resource, so a cycle would require ranks to increase and return to the start, which is impossible.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **How does a global lock order prevent dining philosophers deadlock?**
>
> Every dependency points toward a higher-ranked resource, so a cycle would require ranks to increase and return to the start, which is impossible.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What tradeoff can reader preference create?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. A continuous stream of readers can postpone a waiting writer indefinitely.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Bounded buffer:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/)
- [Track overview](../README.md)

## Next

Continue with [next lesson](../05-deadlock-conditions-and-prevention/README.md).

# Supplementary Study Notes

## Extended analysis: choose the fairness contract

In a readers-writers system, define fairness precisely. FIFO admission means a later reader cannot overtake an earlier writer indefinitely. Writer preference can reduce writer delay but can cause readers to queue behind a constant writer stream. Reader preference maximizes concurrent read access but leaves a writer vulnerable to starvation. A real service may instead use a read-write lock with a documented policy or use immutable snapshots so readers avoid the lock entirely.

For dining philosophers, global ordering is easy to verify: every wait edge moves from a lower-ranked to a higher-ranked lock, so a cycle would require ranks to increase and return to the starting rank. A waiter that grants both resources atomically also prevents hold-and-wait. A "butler" that permits at most N-1 philosophers to compete breaks the possibility that all N hold one fork, although it does not by itself define fairness.

### Transfer the pattern

When code needs two resources, write their order at the API boundary. Examples include locking a source and destination account during transfer, or locking two cache buckets during rehash. Consistent ordering prevents a class of deadlocks regardless of which request arrives first.

## Write down the progress guarantee

The bounded-buffer solution has both a safety condition and a progress question. Safety says the queue never contains more than its capacity and a consumer never removes a nonexistent item. Progress says a producer or consumer that can proceed eventually gets a chance. Locks and semaphores can preserve safety while still allowing starvation if scheduling or admission order repeatedly favors the same participants.

Readers-writers makes the tradeoff visible. Reader preference can keep throughput high while a steady stream of readers delays a writer indefinitely. Writer preference limits writer delay but can make new readers wait behind queued writers. FIFO ordering gives a clearer admission promise but may reduce throughput when a slow operation holds the front position. State which guarantee the application needs, then choose a primitive whose documented policy provides it. For dining philosophers, preventing circular wait rules out deadlock, but it does not prove every hungry philosopher will eat soon; fairness needs a separate argument.

## Cheat Sheet

> [!cheatsheet]
> Classic Problems: Producer-Consumer, Readers-Writers, Dining Philosophers — Master Cheat Sheet
>
> ### Core terms
> - Model the resource graph and policy before choosing synchronization primitives
>
> ### Rule to remember
> Model the resource graph and policy before choosing synchronization primitives.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
