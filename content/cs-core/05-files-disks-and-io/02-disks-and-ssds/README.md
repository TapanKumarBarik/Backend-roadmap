# Disks and SSDs

Storage latency and throughput differ from RAM, and the device’s internal behavior affects how reads and writes are served.

<!-- hero: program -->

**Track 05: Files, Disks and I/O · Lecture 34 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Measure the real device and workload.
> - **Useful model:** The sum treats every request as if the head starts at track 5; it is a toy metric, not a timing prediction.
> - **Main risk:** For disks, seek ordering changes mechanical movement. For SSDs, controller queues and flash management shape latency.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  storage latency depends on media and access pattern.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/05-files-disks-and-io/02-disks-and-ssds.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Measure the real device and workload.** Hard disks incur seek and rotational delay, so nearby requests can be cheaper to serve together.

## A concrete situation

Storage latency and throughput differ from RAM, and the device’s internal behavior affects how reads and writes are served. Hard disks incur seek and rotational delay, so nearby requests can be cheaper to serve together. SSDs use flash translation layers, erase blocks, wear leveling, and garbage collection; random access is faster than on a disk but writes and endurance still have costs. Queue depth and request size influence observed latency and throughput.

```mermaid
flowchart TD
  A[Issue storage request] --> B[OS block layer] --> C[Device queue] --> D[Disk or SSD controller]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const requests = [4, 100, 6];
const head = 5;
let position = head;
const distance = requests.reduce((sum, track) => {
  const movement = Math.abs(track - position);
  position = track;
  return sum + movement;
}, 0);
console.log("toy seek distance:", distance);
```

Verified output:

```text
toy seek distance: 191
```

SSDs use flash translation layers, erase blocks, wear leveling, and garbage collection; random access is faster than on a disk but writes and endurance still have costs. Queue depth and request size influence observed latency and throughput.

> [!model]
> The sum follows the request order from track 5 through 4, 100, and 6; it is a toy metric, not a timing prediction.

> [!pitfall]
> **Common mistake:** An SSD is not simply “RAM that keeps data.” It has persistent-media constraints and device-level translation. For disks, seek ordering changes mechanical movement. For SSDs, controller queues and flash management shape latency.

## Applied design notes

### Latency is a sum of layers

For a hard drive, access time can be approximated as seek time + rotational delay + transfer time + queueing. Sequential requests can amortize mechanical movement; scattered requests may pay seek and rotation repeatedly. Request schedulers may reorder operations to reduce movement, but strict sorting can delay an old request indefinitely, so fairness and deadlines matter too.

An SSD has no mechanical seek, but it still translates logical block addresses through a flash translation layer. Flash is erased in larger units than it is written, so garbage collection may copy still-live pages before erasing a block. Wear leveling spreads writes; over-provisioned space gives the controller room to operate. Queue depth can improve throughput until contention or latency rises. Benchmarks should report request size, read/write mix, queue depth, cache state, and tail percentiles. A single average hides occasional garbage collection or queue stalls that users feel as slow requests.

## Practice

**Scenario:** Storage latency and throughput differ from RAM, and the device’s internal behavior affects how reads and writes are served.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The sum treats every request as if the head starts at track 5; it is a toy metric, not a timing prediction. To reduce seek movement and improve throughput, while preserving acceptable fairness and latency.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why might an HDD scheduler reorder requests?**
>
> To reduce seek movement and improve throughput, while preserving acceptable fairness and latency.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why can SSD write latency vary even for the same request size?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Garbage collection, erase-block management, queueing, and flash translation can add work.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Seek:** the central state or rule being studied here.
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

Continue with [next lesson](../03-i-o-buffering-the-page-cache-and-fsync/README.md).

# Supplementary Study Notes

## Compare latency sources, not device labels

For a rotating disk, a random read can include seek movement and rotational delay before data transfer begins. A scheduler can reorder queued requests to reduce head movement, but strict nearest-first ordering may starve distant requests. An SSD has no moving head; its controller maps logical blocks to flash pages and erases larger units, so writes involve translation, garbage collection, and write amplification. The device may also parallelize requests across channels.

Sequential throughput alone does not describe an application's experience. Measure queue depth, request size, random versus sequential access, read/write mix, tail latency, and durability settings. A database that synchronizes every small transaction can be limited by durable write latency even on a high-throughput SSD. A batch job may benefit from larger sequential transfers. Compare devices under the actual workload and include filesystem and controller behavior rather than assuming the interface speed is the application's speed.

## Supplementary case: why request order matters

For the toy disk request sequence 4, 100, 6 starting at track 5, servicing in arrival order moves 1+96+94=191 tracks. A scheduler that reorders requests can reduce movement, but if it always chooses the nearest request, a far-away request may wait while nearer arrivals keep appearing. Real schedulers balance locality with latency and fairness. Track number is itself a simplified abstraction; modern devices expose logical blocks and hide geometry.

An SSD removes mechanical seek and rotation but still has internal work. A logical overwrite can require writing a new flash page and later erasing a larger block. The controller may perform garbage collection in the background, so a short benchmark can measure a fast cache period and miss steady-state behavior. Sustained write tests should account for drive temperature, free space, queue depth, and preconditioning.

Use the device's actual latency distribution. Average latency can look fine while p99 worsens due to queueing or garbage collection. Tune batching and queue depth against the application's throughput and tail-latency goals rather than maximizing one benchmark number.

## Cheat Sheet

> [!cheatsheet]
> Disks and SSDs — Master Cheat Sheet
>
> ### Core terms
> - Measure the real device and workload
> - storage latency depends on media and access pattern
>
> ### Rule to remember
> Measure the real device and workload; storage latency depends on media and access pattern.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
