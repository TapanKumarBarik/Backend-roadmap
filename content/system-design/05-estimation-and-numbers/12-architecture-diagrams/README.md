# Lesson 12: Architecture Diagrams: Sync vs Async, Read/Write Paths, C4

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 12 of 14** · Prerequisites: [Lesson 11: URL Shortener Drill](../11-back-of-the-envelope-estimation/README.md)

> [!sixty]
> 1. **Draw like a subway map, not a street map.** Lay boxes left-to-right in clear layers (Client → Edge/LB → Services → Cache/DB/Queue) so an interviewer can scan the flow in 5 seconds.
> 2. **Label every box and every arrow.** Unlabeled arrows are decoration—state protocol, sync vs async, and estimated RPS/volume on each edge.
> 3. **Distinguish sync from async visually.** Draw synchronous calls (caller waits) as solid arrows and asynchronous handoffs as dashed arrows through a visible Queue box (`Kafka`/`SQS`).
> 4. **Separate read paths from write paths.** Even when they share a database, reads attach to CDNs, caches, and replicas while writes hit primaries and queues.
> 5. **Stay at C4 Context and Container levels.** Show deployable units (API, DB, Redis, Kafka) in HLD; save internal modules and sequence diagrams for critical multi-hop flows (like checkout).

> [!TIP]
> **Free PDF Notes:** [Download SD-D-012.pdf](/notes/system-design/SD-D-012.pdf)

## Roadmap

A clean, well-labeled architecture diagram lets an interviewer verify your data flow, bottlenecks, and failure boundaries at a glance.

After this lecture you will be able to:
- Structure system diagrams left-to-right across clear architectural layers at C4 Context and Container levels.
- Visually separate synchronous calls (solid arrows) from asynchronous queue-backed handoffs (dashed arrows + explicit Queue box).
- Split read paths and write paths so caches, replicas, primaries, and queues appear in the right places.
- Annotate arrows with protocols and estimated RPS/bandwidth from your back-of-the-envelope math.
- Know when to add a focused sequence diagram for time-ordered multi-hop flows (timeouts, retries, idempotency).

> [!key]
> Effective architecture diagrams use left-to-right C4 Container layers, label every box and arrow with protocol and volume, draw sync solid and async dashed through a visible queue, and separate read and write paths.

---

## Words You'll Meet Today

| Word | Meaning |
| :--- | :--- |
| **Sync** | Caller waits (solid arrow). |
| **Async** | Hand off via queue (dashed + queue box). |
| **Read/write path** | Separate flows when they scale differently. |
| **C4** | Context, Containers, Components, Code. |

---

## Core Definition & Taxonomic Comparison

```mermaid
flowchart TD
    C["Client (23k-70k req/s)"] -->|"Sync HTTP (solid)"| LB["Edge / LB"]
    LB -->|"Sync gRPC"| API["API Service"]
    API -->|"Read 90% hit"| Cache[("Redis Cache")]
    API -->|"Read 10% miss"| DB[("Primary DB")]
    API -.->|"Async event (dashed)"| Q[["Kafka Queue"]]
    Q -.->|"Fan-out consumer"| W["Async Worker"]

    style C fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    style LB fill:#f1f5f9,stroke:#64748b,color:#0f172a
    style API fill:#dcfce7,stroke:#16a34a,color:#14532d
    style Cache fill:#fef9c3,stroke:#ca8a04,color:#713f12
    style DB fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    style Q fill:#fae8ff,stroke:#c026d3,color:#701a75
    style W fill:#dcfce7,stroke:#16a34a,color:#14532d
```

| Term | Meaning | Example |
| :--- | :--- | :--- |
| **C4 Container** | Deployable/data unit | API, DB, Kafka—not necessarily Docker |
| **Sequence diagram** | Time downward | Checkout timeouts/retries |
| **One giant diagram** | Anti-pattern | Mixes admin+reads+writes |

> [!model]
> **The Subway Map vs. Street Map Model:** A subway map omits street-level clutter and highlights only stations (containers), lines (sync vs async), and transfer hubs (queues/caches). Your HLD diagram should do the same—show deployable boundaries and traffic volumes, not internal helper classes.

> [!pitfall]
> **Invisible Queues & The "One Giant Diagram" Trap:** Drawing a dashed arrow straight from `API` to `Worker` without a Queue box hides backlog, consumer lag, and dead-letter handling. Similarly, cramming admin dashboards, analytics, reads, and writes into one spaghetti diagram makes it unreadable—split read and write paths cleanly.

---

## Component Anatomy & The Observability Gap

```text
 Client → Edge (DNS/CDN/LB) → Services → Data stores
 solid = sync HTTP/gRPC    dashed via [Queue] box = async
```

### Observability Gap

A diagram without RPS/backlog labels hides the estimate; production without service maps hides blast radius.

---

## Mathematical Model & Worked Estimates

Label arrows with estimates: e.g. client→gateway $23$–$70\,\mathrm{k}$ msg/s; cache hit 90% → DB sees 10% of reads.

$$\\lambda_{\\mathrm{DB,read}}=\\lambda_{\\mathrm{read}}(1-h)$$

---

## Metrics, Percentiles & Distributions

Diagram the **peak** path volumes, not daily averages—reviewers size what you label.

---

## Compounding Effects at Scale

Fan-out on write should appear as many arrows or a noted multiplier on the queue consumers.

---

## Numbers Every Backend Engineer Must Know

| C4 level | Interview use |
| :--- | :--- |
| 1 Context | Always |
| 2 Containers | Always |
| 3 Components | Sometimes |
| 4 Code | Rarely |

---

## Protocol & Network Deep Dive

```mermaid
flowchart TD
  U[Client] -->|70k msg/s| G[WS gateway x20]
  G -->|70k/s| Q[(Kafka -> Workers)]
  Q -.async.-> DB[(Messages DB sharded)]
  G -->|reads 20k/s| C[(Redis)]
  C -->|10% miss| DB
```

---

## Hierarchical Budgets & Capacity Sizing

| Drawing budget (5 min) | Do |
| :--- | :--- |
| Minute 1 | Context + containers left→right |
| Minutes 2–3 | Label arrows with RPS |
| Minute 4 | Split read vs write if needed |
| Minute 5 | Mark failure domains / SPOFs |

---

## Top Engineering Mitigation Techniques

1. Layers L→R. 2. Label all. 3. Queue as a box. 4. Sync vs async style. 5. Separate R/W. 6. C4 L1–L2.

---

## Production War Story (SEV-1 Post-Mortem)

**Review fail:** Outage RCA diagram showed “async” as a line through services with no queue—on-call didn't know where backlog lived.

**Fix:** queue as first-class box with consumer lag SLO.

---

## Multi-Language Production Code Tabs

````carousel
```go
package diag
// Prefer diagrams-as-code in repos; interviews: left→right layers, label arrows.
type Edge struct{ From, To, Label string; Async bool }
```

<!-- slide -->

```typescript
export type Edge = { from: string; to: string; label: string; async?: boolean };
export const chatWritePath: Edge[] = [
  { from: "Client", to: "WS Gateway", label: "70k msg/s" },
  { from: "WS Gateway", to: "Kafka", label: "70k/s", async: true },
  { from: "Kafka", to: "Workers", label: "consume", async: true },
  { from: "Workers", to: "Messages DB", label: "shard writes" },
];
```

<!-- slide -->

```python
# Mermaid sketch kept next to the system (diffable)
CHART = """
flowchart LR
  U[Client] -->|70k msg/s| G[WS gateway]
  G -->|70k/s| Q[(Kafka)]
  Q -.async.-> W[Workers]
  W --> DB[(Messages DB)]
"""
print(CHART)
```

<!-- slide -->

```csharp
public record Edge(string From, string To, string Label, bool Async);
// Draw sync solid / async dashed through an explicit queue box.
```
````

---

## Hands-On CLI Verification

```bash
echo "Draw: Client -> LB -> API -> (Redis, Queue->Workers->DB) with RPS labels"
```

---

## Common Mistakes to Avoid

- Unlabeled arrows.
- Queue as a line.
- One mega diagram.
- Jumping to classes first.
- Crossing spaghetti.
- No R/W split when ratios differ.
- Forgetting external deps.
- No peak volumes.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **C4 model** | Context/Containers/Components/Code zoom levels. |
| **Async boundary** | Explicit queue/topic between producer and consumer. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How show sync vs async? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Solid request/response; dashed through an explicit queue box.

</details>

<details>
<summary><strong>Q2. What is C4? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Simon Brown's four zoom levels; interviews use 1–2.

</details>

<details>
<summary><strong>Q3. How to lay out? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Left→right: clients, edge, services, data; label boxes and arrows.

</details>

<details>
<summary><strong>Q4. Is C4 container a Docker container? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
No—any separately running/storing unit.

</details>

<details>
<summary><strong>Q5. Draw news feed write vs read. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Write: store+queue+fan-out workers→Redis lists; Read: precomputed list+cache details.

</details>

<details>
<summary><strong>Q6. When add a sequence diagram? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Critical multi-hop flows where order/timeouts/retries matter (checkout).

</details>

<details>
<summary><strong>Q7. Why draw the queue as its own box? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
It has backlog, consumers, scaling, failure modes.

</details>

<details>
<summary><strong>Q8. 5 minutes on whiteboard — first draw? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Context+containers L→R, then volumes.

</details>

<details>
<summary><strong>Q9. Why separate R/W if same DB? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
They scale differently; replicas/caches attach to read path.

</details>

<details>
<summary><strong>Q10. Why numbers on arrows? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Turns a sketch into an estimate reviewers can challenge.

</details>

<details>
<summary><strong>Q11. Component vs container level? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Containers=deployables; components=modules inside one.

</details>

<details>
<summary><strong>Q12. Anti-pattern? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Unlabeled arrows and queues drawn as anonymous lines.

</details>

---

## Interview questions

> [!interview]
> **Why should you draw an explicit Queue box between a service and an async worker instead of just a dashed arrow?**  
> A queue is a stateful infrastructure component with its own backlog depth, retention, consumer group scaling, dead-letter queue (DLQ), and failure modes—hiding it behind an anonymous arrow obscures where bursts are buffered.

> [!interview]
> **Why separate the Read Path and Write Path on a whiteboard even if both touch the same logical database?**  
> Reads and writes scale differently and hit different infrastructure: reads flow through CDN, Redis, and read replicas, whereas writes flow through rate limiters, queues, and the primary DB.

> [!interview]
> **When should you add a sequence diagram alongside your C4 Container diagram?**  
> Whenever order of operations, timeouts, retries, or distributed locks matter—such as payment checkout, saga orchestration, or cache-invalidation race conditions.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Architecture Diagrams Quiz](/practice/quizzes/est-architecture-diagrams/).

<details>
<summary><strong>1. What are the four levels of the C4 model, and which two belong in a High-Level Design interview?</strong></summary>

`Context`, `Containers`, `Components`, and `Code`. HLD interviews stay at `Context` (L1) and `Containers` (L2: deployable apps, DBs, caches, queues).
</details>

<details>
<summary><strong>2. In a C4 diagram, what does a "Container" mean?</strong></summary>

Any independently deployable or data-storing unit (e.g., API service, PostgreSQL, Redis, Kafka, SPA)—not specifically a Docker container.
</details>

<details>
<summary><strong>3. How should synchronous vs asynchronous communication be drawn?</strong></summary>

Synchronous calls (caller blocks/waits) as **solid arrows**; asynchronous handoffs as **dashed arrows** passing through a **visible Queue/Broker box**.
</details>

<details>
<summary><strong>4. Why should you write RPS and bandwidth numbers directly on diagram arrows?</strong></summary>

It turns a generic sketch into a testable engineering plan where reviewers can immediately spot bottlenecks and over/under-sized links.
</details>

<details>
<summary><strong>5. What is the "One Giant Diagram" anti-pattern?</strong></summary>

Mixing read paths, write paths, admin flows, and analytics into one tangled box-and-arrow web instead of separating flows or zooming into a sequence diagram.
</details>

<details>
<summary><strong>6. You have 5 minutes on a whiteboard. What do you draw first?</strong></summary>

A clean left-to-right C4 Context + Container diagram of the core path, with labeled boxes, sync/async arrows, and estimated RPS volumes on the arrows.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Architecture Diagrams — Master Cheat Sheet
> ### 1. Core Diagram Conventions
> - **Layout:** Left-to-right layers (`Client → Edge/LB → Services → Cache/DB/Queue`)
> - **Sync Calls:** Solid arrow (`-->`), caller waits
> - **Async Calls:** Dashed arrow (`-.->`) through an **explicit Queue box**
> - **Paths:** Separate Read Path (CDN/Cache/Replicas) from Write Path (Primary/Queue)
>
> ### 2. C4 Zoom Levels
> - **L1 Context & L2 Containers (HLD):** Users, external systems, services, DBs, caches, queues
> - **L3 Components & L4 Code (LLD):** Internal modules, interfaces, classes
> - **Sequence Diagram:** Use for time-ordered flows (checkout, retries, locks)
>
> ### 3. Whiteboard Checklist
> - [ ] Label every box and every arrow (protocol + RPS/volume)
> - [ ] Draw queues as their own boxes, never anonymous lines
> - [ ] Split read and write paths when they scale differently

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-012.pdf](/notes/system-design/SD-D-012.pdf).

---

## Sources

- [SD-D-012.pdf](/notes/system-design/SD-D-012.pdf).
- Simon Brown — C4 model.

---

## Next

Next comes [Lesson 13: Identifying Bottlenecks](../13-identifying-bottlenecks/README.md). See [the track overview](../README.md) for the whole series.
