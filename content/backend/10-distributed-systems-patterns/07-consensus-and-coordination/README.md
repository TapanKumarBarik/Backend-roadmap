# Module 07: Consensus and Coordination

<!-- hero: hld -->
**Track 10: Distributed Systems Patterns · Lesson 7 of 9** · Prerequisites: [02-distributed-locking](../02-distributed-locking/README.md), [06-event-sourcing](../06-event-sourcing/README.md)

> [!sixty]
> 1. **Never implement a consensus algorithm yourself.** FLP Impossibility and subtle partition/clock-skew edge cases break home-rolled heartbeat scripts; always use battle-tested coordinators like `etcd`, ZooKeeper, or PostgreSQL advisory locks.
> 2. **Consensus requires an odd-numbered majority quorum ($\lfloor N/2 \rfloor + 1$).** A 3-node cluster tolerates 1 failure (quorum 2); a 5-node cluster tolerates 2 failures (quorum 3).
> 3. **4-node clusters are strictly worse than 3-node clusters.** Both tolerate only 1 failure, yet 4 nodes require 3 acks instead of 2 and risk a 2-vs-2 partition deadlock.
> 4. **Raft prevents split-brain writes via Terms and quorum replication.** A partitioned minority leader cannot commit writes because it lacks $\lfloor N/2 \rfloor + 1$ acks, and steps down as soon as it sees a higher Term.
> 5. **Enforce leader epoch / fencing terms at the resource boundary.** Even with Raft, a paused stale leader can still have in-flight packets—downstream storage must reject writes carrying an older term/revision.

## Roadmap

Every distributed lock, leader election, and ordered event log eventually asks the hardest question in distributed systems: how do independent machines agree on one truth when networks split?

After this lecture you will be able to:
- Calculate majority quorum sizes ($\lfloor N/2 \rfloor + 1$) and fault tolerance across 3-, 4-, 5-, and 7-node clusters.
- Trace Raft's **Follower → Candidate → Leader** election lifecycle and explain how **Terms** resolve split-brain partitions.
- Select the right coordination tool (`etcd`, ZooKeeper, Consul, or PostgreSQL advisory locks) without writing custom heartbeat scripts.
- Implement lease-based leader election with `etcd` or PostgreSQL advisory locks and verify failover behavior.

> [!key]
> Consensus turns unreliable machines into a single linearizable decision-maker using odd-numbered majority quorums—but you should always reuse `etcd`, ZooKeeper, or PostgreSQL rather than building your own.

<!-- play: quorum-rw-calculator -->

Across every distributed systems topic—distributed locking (Module 02), multi-step sagas (Module 04), and event stream ordering (Module 06)—one foundational requirement recurs: **a group of independent, networked nodes must agree on a single value and maintain that agreement even when nodes crash and network packets drop**. That single value might be: *Who is the active cluster leader? Who owns the distributed lock? What is the authoritative next offset in the event log?* This foundational problem is **Distributed Consensus**. It is mathematically proven to be the most difficult challenge in computer science, and understanding its constraints prevents disastrous split-brain failures.

> [!TIP]
> **The Golden Rule:** Never implement a consensus algorithm yourself. Always deploy battle-tested coordinators (etcd, ZooKeeper, or PostgreSQL Advisory Locks), enforce odd-numbered cluster quorums ($\lfloor N/2 \rfloor + 1$), and reject writes carrying stale leader term epochs at the resource boundary.

---

## 1. Visual Mental Models

### Network Partition & The Quorum Majority Consensus Mechanism

In a 5-node consensus cluster split by a network partition, the majority partition continues operating while the minority partition safely freezes:

```mermaid
sequenceDiagram
    autonumber
    participant Min as Nodes 1-2 (Minority)
    participant N3 as Node 3 (Majority)
    participant Peers as Nodes 4-5 (Majority)

    Note over Min,Peers: WAN cut splits 5-node cluster (Quorum = 3)
    N3->>Peers: RequestVote(Term 2)
    Peers-->>N3: Votes Granted (3/5 -> Leader!)
    Min->>Min: Stale N1 AppendEntries(Term 1) -> No Quorum!
    N3->>Peers: AppendEntries(Term 2)
    Peers-->>N3: 3/5 ACK -> Committed!
```

### The Raft Leader Election Lifecycle

Nodes transition between Follower, Candidate, and Leader states governed by randomized election timeouts:

```mermaid
flowchart TD
    FOL["Follower (Resets timer on heartbeat)"] -->|Timeout 150-300ms| CAND["Candidate (Term++, self-vote)"]
    CAND -->|Split vote| CAND
    CAND -->|Quorum N/2 + 1| LEAD["Leader (Heartbeats & log sync)"]
    LEAD -->|Higher Term| FOL
    CAND -->|Higher Term| FOL

    classDef f fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef c fill:#fff3e0,stroke:#f57c00,stroke-width:2px;
    classDef l fill:#e8f5e9,stroke:#388e3c,stroke-width:2px;

    class FOL f;
    class CAND c;
    class LEAD l;
```

> [!model]
> Think of **Raft Consensus** like a **parliamentary vote with numbered sessions (Terms)**: a Candidate can only become Prime Minister (Leader) if more than half of all seats ($\lfloor N/2 \rfloor + 1$) vote yes in the current session. If a network cut isolates 2 out of 5 members, those 2 can never pass a law—while the 3 on the other side elect a Leader for Session 2 and keep governing.

> [!pitfall]
> **Deploying a 4-node consensus cluster or rolling your own Redis heartbeat leader election.** A 4-node cluster still only survives 1 node failure (just like 3 nodes) while paying higher write quorum latency (3 acks instead of 2) and risking 2-vs-2 split deadlocks—and custom heartbeat scripts inevitably create dual leaders during asymmetric partitions.

---

## 2. Structured Reference Grids

### Distributed Consensus & Coordination Engines

| Coordinator | Core Algorithm | Consensus Model | Recommended Cluster Size | Primary Industry Sweet Spot |
| :--- | :--- | :--- | :--- | :--- |
| **etcd** | **Raft** | Strongly Consistent (CP) | 3 or 5 nodes | Kubernetes control plane, service discovery |
| **Apache ZooKeeper** | **Zab** (Paxos variant) | Strongly Consistent (CP) | 3 or 5 nodes | Big data clustering (Kafka, Hadoop, HBase) |
| **HashiCorp Consul** | **Raft** | Strongly Consistent (CP) | 3 or 5 nodes | Multi-datacenter service mesh, dynamic DNS |
| **PostgreSQL Advisory Locks** | Single-Node ACID | Single Leader Transactional | 1 Master + Replicas | Lightweight microservice leader election |

### Cluster Quorum Sizing & Fault Tolerance

The formula for required majority quorum is $\lfloor N/2 \rfloor + 1$. A cluster of size $N$ tolerates $F = \lfloor (N-1)/2 \rfloor$ simultaneous node crashes:

| Total Nodes ($N$) | Majority Quorum Required | Failures Tolerated ($F$) | Why Even Counts are Wasteful |
| :--- | :--- | :--- | :--- |
| **1** | 1 | 0 | Single Point of Failure (SPOF) |
| **3** | **2** | **1** | Ideal entry-level cluster size |
| **4** | 3 | 1 | **Wasteful**: Adds hardware cost of 3, but tolerates same 1 failure as $N=3$ |
| **5** | **3** | **2** | Standard enterprise production cluster size |
| **7** | **4** | **3** | High-availability multi-region control planes |

---

## 3. Production War Story

### The Home-Rolled Heartbeat Script That Created Dual Leaders

#### The Incident
A FinTech company built an automated failover system for their core payment processing engine without using a consensus coordinator. They wrote an in-house Python script running on two servers (Node 1 in US-East, Node 2 in US-West). Node 2 pinged Node 1 over HTTP every 2 seconds; if 3 consecutive pings failed, Node 2 assumed Node 1 was dead and ran `systemctl start payment-engine`. During a trans-continental fiber cut, network connectivity between US-East and US-West dropped for 45 minutes, while both data centers remained connected to the public internet. Node 2 stopped receiving pings, assumed leadership, and started processing payments. Node 1, completely healthy, continued processing payments. For 45 minutes, **both nodes acted as primary leaders simultaneously** (Split-Brain). Over 14,000 duplicate sequential invoice IDs were issued, balances were double-credited, and the database was corrupted so severely it took 3 days of manual SQL reconciliation to untangle.

```mermaid
sequenceDiagram
    autonumber
    participant Clients as East & West Clients
    participant N1 as Node 1 (US-East)
    participant N2 as Node 2 (US-West)

    Note over N1,N2: WAN fiber cut severs US-East & US-West!
    N2->>N1: HTTP Ping (Timeout x3!)
    Note over N2: Assumes N1 dead -> Promotes self to LEADER!
    Clients->>N1: POST /charge (Invoice #9001 - Alice)
    N1-->>Clients: 200 OK
    Clients->>N2: POST /charge (Invoice #9001 - Bob)
    N2-->>Clients: 200 OK
    Note over N1,N2: SPLIT-BRAIN: Same invoice #9001 issued twice!
```

#### The Root Cause
1. **The Fallacy of 2-Node Failover:** A 2-node cluster cannot form a majority quorum ($\lfloor 2/2 \rfloor + 1 = 2$). If they cannot communicate, neither node has enough information to distinguish a network partition from a peer crash.
2. **Rolling a Custom Consensus Protocol:** Attempting to implement leader election using simple heartbeats without term epochs or fencing tokens guarantees split-brain under real-world network partitions.

#### The Verified Production Fix
1. Completely scrapped the custom failover script.
2. Deployed a 3-node **etcd cluster** spread across three availability zones.
3. Services acquire leadership leases through etcd. If a node is partitioned from the majority, etcd automatically revokes its lease within 5 seconds, preventing dual-leader execution.

---

## 4. Multi-Language Production Implementations

### Go (`etcd/clientv3` Native Leader Election with Leases)

```go
package main

import (
	"context"
	"fmt"
	"log"
	"time"

	clientv3 "go.etcd.io/etcd/client/v3"
	"go.etcd.io/etcd/client/v3/concurrency"
)

func RunLeaderElection(nodeID string) {
	cli, err := clientv3.New(clientv3.Config{
		Endpoints:   []string{"localhost:2379"},
		DialTimeout: 5 * time.Second,
	})
	if err != nil {
		log.Fatalf("Failed to connect to etcd: %v", err)
	}
	defer cli.Close()

	// 1. Create a concurrency session with a 10-second TTL lease
	session, err := concurrency.NewSession(cli, concurrency.WithTTL(10))
	if err != nil {
		log.Fatalf("Failed to create etcd session: %v", err)
	}
	defer session.Close()

	// 2. Initialize election campaign on shared key prefix
	election := concurrency.NewElection(session, "/services/payment-leader")
	ctx := context.Background()

	log.Printf("[%s] Campaigning for leadership...", nodeID)

	// Campaign blocks until this node wins the majority Raft quorum vote
	if err := election.Campaign(ctx, nodeID); err != nil {
		log.Fatalf("[%s] Failed during election campaign: %v", nodeID, err)
	}

	// 3. Leadership Acquired
	log.Printf(">>> [%s] ELECTED AS CLUSTER LEADER! (Term Lease: %d) <<<", nodeID, session.Lease())

	// Run leader background tasks
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()

	for i := 0; i < 5; i++ {
		select {
		case <-ticker.C:
			log.Printf("[%s] Executing master reconciliation tasks...", nodeID)
		case <-session.Done():
			log.Printf("[%s] Lost leadership lease (Network partition or timeout)!", nodeID)
			return
		}
	}

	// Resign gracefully
	election.Resign(ctx)
	log.Printf("[%s] Resigned leadership cleanly.", nodeID)
}
```

---

### Node.js / TypeScript (`etcd3` Campaign & Observer)

```typescript
import { Etcd3 } from 'etcd3';

const client = new Etcd3({ hosts: '127.0.0.1:2379' });

export async function runLeaderElection(nodeName: string) {
  // 1. Create a 10-second lease
  const lease = client.lease(10);

  // 2. Initialize Election object on shared prefix
  const election = client.election('cluster/master-scheduler', 10);

  console.log(`[${nodeName}] Entering election campaign...`);

  // Campaign blocks until leadership is achieved
  const campaign = election.campaign(nodeName);

  campaign.on('elected', () => {
    console.log(`>>> [${nodeName}] IS NOW THE ELECTED LEADER <<<`);
    // Start critical master tasks (e.g. running cron jobs)
  });

  campaign.on('error', (err) => {
    console.error(`[${nodeName}] Lost leadership due to error:`, err);
  });

  // Watch for external leader changes
  const observer = election.observe();
  observer.on('change', (currentLeader) => {
    console.log(`[Cluster Observer] Active leader is currently: ${currentLeader}`);
  });
}
```

---

### Python (Zero-Dependency PostgreSQL Advisory Lock Leader Election)

```python
import time
import psycopg

DB_URI = "postgresql://postgres:postgres@localhost:5432/consensus_demo"
LEADER_LOCK_ID = 4294967295 # 64-bit integer application identifier

def run_leader_loop(node_name: str):
    """
    Implements battle-tested leader election using PostgreSQL session advisory locks.
    If the leader process dies, PostgreSQL automatically releases the lock immediately!
    """
    print(f"[{node_name}] Connecting to PostgreSQL coordination database...")
    
    while True:
        try:
            with psycopg.connect(DB_URI, autocommit=True) as conn:
                with conn.cursor() as cur:
                    # Non-blocking lock attempt
                    cur.execute("SELECT pg_try_advisory_lock(%s);", (LEADER_LOCK_ID,))
                    acquired = cur.fetchone()[0]

                    if acquired:
                        print(f">>> [{node_name}] ELECTED LEADER! Running master loop... <<<")
                        try:
                            while True:
                                print(f"[{node_name}] Leader executing active tasks...")
                                time.sleep(3)
                        finally:
                            # Clean release on shutdown
                            cur.execute("SELECT pg_advisory_unlock(%s);", (LEADER_LOCK_ID,))
                    else:
                        print(f"[{node_name}] Standby follower. Retrying in 2 seconds...")
                        time.sleep(2)
        except Exception as e:
            print(f"[{node_name}] Connection lost ({e}). Retrying in 3 seconds...")
            time.sleep(3)
```

---

## 5. Practical Hands-On Verification

### 1. Simulate Election Campaign via etcdctl

Open two terminal windows to watch leadership failover directly in etcd:

Terminal 1:
```bash
etcdctl election-campaign /services/scheduler "node-alpha"
```
**Output:**
```text
/services/scheduler/694d82a10
node-alpha
```
*(Terminal 1 wins the campaign and holds active leadership).*

Terminal 2:
```bash
etcdctl election-campaign /services/scheduler "node-beta"
```
*(Terminal 2 blocks waiting in standby).*

Now kill Terminal 1 (Ctrl+C). Within 3 seconds, Terminal 2 unblocks:
```text
/services/scheduler/694d82a11
node-beta
```
*(Terminal 2 automatically assumes leadership with zero human intervention).*

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why 4-Node Clusters Are Operationally Worse than 3-Node Clusters</strong></summary>

**Scenario:** A company operates a 3-node etcd cluster. An infrastructure engineer proposes adding a 4th node to "increase fault tolerance". Why is this recommendation technically incorrect?

*Explanation:*
- A **3-node cluster** requires a majority quorum of $\lfloor 3/2 \rfloor + 1 = 2$ nodes. It can tolerate $3 - 2 = 1$ failure.
- A **4-node cluster** requires a majority quorum of $\lfloor 4/2 \rfloor + 1 = 3$ nodes. It can tolerate $4 - 3 = 1$ failure.
Both clusters tolerate exactly **one** failure! However, the 4-node cluster requires 3 network acks instead of 2 to commit a write, introduces higher probability of network partition splits (2 vs 2 causing a complete cluster deadlock), and adds extra infrastructure cost.
**The Rule:** Consensus clusters must **always consist of an odd number of nodes ($3, 5, 7$)**.
</details>

<details>
<summary><strong>Checkpoint 2: The Stale Leader Zombie Partition Hazard</strong></summary>

**Scenario:** Node 1 is leader in Term 1. A network partition isolates Node 1 with 1 follower, while 3 nodes elect Node 3 as the new leader in Term 2. Node 1 attempts to commit a write to its local disk. How does Raft prevent data divergence?

*Explanation:*
Under Raft, a leader **cannot commit an entry unilaterally**. It must replicate the entry to a majority of nodes ($\ge 3/5$) before committing.
Because Node 1 is in the minority partition, it can only reach 2 nodes (itself + 1 peer). It can never achieve quorum. The write blocks or times out. When the partition heals, Node 1 discovers Term 2 from Node 3, steps down to follower status, and truncates its uncommitted entries to match Node 3's authoritative log.
</details>

<details>
<summary><strong>Checkpoint 3: The "Build vs. Buy" Fallacy in Distributed Consensus</strong></summary>

**Scenario:** A team lead proposes writing a custom consensus coordinator using Redis keys and WebSocket heartbeats because "etcd is an extra piece of infrastructure to operate." Why should this proposal be rejected?

*Explanation:*
Implementing consensus correctly requires handling hundreds of edge cases proven by the FLP Impossibility theorem: split-brain avoidance, network asymmetry, delayed packet delivery, clock skew, and disk sync ordering. Virtually all custom-rolled consensus systems fail during real-world network partitions.
**The Decision Hierarchy:**
1. If you already run PostgreSQL: Use **PostgreSQL Advisory Locks** (zero extra infrastructure).
2. If running Kubernetes / Microservices: Use **etcd** or **Consul**.
3. **Never write your own consensus algorithm**.
</details>

---

> [!cheatsheet] Consensus & Coordination — Master Cheat Sheet
> ### 1. Quorum Math
> - **Majority Quorum:** $Q = \lfloor N/2 \rfloor + 1$
> - **Fault Tolerance:** $F = N - Q$ (3 nodes → $Q=2, F=1$; 5 nodes → $Q=3, F=2$; 7 nodes → $Q=4, F=3$)
> - **Read/Write Quorum Overlap:** $R + W > N$ ensures every read overlaps with the latest write.
>
> ### 2. Raft Leader Election
> - **States:** `Follower` $\xrightarrow{\text{election timeout}}$ `Candidate` (Term++, self-vote) $\xrightarrow{\text{majority}}$ `Leader` (heartbeats).
> - **Safety:** A minority partition cannot commit entries; any node seeing a higher `Term` immediately steps down to `Follower`.
>
> ### 3. Production Selection Checklist
> - [ ] Always size consensus clusters to odd numbers (`3`, `5`, `7`), never `4` or `6`
> - [ ] Use `etcd` / Consul / ZooKeeper for cluster coordination, or PostgreSQL advisory locks if you already run Postgres
> - [ ] Never roll a custom leader-election protocol over Redis `SET` + heartbeats
> - [ ] Pass the consensus revision/term as a fencing token to downstream storage

---

## Interview questions

> [!interview]
> **Why is a 4-node etcd or ZooKeeper cluster operationally worse than a 3-node cluster?**  
> A 3-node cluster has quorum 2 and tolerates 1 failure ($3 - 2 = 1$). A 4-node cluster has quorum 3 and *also* tolerates only 1 failure ($4 - 3 = 1$), while requiring 3 network acknowledgments per write instead of 2 and risking a 2-vs-2 split where neither side can elect a leader.

> [!interview]
> **In Raft, if a network partition isolates the old Leader (Term 1) with one follower while the other 3 nodes elect a new Leader (Term 2), why doesn't the cluster diverge?**  
> Because the old Leader can only reach 2 of 5 nodes, it cannot achieve the majority quorum of 3 required to commit any new log entry. When the partition heals, it receives `AppendEntries` or `RequestVote` with Term 2, immediately steps down to Follower, and truncates its uncommitted entries.

> [!interview]
> **Why should you never build your own leader-election or consensus service from scratch?**  
> Correctness under asynchronous networks, packet delays, asymmetric partitions, clock skew, and crash-recovery disk fsyncs is extraordinarily subtle (as proven by the FLP Impossibility theorem). Use `etcd`, ZooKeeper, Consul, or PostgreSQL advisory locks, which have been formally verified and battle-tested.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Consensus & Coordination Quiz](/practice/quiz/backend-ds-consensus-and-coordination/).

<details>
<summary><strong>1. What is the majority quorum size and fault tolerance of a 5-node Raft cluster?</strong></summary>

Quorum is $\lfloor 5/2 \rfloor + 1 = 3$ nodes, and fault tolerance is $5 - 3 = 2$ simultaneous node failures.
</details>

<details>
<summary><strong>2. Why do Raft nodes use randomized election timeouts (e.g., 150–300 ms)?</strong></summary>

To prevent multiple Followers from timing out at the exact same instant and causing repeated split votes where no Candidate wins a majority.
</details>

<details>
<summary><strong>3. What happens when a Raft Leader in Term 1 receives a message carrying Term 2?</strong></summary>

It immediately steps down to **Follower** status and updates its current term to 2, ensuring only one active term's leader governs.
</details>

<details>
<summary><strong>4. Why is a 4-node cluster worse than a 3-node cluster?</strong></summary>

Both tolerate only 1 failure, but 4 nodes require 3 acks per write (higher latency), cost more, and can split 2-vs-2 into a total deadlock.
</details>

<details>
<summary><strong>5. In `R + W > N` quorum math, what does ensuring $R + W > N$ guarantee?</strong></summary>

At least one node in every read quorum ($R$) also participated in the latest write quorum ($W$), guaranteeing the reader sees the most recent value.
</details>

<details>
<summary><strong>6. If your stack already runs PostgreSQL and you need simple leader election without deploying etcd, what built-in mechanism can you use?</strong></summary>

**PostgreSQL Advisory Locks** (`pg_try_advisory_lock` / `pg_advisory_xact_lock`), backed by Postgres's single primary authority.
</details>

---

## Next

[08-durable-workflow-orchestration](../08-durable-workflow-orchestration/README.md) —
module 04 closed with a nod to "production systems increasingly use a workflow
engine (Temporal, AWS Step Functions, Camunda) that *is* an orchestrator with
durable state built in." This module opens that up: what a durable-execution
engine actually gives you over the hand-rolled `saga_state` table you built
yourself, and when that trade is worth it.
