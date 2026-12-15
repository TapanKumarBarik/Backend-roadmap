# Files and File Systems

A service needs to preserve uploaded objects after a process exits and make them discoverable by name.

<!-- hero: program -->

**Track 05: Files, Disks and I/O · Lecture 32 of 65** · Prerequisites: the CS Core overview

> [!sixty]
> - **Core idea:** File descriptors are handles.
> - **Useful model:** The descriptor identifies an open handle in this process; it is not the pathname itself.
> - **Main risk:** A pathname is resolved through directories; an open descriptor refers to an already-open object.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  pathnames are names resolved by the filesystem.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/05-files-disks-and-io/00-files-and-file-systems.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **File descriptors are handles.** A file is a named byte sequence with metadata and access rules.

## A concrete situation

A service needs to preserve uploaded objects after a process exits and make them discoverable by name. A file is a named byte sequence with metadata and access rules. A directory maps names to filesystem objects; a file descriptor is a process-local handle returned by open. The filesystem translates operations such as open, read, write, and close into metadata and storage work. A path is a name lookup, not a permanent identity.

```mermaid
flowchart TD
  A[Resolve pathname] --> B[Find directory entry] --> C[Read object metadata] --> D[Access file data]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const path = "/data/report.txt";
const descriptor = { fd: 3, path, offset: 0 };
console.log("handle:", descriptor.fd, "name:", descriptor.path);
```

Verified output:

```text
handle: 3 name: /data/report.tx
```

A directory maps names to filesystem objects; a file descriptor is a process-local handle returned by open. The filesystem translates operations such as open, read, write, and close into metadata and storage work. A path is a name lookup, not a permanent identity.

> [!model]
> The descriptor identifies an open handle in this process; it is not the pathname itself.

> [!pitfall]
> **Common mistake:** An open file descriptor can continue to refer to an object after its pathname is renamed or removed. A pathname is resolved through directories; an open descriptor refers to an already-open object.

## Applied design notes

### Handle identity and naming carefully

Opening a path resolves names through directories and returns a process-local descriptor. The descriptor refers to an open object and its current offset; the path is merely how that object was found. On Unix-like systems, unlinking a name removes a directory entry, but an already-open descriptor can continue to access the object until its last reference closes. A rename can change the name without invalidating the open handle. This distinction is useful for log rotation and atomic file replacement.

Descriptors also have process lifecycle rules. A child created by fork may inherit descriptors, and an exec normally preserves descriptors unless they were marked close-on-exec. Failing to close a pipe end can keep another process waiting forever for end-of-file. Treat descriptor ownership as explicit state: who opened it, who must close it, and whether it is inherited. A filesystem API hides device layout, but it does not remove the need to reason about names, permissions, offsets, and resource cleanup.

## Practice

**Scenario:** A service needs to preserve uploaded objects after a process exits and make them discoverable by name.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The descriptor identifies an open handle in this process; it is not the pathname itself. File descriptors are handles; pathnames are names resolved by the filesystem.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **File descriptor; inode; directory entry; pathname; metadata.**
>
> File descriptors are handles; pathnames are names resolved by the filesystem.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What rule should guide a decision about files and file systems?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. The descriptor identifies an open handle in this process; it is not the pathname itself.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **File descriptor:** the central state or rule being studied here.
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

Continue with [next lesson](../01-how-a-file-system-lays-out-data/README.md).

# Supplementary Study Notes

## Atomic visibility is not the same as durability

Consider replacing a configuration file. Write the complete new contents to a temporary file in the same directory, check for short writes, and synchronize it before renaming it over the old path. Readers then observe a name that refers to either the old file or the new one, rather than a partially rewritten file. This is an atomic visibility property of the rename under the filesystem's contract.

A crash can still lose the rename unless directory metadata is made durable. Some platforms require synchronizing the containing directory after the rename. The exact sequence and guarantees vary by API and filesystem, so persistence code should state the required crash outcome and use the documented primitives. Atomic rename is also not a transaction across multiple files; use a journal, manifest, or database transaction when readers need a consistent multi-file update.

## Supplementary case: atomic replacement

Suppose a service rewrites a small configuration file. Truncating and rewriting the original in place can leave a partial file after a crash. A safer pattern writes a temporary file beside the target, checks that every byte was written, synchronizes the temporary file, renames it over the target, and synchronizes the directory if the platform requires that for durable name updates. The rename gives readers an old-or-new name binding rather than a half-written path, but durability still depends on the filesystem contract.

This example illustrates why the pathname, open descriptor, and file object are separate. A process that already opened the old file may continue reading it after the rename. New opens resolve the new directory entry. A log rotation tool uses this property: rename the active log, create a new name, then signal the writer to reopen. If the writer keeps its old descriptor, it may continue writing into the renamed file.

Before using this technique, define whether atomic visibility or crash durability is required. The latter needs ordering and error handling for file and directory metadata, not merely a successful rename.

## Cheat Sheet

> [!cheatsheet]
> Files and File Systems — Master Cheat Sheet
>
> ### Core terms
> - File descriptors are handles
> - pathnames are names resolved by the filesystem
>
> ### Rule to remember
> File descriptors are handles; pathnames are names resolved by the filesystem.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
