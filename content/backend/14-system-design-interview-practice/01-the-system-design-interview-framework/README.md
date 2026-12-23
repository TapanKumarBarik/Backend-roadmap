# Module 01: The System Design Interview Framework

<!-- hero: hld -->
**Track 14: System Design Interview Practice · Lesson 2 of 13** · Prerequisites: Module 00 (Capacity Estimation and Back-of-the-Envelope Math), Distributed Systems Fundamentals

> [!sixty]
> 1. **Control the 45-minute clock explicitly.** Allocate 0–10m to requirements & math, 10–20m to APIs & data model, 20–30m to high-level design, and 30–45m to deep-dives & failure modes.
> 2. **Never draw complex boxes on minute one.** Start with a simple working end-to-end path, then evolve it to read-scaling, write-sharding, and async queues only when numbers demand it.
> 3. **Every choice needs a requirement-backed tradeoff.** Frame decisions as *"We choose X over Y because requirement Z demands A at the cost of B"*—never pick tools by buzzword popularity.
> 4. **Define explicit API contracts and partition keys early.** Include idempotency keys, cursor pagination, HTTP status codes, and shard keys chosen to avoid hot partitions.
> 5. **Proactively surface single points of failure.** Walk through health-check detection, replica failover, graceful degradation (`202 Accepted` buffering), and backpressure in the final 5 minutes.

> [!TIP]
> **The Golden Rule of the System Design Interview**  
> A system design interview is not an academic knowledge quiz—it is an interactive simulation of technical leadership. Never write a single database name or draw an architectural box before establishing explicit boundaries. Drive the session collaboratively: **Scope & NFRs (5 min)** $\to$ **Capacity Math (5 min)** $\to$ **API & Data Model (5 min)** $\to$ **High-Level Design (10 min)** $\to$ **Deep-Dive on Critical Bottleneck (10 min)** $\to$ **Failure Modes & Tradeoffs (5 min)**. Anchor every design choice in the formula: *"We choose X over Y because requirement Z mandates high read throughput at the cost of eventual consistency."*

## Roadmap

Great engineers fail system design interviews not from lack of knowledge, but from poor pacing—spending 25 minutes on database schemas and running out of time before drawing the architecture.

After this lecture you will be able to:
- Structure a 45-minute system design interview across 7 repeatable phases without losing time control.
- Evolve an architecture incrementally from a single-node monolith to read replicas, caches, and sharded async pipelines.
- Specify clean REST/gRPC API contracts with idempotency keys, cursor pagination, and explicit data models.
- Articulate concrete tradeoffs and failure-mode mitigations instead of buzzword-driven over-engineering.

> [!key]
> Seniority in system design is demonstrated by **justified simplicity and disciplined pacing**—earn every distributed component with a bottleneck calculation before adding it to the whiteboard.

---

## 1. Visual Mental Models

### 1.1 The 45-Minute Interview Whiteboard Time Budget

Senior candidates control the clock and narrate the process explicitly to prevent running out of time before reaching technical depth:

```mermaid
flowchart TD
    P1["1. Scoping (0–10m): FR/NFR (0–5m) + Math (5–10m)"]
    P2["2. Contracts (10–20m): APIs (10–15m) + Data Model (15–20m)"]
    P3["3. Architecture (20–30m): End-to-End High-Level Design"]
    P4["4. Seniority (30–45m): Deep-Dive (30–40m) + Failures (40–45m)"]
    P1 --> P2 --> P3 --> P4
```

### 1.2 Evolutionary Architectural Progression

Never draw the final complex distributed architecture on minute one. Build it incrementally to justify every added component with concrete numbers:

#### Stages 1 & 2: Monolithic Simplicity to Read Scaling

```mermaid
flowchart TD
    S1["Stage 1: Monolith<br/>Client -> LB -> App -> Single RDBMS"]
    S1 -->|"100x Read Bottleneck"| S2["Stage 2: Read Scaling<br/>Client -> L7 Ingress -> Stateless Apps"]
    S2 --> CacheB[(Redis Cache)]
    S2 --> DBP[(RDBMS Primary)]
    DBP -->|"Async"| DBR[(Read Replicas)]
```

#### Stage 3: Write Scaling & Decoupled Target State

```mermaid
flowchart TD
    CC["Client -> Anycast DNS / CDN -> API Gateway"] --> AppC["Microservices"]
    AppC --> CacheC[(Sharded Redis)]
    AppC --> QueueC[(Kafka Stream)]
    QueueC --> WorkerC["Async Workers"] --> ShardedDB[(Sharded Data Tier)]
```

> [!model]
> Think of a system design interview like **an architectural blueprint review with a VP of Engineering**: you first agree on building occupancy and zoning laws (FRs/NFRs + Math), draw the structural frame (HLD), zoom into load-bearing beams (Deep-Dive), and inspect fire exits (Failure Modes) before picking interior paint colors.

> [!pitfall]
> **The Buzzword Trap & Premature Optimization.** Dropping Kafka, Flink, and multi-region Cassandra onto a $15\text{ QPS}$ audit workload—or diving into Raft consensus before finishing the basic end-to-end happy path—signals poor engineering judgment and burns the 45-minute clock.

---

## 2. The 7-Step Whiteboard Rubric & Evaluation Grid

| Phase | Time | Candidate Primary Action | High Signal Behaviors (Pass) | Anti-Patterns (Fail) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Requirements** | $0-5\text{ min}$ | Establish 2–4 Functional Requirements (FR), 3 Non-Functional Requirements (NFR), and Out-of-Scope limits. | Asks clarifying questions; bounds the problem domain; identifies latency & consistency requirements upfront. | Immediately assumes requirements; starts designing features without asking who the users are. |
| **2. Estimation** | $5-10\text{ min}$ | Compute QPS (Peak/Avg), Ingress/Egress Bandwidth, 5-Yr Storage, and RAM Cache size. | Uses $10^5\text{ s/day}$; calculates storage with replication and index overhead; deduces single node vs sharded cluster. | Skips calculations; calculates to 4 decimal places using a calculator; treats memory as infinite. |
| **3. API Design** | $10-15\text{ min}$ | Define clean REST / gRPC endpoint signatures including headers, request bodies, and error responses. | Includes idempotency keys; passes pagination tokens (`cursor`); specifies HTTP status codes. | Omits IDs; designs vague `POST /doEverything` endpoints without status codes or auth context. |
| **4. Data Model** | $15-20\text{ min}$ | Define schemas, primary keys, access patterns, and justify Relational vs NoSQL vs Search index. | Maps data access patterns to query models; chooses partition/shard keys deliberately to prevent hotspots. | Names a database solely because it is popular ("We will use Cassandra because it scales"). |
| **5. High-Level** | $20-30\text{ min}$ | Draw the complete end-to-end request flow (Client $\to$ DNS/CDN $\to$ LB $\to$ App $\to$ Cache $\to$ DB). | Explains request flow step-by-step; keeps compute stateless; isolates stateful storage. | Jumps straight to complex distributed consensus or streaming before drawing a basic working flow. |
| **6. Deep Dive** | $30-40\text{ min}$ | Drill deep into the 1–2 most challenging components (e.g., ID generation, fan-out, cache invalidation). | Articulates concrete distributed algorithms; addresses race conditions and edge cases. | Speaks in hand-wavy generalities; evades difficult concurrency questions. |
| **7. Bottlenecks** | $40-45\text{ min}$ | Identify Single Points of Failure (SPoF), network partitions, cascading failures, and graceful degradation. | Proactively identifies weaknesses in own design; explains circuit breakers, rate limits, and fallback paths. | Claims the system is "100% bug-free and cannot fail"; gets defensive when challenged. |

---

## 3. Production War Story: The Buzzword Trap

### The Incident
During a Staff Engineer architectural review at a financial technology company, an engineering team presented a design for an internal real-time audit ledger:
- **The Pitch:** *"We designed a hyper-scale event pipeline using Apache Kafka, Apache Flink for stream joins, and Apache Cassandra with a multi-region quorum for sub-millisecond writes."*
- **The Actual Requirements:** The company had 45 financial auditors. Total daily transactions averaged 12,000 writes/day ($0.12\text{ QPS}$), peaking at $15\text{ QPS}$ during month-end closes. Strong read-after-write consistency was legally required for tax compliance.
- **The Consequence:** During the initial rollout, Cassandra's eventual consistency delivered stale balances to auditors. Furthermore, operating a multi-region Cassandra cluster and Kafka cluster for $15\text{ QPS}$ cost $\$38,000/\text{month}$ in infrastructure overhead while suffering three cascading tombstone-compaction outages.

```mermaid
sequenceDiagram
    autonumber
    participant App as Audit Service
    participant Cass1 as Cassandra Node A
    participant Cass2 as Cassandra Node B

    App->>Cass1: INSERT settlement $500k (CL: ONE)
    Cass1-->>App: Ack (Written to Node A)
    App->>Cass2: SELECT SUM(amount)
    Note over Cass2: Gossip replication not yet arrived
    Cass2-->>App: Balance: $0.00 (STALE READ!)
    Note over App: Auditor sees $0.00 -> Panic!
```

### The Post-Mortem & Rule
The system was dismantled and replaced with a single PostgreSQL instance with streaming replication and daily snapshots. Cost dropped from $\$38,000/\text{month}$ to $\$140/\text{month}$, latency dropped to $2\text{ ms}$, and data consistency was mathematically guaranteed by ACID relational constraints.

> **Interview Lesson:** Scalability without necessity is engineering negligence. Never bring distributed streaming or NoSQL to a problem that fits on a single relational database with read replicas.

---

## 4. Multi-Language Implementation: Contract & Domain Model Scaffolding

During Phase 3 (API Design) and Phase 4 (Data Model), writing clean, typed interfaces proves architectural clarity. Below is the multi-language contract scaffolding for a high-throughput, idempotent resource creation service (e.g., a URL Shortener or Order Engine).

````carousel
```typescript
// contracts/shortener.interface.ts
/**
 * Phase 3 & 4: Typed Contract & Entity Definitions
 */

// 1. Core API Request/Response Contracts
export interface CreateLinkRequest {
  destination_url: string;
  custom_alias?: string;
  expires_at_epoch_ms?: number;
}

export interface CreateLinkResponse {
  link_id: string;
  short_code: string;
  short_url: string;
  destination_url: string;
  created_at_epoch_ms: number;
  expires_at_epoch_ms: number | null;
}

export interface ResolveLinkResponse {
  destination_url: string;
  http_status: 301 | 302;
}

// 2. Storage Data Model (Database Entity)
export interface LinkEntity {
  // Primary Shard Key: short_code (enables deterministic point lookups)
  short_code: string;
  destination_url: string;
  user_id: string;
  created_at_epoch_ms: number;
  expires_at_epoch_ms: number | null;
  click_count: number;
  is_active: boolean;
}

// 3. API Handler Skeleton demonstrating Idempotency & Validation
export class LinkServiceContract {
  async createLink(
    idempotencyKey: string,
    req: CreateLinkRequest
  ): Promise<CreateLinkResponse> {
    // Validate URL syntax
    try {
      new URL(req.destination_url);
    } catch {
      throw new Error('INVALID_ARGUMENT: Malformed destination URL');
    }

    // In interview, demonstrate header-based idempotency handling
    return {
      link_id: 'link_98a7sd12',
      short_code: req.custom_alias || 'x8K3mQ',
      short_url: `https://sho.rt/${req.custom_alias || 'x8K3mQ'}`,
      destination_url: req.destination_url,
      created_at_epoch_ms: Date.now(),
      expires_at_epoch_ms: req.expires_at_epoch_ms || null,
    };
  }
}
```
<!-- slide -->
```go
// contracts/shortener.go
package contracts

import (
	"errors"
	"net/url"
	"time"
)

// 1. API Request & Response Contracts
type CreateLinkRequest struct {
	DestinationURL   string     `json:"destination_url"`
	CustomAlias      *string    `json:"custom_alias,omitempty"`
	ExpiresAtEpochMS *int64     `json:"expires_at_epoch_ms,omitempty"`
}

type CreateLinkResponse struct {
	LinkID           string `json:"link_id"`
	ShortCode        string `json:"short_code"`
	ShortURL         string `json:"short_url"`
	DestinationURL   string `json:"destination_url"`
	CreatedAtEpochMS int64  `json:"created_at_epoch_ms"`
}

// 2. Database Entity Model
// Shard Key: ShortCode ensures distributed lookup across database partitions
type LinkEntity struct {
	ShortCode        string `gorm:"primaryKey;size:10"`
	DestinationURL   string `gorm:"size:2048;not null"`
	UserID           string `gorm:"index;size:64"`
	CreatedAtEpochMS int64  `gorm:"autoCreateTime:milli"`
	ExpiresAtEpochMS *int64 `gorm:"index"`
	IsActive         bool   `gorm:"default:true"`
}

// 3. Service Contract Validation
func ValidateCreateLink(req CreateLinkRequest) error {
	if req.DestinationURL == "" {
		return errors.New("destination_url cannot be empty")
	}
	parsed, err := url.ParseRequestURI(req.DestinationURL)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return errors.New("destination_url must be a valid HTTP/HTTPS URL")
	}
	if req.CustomAlias != nil && len(*req.CustomAlias) > 32 {
		return errors.New("custom_alias exceeds 32 characters")
	}
	return nil
}
```
<!-- slide -->
```python
# contracts/shortener.py
from pydantic import BaseModel, HttpUrl, Field
from typing import Optional
from datetime import datetime
import time

# 1. API Schemas
class CreateLinkRequest(BaseModel):
    destination_url: HttpUrl
    custom_alias: Optional[str] = Field(None, max_length=32, regex="^[a-zA-Z0-9_-]+$")
    expires_at_epoch_ms: Optional[int] = None

class CreateLinkResponse(BaseModel):
    link_id: str
    short_code: str
    short_url: str
    destination_url: str
    created_at_epoch_ms: int

# 2. Storage Data Model
class LinkRecord:
    """
    Primary Key / Shard Key: short_code (Base62 encoded integer)
    """
    def __init__(
        self,
        short_code: str,
        destination_url: str,
        user_id: str,
        expires_at_epoch_ms: Optional[int] = None
    ):
        self.short_code = short_code
        self.destination_url = destination_url
        self.user_id = user_id
        self.created_at_epoch_ms = int(time.time() * 1000)
        self.expires_at_epoch_ms = expires_at_epoch_ms
        self.is_active = True

    def to_dict(self):
        return {
            "short_code": self.short_code,
            "destination_url": self.destination_url,
            "user_id": self.user_id,
            "created_at_epoch_ms": self.created_at_epoch_ms,
            "expires_at_epoch_ms": self.expires_at_epoch_ms,
            "is_active": self.is_active
        }
```
````

---

## 5. Practical Hands-On Verification CLI

During API design verification, test endpoint behavior and wire contracts using standard CLI commands:

```powershell
# 1. Test URL creation contract with an Idempotency-Key header
curl.exe -i -X POST http://localhost:8000/api/v1/links `
  -H "Content-Type: application/json" `
  -H "Idempotency-Key: 7b819f3a-9e12-4f6b-8d1e-5a7c2b3e8a10" `
  -d '{\"destination_url\": \"https://engineering.atspotify.com/2023/system-design\", \"custom_alias\": \"spotify-arch\"}'

# Expected Wire Output:
# HTTP/1.1 201 Created
# Content-Type: application/json
# Location: /api/v1/links/spotify-arch
#
# {
#   "link_id": "lnk_10924a8f",
#   "short_code": "spotify-arch",
#   "short_url": "https://sho.rt/spotify-arch",
#   "destination_url": "https://engineering.atspotify.com/2023/system-design",
#   "created_at_epoch_ms": 1715000000000
# }

# 2. Test redirect resolution contract (verifying 302 Temporary vs 301 Permanent Redirect)
curl.exe -i -X GET http://localhost:8000/spotify-arch

# Expected Wire Output:
# HTTP/1.1 302 Found
# Location: https://engineering.atspotify.com/2023/system-design
# Cache-Control: private, max-age=90
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why should HTTP 302 (Temporary Redirect) be chosen over HTTP 301 (Permanent Redirect) in a URL Shortener?</strong></summary>

> **Root Cause Analysis:**  
> - **HTTP 301 (Moved Permanently):** The browser permanently caches the redirect mapping in local browser storage. Subsequent clicks bypass your servers entirely and navigate directly to the target URL.  
> - **Tradeoff:** While HTTP 301 reduces server load, you permanently lose the ability to track click analytics, geo-location, user-agent telemetry, and link expiration.  
> - **HTTP 302 (Found / Temporary Redirect):** The browser issues a GET request to your service on every click, allowing accurate real-time click counting, fraud detection, and dynamic destination changes at the expense of handling higher redirection QPS.
</details>

<details>
<summary><strong>Checkpoint 2: What is the single biggest failure mode of candidates during the 10-minute High-Level Design phase?</strong></summary>

> **Root Cause Analysis:**  
> The **"Premature Optimization Rabbit Hole"**.  
> Candidates often get bogged down in the intricacies of a single edge case (e.g., handling Raft distributed leader election or multi-region CDC replication) before establishing the basic end-to-end request path. If the interviewer does not see a client connect to a load balancer, route to an app server, check a cache, and query a database, the candidate receives a "No Hire" in *System Architecture Breadth*. Always sketch the high-level happy path end-to-end first, then ask: *"Which component would you like me to drill into deeper?"*
</details>

<details>
<summary><strong>Checkpoint 3: How should a candidate respond when an interviewer abruptly says: "What happens if this database goes down?"</strong></summary>

> **Root Cause Analysis:**  
> Frame the answer using the standard High-Availability (HA) triage sequence:
> 1. **Detection:** Health check probes (readiness/liveness) via Raft heartbeat loss or orchestrator timeout ($<3\text{ s}$).
> 2. **Automatic Failover:** Promote a hot synchronous standby replica to primary; update connection poolers (e.g., PgBouncer) or internal DNS records.
> 3. **Mitigate Write Degradation:** If primary failover takes $30\text{ seconds}$, degrade gracefully by buffering incoming write events in Kafka or an SQS queue, returning `202 Accepted` to clients.
> 4. **Mitigate Read Degradation:** Serve reads directly from the distributed Redis cache or read-replicas in eventual-consistency mode.
</details>

---

> [!cheatsheet] System Design Interview Framework — Master Cheat Sheet
> ### 1. 45-Minute Time Budget
> - **0–5m:** Clarify 2–4 FRs, 3 NFRs (latency, consistency, availability), and out-of-scope items
> - **5–10m:** Back-of-the-envelope QPS, bandwidth, storage, and cache RAM
> - **10–20m:** REST/gRPC API contracts (`Idempotency-Key`, cursor pagination) + Data Model & Shard Key
> - **20–30m:** End-to-end High-Level Design (happy path first, stateless compute, stateful stores)
> - **30–40m:** Deep-dive into 1–2 bottlenecks (fan-out, ID minting, hot keys, concurrency)
> - **40–45m:** SPoFs, failover, circuit breakers, and graceful degradation
>
> ### 2. Tradeoff Framing Formula
> - *"We choose **X** over **Y** because requirement **Z** demands **A** at the cost of **B**."*
>
> ### 3. High-Signal Interview Checklist
> - [ ] Ask clarifying questions before drawing a single box
> - [ ] Justify every cache, queue, or shard with a number from step 2
> - [ ] Sketch the full end-to-end path before zooming into any component
> - [ ] Proactively call out your own design's biggest single point of failure

---

## Interview questions

> [!interview]
> **How do you structure a 45-minute system design interview so you never run out of time?**  
> Time-box strictly: 5 minutes for FRs/NFRs and scope, 5 minutes for back-of-the-envelope math, 10 minutes for APIs and data model, 10 minutes to complete the end-to-end high-level diagram, 10 minutes for 1–2 deep dives, and 5 minutes for failure modes and scaling bottlenecks. Checking in with the interviewer at minute 20 and minute 30 keeps the depth aligned with what they want to evaluate.

> [!interview]
> **When should you choose a single PostgreSQL primary + read replicas over a distributed NoSQL store like Cassandra?**  
> Choose PostgreSQL when write QPS fits within a single primary ($\le 1,000\text{–}4,000\text{ writes/s}$), you need ACID transactions or strong read-after-write consistency, and read scaling can be offloaded to read replicas and Redis. Move to sharded NoSQL only when write throughput, dataset size, or multi-region active-active availability exceeds single-primary limits.

> [!interview]
> **What is your immediate response when an interviewer asks: "What happens if your primary database goes down?"**  
> Walk through the HA sequence: health checks detect primary failure in $<3\text{ s}$, a synchronous/hot standby replica is promoted automatically and connection poolers (e.g., PgBouncer) reroute, incoming writes buffer in a durable queue (returning `202 Accepted`) during the ~30s failover window, and reads degrade gracefully to Redis cache or read replicas.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question System Design Interview Framework Quiz](/practice/quiz/backend-sdi-interview-framework/).

<details>
<summary><strong>1. Why should you spend the first 5 minutes clarifying FRs, NFRs, and out-of-scope items?</strong></summary>

Because unstated assumptions around scale, consistency (strong vs. eventual), and latency SLAs completely change the architecture; scoping prevents solving the wrong problem.
</details>

<details>
<summary><strong>2. What is the "Premature Optimization Rabbit Hole" in the HLD phase?</strong></summary>

Diving into complex internals (like Raft consensus or CDC pipelines) before drawing a complete end-to-end happy path from client to database and back.
</details>

<details>
<summary><strong>3. Why should mutating POST endpoints include an <code>Idempotency-Key</code> header?</strong></summary>

So client retries after network timeouts do not create duplicate resources or double-charge users.
</details>

<details>
<summary><strong>4. Why is cursor-based pagination preferred over <code>OFFSET</code>/<code>LIMIT</code> at scale?</strong></summary>

Large `OFFSET` scans and discards skipped rows in $O(N)$ time and suffers duplicate/skipped items when new rows are inserted concurrently, whereas cursor pagination seeks in $O(1)$ via an indexed key.
</details>

<details>
<summary><strong>5. What is wrong with saying "We will use Cassandra because it scales" in an interview?</strong></summary>

It cites a buzzword without tying it to write QPS, partition-key access patterns, or the consistency tradeoff (eventual vs. strong consistency).
</details>

<details>
<summary><strong>6. Name two ways a system can degrade gracefully during a 30-second primary database failover.</strong></summary>

Buffer incoming writes in a durable queue (e.g., Kafka/SQS) with `202 Accepted`, and serve reads from Redis cache or read replicas in eventual-consistency mode.
</details>

---

## 7. Free PDF Notes & Printables

Download these notes as a printable PDF, with every diagram and interview questions: [SD-D-012: Architecture Diagrams](/notes/system-design/SD-D-012.pdf). Each section in one file: [Phase 2, Estimation (PDF)](/notes/system-design/Phase2_Estimation_Notes.pdf).

---

## 8. Curriculum Navigation

- [← Back to Module 00: Capacity Estimation and Back-of-Envelope Math](../00-capacity-estimation-and-back-of-envelope-math/README.md)
- [Back to System Design Track Overview](../README.md)
- [Proceed to Module 02: Designing a URL Shortener](../02-designing-a-url-shortener/README.md)
