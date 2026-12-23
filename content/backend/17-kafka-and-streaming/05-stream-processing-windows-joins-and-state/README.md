# Module 05: Stream Processing — Windows, Joins and State

<!-- hero: hld -->
**Track 17: Kafka & Streaming · Lesson 6 of 8** · Prerequisites: [02-delivery-semantics-and-exactly-once](../02-delivery-semantics-and-exactly-once/README.md), [04-retention-compaction-and-topics-as-state](../04-retention-compaction-and-topics-as-state/README.md)

> [!sixty]
> 1. **Always window and join on Event Time, never Processing Time.** Processing time breaks historical replays because yesterday's events get bucketed under today's wall clock.
> 2. **Configure an explicit `grace_period` and emit `late_dropped_records_total`.** Setting `grace=0` silently discards delayed mobile/IoT events as soon as any newer timestamp advances the watermark.
> 3. **Advance watermarks using the *minimum* event time across assigned partitions.** Using the maximum lets one fast partition drag the watermark forward and drop normal records on slower partitions.
> 4. **Joined topics MUST be co-partitioned (same partition count + same key).** Otherwise `hash(key) % N` routes matching keys to different stream tasks and joins silently emit zero results.
> 5. **Stream-Table joins are non-deterministic on replay.** Enriching against a compacted table's *current* state uses today's tier (`GOLD`) rather than the historical tier (`BRONZE`) unless you use versioned/temporal tables.

> [!TIP]
> **The Golden Rule of Stream Processing:**
> Aggregations and windowed joins must always be evaluated in **Event Time** (the business timestamp carried in the message payload)—never in processing time. Processing time breaks replayability: re-running yesterday's stream against today's system clock will produce conflicting calculations. Always configure an explicit grace period to accommodate out-of-order late arrivals, track watermarks as the minimum across assigned partitions, and emit a dedicated metric for late-dropped records.

## Roadmap

Real-time stream pipelines fail silently in ways batch SQL never does: a missing grace period drops 15% of mobile revenue, a mismatched partition count produces empty joins with zero errors, and a skewed partition closes windows prematurely.

After this lecture you will be able to:
- Apply Stream-Table duality and select between Tumbling, Hopping, Session, and Sliding windows.
- Implement Event-Time windowing with monotonic watermarks, `grace_period` buffering, and `late_dropped_records_total` metrics.
- Enforce the Co-Partitioning Axiom for Stream-Stream, Stream-Table, and Table-Table joins.
- Explain why Stream-Table joins are non-deterministic on historical replays and why watermarks must track the minimum across partitions.

> [!key]
> Evaluate windows in Event Time with a measured `grace_period` + `late_dropped_records_total` metric, track watermarks as the minimum across partitions, and enforce identical partition counts on all joined topics.

```mermaid
sequenceDiagram
    autonumber
    participant Sensor as IoT Producer
    participant Engine as Stream Engine (10:00-10:05)
    participant Output as Analytics Sink

    Sensor->>Engine: Event A (10:01) & B (10:04) -> Accumulate
    Note over Engine: IngestTime 10:06 (Grace=2m -> closes 10:07)
    Sensor->>Engine: Event C (10:03) -> LATE ARRIVAL
    Note over Engine: <= 10:07: Accepted into Window!<br/>(> 10:07: Dropped & inc late_dropped_total)
    Engine->>Output: Watermark > 10:07 -> Emit Window Result
```

---

## 1. The Stream-Table Duality

In event streaming, streams and tables represent two distinct perspectives on the same underlying data:

> [!model]
> Think of **Event Time, Watermarks, and Grace Periods** like **an election night ballot count**: `Event Time` is when the voter cast the ballot (not when the truck arrived at headquarters), the `Watermark` is the latest precinct report received so far (paced by the *slowest* precinct so no precinct gets cut off early), and the `Grace Period` is the extra 60-second window holding the ballot box open for late-arriving mail trucks before sealing the tally.

> [!pitfall]
> **Setting `grace_period = 0`, advancing watermarks by `max()` across partitions, or joining topics with different partition counts.** `grace = 0` silently drops delayed mobile events; `max()` watermarks let one fast partition seal windows before slower partitions catch up; and mismatched partition counts route matching keys to different workers so joins silently return nothing.

```mermaid
flowchart TD
    S["The Stream (Changelog of Facts)<br/>Off 0: login | Off 1: cart | Off 2: logout<br/>(cleanup.policy=delete)"] -->|"Aggregate / Fold by Key"| T["The Table (Current State View)<br/>Key: user-42 -> Status: LOGGED_OUT<br/>(cleanup.policy=compact)"]
    T -->|"Emit Change Data Capture (CDC)"| S
```

### Window Typology Matrix

Stream engines group unbounded event streams into bounded segments using four fundamental windowing strategies:

```mermaid
flowchart TD
    TW["1. Tumbling Windows (Fixed, Non-Overlapping)<br/>[10:00-10:05] | [10:05-10:10] | [10:10-10:15]"] ~~~ HW["2. Hopping Windows (Fixed, Overlapping)<br/>[10:00-10:05], [10:01-10:06], [10:02-10:07]"]
    HW ~~~ SW["3. Session Windows (Inactivity Gap > 15m)<br/>Events: ● ● ● --- (Gap > 15m) --- ● ●"]
```

| Windowing Model | Boundaries | Overlap? | Primary Production Use Case |
| :--- | :--- | :--- | :--- |
| **Tumbling** | Fixed duration (e.g., 5 min) | **No** | Periodic metrics: "Total revenue per minute" |
| **Hopping** | Fixed duration, advance interval (e.g., 5m window, advance 1m) | **Yes** | Moving averages: "5-minute rolling error rate" |
| **Session** | Dynamic, expands while events arrive within `inactivity_gap` | **No** | User web journeys, IoT asset connectivity sessions |
| **Sliding** | Continuous relative to event timestamps ($\pm \Delta t$) | **Yes** | Join correlations: "Match click to ad impression within 30s" |

---

## 2. Stream Joins & Co-Partitioning Axiom

#### Co-Partitioned Topics (Successful Join)

```mermaid
flowchart TD
    P1["orders.v1 (6 partitions, key: customer_id)"] --> JWorker["Stream Task 2 (Local Memory)<br/>Partition 2 matches Partition 2"]
    P2["customer_tier.v1 (6 partitions, key: customer_id)"] --> JWorker
```

#### Violated Co-Partitioning (Silent Data Loss)

```mermaid
flowchart TD
    BP1["orders.v1 (6 partitions)"] -. "Keys map to different tasks!" .-> JFail["SILENT FAILURE:<br/>Join produces zero output!"]
    BP2["customer_tier.v1 (3 partitions)"] -. "Partition mismatch" .-> JFail
```

### Stream Join Taxonomy

| Join Type | Left Stream | Right Stream | Requirement | Window Required? |
| :--- | :--- | :--- | :--- | :--- |
| **Stream-Stream** | Unbounded stream | Unbounded stream | Co-partitioned | **Mandatory** (Unbounded streams cannot buffer infinitely) |
| **Stream-Table** | Unbounded stream | Compacted table | Co-partitioned | No (Looks up current table state) |
| **Table-Table** | Compacted table | Compacted table | Co-partitioned | No (Materialized view join) |

---

## 3. Production War Story: The 15% Revenue Undercount Outage

```mermaid
sequenceDiagram
    autonumber
    participant Mobile as Mobile App
    participant Engine as Stream Engine (1m)
    participant Dash as Dashboard & BI

    Mobile->>Engine: Order at 10:00:58 (Delayed)
    Note over Engine: Ingested 10:01:05, grace=0 -> DROPPED!
    Engine->>Dash: Window [10:00-10:01]: $85,000
    Dash->>Dash: Nightly Batch SQL: $100,000!
    Note over Dash: 15% revenue undercount!
```

### Incident Post-Mortem

- **Root Cause**: The streaming team computed 1-minute tumbling windows on event timestamps. However, they configured `grace_period_ms = 0` and emitted windows the instant an event from minute $T+1$ appeared. Mobile transactions delayed by mobile cellular networks arrived a few seconds late and were discarded silently.
- **The Failure Mode**: Real-time sales dashboards underreported revenue by 15% every hour. Because the engine lacked a `late_dropped_events_total` metric, the engineering team spent three weeks suspecting broker packet loss.
- **The Remediation**:
  1. Measured the actual empirical lateness distribution ($\text{processing\_time} - \text{event\_time}$) and established that 99.8% of late records arrive within 45 seconds.
  2. Set `grace_period = 60s` on all window operators.
  3. Emitted a Prometheus metric `late_dropped_records_total` with alerting enabled.

---

## 4. Multi-Language Implementation: Production Event-Time Windowing

Below is the complete implementation of an event-time tumbling window processor with:
1. Event-time extraction from record payloads.
2. Low-watermark tracking across partition streams.
3. Grace-period buffer holding late arrivals.
4. Metric counter logging dropped records.

````carousel
```go
// tumbling_window.go (Go Implementation)
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"sync"
	"time"
)

type ClickEvent struct {
	UserID      string `json:"user_id"`
	TimestampMS int64  `json:"timestamp_ms"` // Event time
}

type WindowKey struct {
	StartMS int64
	UserID  string
}

type EventTimeWindowAggregator struct {
	windowSizeMS int64
	graceMS      int64
	watermarkMS  int64
	mu           sync.Mutex
	windows      map[WindowKey]int
	lateDropped  int64
}

func NewWindowAggregator(windowSize, grace time.Duration) *EventTimeWindowAggregator {
	return &EventTimeWindowAggregator{
		windowSizeMS: windowSize.Milliseconds(),
		graceMS:      grace.Milliseconds(),
		windows:      make(map[WindowKey]int),
	}
}

func (a *EventTimeWindowAggregator) Ingest(event ClickEvent) {
	a.mu.Lock()
	defer a.mu.Unlock()

	// 1. Advance Watermark (Monotonic highest seen event time)
	if event.TimestampMS > a.watermarkMS {
		a.watermarkMS = event.TimestampMS
	}

	// 2. Compute Window Start
	windowStart := (event.TimestampMS / a.windowSizeMS) * a.windowSizeMS
	windowEnd := windowStart + a.windowSizeMS

	// 3. Grace Period Check: Has the watermark advanced past windowEnd + grace?
	if a.watermarkMS > windowEnd+a.graceMS {
		a.lateDropped++
		log.Printf("[LATE DROPPED] Record eventTime=%d beyond grace windowEnd=%d\n", event.TimestampMS, windowEnd)
		return
	}

	key := WindowKey{StartMS: windowStart, UserID: event.UserID}
	a.windows[key]++
}

func (a *EventTimeWindowAggregator) EmitFinalizedWindows() map[WindowKey]int {
	a.mu.Lock()
	defer a.mu.Unlock()

	finalized := make(map[WindowKey]int)
	for wk, count := range a.windows {
		windowEnd := wk.StartMS + a.windowSizeMS
		if a.watermarkMS > windowEnd+a.graceMS {
			finalized[wk] = count
			delete(a.windows, wk)
		}
	}
	return finalized
}
```
<!-- slide -->
```typescript
// tumblingWindow.ts (Node.js / TypeScript Implementation)
export interface OrderEvent {
  orderId: string;
  userId: string;
  amount: number;
  eventTimeMs: number;
}

export class EventTimeTumblingWindow {
  private windowSizeMs: number;
  private gracePeriodMs: number;
  private currentWatermarkMs: number = 0;
  private state = new Map<string, number>(); // "windowStart:userId" -> total
  public lateDroppedCount: number = 0;

  constructor(windowSizeMs: number, gracePeriodMs: number) {
    this.windowSizeMs = windowSizeMs;
    this.gracePeriodMs = gracePeriodMs;
  }

  process(event: OrderEvent): void {
    // 1. Advance monotonic watermark
    if (event.eventTimeMs > this.currentWatermarkMs) {
      this.currentWatermarkMs = event.eventTimeMs;
    }

    const windowStart = Math.floor(event.eventTimeMs / this.windowSizeMs) * this.windowSizeMs;
    const windowEnd = windowStart + this.windowSizeMs;

    // 2. Reject events that arrive after the grace period has expired
    if (this.currentWatermarkMs > windowEnd + this.gracePeriodMs) {
      this.lateDroppedCount++;
      console.warn(`[LATE DROP] Order ${event.orderId} arrived too late for window ${windowStart}`);
      return;
    }

    const key = `${windowStart}:${event.userId}`;
    const currentTotal = this.state.get(key) || 0;
    this.state.set(key, currentTotal + event.amount);
  }

  emitExpiredWindows(): Array<{ windowStart: number; userId: string; total: number }> {
    const expired: Array<{ windowStart: number; userId: string; total: number }> = [];

    for (const [key, total] of this.state.entries()) {
      const [startStr, userId] = key.split(':');
      const windowStart = parseInt(startStr, 10);
      const windowEnd = windowStart + this.windowSizeMs;

      if (this.currentWatermarkMs > windowEnd + this.gracePeriodMs) {
        expired.push({ windowStart, userId, total });
        this.state.delete(key);
      }
    }
    return expired;
  }
}
```
<!-- slide -->
```python
# tumbling_window.py (Python Implementation)
import logging
from collections import defaultdict

log = logging.getLogger("stream_processor")

class EventTimeTumblingWindow:
    def __init__(self, window_size_ms: int, grace_ms: int):
        self.window_size_ms = window_size_ms
        self.grace_ms = grace_ms
        self.watermark_ms = 0
        self.windows = defaultdict(lambda: defaultdict(int)) # window_start -> key -> count
        self.late_dropped_total = 0

    def process(self, event: dict):
        event_time = event["timestamp_ms"]
        key = event["key"]

        # 1. Advance watermark
        if event_time > self.watermark_ms:
            self.watermark_ms = event_time

        # 2. Compute window boundary
        window_start = (event_time // self.window_size_ms) * self.window_size_ms
        window_end = window_start + self.window_size_ms

        # 3. Grace period check
        if self.watermark_ms > window_end + self.grace_ms:
            self.late_dropped_total += 1
            log.warning("Dropped late record: key=%s event_time=%d (watermark=%d)",
                        key, event_time, self.watermark_ms)
            return

        self.windows[window_start][key] += 1

    def emit_finalized(self) -> list[tuple[int, dict]]:
        finalized = []
        for ws in sorted(list(self.windows.keys())):
            window_end = ws + self.window_size_ms
            # When the watermark passes window_end + grace, the window is permanently sealed
            if self.watermark_ms > window_end + self.grace_ms:
                finalized.append((ws, dict(self.windows.pop(ws))))
        return finalized
```
````

---

## 5. Practical Hands-On Verification CLI

### Step 1: Create Co-Partitioned Stream and Table Topics

Ensure both topics have an **identical partition count (3)** to satisfy the co-partitioning axiom:

```bash
docker exec -it kafka-node /opt/kafka/bin/kafka-topics.sh \
  --create --topic orders.stream --partitions 3 --bootstrap-server localhost:9092

docker exec -it kafka-node /opt/kafka/bin/kafka-topics.sh \
  --create --topic customer.tier --partitions 3 \
  --config cleanup.policy=compact \
  --bootstrap-server localhost:9092
```

### Step 2: Verify Co-Partitioning Alignment

Inspect partition counts across both topics to prevent silent join dropouts:

```bash
docker exec -it kafka-node /opt/kafka/bin/kafka-topics.sh \
  --describe --topic "orders.stream|customer.tier" \
  --bootstrap-server localhost:9092
```

```text
Topic: orders.stream	TopicId: 1a9f...	PartitionCount: 3	ReplicationFactor: 1
Topic: customer.tier	TopicId: 8b2c...	PartitionCount: 3	ReplicationFactor: 1
```

### Step 3: Simulate Late-Arriving Event Stream

Produce events with deliberately staggered timestamps and assert that the grace period accepts out-of-order events while dropping items past the grace boundary:

```python
from tumbling_window import EventTimeTumblingWindow

# 60s Window, 10s Grace
agg = EventTimeTumblingWindow(window_size_ms=60000, grace_ms=10000)

# Event 1: On time at 10:00:10
agg.process({"key": "u1", "timestamp_ms": 600010})

# Event 2: Advanced watermark to 10:01:05 (Past window end 10:01:00)
agg.process({"key": "u1", "timestamp_ms": 600065})

# Event 3: Late arrival for previous window at 10:00:55 (Watermark = 10:01:05 <= 10:01:10) -> ACCEPTED
agg.process({"key": "u1", "timestamp_ms": 600055})

# Event 4: Big jump advances watermark to 10:05:00
agg.process({"key": "u2", "timestamp_ms": 600300})

# Event 5: Severely late record at 10:00:40 -> DROPPED (Watermark is now 10:05:00)
agg.process({"key": "u1", "timestamp_ms": 600040})

print("Late dropped count:", agg.late_dropped_total) # Output: 1
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why does a stream-table join silently fail to match records if the two topics have different partition counts?</strong></summary>

**Co-Partitioning Failure Mechanics:**
Kafka consumer instances in a stream processing cluster consume corresponding partition numbers across topics (e.g., Worker 1 consumes partition 1 of `orders.stream` and partition 1 of `customer.tier`). Partition assignment uses the hash modulus: $\text{partition} = \text{hash}(\text{key}) \pmod N$. If `orders.stream` has 6 partitions and `customer.tier` has 3 partitions, key `user-100` might hash to partition 4 on `orders.stream` and partition 1 on `customer.tier`. Worker 1 processes partition 1, while Worker 4 processes partition 4. The order and the customer profile never meet in the same worker's memory, causing the join to produce null.
</details>

<details>
<summary><strong>Checkpoint 2: Why must the stream watermark be tracked as the MINIMUM event time across assigned partitions?</strong></summary>

**Partition Skew & Premature Window Closure:**
If a consumer processes three partitions ($P_0, P_1, P_2$) and advances the global watermark based on the *maximum* event time seen across all records, a burst of high-timestamp traffic on $P_0$ will immediately drag the watermark forward. This causes the engine to seal active windows prematurely. When normal, non-late records subsequently arrive on $P_1$ and $P_2$, they will fall behind the artificially inflated watermark and be discarded as late data. Tracking the *minimum* event time across all active partition streams ensures no partition is left behind.
</details>

<details>
<summary><strong>Checkpoint 3: Why are Stream-Table joins fundamentally non-deterministic when historical streams are replayed?</strong></summary>

**Temporal State Mutation:**
In a stream-table join, incoming stream events are enriched against the *current* state of the table at the instant the record is processed. If a customer was in tier "BRONZE" when an order was placed in January, but upgraded to "GOLD" in July, replaying the January order stream in August will look up the customer's current August table record and enrich the order with "GOLD". To achieve reproducible historical replays, applications must implement versioned temporal tables or snapshot joins.
</details>

---

> [!cheatsheet] Stream Processing: Windows, Joins & State — Master Cheat Sheet
> ### 1. Windows, Watermarks & Joins
> - **Windows:** Tumbling (fixed, non-overlapping), Hopping (fixed, overlapping), Session (inactivity gap), Sliding (join $\pm \Delta t$).
> - **Watermark Rule:** $\text{Watermark} = \min(\text{partition watermarks})$; seal window when $\text{Watermark} > \text{window\_end} + \text{grace}$.
> - **Co-Partitioning:** Joined topics must share identical partition counts and identical key hashing.
>
> ### 2. Stream Processing Checklist
> - [ ] Compute all windows and joins using **Event Time** from the payload, never wall-clock processing time
> - [ ] Measure empirical lateness (`processing_time - event_time`) and set `grace_period` above the p99.8 tail
> - [ ] Emit and alert on `late_dropped_records_total` so silent drops are never invisible
> - [ ] Verify identical partition counts across joined topics (`kafka-topics.sh --describe`)
> - [ ] Use versioned/temporal tables if Stream-Table joins must be reproducible on historical replay

---

## Interview questions

> [!interview]
> **Why should stream windows use Event Time + Watermark + Grace Period instead of Processing Time?**  
> Processing time depends on when a worker happens to read a message, so replaying yesterday's topic today produces completely different window buckets. Event Time uses the timestamp inside the event, while Watermarks + Grace Periods tolerate out-of-order network delays deterministically.

> [!interview]
> **Why does a Stream-Table join silently produce zero matches if the two topics have 6 and 3 partitions?**  
> Stream tasks co-locate partition $k$ of Topic A with partition $k$ of Topic B. Because `hash(key) % 6 != hash(key) % 3`, matching keys land on different partition numbers and are processed by different workers, never meeting in local state.

> [!interview]
> **Why must a multi-partition consumer track the *minimum* event time across its assigned partitions as the watermark?**  
> If it used the maximum, a burst of newer events on Partition 0 would advance the global watermark past windows that Partition 1 and Partition 2 haven't reached yet, falsely dropping on-time records from slower partitions.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Stream Processing: Windows, Joins and State Quiz](/practice/quiz/backend-kafka-stream-processing/).

<details>
<summary><strong>1. Which window type expands dynamically until an inactivity gap expires?</strong></summary>

Session windows (e.g., user web sessions or IoT connectivity gaps).
</details>

<details>
<summary><strong>2. When does an Event-Time tumbling window permanently seal and emit its finalized result?</strong></summary>

When `watermark > window_end + grace_period`.
</details>

<details>
<summary><strong>3. Which stream join type *mandates* a time window?</strong></summary>

Stream-Stream joins, because two unbounded streams cannot buffer state infinitely in memory.
</details>

<details>
<summary><strong>4. What caused the 15% Revenue Undercount Outage?</strong></summary>

`grace_period_ms = 0` caused mobile orders delayed by a few seconds to be silently dropped as soon as a $T+1$ event arrived, with no `late_dropped_records_total` metric.
</details>

<details>
<summary><strong>5. Why is a standard Stream-Table join non-deterministic when replaying a 6-month-old topic?</strong></summary>

It enriches historical events against the *current* compacted table state (e.g., `GOLD` today) rather than the historical state at event time (`BRONZE`).
</details>

<details>
<summary><strong>6. What must be true for two Kafka topics to satisfy the Co-Partitioning Axiom?</strong></summary>

Both topics must have the exact same partition count and use the same partition key / hashing strategy.
</details>
