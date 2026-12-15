# Processes, Threads or Async: Choosing for a Backend Service

Choose the unit of concurrency from the work and isolation you need.

<!-- hero: program -->

**Track 01: Processes and Threads · Lecture 12 of 65** · Prerequisites: [threads](../03-threads/README.md), [inter-process communication](../04-inter-process-communication/README.md)

> [!sixty]
> - **Processes:** separate address spaces and stronger fault/resource isolation.
> - **Threads:** shared-memory workers that fit blocking APIs but need coordination.
> - **Async tasks:** cooperative work on an event loop; useful when many tasks wait on I/O.
> - **CPU parallelism:** depends on cores, runtime behavior, and native code—not just the word “async.”
> - **Production choice:** consider throughput, latency, failure boundaries, and operability.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/01-processes-and-threads/05-processes-threads-or-async-choosing-for-a-backend-service.pdf)

## Roadmap

By the end, you can:

1. Match CPU-bound and I/O-bound work to a concurrency model.
2. Explain the trade-offs among process, thread, and event-loop isolation.
3. Identify blocking work that can stall an event loop.
4. Make a measured choice using workload and failure-boundary requirements.

> [!key]
> **Start with the workload and the runtime, then measure.** Async helps organize many waits; threads support shared-memory blocking work; processes add isolation and can use multiple cores, with communication and memory costs.

## Three kinds of work in one service

Consider an API that accepts network requests, reads a database, and renders reports. Most request time may be spent waiting on sockets or database I/O. Report generation may instead spend time compressing or transforming data. These are different bottlenecks and can justify different execution models in one service.

```mermaid
flowchart TD
  W[Classify the work] --> C{CPU-bound?}
  C -->|yes| P[Process pool or native parallel worker]
  C -->|no| I{Many concurrent I/O waits?}
  I -->|yes| A[Async event loop with nonblocking APIs]
  I -->|no| T[Simple thread or synchronous worker]
```
Figure: A first-pass choice tree; it is a starting hypothesis, not a benchmark result.

| Model | Strength | Costs and failure boundaries |
|---|---|---|
| Multiple processes | Address-space isolation; can run on multiple cores | More memory and startup cost; communicate explicitly; supervise child failures |
| Threads | Share memory and work with blocking libraries | Synchronization, races, and resource contention; runtime may limit CPU parallelism |
| Async tasks | Handle many waits with fewer OS threads when APIs are nonblocking | One blocking call can stall a loop; cancellation and task ownership need discipline |
| Synchronous worker pool | Simple control flow and bounded concurrency | One worker per active blocking operation can use more threads under high wait concurrency |

Do not equate “async” with “parallel.” One event loop commonly runs one callback at a time on its thread; tasks yield at await points so another task can proceed while I/O is pending. Conversely, threads may overlap blocking operations; whether pure-language CPU code runs in parallel depends on the runtime and build. Python's concurrency documentation explicitly distinguishes these choices and notes that defaults vary between regular and free-threaded builds.

## A simple decision helper

This toy Python function returns a starting point from three workload flags. It does not measure throughput and does not replace checking the chosen runtime or libraries.

```python
def first_choice(cpu_bound, many_io_waits, blocking_library):
    if cpu_bound:
        return "process or native worker pool"
    if many_io_waits and not blocking_library:
        return "async event loop"
    if blocking_library:
        return "bounded thread pool"
    return "simple synchronous worker"

for workload in [(True, False, False), (False, True, False), (False, True, True)]:
    print(first_choice(*workload))
```

Equivalent JavaScript:

```javascript
function firstChoice(cpuBound, manyIoWaits, blockingLibrary) {
  if (cpuBound) return "process or native worker pool";
  if (manyIoWaits && !blockingLibrary) return "async event loop";
  if (blockingLibrary) return "bounded thread pool";
  return "simple synchronous worker";
}
for (const workload of [[true, false, false], [false, true, false], [false, true, true]]) {
  console.log(firstChoice(...workload));
}
```

It prints the same three recommendations. A real service must also set queue limits, timeouts, cancellation behavior, and overload policy.

> [!model]
> **Concurrency is a resource budget.** Each model spends memory, CPU scheduling, coordination, and operational complexity differently; choose the smallest model that meets measured requirements.

> [!pitfall]
> **Do not move blocking work into an async function and call it done.** If it runs directly on the event-loop thread, it blocks other tasks until the call returns.

## Deep dive: estimate the shape of concurrency

Begin with the work each request performs. A request that waits 80 ms for a remote database and spends 2 ms on CPU is mostly waiting. A thread-per-request design can express that workflow directly, but 10,000 blocked requests may retain thread stacks, scheduler state, and runtime bookkeeping. An asynchronous runtime can suspend a task while waiting and use a smaller number of threads to serve many sockets. That works only when I/O and libraries cooperate with the event loop; one blocking call can stall every task assigned to that loop.

CPU-heavy work has a different shape. If each request performs 50 ms of computation, converting the wait to `await` does not create CPU capacity. Parallel threads or worker processes may be needed, subject to the language runtime and available cores. A bounded worker pool limits simultaneous CPU work and provides a place to apply backpressure. If the pool queue is unbounded, it can accumulate requests faster than workers finish them, hiding overload until memory and latency grow.

### Compare operational properties

Processes give separate address spaces and can contain some memory errors, but sharing data requires IPC and process startup or supervision. Threads share memory and are efficient for communication, but mutable state needs synchronization and a process crash often affects every thread. Async tasks can represent many mostly waiting operations without one operating-system thread per task, but cancellation, task-local context, error propagation, and blocking calls need careful handling. These models can coexist: a service might use async network handling, a small CPU worker pool, and separate processes for risky plugins.

Choose from the required behavior, not from a slogan. Ask whether work is CPU-bound or I/O-bound, whether dependencies block, how much isolation is needed, what parallelism the runtime supports, and how shutdown and cancellation should work. Then load-test with realistic payloads and latency distributions. Measure throughput, p50 and tail latency, memory per active request, queue depth, CPU utilization, lock wait, and context switches. Include overload behavior: what happens when arrivals exceed sustainable completion rate?

### Use Little's Law as a sizing check

For a stable system, average concurrency is approximately arrival rate multiplied by average time in the system. If a service receives 500 requests per second and average latency is 100 ms, then about 50 requests are in flight on average: `500 * 0.1 = 50`. This does not mean the service needs exactly 50 threads. Some requests wait on I/O, some consume CPU, and bursts can push concurrency far above the average. The calculation is a consistency check that connects throughput, latency, and in-flight work.

If the service can complete at most 400 requests per second but receives 500, the queue grows rather than reaching a stable average. Adding more request threads may increase memory and contention without increasing completion rate. Bound concurrency and the queue, then apply backpressure or reject excess work so overload is visible. Measure distributions and bursts, not just averages. A system that handles 500 requests per second for one minute may still fail under the same average rate if arrivals come in sharp bursts.

### Make the choice reversible

Start with the simplest model supported by the runtime and libraries, then load-test the actual dependency mix. A bounded pool can isolate blocking clients while the rest of a service uses asynchronous I/O. Separate CPU-heavy tasks into a worker pool so they do not stall the event loop. Move a risky parser into a process only when the stronger failure boundary justifies IPC and operational complexity. Instrument queue time and cancellation before increasing concurrency. This staged approach lets measured bottlenecks guide the next boundary instead of committing the whole service to one concurrency style.

### Runtime behavior changes the comparison

Some language runtimes allow CPU-bound threads to run in parallel across cores; others serialize parts of execution because of a runtime lock or interpreter design. Native extensions may release such a lock, and process workers may provide parallelism at higher memory and communication cost. These details are runtime-specific and can change between versions. Check the actual implementation and benchmark the operation you care about instead of transferring a slogan about threads or async across languages.

### Bound work at the scarce resource

Concurrency limits should reflect what can bottleneck: CPU cores, database connections, remote-service quotas, memory, or file descriptors. A process with 500 async tasks may still hold 500 database connections if each task acquires one too early. A thread pool with 20 workers may be fine if work mostly waits but may saturate CPU if every task performs heavy computation. Use separate limits for independent bottlenecks and release scarce resources before waiting on unrelated work.

### Review the tail, not only the mean

Before choosing a concurrency model, examine p95 and p99 latency along with the mean. A few requests may hold a thread for a long time because they call a slow dependency, while most finish quickly. A single average can hide those outliers. Record queue wait, active service time, and external wait separately, then compare runs with the same arrival pattern. If a model improves throughput but increases the tail sharply, decide whether that tradeoff meets the service's latency objective.

## Practice

<details>
<summary>A service handles many sockets with short waits and almost no per-request CPU work. What would you try first?</summary>

A nonblocking async/event-driven approach is a reasonable first hypothesis. Validate library support, cancellation, backpressure, and measured latency and throughput.
</details>

<details>
<summary>A report renderer saturates one core with pure computation. Will adding more async tasks necessarily use more cores?</summary>

No. Async tasks mainly coordinate waiting. Use a runtime-supported process or native worker strategy when CPU parallelism is needed.
</details>

<details>
<summary>A mature database driver blocks while waiting. What options do you have?</summary>

Use a bounded thread pool, select a supported nonblocking driver, or isolate the work in processes if fault boundaries justify it. Measure and cap concurrency.
</details>

## Small observation project

Profile one endpoint under realistic concurrent load. Split time into CPU work, database/network waits, queueing, and serialization. Record p50/p95 latency, throughput, CPU, memory, and worker saturation before and after changing one concurrency model. Avoid comparing configurations with different timeouts or request mixes.

## Interview questions

> [!interview]
> **When would you choose processes over threads?**
>
> When address-space isolation, fault containment, or runtime-supported CPU parallelism matters enough to justify extra memory, startup, and IPC costs.

> [!interview]
> **When does async help a backend service?**
>
> When many tasks spend time waiting and the libraries are nonblocking, an event loop can make progress on other tasks during those waits. A blocking call in the loop can stall them all.

> [!interview]
> **How do you decide among the models in production?**
>
> Characterize CPU versus wait time and concurrency needs, check runtime/library semantics, set resource limits, then benchmark realistic traffic and observe latency, memory, saturation, and failure behavior.

## Quick quiz

1. Does async automatically run pure CPU work on multiple cores?
2. What is the main shared-state risk of threads?
3. What resource/failure boundary do processes add?
4. What happens when a blocking call runs on a single event-loop thread?

<details>
<summary>Answers</summary>

1. No.
2. Races and synchronization errors.
3. Separate address spaces and process-level failure/resource isolation.
4. Other tasks on that loop cannot run until the call yields or returns.
</details>

## Glossary

- **I/O-bound:** limited mainly by waiting for input/output rather than computation.
- **CPU-bound:** limited mainly by computation time.
- **Event loop:** scheduler that runs tasks and resumes them when events or I/O are ready.
- **Backpressure:** limits work creation when the system cannot safely keep up.
- **Worker pool:** a bounded set of workers that reuse execution resources.

## Practice problems

1. For a CPU-heavy image transform, a blocking database call, and many idle sockets, select a model for each and list one condition that could change the choice.
2. Explain why unbounded thread creation can exhaust resources even when each request mostly waits.
3. Design a measurement plan that compares an async server with a bounded thread pool fairly.

## Further reading & sources

- Python documentation, [Concurrent Execution](https://docs.python.org/3/library/concurrency.html) (model selection by workload and runtime build).
- Python documentation, [asyncio and free-threaded Python](https://docs.python.org/3/library/asyncio-threading.html) (event-loop scheduling and blocking work).
- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (processes, threads, and CPU scheduling).

## Cheat Sheet

> [!cheatsheet] Processes, Threads or Async — Master Cheat Sheet
> ### First-pass fi
> - CPU-heavy: process pool or native parallel code, after checking runtime semantics.
> - Many nonblocking I/O waits: async/event loop.
> - Blocking libraries: bounded thread pool.
> - Simple, low-concurrency service: synchronous workers may be enough.
> ### Check before choosing
> - Isolation/failure boundary, shared state, library support, and cancellation.
> - Bound queues and workers; measure latency, throughput, CPU, memory, and saturation.
> - Async is concurrency; it does not itself guarantee parallel execution.

## Next

Continue with [Track: CPU Scheduling](../../02-cpu-scheduling/README.md).
