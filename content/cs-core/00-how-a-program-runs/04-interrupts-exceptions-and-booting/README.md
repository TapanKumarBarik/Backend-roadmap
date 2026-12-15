# Interrupts, Exceptions and Booting

Interrupts and exceptions redirect execution so the CPU can handle important events; booting uses a related idea of staged control handoff to start the operating system.

<!-- hero: program -->

**Track 00: How a Program Runs · Lecture 5 of 65** · Prerequisites: [User Mode, Kernel Mode and System Calls](../03-user-mode-kernel-mode-and-system-calls/README.md)

> [!sixty]
> - **Interrupt:** an event that can arrive independently of the current instruction.
> - **Exception:** an event detected while executing an instruction.
> - **Handler:** saves enough state to service an event and resume or redirect work.
> - **Boot:** firmware and a loader hand control to the kernel.
> - **Variation:** event classes and boot paths differ across machines.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/00-how-a-program-runs/04-interrupts-exceptions-and-booting.pdf)
## Roadmap

By the end, you can:

1. Distinguish an external interrupt from an instruction-related exception.
2. Explain how the CPU reaches a handler and later resumes or redirects work.
3. Recognize a page fault as an exception with different possible outcomes.
4. Trace a typical UEFI-to-Linux boot path without mistaking it for a universal sequence.
5. Explain why booting and handling runtime events both rely on controlled handoffs.

> [!key]
> **Interrupts and exceptions transfer control to handlers, while boot stages transfer control to the next component.** Each mechanism depends on its platform; an OS uses these handoffs to respond to hardware, faults, and startup requirements.

## An event interrupts the current work

A network adapter finishes receiving data while a CPU core is executing an application. The device raises an interrupt. The CPU saves state defined by its architecture and transfers execution to a handler selected by the OS. The handler services or acknowledges the event, possibly arranges deferred work, and returns so interrupted code can continue. The scheduler may choose another runnable thread before the original one resumes.

An **exception** is detected in relation to an instruction. A divide error or invalid memory access are examples on some architectures. A page fault can be recoverable: the OS may load or map a valid page and retry the instruction. If the address is invalid or the access violates permission, the OS may report an error to the process instead. The classification details vary across CPUs.

| Event | Typical cause | Timing relative to current instruction | Possible response |
|---|---|---|---|
| Hardware interrupt | Device or timer event | Asynchronously between instruction steps | Handle event, defer work, schedule, then resume |
| Exception / fault | Instruction or access condition | Synchronously associated with an instruction | Fix state and retry, signal the process, or stop it |
| System call | Program intentionally requests a service | Synchronously requested by software | Validate and perform kernel work, then return |

Names such as **fault**, **trap**, and **abort** have specific meanings on some architectures, and sources may use different terminology. Do not assume every event called an "interrupt" is asynchronous: software can deliberately trigger an interrupt-like mechanism, and a syscall has its own entry convention.

```mermaid
sequenceDiagram
  participant P as Running program
  participant CPU as Processor
  participant H as OS handler
  participant S as Scheduler
  P->>CPU: Execute instruction
  Note over CPU: Timer/device interrupt arrives
  CPU->>H: Save state and transfer control
  H->>H: Record or service even
  H->>S: Request scheduling decision if needed
  S-->>H: Select thread to run
  H-->>CPU: Return from handler
  CPU-->>P: Resume later or continue selected work
```
Figure: A simplified interrupt path. A real OS may defer part of the work and may switch threads before returning to user code.

## The handler is not the whole job

An interrupt handler should do the work that must happen promptly, such as acknowledging a device or recording completion. Longer work can be deferred to a later context. Linux, for example, distinguishes hard interrupt handling from deferred mechanisms. The exact design is OS- and device-specific.

Exception handlers also need a policy. A page fault can be part of normal demand paging, so the kernel may make the page available and restart the instruction. A protection fault can instead be delivered as a signal or terminate the process. A signal such as `SIGSEGV` is an OS notification to a process; it is not the CPU exception itself.

## Booting: a chain of handoffs

On a UEFI system, platform firmware initializes enough hardware to run its boot manager. The boot manager uses configured boot options to load a UEFI application, which may be an OS bootloader. The bootloader locates and loads the kernel and may provide startup parameters and an initial RAM filesystem. The kernel initializes its own subsystems and starts early userspace; on Linux, initramfs can provide `/init` and help find the real root filesystem. The system then starts its service manager or other first userspace program.

```mermaid
flowchart TD
  R[Reset and platform startup] --> F[Firmware initializes platform]
  F --> B[UEFI boot manager selects an entry]
  B --> L[OS loader or bootloader]
  L --> K[Kernel entry and initialization]
  L -. optional startup image .-> I[Initramfs]
  K --> U[Early userspace or initramfs /init]
  I --> U
  U --> S[Root filesystem and system services]
  S --> A[Login, desktop, or application services]
```
Figure: One common UEFI/Linux outline. Firmware, bootloader, kernel, and userspace responsibilities depend on platform and configuration.

The UEFI specification describes firmware's boot manager as a policy engine that loads UEFI drivers and applications, including OS bootloaders. The Linux boot protocol describes architecture-specific entry conditions, while Linux's initramfs documentation explains how early userspace can switch to the real root. This is not the only boot architecture: legacy BIOS, embedded systems, hypervisors, and chain-loaded systems follow different paths.

> [!model]
> **A handler is a safe landing point for an event; a bootloader is a controlled bridge into the kernel.** Both preserve or pass the state the next component needs, but one responds during runtime and the other starts a system.

> [!pitfall]
> **A signal is not an interrupt, and a bootloader is not the kernel.** A hardware or CPU event may cause the kernel to notify a process with a signal. A bootloader prepares and enters the kernel; it does not provide the normal OS services after startup.

## A tiny event-routing model

This toy program distinguishes an asynchronous device event from a synchronous instruction fault. It does not receive real hardware events or emulate CPU state.

```javascript
function handlerFor(event) {
  if (event.kind === "device") return "interrupt handler";
  if (event.kind === "instruction") return "exception handler";
  return "unknown event";
}

console.log(handlerFor({ kind: "device" }));
console.log(handlerFor({ kind: "instruction" }));
```

Expected output:

```tex
interrupt handler
exception handler
```

Actual architectures have more event classes, vectors, priorities, and recovery rules.

## Practice

<details>
<summary>What can happen after a page fault?</summary>

The OS can resolve it, such as by mapping a valid page, and retry the instruction. If the access is invalid or disallowed, it can report an error to the process or terminate it.
</details>

<details>
<summary>Can the process interrupted by a timer resume immediately?</summary>

It may, but the scheduler can select another runnable thread first. The interrupted thread can resume later.
</details>

<details>
<summary>What does an initramfs do in one common Linux boot?</summary>

It provides an early root filesystem and userspace program that can load drivers or locate and mount the real root filesystem before handing off to its init program.
</details>

## Small observation project

On Linux, inspect the current boot's kernel messages with `journalctl -k -b` if your account can read them. Look for device detection and filesystem startup. Compare with the bootloader and firmware configuration on your own machine. Logs show only what that system recorded; they are not a complete trace of every CPU transition.

## Interview questions

> [!interview]
> **What is the main difference between an interrupt and an exception?**
>
> A hardware interrupt is usually asynchronous to the current instruction stream; an exception is detected synchronously while an instruction executes. Architecture terminology has edge cases, so state the platform and event type.

> [!interview]
> **Can a page fault be normal?**
>
> Yes. Demand paging can cause a fault when a valid page is not currently mapped. The kernel may supply the page and retry the instruction. A protection violation or invalid address has a different outcome.

> [!interview]
> **What starts the Linux kernel on a typical UEFI machine?**
>
> Firmware selects and loads a UEFI boot application, commonly an OS loader. The loader arranges kernel and startup data and transfers control to an architecture-defined kernel entry. Kernel initialization then leads to early userspace.

## Quick quiz

1. Which event is usually asynchronous: a timer interrupt or a divide exception?
2. Can a page fault be resolved without terminating the process?
3. Is `SIGSEGV` the same thing as the CPU fault that may cause it?
4. What component chooses a UEFI boot entry?
5. Where can initramfs fit in a Linux startup?

<details>
<summary>Answers</summary>

1. A timer interrupt.
2. Yes, for example by mapping a valid page and retrying the instruction.
3. No. It is a process notification that may be generated because of an invalid memory access.
4. Firmware's UEFI boot manager, using its configured boot options.
5. It can provide early userspace and a temporary root filesystem before the real root is mounted.
</details>

## Glossary

- **Interrupt:** A processor event, commonly from hardware, that redirects execution to a handler.
- **Exception:** An event detected by the CPU in relation to an instruction.
- **Interrupt handler:** Kernel code that records or services an interrupt.
- **Page fault:** An exception raised when a memory access cannot use a current mapping or permission.
- **Signal:** An operating-system notification delivered to a process or thread.
- **Firmware:** Platform software that initializes hardware and offers early boot services.
- **UEFI boot manager:** Firmware component that selects and launches configured UEFI images.
- **Bootloader:** Software that prepares and transfers control to an operating-system kernel.
- **Initramfs:** An early userspace filesystem image used during some Linux boot configurations.

## Practice problems

1. A device signals that a network packet arrived. Sketch the fast interrupt work and one task that could be deferred.
2. A program dereferences an unmapped address. Trace the CPU exception, kernel decision, and likely process-visible consequence.
3. Compare the job of a bootloader with a runtime interrupt handler. Identify one property they share and two ways their roles differ.

## Further reading & sources

- Intel, [64 and IA-32 Architectures Software Developer's Manual, Volume 3](https://cdrdv2-public.intel.com/843856/253668-sdm-vol-3a-dec-24.pdf), for x86 interrupt and exception handling.
- Linux kernel documentation, [Entry/exit handling for exceptions, interrupts, syscalls and KVM](https://www.kernel.org/doc/html/latest/core-api/entry.html).
- UEFI Forum, [UEFI Specification 2.10: Boot Manager](https://uefi.org/specs/UEFI/2.10/03_Boot_Manager.html).
- Linux kernel documentation, [Ramfs, rootfs and initramfs](https://www.kernel.org/doc/html/latest/filesystems/ramfs-rootfs-initramfs.html).
- Linux kernel documentation, [The Linux/x86 Boot Protocol](https://www.kernel.org/doc/html/latest/arch/x86/boot.html), for one architecture-specific kernel entry protocol.

## Next

Continue with [Watching a Program with strace](../05-watching-a-program-with-strace/README.md).

## At a glance

| Concept | Cause | Timing | Possible next step |
|---|---|---|---|
| External interrupt | Device or timer signals the CPU | Asynchronous to the current instruction | Handle, defer, schedule, resume |
| Exception | CPU detects an instruction-related condition | Synchronous to an instruction | Retry after repair, notify process, or terminate |
| System call | User code requests a kernel operation | Deliberate, synchronous transition | Validate, perform service, return |
| Boot handoff | Firmware or loader completes a startup stage | Startup sequence | Pass control and parameters to next stage |

## 1. Event delivery

The processor needs an architecture-defined way to map an event to a handler and preserve enough state to continue or redirect execution. On x86, vectors and the interrupt descriptor table are part of the mechanism. Other processors use different structures and conventions. The CPU's event mechanism is hardware support; the OS decides how handlers, priorities, deferred work, and scheduling should operate.

A handler often begins by saving register state and identifying the event. A device handler may acknowledge or mask the device, collect minimal state, and queue later work. The return path restores a valid execution context. If the OS needs to schedule another task, it can select that task before user execution resumes.

Not every event is maskable, and priorities and nesting differ. A non-maskable event may arrive even when ordinary interrupts are disabled. Reentrancy becomes a concern if events nest or interrupt code can be interrupted. Kernel entry paths therefore need architecture-specific and concurrency-safe state management.

## 2. Exception classes

Architectures may classify exceptions as faults, traps, or aborts. At a conceptual level:

- A **fault** is associated with an instruction and may be recoverable by fixing machine or memory state, then retrying it. A page fault is a common example.
- A **trap** is reported after an instruction has executed, often to support debugging or a deliberately requested transition.
- An **abort** indicates a serious condition where reliable recovery may not be possible.

These definitions and individual exception behavior are architecture-specific. A language exception is a separate abstraction: it may be implemented with runtime metadata and control flow, and does not necessarily involve a CPU exception or kernel transition.

### Page fault outcomes

When a virtual address is not currently mapped, or access violates a page permission, the CPU can raise a page-fault exception. The kernel examines the address and access type. A valid demand-paged mapping can be installed, perhaps after reading a file or allocating a zeroed page, and the instruction retried. A protection error can lead to a signal or process termination. The same event name therefore does not imply one outcome.

```mermaid
flowchart TD
  A[Instruction accesses virtual address] --> T[Translation and permission check]
  T -->|Mapping is valid| C[Complete access]
  T -->|No usable mapping| F[Page-fault exception]
  F --> K[Kernel examines address and access]
  K -->|Valid lazy mapping| M[Create mapping or load page]
  M --> A
  K -->|Invalid or forbidden| E[Report error to process]
```
Figure: A simplified page-fault decision. Real kernels handle many causes, races, and architecture-specific error details.

## 3. Interrupts, exceptions, and scheduler boundaries

Handling an interrupt does not always mean a full process context switch. The kernel can handle the device event and return to the interrupted thread. If the thread became blocked or a higher-priority task is ready, the scheduler can choose another task. Conversely, a process can be preempted for scheduling reasons without a device-specific handler doing substantial work.

System calls and interrupts both enter privileged code but differ in why they occur. A syscall is requested by a thread through an API; a hardware interrupt arrives due to an external event. Kernel entry/exit code may share mechanisms, but Linux documentation describes separate state handling paths and architecture-specific details.

## 4. From reset to userspace

For a UEFI PC, firmware initializes the platform and consults boot options. Its boot manager loads a UEFI image, often an operating-system loader. The loader may select a kernel and initramfs, place them in memory, and pass startup data. The kernel follows its architecture-specific entry protocol, sets up core subsystems, and starts early userspace. Linux can unpack or mount an initramfs as an early root and run `/init`; that process can find and switch to the real root before starting the normal init system.

UEFI does not prescribe every operating system's subsequent kernel startup sequence. The Linux/x86 boot protocol is one architecture-specific handoff description. Other paths include legacy BIOS, embedded firmware, network boot, virtual machines, and kexec. The common shape is staged initialization with explicit state and a transfer of control.

```mermaid
flowchart TD
  A[Power/reset] --> F[Platform firmware]
  F --> B[UEFI boot policy and selected image]
  B --> L[OS loader]
  L --> K[Kernel entry]
  L --> I[Optional initramfs]
  K --> E[Kernel initializes memory, devices and core services]
  E --> U[Early userspace]
  I --> U
  U --> R[Mount or switch to real root]
  R --> P[Start init system and services]
```
Figure: Common stages for one UEFI/Linux setup; individual systems may merge, skip, or add stages.

## 5. Distinguish the vocabulary

| Word | Where it belongs | Example |
|---|---|---|
| CPU exception | Processor event | Page fault or divide error |
| Hardware interrupt | Processor and device event mechanism | Network device completion |
| Kernel interrupt handler | OS code | Acknowledge a device and queue work |
| Signal | OS process-notification mechanism | `SIGSEGV` after an invalid memory access |
| Language exception | Runtime or language control flow | A Python `ValueError` |

One event can cause another. A page fault may be converted into a process signal, but the CPU fault and the signal are not synonymous. A runtime exception can be raised entirely in user mode. A signal can be sent by another process without any CPU fault.

> [!pitfall]
> **Do not infer the cause from the process-visible symptom alone.** A signal names how the OS notified the process; use logs, a debugger, or a trace to establish what led to it.

## 6. Review questions with model answers

### Why might the scheduler run a different thread after an interrupt?

The event can make another task runnable or leave the current task blocked. The interrupt return path can reach a scheduling point, where the kernel chooses another task.

### What makes a page fault recoverable?

The address and access must be valid under the process's mappings and policy. The kernel can establish the required page, then retry the faulting instruction.

### What is initramfs for?

It provides an early root filesystem and userspace program that can perform startup work, such as locating storage drivers or mounting the real root filesystem.

### Is every machine's boot process firmware → bootloader → kernel → initramfs → systemd?

No. That is a useful example, not a universal contract. Some stages are optional, and firmware, bootloader, architecture, OS, and init choices vary.

## 7. Further reading

- Intel, [64 and IA-32 Architectures Software Developer's Manual, Volume 3](https://cdrdv2-public.intel.com/843856/253668-sdm-vol-3a-dec-24.pdf).
- Linux kernel documentation, [Entry/exit handling for exceptions, interrupts, syscalls and KVM](https://www.kernel.org/doc/html/latest/core-api/entry.html).
- UEFI Forum, [UEFI Specification 2.10: Boot Manager](https://uefi.org/specs/UEFI/2.10/03_Boot_Manager.html).
- Linux kernel documentation, [Ramfs, rootfs and initramfs](https://www.kernel.org/doc/html/latest/filesystems/ramfs-rootfs-initramfs.html).
- Linux kernel documentation, [The Linux/x86 Boot Protocol](https://www.kernel.org/doc/html/latest/arch/x86/boot.html).

## Cheat Sheet

> [!cheatsheet] Interrupts, Exceptions and Booting — Master Cheat Sheet
> ### Quick reference
> | Event | Usual cause | Possible outcome |
> |---|---|---|
> | Hardware interrupt | External device or timer | Handle/defer work; resume or schedule another thread. |
> | Exception | Instruction-related condition | Repair and retry, notify the process, or terminate it. |
> | System call | Program requests a kernel service | Validate, perform work, and return a result or error. |
> | Signal | OS notification to a process/thread | Run a handler, ignore where allowed, or take the default action. |
> Typical UEFI/Linux outline: firmware → boot manager → OS loader → kernel → early userspace → system services. Details vary by platform and configuration.
