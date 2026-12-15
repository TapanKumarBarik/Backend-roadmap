# Lesson 06: Storage Estimation: Size × Count × Retention × Replicas

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 6 of 14** · Prerequisites: [Lesson 05: Read/Write Ratio](../05-read-write-ratio/README.md)

> [!sixty]
> 1. **Multiply all four factors.** $\mathrm{Storage} = \text{size} \times \text{count/day} \times \text{days retained} \times \text{replicas}$—forgetting retention or replication underestimates by $10\times$–$1{,}000\times$.
> 2. **Add metadata, indexes, and derived copies.** Small database rows can incur $+50\text{–}100\%$ index/metadata overhead; media adds $+20\text{–}50\%$ for thumbnails and transcodes.
> 3. **Compound growth breaks linear math.** If write volume doubles every year, 5-year total is $31\times$ Year 1 ($2^5 - 1$), not $5\times$ Year 1.
> 4. **Separate text/metadata from media attachments.** Size relational rows and object-store blobs independently—attachments usually dwarf text by orders of magnitude.
> 5. **Use erasure coding and cold tiering at scale.** Move aging data from hot SSDs to cold archive, and replace `3×` replication with erasure coding (`~1.4–1.5×`) at exabyte scale.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-006.pdf](/notes/system-design/SD-D-006.pdf)

## Roadmap

Underestimating multi-year storage growth or forgetting replication factors turns a "single database" design into an emergency sharding migration six months after launch.

After this lecture you will be able to:
- Compute multi-year raw and replicated storage using $\text{size} \times \text{count/day} \times \text{days} \times \text{RF}$.
- Account for index, WAL, metadata, and media-transcode overhead on top of raw payload size.
- Model compound annual growth ($2^y - 1$) instead of naive linear multiplication ($\text{Year 1} \times y$).
- Separate hot structured database storage from cold object-store media and archive tiers.
- Decide when `3×` replication should give way to erasure coding (`~1.4–1.5×` overhead) at large scale.

> [!key]
> Accurate storage estimation multiplies object size, daily count, retention days, and replication factor, then adds index/media overhead and compound growth to drive sharding and tiering decisions.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Replication factor** | Copies kept (often 3). | Durability tax. |
| **Overhead** | Metadata, indexes, thumbs. | +50–100% tables; +20–50% media. |
| **Erasure coding** | ~1.4–1.5× vs 3× RF. | Exabyte economics. |
| **Cold tier** | Cheaper old storage. | Retention without hot SSD cost. |
| **Compound growth** | Multiplicative yearly write volume. | Last year dominates totals. |

---

## Core Definition & Taxonomic Comparison

**Storage estimation** multiplies four factors then adds overhead. **Not** “objects × size for one day,” and not ignoring RF because “S3 is durable” (you still pay).

| Term | Meaning | Example |
| :--- | :--- | :--- |
| **Raw** vs **usable** | Before vs after RF/EC. | 1.8 EB → 5.5 EB at RF=3. |
| **Hot** vs **cold** | Frequent vs archive. | Tier after 90 days. |
| **Linear** vs **doubling growth** | Flat vs $2^y$. | 5× vs 31× over 5 years. |

> [!model]
> **The Snowball & Shadow Model:** Every day's writes are a snowball added to a growing pile (retention), and every snowball casts two shadows (`RF=3` replicas) plus index/thumbnail weight. If the snowfall doubles each year, Year 5 alone holds more data than Years 1–4 combined.

> [!pitfall]
> **Skipping Replication Because "S3 Handles It" & Ignoring Index Overhead:** Even when a managed object store hides the copies, your capacity budget and cross-region replication (CRR) still pay for durability. In relational tables with small rows (e.g., 100 B), multiple secondary B-tree indexes can easily double total disk usage.

---

## Component Anatomy & The Observability Gap

```mermaid
flowchart TD
    Raw["Raw = Size x Count/Day x Days"] --> RF["x Replication (3x) or EC (1.5x)"]
    RF --> Overhead["+ Metadata & Indexes (+20-100%)"]
    Overhead --> Growth["x Compound Growth (2^y vs Linear)"]
    Growth --> Tiering["Hot SSD + Cold Archive"]

    classDef input fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef mult fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef out fill:#dcfce7,stroke:#16a34a,color:#14532d

    class Raw input
    class RF,Overhead,Growth mult
    class Tiering out
```

```text
 size × objects/day × days × replicas  = raw
 + metadata + indexes (+50–100%) + thumbnails (+20–50%) + backups/regions
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **Object-store bill** | Bytes stored | Growth trajectory |
| **Table size** | Rows | Index bloat |
| **Backup size** | Snapshots | Cross-region copies |
| **Daily ingest** | One day | Retention cliff |

---

## Mathematical Model & Worked Estimates

$$\mathrm{Storage}=S\times N_{\mathrm{day}}\times D\times R + O$$

**Photos:** $500\,\mathrm{M}\times 2\,\mathrm{MB}=1\,\mathrm{PB/day}$; $\times 365\approx 365\,\mathrm{PB/y}$; $\times 5\approx 1.8\,\mathrm{EB}$; $\times 3\approx 5.5\,\mathrm{EB}$.

**Chat text:** $50\,\mathrm{M}\times 40\times 200\,\mathrm{B}=400\,\mathrm{GB/day}$; $\times 1825\approx 730\,\mathrm{TB}$; $\times 3\approx 2.2\,\mathrm{PB}$ (+indexes → ~2.5–3 PB). Media estimated separately—usually dominates.

**Doubling users yearly:** totals $1+2+4+8+16=31$ units vs naive $5$ → **6× underestimate**.

---

## Metrics, Percentiles & Distributions

Storage is cumulative—there is no $p_{50}$ “average day” erase. Plan $p_{99}$ growth scenarios (faster than forecast) with earlier tiering.

---

## Compounding Effects at Scale

$$\mathrm{Total}_{Y}=\sum_{y=0}^{Y-1} W_0\cdot g^{y}$$

For $g=2$, $Y=5$: $31 W_0$. Year 5 alone ≈ 52% of all data.

---

## Numbers Every Backend Engineer Must Know

| Unit | Approx |
| :--- | :--- |
| 1 PB | 1,000 TB |
| 1 EB | 1,000 PB |
| RF | often 3× |
| EC overhead | ~1.4–1.5× |
| Index overhead | +50–100% |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant App
    participant Store as Obj Store / Meta DB
    participant DR as Cross-region copy
    App->>Store: PUT photo (Object store)
    App->>Store: INSERT row + indexes (Meta DB)
    Store->>DR: async replicate
    Note over App,DR: Estimate object bytes AND metadata separately
```

---

## Hierarchical Budgets & Capacity Sizing

| Slice | Share of planning |
| :--- | :--- |
| Primary object bytes | Base |
| RF / EC | ×1.4–3 |
| Derived (thumbs) | +20–50% |
| Indexes/metadata | often small vs media, large vs chat text |
| Growth buffer | compound, not linear |

---

## Top Engineering Mitigation Techniques

1. Write all four factors. 2. Add overhead. 3. Model compound growth. 4. Erasure coding + cold tiers. 5. Compress, TTL, dedupe by hash.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-2 cost incident:** 5-year budget used `year1×5` while DAU doubled yearly → storage 6× over plan by year 4; emergency cold-tier migration under capacity pressure.

**Fix:** compound workbook + EC + lifecycle policies + separate media estimates.

---

## Multi-Language Production Code Tabs

````carousel
```go
package storage
func Bytes(size, perDay, days, replicas float64) float64 {
	return size * perDay * days * replicas
}
func GrowthTotal(year1 float64, years int, yearlyMul float64) float64 {
	t, x := 0.0, year1
	for i := 0; i < years; i++ { t += x; x *= yearlyMul }
	return t
}
```

<!-- slide -->

```typescript
export const storageBytes = (size: number, perDay: number, days: number, replicas = 3) =>
  size * perDay * days * replicas;
export function growthTotal(year1: number, years: number, mul = 2) {
  let t = 0, x = year1;
  for (let i = 0; i < years; i++) { t += x; x *= mul; }
  return t;
}
console.log(500e6 * 2e6 * 365 * 5 * 3 / 1e18, "EB raw photos"); // ~5.5
console.log(growthTotal(1, 5, 2)); // 31
```

<!-- slide -->

```python
def storage(size, per_day, days, replicas=3):
    return size * per_day * days * replicas
# photos: 500M * 2MB * 1825 * 3
print(500e6 * 2e6 * 1825 * 3 / 1e18)  # ~5.5 EB
# chat: 2e9 msgs/day * 200B * 1825 * 3
print(2e9 * 200 * 1825 * 3 / 1e12)  # ~2.2 PB
```

<!-- slide -->

```csharp
public static class StorageEst {
  public static double Bytes(double size, double perDay, double days, double replicas = 3)
    => size * perDay * days * replicas;
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "print(500e6*2e6*365*5*3/1e18); print(2e9*200*1825*3/1e12); print(sum(2**i for i in range(5)))"
```

---

## Common Mistakes to Avoid

- Forgetting replicas.
- One-day storage only.
- Ignoring indexes/thumbs.
- Linear growth when compounding.
- Mixing media into text estimate.
- No TTL/tiering plan.
- Treating S3 as 'free durability'.
- False precision on EB math.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Replication factor** | Number of stored copies. |
| **Erasure coding** | Parity-based redundancy with lower overhead than 3× copy. |
| **Cold tier** | Cheaper storage for infrequently accessed data. |
| **Write amplification (storage)** | Extra bytes from indexes, derived assets, backups. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. What is the storage formula? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Size × objects/day × days retained × replicas, plus overhead.

</details>

<details>
<summary><strong>Q2. Why multiply by replication factor? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Durability—DB replicas, Cassandra/HDFS RF≈3, object stores price in durability; backups/regions add more.

</details>

<details>
<summary><strong>Q3. What overheads do you add? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Metadata rows, indexes (+50–100%), thumbnails (+20–50%), backups/other regions.

</details>

<details>
<summary><strong>Q4. 500 M × 2 MB photos, 5 years, RF=3 — rough raw storage? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
~1 PB/day → ~1.8 EB ×3 ≈ 5.5 EB.

</details>

<details>
<summary><strong>Q5. Chat: 50 M DAU, 40 msgs, 200 B, 5 years. Estimate? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
400 GB/day → ~730 TB ×3 ≈ 2.2 PB (+indexes ~2.5–3 PB); media separate.

</details>

<details>
<summary><strong>Q6. Users double yearly — why is year1×5 wrong? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Totals 31× year1 units, not 5× — ~6× too low.

</details>

<details>
<summary><strong>Q7. When do you choose erasure coding? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Exabyte object stores where 3× RF is too expensive; ~1.4–1.5× overhead.

</details>

<details>
<summary><strong>Q8. How do you estimate attachments vs text? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Same formula on object store separately; attachments usually dwarf text.

</details>

<details>
<summary><strong>Q9. Does S3 mean you skip RF in the estimate? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
You may not manage copies, but cost/capacity still reflects multi-copy durability—and CRR adds more.

</details>

<details>
<summary><strong>Q10. Why do indexes dominate some text workloads? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Small rows + multiple secondary indexes can rival or exceed row bytes.

</details>

<details>
<summary><strong>Q11. How does retention policy change architecture? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Finite retention caps growth; 'forever' forces tiering/sharding roadmap.

</details>

<details>
<summary><strong>Q12. What's a good interview presentation style? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Write each factor, round, multiply step by step out loud so slips are catchable.

</details>

---

## Interview questions

> [!interview]
> **If a service's annual new data doubles every year, why is `Year 1 × 5` wrong for a 5-year storage estimate?**  
> With $100\%$ annual growth, the 5-year cumulative volume is $1 + 2 + 4 + 8 + 16 = 31\times$ Year 1—more than $6\times$ larger than the naive linear estimate of $5\times$.

> [!interview]
> **When do you choose erasure coding (`~1.4–1.5×`) over `3×` replication?**  
> At multi-petabyte or exabyte scale in warm/cold object stores where `3×` replication triples hardware cost. Erasure coding cuts storage overhead in half while maintaining or exceeding durability, at the cost of extra CPU and network reconstruction on node failure.

> [!interview]
> **How do you estimate a messaging app that has both text messages and image/video attachments?**  
> Run the storage formula separately for each tier: text rows (200 B) go into the partitioned database with index/RF overhead, while media attachments (MBs) go into object storage (S3) and typically dwarf text storage by $100\times$+.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Storage Estimation Quiz](/practice/quizzes/est-storage-estimation/).

<details>
<summary><strong>1. What are the four core factors in the storage estimation formula?</strong></summary>

`Object size × objects per day × days retained × replication factor` (plus metadata/index/derived-copy overhead).
</details>

<details>
<summary><strong>2. If you generate 100 GB/day raw data for 5 years (1,825 days) with RF=3, roughly how much storage is needed?</strong></summary>

`100 GB × 1,825 ≈ 182.5 TB` raw, and `× 3 ≈ 550 TB` replicated (before index/growth overhead).
</details>

<details>
<summary><strong>3. Why can secondary indexes rival or exceed row data size in text/metadata tables?</strong></summary>

Each secondary B-tree index stores a copy of the indexed columns, pointers, and page fill-factor overhead, often adding `+50–100%` to small rows.
</details>

<details>
<summary><strong>4. How does a "keep forever" retention policy affect your architecture?</strong></summary>

Unbounded growth guarantees you will eventually outgrow a single node, forcing a tiered storage lifecycle (hot SSD → warm → cold archive) and a sharding/partitioning roadmap.
</details>

<details>
<summary><strong>5. What is the typical storage overhead of erasure coding compared to 3x replication?</strong></summary>

Erasure coding uses `~1.4x–1.5x` overhead (e.g., Reed-Solomon 10+4), saving ~50% storage compared to `3x` replication.
</details>

<details>
<summary><strong>6. Should you skip replication factor when estimating S3 object storage?</strong></summary>

No—while S3 manages durability internally, you should still note durability/cross-region replication (CRR) costs and derived copies (thumbnails, transcodes).
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Storage Estimation — Master Cheat Sheet
> ### 1. Core Formula
> - `Storage = size × count/day × days × RF + overhead`
> - **Replication Factor (`RF`):** `3×` standard · **Erasure Coding (`EC`):** `~1.4–1.5×` at scale
> - **Overhead:** `+50–100%` for DB indexes/metadata · `+20–50%` for media thumbnails/transcodes
>
> ### 2. Growth & Tiering Rules
> - **Doubling Yearly:** 5-year total = `31× Year 1` (not `5×`)
> - **Tiering:** Hot SSD (recent 30–90d) → Cold object/archive storage
> - **Separation:** Estimate structured DB rows separately from media blobs
>
> ### 3. Estimation Checklist
> - [ ] Multiply all 4 factors: size, count/day, retention, replicas
> - [ ] Add index/metadata/thumbnail overhead
> - [ ] Check whether growth is linear or compounding
> - [ ] Translate total TB/PB into shard count and hot/cold tiers

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-006.pdf](/notes/system-design/SD-D-006.pdf).

---

## Sources

- [SD-D-006.pdf](/notes/system-design/SD-D-006.pdf).
- DDIA — storage & encoding.

---

## Next

Next comes [Lesson 07: Bandwidth Estimation](../07-bandwidth-estimation/README.md). See [the track overview](../README.md) for the whole series.
