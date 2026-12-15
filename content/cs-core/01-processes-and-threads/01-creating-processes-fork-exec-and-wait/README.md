# Creating Processes: fork, exec and wai

On Unix-like systems, process creation and program replacement are separate operations.

<!-- hero: program -->

**Track 01: Processes and Threads · Lecture 8 of 65** · Prerequisites: [what a process is](../00-what-a-process-is/README.md)

> [!sixty]
> - **fork:** creates a child process with a copy of the caller's process state.
> - **Copy-on-write:** implementations can defer copying memory pages until a write.
> - **exec:** replaces the calling process's program image; success does not return.
> - **wait:** lets a parent collect a child's state change and exit status.
> - **Shell:** often combines these operations to launch commands and pipelines.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/01-processes-and-threads/01-creating-processes-fork-exec-and-wait.pdf)

## Roadmap

By the end, you can:

1. Explain the parent/child relationship after `fork`.
2. Explain why `exec` changes a program without creating a new process identity.
3. Describe why a parent calls `wait` and what a zombie represents.
4. Trace a shell launching a command, including where failure is handled.

> [!key]
> **The common launch pattern is create, replace, collect.** A parent creates a child, the child replaces its program image with the requested command, and the parent collects the child's completion status.

## A shell launches one command

When you type `grep error app.log`, a shell typically parses the command, creates a child, and has the child execute the requested program. The parent shell waits or continues depending on whether the command is foreground or background. Real shells also set up environment variables, file descriptors, signals, process groups, and pipelines.

```mermaid
flowchart TD
  S[Shell parses command] --> F[Create child: fork or equivalent]
  F --> C[Child calls exec with path, arguments, environment]
  C --> P[New program runs in child process]
  P --> X[Child exits]
  X --> W[Parent collects status with wait]
```
Figure: The familiar Unix launch pattern. Other operating systems expose different process-creation APIs.

On Linux, `fork()` creates a child that initially has a separate virtual address space with the same contents. Linux commonly uses copy-on-write so unchanged pages need not be physically copied immediately. The parent receives the child's process ID and the child receives zero from the call; errors are reported to the parent. These are Linux/POSIX-family details, not a universal OS interface.

`execve(path, argv, envp)` loads a new program into the calling process. It preserves the process identity (including its PID) while replacing its code, data, heap, and stack. Arguments and environment are inputs to the new program. If `execve` succeeds, it does not return; if it returns, an error occurred. File descriptors normally remain open unless marked close-on-exec.

`wait`/`waitpid` allow a parent to receive a child's termination status. Until the parent collects that status, a terminated child may remain as a zombie: a small record that preserves the status and process identifier for the parent. A zombie is not a child still executing. If the parent exits first, system-specific reparenting rules handle the child.

## The three operations compared

| Operation | Main effect | Does it create a process? | Does it return on success? |
|---|---|---:|---:|
| `fork()` | Create a child from the caller | Yes | Yes, in both parent and child |
| `execve()` | Replace caller's program image | No | No |
| `waitpid()` | Observe/reap a child state change | No | Yes, after a matching event or nonblocking result |

## A toy launch trace

This Python example models the order of events. It does not create a real OS process or execute a command.

```python
events = [
    "shell parses argv",
    "parent creates child",
    "child replaces its program image",
    "new program exits with status 0",
    "parent collects status 0",
]
for step, event in enumerate(events, start=1):
    print(f"{step}. {event}")
```

The same toy trace in JavaScript:

```javascrip
const events = [
  "shell parses argv",
  "parent creates child",
  "child replaces its program image",
  "new program exits with status 0",
  "parent collects status 0",
];
events.forEach((event, i) => console.log(`${i + 1}. ${event}`));
```

It prints the same five lines. Only an actual OS API call can create or wait for a process.

> [!model]
> **`fork` copies the process context; `exec` changes what that context runs; `wait` reports how a child finished.** They solve different parts of a launch lifecycle.

> [!pitfall]
> **`exec` does not mean “start another process.”** A successful exec replaces the calling process image. A shell normally forks first when it wants to keep running after the command.

## Practice

<details>
<summary>After a successful exec, is the new program running under a new PID?</summary>

No. Exec replaces the calling process image; the process identity remains. A preceding fork may have created the child that then calls exec.
</details>

<details>
<summary>Why does a parent call wait after a child exits?</summary>

To collect the child's termination status and let the OS release the remaining bookkeeping for that child.
</details>

<details>
<summary>If exec returns to the caller, what can you conclude?</summary>

The attempted replacement failed. On success, execution continues in the new program, so the old call site does not resume.
</details>

## Small observation projec

On Linux, run `strace -f -e trace=process sh -c 'printf ok'`. Identify the process-creation call, the exec-family call, and the wait-related event in the trace. Exact calls depend on the shell and libc; use this as observation, not as a promise that every shell follows one identical sequence.

## Interview questions

> [!interview]
> **What does `fork` return in the parent and child?**
>
> On success, the parent gets the child's PID and the child gets zero. The two return values let each process follow a different path. Errors are reported to the parent.

> [!interview]
> **Why do shells use a fork/exec pattern?**
>
> It lets the shell remain alive while a child runs a command. The child can set up descriptors or other launch state, then replace its image with the command; the parent can wait or manage a background job.

> [!interview]
> **What is a zombie process?**
>
> A terminated child whose status has not yet been collected by its parent. It is not executing, but a small kernel record remains until the status is reaped or reparenting rules resolve it.

## Quick quiz

1. Which operation creates a child in the Unix pattern?
2. Which operation replaces the calling program image?
3. Does a successful `execve` return to its call site?
4. What does `waitpid` let the parent collect?

<details>
<summary>Answers</summary>

1. `fork()` or a related process-creation API.
2. `execve()` or another exec-family function.
3. No.
4. A selected child's state change and, commonly, its exit status.
</details>

## Glossary

- **Parent / child:** the process that creates another process, and the resulting process.
- **Copy-on-write:** a strategy that shares pages until a write requires a private copy.
- **Program image:** executable code and associated memory state loaded into a process.
- **Zombie:** a terminated child awaiting status collection.
- **Exit status:** a value or termination reason reported when a process ends.

## Practice problems

1. Draw a shell launching a foreground command and a background command. Mark which one waits immediately.
2. A child calls `execve`; the call returns with an error. Which program image is still running, and who should handle the error?
3. Explain why copy-on-write reduces immediate memory copying after `fork` without allowing parent and child writes to affect each other.

## Further reading & sources

- Linux man-pages: [`fork(2)`](https://man7.org/linux/man-pages/man2/fork.2.html), [`execve(2)`](https://man7.org/linux/man-pages/man2/execve.2.html), and [`waitpid(2)`](https://man7.org/linux/man-pages/man2/waitpid.2.html).
- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (process API and process abstraction).

## Next

Continue with [Context Switching](../02-context-switching/README.md).

## Cheat Sheet

> [!cheatsheet] Creating Processes: fork, exec and wait — Master Cheat Sheet
> ### Create
> - `fork`: parent and child continue from the call; parent receives child PID, child receives zero.
> - Copy-on-write can defer physical page copies; memory semantics remain isolated.
> ### Replace
> - `execve`: replace code/data/heap/stack in the calling process.
> - Successful exec does not return and normally keeps the PID.
> - `argv` and `envp` supply arguments and environment.
> ### Collec
> - `wait`/`waitpid`: collect a child's state change and status.
> - A zombie has exited but its status has not yet been reaped.
