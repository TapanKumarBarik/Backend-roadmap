# What an Operating System Does

The OS lets programs use hardware through protected, shared services.

<!-- hero: program -->

**Track 00: How a Program Runs · Lecture 1 of 65** · Prerequisites: None

> [!sixty]
> - **Role:** abstracts hardware and shares CPU, memory, and files.
> - **Boundary:** library → system call → kernel.
> - **Reads:** buffer, cache, or storage I/O.
> - **Protection:** kernel checks permissions.
> - **Goal:** isolate programs sharing hardware.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/00-how-a-program-runs/00-what-an-operating-system-does.pdf)
## Roadmap

By the end, you can:

1. Explain why an application needs an operating system.
2. Distinguish the kernel from a shell, runtime, and ordinary application.
3. Trace a file request across the user/kernel boundary.
4. Explain how permissions and caching affect that request.

> [!key]
> **The OS is both an abstraction and a resource manager.** It hides hardware details behind useful services, then decides which program may use each resource and when.

## Start with a backend service

Imagine a small web service starting up. It needs to read a configuration file, accept network connections, allocate memory for requests, and write logs. The service is not supposed to control a disk, network card, or physical memory directly. It asks its runtime and operating system for those services.

That arrangement gives application code stable operations such as “open this file” even though the underlying storage hardware and driver can differ. The OS also mediates access: a process cannot simply read every file or overwrite another process's memory because it wants to.

## The request path

Here is a simplified path for an application reading a file. The exact runtime, system-call names, kernel components, and device path vary by operating system.

| Application | Runtime or library | Kernel |
|:--|:--|:--|
| Requests a service | Calls the system-call interface when needed | Checks access and performs or coordinates work |

**In short:** application → runtime/library → kernel. The kernel returns cached data or arranges device I/O.
A library wrapper can make a system call feel like an ordinary function. Crossing into the kernel changes privilege: the kernel validates the request, applies policy, and performs or arranges the work. If the needed file data is already cached, the kernel can return it without asking the storage device to read it again.

> [!model]
> **A useful mental model:** applications make requests; the kernel is the trusted gatekeeper for shared machine resources. Drivers translate many kernel requests into device-specific operations.

## Kernel, runtime, shell, and application

| Part | What it does | Example role |
|---|---|---|
| Kernel | Manages protected CPU, memory, files, and device access | Checks a process's file access and schedules work |
| Runtime or library | Gives a program convenient APIs; may wrap OS services | A language's file-reading function |
| Shell | Starts programs and offers a command interface | A terminal shell launching a server |
| Application | Implements the task the user or service needs | A web API reading configuration |

A runtime is not automatically part of the kernel. A shell is not the operating system's whole interface: graphical applications and background services also request OS services.

## A tiny request model

This runnable example is a toy model of the decisions in the diagram. It does not read a real file or issue a system call.

```python
request = {"operation": "read", "path": "/config.json"}
policy = {"allowed": True, "cached": True}

source = "memory cache" if policy["cached"] else "storage"
print(f"request: {request['operation']} {request['path']}")
print("permission:", "allow" if policy["allowed"] else "deny")
print("data source:", source)
```

Expected output:

```tex
request: read /config.json
permission: allow
data source: memory cache
```

The same model in JavaScript:

```javascript
const request = { operation: "read", path: "/config.json" };
const policy = { allowed: true, cached: true };

const source = policy.cached ? "memory cache" : "storage";
console.log(`request: ${request.operation} ${request.path}`);
console.log("permission:", policy.allowed ? "allow" : "deny");
console.log("data source:", source);
```

Expected output is the same three lines. Change `allowed` to `false` to model a denied request, or `cached` to `false` to model data needing storage access. Real kernels use richer permission checks, error handling, and caching rules.

> [!pitfall]
> **“The OS is the user interface” is too narrow.** A command shell is one way to interact with a machine. The OS also provides services to programs that never show a prompt or window.

## Practice

<details>
<summary>Why does a program use an OS service instead of directly controlling a storage device?</summary>

The OS provides a stable abstraction and mediates shared access. Device details can vary, and centralized checks help isolate programs and enforce permissions.
</details>

<details>
<summary>Does every successful file read require a physical storage read?</summary>

No. The requested data may already be in a memory cache, so the OS can return it without accessing the device for that read.
</details>

<details>
<summary>Is a language runtime the kernel?</summary>

No. A runtime is software that helps execute a program and may call OS services. The kernel is the privileged core that manages protected resources.
</details>

## Small observation project

On your own computer, open a terminal and run a harmless command that prints the current directory, then inspect the same folder in your file manager. Write down which parts are the shell, the launched program, and the OS service each one relies on. The exact commands differ by operating system; no elevated permissions are needed.

## Interview questions

> [!interview]
> **What does an operating system do?**
>
> It provides abstractions for hardware resources and manages their shared use. The kernel enforces protection and coordinates CPU, memory, storage, and devices; applications request these services through OS interfaces such as system calls.

> [!interview]
> **What happens when a backend service reads a file?**
>
> Its code typically calls a runtime or library API, which reaches an OS interface. The kernel checks the request and permissions, then returns cached data or obtains it through the filesystem and relevant driver. Details vary by platform.

> [!interview]
> **Why is isolation useful?**
>
> It limits accidental or unauthorized access between programs and lets the OS share hardware in a controlled way.

## Quick quiz

1. Which component normally enforces protected access to hardware resources?
2. Does a cache hit always require a storage-device read?
3. Name one job of a runtime or library.
4. Is a shell the only way programs interact with an OS?
5. What two broad roles does the OS play in our mental model?

<details>
<summary>Answers</summary>

1. The kernel.
2. No; cached data may be returned from memory.
3. It offers convenient APIs and may wrap OS services.
4. No; applications and background services can request services directly through their runtime or OS interfaces.
5. It abstracts hardware and manages shared resources.
</details>

## Glossary

- **Operating system:** Software that provides common services and manages a computer's resources.
- **Kernel:** The privileged core of an OS.
- **System call:** An interface through which a program requests a service from the kernel.
- **Runtime or library:** Code that supports application execution and offers reusable APIs.
- **Driver:** Software that coordinates with a particular class of hardware device.
- **Cache:** A faster storage area that keeps data for reuse.
- **Process:** A running instance of a program, with its own execution state and protected resources.

## Practice problems

1. Draw the request path for a program writing a log entry. Mark where permission checks could happen.
2. For each statement, label it kernel, runtime/library, shell, or application: “starts a command,” “checks protected file access,” “formats a date,” “handles an HTTP request.” Some systems may split responsibilities differently; state your assumption.
3. Change the toy model's policy values and predict the output before running it. Explain why this model is not evidence of a real system call.

## Further reading & sources

- Linux man-pages project, [`intro(2)` — introduction to system calls](https://man7.org/linux/man-pages/man2/intro.2.html).
- Linux man-pages project, [`syscalls(2)` — Linux system calls](https://man7.org/linux/man-pages/man2/syscalls.2.html).
- Remzi and Andrea Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/), an open textbook organized around virtualization, concurrency, and persistence.

## At a glance

| Layer | What to remember |
|---|---|
| Application | Requests useful work; it does not own the hardware. |
| Runtime or library | Offers convenient APIs and may buffer or wrap OS calls. |
| System-call interface | Controlled boundary into privileged kernel work. |
| Kernel | Validates requests and coordinates shared resources. |
| Cache and device | A request may be served from memory or need physical I/O. |
## 1. Why have an operating system?

Without an OS, each application would need to understand the details of every processor, memory controller, storage device, and network adapter it might use. Programs would also need to coordinate among themselves. Two programs could try to use the same device at once, overwrite the same memory, or claim the same storage location. Hardware-specific application code would be difficult to move to another machine.

An OS addresses those problems with two related ideas:

- **Abstraction:** it exposes a useful interface that hides lower-level details. A program can ask to read a named file instead of issuing commands to a particular disk model.
- **Resource management:** it allocates and coordinates CPU time, memory, files, and device access among competing programs.

These ideas are connected. An abstraction gives programs a manageable way to ask for work; resource management decides how and whether that work happens. A file abstraction is useful partly because the OS can enforce access rules, keep metadata consistent, and route operations to different storage implementations.

## 2. The boundary is a protection mechanism

Most application instructions run with limited privilege. This helps prevent one bug from directly controlling the whole machine. When a program needs an operation reserved to the OS, it uses an operating-system interface. A system call is the controlled transition for asking the kernel to perform a service.

A typical path looks like this:

1. Application code calls a language API, such as a file-reading function.
2. A runtime or library may validate arguments, convert text to bytes, or buffer data. It may call the OS only when it needs more data.
3. If a kernel service is needed, a system-call interface transfers control into privileged kernel code. The exact instruction and ABI are architecture- and OS-specific.
4. The kernel identifies the calling process and validates the request against its state and permissions.
5. The kernel performs the operation or coordinates another component, such as a filesystem or driver.
6. A result or error is returned across the boundary; the library may translate it into the language's conventions.

This is a conceptual sequence, not a promise that every API call follows exactly these steps. Libraries can cache or buffer work. Operating systems can combine or optimize operations. The useful invariant is that access to protected resources is mediated by OS mechanisms.

## 3. One file read, traced carefully

Suppose a web service loads `/config.json` during startup. It calls a runtime's file API. Several outcomes are possible:

| Condition | What may happen |
|---|---|
| The runtime already buffered the requested bytes | It may return them without making a new system call. |
| A system call is made and the kernel has the file data cached | The kernel can satisfy the read from memory without a storage-device read. |
| The data is not cached | The filesystem can request data through a driver; the device may perform I/O. |
| The process cannot access the file | The operation can fail with a permission-related error. |
| The path does not identify a readable file | The operation can fail for reasons such as missing path or wrong object type. |

The word “read” can refer to different layers. A language-level `read` call is not always one kernel system call. A system-call `read` is not always one physical device read. Distinguishing these layers prevents a common performance mistake: assuming that each source-code read statement corresponds to a disk operation.

For Linux, the manual pages describe system calls as the interface between applications and the kernel, and note that a C library wrapper commonly provides the application-facing function. Other operating systems provide similar concepts with different names, APIs, and internal designs.
```mermaid
flowchart TD
  A[Runtime buffer] -->|needs more bytes| B[System call]
  B --> C[Permission check]
  C --> D{Kernel cache hit?}
  D -->|Yes| E[Return bytes]
  D -->|No| F[Filesystem and driver]
  F --> G[Storage I/O]
  G --> E
```
Figure: The application API, kernel cache, and storage device are separate layers; a single read request does not imply one device read.

## 4. Resource management in practice

### CPU time

Many runnable processes may want the CPU at once. The OS scheduler chooses which thread runs and for how long, then can switch to another. Scheduling policy affects fairness, responsiveness, throughput, and latency. There is no single policy that maximizes all four for every workload.

A CPU-bound batch job benefits from steady throughput. An interactive service often values prompt response even when it sacrifices some peak throughput. Scheduling decisions are more involved than “one process at a time”; modern systems commonly run work on multiple CPU cores.

### Memory

Each process is given a protected view of memory. Virtual memory lets the OS and hardware translate a process's addresses to physical memory and enforce access boundaries. It also gives programs a convenient address space that need not directly describe the machine's physical layout.

Memory is finite. The OS must manage mappings, reclaim pages, and respond when programs request more memory than can be comfortably kept resident. Memory isolation reduces accidental cross-process access, but it does not make every program safe: a program can still expose its own data or misuse data it is authorized to access.

### Files and devices

The filesystem presents named objects and operations such as opening, reading, writing, and closing. Drivers and other kernel components bridge generic requests to device-specific behavior. Buffering and caching can improve performance, while durability and ordering rules affect what survives a crash or power loss. Those guarantees differ by API, filesystem, mount options, and hardware.

> [!worked]
> **The same request, two outcomes.** A service reads a configuration file at startup. If data is already buffered by the runtime, the kernel might not be called for that particular read. If the runtime needs more bytes but the kernel's page cache has them, a system call can succeed without device I/O. If neither layer has the data, a device request may be needed. The source-level operation is the same; the work beneath it differs.

## 5. Permissions, errors, and trust

The kernel does not treat a request as trusted just because it came from a program. It checks the identity and security context associated with the process, the object being accessed, and the operation requested. The precise policy may use file ownership and modes, access-control lists, capabilities, sandbox rules, or other mechanisms.

A request can fail even when its code is syntactically correct. The path may be absent, access may be denied, storage may be unavailable, or an operation may be invalid for that kind of object. Robust software handles failures at the layer where it can make a useful decision: retry transient failures when safe, show a clear error for bad configuration, and avoid retrying a permanent permission denial in a tight loop.

The system-call boundary is an important protection point, but it is not a complete security strategy. Bugs in privileged components, unsafe configuration, excessive process permissions, and vulnerabilities in applications can still create risk. Least privilege helps limit the damage a compromised process can do.

## 6. Kernel, library, shell, and application

These names refer to different roles, even when users experience them together:

- **Kernel:** privileged core that manages protected resources and provides kernel services.
- **System-call interface:** the controlled entry point for services that require kernel work.
- **Library or runtime:** ordinary software that gives applications reusable functions and may wrap system calls.
- **Shell:** a user-facing command interpreter that can start programs. A shell is one application of the OS, not the whole OS.
- **Application:** software that performs the job a person or service needs, such as serving an HTTP request.

A graphical file manager is also an application. It can ask the OS to list a directory and draw the result. A background server can use the same OS without a person opening a shell.

```mermaid
flowchart TD
  subgraph U[User space]
    S[Shell] --> A[Application]
    A --> R[Runtime or library]
  end
  R -->|system call| K[Kernel]
  K --> M[Resource managers]
  M --> D[Drivers]
  D --> H[Hardware]
```
Figure: The shell starts an application; the application's runtime reaches kernel services, which coordinate protected access to hardware.

> [!mistakes]
> - **Mistake:** every file API call is a disk operation. **Correction:** runtime buffering and the kernel's cache can avoid lower-level work.
> - **Mistake:** every OS component runs in the kernel. **Correction:** libraries, shells, services, and many drivers or extensions can run outside the core, depending on the OS design.
> - **Mistake:** a system call is just an ordinary function call. **Correction:** the interface can require a controlled privilege transition and kernel validation.
> - **Mistake:** resource management means maximum throughput. **Correction:** policies balance goals such as fairness, latency, and resource use.

## 7. Design tradeoffs: where should a service run?

Operating systems organize components differently. A **monolithic-kernel design** keeps many services in kernel space, which can make communication direct but puts more code in a highly privileged environment. A **microkernel design** keeps a smaller core and moves more services to separate processes, which can improve isolation but requires communication across boundaries. Real systems may combine ideas from both; labels alone do not predict performance or security.

The key distinction for an application developer is the contract the OS exposes, not the marketing label. Use documented APIs, request only necessary permissions, and avoid depending on undocumented kernel behavior unless you control the deployment environment.

## 8. How to reason about a slow or failing read

When a file operation behaves unexpectedly, ask these questions in order:

1. **What layer made the call?** Is this a language API, a library buffer operation, or a system call?
2. **What object was requested?** Resolve the path, file descriptor or handle, and requested range.
3. **What policy applies?** Check process identity, permissions, sandbox, and service configuration.
4. **Where could the bytes be?** Application buffer, kernel cache, or storage device?
5. **What did the API return?** Separate successful short reads, end-of-file, and errors according to that API's contract.
6. **What evidence do you have?** Use platform tools to observe system calls or I/O if appropriate; do not infer device activity from source code alone.

This layered method is useful beyond files. Network APIs also have user-space libraries, kernel interfaces, queues, drivers, and hardware. A call that “sends” data usually means it was accepted by some layer, not necessarily that a remote application has received and processed it.

## 9. Review questions with model answers

### Why is an OS both an abstraction and a resource manager?

The abstraction lets programs request useful operations without encoding every hardware detail. The resource manager coordinates those operations among programs and enforces limits and permissions.

### Can a successful language-level file read happen without a system call?

Yes. A runtime or library can satisfy a request from its own buffer. If it does enter the kernel, the kernel can still satisfy it from memory cache without a device read.

### Why does the kernel validate arguments and permissions?

The kernel has access to protected resources and serves multiple programs. It must not blindly trust a caller that could be buggy or malicious.

### Is the shell the operating system?

No. A shell is a user-facing program that can launch other programs. The OS also supports graphical applications and background services.

### What should a backend engineer remember about caching?

A source-level operation does not uniquely determine the physical work. Runtime buffers, kernel caches, filesystem behavior, and storage can each affect latency and I/O. Measure the relevant layer before optimizing.

## 10. Further reading

- Linux man-pages project, [`intro(2)` — introduction to system calls](https://man7.org/linux/man-pages/man2/intro.2.html).
- Linux man-pages project, [`syscalls(2)` — Linux system calls](https://man7.org/linux/man-pages/man2/syscalls.2.html).
- Remzi and Andrea Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/), an open textbook whose three conceptual pillars are virtualization, concurrency, and persistence.

## Cheat Sheet

> [!cheatsheet] What an Operating System Does — Master Cheat Sheet
> ### Quick reference
> | Question | Quick answer |
> |---|---|
> | Who manages protected resources? | The kernel, as the privileged core of the OS. |
> | How does an app request OS work? | Usually through a runtime or library and a system-call interface. |
> | Does a file read always touch storage? | No. A runtime buffer or kernel cache may satisfy it. |
> | Why might a request fail? | Permissions, invalid input, a missing object, or an unavailable resource. |

## Next

Continue with [From Source Code to a Running Process](../01-from-source-code-to-a-running-process/README.md).
