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

## Turn an availability goal into a failure model

RAID combines drives to continue operating through selected device failures, but each layout tolerates a specific pattern. A mirror keeps duplicate copies; striping distributes blocks and improves parallel access but has no redundancy by itself; parity stores enough information to reconstruct within its stated failure limit. Capacity depends on drive count and layout, while usable performance depends on controller behavior, workload, and rebuild state.

Consider a two-way mirror: it can continue after one member fails, but the surviving copy becomes a single point of failure until repair. If another member fails before the mirror is rebuilt, data can be lost. With parity layouts, a rebuild reads many surviving blocks and writes replacements; the array is more exposed during this interval. A nominal “tolerates one drive failure” statement does not express the probability of correlated failures, latent unreadable sectors, controller faults, or operator mistakes.

### Backups solve a different problem

RAID keeps a service available through some hardware faults. It usually mirrors deletion, ransomware changes, filesystem corruption, and accidental overwrites to every member. A backup keeps a recoverable point in time, ideally in a separate failure domain with retention and access controls. Replication can also copy corruption quickly, so replication is not automatically a backup.

Test restores, not only backup jobs. A useful recovery plan records how to locate the backup, verify its integrity, restore data, and resume service within the required recovery time. Recovery point objective describes how much recent data loss is acceptable; recovery time objective describes how long restoration can take. These goals shape snapshot frequency, log retention, spare capacity, and operational rehearsal.

### Treat rebuilds and monitoring as operations

Track member health, parity checks, rebuild progress, controller alerts, and backup restore results. Replace failed components through a documented procedure and confirm that the replacement has the intended capacity and identity. A rebuild can reduce performance and stress remaining devices, so capacity planning should include maintenance windows and spare space.

For databases, storage reliability also depends on write ordering and flush semantics. A drive that claims completion before data is protected can undermine the application's durability assumptions. Use supported controllers and device settings, verify the filesystem and database's documented guarantees, and test failure recovery. Redundancy without a tested restore path leaves the most important failure cases unanswered.

### Calculate availability across layers

A storage service depends on more than drive survival: controller, power, cabling, filesystem, host, network, and software all contribute failure modes. Redundancy at one layer cannot compensate for a single point of failure above it. A mirrored pair behind one failed controller may be unavailable even though both drives are intact. Map dependencies and identify which failures the design can tolerate.

If two independent components each have availability `a`, a serial dependency that requires both has availability approximately `a²`; a redundant parallel pair has availability `1-(1-a)²` under the strong assumption that failures are independent. Real failures are often correlated, so environmental separation and common-cause analysis matter. This simple model is a starting point, not a service-level guarantee.

### Rehearse recovery with measured time

A backup is useful only if it can be restored within the required time and with acceptable data loss. Rehearse restoring representative data, validating checksums, rebuilding indexes, and directing traffic to the recovered service. Measure the full process, including access approvals and dependency startup. A restore that takes longer than the business can tolerate does not meet the recovery objective.

Keep at least one recovery copy protected from the credentials used by the production service where practical. Otherwise, an attacker who can delete production data may delete online backups too. Test that retention policies preserve older known-good states and that incident responders can access recovery credentials securely.

### Validate data, not just device status

Checksums can detect accidental corruption when data is read or scrubbed; redundancy can sometimes reconstruct a damaged block if another valid copy or enough parity remains. Silent corruption is harder than a drive that clearly disappears because the system may return bytes that look plausible. End-to-end checksums stored independently from the data help verify content through the stack.

Scrubbing reads stored data and checks redundancy proactively, but it consumes I/O and may affect workload latency. Schedule and monitor it according to capacity and service requirements. A parity check that finds inconsistency may not always know which copy is correct, so data integrity mechanisms need a trustworthy checksum or replica-selection rule.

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

## Next

Continue with [next track: Virtualization and Containers](../../06-virtualization-and-containers/README.md).
