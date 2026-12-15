# Inter-Process Communication

Inter-process communication (IPC) lets isolated processes exchange data and coordinate work.

<!-- hero: program -->

**Track 01: Processes and Threads · Lecture 11 of 65** · Prerequisites: [process isolation](../00-what-a-process-is/README.md), [creating processes](../01-creating-processes-fork-exec-and-wait/README.md)

> [!sixty]
> - **Isolation:** one process cannot ordinarily read another's private memory.
> - **Message passing:** a kernel or runtime carries discrete data between endpoints.
> - **Shared memory:** processes map a common region and coordinate access themselves.
> - **Local or remote:** pipes are local streams; sockets can connect local or remote peers.
> - **Choice:** match ordering, volume, lifetime, and failure requirements.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/01-processes-and-threads/04-inter-process-communication.pdf)

## Roadmap

By the end, you can:

1. Explain why communicating processes need an explicit mechanism.
2. Compare pipes, sockets, queues, signals, and shared memory.
3. Distinguish a byte stream from a message boundary.
4. Select an IPC mechanism from scope, volume, ordering, and coordination needs.

> [!key]
> **IPC combines a data path with a coordination contract.** Decide who can send, what boundaries messages have, what happens under backpressure, and how peers learn about failure.

## A worker receives a job

Imagine a web server that hands image-resizing work to another process. Their ordinary private heaps are separate, so the sender needs an IPC channel. It can serialize a job into a local socket, put it on a broker-backed queue, or write into shared memory and notify the worker. The best choice depends on whether the job needs to survive process restarts, cross machines, or carry large data efficiently.

```mermaid
sequenceDiagram
  participant P as Producer
  participant C as IPC channel
  participant W as Worker process
  P->>C: send job
  C->>W: deliver data or notification
  W->>W: validate and process
  W-->>C: send result or status
  C-->>P: deliver response
```
Figure: A request/reply exchange through an explicit IPC channel.

## Mechanisms and boundaries

| Mechanism | Useful shape | Boundary and concern |
|---|---|---|
| Pipe | One-way byte stream, often related local processes | Stream has no inherent message boundaries; readers parse framing |
| Unix-domain socket | Local bidirectional communication | Connected endpoints; credentials and permissions are OS-specific |
| Network socket | Communication across hosts or local processes | Must handle partial reads, disconnects, and protocol framing |
| Message queue/broker | Discrete jobs with a queueing contract | Durability, ordering, retries, and duplicate delivery depend on implementation |
| Shared memory | High-volume local data with low copying overhead | Application must coordinate ownership, visibility, and lifetime |
| Signal/event | Small notification or control event | Usually not a general-purpose data payload |

For a stream, one `read` call is not guaranteed to return one whole message. A protocol needs framing, such as a fixed-size header, delimiter with escaping rules, or length prefix. A message queue preserves message boundaries, but its guarantees—persistence, ordering, acknowledgement, and retry—depend on the specific queue.

Shared memory can reduce data copying, but it does not remove coordination. A producer and consumer still need to agree which bytes are ready, who may overwrite them, and what happens if one process crashes mid-update. A mutex, semaphore, atomic state, or carefully designed single-writer protocol can provide that agreement.

## A tiny in-memory queue model

This example illustrates a producer adding jobs and a consumer removing them in FIFO order. It is a single-process model, not an OS IPC queue.

```python
queue = []
queue.append("resize:photo-1")
queue.append("resize:photo-2")
while queue:
    print("worker received:", queue.pop(0))
```

The JavaScript version:

```javascrip
const queue = [];
queue.push("resize:photo-1", "resize:photo-2");
while (queue.length) console.log("worker received:", queue.shift());
```

It prints the same two lines. A real channel also has endpoints, blocking or async behavior, capacity, permissions, and failure cases.

> [!model]
> **Treat IPC as a protocol, not a pipe-shaped object.** The protocol defines message framing, ownership, ordering, flow control, and recovery when either peer stops.

> [!pitfall]
> **A successful send does not always mean the receiver processed the request.** It may mean only that data entered a local buffer. Acknowledgement and durability are separate guarantees.

## Practice

<details>
<summary>Why can a pipe reader receive part of a message?</summary>

A pipe is a byte stream. Read boundaries are not automatically application-message boundaries; the protocol must frame its data.
</details>

<details>
<summary>When might shared memory be a good fit?</summary>

When local processes exchange large amounts of data and the additional coordination complexity is justified.
</details>

<details>
<summary>Which mechanism is designed to carry a notification rather than an arbitrary payload?</summary>

A signal or event is primarily a notification/control mechanism; larger structured data usually needs another channel.
</details>

## Small observation projec

On Linux, compare a shell pipeline (`printf 'a\nb\n' | wc -l`) with two processes connected by a Unix-domain socket in a small local program. Record where the byte stream is buffered and how the reader detects message boundaries. Do not assume a shell pipeline makes one write per line.

## Interview questions

> [!interview]
> **What is the difference between message passing and shared memory?**
>
> Message passing transfers data through a channel with send/receive operations. Shared memory maps common bytes into multiple processes; it can avoid copying but requires explicit synchronization and ownership rules.

> [!interview]
> **Why do stream protocols need framing?**
>
> A stream transports ordered bytes without promising that one read equals one application message. Framing tells the receiver where each message starts and ends.

> [!interview]
> **What is backpressure?**
>
> It is the response when a producer can generate work faster than a consumer can process it. A bounded queue, blocking send, rejection, or load shedding can prevent unbounded accumulation.

## Quick quiz

1. Do private process heaps automatically share data?
2. Does a stream read preserve one write as one message?
3. Name one concern specific to shared-memory IPC.
4. What does an acknowledgement prove, and what may it not prove?

<details>
<summary>Answers</summary>

1. No; use an explicit IPC mechanism.
2. No.
3. Synchronization, ownership, visibility, or crash recovery.
4. It proves whatever the protocol defines; a local acknowledgement may not prove durable processing unless specified.
</details>

## Glossary

- **IPC:** mechanisms for data exchange and coordination between processes.
- **Message passing:** communication by sending discrete payloads through a channel.
- **Shared memory:** a memory region mapped into more than one process.
- **Framing:** encoding message boundaries in a byte stream.
- **Backpressure:** a policy that limits production when consumers cannot keep up.

## Practice problems

1. Choose IPC for a parent passing a short command to a child, two local services exchanging large frames, and a durable cross-host job. Explain the contract each needs.
2. Design a four-byte length-prefixed frame. State how the receiver handles a short read and an invalid length.
3. For a shared-memory ring buffer, list the state a producer and consumer must coordinate.

## Further reading & sources

- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (inter-process communication and persistence).
- Linux man-pages: [`pipe(7)`](https://man7.org/linux/man-pages/man7/pipe.7.html), [`unix(7)`](https://man7.org/linux/man-pages/man7/unix.7.html), and [`shm_overview(7)`](https://man7.org/linux/man-pages/man7/shm_overview.7.html).

## Next

Continue with [Processes, Threads or Async: Choosing for a Backend Service](../05-processes-threads-or-async-choosing-for-a-backend-service/README.md).

## Cheat Sheet

> [!cheatsheet] Inter-Process Communication — Master Cheat Sheet
> ### Choose by shape
> - Pipe: local byte stream; add framing.
> - Socket: bidirectional stream or datagrams; handle disconnects and protocol boundaries.
> - Queue: discrete work items; inspect ordering, durability, retries, and acknowledgements.
> - Shared memory: large local data; add synchronization and ownership.
> - Signal/event: notification/control, not general payload transport.
> ### Always define
> - Message framing, permissions, ordering, capacity/backpressure, failure behavior, and lifetime.
> - A successful send is not automatically successful processing or durable storage.
