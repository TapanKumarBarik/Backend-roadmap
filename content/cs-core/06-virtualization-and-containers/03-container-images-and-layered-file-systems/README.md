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

## Follow an image layer into a running container

An image is assembled from ordered filesystem layers and configuration such as the command, environment, and working directory. A runtime combines the read-only image layers with a writable container layer or other configured mounts. The container sees a merged filesystem view. Removing a file in a later layer may hide it in that view while the bytes remain in an earlier immutable layer, so deleting a large artifact after copying it into an image does not necessarily shrink the image.

Build ordering affects cache reuse. If a Dockerfile copies the entire source tree before installing dependencies, a small application edit can invalidate the dependency layer. Copying stable manifests first and source files later can preserve the expensive dependency layer when its inputs have not changed. Cache correctness depends on every relevant input being represented; a build that reuses a layer after an undeclared input changes can silently ship stale output.

### Separate build contents from runtime contents

Build tools, compilers, test fixtures, and credentials often do not belong in the final runtime image. Multi-stage builds can compile in one stage and copy only required artifacts into a smaller final stage. Smaller images reduce transfer and storage, but image size is only one concern: patch cadence, reproducibility, runtime libraries, and debugging support also matter.

Never pass a secret in a way that leaves it in a committed layer or build history. Build arguments and environment variables can be visible in metadata or logs depending on tooling. Use the builder's secret mechanism and ensure the secret is not copied into the final filesystem. Scan artifacts and inspect layer history when a credential may have been exposed.

### Diagnose “works on my machine” differences

An image digest identifies immutable content, while a mutable tag can point to different content over time. Pinning a digest can make deployments reproducible, but it also means updates require deliberately moving to a new digest. Record the base image and build inputs, then rebuild and scan regularly to receive security fixes.

The image filesystem is not the whole runtime environment. Entrypoint arguments, mounted configuration, user identity, network policy, resource limits, architecture, and environment variables can change behavior. Compare the launched container's configuration and digest, not only its source Dockerfile, when environments disagree.

### Make builds reproducible

A reproducible build produces the same relevant artifact from the same declared inputs. Pin base image digests, lock dependency versions, control build-time environment, and avoid downloading unpinned “latest” dependencies during a build. Build timestamps and generated metadata can still make byte-for-byte identity difficult, so define what reproducibility means for the project and verify it in continuous integration.

Build context matters too. A broad context can accidentally include local caches, credentials, or large unrelated directories. Use an ignore file and review what is sent to the builder. A secret excluded from the final layer can still leak through the build context or logs if it is copied or printed during a step.

### Inspect the merged filesystem

Layered filesystems optimize for immutable shared content. Multiple containers using the same image can reuse read-only layers, while each container gets a writable layer. Frequent writes to the writable layer can incur copy-up behavior when a lower-layer file is first modified and can reduce performance for database-like workloads. Put mutable application data on an appropriate volume or storage service rather than assuming the container layer is a durable database disk.

When cleaning up image size, inspect which layer introduced the bytes. A later deletion does not erase prior layer contents. Reorder build stages or produce the artifact in a clean final stage; merely adding a cleanup command at the end can leave the original bytes in earlier layers.

### Treat image and runtime configuration as one artifact

The same image can run safely in one environment and dangerously in another if one receives a writable host mount or elevated capabilities. Version deployment configuration alongside the image reference and review changes to both. Record the image digest at startup so incident reports identify the exact bits that ran, even if a registry tag moved later.

For debugging, inspect the container's merged filesystem and mounts from the runtime, not just the image layers. A configuration file may be hidden by a volume mount, and a writable path may be a network filesystem with different durability. The effective view is the image plus runtime mounts and settings.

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
