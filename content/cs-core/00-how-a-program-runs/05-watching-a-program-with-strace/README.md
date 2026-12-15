# Watching a Program with strace

On Linux, `strace` makes the user/kernel conversation visible by recording system calls and signals from a process.

<!-- hero: program -->

**Track 00: How a Program Runs · Lecture 6 of 65** · Prerequisites: [Interrupts, Exceptions and Booting](../04-interrupts-exceptions-and-booting/README.md)

> [!sixty]
> - **Trace:** run a program under `strace` to see its system calls.
> - **Line:** each call shows arguments and a result or error.
> - **Filter:** select calls by category or name to reduce noise.
> - **Children:** `-f` follows processes and threads created by the tracee.
> - **Limits:** tracing shows a boundary, changes timing, and is Linux-specific.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/00-how-a-program-runs/05-watching-a-program-with-strace.pdf)
## Roadmap

By the end, you can:

1. Run a short-lived Linux program under `strace`.
2. Read a system-call name, arguments, result, and error from a trace line.
3. Filter a trace to answer one diagnostic question.
4. Explain what `-f` and `-c` contribute.
5. Avoid confusing a syscall trace with a device-I/O trace or an unbiased benchmark.

> [!key]
> **`strace` shows system calls and signals at the Linux user/kernel boundary.** Filter it around a concrete question, follow children when needed, and remember tracing adds overhead and does not reveal every event inside the kernel or device.

## Start with one command

If Linux is available, trace a harmless command:

```sh
strace -o trace.log -e trace=%file -- ls .
```

`-o` writes the trace to a file, and `-e trace=%file` selects system calls that take a file name as an argument. `--` separates `strace` options from the command being traced. The `ls` process may issue calls such as `openat`, `getdents64`, and `close`; exact calls vary by implementation, libraries, kernel, and environment. The trace shows system calls, not each library function that ran before them. The Linux [`strace(1)` manual](https://man7.org/linux/man-pages/man1/strace.1.html) documents these filters and output fields.

```mermaid
sequenceDiagram
  participant S as strace tracer
  participant P as Tracee process
  participant K as Linux kernel
  S->>P: Start command under tracing
  P->>K: System call entry
  K-->>P: Return value or error
  P-->>S: Stop at syscall boundary
  S->>S: Record name, arguments, resul
  S-->>P: Resume tracee
```
Figure: A simplified tracing loop. `strace` uses Linux process-tracing mechanisms to observe and resume the tracee.

## Read a trace line

The `strace` manual uses this example:

```tex
open("/dev/null", O_RDONLY) = 3
```

This says the traced process called `open` with the path and read-only flag, and the call returned file descriptor 3. A failing call might look like:

```tex
open("/foo/bar", O_RDONLY) = -1 ENOENT (No such file or directory)
```

Here `ENOENT` means the requested path did not exist. This example is taken from the [`strace(1)` manual](https://man7.org/linux/man-pages/man1/strace.1.html); it is illustrative output, not a trace from this Windows workspace. Actual call names and output depend on the Linux system and program.

```tex
system_call(arguments) = resul
```

The call can also be shown as unfinished if it blocks while another traced thread runs. A process can receive a signal during execution; `strace` can display that signal and whether the process exits. A descriptor such as `3` has meaning only relative to that process's descriptor table. The kernel can return a short read or write without that being an error; consult the specific call's contract.

## Ask a narrow question

Broad tracing quickly gets noisy. Choose the smallest filter that answers the question:

| Question | Example |
|---|---|
| Which files does this command inspect? | `strace -e trace=%file -- command args` |
| Which calls open, read, or write data? | `strace -e trace=openat,read,write,close -- command args` |
| What happens in its child processes? | `strace -f -- command args` |
| Which calls account for the most traced system time? | `strace -c -- command args` |
| Can I keep verbose output in a separate file? | `strace -o trace.log -- command args` |

`%file` is a category for calls that take a file name. `-f` follows forks, vforks, and clones; use it when a shell, build tool, or server starts workers. `-c` reports counts, errors, and system-time estimates by syscall, rather than printing each call. The tool's [manual describes `-f` and summary behavior](https://man7.org/linux/man-pages/man1/strace.1.html).

## A short trace-reading exercise

Suppose a service fails at startup and the trace ends with:

```tex
openat(AT_FDCWD, "/etc/service/config.toml", O_RDONLY) = -1 ENOENT (No such file or directory)
```

This provides evidence that the process attempted to open that path and the kernel reported it missing. It does not reveal why the application selected that path or whether a configuration fallback should have been used. Follow the return value into application logs or code to find the next decision.

> [!pitfall]
> **A file-related syscall does not prove storage I/O happened.** The kernel may serve a read from its page cache; `strace` records the syscall interface, not physical device operations. It also does not show ordinary function calls inside a library.

## Timing and privacy limits

Tracing requires the tracee and tracer to coordinate at observed events. That changes scheduling and can substantially affect programs that make many calls. Use `strace` to understand behavior and diagnose failures; use a separate, representative benchmark to assess performance. The `-c` summary includes system time spent in the kernel, which is not the same as total request latency or end-to-end wall time.

Trace output can contain paths, command arguments, network addresses, and data passed through calls. Treat logs accordingly: use a harmless local command, keep the output where it belongs, and avoid tracing a process whose arguments or buffers may contain secrets.

`strace` is Linux-specific. Other systems offer different tools and interfaces, such as DTrace-based tools or system call monitors; their output and coverage are not interchangeable.

## Practice

<details>
<summary>What does `openat(...) = -1 ENOENT` tell you?</summary>

The traced process attempted an `openat` operation and the kernel reported that a path component or requested file was absent. It does not show the application's full reasoning or prove any physical disk read occurred.
</details>

<details>
<summary>Why might `strace command` miss calls made by a worker process?</summary>

By default, the command traces the specified process. Add `-f` to follow children or threads created with fork, vfork, or clone.
</details>

<details>
<summary>Why should you avoid treating `strace -c` as an end-to-end benchmark?</summary>

Tracing changes the execution and the summary accounts for traced syscall time, not the full latency of a request through the application and its dependencies.
</details>

## Small observation project

On Linux, compare the file-related calls from:

```sh
strace -o trace.log -e trace=%file -- cat /etc/hostname
```

Then run `strace -f -o trace.log -- sh -c 'cat /etc/hostname'` and inspect how the shell and child appear. Call names, process IDs, paths, and startup activity vary. Keep the trace local because it can reveal command-line arguments and file paths.

## Interview questions

> [!interview]
> **What does `strace` observe?**
>
> On Linux it records system calls and signals for a traced process, including syscall names, decoded arguments, results, and errors. It observes the user/kernel boundary rather than every library function or kernel-internal event.

> [!interview]
> **When should you use `-f`?**
>
> Use it when the behavior may happen in child processes or threads created by the traced program, such as workers launched by a shell or server.

> [!interview]
> **Can `strace` prove a file read reached an SSD?**
>
> No. It can show a `read` syscall and its result. The kernel may have served the bytes from memory; device-level observation requires other evidence.

## Quick quiz

1. What does the return value `3` often represent after `open` succeeds?
2. Which option follows child processes and threads?
3. What does `-c` summarize?
4. Does a `read` trace prove a physical storage read?
5. Why can syscall tracing distort latency measurements?

<details>
<summary>Answers</summary>

1. A file descriptor in the traced process.
2. `-f`.
3. Counts, errors, and system-time estimates grouped by syscall.
4. No, data may come from the kernel's page cache.
5. Tracer/tracee coordination changes execution and scheduling.
</details>

## Glossary

- **`strace`:** A Linux command-line system-call and signal tracer.
- **Tracee:** The process whose execution is being observed.
- **Tracer:** The process controlling or observing a tracee through a tracing interface.
- **File descriptor:** A small integer handle to an open file, pipe, socket, or similar object in a process.
- **Syscall filter:** A `strace` option that selects calls by name or category.
- **`errno`:** A library convention for reporting syscall errors.
- **System time:** CPU time spent executing in the kernel, distinct from total wall-clock latency.

## Practice problems

1. Write a `strace` command that saves output to `calls.log`, follows child processes, and filters to file-related calls. Explain each option.
2. A trace shows `read(fd, buf, 4096) = 1200`. Explain what this result says and one thing it does not say.
3. A trace shows `connect(...)` succeeding, but the API request later times out. What layer or events would you investigate next?

## Further reading & sources

- Linux man-pages project, [`strace(1)`](https://man7.org/linux/man-pages/man1/strace.1.html), for options, filters, output, and summary behavior.
- Linux man-pages project, [`ptrace(2)`](https://man7.org/linux/man-pages/man2/ptrace.2.html), for the tracing mechanism that lets one process observe and control another.
- Linux man-pages project, [`syscalls(2)`](https://man7.org/linux/man-pages/man2/syscalls.2.html), for system calls and library wrappers.

## At a glance

| Tool option or output | What it gives you |
|---|---|
| `-o FILE` | Writes trace output to a file |
| `-e trace=CALLS` | Selects calls by name or category |
| `-f` | Follows fork, vfork, and clone descendants/threads |
| `-c` | Summarizes calls, errors, and system-time estimates |
| `CALL(args) = result` | One observed syscall and its result |
| `-1 ERRNO` | Failure encoded with an error symbol and message |

## 1. What gets traced

`strace` uses Linux's process-tracing facilities to stop a tracee at selected syscall and signal events, inspect the event, then resume it. The tool decodes syscall numbers, arguments, and results using architecture and operating-system knowledge. It can trace programs whose source is unavailable because it observes the running process rather than instrumenting the source.

Tracing occurs at a different abstraction from a profiler or debugger. It sees the system-call boundary, so a library function that runs entirely in user mode is invisible. Kernel work below the syscall boundary is not expanded into all internal functions. Device drivers and hardware may continue asynchronous work after the syscall returns.

## 2. Start a trace with one filter

For file behavior:

```sh
strace -o trace.log -e trace=%file -- command args
```

`%file` selects syscalls taking a filename as an argument. It is broader than only `open`; it can include metadata checks, directory operations, and changes to paths. The category avoids forgetting one filename-based call. Review the `strace(1)` manual for the current category definitions.

For one syscall family:

```sh
strace -e trace=read,write,openat,close -- command args
```

For process creation and child work:

```sh
strace -f -o trace.log -- command args
```

For an aggregate summary:

```sh
strace -c -- command args
```

The examples assume GNU/Linux and a compatible `strace` build. `strace` can fail to attach when permissions, ptrace policy, containers, or security settings prohibit tracing. A command may also start helpers via mechanisms you did not include in your filter.

## 3. Interpret a syscall result

```text
openat(AT_FDCWD, "/etc/app/config", O_RDONLY) = 4
read(4, "port=8080\n", 4096) = 10
close(4) = 0
```

The first call resolves a path relative to the current working directory (`AT_FDCWD`) and returns descriptor 4. The next reads up to 4096 bytes but returns 10 bytes; a successful read can be shorter than requested. The final call closes the descriptor. This hand-composed example demonstrates the fields; exact calls and formatting depend on the program and system.

When an error occurs, output often includes an error number name and human-readable text. Use the syscall's manual page to understand which errors are possible. A result of `-1 ENOENT` from an open-like call identifies a missing path component, but it may not reveal whether a fallback path should have been attempted.

## 4. Follow control flow and children

The trace is chronological evidence of calls from one or more tasks. With `-f`, child processes and threads appear too. Use `-ff` with output files when separate per-process files are useful; check current help because option behavior and formatting can vary across versions. PIDs help associate the event with a process, but multiple threads can interleave activity.

An unfinished call followed later by a resumed line usually indicates that the syscall blocked while another event was traced. Signal records can explain why a process stopped or terminated. A system-call trace does not by itself explain the application's state machine, and chronological order across concurrent tasks does not prove all application-level causality.

## 5. Tracing changes what you measure

The tracer and tracee coordinate at syscall boundaries. Each stop, decode, and resume adds work and affects scheduling. This can greatly change throughput for a syscall-heavy workload. The `-c` summary reports syscall counts and estimated system time spent in the kernel; it does not equal end-to-end wall time, and traced time includes measurement effects. Compare an untraced run separately when performance is the question.

Use `strace` primarily to ask questions like:

- Did the program attempt to open the path I expected?
- Which syscall returned `EACCES` or `ENOENT`?
- Is the process repeatedly polling or making a high number of small reads?
- Does a parent process launch the worker I thought it did?
- Did a call succeed before the application failed elsewhere?

## 6. What a syscall trace cannot prove

| Trace observation | It supports | It does not establish |
|---|---|---|
| `read(fd, ...) = n` | The kernel returned `n` bytes for that syscall | Those bytes came from an SSD rather than page cache |
| `write(fd, ...) = n` | The syscall accepted `n` bytes | Data was durable after power loss or received by a remote app |
| `connect(...) = 0` | The call completed successfully according to its API | A remote application processed the intended request |
| No `open` in trace | No selected `open` was observed in this trace | No file data was accessed; it may be buffered or calls may be filtered |
| `-c` reports a large call count | Many calls occurred in the traced interval | Those calls caused the end-to-end latency by themselves |

These distinctions prevent a common debugging mistake: reading a low-level trace as if it were a complete explanation of the whole application.

## 7. A practical diagnostic sequence

1. Reproduce the failure with the smallest harmless command.
2. State the question before tracing: path lookup, network connection, process launch, or syscall repetition.
3. Add a narrow filter and an output file.
4. Find the first unexpected result or error, then consult that syscall's manual page.
5. Correlate it with application logs and configuration.
6. If performance is the concern, repeat without tracing and use a profiler or benchmark designed for timing.

Trace files may expose arguments, paths, and some buffer contents. Keep them local and handle them like logs that may contain sensitive information.

> [!worked]
> **Configuration lookup.** A trace shows three `openat` calls: a user config path returns `ENOENT`, a system path returns `EACCES`, and a default config path returns a descriptor. This reveals the fallback order and the denied path. The application's source or logs are still needed to decide whether that order is intended.

## 8. Review questions with model answers

### Why use `-f`?

It follows children and threads created by the traced process, so calls performed in workers are visible.

### Does `-c` measure total service latency?

No. It summarizes syscall counts, errors, and system time. User-mode computation, waiting outside traced calls, network peers, queues, and tracer overhead all affect end-to-end latency.

### What does `read(...) = 10` mean if 4096 bytes were requested?

The syscall returned 10 bytes. It may be a successful short read; code must follow the API contract and handle the returned count.

### How can `strace` output expose sensitive data?

It decodes paths, arguments, and some pointed-to strings or structures. Use a harmless test process and protect trace files.

## 9. Further reading

- Linux man-pages project, [`strace(1)`](https://man7.org/linux/man-pages/man1/strace.1.html).
- Linux man-pages project, [`ptrace(2)`](https://man7.org/linux/man-pages/man2/ptrace.2.html).
- Linux man-pages project, [`syscalls(2)`](https://man7.org/linux/man-pages/man2/syscalls.2.html).

## Cheat Sheet

> [!cheatsheet] Watching a Program with strace — Master Cheat Sheet
> ### Quick reference
> | Command or field | Purpose |
> |---|---|
> | `strace -e trace=%file -- command` | Show file-name-related system calls. |
> | `-f` | Follow child processes and threads. |
> | `-c` | Summarize syscall counts, errors, and system-time estimates. |
> | `call(args) = result` | Name, decoded arguments, and result of an observed syscall. |
> | `= -1 ENOENT` | Example failure: a requested path was not found. |
> Trace output shows the Linux syscall boundary; it does not prove physical-device I/O or provide an unbiased performance benchmark.

## Next

Continue with [Processes and Threads](../../01-processes-and-threads/README.md).
