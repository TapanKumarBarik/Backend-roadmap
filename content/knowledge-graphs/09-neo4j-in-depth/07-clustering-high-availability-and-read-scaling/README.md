# 9.7 · Clustering, High Availability and Read Scaling

One Neo4j server is a single point of failure and a single ceiling for read traffic. A **cluster** removes both: if a server dies, another takes over within seconds, and extra servers share the read load. This lesson explains how, and what it costs you in design.

---

## Learning Objectives

- Explain **primaries**, **secondaries**, the **Raft** protocol and **quorum**.
- Create a database with a chosen **topology** and read cluster state.
- Route reads and writes correctly from the driver, and handle failover.
- Choose between a cluster, a single instance and **Aura**, and know what a cluster does *not* give you.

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
  APP["Application with neo4j:// driver"] --> RT["Routing table"]
  RT -->|"writes"| L["Primary 1: leader"]
  L -->|"Raft: synchronous"| P2["Primary 2"]
  L -->|"Raft: synchronous"| P3["Primary 3"]
  L -.->|"async copy"| S1["Secondary 1"]
  L -.->|"async copy"| S2["Secondary 2"]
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
