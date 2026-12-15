# Build a Container by Hand

A minimal container can be understood by assembling a filesystem root, changing process views, applying limits, and starting a process.

<!-- hero: program -->

**Track 06: Virtualization and Containers · Lecture 43 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** A container runtime composes kernel features into a carefully managed launch protocol..
> - **Useful model:** The sequence is a conceptual checklist; a real runtime coordinates kernel APIs, errors, cleanup, and security policy.
> - **Main risk:** Build from the isolation layers in a defined order, and treat every setup failure as fatal before executing the workload.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** A container runtime composes kernel features into a carefully managed launch protocol.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/06-virtualization-and-containers/05-build-a-container-by-hand.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **A container runtime composes kernel features into a carefully managed launch protocol..** At a high level, a runtime prepares a root filesystem, creates namespaces, configures cgroups, applies credentials and security policy, then executes the requested program.

## A concrete situation

A minimal container can be understood by assembling a filesystem root, changing process views, applying limits, and starting a process. At a high level, a runtime prepares a root filesystem, creates namespaces, configures cgroups, applies credentials and security policy, then executes the requested program. Linux primitives such as clone/unshare, mount, pivot_root, and execve are powerful and easy to misuse. Production runtimes also handle cleanup, signals, descriptors, and races.

```mermaid
flowchart TD
  A[Prepare root filesystem] --> B[Create namespaces and limits] --> C[Apply credentials and policy] --> D[Execute workload]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const steps = ["prepare rootfs", "create namespaces", "set cgroup limits", "drop privileges", "exec program"];
steps.forEach((step, index) => console.log(`${index + 1}. ${step}`));
```

Verified output:

```text
1. prepare rootfs
2. create namespaces
3. set cgroup limits
4. drop privileges
5. exec program
```

Linux primitives such as clone/unshare, mount, pivot_root, and execve are powerful and easy to misuse. Production runtimes also handle cleanup, signals, descriptors, and races.

> [!model]
> The sequence is a conceptual checklist; a real runtime coordinates kernel APIs, errors, cleanup, and security policy.

> [!pitfall]
> **Common mistake:** A short shell demo is not a safe replacement for a maintained container runtime. Build from the isolation layers in a defined order, and treat every setup failure as fatal before executing the workload.

## Applied design notes

### Treat launch as a transaction with cleanup

A runtime launch can be viewed as ordered setup stages: prepare the root filesystem; create namespace views; attach the process to resource controls; configure mounts and networking; set credentials and security policy; close unintended file descriptors; then execute the requested program. Every step can fail. If mount setup fails after a cgroup is created, cleanup should remove the partial state and report the failure rather than starting a less-isolated process.

The transition into a container must consider PID 1 behavior too. It may need to forward signals, reap child processes, and return an appropriate exit status. A container runtime handles these lifecycle details along with races around process creation, namespace ownership, and mount cleanup. A hand-built experiment should run in a disposable VM or safe environment and use narrow privileges. Its purpose is to understand the kernel primitives and their interactions, not to replace a maintained runtime. Document exactly which isolation and cleanup features the toy implementation omits.

## Assemble the pieces in a controlled sequence

A minimal container-like launcher begins with a child process and applies isolation and resource policy before executing the target program. Depending on the platform, this can involve namespaces, a filesystem root or mount view, user and group identity, capability restrictions, a system-call filter, and control-group placement. The order matters: the launcher must keep a handle to the child, configure its environment, and avoid exposing intermediate privileged state to untrusted code.

Changing a process root is not sufficient by itself if the process retains descriptors that refer to files outside that root. Likewise, entering a PID namespace does not retroactively move the caller into it; a child is typically needed. Mounting a private filesystem view requires correct propagation settings, and creating a network namespace without configuring interfaces may leave the process with no useful connectivity. Each isolation step has preconditions and cleanup obligations.

### Make failure cleanup reliable

If setup fails halfway, unmount temporary filesystems, release namespace and cgroup resources, close descriptors, and reap the child. A parent launcher should handle signals and forward shutdown appropriately. If the child exits, record its status and remove transient resources. Leaked mounts or cgroups can accumulate across repeated launches even when each container process appears to have stopped.

Do not treat a hand-built launcher as production-ready simply because it creates namespaces. A production runtime also handles image verification, storage layering, cgroup versions, seccomp policy, capabilities, networking, logging, lifecycle races, and security updates. The exercise teaches how mechanisms compose and where trust assumptions live; it does not replace the runtime's hardened lifecycle management.

### Validate isolation with adversarial checks

Test both expected access and forbidden access. Confirm the process sees only intended mounts and process IDs, cannot write a read-only path, cannot exceed its memory policy, and receives only required network access. Attempt to open a sensitive host file and verify failure. Then test that ordinary workloads still function, since an over-restrictive policy can break legitimate DNS, temporary-file, or signal behavior.

Capture the effective configuration from the running process and compare it with the intended policy. Configuration files describe a request to the runtime; the live process state is what determines the boundary. Repeat the checks after changing the base image, runtime, host kernel, or deployment settings.

### Build incrementally and inspect each mechanism

Start the launcher with a plain child process and reliable wait/exit handling. Add a private mount view and verify it. Then add PID or network isolation, identity mapping, resource limits, and syscall restrictions one at a time. After each step, inspect the live state and run a simple positive and negative test. This makes it clear which mechanism caused a behavior change and keeps failures debuggable.

Do not run an untrusted command while the launcher still holds unnecessary host privilege. Prepare resources, drop identity and capabilities as intended, then execute. Ensure the child cannot inherit sensitive descriptors, environment variables, or a working directory that exposes host data. Close-on-exec flags and an explicit environment allowlist can help enforce this boundary.

### Compare with an established runtime

After the experiment works, compare its process tree, mounts, cgroup placement, capabilities, and network with a standard runtime configuration. The differences reveal operational features the hand-built program omitted, such as signal forwarding, log handling, image unpacking, health checks, seccomp defaults, or cleanup after daemon restart.

The educational value is in seeing that a container is composed from kernel primitives. A production runtime packages those primitives with lifecycle management, compatibility handling, and security defaults. The comparison helps decide whether a missing feature is incidental or a critical production guarantee.

### Keep the launcher small enough to audit

A launcher is privileged code, so a smaller surface is easier to review. Validate arguments before changing process state, use fixed paths or carefully validated configuration, and avoid invoking a shell to construct commands from untrusted strings. Check return values at every system boundary and log failures without leaking secrets. Drop privilege as soon as setup no longer requires it.

The child should receive a deliberate environment, working directory, standard streams, and signal policy. Avoid inheriting unrelated descriptors or host credentials. On exit, propagate the child's status in a predictable way so supervisors can detect failure and apply restart policy rather than treating every termination as success.

## Practice

**Scenario:** A minimal container can be understood by assembling a filesystem root, changing process views, applying limits, and starting a process.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The sequence is a conceptual checklist; a real runtime coordinates kernel APIs, errors, cleanup, and security policy. Partially created namespaces, mounts, cgroups, or processes can leak resources or leave unsafe state.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why must a runtime handle cleanup after setup fails?**
>
> Partially created namespaces, mounts, cgroups, or processes can leak resources or leave unsafe state.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What is the final step after configuring the process environment?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Execute the requested program with the intended credentials and restrictions.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Root filesystem:** the central state or rule being studied here.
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

## Treat setup as a transaction

A minimal runtime must establish several pieces of state before launching the workload: create the namespaces, prepare the root filesystem and mounts, attach the process to cgroups, drop capabilities or change credentials, apply the syscall policy, then execute the program. The order matters. For example, moving a process into the intended cgroup after it has already forked can leave children outside the resource boundary.

Setup can fail halfway through. Track each acquired resource and unwind it in reverse order: terminate and reap a helper, unmount temporary paths, remove cgroup entries, close descriptors, and delete scratch state. Fail closed if a security-critical step cannot be applied; silently running with weaker isolation violates the runtime's contract. A useful implementation test injects a failure after every setup stage and verifies that no process, mount, or cgroup is left behind. This is the same discipline used for transaction rollback and structured resource cleanup.

## Supplementary case: lifecycle and cleanup

A runtime must preserve the intended boundary from setup through exit. It prepares filesystem mounts, creates namespaces, moves the process into cgroups, configures credentials and policy, then executes the target program. If a later stage fails, it must close file descriptors, unmount partial state, remove cgroup entries, and reap any helper process. Starting with weaker isolation after a setup error would turn a fail-closed design into a privilege bug.

After exec, the runtime still owns lifecycle work: collect the process status, forward termination signals, enforce timeouts, and clean up descendants according to the chosen process namespace and cgroup policy. A PID 1 process may need to reap orphaned children. A container that is "running" but ignores SIGTERM can delay deployment shutdown until a forced kill.

A safe learning experiment should run in a disposable VM with no sensitive mounts. Begin by inspecting the primitives a maintained runtime uses, then test one isolation layer at a time. Do not execute hand-written namespace or mount commands with broad privileges on a production host.

## Cheat Sheet

> [!cheatsheet]
> Build a Container by Hand — Master Cheat Sheet
>
> ### Core terms
> - A container runtime composes kernel features into a carefully managed launch protocol
>
> ### Rule to remember
> A container runtime composes kernel features into a carefully managed launch protocol.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next track: OS Interview Prep and Capstone](../../07-os-interview-prep-and-capstone/README.md).
