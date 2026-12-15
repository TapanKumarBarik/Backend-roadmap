# User Mode, Kernel Mode and System Calls

Programs run with limited privilege and request protected operating-system work through a controlled interface.

<!-- hero: program -->

**Track 00: How a Program Runs · Lecture 4 of 65** · Prerequisites: [The CPU and the Memory Hierarchy](../02-the-cpu-and-the-memory-hierarchy/README.md)

> [!sixty]
> - **User mode:** ordinary application code runs with restricted privilege.
> - **Kernel mode:** trusted kernel code manages protected resources.
> - **System call:** a defined request that crosses into kernel service.
> - **Wrapper:** a library function may prepare arguments and translate errors.
> - **Return:** the thread resumes in user code with a result or error.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/00-how-a-program-runs/03-user-mode-kernel-mode-and-system-calls.pdf)
## Roadmap

By the end, you can:

1. Explain why CPUs provide privilege levels.
2. Trace a library call that needs a kernel service.
3. Distinguish a system call from an ordinary function call.
4. Describe how results and errors return to the caller.
5. Identify which parts of the mechanism vary by operating system and architecture.

> [!key]
> **A system call is a controlled transition to a kernel service.** The CPU and kernel enforce the privilege boundary; a language or system library often provides the API most programs call. The exact instructions and calling convention are platform-specific.

## A file read crosses a boundary

An application asks a library to read bytes from a file. The library may satisfy the request from its own buffer. If it needs the kernel, it makes a system call. The processor changes to a more privileged execution context, the kernel checks and handles the request, then execution returns to user mode. A system call is a boundary crossing, not a guarantee of physical device activity.

```mermaid
sequenceDiagram
  participant A as Application in user mode
  participant L as Runtime or library
  participant C as CPU transition mechanism
  participant K as Kernel in privileged mode
  A->>L: read file data
  L->>L: Check arguments or buffered bytes
  L->>C: Request system-call service
  C->>K: Enter kernel with syscall number and arguments
  K->>K: Validate process, descriptor, buffer, and permissions
  K-->>C: Return value or error
  C-->>L: Resume user-mode execution
  L-->>A: Bytes, result, or language-level exception
```
Figure: A typical call path. A library buffer can sometimes avoid the system-call steps, and implementations differ by platform.

User mode limits which instructions and memory regions a thread can use. Kernel mode permits the kernel to perform privileged operations such as changing mappings or configuring devices. The names and details vary: many CPUs have multiple privilege levels, and operating systems decide how to use them. A normal application does not become trusted merely by calling a function named `open` or `read`.

## System call versus function call

An ordinary function call transfers control within a program's current execution privilege. A system call uses an architecture-defined mechanism to enter the kernel. A C library wrapper commonly sets up the system-call number and arguments, invokes the low-level interface, and converts the kernel's result into the library's convention. On Linux, many C library wrappers return `-1` and set `errno` when the kernel reports an error; exact APIs differ. [The Linux system-call overview describes the interface and wrappers](https://man7.org/linux/man-pages/man2/syscalls.2.html).

The kernel must treat user-provided values as untrusted. It checks that handles are valid, requested operations are allowed, sizes are sensible, and memory buffers can be accessed safely. Kernel code cannot blindly trust a pointer just because the calling program supplied it. Validation rules and error cases depend on the specific system call.

| Layer | Example responsibility |
|---|---|
| Application | Decide which bytes it needs |
| Runtime/library | Buffer data, shape a request, translate errors |
| System-call ABI | Pass a service identifier, arguments, and result across the boundary |
| Kernel | Validate the request and coordinate protected resources |
| Driver/device | Perform device-specific work when it is needed |

## Why the boundary matters

The kernel protects shared machine resources, but entering the kernel does not always mean a slow operation. Some system calls only inspect state; some can block; some may return cached data; some may wait for a device or other process. The cost comes from the transition and whatever work follows, not from one universal "syscall time".

There is also no one syscall instruction or argument convention for every machine. On Linux x86-64, the ABI and instruction differ from other architectures; the libc wrapper hides most of that detail from application code. Prefer documented APIs over hard-coding syscall numbers: numbers and calling conventions are ABI details, and portability can suffer.

## A boundary-count toy model

This example models the idea that one application-level read request may or may not require a system call, depending on whether a user-space buffer already has the bytes. It does not read a file or enter the kernel.

```javascript
function readRequest(bufferHasBytes) {
  return bufferHasBytes ? { syscalls: 0, source: "library buffer" }
    : { syscalls: 1, source: "kernel request" };
}

console.log(readRequest(true));
console.log(readRequest(false));
```

Expected output:

```tex
{ syscalls: 0, source: 'library buffer' }
{ syscalls: 1, source: 'kernel request' }
```

This is a decision model, not a measurement. A real runtime may make different calls, combine requests, or use an asynchronous API.

> [!model]
> **Think of user mode as a constrained client and kernel mode as the protected service implementation.** A system call is a request across that boundary. A wrapper is a convenient client API; it is not itself the kernel.

> [!pitfall]
> **Not every library call is a system call, and not every system call touches a device.** A library can complete a request from a user-space buffer, and a kernel can return data from memory or update in-memory state without device I/O.

## Practice

<details>
<summary>Why can’t a normal application write directly to an arbitrary device register?</summary>

That would let one process interfere with hardware and other programs. Privileged instructions and protected mappings reserve such operations for the kernel or authorized drivers.
</details>

<details>
<summary>What might a libc wrapper do besides enter the kernel?</summary>

It can prepare arguments, choose an ABI-specific syscall, handle restart behavior, translate errors to `errno`, or satisfy work from a library buffer.
</details>

<details>
<summary>Does one `read()` in source always produce exactly one system call?</summary>

No. A library buffer may satisfy it, and runtimes may split or combine requests. Measure the actual program if syscall count matters.
</details>

## Small observation project

On Linux, compare a buffered read in a small program with a low-level read from a file descriptor using `strace -e trace=read,openat,close`. Run each repeatedly and observe which calls appear. Output differs with runtime, buffering, compiler, and file state. Do not conclude that a listed `read` necessarily caused a storage-device read.

## Interview questions

> [!interview]
> **What happens during a system call?**
>
> User code invokes a system-call interface with an operation and arguments. The CPU enters the kernel's privileged execution path, the kernel validates and performs or coordinates the request, then returns a result or error and user execution resumes.

> [!interview]
> **Why do most programs use a library wrapper rather than invoke a syscall directly?**
>
> The wrapper offers a stable programming API and handles ABI details and error conventions. Direct calls can tie code to architecture-specific numbers and calling conventions.

> [!interview]
> **Is kernel mode a property of the process?**
>
> It is an execution privilege state. A process's thread normally runs application instructions in user mode and enters kernel mode temporarily for services or exception handling.

## Quick quiz

1. What protects the kernel from unrestricted application instructions?
2. Is `fread` necessarily a system call?
3. Who validates a request once it enters the kernel?
4. Does entering kernel mode imply a disk operation?
5. Why do syscall instruction details vary?

<details>
<summary>Answers</summary>

1. Hardware privilege mechanisms together with the OS's memory and access controls.
2. No; it is a library API and may return buffered bytes.
3. Kernel code validates it according to the operation and process context.
4. No; the kernel may satisfy it from memory or perform non-device work.
5. System-call mechanisms and ABIs depend on processor architecture and operating system.
</details>

## Glossary

- **User mode:** A restricted processor privilege state used for ordinary application execution.
- **Kernel mode:** A privileged processor state used to execute trusted kernel code.
- **System call:** A defined interface for a program to request a kernel service.
- **Wrapper function:** A library function that exposes a convenient API and may invoke a system call.
- **System-call ABI:** The low-level convention for selecting a syscall and passing arguments and results.
- **Privilege transition:** A controlled change between execution privilege states.
- **`errno`:** A C library error indicator used by many Linux syscall wrappers.

## Practice problems

1. A program's `write()` returns success, but a power failure later loses the data. Explain how success at the API boundary can differ from durable storage; name a later topic that covers the missing guarantee.
2. A language API reads from an in-memory buffer. Predict whether a syscall must occur and give one reason your prediction might not match a trace.
3. Draw a sequence for a denied file-open request. Mark the layers that can detect or translate the error.

## Further reading & sources

- Linux man-pages project, [`syscalls(2)`](https://man7.org/linux/man-pages/man2/syscalls.2.html), on the Linux application/kernel interface and library wrappers.
- Linux man-pages project, [`syscall(2)`](https://man7.org/linux/man-pages/man2/syscall.2.html), on Linux's generic C syscall interface.
- Remzi and Andrea Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/), for processes and controlled direct execution.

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

## Cheat Sheet

> [!cheatsheet] User Mode, Kernel Mode and System Calls — Master Cheat Sheet
> ### Quick reference
> | Layer | Responsibility |
> |---|---|
> | User mode | Runs application code with restricted privilege. |
> | Library wrapper | Shapes the API request and may buffer or translate errors. |
> | System-call ABI | Transfers operation, arguments, and result across the privilege boundary. |
> | Kernel mode | Validates the request and performs or coordinates protected work. |
> One library call is not necessarily one system call, and one system call is not necessarily device I/O.

## Next

Continue with [Interrupts, Exceptions and Booting](../04-interrupts-exceptions-and-booting/README.md).
