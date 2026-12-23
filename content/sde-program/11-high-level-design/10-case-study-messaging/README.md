# Case Study: Messaging

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 138 of 182 · Day 157** · Prerequisites: [Multi-Master Replication](../09-multi-master-replication/README.md).

> **Shared workbook** [Storage, messaging and search · PDF](/notes/sde-program/11-high-level-design/07-nosql-internals.pdf) · See case 10, “A message appears twice after reconnect”.

> [!sixty]
> 1. **Message ID.** Identify one send attempt across retries.
> 2. **Sequence.** Order accepted messages within a conversation.
> 3. **Cursor.** Remember the highest contiguous position a device has received.
> 4. **Watch for this.** A device that sees 12 before 11 must not advance its contiguous cursor from 10 to 12 until it fills the gap.
> 5. **Try it.** Replay one message ID and then reuse it with a different body. Only a fresh ID should take a sequence number.

## Roadmap

Ana sends Hi. The server stores it but the acknowledgement is lost. Ana retries while Bo’s phone is offline. Bo later receives a push alert and opens the app. Which events prove that a message was saved, delivered or read?

After this lecture you will be able to do four things.

- Assign message IDs.
- Recover a lost acknowledgement.
- Track device progress.
- Distinguish presence from delivery.

> [!key] A chat system can combine stable send IDs, per-conversation ordering and device cursors to recover after a lost reply or an offline session.

## Full lessons and diagrams

- [Chat Application: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/06-chat-application/README.md)
- [Presence & Online Status: Heartbeats, TTL Keys & Fan-Out](../../../system-design/17-realtime-and-data/02-presence-online-status/README.md)
- [Inbox Pattern & Deduplication: Never Process a Message Twice](../../../system-design/10-messaging/16-inbox-pattern-deduplication/README.md)

## A message appears twice after reconnect

Give the client a stable request ID for a logical send. Scope it to the sender and conversation. Save the body, assigned sequence and deduplication record atomically before acknowledging. Then notify online connections and queue offline hints. The log remains the recovery path even when a push disappears.

![A retry with the same ID and payload reuses the saved sequence.](images/case.svg)

*A retry with the same ID and payload reuses the saved sequence.*

### By hand

| ID | Text | Server reply |
| --- | --- | --- |
| a | Hi | 1 |
| a | Hi | 1 |
| b | Hi | 2 |
| a | Bye | Conflict |

Why should two identical messages with different IDs survive?

<details><summary>Check your reasoning</summary>

The sender may intentionally repeat a word. Compare IDs for retries and verify the payload. Deduplicating by text would silently delete the second send.

</details>

### How it works

Route a conversation’s writes through one ordering authority in this design. Store messages by conversation and sequence. A reconnecting device asks for the range after its last contiguous message. Keep presence as a separate heartbeat with an expiry. Online status is an estimate. A delivery receipt and a read receipt are separate client events.

### Run the example

Replay one message ID and then reuse it with a different body. Only a fresh ID should take a sequence number.

````carousel

```python
log = {}
for key, body in [("a", "Hi"), ("a", "Hi"), ("b", "Hi"), ("a", "Bye")]:
    if key not in log:
        log[key] = (len(log) + 1, body)
    seq, saved = log[key]
    print(key, seq if saved == body else "conflict")
```

```text
a 1
a 1
b 2
a conflict
```

<!-- slide -->

```javascript
const log = new Map();
for (const [key, body] of [["a", "Hi"], ["a", "Hi"], ["b", "Hi"], ["a", "Bye"]]) {
  if (!log.has(key)) log.set(key, [log.size + 1, body]);
  const [seq, saved] = log.get(key);
  console.log(key, saved === body ? seq : "conflict");
}
```

```text
a 1
a 1
b 2
a conflict
```

````

> [!pitfall] A device that sees 12 before 11 must not advance its contiguous cursor from 10 to 12 until it fills the gap.

## Practice

What if Bo uses a laptop and a phone?

<details><summary>Reveal the answer</summary>

Keep a delivery position for each device. A user-level read position may be the maximum explicitly acknowledged by any device if that matches the product promise.

</details>

## Project

Draw the paths for send, reconnect and read receipt. Drop the first acknowledgement, replay the send, and deliver the second message before the first on one device.

## Interview questions

> [!interview] Can one very large group overload a partition?
> Yes. A strict room-wide order concentrates writes. Separate durable append from fan-out, shard delivery work and consider whether ordering by thread would meet the requirement.

## Quiz

- [Chat Application: Full System Design](/practice/quiz/sdp-chat-application/)
- [Presence & Online Status: Heartbeats, TTL Keys & Fan-Out](/practice/quiz/rt-presence-online-status/)

## Glossary and cheat sheet

- **Message ID** — Identify one send attempt across retries.
- **Sequence** — Order accepted messages within a conversation.
- **Cursor** — Remember the highest contiguous position a device has received.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Deduplicate Events in a Window | Intermediate | [Solve it now](/practice/code/dedupe-events-in-window/) |
| Pub-Sub: An Append-Only Log With Consumer Offsets | Advanced | [Solve it now](/practice/code/pubsub-offset-log/) |
| Notifications: The Second Request With the Same Key Sends Nothing | Intermediate | [Solve it now](/practice/code/notify-idempotent-sender/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Chat Application: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/06-chat-application/README.md).

## Next

Previous: [Multi-Master Replication](../09-multi-master-replication/README.md) · Next: [ZooKeeper and Kafka](../11-zookeeper-and-kafka/README.md) · Track overview: [Track: High-Level Design](../README.md)
