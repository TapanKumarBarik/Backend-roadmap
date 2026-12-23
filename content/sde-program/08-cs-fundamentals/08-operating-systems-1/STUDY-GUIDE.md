# Operating systems workbook
*CS Fundamentals · From the first process to a busy worker pool*

> [!oneline] Separate the work a process can do from the resources it is waiting for. Trace CPU time, shared state, memory references and storage requests independently.

## How to use the cases

Each case starts with a decision. Predict the result before reading the table. After the worked answer, change one assumption and check the result again. The final design lab combines the decisions in a single system.

## Case 08 · A shell starts a command

A shell launches a program and then prints another prompt. What keeps the shell alive while the program runs?

The operating system gives each process a virtual address space and schedules runnable work on CPUs. A program on disk is a set of instructions. A process includes a running instance, memory mappings and open resources. A process can be ready, running, waiting for an event or terminated. Ready work can run when a CPU is available. Waiting work needs its event first.

```mermaid
flowchart LR
  A["Shell"]:::blue --> B["Fork"]:::green
  B --> C["Exec"]:::blue
```
Figure: Collect child status with wait.

| Event | Parent | Child |
| --- | --- | --- |
| Before fork | Running shell | Absent |
| After fork | Positive PID | Zero result |
| Launch | Wait for child | Run new program |
| Exit | Collect status | Terminated |

On a Unix-like system a successful fork returns twice. The parent sees the child PID and the child sees zero. The child can replace its program with exec while retaining its PID. The parent can wait for the child and collect its exit status. A failed fork creates no new process.

> [!worked] Starting with one process, how many execute a fresh print after three unconditional successful forks?
> The population doubles at each round, from 1 to 2, 4 and 8. Eight execute the print, and seven are new children. This assumes every process runs every fork and output is written once after the forks.

### Change one detail

Only the original parent runs a second fork. How many processes exist before any exit?

Three. The first fork creates one child and the parent alone creates a second.

> [!mistakes] Check the assumption
> Buffered output prepared before a fork can be copied and flushed more than once. Count print executions separately from displayed text.

### On paper

Sketch a shell that launches one child. Trace the normal path, a failed fork and an exec error. State who reports each failure and which process must wait.

## Case 09 · Time-slice two requests

A report needs five milliseconds of CPU. A small lookup needs two. Both arrive at time zero, with the report first. Can the lookup finish sooner without adding a core?

Threads in one process normally share code and heap memory while each has its own registers and stack. A context switch saves one execution state and restores another. Scheduling chooses the next runnable thread. For this calculation ignore switching overhead and I/O.

```mermaid
flowchart LR
  A["Ready queue"]:::blue --> B["CPU slice"]:::green
  B --> C["Resume"]:::blue
```
Figure: State the time quantum and switch overhead.

| Time | Running | Remaining report | Remaining lookup |
| --- | --- | --- | --- |
| 0–2 | Report | 3 | 2 |
| 2–4 | Lookup | 3 | 0 |
| 4–6 | Report | 1 | 0 |
| 6–7 | Report | 0 | 0 |

First come first served finishes the report at 5 and the lookup at 7. Round robin with a quantum of 2 requeues unfinished work at the tail. The lookup first runs at 2 and completes at 4. The report finishes at 7. Response measures time to first service. Turnaround measures time to completion.

> [!worked] What happens to mean turnaround?
> First come first served averages (5 + 7) / 2 = 6. Round robin averages (4 + 7) / 2 = 5.5. The lookup improves while the report finishes later.

### Change one detail

How much time does the report spend waiting in the two-job round robin schedule?

Its total time is seven and CPU service is five. With no I/O it waits two milliseconds.

> [!mistakes] Check the assumption
> Reducing the quantum increases opportunities to switch. When switching has a cost, shorter slices can reduce useful throughput.

### On paper

Add a third two-millisecond request at time 1. Recompute first-service and completion times for every request. Define your tie order for arrivals at a slice boundary.

## Case 10 · Lose an increment, then prevent it

Two worker threads record one completed delivery each. The shared counter starts at 7. Both read 7 and both store 8. Where did the second delivery go?

An increment is a read, a calculation and a write unless the operation provides stronger guarantees. Protect the entire read-modify-write as one critical section. A mutex gives one owner access at a time. A counting semaphore represents available permits and can admit several workers.

```mermaid
flowchart LR
  A["Read"]:::blue --> B["Modify"]:::green
  B --> C["Write"]:::blue
```
Figure: Acquire shared resources in a consistent order.

| Step | Worker A | Worker B | Counter |
| --- | --- | --- | --- |
| 1 | Read 7 | — | 7 |
| 2 | — | Read 7 | 7 |
| 3 | Store 8 | — | 8 |
| 4 | — | Store 8 | 8 |

A mutex can also create waiting cycles. Worker A holds inventory and waits for billing. Worker B holds billing and waits for inventory. Mutual exclusion, hold and wait, no forced release and circular wait are all present. Acquiring locks in a consistent global order prevents that circular wait.

> [!worked] Why is locking only the final store insufficient?
> The stale value was computed before the lock. Serialize the complete update or use a suitable atomic increment. The two logical increments then produce 9.

### Change one detail

Can three permits protect a single non-atomic increment?

No. More than one worker can still enter. Use a mutex or atomic operation for the count.

> [!mistakes] Check the assumption
> A semaphore initialized to three limits concurrent jobs to three. It still allows three simultaneous updates to the same shared field.

### On paper

Write down two resources and two workers. Draw the wait cycle, then impose alphabetical acquisition order. Show where a worker can wait and why the other can still finish.

## Case 11 · A bounded queue under memory pressure

A video pipeline holds at most two frames. The producer is faster than the consumer. What makes the producer wait, and what happens if the consumer’s memory pages are no longer resident?

Use a mutex around the queue. Producers wait while it is full and consumers wait while it is empty. A condition wait releases the associated mutex while asleep and reacquires it on return. Recheck the predicate because another worker may have taken the slot. The same distinction between access and availability appears in readers-writers and dining philosophers.

```mermaid
flowchart LR
  A["Producer"]:::blue --> B["Buffer"]:::green
  B --> C["Consumer"]:::blue
```
Figure: Separate waiting for work from waiting for memory.

| Reference | FIFO event | LRU event |
| --- | --- | --- |
| A | Fault | Fault |
| B | Fault | Fault |
| A | Hit | Hit |
| C | Replace A | Replace B |
| A | Replace B | Hit |

Virtual addresses name pages. Page tables map resident pages to frames. An absent page can fault and delay a worker even when the queue is nonempty. With two frames and references A, B, A, C, A, FIFO evicts the oldest arrival while LRU evicts the least recently touched page.

> [!worked] How many faults occur under each policy?
> FIFO has four faults. LRU has three. The hit on A changes its recency, while its original insertion time stays unchanged.

### Change one detail

With three frames, how many faults occur for A B A C A?

Three under both policies. Each distinct page fits and none needs eviction.

> [!mistakes] Check the assumption
> Sleeping while holding the queue mutex can keep the consumer from freeing a slot. A condition wait and an ordinary sleep have different effects.

### On paper

Trace a two-slot buffer through three produces and one consume. Mark when the third producer waits and wakes. Add the five memory references and separate queue waiting from fault handling.

## Case 16 · Follow a file from memory to disk

A program allocates a 4,100-byte buffer and reads a 4,100-byte file. Does that mean one disk request per allocation or one per page?

An allocator manages byte ranges in a process. Virtual memory maps pages to frames. A file system maps file offsets to storage blocks. With 4,096-byte data blocks and a dense file, bytes at offsets 0 through 4,095 occupy the first block. The final four bytes use part of the second. A warm cache can satisfy the read without a device request.

```mermaid
flowchart LR
  A["Allocate"]:::blue --> B["Map blocks"]:::green
  B --> C["Schedule I/O"]:::blue
```
Figure: Separate the mechanical model from cache and SSD behavior.

| Policy | Visit order | Movement |
| --- | --- | --- |
| FCFS | 50, 10, 55, 90 | 120 |
| Nearest first | 50, 55, 90, 10 | 120 |
| LOOK upward | 50, 55, 90, 10 | 120 |
| LOOK downward | 50, 10, 55, 90 | 120 |

For a separate rotating-disk exercise, start at cylinder 50 with requests 10, 55 and 90. FCFS follows arrival order. Shortest seek time first chooses the nearest pending cylinder. LOOK moves in a chosen direction to the last request there and then reverses. Sum absolute movements, ignoring rotational latency.

> [!worked] Does the nearest request always reduce total travel?
> No. Here it ties FCFS. Change the arrival order to 90, 10, 55. FCFS now travels 40 + 80 + 45 = 165 while nearest first stays at 120.

### Change one detail

How much unused space remains in two 4096-byte blocks after 4100 bytes?

8192 minus 4100 leaves 4092 bytes under the simple dense allocation model.

> [!mistakes] Check the assumption
> Cylinder distance models a moving disk head. SSD access has different costs, so this calculation does not predict SSD latency.

### On paper

Draw two aligned blocks and a deliberately unaligned buffer. Compute unused bytes and page crossings separately. Compare a cold read with a repeat read served from cache.

## Case 19 · When a working set stops fitting

A worker cycles through pages A, B, C and D. Its allocation drops from four frames to three. Why can losing one frame suddenly change nearly every access?

A classic segment describes a logical region with a base and bound. For a byte length of 600, valid offsets run from 0 to 599. Paging instead divides a virtual address into a fixed-size page number and offset. A mapped range can be much larger than the pages used recently.

```mermaid
flowchart LR
  A["Segment"]:::blue --> B["Page"]:::green
  B --> C["Frame"]:::blue
```
Figure: Try a smaller batch before changing capacity.

| Frames | First four | Second four | Total faults |
| --- | --- | --- | --- |
| 3 | 4 misses | 4 misses | 8 |
| 4 | 4 misses | 4 hits | 4 |
| 5 | 4 misses | 4 hits | 4 |

A working set approximates the distinct pages touched in a recent window. Starting empty with exact LRU, the reference string A B C D A B C D touches four pages. With three frames every reuse comes just after eviction. Spending most of the time moving pages instead of doing useful work is thrashing.

> [!worked] With segment base 4000 and byte length 600, where does offset 599 land? What about 600?
> Offset 599 maps to 4599. Offset 600 is outside the segment and must fail the bounds check before the translation is accepted.

### Change one detail

How many pages are active in the last four references of A A B B C C D D?

The window contains C C D D, so the working set contains just C and D.

> [!mistakes] Check the assumption
> A high virtual address-space size by itself says little about the active working set. Watch fault activity together with useful throughput and memory pressure.

### On paper

Compare A B C D A B C D with A A B B C C D D on three frames. Hand-count LRU misses and explain how changing access order changes the result.

## Design lab · Why a thumbnail worker slows down

A service runs three worker processes. Each has an active set of four private pages during resizing. A shared code region occupies another two resident pages in total. Assume the operating system can devote ten frames to the service. Ignore every other process and assume all active sets overlap in time.

### Count physical demand

Counting the shared region once gives 3 × 4 + 2 = 14 frames. Counting it for every worker exaggerates physical demand. Comparing only a single worker with the machine understates it. With two workers the simplified demand is ten. There is no spare capacity for a burst.

| Workers | Private frames | Shared frames | Demand | Margin |
|---|---|---|---|---|
| 1 | 4 | 2 | 6 | 4 |
| 2 | 8 | 2 | 10 | 0 |
| 3 | 12 | 2 | 14 | −4 |

Demand above capacity does not by itself prove thrashing. Access timing, reuse distance and the cost of bringing a page back all matter. Compare completed images per second, CPU service, time blocked and major faults under the same input rate.

### Separate three reasons for waiting

```mermaid
flowchart TD
  A["Ready"]:::blue --> B["Running"]:::green
  B --> C["Wait for item"]:::grey
  B --> D["Wait for page I/O"]:::grey
  C --> A
  D --> A
```
Figure: A worker that cannot run yet needs a different fix from one that is runnable and waiting for CPU time.

Suppose job J arrives at 0, first runs at 3, computes for 2, blocks for a page read until 11, waits ready until 12 and finishes after another 3 of computation. Its response time is 3 and turnaround is 15. Of those 15 units only 5 were CPU service. Six were I/O wait and four were ready-queue wait.

### Design the handoff

Use a bounded queue. A producer enqueues a reference to a completed input buffer and gives up ownership. A consumer removes it under a mutex and releases the mutex before decoding or performing disk I/O. The condition protecting a wait is evaluated under the same mutex that protects the queue.

```pseudo
acquire queue mutex
while queue empty and input still open
    wait on item condition, releasing and reacquiring the mutex
if queue empty and input closed
    release mutex and exit
remove one job
notify a producer that space became available
release queue mutex
process the job and release its buffer
```

A shutdown notification must wake sleepers so they can recheck the close flag. A consumer that exits on an empty queue without checking that flag can vanish during a temporary gap. An unbounded queue can hide overload until its buffers displace the very pages the workers need.

### Choose an experiment

| Symptom | First measurement | Change one variable |
|---|---|---|
| Many ready workers | CPU time and queue delay | Reduce competing jobs |
| Workers asleep with jobs pending | Predicate and wake events | Reproduce a missed handoff |
| High fault service time | Reuse and resident pages | Reduce concurrent working sets |
| One long storage queue | Request sizes and latency | Batch adjacent reads |

Run a fixed batch with one, two and three workers. If two finishes first, repeat the experiment with smaller image buffers. A change in the best worker count suggests a memory-related limit. It still needs corroborating measurements. Lower parallelism can also reduce lock contention or storage queueing.

> [!worked] An independent accounting check
> Each accepted job must be queued, processing, completed or explicitly failed. At shutdown compare the sum of those counts with the input total. A fast benchmark that quietly drops work is measuring the wrong service.

## Key terms

- **Process** — A running program has resources and execution state.
- **Fork** — A successful call creates one child.
- **Thread** — A schedulable execution path has its own stack.
- **Response** — Measure arrival to first CPU service.
- **Race** — A result depends on an unsafe interleaving.
- **Mutex** — Serialize the whole critical section.
- **Predicate** — Recheck availability after a wake-up.
- **Page fault** — A missing mapping may demand OS work.
- **Allocation** — Virtual addresses and file offsets are different coordinates.
- **Block** — The final block may contain unused bytes.
- **Segment** — Check the offset against the segment length.
- **Working set** — Count distinct pages in a recent window.

## Interview questions

### Does exec normally create another PID? {tricky}

No. A successful exec replaces the calling process image. If it fails, the caller must handle the error.

### What if the report waits for disk at time 1? {basic}

It leaves the ready queue until its event occurs. The lookup may run immediately even before the report’s original quantum expires.

### How is starvation different from deadlock? {scenario}

A starved worker can wait indefinitely while others progress. In a deadlocked cycle each participant waits on another member that cannot proceed.

### Why can a consumer remain slow even after being signaled? {tricky}

The signal permits another predicate check. The consumer must still run, reacquire the mutex and access the required data pages.

### Can a 4,100-byte buffer cross three 4,096-byte pages? {scenario}

Yes. If the first byte is at offset 4,095, the first page holds one byte, the second holds 4,096 and a third holds three.

### How could you recover without more physical RAM? {scenario}

Reduce concurrent workers or batch work to improve locality. Verify that repeated faults fall and completed work rises under the same demand.

> [!cheat]
> - Collect child status with wait.
> - State the time quantum and switch overhead.
> - Acquire shared resources in a consistent order.
> - Separate waiting for work from waiting for memory.
> - Separate the mechanical model from cache and SSD behavior.
> - Try a smaller batch before changing capacity.
