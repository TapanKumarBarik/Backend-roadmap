# Lesson 31: Change Data Capture (CDC) — Debezium, Kafka & the Dual-Write Problem

<!-- hero: hld -->
**Track 04: Databases · Lesson 31 of 33** · Prerequisites: [Lesson 30: OLTP vs OLAP](../30-oltp-vs-olap/README.md)

> [!sixty]
> 1. **App-level dual writes silently drift out of sync.** Writing to Postgres and then Elasticsearch/Kafka without a shared transaction fails on partial crashes or concurrent update reorderings, leaving stale search or cache data permanently.
> 2. **CDC makes the database commit log the single source of truth.** Tools like Debezium read the Postgres WAL or MySQL binlog and stream committed changes in exact commit order to Kafka and downstream sinks.
> 3. **Key Kafka topics by entity ID and make consumers idempotent.** Partitioning Kafka by `product_id` preserves per-entity order, while at-least-once delivery requires idempotent upserts (checking version/LSN).
> 4. **Monitor replication slot lag or risk filling Postgres disk.** A stalled Debezium connector holds open a logical replication slot that prevents Postgres from recycling `pg_wal` segments.
> 5. **Use the Transactional Outbox pattern for business domain events.** When downstream services need clean `OrderPlaced` events rather than raw table row diffs, insert the event into an `outbox` table in the same DB transaction and stream it via CDC.

> [!TIP]
> **Free PDF Notes:** [Download SD-E-031.pdf](/notes/system-design/SD-E-031.pdf) · [Phase 2, Notes (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf)

## Roadmap

Syncing derived stores—search indexes, Redis caches, and analytics warehouses—from a primary OLTP database without dual-write drift is one of the highest-leverage patterns in distributed systems.

After this lecture you will be able to:
- Diagnose why app-level dual writes and naive retries cause silent data inconsistency.
- Explain how log-based CDC (Debezium + WAL/binlog + Kafka) guarantees ordered, durable propagation.
- Design idempotent sink consumers and calculate Kafka backlog catch-up time after downstream outages.
- Prevent `pg_wal` disk exhaustion on Postgres replication slots and apply the Transactional Outbox pattern for domain events.

> [!key]
> Replace error-prone app dual writes with log-based Change Data Capture (CDC): write once to the primary database, stream committed WAL/binlog events in order to Kafka, and update derived stores idempotently.

> [!TIP]
> **The Golden Rule of CDC:** One **source of truth** (the DB). Derive search/cache/warehouse from the **WAL/binlog**. Key Kafka by entity ID for per-key order, make consumers **idempotent** (at-least-once), monitor **replication slot lag**, and use an **outbox** when you need business events — not raw rows.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Dual write** | App writes two systems, no shared txn. | Silent permanent drift. |
| **CDC** | Stream committed changes from the DB log. | Single write path, many readers. |
| **WAL / binlog** | Postgres / MySQL change log. | Source Debezium reads. |
| **Debezium** | CDC connectors on Kafka Connect. | Snapshot + streaming. |
| **Replication slot** | Keeps WAL until consumed. | Lag can fill disk. |
| **Snapshot** | Initial copy of existing rows. | Bootstrap before stream. |
| **Sink connector** | Writes a topic into a target. | ES / warehouse / Redis. |
| **Outbox** | Event row in the same transaction. | Business events iff change commits. |
| **Idempotent** | Safe to apply twice. | Required for at-least-once. |

---

## Visual Mental Models & Architecture

### The Bug: A Price That Never Updates

App updates Postgres price, then indexes Elasticsearch. ES call times out after commit → search shows old price forever; nothing retries.

### Everyday Picture: Notarized Ledger vs Two Sticky Notes

Dual write = two sticky notes — either can fail. CDC = photocopy every notarized ledger line (commit) to subscribers in order.

> [!model]
> **Single write path, fan-out from the commit log:** The app never coordinates two databases. It commits once to Postgres/MySQL; Debezium turns the WAL/binlog into an ordered Kafka stream that every derived store consumes at its own pace.

> [!pitfall]
> **Forgotten replication slots fill primary disks.** If a staging or paused Debezium connector leaves a Postgres logical replication slot active without consuming it, `pg_wal` grows unboundedly until the primary database crashes with `No space left on device`.

```mermaid
sequenceDiagram
  participant App
  participant PG as Postgres
  participant ES as Elasticsearch

  App->>PG: UPDATE price=79 COMMIT
  PG-->>App: OK
  App->>ES: index 79
  ES-->>App: timeout
  Note over PG,ES: DB=79 ES=99 forever
```

*Figure 1. Dual-write failure after commit.*

```mermaid
flowchart TD
  App --> PG["Postgres WAL"] --> Deb["Debezium"] --> Kafka["topic key=product_id"]
  Kafka --> ES
  Kafka --> Redis
  Kafka --> WH["Warehouse"]
```

*Figure 2. One write path; consumers track their own offsets.*

---

## Systematic Reference & Comparison Grid

| Approach | Atomic with DB? | Ordering | Failure mode |
| :--- | :--- | :--- | :--- |
| Dual write in app | No | Can diverge | Silent drift |
| “DB then Kafka” in app | No | Still dual write | Lost events on crash |
| CDC from WAL | Yes (committed only) | Commit order | Slot lag / consumer bugs |
| Outbox + CDC | Yes | Commit order | Best for business events |

### Example Debezium Event Shape

```json
{
  "op": "u",
  "before": { "id": 42, "price": 99 },
  "after":  { "id": 42, "price": 79 },
  "source": { "table": "products", "lsn": 23854104 },
  "ts_ms": 1767225600000
}
```

---

## Core Definition & Taxonomic Comparison

**CDC** derives change events from the database’s durable commit log so downstream systems converge without sharing a distributed transaction with the app.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **At-least-once** vs **exactly-once** | May replay vs end-to-end once. | Idempotent upserts. |
| **Row events** vs **domain events** | Table diffs vs `OrderPlaced`. | Outbox for domain. |
| **Slot lag** | WAL retained for slow consumer. | Disk fill incident. |

---

## Component Anatomy & The Observability Gap

```text
 app txn commit → WAL
 Debezium replication slot → snapshot then stream
 Kafka partition by key → ordered per entity
 sinks upsert / invalidate / load
```

| Vantage Point | Captures | Hides |
| :--- | :--- | :--- |
| **App success** | DB write OK | Downstream lag |
| **Kafka consumer lag** | ES outage backlog | — |
| **`pg_replication_slots`** | Slot retained bytes | Forgotten connector |
| **Metrics** | Slot lag, consumer lag, redelivery rate | Dual-write “looks fine” |

---

## Mathematical Model of Backlog & Catch-Up

### 1. Outage Backlog

$200$ changes/s × $3600$ s = **720,000** events (~1 KB → <1 GB). Sink at 5,000/s → catch-up ≈ $720000/5000 = 144$ s ≈ **2.4 minutes**.

### 2. Ordering Rule

Kafka orders **within a partition**. Key = `product_id` ⇒ all changes for one product stay ordered.

### 3. Concurrent Dual-Write Reorder Risk

Even if both writes succeed, concurrent updates can apply in different orders on DB vs ES → divergent finals with **no error**.

### 4. Mitigations

1. CDC, not dual write.  
2. Key by entity ID.  
3. Idempotent consumers (version/LSN).  
4. Alert on slot lag.  
5. Outbox for domain events; schema registry for evolution.

---

## Production War Story Post-Mortem: Silent Search Drift

- **Severity & Impact:** SEV-2 discovered after 3 weeks. Wrong prices in search; revenue leakage.
- **Detection:** Manual price audit; no retry trail for failed ES calls.

```mermaid
sequenceDiagram
  participant PG as "Postgres + Debezium"
  participant Kafka
  participant ES

  Note over PG,ES: After CDC adoption
  PG->>Kafka: WAL stream -> keyed events
  Note over ES: down 1 hour
  Kafka->>Kafka: buffer 720k
  ES->>Kafka: resume offset
  Kafka->>ES: catch up ~2.5 min
```

### The Fix

Debezium → Kafka → ES sink; idempotent upserts; slot-lag alerts; ban dual writes in code review.

---

## Multi-Language Production Implementation

````carousel
```go
package outbox

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
)

type PriceChanged struct {
	ProductID int64 `json:"product_id"`
	Price     int64 `json:"price_cents"`
}

func UpdatePriceWithOutbox(ctx context.Context, tx pgx.Tx, id, price int64) error {
	if _, err := tx.Exec(ctx, `UPDATE products SET price=$1 WHERE id=$2`, price, id); err != nil {
		return err
	}
	payload, _ := json.Marshal(PriceChanged{ProductID: id, Price: price})
	_, err := tx.Exec(ctx, `INSERT INTO outbox(aggregate_id, event_type, payload) VALUES ($1,'PriceChanged',$2)`, id, payload)
	return err
}
```
<!-- slide -->
```typescript
export type CdcEvent = {
  op: "c" | "u" | "d" | "r";
  after?: { id: string; price: number; version: number };
};

/** At-least-once safe apply: ignore older versions. */
export function applyPrice(doc: { version: number; price: number } | null, ev: CdcEvent) {
  if (!ev.after) return doc;
  if (doc && ev.after.version <= doc.version) return doc;
  return { price: ev.after.price, version: ev.after.version };
}
```
<!-- slide -->
```python
import json
from typing import Any, Dict


def outbox_row(product_id: int, price: int) -> Dict[str, Any]:
    return {
        "aggregate_id": product_id,
        "event_type": "PriceChanged",
        "payload": json.dumps({"product_id": product_id, "price": price}),
    }


def backlog_catchup_seconds(rate_in: float, downtime_s: float, rate_out: float) -> float:
    return (rate_in * downtime_s) / rate_out
```
<!-- slide -->
```csharp
using System.Text.Json;

public record PriceChanged(long ProductId, long PriceCents);

public static class Outbox
{
    public static (string Sql, object[] Args) Insert(long productId, long priceCents)
    {
        var payload = JsonSerializer.Serialize(new PriceChanged(productId, priceCents));
        return (
            "INSERT INTO outbox(aggregate_id, event_type, payload) VALUES (@id,'PriceChanged',@payload::jsonb)",
            new object[] { productId, payload }
        );
    }

    public static double CatchUpSeconds(double rateIn, double downtimeS, double rateOut)
        => rateIn * downtimeS / rateOut;
}
```
````

---

## Practical Hands-On Verification CLI Workflows

### 1. Catch-up math

```bash
python3 -c "print(200*3600/5000)"
```

### 2. Mentally ban dual write

```bash
echo "DB then Kafka in app code == still dual write"
```

### 3. Slot lag awareness (ops)

```sql
-- SELECT slot_name, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) AS retained
-- FROM pg_replication_slots;
SELECT 'monitor replication slots';
```

---

## Pause and Think

> [!exercise] Why not just retry the Elasticsearch write in the app?

<details><summary>Answer</summary>

The app can crash between commit and retry, and retries can still reorder concurrent updates. CDC derives everything from the committed log — durable and ordered.

</details>

---

## Common Mistakes & Troubleshooting

- “Write DB then Kafka” in app code (still dual write).
- Non-idempotent consumers → double counts on replay.
- Random Kafka keys → per-entity reordering.
- No alert on replication-slot lag until disk full.
- Treating CDC row events as public domain events without an outbox/ACL layer.

---

## Recap in Three Lines

1. Dual writes drift; CDC reads the commit log.
2. Key by entity; idempotent sinks; watch slots.
3. Outbox for business events in the same transaction.

---

## Interview Practice Questions

### Basic Conceptual Questions (Q1–Q4)

<details><summary><strong>Q1: How does CDC avoid dual writes? [BASIC]</strong></summary>

App writes only the database. CDC reads committed changes from the DB log and publishes them in commit order to Kafka; search/caches/warehouses update from there. A down consumer resumes from its offset.

</details>

<details><summary><strong>Q2: What is the dual-write problem? [BASIC]</strong></summary>

Writing two systems with no shared transaction. One write can fail after the other succeeds, or concurrent updates land in different orders — permanent inconsistency.

</details>

<details><summary><strong>Q3: Why key the Kafka topic by product ID? [BASIC]</strong></summary>

Kafka orders only within a partition; the key chooses the partition. Same key ⇒ same partition ⇒ per-product commit order preserved.

</details>

<details><summary><strong>Q4: What is a replication slot? [BASIC]</strong></summary>

Postgres mechanism that retains WAL until a logical consumer (e.g. Debezium) acknowledges it. A stuck consumer can retain WAL until disk fills — must be monitored.

</details>

### Scenario-Based Architecture Questions (Q5–Q8)

<details><summary><strong>Q5: Elasticsearch down one hour — what happens with CDC? [SCENARIO]</strong></summary>

Events accumulate in Kafka (e.g. 720k at 200/s). When ES returns, sink resumes from offset and catches up; idempotent upserts make replays harmless.

</details>

<details><summary><strong>Q6: Need OrderPlaced event, not raw rows. How? [SCENARIO]</strong></summary>

Outbox: in the same transaction as the order insert, insert an outbox row. Debezium publishes outbox ⇒ event iff order committed.

</details>

<details><summary><strong>Q7: Postgres disk filling; `pg_wal` huge. Likely cause? [SCENARIO]</strong></summary>

Replication slot whose consumer is stuck/gone. Fix or drop the slot; alert on lag.

</details>

<details><summary><strong>Q8: Cache invalidation design with CDC? [SCENARIO]</strong></summary>

Consume product updates; delete/update Redis keys by product ID. Idempotent; lag means brief stale cache — acceptable vs dual-write misses.

</details>

### Advanced & Tricky Interview Questions (Q9–Q12)

<details><summary><strong>Q9: CDC delivers at least once. How do consumers stay correct? [TRICKY]</strong></summary>

Idempotent apply: upsert by key with version/LSN; ignore older events. Replays become no-ops.

</details>

<details><summary><strong>Q10: Why not just retry ES in the app? [TRICKY]</strong></summary>

Crash windows and reorderings remain. CDC uses the durable ordered log as the source of propagation.

</details>

<details><summary><strong>Q11: Is “transactional outbox polled by app” still dual write? [TRICKY]</strong></summary>

Polling the outbox in-process can work if the outbox insert is in the same DB transaction; publishing is derived from committed outbox rows (similar guarantee to CDC). Publishing to Kafka in the request path *beside* the DB write without outbox is dual write.

</details>

<details><summary><strong>Q12: How do schema changes interact with CDC? [TRICKY]</strong></summary>

They flow to every consumer. Use a schema registry, expand-contract on payloads, and make consumers tolerant of new fields — coordinate with [lesson 28](../28-zero-downtime-database-migrations/README.md).

</details>

---

## Interview questions

> [!interview]
> **Why don't simple app-level retries solve the dual-write problem between Postgres and Elasticsearch?**  
> Even with retries, the app process can crash after committing to Postgres but before calling Elasticsearch—leaving search permanently stale. Worse, two concurrent updates to the same product can commit in order A→B in Postgres but arrive at Elasticsearch in order B→A, silently overwriting the newer price.

> [!interview]
> **Your Postgres primary's `pg_wal` directory is growing rapidly and threatens to fill the disk. What CDC issue do you check first?**  
> Check `pg_replication_slots` for an inactive or lagging logical replication slot (e.g., a stalled or deleted Debezium connector). Postgres retains WAL segments until the slot acknowledges them; fix the consumer or drop the unused slot.

> [!interview]
> **When should you use the Transactional Outbox pattern instead of streaming raw table rows with Debezium?**  
> When downstream consumers need clean, versioned business events (e.g., `OrderPlaced` spanning multiple tables) rather than internal schema details. Insert the event into an `outbox` table inside the same DB transaction as the business write, and let Debezium stream the outbox table.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Change Data Capture Quiz](/practice/quiz/db-change-data-capture/).

<details>
<summary><strong>1. Why should CDC Kafka messages be keyed by the entity ID (e.g., `product_id`)?</strong></summary>

Kafka only guarantees ordering within a single partition; keying by entity ID routes all changes for that entity to the same partition in commit order.
</details>

<details>
<summary><strong>2. If Elasticsearch is down for 1 hour at 200 writes/sec, what happens in a CDC pipeline?</strong></summary>

Events buffer durably in Kafka (~720,000 events). When Elasticsearch recovers, the sink connector resumes from its last committed offset and catches up.
</details>

<details>
<summary><strong>3. Because CDC + Kafka provides at-least-once delivery, how do sink consumers stay correct on replays?</strong></summary>

Consumers perform idempotent upserts keyed by entity ID and check the event's version or LSN so older replayed events are ignored.
</details>

<details>
<summary><strong>4. How does Debezium bootstrap an existing 50M-row table before streaming live WAL changes?</strong></summary>

It takes an initial consistent **snapshot** of existing rows, records the WAL position/LSN, and then seamlessly switches to streaming incremental changes from that position.
</details>

<details>
<summary><strong>5. How do schema migrations on the source table affect CDC consumers?</strong></summary>

Column additions/renames flow into CDC payloads and can break downstream sinks unless managed with a Schema Registry and backward-compatible Expand-Contract rollouts.
</details>

<details>
<summary><strong>6. Is polling an `outbox` table in the same database still considered a dual write?</strong></summary>

No—because the outbox row is inserted atomically inside the same ACID database transaction as the business state, guaranteeing the event exists if and only if the transaction committed.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Change Data Capture (CDC) — Master Cheat Sheet
> ### 1. Core Architecture
> - **Problem:** App dual writes fail on partial crashes and concurrent reordering.
> - **Solution:** App writes DB only → Debezium reads WAL/binlog (snapshot + stream) → Kafka (keyed by entity ID) → idempotent sinks (ES, Redis, Warehouse).
>
> ### 2. Patterns & Math
> - **Transactional Outbox:** Insert domain event into `outbox` in the same DB transaction for clean business events.
> - **Catch-up time:** $\text{backlog} / (\text{sink\_rate} - \text{ingest\_rate})$.
>
> ### 3. Operations Checklist
> - [ ] Monitor Postgres `pg_replication_slots` lag and `pg_wal` disk usage
> - [ ] Key Kafka topics by entity ID for per-key commit ordering
> - [ ] Enforce idempotent upserts (version/LSN guard) on all sink consumers
> - [ ] Coordinate schema changes via Schema Registry + Expand-Contract

---

## Free PDF notes

[SD-E-031.pdf](/notes/system-design/SD-E-031.pdf)

## Sources

- Debezium documentation
- Kleppmann — “Turning the database inside-out” / DDIA change streams
- Transactional outbox pattern

## Next

[Lesson 32: Distributed SQL Explained — Spanner, CockroachDB, Raft & TrueTime](../32-distributed-sql-explained/README.md)
