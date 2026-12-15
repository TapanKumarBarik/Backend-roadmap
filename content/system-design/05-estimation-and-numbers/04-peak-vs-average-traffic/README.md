# Lesson 04: Peak vs Average Traffic: How to Survive a 50× Spike

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 4 of 14** · Prerequisites: [Lesson 03: How to Estimate RPS](../03-how-to-estimate-rps/README.md)

> [!sixty]
> 1. **Users experience the peak, not the daily average.** A 24-hour mean hides evening busy hours ($2\times$–$3\times$ average) and flash crowds ($10\times$–$100\times$ in seconds).
> 2. **Provision for peak plus 30–50% headroom.** Target $\sim 60$–$70\%$ utilization at expected peak so queueing delay ($1/(1-\rho)$) stays bounded.
> 3. **Never rely on reactive autoscaling for flash crowds.** Spinning up VMs/pods takes minutes while a ticket drop or celebrity post spikes traffic in seconds—pre-scale for known events.
> 4. **Absorb spikes at the edge and in queues.** Combine CDN edge offload, waiting rooms, rate limiting (`429`), and async queues to protect the database.
> 5. **Shed load gracefully before cascading.** Return `503` with `Retry-After` and disable non-essential features (recommendations, reviews) rather than letting retries melt the cluster.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-004.pdf](/notes/system-design/SD-D-004.pdf)

## Roadmap

Capacity plans fail when engineers size for the 24-hour mean or assume autoscaling can catch a 50× spike in two seconds.

After this lecture you will be able to:
- Distinguish predictable diurnal peaks ($2\times$–$3\times$ average) from sudden flash crowds ($10\times$–$100\times$).
- Calculate provisioned capacity using $\mathrm{Capacity} = \mathrm{RPS}_{\mathrm{avg}} \times f_{\mathrm{peak}} \times 1.3\text{–}1.5$ to stay at $60\text{–}70\%$ peak utilization.
- Explain why utilization near $95\text{–}100\%$ triggers queueing collapse and retry storms.
- Choose between pre-scaling, waiting rooms, queues, and CDN offload to absorb spikes.
- Design graceful degradation and load shedding (`503 + Retry-After`) to protect core checkout/write paths.

> [!key]
> Always size systems for expected peak plus 30–50% headroom ($\sim 60$–$70\%$ peak utilization), and absorb sudden 10–100× flash crowds with CDNs, waiting rooms, queues, pre-scaling, and graceful load shedding.

---

## Words You'll Meet Today

| Word | In Plain Words | Role |
| :--- | :--- | :--- |
| **Diurnal pattern** | Daily quiet→busy curve. | Evening often 2–3× average. |
| **Flash crowd** | Sudden 10–100× spike. | Faster than autoscaling. |
| **Headroom** | Spare capacity above peak. | 30–50% typical. |
| **Waiting room** | Admit at controlled rate. | Ticket sales. |
| **Load shedding** | 503 + Retry-After. | Protect core path. |
| **Pre-scale** | Add capacity before event. | Known launches. |

---

## Core Definition & Taxonomic Comparison

**Peak sizing** plans for the worst *expected* second, not the daily mean. **Not** “autoscaling will handle any spike,” and not running at 95% “efficiency.”

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Average RPS** | Day total / 86,400. | Hides 10:00 ticket open. |
| **Busy-hour peak** | ~2–3× average. | Diurnal. |
| **Flash crowd** | 10–100× in seconds. | 2k → 100k RPS. |
| **Headroom** | Capacity / expected peak. | 1.3–1.5×. |

> [!model]
> **The Highway Lane Analogy:** At 65% occupancy, traffic flows smoothly and absorbs sudden lane merges. At 98% occupancy, a single brake tap creates a multi-mile gridlock—and impatient drivers taking detours (client retries) make the jam worse.

> [!pitfall]
> **Trusting Reactive Autoscaling for Flash Crowds:** Cloud autoscalers take 2–10 minutes to detect CPU/RPS spikes, boot instances, warm caches, and pass health checks. A 50× ticket sale spike saturates connection pools in 10 seconds—always pre-scale known events and put a waiting room or queue in front.

---

## Component Anatomy & The Observability Gap

```mermaid
flowchart TD
    Avg["Average RPS"] --> Peak["Expected Peak (2-3x Avg)"]
    Peak --> Headroom["Add Headroom (+30-50%)"]
    Headroom --> Cap["Provisioned Cap (60-70% Busy)"]

    Spike["Flash Crowd (10-100x)"] --> CDN["CDN Edge Offload"]
    CDN --> Wait["Waiting Room & Rate Limit"]
    Wait --> Queue["Queue + Pre-Scaled Workers"]
    Queue --> Shed["Load Shedding (503 + Retry-After)"]

    classDef base fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef safe fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef spike fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef protect fill:#fee2e2,stroke:#dc2626,color:#7f1d1d

    class Avg,Peak base
    class Headroom,Cap safe
    class Spike,CDN,Wait spike
    class Queue,Shed protect
```

```text
 average ──► expected peak (×2–3) ──► +30–50% headroom ──► capacity
 flash: CDN + waiting room + queue + rate limit + shed + pre-scale
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **Daily average dashboard** | Mean load | 10-minute spike |
| **Autoscale CPU** | Lagging signal | Spike already queued |
| **Origin RPS** | After CDN | Edge absorbed share |
| **Queue depth** | Backlog truth | If you only watch CPU |

---

## Mathematical Model & Worked Estimates

$$\mathrm{Capacity} = \mathrm{RPS}_{\mathrm{avg}} \times f_{\mathrm{peak}} \times h,\quad h\in[1.3,1.5]$$

M/M/1 wait factor $1/(1-\rho)$: at $\rho=0.95$ wait is $20\times$ idle system.

**Ticket sale:** normal 2,000 RPS → spike 100,000 ($50\times$). Admit 5,000/s via waiting room; queue seat reservations; workers pace DB conditional updates.

---

## Metrics, Percentiles & Distributions

| Traffic regime | vs average | Mitigation |
| :--- | :--- | :--- |
| Night | 0.3–0.5× | Scale down carefully |
| Busy hour | 2–3× | Baseline peak sizing |
| Known event | 5–20× | Pre-scale + waiting room |
| Unexpected viral | 50×+ | Shed + CDN + queue |

---

## Compounding Effects at Scale

Retries amplify spikes:

$$\lambda_{\mathrm{offered}} \approx \lambda_{\mathrm{peak}} \times (1 + r_{\mathrm{retry}})$$

Without shedding, a timeout storm multiplies load further.

---

## Numbers Every Backend Engineer Must Know

| Knob | Typical value |
| :--- | :--- |
| Diurnal peak factor | 2–3× |
| Headroom | 30–50% |
| Target util at peak | 60–70% |
| Autoscale lag | minutes |
| Flash crowd | seconds |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant Fans as Fans / CDN
    participant WR as Waiting room / API
    participant QW as Queue → Workers
    Fans->>Fans: Event page (CDN cached)
    Fans->>WR: Enter waiting room
    WR->>WR: Admit 5k/s to API
    WR->>QW: Reserve intent
    QW->>QW: Process at steady pace
    Note over Fans,QW: Pre-scaled at 9:30 · origin shielded
```

---

## Hierarchical Budgets & Capacity Sizing

| Layer | Role in 50× spike |
| :--- | :--- |
| CDN | Absorb static |
| Waiting room | Cap admit rate |
| API | Rate limit / 429 / 503 |
| Queue | Buffer burst |
| Workers | Match DB capacity |

---

## Top Engineering Mitigation Techniques

1. CDN. 2. Waiting room. 3. Queue async work. 4. Pre-scale. 5. Rate limit + graceful shed. 6. Disable non-essential features.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-1:** Concert onsale — site sized for average 2k RPS; 50× spike in seconds; autoscaler still provisioning while pools exhausted.

**Fix:** waiting room + CDN event page + pre-scale + queue + `Retry-After` shedding.

---

## Multi-Language Production Code Tabs

````carousel
```go
package peak

import "math"

func CapacityForPeak(avgRPS, peakFactor, headroom float64) float64 {
	// headroom 1.3..1.5 → run ~60-75% at expected peak
	return avgRPS * peakFactor * headroom
}

func AdmitRate(waitingRoomCap, backendSustain float64) float64 {
	return math.Min(waitingRoomCap, backendSustain)
}
```

<!-- slide -->

```typescript
export function capacityForPeak(avgRps: number, peakFactor = 3, headroom = 1.4) {
  return avgRps * peakFactor * headroom;
}

export function ticketSale() {
  const normal = 2_000;
  const spike = 100_000; // 50×
  const admit = 5_000;   // waiting room
  return { spikeMultiple: spike / normal, admit, shed: spike - admit };
}
```

<!-- slide -->

```python
def capacity_for_peak(avg_rps: float, peak_factor: float = 3, headroom: float = 1.4) -> float:
    return avg_rps * peak_factor * headroom

normal, spike = 2_000, 100_000
print("multiple", spike / normal)
print("capacity bar at 50% headroom over expected peak 10k:", 10_000 * 1.5)
```

<!-- slide -->

```csharp
public static class PeakTraffic
{
    public static double Capacity(double avgRps, double peakFactor = 3, double headroom = 1.4) =>
        avgRps * peakFactor * headroom;
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "print(2000*50, 10000*1.5, 'admit', 5000)"
```

---

## Common Mistakes to Avoid

- Sizing for average only.
- Assuming autoscaling reacts in seconds.
- Running at 95–100% util at “peak.”
- No load shedding → retry storms.
- Doing slow work synchronously on the hot path.
- Forgetting CDN for the event landing page.
- No per-user rate limits.
- Not pre-scaling for known events.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Flash crowd** | Sudden extreme spike in traffic. |
| **Headroom** | Spare capacity above expected peak. |
| **Load shedding** | Rejecting work to protect the system. |
| **Waiting room** | Controlled admission queue for users. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. Why design for peak, not average? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Users experience the peak; averages hide the moment queues fill and timeouts cascade.

</details>

<details>
<summary><strong>Q2. What headroom do you add above expected peak? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Typically 30–50% so servers run ~60–75% busy at that peak.

</details>

<details>
<summary><strong>Q3. What is a flash crowd? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
A sudden 10–100× spike (ticket sale, celebrity post) arriving in seconds.

</details>

<details>
<summary><strong>Q4. Why is autoscaling alone not enough for a 50× spike? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Provisioning takes minutes; the spike arrives in seconds.

</details>

<details>
<summary><strong>Q5. Ticket sale: normal 2k RPS, spike 100k. Outline defenses. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
CDN page, waiting room admit rate, queue reservations, pre-scale, rate limits, 503 shedding.

</details>

<details>
<summary><strong>Q6. How does a queue help during a spike? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Accept fast, process at sustainable backend rate; smooths the burst.

</details>

<details>
<summary><strong>Q7. When do you pre-scale vs rely on autoscale? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Pre-scale for known events; autoscale for organic growth and moderate peaks.

</details>

<details>
<summary><strong>Q8. What do you return when shedding? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
503 with Retry-After (or 429 per user)—never hang until crash.

</details>

<details>
<summary><strong>Q9. Why does utilization near 100% fail catastrophically? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Queueing delay rises steeply ($1/(1-\rho)$); small bursts → large latency → retries.

</details>

<details>
<summary><strong>Q10. Is the busy-hour 2–3× the same as a flash crowd? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No—diurnal is predictable; flash crowds are orders of magnitude and faster than scale-out.

</details>

<details>
<summary><strong>Q11. How can retries make a spike worse? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Timed-out clients retry, multiplying offered load on an already saturated system.

</details>

<details>
<summary><strong>Q12. What features should you disable at peak? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Non-essential: recommendations, reviews, expensive personalization—keep checkout/core path.

</details>

---

## Interview questions

> [!interview]
> **Why does running a cluster at 95% utilization at expected peak cause catastrophic outages?**  
> By M/M/1 queueing intuition, wait time scales as $1/(1-\rho)$—at 95% utilization, queue wait is $20\times$ baseline. Any tiny burst pushes latency past client timeouts, triggering retry storms that multiply load on an already saturated system.

> [!interview]
> **How do you handle a known 50× flash crowd like a concert ticket drop when autoscaling is too slow?**  
> Pre-scale the fleet ahead of the scheduled drop, offload static/catalog reads to a CDN, place a virtual waiting room / token gate in front of checkout, buffer non-blocking work in queues, and shed excess load with `503 + Retry-After`.

> [!interview]
> **Which features should you shed first during an unexpected traffic spike?**  
> Disable non-essential, expensive features (personalized recommendations, analytics, review sorting) via feature flags while preserving the core revenue/safety path (login, add-to-cart, checkout).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Peak vs Average Traffic Quiz](/practice/quizzes/est-peak-vs-average-traffic/).

<details>
<summary><strong>1. What is the difference between a diurnal peak and a flash crowd?</strong></summary>

A diurnal peak is a predictable daily busy-hour curve (typically 2×–3× average); a flash crowd is a sudden 10×–100× spike in seconds from a ticket drop, launch, or viral post.
</details>

<details>
<summary><strong>2. If expected peak is 10,000 RPS and you target ~67% utilization (1.5x headroom), what capacity should you provision?</strong></summary>

`10,000 × 1.5 = 15,000 RPS` provisioned capacity.
</details>

<details>
<summary><strong>3. Why do client retries make an overload spike worse?</strong></summary>

When saturated servers time out, clients immediately retry, multiplying the offered load (e.g., 3 retries = 4× traffic) unless bounded by exponential backoff, jitter, and circuit breakers.
</details>

<details>
<summary><strong>4. What HTTP status code and header should you return when shedding load gracefully?</strong></summary>

`503 Service Unavailable` with a `Retry-After` header (or `429 Too Many Requests` for per-user rate limiting)—never hang connections until OOM.
</details>

<details>
<summary><strong>5. When should you pre-scale vs rely on autoscaling?</strong></summary>

Pre-scale for known scheduled events (launches, ticket sales, Black Friday); rely on autoscaling for gradual organic growth and moderate diurnal curves.
</details>

<details>
<summary><strong>6. How does a message queue help survive a write spike?</strong></summary>

It decouples ingestion from processing—the API accepts and enqueues requests quickly while backend workers drain the queue at a steady, sustainable DB rate.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Peak vs Average Traffic — Master Cheat Sheet
> ### 1. Core Sizing Formula
> - `Capacity = RPS_avg × peak_factor × headroom (1.3–1.5×)`
> - **Target Peak Utilization:** `60–70%` (queue wait factor $1/(1-\rho) \approx 2.5\text{–}3.3\times$)
>
> ### 2. Diurnal Peak vs Flash Crowd
> - **Diurnal:** `2×–3×` average, predictable daily curve → autoscale + headroom
> - **Flash Crowd:** `10×–100×` in seconds → faster than autoscaling!
>
> ### 3. Spike Survival Toolkit Checklist
> - [ ] Pre-scale before known launches and marketing pushes
> - [ ] Offload reads to CDN and gate bursts with a waiting room
> - [ ] Buffer writes in queues; enforce `429` / `503 + Retry-After` load shedding
> - [ ] Shed non-essential features (recommendations) to protect the core path

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-004.pdf](/notes/system-design/SD-D-004.pdf).

---

## Sources

- Google SRE — load shedding / overload.
- [SD-D-004.pdf](/notes/system-design/SD-D-004.pdf).

---

## Next

Next comes [Lesson 05: Read/Write Ratio](../05-read-write-ratio/README.md). See [the track overview](../README.md) for the whole series.
