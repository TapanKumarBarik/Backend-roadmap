# Lesson 15: Consistency Models

<!-- hero: hld -->
**Track 01: Core Fundamentals · Lesson 15 of 19** · Prerequisites: [Lesson 14: PACELC Theorem](../14-pacelc-theorem/README.md)

> [!sixty]
> 1. **Consistency is a costed spectrum, not a binary toggle.** It runs from **Linearizable** (single-copy real-time illusion, highest coordination RTT) through **Sequential** and **Causal** down to **Eventual** (cheapest, highest availability).
> 2. **Pick the weakest model that protects business invariants per operation.** Use Linearizability for seat reservations and balances, Causal ordering for comment threads, and Eventual consistency for like counters.
> 3. **Protect individual users on cheap replicas with session guarantees.** **Read-Your-Writes** ensures an author immediately sees their own edit; **Monotonic Reads** prevents a balance from flickering backward on refresh.
> 4. **WAL-LSN routing gives you 99% replica scale + 100% author freshness.** Store the writer's commit LSN in session state and fall back to the primary only when `pg_last_wal_replay_lsn() < session_lsn`.
> 5. **Linearizability ≠ Serializability ≠ Durability.** Linearizability is single-object real-time recency; Serializability is multi-object transaction isolation; Durability is surviving disk/node loss.

> [!TIP]
> **Free PDF Notes:** [Download SD-A-015.pdf](/notes/system-design/SD-A-015.pdf) · [Phase 1, Core Fundamentals (PDF)](/notes/system-design/Phase1_Core_Fundamentals_Notes.pdf)

> [!NOTE]
 of Consistency Modeling:** Consistency is never a binary toggle—it is a costed **spectrum** running from **Linearizable** (real-time single-copy illusion, highest coordination latency) down through **Sequential**, **Causal**, and **Eventual** consistency (cheapest, highest availability). Always select the weakest model that protects business invariants **per operation**, and shield individual user UX on cheap asynchronous replicas using **session guarantees** like **Read-Your-Writes** and **Monotonic Reads**.

## Roadmap

Choosing the wrong consistency model either breaks user trust ("my edit vanished!") or wastes 100 ms+ of consensus RTT on harmless counters.

After this lecture you will be able to:
- Place **Linearizable**, **Sequential**, **Causal**, and **Eventual** consistency on a coordination-cost vs. guarantee spectrum.
- Explain why asynchronous read replicas break **Read-Your-Writes** and **Monotonic Reads**—and fix both without abandoning replicas.
- Implement a WAL-LSN session router (`pg_current_wal_lsn` vs. `pg_last_wal_replay_lsn`) to give authors 100% freshness while keeping 99% of reads on replicas.
- Separate **Linearizability** (single-object recency), **Serializability** (multi-object transaction isolation), and **Durability** (surviving hardware loss).

> [!key]
> Select the weakest consistency model per operation that preserves correctness, and layer client-centric session guarantees (Read-Your-Writes, Monotonic Reads) on top of asynchronous replicas so users never see their own edits vanish or time move backward.

---

## Visual Mental Models & Architecture

### The Consistency Strength vs. Coordination Cost Spectrum

![Stronger models are easier to reason about but need coordination; weaker ones are cheaper and stay available.](images/figure-1.svg)

*Figure 1. Stronger models are easier to reason about but need coordination; weaker ones are cheaper and stay available.*

### Why Read-Your-Writes Fails Across Asynchronous Replicas

![The write goes to the primary, the reload reads a lagging replica, and the author sees the old value.](images/figure-2.svg)

*Figure 2. The write goes to the primary, the reload reads a lagging replica, and the author sees the old value.*

### LSN-Tracked Read-Your-Writes Architecture (99% Replica Scale + 100% Author Freshness)

> [!model]
> Think of a **WAL-LSN watermark** like a receipt number at a deli counter: if the replica's display board hasn't reached your receipt number yet, you step over to the primary counter; once it catches up, you use the fast replica line.

> [!pitfall]
> **Confusing Eventual Consistency with data loss.** Eventual consistency means *other replicas* may temporarily lag behind; it does **not** mean committed writes are lost. If the primary flushes to durable multi-AZ storage before acknowledging, durability is intact even while replicas converge asynchronously.

```mermaid
sequenceDiagram
    autonumber
    actor Users as Author / Reader
    participant Router as Smart Session Router
    participant DBs as Primary & Async Replica

    Users->>Router: Author POST /profile -> save LSN '0/1A04F00'
    Router->>DBs: Write Primary -> LSN '0/1A04F00'

    Users->>Router: Author refreshes GET /profile
    Router->>DBs: Replica LSN '0/1A04B10' < '0/1A04F00' (Lag!)
    Router->>DBs: Fallback to Primary -> Fresh Bio!
    Router-->>Users: 200 OK (Read-Your-Writes!)

    Users->>Router: Reader GET /profile -> Async Replica (Fast!)
```

---

## Systematic Taxonomic Reference Grids

### The Four Core Consistency Models Matrix

| Consistency Model | Exact Ordering & Freshness Promise | Hardware / Network Cost | Safe Use Cases | Dangerous Failure Mode If Misapplied |
| :--- | :--- | :--- | :--- | :--- |
| **Linearizable** | Once a write completes in real physical time, **every subsequent read globally** observes it—as if one physical copy existed. | Highest (Consensus quorum / cross-node coordination + RTT wait). | Distributed locks, leader election, unique seat reservations, financial balances. | Overpaying synchronization latency on cosmetic or cacheable reads. |
| **Sequential** | All nodes agree on the exact **total order** of operations, though reads may trail real wall-clock time slightly. | High (Ordered log replication, weaker real-time freshness guarantee). | Replicated state machines, event logs, sequential audit pipelines. | Confusing sequential order with real-time linearizability across external channels. |
| **Causal** | Any operation **causally dependent** on another (e.g., reply B to post A) is seen in cause-before-effect order by everyone; unrelated writes can commute. | Moderate (Logical clocks / vector versions; stays partition-tolerant!). | Chat threads, nested comment trees, collaborative edits. | Comments appearing above the parent post they reply to if dropped to eventual. |
| **Eventual** | If new writes halt, replicas eventually converge to matching values; until then, reads can return arbitrarily stale snapshots. | **Lowest** (Zero coordination on read path; scales linearly with async replicas). | Like counters, view counts, analytics dashboards, catalogs, search indexes. | **Vanishing edits / overselling:** user updates bio and refresh says "old bio", or 2 buyers claim last stock unit. |

### The Four Session Guarantees (Protecting Individual Users on Cheap Replicas)

Between strong linearizability and raw eventual consistency, **session guarantees** restore human sanity per user without sacrificing fleet-wide read scaling:

1. **Read-Your-Writes:** After a user mutates data, subsequent reads by that *same user* always observe their own commit (via short primary pinning, WAL LSN comparison, or sticky write-window cookies).
2. **Monotonic Reads:** Once a user observes version $V_2$, subsequent reads by that user will never revert backwards in time to an older replica holding $V_1$ (achieved via LSN high-watermarks or pinning a user session to one replica).
3. **Monotonic Writes:** Consecutive writes issued by the same session serialize in order ($W_1$ always executes before $W_2$) so later updates never get reordered ahead of earlier ones.
4. **Writes-Follow-Reads:** Any write a user performs after reading state $S$ is ordered strictly causally after $S$ globally (preventing replies from landing chronologically ahead of the parent comment).

> [!NOTE]
> **Linearizable vs. Serializable (Classic Tricky Interview Question):**
> - **Linearizability** is a real-time **single-object** recency guarantee (CAP's `C`).
> - **Serializability** is a **multi-object transaction isolation** guarantee (ACID's `I`: concurrent multi-row transactions produce a result equivalent to running serially, without necessarily respecting real-time order across unrelated connections).
> - **Strict Serializability (External Consistency)** combines both—delivering transactional ACID isolation *and* real-time linearizable order simultaneously (e.g., Google Spanner).

### Key Terms Reference

| Term | Operational Meaning |
| :--- | :--- |
| **Linearizable** | Real-time single-copy read/write semantics across all clients. |
| **Causal** | Causes always become visible ahead of their effects; independent operations stay concurrent. |
| **Eventual** | Replicas converge once writes pause, permitting transient stale reads. |
| **Read-Your-Writes** | Session guarantee ensuring authors immediately see their own completed mutations. |
| **Monotonic Reads** | Session guarantee preventing a user's timeline/balance from jumping backwards on refresh. |
| **Replica Lag** | Replication delay measured as time (`pg_last_xact_replay_timestamp`) or byte offset (`pg_last_wal_replay_lsn`). |

---

## Production War Stories: Incident Post-Mortem

### SEV-2 Post-Mortem: The Vanishing Signup & Disordered Comment Thread Outage

#### Incident Overview
* **Severity:** SEV-2 (`12%` Onboarding Drop-Off & Customer Support Flood)
* **Detection Time:** 2 hours 40 minutes post-replica rollout
* **Resolution Time:** 45 minutes
* **Impact:** `3,400+` newly registered accounts saw `"404 User Not Found"` right after clicking "Create Account" while `POST /signup` returned `201 Created`, and users reloading profile screens watched saved bios flicker randomly between old and new text.

#### What Happened
A growing consumer web app added 4 asynchronous PostgreSQL read replicas (`~350ms` average lag, spiking to `1.8s` under traffic) and routed **every** HTTP `GET` request globally round-robin across those replicas.
1. A new user submitted `POST /signup` (routed to the **Primary**), received `201 Created`, and the frontend SPA immediately triggered `GET /api/me` (`20ms` later) to load their dashboard.
2. Load balancing sent `GET /api/me` to Replica #3, which hadn't yet replayed the signup WAL frame—returning `404 User Not Found` and locking the brand-new customer onto an error screen!
3. Meanwhile, users editing bios refreshed repeatedly, hitting Replica #1 (caught up -> new bio), then Replica #4 (lagging -> old bio), violating both **Read-Your-Writes** and **Monotonic Reads**.

```mermaid
sequenceDiagram
    autonumber
    actor User as New Signup User
    participant Primary as Primary DB (via LB)
    participant Replicas as Async Replicas (via LB)

    User->>Primary: POST /signup (LSN 0/900)
    Primary-->>User: 201 Created

    User->>Replicas: GET /api/me (20ms later) -> Rep 3
    Replicas-->>User: 404 Not Found (LSN 0/700, 350ms lag!)

    User->>Replicas: Refresh -> Rep 1 (LSN 0/900)
    Replicas-->>User: 200 OK (Confusing flicker!)
```

#### Root Cause Analysis
1. **Naive Global Read-Replica Splitting:** Routing `GET` calls indiscriminately across round-robin async replicas ignored per-operation consistency requirements (`GET /api/me` immediately post-write requires Read-Your-Writes).
2. **Absence of Monotonic Session High-Watermarks:** Without LSN tracking or replica pinning per session, consecutive page refreshes bounced between replicas at different replay positions.

#### The Fix & Architectural Hardening
1. **WAL-LSN Session Tracking (`pg_current_wal_lsn`):** Stored each user's last write LSN inside an encrypted session cookie/Redis hash (`last_write_lsn:{uid}`). Subsequent reads inspect replica `pg_last_wal_replay_lsn() >= session_lsn`: only lagging replicas fall back to the primary; once caught up (or for users who didn't just write), all traffic stays on cheap replicas!
2. **Authoritative Primary Pin for Auth & Signup Paths:** Hard-pinned `GET /api/me` after `POST /signup` (`window = 5s`) directly to primary/LSN check.

---

## Multi-Language Production Implementation: WAL-LSN Read-Your-Writes Router

Notice how clean the pattern is across all languages: **(1)** commit write on Primary, **(2)** capture `pg_current_wal_lsn()`, and **(3)** on reads check whether the target replica satisfies `pg_last_wal_replay_lsn() >= user_lsn`, falling back strictly for that author if the replica lags—keeping $99\%+$ of unrelated traffic on replicas.

````carousel
```python
from sqlalchemy import create_engine, text

primary = create_engine("postgresql+psycopg://postgres:devpass@localhost:5432/shop")
replica = create_engine("postgresql+psycopg://postgres:devpass@localhost:5433/shop")
last_write_lsn: dict[int, str] = {}  # per user; in production, keep in Redis / signed session cookie

def save_bio(uid: int, bio: str) -> str:
    with primary.begin() as c:
        c.execute(text("UPDATE profiles SET bio = :b WHERE id = :i"), {"b": bio, "i": uid})
    # Capture log position strictly AFTER COMMIT so the LSN covers the committed transaction
    with primary.connect() as c:
        lsn = c.execute(text("SELECT pg_current_wal_lsn()::text")).scalar_one()
        last_write_lsn[uid] = lsn
        return lsn

def read_bio(uid: int) -> tuple[str, str]:
    query = text("SELECT bio FROM profiles WHERE id = :i")
    lsn = last_write_lsn.get(uid)
    with replica.connect() as c:
        caught_up = lsn is None or c.execute(
            text("SELECT pg_last_wal_replay_lsn() >= CAST(:l AS pg_lsn)"), {"l": lsn}
        ).scalar_one()
        if caught_up:
            return "replica", c.execute(query, {"i": uid}).scalar_one()

    # Replica still lags behind this user's own commit -> protect Read-Your-Writes via Primary
    with primary.connect() as c:
        return "primary_fallback", c.execute(query, {"i": uid}).scalar_one()
```
<!-- slide -->
```go
package consistencymodels

import (
	"context"
	"database/sql"
	"sync"
)

type LSNTrackedRouter struct {
	primary      *sql.DB
	replica      *sql.DB
	mu           sync.RWMutex
	userWriteLSN map[int64]string
}

func NewLSNTrackedRouter(primary, replica *sql.DB) *LSNTrackedRouter {
	return &LSNTrackedRouter{
		primary:      primary,
		replica:      replica,
		userWriteLSN: make(map[int64]string),
	}
}

func (r *LSNTrackedRouter) SaveBio(ctx context.Context, userID int64, bio string) error {
	tx, err := r.primary.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "UPDATE profiles SET bio = $1 WHERE id = $2", bio, userID); err != nil {
		_ = tx.Rollback()
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}

	var lsn string
	if err := r.primary.QueryRowContext(ctx, "SELECT pg_current_wal_lsn()::text").Scan(&lsn); err != nil {
		return err
	}
	r.mu.Lock()
	r.userWriteLSN[userID] = lsn
	r.mu.Unlock()
	return nil
}

func (r *LSNTrackedRouter) ReadBio(ctx context.Context, userID int64) (bio string, source string, err error) {
	r.mu.RLock()
	lsn, hasWrite := r.userWriteLSN[userID]
	r.mu.RUnlock()

	if !hasWrite {
		err = r.replica.QueryRowContext(ctx, "SELECT bio FROM profiles WHERE id = $1", userID).Scan(&bio)
		return bio, "replica", err
	}

	var caughtUp bool
	err = r.replica.QueryRowContext(ctx,
		"SELECT pg_last_wal_replay_lsn() >= CAST($1 AS pg_lsn)", lsn).Scan(&caughtUp)
	if err == nil && caughtUp {
		err = r.replica.QueryRowContext(ctx, "SELECT bio FROM profiles WHERE id = $1", userID).Scan(&bio)
		return bio, "replica_caught_up", err
	}

	err = r.primary.QueryRowContext(ctx, "SELECT bio FROM profiles WHERE id = $1", userID).Scan(&bio)
	return bio, "primary_read_your_writes", err
}
```
<!-- slide -->
```typescript
import { Pool } from "pg";

export class ReadYourWritesProfileService {
  private readonly lastWriteLsn = new Map<number, string>(); // store in Redis/session in prod

  constructor(private readonly primary: Pool, private readonly replica: Pool) {}

  async saveBio(uid: number, bio: string): Promise<string> {
    const client = await this.primary.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE profiles SET bio = $1 WHERE id = $2", [bio, uid]);
      await client.query("COMMIT");

      const lsnRes = await client.query("SELECT pg_current_wal_lsn()::text AS lsn");
      const lsn = lsnRes.rows[0].lsn as string;
      this.lastWriteLsn.set(uid, lsn);
      return lsn;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async readBio(uid: number): Promise<{ source: string; bio: string }> {
    const targetLsn = this.lastWriteLsn.get(uid);
    if (targetLsn) {
      const lagCheck = await this.replica.query(
        "SELECT pg_last_wal_replay_lsn() >= CAST($1 AS pg_lsn) AS caught_up",
        [targetLsn]
      );
      if (!lagCheck.rows[0]?.caught_up) {
        const res = await this.primary.query("SELECT bio FROM profiles WHERE id = $1", [uid]);
        return { source: "primary-read-your-writes", bio: res.rows[0].bio };
      }
    }

    const res = await this.replica.query("SELECT bio FROM profiles WHERE id = $1", [uid]);
    return { source: "replica", bio: res.rows[0].bio };
  }
}
```
<!-- slide -->
```csharp
using System.Collections.Concurrent;
using Npgsql;

public sealed class LsnReadYourWritesRouter(NpgsqlDataSource primary, NpgsqlDataSource replica)
{
    private readonly ConcurrentDictionary<long, string> _userLsn = new();

    public async Task<string> SaveBioAsync(long userId, string bio)
    {
        await using var conn = await primary.OpenConnectionAsync();
        await using var tx = await conn.BeginTransactionAsync();

        await using var upd = new NpgsqlCommand("UPDATE profiles SET bio = @b WHERE id = @i", conn, tx);
        upd.Parameters.AddWithValue("b", bio);
        upd.Parameters.AddWithValue("i", userId);
        await upd.ExecuteNonQueryAsync();
        await tx.CommitAsync();

        await using var lsnCmd = new NpgsqlCommand("SELECT pg_current_wal_lsn()::text", conn);
        var lsn = (string)(await lsnCmd.ExecuteScalarAsync())!;
        _userLsn[userId] = lsn;
        return lsn;
    }

    public async Task<(string Source, string Bio)> ReadBioAsync(long userId)
    {
        if (_userLsn.TryGetValue(userId, out var targetLsn))
        {
            await using var chk = replica.CreateCommand("SELECT pg_last_wal_replay_lsn() >= CAST(@l AS pg_lsn)");
            chk.Parameters.AddWithValue("l", targetLsn);
            var caughtUp = Convert.ToBoolean(await chk.ExecuteScalarAsync());
            if (!caughtUp)
            {
                await using var pCmd = primary.CreateCommand("SELECT bio FROM profiles WHERE id = @i");
                pCmd.Parameters.AddWithValue("i", userId);
                return ("primary-read-your-writes", (string)(await pCmd.ExecuteScalarAsync())!);
            }
        }

        await using var rCmd = replica.CreateCommand("SELECT bio FROM profiles WHERE id = @i");
        rCmd.Parameters.AddWithValue("i", userId);
        return ("replica", (string)(await rCmd.ExecuteScalarAsync())!);
    }
}
```
````

---

## Practical Hands-On Verification CLI Workflows & Practice Labs

### Practice 1: Pick a Consistency Model Per Operation

For an online storefront, decide whether each operation requires **strong (linearizable)**, **causal**, or **eventual** consistency, with one sentence explaining why:
- (a) Checking whether a single-use coupon code is still valid before applying it.
- (b) Rendering the `"142 people bought this"` social-proof badge.
- (c) Displaying a threaded chat conversation between buyer and seller.
- (d) Reserving the last physical unit in warehouse inventory at checkout.
- (e) Computing the seller's average 4.8-star rating.

<details><summary><strong>Answer</strong></summary>

- **(a) Strong:** A stale `"valid"` check allows double-redemption beyond the budget.
- **(b) Eventual:** Showing `142` instead of `143` for a few seconds harms nobody.
- **(c) Causal:** A seller's answer must always appear strictly after the buyer's question they replied to.
- **(d) Strong:** Reading stale stock counts oversells physical items.
- **(e) Eventual:** An average rating trailing by one review for a couple of seconds is completely invisible.

*(Always derive the model per operation by asking what stale reads cost, rather than applying a blanket label across the database.)*

</details>

### Practice 2 (CLI Lab): Watch LSN-Tracked Read-Your-Writes Work Live

Using a primary + streaming replica pair (the two-container setup in [Backend Track 04, Module 08](../../../backend/04-databases-and-data-layer/08-replication-and-sharding/README.md)), freeze replica replay intentionally to inspect eventual lag alongside LSN-protected fallback:

```bash
# 1. Create profiles table & initial row on Primary
docker compose exec primary psql -U postgres -d shop -c \
  "CREATE TABLE IF NOT EXISTS profiles (id INT PRIMARY KEY, bio TEXT); INSERT INTO profiles VALUES (1, 'old bio') ON CONFLICT DO NOTHING;"

# 2. Freeze WAL replay strictly on Replica (it still answers SQL reads using frozen old state!)
docker compose exec replica psql -U postgres -d shop -c "SELECT pg_wal_replay_pause();"

# 3. Now execute save_bio(1, 'new bio') in Python -> inspect direct replica vs read_bio(1)
docker compose exec replica psql -U postgres -d shop -c "SELECT bio FROM profiles WHERE id = 1;"
# Expected while paused: 'old bio' (Eventual consistency exposed!)
# Meanwhile read_bio(1) detects pg_last_wal_replay_lsn() < session_lsn and returns ('primary_fallback', 'new bio')!

# 4. Resume WAL replay -> replica catches up and read_bio(1) seamlessly switches back to replica!
docker compose exec replica psql -U postgres -d shop -c "SELECT pg_wal_replay_resume();"
```

<details><summary><strong>Expected Behavior & Diagnosis</strong></summary>

While WAL replay stays paused, raw queries hitting the replica return `'old bio'`—that is **eventual consistency** frozen in time so you can observe it directly. Yet `read_bio(1)` still returns `'new bio'` because checking `pg_last_wal_replay_lsn() >= CAST(:l AS pg_lsn)` proves the replica is behind this user's commit and transparently sends *only that user* to Primary. After `pg_wal_replay_resume()`, the replica replays the missed WAL segment and `read_bio(1)` immediately switches back off Primary—guaranteeing **Read-Your-Writes** for authors while every other user continues hitting replicas with zero Primary overhead.

</details>

### Practice 3: Diagnose `"The Vanishing Signup"`

A user complains: *"I registered my account, landed on my dashboard, and it told me `user not found`. When I clicked Refresh, my profile appeared."* Signup writes the row on the Primary and replies `201 Created`; the dashboard immediately calls `GET /me`, which Engineering recently "optimized" to hit a read replica. What caused this, and what are two valid fixes?

<details><summary><strong>Answer</strong></summary>

A classic **Read-Your-Writes** violation. `GET /me` hit an asynchronous replica that had not yet replayed the signup WAL record, so the replica truthfully answered `user not found` until catching up seconds later before the refresh. The replica behaved correctly for an eventually consistent store; the bug was sending an immediately post-write read without session freshness awareness.

**Two Clean Fixes:**
1. **Route `GET /me` (post-auth/signup reads) to Primary**—decide routing per operation rather than sending all HTTP `GET` traffic blindly to replicas.
2. **Track the Signup Write LSN in the Session:** Store `pg_current_wal_lsn()` in the session token/cookie upon `POST /signup` and read replicas only once `pg_last_wal_replay_lsn() >= session_lsn` (falling back to Primary otherwise, or using a simple `N`-second primary-pinning window after writes).

</details>

---

## Design Project Exercise

Design the end-to-end consistency strategy for **seat selection** in a concert-ticketing platform across four user actions:
1. Users **browse** a live interactive stadium seat map.
2. Users see a banner showing **"12 seats left in this section"**.
3. Users **place a temporary 8-minute hold** on specific seats at checkout.
4. Users **complete purchase** (`POST /checkout`).

For each of the four steps, specify: **(a)** the chosen consistency model, **(b)** how much staleness can safely be tolerated, and **(c)** exactly what visible user bug occurs if you pick too weak a model on the strict operations. *(No pre-written solution is provided—design this yourself. Hint: the bright dividing line between strong and eventual consistency sits at the **claim**, not the **browse**.)*

---

## Operational Validation Checkpoints (Scenario Quizzes)

<details>
<summary><strong>Checkpoint 1: Monotonic Reads & Flickering Balances</strong></summary>

**Scenario:** A banking app scales horizontally using 3 asynchronous read replicas (`Replica A`: 20ms lag, `Replica B`: 900ms lag, `Replica C`: 15ms lag). A customer receives a paycheck deposit, opens their dashboard, sees `$3,500`, refreshes 1 second later, and sees `$1,200`, causing panic. What exact session guarantee failed, and how do two complementary fixes eliminate it?

<strong>Answer:</strong>
**Monotonic Reads** failed: the first `GET /balance` landed on fast `Replica A` (seeing the deposit), while the second `GET /balance` round-robined onto lagging `Replica B` (rolling their perceived state backwards in time!).
- **Fix 1 (Authoritative Per-Operation Rule):** Financial account balances shouldn't hit async replicas at all unless zero-lag is enforced—read balances from Primary (**Linearizable**).
- **Fix 2 (Sticky Session / LSN High-Watermark):** For non-ledger screens where replica scale is kept, store `max_seen_lsn` in the user session or consistently pin `user_id` to the same replica shard so their timeline only ever moves forward.
</details>

<details>
<summary><strong>Checkpoint 2: Causal Ordering in Nested Comment Trees</strong></summary>

**Scenario:** A discussion forum uses an eventually consistent multi-region store for speed. Alice in New York posts *"Wait, is Friday's exam canceled?"* Bob in London immediately sees it and posts a reply *"No, Professor Smith confirmed it's still at 9 AM!"* Because network propagation delays Alice's original write to Frankfurt replicas, Carol in Berlin briefly sees Bob's reply `"No..."` attached to a nonexistent/broken parent post! Why didn't linearizability or eventual consistency fit naturally, and which model solves it cleanly?

<strong>Answer:</strong>
- **Eventual consistency** fails because Bob's reply is **causally dependent** on Alice's post arriving first, yet replicas applied them out of order.
- **Linearizability** solves it *but pays unnecessary global coordination tax*—Carol doesn't care about global millisecond timestamps on unrelated posts in Japan, she only needs **cause (Alice's post)** to appear before **effect (Bob's reply)**.
- **Causal Consistency** is the exact sweet spot: attach Alice's logical timestamp / parent version vector ID to Bob's reply, and instruct replicas not to surface the reply until all causal dependencies (`parent_version`) have materialized locally.
</details>

<details>
<summary><strong>Checkpoint 3: Distinguishing Linearizability vs. Serializability in Bank Transfers</strong></summary>

**Scenario:** A distributed SQL database commits an atomic transfer transferring `$100` from Account A to Account B in a single transaction, ensuring nobody ever reads half a transfer (`$100` missing from both accounts). Later, someone calls `SELECT balance FROM B` on a stale asynchronous replica immediately after commit and briefly observes the *pre-transfer* balance before catching up 50ms later. Which guarantee held and which did not?

<strong>Answer:</strong>
**Serializability (Transaction Isolation)** held—if any query observes the transaction, it sees both debit and credit atomically (never a split intermediate state where money vanished). However, **Linearizability (Real-time single-copy recency)** did *not* hold on that stale replica read, because a read occurring chronologically after commit observed an outdated snapshot. Combining both simultaneously defines **Strict Serializability**.
</details>

---

## Interview questions

> [!interview]
> **What is the difference between Linearizability and Eventual Consistency?**  
> **Linearizability** gives the illusion of a single copy in real time: once a write completes, every subsequent read from any client sees that value (or a newer one). **Eventual Consistency** only guarantees that if writes stop, all replicas will eventually converge to the same value—allowing temporary staleness in exchange for low latency and high availability.

> [!interview]
> **How do you provide Read-Your-Writes on asynchronous read replicas without routing all traffic to the primary?**  
> Either pin only the writing user's reads to the primary for a short window (`5–10s`) post-write, or store the write's WAL LSN / version token in the user's session and route to a replica only when `pg_last_wal_replay_lsn() >= session_lsn`, falling back to the primary otherwise.

> [!interview]
> **A user's bank balance flickers between `$100` and `$80` on consecutive page refreshes. What broke and how do you fix it?**  
> **Monotonic Reads** was violated because round-robin load balancing hit an up-to-date replica first and a lagging replica second. Fix it by pinning the user's session to a single replica, enforcing monotonic LSN watermarks, or reading sensitive balances directly from the primary.

> [!interview]
> **Is Linearizable the same as Serializable?**  
> No. **Linearizability** is a real-time recency guarantee on *single-object* reads and writes. **Serializability** is a transaction isolation guarantee across *multiple objects* (preventing write skew and lost updates). Combining both yields **Strict Serializability** (External Consistency).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Consistency Models Quiz](/practice/quizzes/consistency-models-eventual-to-linearizable/).

<details>
<summary><strong>1. Which consistency model prevents a reply comment from appearing before its parent post?</strong></summary>

**Causal consistency:** causally linked operations (parent post → reply) are observed in order everywhere, while concurrent unrelated posts may appear in different orders.
</details>

<details>
<summary><strong>2. What does Read-Your-Writes guarantee?</strong></summary>

A user who submits an update will always immediately see their own write on subsequent reads—even if other users still see the old value briefly on async replicas.
</details>

<details>
<summary><strong>3. Which model fits a social media like counter vs. an airline seat reservation?</strong></summary>

**Eventual consistency** for the like counter (briefly off-by-a-few is harmless and scales cheaply); **Linearizable (Strong)** for the seat reservation so two buyers never claim the same seat.
</details>

<details>
<summary><strong>4. Does eventual consistency mean committed data can be lost on crash?</strong></summary>

No. Consistency governs *when replicas agree on reads*; durability governs *whether committed bytes survive hardware loss*. Durable multi-AZ writes can still replicate asynchronously to read replicas.
</details>

<details>
<summary><strong>5. In WAL-LSN Read-Your-Writes routing, when does a read fall back to the primary?</strong></summary>

When the selected replica's `pg_last_wal_replay_lsn()` is strictly less than the user's recorded `session_lsn` from their recent write.
</details>

<details>
<summary><strong>6. What do you get when you combine Linearizability and Serializability?</strong></summary>

**Strict Serializability** (also called External Consistency, as in Google Spanner): multi-object transactions execute in a serial order that also respects real-time wall-clock ordering.
</details>

---

## Common Mistakes & Troubleshooting

- **Treating consistency as a binary "strong vs weak" toggle:** Place every operation deliberately on the spectrum.
- **Serving fresh edits off eventually consistent replicas without session protection:** Users perceive vanishing saves as severe data-loss bugs.
- **Round-robin load balancing user reads across un-tracked lagging replicas:** Breaks monotonic reads cleanly whenever lags diverge.
- **Paying for linearizable consensus on likes, feeds, or star averages:** Wastes cross-node RTT where causal or eventual suffices.
- **Applying one consistency level to an entire microservice:** Separate *browse* (eventual), *threads* (causal), and *claims/payments* (linearizable) explicitly.

---

## One-Page Consistency Models Master Cheat Sheet

> [!cheatsheet] Consistency Models — Master Cheat Sheet
> ### 1. The Consistency Spectrum (Strongest → Weakest)
> - **Linearizability (Strict):** Real-time single-copy illusion; every read sees the latest completed write (highest coordination RTT).
> - **Sequential Consistency:** Global total order respecting each process's program order, without strict wall-clock bounds.
> - **Causal Consistency:** Cause-and-effect operations appear in order everywhere (prevents reply-before-post); concurrent events may differ.
> - **Eventual Consistency:** Replicas converge once writes stop; lowest latency, highest availability, temporary staleness allowed.
>
> ### 2. Client-Centric Session Guarantees
> - **Read-Your-Writes:** A user always sees their own recent writes (fix: primary pin or WAL-LSN watermark).
> - **Monotonic Reads:** A user never sees time move backward on refresh (fix: replica stickiness or monotonic LSN).
> - **Monotonic Writes:** A user's writes apply in the order submitted.
> - **Writes-Follow-Reads:** Updates based on a prior read are ordered after that read.
>
> ### 3. Linearizable vs. Serializable
> - **Linearizable:** Single-object real-time recency.
> - **Serializable:** Multi-object transaction isolation.
> - **Strict Serializable:** Both together (e.g., Google Spanner).
>
> ### 4. Per-Operation Selection Checklist
> - [ ] Map *browse/counters* to **Eventual**, *threads* to **Causal**, and *payments/claims* to **Linearizable**
> - [ ] Add **Read-Your-Writes** (WAL-LSN or short primary window) for user-edited profiles and posts
> - [ ] Never confuse **Eventual Consistency** (replica lag) with **low Durability** (disk loss)

---

## Further Reading & Sources

- [Jepsen: Consistency Models](https://jepsen.io/consistency) — Precise formal taxonomy mapping strict serializable and linearizable guarantees down to session guarantees.
- [Designing Data-Intensive Applications (Martin Kleppmann)](https://dataintensive.net/) — Deep treatment of replication lag, read-your-writes, monotonic reads, causal dependencies, and linearizability vs. serializability.
- [PostgreSQL: System administration functions](https://www.postgresql.org/docs/current/functions-admin.html) — Reference documentation for `pg_current_wal_lsn`, `pg_last_wal_replay_lsn`, and `pg_wal_replay_pause` used in the code and lab above.

---

## Free PDF notes

Download these notes as a printable PDF, with every diagram: [SD-A-015.pdf](/notes/system-design/SD-A-015.pdf). All Phase 1 notes in one file: [Phase 1, Core Fundamentals (PDF)](/notes/system-design/Phase1_Core_Fundamentals_Notes.pdf).

---

## Next

Continue with [Lesson 16: Fault Tolerance](../16-fault-tolerance/README.md) to explore how systems detect partial failures, shed overload, isolate blast radii, and survive entire zones dropping off the network.
