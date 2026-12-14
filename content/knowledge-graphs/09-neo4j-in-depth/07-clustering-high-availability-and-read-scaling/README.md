# 9.7 · Clustering, High Availability and Read Scaling

<!-- hero: hld -->
**Track 09: Neo4j in Depth · Lesson 7 of 8** · Prerequisites: [Lesson 9.5](../05-using-neo4j-from-applications-drivers-and-transactions/README.md), [Lesson 9.6](../06-running-neo4j-in-production-docker-security-backup-and-monitoring/README.md) · Estimated Reading Time: 35 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Primaries vote via Raft; secondaries scale reads asynchronously.** Writes go to one **leader** primary and commit once a majority **quorum** ($\lfloor n/2 \rfloor + 1$) acknowledges them; secondaries copy asynchronously and serve reads/GDS.
> 2. **Always use an odd number of primaries (usually 3), never 2.** A 3-primary cluster tolerates 1 failure (quorum = 2); a 2-primary cluster has quorum = 2 and tolerates **0** failures.
> 3. **A cluster provides HA and read scale-out—not write scale-out or backups.** All writes funnel through one leader, and a bad `DELETE` replicates everywhere; you still need scheduled backups.
> 4. **Pin heavy GDS and reporting jobs to secondaries.** Running analytics on the leader or primary serving nodes evicts hot page-cache data and spikes API latency.
> 5. **Use `neo4j://` + bookmarks for automatic failover and read-your-writes.** Managed transactions refresh the routing table on leader change, and bookmarks ensure secondaries catch up before reading.

One Neo4j server is a single point of failure and a single ceiling for read traffic. A **cluster** removes both: if a server dies, another takes over within seconds, and extra servers share the read load. This lesson explains how, and what it costs you in design.

---

## Roadmap

Designing a highly available Neo4j cluster requires understanding Raft quorum math, primary vs. secondary roles, driver routing tables, and what clustering does *not* solve.

After this lecture you will be able to:
- Explain **primaries**, **secondaries**, the **Raft** protocol and **quorum**.
- Create a database with a chosen **topology** and read cluster state.
- Route reads and writes correctly from the driver, and handle failover.
- Choose between a cluster, a single instance and **Aura**, and know what a cluster does *not* give you.

> [!key]
> Deploy 3 primaries in one region for Raft quorum (surviving 1 failure), add secondaries for read scale-out and GDS isolation, connect via `neo4j://` with bookmarks, and keep off-host backups.

---

## Prerequisites

- [Lesson 9.5: Using Neo4j from Applications](../05-using-neo4j-from-applications-drivers-and-transactions/README.md) and [Lesson 9.6: Running Neo4j in Production](../06-running-neo4j-in-production-docker-security-backup-and-monitoring/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Analytics Job That Took Down Checkout
A marketplace ran one Neo4j server for both its recommendation API and a nightly PageRank and reporting job. The job's heavy reads evicted the hot recommendation data from the page cache, and the API's p99 climbed from 20 ms to 4 seconds every night. When the server's disk failed one Tuesday, the site had no recommendations for 6 hours while a backup was restored. The new setup used **three primaries** (so any one can fail without an outage) and **two secondaries**, with the nightly jobs pinned to the secondaries. The next disk failure was invisible to users, and the nightly job no longer touched the API's cache.

| Aspect | Old Way (Single server) | New Way (Cluster) |
| :--- | :--- | :--- |
| **Server failure** | Outage until restore | Another primary becomes leader in seconds |
| **Heavy analytics** | Competes with the API | Runs on secondaries |
| **Maintenance** | Downtime for upgrades | Rolling upgrades, one server at a time |
| **Read capacity** | One machine | Add secondaries |
| **Cost and complexity** | Low | More servers, networking, monitoring |

---

## Real-World Analogy & First-Principles Mental Model

Think of a **committee that keeps the official minutes**. Nothing is official until a **majority** of the committee has written it down. One member leads the meeting (the **leader**). If the leader falls ill, the rest vote for a new one, and because any decision needed a majority, the new leader is guaranteed to have every official decision. **Secretaries** (secondaries) copy the minutes later, so they can answer questions about the past but cannot vote.

> [!model]
> Think of **Raft quorum** as majority rule: with 3 primaries, 2 votes pass a commit—so losing 1 primary still leaves 2 votes. With 2 primaries, 2 votes are still required for a majority, meaning losing *either* server halts all writes.

> [!pitfall]
> **Spreading 3 primaries across distant regions or connecting with `bolt://`.** Cross-region primaries force every write to wait on a slow WAN round-trip for Raft quorum, and `bolt://` bypasses the routing table so writes fail whenever they hit a follower or secondary. Keep primaries in one region across availability zones and always use `neo4j://`.

---

## Core Concepts

### 1. Servers, Databases and Roles
In Neo4j 5 a **cluster** is a group of **servers**. Each **database** is hosted on some of them, with a **topology** you choose:

| Role | Writes? | Votes? | Replication | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Primary** | Yes (via the leader) | **Yes** | Synchronous, majority (Raft) | Durability and availability |
| **Secondary** | No | No | Asynchronous | Read scale-out, analytics, GDS |

One primary is the **leader** for a database. Writes go to the leader, which replicates the transaction to the other primaries and commits once a **quorum** has it.

### 2. Raft and Quorum
With $n$ primaries a write commits when $\lfloor n/2 \rfloor + 1$ have it. The cluster tolerates $\lfloor (n-1)/2 \rfloor$ failures.

| Primaries | Quorum | Failures tolerated |
| :--- | :--- | :--- |
| 1 | 1 | 0 |
| 2 | 2 | **0** (worse than 1: two points of failure) |
| **3** | 2 | **1** |
| 5 | 3 | 2 |

Use an **odd** number, normally **3**. If a majority is lost the database becomes read-only to protect consistency, instead of risking two leaders ("split brain").

### 3. Creating a Database with a Topology

```cypher
CREATE DATABASE openalex TOPOLOGY 3 PRIMARIES 2 SECONDARIES;
SHOW SERVERS YIELD name, address, state, health;
SHOW DATABASES YIELD name, address, role, currentStatus WHERE name = 'openalex';
```

`SHOW DATABASES` lists one row per hosting server with its `role` (`primary` or `secondary`). The leader is shown as a primary and is the one that accepts writes.

```mermaid
flowchart TB
  APP["App (neo4j:// driver)"] --> RT["Routing table"]
  RT -->|"writes"| L["Primary 1<br/>(leader)"]
  L -->|"Raft sync"| P2["Primary<br/>2"]
  L -->|"Raft sync"| P3["Primary<br/>3"]
  L -.->|"async"| S1["Secondary<br/>1"]
  L -.->|"async"| S2["Secondary<br/>2"]
  RT -->|"reads"| S1
  RT -->|"reads"| S2
```

*Caption: Writes commit on a majority of primaries. Secondaries copy later and serve reads. The driver follows the routing table.*

### 4. What a Cluster Is, and Is Not
- **It is** high availability and read scale-out. Every server holds a **full copy** of the database.
- **It is not** write scale-out. All writes go through one leader, so write throughput does not grow with more servers.
- **It is not** a backup. A bad `DELETE` replicates to every member. You still need backups (Lesson 9.6).
- **It is not** a way to hold a database larger than one server's disk. For that, split by domain into several databases and query them together with **composite databases** (federation).

Clustering is an **Enterprise Edition** (and Aura) feature. Community Edition is a single server.

### 5. Failover from the Application's View
When the leader fails, the other primaries elect a new one, typically within seconds. The driver sees `NotALeader` or a connection error, refreshes the routing table and retries inside managed transactions. Your code does not change, **if** it uses `neo4j://` and managed transactions (Lesson 9.5) and its transactions are idempotent.

---

## Step-by-Step Walkthrough: Send Work to the Right Members

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x Enterprise or Aura`

Create `src/m9_cluster_client.py`:

```python
import os
from neo4j import GraphDatabase, RoutingControl

# neo4j:// (or neo4j+s:// with TLS) enables the routing table
URI = os.environ["NEO4J_CLUSTER_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])
DB = "openalex"

with GraphDatabase.driver(URI, auth=AUTH) as driver:
    driver.verify_connectivity()

    # 1. Where is everyone? Run on the system database.
    servers, _, _ = driver.execute_query(
        "SHOW DATABASES YIELD address, role, currentStatus WHERE name = $db RETURN address, role, currentStatus",
        db=DB, database_="system", routing_=RoutingControl.READ,
    )
    for r in servers:
        print(f"{r['address']:<32} {r['role']:<10} {r['currentStatus']}")

    # 2. A write goes to the leader. execute_query shares one bookmark manager by default,
    #    so the read below waits until its server has applied the write above.
    driver.execute_query(
        "MERGE (:Work {openalex_id: $id})", id="W-DEMO", database_=DB,
    )
    n, _, _ = driver.execute_query(
        "MATCH (w:Work {openalex_id: $id}) RETURN count(w) AS n", id="W-DEMO",
        database_=DB, routing_=RoutingControl.READ,
    )
    print("read-your-write count:", n[0]["n"])
```

**Expected Output (shape):**
```text
server1:7687   primary    online
server2:7687   primary    online
server3:7687   primary    online
server4:7687   secondary  online
server5:7687   secondary  online
read-your-write count: 1
```

> [!NOTE]
> `execute_query` calls on one driver share a default bookmark manager, so the read waits for the write. If you use separate sessions instead, pass the bookmarks of the write session into the read session (`bookmarks=`), or the read might hit a secondary that has not applied the write yet and return `0`.

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Two primaries** | No failure tolerated and two nodes to lose | Use 3 |
| **`bolt://` to one cluster member** | No failover, writes fail on non-leaders | `neo4j://` with a routing table |
| **Running GDS or reports on the leader** | Latency spikes for writers | Run on secondaries |
| **Treating the cluster as a backup** | A bad delete is on every copy | Keep scheduled backups |
| **Spreading primaries across distant regions** | Every write waits for a slow round trip | Keep primaries in one region (different zones), secondaries in other regions |
| **Reads right after writes with no bookmark** | Users sometimes do not see their own change | Bookmarks, or read from the primary |
| **Expecting more write throughput** | Adding servers does not help writes | Batch writes, tune data model, or shard by domain with composite databases |

---

## Practice Exercises

### Easy: Count the Quorum
A database has 5 primaries. What is the quorum and how many failures does it survive?

<details>
<summary>Show Solution</summary>

Quorum is $\lfloor 5/2 \rfloor + 1 = 3$. It survives $\lfloor (5-1)/2 \rfloor = 2$ failures.

</details>

### Medium: Why Not Two?
A colleague proposes 2 primaries "for redundancy". Explain why that is worse than 1 for availability.

<details>
<summary>Show Solution</summary>

Quorum for 2 is 2, so losing **either** server stops writes. You now have two machines that can each cause an outage instead of one. With 3 primaries, losing one still leaves a majority of 2.

</details>

### Hard: Design the Topology
A product needs: survive one zone failure, a nightly 2-hour GDS job, and an EU read replica for latency. Propose a topology.

<details>
<summary>Show Solution</summary>

3 primaries in three availability zones of one region (survive any one zone failure). 1 secondary dedicated to GDS (so the job never touches primaries or serving secondaries). 1 secondary in the EU region for local reads. Create it with `CREATE DATABASE ... TOPOLOGY 3 PRIMARIES 2 SECONDARIES`, then use server tags or allocation rules to place them. Applications use `neo4j+s://` and bookmarks.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "Does a Neo4j cluster make writes faster?"

<details>
<summary>Show Solution</summary>

"No. A cluster gives high availability and read scale-out. Every write goes to the leader, is replicated, and commits once a majority of primaries has it, so write throughput is bounded by one leader and is actually slightly slower than a single server because of replication. For more write capacity I would batch and tune the model first, and if the data divides naturally by domain I would use several databases behind a composite database. Clusters also are not backups, so I keep scheduled backups."

</details>

---

## Practice Labs & Active Recall

### Lab 1: Raft Quorum Sizing & Topology Design
> [!exercise]
> **Goal:** Design a Neo4j cluster topology for a 200 req/s read API + nightly PageRank job that survives 1 primary failure with zero downtime and isolates analytics from API reads.
>
> **Concrete Input:**
> - Available nodes: `5` servers in one region (`3` primaries, `2` secondaries).
>
> **Expected Output:**
> - `CREATE DATABASE openalex TOPOLOGY 3 PRIMARIES 2 SECONDARIES`
> - Quorum = $\lfloor 3/2 \rfloor + 1 = 2$ (survives 1 primary failure).
> - App writes/reads use `neo4j://`; nightly GDS PageRank is pinned to a secondary.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> CREATE DATABASE openalex TOPOLOGY 3 PRIMARIES 2 SECONDARIES;
> SHOW DATABASE openalex YIELD name, role, writer, currentStatus;
> ```
> **Why it works:** 3 primaries give Raft quorum = 2 (tolerates 1 node loss), while 2 secondaries absorb read scale-out and heavy GDS projections without evicting hot API pages from the leader's page cache.
>
> </details>

### Lab 2: Failover Routing & Bookmark Recovery
> [!exercise]
> **Goal:** Trace what happens in the Python driver (`neo4j://`) when the current Raft leader crashes mid-request, and verify how managed transactions recover.
>
> **Concrete Input:**
> - Primary 1 (Leader) crashes at `t = 0s`.
> - App calls `session.execute_write(add_citation, "W1", "W2")`.
>
> **Expected Output:**
> - Primaries 2 & 3 elect a new leader (quorum = 2).
> - Driver receives `NotALeader` / `ServiceUnavailable`, invalidates its routing table, discovers the new leader via `neo4j://`, and retries `add_citation` automatically.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> # Using neo4j:// (not bolt://) + execute_write ensures automatic routing-table refresh:
> driver = GraphDatabase.driver("neo4j://cluster.internal:7687", auth=(user, pw))
> with driver.session(database="openalex") as s:
>     s.execute_write(_merge_citation, "W1", "W2")
> ```
> **Why it works:** `bolt://` pins to a single host and fails hard if that host loses leadership; `neo4j://` fetches cluster topology and re-routes writes to the newly elected leader.
>
> </details>

### Spot the Bug: 2-Primary Cluster & `bolt://` URI
> [!exercise]
> **Find the 2 cluster bugs** in this deployment:
> 1. Ops team deploys `TOPOLOGY 2 PRIMARIES` to "save money on a 3rd server while still having HA."
> 2. App connects with `bolt://primary-1.internal:7687` instead of `neo4j://`.
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (`2 PRIMARIES`):** Raft quorum is $\lfloor 2/2 \rfloor + 1 = 2$. Losing *either* primary leaves 1 vote (<2), halting **all** writes! A 2-primary cluster actually has *worse* availability than 1 server. **Fix:** Always use an odd number of primaries (`3 PRIMARIES`, quorum = 2, tolerates 1 failure).
> 2. **Bug 2 (`bolt://` URI):** `bolt://` bypasses cluster routing; if `primary-1` steps down or dies, writes fail with `NotALeader` or `ServiceUnavailable`. **Fix:** Use `neo4j://` (or `neo4j+s://` with TLS).
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale (cross-AZ/multi-node cluster, 2,000+ writes/sec + leader failover):
- **Raft leader election failover budget:** Heartbeat/election timeout is typically `~1–3 s`, leader election takes `~1–2 s`, and client routing-table refresh + retry adds `~0.5–1 s` -> **total write-failover pause of ~3–6 seconds**. If `max_transaction_retry_time` is set too low (e.g., `2s`), managed writes fail prematurely during election!
- **Cross-region primaries:** Putting 3 primaries across US/EU/APAC adds `80–150 ms` RTT per Raft commit quorum, capping write throughput.
- **Production trace:** Keep all 3 primaries in **one region** (across 3 AZs, `<2 ms` RTT), keep `max_transaction_retry_time >= 15s`–`30s`, and place read secondaries closer to regional readers or analytics jobs.

```mermaid
sequenceDiagram
    participant C as Driver (neo4j://)
    participant P1 as Primary 1 (Old Leader)
    participant P2 as Primary 2
    participant P3 as Primary 3
    C->>P1: Write Tx
    Note over P1: P1 crashes (t=0s)
    P2->>P3: Raft Vote Request (t=1.5s)
    P3-->>P2: Vote Granted (Quorum=2, t=2.5s)
    C->>P2: Refresh Routing + Retry (t=3.5s)
    P2-->>C: Commit OK
```

### When to Use vs. When NOT to Use a Neo4j Cluster
| Scenario | Use a Neo4j Cluster? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Production HA + read scaling + isolated GDS analytics** | **Yes (3 Primaries + Secondaries)** | Survives 1 primary failure and isolates heavy analytics on secondaries. |
| **Scaling write throughput horizontally beyond 1 leader** | **No (anti-pattern)** | All writes still funnel through 1 Raft leader; optimize batching/indexes or shard instead. |
| **Replacing backups with clustering ("we have 3 copies")** | **No (anti-pattern)** | `MATCH (n) DETACH DELETE n` replicates across all primaries in milliseconds; you still need off-host backups. |
| **Small single-team app tolerant of 5-min restart** | **No** | Single instance or managed AuraDB is far simpler and cheaper. |

### Explain Out Loud in 60s (Active Recall)
1. **Why is a 3-primary Neo4j cluster highly available while a 2-primary cluster is not?**
   <details><summary>Model Answer</summary>Raft requires a majority quorum of $\lfloor n/2 \rfloor + 1$. With 3 primaries, quorum is 2 (survives 1 failure); with 2 primaries, quorum is still 2, so losing either node halts all writes.</details>
2. **What does a Neo4j cluster give you, and what two things does it NOT give you?**
   <details><summary>Model Answer</summary>It gives you automatic HA failover and horizontal read/analytics scale-out via secondaries. It does NOT give you horizontal write scaling (all writes go through one leader) or protection against accidental `DELETE`s (you still need off-host backups).</details>
3. **Why should heavy GDS and reporting jobs run on secondaries instead of primaries?**
   <details><summary>Model Answer</summary>Heavy analytics evict hot operational data from the page cache and consume CPU/heap; isolating them on secondaries keeps the primary leader's p99 API latency low and predictable.</details>

---

## Quiz

1. How many primaries are recommended for most production databases?
   - A) 3
   - B) 2
   - C) 4
   - D) 1 only
2. What do secondaries do?
   - A) Serve reads using asynchronous copies, and do not vote
   - B) Accept writes
   - C) Elect the leader
   - D) Replace backups
3. With 3 primaries, how many failures can writes survive?
   - A) 1
   - B) 0
   - C) 2
   - D) 3
4. Which URI scheme gives you routing and failover?
   - A) `neo4j://`
   - B) `bolt://`
   - C) `http://`
   - D) `file://`
5. Does adding servers increase write throughput?
   - A) No, writes go through one leader per database
   - B) Yes, linearly
   - C) Only with secondaries
   - D) Only with GDS

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-neo4j-clustering-ha/)

---

## Interview questions

> [!interview]
> Does a Neo4j cluster make writes faster? What does it actually give you, and what are its limits?

<details><summary>What a strong answer covers</summary>

- **No:** Every write still goes through a single leader per database and must replicate to a majority of primaries before committing, so write throughput is bounded by one leader.
- **What it gives:** High availability (automatic leader election in seconds) and horizontal **read scale-out** via asynchronous secondaries.
- **What it does not replace:** Backups (a bad `DELETE` replicates everywhere) or multi-server disk sharding (use **composite databases** to federate domain-split databases).

</details>

> [!interview]
> Why is a 2-primary cluster worse for write availability than a 1-primary server?

<details><summary>What a strong answer covers</summary>

- Raft quorum is $\lfloor n/2 \rfloor + 1$. For $n = 2$, quorum is 2.
- Losing *either* server drops available voters below quorum and turns the database read-only—doubling the hardware failure risk with zero fault tolerance.
- With 3 primaries (quorum = 2), the cluster survives 1 primary failure transparently.

</details>

> [!interview]
> Design a cluster topology for a graph that must survive one availability-zone failure, run a heavy nightly GDS job, and serve low-latency reads in the EU.

<details><summary>What a strong answer covers</summary>

- **3 primaries** spread across 3 availability zones in one primary region (low-latency Raft quorum, survives 1 zone failure).
- **1 secondary** dedicated to GDS/analytics so batch jobs never evict hot API page-cache pages.
- **1 secondary** placed in the EU region for local read latency, with apps connecting via `neo4j+s://` and passing bookmarks for read-your-writes.

</details>

---

> [!cheatsheet] Neo4j Clustering & HA — Master Cheat Sheet
> ### 1. Topology & Quorum
> - **Primaries ($n$ odd, usually 3):** Synchronous Raft replication; quorum = $\lfloor n/2 \rfloor + 1$; tolerates $\lfloor (n-1)/2 \rfloor$ failures.
> - **Secondaries:** Asynchronous read replicas; no votes; ideal for read scaling and GDS jobs.
> - **Command:** `CREATE DATABASE openalex TOPOLOGY 3 PRIMARIES 2 SECONDARIES;`
>
> ### 2. Driver & Limits
> - **URI:** `neo4j://` / `neo4j+s://` (routing table + automatic failover retries).
> - **Read-Your-Writes:** Shared `BookmarkManager` or explicit `bookmarks=`.
> - **Not a Backup / Not Write Scaling:** Keep scheduled backups; shard by domain with composite databases if needed.
>
> ### 3. Production Checklist
> - [ ] Odd number of primaries (3 or 5) placed across zones in one region
> - [ ] Heavy GDS and reporting workloads isolated onto secondaries
> - [ ] Applications connect via `neo4j+s://` with idempotent managed transactions and bookmarks
> - [ ] Scheduled off-host backups and restore drills maintained independently of the cluster

---

## Guided Project Update
- **Added:** a 3-primary, 2-secondary topology plan for the OpenAlex database and `src/m9_cluster_client.py` that lists members and demonstrates read-your-write with bookmarks.

---

## Summary
1. Primaries replicate with Raft and need a majority. Secondaries are asynchronous read replicas.
2. Use 3 primaries, an odd number, in one region.
3. Use `neo4j://`, managed transactions and bookmarks, and send heavy jobs to secondaries.
4. A cluster is not a backup and does not scale writes.

---

## Glossary
- **Primary:** A server hosting a database that takes part in Raft consensus.
- **Secondary:** A read-only asynchronous replica that does not vote.
- **Quorum:** The majority of primaries needed to commit.
- **Split brain:** Two members acting as leader at once, prevented by quorum.

---

## Next Lesson
In [Lesson 9.8: Module 9 Review and the Hands-On Build](../08-module-9-review-and-hands-on-build/README.md), you will assemble everything into one running, measured Neo4j knowledge graph.

---

## Further Reading
- [Neo4j Operations Manual: Clustering](https://neo4j.com/docs/operations-manual/current/clustering/) — Neo4j Official Documentation
- [Neo4j Operations Manual: Composite databases](https://neo4j.com/docs/operations-manual/current/database-administration/composite-databases/concepts/) — Neo4j Official Documentation
- [Ongaro and Ousterhout: In Search of an Understandable Consensus Algorithm (Raft)](https://raft.github.io/raft.pdf) — USENIX ATC 2014
