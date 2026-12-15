# Containers from the Inside: Namespaces

Two containers can both see a process numbered 1 and a file named /etc/hosts, yet those names can refer to different views.

<!-- hero: program -->

**Track 06: Virtualization and Containers · Lecture 39 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Containers isolate resource views while sharing the host kernel..
> - **Useful model:** This object model illustrates different names for different views; the Linux kernel enforces namespaces.
> - **Main risk:** Namespace isolation changes what a process can see or name; it does not create a new kernel.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Containers isolate resource views while sharing the host kernel.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/06-virtualization-and-containers/01-containers-from-the-inside-namespaces.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Containers isolate resource views while sharing the host kernel..** Linux namespaces provide separate views of selected system resources.

## A concrete situation

Two containers can both see a process numbered 1 and a file named /etc/hosts, yet those names can refer to different views. Linux namespaces provide separate views of selected system resources. PID namespaces isolate process identifiers, mount namespaces change visible mount trees, network namespaces isolate interfaces and routes, and user namespaces map identities. Containers still share the host kernel, so namespace boundaries are not separate kernels.

```mermaid
flowchart TD
  A[Container process] --> B[Namespace views] --> C[Shared host kernel] --> D[Host hardware]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const host = { pid: 4821, mount: "/srv/app" };
const containerView = { pid: 1, mount: "/" };
console.log("host pid:", host.pid, "container pid:", containerView.pid);
```

Verified output:

```text
host pid: 4821 container pid: 1
```

PID namespaces isolate process identifiers, mount namespaces change visible mount trees, network namespaces isolate interfaces and routes, and user namespaces map identities. Containers still share the host kernel, so namespace boundaries are not separate kernels.

> [!model]
> This object model illustrates different names for different views; the Linux kernel enforces namespaces.

> [!pitfall]
> **Common mistake:** A container is not automatically a complete security boundary; namespaces isolate views, while capabilities, seccomp, LSM policy, and kernel attack surface matter too. Namespace isolation changes what a process can see or name; it does not create a new kernel.

## Applied design notes

### Namespaces create views, not kernels

A task can have different PID identifiers at different namespace levels. Inside a PID namespace, the first process often sees itself as PID 1, while the host can identify the same task with another PID. Mount namespaces give a task its own mount table; network namespaces provide separate interfaces and routes; user namespaces map container identities to host identities. Namespace membership is inherited by children according to Linux rules, and creating a namespace requires specific privileges or user-namespace support.

A container's filesystem view also depends on mounts and a root filesystem setup; PID isolation alone does not hide host files. Namespaces cooperate with capabilities, seccomp, Linux security modules, and cgroups. A process that appears to be root inside a user namespace may map to an unprivileged host identity, but the exact mapping and permitted operations depend on configuration. Review each namespace type and the resources it isolates instead of assuming that "the container" is one indivisible mechanism.

## Map namespace isolation to what a process sees

Namespaces change the view of selected operating-system resources. A PID namespace gives processes a scoped process-number view; a mount namespace changes the visible mount tree; a network namespace provides its own network interfaces, routes, and related state. User namespaces can map identities between a container and the host. The process is still scheduled by the host kernel and uses that kernel's system-call implementation.

This explains both the lightweight startup of a container and its shared-kernel boundary. A container does not boot a private kernel merely because it has a filesystem image and an isolated PID tree. A host kernel bug reachable through an allowed system call can affect every container using that kernel. Conversely, namespaces are useful isolation tools when the workload does not require a distinct kernel and the host configures the boundary carefully.

### Namespace membership is per process

Namespace settings are associated with process membership, and child processes generally inherit the parent's namespaces unless explicitly moved or created differently. This is why inspecting only a container image does not tell you what a running process can see. Runtime configuration, mounts, capabilities, user mappings, and inherited descriptors also shape its effective view.

Mount propagation deserves particular care. A private mount tree prevents many mount changes from appearing elsewhere; shared propagation intentionally carries changes across related mount points. A privileged process with an unexpected shared mount can affect more of the host namespace than intended. Inspect the live mount table and runtime settings when a supposedly isolated path appears on the host.

### Diagnose namespace confusion

“The file exists in the container but not on the host” may simply mean the two processes see different mount namespaces. “The process ID differs” may be expected in a PID namespace, where a process has a namespace-local ID and a host-visible ID. Network connectivity also depends on the network namespace, virtual interfaces, routing, and firewall rules.

When debugging, record which process and namespace you inspected, then compare its mounts, process tree, identity mapping, and network interfaces with the host. Avoid relying on a shell launched by the runtime to represent every process: entrypoint wrappers can change identity or namespace-related state before the application starts.

### Namespaces compose with ordinary permissions

A namespace gives a process a different view; it does not automatically make every visible resource inaccessible or safe. File permissions, capabilities, system-call filters, cgroups, and mounts contribute separate controls. A process may see a path but lack permission to read it, or it may have access through an inherited file descriptor even though the path is hidden. Reason about both names and handles.

User namespaces make identity mapping especially important. A process can appear as UID 0 inside a user namespace while mapping to an unprivileged UID outside. File ownership on bind mounts must be interpreted through the mapping, and mismatched IDs can create confusing access failures. Do not infer host privilege from the container's displayed UID alone; inspect the effective mapping and capabilities.

### Networking follows the namespace boundary

A network namespace has its own interfaces and routing view, but connectivity requires configuring links, addresses, routes, DNS, and firewall behavior. A virtual Ethernet pair can connect the container namespace to a host bridge; a separate network plugin may configure overlays or policy. Diagnosing a failed connection therefore involves both the process's socket state and the path through host networking.

Check name resolution separately from routing and service reachability. A container can resolve a name but have no route, or reach an IP while using stale service discovery. Compare namespace-local routes and DNS configuration with host-level firewall or bridge state to locate the failing layer.

### Observe the process that actually runs

Container entrypoints often start as one process and then launch the application as another. If the wrapper does not replace itself or forward signals, the application may not receive termination promptly, and the runtime may report the wrapper's exit rather than the worker's status. Use an init process or correct signal forwarding when the workload creates child processes, and reap exited children to avoid zombies within the namespace.

Inspect PID 1 behavior inside the container: signal handling, child reaping, and shutdown grace periods. A namespace-local PID 1 can have special signal semantics on Linux. A process tree that looks simple in a host-level listing may contain wrappers and workers whose lifecycle needs explicit coordination.

## Practice

**Scenario:** Two containers can both see a process numbered 1 and a file named /etc/hosts, yet those names can refer to different views.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This object model illustrates different names for different views; the Linux kernel enforces namespaces. PID namespaces expose nested identifier views; the same task has identifiers in different namespace levels.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why can a container have PID 1 while its process has another host PID?**
>
> PID namespaces expose nested identifier views; the same task has identifiers in different namespace levels.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Which kernel does a conventional Linux container use?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. The host kernel.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Namespace:** the central state or rule being studied here.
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

# Supplementary Study Notes

## Read namespace identity in context

A process belongs to one namespace of each supported type, and namespaces can be nested. A process in a child PID namespace may see itself as PID 1 while the host reports a different PID. The child namespace's PID 1 has an init-like role: it adopts orphaned children, and its exit causes the namespace's remaining processes to be terminated. A container runtime must forward signals and reap children if the application does not do so.

Namespaces provide scoped views, not a complete security boundary. Mount and user namespace configuration affects which files and identities a process can access. Capabilities, seccomp, Linux security modules, device policy, and cgroups constrain different operations and resources. Inspect the effective configuration from both inside and outside the container when debugging a visibility or permission mismatch; the word "isolated" does not tell you which view or privilege was restricted.

## Supplementary case: inspect a process from two views

A process in a PID namespace may see its own identifier as 1 while the host sees a larger PID. The namespace PID 1 process has special lifecycle responsibilities: if it exits, the namespace's remaining processes are terminated. A small init process inside a container can reap orphaned children and forward signals from the runtime. These are process lifecycle concerns, separate from filesystem isolation.

A mount namespace gives a process a distinct mount table, but it does not automatically make every host path inaccessible. The runtime must construct a root filesystem and choose which host directories to bind-mount. A network namespace can isolate interfaces and routing, but published ports require host-side forwarding or another network path. User namespaces map IDs, which can reduce host privilege when configured correctly.

When debugging a container, compare the host and container views of PID, mounts, network interfaces, and user IDs. The difference reveals which namespace is active. Do not assume the whole machine is invisible just because one command shows a container-specific view.

## Cheat Sheet

> [!cheatsheet]
> Containers from the Inside: Namespaces — Master Cheat Sheet
>
> ### Core terms
> - Containers isolate resource views while sharing the host kernel
>
> ### Rule to remember
> Containers isolate resource views while sharing the host kernel.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../02-control-groups-and-resource-limits/README.md).
