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

## Next

Continue with [next lesson](../04-i-o-models-blocking-non-blocking-and-async/README.md).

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
