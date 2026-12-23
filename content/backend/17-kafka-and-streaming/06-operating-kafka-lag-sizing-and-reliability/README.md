# Module 06: Operating Kafka — Lag, Sizing and Reliability

<!-- hero: hld -->
**Track 17: Kafka & Streaming · Lesson 7 of 8** · Prerequisites: [00-producer-internals-acks-idempotence-and-partitioning](../00-producer-internals-acks-idempotence-and-partitioning/README.md), [01-consumer-groups-and-rebalancing-in-depth](../01-consumer-groups-and-rebalancing-in-depth/README.md)

> [!sixty]
> 1. **Never alert on aggregate `sum(kafka_consumergroup_lag)` across a group.** One frozen poison-pill partition gets masked by 47 healthy partitions; always alert on **`max by (partition)`** converted to time ($\text{lag\_seconds} = \text{lag\_records} / \text{rate}$) and its derivative ($\text{deriv}(\text{lag}) > 0$).
> 2. **Size partition counts up front using $\max(T/P, T/C, K) \times 1.3$.** Adding partitions later changes `hash(key) % N` and breaks per-key ordering; over-partitioning inflates open file handles and broker failover recovery time.
> 3. **Separate transient errors from permanent poison pills.** Retry transient DB/network blips with exponential backoff, then route permanent decode/schema failures to a **Dead-Letter Queue (DLQ)** with diagnostic headers (`original_topic`, `original_partition`, `original_offset`, `error_reason`) and commit the offset.
> 4. **Never enable `unclean.leader.election.enable=true` on durable topics.** Electing an out-of-sync replica when all ISR members fail silently truncates committed messages.
> 5. **Know the DLQ ordering trade-off.** Advancing past a poison pill unblocks the partition, but skips that key's failed event—so systems with strict per-key state machines must pause and page instead of auto-skipping.

> [!TIP]
> **The Golden Rule of Kafka Production Operations:**
> Never monitor consumer lag as an aggregate group record count—a single poisoned partition will freeze while 49 healthy partitions mask the failure. Always evaluate lag **per-partition converted to time** ($\text{lag\_seconds} = \text{lag\_records} / \text{processing\_rate}$) and alert on its derivative ($\text{deriv}(\text{lag}) > 0$). To prevent infinite partition blockades, classify transient vs. permanent errors and route unparseable poison pills to a Dead-Letter Queue (DLQ) with rich diagnostic headers.

## Roadmap

In production, Kafka outages rarely announce themselves with a broker crash—they happen when one poison-pill message freezes Partition 7 for six hours while aggregate group dashboards stay green, or when a rushed `unclean.leader.election` silently drops committed orders.

After this lecture you will be able to:
- Replace misleading raw group lag sums with per-partition time lag (`lag_seconds`) and rate-of-change alerts (`deriv(kafka_consumergroup_lag[10m]) > 0`).
- Size topic partition counts up front (`max(T/P, T/C, K) * 1.3`) while avoiding over-partitioning failover penalties.
- Implement resilient consumers that retry transient errors and route permanent poison pills to a header-annotated DLQ.
- Monitor critical broker health signals (`UnderReplicatedPartitions`, `OfflinePartitionsCount`, `ActiveControllerCount`).

> [!key]
> Alert on per-partition lag in seconds and `deriv(lag) > 0` (never aggregate group sums), size partitions up front, and route permanent poison pills to a header-annotated DLQ.

<!-- play: kafka-partition-lag -->

```mermaid
sequenceDiagram
    autonumber
    participant Cons as Microservice Consumer
    participant Part as Partition 4 (Offset 8901)
    participant DLQ as orders.v1.DLQ + Metrics

    Cons->>Part: poll() -> Offset 8901 (Malformed JSON!)
    Note over Cons: Retry 3x (backoff) -> Permanent Error!
    Cons->>DLQ: Produce to DLQ (orig_topic, partition, offset, trace)
    Cons->>Part: Commit Offset 8902 (Unblocks Partition 4!)
    Cons->>DLQ: Inc(kafka_consumer_dlq_routed_total)
    Note over Part: Partition unblocked! Healthy backlog resumes.
```

---

## 1. Lag Measurement: Records vs. Time Derivative

Monitoring consumer lag purely by raw message count is one of the most widespread operational anti-patterns:

> [!model]
> Think of **aggregate group lag vs. per-partition lag** like **average checkout wait time across 48 supermarket lanes**: if Lane 7's register jams completely while Lanes 1–6 and 8–48 move at 0 seconds, the store-wide average looks fine—even while customers in Lane 7 stand frozen for six hours. Per-partition `max by (partition)` monitoring catches the jammed lane within minutes.

> [!pitfall]
> **Catching `except Exception:` in an infinite retry loop without a DLQ, or enabling `unclean.leader.election.enable=true`.** Infinite retries on a malformed record freeze that partition forever; `unclean.leader.election.enable=true` lets an out-of-sync follower become leader and silently truncate committed records.
- A lag of **10,000 records** on a high-throughput stream processing 20,000 req/sec represents **0.5 seconds** of lag (Healthy).
- A lag of **500 records** on a downstream payment batch consumer processing 2 req/sec represents **4.1 minutes** of lag (Severe Degradation).

#### Anti-Pattern: Raw Group Count

```mermaid
flowchart TD
    R1["Group Lag: 2,500 records"] --> R2["Dashboard: GREEN (Looks normal)"]
    R2 -. "Hidden Reality" .-> R3["P0-P11: Lag 0<br/>P12: Lag 2,500 (STUCK 6 HOURS!)"]
```

#### Production Standard: Time & Rate Derivative

```mermaid
flowchart TD
    T1["lag_seconds = lag_records / rate"] --> T3["Alert fires within 3 minutes<br/>of consumption stalling!"]
    T2["deriv(kafka_consumergroup_lag[10m]) > 0"] --> T3
```

### Kafka Metric Taxonomy & Alerting Thresholds

| Metric Name | Source | Alert Condition | Operational Severity | Root Cause / Meaning |
| :--- | :--- | :--- | :--- | :--- |
| `UnderReplicatedPartitions` | Broker | `> 0` for 5m | **P1 (Page)** | One or more broker replicas fell out of ISR. Durability degraded. |
| `OfflinePartitionsCount` | Broker | `> 0` | **P0 (Critical)** | Partition has no leader. Reads and writes fail immediately. |
| `ActiveControllerCount` | Broker | `!= 1` | **P0 (Critical)** | Split-brain ($>1$) or dead cluster controller ($0$). |
| `kafka_consumer_lag_seconds` | Consumer | `> 300s` (5m) | **P2 (Ticket/Slack)** | Consumer falling unacceptably far behind real time. |
| `deriv(kafka_consumergroup_lag[10m])` | Consumer | `> 0` sustained | **P1 (Page)** | Ingestion rate exceeds consumption rate; lag will grow infinitely. |
| `kafka_consumer_dlq_routed_total` | Consumer | `rate() > 0` | **P2 (Ticket)** | Malformed poison pill or bug encountered and parked in DLQ. |

---

## 2. Partition Sizing: The Once-and-For-All Decision

As established in Module 00, adding partitions to an existing keyed topic changes the hash modulus, breaking per-key FIFO ordering. Therefore, partition counts must be sized accurately up front.

```mermaid
flowchart TD
    Inputs["Capacity Inputs:<br/>T: Target MB/s or msg/s | P: ~20 MB/s per partition<br/>C: Consumer Thread Rate | K: Peak Consumer Replicas"] --> Calc["Formula:<br/>Partitions = max(T/P, T/C, K) * 1.3"]
    Calc --> SafeCount["Sized Partition Count (e.g., 12 or 24)"]
```

### The Tradeoffs of Over-Partitioning

While under-partitioning creates a hard bottleneck on concurrency, extreme over-partitioning carries substantial hidden costs:
- **Broker Memory & Open File Handles**: Each partition maps to at least 2 file handles (`.log` and `.index`) per segment on disk.
- **Failover / Leader Election Latency**: When a broker restarts, it must elect leaders for all its hosted partitions. Recovering 8,000 partitions takes 20$\times$ longer than recovering 400 partitions.
- **End-to-End Latency**: Client memory is partitioned across accumulators; more partitions require larger memory pools to maintain batching efficiency.

---

## 3. Production War Story: The Six-Hour Poison Pill Blackout

```mermaid
sequenceDiagram
    autonumber
    participant Prod as Checkout Prod
    participant Broker as Kafka (48p)
    participant Worker as Consumer (P7)

    Prod->>Broker: Malformed Unicode -> Partition 7
    Worker->>Broker: Fetch Off 49021 -> DecodeError!
    Note over Worker: Retries forever -> P7 frozen!
    Worker->>Broker: Fetch Off 49021 (Infinite loop)
    Note over Broker,Worker: 47p lag=0, P7 lag=1,800 -> Dashboard GREEN!<br/>6 HOURS: $2.1M fraud loss!
```

### Incident Post-Mortem

- **Root Cause**: A single malformed Unicode transaction landed on Partition 7. The consumer code wrapped the processing loop in a naive `except Exception:` block that slept and retried the exact same message indefinitely without incrementing offsets.
- **Why It Took 6 Hours to Detect**: The on-call SRE dashboard monitored `sum(kafka_consumergroup_lag)` across the group. Because the other 47 partitions were processing normally with near-zero lag, the aggregate number stayed around 1,800 records.
- **The Remediation**:
  1. Updated the consumer to categorize errors: transient database timeouts retry up to 3 times; permanent schema/JSON decode errors route immediately to a **Dead Letter Queue (`fraud.events.DLQ`)**.
  2. Injected diagnostic headers into the DLQ message (`original_partition`, `original_offset`, `error_traceback`).
  3. Replaced aggregate group lag alerts with **`max by (partition) (kafka_consumergroup_lag)`**.

---

## 4. Multi-Language Implementation: Production DLQ Consumer

Below is the complete implementation of a production-grade consumer featuring:
1. Error classification (Transient vs. Permanent).
2. Exponential backoff for transient database network glitches.
3. Dead Letter Queue routing with diagnostic metadata headers for permanent failures.
4. Offset commitment after safe DLQ offloading.

````carousel
```go
// dlq_consumer.go (Go Implementation)
package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"time"

	"github.com/confluentinc/confluent-kafka-go/v2/kafka"
)

var ErrPermanent = errors.New("permanent unrecoverable data error")
var ErrTransient = errors.New("transient network error")

type ResilientConsumer struct {
	consumer *kafka.Consumer
	producer *kafka.Producer
	dlqTopic string
}

func (rc *ResilientConsumer) HandleMessage(msg *kafka.Message) {
	const maxRetries = 3
	var err error

	for attempt := 1; attempt <= maxRetries; attempt++ {
		err = rc.processBusinessLogic(msg.Value)
		if err == nil {
			// Success: Commit offset
			rc.consumer.CommitMessage(msg)
			return
		}

		if errors.Is(err, ErrPermanent) {
			log.Printf("[PERMANENT ERROR] Bypassing retries for offset %d: %v\n", msg.TopicPartition.Offset, err)
			break
		}

		// Exponential Backoff for transient failures
		time.Sleep(time.Duration(1<<attempt) * 100 * time.Millisecond)
	}

	// Route to Dead Letter Queue (DLQ)
	rc.routeToDLQ(msg, err)
	// Commit offset to prevent blocking partition
	rc.consumer.CommitMessage(msg)
}

func (rc *ResilientConsumer) routeToDLQ(origMsg *kafka.Message, reason error) {
	headers := []kafka.Header{
		{Key: "original_topic", Value: []byte(*origMsg.TopicPartition.Topic)},
		{Key: "original_partition", Value: []byte(fmt.Sprintf("%d", origMsg.TopicPartition.Partition))},
		{Key: "original_offset", Value: []byte(fmt.Sprintf("%d", origMsg.TopicPartition.Offset))},
		{Key: "error_reason", Value: []byte(reason.Error())},
		{Key: "failed_at", Value: []byte(time.Now().UTC().Format(time.RFC3339))},
	}

	rc.producer.Produce(&kafka.Message{
		TopicPartition: kafka.TopicPartition{Topic: &rc.dlqTopic, Partition: kafka.PartitionAny},
		Key:            origMsg.Key,
		Value:          origMsg.Value,
		Headers:        headers,
	}, nil)
	rc.producer.Flush(1000)
	log.Printf("[DLQ] Message key=%s successfully routed to %s\n", string(origMsg.Key), rc.dlqTopic)
}

func (rc *ResilientConsumer) processBusinessLogic(payload []byte) error {
	if string(payload) == "POISON_PILL" {
		return ErrPermanent
	}
	return nil
}
```
<!-- slide -->
```typescript
// dlqConsumer.ts (Node.js / TypeScript: KafkaJS)
import { Kafka, Consumer, Producer } from 'kafkajs';

export class ResilientDLQConsumer {
  private kafka: Kafka;
  private consumer: Consumer;
  private producer: Producer;
  private dlqTopic: string;

  constructor(brokers: string[], dlqTopic: string) {
    this.kafka = new Kafka({ clientId: 'resilient-worker', brokers });
    this.consumer = this.kafka.consumer({ groupId: 'orders-dlq-group' });
    this.producer = this.kafka.producer();
    this.dlqTopic = dlqTopic;
  }

  async run(topic: string) {
    await this.consumer.connect();
    await this.producer.connect();
    await this.consumer.subscribe({ topic, fromBeginning: true });

    await this.consumer.run({
      autoCommit: false,
      eachMessage: async ({ topic, partition, message }) => {
        try {
          this.executeBusinessLogic(message.value?.toString());
        } catch (err: any) {
          console.error(`Failed processing offset ${message.offset}. Routing to DLQ:`, err.message);

          // Produce to Dead-Letter Queue with Diagnostic Headers
          await this.producer.send({
            topic: this.dlqTopic,
            messages: [
              {
                key: message.key,
                value: message.value,
                headers: {
                  original_topic: topic,
                  original_partition: partition.toString(),
                  original_offset: message.offset,
                  error_message: err.message,
                  failed_at: new Date().toISOString(),
                },
              },
            ],
          });
        }

        // Commit offset to unblock the partition
        await this.consumer.commitOffsets([
          { topic, partition, offset: (BigInt(message.offset) + BigInt(1)).toString() },
        ]);
      },
    });
  }

  private executeBusinessLogic(payload?: string) {
    if (!payload || payload.includes('POISON_PILL')) {
      throw new Error('ERR_MALFORMED_JSON: Poison pill detected');
    }
  }
}
```
<!-- slide -->
```python
# dlq_consumer.py (Python Implementation: confluent-kafka)
import logging
import traceback
from datetime import datetime, timezone
from confluent_kafka import Consumer, Producer

log = logging.getLogger("dlq_consumer")

class PermanentError(Exception): pass
class TransientError(Exception): pass

class ResilientDLQConsumer:
    def __init__(self, bootstrap_servers: str, group_id: str, dlq_topic: str):
        self.dlq_topic = dlq_topic
        self.consumer = Consumer({
            "bootstrap.servers": bootstrap_servers,
            "group.id": group_id,
            "enable.auto.commit": False,
            "auto.offset.reset": "earliest",
        })
        self.producer = Producer({"bootstrap.servers": bootstrap_servers})

    def route_to_dlq(self, msg, error_str: str):
        headers = [
            ("original_topic", msg.topic().encode("utf-8")),
            ("original_partition", str(msg.partition()).encode("utf-8")),
            ("original_offset", str(msg.offset()).encode("utf-8")),
            ("error", error_str[:500].encode("utf-8")),
            ("failed_at", datetime.now(timezone.utc).isoformat().encode("utf-8")),
        ]
        self.producer.produce(
            topic=self.dlq_topic,
            key=msg.key(),
            value=msg.value(),
            headers=headers
        )
        self.producer.flush()
        log.warning("[DLQ] Parked poisoned message key=%s offset=%d into %s",
                    msg.key(), msg.offset(), self.dlq_topic)

    def process(self, payload: bytes):
        if payload == b"POISON_PILL":
            raise PermanentError("Malformed JSON payload cannot be parsed")

    def run(self, topic: str):
        self.consumer.subscribe([topic])
        try:
            while True:
                msg = self.consumer.poll(1.0)
                if msg is None or msg.error():
                    continue

                try:
                    self.process(msg.value())
                except PermanentError as e:
                    self.route_to_dlq(msg, str(e))
                except Exception as e:
                    self.route_to_dlq(msg, traceback.format_exc())

                # Always commit offset to allow partition to advance
                self.consumer.commit(message=msg, asynchronous=False)
        finally:
            self.consumer.close()
```
````

---

## 5. Practical Hands-On Verification CLI

### Step 1: Create Main Topic and Dedicated DLQ Topic

```bash
docker exec -it kafka-node /opt/kafka/bin/kafka-topics.sh \
  --create --topic orders.inbound --partitions 3 --bootstrap-server localhost:9092

docker exec -it kafka-node /opt/kafka/bin/kafka-topics.sh \
  --create --topic orders.DLQ --partitions 3 --bootstrap-server localhost:9092
```

### Step 2: Simulate Poison Pill Injection

Produce 2 valid records, 1 poison pill, and 2 subsequent valid records:

```python
from confluent_kafka import Producer
p = Producer({'bootstrap.servers': 'localhost:9092'})

p.produce('orders.inbound', key=b'ord-1', value=b'VALID_ORDER_1')
p.produce('orders.inbound', key=b'ord-2', value=b'VALID_ORDER_2')
p.produce('orders.inbound', key=b'ord-3', value=b'POISON_PILL')
p.produce('orders.inbound', key=b'ord-4', value=b'VALID_ORDER_4')
p.produce('orders.inbound', key=b'ord-5', value=b'VALID_ORDER_5')
p.flush()
```

### Step 3: Run Consumer and Inspect Dead Letter Queue Contents

Run the consumer script. Then inspect the `orders.DLQ` topic with headers printed:

```bash
docker exec -it kafka-node /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic orders.DLQ \
  --from-beginning \
  --property print.headers=true \
  --property print.key=true \
  --timeout-ms 5000
```

```text
original_topic:orders.inbound,original_partition:0,original_offset:2,error:Malformed JSON payload cannot be parsed,failed_at:2026-11-09T18:30:00Z	ord-3	POISON_PILL
```

> **Notice**: The poisoned message `ord-3` was isolated into the DLQ with full diagnostic lineage, and the main consumer proceeded to successfully process `ord-4` and `ord-5`.

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why does alerting on group-summed lag (`sum(kafka_consumergroup_lag)`) fail during partial consumer failures?</strong></summary>

**Aggregate Dilution Masking:**
When a consumer group processes a 32-partition topic, healthy partitions continuously ingest and commit messages, maintaining low lag. If a poison pill or crash freezes partition 4, its lag will grow by a few hundred messages per minute. In an aggregate sum where 31 healthy partitions fluctuate by thousands of messages, a linear rise of 500 records on partition 4 is completely invisible. Alerting must evaluate the maximum across individual partitions: `max by (consumergroup, topic, partition) (kafka_consumergroup_lag)`.
</details>

<details>
<summary><strong>Checkpoint 2: What is the risk of enabling `unclean.leader.election.enable = true`?</strong></summary>

**Silent Irreversible Data Loss:**
If all brokers currently in the In-Sync Replica (ISR) set fail or become unreachable, setting `unclean.leader.election.enable = true` allows Kafka to elect an out-of-sync replica (a broker that was lagging behind) as the new partition leader. Any committed messages that were written to the former leader but never replicated to this lagging broker are permanently truncated from the log. Downstream consumers will observe silent message drops.
</details>

<details>
<summary><strong>Checkpoint 3: What trade-off is accepted when routing a poison pill to a DLQ instead of stopping the partition?</strong></summary>

**Out-of-Order Message Processing:**
When a poisoned record for `account_id = "A-1"` is routed to a DLQ and the consumer advances its offset, the consumer proceeds to process subsequent messages for `account_id = "A-1"`. If message 1 was `DebitAccount` and message 2 was `CloseAccount`, skipping message 1 and processing message 2 violates per-key business sequentiality. Systems requiring strict per-key invariants must pause partition consumption and page an operator rather than automatically routing to a DLQ.
</details>

---

> [!cheatsheet] Operating Kafka: Lag, Sizing & Reliability — Master Cheat Sheet
> ### 1. Telemetry, Sizing & DLQ Rules
> - **Lag Alerting:** Monitor `max by (partition) (lag_seconds)` and `deriv(kafka_consumergroup_lag[10m]) > 0`—never group sums.
> - **Broker P0/P1 Signals:** `OfflinePartitionsCount > 0` (P0), `ActiveControllerCount != 1` (P0), `UnderReplicatedPartitions > 0` for 5m (P1).
> - **Partition Sizing:** $\text{Partitions} = \max(T/P, T/C, K) \times 1.3$.
>
> ### 2. Production Operations Checklist
> - [ ] Alert on per-partition lag time (`> 300s`) and positive lag derivative (`deriv > 0`)
> - [ ] Classify transient vs. permanent errors; route permanent poison pills to `<topic>.DLQ`
> - [ ] Attach `original_topic`, `original_partition`, `original_offset`, `error_reason`, and `failed_at` headers to DLQ records
> - [ ] Keep `unclean.leader.election.enable=false` to prevent silent data truncation
> - [ ] Size partition counts once up front without extreme over-partitioning

---

## Interview questions

> [!interview]
> **Why is alerting on `sum(kafka_consumergroup_lag)` dangerous in production?**  
> On a 48-partition topic, 47 healthy partitions with fluctuating near-zero lag mask a single poisoned partition whose lag climbs steadily—hiding a complete partition stall for hours. Always alert on `max by (partition)` converted to time (`lag_records / processing_rate`) and its derivative (`deriv(lag) > 0`).

> [!interview]
> **What happens if you over-partition a Kafka cluster (e.g., 8,000 partitions per broker instead of 400)?**  
> Every partition requires open `.log` and `.index` file handles, per-partition producer accumulator memory, and leader election work on broker restarts. Recovering 8,000 partitions takes ~20× longer than 400, inflating failover unavailability and tail latency.

> [!interview]
> **What is the consistency trade-off when routing a poison pill to a Dead-Letter Queue (DLQ) and committing the offset?**  
> Routing to a DLQ unblocks the partition for other keys, but breaks strict per-key ordering for the failed key because subsequent events (e.g., `CloseAccount` after a failed `DebitAccount`) are still processed. Financial state machines with strict per-key invariants must pause and page rather than auto-skip.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Operating Kafka: Lag, Sizing and Reliability Quiz](/practice/quiz/backend-kafka-operating-lag-sizing/).

<details>
<summary><strong>1. Why is raw message count lag misleading across different topics?</strong></summary>

10,000 messages at 20,000 msg/s is 0.5 seconds of lag, whereas 500 messages at 2 msg/s is 4.1 minutes of severe degradation; converting to `lag_seconds` normalizes for throughput.
</details>

<details>
<summary><strong>2. Which PromQL aggregation catches a single frozen poison-pill partition?</strong></summary>

`max by (consumergroup, topic, partition) (kafka_consumergroup_lag)` (and `deriv(...[10m]) > 0`).
</details>

<details>
<summary><strong>3. Which broker metrics indicate P0 critical cluster outages?</strong></summary>

`OfflinePartitionsCount > 0` (partition has no leader) and `ActiveControllerCount != 1` (dead controller or split-brain).
</details>

<details>
<summary><strong>4. What does `T`, `P`, `C`, and `K` stand for in the partition sizing formula `max(T/P, T/C, K) * 1.3`?</strong></summary>

`T` = target throughput, `P` = throughput per partition (~20 MB/s), `C` = single consumer thread rate, and `K` = peak consumer replicas.
</details>

<details>
<summary><strong>5. What diagnostic headers should a consumer attach when routing a poison pill to a DLQ?</strong></summary>

`original_topic`, `original_partition`, `original_offset`, `error_reason`/`error`, and `failed_at`.
</details>

<details>
<summary><strong>6. What happens if `unclean.leader.election.enable=true` and all ISR brokers go down?</strong></summary>

Kafka elects an out-of-sync lagging replica as leader, permanently truncating any committed records that had not yet replicated to it.
</details>
