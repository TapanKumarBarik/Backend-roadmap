# Lesson 10: Growth Projections: Compound Growth, Runway & When to Shard

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 10 of 14** · Prerequisites: [Lesson 09: How Many Servers](../09-how-many-servers-do-you-need-capacity-60-target-n-2/README.md)

> [!sixty]
> 1. **Growth compounds—never multiply monthly % by 12.** `10%/month` growth is $1.10^{12} \approx 3.1\times$/year, not $+120\%$ (`2.2×`); additive math underestimates Year 1+ traffic badly.
> 2. **Compute runway to the safe limit (`60–70%`), not 100%.** `Runway = log(safe / current) / log(1 + g)` tells you how many months remain before latency and risk degrade.
> 3. **Start migrations one full lead time early.** If sharding takes `6 months` and you hit the `60%` safe trigger at `Month 12`, you must start sharding at `Month 6`.
> 4. **Project each resource separately and act on the shortest runway.** RPS, write IOPS, storage, and bandwidth grow at different rates; storage even grows when MAU is flat due to retention.
> 5. **Climb the scale ladder in order.** Replicas → vertical scale-up → caching → functional partitioning → sharding; don't shard in Month 1 when runway is 3 years.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-010.pdf](/notes/system-design/SD-D-010.pdf)

## Roadmap

Capacity planning isn't just sizing for today—it's knowing *when* your current architecture will hit its safe ceiling and starting the next scaling step before an outage forces your hand.

After this lecture you will be able to:
- Model compound growth with $\mathrm{Load}(t) = \mathrm{Load}_0 (1 + g)^t$ instead of naive linear addition.
- Calculate exact runway in months/years until a resource hits its `60–70%` safe trigger.
- Schedule infrastructure migrations (`Start = Trigger_month - Lead_time`) for sharding, caching, or re-platforming.
- Track independent runways for RPS, writes, storage, and bandwidth, acting on the shortest runway first.
- Sequence the scaling ladder (replicas → scale up → cache → partition → shard) based on projected timelines.

> [!key]
> Growth projections use compound math to find the runway to each resource's safe limit (60–70%), then schedule the next scaling step (replicas, cache, or sharding) one full project lead time before that limit is reached.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **CAGR** | Compound annual growth. | Yearly multiplier. |
| **Runway** | Time to safe limit. | Schedules projects. |
| **Trigger** | e.g. 60% capacity. | Start action. |
| **Lead time** | Project duration. | Start = trigger − lead. |
| **Ladder** | Ordered scale steps. | Replicas→cache→shard. |

---

## Core Definition & Taxonomic Comparison

| Term | Meaning | Example |
| :--- | :--- | :--- |
| **Naive +10%×12** | Additive mistake. | 2.2× |
| **Compound 1.1^12** | Correct. | ~3.1× |
| **Safe limit** | Not 100%. | 60–70% |

> [!model]
> **The Braking Distance Model:** You don't start braking when your bumper touches the wall (`100%` capacity). You spot the `60%` yellow line ahead (`Trigger`), subtract your braking distance (`Lead Time`, e.g., 6 months to shard), and start the project early enough to finish before hitting the wall.

> [!pitfall]
> **Additive Growth Math & Ignoring Flat-MAU Storage Accumulation:** Multiplying `10%/month × 12 = +120%` (`2.2×`) misses compounding (`1.1^12 ≈ 3.14×`). Worse, teams often assume flat user growth means flat storage—forgetting that existing users keep generating new rows every day under multi-year retention.

---

## Component Anatomy & The Observability Gap

```mermaid
flowchart TD
    Today["Today Peak Load (L0)"] --> Compound["Compound Growth: L0 x (1 + g)^t"]
    Compound --> Runway["Runway = Months to 60-70% Safe Limit"]
    Runway --> Start["Start Project = Runway - Lead Time"]
    Start --> Ladder["Scale Ladder: Replicas -> Cache -> Shard"]

    classDef now fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef proj fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef act fill:#dcfce7,stroke:#16a34a,color:#14532d

    class Today now
    class Compound,Runway proj
    class Start,Ladder act
```

```text
 today peak × (1+g)^t  → compare to safe limit → runway
 start_project = time_to_trigger − lead_time
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **Monthly avg growth** | Trend | Peak growth differs |
| **CPU 40%** | Now | 6-month cliff |
| **Ticket “shard someday”** | Intent | No start date from runway |

---

## Mathematical Model & Worked Estimates

$$\mathrm{load}(t)=\mathrm{load}_0(1+g)^t$$

$$\mathrm{runway}=\frac{\log(L_{\mathrm{safe}}/L_0)}{\log(1+g)}$$

40%→70% at 10%/mo: $\log(1.75)/\log(1.1)\approx 5.9$ months.

Writes double/year from 30%: hit 60% at month 12; 6-month shard project **starts by month 6**.

---

## Metrics, Percentiles & Distributions

Project **peak** load growth, not average—storage accumulates even if RPS is flat seasonally.

---

## Compounding Effects at Scale

$3\times$/year for 3 years = $27\times$. Different resources grow differently (storage never shrinks).

---

## Numbers Every Backend Engineer Must Know

| Growth | Multiplier |
| :--- | :--- |
| 10%/mo | ~3.1×/yr |
| Double/yr | ~5.9%/mo |
| Safe trigger | ~60% |
| Shard lead | months–quarters |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant Today
    participant M6 as Month 6
    participant M12 as Month 12
    Today->>M6: start sharding project
    M6->>M12: finish before 60% writes
    Note over Today,M12: Waiting for 100% leaves no time
```

---

## Hierarchical Budgets & Capacity Sizing

| Step | Lead time |
| :--- | :--- |
| Read replicas | days–weeks |
| Scale up | hours–days |
| Caching | weeks |
| Partition | weeks–months |
| Shard | months+ |

---

## Top Engineering Mitigation Techniques

1. Compound correctly. 2. Per-resource runway. 3. Predefine triggers. 4. Start by trigger−lead. 5. Revisit quarterly.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-2:** Team noticed DB at 85% writes; sharding estimate 4 months—forced emergency read-only mode during migration.

**Fix:** runway dashboard + calendar triggers at 60%.

---

## Multi-Language Production Code Tabs

````carousel
```go
package growth
import "math"
func Future(load, monthlyG float64, months int) float64 {
	return load * math.Pow(1+monthlyG, float64(months))
}
func RunwayMonths(current, limit, monthlyG float64) float64 {
	return math.Log(limit/current) / math.Log(1+monthlyG)
}
```

<!-- slide -->

```typescript
export const future = (load: number, g: number, months: number) =>
  load * (1 + g) ** months;
export const runway = (cur: number, limit: number, g: number) =>
  Math.log(limit / cur) / Math.log(1 + g);
console.log(future(1, 0.1, 12).toFixed(2), runway(0.4, 0.7, 0.1).toFixed(1)); // 3.14, 5.9
```

<!-- slide -->

```python
import math
print((1.1)**12)
print(math.log(0.7/0.4)/math.log(1.1))  # ~5.9 months
# doubling yearly from 30% → 60% in 12 months; 6-mo shard project starts by month 6
```

<!-- slide -->

```csharp
public static class Growth {
  public static double Future(double load, double g, int months) =>
    load * Math.Pow(1 + g, months);
  public static double Runway(double cur, double limit, double g) =>
    Math.Log(limit / cur) / Math.Log(1 + g);
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "import math; print((1.1)**12, math.log(0.7/0.4)/math.log(1.1))"
```

---

## Common Mistakes to Avoid

- Additive growth math.
- Projecting average not peak.
- Trigger at 100%.
- One growth rate for all resources.
- Starting shard when already on fire.
- Ignoring storage accumulation.
- No lead times.
- Orphaned 'we'll shard later' without date.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Runway** | Time until usage hits the safe limit under growth. |
| **CAGR** | Compound annual growth rate. |
| **Lead time** | How long a capacity project takes. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. Why project growth? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Big changes take months; you must start before the cliff.

</details>

<details>
<summary><strong>Q2. 10%/month for a year equals? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
~3.1×, not 2.2×.

</details>

<details>
<summary><strong>Q3. What is runway? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
log(safe/current)/log(1+g) periods until the safe limit.

</details>

<details>
<summary><strong>Q4. Why trigger at 60% not 100%? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Need headroom for spikes/failover and time to finish work.

</details>

<details>
<summary><strong>Q5. DB 40% CPU, +10%/mo, safe 70% — runway? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
~5.9 months.

</details>

<details>
<summary><strong>Q6. Writes 30%, double yearly, shard takes 6 mo — when start? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
60% at month 12 → start by month 6.

</details>

<details>
<summary><strong>Q7. Which resource to act on first? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Shortest runway.

</details>

<details>
<summary><strong>Q8. Typical scale ladder? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Replicas → scale up → cache → partition → shard.

</details>

<details>
<summary><strong>Q9. Doubles every year — monthly g? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
~$2^{1/12}-1$ ≈ 5.9%/mo.

</details>

<details>
<summary><strong>Q10. Why per-resource projections? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
RPS, storage, writes, bandwidth grow differently.

</details>

<details>
<summary><strong>Q11. Storage growth special case? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Accumulates; even flat MAU grows bytes with retention.

</details>

<details>
<summary><strong>Q12. What if growth slows? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Recompute runway; don't cancel buffers already bought for peaks.

</details>

---

## Interview questions

> [!interview]
> **Write load is at 30% of primary capacity, doubling every year, and sharding takes 6 months to build and migrate. When must you start?**  
> At `100%` YoY growth, `30%` doubles to the `60%` safe trigger at `Month 12`. Subtracting the `6-month` lead time means you must start the sharding project by `Month 6`.

> [!interview]
> **Why must you project RPS, write IOPS, storage, and bandwidth separately?**  
> Different bottlenecks hit their safe limits at different times. Even if MAU is completely flat, storage still accumulates daily over the retention window—so you always act on whichever resource has the shortest runway.

> [!interview]
> **What is the typical scaling ladder as growth pushes you past each runway?**  
> Read replicas → vertical scale-up (quickest relief) → shared caching (Redis/CDN) → functional partitioning (split tables/services) → horizontal sharding (highest complexity and longest lead time).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Growth Projections Quiz](/practice/quizzes/est-growth-projections/).

<details>
<summary><strong>1. Why is 10%/month growth equal to ~3.14x per year rather than 2.2x?</strong></summary>

Because growth compounds monthly: `(1 + 0.10)^12 ≈ 3.138x`, whereas `1 + 12 × 0.10 = 2.2x` ignores compounding.
</details>

<details>
<summary><strong>2. What is the formula for runway in periods?</strong></summary>

`runway = log(safe_limit / current_load) / log(1 + g)` (using the `60–70%` safe limit, not `100%`).
</details>

<details>
<summary><strong>3. If a resource hits its 60% safe trigger in 10 months and the migration takes 4 months, when should you start?</strong></summary>

At `Month 6` (`10 - 4 = 6`), one full lead time before the trigger.
</details>

<details>
<summary><strong>4. If traffic doubles every year, what is the approximate monthly compound growth rate `g`?</strong></summary>

`2^(1/12) - 1 ≈ 5.9%` per month.
</details>

<details>
<summary><strong>5. Which resource should you prioritize if RPS has 18 months of runway, bandwidth has 24 months, and primary write IOPS has 7 months?</strong></summary>

Primary write IOPS—always act on the resource with the shortest runway first.
</details>

<details>
<summary><strong>6. If growth slows down mid-year, should you immediately delete your peak headroom?</strong></summary>

No—recompute the runway to defer long-term migrations like sharding, but keep the headroom buffers already provisioned for diurnal peaks and spikes.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Growth Projections — Master Cheat Sheet
> ### 1. Core Formulas
> - **Compound Load:** `load(t) = load_0 × (1 + g)^t`
> - **Runway:** `runway = log(safe_limit / current) / log(1 + g)`
> - **Project Start:** `start_time = time_to_trigger - lead_time`
> - **Quick Anchor:** `10%/month ≈ 3.14×/year` · `~5.9%/month ≈ 2×/year`
>
> ### 2. The Scaling Ladder
> 1. Read Replicas → 2. Vertical Scale-Up → 3. Shared Cache / CDN → 4. Functional Partitioning → 5. Horizontal Sharding
>
> ### 3. Forecasting Checklist
> - [ ] Use compound growth, never additive `g × 12`
> - [ ] Set trigger at `60–70%` safe limit, not `100%`
> - [ ] Subtract full migration lead time (`start = trigger - lead`)
> - [ ] Track RPS, writes, storage, and bandwidth separately; act on shortest runway

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-010.pdf](/notes/system-design/SD-D-010.pdf).

---

## Sources

- [SD-D-010.pdf](/notes/system-design/SD-D-010.pdf).

---

## Next

Next comes [Lesson 11: Full URL Shortener Drill](../11-back-of-the-envelope-estimation/README.md). See [the track overview](../README.md) for the whole series.
