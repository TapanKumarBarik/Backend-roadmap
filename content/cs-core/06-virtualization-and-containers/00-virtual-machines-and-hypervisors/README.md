# Virtual Machines and Hypervisors

A company runs services with different operating-system requirements on one physical host while keeping their kernels isolated.

<!-- hero: program -->

**Track 06: Virtualization and Containers · Lecture 38 of 65** · Prerequisites: the CS Core overview

> [!sixty]
> - **Core idea:** A VM runs a guest OS on virtualized hardware managed by a hypervisor..
> - **Useful model:** Configured vCPU counts describe allocation policy, not a guarantee that every guest can run simultaneously.
> - **Main risk:** Virtualization adds a hardware abstraction boundary and schedules guest execution on host resources.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** A VM runs a guest OS on virtualized hardware managed by a hypervisor.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/06-virtualization-and-containers/00-virtual-machines-and-hypervisors.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **A VM runs a guest OS on virtualized hardware managed by a hypervisor..** A virtual machine presents virtual hardware to a guest operating system.

## A concrete situation

A company runs services with different operating-system requirements on one physical host while keeping their kernels isolated. A virtual machine presents virtual hardware to a guest operating system. A hypervisor allocates processor, memory, storage, and device access to guests. Type 1 hypervisors run on hardware; type 2 hypervisors run over a host OS. Hardware virtualization extensions accelerate common operations, while devices and memory still need controlled sharing.

```mermaid
flowchart TD
  A[Physical hardware] --> B[Hypervisor] --> C[Guest operating system] --> D[Guest applications]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const hostCores = 16;
const vmCores = [4, 4, 8];
console.log("configured vCPU total:", vmCores.reduce((a,b)=>a+b,0));
console.log("host cores:", hostCores);
```

Verified output:

```text
configured vCPU total: 16
host cores: 16
```

A hypervisor allocates processor, memory, storage, and device access to guests. Type 1 hypervisors run on hardware; type 2 hypervisors run over a host OS. Hardware virtualization extensions accelerate common operations, while devices and memory still need controlled sharing.

> [!model]
> Configured vCPU counts describe allocation policy, not a guarantee that every guest can run simultaneously.

> [!pitfall]
> **Common mistake:** A VM is not just a process with a different filesystem: it runs a guest kernel and virtual hardware interface. Virtualization adds a hardware abstraction boundary and schedules guest execution on host resources.

## Applied design notes

### Choose the boundary from the requirement

A VM includes a guest kernel and virtual devices. It is useful when workloads need different kernels, stronger isolation boundaries, or a bootable operating-system image. The hypervisor multiplexes physical CPU time and memory among guests. Memory overcommit can allocate more guest memory than the host has physically available; this can work while guests are lightly loaded, but simultaneous demand can cause reclaim or host pressure. Device emulation and virtual I/O add another path whose latency depends on implementation.

A container normally runs as a host-kernel process with isolated views and resource controls. It starts without booting a separate guest kernel and can share image layers, but the kernel is shared. These are not mutually exclusive choices: a cloud VM often hosts several containers. Ask what must be isolated (kernel, process view, filesystem, network, or resource budget), what OS is required, and what startup or density target matters. Avoid using one broad label such as "secure" without naming the threat boundary.

## Trace a virtual machine's request to the hardware

A process inside a guest issues a load using a guest virtual address. The guest operating system translates that address to a guest physical address using its page tables. The hypervisor or processor's nested translation then maps the guest physical address to a host physical address. Hardware support caches parts of this combined translation so the common path does not require a software hypervisor call for every memory access.

The guest believes it owns a machine, but some operations are mediated. The hypervisor schedules virtual CPUs onto physical CPUs, provides or emulates devices, and controls access to host memory. A guest may have four virtual CPUs while the host has fewer available physical cores; those vCPUs then compete for scheduling time. Assigning more virtual CPUs than physical cores can improve utilization for workloads with idle periods, but can increase contention for CPU-heavy workloads.

### Understand the isolation and overhead tradeoff

Hardware virtualization lets a guest run many ordinary instructions directly on the processor while privileged operations remain controlled. Device access can use emulation, paravirtualized interfaces, or direct assignment with an IOMMU. Each has different performance and isolation properties. Direct assignment can reduce device overhead but makes migration and sharing more complex.

Memory overcommit lets a host promise more guest memory than is currently backed by distinct physical pages, relying on the fact that not every guest touches all its allocation. If guests collectively touch their full working sets, the host must reclaim, swap, balloon, or terminate work. A guest may also swap internally, so nested memory pressure can produce poor performance even when neither layer appears obviously exhausted alone.

### Debug the right layer

When a guest is slow, separate guest scheduling and memory pressure from host contention and storage latency. Compare time reported inside the guest with host metrics; a virtual CPU can appear busy or delayed because the host has not scheduled it promptly. Inspect whether a virtual disk is backed by a file, a network store, or local block storage, and understand where caching and flushes occur.

A VM boundary is stronger than a container boundary in many common deployments because the guest has a separate kernel, but configuration still matters. Device passthrough, management interfaces, shared folders, and hypervisor vulnerabilities cross that boundary. Apply updates and limit management access just as carefully as for the guest itself.

### Compare emulation, virtualization, and containers

Emulation reproduces a different instruction set or device model in software, which can run software built for another architecture at additional cost. Virtualization usually runs a guest with the same supported processor architecture while isolating privileged state through hardware support. Containers isolate groups of processes while sharing the host kernel. These approaches solve overlapping but different compatibility and isolation problems.

A VM is useful when a workload needs a separate kernel, a legacy operating system, or a stronger tenancy boundary. A container can start quickly and share host resources efficiently when kernel compatibility is acceptable. Emulation is useful for cross-architecture development or compatibility but may not match native performance. Many systems combine them: containers run inside VMs to add a boundary while preserving deployment packaging.

### Think about migration and timekeeping

Live migration moves a running guest between hosts by copying memory and coordinating device and CPU state. The guest may pause briefly, and migration depends on compatible processor features, storage access, and network configuration. A large dirty working set can be difficult to copy faster than the guest modifies it. Migration is an operational feature with prerequisites, not an automatic property of every virtual machine.

Time inside a guest is also mediated. The hypervisor provides clock sources and timer behavior while scheduling virtual CPUs. CPU oversubscription or host pause can affect observed timing. Distributed applications should use appropriate monotonic clocks for elapsed time and account for clock synchronization across machines; a guest wall clock is not a perfect physical clock.

### Avoid accidental oversubscription

If a host has 16 physical cores and runs several guests each configured with 16 virtual CPUs, the total configured vCPU count may greatly exceed available execution capacity. This is not necessarily wrong if workloads are mostly idle, but simultaneous CPU bursts create scheduling contention. Measure host run queues, guest steal time where available, and application latency. Adding virtual CPUs to an already contended guest can increase coordination cost without increasing delivered CPU.

Memory assignment has a similar tradeoff. Reserving or pinning guest memory can improve predictability but reduces flexibility for other guests. Ballooning and overcommit allow the host to reclaim some memory, but guest and host reclamation can interact. Set expectations for each workload class and leave room for host services and migration overhead.

## Practice

**Scenario:** A company runs services with different operating-system requirements on one physical host while keeping their kernels isolated.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Configured vCPU counts describe allocation policy, not a guarantee that every guest can run simultaneously. A hardware-like interface including CPU execution, memory, and device access.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What does the hypervisor virtualize for a guest?**
>
> A hardware-like interface including CPU execution, memory, and device access.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Can configured vCPUs exceed physical cores?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Yes. Overcommit is possible, but competing guests may wait for host CPU time.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Virtual machine:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/)
- [Linux namespaces manual](https://man7.org/linux/man-pages/man7/namespaces.7.html)
- [Linux cgroup v2 documentation](https://docs.kernel.org/admin-guide/cgroup-v2.html)
- [Docker storage drivers](https://docs.docker.com/engine/storage/drivers/)
- [Track overview](../README.md)

## Next

Continue with [next lesson](../01-containers-from-the-inside-namespaces/README.md).

# Supplementary Study Notes

## Place the isolation boundary deliberately

A hypervisor virtualizes hardware resources so a guest operating system can run with its own kernel and device view. A container runtime configures ordinary host processes with separate namespaces, a filesystem root, capabilities, and resource controls while sharing the host kernel. A VM can run a different guest kernel, which may be required for compatibility or a stronger tenant boundary; a container usually has lower startup and packaging overhead.

These are layers that can be combined. A cloud provider may place each customer in a VM, while that customer runs containers inside it. When choosing, name the threat model, who patches the kernel, which operating systems are needed, and what performance or density matters. "Container" and "VM" alone do not describe the network policy, storage persistence, or resource limits that the application receives.

## Supplementary case: the same service in a VM and container

A VM image can include a guest kernel, init system, libraries, and application. It provides a familiar operating-system boundary and can run a kernel different from the host's, but consumes memory for guest services and has a boot lifecycle. A container image usually packages user-space files and metadata, then starts an ordinary host-kernel process in configured namespaces and cgroups. It can be denser and start quickly, but depends on kernel compatibility and shares the host kernel attack surface.

Cloud deployments commonly combine them: a provider runs a VM for tenant isolation, and the tenant runs containers inside it for service packaging. This layering shows that "VM versus container" is often not a mutually exclusive architecture choice. The important questions are which party controls the kernel, which boundary is trusted, how updates are applied, and where persistent data lives.

Virtual CPU overcommit and memory ballooning are examples of host-level policies. They can improve utilization while creating contention when many guests peak together. A benchmark in an idle guest does not represent behavior under host contention.

## Cheat Sheet

> [!cheatsheet]
> Virtual Machines and Hypervisors — Master Cheat Sheet
>
> ### Core terms
> - A VM runs a guest OS on virtualized hardware managed by a hypervisor
>
> ### Rule to remember
> A VM runs a guest OS on virtualized hardware managed by a hypervisor.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
