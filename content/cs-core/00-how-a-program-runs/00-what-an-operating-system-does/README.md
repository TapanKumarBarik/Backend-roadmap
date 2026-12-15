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

## Cheat Sheet

> [!cheatsheet] What an Operating System Does — Master Cheat Sheet
> ### Quick reference
> | Question | Quick answer |
> |---|---|
> | Who manages protected resources? | The kernel, as the privileged core of the OS. |
> | How does an app request OS work? | Usually through a runtime or library and a system-call interface. |
> | Does a file read always touch storage? | No. A runtime buffer or kernel cache may satisfy it. |
> | Why might a request fail? | Permissions, invalid input, a missing object, or an unavailable resource. |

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

```text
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

## Next

Continue with [From Source Code to a Running Process](../01-from-source-code-to-a-running-process/README.md).
