# ZooKeeper and Kafka

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 139 of 182 · Day 158** · Prerequisites: [Case Study: Messaging](../10-case-study-messaging/README.md).

> **Shared workbook** [Storage, messaging and search · PDF](/notes/sde-program/11-high-level-design/07-nosql-internals.pdf) · See case 11, “A worker finishes offset 12 first”.

> [!sixty]
> 1. **Coordination.** Use a shared authority to decide who may act.
> 2. **Partition.** Treat one ordered log as the unit of consumption.
> 3. **Checkpoint.** Save the next position from which processing can safely resume.
> 4. **Watch for this.** Saving a checkpoint after an external effect leaves a replay window. Make the effect idempotent or coordinate the two writes explicitly.
> 5. **Try it.** Records 10, 11 and 12 from one partition finish out of order. Advance the resume position only over completed work.

## Roadmap

A consumer fetches offsets 10, 11 and 12 from one partition. Work on 12 finishes immediately while 11 waits on storage. If the worker crashes now, which offset should its replacement request?

After this lecture you will be able to do four things.

- Explain an election.
- Route events by partition.
- Choose a safe checkpoint.
- Handle reassignment.

> [!key] Coordination determines which worker may act. Log checkpoints determine where a replacement should resume after unfinished work.

## Full lessons and diagrams

- [Leader Election: Leases, etcd & Fencing Tokens vs Zombies](../../../system-design/09-distributed-systems/08-leader-election/README.md)
- [Kafka Topics, Partitions & Offsets (Retention + Log Compaction)](../../../system-design/10-messaging/04-kafka-topics-partitions-offsets/README.md)
- [Kafka Consumer Groups & Rebalancing (Why More Consumers Don't Help)](../../../system-design/10-messaging/05-kafka-consumer-groups-rebalancing/README.md)

## A worker finishes offset 12 first

ZooKeeper can coordinate an election using ephemeral sequential nodes. Candidates order their nodes and watch the preceding contender. Session expiry can remove a candidate even while its old process is paused. A resource that checks increasing fencing tokens can reject stale writers. Kafka 4.0 removed ZooKeeper mode and uses KRaft for metadata. These are separate concepts to study.

![Green offsets are complete. The checkpoint cannot skip an unfinished record.](images/case.svg)

*Green offsets are complete. The checkpoint cannot skip an unfinished record.*

### By hand

| Done | Pending | Resume |
| --- | --- | --- |
| 12 | 10 and 11 | 10 |
| 10 | 11 | 11 |
| 11 | None in batch | 13 |

What could be lost by committing 13 immediately after 12 finishes?

<details><summary>Check your reasoning</summary>

A replacement would start beyond unfinished offsets 10 and 11. Their effects could be missing permanently from this consumer’s output.

</details>

### How it works

A Kafka topic contains partitions. A consumer group assigns partitions to members. Use a stable routing key when related events need one partition’s order. A consumer may process work concurrently, but its checkpoint must respect earlier unfinished records. The model uses consecutive integer offsets. With gaps, track actual fetched positions and the consumer’s next position.

### Run the example

Records 10, 11 and 12 from one partition finish out of order. Advance the resume position only over completed work.

````carousel

```python
resume = 10
done = set()
for offset in [12, 10, 11]:
    done.add(offset)
    while resume in done:
        done.remove(resume)
        resume += 1
    print(offset, resume)
```

```text
12 10
10 11
11 13
```

<!-- slide -->

```javascript
let resume = 10;
const done = new Set();
for (const offset of [12, 10, 11]) {
  done.add(offset);
  while (done.has(resume)) {
    done.delete(resume);
    resume++;
  }
  console.log(offset, resume);
}
```

```text
12 10
10 11
11 13
```

````

> [!pitfall] Saving a checkpoint after an external effect leaves a replay window. Make the effect idempotent or coordinate the two writes explicitly.

## Practice

Can six workers all own a partition in a group reading a single four-partition topic?

<details><summary>Reveal the answer</summary>

With ordinary exclusive assignment, at most four own partitions at once. Extra workers may provide spare capacity but cannot create additional partitions.

</details>

## Project

Add a second partition whose first unfinished position is 20. Complete its work while the first partition waits at 11. Check that their resume positions advance independently.

## Interview questions

> [!interview] What happens when a consumer loses its assignment mid-batch?
> Stop starting work for revoked partitions and checkpoint only safely completed work while still authorized. A replacement can replay unfinished records. Guard the destination against stale or duplicate effects.

## Quiz

- [Leader Election: Leases, etcd & Fencing Tokens vs Zombies Quiz](/practice/quiz/ds-leader-election/)
- [Kafka Topics, Partitions & Offsets (Retention + Log Compaction) Quiz](/practice/quiz/msg-kafka-topics-partitions-offsets/)

## Glossary and cheat sheet

- **Coordination** — Use a shared authority to decide who may act.
- **Partition** — Treat one ordered log as the unit of consumption.
- **Checkpoint** — Save the next position from which processing can safely resume.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Pub-Sub: An Append-Only Log With Consumer Offsets | Advanced | [Solve it now](/practice/code/pubsub-offset-log/) |
| Distributed Lock with Monotonic Fencing Tokens | Intermediate | [Solve it now](/practice/code/distributed-lock-fencing/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Leader Election: Leases, etcd & Fencing Tokens vs Zombies](../../../system-design/09-distributed-systems/08-leader-election/README.md).

[ZooKeeper election recipe](https://zookeeper.apache.org/doc/r3.4.6/recipes.pdf#page=7) · [Kafka partitions](https://kafka.apache.org/41/getting-started/introduction/) · [Kafka 4.0 metadata changes](https://kafka.apache.org/40/getting-started/upgrade/)

## Next

Previous: [Case Study: Messaging](../10-case-study-messaging/README.md) · Next: [Case Study: Elasticsearch](../12-case-study-elasticsearch/README.md) · Track overview: [Track: High-Level Design](../README.md)
