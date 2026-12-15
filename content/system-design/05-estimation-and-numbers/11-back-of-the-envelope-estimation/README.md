# Lesson 11: Back-of-the-Envelope Estimation: Full URL Shortener Drill

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 11 of 14** · Prerequisites: [Lesson 10: Growth Projections](../10-growth-projections/README.md) (Lessons 01–10 combined)

> [!sixty]
> 1. **Run the drill in a fixed 5-step order.** `Assume → Traffic → Storage → Bandwidth/Cache → Servers` keeps you fast and structured under 5-minute interview pressure.
> 2. **Write the assumptions table on the board.** State `100 M links/day`, `100:1` read:write, `500 B` record, `5-year` retention, and `3×` peak so the interviewer can adjust any input.
> 3. **Derive the URL shortener numbers cleanly.** `~1k writes/s` (`~100k reads/s` avg; `~3k / 300k` peak), `~90 TB` raw (`~270 TB` at `RF=3`), `~1.2 Gbps` egress, `~20 GB` hot Redis cache, and `~100` servers.
> 4. **Round hard at every step.** Report `~1k writes/s`, never `1,157.41 writes/s`—if an input changes by `10×`, every derived number scales `10×` cleanly.
> 5. **Tie every number to a box on your diagram.** `~270 TB` implies a partitioned KV store; `~300k peak reads/s` and `~20 GB` hot set imply a small Redis cluster in front of the DB.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-011.pdf](/notes/system-design/SD-D-011.pdf)

## Roadmap

This capstone estimation drill combines every formula from Lessons 01–10 into a single, repeatable 5-minute whiteboard walkthrough for a classic URL shortener.

After this lecture you will be able to:
- Execute the 5-step `Assume → Traffic → Storage → Bandwidth/Cache → Servers` drill in under five minutes.
- Derive read/write RPS, 5-year replicated storage, egress Gbps, hot cache size, and server count for a URL shortener.
- Sanity-check server and storage numbers against realistic hardware limits before drawing your architecture.
- Scale derived numbers smoothly on the fly if the interviewer changes DAU, peak factor, or retention.
- Translate each numerical output directly into concrete architectural choices (partitioned KV, Redis, multi-AZ fleet).

> [!key]
> A complete back-of-the-envelope drill follows a fixed 5-step sequence—Assume, Traffic, Storage, Bandwidth/Cache, Servers—rounding hard and translating every number into a concrete architectural decision.

---

## Words You'll Meet Today

| Word | Role in the drill |
| :--- | :--- |
| **Assumptions table** | Shared inputs on the board. |
| **Quick ÷10^5** | Day → RPS. |
| **Design implication** | Shard / cache / N servers. |
| **Sanity check** | Does the number imply absurd hardware? |

---

## Core Definition & Taxonomic Comparison

This lesson **integrates** prior ones into one whiteboard pass. **Not** a new formula—it's choreography under time pressure.

```mermaid
flowchart TD
    A["1. Assume: 100M/d, 100:1, 5y"] --> B["2. Traffic: 1k W / 100k R (3x)"]
    B --> C["3. Storage: 90 -> 270 TB @3x"]
    C --> D["4. BW/Cache: 1.2 Gbps, 20 GB"]
    D --> E["5. Servers: 100 @60% cap"]

    style A fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    style B fill:#dcfce7,stroke:#16a34a,color:#14532d
    style C fill:#fef9c3,stroke:#ca8a04,color:#713f12
    style D fill:#fae8ff,stroke:#c026d3,color:#701a75
    style E fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

| Step | Outputs | Design implication |
| :--- | :--- | :--- |
| Assume | 100 M links/day, 100:1, 5y, 500 B, 3× peak | Writable inputs |
| Traffic | ~1k W / ~100k R; peak 3k / 300k | Cache-first + shard writes |
| Storage | ~90 TB → ~270 TB @3× | Partitioned KV |
| BW/Cache | ~1.2 Gbps; ~20 GB Redis | Few cache nodes |
| Servers | ~100 @ 3k rps usable | Multi-AZ fleet |

> [!model]
> **The 5-Line Whiteboard Script:** Treat the drill like a 5-line recipe where each line feeds the next: (1) Assumptions, (2) R/W RPS, (3) 5y Storage × RF, (4) Egress Gbps & Hot Cache GB, (5) Servers at 60% target. Each line ends with `"which means we need..."`.

> [!pitfall]
> **Over-Precision & Detached Math:** Spending 10 minutes computing `1,157.4 writes/s` and `91.25 TB` without ever saying *"so we need a partitioned KV store and a 20 GB Redis cache"* wastes time and misses the point of estimation. Round hard and connect numbers to boxes immediately.

---

## Component Anatomy & The Observability Gap

```text
1 Assume → 2 Traffic (avg, peak) → 3 Storage (×years ×replicas) → 4 Bandwidth + cache → 5 Servers @60%
```

### Observability Gap

Interview “observability” is the board: if an assumption isn't written, neither of you can debug the math.

---

## Mathematical Model & Worked Estimates

Writes: $100\,\mathrm{M}/10^5\approx 1{,}000$/s. Reads: $\times 100\approx 100{,}000$/s. Peak $\times 3$: 3k / 300k.

Storage: $100\,\mathrm{M}\times 365\times 5\times 500\,\mathrm{B}\approx 90\,\mathrm{TB}$; $\times 3\approx 270\,\mathrm{TB}$.

Bandwidth: $300\,\mathrm{k}\times 500\,\mathrm{B}\approx 150\,\mathrm{MB/s}\approx 1.2\,\mathrm{Gbps}$.

Cache: 20 M hot × ~1 KB ≈ **20 GB**.

Servers: $300\,\mathrm{k}/3{,}000\approx 100$ (60% of 5k capacity).

---

## Metrics, Percentiles & Distributions

Present orders of magnitude (~1k, ~100k, ~100 TB, ~100 servers)—not 1,157.407.

---

## Compounding Effects at Scale

Base62 length: $62^7\approx 3.5\times 10^{12}$ codes ≫ 180 B links—namespace fine; storage/sharding dominate.

---

## Numbers Every Backend Engineer Must Know

| Result | ~Value |
| :--- | :--- |
| Writes | 1k/s |
| Reads | 100k/s |
| Peak reads | 300k/s |
| Storage | 90 TB (270 w/ RF) |
| Cache | 20 GB |
| App servers | ~100 |

---

## Protocol & Network Deep Dive

```mermaid
flowchart TD
  C[Clients 300k rps peak] --> LB
  LB --> APP[App ~100]
  APP -->|mostly hits| R[(Redis ~20GB)]
  APP -->|misses+writes| KV[(Sharded KV ~270TB)]
```

---

## Hierarchical Budgets & Capacity Sizing

| Number | Decision |
| :--- | :--- |
| 100:1 reads | Redis in front |
| 270 TB | Shard by short code |
| 1.2 Gbps | Fine for cluster egress |
| 100 servers | Multi-AZ + N+2 on top |

---

## Top Engineering Mitigation Techniques

1. Write assumptions. 2. Fixed order. 3. Round hard. 4. Sanity-check. 5. State design implication each step.

---

## Production War Story (SEV-1 Post-Mortem)

**Interview fail pattern:** Candidate draws 8 boxes first, then invents numbers that contradict the diagram (single MySQL for 270 TB).

**Recovery:** erase boxes, restart at assumptions table, rebuild.

---

## Multi-Language Production Code Tabs

````carousel
```go
package drill
func Shortener() map[string]float64 {
	writes := 100e6 / 1e5 // ~1000/s quick
	reads := writes * 100
	storageTB := 100e6 * 500 * 365 * 5 / 1e12 // ~91
	peakReads := reads * 3
	bwGbps := peakReads * 500 * 8 / 1e9
	cacheGB := 20e6 * 1000 / 1e9
	servers := peakReads / 3000
	return map[string]float64{"writes": writes, "reads": reads, "tb": storageTB,
		"peakReads": peakReads, "gbps": bwGbps, "cacheGB": cacheGB, "servers": servers}
}
```

<!-- slide -->

```typescript
export function shortenerDrill() {
  const writes = 100e6 / 1e5; // ~1k/s
  const reads = writes * 100;
  const storageTB = (100e6 * 500 * 365 * 5) / 1e12;
  const peakReads = reads * 3;
  return {
    writes, reads, storageTB: storageTB * 3,
    peakReads, gbps: (peakReads * 500 * 8) / 1e9,
    cacheGB: (20e6 * 1000) / 1e9,
    servers: peakReads / 3000,
  };
}
console.log(shortenerDrill());
```

<!-- slide -->

```python
writes = 100e6 / 1e5
reads = writes * 100
storage_tb = 100e6 * 500 * 365 * 5 / 1e12
peak_reads = reads * 3
print(writes, reads, storage_tb, peak_reads, peak_reads*500*8/1e9, 20e6*1000/1e9, peak_reads/3000)
```

<!-- slide -->

```csharp
public static class ShortenerDrill {
  public static void Main() {
    double writes = 100e6 / 1e5, reads = writes * 100;
    double tb = 100e6 * 500 * 365 * 5 / 1e12;
    double peakReads = reads * 3;
    System.Console.WriteLine($"{writes} {reads} {tb*3} {peakReads} {peakReads/3000}");
  }
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "w=100e6/1e5;r=w*100;print(w,r,r*3,100e6*500*365*5*3/1e12,r*3/3000)"
```

---

## Common Mistakes to Avoid

- Boxes before numbers.
- Silent assumptions.
- False precision.
- Skipping peak.
- Forgetting RF on storage.
- No design implication.
- Inconsistent units.
- No sanity check.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Drill order** | Assume→Traffic→Storage→BW/Cache→Servers. |
| **Sanity check** | Compare result to known per-box capacities. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. What order do you estimate in? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Assumptions, traffic, storage, bandwidth/cache, servers—each with a design note.

</details>

<details>
<summary><strong>Q2. URL shortener key assumptions? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Links/day, R/W ratio, retention, record size, peak factor.

</details>

<details>
<summary><strong>Q3. ~100 M links/day → write RPS? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
~$10^5$ → ~1k writes/s.

</details>

<details>
<summary><strong>Q4. Why ~100 servers? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Peak reads / usable per server at 60% target.

</details>

<details>
<summary><strong>Q5. Walk the full shortener drill. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
1k W, 100k R, 300k peak R, 90–270 TB, 1.2 Gbps, 20 GB cache, ~100 servers, sharded KV + Redis.

</details>

<details>
<summary><strong>Q6. Interviewer changes to 10× links/day. What do you do? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Scale every derived number ×10; sharding/cache conclusions strengthen.

</details>

<details>
<summary><strong>Q7. Is 7-char base62 enough? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Yes for ~180 B links; storage/ops dominate.

</details>

<details>
<summary><strong>Q8. Where do most reads go? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Cache; DB sees writes + misses.

</details>

<details>
<summary><strong>Q9. Why present ~1k not 1,157? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Inputs are guesses; order of magnitude is the product.

</details>

<details>
<summary><strong>Q10. What if peak factor is 10 not 3? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Servers/BW scale ×10/3; may need waiting room for launch spikes.

</details>

<details>
<summary><strong>Q11. Could one DB hold 270 TB? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Not comfortably—plan partitioned store from the estimate.

</details>

<details>
<summary><strong>Q12. How do you sanity-check server count? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Compare to known μ from similar services; if absurd, revisit assumptions.

</details>

---

## Interview questions

> [!interview]
> **Walk through a 5-minute capacity estimate for a URL shortener handling 100 M new links/day at a 100:1 read:write ratio.**  
> `Traffic:` `~1k writes/s` and `~100k reads/s` average (`~3k` / `~300k` at `3×` peak). `Storage:` `100 M × 500 B = 50 GB/day` → `~90 TB` over 5 years (`~270 TB` at `RF=3`). `Cache:` `~20 GB` hot working set in Redis. `Bandwidth:` `~1.2 Gbps` peak egress. `Servers:` `~100` app servers at `3k` usable RPS each.

> [!interview]
> **Midway through your drill, the interviewer changes volume to `10×` links/day. How do you respond?**  
> Scale every derived number by `10×` (`~10k` avg writes/s, `~1M` avg reads/s, `~2.7 PB` replicated storage, `~200 GB` cache) and note that sharding, edge CDN caching, and larger Redis clusters become mandatory.

> [!interview]
> **Can a single database node comfortably hold the 5-year 270 TB URL shortener dataset?**  
> No—270 TB far exceeds a single-node hot SSD budget. The estimate immediately tells you to use a horizontally partitioned key-value or sharded database from the start (or shard by short code).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Full URL Shortener Estimation Drill Quiz](/practice/quizzes/est-full-url-shortener-drill/).

<details>
<summary><strong>1. What is the fixed 5-step order for a whiteboard estimation drill?</strong></summary>

`1. Assume → 2. Traffic (R/W RPS) → 3. Storage → 4. Bandwidth & Cache → 5. Servers`.
</details>

<details>
<summary><strong>2. With 100 M new links/day and a 100:1 read:write ratio, what are the average write and read RPS?</strong></summary>

`~1k writes/s` (`10^8 / 10^5`) and `~100k reads/s` (`1k × 100`).
</details>

<details>
<summary><strong>3. With 500 B per link record, 5-year retention, and RF=3, what is the total replicated storage?</strong></summary>

`50 GB/day × 1,825 days ≈ 90 TB` raw, or `~270 TB` at `RF=3`.
</details>

<details>
<summary><strong>4. Is a 7-character Base62 short code namespace large enough for 100 M links/day over 5 years?</strong></summary>

Yes—`62^7 ≈ 3.5 trillion` combinations, far exceeding `~180 billion` links created over 5 years.
</details>

<details>
<summary><strong>5. Where do most of the 300k peak redirect reads/s go in the resulting architecture?</strong></summary>

To the CDN/Redis cache (~20 GB hot working set); the partitioned database only handles `~3k` peak writes/s plus cache misses.
</details>

<details>
<summary><strong>6. How do you sanity-check your final server count?</strong></summary>

Compare against known per-instance throughput `μ` from similar services; if the result implies absurd hardware (e.g., 1 server for 1M RPS or 100,000 servers for 1k RPS), re-check your units and assumptions.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Full URL Shortener Estimation Drill — Master Cheat Sheet
> ### 1. The 5-Step Whiteboard Sequence
> 1. **Assume:** `100 M links/day` · `100:1 R:W` · `500 B/link` · `5y` · `3× peak`
> 2. **Traffic:** `~1k W/s`, `~100k R/s` avg → `~3k W/s`, `~300k R/s` peak
> 3. **Storage:** `50 GB/day` → `~90 TB` raw (5y) → `~270 TB` (`RF=3`)
> 4. **BW & Cache:** `~1.2 Gbps` peak egress · `~20 GB` hot Redis set
> 5. **Servers:** `~100` app servers at `~3k` usable RPS each (multi-AZ)
>
> ### 2. Design Implications
> - **270 TB:** Partitioned KV / sharded DB (too big for 1 node)
> - **300k peak reads/s:** Cache-first (Redis + CDN)
> - **7-char Base62:** `62^7 ≈ 3.5T` IDs (plenty for `~180B` 5y links)
>
> ### 3. Drill Checklist
> - [ ] Write assumptions on the board first
> - [ ] Round hard (`1k`, not `1,157.4`)
> - [ ] Tie every derived number to a concrete architectural box

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-011.pdf](/notes/system-design/SD-D-011.pdf).

---

## Sources

- [SD-D-011.pdf](/notes/system-design/SD-D-011.pdf).

---

## Next

Next comes [Lesson 12: Architecture Diagrams](../12-architecture-diagrams/README.md). See [the track overview](../README.md) for the whole series.
