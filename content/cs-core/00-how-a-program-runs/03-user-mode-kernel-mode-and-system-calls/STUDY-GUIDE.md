# User Mode, Kernel Mode and System Calls: Deep Dive

*A field guide to privilege, the system-call ABI, validation, and error return.*

> [!oneline]
> **Applications execute with limited privilege; system calls let them request protected kernel work through a defined ABI.** A library wrapper commonly presents that low-level interface in a form suited to the language.

## At a glance

| Term | Practical meaning |
|---|---|
| User mode | Restricted execution state for application code |
| Kernel mode | Privileged execution state used by the kernel |
| System-call wrapper | Library API that arranges a syscall and interprets its result |
| System-call ABI | Architecture and OS rules for the operation number, arguments, and result |
| Kernel handler | Code that validates and implements or coordinates the requested service |

## 1. Privilege is an execution state

Processors provide mechanisms for distinguishing privileged from less-privileged execution. Some instructions and memory regions are available only at higher privilege. The OS configures this protection so a bug in one application does not ordinarily let it change page tables, program a device, or read arbitrary kernel memory.

"User mode" and "kernel mode" are common labels, not identical architectural definitions across every CPU. Some architectures have more than two privilege levels or protection rings. The OS maps its kernel and applications onto the facilities of the processor it targets.

An application does not run in kernel mode simply because it calls a kernel-facing library function. The thread executes the wrapper's user-space instructions first. A particular instruction or gate then transfers control to a kernel entry path with a defined processor state. The kernel checks the request, and a return mechanism restores user execution.

## 2. The wrapper and ABI

A Linux C program typically calls a libc function. The wrapper may handle more than an instruction transition:

1. It arranges values in the registers or memory locations required by the platform ABI.
2. It selects a kernel service identifier.
3. It executes the architecture-specific transition.
4. It interprets the return convention and exposes errors through the library API.

The exact calling convention is architecture-specific. Linux x86-64, AArch64, and other architectures do not use identical registers and instructions. The application usually relies on documented libc or language APIs instead of hard-coding these details. A direct syscall can be necessary for specialized low-level software, but it makes portability and error handling the caller's responsibility.

The system-call interface is an OS ABI. Linux documents syscall names and notes that applications generally reach them through C library wrappers. This is one reason syscall numbers are not a portable application API even when two systems have similarly named operations.

## 3. Validation is part of the service

Suppose a thread asks to read from descriptor 9 into a buffer. The kernel must check that the descriptor is meaningful in that process, that the operation is allowed, that the buffer address and requested size can be handled safely, and what result the object provides. A bad descriptor can yield an error; a pipe with no data may block; a regular file may return fewer bytes than requested. These behaviors depend on the API and object type.

The kernel can't trust a user pointer because the user process controls its own virtual memory. Systems use protected memory operations and carefully handle faults while accessing user buffers. A buffer can even be changed by another thread during an operation, so APIs and kernel code need to consider concurrency and consistency.

```mermaid
flowchart TD
  A[User thread requests operation] --> X[Architecture transition]
  X --> K[Kernel entry handler]
  K --> V{Arguments and authority valid?}
  V -->|No| E[Set error result]
  V -->|Yes| O[Perform or coordinate operation]
  O --> R[Prepare result]
  E --> U[Return to user mode]
  R --> U
```
Figure: Validation and result handling are part of a kernel service; the mechanism and checks vary by syscall.

## 4. Results and errors

At the machine boundary, arguments and results use the system-call ABI. A high-level wrapper can translate them. On Linux, many libc wrappers report failure as `-1` and set `errno`; other APIs use another pattern, such as returning a negative error code or throwing an exception in a language runtime. Never assume a language API's error form is the raw kernel return form.

A system call can complete without blocking, block until an event or resource becomes available, be interrupted and retried, or fail immediately. The OS may wake the thread later and resume it. A switch to another thread can happen around blocking, but a syscall does not inherently mean the calling thread gets scheduled out.

## 5. Boundary costs and alternatives

The transition itself requires state changes and validation, but total cost varies. A cached clock read may use a user-mapped helper on some systems; a file read may hit page cache; a network operation may wait for packets. Batching can reduce repeated boundary crossings, while asynchronous APIs can let a thread make progress on other work. These approaches change request structure; none makes the kernel boundary disappear for all operations.

> [!worked]
> **Buffered output.** A program may call `printf` many times, but the C library can collect bytes in a user-space buffer and issue fewer `write` calls. Closing or flushing the stream can produce another call. The source-level function count and syscall count need not match.

> [!pitfall]
> **Kernel mode does not mean "the CPU is now running a different process."** A system call usually enters the kernel on behalf of the current thread. The kernel may return to the same thread, block it, or schedule another runnable thread.

## 6. Review questions with model answers

### How does privilege help isolate applications?

The processor restricts sensitive instructions and protected memory to privileged execution. The kernel mediates access so ordinary application code cannot freely reconfigure shared machine resources.

### Why use a library wrapper?

It gives application code a convenient API and handles ABI-specific argument placement and error conventions. It can also do buffering or compatibility work.

### Why validate a pointer from user space?

The caller controls its address space, so the pointer may be invalid or inaccessible. The kernel must access it safely and account for faults and concurrency.

### Does every syscall block or switch processes?

No. Some complete immediately. Blocking and scheduling depend on the operation and system state.

## 7. Further reading

- Linux man-pages project, [`syscalls(2)`](https://man7.org/linux/man-pages/man2/syscalls.2.html), the Linux system-call list and application/kernel boundary.
- Linux man-pages project, [`syscall(2)`](https://man7.org/linux/man-pages/man2/syscall.2.html), the generic Linux C library interface to a system call.
- Linux kernel documentation, [Adding a New System Call](https://www.kernel.org/doc/html/next/process/adding-syscalls.html), for how a syscall fits into the kernel and userspace interface.
