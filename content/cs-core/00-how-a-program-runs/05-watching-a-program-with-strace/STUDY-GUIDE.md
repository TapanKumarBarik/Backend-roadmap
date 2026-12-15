# Watching a Program with strace: Deep Dive

*A field guide to tracing Linux syscalls, filtering evidence, and avoiding false conclusions.*

> [!oneline]
> **`strace` observes Linux system calls and signals at a process boundary.** It is useful for diagnosing what a process asked the kernel to do, but it does not directly expose library calls, device operations, or an unbiased view of performance.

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
