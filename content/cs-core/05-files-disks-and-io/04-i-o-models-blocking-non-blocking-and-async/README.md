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

## Follow readiness, completion, and ownership

In blocking I/O, a thread calls a read operation and waits until data is available or an error occurs. This is straightforward, but a large number of waiting threads consumes stack and scheduler resources. Non-blocking I/O returns promptly when an operation cannot proceed and reports a condition such as “try again later.” The application must keep track of which socket is ready and resume its state machine without losing partial input or output.

Readiness APIs notify that an operation is likely to make progress; the next read can still return fewer bytes than requested or say to wait again. Completion APIs instead report that a submitted operation has finished, subject to the particular API's contract. Treating these models as identical leads to subtle bugs: a readiness notification is not a complete message, and a completion result may transfer ownership of a buffer until the operation finishes.

### Build a correct incremental protocol handler

TCP provides a byte stream, not message boundaries. A non-blocking handler may receive half of a header, several messages in one read, or only part of a response write. Store parser state per connection: bytes accumulated, expected frame length, and pending output offset. When writable, continue from that offset rather than resending the whole response. Bound input sizes and per-connection buffers so a peer cannot consume unlimited memory by announcing a huge frame or sending very slowly.

Cancellation and close are part of the lifecycle. A callback may run after the application has requested cancellation, depending on the API. Do not reuse or free a buffer while the kernel may still access it. Associate operations with a connection generation or stable request identifier so a late completion cannot be mistaken for work on a newly reused descriptor.

### Concurrency is not automatically parallelism

Async tasks can reduce the cost of waiting, but CPU-heavy work still occupies a thread. One blocking filesystem or DNS call on an event-loop thread can stall every connection scheduled there. Move blocking work to a suitable pool or use a genuinely asynchronous API. Conversely, a small service with modest concurrency may be simpler and safer with a bounded thread pool.

Choose by workload and failure handling: count simultaneous waits, measure memory per connection, identify blocking dependencies, and define backpressure. A system that accepts work faster than it can process it needs a bounded queue, rejection policy, or rate limit regardless of whether it uses threads or async tasks.

### Understand selector and completion lifecycles

A readiness loop typically registers a socket, waits for readiness events, and then performs non-blocking reads or writes until the operation would block. Edge-triggered notification models may require draining the socket until no more progress is possible; otherwise unread data can remain without another event. Level-triggered models can report readiness again while the condition remains true, trading repeated notifications for a simpler drain requirement. Check the API's contract.

With completion I/O, submission and completion are distinct events. The operation may still be using the buffer after the submission call returns. Keep the buffer and request metadata alive until completion or cancellation is definitively resolved. On completion, inspect the transferred byte count and continue partial operations as needed. Ownership rules are part of correctness, not just memory-management details.

### Apply backpressure at every queue

An event loop can accept thousands of sockets while each connection accumulates pending output. If clients read slowly, output buffers can grow without bound. Set per-connection and global limits, pause reads when downstream work is saturated, and define whether to reject, shed, or disconnect. Backpressure prevents one slow consumer from turning concurrency into memory exhaustion.

Measure event-loop lag, queue length, active connections, and bytes buffered, not only task count. A low thread count can coexist with overload if tasks and buffers accumulate. Similarly, a large worker pool can hide waiting until the downstream database becomes saturated. The design needs end-to-end limits.

### Treat cancellation as part of the protocol

Cancellation can arrive while a task waits for readiness, after a completion is submitted, or while it owns partially parsed input. Define which state is retained and who cleans it up. If a client disconnects, stop work that can safely be cancelled, but do not assume an already-issued database write or remote request was undone. Cancellation is a request to stop, not proof that no side effect occurred.

Use deadlines that propagate across layers so a request does not continue consuming resources after its caller has given up. A deadline should bound queue wait and downstream operations as well as the top-level handler. Record cancellation and timeout reasons separately to distinguish client abandonment, overload, and service failures.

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

## Next

Continue with [next lesson](../05-raid-and-storage-reliability/README.md).
