# Lesson 20: Read Replicas & Replication Lag — Fixing Stale Reads After Writes

<!-- hero: hld -->
**Track 04: Databases · Lesson 20 of 33** · Prerequisites: [Lesson 19: Leader-Follower Replication](../19-leader-follower-replication/README.md)

> [!sixty]
> 1. **Read replicas scale reads, not writes.** Every replica must replay every write from the primary's WAL, so adding replicas never increases write capacity.
> 2. **Async replication creates three classic lag anomalies.** **Read-your-writes** (missing your own save), **monotonic reads** (time moving backward across replicas), and **consistent prefix** (seeing an answer before its question).
> 3. **Route fresh own-data reads to the primary or a caught-up replica.** Use primary routing for a short window (sized above $p_{99}$ lag, not the average) or track the write's **LSN/GTID** in the session and read only from replicas at $\ge \text{LSN}$.
> 4. **Pin users to a sticky replica for monotonic reads.** Hashing `user_id` to a specific replica ensures a user never jumps from a fast replica (LSN 424) to a slower one (LSN 415).
> 5. **Guard sticky failovers with last-seen LSN.** If a user's sticky replica dies and they fail over to another replica, check that the new replica is $\ge$ their last-seen LSN before serving reads.

> [!TIP]
> **Free PDF Notes:** [Download SD-E-020.pdf](/notes/system-design/SD-E-020.pdf) · [Phase 2, Databases (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf)

## Roadmap

Designed for backend engineers scaling reads with RDS reader endpoints who must stop “I saved it—why the old name?” without pinning every query to the primary.

After this lecture you will be able to:
- Explain why read replicas scale read QPS without scaling write throughput.
- Diagnose and fix read-your-writes, monotonic-reads, and consistent-prefix anomalies.
- Implement LSN/GTID-aware replica routing and session-window primary fallback sized to $p_{99}$ lag.
- Use sticky replica routing with last-seen LSN guards during replica failovers.
- Size a read-replica fleet from read QPS, per-replica capacity, and primary write apply rate.

> [!key]
> Read replicas scale reads, but with async replication they lag—so a user can miss their own write; route a user’s fresh data to the primary (always, for a short window, or until a replica has replayed the write’s LSN), and pin users to one replica so time never goes backwards.

> [!TIP]
> **The Golden Rule of Read Replicas:** Replicas **do not increase write throughput**—every replica applies every write. Use them for read scale, then fix **read-your-writes**, **monotonic reads**, and **consistent prefix** with primary routing, **LSN/GTID tracking**, and **sticky replicas**. Size primary-read windows from **p99 lag**, not the average.

### Which copy should serve the next read?

You save a display name. The primary confirms the write at log position 420. Two replicas on the same log have applied changes through 415 and 424. The faster replica is at 415. Where should the profile page read?

<!-- play: replica-read -->

<details>
<summary>Trace the write</summary>

Choose the replica at 424 or the primary. A new read there can see the write. The replica at 415 might still show the old name. If both replicas are behind, wait up to a short deadline and then fall back to the primary. A fixed delay alone cannot guarantee that either replica has caught up.

</details>

Now suppose the page reads at 424 and then refreshes at 421. Both positions cover your write, but another edit at 423 could disappear. What position should the session remember to prevent that? [Test your reasoning in the replication and sharding quiz](/practice/quiz/replication-and-sharding/).

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Read replica** | Follower serving SELECTs. | Scale reads. |
| **Reader endpoint** | One DNS across replicas. | Easy load spread. |
| **Replication lag** | Replica behind primary. | Stale reads. |
| **Read-your-writes** | See your own updates. | Profile after save. |
| **Monotonic reads** | Time never goes backwards. | Sticky replica. |
| **Consistent prefix** | Causal order preserved. | Co-locate related writes. |
| **LSN / GTID** | Log positions. | Wait-until-replayed. |
| **Sticky replica** | User pinned to one replica. | Monotonicity. |

---

## Visual Mental Models & Architecture

### “I Saved It—Why the Old Name?”

```mermaid
sequenceDiagram
    participant U as User
    participant P as Primary
    participant R as Replica
    U->>P: "UPDATE name='Priya K.'"
    Note over R: "500ms behind"
    U->>R: "SELECT name"
    R-->>U: "Priya (old)"
```

*Figure 1. Write succeeded; next read hit a lagging replica.*

### Three Classic Lag Anomalies

```mermaid
flowchart LR
    RYW["Read-your-writes<br/>miss own update"]
    Mono["Monotonic reads<br/>new then old"]
    Pref["Consistent prefix<br/>answer before question"]
```

*Figure 2. Same root cause: replicas at different log positions.*

---

## Core Definition & Taxonomic Comparison

**What it is:** Routing SELECTs to followers while writes stay on primary. **What it isn't:** A write-scaling strategy or strong consistency by default.

| Fix | Mechanism | Cost |
| :--- | :--- | :--- |
| Always primary for “my” data | Simple | Extra primary load |
| Time window after write | Session flag ~5s+ | Needs ≥ p99 lag |
| LSN/GTID gate | Read only caught-up replicas | Precise |
| Sticky replica | Hash(user) → replica | Monotonic; one hop on fail |

> [!model]
> **Log-Position Watermark Model:** Think of every write as stamping a monotonically increasing LSN (e.g., `420`) on the user's session. Any replica whose replayed LSN is $\ge 420$ is safe for read-your-writes; any replica behind `420` must either wait briefly or fall back to the primary.

> [!pitfall]
> **Sizing Primary-Read Windows by Average Lag:** If average replication lag is 50 ms but a nightly batch job spikes $p_{99}$ lag to 30 seconds, a fixed 5-second "read from primary after write" window silently breaks read-your-writes during the batch. Use LSN/GTID tracking and stop routing to over-lagged replicas.

---

## Component Breakdown & Anatomy

| Stage | Component | Failure |
| :--- | :--- | :--- |
| Write | Primary | OK |
| Ship/replay | Async WAL | Lag spikes |
| Router | App/proxy/reader endpoint | Round-robin after write |
| Session | min_lsn / sticky id | Lost on failover |
| Fallback | Primary | Overused “to be safe” |

### The Observability Gap

| Point | Sees | Hides |
| :--- | :--- | :--- |
| Reader endpoint latency | Fine averages | One replica 30s behind |
| User tickets “bug” | Product bug | Lag anomaly |
| Primary CPU | High | All reads forced primary |

---

## Mathematical Model: Replica Sizing

App: 10k QPS, 90% reads → 9k reads / 3 replicas = 3k each; primary keeps 1k writes (+ intentional primary reads).

$$N_{\text{replicas}} \approx \left\lceil \frac{R}{r_{\text{per}}} \right\rceil + \text{spare}$$

Example: 20k reads/s, 6k/replica → ⌈3.3⌉=4 + spare ⇒ **5**; each must also apply 2k writes/s without lagging.

Lost freshness if window $W <$ lag $L$: stale after write with probability rising as $L$ grows.

---

## Metrics, Percentiles & Distributions

| Metric | Use |
| :--- | :--- |
| Lag p50/p99 | Size primary-read window |
| % reads on primary | Should stay small (often <10%) |
| Sticky remap rate | Failover monotonic blips |

**Average lie:** Mean lag 50 ms, p99 30 s during nightly batch—5 s window fails.

---

## Compounding Effects & System Scale

Round-robin across $N$ replicas with different lag → monotonic anomalies ≈ common for multi-request sessions.

| Strategy | Scales reads | Fixes RYW | Fixes monotonic |
| :--- | :---: | :---: | :---: |
| Blind reader endpoint | ✓ | ✗ | ✗ |
| Primary window | ✓ | ✓ | partial |
| LSN gate | ✓ | ✓ | with care |
| Sticky + primary for self | ✓ | ✓ | ✓ |

---

## Numbers Every Backend Engineer Must Know

| Fact | Number |
| :--- | :--- |
| Typical lag | ms → seconds under load |
| Window heuristic | \> p99 lag (often ≥5s; measure!) |
| Replicas help | reads only |
| Postgres | `pg_current_wal_lsn` / `pg_last_wal_replay_lsn` |
| MySQL | `WAIT_FOR_EXECUTED_GTID_SET` |

---

## Protocol & Deep Dive: LSN Session Gate

```mermaid
sequenceDiagram
    participant App as "App + Session"
    participant P as "Primary"
    participant R as "Replica"
    App->>P: "UPDATE profile"
    P-->>App: "OK LSN 0/5A3F10 (stored in session)"
    App->>R: "replayed >= min_lsn?"
    alt yes
      R-->>App: "fresh read"
    else no
      App->>P: "read primary"
    end
```

*Figure 3. Only the user’s fresh path hits primary when needed.*

---

## Hierarchical Budgets & Capacity Sizing

| Traffic | Route |
| :--- | :--- |
| Own profile/settings after write | Primary or LSN-gated |
| Public feeds | Sticky replicas |
| Admin reports | Primary or warehouse |

---

## Top Engineering Mitigation Techniques

1. Primary for own freshly written data.
2. Session LSN/GTID tracking.
3. Sticky replica by user id hash.
4. Shed traffic from replicas over lag SLA.
5. Don’t expect replicas to fix write bottlenecks (shard later).
6. Combine: sticky + primary/LSN for self.

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** SEV-2/1 edge · Settings page · viral “save doesn’t work” tweets · 35 minutes.

**What Happened:** After write, redirect GET hit reader endpoint; lag 500 ms–2 s; users double-saved.

```mermaid
sequenceDiagram
    participant Browser
    participant API
    participant Reader
    Browser->>API: "PATCH name"
    API->>Browser: "302 /settings"
    Browser->>API: "GET /settings"
    API->>Reader: "SELECT"
    Reader-->>Browser: "old name"
```

**Fix:** Session flag 10s ( > measured p99 lag) + LSN check; exclude `/me` routes from pure round-robin.

---

## Multi-Language Production Code Tabs

````carousel
```go
// Go: choose replica only if caught up
func ReadName(ctx context.Context, primary, replica *sql.DB, minLSN string) (string, error) {
    var replayed string
    if err := replica.QueryRowContext(ctx, `SELECT pg_last_wal_replay_lsn()::text`).Scan(&replayed); err == nil {
        // simplistic string compare only OK for demo — use pg_wal_lsn_diff in production
        if replayed >= minLSN {
            return scanName(ctx, replica)
        }
    }
    return scanName(ctx, primary)
}
```

<!-- slide -->

```ts
// TypeScript: sticky replica + primary window
export function pickReader(userId: string, replicas: string[], forcePrimary: boolean, primary: string) {
  if (forcePrimary) return primary;
  const i = [...userId].reduce((a, c) => a + c.charCodeAt(0), 0) % replicas.length;
  return replicas[i];
}
```

<!-- slide -->

```python
# Python: size replica count
import math
def replicas_needed(reads_per_s: float, per_replica: float, spare: int = 1) -> int:
    return math.ceil(reads_per_s / per_replica) + spare
```

<!-- slide -->

```csharp
// C#: after write, set session freshness deadline from p99 lag
public void MarkFresh(ISession s, TimeSpan p99Lag)
    => s.SetString("read_primary_until", DateTime.UtcNow.Add(p99Lag * 1.5).ToString("O"));
```
````

---

## Hands-On CLI Verification Workflows

```bash
psql -c "SELECT client_addr, replay_lag FROM pg_stat_replication;"
python3 -c "import math; print(math.ceil(20000/6000)+1)"
```

---

## Common Mistakes to Avoid

- Round-robin including the read right after a write.
- Sending all reads to primary “to be safe.”
- Primary window shorter than p99 lag.
- Expecting replicas to fix write bottlenecks.
- Sticky failover without LSN guard (one backward jump).

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| Reader endpoint | Load-balanced replica address. |
| Read-your-writes | See own writes. |
| Monotonic reads | Never go backward in time. |
| LSN/GTID | Positions for catch-up waits. |
| Sticky replica | Affinity for one replica. |

---

## Complete 12 System Design Interview Q&As

### Basic Conceptual Questions (Q1–Q4)

<details>
<summary><strong>Q1: How do you avoid stale reads after a write? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Route own recently changed data to primary (always or short window), or track write LSN/GTID and read only caught-up replicas. Pin users for monotonic reads.

</details>

<details>
<summary><strong>Q2: Do read replicas increase write throughput? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
No—every replica applies every write. They scale reads only; writes need a bigger primary, sharding, or different store.

</details>

<details>
<summary><strong>Q3: What is the monotonic reads anomaly? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Two reads hit differently lagged replicas so the second is older (comment appears then vanishes). Fix: sticky replica.

</details>

<details>
<summary><strong>Q4: What is consistent prefix? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Seeing effects out of causal order (answer before question)—common when related data is on different partitions with different lag. Co-locate causally related writes.

</details>

### Scenario-Based Architecture Questions (Q5–Q8)

<details>
<summary><strong>Q5: Just-placed order missing from “My orders” ~1s. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Read-your-writes. Store LSN/flag after write; serve list from replica only if caught up else primary.

</details>

<details>
<summary><strong>Q6: 20k reads/s, 2k writes/s, replica handles ~6k reads. How many replicas? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
⌈20k/6k⌉≈4 + spare ⇒ 5; verify each applies 2k writes/s without lagging.

</details>

<details>
<summary><strong>Q7: Nightly batch → 30s lag; 5s primary window. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Window too short; use LSN tracking; throttle batch; stop routing to over-lagged replicas.

</details>

<details>
<summary><strong>Q8: Design routing for social feed + profile edit. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Profile self-reads: primary/LSN. Feed: sticky replicas. Don’t put both on blind round-robin.

</details>

### Advanced & Tricky Interview Questions (Q9–Q12)

<details>
<summary><strong>Q9: Why not send all reads to the primary? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Replicas become failover-only; primary carries full read load—the original problem. Only freshness-critical own reads need primary (often <10%).

</details>

<details>
<summary><strong>Q10: Sticky user remaps from B→A after failure—time backwards? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Yes if A is behind B. Store last-seen LSN; only switch to replicas ≥ that LSN (or primary briefly).

</details>

<details>
<summary><strong>Q11: Reader endpoint vs app-side routing? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Endpoints are easy but dumb about RYW. App/proxy policy aware of session LSN/sticky is required for correctness UX.

</details>

<details>
<summary><strong>Q12: Can sync replication eliminate these anomalies? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Sync reduces loss on failover and can tighten lag, but async read replicas (common) still lag unless you read sync standbys or primary. Cost is write latency.

</details>

---

## Interview questions

> [!interview]
> **How do you fix "I just saved my profile/order, why don't I see it?" without sending all reads to the primary?**  
> Use **read-your-writes** routing: either route the user's own fresh reads to the primary for a window exceeding $p_{99}$ lag, or store the write's LSN/GTID in the session/cookie and let a replica serve the read only if its replayed LSN $\ge$ the session's LSN (falling back to primary otherwise). Often `< 10%` of reads need this freshness guarantee.

> [!interview]
> **What is the monotonic reads anomaly, and how do sticky replicas fix it?**  
> If a user's first `SELECT` hits a fast replica (LSN 424) and their refresh hits a lagging replica (LSN 415), newly posted comments appear and then vanish—time goes backward. Hashing `user_id` to a **sticky replica** keeps them on one timeline; on failover, guard the remap with their last-seen LSN.

> [!interview]
> **Why don't read replicas help when your database is write-bound?**  
> Every read replica still has to apply 100% of the primary's WAL writes sequentially/in parallel. Replicas only offload `SELECT` traffic; scaling writes requires a larger primary, batching, sharding, or moving write-heavy workloads to another store.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Read Replicas & Replication Lag Quiz](/practice/quizzes/db-read-replicas-replication-lag/).

<details>
<summary><strong>1. A service handles 20,000 reads/s and 2,000 writes/s. Each replica handles ~6,000 reads/s. How many replicas do you need?</strong></summary>

$\lceil 20,000 / 6,000 \rceil = 4$ replicas plus at least 1 spare for maintenance/failover = **5 replicas**, verifying each can replay 2,000 writes/s without lagging.
</details>

<details>
<summary><strong>2. What is the "consistent prefix" anomaly?</strong></summary>

Seeing causally related events out of order—such as a reply appearing before the original question—because related writes landed on different partitions with unequal replication lag. Fix by co-locating causally related writes.
</details>

<details>
<summary><strong>3. Why is a fixed 5-second "read from primary after write" window insufficient during a nightly batch job?</strong></summary>

If a nightly batch pushes replication lag to 30 seconds, the 5-second window expires while replicas are still 25 seconds behind. Track write LSN/GTID and stop routing reads to replicas whose lag exceeds your SLA.
</details>

<details>
<summary><strong>4. Why does a plain cloud DNS "Reader Endpoint" not solve read-your-writes on its own?</strong></summary>

A reader endpoint blindly load-balances connections across replicas without knowing each user's recent write LSN or sticky replica affinity.
</details>

<details>
<summary><strong>5. A user's sticky replica B (at LSN 424) crashes and they remap to replica A (at LSN 415). What happens unless you guard the remap?</strong></summary>

Time goes backward for that user (monotonic read violation). Store the user's last-seen LSN (`424`) and route to primary until replica A catches up to $\ge 424$.
</details>

<details>
<summary><strong>6. Why shouldn't you just route 100% of reads to the primary to avoid lag anomalies?</strong></summary>

Routing all reads to the primary defeats the entire purpose of read replicas—the primary saturates on read load while expensive replicas sit idle as failover-only standbys.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Read Replicas & Replication Lag — Master Cheat Sheet
> ### 1. Core Principle
> Read replicas scale **reads only**—every replica still applies every write from the primary's WAL.
>
> ### 2. Three Lag Anomalies & Fixes
> - **Read-your-writes (miss own update):** Route own fresh reads to primary (window $> p_{99}$ lag) or gate replicas on `replica_lsn >= write_lsn`
> - **Monotonic reads (time goes backward):** Pin user to a **sticky replica** (`hash(user_id)`); guard failover remaps with `last_seen_lsn`
> - **Consistent prefix (answer before question):** Co-locate causally related writes on the same shard/partition
>
> ### 3. Sizing & Routing
> - **Fleet size:** $N \approx \lceil \text{read QPS} / \text{per-replica QPS} \rceil + \text{spare}$ (verify replay capacity $\ge$ write QPS)
> - **Split traffic:** Profile self-reads → primary/LSN-gated; public feeds → sticky replicas
>
> ### 4. Interview Checklist
> - [ ] Never rely on blind round-robin reader endpoints right after a user write
> - [ ] Size primary-fallback windows from $p_{99}$ lag, or use exact LSN/GTID tracking
> - [ ] Pin users to sticky replicas and track `last_seen_lsn` across replica failovers
> - [ ] Evict/deprioritize replicas whose `replay_lag` exceeds the freshness SLA

---

## Free PDF notes

[SD-E-020.pdf](/notes/system-design/SD-E-020.pdf)

---

## Sources

- [PostgreSQL WAL functions](https://www.postgresql.org/docs/current/functions-admin.html#FUNCTIONS-ADMIN-BACKUP)
- [MySQL GTID waiting](https://dev.mysql.com/doc/refman/8.0/en/gtid-functions.html)

---

## Next

Next up: [Lesson 21: Multi-Leader & Leaderless Replication](../21-multi-leader-leaderless-replication/README.md).
