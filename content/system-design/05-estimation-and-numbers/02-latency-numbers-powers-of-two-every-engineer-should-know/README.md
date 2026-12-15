# Lesson 02: Latency Numbers & Powers of Two Every Engineer Should Know

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 2 of 14** · Prerequisites: [Lesson 01: Back-of-the-Envelope Estimation](../01-back-of-the-envelope-estimation/README.md)

> [!sixty]
> 1. **Memorize powers of two from KB to PB.** $2^{10}\approx 1\text{ KB}$, $2^{20}\approx 1\text{ MB}$, $2^{30}\approx 1\text{ GB}$, $2^{40}\approx 1\text{ TB}$, $2^{50}\approx 1\text{ PB}$ let you size rows, RAM, and disks instantly.
> 2. **Use $86{,}400 \approx 10^5$ seconds/day.** This turns $1\text{ M/day}$ into $\sim 12\text{ RPS}$, $100\text{ M/day}$ into $\sim 1{,}200\text{ RPS}$, and $1\text{ B/day}$ into $\sim 12{,}000\text{ RPS}$.
> 3. **Think in log-scale rungs on the latency ladder.** L1 ($\sim 1\text{ ns}$) $\to$ RAM ($\sim 100\text{ ns}$) $\to$ SSD ($\sim 100\text{ }\mu\text{s}$) $\to$ Same-DC RTT ($\sim 0.5\text{ ms}$) $\to$ HDD seek ($\sim 10\text{ ms}$) $\to$ WAN ($\sim 150\text{ ms}$).
> 4. **Redis over the network is still fast.** Same-DC RTT ($\sim 0.5\text{ ms}$) plus RAM lookup is $\sim 20\times$ faster than a single HDD seek ($\sim 10\text{ ms}$).
> 5. **Watch your units: bytes vs bits and sequential vs random.** Bandwidth is in bits/s ($8\times$ smaller than bytes/s), and 256 random HDD seeks cost $>2.5\text{ s}$ while a sequential 1 MB read costs $\sim 10\text{ ms}$.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-002.pdf](/notes/system-design/SD-D-002.pdf)

## Roadmap

Every architecture decision—from adding Redis to colocating services in one region—boils down to counting round trips and knowing which rung of the latency ladder they hit.

After this lecture you will be able to:
- Convert powers of two ($2^{10}$ through $2^{50}$) into human-readable storage sizes without a calculator.
- Recall the six key latency rungs from L1 cache ($\sim 1\text{ ns}$) to cross-continent WAN ($\sim 150\text{ ms}$).
- Explain why a network hop to Redis ($\sim 0.5\text{ ms}$) beats a disk-touching query, while 20 sequential cross-region RPCs blow a 1-second budget.
- Distinguish MB/s (bytes) from Mb/s (bits) when converting payload sizes into network bandwidth.
- Choose sequential/batched I/O over random seeks when designing storage engines and logs.

> [!key]
> Latency numbers and powers of two give you an order-of-magnitude ruler for storage, RAM, disk, and network round trips so you can spot impossible SLAs and pick the right tier immediately.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **$2^{10}$ / KB** | ~1 thousand bytes. | Unit for small rows and packets. |
| **$2^{30}$ / GB** | ~1 billion bytes. | RAM and SSD capacities. |
| **ns / µs / ms** | $10^{-9}$ / $10^{-6}$ / $10^{-3}$ s. | Mixing units is a common interview fail. |
| **RTT** | Round-trip time. | Floor on every remote call. |
| **Seek** | Moving a disk head. | ~10 ms — kills random IOPS on HDD. |
| **Sequential read** | Reading adjacent data. | One seek, then fast stream. |
| **Same-DC RTT** | ~0.5 ms. | Why Redis over the network is still fast. |
| **WAN RTT** | ~80–150 ms. | Speed-of-light floor between continents. |

---

## Core Definition & Taxonomic Comparison

**Latency numbers** are order-of-magnitude anchors, not datasheet precision. Hardware varies $2$–$3\times$, but **gaps between rungs stay huge**. **What they are not:** exact SLOs, reasons to avoid all network calls, or permission to chain 20 cross-region RPCs.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **L1 (~1 ns)** vs **RAM (~100 ns)** | On-chip vs main memory. | Hot loops stay in cache; pointer chasing pays 100×. |
| **SSD (~100 µs)** vs **HDD seek (~10 ms)** | Flash random vs mechanical. | HDD ≈ 100 IOPS; SSD tens of thousands. |
| **Same-DC RTT (~0.5 ms)** vs **WAN (~150 ms)** | Intra-DC vs continents. | Redis OK; sync US↔EU chatty APIs not OK. |
| **MB (bytes)** vs **Mb (bits)** | $8\times$ difference. | 10 MB/s ≈ 80 Mbit/s. |

**Business impact.** Wrong rung → wrong design: treating Redis as “slow network” when it beats disk, or promising 50 ms $p_{99}$ for a multi-region sync path.

> [!model]
> **The House-to-Continent Analogy:** Think of L1 cache ($\sim 1\text{ ns}$) as reaching into your pocket, RAM ($\sim 100\text{ ns}$) as grabbing a book from your desk, SSD ($\sim 100\text{ }\mu\text{s}$) as walking to the corner store, same-DC RTT ($\sim 0.5\text{ ms}$) as biking across town, HDD seek ($\sim 10\text{ ms}$) as driving to another city, and WAN ($\sim 150\text{ ms}$) as flying across an ocean.

> [!pitfall]
> **Confusing MB/s with Mb/s (8× Error) and Chatty Cross-Region Loops:** Network interfaces are rated in megabits/gigabits per second (`Mb/s`, `Gb/s`), while payloads are measured in megabytes (`MB`). Likewise, 10 sequential calls across an ocean ($10 \times 150\text{ ms} = 1.5\text{ s}$) cannot be fixed by faster CPUs—only by batching, caching, or colocation.

---

## Component Anatomy & The Observability Gap

### The latency ladder

```text
 L1 cache ~1 ns ── RAM ~100 ns ── SSD ~100 µs ── same-DC RTT ~0.5 ms ── HDD seek ~10 ms ── WAN ~150 ms
 |← ns →|         |← ns →|        |← µs →|         |← ms →|              |← ms →|            |← 100ms →|
 log scale: each major tick is ~1,000× the one before
```

### The Observability Gap

| Vantage Point | What It Captures | What It Hides |
| :--- | :--- | :--- |
| **Client RUM** | End-to-end including WAN DNS/TLS. | Whether 800 ms was geography or a lock. |
| **Service span** | Handler time. | Client queueing and retries. |
| **DB `pg_stat` / IOPS** | Disk vs buffer hits. | Cross-AZ replication lag. |
| **Synthetic probe same AZ** | Happy-path RTT. | Real user continents. |

**Operational rule:** annotate traces with region pairs; a “slow API” is often four sequential 100 ms RTTs.

---

## Mathematical Model & Worked Estimates

### Powers of two

$$2^{10}\approx 10^3\ (\mathrm{KB}),\ 2^{20}\approx 10^6\ (\mathrm{MB}),\ 2^{30}\approx 10^9\ (\mathrm{GB}),\ 2^{40}\approx 10^{12}\ (\mathrm{TB}),\ 2^{50}\approx 10^{15}\ (\mathrm{PB})$$

### Day → RPS

$$\mathrm{RPS} \approx \frac{N_{\mathrm{day}}}{10^5}\quad(\text{exact: }/\,86{,}400;\ \sim 14\%\ \text{low is fine})$$

### Relative cost

$$\frac{\text{HDD seek}}{\text{RAM read}} \approx \frac{10\,\mathrm{ms}}{100\,\mathrm{ns}} = 10^5$$

### Worked: 100 M requests/day @ 10 KB

- Average RPS: $100\,\mathrm{M}/10^5 \approx 1{,}000$/s (exact ~1,157).
- Peak $2$–$3\times$: a few thousand/s.
- Bandwidth: $1{,}000 \times 10\,\mathrm{KB} = 10\,\mathrm{MB/s} \approx 80\,\mathrm{Mbit/s}$.

### Worked: 200 ms budget, 10 sequential calls

| Placement | Cost |
| :--- | :--- |
| Same DC ($0.5\,\mathrm{ms}$ each) | $5\,\mathrm{ms}$ — invisible |
| Cross-region ($150\,\mathrm{ms}$) | $1{,}500\,\mathrm{ms}$ — broken |
| Batch / parallel / cache | ~$150\,\mathrm{ms}$ or µs |

---

## Metrics, Percentiles & Distributions

| Percentile | Who | Latency implication |
| :--- | :--- | :--- |
| $p_{50}$ | Typical user near origin | Dominated by service + DB buffer hits |
| $p_{95}$ | Distant metro / busy hour | One extra RTT shows up |
| $p_{99}$ | Far region / cold path | WAN + TLS cold start |
| $p_{99.9}$ | Packet loss / retries | Tail compounding |

**Averages lie.** Nine calls at $40\,\mathrm{ms}$, one cross-region at $2{,}000\,\mathrm{ms}$ → mean ~$236\,\mathrm{ms}$ while only $p_{99}$ exposes the geography bug.

---

## Compounding Effects at Scale

$$T_{\mathrm{seq}} = \sum_i \mathrm{RTT}_i,\qquad T_{\mathrm{par}} \approx \max_i \mathrm{RTT}_i$$

| Sequential WAN calls $N$ | $N \times 150\,\mathrm{ms}$ |
| ---: | ---: |
| 1 | 150 ms |
| 5 | 750 ms |
| 10 | 1,500 ms |
| 20 | 3,000 ms |

Batching or parallelizing collapses this to ~one RTT plus compute.

---

## Numbers Every Backend Engineer Must Know

| Operation | Typical latency | If RAM read = 1 s |
| :--- | :--- | :--- |
| L1 cache | ~1 ns | 0.01 s |
| Main memory | ~100 ns | 1 s |
| SSD random | ~100 µs | ~17 min |
| Same-DC RTT | ~0.5 ms | ~1.4 h |
| HDD seek | ~10 ms | >1 day |
| CA↔EU RTT | ~150 ms | ~17 days |

| Time constant | Value |
| :--- | :--- |
| 1 day | 86,400 s ≈ $10^5$ |
| 1 month | ~2.5 M s |
| 1 year | ~30 M s |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant C as Client (EU)
    participant A as API (US-East)
    participant S as Redis / DB (US)
    C->>A: Request (RTT ~90ms)
    A->>S: GET Redis (~0.5ms)
    S-->>A: miss
    A->>S: SELECT DB (~1-5ms SSD)
    S-->>A: row → SET Redis
    A-->>C: Response (~90ms)
    Note over C,S: Cross-ocean dominates · Redis ≪ HDD
```

Cold connection = DNS + TCP + TLS (+ HTTP/2 setup) = **multiple RTTs** before the first byte. Keep-Alive / HTTP/2 reuse amortizes that—WAN RTT remains.

---

## Hierarchical Budgets & Capacity Sizing

| Budget (200 ms page) | Allocation | Notes |
| :--- | :--- | :--- |
| Client ↔ edge | 40 ms | CDN / geo |
| Service logic | 30 ms | CPU |
| Cache | 5 ms | same-DC |
| DB | 40 ms | SSD path |
| Headroom | 85 ms | retries, GC |

**Derived timeout:** if one dependency may be cross-region, either forbid it on the critical path or budget ≥150 ms for that hop alone.

---

## Top Engineering Mitigation Techniques

1. **Memorize the ladder** — ns / µs / ms / 100 ms.
2. **Batch and parallelize** — collapse sequential RTTs.
3. **Cache hot data in RAM** — avoid disk and remote DB.
4. **Colocate** — put data next to compute / user.
5. **Avoid chatty cross-region sync** — speed of light is not negotiable.

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** SEV-1 “product page 3 s $p_{99}$” after expanding to EU users while DB stayed in `us-east-1`.

**What Happened:** Handler issued 12 sequential catalog lookups to the US primary.

```mermaid
sequenceDiagram
    participant U as EU user
    participant API as EU API
    participant DB as US DB
    loop 12 times
      U->>API: page
      API->>DB: GET item (150ms RTT)
      DB-->>API: row
    end
    Note over U,DB: 12 × 150ms = 1.8s before HTML
```

**RCA:** Geography × sequential fan-out. **Fix:** (1) regional read replicas / cache, (2) batch `IN (...)` query, (3) parallelize remaining lookups, (4) CDN for static fragments.

---

## Multi-Language Production Code Tabs

````carousel
```go
package latency

import "fmt"

var Powers = map[string]float64{
	"KB": 1 << 10, "MB": 1 << 20, "GB": 1 << 30, "TB": 1 << 40, "PB": 1 << 50,
}

func DayToRPS(perDay float64) float64 { return perDay / 1e5 } // quick
func ExactRPS(perDay float64) float64 { return perDay / 86400 }

func SequentialBudget(rttMs float64, n int) float64 { return rttMs * float64(n) }

func Demo() {
	fmt.Println(ExactRPS(1e8), DayToRPS(1e8))           // ~1157, 1000
	fmt.Println(SequentialBudget(150, 10), "ms cross-region") // 1500
}
```

<!-- slide -->

```typescript
export const POWERS = { KB: 2 ** 10, MB: 2 ** 20, GB: 2 ** 30, TB: 2 ** 40, PB: 2 ** 50 };

export const rpsQuick = (perDay: number) => perDay / 1e5;
export const rpsExact = (perDay: number) => perDay / 86_400;
export const sequentialMs = (rttMs: number, n: number) => rttMs * n;

console.log(rpsExact(1e8), sequentialMs(150, 10)); // ~1157, 1500
```

<!-- slide -->

```python
POWERS = {"KB": 2**10, "MB": 2**20, "GB": 2**30, "TB": 2**40, "PB": 2**50}

def rps_quick(per_day: float) -> float:
    return per_day / 1e5

def rps_exact(per_day: float) -> float:
    return per_day / 86_400

rtt_local, rtt_far, n = 0.5, 150, 10  # ms
print(n * rtt_local, "ms same DC")
print(n * rtt_far, "ms cross region")
print(rtt_far, "ms if batched/parallel")
```

<!-- slide -->

```csharp
public static class LatencyNumbers
{
    public static double RpsQuick(double perDay) => perDay / 1e5;
    public static double RpsExact(double perDay) => perDay / 86_400;
    public static double SequentialMs(double rttMs, int n) => rttMs * n;
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "print(1e8/1e5, 1e8/86400); print(10*0.5, 10*150); print(10e-3/100e-9)"
# 1000.0 1157... | 5.0 1500 | 100000.0 (HDD seek / RAM)
```

---

## Common Mistakes to Avoid

- Mixing ms vs µs vs ns, or MB (bytes) vs Mb (bits).
- Dividing by 86,400 with a calculator instead of using $10^5$.
- Calling every network hop “slow” — same-DC RTT beats HDD seek.
- Chaining cross-region calls in one request.
- Ignoring sequential vs random I/O on spinning disks.
- Treating latency numbers as exact SLOs instead of orders of magnitude.
- Forgetting cold-connection RTTs (DNS+TLS).
- Optimizing code path while the budget is spent on geography.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Order of magnitude** | Nearest power-of-ten comparison (10 ms vs 100 ms). |
| **RTT** | Time for a message to go and return. |
| **Seek** | Positioning a disk head before transfer. |
| **Same-AZ / cross-AZ** | ~0.5 ms vs ~1–2 ms typical RTTs. |
| **IOPS** | Random I/O operations per second. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How many seconds are in a day? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
86,400. Round to $10^5$ for quick math → 1 M/day ≈ 10/s (precisely ~12).

</details>

<details>
<summary><strong>Q2. How much slower is a disk seek than a memory read? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
~10 ms vs ~100 ns ≈ 100,000×. If memory were 1 s, a seek would take more than a day.

</details>

<details>
<summary><strong>Q3. What is $2^{30}$ bytes, roughly? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
About a billion bytes — a gigabyte. $2^{10}$≈KB, $2^{20}$≈MB, $2^{40}$≈TB.

</details>

<details>
<summary><strong>Q4. Roughly how much faster is RAM than SSD for random access? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
About 1,000× (100 ns vs 100 µs).

</details>

<details>
<summary><strong>Q5. 100 M requests/day, 10 KB each. Estimate RPS and bandwidth. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
~1,000 RPS average (few thousand at peak). 1,000×10 KB = 10 MB/s ≈ 80 Mbit/s average; size for peak.

</details>

<details>
<summary><strong>Q6. Service in Virginia calls DB in Frankfurt four times per request. Problem? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Each Atlantic RTT ~80–100 ms → 320–400 ms before work. Colocate, batch, or cache.

</details>

<details>
<summary><strong>Q7. Why is Redis over the network still fast? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Same-DC RTT ~0.5 ms and Redis serves RAM — ~20× faster than one HDD seek and usually faster than a disk-touching DB query.

</details>

<details>
<summary><strong>Q8. Page makes 20 sequential cross-region calls and takes 3 s. What do you do? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
20×150 ms explains it. Parallelize/batch, cache, or colocate data with compute.

</details>

<details>
<summary><strong>Q9. Is same-DC RTT faster than an SSD random read? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No. SSD ~100 µs; DC RTT ~500 µs — SSD ~5× faster. Both ≪ HDD seek or WAN.

</details>

<details>
<summary><strong>Q10. Why do sequential reads matter so much on spinning disk? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Each seek ~10 ms. 1 MB sequential ≈ one seek; 256 random 4 KB blocks ≈ 2.5+ s. Prefer logs and large pages.

</details>

<details>
<summary><strong>Q11. Why does the speed of light matter? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Sets a floor: ~70 ms one-way US coasts. Sync cross-region can never be “fast.”

</details>

<details>
<summary><strong>Q12. Is sequential disk always slower than random RAM access? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No — sequential disk throughput is high; large scans can beat scattered memory-miss patterns. Access pattern matters.

</details>

---

## Interview questions

> [!interview]
> **Why is Redis over a network hop still much faster than querying a disk-backed database?**  
> Same-datacenter network RTT is only $\sim 0.5\text{ ms}$ and Redis reads from RAM ($\sim 100\text{ ns}$). Even a single spinning-disk seek is $\sim 10\text{ ms}$ ($20\times$ slower), and complex SQL queries often incur multiple page reads and lock waits.

> [!interview]
> **A service in Virginia makes 4 sequential synchronous calls to a database in Frankfurt per request. What happens?**  
> Each transatlantic RTT is $\sim 80\text{–}100\text{ ms}$, so 4 sequential calls add $320\text{–}400\text{ ms}$ of pure speed-of-light delay before any query work runs. You must colocate compute with data, batch calls, or serve reads from a local replica/cache.

> [!interview]
> **Why do sequential disk reads outperform random reads by orders of magnitude?**  
> On HDDs, every random read pays a $\sim 10\text{ ms}$ mechanical seek; 256 random 4 KB reads take $>2.5\text{ s}$, whereas a 1 MB sequential read pays one seek and streams at high throughput. Even on SSDs, sequential/batched I/O amortizes controller and syscall overhead.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Latency Numbers & Powers of Two Quiz](/practice/quizzes/est-latency-numbers-powers-of-two/).

<details>
<summary><strong>1. Roughly how many bytes are in 2^30 and 2^40?</strong></summary>

`2^30 ≈ 1 billion bytes (1 GB)` and `2^40 ≈ 1 trillion bytes (1 TB)`.
</details>

<details>
<summary><strong>2. Put these in order from fastest to slowest: Same-DC RTT, RAM, WAN RTT, SSD random read, HDD seek.</strong></summary>

`RAM (~100 ns)` → `SSD random read (~100 µs)` → `Same-DC RTT (~0.5 ms)` → `HDD seek (~10 ms)` → `WAN RTT (~150 ms)`.
</details>

<details>
<summary><strong>3. If an API sends 10 MB/s of payload data, how many megabits per second (Mb/s) of network bandwidth is that?</strong></summary>

`10 MB/s × 8 = 80 Mb/s` (plus minor protocol framing overhead).
</details>

<details>
<summary><strong>4. Why does the speed of light set a hard floor on multi-region synchronous consensus?</strong></summary>

A cross-continent or cross-ocean round trip takes ~70–150 ms in fiber; no CPU or code optimization can beat physics, so synchronous cross-region writes always pay that latency floor.
</details>

<details>
<summary><strong>5. Using powers of ten, what is 100 million requests per day in average RPS?</strong></summary>

`10^8 / 86,400 ≈ 1,157 RPS` (or `~1,000 RPS` using the `10^5` shortcut).
</details>

<details>
<summary><strong>6. Is an SSD random read (~100 µs) faster or slower than a same-datacenter network RTT (~0.5 ms)?</strong></summary>

Faster—`100 µs` is ~5× faster than `500 µs` (0.5 ms), though both are vastly faster than an HDD seek (`10 ms`) or WAN RTT (`150 ms`).
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Latency Numbers & Powers of Two — Master Cheat Sheet
> ### 1. Powers of Two & Time Constants
> - `2^10 ≈ 1 KB` · `2^20 ≈ 1 MB` · `2^30 ≈ 1 GB` · `2^40 ≈ 1 TB` · `2^50 ≈ 1 PB`
> - **Day:** `86,400 ≈ 10^5 s` · **Month:** `~2.5 × 10^6 s` · **Year:** `~3 × 10^7 s`
> - **RPS Anchors:** `1M/day ≈ 12/s` · `100M/day ≈ 1.2k/s` · `1B/day ≈ 12k/s`
>
> ### 2. The Latency Ladder
> - **L1 Cache:** `~1 ns` | **RAM:** `~100 ns`
> - **SSD Random:** `~100 µs` | **Same-DC RTT:** `~0.5 ms`
> - **HDD Seek:** `~10 ms` | **WAN (Cross-Continent):** `~150 ms`
>
> ### 3. Design Rules Checklist
> - [ ] Count round trips and check which rung each hop hits
> - [ ] Convert `MB/s` to `Mb/s` (`× 8`) before comparing to NIC limits
> - [ ] Parallelize, batch, or colocate instead of chaining cross-WAN RPCs
> - [ ] Prefer sequential/append-only I/O over random disk seeks

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-002.pdf](/notes/system-design/SD-D-002.pdf).

---

## Sources

- Colin Scott — Latency Numbers Every Programmer Should Know.
- Jeff Dean — Software Engineering Advice from Building Large-Scale Distributed Systems.
- [SD-D-002.pdf](/notes/system-design/SD-D-002.pdf).

---

## Next

Next comes [Lesson 03: How to Estimate RPS](../03-how-to-estimate-rps/README.md). See [the track overview](../README.md) for the whole series.
