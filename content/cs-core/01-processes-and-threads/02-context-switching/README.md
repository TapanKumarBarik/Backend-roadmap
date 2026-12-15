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

## A timer interrupts a reques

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

```javascrip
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

## Small observation projec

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
