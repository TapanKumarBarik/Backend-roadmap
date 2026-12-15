# RAID and Storage Reliability

A service wants to keep data available when a drive fails, while balancing usable capacity, performance, and rebuild risk.

<!-- hero: program -->

**Track 05: Files, Disks and I/O · Lecture 37 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** State the failure model.
> - **Useful model:** Capacity arithmetic assumes equal-size drives and ignores formatting, spare devices, and implementation details.
> - **Main risk:** Redundancy helps tolerate specified device failures; backup protects recovery from a wider set of mistakes and disasters.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  combine redundancy with tested independent backups.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/05-files-disks-and-io/05-raid-and-storage-reliability.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **State the failure model.** RAID combines devices using striping, mirroring, and parity.

## A concrete situation

A service wants to keep data available when a drive fails, while balancing usable capacity, performance, and rebuild risk. RAID combines devices using striping, mirroring, and parity. RAID 0 improves parallel throughput but has no redundancy. RAID 1 mirrors data. RAID 5 distributes single parity and can survive one member failure; RAID 6 uses two parity sets. RAID is not a backup: accidental deletion, corruption, controller failure, and site loss need separate protection.

```mermaid
flowchart TD
  A[Stripe data] --> B[Add mirror or parity] --> C[State device failure tolerance] --> D[Keep independent backup]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const drives = 4, driveTB = 8;
console.log("RAID 0 usable TB:", drives * driveTB);
console.log("RAID 1 mirrored usable TB:", (drives / 2) * driveTB);
console.log("RAID 5 parity usable TB:", (drives - 1) * driveTB);
```

Verified output:

```text
RAID 0 usable TB: 32
RAID 1 mirrored usable TB: 16
RAID 5 parity usable TB: 24
```

RAID 0 improves parallel throughput but has no redundancy. RAID 1 mirrors data. RAID 5 distributes single parity and can survive one member failure; RAID 6 uses two parity sets. RAID is not a backup: accidental deletion, corruption, controller failure, and site loss need separate protection.

> [!model]
> Capacity arithmetic assumes equal-size drives and ignores formatting, spare devices, and implementation details.

> [!pitfall]
> **Common mistake:** A redundant array can still lose data during rebuild or from correlated failures. Reliability claims require a failure model. Redundancy helps tolerate specified device failures; backup protects recovery from a wider set of mistakes and disasters.

## Applied design notes

### Evaluate a RAID against a failure model

RAID 0 stripes data across drives and can improve throughput and capacity, but failure of any member loses the array. RAID 1 mirrors data; usable space is roughly half for a two-way mirror, and reads may be served from either copy. RAID 5 distributes one parity block per stripe and can tolerate one member failure; RAID 6 carries enough parity for two failures. RAID 10 mirrors pairs and stripes across them, giving good random I/O at the cost of half the raw capacity.

Parity is not free: small writes may require reading old data and parity before writing updated values, unless the system can combine writes. Rebuild reads surviving members and writes replacement data, increasing load while the array is vulnerable. Correlated failures, controller bugs, silent corruption, theft, accidental deletion, and ransomware exceed a simple "one disk failed" model. Redundant arrays support availability under a specified device fault; independent versioned backups and restore drills support recovery from broader incidents. State both goals separately.

## Practice

**Scenario:** A service wants to keep data available when a drive fails, while balancing usable capacity, performance, and rebuild risk.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Capacity arithmetic assumes equal-size drives and ignores formatting, spare devices, and implementation details. RAID does not preserve an independent historical copy and can replicate deletion or corruption.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why is RAID not a backup?**
>
> RAID does not preserve an independent historical copy and can replicate deletion or corruption.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What failure count does single-parity RAID 5 tolerate?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. One drive failure at a time, subject to the array’s design and healthy rebuild assumptions.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Striping:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/)
- [Track overview](../README.md)

## Next

Continue with [next track: Virtualization and Containers](../../06-virtualization-and-containers/README.md).

# Supplementary Study Notes

## Include rebuilds in the failure model

RAID can keep a volume available after some drive failures, but a degraded array has less redundancy and may run more slowly. Rebuilding reads surviving members and writes a replacement; during this period, another failure or an unreadable sector can exceed the layout's tolerance. Correlated failures, controller faults, accidental deletion, ransomware, and site loss are outside the simple count of failed drives.

For four equal-size drives, RAID 5 has nominal capacity of three drives and can tolerate one member failure; RAID 6 has capacity of two drives and can tolerate two. These statements assume a specific implementation and do not promise that every rebuild will succeed. Keep independent backups, test restoration, monitor array health, and rehearse replacement procedures. Capacity planning should include filesystem overhead and a rebuild window, not just the advertised raw terabytes.

## Supplementary case: capacity is not availability

With four equal 8 TB drives, RAID 0 presents about 32 TB before formatting; any single drive failure loses the striped set. A two-way mirror presents about 16 TB and tolerates one member failure in each mirror pair, but two failures in the same pair can lose data. RAID 5 presents roughly 24 TB and tolerates one member failure; RAID 6 presents roughly 16 TB and can tolerate two, again subject to its implementation and correlated-failure assumptions. RAID 10 presents roughly 16 TB with mirrored pairs striped together.

Rebuild time depends on device size, workload, and controller policy. During rebuild, surviving devices are stressed and the array has less fault tolerance. Silent corruption or a mistaken delete can be mirrored or parity-protected perfectly. An independent backup should have separate credentials and a restore test; replication is often useful for availability but can replicate destructive writes.

Choose a layout from performance, capacity, failure tolerance, rebuild behavior, and cost. State the exact failure set you expect it to handle, then state the separate backup and recovery plan.

## Cheat Sheet

> [!cheatsheet]
> RAID and Storage Reliability — Master Cheat Sheet
>
> ### Core terms
> - State the failure model
> - combine redundancy with tested independent backups
>
> ### Rule to remember
> State the failure model; combine redundancy with tested independent backups.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
