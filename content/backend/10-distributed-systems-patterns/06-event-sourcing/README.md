# Module 06: Event Sourcing

<!-- hero: hld -->
**Track 10: Distributed Systems Patterns · Lesson 6 of 9** · Prerequisites: [05-cqrs](../05-cqrs/README.md), PostgreSQL transactions, optimistic concurrency

> [!sixty]
> 1. **Store immutable domain events, not mutable current state.** Instead of overwriting rows with `UPDATE`, append facts (`MoneyDeposited`, `MoneyWithdrawn`) and derive state by folding over the stream.
> 2. **Reducers (`apply`) must be 100% pure functions.** Never send emails, call APIs, or query the clock inside `apply()`—replaying historical events on boot would re-trigger side effects.
> 3. **Enforce Optimistic Concurrency Control (OCC) via `expected_version`.** A unique constraint on `(stream_id, version)` rejects concurrent writers with a conflict error instead of silently overwriting history.
> 4. **Snapshots are disposable performance caches.** Periodically cache folded state (e.g., every 100 events) to bound replay latency, but never treat snapshots as the source of truth.
> 5. **Handle schema evolution and GDPR without mutating history.** Use **Upcasters** to translate old event versions at read time, and **Crypto-Shredding** (deleting per-user KMS keys) to satisfy Right-to-be-Forgotten requests.

## Roadmap

In-place `UPDATE` statements erase the "how" and "why" of every state change—making financial audits, time-travel debugging, and zero-loss history impossible unless you invert storage around immutable events.

After this lecture you will be able to:
- Model an aggregate's current state as a pure deterministic fold: $\text{State} = \text{reduce}(\text{apply}, \text{Events}, \text{InitialState})$.
- Enforce **Optimistic Concurrency Control (OCC)** on an append-only SQL event store using `(stream_id, version)`.
- Accelerate long event-stream hydration with **Snapshots** and evolve old event schemas safely with **Upcasters**.
- Implement GDPR erasure in an immutable log using **Cryptographic Shredding**.

> [!key]
> In Event Sourcing, the append-only event log is the sole authoritative truth—current state, snapshots, and CQRS read models are all deterministic, rebuildable projections of that log.

Traditional relational applications rely on state-in-place mutation: executing an SQL `UPDATE orders SET status = 'shipped'` overwrites prior data on disk. While simple, in-place updates discard the historical record of *how* and *why* an entity transitioned between states. When audit compliance, financial forensics, or time-travel queries are required ("What was this customer's balance last Tuesday at 3:15 PM?"), state-in-place storage cannot answer. **Event Sourcing** inverts this paradigm: instead of storing current state, you store the **complete, immutable, append-only sequence of domain events** that occurred (`AccountOpened`, `MoneyDeposited`, `MoneyWithdrawn`). Current state is never stored as the source of truth—it is computed dynamically as a mathematical **fold (reduction)** over the event log.

> [!TIP]
> **The Golden Rule:** Current state is a derived, recomputable fold over an immutable, append-only event log. Commands validate business invariants; events record immutable facts; optimistic version checks (`expected_version`) guarantee stream concurrency; and snapshots serve strictly as disposable performance caches.

---

## 1. Visual Mental Models

### State as a Pure Mathematical Fold over Domain Events

Current aggregate state is calculated by reducing historical events using a deterministic, side-effect-free reducer: $\text{State} = \text{reduce}(\text{apply}, \text{Events}, \text{InitialState})$:

```mermaid
flowchart TD
    INIT[("Initial: $0 (v1 Opened)")] -->|"E2: Deposit (+$100)"| S2["v2: $100"]
    S2 -->|"E3: Withdraw (-$30)"| S3["v3: $70"]
    S3 -->|"E4: Deposit (+$50)"| CURR[("Current: $120 (v4)")]

    classDef st fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef cur fill:#e8f5e9,stroke:#388e3c,stroke-width:2px;

    class INIT,S2,S3 st;
    class CURR cur;
```

### The Command-Event Processing Cycle with Optimistic Concurrency Control (OCC)

Every state mutation executes through a rigorous three-step cycle protected by stream versioning:

```mermaid
sequenceDiagram
    autonumber
    participant Client as API Client
    participant App as Account Aggregate
    participant Store as Event & Snapshot Store

    Client->>App: Withdraw($50)
    App->>Store: Load snapshot v100 ($200) + events > v100
    Store-->>App: [v101: +$20, v102: -$10] -> $210
    Note over App: $210 >= $50 -> Emit v103 (-$50)
    App->>Store: INSERT (stream=101, v=103) [OCC Check]
    Store-->>App: Committed
    App-->>Client: 200 OK (balance: $160)
```

> [!model]
> Think of **Event Sourcing** like a **bank passbook ledger**: the bank never erases your previous balance with correction fluid; it appends `+100`, `-30`, `+50` on new lines, and your current balance is simply the sum of all lines—with a periodic "balance brought forward" line (a snapshot) so you don't have to add from page 1 every time.

> [!pitfall]
> **Putting side effects (`send_email()`, `http.post()`, `datetime.now()`) inside the `apply()` reducer.** Every time the service hydrates an aggregate by replaying its event stream, `apply()` re-runs on historical events—re-sending thousands of old customer emails or diverging on timestamps. Keep `apply()` 100% pure.

---

## 2. Structured Reference Grids

### State-in-Place CRUD vs. Event Sourcing Architectural Comparison

| Dimension | Traditional State-in-Place CRUD | Event Sourcing |
| :--- | :--- | :--- |
| **Source of Truth** | Current database row (e.g. `status = 'SHIPPED'`) | **Append-Only Immutable Event Stream** |
| **History Retention** | Lost upon update unless manually tracked in audit tables | **Complete, permanent, untampered historical log** |
| **Temporal Queries** | Impossible ("What was the balance 6 months ago?") | **Native** (Replay events up to target timestamp) |
| **Concurrency Control** | Pessimistic table locks (`SELECT FOR UPDATE`) | **Optimistic Concurrency Control (OCC)** on version |
| **GDPR Deletion** | Trivial (`DELETE FROM users WHERE id = 101`) | Requires **Crypto-Shredding** or tombstone projections |
| **System Complexity** | Low (Intuitive, standard CRUD) | **High** (Requires snapshotting, upcasting, CQRS) |

### Industrial Event Store Relational Schema

```sql
CREATE TABLE event_streams (
    stream_id       UUID PRIMARY KEY,
    aggregate_type  VARCHAR(64) NOT NULL,
    current_version BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE domain_events (
    id              BIGSERIAL PRIMARY KEY,
    stream_id       UUID NOT NULL REFERENCES event_streams(stream_id),
    version         BIGINT NOT NULL,
    event_type      VARCHAR(128) NOT NULL,
    payload         JSONB NOT NULL,
    metadata        JSONB NOT NULL,               -- trace_id, user_id, timestamp
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_stream_version UNIQUE (stream_id, version) -- Prevents concurrent append races!
);

CREATE TABLE aggregate_snapshots (
    stream_id       UUID PRIMARY KEY,
    version         BIGINT NOT NULL,
    state           JSONB NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 3. Production War Story

### The 450,000 Event Replay Crash & The Unversioned Schema Drift

#### The Incident
A FinTech payment gateway built its merchant accounts using Event Sourcing. Over 4 years, a high-volume merchant accumulated 450,000 transaction events in their stream. The team did not implement snapshotting. Whenever the merchant initiated a payout, the API replayed all 450,000 events from the PostgreSQL event table into memory. During Black Friday, payout requests caused memory allocations to explode by 1.8GB per request. Node.js processes crashed with `JavaScript heap out of memory`, and API timeouts climbed to 45 seconds. Worse, an earlier deploy had renamed the payload field `amount_cents` to `amount` without an upcaster; older historical events failed to deserialize, corrupting balance recalculations for all enterprise accounts.

```mermaid
sequenceDiagram
    autonumber
    participant Merchant as Merchant
    participant API as Payout API (2GB RAM)
    participant DB as Postgres (450k Events)

    Merchant->>API: POST /api/payouts ($10,000)
    API->>DB: SELECT * FROM events (merchant_901)
    DB-->>API: Streams 450,000 JSON rows
    Note over API: Deserializing 450k objects -> 1.95GB RAM
    Note over API: FATAL: Process crashes with OOM!
```

#### The Root Cause
1. **Missing Snapshots:** Loading state took $O(N)$ operations over all historical events, leading to catastrophic memory and latency degradation as streams aged.
2. **Unversioned Schema Drift:** Modifying event payload structures without implementing **Upcasters** broke backward compatibility for older serialized events.

#### The Verified Production Fix
1. Implemented automatic **Snapshotting**: every 500 events, a worker commits a compressed snapshot of the aggregate state to `aggregate_snapshots`. Loading now takes $O(1)$ snapshot read $+ O(\le 500)$ events.
2. Built an **Event Upcaster Pipeline**: all deserialization logic routes through schema adapters that translate legacy `v1` schemas into modern `v2` objects on-the-fly.

---

## 4. Multi-Language Production Implementations

### Go (Production Aggregate Root with Optimistic Concurrency Control)

```go
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	_ "github.com/lib/pq"
)

type BankAccountState struct {
	ID      uuid.UUID `json:"id"`
	Balance float64   `json:"balance"`
	Open    bool      `json:"open"`
	Version int64     `json:"version"`
}

// Pure Event Reducer: Absolutely NO side effects or external I/O!
func ApplyEvent(state BankAccountState, eventType string, payload []byte) BankAccountState {
	var data map[string]interface{}
	json.Unmarshal(payload, &data)

	switch eventType {
	case "AccountOpened":
		state.Open = true
		state.Balance = data["initial_balance"].(float64)
	case "MoneyDeposited":
		state.Balance += data["amount"].(float64)
	case "MoneyWithdrawn":
		state.Balance -= data["amount"].(float64)
	}
	return state
}

type EventStore struct {
	db *sql.DB
}

func (s *EventStore) LoadAggregate(ctx context.Context, streamID uuid.UUID) (*BankAccountState, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT version, event_type, payload 
		FROM domain_events WHERE stream_id = $1 ORDER BY version ASC;
	`, streamID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	state := BankAccountState{ID: streamID, Balance: 0, Open: false, Version: 0}
	for rows.Next() {
		var version int64
		var eventType string
		var payload []byte
		if err := rows.Scan(&version, &eventType, &payload); err != nil {
			return nil, err
		}
		state = ApplyEvent(state, eventType, payload)
		state.Version = version
	}
	return &state, nil
}

func (s *EventStore) AppendEvent(ctx context.Context, streamID uuid.UUID, expectedVersion int64, eventType string, payload interface{}) error {
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	newVersion := expectedVersion + 1
	// Optimistic Concurrency Control: UNIQUE(stream_id, version) constraint will reject conflicts
	_, err = s.db.ExecContext(ctx, `
		INSERT INTO domain_events (stream_id, version, event_type, payload, metadata)
		VALUES ($1, $2, $3, $4, '{}');
	`, streamID, newVersion, eventType, payloadBytes)

	if err != nil {
		return fmt.Errorf("concurrency conflict: stream modified by another worker: %w", err)
	}
	return nil
}

// Command Handler: Enforces business invariants before appending
func WithdrawMoney(ctx context.Context, store *EventStore, streamID uuid.UUID, amount float64) error {
	state, err := store.LoadAggregate(ctx, streamID)
	if err != nil {
		return err
	}

	if !state.Open {
		return errors.New("cannot withdraw from a closed account")
	}
	if state.Balance < amount {
		return fmt.Errorf("insufficient funds: balance is %.2f, requested %.2f", state.Balance, amount)
	}

	return store.AppendEvent(ctx, streamID, state.Version, "MoneyWithdrawn", map[string]interface{}{
		"amount": amount,
		"time":   time.Now().UTC().Format(time.RFC3339),
	})
}
```

---

### Node.js / TypeScript (Event-Sourced Aggregate with Snapshots)

```typescript
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export interface OrderState {
  orderId: string;
  items: string[];
  status: 'NEW' | 'PAID' | 'CANCELLED';
  version: number;
}

export class OrderAggregate {
  public state: OrderState;

  constructor(orderId: string) {
    this.state = { orderId, items: [], status: 'NEW', version: 0 };
  }

  // Pure Reducer: No async calls, no validation, deterministic state transitions
  apply(eventType: string, payload: any): void {
    switch (eventType) {
      case 'OrderCreated':
        this.state.items = payload.items;
        this.state.status = 'NEW';
        break;
      case 'OrderPaid':
        this.state.status = 'PAID';
        break;
      case 'OrderCancelled':
        this.state.status = 'CANCELLED';
        break;
    }
  }

  // Command: Validate rules and return new event
  pay(): { eventType: string; payload: any } {
    if (this.state.status === 'CANCELLED') {
      throw new Error('Cannot pay for a cancelled order');
    }
    if (this.state.status === 'PAID') {
      throw new Error('Order is already paid');
    }
    return { eventType: 'OrderPaid', payload: { paidAt: new Date().toISOString() } };
  }
}

export async function appendWithOCC(streamId: string, expectedVersion: number, event: { eventType: string; payload: any }) {
  const client = await pool.connect();
  try {
    const newVersion = expectedVersion + 1;
    await client.query(
      `INSERT INTO domain_events (stream_id, version, event_type, payload, metadata) 
       VALUES ($1, $2, $3, $4, '{}');`,
      [streamId, newVersion, event.eventType, JSON.stringify(event.payload)]
    );
  } catch (err: any) {
    if (err.code === '23505') { // Postgres Unique Violation
      throw new Error(`OCC Conflict: Stream ${streamId} was updated concurrently.`);
    }
    throw err;
  } finally {
    client.release();
  }
}
```

---

### Python (`EventStore` Engine with Snapshot Cache & Crypto-Shredding)

```python
import json
import psycopg

class EventStore:
    def __init__(self, db_url: str):
        self.db_url = db_url

    def get_state(self, stream_id: str):
        with psycopg.connect(self.db_url) as conn:
            with conn.cursor() as cur:
                # 1. Fetch latest snapshot if available
                cur.execute("SELECT version, state FROM aggregate_snapshots WHERE stream_id = %s;", (stream_id,))
                snapshot = cur.fetchone()
                
                version_offset = 0
                state = {"balance": 0.0, "status": "OPEN"}
                if snapshot:
                    version_offset = snapshot[0]
                    state = snapshot[1]

                # 2. Replay events occurring AFTER snapshot
                cur.execute(
                    "SELECT version, event_type, payload FROM domain_events WHERE stream_id = %s AND version > %s ORDER BY version ASC;",
                    (stream_id, version_offset)
                )
                events = cur.fetchall()
                
                current_version = version_offset
                for ver, event_type, payload in events:
                    state = self._apply(state, event_type, payload)
                    current_version = ver

                return state, current_version

    def _apply(self, state: dict, event_type: str, payload: dict) -> dict:
        """Pure reducer function"""
        if event_type == "Deposited":
            state["balance"] += payload["amount"]
        elif event_type == "Withdrawn":
            state["balance"] -= payload["amount"]
        return state

    def append_event(self, stream_id: str, expected_version: int, event_type: str, payload: dict):
        new_version = expected_version + 1
        with psycopg.connect(self.db_url) as conn:
            with conn.cursor() as cur:
                try:
                    cur.execute(
                        "INSERT INTO domain_events (stream_id, version, event_type, payload, metadata) VALUES (%s, %s, %s, %s, '{}');",
                        (stream_id, new_version, event_type, json.dumps(payload))
                    )
                    conn.commit()
                except psycopg.errors.UniqueViolation:
                    conn.rollback()
                    raise RuntimeError(f"Concurrency Conflict: Stream {stream_id} version changed concurrently.")
```

---

## 5. Practical Hands-On Verification

### 1. Inspect Stream Event Chronology via SQL

Query the raw immutable events that compose an aggregate's lifecycle:

```sql
SELECT version, event_type, payload, created_at 
FROM domain_events 
WHERE stream_id = '11111111-2222-3333-4444-555555555555' 
ORDER BY version ASC;
```

**Output:**
```text
 version |   event_type   |             payload              |          created_at           
---------+----------------+----------------------------------+-------------------------------
       1 | AccountOpened  | {"initial_balance": 100.0}       | 2026-11-09 17:00:00.104201+00
       2 | MoneyDeposited | {"amount": 50.0}                 | 2026-11-09 17:02:15.201402+00
       3 | MoneyWithdrawn | {"amount": 30.0}                 | 2026-11-09 17:05:40.910240+00
```
*(Computed Current Balance: $100 + $50 - $30 = $120).*

### 2. Test Optimistic Concurrency Control (OCC) Rejection

Simulate two concurrent workers attempting to write version `4` simultaneously:

```sql
-- Worker 1 succeeds
INSERT INTO domain_events (stream_id, version, event_type, payload, metadata) 
VALUES ('11111111-2222-3333-4444-555555555555', 4, 'MoneyDeposited', '{"amount": 10}', '{}');

-- Worker 2 attempts same version
INSERT INTO domain_events (stream_id, version, event_type, payload, metadata) 
VALUES ('11111111-2222-3333-4444-555555555555', 4, 'MoneyWithdrawn', '{"amount": 5}', '{}');
```

**Output (Worker 2):**
```text
ERROR: duplicate key value violates unique constraint "uq_stream_version"
DETAIL: Key (stream_id, version)=(11111111-2222-3333-4444-555555555555, 4) already exists.
```
*(Worker 2 is prevented from corrupting the stream; it catches the conflict, reloads the fresh aggregate state, and reapplies its command).*

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: The Fatal Side-Effect Inside `Apply()` Anti-Pattern</strong></summary>

**Scenario:** A developer puts email dispatch logic inside the event reducer:
```python
def apply(state, event):
    if event.type == "OrderPlaced":
        send_email(event.user_email) # FATAL FLAW!
        state.status = "PLACED"
    return state
```
When the application restarts and hydrates 1,000 orders from the event store, what disaster occurs?

*Explanation:*
The application replays historical events from months ago. If `apply()` contains side effects, the server re-sends 1,000 historical order emails to customers upon every single boot or state hydration!
**The Invariant:** **Reducers (`apply`) must be 100% pure mathematical functions**. They must contain zero network I/O, zero database queries, and zero side effects. Side effects must execute exclusively in **Command Handlers** or **Event Projections**.
</details>

<details>
<summary><strong>Checkpoint 2: GDPR "Right to be Forgotten" in an Append-Only Log</strong></summary>

**Scenario:** Under European GDPR regulations, a customer requests full deletion of their personal data. However, the application uses an append-only, immutable event log where `DELETE` statements are strictly forbidden. How do you comply with the law without violating immutability?

*Explanation:*
Use **Cryptographic Shredding (Crypto-Shredding)**:
1. Store PII fields (name, email, SSN) encrypted inside event payloads using a unique per-user symmetric cryptographic key stored in a separate key management service (KMS).
2. When the user exercises their "Right to be Forgotten," delete their single symmetric key from the KMS.
3. The events remain in the immutable log, but all personal data is rendered permanently unrecoverable mathematical noise, fulfilling legal erasure requirements while preserving complete transaction graph integrity.
</details>

<details>
<summary><strong>Checkpoint 3: The Danger of Treating Snapshots as Authoritative Truth</strong></summary>

**Scenario:** An application stores snapshots in Redis for fast access. A bug in a deployment writes a corrupted snapshot with `balance = -9999`. A junior engineer proposes fixing it by manually updating the Redis snapshot row. Why is this dangerous?

*Explanation:*
Snapshots are **disposable performance caches**, not the source of truth. If you treat snapshots as authoritative truth, bugs become permanent, and you destroy your ability to rebuild state from the event log.
**The Fix:** Simply delete the corrupted snapshot: `DELETE FROM aggregate_snapshots WHERE stream_id = :id`. The event sourcing engine falls back to replaying from the authoritative immutable event stream, restoring the correct balance immediately.
</details>

---

> [!cheatsheet] Event Sourcing — Master Cheat Sheet
> ### 1. Core Building Blocks
> - **Command:** Imperative intent (`WithdrawMoney`); validated against current folded state; may be rejected.
> - **Event:** Past-tense immutable fact (`MoneyWithdrawn`); never rejected once appended.
> - **Reducer (`apply`):** Pure function `(state, event) -> new_state` with zero I/O or side effects.
> - **OCC:** `UNIQUE (stream_id, version)` prevents two concurrent commands from appending the same version.
>
> ### 2. Scale, Evolution & Compliance
> - **Snapshots:** Cache `(stream_id, version, state)` every $N$ events; delete and recompute if ever corrupted.
> - **Upcasters:** Transform `v1` event JSON to `v2` shape in memory during replay without mutating stored rows.
> - **Crypto-Shredding:** Encrypt PII with a per-user KMS key; delete the key on GDPR erasure requests.
>
> ### 3. Production Safety Checklist
> - [ ] Keep `apply()` strictly pure—move all emails, webhooks, and external calls to Command Handlers or Projectors
> - [ ] Enforce `UNIQUE (stream_id, version)` in the event store for Optimistic Concurrency Control
> - [ ] Version every event schema (`event_version`) and write Upcasters before deploying breaking payload changes
> - [ ] Never mutate or `UPDATE` historical rows in the event store

---

## Interview questions

> [!interview]
> **Why must the `apply()` / reducer function in Event Sourcing be strictly pure and side-effect-free?**  
> Because `apply()` is executed repeatedly whenever an aggregate is hydrated from its event log (on restarts, cache misses, or time-travel queries). Any I/O—such as sending an email, calling a webhook, or reading `time.Now()`—would re-execute for historical events or produce different state on replay.

> [!interview]
> **How does Event Sourcing prevent two concurrent requests from double-spending the same account?**  
> Through **Optimistic Concurrency Control (OCC)** on the event stream. When loading the account at version `102`, the command handler attempts to `INSERT` the new event at `version = 103`. A `UNIQUE (stream_id, version)` constraint guarantees only one writer succeeds; the second hits a unique violation and must reload and re-validate.

> [!interview]
> **How do you satisfy GDPR "Right to be Forgotten" deletion requests if the event store is append-only and immutable?**  
> Using **Cryptographic Shredding (Crypto-Shredding)**: encrypt PII fields inside events using a per-user symmetric key stored in a KMS. When the user requests erasure, delete their KMS key—rendering the PII permanently unreadable while keeping the immutable event log intact.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Event Sourcing Quiz](/practice/quiz/backend-ds-event-sourcing/).

<details>
<summary><strong>1. In Event Sourcing, what is the authoritative source of truth?</strong></summary>

The **append-only, immutable stream of domain events**; current entity state is derived by folding (`reduce`) over those events.
</details>

<details>
<summary><strong>2. What happens if you put `send_email()` inside an aggregate's `apply(state, event)` method?</strong></summary>

Every time the aggregate is rehydrated by replaying its event stream, historical `OrderPlaced` events will re-trigger `send_email()`, spamming customers on restarts or rebuilds.
</details>

<details>
<summary><strong>3. How does Optimistic Concurrency Control (OCC) work in a SQL event store?</strong></summary>

By enforcing a `UNIQUE (stream_id, version)` constraint and inserting the next event with `expected_version + 1`; concurrent writers collide on the unique key and must retry.
</details>

<details>
<summary><strong>4. If a snapshot in Redis or PostgreSQL becomes corrupted by a bug, how do you fix it?</strong></summary>

Delete the corrupted snapshot row; snapshots are disposable performance caches, so the engine simply replays from the authoritative event stream to reconstruct the true state.
</details>

<details>
<summary><strong>5. How do you handle old `v1` events in an immutable log after your code expects `v2` fields?</strong></summary>

Use an **Upcaster** during event deserialization/replay to transform `v1` payloads into `v2` structures in memory without modifying the stored events.
</details>

<details>
<summary><strong>6. How does Crypto-Shredding reconcile GDPR erasure with an immutable event log?</strong></summary>

PII is encrypted with a per-user key in a KMS; deleting that single key makes the PII inside all historical events permanently unrecoverable without `DELETE`ing log rows.
</details>

---

## Next

[07-consensus-and-coordination](../07-consensus-and-coordination/README.md) — event
sourcing's `append` needed exactly one thing to be correct under concurrency: agreement
on the *order* and *version* of events, so two writers can't both claim version N.
Scale that need up — many nodes agreeing on a single value, a single leader, a single
ordered log — and you arrive at **consensus**, the deepest coordination problem in
distributed systems. The next module gives a practical, concept-level tour of consensus
(Raft), leader election, and — the punchline of the whole track — why you almost always
reach for a battle-tested tool (etcd, ZooKeeper, Postgres) that already solved it
rather than building your own.
