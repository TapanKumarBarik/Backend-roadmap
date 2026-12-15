# Container Images and Layered File Systems

A team wants a reproducible image that shares common base layers and can be updated without copying every unchanged file.

<!-- hero: program -->

**Track 06: Virtualization and Containers · Lecture 41 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Images package a filesystem view.
> - **Useful model:** The model counts logical layer names; real storage drivers deduplicate and mount layers according to their own implementation.
> - **Main risk:** Keep state that must survive container replacement in a volume or external service.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  persistent application data needs an explicit location.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/06-virtualization-and-containers/03-container-images-and-layered-file-systems.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Images package a filesystem view.** An image is a read-only sequence of filesystem layers plus metadata.

## A concrete situation

A team wants a reproducible image that shares common base layers and can be updated without copying every unchanged file. An image is a read-only sequence of filesystem layers plus metadata. A container adds a writable layer or another storage arrangement at runtime. Content-addressed layers can be reused across images. Reproducibility still depends on pinned inputs, build steps, platform architecture, and package sources.

```mermaid
flowchart TD
  A[Read-only image layers] --> B[Writable container layer] --> C[Persistent volume] --> D[Data outlives container]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const layers = ["base", "runtime", "app"];
const shared = new Set(["base", "runtime"]);
console.log("image layers:", layers.length, "reused layers:", shared.size);
```

Verified output:

```text
image layers: 3 reused layers: 2
```

A container adds a writable layer or another storage arrangement at runtime. Content-addressed layers can be reused across images. Reproducibility still depends on pinned inputs, build steps, platform architecture, and package sources.

> [!model]
> The model counts logical layer names; real storage drivers deduplicate and mount layers according to their own implementation.

> [!pitfall]
> **Common mistake:** An image layer is not a VM snapshot of a running process; runtime state and writable data need an explicit persistence plan. Keep state that must survive container replacement in a volume or external service.

## Applied design notes

### Layers affect build reuse and runtime writes

A container image is an ordered filesystem description. A storage backend can reuse identical lower layers between images, while a running container adds a writable layer or snapshot. Deleting a large file in a later layer does not remove bytes from an earlier immutable layer; the image can still contain them. Put volatile data in a volume or external service instead of relying on a replaceable writable layer.

Layer caching follows build-step inputs. A dependency-install layer can be reused if its inputs are unchanged; copying source code before dependency files may invalidate the cache unnecessarily. Pin base images by digest when reproducibility requires exact bytes, and record build arguments and package sources. Even then, architecture, timestamps, package repositories, and build tooling can affect repeatability. Image size matters for distribution and startup, but minimizing layers without considering build clarity can make maintenance harder. Optimize for a clear dependency graph and explicit persistence semantics.

## Practice

**Scenario:** A team wants a reproducible image that shares common base layers and can be updated without copying every unchanged file.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The model counts logical layer names; real storage drivers deduplicate and mount layers according to their own implementation. A content-addressed layer can be shared when its contents and metadata match.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why can two images reuse the same layer?**
>
> A content-addressed layer can be shared when its contents and metadata match.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Where should persistent database files live?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. In storage designed to outlive an individual container, such as a managed volume or external database.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Image:** the central state or rule being studied here.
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

Continue with [next lesson](../04-isolation-sandboxing-and-security-boundaries/README.md).

# Supplementary Study Notes

## Keep generated artifacts out of immutable layers

An image is a stack of immutable layers plus configuration. If one build step copies a large package cache or archive into a layer and a later step deletes it, the final filesystem view hides the files but the earlier layer still travels with the image. Reordering commands in one build step can prevent some unnecessary bytes from entering the layer; a multi-stage build can compile in a builder stage and copy only the runtime artifact into the final stage.

Layer reuse depends on content and build inputs. A small change to an early instruction can invalidate every later layer, while keeping stable dependency installation ahead of frequently changing source files can improve cache reuse. Layer caching is a build optimization, not a data persistence mechanism. Writable container files should be treated as ephemeral unless they are placed on a volume or other durable store. Reproducible images also pin base images and dependencies to reviewed versions.

## Supplementary case: explain a surprising image size

A build copies a large archive into one layer and deletes it in a later layer. The final filesystem view hides the archive, but the earlier immutable layer still contains its bytes, so the image download remains large. Avoid copying build-only artifacts into runtime stages. A multi-stage build can compile in one stage and copy only the final binary and required assets into the final image.

Layer cache keys depend on the instruction and its inputs. Copying a frequently changing source tree before installing dependencies can invalidate the dependency layer on every build. Copy package manifests first, install from those files, and copy changing source afterward when that accurately reflects the build. Pin versions and base-image digests where reproducibility matters, while keeping update automation so pins do not become stale vulnerabilities.

A writable layer is useful for ephemeral runtime changes but often has different performance and lifecycle from a mounted volume. Database files should use persistent storage with backup and recovery planning. An image describes a starting filesystem, not the durable state of an application.

## Cheat Sheet

> [!cheatsheet]
> Container Images and Layered File Systems — Master Cheat Sheet
>
> ### Core terms
> - Images package a filesystem view
> - persistent application data needs an explicit location
>
> ### Rule to remember
> Images package a filesystem view; persistent application data needs an explicit location.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
