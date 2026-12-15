# Isolation, Sandboxing and Security Boundaries

A containerized service processes untrusted input, so resource and privilege boundaries must be reviewed as part of its threat model.

<!-- hero: program -->

**Track 06: Virtualization and Containers · Lecture 42 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Container security comes from layered controls and a clear threat model..
> - **Useful model:** The set illustrates allowlisting; actual seccomp rules operate on system-call numbers and arguments and require careful platform-specific configuration.
> - **Main risk:** Use least privilege: grant only the devices, mounts, capabilities, network paths, and syscalls the workload needs.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Container security comes from layered controls and a clear threat model.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/06-virtualization-and-containers/04-isolation-sandboxing-and-security-boundaries.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Container security comes from layered controls and a clear threat model..** Isolation is layered: namespaces limit visible resources, cgroups limit consumption, capabilities reduce privileged operations, seccomp filters system calls, and mandatory access control can constrain interactions.

## A concrete situation

A containerized service processes untrusted input, so resource and privilege boundaries must be reviewed as part of its threat model. Isolation is layered: namespaces limit visible resources, cgroups limit consumption, capabilities reduce privileged operations, seccomp filters system calls, and mandatory access control can constrain interactions. Rootless operation and read-only filesystems can reduce impact. A container shares the host kernel, so kernel vulnerabilities can cross the boundary.

```mermaid
flowchart TD
  A[Threat model] --> B[Namespaces and cgroups] --> C[Capabilities and syscall filter] --> D[Kernel remains shared]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const allowed = new Set(["read", "write", "exit"]);
const requested = ["read", "mount"];
console.log("denied calls:", requested.filter(call => !allowed.has(call)).join(", "));
```

Verified output:

```text
denied calls: moun
```

Rootless operation and read-only filesystems can reduce impact. A container shares the host kernel, so kernel vulnerabilities can cross the boundary.

> [!model]
> The set illustrates allowlisting; actual seccomp rules operate on system-call numbers and arguments and require careful platform-specific configuration.

> [!pitfall]
> **Common mistake:** “Runs in a container” is not a security proof. The threat model must include the runtime, kernel, mounted files, capabilities, and network policy. Use least privilege: grant only the devices, mounts, capabilities, network paths, and syscalls the workload needs.

## Applied design notes

### Build a threat model before choosing controls

Start by identifying what code is untrusted, what data it can reach, and what happens if the process is compromised. Namespaces reduce visibility; cgroups limit resource use; Linux capabilities divide privileged operations; seccomp can restrict system calls; an LSM policy can constrain access to files and processes. Read-only mounts, dropped capabilities, unprivileged user mappings, and a small syscall surface reduce opportunities for abuse.

These controls complement one another. A read-only root filesystem does not stop network exfiltration if the process has network access. A memory limit does not prevent a kernel exploit. A narrow seccomp profile can break legitimate runtime behavior if its syscall needs are not measured. The host kernel and container runtime remain part of the trusted computing base. Keep secrets out of image layers, limit mounts, avoid exposing the runtime socket, patch the host, and test the deployed policy with the real workload. Security depends on the combination and configuration, not the presence of a container label.

## Practice

**Scenario:** A containerized service processes untrusted input, so resource and privilege boundaries must be reviewed as part of its threat model.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The set illustrates allowlisting; actual seccomp rules operate on system-call numbers and arguments and require careful platform-specific configuration. A kernel vulnerability may let code escape its namespace restrictions and affect the host or other workloads.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why does sharing the host kernel affect container security?**
>
> A kernel vulnerability may let code escape its namespace restrictions and affect the host or other workloads.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What does least privilege mean here?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Give the service only the permissions and resources required for its job.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Threat model:** the central state or rule being studied here.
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

Continue with [next lesson](../05-build-a-container-by-hand/README.md).

# Supplementary Study Notes

## Review the paths out of a sandbox

Start a container threat review by listing privileges and host resources it can reach. A privileged process with broad capabilities, host device access, a writable host mount, or access to the container runtime socket may cross the intended boundary. Reduce capabilities, run under a non-root identity, make the root filesystem read-only where practical, restrict devices and mounts, and apply seccomp or LSM policy for the workload.

Each control narrows a different path. A read-only root does not prevent access to a writable host volume. A user namespace can map container root to an unprivileged host identity, but configuration and kernel behavior matter. Resource limits reduce denial-of-service impact but do not fix an escape vulnerability. Combine controls with timely host-kernel patching and least-privilege credentials, then test the exact runtime configuration used in production rather than relying on defaults from a development machine.

## Supplementary case: the host boundary remains critical

A container that runs as root, has broad capabilities, mounts the host filesystem, and can access the runtime socket may have a path to host-level control. Dropping Linux capabilities, running as a non-root identity, using a read-only root, limiting devices and mounts, and applying seccomp or LSM policy each remove some routes. The effect depends on configuration and the kernel version.

A syscall allowlist can reduce exposure but must include the program's real needs. Generate or validate it under representative startup, shutdown, error, and update paths; an overly narrow profile may fail only during rare maintenance behavior. Keep secrets outside image layers because deleting them later does not remove bytes from an earlier layer. Restrict network egress when the threat model calls for it, and do not mount the Docker or containerd control socket into an untrusted workload.

Security review should identify assets, adversaries, allowed actions, and containment assumptions. A container is one mechanism in that design, not a proof that the process is harmless.

## Cheat Sheet

> [!cheatsheet]
> Isolation, Sandboxing and Security Boundaries — Master Cheat Sheet
>
> ### Core terms
> - Container security comes from layered controls and a clear threat model
>
> ### Rule to remember
> Container security comes from layered controls and a clear threat model.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
