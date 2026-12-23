# Module 00: Producer Internals — Acks, Idempotence and Partitioning

<!-- hero: hld -->
**Track 17: Kafka & Streaming · Lesson 1 of 8** · Prerequisites: [Event-Driven Architecture & Kafka](../../10-messaging-and-event-driven/01-event-driven-and-kafka/README.md)

> [!sixty]
> 1. **`produce()` only enqueues into memory—never assume it reached the broker.** Without calling `flush()` on shutdown, buffered batches in `RecordAccumulator` vanish on process exit.
> 2. **Durability requires a three-way contract.** Pair `acks=all` on the producer with `min.insync.replicas=2` and `replication.factor=3` on the topic; `acks=all` alone degrades to `acks=1` if the ISR shrinks to 1.
> 3. **`enable.idempotence=true` prevents duplicates and out-of-order retries.** The broker tracks `(ProducerID, SequenceNumber)` per partition, deduplicating retries while allowing `max.in.flight.requests.per.connection <= 5`.
> 4. **Use `delivery.timeout.ms` to bound total send + retry wall-clock time.** `retries` alone can linger across backoffs; `delivery.timeout.ms` caps buffer + network + retry duration.
> 5. **Adding partitions to a keyed topic breaks key-level ordering.** Because $\text{partition} = \text{hash}(\text{key}) \pmod N$, changing $N$ sends new events for the same key to a different partition while old events remain in the previous one.

> [!TIP]
> **The Golden Rule of Kafka Producer Durability:**
> `produce()` does not mean "sent"—it buffers in memory asynchronously. Without an explicit `flush()` on shutdown, buffered messages vanish. Durability is a three-way contract: `acks=all` on the producer, `min.insync.replicas=2`, and `replication.factor=3` on the topic. Always set `enable.idempotence=true` to guarantee exactly-once per-partition delivery and strict ordering without throttling in-flight requests.

## Roadmap

Most Kafka data loss and duplicate-order bugs aren't broker bugs—they happen because default producer settings prioritize throughput over durability (`acks=1`, `enable.idempotence=false`, or missing `flush()` on SIGTERM).

After this lecture you will be able to:
- Trace the producer write path from `RecordAccumulator` to leader log and ISR followers, and identify both data-loss windows.
- Configure the Durability Triad (`acks=all`, `min.insync.replicas=2`, `replication.factor=3`) so rolling broker restarts never drop acknowledged writes.
- Explain how `enable.idempotence=true` uses `(PID, Seq)` per partition to deduplicate retries and preserve FIFO order with `max.in.flight <= 5`.
- Tune `linger.ms`, `batch.size`, `compression.type=lz4`, and `delivery.timeout.ms`, and verify key-based partitioning with `kafka-console-consumer.sh`.

> [!key]
> Enforce the Durability Triad (`acks=all` + `min.insync.replicas=2` + `replication.factor=3`), enable `enable.idempotence=true`, and always call `flush()` during graceful shutdown.

```mermaid
sequenceDiagram
    autonumber
    participant P as Producer (App + Sender)
    participant L as Leader Broker
    participant F as Follower (ISR)

    Note over P: produce() buffers in RecordAccumulator (async)
    P->>L: ProduceRequest (PID=104, Seq=42, acks=all)
    L->>F: Append Offset 8901 & Replicate
    F-->>L: Replica Acked (Disk Write)
    L-->>P: ProduceResponse: Success (Offset 8901)
    Note over P: Invoke on_delivery(err=None) callback
```

---

## 1. The Write Path: Where Messages Disappear

A default Kafka producer configuration will lose data during ordinary rolling broker upgrades. There are two distinct loss windows:

> [!model]
> Think of **`acks=all` + `min.insync.replicas=2` + `enable.idempotence=true`** like **registered certified mail with a receipt stamp**: `flush()` ensures the letter actually leaves your desk (`RecordAccumulator`), `acks=all` + `min.insync.replicas=2` requires at least two post offices to stamp it before confirming delivery, and `(PID, Seq)` ensures that if a truck retries the same numbered envelope after a timeout, the post office discards the duplicate and keeps the letters in exact sequence.

> [!pitfall]
> **Using `acks=1` or setting `acks=all` with `min.insync.replicas=1`.** With `acks=1`, a leader crash or rolling reboot before follower replication silently loses already-acknowledged messages; with `min.insync.replicas=1`, a shrinking ISR silently degrades `acks=all` into `acks=1`.

```mermaid
flowchart TD
    P1["app.produce()"] --> P2["RecordAccumulator<br/>(Memory Buffer)"]
    P2 -. "Crash / SIGKILL" .-> P3["LOSS: Never sent!<br/>Fix: flush()"]
    P2 --> P4["Sender TCP -> Leader Log"]
    P4 -. "acks=1: Leader dies" .-> P5["LOSS: Unreplicated!<br/>Fix: acks=all, min.isr=2"]
    P4 -->|acks=all| P6["Replicated to ISR"]
```

### The Durability Triad

Durability in Apache Kafka is defined by the interaction of three configuration settings. Misconfiguring any single one degrades the guarantee:

$$\text{Durability Guarantee} = \left( \text{Producer } \texttt{acks=all} \right) \;\wedge\; \left( \text{Topic } \texttt{min.insync.replicas=2} \right) \;\wedge\; \left( \text{Topic } \texttt{replication.factor=3} \right)$$

| Dimension | `acks=0` | `acks=1` (Default) | `acks=all` (`-1`) | `acks=all` + `min.insync.replicas=2` |
| :--- | :--- | :--- | :--- | :--- |
| **Leader Waits For** | Nothing (Fire & Forget) | Leader disk/buffer write | All active ISR members | At least 2 active ISR members |
| **Durability Level** | Extremely Low | Medium (Loses data on leader crash) | High (Degrades if ISR shrinks to 1) | **Strict High Durability** |
| **Failure Response** | None | Silent message loss | Silent loss if ISR = 1 | `NOT_ENOUGH_REPLICAS` error |
| **Throughput** | Maximum | High | Modest | Optimal with batching |

---

## 2. Idempotence & Ordering: Overcoming the In-Flight Dilemma

Without idempotence, retrying failed requests causes message duplication and partition reordering.

#### Without Idempotence (Reordering & Duplication)

```mermaid
sequenceDiagram
    autonumber
    participant Prod as Producer (retries=5)
    participant Broker as Partition Leader

    Prod->>Broker: Batch B1 (Recs 1-10) -> Ack Timeout!
    Prod->>Broker: Batch B2 (Recs 11-20) -> OK (Off 100-109)
    Prod->>Broker: Retry Batch B1 -> OK (Off 110-119)
    Note over Broker: CORRUPTED ORDER: B2 before B1!<br/>If B1 committed, recs 1-10 are DUPLICATED.
```

#### With Idempotence (`enable.idempotence=true`)

```mermaid
sequenceDiagram
    autonumber
    participant Prod as Idempotent Producer
    participant Broker as Partition Leader

    Prod->>Broker: Batch B1 (PID=50, Seq=0) -> Timeout!
    Prod->>Broker: Retry Batch B1 (PID=50, Seq=0)
    Broker->>Broker: Duplicate Seq=0! Discard, return cached Ack
    Note over Broker: Exact order preserved. Zero duplicates.
```

### The Idempotent Producer Contract

Enabling `enable.idempotence = true` assigns each producer a unique 64-bit **Producer ID (PID)** and tracks monotonic sequence numbers per topic-partition:
- Implicitly enforces `acks = all`.
- Implicitly enforces `retries = 2147483647` ($\text{INT\_MAX}$).
- Permitted `max.in.flight.requests.per.connection <= 5` while maintaining strict FIFO order.

---

## 3. Production War Story: The Black Friday Rolling Upgrade Disaster

```mermaid
sequenceDiagram
    autonumber
    participant P as Checkout Producer (acks=1)
    participant B1 as Broker 1 (Leader)
    participant B2 as Broker 2 (Follower)

    Note over B1: SRE runs systemctl restart kafka
    P->>B1: Produce Order-9921 ($450)
    B1-->>P: Ack (Page cache) -> Shuts down!
    B2->>B2: Elected Leader (Order-9921 missing!)
    P->>B2: Produce Order-9922 ($120) -> OK
    Note over P,B2: INCIDENT: 41,200 orders ($3.8M) lost!
```

### Incident Post-Mortem

- **Root Cause**: The producers used `acks=1` with `min.insync.replicas=1`. When Broker 1 (the partition leader) acknowledged incoming messages, it had not yet replicated them to Broker 2. When the DevOps team gracefully rebooted Broker 1 for an OS kernel upgrade, Broker 2 became leader, truncating all unreplicated log records.
- **Why No Alerts Fired**: Because the producer used `acks=1`, all 41,200 writes were marked as "successful." Delivery callbacks received `err = None`.
- **The Remediation**:
  1. Updated all producers to enforce `enable.idempotence = true` and `acks = all`.
  2. Set cluster-wide topic defaults: `replication.factor = 3` and `min.insync.replicas = 2`.
  3. Verified that if fewer than 2 replicas exist, producers receive `NOT_ENOUGH_REPLICAS` and retry into a local dead-letter queue.

---

## 4. Multi-Language Implementation: Production-Grade Producers

Below is the complete implementation of a production-grade, idempotent producer with:
1. `acks=all` and `enable.idempotence=true`.
2. Asynchronous delivery callbacks with error logging.
3. Batching optimization (`linger.ms=15`, `compression.type=lz4`).
4. Phased graceful shutdown calling `flush()`.

````carousel
```go
// producer.go (Go Implementation)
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

type ProductionKafkaProducer struct {
	producer *kafka.Producer
}

func NewProductionProducer(bootstrapServers string) (*ProductionKafkaProducer, error) {
	config := &kafka.ConfigMap{
		"bootstrap.servers":                     bootstrapServers,
		// 1. Correctness & Durability
		"enable.idempotence":                    true, // Enforces acks=all & max.in.flight<=5
		"acks":                                  "all",
		"retries":                               1000000,
		"max.in.flight.requests.per.connection": 5,
		// 2. High-Throughput Batching
		"linger.ms":                             15,
		"batch.size":                            65536, // 64 KB
		"compression.type":                      "lz4",
		// 3. Timeouts & Reliability
		"delivery.timeout.ms":                   120000, // 2 minutes max
		"request.timeout.ms":                    30000,
	}

	p, err := kafka.NewProducer(config)
	if err != nil {
		return nil, fmt.Errorf("failed to create producer: %w", err)
	}

	// Background Delivery Report Handler
	go func() {
		for e := range p.Events() {
			switch ev := e.(type) {
			case *kafka.Message:
				if ev.TopicPartition.Error != nil {
					log.Printf("[ERROR] Delivery failed for key %s: %v\n", string(ev.Key), ev.TopicPartition.Error)
				} else {
					log.Printf("[SUCCESS] Message key=%s delivered to %s[%d]@offset %d\n",
						string(ev.Key), *ev.TopicPartition.Topic, ev.TopicPartition.Partition, ev.TopicPartition.Offset)
				}
			}
		}
	}()

	return &ProductionKafkaProducer{producer: p}, nil
}

func (p *ProductionKafkaProducer) Produce(topic, key, value string) error {
	return p.producer.Produce(&kafka.Message{
		TopicPartition: kafka.TopicPartition{Topic: &topic, Partition: kafka.PartitionAny},
		Key:            []byte(key),
		Value:          []byte(value),
	}, nil)
}

func (p *ProductionKafkaProducer) Close() {
	// Mandatory: Flush all remaining queued buffers before exit
	log.Println("Flushing remaining Kafka buffers...")
	unflushed := p.producer.Flush(15000)
	if unflushed > 0 {
		log.Printf("[WARN] %d messages remained un-flushed upon shutdown!\n", unflushed)
	}
	p.producer.Close()
}
```
<!-- slide -->
```typescript
// producer.ts (Node.js / TypeScript: KafkaJS)
import { Kafka, Partitioners, Producer, RecordMetadata } from 'kafkajs';

export class ProductionProducer {
  private kafka: Kafka;
  private producer: Producer;

  constructor(brokers: string[]) {
    this.kafka = new Kafka({
      clientId: 'shop-checkout-service',
      brokers,
    });

    this.producer = this.kafka.producer({
      // Enforce Java-compatible murmur2 hash partitioner
      createPartitioner: Partitioners.DefaultPartitioner,
      idempotent: true, // Enables idempotent delivery per partition
      maxInFlightRequests: 5,
    });
  }

  async connect(): Promise<void> {
    await this.producer.connect();
    console.log('Kafka Idempotent Producer connected');
  }

  async sendOrderEvent(topic: string, orderId: string, payload: object): Promise<RecordMetadata[]> {
    return await this.producer.send({
      topic,
      acks: -1, // acks=all
      timeout: 30000,
      messages: [
        {
          key: orderId, // Keys guarantee per-order FIFO sequence
          value: JSON.stringify(payload),
          timestamp: Date.now().toString(),
        },
      ],
    });
  }

  async disconnect(): Promise<void> {
    console.log('Disconnecting producer and draining buffers...');
    await this.producer.disconnect();
  }
}
```
<!-- slide -->
```python
# producer.py (Python Implementation: confluent-kafka)
import logging
from confluent_kafka import Producer

log = logging.getLogger("kafka_producer")

class ProductionKafkaProducer:
    def __init__(self, bootstrap_servers: str):
        config = {
            "bootstrap.servers": bootstrap_servers,
            # 1. Correctness & Idempotence
            "enable.idempotence": True,      # Forces acks=all, retries=INT_MAX, max.in.flight<=5
            "max.in.flight.requests.per.connection": 5,
            # 2. Batching & Throughput
            "linger.ms": 15,
            "batch.size": 65536,            # 64 KB
            "compression.type": "lz4",
            # 3. Delivery bounds
            "delivery.timeout.ms": 120000,  # 2 minute global delivery timeout
            "request.timeout.ms": 30000,
        }
        self.producer = Producer(config)

    def _delivery_callback(self, err, msg):
        if err is not None:
            log.error("Message delivery failed: %s (key=%s)", err, msg.key())
        else:
            log.debug("Message delivered to %s [%d] at offset %d",
                      msg.topic(), msg.partition(), msg.offset())

    def produce(self, topic: str, key: str, value: str):
        # Asynchronous local enqueue
        self.producer.produce(
            topic=topic,
            key=key.encode("utf-8"),
            value=value.encode("utf-8"),
            on_delivery=self._delivery_callback
        )
        # Serve delivery callbacks from previous batches
        self.producer.poll(0)

    def close(self):
        # Mandatory: block until every buffered record is acked or failed
        log.info("Flushing buffered Kafka records before exit...")
        remaining = self.producer.flush(timeout=15.0)
        if remaining > 0:
            log.warning("%d records were not flushed and may be lost!", remaining)
```
````

---

## 5. Practical Hands-On Verification CLI

### Step 1: Start Local KRaft-Mode Kafka Cluster

```bash
docker run -d --name kafka-node -p 9092:9092 \
  -e KAFKA_NODE_ID=1 \
  -e KAFKA_PROCESS_ROLES=broker,controller \
  -e KAFKA_LISTENERS=PLAINTEXT://:9092,CONTROLLER://:9093 \
  -e KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://localhost:9092 \
  -e KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER \
  -e KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT \
  -e KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093 \
  -e KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 \
  -e KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1 \
  -e KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1 \
  apache/kafka:3.9.0
```

### Step 2: Create a Partitioned Topic with Replication Bounds

```bash
docker exec -it kafka-node /opt/kafka/bin/kafka-topics.sh \
  --create --topic orders.v1 \
  --partitions 3 \
  --replication-factor 1 \
  --config min.insync.replicas=1 \
  --bootstrap-server localhost:9092
```

```text
Created topic orders.v1.
```

### Step 3: Produce Keyed Events and Inspect Partition Placement

Produce messages with keys `order-101`, `order-102`, and `order-103`:

```bash
python -c "
from confluent_kafka import Producer
p = Producer({'bootstrap.servers': 'localhost:9092', 'enable.idempotence': True})
for order_id in ['order-101', 'order-102', 'order-103', 'order-101']:
    p.produce('orders.v1', key=order_id.encode(), value=b'event_payload')
p.flush()
"
```

Read from the console consumer with key and partition headers printed:

```bash
docker exec -it kafka-node /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic orders.v1 \
  --from-beginning \
  --property print.key=true \
  --property print.partition=true \
  --property print.offset=true \
  --timeout-ms 5000
```

```text
Partition:1	Offset:0	order-101	event_payload
Partition:1	Offset:1	order-101	event_payload
Partition:2	Offset:0	order-102	event_payload
Partition:0	Offset:0	order-103	event_payload
```

> **Notice**: Both `order-101` events landed in **Partition 1** in strict offset sequence (`Offset:0`, then `Offset:1`).

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why does adding partitions to an existing keyed topic break application ordering guarantees?</strong></summary>

**Partition Hashing Formula:**
Default Kafka producers assign partitions using a hash modulus: $\text{partition} = \text{hash}(\text{key}) \pmod N$, where $N$ is the number of partitions. If $N$ increases from 3 to 6, a key that previously hashed to partition 1 may now map to partition 4. New events for that key will be written to partition 4, while historical unconsumed events remain in partition 1. Consumers processing partitions independently will process new events out of order relative to historical events.
</details>

<details>
<summary><strong>Checkpoint 2: Why is `acks=all` insufficient without setting `min.insync.replicas=2`?</strong></summary>

**The Shrinking ISR Trap:**
`acks=all` instructs the leader to wait until all members of the *current In-Sync Replica (ISR)* set have written the record. However, if two followers in a 3-replica cluster experience network partitions or restart, Kafka shrinks the ISR set to just the leader. Under this condition, `acks=all` requires confirmation from only the leader itself, silently degrading to `acks=1`. Configuring `min.insync.replicas=2` forces the leader to reject writes with `NOT_ENOUGH_REPLICAS` if the ISR drops below 2.
</details>

<details>
<summary><strong>Checkpoint 3: What is the operational distinction between `retries` and `delivery.timeout.ms`?</strong></summary>

**Timeout vs Attempt Budgeting:**
The `retries` parameter configures the maximum count of retry attempts (often set to $\infty$). However, an unacknowledged message can linger indefinitely if attempts are paced by exponential backoff. The `delivery.timeout.ms` parameter sets an absolute wall-clock ceiling on the total lifespan of a record—spanning local queuing in the `RecordAccumulator`, network transmission, and all subsequent retry attempts. If a record is not successfully acknowledged within this timeout, the delivery callback immediately fires with a timeout error.
</details>

---

> [!cheatsheet] Kafka Producer Internals — Master Cheat Sheet
> ### 1. Durability & Idempotence Settings
> - **Durability Triad:** Producer `acks=all` + Topic `min.insync.replicas=2` + Topic `replication.factor=3`.
> - **Idempotence:** `enable.idempotence=true` assigns `(PID, Seq)` per partition, enforces `acks=all` and `retries=INT_MAX`, and allows `max.in.flight.requests.per.connection <= 5`.
> - **Partitioning:** $\text{partition} = \text{hash}(\text{key}) \pmod N$; never change $N$ on a keyed topic without migrating.
>
> ### 2. Production Producer Checklist
> - [ ] Set `enable.idempotence=true` and `acks=all` on every producer
> - [ ] Configure `min.insync.replicas=2` and `replication.factor=3` on production topics
> - [ ] Tune `linger.ms` (e.g. `15`), `batch.size` (`65536`), and `compression.type=lz4` for throughput
> - [ ] Bound total send + retry duration with `delivery.timeout.ms` (e.g. `120000`)
> - [ ] Call `flush()` on SIGTERM/shutdown and inspect `on_delivery` callbacks

---

## Interview questions

> [!interview]
> **Why is `acks=all` on the producer not enough to guarantee zero data loss during a broker failure?**  
> `acks=all` only waits for all *currently in-sync* replicas (ISR). If followers fall behind and the ISR shrinks to just the leader (`ISR=1`), `acks=all` silently degrades to `acks=1`. Pairing it with `min.insync.replicas=2` and `replication.factor=3` forces the broker to reject writes with `NOT_ENOUGH_REPLICAS` instead of acknowledging unreplicated data.

> [!interview]
> **How does `enable.idempotence=true` prevent both duplicates and out-of-order batches when `max.in.flight.requests.per.connection > 1`?**  
> The broker assigns each producer a 64-bit Producer ID (`PID`) and tracks a monotonic sequence number (`Seq`) per topic-partition. If Batch 1 times out and is retried after Batch 2, the broker rejects out-of-order sequences or deduplicates already-committed `(PID, Seq)` batches and returns the cached ack.

> [!interview]
> **What happens to key ordering if you increase the partition count of an existing keyed topic from 3 to 6?**  
> Kafka routes keyed messages via `hash(key) % num_partitions`. Doubling partitions remaps keys to new partitions, so newly produced events for a key land in a new partition while older unconsumed events sit in the old partition—causing consumers to process them out of order.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Kafka Producer Internals Quiz](/practice/quiz/backend-kafka-producer-internals/).

<details>
<summary><strong>1. What happens if a producer calls `produce()` and the process exits without calling `flush()`?</strong></summary>

Messages still buffered in the in-memory `RecordAccumulator` are never transmitted to the broker and are silently lost.
</details>

<details>
<summary><strong>2. What error does a broker return when `acks=all` + `min.insync.replicas=2` is configured and only 1 replica is in the ISR?</strong></summary>

`NOT_ENOUGH_REPLICAS`, rejecting the write rather than silently degrading durability to `acks=1`.
</details>

<details>
<summary><strong>3. What three settings does `enable.idempotence=true` implicitly enforce or constrain?</strong></summary>

`acks=all`, `retries=INT_MAX`, and `max.in.flight.requests.per.connection <= 5`.
</details>

<details>
<summary><strong>4. How does `delivery.timeout.ms` differ from `retries`?</strong></summary>

`retries` caps the attempt count, whereas `delivery.timeout.ms` sets a hard wall-clock ceiling across local buffering, network sends, and all retry backoffs.
</details>

<details>
<summary><strong>5. Why do `linger.ms=15`, `batch.size=65536`, and `compression.type=lz4` improve producer throughput?</strong></summary>

Wait up to 15 ms to coalesce records into 64 KB batches and compress them once with fast LZ4, amortizing network round-trips and broker disk writes.
</details>

<details>
<summary><strong>6. Why does increasing a topic's partition count break per-key FIFO ordering?</strong></summary>

Because `hash(key) % N` maps the same key to a different partition index when $N$ changes, splitting old and new events across separate partitions.
</details>
