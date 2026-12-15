# Process and Thread Questions

A question asks whether a slow request handler should use another process, a thread, or asynchronous I/O.

<!-- hero: method -->

**Track 07: OS Interview Prep and Capstone · Lecture 45 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Choose the concurrency unit from isolation, sharing, and workload needs..
> - **Useful model:** Choose from isolation needs, sharing, blocking behavior, CPU demand, and language runtime constraints.
> - **Main risk:** Processes isolate address spaces; threads share memory; async structures waiting and continuation.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Choose the concurrency unit from isolation, sharing, and workload needs.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/07-os-interview-prep-and-capstone/01-process-and-thread-questions.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Choose the concurrency unit from isolation, sharing, and workload needs..** A process has an address space and OS-managed resources; threads share a process address space but have independent execution state.

## A concrete situation

A question asks whether a slow request handler should use another process, a thread, or asynchronous I/O. A process has an address space and OS-managed resources; threads share a process address space but have independent execution state. Processes offer stronger isolation with more communication cost. Threads share data efficiently but need synchronization. Async I/O can scale waiting workloads without a thread per operation, while CPU-heavy work needs parallel execution or offloading.

```mermaid
flowchart TD
  A[Need isolation?] -->|strong| B[Consider process]
  A -->|shared data| C[Consider thread]
  A -->|I/O waiting| D[Consider async I/O]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const choices = { process: "separate address space", thread: "shared address space", async: "suspend while waiting" };
for (const [kind, tradeoff] of Object.entries(choices)) console.log(`${kind}: ${tradeoff}`);
```

Verified output:

```text
process: separate address space
thread: shared address space
async: suspend while waiting
```

Processes offer stronger isolation with more communication cost. Threads share data efficiently but need synchronization. Async I/O can scale waiting workloads without a thread per operation, while CPU-heavy work needs parallel execution or offloading.

> [!model]
> Choose from isolation needs, sharing, blocking behavior, CPU demand, and language runtime constraints.

> [!pitfall]
> **Common mistake:** “Threads are always lighter” ignores memory, runtime, contention, and failure-isolation costs. Processes isolate address spaces; threads share memory; async structures waiting and continuation.

## Applied design notes

### Choose the unit of concurrency explicitly

For independent, fault-sensitive tasks, process boundaries can contain address-space damage but require explicit IPC. Threads share heap objects and can communicate cheaply, which increases the amount of state that must be synchronized. Async tasks are continuations scheduled when operations become ready; they can use few threads for many I/O waits, but a blocking callback stalls its event-loop thread.

A practical selection can be made in order: Does the task need a different security or failure boundary? Is it mostly waiting or mostly computing? Does the chosen runtime support parallel threads for CPU work? What data must be shared, and how will cancellation and shutdown work? Measure context switches, memory per worker, queue delay, and throughput under the actual request mix. "Process versus thread" is not a binary performance rule; isolation, debugging, library behavior, and deployment shape the decision.

## Practice

**Scenario:** A question asks whether a slow request handler should use another process, a thread, or asynchronous I/O.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Choose from isolation needs, sharing, blocking behavior, CPU demand, and language runtime constraints. When stronger fault isolation or independent address-space ownership outweighs IPC and memory overhead.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **When is a process a better fit than a thread?**
>
> When stronger fault isolation or independent address-space ownership outweighs IPC and memory overhead.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. When does async I/O help most?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. When many tasks spend time waiting on I/O and can share an event-driven execution model.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Process:** the central state or rule being studied here.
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

Continue with [next lesson](../02-memory-and-paging-questions/README.md).

# Supplementary Study Notes

## Choose a concurrency model from the workload

Imagine each request spends 80 ms waiting for a remote service and 2 ms on CPU. A thread-per-request approach is simple, but thousands of blocked requests can retain substantial stack and scheduler state. An event loop can suspend a task during network waiting and resume it when data is ready, but every callback must avoid blocking. A bounded worker pool can contain blocking libraries and cap resource use, with an explicit queue and rejection or backpressure policy.

For CPU-heavy work, asynchronous waiting does not create additional cores. Parallel workers or processes may be needed, subject to language-runtime constraints and memory cost. Also consider cancellation: a client disconnect should not leave expensive work running indefinitely. Compare models using concurrency, memory per active task, context switches, CPU utilization, queue delay, and tail latency under a realistic request mix. Isolation, failure handling, and library support can matter more than a small benchmark of empty tasks.

## Supplementary case: a slow request handler

Imagine each request waits on a remote service for 80 ms and uses 2 ms of CPU. A thread-per-request design can be simple but may retain stacks and scheduler state for many mostly blocked requests. An event loop can suspend a task during network waiting and resume it when data is ready, but every callback must avoid blocking. A bounded thread pool can contain blocking libraries and limit resource use, with a queue that needs explicit backpressure.

If the handler instead performs CPU-heavy image processing, async waiting does not make the computation parallel. Offload CPU work to a worker pool or separate service, measure core utilization, and bound the queue. If a crash in one task must not corrupt others, a process boundary may be justified even though IPC and memory use increase.

The decision is not based on a slogan such as "async scales better." Estimate wait-to-CPU ratio, concurrency, memory per worker, library behavior, failure isolation, and cancellation. Then load-test the expected mix.

## Cheat Sheet

> [!cheatsheet]
> Process and Thread Questions — Master Cheat Sheet
>
> ### Core terms
> - Choose the concurrency unit from isolation, sharing, and workload needs
>
> ### Rule to remember
> Choose the concurrency unit from isolation, sharing, and workload needs.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
