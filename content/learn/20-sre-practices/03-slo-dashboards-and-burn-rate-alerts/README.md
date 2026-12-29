# SLO Dashboards and Multi-Burn-Rate Alerting

<!-- hero: hld -->
**Track 20: SRE Practices · Lesson 4 of 9** · Prerequisites: [02-error-budgets](../02-error-budgets/README.md), [12-observability-deep-dive/06-alerting-and-on-call-basics](../../12-observability-deep-dive/06-alerting-and-on-call-basics/README.md)

> [!sixty]
> 1. **Alert on error-budget burn rate ($B$), not static thresholds.** Static `error_rate > 5%` alerts miss subtle `0.72%` leaks on a `99.95%` SLO while paging noisily on 10-second restarts.
> 2. **At $B = 14.4\times$, you burn 2% of a 30-day budget in 1 hour.** That gives you `720h / 14.4 = 50 hours` to total exhaustion—fast enough to wake a human immediately.
> 3. **Pair every Long Window with a Short Window (`1h AND 5m`, `6h AND 30m`).** Without the 1:12 short window, a 5-minute outage keeps a 1-hour average firing for 55 minutes after recovery.
> 4. **Use Alertmanager `inhibit_rules` and minimum-RPS guards.** Suppress P2 (`6x`) alerts when P1 (`14.4x`) is firing, and require minimum traffic so 1 failed request at 3 AM doesn't page.
> 5. **Apply the exact same MWMBR math to Latency SLOs.** Measure `1 - (fast_bucket / count)` so slow HTTP 200s page just like HTTP 500s.

> [!TIP]
> **The Golden Rule of Burn Rate Alerting:**
> **Alert on the rate of budget consumption, not static metric thresholds.** A naive alert on "Error rate > 1%" either pages you for brief, harmless 30-second spikes (alert fatigue) or remains silent while a subtle 0.2% background leak drains your entire quarterly error budget before Monday morning. Use **Multi-Window Multi-Burn-Rate alerts** to wake on-call engineers only when an active incident is burning through meaningful fractions of your budget right now.

## Roadmap

Static threshold alerts force an impossible trade-off between alert fatigue and silent SLO exhaustion. Multi-Window Multi-Burn-Rate (MWMBR) alerting ties every page directly to how fast your error budget is disappearing right now.

After this lecture you will be able to:
- Calculate burn-rate thresholds ($14.4\times$, $6\times$, $2\times$), budget consumed, and time-to-exhaustion for any SLO.
- Explain why pairing a Long Window with a 1:12 Short Window (`1h/5m`, `6h/30m`) prevents 55-minute post-recovery alert lingering.
- Implement MWMBR Prometheus alerting rules for both Availability and Latency SLOs with low-traffic guards and Alertmanager inhibition.
- Design a Grafana SLO dashboard surfacing 30-day SLI, remaining error budget, and multi-window burn rates.

> [!key]
> Alert only when both a Long Window and a 1:12 Short Window exceed your burn-rate threshold (`14.4x` P1 page, `6x` P2 page, `2x` P3 ticket), protected by low-traffic guards and Alertmanager inhibition.

<!-- play: learn-obs-budget-lab -->

---

## 1. What Burn-Rate Alerting Is, and What It Isn't

A **Burn Rate ($B$)** is the speed at which a service consumes its error budget relative to its SLO compliance window. At $B = 1.0$, a 30-day error budget lasts exactly 30 days. At $B = 14.4$, you burn through **2% of your 30-day budget in 1 hour** and will exhaust 100% of the budget in 50 hours.

MWMBR alerting is **not** a static threshold like `error_rate > 5%` or `cpu > 85%`. Static thresholds are decoupled from your SLO: a `5%` threshold is wildly too high for a `99.95%` SLO (where `0.72%` errors already burn budget at `14.4x`), and wildly too noisy during brief 10-second restarts.

| Term | Precise Meaning | Concrete Example (30d @ 99.9% SLO) |
| :--- | :--- | :--- |
| **Burn Rate ($B$)** | Ratio of current error rate to the SLO's allowed error rate: $e_{\text{actual}} / (1 - \text{SLO})$. | `1.44%` error rate against `0.1%` allowed = **$14.4\times$ burn rate**. |
| **Long Window ($W_L$)** | Rolling window confirming meaningful budget consumption has occurred. | `1h` window at $B = 14.4\times$ proves `2%` of the 30d budget was burned. |
| **Short Window ($W_S$)** | Recent rolling window (typically $W_L / 12$) confirming the outage is **still active**. | `5m` window ensures the page auto-resolves within 5m once fixed. |
| **Reset Time** | How long an alert keeps firing after an incident is mitigated. | Single `1h` window = 55m false alarm; `1h AND 5m` = **5m reset**. |
| **Page vs. Ticket** | High burn rates ($B \ge 6\times$) page humans; slow leaks ($B = 1\times - 2\times$) file tickets. | $14.4\times$ pages phone; $2\times$ creates a Jira ticket. |

### Why It Matters

1. **Catches Subtle Partial Degradations:** A `0.96%` failure affecting only Safari users slips under a static `5%` alert for weeks, but triggers a `9.6x` burn-rate alert within hours.
2. **Eliminates Post-Fix Alert Lingering:** Pairing a long window (`1h`) with a short window (`5m`) causes alerts to auto-resolve within 5 minutes of recovery instead of lingering for 55 minutes.
3. **Scales Uniformly Across All SLO Tiers:** Whether a service has a `99%`, `99.9%`, or `99.99%` SLO, the exact same burn-rate multipliers (`14.4x`, `6x`, `2x`) apply automatically.

---

## 2. Anatomy: Burn Rate Scenarios & Multi-Window Gate

```mermaid
flowchart TD
    subgraph BudgetDrain["30-Day Error Budget Drain Scenarios"]
        Normal["Burn Rate 1.0: Drains 100% in 30 Days - Ideal"]
        Ticket["Burn Rate 2.0: Drains 10% in 3 Days - Create Ticket"]
        PageSlow["Burn Rate 6.0: Drains 5% in 6 Hours - Page High"]
        PageFast["Burn Rate 14.4: Drains 2% in 1 Hour - Page Critical"]
    end
```

### The Multi-Window Evaluation Gate

```mermaid
flowchart TD
    LongWindow["Long Window 1h:\nBurn Rate > 14.4?"]
    ShortWindow["Short Window 5m:\nBurn Rate > 14.4?"]
    Trigger["AND Condition:\nBoth Windows True?"]
    PageEngineers["DISPATCH PAGERDUTY\nALERT"]
    AutoResolve["AUTO-RESOLVE\nWITHIN 5m"]

    LongWindow -->|Yes| Trigger
    ShortWindow -->|Yes| Trigger
    Trigger -->|Both True| PageEngineers
    Trigger -->|Short Recovers| AutoResolve
```

### Google SRE Burn Rate Alerting Matrix (30-Day Window)

| Severity | Action | Budget Consumed | Burn Rate ($B$) | Long Window | Short Window | Notification Channel |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **P1 - Critical** | **Page Human** | **2%** | **14.4x** | 1 hour | 5 minutes | PagerDuty (Phone / SMS) |
| **P2 - High** | **Page Human** | **5%** | **6.0x** | 6 hours | 30 minutes | PagerDuty (SMS) |
| **P3 - Warning** | **Create Ticket** | **10%** | **2.0x** | 3 days | 6 hours | Jira / Slack Channel |
| **P4 - Low** | **Weekly Review** | **10%** | **1.0x** | 30 days | 3 days | SRE Weekly Digest |

> [!WARNING]
> **The #1 Trap: Alerting on a Single Long Window Without a Short Window**
> If you alert solely on `error_rate[1h] > 14.4 * (1 - SLO)`, an outage from 10:00 to 10:05 leaves the 1-hour rolling average elevated until 11:05. Your on-call engineer receives repeat pages for 55 minutes *after* production is already healthy! Always require `AND error_rate[5m] > threshold`.

> [!model]
> Think of **MWMBR alerting as a dual-key fuel-leak alarm**: the **Long Window** (`1h`) confirms a meaningful chunk of fuel (`2%`) was actually lost, while the **Short Window** (`5m`) confirms the leak is still actively pouring right now.

> [!pitfall]
> **Deploying burn-rate rules without a minimum-RPS or minimum-error-count guard.** At 3 AM when traffic drops to 2 requests/minute, a single failed request yields a `10%` 5-minute error rate (`100x` burn rate on a `99.9%` SLO) and wakes the on-call engineer for one transient blip.

---

## 3. Mathematical Model: Burn Rate, Thresholds, and Exhaustion Time

### 1. Burn Rate & Instantaneous Error Rate Threshold

$$B = \frac{e_{\text{actual}}}{1 - \text{SLO}}, \qquad e_{\text{threshold}} = B \times (1 - \text{SLO})$$

### 2. Time-to-Exhaustion & Budget Fraction Consumed

$$T_{\text{exhaust}} = \frac{W}{B}, \qquad F_{\text{consumed}} = \frac{B \times t}{W}$$

Where $W$ is the SLO window (e.g., $720\text{ hours}$ for 30 days) and $t$ is the duration of the outage.

### Worked Numerical Example

For a **99.95% SLO** ($\text{SLO} = 0.9995$, allowed error rate $= 0.0005 = 0.05\%$) over $W = 720\text{ hours}$:
1. **P1 Critical Error Rate Threshold ($B = 14.4$):**
   $$e_{\text{threshold}} = 14.4 \times 0.0005 = 0.0072 = 0.72\%$$
   Even a `0.72%` error rate triggers a P1 page within 5–60 minutes.
2. **Budget Consumed in 1 Hour at $B = 14.4$:**
   $$F_{\text{consumed}} = \frac{14.4 \times 1\text{h}}{720\text{h}} = 0.02 = 2.0\%$$
3. **Time to Total Exhaustion at $B = 14.4$:**
   $$T_{\text{exhaust}} = \frac{720\text{h}}{14.4} = 50 \text{ hours}$$
   Notice why `14.4x` is Google SRE's magic number: `2%` of 720h in 1h gives `720 / (1 / 0.02) = 14.4`!

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert / Action Trigger |
| :--- | :--- | :--- |
| **1h / 5m Burn Rate** | Fast-burn indicator for acute outages. | Page P1 when both `1h` and `5m` exceed `14.4x`. |
| **6h / 30m Burn Rate** | Medium-burn indicator for partial degradations. | Page P2 when both `6h` and `30m` exceed `6.0x`. |
| **3d / 6h Burn Rate** | Slow-leak indicator catching silent 0.2%–0.3% regressions. | File P3 Jira ticket when both exceed `2.0x`. |
| **Latency Burn Rate** | Same MWMBR math applied to slow-request ratio (`1 - fast_bucket / count`). | Page when slow requests burn $> 2\%$ of latency budget in 1h. |
| **Alert Precision (%)** | Ratio of pages corresponding to real user-impacting incidents. | Target $> 85\%$ precision; tune `for:` or add min-RPS guards if lower. |

### Worked Example: Latency Burn Rate

Suppose your latency SLO is **99.0% of requests $\le 300\text{ms}$** (allowed slow-request budget $= 1\% = 0.01$).
If for the last 1 hour and last 5 minutes, `14.4%` of requests take $> 300\text{ms}$:
$$B_{\text{latency}} = \frac{0.144}{0.01} = 14.4\times$$
The Latency MWMBR rule fires a P1 page even though HTTP status codes are `200 OK`!

---

## 5. Compounding & Failure Modes

How do different alerting strategies perform against real production failure modes?

| Failure Mode | Static `err > 5%` | Single `1h` Window | Single `5m` Window | Google MWMBR (`1h+5m` & `6h+30m`) |
| :--- | :--- | :--- | :--- | :--- |
| **100% Outage (2 min)** | Pages unnecessarily | Misses or lingers 58m | Pages on noise | Absorbed safely ($<0.1\%$ budget) |
| **100% Outage (5 min)** | Pages | Lingers 55m after fix | Pages | Pages at ~2m, **auto-resolves in 5m** |
| **1.5% Partial Bug (2h)** | **SILENT** (misses!) | Pages (lingers 1h) | Flaps repeatedly | Pages P1 within 1h; zero flapping |
| **0.8% Browser Bug (3d)** | **SILENT** (burns 100%!) | **SILENT** ($<14.4\times$) | **SILENT** | Caught by `6h/30m` ($8\times > 6\times$) in 3h |

---

## 6. Numbers Every Engineer Must Know

| Item | Typical Value | Implication |
| :--- | :--- | :--- |
| **Fast-Burn Multiplier** | `14.4x` (`1h` / `5m`) | Burns 2% of 30d budget in 1h; exhausts 100% in 50h. |
| **Slow-Burn Multiplier** | `6.0x` (`6h` / `30m`) | Burns 5% of 30d budget in 6h; exhausts 100% in 5 days. |
| **Ticket Multiplier** | `2.0x` (`3d` / `6h`) | Burns 10% of 30d budget in 3d; exhausts 100% in 15 days. |
| **Short-to-Long Window Ratio** | `1 : 12` (e.g., 5m : 1h) | Guarantees alert clears within ~8% of the long window after recovery. |
| **Minimum Traffic Guard** | `rate(total[5m]) > 0.1` | Prevents 1 single failed request at 3 AM from triggering a 100% error spike. |

---

## 7. Protocol / Mechanism Deep Dive: Multi-Window Alert Lifecycle

**Phase 1: Fast Burn Triggers Page**

```mermaid
sequenceDiagram
    autonumber
    participant Prom as Prometheus Engine
    participant AM as Alertmanager
    participant PD as PagerDuty On-Call

    Note over Prom: T=0m: Bad deploy -> 2.0% errors (20x burn)
    Note over Prom: T=45m: 1h & 5m windows both > 14.4x
    Prom->>AM: Fire ErrorBudgetBurnRateFast
    AM->>PD: Page Primary On-Call Engineer
```

**Phase 2: Rollback & Short-Window Auto-Resolve**

```mermaid
sequenceDiagram
    autonumber
    participant App as Checkout Service
    participant Prom as Prometheus Engine
    participant AM as Alertmanager

    Note over App: T=50m: Rollback drops errors to 0.01%
    Prom->>Prom: T=55m: 5m window drops to 0.1x (< 14.4x)
    Prom->>AM: Send RESOLVED (even while 1h > 14.4x)
```

| Question | SRE Design Answer |
| :--- | :--- |
| **Why `1:12` ratio between short and long windows?** | It ensures that once the incident is fixed, the short window drops below threshold in ~5 minutes (for 1h) or 30 minutes (for 6h), preventing lingering pages. |
| **How do we handle low-traffic night hours?** | Add a minimum request-rate guard (`and sum(rate(http_requests_total[5m])) > 0.5`) or pair with synthetic probes so 1 failed request doesn't page at 3 AM. |
| **Should P1 and P2 alerts use `inhibit_rules`?** | Yes! Configure Alertmanager `inhibit_rules` so an active P1 (`14.4x`) suppresses the redundant P2 (`6x`) alert for the same service. |
| **When NOT to use MWMBR?** | For non-SLO infrastructure capacity warnings (e.g., "TLS cert expires in 7 days" or "Disk will fill in 4 hours")—those need predictive linear-regression tickets, not burn-rate pages. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Recording Rules First** | Precompute `5m`, `30m`, `1h`, `6h`, `3d` error ratios before evaluating alert rules. | `PrometheusRule` recording group. |
| **Inhibition Rules** | Suppress P2 (`6x`) when P1 (`14.4x`) is already firing for the same `service`. | Alertmanager `inhibit_rules`. |
| **Runbook Annotation** | Every burn-rate alert must carry `summary`, `description`, and `runbook_url`. | CI `promtool check rules` validation. |
| **Maintenance Silencing** | Filter out planned maintenance traffic or mute via Alertmanager silence API. | `maintenance!="true"` label or AM silence. |
| **Grafana 3-Panel Layout** | Always show 30d SLI Gauge, Remaining Budget %, and Burn-Rate Timeline together. | Standardized Terraform Grafana module. |

---

## 9. Top Mitigations for Alerting Anti-Patterns

1. **Delete All Static `error_rate > X%` Pages:** Replace them with MWMBR rules tied directly to your service's SLO.
2. **Always Pair Long + Short Windows:** Never deploy a `1h` or `6h` burn-rate alert without its `5m` or `30m` short-window counterpart.
3. **Add Minimum-Traffic Guards for Low-RPS Services:** Require `sum(rate(requests[5m])) > 0.2` (or use Laplace smoothing / synthetic traffic) to stop single-request false positives.
4. **Configure Alertmanager Inhibition:** Prevent P1 (`14.4x`), P2 (`6x`), and P3 (`2x`) from all firing simultaneously for the same outage.
5. **Apply MWMBR to Latency SLIs Too:** Use `1 - (rate(bucket{le="0.3"}) / rate(count))` as your latency error rate so slowdowns page just like `5xx`s.
6. **Lint Every `PrometheusRule` in CI:** Run `promtool test rules` with synthetic unit-test time series to prove alerts fire and auto-resolve as expected.

---

## 10. Production Reference / War Story: The 3-Day Silent Drain (`INC-7104`)

```text
INCIDENT SUMMARY: INC-7104
SEVERITY: P1 - Silent Budget Depletion
IMPACT: 100% of quarterly error budget burned; $850,000 in enterprise SLA credit refunds owed.
ROOT CAUSE: Alerting configured on static "Error Rate > 5%". A 0.96% Safari-only failure persisted for 21 days.
```

### Incident Timeline

**Phase 1: Uncaught 0.96% Safari Outage**

```mermaid
sequenceDiagram
    autonumber
    participant App as Checkout Service
    participant Prom as Prometheus (Static > 5%)

    App->>App: Bad config breaks Safari (12% of users)
    Note over App: Overall error rate rises to 0.96%
    Prom->>Prom: Check static rule error_rate > 5%
    Note over Prom: 0.96% < 5.0% -> 0 alerts for 21 days!
```

**Phase 2: SLA Breach Discovered by Finance**

```mermaid
sequenceDiagram
    autonumber
    participant Finance as CFO & Clients
    participant SRE as On-Call Team
    participant Prom as Prometheus

    Finance->>SRE: Enterprise clients demand $850k SLA credits
    SRE->>Prom: Check 30d availability: 99.04% vs 99.90%
    Note over SRE: -960% error budget consumed silently
```

### Root Cause & Fix

- **The Flaw:** Static `> 5%` thresholds only catch catastrophic total outages; subtle `0.5% - 2%` degradations slip underneath and silently destroy the monthly error budget.
- **The Remediation:**
  1. Deleted all arbitrary static `error_rate > 5%` pages.
  2. Deployed Multi-Window Multi-Burn-Rate rules (`14.4x` P1, `6x` P2, `2x` P3).
  3. At a `99.9%` SLO, the `0.96%` failure rate equals a **9.6x burn rate**, which would have paged P2 within **3 hours** instead of running undetected for 21 days.

---

## 11. Multi-Language Production Code Tabs: Multi-Window Burn-Rate Evaluator

````carousel
```go
// burn_rate.go
package main

import "fmt"

type BurnWindow struct {
	LongRate  float64
	ShortRate float64
}

type BurnRule struct {
	Name       string
	Severity   string
	Multiplier float64
}

func EvaluateMWMBR(slo float64, w1h5m, w6h30m BurnWindow) (string, string) {
	allowedErr := 1.0 - slo
	fastThresh := 14.4 * allowedErr
	slowThresh := 6.0 * allowedErr

	if w1h5m.LongRate > fastThresh && w1h5m.ShortRate > fastThresh {
		return "FIRING", fmt.Sprintf("P1 PAGE: 14.4x burn rate (1h=%.4f, 5m=%.4f)", w1h5m.LongRate, w1h5m.ShortRate)
	}
	if w6h30m.LongRate > slowThresh && w6h30m.ShortRate > slowThresh {
		return "FIRING", fmt.Sprintf("P2 PAGE: 6.0x burn rate (6h=%.4f, 30m=%.4f)", w6h30m.LongRate, w6h30m.ShortRate)
	}
	return "OK", "Within error budget burn thresholds."
}

func main() {
	// Simulate 0.96% Safari bug (INC-7104) against 99.9% SLO
	status, msg := EvaluateMWMBR(0.999, BurnWindow{0.0096, 0.0096}, BurnWindow{0.0096, 0.0096})
	fmt.Printf("[%s] %s\n", status, msg)
}
```
<!-- slide -->
```typescript
// burn_rate.ts
interface WindowSample {
  longErrRate: number;
  shortErrRate: number;
}

export function evaluateBurnRate(
  slo: number,
  fastWindow: WindowSample,
  slowWindow: WindowSample
): { state: 'P1_PAGE' | 'P2_PAGE' | 'OK'; burnRate1h: number } {
  const budget = 1 - slo;
  const fastThreshold = 14.4 * budget;
  const slowThreshold = 6.0 * budget;

  if (fastWindow.longErrRate > fastThreshold && fastWindow.shortErrRate > fastThreshold) {
    return { state: 'P1_PAGE', burnRate1h: fastWindow.longErrRate / budget };
  }
  if (slowWindow.longErrRate > slowThreshold && slowWindow.shortErrRate > slowThreshold) {
    return { state: 'P2_PAGE', burnRate1h: fastWindow.longErrRate / budget };
  }
  return { state: 'OK', burnRate1h: fastWindow.longErrRate / budget };
}

console.log(evaluateBurnRate(0.999, { longErrRate: 0.0096, shortErrRate: 0.0096 }, { longErrRate: 0.0096, shortErrRate: 0.0096 }));
```
<!-- slide -->
```python
# burn_rate.py
from dataclasses import dataclass


@dataclass
class BurnEvaluation:
    severity: str
    burn_rate: float
    exhaustion_hours: float
    message: str


def evaluate_mwmbr(
    slo: float,
    err_1h: float,
    err_5m: float,
    err_6h: float,
    err_30m: float,
    window_hours: float = 720.0,
) -> BurnEvaluation:
    budget = 1.0 - slo
    burn_1h = err_1h / budget
    exhaust_h = window_hours / burn_1h if burn_1h > 0 else float("inf")

    if err_1h > 14.4 * budget and err_5m > 14.4 * budget:
        return BurnEvaluation("P1_PAGE", round(burn_1h, 2), round(exhaust_h, 1), "14.4x fast burn active")
    if err_6h > 6.0 * budget and err_30m > 6.0 * budget:
        return BurnEvaluation("P2_PAGE", round(err_6h / budget, 2), round(exhaust_h, 1), "6.0x slow burn active")
    return BurnEvaluation("OK", round(burn_1h, 2), round(exhaust_h, 1), "Burn rate nominal")


if __name__ == "__main__":
    res = evaluate_mwmbr(0.999, err_1h=0.0096, err_5m=0.0096, err_6h=0.0096, err_30m=0.0096)
    print(res)
```
<!-- slide -->
```csharp
// BurnRateEvaluator.cs
using System;

public record BurnResult(string Severity, double BurnRate, double ExhaustionHours);

public static class BurnRateEvaluator
{
    public static BurnResult Evaluate(double slo, double err1h, double err5m, double err6h, double err30m)
    {
        double budget = 1.0 - slo;
        double burn1h = err1h / budget;
        double exhaustHours = burn1h > 0 ? 720.0 / burn1h : double.PositiveInfinity;

        if (err1h > 14.4 * budget && err5m > 14.4 * budget)
            return new BurnResult("P1_PAGE", Math.Round(burn1h, 2), Math.Round(exhaustHours, 1));

        if (err6h > 6.0 * budget && err30m > 6.0 * budget)
            return new BurnResult("P2_PAGE", Math.Round(err6h / budget, 2), Math.Round(exhaustHours, 1));

        return new BurnResult("OK", Math.Round(burn1h, 2), Math.Round(exhaustHours, 1));
    }

    public static void Main()
    {
        var res = Evaluate(0.999, 0.0096, 0.0096, 0.0096, 0.0096);
        Console.WriteLine($"{res.Severity} | Burn={res.BurnRate}x | Exhausts in {res.ExhaustionHours}h");
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

### Declarative Prometheus Multi-Burn-Rate Alerting Rules

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: slo-burn-rate-alerts
  namespace: monitoring
spec:
  groups:
    - name: slo_burn_rate.rules
      rules:
        - record: job:http_error_rate:ratio_rate5m
          expr: sum by (service) (rate(http_requests_total{status=~"5.."}[5m])) / sum by (service) (rate(http_requests_total[5m]))
        - record: job:http_error_rate:ratio_rate30m
          expr: sum by (service) (rate(http_requests_total{status=~"5.."}[30m])) / sum by (service) (rate(http_requests_total[30m]))
        - record: job:http_error_rate:ratio_rate1h
          expr: sum by (service) (rate(http_requests_total{status=~"5.."}[1h])) / sum by (service) (rate(http_requests_total[1h]))
        - record: job:http_error_rate:ratio_rate6h
          expr: sum by (service) (rate(http_requests_total{status=~"5.."}[6h])) / sum by (service) (rate(http_requests_total[6h]))

        - alert: ErrorBudgetBurnRateFast
          expr: |
            (job:http_error_rate:ratio_rate1h{service="checkout-service"} > (14.4 * (1 - 0.999)))
            and
            (job:http_error_rate:ratio_rate5m{service="checkout-service"} > (14.4 * (1 - 0.999)))
          labels:
            severity: page
          annotations:
            summary: "Critical SLO Error Budget Burn Rate (14.4x)"
            runbook_url: "https://wiki.internal/ops/slo-burn-fast"
```

### Step 1: Query Current 1-Hour Burn Rate via Prometheus API

```bash
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=(sum(rate(http_requests_total{status=~"5.."}[1h])) / sum(rate(http_requests_total[1h]))) / (1 - 0.999)'
```

### Step 2: Test Dual-Window Condition Evaluation

```bash
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=((sum(rate(http_requests_total{status=~"5.."}[1h])) / sum(rate(http_requests_total[1h]))) / 0.001 > 14.4) and ((sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))) / 0.001 > 14.4)'
```

### Step 3: Validate Alert Rules Offline with `promtool`

```bash
promtool check rules slo-burn-rate-alerts.yaml
```

---

## 13. Common Mistakes to Avoid

1. **Using Static Error-Rate Thresholds (`err > 5%`):** Misses slow 0.5%–2% leaks that drain the entire budget.
2. **Omitting the Short Window:** Causes alerts to keep paging for 55+ minutes after an incident is resolved.
3. **Forgetting Low-Traffic Minimum RPS Guards:** Lets a single failed request at 3 AM trigger a `100%` 5-minute error rate page.
4. **Not Inhibiting Lower-Severity Burn Alerts:** Allows P1, P2, and P3 alerts to all fire simultaneously for one incident.
5. **Alerting Only on Errors and Ignoring Latency Burn:** Slow `200 OK` responses silently break user experience.
6. **Hardcoding `for: 15m` on Top of a `1h` Long Window:** Delays P1 detection unnecessarily; the long window already smooths spikes.
7. **Missing `runbook_url` Annotations:** Leaves the paged engineer hunting for wiki links at 3 AM.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Burn Rate ($B$)** | Speed of error budget consumption relative to the SLO window ($e_{\text{actual}} / (1 - \text{SLO})$). |
| **MWMBR** | Multi-Window Multi-Burn-Rate alerting requiring both a long and short window to exceed $B$. |
| **Long Window ($W_L$)** | Rolling period (e.g., 1h, 6h) confirming significant budget loss. |
| **Short Window ($W_S$)** | Rolling period (e.g., 5m, 30m) confirming the incident is currently active. |
| **Alert Reset Time** | Elapsed time after mitigation before a firing alert transitions back to resolved. |
| **Silent Drain** | Low-grade error rate (0.3%–2%) below static thresholds that exhausts budget over days. |
| **Inhibition Rule** | Alertmanager rule suppressing lower-severity alerts when a higher-severity alert fires. |
| **Alert Precision** | Percentage of fired pages that correspond to real, actionable user-impacting incidents. |
| **Alert Recall** | Percentage of real SLO-threatening incidents that successfully triggered an alert. |
| **`promtool`** | Official Prometheus CLI for linting and unit-testing recording and alerting rules. |

---

## 15. System Design & SRE Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: What does a Burn Rate of 1.0 vs. 14.4 mean? [BASIC]</strong></summary>

At a **Burn Rate of 1.0**, you consume your error budget at the exact steady pace that exhausts 100% at the end of the 30-day window. At **14.4x**, you burn budget 14.4 times faster—consuming **2% of your 30-day budget in 1 hour** and exhausting 100% in 50 hours.
</details>

<details>
<summary><strong>Q2: Why are static error-rate alerts (e.g., error rate > 5%) an anti-pattern? [BASIC]</strong></summary>

Static thresholds ignore your SLO. For a 99.9% SLO, a 0.8% error rate is an **8x burn rate** that destroys your monthly budget in under 4 days, yet a `> 5%` alert stays completely silent. Conversely, a 30-second 6% spike during a pod restart triggers a noisy page despite consuming $< 0.1\%$ of the budget.
</details>

<details>
<summary><strong>Q3: What is the purpose of the Short Window in Multi-Window alerting? [BASIC]</strong></summary>

The short window (e.g., 5m alongside 1h) confirms the outage is **still happening right now**. Without it, a 5-minute outage keeps the 1-hour rolling average elevated for 55 minutes after recovery, causing false lingering pages.
</details>

<details>
<summary><strong>Q4: Calculate the P1 (14.4x) error rate threshold for a 99.95% SLO. [BASIC]</strong></summary>

Allowed error budget fraction $= 1 - 0.9995 = 0.0005$ ($0.05\%$).
Threshold $= 14.4 \times 0.0005 = 0.0072 = \mathbf{0.72\%}$.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: How do you handle scheduled maintenance on an SLO dashboard without false pages? [SCENARIO]</strong></summary>

1. Tag maintenance traffic with a label (`maintenance="true"`) or route to a maintenance page.
2. Create an automated Alertmanager silence for the maintenance window.
3. Exclude or track maintenance separately in PromQL if contractually excluded, though ideally zero-downtime deploys avoid maintenance altogether.
</details>

<details>
<summary><strong>Q6: A service receives only 2 requests/minute overnight. One request fails at 3 AM. How do you prevent a false page? [SCENARIO]</strong></summary>

1 failed request out of 10 in 5 minutes is a 10% error rate (100x burn rate!). Prevent false pages by adding a minimum-volume guard (`and sum(rate(http_requests_total[5m])) > 0.5`) or requiring a minimum absolute error count (`sum(increase(http_requests_total{status=~"5.."}[1h])) > 20`) alongside the burn-rate condition.
</details>

<details>
<summary><strong>Q7: How do you build MWMBR alerts for a Latency SLO? [SCENARIO]</strong></summary>

Define the latency "error rate" as the proportion of requests exceeding your threshold $T$ (e.g., `0.3s`):
`1 - (sum(rate(http_request_duration_seconds_bucket{le="0.3"}[1h])) / sum(rate(http_request_duration_seconds_count[1h])))`.
Plug that ratio into the exact same `14.4 * (1 - SLO_latency)` and `6.0 * (1 - SLO_latency)` dual-window formulas.
</details>

<details>
<summary><strong>Q8: Your P1 (14.4x) and P2 (6x) alerts both fire during an outage, paging two different channels. How do you fix this? [SCENARIO]</strong></summary>

Configure an Alertmanager `inhibit_rule` matching `service` so that whenever `ErrorBudgetBurnRateFast` (`severity: page`) is firing, it automatically suppresses `ErrorBudgetBurnRateSlow` (`severity: warning`) for the same service.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Why does Google SRE use 1:12 as the ratio between Short and Long windows (5m/1h, 30m/6h)? [TRICKY]</strong></summary>

It balances **detection speed** and **reset time**. A 5-minute short window (1/12th of 1 hour) ensures the alert clears within ~5 minutes of mitigation, while still being long enough to smooth out 15-second Prometheus scrape jitter.
</details>

<details>
<summary><strong>Q10: Why can a 100% outage take up to 5 minutes to trigger a 14.4x (1h/5m) burn-rate alert? [TRICKY]</strong></summary>

For a 100% outage ($e = 1.0$) against a `99.9%` SLO ($0.001$), the 1-hour rolling window needs `1.44%` of the hour's requests to fail before crossing `0.0144`. At constant traffic, `1.44%` of 60 minutes is **0.86 minutes (~52 seconds)**, plus scrape/evaluation intervals (~2 minutes total). For a `99.0%` SLO (`0.01`), `14.4 * 0.01 = 14.4%`, which takes `0.144 * 60 = 8.6 minutes` of 100% outage!
</details>

<details>
<summary><strong>Q11: What is the difference between Alert Precision and Alert Recall in MWMBR tuning? [TRICKY]</strong></summary>

- **Precision:** Fraction of pages that were real incidents (fewer false alarms). Longer windows and higher `B` increase precision.
- **Recall:** Fraction of real budget-burning incidents caught before exhaustion. Adding slower tiers (`6x`, `2x`) increases recall for subtle leaks.
</details>

<details>
<summary><strong>Q12: How should a Grafana SLO dashboard present telemetry during an active incident? [TRICKY]</strong></summary>

Show three panels at the top: (1) Current 30d SLI vs. SLO target, (2) Remaining Error Budget % (with `clamp_min(..., 0)`), and (3) Multi-Window Burn Rate timeline (`1h` and `6h`) with a horizontal threshold line at `y = 14.4`. Below those, link directly to the Four Golden Signals by route/dependency for rapid root-cause triage.
</details>

---

> [!cheatsheet] SLO Dashboards & Multi-Burn-Rate Alerting — Master Cheat Sheet
> ### 1. Core Formulas (`W = 720h` for 30 days)
> - `Burn Rate (B) = Actual Error Rate / (1 - SLO)`
> - `Alert Threshold = B * (1 - SLO)`
> - `Time to Exhaustion = W / B` (`720h / 14.4 = 50h`)
> - `Budget Consumed = (B * t) / W`
>
> ### 2. Google SRE MWMBR Matrix (30-Day Window)
> - `P1 Page`: `B = 14.4x` | Long `1h` AND Short `5m` (burns `2%` in `1h`)
> - `P2 Page`: `B = 6.0x` | Long `6h` AND Short `30m` (burns `5%` in `6h`)
> - `P3 Ticket`: `B = 2.0x` | Long `3d` AND Short `6h` (burns `10%` in `3d`)
>
> ### 3. Production Alerting Checklist
> - [ ] Pair every Long Window with a 1:12 Short Window (`1h/5m`, `6h/30m`)
> - [ ] Add min-RPS / min-error-count guards for low-traffic overnight periods
> - [ ] Configure Alertmanager `inhibit_rules` so P1 suppresses P2 for the same service
> - [ ] Validate PromQL rules in CI with `promtool check rules`

---

## Interview questions

> [!interview]
> **Why does Google SRE pair a 1-hour long window with a 5-minute short window (1:12 ratio) for P1 burn-rate alerts?**  
> The 1-hour window confirms 2% of the 30-day budget was genuinely burned (high precision), while the 5-minute window ensures the incident is still active so the alert auto-resolves within ~5 minutes of mitigation instead of lingering for 55 minutes.

> [!interview]
> **A service receives only 2 requests/minute overnight and 1 request fails at 3 AM. How do you prevent a false page?**  
> One failure in 10 requests over 5 minutes is a 10% error rate (`100x` burn on a 99.9% SLO). Guard the rule with a minimum traffic rate (`and sum(rate(http_requests_total[5m])) > 0.5`) or minimum absolute error count (`> 20` errors in `1h`).

> [!interview]
> **How do you build MWMBR alerts for a Latency SLO?**  
> Compute the slow-request ratio `1 - (sum(rate(..._bucket{le="0.3"}[w])) / sum(rate(..._count[w])))` and plug it into the exact same `14.4 * (1 - SLO_latency)` and `6.0 * (1 - SLO_latency)` dual-window gates.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question SLO Dashboards & Burn-Rate Alerting Quiz](/practice/quiz/learn-sre-03-slo-dashboards-burn-rate/).

<details>
<summary><strong>1. For a 99.95% SLO (`0.05%` allowed error), what instantaneous error rate triggers a 14.4x P1 burn-rate alert?</strong></summary>

`14.4 * 0.0005 = 0.0072 = 0.72%`.
</details>

<details>
<summary><strong>2. At a constant 14.4x burn rate, how long until a 30-day (720-hour) error budget is completely exhausted?</strong></summary>

`720h / 14.4 = 50 hours`.
</details>

<details>
<summary><strong>3. What percentage of a 30-day budget is consumed by a 14.4x burn rate lasting 1 hour?</strong></summary>

`(14.4 * 1h) / 720h = 0.02 = 2.0%`.
</details>

<details>
<summary><strong>4. Which Alertmanager feature stops a firing P1 (14.4x) alert from also paging the P2 (6x) channel for the same service?</strong></summary>

An Alertmanager `inhibit_rule` matching on `service` where `severity="page"` inhibits `severity="warning"`.
</details>

<details>
<summary><strong>5. What is the difference between Alert Precision and Alert Recall?</strong></summary>

Precision is the fraction of pages that correspond to real incidents (low noise); Recall is the fraction of real budget-burning incidents caught before exhaustion.
</details>

<details>
<summary><strong>6. Which three panels belong at the top of an incident-ready Grafana SLO dashboard?</strong></summary>

(1) Current 30d SLI vs. SLO target, (2) Remaining Error Budget %, and (3) Multi-Window Burn Rate timeline (`1h` and `6h`) with the `14.4x` threshold line.
</details>

---

## Summary

- **Burn rate unifies alerting across SLOs:** `B = e_actual / (1 - SLO)` replaces arbitrary static thresholds.
- **Dual windows eliminate lingering pages:** Requiring `Long AND Short` (`1h/5m`, `6h/30m`) catches real burns and auto-resolves within 5 minutes of recovery.
- **Guard against edge cases:** Add minimum-RPS guards for overnight traffic, `inhibit_rules` to suppress duplicate tiers, and latency MWMBR rules for slow HTTP 200s.
- **Next:** Move to [04-on-call-in-depth](../04-on-call-in-depth/README.md) to design sustainable on-call rotations and verified runbooks.

---

## Further Reading & Sources

- **Google SRE Workbook** — *Chapter 5: Alerting on SLOs* (Canonical MWMBR derivation).
- **Alex Hidalgo** — *Implementing Service Level Objectives* (O'Reilly), Chapters 11–13.
- **Sloth / Pyrra** — Open-source Prometheus SLO & MWMBR rule generators.
- **Prometheus Documentation** — *Alerting Rules & Alertmanager Inhibition*.

---

## Next

Continue to **[04-on-call-in-depth](../04-on-call-in-depth/README.md)** to explore sustainable on-call rotation design, cognitive fatigue mitigation, and runbook engineering.
