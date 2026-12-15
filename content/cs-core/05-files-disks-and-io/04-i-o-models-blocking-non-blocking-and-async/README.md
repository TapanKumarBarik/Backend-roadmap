# I/O Models: Blocking, Nonblocking and Async

A server has thousands of network connections. One slow client should not require one dedicated blocked thread per connection.

<!-- hero: program -->

**Track 05: Files, Disks and I/O · Lecture 36 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Concurrency model is about waiting.
> - **Useful model:** This count compares simple architectural models only. Real servers use bounded thread pools, multiple loops, kernel support, and workload-specific limits.
> - **Main risk:** Choose based on what waits: network readiness, operation completion, blocking library calls, or CPU computation.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  parallelism is simultaneous execution.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/05-files-disks-and-io/04-i-o-models-blocking-non-blocking-and-async.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Concurrency model is about waiting.** Blocking I/O waits in the calling thread until an operation can proceed.

## A concrete situation

A server has thousands of network connections. One slow client should not require one dedicated blocked thread per connection. Blocking I/O waits in the calling thread until an operation can proceed. Nonblocking I/O returns promptly when it would otherwise wait; readiness APIs report which descriptors can make progress. Asynchronous APIs report completion of submitted operations. These models describe waiting and notification; they do not by themselves guarantee that work runs in parallel.

```mermaid
flowchart TD
  A[Submit I/O] --> B{Wait model?}
  B --> C[Blocking call]
  B --> D[Readiness notification]
  B --> E[Completion notification]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const connections = 1000;
const threadPerConnection = connections;
const eventLoops = 1;
console.log("thread model threads:", threadPerConnection);
console.log("event loop threads:", eventLoops);
```

Verified output:

```text
thread model threads: 1000
event loop threads: 1
```

Nonblocking I/O returns promptly when it would otherwise wait; readiness APIs report which descriptors can make progress. Asynchronous APIs report completion of submitted operations. These models describe waiting and notification; they do not by themselves guarantee that work runs in parallel.

> [!model]
> This count compares simple architectural models only. Real servers use bounded thread pools, multiple loops, kernel support, and workload-specific limits.

> [!pitfall]
> **Common mistake:** “Async” does not mean “CPU work is parallel.” A single event loop still needs offloading for blocking or CPU-heavy operations. Choose based on what waits: network readiness, operation completion, blocking library calls, or CPU computation.

## Applied design notes

### Readiness, completion, and backpressure

A readiness API reports that an operation may make progress; the application still calls read or write and must handle partial results. An asynchronous completion API reports the result of an operation submitted earlier. Confusing the two can cause missed data or duplicated requests. Edge-triggered readiness systems require draining an available descriptor until it would block; otherwise no new edge may arrive while unread bytes remain. Level-triggered readiness can report it again while work remains, at the cost of repeated notifications.

High concurrency also needs backpressure. If incoming requests arrive faster than the service can process them, queues grow, memory is consumed, and latency increases. Bound pending work and define whether callers wait, receive a retry response, or are shed. Async I/O can reduce blocked thread counts for network waits, but CPU-heavy work still occupies the event-loop thread unless offloaded. Measure per-operation latency, queue depth, event-loop delay, and cancellation behavior rather than judging a model by thread count alone.

## Practice

**Scenario:** A server has thousands of network connections. One slow client should not require one dedicated blocked thread per connection.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This count compares simple architectural models only. Real servers use bounded thread pools, multiple loops, kernel support, and workload-specific limits. It indicates an operation may make progress without blocking; the caller still performs the I/O and handles partial results.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What does a readiness notification guarantee?**
>
> It indicates an operation may make progress without blocking; the caller still performs the I/O and handles partial results.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why can blocking work stall an event loop?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. The event loop cannot process other callbacks while its thread remains inside the blocking call.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Blocking:** the central state or rule being studied here.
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

Continue with [next lesson](../05-raid-and-storage-reliability/README.md).

# Supplementary Study Notes

## Treat readiness as permission to try

With readiness-based I/O, a notification says an operation is likely to make progress without blocking. It does not reserve the socket or promise that a whole buffer will be transferred. Another event or a partial write can change how much is accepted before the call would block. Keep an offset into the output buffer, resume from that offset on a later writable notification, and remove the registration when the response is complete.

Completion-based APIs have a different contract: the application submits an operation and later receives its result. Both styles need bounded queues and backpressure. If producers create work faster than the network drains it, memory grows even though the event loop itself never blocks. A useful design sets per-connection output limits, pauses upstream reads when the limit is reached, and handles cancellation and errors explicitly. The word "async" alone does not specify these lifecycle rules.

## Supplementary case: partial network writes

A nonblocking socket write can accept only part of a buffer. The caller must remember the unsent suffix and resume when the descriptor becomes writable. Treating one readiness notification as "the entire response was sent" truncates data. A readiness loop should also stop when the operation would block; continuing to spin defeats the purpose of nonblocking I/O.

A completion-based API has a different state model: submit an operation with a buffer that remains valid until completion, then consume the completion result. Cancellation must account for whether the operation completed, partially completed, or is still in flight. These lifetime rules are why async APIs often need explicit operation objects and bounded in-flight counts.

Backpressure closes the loop. If the network is slow, the application should not keep accepting unlimited response buffers. Cap per-connection and global queued bytes, pause reads when downstream work is full, or reject excess requests. Event loops reduce idle-thread cost only when their callbacks remain short and their queues are bounded.

## Cheat Sheet

> [!cheatsheet]
> I/O Models: Blocking, Nonblocking and Async — Master Cheat Sheet
>
> ### Core terms
> - Concurrency model is about waiting
> - parallelism is simultaneous execution
>
> ### Rule to remember
> Concurrency model is about waiting; parallelism is simultaneous execution.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
