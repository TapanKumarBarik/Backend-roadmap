# How a File System Lays Out Data

A file system must locate both a file’s bytes and the metadata describing its name, size, and permissions.

<!-- hero: program -->

**Track 05: Files, Disks and I/O · Lecture 33 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Filesystem layout determines how names, metadata, and data blocks are found and recovered..
> - **Useful model:** The arithmetic models fixed-size allocation; extents, compression, sparse files, and metadata alter real layouts.
> - **Main risk:** File data and file naming metadata are separate structures that must both remain consistent.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Filesystem layout determines how names, metadata, and data blocks are found and recovered.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/05-files-disks-and-io/01-how-a-file-system-lays-out-data.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Filesystem layout determines how names, metadata, and data blocks are found and recovered..** File systems organize data in blocks and track allocation with structures such as bitmaps, extents, or linked metadata.

## A concrete situation

A file system must locate both a file’s bytes and the metadata describing its name, size, and permissions. File systems organize data in blocks and track allocation with structures such as bitmaps, extents, or linked metadata. An inode-like record stores file metadata and references to data blocks; directory entries connect names to objects. Journaling or copy-on-write techniques help recover metadata after interruption, with different consistency and performance tradeoffs.

```mermaid
flowchart TD
  A[Directory maps name] --> B[Metadata maps layout] --> C[Blocks store data] --> D[Recovery maintains consistency]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const blockSize = 4096;
const fileBytes = 10000;
const blocks = Math.ceil(fileBytes / blockSize);
console.log("data blocks:", blocks, "unused bytes in last block:", blocks * blockSize - fileBytes);
```

Verified output:

```text
data blocks: 3 unused bytes in last block: 2288
```

An inode-like record stores file metadata and references to data blocks; directory entries connect names to objects. Journaling or copy-on-write techniques help recover metadata after interruption, with different consistency and performance tradeoffs.

> [!model]
> The arithmetic models fixed-size allocation; extents, compression, sparse files, and metadata alter real layouts.

> [!pitfall]
> **Common mistake:** A successful write call does not necessarily mean bytes are durable on physical media. Caches and filesystem policy can delay persistence. File data and file naming metadata are separate structures that must both remain consistent.

## Applied design notes

### From a pathname to allocated blocks

A directory maps a name to an object identifier. The object's metadata records ownership, permissions, length, timestamps, and pointers or extents describing file content. Allocation metadata records which blocks are free or in use. A read can require several metadata lookups before data arrives, although caches may satisfy many of them without device access.

An extent stores a contiguous range of blocks as one mapping, which can reduce metadata for sequential files. Fragmentation can split a file across many extents and increase lookup or I/O work. A journal records metadata updates so recovery can replay or discard incomplete operations; journaling modes differ in whether they order data, metadata, or both. Copy-on-write filesystems write new versions of changed blocks and then switch metadata references, which can simplify snapshots but create write amplification. These are design strategies, not universal properties of every filesystem. A crash-consistency claim must name the operation, filesystem, and persistence ordering involved.

## Trace a small file through extents and metadata

Suppose a file occupies logical blocks 0 through 7. A filesystem may store them as one extent that maps the logical range to a contiguous run of physical blocks. If the file grows and adjacent space is unavailable, it can add another extent elsewhere. This lets metadata describe runs compactly, but it means a large logical file need not occupy one physical interval. A read at a given offset is translated from the file's logical block to the storage location by filesystem metadata.

Directories, allocation maps, inode-like metadata, and journal or log records are themselves stored data structures. Creating a file can therefore update more than the file's payload: the directory entry changes, allocation state changes, and metadata records are written. A crash between related updates can leave inconsistent state unless the filesystem's recovery design handles that sequence. Journaling often records enough information to replay or undo metadata changes; it does not automatically mean every recent application write is durable.

### Fragmentation and sequential access

Sequentially placed extents can reduce seeks on rotating disks and improve large transfers. Fragmentation adds metadata lookups and can make access less sequential. On SSDs, random access is less costly than a mechanical seek, but layout still matters because filesystems, flash translation layers, caches, and request sizes affect performance. Avoid applying a hard-disk-only intuition to every storage device.

Filesystem allocation policies also reserve space and delay placement decisions. Preallocation can reduce later fragmentation and make capacity requirements fail earlier. Sparse files can have a large logical length while only some blocks are allocated; reading a hole commonly returns zero bytes, but disk usage remains lower than the logical size. Check allocated blocks as well as file length when diagnosing apparent capacity discrepancies.

### Understand recovery boundaries

After an unclean shutdown, a filesystem may replay its journal or perform consistency checks before mounting. This repairs filesystem metadata according to that filesystem's guarantees. It cannot reconstruct application-level relationships that were never committed atomically, such as an index row referring to a partially written blob. Applications need their own transaction or recovery protocol across multiple files or services.

When performance or corruption is reported, identify the filesystem, mount options, device type, and access pattern. “The filesystem is slow” is not yet a diagnosis. Measure metadata-heavy operations separately from large sequential reads and writes, and verify whether the bottleneck is allocation, synchronization, device latency, or application serialization.

### Directories and inode-like objects

Many Unix-style filesystems store a directory as a mapping from names to object identifiers, while a separate metadata structure describes the object and points to its data. This explains why a rename within one filesystem can often update directory metadata without copying file contents. Moving across filesystems generally requires copying data and removing the original name because the two allocation domains do not share one metadata namespace.

The exact structure differs by filesystem. Some use trees, checksums, journals, copy-on-write metadata, or other designs. Treat “inode” as a useful model rather than a universal on-disk format. The portable idea is that pathname lookup, object metadata, and data blocks are related but distinct parts of the storage system.

### Small writes can cause larger work

An application may write a few bytes, while the filesystem updates metadata and the device writes larger physical units. On flash storage, erase-block behavior can add internal write amplification. On rotating disks, a tiny random update can require seek and rotational delay. Batching adjacent updates or using an append-oriented log can improve throughput, but it may increase recovery work or write amplification elsewhere.

Measure the application's logical bytes and the device's physical write counters when investigating write amplification. The ratio depends on filesystem, device, workload, and measurement interval. A database's write-ahead log may turn random page changes into sequential log writes, then checkpoint updated pages later; the total behavior includes both phases.

### Map the path from name to block

For a read, the operating system resolves the pathname through directories, obtains object metadata, determines the file offset's logical block, and consults allocation metadata to locate the stored extent or block. It may find the data in cache and avoid device access. If not, the filesystem submits an I/O request and populates cache when it completes. Metadata lookup can itself require storage reads, which is why opening many tiny files may behave differently from reading one large file.

For a write, the filesystem may allocate blocks, update file size and timestamps, mark metadata dirty, and journal changes. Delayed allocation can choose placement later after more context is available. This improves layout in some workloads but means an out-of-space error can occur after an application thought it had begun writing. Applications handling critical data should check write and close/sync errors, not only whether the initial open succeeded.

## Practice

**Scenario:** A file system must locate both a file’s bytes and the metadata describing its name, size, and permissions.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The arithmetic models fixed-size allocation; extents, compression, sparse files, and metadata alter real layouts. A directory entry maps a name to an object identifier; inode-like metadata describes the file object and its data.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What is the difference between a directory entry and an inode?**
>
> A directory entry maps a name to an object identifier; inode-like metadata describes the file object and its data.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What does a journal help protect?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. It records enough metadata operations for recovery after a crash, depending on the filesystem’s journaling mode.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Block:** the central state or rule being studied here.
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

## Follow a hard link and a symbolic link

A directory maps a name to a filesystem object. A hard link is another directory entry naming the same inode-like object, so removing one name does not delete the data while another link remains. A symbolic link is itself a small object whose contents identify another path; opening it normally follows that path. It can cross filesystem boundaries but can also become dangling when its target is renamed or removed.

This distinction explains common surprises. File permissions and data belong to the object, not to one hard-link name. Renaming a path changes a directory entry, while open file descriptors can continue referring to the object. For a disk-full or corruption investigation, separate the path lookup, object metadata, data extents, and free-space structures. A successful lookup says that the name resolved; it does not prove every data block is readable or that recent writes reached stable storage.

## Supplementary case: locating a small file

Opening /srv/app/settings.json conceptually walks from a starting directory through each path component. The filesystem consults directory metadata to map a component name to an object identifier, then reads object metadata and finally the requested data blocks. Dentry and inode caches can satisfy much of this path from RAM. A cold path may require several metadata reads even if the file itself occupies one block.

A sequential file can be described by one extent covering a run of blocks. If allocation is fragmented, the file may need many extents and additional mapping work. A sparse file can have a logical length much larger than its allocated blocks because holes return zero-filled reads without consuming ordinary data blocks. Compression and copy-on-write alter physical layout again. Logical file size therefore does not always equal physical storage consumed.

For a crash-consistency investigation, ask which structures changed: file data, inode-like metadata, allocation bitmap, and directory entry. A journaling or copy-on-write design must keep these relationships recoverable. Do not infer that "the write is atomic" unless the filesystem and API explicitly provide that guarantee for the relevant size and operation.

## Cheat Sheet

> [!cheatsheet]
> How a File System Lays Out Data — Master Cheat Sheet
>
> ### Core terms
> - Filesystem layout determines how names, metadata, and data blocks are found and recovered
>
> ### Rule to remember
> Filesystem layout determines how names, metadata, and data blocks are found and recovered.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../02-disks-and-ssds/README.md).
