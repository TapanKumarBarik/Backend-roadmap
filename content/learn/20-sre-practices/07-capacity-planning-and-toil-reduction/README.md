# Capacity Planning and Toil Reduction

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory
> **Prerequisites:** [06-blameless-postmortems](../06-blameless-postmortems/README.md)

> [!NOTE]
> **In one line:** SRE caps manual, repetitive operational work (Toil) at $\le 50\%$ of engineering time so teams invest in automation, while capacity planning combines Little's Law, $N+1$/$N+2$ redundancy, and headroom buffers to absorb organic growth and traffic surges without breaching SLOs.

> [!TIP]
> **The Golden Rule of SRE Toil Reduction:**
> **Toil is the enemy of engineering scale.** If a task is manual, repetitive, automatable, tactical, lacks enduring value, and scales linearly with service traffic, it is **Toil**. Google SRE mandates that **at least 50% of an SRE's time must be dedicated to pure software engineering** (building automation, architectural safeguards, and tools). If operational toil exceeds 50%, the team is drowning and must programmatically automate or eliminate the tasks.

---

## 1. What Toil and Capacity Planning Are, and What They Aren't

In traditional IT operations, growing from 10 microservices to 1,000 microservices forces operational headcount to scale linearly with ticket volume. SRE breaks this linear trap by replacing manual runbooks with software and sizing clusters mathematically ahead of demand.

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Toil** | Work tied to running a production service that is manual, repetitive, automatable, tactical, has no enduring value, and scales linearly with service size. | Manually SSH-ing into 32 Kafka nodes every Friday to resize disks. |
| **Overhead** | Non-engineering administrative work that is NOT toil (still shouldn't bloat). | Sprint planning, expense reports, HR training, hiring interviews. |
| **Engineering Work** | Software/systems work that creates enduring reliability value and scales sub-linearly. | Deploying a Kubernetes StorageClass controller that auto-expands PVCs at 75%. |
| **Organic Growth** | Predictable, continuous demand growth driven by user adoption over months. | $+8\%$ monthly QPS growth modeled via linear/compound regression. |
| **Inorganic Surge** | Abrupt step-function traffic spike from an external event. | Black Friday flash sale, Super Bowl ad, or viral social post ($5\times$ load in 2 min). |

### Why It Matters

1. **Prevents Linear Headcount Collapse:** Without automating toil, doubling service count doubles pager load and ticket queues until no engineering happens.
2. **Eliminates Fatigue-Induced Outages:** Repetitive manual operations at 3 AM reliably produce catastrophic human typos (`mkfs.ext4` on the wrong NVMe device).
3. **Protects Latency Before Saturation:** Systems hit a non-linear queueing knee around 70–80% utilization; proactive headroom prevents p99 latency explosions.

---

## 2. Anatomy: The 50% Toil Cap & Capacity Headroom Stack

```mermaid
flowchart TD
    subgraph SRETimeAllocation["The 50% SRE Operational Ceiling"]
        TotalTime["Total Engineering Hours - 100%"]
        ToilBudget["Operational Tasks and Toil - Capped under 50%"]
        EngBudget["Software and Systems Engineering - Guaranteed 50%+"]

        TotalTime --> ToilBudget
        TotalTime --> EngBudget
    end

    subgraph ToilWork["Toil Activities - Manual and Repetitive"]
        T1["Manually restarting stalled pods"]
        T2["Manually renewing SSL certificates"]
        T3["Filing manual tickets to resize PVC disks"]
    end

    subgraph EngWork["Engineering Activities - Enduring Value"]
        E1["Building Kubernetes Operator for self-healing"]
        E2["Deploying cert-manager ACME automation"]
        E3["Implementing dynamic StorageClass auto-expansion"]
    end

    ToilBudget -.-> ToilWork
    EngBudget -.-> EngWork
```

### Capacity Headroom Sizing & $N+1$ / $N+2$ Redundancy

```mermaid
flowchart LR
    subgraph TrafficComposition["Capacity Headroom Sizing"]
        Base["Baseline Traffic - Average Daily Load"]
        Peak["Peak Diurnal Surge - Mid-day Traffic"]
        Headroom["SRE Headroom - Buffer for Unplanned Spikes"]
        Failover["N+1 Redundancy - Buffer for Zone or Node Failure"]

        Base --- Peak
        Peak --- Headroom
        Headroom --- Failover
    end
```

- **$N$:** Minimum compute instances required to serve peak load under normal conditions.
- **$N+1$:** Sized so losing any single node, rack, or Availability Zone leaves remaining capacity able to absorb 100% of peak traffic with zero SLO degradation.
- **$N+2$:** Sized so even during a planned rolling upgrade ($1$ node offline), a simultaneous unexpected node failure ($1$ node crashed) still preserves 100% SLO compliance.

> [!WARNING]
> **The #1 Trap: Cron-Script "Automation" That Masks Bugs.**
> Writing a cron job that restarts crashing pods every 10 minutes is NOT true toil elimination—it hides memory leaks and panics while burning error budget on every restart. True SRE engineering fixes the root leak, uses native `livenessProbe` backoff, and alerts on restart rate.

---

## 3. Mathematical Model: Little's Law, Queueing Knee & Growth Sizing

### 1. Little's Law & Concurrency Sizing

In any stable system, the average number of concurrent requests in flight ($L$) equals the arrival rate ($\lambda$) multiplied by the average response time ($W$):

$$L = \lambda \cdot W$$

### 2. The M/M/1 Queueing Knee (Why 70% CPU Is the Safe Ceiling)

For a single-server queue with utilization $\rho = \lambda / \mu < 1$ and service rate $\mu$:

$$W_{\text{total}} = \frac{1}{\mu (1 - \rho)}$$

Notice what happens as $\rho \to 1$:
- At $\rho = 50\%$: $W_{\text{total}} = 2 / \mu$ ($2\times$ baseline)
- At $\rho = 75\%$: $W_{\text{total}} = 4 / \mu$ ($4\times$ baseline)
- At $\rho = 90\%$: $W_{\text{total}} = 10 / \mu$ ($10\times$ baseline — **p99 SLO breached!**)

### 3. Compound Organic Growth & $N+1$ Pod Sizing

$$C(t) = C_0 \cdot (1 + r)^t$$

$$\text{Required Pods (N+1)} = \left\lceil \frac{C(t)}{Q_{\text{safe}}} \right\rceil + 1$$

### 4. Toil Budget Ratio

$$\text{Toil\%} = \frac{H_{\text{toil}}}{H_{\text{total}}} \times 100\% \le 50\%$$

### Worked Numerical Example

A checkout service currently handles **$5,000\text{ QPS}$** at peak, growing at **$8\%$ per month** ($r = 0.08$). Each pod safely handles **$400\text{ QPS}$** at $70\%$ CPU with average latency $W = 40\text{ ms} = 0.04\text{ s}$. Forecast **6 months** ahead:

1. **Projected Peak QPS:**
   $$C(6) = 5000 \times (1.08)^6 = 5000 \times 1.58687 = 7,934\text{ QPS}$$
2. **In-Flight Concurrency (Little's Law):**
   $$L = 7934 \times 0.04 = 317.4 \text{ concurrent requests}$$
3. **Required $N+1$ Pods (or $N+2$ for upgrade safety):**
   $$N = \lceil 7934 / 400 \rceil = \lceil 19.84 \rceil = 20 \implies N+1 = 21\text{ pods}, \quad N+2 = 22\text{ pods}$$

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert / Action When |
| :--- | :--- | :--- |
| **Toil Percentage** | Weekly hours spent on manual/repetitive ops divided by total hours. | $> 50\%$ (halt feature onboarding; route tickets back to dev). |
| **Cluster CPU Headroom** | $100\% - \text{Avg CPU Utilization}$ across node pool. | $< 25\%$ (violates $N+1$ safety margin). |
| **Post-Failure Utilization** | $\frac{N \cdot U}{N - 1}$ if 1 node/AZ fails. | $> 75\%$ (queueing knee risk). |
| **Days to Disk Watermark** | Days until PVC reaches 80% capacity at current growth slope. | $\le 7\text{ days}$ (trigger automated volume expansion). |
| **Autoscale Lag (p95)** | Time from HPA trigger to new pod passing `readinessProbe`. | $> 120\text{ s}$ (pre-warm buffer or use Karpenter/warm pools). |

### Worked Example: $N+1$ Node Failure Check

You run **$5$ nodes** averaging **$65\%$ CPU**. If $1$ node dies, the remaining $4$ nodes absorb all load:
$$U_{\text{post-failure}} = \frac{5 \times 65\%}{5 - 1} = \frac{325\%}{4} = 81.25\%$$
Because $81.25\% > 75\%$, the cluster is **NOT $N+1$ compliant**—losing one node pushes you past the queueing knee! Adding 1 node ($6$ total) drops $U_{\text{post-failure}}$ to $65\%$.

---

## 5. Compounding & Failure Modes

1. **Autoscale Thrashing:** Short HPA stabilization windows cause pods to scale up and down every 2 minutes, wasting cold-start CPU and dropping connections.
2. **Cold-Cache Amplification:** Newly scaled-out pods start with empty local caches, spiking database read QPS right when the system is already stressed.
3. **Zone-Imbalanced Failure:** Having $N+1$ total pods does nothing if all $N+1$ pods are scheduled in `us-east-1a` and that single AZ goes down. Use `topologySpreadConstraints`.
4. **Slow-Burn Toil Creep:** Each new microservice adds "only 30 minutes/week" of manual cert or disk toil—until 20 services consume 100% of SRE capacity.

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :--- | :--- |
| **SRE Toil Ceiling** | $\le 50\%$ | $>50\%$ triggers mandatory engineering freeze to automate top toil sources. |
| **Safe CPU Utilization** | $65\% - 75\%$ | Beyond 75–80%, M/M/1 queueing latency spikes exponentially. |
| **Min Cluster Headroom** | $\ge 25\%$ | Required to survive single-node failure + diurnal burst. |
| **VM / Node Boot Time** | $2 - 5\text{ min}$ | Reactive autoscaling fails for instant inorganic surges; pre-scale instead. |
| **Storage Warning Watermark** | $75\% - 80\%$ | Leaves ample time for dynamic PVC resize before disk-full crashes. |
| **Load Test Margin** | $1.5\times - 2\times$ peak | Verify breaking points in staging before Black Friday/launch events. |

---

## 7. Declarative Kubernetes Automated Capacity Scaling

Automate capacity management using Kubernetes Horizontal Pod Autoscaler (HPA) and declarative `StorageClass` configurations.

### Declarative Storage Auto-Expansion (`storageclass.yaml`)

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: dynamic-nvme-sc
provisioner: ebs.csi.aws.com
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true # Enables programmatic disk resize with zero downtime
parameters:
  type: gp3
  iops: "3000"
  throughput: "125"
```

### Traffic-Driven Horizontal Pod Autoscaler (`hpa.yaml`)

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: checkout-hpa
  namespace: production
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: checkout-service
  minReplicas: 4
  maxReplicas: 30
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 65
    - type: Pods
      pods:
        metric:
          name: http_requests_per_second
        target:
          type: AverageValue
          averageValue: 350
```

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Human Time** | Toil strictly $< 50\%$ per SRE per quarter. | Weekly toil-logging tag in Jira; $>50\%$ routes pages back to product devs. |
| **Compute** | $N+1$ (or $N+2$) compliance across AZs. | `topologySpreadConstraints` + automated post-failure utilization check. |
| **Storage** | Zero manual disk resizes in production. | `allowVolumeExpansion: true` + Prometheus alert at 75% PVC usage. |
| **Surge Events** | Pre-scale 24h before known marketing spikes. | Capacity review checklist 2 weeks before major launches. |

---

## 9. Top Mitigations

1. **Quarterly Toil Audits:** Categorize every interrupt/ticket for 2 weeks; rank by `(Frequency x Duration)` and automate the top 3 offenders.
2. **Self-Service Developer Platforms:** Replace manual SRE ticket queues (DB provisioning, cert renewals, IAM roles) with Terraform/Backstage self-service.
3. **Pre-Warming for Inorganic Surges:** Override HPA `minReplicas` 24 hours before known sales/events rather than waiting for reactive scaling.
4. **Dynamic PVC Expansion:** Enable `allowVolumeExpansion: true` and alert at 75% so disks never hit 100% inode/block exhaustion.
5. **Load Shedding & Rate Limiting:** Protect downstream databases during unexpected 10x spikes by shedding low-priority traffic at the API Gateway.
6. **Continuous Load Testing:** Run automated weekly chaos/load tests in staging to catch regressions in `maxSafeQPSPerPod` early.

---

## 10. Production War Story: The 30-Hour Weekend Toil Trap

```
INCIDENT SUMMARY: INC-8119
SEVERITY: P1 - Operational Exhaustion & Catastrophic Data Loss
IMPACT: Complete database storage pool deleted; 18 hours of emergency disaster recovery from cold backups.
ROOT CAUSE: A team spent 30 hours per month manually expanding disk partitions; an exhausted engineer executed a typo on a live production block device.
```

### Incident Timeline

```mermaid
sequenceDiagram
    autonumber
    participant App as Kafka and Elasticsearch Nodes
    participant Eng as SRE on Weekend Duty Dave
    participant Disk as Production Storage Array

    Note over App: Data volume grows 50GB every weekend · disks hit 88% every Friday night.
    Note over Eng: Dave follows manual runbook across 32 nodes to unmount and resize.
    Eng->>Disk: Executes manual resize on nodes 1 through 28
    Note over Eng: At 03:45 AM Saturday after 5 hours of typing, severe fatigue sets in.
    Eng->>Disk: Runs mkfs.ext4 /dev/nvme0n1 instead of /dev/nvme1n1
    Note over Disk: Filesystem metadata wiped · primary transaction log destroyed.
    Eng->>Eng: Declares SEV-1. Cold backup restore takes 18 hours.
```

### The Post-Mortem & Fix

- **The Fallacy:** Leadership treated manual disk resizing as "cheap sysadmin work" not worth engineering time.
- **The Reality:** 30 hours/month of repetitive toil drained engineering capacity and caused catastrophic human error under sleep deprivation.
- **The Remediation:**
  1. Configured Kubernetes dynamic PVC expansion (`allowVolumeExpansion: true`).
  2. Deployed an automated storage controller expanding volumes when utilization exceeds 75%.
  3. Eliminated 100% of manual disk expansion tickets forever.

---

## 11. Multi-Language Production Code: Capacity Headroom & Toil Calculator

Use these production tools to forecast $N+1$ pod counts, validate post-failure headroom, track database disk exhaustion, and enforce the 50% toil budget.

````carousel
```go
package main

import (
	"fmt"
	"math"
)

type CapacityProjection struct {
	CurrentPeakQPS     float64
	GrowthRateMonthly  float64
	MonthsAhead        int
	MaxQPSPerReplica   float64
	ProjectedPeakQPS   float64
	RequiredN1Replicas int
}

func CalculateCapacity(currentPeak, monthlyGrowthPct float64, months int, safeQPSPerPod float64) CapacityProjection {
	projected := currentPeak * math.Pow(1.0+(monthlyGrowthPct/100.0), float64(months))
	n := math.Ceil(projected / safeQPSPerPod)
	return CapacityProjection{
		CurrentPeakQPS:     currentPeak,
		GrowthRateMonthly:  monthlyGrowthPct,
		MonthsAhead:        months,
		MaxQPSPerReplica:   safeQPSPerPod,
		ProjectedPeakQPS:   projected,
		RequiredN1Replicas: int(n) + 1,
	}
}

func main() {
	plan := CalculateCapacity(5000, 8.0, 6, 400)
	fmt.Printf("=== SRE CAPACITY FORECAST (6 MONTHS) ===\n")
	fmt.Printf("Projected Peak Load: %.0f QPS | Target Replicas (N+1): %d pods\n",
		plan.ProjectedPeakQPS, plan.RequiredN1Replicas)
}
```

<!-- slide -->

```typescript
export interface HeadroomAssessment {
  currentUtilizationPct: number;
  postFailureUtilizationPct: number;
  isNPlus1Compliant: boolean;
  recommendedAction: string;
}

export function evaluateHeadroom(
  activeNodes: number,
  averageNodeCpuPercent: number,
  maxSafeLimit: number = 75
): HeadroomAssessment {
  const totalLoad = activeNodes * averageNodeCpuPercent;
  const postFailure = activeNodes > 1 ? totalLoad / (activeNodes - 1) : 100;
  const isCompliant = postFailure <= maxSafeLimit;

  const action = !isCompliant
    ? `VIOLATION: Loss of 1 node spikes CPU to ${postFailure.toFixed(1)}% (> ${maxSafeLimit}%). Add nodes now.`
    : 'Capacity healthy (N+1 compliant)';

  return {
    currentUtilizationPct: averageNodeCpuPercent,
    postFailureUtilizationPct: Number(postFailure.toFixed(1)),
    isNPlus1Compliant: isCompliant,
    recommendedAction: action,
  };
}

console.log(evaluateHeadroom(5, 65, 75));
```

<!-- slide -->

```python
import math


def calculate_database_headroom(
    current_storage_gb: float,
    daily_growth_gb: float,
    max_disk_gb: float,
    warning_watermark_pct: float = 80.0,
) -> dict:
    warning_threshold_gb = max_disk_gb * (warning_watermark_pct / 100.0)
    remaining_safe_gb = warning_threshold_gb - current_storage_gb
    days_until = remaining_safe_gb / daily_growth_gb if daily_growth_gb > 0 else float("inf")
    return {
        "days_until_warning": max(0, math.floor(days_until)),
        "is_urgent": days_until <= 7,
    }


def check_toil_budget(toil_hours: float, total_hours: float) -> dict:
    pct = (toil_hours / total_hours) * 100.0 if total_hours > 0 else 0.0
    return {
        "toil_pct": round(pct, 1),
        "within_sre_cap": pct <= 50.0,
    }


if __name__ == "__main__":
    print(calculate_database_headroom(720, 18, 1000, 80.0))
    print(check_toil_budget(toil_hours=24, total_hours=40))
```

<!-- slide -->

```csharp
using System;

public static class CapacityPlanner
{
    public static int RequiredReplicasNPlus1(double currentPeakQps, double monthlyGrowthPct, int months, double safeQpsPerPod)
    {
        double projected = currentPeakQps * Math.Pow(1.0 + monthlyGrowthPct / 100.0, months);
        return (int)Math.Ceiling(projected / safeQpsPerPod) + 1;
    }

    public static bool IsNPlus1Compliant(int activeNodes, double avgCpuPct, double maxSafePct = 75.0)
    {
        if (activeNodes <= 1) return false;
        double postFailure = (activeNodes * avgCpuPct) / (activeNodes - 1);
        return postFailure <= maxSafePct;
    }

    public static double ToilPercentage(double toilHours, double totalHours) =>
        totalHours <= 0 ? 0.0 : Math.Round((toilHours / totalHours) * 100.0, 1);
}
```
````

---

## 12. Hands-On CLI Workflows

Query Kubernetes cluster CPU headroom and HPA scaling state via PromQL and `kubectl`:

```bash
# 1. Query overall cluster CPU headroom buffer via Prometheus
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=100 - (sum(rate(node_cpu_seconds_total{mode!="idle"}[5m])) / sum(machine_cpu_cores) * 100)'

# 2. Inspect HPA target vs. current utilization and replica bounds
kubectl get hpa checkout-hpa -n production -o wide

# 3. Check PVC disk utilization approaching the 80% watermark
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=(kubelet_volume_stats_used_bytes / kubelet_volume_stats_capacity_bytes) * 100 > 75'
```

---

## 13. Common Mistakes to Avoid

1. **Ignoring the 75% Queueing Knee:** Sizing clusters for 95% average CPU guarantees p99 latency collapses on tiny traffic ripples.
2. **Relying on Reactive HPA for Flash Sales:** Cloud VMs take 2–5 minutes to boot; pre-scale before inorganic marketing surges.
3. **Treating Cron Restarts as Automation:** Masking memory leaks with scheduled restarts is still toil + hidden SLO burn.
4. **Single-AZ Pod Concentration:** Having $N+1$ pods in one Availability Zone provides zero protection against a zone outage.
5. **Letting Toil Exceed 50% Silently:** Failing to track interrupt/ticket hours leads to SRE burnout and attrition.
6. **Forgetting Downstream Bottlenecks:** Scaling API pods from 10 to 50 without scaling DB connection pools (`PgBouncer`) just crashes Postgres faster.
7. **Skipping Load Tests:** Guessing `maxSafeQPSPerPod` without staging load tests leads to nasty surprises in production.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Toil** | Manual, repetitive, automatable, tactical operational work lacking enduring value that scales linearly with traffic. |
| **50% Toil Cap** | Google SRE rule requiring at least 50% of SRE time be spent on enduring software engineering. |
| **Little's Law** | $L = \lambda W$: concurrency equals arrival rate times average response time. |
| **Queueing Knee** | Utilization threshold (~70–80%) beyond which response latency rises exponentially. |
| **$N+1$ Redundancy** | Provisioning capacity to survive the loss of 1 node/zone at peak load with zero SLO impact. |
| **$N+2$ Redundancy** | Provisioning to survive 1 planned maintenance node + 1 unexpected failure simultaneously. |
| **Organic Growth** | Predictable, continuous demand increase modeled via trend forecasting. |
| **Inorganic Surge** | Sudden step-function traffic spike requiring proactive pre-scaling and load testing. |
| **HPA** | Kubernetes Horizontal Pod Autoscaler, adjusting replica counts from CPU/custom metrics. |
| **PVC Auto-Expansion** | Dynamic storage resizing via `allowVolumeExpansion: true` without manual SSH intervention. |

---

## 15. System Design Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: What are the six Google SRE criteria that define Toil? [BASIC]</strong></summary>

Toil is work that is: (1) **Manual**, (2) **Repetitive**, (3) **Automatable**, (4) **Tactical** (reactive/interrupt-driven), (5) **Devoid of enduring value**, and (6) **O(n) scaling** linearly with service size or traffic.
</details>

<details>
<summary><strong>Q2: What is the difference between N+1 and N+2 redundancy? [BASIC]</strong></summary>

- **$N+1$:** Survives any single node or Availability Zone failure at peak traffic.
- **$N+2$:** Survives a planned maintenance/upgrade (1 node down) *plus* an unexpected hardware failure (1 node crashed) simultaneously.
</details>

<details>
<summary><strong>Q3: How does Little's Law help in capacity planning? [BASIC]</strong></summary>

$L = \lambda W$ tells you the exact number of concurrent threads/connections ($L$) needed for a given throughput ($\lambda$) and latency ($W$). If latency doubles during a slowdown, required concurrency doubles—explaining why thread pools exhaust so quickly.
</details>

<details>
<summary><strong>Q4: Why is 70–75% CPU utilization often treated as a hard ceiling in SRE sizing? [BASIC]</strong></summary>

Per M/M/1 queueing theory ($W \propto \frac{1}{1-\rho}$), latency grows non-linearly past 75–80% utilization, and you also need headroom to absorb a single-node failure without hitting 100% saturation.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: An engineer writes a Bash script to restart failed pods via cron. Is this toil reduction? [SCENARIO]</strong></summary>

It replaces manual keystrokes, but it is **not true SRE toil elimination** because it masks the underlying defect (memory leak, panic) and burns error budget on every crash. True elimination fixes the leak, uses native `livenessProbe` backoff, and alerts on restart rate.
</details>

<details>
<summary><strong>Q6: Under what conditions does an SRE team enforce the "50% Toil Cap"? [SCENARIO]</strong></summary>

When sprint tracking shows $>50\%$ of SRE hours go to routine tickets, manual deploys, and noisy pages: leadership routes routine ticket queues back to the owning product teams and pauses feature onboarding so SREs can build self-healing automation.
</details>

<details>
<summary><strong>Q7: How do you prepare capacity for a Black Friday sale expected to bring 4x normal peak traffic? [SCENARIO]</strong></summary>

Because Black Friday is an **inorganic surge**, reactive HPA is too slow (2–5m node boot lag). You: (1) run 4–5x load tests in staging 2 weeks prior, (2) pre-scale stateless pods and cluster nodes 24h before, (3) warm caches, and (4) verify downstream DB connection pools and rate-limiters.
</details>

<details>
<summary><strong>Q8: Your 5-node cluster runs at 65% CPU. Is it N+1 compliant if max safe utilization is 75%? [SCENARIO]</strong></summary>

No. Losing 1 node concentrates $5 \times 65\% = 325\%$ load onto 4 nodes, spiking utilization to **$81.25\%$** ($> 75\%$). You must add at least 1 more node ($6$ total, $65\%$ post-failure).
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Why can adding more API replicas during a traffic spike actually make an outage worse? [TRICKY]</strong></summary>

If the bottleneck is a shared downstream database or lock, scaling API pods from 10 to 50 multiplies open DB connections and concurrent queries by 5x, pushing the database into lock contention and total collapse.
</details>

<details>
<summary><strong>Q10: How do you distinguish "Toil" from "Overhead" (like meetings or code reviews)? [TRICKY]</strong></summary>

Overhead (standups, hiring, expense reports) is non-engineering work, but it is **not tied to running a production service** and does not scale linearly with QPS/servers. Only production operational work that is manual, repetitive, and automatable counts as Toil.
</details>

<details>
<summary><strong>Q11: Why is `WaitForFirstConsumer` important on a Kubernetes `StorageClass`? [TRICKY]</strong></summary>

Without `WaitForFirstConsumer`, a PVC may be provisioned in `us-east-1a` before the Pod is scheduled—if the Pod's compute capacity is only available in `us-east-1b`, the Pod fails to start because EBS volumes cannot attach cross-AZ.
</details>

<details>
<summary><strong>Q12: How do you prioritize which toil to automate first when everything is on fire? [TRICKY]</strong></summary>

Score each toil source by **(Monthly Hours Consumed × Risk of Human Error)** and pick the highest-ROI item that can be permanently eliminated with a small, well-scoped engineering sprint (e.g., cert-manager or dynamic PVC expansion).
</details>

---

## 16. One-Page Master Cheat Sheet

```
+-----------------------------------------------------------------------------+
|             CAPACITY PLANNING & TOIL REDUCTION CHEAT SHEET                  |
+-----------------------------------------------------------------------------+
| TOIL CRITERIA (ALL/MOST APPLY):                                             |
|  Manual | Repetitive | Automatable | Tactical | No Enduring Value | O(n)    |
|  RULE: SRE Toil <= 50% of time; >= 50% dedicated to enduring engineering.   |
+-----------------------------------------------------------------------------+
| CAPACITY FORMULAS:                                                          |
|  * Little's Law      : L = lambda * W                                       |
|  * M/M/1 Knee        : W_total = 1 / (mu * (1 - rho))  [Keep rho <= 75%]    |
|  * Compound Growth   : C(t) = C_0 * (1 + r)^t                               |
|  * N+1 Compliance    : (N * AvgCPU) / (N - 1) <= 75%                        |
+-----------------------------------------------------------------------------+
| AUTOMATION TARGETS:                                                         |
|  * Storage : StorageClass allowVolumeExpansion: true + 75% alert            |
|  * Compute : HPA + topologySpreadConstraints + pre-scaling for surges       |
+-----------------------------------------------------------------------------+
```

---

## Further Reading & Sources

- *Site Reliability Engineering* (Beyer et al., O'Reilly) — Chapter 5: Eliminating Toil & Chapter 22: Addressing Cascading Failures
- *The Site Reliability Workbook* (Beyer et al., O'Reilly) — Capacity Planning & Eliminating Toil
- Kubernetes HPA & StorageClass Docs — [kubernetes.io/docs](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- Google SRE Book Online — [sre.google/sre-book/eliminating-toil](https://sre.google/sre-book/eliminating-toil/)

---

## Next

Continue to **[08-capstone-project](../08-capstone-project/README.md)** to synthesize the entire SRE curriculum into a comprehensive production capstone: defining SLIs, engineering multi-burn-rate alerts, conducting an incident response drill, and executing a blameless post-mortem.
