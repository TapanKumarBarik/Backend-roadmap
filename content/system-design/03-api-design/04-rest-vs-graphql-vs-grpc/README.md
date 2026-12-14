# Lesson 04: REST vs GraphQL vs gRPC — How to Choose an API Style

<!-- hero: hld -->
**Track 03: API Design · Lesson 4 of 23** · Prerequisites: [Lesson 01: REST](../01-rest-principles/README.md), [Lesson 02: GraphQL](../02-graphql-for-system-design/README.md), and [Lesson 03: gRPC](../03-grpc-protocol-buffers/README.md)

> [!sixty]
> 1. **Start from the caller, not the hype.** Unknown third-party partners need universal HTTP + OpenAPI; first-party mobile/web UIs need flexible screen aggregates; internal microservices need low-latency binary contracts.
> 2. **Most production systems run all three styles together.** Partners hit a **REST** API Gateway, mobile/web apps hit a **GraphQL BFF**, and both fan out over an internal **gRPC** mesh.
> 3. **HTTP caching and browser ergonomics favor REST at the edge.** REST works with `curl`, CDNs, and OpenAPI out of the box; public gRPC stalls partner onboarding behind `.proto` toolchains and mTLS.
> 4. **Parallel internal gRPC + BFF beats sequential mobile REST.** A mobile screen via GraphQL BFF pays 1 cellular RTT ($\sim 100\,\text{ms}$) + $\max_i(T_{\text{grpc},i})$ ($1$–$3\,\text{ms}$) instead of $4 \times 100\,\text{ms}$ sequential REST hops.
> 5. **Budget user-visible paths separately from internal RPC SLOs.** Track cache hit ratios on the REST gateway, node-cost points on the GraphQL BFF, and deadline exceedance on the gRPC mesh.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-004.pdf](/notes/system-design/SD-C-004.pdf)

## Roadmap

System design interviews rarely reward picking one API style dogmatically; they test whether you can match REST, GraphQL, and gRPC to each caller boundary and defend the trade-offs.

After this lecture you will be able to:
- Evaluate REST, GraphQL, and gRPC across payload efficiency, HTTP caching, browser support, coupling, and streaming.
- Architect the three-tier hybrid pattern (REST Gateway + GraphQL BFF + internal gRPC mesh).
- Calculate mobile screen latency under sequential REST vs. GraphQL BFF fanning out to parallel gRPC calls.
- Avoid anti-patterns like exposing raw gRPC to external partners or running GraphQL between fixed-shape internal microservices.

> [!key]
> There is no single "best" API style—start from the caller's constraints and combine REST at the partner edge, GraphQL at the UI BFF, and gRPC across internal services.

> [!NOTE]
> **The Golden Rule of API Style Choice:** Start from the **caller** (unknown partners vs own UIs vs internal services), not from the technology. Match strengths to that caller; mixing styles at the right tier is a feature, not indecision.

---

## Words You'll Meet Today

| Word | In Plain Words | Role |
| :--- | :--- | :--- |
| **REST** | Resources + HTTP methods, usually JSON. | Universal public edge. |
| **GraphQL** | Client-shaped queries on a typed schema. | BFF for varied screens. |
| **gRPC** | Binary RPC from `.proto` over HTTP/2. | Internal high-QPS mesh. |
| **BFF** | Backend-for-frontend. | One API shape per client family. |
| **OpenAPI** | Standard REST contract. | Docs, codegen, gateways. |
| **API gateway** | Edge auth, limits, routing. | Where styles often meet. |

---

## Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **REST** | Resource-oriented, cacheable HTTP; loose coupling via URLs/OpenAPI. | Partner `GET /v1/products?updated_after=…`. |
| **GraphQL** | Single schema; client selects fields; server resolves. | Mobile one-query product page. |
| **gRPC** | Generated stubs, protobuf, deadlines, streaming. | Orders → Inventory `CheckStock`. |
| **“Best API”** | Myth—optimize for caller constraints. | Shop runs REST + GraphQL BFF + gRPC mesh. |

### Scorecard (rule of thumb)

| Criterion | REST | GraphQL | gRPC |
| :--- | :--- | :--- | :--- |
| Performance & payload | JSON text | Exact fields | Binary + HTTP/2 |
| HTTP caching | Built-in | Hard (POST) | Custom |
| Browser & tooling | Everywhere | Good clients | Needs gRPC-Web |
| Coupling | Loose | Shared graph | Shared `.proto` |
| Streaming | SSE/WS aside | Subscriptions | First-class |
| Team familiarity | Everyone | Some | Fewer |

> [!model]
> Think of the three-tier API architecture like an **international airport**: **REST + OpenAPI** is the public arrivals/departures hall any traveler can navigate with standard signage; **GraphQL BFF** is the concierge desk assembling a custom itinerary in one stop; **gRPC** is the high-speed internal baggage and crew rail running behind security where both ends are owned by the airport.

> [!pitfall]
> **Exposing raw gRPC to external partners or GraphQL between internal microservices.** Partners expect `curl`, JSON, and OpenAPI—forcing `.proto` toolchains and mTLS stalls onboarding for weeks, while putting GraphQL between internal services with fixed shapes adds resolver and cost-cap overhead for zero benefit.

---

## Component Anatomy & The Observability Gap

```mermaid
flowchart LR
    P["Partners"] -->|"REST/JSON"| GW["API Gateway"]
    M["Mobile / Web"] -->|"GraphQL"| BFF["BFF"]
    GW -->|"gRPC"| S["Orders / Inventory / Pricing / Users"]
    BFF -->|"gRPC"| S
```

| Vantage | Sees | Misses |
| :--- | :--- | :--- |
| Gateway REST metrics | Partner RPS, cache hit, 429s | Internal gRPC fan-out cost |
| GraphQL BFF | Operation cost, resolver time | Whether one field maps to 5 RPCs |
| gRPC mesh | Per-RPC p99, deadlines | Mobile user’s single RTT experience |

**Rule:** budget the **user-visible** path (cellular RTT + BFF) separately from internal RPC SLOs.

---

## Mathematical Model: One Product Page, Three Styles

### Worked example (PDF)

Mobile → GraphQL BFF over cellular ($RTT \approx 100\,\text{ms}$). BFF fans out **4 parallel gRPC** calls (product, price, stock, reviews) at $1$–$3\,\text{ms}$ each, deadline $200\,\text{ms}$. Partner nightly job: `GET /v1/products?updated_after=…` cached $60\,\text{s}$ at gateway.

$$T_{\text{mobile}} \approx RTT + \max_i(T_{\text{grpc},i}) + T_{\text{assemble}}$$

| Path | Latency sketch |
| :--- | :--- |
| 4 sequential REST from phone | $\sim 400\,\text{ms}$ network alone |
| 1 GraphQL + parallel gRPC | $\sim 100 + 3 + 5 \approx 108\,\text{ms}$ |
| Partner REST with 90% cache hit | Origin sees $0.1\times$ job QPS |

### Capacity mix

If gateway serves $10{,}000$ RPS total, $30\%$ REST partners, $50\%$ GraphQL, $20\%$ other:

| Style | RPS | Primary risk |
| :--- | :--- | :--- |
| REST | 3,000 | Cache miss storms |
| GraphQL | 5,000 | Query cost / N+1 |
| (internal gRPC) | $\gg$ client RPS | Deadline cascades |

---

## Metrics, Percentiles & Distributions

Compare styles on **user** $p_{95}$ and **dependency** $p_{99}$, not microbenchmarks alone. A “faster” gRPC that misses deadlines under fan-out loses to a slightly larger JSON REST with caching.

---

## Compounding Effects

$$P(\text{screen OK}) = P(\text{BFF OK}) \cdot \prod P(\text{RPC}_i \text{ OK within deadline})$$

Parallel gRPC helps latency but tightens the joint success probability—set deadlines and hedges accordingly.

---

## Numbers Every Backend Engineer Must Know

| Fact | Number | Use |
| :--- | :--- | :--- |
| Cellular RTT | $\sim 100\,\text{ms}$ | Collapse client hops |
| Intra-DC gRPC | $1$–$3\,\text{ms}$ | Fan-out freely |
| JSON vs protobuf | $2$–$5\times$ size | Internal QPS |
| CDN cache hit | $80$–$95\%$ | REST public reads |

---

## Protocol Deep Dive: Decision Flow

```mermaid
flowchart TD
    A[Who calls this API?] -->|External / default| R[REST + OpenAPI]
    A -->|Varied UIs| G[GraphQL BFF]
    A -->|High-QPS S2S| GR[gRPC + deadlines]
```

#### First-Party Mobile via GraphQL BFF

```mermaid
sequenceDiagram
    participant M as Mobile
    participant BFF as GraphQL BFF
    participant Svc as Orders / Inventory gRPC

    M->>BFF: ProductPage query (~100ms RTT)
    par
        BFF->>Svc: GetProduct (200ms)
        BFF->>Svc: CheckStock (200ms)
    end
    BFF-->>M: shaped JSON
```

#### Partner Traffic via REST Gateway

```mermaid
sequenceDiagram
    participant P as Partner
    participant GW as REST Gateway
    participant C as CDN / Cache

    P->>GW: GET /v1/products?updated_after=...
    GW->>C: check 60s cache
    C-->>GW: cached response
    GW-->>P: 200 OK
```

---

## Hierarchical Budgets

| Tier | Style | SLO focus |
| :--- | :--- | :--- |
| Public partners | REST | Cacheability, stable URLs, OpenAPI |
| First-party UI | GraphQL BFF | One RTT/screen, cost caps |
| Microservice mesh | gRPC | p99 ≪ deadline, stream health |

---

## Top Engineering Mitigation Techniques

1. Don’t declare one style “best.”
2. REST at the public edge by default.
3. GraphQL only where flexible aggregation pays for its complexity.
4. gRPC where you own both ends and QPS/latency matter.
5. Respect team skills—unfamiliar stacks are operational risk.
6. Observe each tier with style-appropriate metrics (cache hit vs cost points vs deadline exceeds).

---

## Production War Story: gRPC Public API for Partners

- **Severity:** SEV-2 (partner onboarding stall → revenue delay)
- **Impact:** 14 partners blocked 3 weeks waiting for language SDKs and mTLS setup

```mermaid
sequenceDiagram
    participant Partner as Partner Engineer
    participant Docs as gRPC Public Docs
    participant SRE as Platform Team

    Partner->>Docs: try curl / browser
    Docs-->>Partner: needs .proto + grpc toolchain
    Partner->>SRE: request Python/PHP/Ruby SDKs
    Note over SRE: build proxies + auth + regen stubs
    Note over Partner: switches to competitor REST API
```

### Fix

Expose versioned REST+OpenAPI externally; keep gRPC internal; optional gRPC-Web for first-party SPAs only.

---

## Multi-Language Production Implementation

Style router sketch: pick handler by caller class.

````carousel
```go
package apistyle

type CallerKind string

const (
	Partner  CallerKind = "partner"
	FirstPartyUI CallerKind = "ui"
	Internal CallerKind = "internal"
)

func ChooseStyle(k CallerKind) string {
	switch k {
	case Partner:
		return "REST"
	case FirstPartyUI:
		return "GraphQL-BFF"
	default:
		return "gRPC"
	}
}
```

<!-- slide -->

```typescript
export type CallerKind = "partner" | "ui" | "internal";

export function chooseStyle(kind: CallerKind): "REST" | "GraphQL-BFF" | "gRPC" {
  if (kind === "partner") return "REST";
  if (kind === "ui") return "GraphQL-BFF";
  return "gRPC";
}

export function mobilePageLatencyMs(rtt: number, grpcMs: number[]): number {
  return rtt + Math.max(...grpcMs, 0) + 5; // assemble
}
```

<!-- slide -->

```python
from enum import Enum


class CallerKind(str, Enum):
    PARTNER = "partner"
    UI = "ui"
    INTERNAL = "internal"


def choose_style(kind: CallerKind) -> str:
    return {
        CallerKind.PARTNER: "REST",
        CallerKind.UI: "GraphQL-BFF",
        CallerKind.INTERNAL: "gRPC",
    }[kind]


def mobile_page_latency_ms(rtt: float, grpc_ms: list[float]) -> float:
    return rtt + max(grpc_ms or [0.0]) + 5.0
```

<!-- slide -->

```csharp
public enum CallerKind { Partner, Ui, Internal }

public static class ApiStyleChooser
{
    public static string Choose(CallerKind kind) => kind switch
    {
        CallerKind.Partner => "REST",
        CallerKind.Ui => "GraphQL-BFF",
        _ => "gRPC"
    };

    public static double MobilePageLatencyMs(double rtt, IEnumerable<double> grpcMs)
        => rtt + grpcMs.DefaultIfEmpty(0).Max() + 5;
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "rtt=100; grpc=[2,3,1,2]; print('mobile~', rtt+max(grpc)+5, 'ms; sequential REST~', 4*rtt)"
```

---

## Common Mistakes to Avoid

- Declaring one style universally best.
- gRPC for unknown external partners.
- GraphQL between all microservices “for consistency.”
- Ignoring team familiarity.
- Skipping cost controls on public GraphQL.
- Forgetting CDN/`Vary` behavior when mixing versions/styles.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **BFF** | API tailored to one client family. |
| **OpenAPI** | REST contract description. |
| **Mesh** | Internal service-to-service network (often gRPC). |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. Which style for a public partner API, and why? [BASIC]</strong></summary>

REST—universal tooling, curl/Postman, cacheable, OpenAPI, easy gateway auth/rate limits.

</details>

<details>
<summary><strong>Q2. Compare REST, GraphQL, gRPC in one sentence each. [BASIC]</strong></summary>

REST: universal/cacheable but can over/under-fetch. GraphQL: exact data per screen, harder caching/cost risk. gRPC: fastest typed streaming, needs shared `.proto`, awkward in browsers.

</details>

<details>
<summary><strong>Q3. What is a BFF? [BASIC]</strong></summary>

Backend-for-frontend: an API layer shaped for a specific client (mobile/web) that aggregates downstream services.

</details>

<details>
<summary><strong>Q4. Name six comparison criteria. [BASIC]</strong></summary>

Performance/payload, caching, browser/tooling, coupling, streaming, team skills.

</details>

<details>
<summary><strong>Q5. Design APIs for partners + mobile + 30 microservices. [SCENARIO]</strong></summary>

Public REST via gateway; GraphQL BFF for mobile/web screens; gRPC with deadlines between services.

</details>

<details>
<summary><strong>Q6. Two services exchange 20k small msgs/s. Which style? [SCENARIO]</strong></summary>

gRPC—compact binary, multiplexing, typed stubs, deadlines, optional streaming.

</details>

<details>
<summary><strong>Q7. Nightly partner ETL vs interactive mobile page — same API? [SCENARIO]</strong></summary>

Usually no. ETL wants stable, cacheable REST list/export; mobile wants aggregated GraphQL/BFF. Share domain services underneath via gRPC.

</details>

<details>
<summary><strong>Q8. Startup with one web app and one DB — pick? [SCENARIO]</strong></summary>

Simple REST (or one BFF) is enough. GraphQL/gRPC complexity rarely pays until clients or services multiply.

</details>

<details>
<summary><strong>Q9. Why not GraphQL everywhere including between services? [TRICKY]</strong></summary>

Internal calls have fixed shapes; you still pay resolvers/parsing/cost limits. gRPC gives stricter contracts and lower latency.

</details>

<details>
<summary><strong>Q10. When can GraphQL be right for a public API? [TRICKY]</strong></summary>

When external devs build varied UIs over a rich graph (e.g. GitHub). Must enforce cost-based limits and node caps for untrusted queries.

</details>

<details>
<summary><strong>Q11. Is “we use gRPC so we’re modern” a good interview answer? [TRICKY]</strong></summary>

No—defend from the caller: latency, contract control, streaming needs, and edge constraints. Style without caller analysis is a red flag.

</details>

<details>
<summary><strong>Q12. How do you migrate a monolith REST API toward the three-tier model? [TRICKY]</strong></summary>

Keep external REST stable; introduce internal gRPC as you split services; add a GraphQL BFF for first-party apps without breaking partners. Strangle, don’t big-bang.

</details>

---

## Interview questions

> [!interview]
> **Why do most large production systems use REST, GraphQL, and gRPC together instead of standardizing on one?**  
> Each caller has different constraints: external partners need universal `curl`/OpenAPI compatibility and CDN caching (**REST**); first-party mobile/web apps need flexible screen aggregates in one cellular RTT (**GraphQL BFF**); internal services need low-latency binary contracts, streaming, and propagating deadlines (**gRPC**).

> [!interview]
> **An interviewer asks: "Should we expose gRPC directly as our public partner API?" How do you respond?**  
> No—unless partners specifically require high-throughput binary streaming and you can fund multi-language SDKs. External partners expect JSON, OpenAPI docs, `curl` debugging, and standard HTTP caching; public gRPC stalls onboarding. Expose REST+OpenAPI at the gateway and keep gRPC internal.

> [!interview]
> **How does a GraphQL BFF + parallel gRPC fan-out reduce mobile page latency?**  
> Instead of 4 sequential REST calls over a $100\,\text{ms}$ cellular RTT ($\sim 400\,\text{ms}$), the mobile app makes 1 GraphQL call ($1 \times \text{RTT}$) to the BFF, which fans out 4 parallel gRPC calls inside the datacenter ($1$–$3\,\text{ms}$ each), cutting network wait by $\sim 4\times$.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question REST vs GraphQL vs gRPC Quiz](/practice/quizzes/api-design-rest-vs-graphql-vs-grpc/).

<details>
<summary><strong>1. Which API style is the best default for an unknown third-party partner ecosystem?</strong></summary>

REST with JSON, OpenAPI documentation, and an API gateway—every language and HTTP client supports it out of the box, and `GET` responses cache naturally at CDNs.
</details>

<details>
<summary><strong>2. In the hybrid architecture, where does GraphQL typically sit?</strong></summary>

At the Backend-for-Frontend (BFF) tier for first-party mobile and web UIs, aggregating multiple internal gRPC services into one screen-shaped response.
</details>

<details>
<summary><strong>3. If a GraphQL BFF fans out 4 parallel gRPC calls (taking 2 ms, 3 ms, 1 ms, and 2 ms) over a 100 ms cellular RTT, what is the approximate mobile latency?</strong></summary>

$T_{\text{mobile}} \approx 100\,\text{ms} + \max(2, 3, 1, 2)\,\text{ms} + T_{\text{assemble}} \approx 103\,\text{ms} + T_{\text{assemble}}$.
</details>

<details>
<summary><strong>4. Why is GraphQL usually a poor fit for internal service-to-service communication?</strong></summary>

Internal services have fixed, well-known data shapes, so GraphQL's dynamic query parsing, resolver overhead, and cost-limit complexity pay no benefit compared to strict, fast gRPC contracts.
</details>

<details>
<summary><strong>5. Why is "we chose gRPC because it's modern" a red flag in a system design interview?</strong></summary>

Technology choice must be justified from the **caller's constraints** (latency, payload, caching, browser/partner support, team skills), not buzzwords.
</details>

<details>
<summary><strong>6. How should you migrate a legacy REST monolith toward the three-tier model without breaking existing partners?</strong></summary>

Strangle incrementally: keep the external REST API stable at the gateway, introduce internal gRPC as you extract microservices, and add a GraphQL BFF for first-party apps.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] REST vs GraphQL vs gRPC — Master Cheat Sheet
> ### 1. Start From the Caller
> - **Unknown partners / public edge:** **REST** + JSON + OpenAPI + API Gateway.
> - **First-party UIs with varied screens:** **GraphQL BFF** (with depth/cost caps).
> - **Internal high-volume microservices:** **gRPC** + `.proto` + HTTP/2 + deadlines.
>
> ### 2. The Three-Tier Production Architecture
> - `Partners` $\rightarrow$ `REST API Gateway` $\rightarrow$ `gRPC Mesh`
> - `Mobile / Web` $\rightarrow$ `GraphQL BFF` $\rightarrow$ `gRPC Mesh (Orders, Inventory, Pricing, Users)`
>
> ### 3. Mobile Latency Math
> - **GraphQL BFF + Parallel gRPC:** $T_{\text{mobile}} \approx \text{RTT}_{\text{cellular}} + \max_i(T_{\text{grpc},i}) + T_{\text{assemble}}$
> - **Comparison:** 4 sequential REST calls $\approx 4 \times \text{RTT}$ vs. 1 GraphQL BFF call $\approx 1 \times \text{RTT}$.
>
> ### 4. Decision Checklist
> - [ ] Justify choice from caller constraints, never dogma
> - [ ] Budget user-visible SLOs (RTT + BFF) separately from internal RPC SLOs
> - [ ] Keep gRPC internal (or gRPC-Web via Envoy for first-party SPAs)
> - [ ] Match observability to tier (cache hit % vs cost points vs deadline exceeds)

---

## Free PDF notes

[SD-C-004.pdf](/notes/system-design/SD-C-004.pdf)

---

## Sources

- Lessons SD-C-001…003 PDF notes (Backend Roadmap)
- [GitHub GraphQL API](https://docs.github.com/en/graphql) — public GraphQL case study

---

## Next

Next: [Lesson 05: API Resource Modeling & URI Design](../05-api-resource-modeling-uri-design/README.md).
