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
