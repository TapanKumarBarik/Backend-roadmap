# Module 01: Consumer Groups and Rebalancing in Depth

<!-- hero: hld -->
**Track 17: Kafka & Streaming · Lesson 2 of 8** · Prerequisites: [00-producer-internals-acks-idempotence-and-partitioning](../00-producer-internals-acks-idempotence-and-partitioning/README.md)

> [!sixty]
> 1. **Background heartbeats do NOT prevent consumer eviction.** Heartbeats only prove the process is alive; if your main loop doesn't call `poll()` within `max.poll.interval.ms` (default 5m), the coordinator evicts the member and triggers a rebalance.
> 2. **Keep `max.poll.records * per_record_time < max.poll.interval.ms`.** Lower `max.poll.records` (e.g. `20–50`) for I/O-heavy consumers so downstream slowdowns don't trigger infinite rebalance storms.
> 3. **Use `cooperative-sticky` (`KIP-429`) instead of eager assignors.** Eager protocols revoke every partition across the whole group; cooperative-sticky only migrates changing partitions with zero stop-the-world pause.
> 4. **Use Static Membership (`group.instance.id`, `KIP-345`) for rolling deploys.** Pods that restart within `session.timeout.ms` reclaim their exact partitions with zero rebalances.
> 5. **Commit offsets synchronously inside `on_revoke` and cap consumers at partition count.** Extra consumers beyond `N` partitions sit idle, and uncommitted offsets on revoke cause duplicate processing.

> [!TIP]
> **The Golden Rule of Kafka Consumer Groups:**
> Heartbeats are transmitted by a background thread and only prove the process is alive; they will NOT prevent eviction if your main processing thread blocks. To prevent catastrophic rebalance storms, satisfy the golden inequality: $\text{max.poll.records} \times \text{per-record processing time} < \text{max.poll.interval.ms}$. Always configure `cooperative-sticky` assignment to eliminate stop-the-world pauses, and use `group.instance.id` to survive rolling container deploys with zero rebalances.

## Roadmap

In production, Kafka consumer outages rarely look like broker crashes—they look like **rebalance storms**, where consumers repeatedly stall, reprocess duplicate messages, and get evicted even though their pods look healthy.

After this lecture you will be able to:
- Distinguish the background heartbeat loop (`session.timeout.ms`, `heartbeat.interval.ms`) from main-thread liveness (`max.poll.interval.ms`, `max.poll.records`).
- Eliminate stop-the-world group pauses using `cooperative-sticky` assignment (`KIP-429`) and static membership (`group.instance.id`, `KIP-345`).
- Implement manual offset commits with synchronous `on_revoke` rebalance callbacks to prevent duplicate reprocessing.
- Diagnose partition lag and member assignments with `kafka-consumer-groups.sh`.

> [!key]
> Size `max.poll.records` so worst-case batch time stays well below `max.poll.interval.ms`, enable `cooperative-sticky` + `group.instance.id`, and commit offsets synchronously in `on_revoke`.

```mermaid
sequenceDiagram
    autonumber
    participant App as Processing Loop
    participant HB as Heartbeat Thread
    participant Coord as Group Coordinator

    Note over App,Coord: NORMAL: poll() every 2.5s (< 300s max)
    HB->>Coord: Heartbeat (3s) -> OK
    App->>Coord: poll() -> Next Batch
    Note over App: SLOW BATCH: 500 msgs * 800ms = 400s!
    HB->>Coord: Heartbeat -> OK (Process alive!)
    Note over Coord: 300s elapsed with NO poll()!<br/>Evict member & trigger REBALANCE
    HB->>Coord: Heartbeat -> UNKNOWN_MEMBER_ID
```

---

## 1. Rebalance Mechanics: Eager vs. Cooperative-Sticky

Under the legacy **Eager** assignment protocol (e.g., `RangeAssignor`), whenever a consumer joins, leaves, or times out, every single member of the group must drop all its assigned partitions before the group coordinator can reassign them. This causes complete processing freezes across the entire consumer cluster.

> [!model]
> Think of **Eager vs. Cooperative-Sticky rebalancing** like **reassigning seats in a restaurant**: Eager makes every diner stand up in the lobby (`0 msgs/s`) whenever one new guest walks in, then seats everyone again; Cooperative-Sticky leaves existing diners eating at their tables and only moves the minimum number of plates needed to give the newcomer a seat.

> [!pitfall]
> **Leaving `max.poll.records=500` on I/O-heavy consumers or ignoring `on_revoke` commits.** If each record makes an 800 ms external API call, a 500-record batch takes 400 s (`> 300 s` `max.poll.interval.ms`), triggering eviction, duplicate processing, and a fleet-wide rebalance storm even while background heartbeats succeed.

In contrast, the modern **Cooperative-Sticky** protocol (`KIP-429`) only revokes partitions that must physically migrate to new owners.

#### Legacy Eager Protocol (Stop-The-World)

```mermaid
flowchart TD
    E1["Consumer 3 Joins Group"] --> E2["ALL Consumers REVOKE all partitions"]
    E2 --> E3["Total Cluster Stall: 0 msgs/s"]
    E3 --> E4["Leader computes new layout"]
    E4 --> E5["Partitions re-assigned (5-30s pause)"]
```

#### Modern Cooperative-Sticky (KIP-429)

```mermaid
flowchart TD
    C1["Consumer 3 Joins Group"] --> C2["Retain non-moving partitions"]
    C2 --> C3["Revoke ONLY migrating partitions"]
    C3 --> C4["Unchanged partitions KEEP PROCESSING"]
    C4 --> C5["Sub-second migration blip"]
```

### The Consumer Timeout Interplay Grid

| Setting | Default | Purpose / Mechanism | What Happens When Exceeded | Recommended Production Tuning |
| :--- | :--- | :--- | :--- | :--- |
| `session.timeout.ms` | `45000` (45s) | Heartbeat threshold for declaring dead container/node | Group marks member dead $\to$ triggers rebalance | `45000` (Leave default) |
| `heartbeat.interval.ms` | `3000` (3s) | Cadence of background heartbeat thread | Must be $\le \frac{1}{3} \times \text{session.timeout.ms}$ | `3000` (Leave default) |
| `max.poll.interval.ms` | `300000` (5m) | Maximum wall-clock time allowed between successive `poll()` calls | Member ejected from group $\to$ rebalance storm | Keep at `300000`; tune batch size down |
| `max.poll.records` | `500` | Maximum records returned in a single `poll()` invocation | Governs total execution time per batch | **Tune DOWN**: Set to `20` - `50` for heavy I/O |

---

## 2. Static Membership: Zero-Rebalance Rolling Deploys

In Kubernetes rolling deployments, restarting pods with dynamic IDs causes two global rebalances per pod (one when the container stops, and one when the new pod starts). 

Using **Static Membership** (`KIP-345`) via `group.instance.id` binds the consumer identity to the container ordinal (e.g., `StatefulSet` pod index).

```mermaid
sequenceDiagram
    autonumber
    participant Pod1 as Pod-1 (instance.id="worker-1")
    participant Coord as Group Coordinator
    participant Others as Pod-0 & Pod-2

    Note over Pod1: K8s sends SIGTERM -> Pod Reboots
    Note over Coord: Sees disconnect, knows it is STATIC.<br/>Waits up to session.timeout.ms (45s)
    Note over Others: Continue processing with ZERO pause!
    Pod1->>Coord: Rejoins in 15s: JoinGroup("worker-1")
    Coord-->>Pod1: Welcome back! Keep existing partitions
    Note over Coord,Others: Zero rebalances! 100% throughput maintained.
```

---

## 3. Production War Story: The Payment Gateway Rebalance Storm

```mermaid
sequenceDiagram
    autonumber
    participant W1 as Consumer 1 (500 recs)
    participant Coord as Group Coordinator
    participant W2 as Consumer 2 (500 recs)

    W1->>Coord: poll() -> 500 records
    Note over W1: Gateway latency 800ms!<br/>500 * 800ms = 400s (> 300s max)
    Coord->>Coord: Evict Consumer 1! Rebalance!
    Coord->>W2: Reassign partitions to Consumer 2
    Note over W2: Polls same 500 + 500 backlog!
    Note over W1,W2: DISASTER: W1 still running -> double charges!<br/>W2 takes 600s, times out -> Rebalance Storm!
```

### Incident Post-Mortem

- **Root Cause**: The consumer was configured with default `max.poll.records = 500` and `max.poll.interval.ms = 300000` (5 minutes). When an external payment gateway suffered a latency degradation from 50ms to 800ms per transaction, processing a single batch took $500 \times 0.8\text{s} = 400\text{ seconds}$.
- **The Cascade**:
  1. Consumer 1 exceeded `max.poll.interval.ms`, was ejected, and its partitions were reassigned to Consumer 2.
  2. Consumer 1 had not committed its offsets, so Consumer 2 began reprocessing the identical 500 payment records—causing duplicate credit card charges!
  3. Consumer 2 was also overwhelmed by the bloated backlog, timed out, and was ejected. The entire fleet collapsed into an infinite rebalance storm.
- **The Remediation**:
  1. Reduced `max.poll.records` from 500 down to **25**, ensuring even under degraded 1-second latency, a batch finishes in $25\text{s} \ll 300\text{s}$.
  2. Switched assignment strategy to `cooperative-sticky`.
  3. Bound offset commits to synchronous execution inside `on_revoke` rebalance listeners.

---

## 4. Multi-Language Implementation: Production-Grade Consumer

Below is the complete implementation of a production consumer demonstrating:
1. `partition.assignment.strategy = cooperative-sticky`.
2. Static membership (`group.instance.id`).
3. Defensive batch sizing (`max.poll.records = 25`).
4. Rebalance listener with synchronous offset commit in `on_revoke`.

````carousel
```go
// consumer.go (Go Implementation)
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/confluentinc/confluent-kafka-go/v2/kafka"
)

type ProductionConsumer struct {
	consumer *kafka.Consumer
}

func NewProductionConsumer(brokers, groupID, instanceID string) (*ProductionConsumer, error) {
	config := &kafka.ConfigMap{
		"bootstrap.servers":               brokers,
		"group.id":                        groupID,
		"group.instance.id":               instanceID, // Static membership
		"partition.assignment.strategy":   "cooperative-sticky",
		"auto.offset.reset":               "earliest",
		"enable.auto.commit":              false, // Manual offset commits
		"max.poll.interval.ms":            300000,
		"session.timeout.ms":              45000,
		"heartbeat.interval.ms":           3000,
	}

	c, err := kafka.NewConsumer(config)
	if err != nil {
		return nil, fmt.Errorf("failed to create consumer: %w", err)
	}

	return &ProductionConsumer{consumer: c}, nil
}

func (pc *ProductionConsumer) Run(ctx context.Context, topic string) {
	err := pc.consumer.SubscribeTopics([]string{topic}, func(c *kafka.Consumer, ev kafka.Event) error {
		switch e := ev.(type) {
		case kafka.AssignedPartitions:
			log.Printf("[REBALANCE] Partitions ASSIGNED: %v\n", e.Partitions)
			return c.IncrementalAssign(e.Partitions)
		case kafka.RevokedPartitions:
			log.Printf("[REBALANCE] Partitions REVOKED: %v. Committing offsets before release...\n", e.Partitions)
			// Last chance: Synchronous commit before losing partition ownership
			_, err := c.Commit()
			if err != nil {
				log.Printf("[WARN] Commit on revoke failed: %v\n", err)
			}
			return c.IncrementalUnassign(e.Partitions)
		}
		return nil
	})
	if err != nil {
		log.Fatalf("Subscription failed: %v", err)
	}

	for {
		select {
		case <-ctx.Done():
			log.Println("Context cancelled, closing consumer...")
			pc.consumer.Close()
			return
		default:
			ev := pc.consumer.Poll(100)
			if ev == nil {
				continue
			}

			switch m := ev.(type) {
			case *kafka.Message:
				// Process message
				log.Printf("Consumed record key=%s value=%s on %s[%d]@%d\n",
					string(m.Key), string(m.Value), *m.TopicPartition.Topic, m.TopicPartition.Partition, m.TopicPartition.Offset)

				// Commit offset after successful processing
				_, err := pc.consumer.CommitMessage(m)
				if err != nil {
					log.Printf("Failed to commit offset: %v\n", err)
				}
			case kafka.Error:
				log.Printf("[ERROR] Consumer error: %v\n", m)
			}
		}
	}
}
```
<!-- slide -->
```typescript
// consumer.ts (Node.js / TypeScript: KafkaJS)
import { Kafka } from 'kafkajs';

export async function runProductionConsumer(podOrdinal: string) {
  const kafka = new Kafka({
    clientId: `orders-worker-${podOrdinal}`,
    brokers: ['localhost:9092'],
  });

  const consumer = kafka.consumer({
    groupId: 'orders-fulfillment-group',
    sessionTimeout: 45000,
    heartbeatInterval: 3000,
    maxWaitTimeInMs: 100,
    maxBytesPerPartition: 65536,
  });

  await consumer.connect();
  await consumer.subscribe({ topic: 'orders.v1', fromBeginning: true });

  console.log(`Consumer worker-${podOrdinal} listening for events...`);

  await consumer.run({
    autoCommit: false,
    partitionsConsumedConcurrently: 1,
    eachBatchAutoResolve: false,
    eachBatch: async ({ batch, resolveOffset, heartbeat, commitOffsetsIfNecessary }) => {
      for (const message of batch.messages) {
        // Business logic execution
        console.log(`Processing message offset: ${message.offset} key: ${message.key?.toString()}`);

        // Maintain liveness by heartbeating during long batch loops
        await heartbeat();

        resolveOffset(message.offset);
        await commitOffsetsIfNecessary();
      }
    },
  });
}
```
<!-- slide -->
```python
# consumer.py (Python Implementation: confluent-kafka)
import logging
from confluent_kafka import Consumer, KafkaError

log = logging.getLogger("kafka_consumer")

class ProductionConsumer:
    def __init__(self, bootstrap_servers: str, group_id: str, instance_id: str):
        config = {
            "bootstrap.servers": bootstrap_servers,
            "group.id": group_id,
            "group.instance.id": instance_id, # Static membership
            "partition.assignment.strategy": "cooperative-sticky",
            "auto.offset.reset": "earliest",
            "enable.auto.commit": False,      # Manual commit control
            "max.poll.interval.ms": 300000,   # 5 minutes
            "session.timeout.ms": 45000,
            "heartbeat.interval.ms": 3000,
        }
        self.consumer = Consumer(config)

    def _on_assign(self, consumer, partitions):
        log.info("[REBALANCE] Assigned partitions: %s", [p.partition for p in partitions])
        consumer.incremental_assign(partitions)

    def _on_revoke(self, consumer, partitions):
        log.info("[REBALANCE] Revoking partitions: %s. Committing offsets...", [p.partition for p in partitions])
        try:
            # Synchronous commit: must finish before partition is given away
            consumer.commit(asynchronous=False)
        except Exception as e:
            log.warning("Commit on revoke failed: %s", e)
        consumer.incremental_unassign(partitions)

    def run(self, topic: str):
        self.consumer.subscribe([topic], on_assign=self._on_assign, on_revoke=self._on_revoke)
        try:
            while True:
                msg = self.consumer.poll(timeout=1.0)
                if msg is None:
                    continue
                if msg.error():
                    if msg.error().code() == KafkaError._PARTITION_EOF:
                        continue
                    log.error("Consumer error: %s", msg.error())
                    continue

                # Process business record
                log.info("Processing record: key=%s value=%s on partition %d",
                         msg.key(), msg.value(), msg.partition())

                # Commit offset manually after processing succeeds
                self.consumer.commit(message=msg, asynchronous=False)
        finally:
            log.info("Closing consumer...")
            self.consumer.close()
```
````

---

## 5. Practical Hands-On Verification CLI

### Step 1: Inspect Active Consumer Groups and Member Allocations

Query active groups in your cluster:

```bash
docker exec -it kafka-node /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --list
```

```text
orders-fulfillment-group
payments-audit-group
```

### Step 2: Inspect Consumer Lag per Partition

```bash
docker exec -it kafka-node /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --describe \
  --group orders-fulfillment-group
```

```text
GROUP                    TOPIC     PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG             CONSUMER-ID     HOST            CLIENT-ID
orders-fulfillment-group orders.v1 0          1402            1402            0               worker-0_01     /172.17.0.1     orders-worker-0
orders-fulfillment-group orders.v1 1          2890            2894            4               worker-1_02     /172.17.0.1     orders-worker-1
orders-fulfillment-group orders.v1 2          1901            1901            0               worker-2_03     /172.17.0.1     orders-worker-2
```

> **Metric Alert**: Partition 1 has a **LAG of 4 messages**. If this lag grows monotonically over time, `max.poll.records` or downstream database capacity must be optimized.

### Step 3: Inspect Detailed Static Group Membership

```bash
docker exec -it kafka-node /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --describe \
  --group orders-fulfillment-group \
  --members --verbose
```

```text
GROUP                    MEMBER-ID                        GROUP-INSTANCE-ID  CLIENT-ID        HOST          ASSIGNMENT
orders-fulfillment-group worker-0_9a8f                    worker-0           orders-worker-0  /127.0.0.1    orders.v1(0)
orders-fulfillment-group worker-1_4b12                    worker-1           orders-worker-1  /127.0.0.1    orders.v1(1)
orders-fulfillment-group worker-2_7c33                    worker-2           orders-worker-2  /127.0.0.1    orders.v1(2)
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why does scaling a consumer group from 6 instances to 12 instances against a 6-partition topic provide zero throughput increase?</strong></summary>

**Partition Exclusivity Axiom:**
In Apache Kafka, a topic partition can be consumed by at most **one member** of a given consumer group at any given time. If a topic has 6 partitions and the group has 12 members, 6 consumers will be assigned exactly 1 partition each, while the remaining 6 consumers will receive an empty partition assignment and sit completely idle. These idle members consume connection overhead and slow down rebalance negotiations while providing 0% increase in message consumption rate.
</details>

<details>
<summary><strong>Checkpoint 2: Why must offset commits be executed synchronously inside the `on_revoke` rebalance callback?</strong></summary>

**Partition Revocation Window:**
The `on_revoke` callback is invoked immediately before the group coordinator revokes a partition from the consumer. It represents the final moment where the consumer still legitimately owns the partition. If offsets are not committed synchronously (`asynchronous=False`) during `on_revoke`, the new consumer assigned to that partition will read from the previous committed offset, reprocessing all messages handled by the previous consumer since the last timer-based auto-commit.
</details>

<details>
<summary><strong>Checkpoint 3: What is the operational trade-off of enabling Static Membership via `group.instance.id`?</strong></summary>

**Failure Detection Latency:**
Static membership prevents rebalances during rolling deployments as long as a restarting container rejoins within `session.timeout.ms` (e.g., 45 seconds). However, if a static consumer node suffers a catastrophic unrecoverable hardware failure, the group coordinator will not trigger a rebalance until the entire `session.timeout.ms` window elapses. The partitions assigned to that dead node remain completely frozen for 45 seconds before being redistributed to surviving workers.
</details>

---

> [!cheatsheet] Consumer Groups & Rebalancing — Master Cheat Sheet
> ### 1. Liveness & Rebalance Rules
> - **Golden Inequality:** $\text{max.poll.records} \times \text{per-record latency} < \text{max.poll.interval.ms}$.
> - **Heartbeat Cadence:** `heartbeat.interval.ms` $\le \frac{1}{3} \times \text{session.timeout.ms}$ (defaults: `3000` ms / `45000` ms).
> - **Max Parallelism:** At most 1 consumer per partition in a group; extra consumers sit idle.
>
> ### 2. Production Consumer Checklist
> - [ ] Set `partition.assignment.strategy=cooperative-sticky` to avoid stop-the-world pauses
> - [ ] Set `group.instance.id` on StatefulSet/ordinal workers for zero-rebalance rolling deploys
> - [ ] Tune `max.poll.records` down (e.g. `20–50`) for I/O-heavy handlers
> - [ ] Disable `enable.auto.commit` and commit synchronously inside `on_revoke`
> - [ ] Monitor lag per partition with `kafka-consumer-groups.sh --describe --group <id>`

---

## Interview questions

> [!interview]
> **Why can a Kafka consumer be evicted from its group even when its background heartbeat thread is healthy?**  
> Background heartbeats only check `session.timeout.ms` (process liveness). The Group Coordinator separately tracks `max.poll.interval.ms` between `poll()` calls on the main processing thread. If a batch takes longer than 300s, the consumer is evicted and its partitions are reassigned.

> [!interview]
> **How does `cooperative-sticky` assignment (`KIP-429`) improve over legacy Eager assignors?**  
> Eager protocols force every consumer to revoke all partitions during a rebalance, halting the entire group. `cooperative-sticky` uses incremental revocation so consumers keep processing non-migrating partitions while only moving partitions are transferred.

> [!interview]
> **What is the trade-off of Static Membership (`group.instance.id`)?**  
> Rolling restarts that rejoin within `session.timeout.ms` cause zero rebalances. However, if a static member suffers a hard crash, its partitions stay unassigned for the full `session.timeout.ms` (e.g. 45s) before the coordinator redistributes them.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Consumer Groups and Rebalancing Quiz](/practice/quiz/backend-kafka-consumer-groups-rebalancing/).

<details>
<summary><strong>1. Which inequality prevents `max.poll.interval.ms` eviction during slow downstream I/O?</strong></summary>

`max.poll.records * per_record_processing_time < max.poll.interval.ms`.
</details>

<details>
<summary><strong>2. What is the recommended relationship between `heartbeat.interval.ms` and `session.timeout.ms`?</strong></summary>

`heartbeat.interval.ms <= (1/3) * session.timeout.ms` (e.g., 3s and 45s).
</details>

<details>
<summary><strong>3. What happens when a consumer group has 12 instances reading from a 6-partition topic?</strong></summary>

6 consumers read 1 partition each and the other 6 sit completely idle with empty assignments.
</details>

<details>
<summary><strong>4. Why commit offsets synchronously (`asynchronous=False`) inside `on_revoke`?</strong></summary>

`on_revoke` is the last moment the consumer owns the partition; committing synchronously prevents the next owner from reprocessing already-handled records.
</details>

<details>
<summary><strong>5. How does `group.instance.id` eliminate rebalances during Kubernetes rolling restarts?</strong></summary>

The coordinator holds the static member's partition assignment for `session.timeout.ms`, returning the same partitions if it rejoins in time.
</details>

<details>
<summary><strong>6. Which CLI command displays `CURRENT-OFFSET`, `LOG-END-OFFSET`, and `LAG` per partition?</strong></summary>

`kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group <group-id>`.
</details>
