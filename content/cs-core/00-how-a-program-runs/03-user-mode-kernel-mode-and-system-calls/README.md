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

## Cheat Sheet

> [!cheatsheet] User Mode, Kernel Mode and System Calls — Master Cheat Sheet
> ### Quick reference
> ### Quick reference
> | Layer | Responsibility |
> |---|---|
> | User mode | Runs application code with restricted privilege. |
> | Library wrapper | Shapes the API request and may buffer or translate errors. |
> | System-call ABI | Transfers operation, arguments, and result across the privilege boundary. |
> | Kernel mode | Validates the request and performs or coordinates protected work. |
> One library call is not necessarily one system call, and one system call is not necessarily device I/O.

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

```text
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

## Next

Continue with [Interrupts, Exceptions and Booting](../04-interrupts-exceptions-and-booting/README.md).
