# Control Groups and Resource Limits

One noisy tenant can consume all CPU or memory unless the host accounts for and limits resource use.

<!-- hero: program -->

**Track 06: Virtualization and Containers · Lecture 40 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Namespaces shape visibility.
> - **Useful model:** This simple ratio models one common quota representation; actual cgroup settings and enforcement are OS-version-specific.
> - **Main risk:** Observe usage and throttling together. A low limit can protect neighbors while increasing the limited workload’s latency.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  cgroups account for and limit resource consumption.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/06-virtualization-and-containers/02-control-groups-and-resource-limits.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Namespaces shape visibility.** Control groups (cgroups) organize processes into hierarchical groups and account for or constrain resources such as CPU, memory, and I/O.

## A concrete situation

One noisy tenant can consume all CPU or memory unless the host accounts for and limits resource use. Control groups (cgroups) organize processes into hierarchical groups and account for or constrain resources such as CPU, memory, and I/O. CPU quotas limit long-term CPU time; memory limits can trigger reclaim or an out-of-memory event. Limits are policy controls, not reservations, and cgroup versions expose different interfaces.

```mermaid
flowchart TD
  A[Process group] --> B[CPU quota and accounting]
  A --> C[Memory limit and accounting]
  A --> D[I/O controller policy]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const quotaMs = 500;
const periodMs = 1000;
console.log("CPU quota in core equivalents:", quotaMs / periodMs);
```

Verified output:

```text
CPU quota in core equivalents: 0.5
```

CPU quotas limit long-term CPU time; memory limits can trigger reclaim or an out-of-memory event. Limits are policy controls, not reservations, and cgroup versions expose different interfaces.

> [!model]
> This simple ratio models one common quota representation; actual cgroup settings and enforcement are OS-version-specific.

> [!pitfall]
> **Common mistake:** A CPU quota such as 1 CPU is a bandwidth ceiling over time, not necessarily a dedicated core pinned to that workload. Observe usage and throttling together. A low limit can protect neighbors while increasing the limited workload’s latency.

## Applied design notes

### Interpret a CPU quota correctly

A quota of 50,000 microseconds in a 100,000 microsecond period represents half a CPU of long-term execution budget for the cgroup. It does not pin the group to half of a physical core or guarantee that it receives that capacity at every instant. A workload can use the budget quickly and then be throttled until the next period, which creates latency spikes even when average CPU use looks moderate.

Memory limits behave differently from CPU quotas. When a cgroup approaches its limit, the kernel can reclaim cache or anonymous pages; if it cannot satisfy demand, allocation may fail or an OOM policy may kill a process. Monitor usage, throttling, pressure stalls, and OOM events together. Cgroup v2 exposes a unified hierarchy with controller files; deployment systems usually manage those files for applications. Limits should reflect a workload's peak and recovery needs, not just its average. A limit is an isolation policy and can itself cause failure if set below normal burst demand.

## Read a limit as a policy, not as extra capacity

Control groups group processes so the kernel can account for and control resources such as CPU time, memory, and I/O. A CPU quota typically limits how much CPU time a group may consume over a period; it does not reserve that amount exclusively. If a process reaches its quota early, it may be throttled until the period resets. CPU shares or weights instead influence distribution under contention, so an idle machine can allow a group to use more than its relative weight suggests.

Memory limits have different failure behavior. The kernel may reclaim cache, invoke an out-of-memory policy, or kill a process when usage reaches a limit, depending on configuration. A brief spike can therefore produce a hard failure even when average usage seems modest. Observe current usage, limit, reclaim events, throttling, and OOM records together; a dashboard that shows only host-wide free memory can hide a container-specific limit.

### Capacity planning across replicas

Suppose a service has a 512 MiB limit and normally uses 300 MiB. A burst that adds 80 MiB per worker across four workers adds 320 MiB and can push the group over its limit. Planning only from one worker's average misses the aggregate. Account for runtime overhead, page cache, native allocations, temporary buffers, and rolling-deployment overlap where old and new replicas may run together.

CPU limits also influence latency. A request can be delayed by quota throttling even when it performs little total CPU work if bursts exhaust the period's allowance. Measure throttled time and request latency, then compare with the scheduler and quota configuration. Increasing the quota may help, but if the host is oversubscribed it may simply move contention to another layer.

### Use limits to contain overload

Limits can prevent one workload from consuming the entire host, but they do not create backpressure by themselves. An application should also bound queues, cap concurrency, and shed or reject work when it cannot meet its service objective. Otherwise, throttling can increase queue depth and memory retention until the process fails.

Set requests and limits from observed peak behavior and acceptable contention, then test under realistic bursts. Include startup, cache warmup, garbage collection, batch jobs, and shutdown in the measurement. Revisit limits when the workload or replica count changes rather than assuming a previously safe value remains safe indefinitely.

### Interpret requests, limits, and scheduling together

Orchestrators often use a resource request for placement decisions and a limit for enforcement. A request is not always a reservation of dedicated physical resources; it tells the scheduler what the workload expects and can influence relative CPU weight. A limit caps or constrains consumption. If requests are much lower than real peaks, a host can be packed too tightly. If limits are too restrictive, throttling or OOM events may occur even when the service's total cluster allocation appears ample.

CPU quota periods affect bursts. A task can use its allowed CPU rapidly, then wait until the next period even if the request arriving just afterward is small. Longer periods can allow longer bursts but may also create longer throttling intervals. The exact controls vary by cgroup version and orchestrator; inspect effective settings rather than relying only on a deployment manifest.

### Plan memory headroom around lifecycle events

Startup can temporarily use more memory than steady state while loading code, building caches, or running migrations. A rolling update can overlap old and new replicas, increasing cluster demand. Shutdown hooks may retain buffers while draining work. Capacity planning should model these phases and account for sidecars and agents charged to the same group.

Observe memory at a useful cadence and capture peak usage, not just a daily average. A brief spike can trigger an OOM kill that disappears before a coarse dashboard sample. Use event logs and kernel or orchestrator counters to find the actual limit breach and affected process, then verify whether the workload can degrade gracefully or needs more headroom.

### Diagnose throttling versus saturation

CPU throttling means the group reached its configured quota; saturation means runnable work competed for the CPU. Both can increase latency, but their remedies differ. Check throttled periods and time, host CPU pressure, run queue, and application-level work. A generous quota cannot fix a single-threaded bottleneck, while more replicas can worsen host contention if capacity is already saturated.

Memory pressure metrics should be read with reclaim and fault activity. A group may be near its limit but stable if its working set is resident; a lower usage can still be problematic if rapid reclaim repeatedly evicts hot pages. Correlate limit headroom with major faults, reclaim stalls, and latency to understand performance rather than using one threshold alone.

## Practice

**Scenario:** One noisy tenant can consume all CPU or memory unless the host accounts for and limits resource use.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This simple ratio models one common quota representation; actual cgroup settings and enforcement are OS-version-specific. To account for and constrain memory charged to a group, potentially invoking reclaim or an OOM action when exceeded.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What is the purpose of a memory cgroup limit?**
>
> To account for and constrain memory charged to a group, potentially invoking reclaim or an OOM action when exceeded.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Does a CPU quota reserve CPU time?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. No. It caps allowed use over a period; it does not guarantee the workload will receive that amount.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **cgroup:** the central state or rule being studied here.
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

## Distinguish a limit from a reservation

A CPU quota caps how much CPU time a cgroup may consume over a configured period; it does not reserve that amount of a particular core. A group can be throttled after using its quota even while another CPU is idle, depending on the configured period and hierarchy. A CPU weight or share usually controls relative allocation under contention rather than imposing a hard ceiling. Memory limits have different behavior: reclaim may happen first, followed by allocation failure or an OOM action if pressure continues.

When a container becomes slow, inspect its CPU throttling counters, memory events, and pressure alongside request latency. Increasing worker count does not raise a hard CPU quota and can make it expire sooner. Increasing memory limits can protect the process but reduce capacity left for neighboring workloads. Resource settings should reflect measured peak demand, acceptable tail latency, and the host's total budget; include the parent cgroup because hierarchical limits can constrain a child even when its own limit appears generous.

## Supplementary case: quota-induced latency

A service receives a burst of CPU work and consumes a 50 ms quota early in a 100 ms period. It may then be throttled until the next period even though host CPUs are idle, because its cgroup has exhausted its configured budget. Requests queued behind that work see a latency spike. Raising the quota can reduce throttling but may let one tenant consume more shared capacity; adding workers can make the quota exhaust sooner without increasing total CPU budget.

Memory cgroups account for charged pages and apply limits hierarchically. A child limit cannot override a tighter parent limit. If a process is OOM-killed, inspect cgroup events and configured policy to distinguish it from a global host OOM. Limit files and controller behavior differ between cgroup v1 and v2; management tools often abstract these details.

Resource limits are guardrails, not capacity reservations. Use utilization, throttling, memory pressure, and latency together when tuning. Leave headroom for runtime memory, sidecars, page cache, and bursts, and load-test under the actual parent cgroup hierarchy.

## Cheat Sheet

> [!cheatsheet]
> Control Groups and Resource Limits — Master Cheat Sheet
>
> ### Core terms
> - Namespaces shape visibility
> - cgroups account for and limit resource consumption
>
> ### Rule to remember
> Namespaces shape visibility; cgroups account for and limit resource consumption.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../03-container-images-and-layered-file-systems/README.md).
