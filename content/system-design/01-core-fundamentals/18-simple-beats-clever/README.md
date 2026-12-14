# Lesson 18: Simple Beats Clever

<!-- hero: hld -->
**Track 01: Core Fundamentals · Lesson 18 of 19** · Prerequisites: [Lesson 17: Single Point of Failure](../17-single-point-of-failure/README.md)

> [!sixty]
> 1. **Every box on your diagram has a hidden cost iceberg.** Beyond cloud bills, extra components add build time, on-call toil, distributed failure modes, and slower product iteration.
> 2. **Design for current load plus ~10× growth, not day-one 100× fantasies.** Designing for 100× upfront burns budget and usually optimizes the wrong bottleneck.
> 3. **Price architectures by Total Cost of Ownership (TCO) per million requests.** Include engineering and on-call hours alongside infrastructure spend—a 15-microservice mesh can cost \$20k/month in people time to save \$200/month in cloud compute.
> 4. **Use numeric triggers, not vibes, to add complexity.** Keep 2,000 read-heavy QPS on 1 Multi-AZ Postgres + replica and 50 events/sec on a transactional outbox/SQS until CPU, backlog, or write IOPS thresholds trip.
> 5. **Build clean architectural seams today.** Interface boundaries (`IOrderStore`, `IEventBus`) cost almost nothing in a modular monolith and let you swap in Redis, Kafka, or sharding without a rewrite.

> [!TIP]
> **Free PDF Notes:** [Download SD-A-018.pdf](/notes/system-design/SD-A-018.pdf) · [Phase 1, Core Fundamentals (PDF)](/notes/system-design/Phase1_Core_Fundamentals_Notes.pdf)

> [!NOTE]
 of Architectural Simplicity:** Every architectural box introduces not only cloud spend, but **engineering build time, operational on-call toil, distributed failure modes, and slower product iteration**. Design for your verified current load plus reasonable growth (`~10×`, not `100×`), compare options using **Total Cost of Ownership (TCO) per million requests**, and keep **clean architectural seams** (interfaces separating storage, cache, and queue evolution) so you unlock sharding, Kafka, or microservices strictly when measurable numeric thresholds demand them.

## Roadmap

Senior engineering is knowing what *not* to build yet—and keeping clean seams so you can evolve smoothly when real numbers demand it.

After this lecture you will be able to:
- Calculate **Total Cost of Ownership (TCO)** per million requests, factoring in engineering maintenance and on-call toil alongside cloud bills.
- Apply **YAGNI** and **~10× headroom** sizing instead of premature 100× over-engineering.
- Set concrete numeric triggers for introducing read replicas, Redis, Kafka, or sharding.
- Design clean **interface seams** inside a modular monolith so future scaling requires no rewrite.

> [!key]
> Simple beats clever: build for verified load plus ~10× headroom, evaluate architectures by full TCO (cloud + engineering toil), and use clean interface seams so you add distributed complexity only when numeric thresholds trip.

---

## Visual Mental Models & Architecture

### The True Cost Iceberg Behind Every "Cool" Architecture Box

![The cloud bill is the smallest part of what a component costs.](images/figure-1.svg)

*Figure 1. The cloud bill is the smallest part of what a component costs.*

Cloud compute invoices represent only the visible tip of **Total Cost of Ownership (TCO)**. Two extra engineers spent maintaining distributed event schemas, Kafka broker upgrades, cross-service distributed traces, and multi-shard migrations easily cost `$400,000+/year`—dwarfed only if scale genuinely justifies the leap.

### Meeting the Exact Same Load With Minimum Moving Parts

![Both designs meet the load; the simple one does it with far less to build and run.](images/figure-2.svg)

*Figure 2. Both designs meet the load; the simple one does it with far less to build and run.*

### Seam-Driven Growth Path: Quantitative Complexity Triggers

> [!model]
> Think of **interface seams** like standardized electrical outlets in a house: you run on a single circuit panel today (modular monolith + Postgres), and when load grows you plug in a generator or sub-panel (Redis, Outbox, Sharding) without tearing down the walls.

> [!pitfall]
> **Confusing "simpler" with "no redundancy."** Dropping a standby database or backups isn't simplicity—it's creating a fatal SPOF. Keep Multi-AZ Postgres and automated failover while eliminating unnecessary microservices, brokers, and premature sharding.

```mermaid
flowchart TD
    V1["1. Monolith + Multi-AZ Postgres (2k QPS)"] -->|"CPU > 70% or p99 > SLO"| V2["2. Read Replica + Redis (via Seam)"]
    V2 -->|"Backlog > 50k or replay"| V3["3. Outbox / Kafka (via IEventBus)"]
    V3 -->|"Write IOPS / storage limit"| V4["4. App Sharding (by tenant_id)"]
```

---

## Systematic Taxonomic Reference Grids

### Simple Modular Design vs. Premature Over-Engineering

| Engineering Dimension | Focused Simple Design (`1×`–`10×` Headroom) | Over-Engineered Day-1 Stack (`100×` Speculative) | Real Impact on Business & SRE Teams |
| :--- | :--- | :--- | :--- |
| **Core Topology** | Modular Monolith + Load Balancer + Multi-AZ PostgreSQL (+ Redis if reads miss SLO). | 14 Microservices + Service Mesh + Kafka + Cassandra + ElasticSearch for 50 RPS. | Debugging shifts from 1 local breakpoint to tracing network hops across 14 pods. |
| **Total Cost of Ownership (TCO)** | Low infra + small agile team shipping features weekly. | High cloud floor + dedicated DevOps/Platform headcount just to keep CI/CD healthy. | An architecture saving `$500/mo` in DB licensing that requires `2` extra FTEs loses `$30,000+/mo` net. |
| **Latency Engineering ROI** | Fix missing B-Tree index (`500ms -> 8ms`) in 15 minutes. | Build custom kernel bypass & cross-region read caches to drop `10ms -> 2ms`. | Spend engineering capital only where users actually perceive improvement or SLO requires it. |
| **Failure Surface Area** | Minimal moving network dependencies; transactions remain ACID locally. | Distributed transactions (Sagas), split-brain queues, schema mismatch rollouts. | Every new network arrow adds tail latency and another pager alert at 3 AM. |
| **Scalability Headroom** | Clean interface **seams** (`OrderRepository`) allow transparent cache/shard swaps later. | Hard-coded assumptions for predicted bottlenecks that never materialize in practice. | Actual 100× growth rarely matches day-1 guesswork—seams preserve adaptability. |

### Worked Financial Benchmark: Cost Per Million Requests

Numbers resolve architecture debates faster than opinions:
* **Observed Peak & Monthly Volume:** `2,000 queries/s` average $\times$ `~2.6M seconds/month` $\approx$ **`5.2 billion requests/month`**.
* **Full Monthly TCO:** Add server instances + managed RDS storage + cross-AZ egress + allocated engineering ops cost $\approx$ **`$6,000/month`**.
* **Unit Cost Formula:**
  $$\text{Cost per 1M Requests} = \frac{\$6,000}{5,200\text{ million}} \approx \mathbf{\$1.15\text{ per million requests}}$$

Comparing **$1.15/M** (Simple PostgreSQL + Read Replica) against **$8.40/M** (Sharded Distributed Cluster + Service Mesh + 1 FTE operations cost) reveals immediately which option meets requirements sensibly.

### Quantitative Triggers for Adding Complexity (Numbers Over Vibes)

| Proposed Complexity | Do **NOT** Add Because... | Exact Quantitative Trigger to Adopt | Clean Seam Preparing for It |
| :--- | :--- | :--- | :--- |
| **Caching Layer (Redis)** | *"Best practice says every API needs Redis."* | Primary read CPU `> 65%` sustained or catalog read `p99` exceeds SLO even after indexing. | `CachedCatalogDecorator` wrapping `ICatalogRepository`. |
| **Message Broker (Kafka)** | *"Maybe we'll do event streaming someday."* | Sustained `> 5,000–10,000 events/sec`, multi-day durable replay, or multiple decoupled consumer teams. | `IEventPublisher` interface backed first by SQL Transactional Outbox table. |
| **Horizontal DB Sharding** | *"What if we hit 100M users next quarter?"* | Single vertically scaled primary approaches write IOPS / storage limit (`> 8–10 TB` or `> 10k write TPS`). | Enforce `tenant_id` / `user_id` partition key in every domain query early (`WHERE user_id = ?`). |
| **Microservice Split** | *"Monoliths are uncool."* | Distinct scaling elasticity (e.g., GPU inference vs CRUD) OR `> 20+` engineers stepping on deploy queues. | Keep strict module packages interacting solely via explicit service interfaces inside monolith. |

### Key Terms Reference

| Term | Operational Meaning |
| :--- | :--- |
| **TCO (Total Cost of Ownership)** | Full economic burden combining cloud bills, engineering build cost, operational maintenance, and downtime risk. |
| **YAGNI (You Aren't Gonna Need It)** | Engineering discipline rejecting speculative infrastructure beyond measured demand plus `~10×` headroom. |
| **Seam** | Explicit abstraction boundary (`interface` / repository / bus) allowing storage or queue swaps with zero domain rewrite. |
| **Cost Per Request** | Monthly infrastructure + allocated engineering cost divided by total monthly traffic served. |
| **Operational Load** | Ongoing human work needed to deploy, monitor, patch, debug, and upgrade a running system. |
| **Over-Engineering** | Paying complexity, latency, or staffing costs not justified by any stated functional or non-functional requirement. |

---

## Production War Stories: Incident Post-Mortem

### SEV-1 Post-Mortem: The Seed-Stage 12-Microservice Kafka Mesh Collapse

#### Incident Overview
* **Severity:** SEV-1 (7-Hour Launch Outage & 5-Month Engineering Freeze at `40 RPS`)
* **Detection Time:** 12 minutes after launching first `350` beta signups
* **Resolution Time:** 7 hours 15 minutes (emergency hotfix), followed by a 6-week consolidation rewrite
* **Impact:** `40 requests/sec` peak crashed an over-engineered Kubernetes cluster running 12 microservices, Kafka, Cassandra, and Istio—requiring 4 engineers full-time merely to keep local CI environments and production deploys alive while losing customer orders across broken async sagas.

#### What Happened
Two senior engineers left a hyperscaler to build a B2B invoicing SaaS targeting 5,000 small businesses (`~40 RPS` average). Expecting future viral growth, they avoided a boring modular monolith + PostgreSQL and shipped **12 Go/Node microservices** communicating over a 3-broker Kafka cluster plus Istio mTLS sidecars.
1. During launch day (`40 RPS`), a minor network hiccup between two Kafka brokers caused consumer lag on the `InvoiceIssued` topic.
2. Without a monolithic ACID transaction, `OrderService` committed a payment while `BillingService` timed out consuming the event—leaving half the invoices un-issued!
3. Worse, Envoy sidecars consumed `60%` of cluster RAM across small nodes, triggering OOM evictions across `AuthService` and `PdfService` while engineers struggled through 12 separate repositories to patch one bug!

```mermaid
sequenceDiagram
    autonumber
    actor BetaUser as 40 RPS Customer
    participant Order as Istio Mesh + OrderSvc
    participant Async as Kafka + BillSvc (OOM)

    BetaUser->>Order: POST /invoices/pay (40 RPS load)
    Order->>Order: mTLS hop -> Commit Payment
    Order->>Async: Emit InvoicePaid to Kafka
    Order-->>BetaUser: 202 Accepted

    Async--xAsync: Envoy RAM spike -> BillSvc OOMKilled!
    Note over BetaUser,Async: Paid but never invoiced (Saga orphan)
```

#### Root Cause Analysis
1. **Speculative `1000×` Architecture for `40 RPS` Load:** Paying the operational tax of microservices, Istio service mesh, and distributed Sagas when one multi-AZ PostgreSQL database (`10,000+ TPS` headroom) could run the entire company effortlessly on a `$300/mo` managed database.
2. **Ignoring Human & Velocity TCO:** Splitting a 4-person team across 12 deployments crippled debugging speed and introduced multi-service consistency gaps.

#### The Fix & Architectural Hardening
1. **Consolidated to Modular Monolith + Multi-AZ PostgreSQL:** Collapsed 11 non-CPU-heavy services back into strictly modular Go packages sharing ACID transactions inside one PostgreSQL primary + standby replica.
2. **Preserved Seams for Real Triggers:** Kept `IPdfRenderer` and `IEventPublisher` interfaces clean inside the monolith—allowing solely heavy headless-Chromium PDF generation to run in an isolated worker queue without infecting billing consistency!

---

## Multi-Language Production Implementation: Clean Architectural Seams (Monolith Simplicity Today, Redis/Shard Evolution Tomorrow)

Notice how **YAGNI does not mean sloppy spaghetti code**: defining clean interface seams lets you run pure boring PostgreSQL on Day 1 and snap on Redis caching (`Phase 2`) or partition routing (`Phase 4`) in 10 lines without touching a single line of business logic!

````carousel
```go
package simplebeatsclever

import "context"

type Order struct {
	ID         string
	TenantID   string
	TotalCents int64
}

// 1. Clean Architectural Seam: domain logic depends strictly on this contract.
type OrderRepository interface {
	GetByID(ctx context.Context, tenantID, id string) (*Order, error)
}

// 2. Day-1 Simple Implementation: direct Multi-AZ PostgreSQL (handles thousands of QPS cleanly).
type PostgresOrderRepo struct{}

func (r *PostgresOrderRepo) GetByID(ctx context.Context, tenantID, id string) (*Order, error) {
	// SELECT id, tenant_id, total_cents FROM orders WHERE tenant_id = $1 AND id = $2
	return &Order{ID: id, TenantID: tenantID, TotalCents: 4900}, nil
}

// 3. Day-100 Upgrade Triggered ONLY When Read SLO Demands It: Decorator wraps Postgres seamlessly!
type CachedOrderRepoDecorator struct {
	inner OrderRepository
	cache map[string]*Order // Replace with Redis when fleet > 1 pod
}

func NewCachedOrderRepo(inner OrderRepository) OrderRepository {
	return &CachedOrderRepoDecorator{inner: inner, cache: make(map[string]*Order)}
}

func (c *CachedOrderRepoDecorator) GetByID(ctx context.Context, tenantID, id string) (*Order, error) {
	key := tenantID + ":" + id
	if hit, ok := c.cache[key]; ok {
		return hit, nil
	}
	fresh, err := c.inner.GetByID(ctx, tenantID, id)
	if err == nil {
		c.cache[key] = fresh
	}
	return fresh, nil
}
```
<!-- slide -->
```typescript
export interface Order {
  id: string;
  tenantId: string;
  totalCents: number;
}

// 1. Clean Seam: Domain layer never imports Postgres or Redis directly
export interface OrderStore {
  findOrder(tenantId: string, orderId: string): Promise<Order | null>;
}

// 2. Day-1 Boring Postgres Implementation (no Redis needed until metrics trigger it)
export class PostgresOrderStore implements OrderStore {
  async findOrder(tenantId: string, orderId: string): Promise<Order | null> {
    return { id: orderId, tenantId, totalCents: 4900 };
  }
}

// 3. Day-100 Decorator Swap: Zero edits to OrderService callers!
export class RedisCachedOrderStore implements OrderStore {
  private readonly cache = new Map<string, Order>();

  constructor(private readonly primaryStore: OrderStore) {}

  async findOrder(tenantId: string, orderId: string): Promise<Order | null> {
    const key = `${tenantId}:${orderId}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const order = await this.primaryStore.findOrder(tenantId, orderId);
    if (order) this.cache.set(key, order);
    return order;
  }
}

export class CheckoutService {
  constructor(private readonly store: OrderStore) {}
  async total(tenantId: string, orderId: string): Promise<number> {
    const ord = await this.store.findOrder(tenantId, orderId);
    return ord?.totalCents ?? 0;
  }
}
```
<!-- slide -->
```python
from typing import Protocol

class OrderStore(Protocol):
    """Clean architectural seam keeping domain code oblivious to Redis/sharding."""

    def get_order(self, tenant_id: str, order_id: str) -> dict | None: ...

class SimplePostgresOrderStore:
    """Day-1 setup: single multi-AZ SQL store + proper B-Tree index handles 2,000+ QPS easily."""

    def get_order(self, tenant_id: str, order_id: str) -> dict | None:
        return {"tenant_id": tenant_id, "order_id": order_id, "total_cents": 4900}

class CachedOrderStoreDecorator:
    """Snapped on ONLY after metrics trigger read latency/CPU thresholds."""

    def __init__(self, inner: OrderStore) -> None:
        self._inner = inner
        self._cache: dict[str, dict] = {}

    def get_order(self, tenant_id: str, order_id: str) -> dict | None:
        key = f"{tenant_id}:{order_id}"
        if key in self._cache:
            return self._cache[key]
        row = self._inner.get_order(tenant_id, order_id)
        if row is not None:
            self._cache[key] = row
        return row
```
<!-- slide -->
```csharp
public sealed record OrderDto(string Id, string TenantId, long TotalCents);

// Clean Seam: Checkout controllers depend strictly on IOrderStore
public interface IOrderStore
{
    Task<OrderDto?> GetAsync(string tenantId, string orderId);
}

// Day-1 Implementation: Plain multi-AZ PostgreSQL query partitioned logically by TenantId
public sealed class PostgresOrderStore : IOrderStore
{
    public Task<OrderDto?> GetAsync(string tenantId, string orderId) =>
        Task.FromResult<OrderDto?>(new OrderDto(orderId, tenantId, 4900));
}

// Day-100 Evolution: Add Redis Decorator via 1 line in DI container (zero service code edits!)
public sealed class CachedOrderDecorator(IOrderStore inner) : IOrderStore
{
    private readonly Dictionary<string, OrderDto> _cache = new();

    public async Task<OrderDto?> GetAsync(string tenantId, string orderId)
    {
        var key = $"{tenantId}:{orderId}";
        if (_cache.TryGetValue(key, out var hit)) return hit;

        var fresh = await inner.GetAsync(tenantId, orderId);
        if (fresh is not null) _cache[key] = fresh;
        return fresh;
    }
}
```
````

---

## Practical Hands-On Verification CLI Workflows

Compare two candidate system designs using full **Total Cost of Ownership (cloud spend + engineering ops FTE cost)** normalized cleanly to **Cost Per Million Requests**.

### Step 1: Run the Quantitative TCO & Complexity Trigger Evaluator

```bash
python3 - <<'EOF'
SECONDS_PER_MONTH = 2_600_000 # ~30.1 days

def analyze_tco(name: str, qps: int, infra_monthly: float, eng_ops_ftes: float, fte_monthly_cost: float = 15_000):
    monthly_reqs = qps * SECONDS_PER_MONTH
    people_cost = eng_ops_ftes * fte_monthly_cost
    total_cost = infra_monthly + people_cost
    cost_per_million = total_cost / (monthly_reqs / 1_000_000)
    print(f"{name:38} | Monthly Reqs: {monthly_reqs/1e9:4.2f}B | Infra: ${infra_monthly:6,.0f} | Ops: ${people_cost:6,.0f} | Total: ${total_cost:7,.0f}/mo -> ${cost_per_million:.2f} / 1M req")

analyze_tco("Design A: Simple Postgres + Replica", 2_000, infra_monthly=2_250, eng_ops_ftes=0.25)
analyze_tco("Design B: Premature 12-Service + Kafka", 2_000, infra_monthly=1_900, eng_ops_ftes=2.00)
EOF
```

**Expected Output:**
```text
Design A: Simple Postgres + Replica    | Monthly Reqs: 5.20B | Infra: $ 2,250 | Ops: $ 3,750 | Total: $  6,000/mo -> $1.15 / 1M req
Design B: Premature 12-Service + Kafka | Monthly Reqs: 5.20B | Infra: $ 1,900 | Ops: $30,000 | Total: $ 31,900/mo -> $6.13 / 1M req
```

Even when a complex distributed setup trims `$350/month` off raw cloud instances, the hidden operational staffing burden makes it **$5.3×` more expensive overall (`$6.13` vs `$1.15` per million requests)**!

---

## Operational Validation Checkpoints (Scenario Quizzes)

<details>
<summary><strong>Checkpoint 1: Evaluating Latency Diminishing Returns</strong></summary>

**Scenario:** An API endpoint `GET /account/settings` currently runs at `p99 = 38ms` served cleanly by Multi-AZ PostgreSQL with proper composite indexes. A developer proposes building a two-tier L1 local in-memory cache + L2 Redis Cluster invalidation bus over Kafka CDC so `p99` falls from `38ms` to `4ms`. Should you approve this complexity?

<strong>Answer:</strong>
**No—reject it unless an explicit contract requires `< 10ms`!** Users cannot perceive the difference between `38ms` and `4ms` in a settings form, yet building L1+L2 cache invalidation over Kafka CDC introduces split-brain cache staleness bugs, serialization drift, and multiple new paging subsystems. Save engineering effort for genuine SLO deficits (`500ms -> 50ms`).
</details>

<details>
<summary><strong>Checkpoint 2: Leaving Database Sharding Seams Without Pre-Sharding</strong></summary>

**Scenario:** A multi-tenant SaaS currently handles only `150 GB` total data (`400 writes/sec`) on a single Multi-AZ PostgreSQL instance, well below vertical hardware limits (`10 TB+`, `10k writes/sec`). How do you stay simple today (`YAGNI`) while ensuring migrating to physical horizontal shards 3 years from now does not require rewriting 500 SQL queries?

<strong>Answer:</strong>
Enforce the **clean sharding seam on Day 1 inside your schema & repository interfaces**: include `tenant_id` in every primary key, unique index, and repository method (`GetOrder(tenantID, orderID)`), and prohibit cross-tenant SQL `JOIN`s! You pay **$0 extra operational infrastructure** today while guaranteeing that moving tenants into separate database shards later is merely a routing change behind your repository interface.
</details>

<details>
<summary><strong>Checkpoint 3: Simple Doesn't Mean Unsafe Single Points of Failure</strong></summary>

**Scenario:** Following "Simple Beats Clever," a developer deletes the Multi-AZ PostgreSQL standby replica and disabled automated backups, deploying a single solitary PostgreSQL container because *"a second server adds distributed complexity!"* Why is this a fatal misunderstanding of simplicity?

<strong>Answer:</strong>
**"Simple" is not synonymous with "fragile / SPOF-ridden."** Minimalism eliminates *speculative complexity* (Kafka at 50 events/sec, 12 microservices for 4 engineers, pre-sharded Cassandra at 50 GB), **never** basic fault tolerance! Multi-AZ standby replication and restore-tested automated backups are baseline hygiene required for almost every production store; keep them in place while stripping away un-needed distributed middleware.
</details>

---

## Interview questions

> [!interview]
> **When is a simpler design better than a more scalable one?**  
> Whenever it comfortably satisfies verified peak traffic plus ~10× headroom: simpler topologies have much lower infrastructure + engineering TCO, ship product changes faster, and expose far fewer distributed network failure modes.

> [!interview]
> **Your system handles 2,000 read-heavy QPS. Should you shard the database?**  
> No. 2,000 read-heavy QPS fits easily on a single Multi-AZ PostgreSQL primary with 1–2 async read replicas (or a Redis cache if hot keys emerge). Trigger sharding only when primary write IOPS or working-set size approaches single-node hardware limits.

> [!interview]
> **Your team proposes Kafka for 50 events/second. How do you respond?**  
> Push back with numbers: 50 events/sec is tiny—a PostgreSQL transactional outbox or a managed queue (SQS/Service Bus) handles it reliably with near-zero ops overhead. Adopt Kafka when sustained throughput, partition ordering, multi-consumer fan-out, or log replay genuinely justify operating brokers.

> [!interview]
> **Product asks to cut p99 latency from 40 ms to 10 ms. How do you evaluate it?**  
> Check business ROI first (does 40 ms → 10 ms measurably improve conversion or SLA compliance?), then price the complexity curve (multi-region active-active caches, invalidation bugs, edge replication). Since 40 ms already feels instant to users, only invest if business metrics justify the 10× cost jump.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Simple Beats Clever Quiz](/practice/quizzes/simple-beats-clever-architecture/).

<details>
<summary><strong>1. What is included in Total Cost of Ownership (TCO) besides the cloud bill?</strong></summary>

Engineering build time, ongoing maintenance (upgrades, schemas, tracing), and on-call incident toil—which typically dominate cloud compute spend for small and mid-sized teams.
</details>

<details>
<summary><strong>2. What does YAGNI mean in system design?</strong></summary>

**You Aren't Gonna Need It:** avoid deploying sharding, custom event buses, or microservice meshes until concrete scale numbers force them—design for ~10× growth and preserve clean interface seams.
</details>

<details>
<summary><strong>3. Why is designing for 100× scale on day one usually counterproductive?</strong></summary>

It burns engineering budget, slows feature velocity, and usually optimizes the wrong layer—real hypergrowth almost always breaks unpredictable hotspots rather than the ones guessed upfront.
</details>

<details>
<summary><strong>4. How do you calculate "cost per million requests" for an architecture?</strong></summary>

Compute monthly request volume (`RPS × ~2.6M sec/month`), sum monthly infrastructure spend plus monthly engineering/ops TCO, and divide by millions of requests.
</details>

<details>
<summary><strong>5. What is a "clean architectural seam"?</strong></summary>

An interface boundary (such as `IOrderStore` or `IEventBus`) inside a modular monolith that lets you swap in Redis caching, an outbox queue, or sharded storage later without rewriting business logic.
</details>

<details>
<summary><strong>6. When can a "simpler" design actually be less reliable?</strong></summary>

Only when "simpler" strips out mandatory redundancy (like running a single-AZ database without standbys or backups). True simplicity keeps Multi-AZ durability while cutting unnecessary distributed hops.
</details>

---

## Common Mistakes & Troubleshooting

- **Shipping big-tech stack patterns for 1,000 users:** Microservices, Istio, Kafka, and sharded NoSQL crush small teams' productivity.
- **Evaluating architecture solely via cloud EC2 bills:** Always price engineering build, debugging, and 3 AM on-call time inside TCO.
- **Over-optimizing latency far below human/SLA thresholds:** Moving `40ms -> 5ms` rarely pays back its massive complexity tax.
- **Skipping interface seams in the name of speed:** Clean repository boundaries (`IOrderStore`) cost nothing today and prevent future rewrites.

---

## One-Page Simple Beats Clever Master Cheat Sheet

> [!cheatsheet] Simple Beats Clever — Master Cheat Sheet
> ### 1. Core Philosophy
> Every architectural box costs **Money** (cloud bills) + **Operational Toil** (on-call & maintenance) + **New Failure Modes**. Design for verified load plus **~10× growth**, not hypothetical 100× day-one fantasies.
>
> ### 2. Realistic Complexity Benchmarks
> - **2,000 QPS mostly reads:** 1 Multi-AZ PostgreSQL primary + 1–2 read replicas (not 16 shards).
> - **50 events/sec:** PostgreSQL transactional outbox or SQS (not a self-managed Kafka cluster).
> - **User sessions:** Short-lived signed JWTs or single-shard Redis Sentinel (not Paxos consensus).
>
> ### 3. Total Cost of Ownership (TCO) & Latency Curve
> - `TCO = Cloud Spend + Engineering Build/Maintenance Time + On-Call Incident Toil`.
> - Cutting p99 from `200 ms → 40 ms` is cheap (indexes, connection pooling, caching); `40 ms → 10 ms` costs ~10× more.
>
> ### 4. Simplicity & Seam Checklist
> - [ ] Compute monthly request volume (`RPS × ~2.6M`) and TCO per million requests
> - [ ] Define explicit numeric scale triggers (CPU > 70%, backlog > 50k, write IOPS ceiling)
> - [ ] Keep clean interface seams (`IOrderStore`, `IEventBus`) so scaling never requires a rewrite

---

## Further Reading & Sources

- [Martin Fowler: MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html) — Why cleanly modularized monoliths beat premature microservices at startup and growth stages.
- [Choose Boring Technology (Dan McKinley)](https://boringtechnology.club/) — Innovation tokens and minimizing operational risk across infrastructure choices.

---

## Free PDF notes

Download these notes as a printable PDF, with every diagram: [SD-A-018.pdf](/notes/system-design/SD-A-018.pdf). All Phase 1 notes in one file: [Phase 1, Core Fundamentals (PDF)](/notes/system-design/Phase1_Core_Fundamentals_Notes.pdf).

---

## Next

Continue with [Lesson 19: Stateless vs Stateful](../19-stateless-vs-stateful/README.md) to master externalizing web sessions, avoiding sticky-session traps, and scaling stateful WebSocket chat fleets using Pub/Sub registries.
