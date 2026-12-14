# Lesson 14: Throttling vs Rate Limiting vs Quotas — Free & Paid Tiers, Monthly Limits

<!-- hero: hld -->
**Track 03: API Design · Lesson 14 of 23** · Prerequisites: [Lesson 13: Distributed Rate Limiting](../13-distributed-rate-limiting/README.md), [Lesson 12: Rate Limiting Algorithms](../12-rate-limiting-algorithms/README.md) · Estimated Reading Time: 31 minutes · Target Audience: Backend and product engineers designing free/paid API tiers with fair multi-tenant enforcement and billing-grade usage accounting.

> [!sixty]
> 1. **Name the exact mechanism.** Rate limiting rejects excess bursts now (`429`); throttling queues or delays them; load shedding drops low-priority work when the server is unhealthy; quotas cap total consumption over days or months.
> 2. **Rate limits shape speed; quotas cap volume.** A free-tier user capped at 5 RPS without a daily quota can burn $5 \times 86{,}400 = 432{,}000$ requests/day while staying under the rate limit.
> 3. **Keep Redis for fast checks, never as the billing source of truth.** Stream usage events to a durable store for invoicing and reconcile Redis periodically so a cache failover never resets quotas or leaks revenue.
> 4. **Isolate tiers and shed low-priority traffic first.** Separate worker pools and queues for free vs paid tenants so a free-tier spike never degrades paid p99 latency.
> 5. **Reset on per-tenant billing anchors and warn early.** Emit 80% and 100% warnings via headers/email, enforce hard caps (`402`/`429`) on free tiers, and use soft overage billing for paid tiers.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-014.pdf](/notes/system-design/SD-C-014.pdf)

## Roadmap

Every multi-tier API balances short-term burst protection against long-term plan entitlements and billing accuracy.

After this lecture you will be able to:
- Distinguish rate limiting, throttling, load shedding, and quotas by time scale, trigger, and client response.
- Stack fast Redis edge checks with a durable usage stream and periodic reconciliation for billing-grade quotas.
- Isolate free and paid worker pools so noisy neighbors cannot degrade paid SLOs.
- Design hard vs soft quota policies, 80%/100% warnings, and per-tenant billing-anchor resets.

> [!key]
> Rate limiting rejects short-term bursts (`429`), throttling delays them, load shedding protects overloaded servers, and quotas enforce long-term plan budgets using a durable usage store reconciled with fast Redis counters.

> [!NOTE]
> **The Golden Rule of Tiers & Quotas:** A per-second limit shapes **speed**; a quota caps **total consumption**. Without a daily/monthly quota, a free user at 5 RPS burns $5 \times 86{,}400 = 432{,}000$ requests/day while “within rate limit.” Keep Redis for **fast checks** and a durable event store as the **billing source of truth**, reconciled periodically.

---

## 1. Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Rate limiting** | Reject above short-term rate (`429`) | 100 req/min → excess denied now |
| **Throttling** | Slow/queue excess; work still completes | Delay bursts; drain steadily |
| **Load shedding** | Drop low-priority when **server** unhealthy | CPU 95% → drop free/batch first |
| **Quota** | Long-term plan budget (day/month) | Free 1,000/day; paid 1M/month |

People often say “throttling” for rate limiting—**say which you mean**.

---

## 2. Component Breakdown, Anatomy & Observability Gap

```mermaid
flowchart TD
    RL["Rate limiting: over limit → 429 now"] --> TH["Throttling: over limit → queue/delay"]
    TH --> LS["Load shedding: overloaded → drop free, protect paid"]
```

Gateway path: **(1) rate limit → (2) quota → (3) forward**. Redis `usage:t42:2026-11` for fast INCR; Kafka/stream → durable usage store → billing; reconcile Redis from store.

> [!model]
> Think of a **rate limit** as a highway speed limit (55 mph), **throttling** as a ramp meter that holds cars briefly before merging, **load shedding** as closing the on-ramp to non-emergency vehicles during an accident, and a **quota** as your monthly fuel allowance.

> [!pitfall]
> **Treating Redis as the billing source of truth.** If a Redis quota node fails over and resets counters to zero, free users get unlimited calls and paid overage usage disappears from invoices. Always append usage events to a durable stream and reconcile Redis from that store.

> [!WARNING]
> **The Observability Gap:** Redis quota gauges show “soft” usage; invoices use the **durable store**. If you only graph Redis, a node failover that resets counters looks like “customers under quota” while billing later surprises them—or vice versa. Alert on **reconcile lag** and **Redis vs store delta**, not only on `429`s.

---

## 3. Mathematical Model & Worked Example

**Free tier:** 5 RPS rate limit, 1,000 req/day hard quota.

Time to burn daily quota at cap:

$$
t = \frac{1000}{5} = 200\ \text{s} \approx 3\ \text{min } 20\ \text{s}
$$

Without quota, same 5 RPS all day:

$$
5 \times 86{,}400 = 432{,}000\ \text{req/day}
$$

**Paid tier:** 100 RPS, 1,000,000/month soft quota:

$$
t_{1M} = \frac{1{,}000{,}000}{100} = 10{,}000\ \text{s} \approx 2.8\ \text{hours}
$$

| | Free | Paid |
| :--- | :--- | :--- |
| Quota | 1,000 / day | 1,000,000 / month |
| Rate | 5 / s | 100 / s + bursts |
| Over quota | Hard `429`/`402` + upgrade | Soft: overage billing |

**Headroom:** Warn at 80% and 100% via email + headers.

---

## 4. Metrics, Percentiles & Distributions

| Metric | Meaning |
| :--- | :--- |
| Rate-limit `429` vs quota `402`/`429` | Speed vs budget exhaustion |
| Usage % of quota p50/p95 | Plan fit |
| Reconcile lag | Billing risk |
| Shed counts by tier | Fairness under load |

---

## 5. Compounding Effects at Scale

Shared queue across tiers: free burst fills workers → paid p99 explodes.

$$
\text{Paid latency} \uparrow\ \text{as}\ \rho_{\text{shared}} \to 1
$$

Isolate pools: e.g. 40 paid workers / 10 free workers so free can only saturate its slice.

| Isolation | Free spike effect on paid |
| :--- | :--- |
| Shared queue | Severe |
| Separate queues | Contained |
| Separate worker pools | Strong |
| Shed free first | Protects paid SLO |

---

## 6. Numbers Every Backend Engineer Must Know

| Item | Value |
| :--- | :--- |
| Warn thresholds | 80%, 100% |
| Hard vs soft | Free hard; paid soft often |
| Reset | Per-tenant **billing anchor**, not global 1st |
| 402 | Payment Required (upgrade) vs 429 “retry later” |

---

## 7. Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant C as Client
    participant GW as API gateway
    participant Back as Redis / Usage Store

    C->>GW: request
    GW->>Back: rate limit + quota INCR
    GW-->>C: 429/402 or forward
    GW->>Back: stream → durable append
    Note over Back: periodic Redis ↔ store reconcile
```

Rate limit vs quota:

| | Rate limit | Quota |
| :--- | :--- | :--- |
| Time scale | Seconds–minutes | Days–months |
| Purpose | Protect from bursts | Enforce business plan |
| Counting | Fast, approx OK | Durable, exact |
| Exceeded | `429`, retry seconds | `429`/`402` or overage until next period |

---

## 8. Hierarchical Budgets & Capacity Sizing

| Layer | Budget |
| :--- | :--- |
| Edge rate | Per-tier RPS + burst |
| Period quota | Plan entitlement |
| Worker pools | Paid vs free capacity split |
| Shed order | Background → free → paid last |

---

## 9. Top Engineering Mitigation Techniques

1. Stack rate limit + quota + shedding.
2. Redis fast path + durable events + reconcile.
3. Billing-anchor resets.
4. 80/100% warnings; hard free / soft paid.
5. Separate queues/pools per tier.

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Impact:** Redis quota node died; all free-tier counters reset to 0 → customers got a free full day; paid soft limits under-counted → six-figure unbilled usage.

```mermaid
sequenceDiagram
    participant GW
    participant Redis
    participant Bill as Billing
    Note over Redis: node fail, counters lost
    GW->>Redis: INCR from 0 again
    Note over GW: tenants “under quota”
    Bill->>Bill: durable stream incomplete for gap
    Note over Bill: revenue leak / trust incident
```

**Fix:** Durable usage stream always on the write path; rebuild Redis from store; never treat Redis as billing SoT.

---

## 11. Multi-Language Production Code

````carousel
```go
package quotas

type Decision int

const (
	Allow Decision = iota
	RateLimited
	QuotaExceeded
)

func Check(rateOK, underQuota, soft bool) Decision {
	if !rateOK {
		return RateLimited
	}
	if underQuota || soft {
		return Allow // soft: allow overage, bill later
	}
	return QuotaExceeded
}
```
<!-- slide -->
```typescript
export type Tier = "free" | "paid";

export function overQuotaResponse(tier: Tier): { status: number; code: string } {
  if (tier === "free") return { status: 402, code: "quota_exceeded_upgrade" };
  return { status: 200, code: "quota_overage_billing" }; // soft: still serve
}

export function warnThreshold(used: number, limit: number): 0 | 80 | 100 {
  const pct = (used / limit) * 100;
  if (pct >= 100) return 100;
  if (pct >= 80) return 80;
  return 0;
}
```
<!-- slide -->
```python
from dataclasses import dataclass

@dataclass
class Plan:
    rps: float
    quota: int
    soft: bool
    billing_anchor_day: int  # 1-28

FREE = Plan(rps=5, quota=1_000, soft=False, billing_anchor_day=1)
PAID = Plan(rps=100, quota=1_000_000, soft=True, billing_anchor_day=14)

def decide(rate_ok: bool, used: int, plan: Plan) -> str:
    if not rate_ok:
        return "429_rate"
    if used < plan.quota:
        return "allow"
    return "allow_overage" if plan.soft else "402_quota"
```
<!-- slide -->
```csharp
public sealed record Plan(double Rps, long Quota, bool SoftLimit, int BillingAnchorDay);

public static class QuotaDecision
{
    public static string Decide(bool rateOk, long used, Plan plan) =>
        !rateOk ? "429_rate"
        : used < plan.Quota ? "allow"
        : plan.SoftLimit ? "allow_overage"
        : "402_quota";
}
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
python -c "print('burn seconds', 1000/5); print('day without quota', 5*86400)"
python -c "print('hours for 1M at 100/s', 1_000_000/100/3600)"
```

---

## 13. Common Mistakes to Avoid

- Quota only in Redis (failover resets / loses billable usage).
- Resetting everyone on the 1st, not billing anchors.
- Cutting paid customers with bare `429` and no warning.
- One shared queue for all tiers.
- Rate limit alone without quota on free tier.

---

## 14. Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Rate limiting** | Reject above short-term rate |
| **Throttling** | Slow or queue instead of reject |
| **Load shedding** | Drop low-priority when overloaded |
| **Quota** | Long-term budget per plan |
| **Billing anchor** | Tenant's own period start |
| **Reconcile** | Correct fast counter from durable store |
| **Hard / soft limit** | Stop vs overage bill |
| **402** | Payment Required |

---

## 15. Complete 12 System Design Interview Q&As

<details>
<summary><strong>Q1. Throttling vs rate limiting? [BASIC]</strong></summary>

Rate limiting rejects with `429`. Throttling slows/queues so work completes later. Load shedding drops low-priority based on server health.

</details>

<details>
<summary><strong>Q2. Quotas vs rate limits? [BASIC]</strong></summary>

Rate limits: seconds, protect bursts, approx OK. Quotas: days/months, enforce plan/billing, need durable exact counts.

</details>

<details>
<summary><strong>Q3. What is load shedding? [BASIC]</strong></summary>

When the server is overloaded, drop low-priority work (batch/free) even if clients are within their limits—to protect the rest.

</details>

<details>
<summary><strong>Q4. Hard vs soft quota? [BASIC]</strong></summary>

Hard: stop (`429`/`402`). Soft: keep serving and bill overage—typical for paid.

</details>

<details>
<summary><strong>Q5. Enforce 1,000,000 req/month? [SCENARIO]</strong></summary>

Redis per-tenant per-period counter at gateway; stream usage to durable store (billing SoT); reconcile; reset on billing anchor; warn 80/100%; hard/soft per plan.

</details>

<details>
<summary><strong>Q6. Redis quota node fails. Customers? [SCENARIO]</strong></summary>

With reconcile, rebuild from durable store—no reset to zero. Gap usage still in the stream; at worst slight overage before catch-up.

</details>

<details>
<summary><strong>Q7. Free users slow paid during spikes. Fix? [SCENARIO]</strong></summary>

Isolate tiers (queues/pools + per-tier rates). Under overload, shed background and free first.

</details>

<details>
<summary><strong>Q8. Design free 1k/day + paid 1M/month API. [SCENARIO]</strong></summary>

Free: 5 RPS + hard daily quota + `402` upgrade. Paid: 100 RPS + soft monthly quota + overage. Separate pools; headers for remaining quota.

</details>

<details>
<summary><strong>Q9. Free user at 5 RPS—why still need daily quota? [TRICKY]</strong></summary>

$5 × 86{,}400 = 432{,}000$/day. Rate shapes speed; quota caps consumption.

</details>

<details>
<summary><strong>Q10. When 402 instead of 429? [TRICKY]</strong></summary>

`429` = too fast, retry later (rate). Monthly quota exhausted → waiting seconds won't help; `402` + upgrade link. Some APIs use `429` for both with a clear `code`.

</details>

<details>
<summary><strong>Q11. Why billing anchors not calendar months? [TRICKY]</strong></summary>

Fairness and invoicing: a user who subscribed on the 14th expects a period from the 14th; a global 1st reset creates thundering herds and mid-cycle surprises.

</details>

<details>
<summary><strong>Q12. Can throttling replace quotas? [TRICKY]</strong></summary>

No. Throttling changes latency/shape of traffic; it does not bind total monthly cost. Abusive clients can still consume huge volume slowly.

</details>

---

## Interview questions

> [!interview]
> **How do rate limiting, throttling, load shedding, and quotas differ?**  
> Rate limiting rejects requests above a short-term rate (`429`); throttling delays or queues excess requests so work still completes; load shedding drops low-priority traffic based on **server health** (e.g., CPU at 95%); and quotas enforce long-term (daily/monthly) plan budgets backed by durable counting.

> [!interview]
> **Why isn't a 5 RPS rate limit enough to protect a free tier?**  
> Rate limits only bound instantaneous speed. At 5 RPS sustained, a free user can still send $5 \times 86{,}400 = 432{,}000$ requests in a single day. You need a daily or monthly quota (e.g., 1,000 req/day) to cap total consumption and cost.

> [!interview]
> **How do you implement billing-grade monthly quotas without slowing down every API request?**  
> Check and increment a fast counter in Redis on the gateway hot path (`(1) rate limit -> (2) quota -> (3) forward`), asynchronously stream every usage event to a durable log/database as the billing source of truth, and periodically reconcile Redis from the durable store. Reset periods on each tenant's billing anchor rather than the 1st of the month.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Throttling, Rate Limiting & Quotas Quiz](/practice/quizzes/api-design-throttling-vs-rate-limiting-vs-quotas/).

<details>
<summary><strong>1. A free user is limited to 5 RPS with no daily quota. How many requests can they send in 24 hours?</strong></summary>

`5 × 86,400 = 432,000` requests/day while staying strictly within the 5 RPS rate limit.
</details>

<details>
<summary><strong>2. At a 5 RPS cap, how fast does a free user exhaust a 1,000 req/day hard quota?</strong></summary>

`1,000 / 5 = 200` seconds (3 minutes 20 seconds).
</details>

<details>
<summary><strong>3. When should you return HTTP 402 Payment Required instead of 429 Too Many Requests?</strong></summary>

When a tenant's long-term monthly/daily quota is exhausted—waiting a few seconds won't help, so `402` (or `429` with a clear error code) signals that they need to upgrade their plan or enable overage billing.
</details>

<details>
<summary><strong>4. Why should monthly quotas reset on per-tenant billing anchors instead of the 1st of every calendar month?</strong></summary>

A customer who subscribes on the 14th expects a full cycle from the 14th to the 14th, and per-tenant anchors avoid a massive thundering herd of simultaneous quota resets on the 1st.
</details>

<details>
<summary><strong>5. How do you prevent a free-tier traffic spike from degrading paid-tier p99 latency?</strong></summary>

Isolate tiers into separate queues and worker pools (e.g., 40 paid workers vs 10 free workers) and configure load shedding to drop background and free-tier work first.
</details>

<details>
<summary><strong>6. What happens if you store monthly quotas only in Redis and the Redis node fails over?</strong></summary>

Counters can reset to zero, giving free users unthrottled usage and causing six-figure unbilled overage on paid plans. Always stream usage to a durable store and reconcile Redis from it.
</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Throttling vs Rate Limiting vs Quotas — Master Cheat Sheet
> ### 1. The Four Mechanisms
> - **Rate Limiting:** Short-term speed cap $\implies$ reject excess with `429`.
> - **Throttling:** Queue or delay excess $\implies$ work still completes.
> - **Load Shedding:** Server overloaded $\implies$ drop background/free first.
> - **Quota:** Long-term day/month budget $\implies$ `402`/`429` (hard) or overage billing (soft).
>
> ### 2. Gateway Stack & Data Flow
> - **Hot Path:** `(1) rate check -> (2) quota check -> (3) forward`.
> - **Accounting:** Redis for fast checks + durable event stream as billing SoT + periodic reconcile.
> - **Math:** $5\text{ RPS} \times 86{,}400 = 432{,}000\text{ req/day}$ without a quota.
>
> ### 3. Tier Design Checklist
> - [ ] Pair per-second rate limits with daily/monthly quotas on free tiers
> - [ ] Isolate paid and free worker pools; shed free/background traffic first
> - [ ] Emit 80% and 100% quota warnings and reset on per-tenant billing anchors

---

## Free PDF notes

[SD-C-014.pdf](/notes/system-design/SD-C-014.pdf)

---

## Sources

- [Stripe billing & usage](https://stripe.com/docs/billing) — anchors and metered ideas.
- [Google Cloud quotas](https://cloud.google.com/docs/quota) — rate vs quota mental model.

---

## Next

Next: [Lesson 15: API Authentication](../15-api-authentication/README.md). Track: [API Design overview](../README.md).
