# Interrupts, Exceptions and Booting: Deep Dive

*A field guide to asynchronous events, instruction faults, handler state, and a common Linux startup path.*

> [!oneline]
> **Events can redirect a processor from its current instruction stream to privileged handling code.** Hardware interrupts usually announce external events, exceptions arise in relation to instructions, and boot firmware and loaders pass control through startup stages.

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
