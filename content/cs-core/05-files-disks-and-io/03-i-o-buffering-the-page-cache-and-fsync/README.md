# I/O Buffering, the Page Cache and fsync

A program writes a response file and immediately reports success, but a power loss follows before the data reaches stable storage.

<!-- hero: program -->

**Track 05: Files, Disks and I/O · Lecture 35 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Distinguish buffered completion from durable persistence and follow the filesystem contract..
> - **Useful model:** The stages are conceptual: buffering layers and persistence guarantees vary by OS, filesystem, mount options, and device.
> - **Main risk:** A durability protocol must account for ordering and metadata, not only the data write.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Distinguish buffered completion from durable persistence and follow the filesystem contract.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/05-files-disks-and-io/03-i-o-buffering-the-page-cache-and-fsync.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Distinguish buffered completion from durable persistence and follow the filesystem contract..** Operating systems commonly cache file data in memory.

## A concrete situation

A program writes a response file and immediately reports success, but a power loss follows before the data reaches stable storage. Operating systems commonly cache file data in memory. A write may complete after copying bytes into the page cache, while later writeback sends dirty pages to a device. fsync requests persistence for file data and required metadata under the platform’s contract; durable file creation can also require syncing the containing directory. Exact guarantees depend on the filesystem and device.

```mermaid
flowchart TD
  A[Application writes] --> B[Dirty page cache] --> C[Device writeback] --> D[fsync requests persistence]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const states = ["application buffer", "page cache", "device queue", "stable media"];
console.log(states.join(" -> "));
```

Verified output:

```text
application buffer -> page cache -> device queue -> stable media
```

A write may complete after copying bytes into the page cache, while later writeback sends dirty pages to a device. fsync requests persistence for file data and required metadata under the platform’s contract; durable file creation can also require syncing the containing directory. Exact guarantees depend on the filesystem and device.

> [!model]
> The stages are conceptual: buffering layers and persistence guarantees vary by OS, filesystem, mount options, and device.

> [!pitfall]
> **Common mistake:** Closing a file or receiving a successful write result is not universally equivalent to durable media persistence. A durability protocol must account for ordering and metadata, not only the data write.

## Applied design notes

### A durable replacement protocol

A common safe-update pattern is: create a temporary file in the target directory, write the full new content, sync that file, rename it over the old name, then sync the containing directory. The rename is often atomic with respect to name lookup on a local filesystem, but atomic visibility is different from crash durability. Syncing the file asks for its contents and required metadata to become persistent; syncing the directory helps persist the new name binding. Exact guarantees vary by OS, filesystem, mount configuration, and device cache behavior.

The protocol must also handle short writes and errors. A write may accept fewer bytes than requested, so loop until all bytes are written or an error occurs. If sync fails, do not report a durable update. If rename succeeds but directory sync fails, the new name may be visible now while its survival across a crash is uncertain. Databases build carefully ordered write-ahead logs and checkpoints because durability is a sequence of operations, not a single write call.

## Trace a write from application to durable storage

An application calls `write`, and the kernel may copy the bytes into a page-cache page and mark it dirty. The call can return before the storage device has written those bytes. Later, the kernel schedules writeback. Another reader can often see the cached content immediately, while a sudden power loss could still lose it if the data has not reached storage under the device's persistence contract.

This separation improves throughput by combining and reordering work, but it changes what success means. A successful ordinary write generally confirms acceptance by the kernel, not a durable commit. A synchronization call requests that relevant data and metadata be pushed according to the operating system's contract. Applications that update a file and then rename it may also need to synchronize the containing directory if they require the name change to survive a crash; exact requirements are platform and filesystem dependent.

### Safe replacement of a small state file

A common pattern is to write a complete new version to a temporary file in the same directory, synchronize that file, rename it over the destination, and synchronize the directory when required by the platform. The rename can provide an atomic namespace switch to concurrent readers, but atomic visibility and crash durability are different guarantees. The application should document which guarantee it needs and implement the corresponding sequence for its supported systems.

Appending directly to a file is simpler, but a crash can leave a partial final record. Use framing such as a length, checksum, or commit marker so recovery can identify the last complete record. A database log uses similar ideas: ordering and recovery records help distinguish completed work from a torn or incomplete update.

### Buffering can hide bottlenecks

The page cache can make a benchmark appear much faster than the storage device because the data fits in RAM. It can also delay writeback, moving latency from the application's write call to a later synchronization point or background pressure. For honest measurements, state whether the working set is warm, whether writes are synchronized, and whether the benchmark includes flush time.

If dirty pages accumulate faster than storage can write them, the kernel applies backpressure. Writers may then slow down unexpectedly, and unrelated memory pressure can trigger reclaim. Monitor dirty-page behavior, device throughput, and synchronization latency together. Larger buffers can smooth bursts but cannot increase the device's sustained write capacity.

### Use the right synchronization boundary

Synchronizing a file descriptor generally concerns the data and metadata associated with that file, while synchronizing a directory concerns namespace changes such as creating or renaming an entry. Exact guarantees and call behavior vary by operating system and filesystem. A database or application should follow the documented sequence for its supported platform rather than assume that one flush covers every related file.

For a log, decide whether every record must survive a crash or whether batching is acceptable. Per-record synchronization can increase latency and reduce throughput; group commit lets several transactions share a durability operation while preserving a defined commit point. The application must not acknowledge a transaction as durable before the operation that establishes its durability has completed.

### Test crash consistency at the boundary

A process kill is not the same as power loss: the kernel remains alive and may flush cached writes after the process exits. To test crash recovery, use a controlled environment that can simulate abrupt shutdown or inject failures at defined points. Verify the file format detects partial records and that recovery never treats an incomplete update as committed.

For an update involving two files, a crash can leave one new and one old unless the application has a transaction protocol. Write-ahead logging, atomic rename patterns, checksums, and idempotent replay are ways to define recovery, each with assumptions. Document the commit marker and the invariant that recovery restores.

## Practice

**Scenario:** A program writes a response file and immediately reports success, but a power loss follows before the data reaches stable storage.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The stages are conceptual: buffering layers and persistence guarantees vary by OS, filesystem, mount options, and device. It asks the operating system to synchronize file data and necessary metadata to the storage device according to its API contract.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What problem does fsync address?**
>
> It asks the operating system to synchronize file data and necessary metadata to the storage device according to its API contract.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why might a database sync the parent directory after creating a file?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. To make the directory entry itself durable across a crash, in addition to syncing the file contents.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Page cache:** the central state or rule being studied here.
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

## Order durable database updates

A write-ahead log records enough information to recover a transaction before the database updates its main data pages. The log record must become durable before the corresponding data page is allowed to become the only copy of the update. After a crash, recovery can replay committed log records or discard incomplete work. This ordering is why a storage API needs both a data model and a persistence protocol.

The page cache can combine or delay writes, and a successful `write` often means only that bytes were accepted by the kernel. `fsync` or a related primitive asks the system to persist data and required metadata according to its contract, but calling it after every tiny operation can dominate latency. Group commits amortize the sync cost across transactions while defining how long a client may wait. Choose a transaction boundary first, then verify the ordering with crash tests or fault injection.

## Supplementary case: buffered success versus durability

A successful buffered write may mean the kernel accepted bytes into the page cache. Those dirty pages can be written later, in a different order, and a crash before synchronization can lose the most recent update. A durable record usually needs an explicit protocol: write the record, synchronize it, then publish metadata that points to it, with barriers in the order required by the API. Databases use write-ahead logging so recovery can replay committed changes after a crash.

The exact meaning of fsync is platform- and filesystem-dependent. Some APIs distinguish syncing file data from syncing metadata; directory entries may require syncing the parent directory. Device write caches and hardware power-loss protection also affect the final boundary. The correct lesson is not "call fsync everywhere," which can destroy throughput; it is to define which transaction boundary must survive a crash and use the documented persistence primitive there.

Test recovery with forced process termination and, where possible, crash or power-loss simulation. A process kill is not the same as power loss because the kernel remains alive and may flush dirty pages afterward.

## Cheat Sheet

> [!cheatsheet]
> I/O Buffering, the Page Cache and fsync — Master Cheat Sheet
>
> ### Core terms
> - Distinguish buffered completion from durable persistence and follow the filesystem contrac
>
> ### Rule to remember
> Distinguish buffered completion from durable persistence and follow the filesystem contract.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../04-i-o-models-blocking-non-blocking-and-async/README.md).
