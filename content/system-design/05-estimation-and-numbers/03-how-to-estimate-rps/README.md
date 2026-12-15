# Lesson 03: How to Estimate RPS: DAU, Reads vs Writes & Peak Traffic

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 3 of 14** · Prerequisites: [Lesson 02: Latency Numbers](../02-latency-numbers-powers-of-two-every-engineer-should-know/README.md)

> [!sixty]
> 1. **Start from DAU, never MAU, for daily RPS.** $\mathrm{RPS}_{\mathrm{avg}} = \mathrm{DAU} \times \text{actions/day} \div 86{,}400$ ($\approx 10^5$); using MAU inflates daily traffic by up to $10\times$.
> 2. **Always split reads from writes.** Blended RPS hides the architecture: $11.6\text{k}$ reads/s calls for Redis/replicas, while $1.2\text{k}$ writes/s hits the primary or queue.
> 3. **Account for internal fan-out.** Edge RPS is only the front door; if one feed open triggers 4 service calls or one post fans out to 200 followers, internal RPS is $4\times$–$200\times$ higher.
> 4. **Distinguish DAU from concurrent users.** $100\text{ M}$ DAU does not mean $100\text{ M}$ simultaneous connections—concurrency is typically a small fraction of DAU.
> 5. **Multiply by a peak factor before sizing.** Apply a $2\times$–$3\times$ daily peak factor (and plan hybrid fan-out for celebrity skew) so your backend survives busy hours.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-003.pdf](/notes/system-design/SD-D-003.pdf)

## Roadmap

Turning product metrics into per-tier RPS is the foundation of every capacity plan. Getting the read/write split and fan-out multiplier right prevents under-sizing internal services by 10–100×.

After this lecture you will be able to:
- Convert DAU and actions/user/day into average and peak RPS using $86{,}400 \approx 10^5$.
- Separate read RPS from write RPS so caches, replicas, and primaries are sized independently.
- Calculate internal service and database fan-out amplification from a single user action.
- Handle celebrity write amplification using a hybrid fan-out-on-write / fan-out-on-read model.
- Distinguish DAU from simultaneous concurrent users when sizing connections and thread pools.

> [!key]
> RPS estimation turns DAU and per-user actions into separate read and write rates, multiplies by internal fan-out, and scales by a peak factor to size every backend tier accurately.

---

## Words You'll Meet Today

| Word | In Plain Words | Role |
| :--- | :--- | :--- |
| **RPS / QPS** | Requests/queries per second. | Sizing unit. |
| **Actions/user/day** | How often each DAU reads/writes. | Multiplier into daily volume. |
| **Read/write split** | Separate path estimates. | Cache vs primary. |
| **Fan-out** | Internal calls per user action. | Internal ≫ edge traffic. |
| **Peak factor** | Peak ÷ average. | Often 2–3× daily. |
| **Concurrent users** | Active at one moment. | Usually ≪ DAU. |

---

## Core Definition & Taxonomic Comparison

**RPS estimation** converts product metrics into load. **Not** a single blended number, not MAU-driven daily traffic, and not edge RPS alone when services fan out.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **DAU** vs **concurrent** | Distinct users/day vs simultaneous. | 100 M DAU may be <1 M concurrent. |
| **Edge RPS** vs **internal RPS** | Client hits vs service mesh. | 10k feed opens → 40k+ internal. |
| **Read RPS** vs **write RPS** | Replica/cache vs primary/queue. | 11.6k reads vs 1.2k writes. |
| **Fan-out on write** | Copy to many timelines at write. | 116 posts/s × 200 followers = 23k inserts/s. |

> [!model]
> **Door Count vs. Counter Questions:** Edge RPS at the API gateway is just how many people walk through the front door. If each visitor asks 4–6 backend services for data (fan-out), your internal mesh and database see $4\times$–$6\times$ the edge RPS.

> [!pitfall]
> **Using MAU for Daily Traffic & Fan-Out on Celebrity Accounts:** Dividing MAU by $86{,}400$ overestimates daily RPS by $\sim 10\times$ when DAU is 10% of MAU. Conversely, fanning out a write from a user with 50 M followers into 50 M timelines creates a massive write storm—use hybrid fan-out (merge celebrity posts at read time).

---

## Component Anatomy & The Observability Gap

```text
 Daily actions → ÷86,400 → avg RPS → split R/W → × fan-out → × peak factor → size each tier
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **API gateway RPS** | External | Per-service fan-out |
| **Service QPS** | That service | Downstream DB amplification |
| **DAU dashboard** | Users | Actions × fan-out |
| **DB QPS** | Queries | Whether from cache miss or write path |

---

## Mathematical Model & Worked Estimates

$$\mathrm{RPS}_{\mathrm{avg}} = \frac{\mathrm{DAU}\times A}{86{,}400}$$

**Feed:** $100\,\mathrm{M}\times 10 = 10^9$ reads/day → ~11,600 reads/s (shortcut $10^9/10^5=10{,}000$).

**Chat:** $50\,\mathrm{M}\times 20 = 10^9$ msgs/day → ~11,600 writes/s; peak $3\times$ → ~35,000/s.

**Photo feed:**

| Metric | Average | Peak ($3\times$) |
| :--- | ---: | ---: |
| Feed reads | ~5,800/s | ~17,400/s |
| New posts | ~116/s | ~350/s |
| Timeline inserts (×200) | ~23,000/s | ~70,000/s |

---

## Metrics, Percentiles & Distributions

| Percentile of day's seconds | Typical load vs average |
| :--- | :--- |
| $p_{50}$ second | Near or below average |
| Busy evening hour | ~2–3× average |
| Launch / celebrity | 10–100× (not in diurnal $p_{99}$) |

Use DAU for traffic; MAU overestimates daily RPS when engagement is low.

---

## Compounding Effects at Scale

$$\lambda_{\mathrm{svc}} = \lambda_{\mathrm{edge}} \times N_{\mathrm{calls}}$$

| Edge RPS | Calls/action | Internal RPS |
| ---: | ---: | ---: |
| 10,000 | 1 | 10,000 |
| 10,000 | 4 | 40,000 |
| 10,000 | 4×2 DB | 80,000 ops |

Celebrity exception: 50 M followers → hybrid fan-out on read.

---

## Numbers Every Backend Engineer Must Know

| Scenario | Order of magnitude |
| :--- | :--- |
| 500 peak RPS | Few servers + one DB |
| ~10k RPS | Real cluster + cache |
| ~100k RPS | Sharding / serious cache |
| Timeline inserts ≫ posts | Fan-out dominates design |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant U as User
    participant F as Feed API
    participant S as Backend Svcs
    U->>F: Open feed (1 external)
    F->>S: User svc (avatars)
    F->>S: Likes svc (counts)
    F->>S: Ads svc (sponsored)
    Note over U,S: 1 action → 4+ internal requests
```

---

## Hierarchical Budgets & Capacity Sizing

Size **each** service for its own peak, not site-wide average:

| Tier | Formula |
| :--- | :--- |
| Feed API | edge peak |
| User service | edge × 1 (if every open) × peak |
| Timeline store | posts × followers × peak |

---

## Top Engineering Mitigation Techniques

1. Split reads/writes. 2. Multiply by fan-out. 3. Apply peak factor. 4. Hybrid fan-out for celebrities. 5. Cross-check vs per-server capacity.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-1:** User-service CPU meltdown at 3× expected QPS after a feed redesign added avatar enrichment on every open without resizing.

```mermaid
sequenceDiagram
    participant Feed
    participant UserSvc
    Feed->>UserSvc: 4× previous QPS
    UserSvc-->>Feed: timeouts
```

**Fix:** cache profiles, batch gets, raise UserSvc capacity from fan-out math.

---

## Multi-Language Production Code Tabs

````carousel
```go
package rps

import "math"

func AvgRPS(dau, actions float64) float64 { return dau * actions / 86400 }
func PeakRPS(avg, factor float64) float64 { return avg * factor }
func FanOut(external float64, callsPerAction float64) float64 {
	return external * callsPerAction
}

func PhotoFeed() {
	dau, opens, postRate, followers, peak := 100e6, 5.0, 0.10, 200.0, 3.0
	reads := AvgRPS(dau, opens)
	posts := AvgRPS(dau, postRate)
	inserts := posts * followers
	_ = math.Ceil(reads * peak)
	_, _, _ = reads, posts, inserts
}
```

<!-- slide -->

```typescript
export const avgRps = (dau: number, actions: number) => (dau * actions) / 86_400;
export const peakRps = (avg: number, factor = 3) => avg * factor;

const dau = 100e6, opens = 5, postRate = 0.1, followers = 200, peak = 3;
const reads = avgRps(dau, opens);
const posts = avgRps(dau, postRate);
const inserts = posts * followers;
console.log({ reads: Math.round(reads), peakReads: Math.round(reads * peak), posts: Math.round(posts), inserts: Math.round(inserts) });
```

<!-- slide -->

```python
dau, opens, post_rate, followers, peak = 100e6, 5, 0.10, 200, 3
reads = dau * opens / 86_400
posts = dau * post_rate / 86_400
inserts = posts * followers
print(round(reads), round(reads * peak), round(posts), round(inserts))
# 5787 17361 116 23148
```

<!-- slide -->

```csharp
public static class RpsEstimate
{
    public static double Avg(double dau, double actions) => dau * actions / 86_400;
    public static double Peak(double avg, double factor = 3) => avg * factor;
    public static double FanOut(double external, double calls) => external * calls;
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "dau,opens,post_rate,followers,peak=100e6,5,0.10,200,3; r=dau*opens/86400; p=dau*post_rate/86400; print(round(r), round(r*peak), round(p), round(p*followers))"
```

---

## Common Mistakes to Avoid

- One total RPS without R/W split.
- Forgetting fan-out on internal services.
- Sizing for average only.
- Using MAU for daily RPS.
- Exact long division instead of $10^5$.
- Ignoring celebrity skew on fan-out.
- Confusing DAU with concurrency.
- Not sanity-checking against known per-server capacity.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **RPS** | Requests per second. |
| **Fan-out** | Internal calls (or copies) per user action. |
| **Peak factor** | Peak ÷ average load. |
| **Hybrid fan-out** | Fan-out on write for normals; on read for celebrities. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How do you estimate requests per second? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
DAU × actions/day ÷ 86,400 (or $10^5$). Split R/W, multiply by fan-out, apply peak factor.

</details>

<details>
<summary><strong>Q2. Why split reads from writes? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Different subsystems: caches/replicas vs primary/queues. 11.6k reads and 1.2k writes need different designs.

</details>

<details>
<summary><strong>Q3. How wrong is dividing by 100,000 instead of 86,400? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
~14% low. Fine for order-of-magnitude.

</details>

<details>
<summary><strong>Q4. What is the difference between DAU and concurrent users? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
DAU = distinct users/day; concurrency = simultaneous actives, usually a small fraction of DAU.

</details>

<details>
<summary><strong>Q5. 50 M DAU, 20 messages/day each. Estimate RPS. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
1 B/day → ~11,600/s avg (~10k with $10^5$). At 3× peak ≈ 35k writes/s.

</details>

<details>
<summary><strong>Q6. 100 M DAU open feed 10×/day; each open calls 4 services. User service traffic? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
~11,600/s avg to user service if called once per open; ~35k/s at 3× peak.

</details>

<details>
<summary><strong>Q7. Estimate says 500 RPS at peak. What does that tell you? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
A couple of ordinary servers + single DB can handle it—no sharding yet.

</details>

<details>
<summary><strong>Q8. Each page view triggers 6 backend calls. Does estimate change? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Yes—backend RPS is 6× page-view rate.

</details>

<details>
<summary><strong>Q9. Why is internal traffic often larger than external? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Fan-out: one action → many services/queries.

</details>

<details>
<summary><strong>Q10. DAU 10 M but MAU 100 M. Which for RPS? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
DAU for traffic; MAU for storage/growth. Using MAU overestimates daily traffic ~10×.

</details>

<details>
<summary><strong>Q11. Why is fan-out the most dangerous multiplier? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
One write expands to followers-many writes; skew makes it uneven.

</details>

<details>
<summary><strong>Q12. How do you handle a user with 50 M followers? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Don't fan-out on write; store once and merge at read (hybrid).

</details>

---

## Interview questions

> [!interview]
> **Why must you split Read RPS and Write RPS instead of quoting one blended RPS number?**  
> Reads and writes hit completely different subsystems: $11.6\text{k}$ reads/s can be absorbed by a CDN, Redis cache, and read replicas, whereas $1.2\text{k}$ writes/s must hit the primary database, write-ahead log, or an async queue.

> [!interview]
> **A product has 10 M DAU and 100 M MAU. Which number do you use for RPS estimation, and why?**  
> Use DAU ($10\text{ M}$) for daily request volume, and MAU ($100\text{ M}$) for account storage and long-term growth. Using MAU for daily RPS overestimates traffic by $10\times$.

> [!interview]
> **How do you prevent a celebrity with 50 M followers from melting your timeline write pipeline?**  
> Switch to a hybrid fan-out model: fan-out on write for normal users (e.g., $\le 200$ followers), and for celebrities, write the post once and merge it into followers' feeds at read time.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question How to Estimate RPS Quiz](/practice/quizzes/est-how-to-estimate-rps/).

<details>
<summary><strong>1. What is the difference between DAU and concurrent users?</strong></summary>

DAU is the number of distinct users active over an entire 24-hour day; concurrent users are those actively connected at the exact same second—typically a small fraction of DAU.
</details>

<details>
<summary><strong>2. 50 M DAU send 20 messages/day each. What is the average and 3x peak write RPS?</strong></summary>

`50M × 20 = 1B messages/day` → `~11,600 writes/s` average (`~10k` with `10^5`), and `~35,000 writes/s` at 3× peak.
</details>

<details>
<summary><strong>3. How much error does dividing by 100,000 instead of 86,400 introduce?</strong></summary>

About `14%` low—completely acceptable for order-of-magnitude architectural sizing.
</details>

<details>
<summary><strong>4. If 10,000 feed opens/s each call 4 backend services, what is the internal RPS?</strong></summary>

`10,000 × 4 = 40,000 internal RPS` across the service mesh.
</details>

<details>
<summary><strong>5. Your peak estimate comes out to 500 RPS. What architecture does that imply?</strong></summary>

A couple of ordinary application servers and a single primary database (plus a replica for HA) can handle 500 RPS easily—no sharding needed yet.
</details>

<details>
<summary><strong>6. Why is fan-out-on-write dangerous when follower counts are heavily skewed?</strong></summary>

A single post from a 50M-follower account triggers 50M timeline inserts, causing severe write amplification and queue lag unless celebrities are merged on read.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] How to Estimate RPS — Master Cheat Sheet
> ### 1. Core Formula
> - `RPS_avg = DAU × actions/user/day / 86,400` ($\approx / 10^5$)
> - `RPS_peak = RPS_avg × peak_factor` (typically $2\times$–$3\times$ daily)
> - `Internal_RPS = Edge_RPS × fan_out`
>
> ### 2. Key Distinctions
> - **DAU vs MAU:** DAU drives daily RPS; MAU drives stored accounts.
> - **DAU vs Concurrent:** Simultaneous users $\ll$ DAU.
> - **Read vs Write:** Cache/replicas absorb reads; primary/queues absorb writes.
> - **Skew:** Hybrid fan-out prevents celebrity write storms.
>
> ### 3. Estimation Checklist
> - [ ] Use DAU (not MAU) for traffic
> - [ ] Split read RPS and write RPS
> - [ ] Multiply by internal fan-out and peak factor
> - [ ] Size each tier (edge, service, cache, DB) separately

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-003.pdf](/notes/system-design/SD-D-003.pdf).

---

## Sources

- Alex Xu — news feed chapter.
- Twitter engineering — Timelines at scale.
- [SD-D-003.pdf](/notes/system-design/SD-D-003.pdf).

---

## Next

Next comes [Lesson 04: Peak vs Average Traffic](../04-peak-vs-average-traffic/README.md). See [the track overview](../README.md) for the whole series.
