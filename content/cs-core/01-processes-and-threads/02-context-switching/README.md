# Context Switching

A context switch lets a CPU stop one execution context and resume another.

<!-- hero: program -->

**Track 01: Processes and Threads · Lecture 9 of 65** · Prerequisites: [process states](../00-what-a-process-is/README.md), [CPU scheduling goals](../../02-cpu-scheduling/00-scheduling-goals-and-metrics/README.md)

> [!sixty]
> - **Context:** the state needed to resume a thread or process correctly.
> - **Save:** preserve the outgoing context before it can be overwritten.
> - **Restore:** load the incoming context and resume at its saved instruction.
> - **Trigger:** a timer, blocking call, interrupt, or scheduler decision may lead to a switch.
> - **Cost:** useful work pauses; caches and translation state may also be affected.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/01-processes-and-threads/02-context-switching.pdf)

## Roadmap

By the end, you can:

1. Describe the save-and-restore work in a context switch.
2. Distinguish a mode switch from a context switch.
3. Explain why switching can cost more than the instructions that save registers.
4. Estimate the fraction of a short time slice spent doing useful work.

> [!key]
> **A context switch changes which saved execution context owns the CPU.** Entering the kernel does not always cause a switch; the current thread may return to user mode immediately.

## A timer interrupts a request

Suppose a service has one request handler using the CPU while another task is ready. A timer interrupt gives the kernel a chance to run its scheduler. If the scheduler chooses different work, the kernel saves the current thread's state, selects the next thread, restores its state, and returns to it. The exact registers and privileged bookkeeping depend on the architecture and OS.

```mermaid
sequenceDiagram
  participant A as Thread A
  participant K as Kernel scheduler
  participant B as Thread B
  A->>K: timer or blocking even
  K->>K: save A, choose B, restore B
  K-->>B: return to B's saved instruction
```
Figure: A simplified switch between two threads.

The saved context includes architectural state required to continue—typically the program counter/instruction pointer, stack pointer, and general registers. The kernel also tracks scheduling state and, when switching address spaces, arranges the right memory-translation context. Modern CPUs may retain tagged translation entries or shared caches, so a switch does not necessarily flush everything.

An interrupt or system call changes privilege from user mode to kernel mode. That is a **mode switch**. If the kernel handles the event and resumes the same thread, there was no **context switch**. A context switch may occur during that kernel entry if the scheduler selects different work.

## Time slices and overhead

If useful work runs for `q` time units and a switch costs `c`, the useful fraction for one run-plus-switch cycle is `q / (q + c)`. The simplified ratio omits cache misses, device waits, multiple switches, and other kernel work.

```python
quantum = 4.0
switch_cost = 0.25
useful_fraction = quantum / (quantum + switch_cost)
print(f"useful CPU fraction: {useful_fraction:.1%}")
```

The same arithmetic in JavaScript:

```javascript
const quantum = 4.0;
const switchCost = 0.25;
const usefulFraction = quantum / (quantum + switchCost);
console.log(`useful CPU fraction: ${(usefulFraction * 100).toFixed(1)}%`);
```

It prints `useful CPU fraction: 94.1%`. This is a toy estimate; real cost depends on hardware, workload, kernel, and what state changes.

> [!model]
> **A context switch is like bookmarking one execution and opening another.** The saved state must resume correctly; related cache contents are performance effects, not the thread's saved program state.

> [!pitfall]
> **Every system call is not a context switch.** A thread can enter the kernel, get an answer, and continue running without another thread taking the CPU.

## Deep dive: why switching has a cost

When a running thread stops, the kernel must preserve enough architectural state to resume it correctly. That includes the program counter, stack pointer, general-purpose registers, and any other state required by the architecture and runtime. It also updates scheduler bookkeeping: which task ran, how much time it used, whether it is still runnable, and where it belongs in a scheduling queue. The exact save sequence depends on whether the transition came from a system call, interrupt, exception, or a voluntary yield.

Switches happen for different reasons. A thread may block waiting for storage or a lock; a timer may preempt it after its time slice; a higher-priority runnable task may need service; or the thread may voluntarily yield. A switch between threads in one process can often keep the same address-space context. Switching to a thread in another process may require changing page-table context and can affect translation caches. Even when register saving is small, cache and TLB locality can make recently used data or translations less effective after a switch.

### A timeline distinguishes waiting from running

Imagine thread A issues a blocking read at time 0 and the device completes at time 8 ms. A is not consuming a CPU for those 8 ms. The kernel can run B during that interval. At time 8 ms, A becomes ready; if B is running, A may still wait in the ready queue until the scheduler selects it. Therefore request latency can contain application CPU time, blocked time, ready-queue delay, and switching or wakeup overhead. A high context-switch count alone does not reveal which portion dominates.

If A spins while waiting for a flag instead of blocking, the state is different: it remains runnable and consumes CPU while checking. A context switch might still occur due to preemption, but spinning can reduce capacity available to useful work. Conversely, a blocking operation on a very short wait can require a wakeup and reschedule whose overhead exceeds simply completing the operation. The right mechanism depends on expected wait duration, contention, CPU capacity, and whether the waiting thread can do other work.

### Diagnose before reducing switch counts

High switch activity can come from many runnable threads, frequent blocking, short time slices, lock contention, or event-driven wakeups. A service may show many switches and still meet its latency target; another may show few switches while one thread is stuck behind a slow dependency. Pair switch counters with run-queue length, CPU utilization, time blocked, lock-wait samples, request latency, and throughput. Compare the same workload before and after a change.

Reducing thread count is not automatically an improvement. Too few workers can leave CPU idle while requests wait for I/O; too many can increase scheduling work, memory use, and lock contention. Batching small jobs or reducing unnecessary wakeups may help more than changing the scheduler. Context switching is an implementation cost to measure in context, not a standalone performance goal.

### A system call does not always imply a process switch

Entering the kernel and switching to another runnable thread are separate events. A system call can execute in kernel mode and return to the same thread without scheduling anyone else. A blocking system call may sleep, at which point the scheduler can choose another thread. Likewise, a timer interrupt can enter the kernel and return to the same thread if no scheduling decision changes the current task. This distinction prevents two common mistakes: counting every system call as a context switch and assuming that a context switch always requires a disk operation.

The CPU must preserve user-mode state across a transition, but the amount of state and the bookkeeping differ between a privilege transition and a task switch. A thread switch within one process may retain address-space mappings; a process switch can require a different address-space context. Some CPUs tag translations by address space, which can reduce flushing, but cache locality can still change. The exact performance cost depends on architecture, workload, data footprint, and scheduler implementation.

To reason about a latency spike, separate run-queue wait from time spent inside a kernel service. If a thread is runnable for 3 ms before it gets CPU, reducing the cost of the eventual register save does not address the queue delay. If it holds a lock across blocking I/O, other threads may wait even while the CPU is available. Trace when the task became runnable, when it ran, and what event made it sleep; then target the measured part.

### Voluntary yielding and timer preemption

A thread can give up the CPU voluntarily when it waits for a mutex, reads from a blocking socket, or calls a yield operation. A timer interrupt can also preempt a thread that did not ask to stop. These paths differ in what work is pending: a voluntary block may wait for a specific event, while preemption leaves the task ready to continue. In both cases, another task may run, but the scheduler's reason and the task's next state are different. This distinction helps interpret tracing tools that report switches caused by blocking versus preemption.

### Context switch versus mode switch

A mode switch changes privilege level, such as returning from a system call to user code, but may keep the same thread running. A context switch changes which thread executes. A kernel may perform work on behalf of a thread without scheduling another one; it may also switch after an interrupt if another task should run. The terms describe different axes: privilege and execution ownership. Distinguishing them makes performance explanations more precise than saying every kernel entry is a context switch.

## Practice

<details>
<summary>A thread calls a fast system call and immediately returns. Must another thread have run?</summary>

No. The CPU changed privilege to handle the call, but the kernel may return to the same thread without switching contexts.
</details>

<details>
<summary>What does the kernel need to save before resuming a different thread?</summary>

Enough architectural state to resume later—such as its instruction position, stack pointer, and registers—plus scheduler bookkeeping.
</details>

<details>
<summary>With a fixed switch cost, does a larger time slice increase or reduce the switch-cost fraction?</summary>

It reduces that fraction in this simple model, though longer slices can increase how long other tasks wait.
</details>

## Small observation project

Run a CPU-bound command and a command that periodically sleeps, then inspect them with a platform scheduler trace or performance tool. Look for runnable, blocked, and running intervals. A process-list snapshot cannot show the whole timeline.

## Interview questions

> [!interview]
> **What is saved during a context switch?**
>
> The outgoing execution context's architectural state needed to continue later—commonly its instruction pointer, stack pointer, and registers—plus kernel scheduling state. Exact details depend on architecture and OS.

> [!interview]
> **How does a context switch differ from a mode switch?**
>
> A mode switch changes privilege, such as user to kernel. A context switch changes the scheduled execution context. A system call can cause the first without the second.

> [!interview]
> **Why can a context switch affect performance beyond its direct instructions?**
>
> Scheduler/kernel work consumes CPU time and the next execution may have different cache or translation working sets. Effects depend on hardware and workload.

## Quick quiz

1. Name two register values commonly needed to resume a thread.
2. Can a system call return to the same thread without a context switch?
3. What is the useful fraction for a 4 ms run and a 0.25 ms switch cost?
4. Why might two switches with the same register-save work cost differently?

<details>
<summary>Answers</summary>

1. Instruction pointer and stack pointer; general registers are also part of the context.
2. Yes.
3. `4 / 4.25`, about 94.1% in this simplified model.
4. Scheduler work, cache and translation effects, hardware, and workload can differ.
</details>

## Glossary

- **Context:** saved execution state for a thread or process.
- **Context switch:** stop one execution context and resume another.
- **Mode switch:** change CPU privilege level.
- **Quantum/time slice:** a period of CPU service allocated by a scheduler.
- **Scheduler:** the OS mechanism and policy that select runnable work.

## Practice problems

1. Compute the useful fraction for a 2 ms quantum and 0.2 ms switch cost. Explain what the formula leaves out.
2. Draw separate arrows for user-to-kernel entry and Thread A-to-Thread B switching; show a path where the first happens without the second.
3. Give one workload where a shorter time slice helps responsiveness and one cost it may increase.

## Further reading & sources

- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (direct execution, process scheduling, and context switching).
- Linux man-pages, [`sched(7)`](https://man7.org/linux/man-pages/man7/sched.7.html) (Linux scheduling policies and interfaces).

## Next

Continue with [Threads](../03-threads/README.md).

## Cheat Sheet

> [!cheatsheet] Context Switching — Master Cheat Sheet
> ### Sequence
> - Event/interrupt enters the kernel.
> - Save outgoing architectural state; update scheduling state.
> - Choose runnable work; restore its state; resume it.
> ### Distinctions
> - Mode switch: privilege changes; the same thread may continue.
> - Context switch: the CPU starts/resumes a different execution context.
> ### Cos
> - Toy useful fraction: `q / (q + c)`.
> - Smaller quanta can help responsiveness but increase the share spent on fixed switch work.
> - Cache and translation effects, scheduler work, and hardware affect real cost.
