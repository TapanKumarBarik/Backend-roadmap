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

## Next

Continue with [next track: OS Interview Prep and Capstone](../../07-os-interview-prep-and-capstone/README.md).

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
