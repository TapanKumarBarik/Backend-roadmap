# What a Process Is

A process is the operating system's protected, running instance of a program.

<!-- hero: program -->

**Track 01: Processes and Threads · Lecture 7 of 65** · Prerequisites: [what an operating system does](../../00-how-a-program-runs/00-what-an-operating-system-does/README.md), [virtual address spaces](../../00-how-a-program-runs/01-from-source-code-to-a-running-process/README.md)

> [!sixty]
> - **Program:** a file or set of instructions; process: one running instance.
> - **State:** execution position, registers, memory mappings, open resources.
> - **Isolation:** each process has its own protected virtual address space.
> - **Scheduling:** a process can be ready, running, blocked, or finished.
> - **Identity:** a process ID names it temporarily; it is not a permanent identity.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/01-processes-and-threads/00-what-a-process-is.pdf)

## Roadmap

By the end, you can:

1. Distinguish a program from a process.
2. Name the main kinds of state the OS tracks for a process.
3. Trace a process through ready, running, blocked, and terminated states.
4. Explain isolation without claiming that every resource is private.

> [!key]
> **A process is an execution context managed by the OS.** Its address space is isolated from other processes, while some resources—such as files, sockets, and shared memory—can be deliberately shared.

## One program, two requests

Imagine a web server executable handling two clients. The executable on disk is one program. The operating system may start one server process; that process can use threads or asynchronous tasks to handle many requests. If you start the executable twice, there are two processes with separate process state, even though both began from the same file.

A process typically has a virtual address space, a current instruction position and register state, credentials, open file descriptors or handles, and scheduling/accounting state. The OS keeps the information needed to suspend and resume it in kernel-managed structures (often described generically as a process control block). The exact structure and which resources are attached to the process or its threads are implementation details.

```mermaid
flowchart TD
  N[Created] --> R[Ready: waiting for CPU]
  R --> X[Running]
  X --> R
  X --> B[Blocked: waiting for an event]
  B --> R
  X --> T[Terminated]
```
Figure: A simplified process lifecycle. A scheduler or event may move a process between states; real kernels use more detailed states.

**Ready** means it can run but is not currently assigned a CPU. **Running** means it is executing on a CPU. **Blocked** means it is waiting for an event such as I/O completion and cannot make progress right now. A timer or higher-priority runnable work can move a running task back to ready; completion of the awaited event can move a blocked task to ready. A terminated process has finished, though a parent may still need to collect its exit status on systems with a parent/child model.

## What is private, and what can be shared?

| Usually private to a process | Can be shared or inherited |
|---|---|
| Virtual address-space mappings and execution state | Read-only executable pages may be backed by the same file pages |
| Process identifier and credentials (subject to OS rules) | File descriptors can refer to shared open-file state after a process creation call |
| Heap and global variables in an ordinary private mapping | Explicit shared-memory mappings, sockets, pipes, and other IPC channels |

Isolation is a protection boundary, not a claim that processes never communicate or share hardware-backed pages. The kernel checks accesses between address spaces; programs opt into communication through defined mechanisms. Copy-on-write can also let two processes initially refer to shared physical pages while retaining separate virtual memory semantics; writes then require the OS to preserve the promised isolation.

## A toy lifecycle trace

This small Python example checks a legal sequence in a simplified state model. It does not query or control a real operating system.

```python
allowed = {
    ("created", "ready"), ("ready", "running"),
    ("running", "ready"), ("running", "blocked"),
    ("blocked", "ready"), ("running", "terminated"),
}
trace = ["created", "ready", "running", "blocked", "ready", "running", "terminated"]
legal = all(pair in allowed for pair in zip(trace, trace[1:]))
print(" -> ".join(trace))
print("legal transitions:", legal)
```

The same toy model in JavaScript:

```javascript
const allowed = new Set([
  "created>ready", "ready>running", "running>ready", "running>blocked",
  "blocked>ready", "running>terminated",
]);
const trace = ["created", "ready", "running", "blocked", "ready", "running", "terminated"];
const legal = trace.slice(1).every((state, i) => allowed.has(`${trace[i]}>${state}`));
console.log(trace.join(" -> "));
console.log("legal transitions:", legal);
```

Output is the same two lines. The model leaves out signals, stopping, multiple threads, and many kernel-specific states.

> [!model]
> **Think of a process as a protected execution container.** It owns an execution context and a virtual address space, while the OS schedules it and mediates access to shared resources.

> [!pitfall]
> **A process is not a program file, and it is not necessarily one thread.** One program can have several process instances; one process can contain multiple threads that share much of its address space.

## Deep dive: process state across a request

A process is often introduced as a program in execution, but the phrase is useful only when we ask which state makes that execution resumable and isolated. The instruction pointer identifies the next instruction; registers hold values the CPU is currently using; mappings describe which virtual addresses are valid and what each may access. The kernel also tracks credentials, signal dispositions, open descriptors, limits, and relationships to other processes. A process is therefore an operating-system abstraction around execution and resources, not a single block of memory.

The state is split across layers. The CPU contains a small amount of live architectural state for the thread currently running. The kernel keeps the saved state and scheduling metadata needed when that thread stops running. The address space describes mappings, but the physical pages may be private, shared, file-backed, or not resident yet. Descriptors are references to kernel objects; two descriptors can refer to the same open-file description and therefore share an offset. Treating every resource as simply "inside the process" hides these distinct ownership and sharing rules.

### Follow the lifecycle with two requests

Suppose a server process accepts request A and then waits for a disk read. If it has only one thread, that thread blocks and cannot execute request B until the I/O event completes. The scheduler may run a different process on the CPU. When the device completion arrives, the waiting thread becomes runnable; it still must wait for CPU time before continuing. In a multi-threaded server, another thread may handle request B while the first waits, even though both belong to one process and share its address space. An asynchronous server can instead suspend a task and let one event-loop thread run another task.

This trace separates three ideas that are often collapsed: a process owns a protected address space, a thread is the independently scheduled execution path, and a request is an application-level unit of work. A single process may serve many requests through threads or tasks; a single request may cross processes when a service calls another component. The number of requests is not the number of processes or threads.

### Process exit and resource ownership

When a process exits, the kernel closes its descriptors and releases or detaches resources according to each resource's rules. A socket may be closed when the final reference goes away; a shared-memory segment may remain until its owner or the system removes it; a child process may outlive its parent. On Unix-like systems, a terminated child can leave a small status record until its parent collects it. These details are why cleanup behavior should be described per resource rather than with the blanket claim that "the process owns everything it opened."

Process IDs are recyclable. A PID is useful for addressing a currently known process, but it is not a durable identity for a database record, long-running job, or authorization decision. A monitoring system should pair process observations with start time or a stronger platform identifier when it must distinguish a process from a later process that reused the same number.

### Process identity is not durable application identity

A process ID identifies an active process within the operating system's current namespace, but the number can be reused after exit. A supervisor that stores only PID 4102 and later sends a signal risks addressing a different process if the original has already ended and the identifier was recycled. Use the operating system's process handle or a pid-plus-start-time check when the platform provides one, and keep a separate durable job ID for application work. This distinction matters in monitoring, cleanup scripts, and job queues: the kernel's process identity describes execution now, while the application's job identity may need to survive restarts.

Threads add another layer to the picture. Scheduling state such as registers and a stack is per thread, while many resources and mappings are shared at the process level. A process may therefore have one address space and several independent instruction streams. When a thread blocks, another thread in that process may run; when the entire process is blocked or all its threads wait, another process gets the CPU. Always state whether a diagram's boxes represent processes, threads, or requests.

## Practice

<details>
<summary>A server executable is started twice. How many program files and process instances are involved?</summary>

There may be one executable file and two process instances. Each launch creates its own execution context; the OS may share read-only file-backed pages internally.
</details>

<details>
<summary>A running process asks for data from a disk and must wait. Which simplified state transition describes this?</summary>

Running to blocked while it waits; when the event completes, blocked to ready. It is not running during the wait.
</details>

<details>
<summary>Does isolation prevent two processes from communicating?</summary>

No. It prevents arbitrary access. Processes can communicate through explicit mechanisms such as sockets, pipes, or shared-memory mappings with synchronization.
</details>

## Small observation project

On a Unix-like system, run `ps -o pid,ppid,stat,comm -p $$` in a shell to inspect that shell process, then start a short-lived command and observe its PID. Record which columns describe identity, parentage, state, and command. `ps` output and state letters vary by platform; do not infer the kernel's full internal data structure from one display.

## Interview questions

> [!interview]
> **What is the difference between a program and a process?**
>
> A program is a set of instructions, often stored as files. A process is a running instance with execution state and OS-managed resources. Multiple processes may run the same program.

> [!interview]
> **What information must the OS preserve to resume a process?**
>
> At minimum, enough execution state to continue correctly—such as the instruction position and registers—plus memory and resource-management state. Exact structures are OS-specific, and some execution state belongs to individual threads.

> [!interview]
> **What is the difference between ready and blocked?**
>
> A ready process can use a CPU as soon as one is assigned. A blocked process is waiting for an event and cannot run usefully until that wait completes.

## Quick quiz

1. Is an executable file itself a process?
2. What does the ready state mean?
3. Name one resource processes can deliberately share.
4. Does a process always contain exactly one thread?

<details>
<summary>Answers</summary>

1. No; it is a program representation from which a process can be started.
2. It can run but is waiting for CPU time.
3. A socket, pipe, or shared-memory mapping are examples.
4. No; a process may contain multiple threads.
</details>

## Glossary

- **Process:** an OS-managed running instance of a program.
- **Address space:** the virtual addresses a process can use, subject to mappings and protection.
- **Ready:** able to run, waiting for CPU time.
- **Blocked:** waiting for an event, such as I/O completion.
- **Process control block:** a generic name for kernel-managed process bookkeeping; implementations differ.

## Practice problems

1. Draw a state trace for a process that runs, waits for disk I/O, resumes, and exits. Mark which transitions require the event to finish.
2. List three pieces of process state and say whether each is shared with a sibling thread, another process, or neither in your chosen OS/runtime model.
3. Explain why two processes running the same executable can have different heap contents.

## Further reading & sources

- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (process abstraction and process API).
- Linux man-pages, [`fork(2)`](https://man7.org/linux/man-pages/man2/fork.2.html) (Linux process creation and inherited state).

## Next

Continue with [Creating Processes: fork, exec and wait](../01-creating-processes-fork-exec-and-wait/README.md).

## Cheat Sheet

> [!cheatsheet] What a Process Is — Master Cheat Sheet
> ### State and identity
> - A program is instructions; a process is one running instance.
> - Remember execution state, virtual memory, identity, credentials, and open resources.
> - PID is an OS-assigned identifier, not a durable application identity.
> ### Lifecycle
> - Ready: can run, waiting for CPU.
> - Running: currently executing.
> - Blocked: waiting for an event; event completion returns it to ready.
> - Terminated: execution has ended; parent/child systems may still need status collection.
> ### Isolation and sharing
> - Separate address spaces enforce protection.
> - Processes can share pipes, sockets, files, or explicitly shared memory.
> - A process may contain one or many threads.
