# Lesson 12: Failover Strategies — Active-Active vs Active-Passive, Hot/Warm/Cold

<!-- hero: hld -->
**Track 06: Load Balancing · Lesson 12 of 14** · Prerequisites: [Lesson 11: Global Server Load Balancing](../11-global-server-load-balancing/README.md), [Lesson 07: Health Checks](../07-health-checks/README.md)

> [!sixty]
> 1. **Active-active vs. active-passive is a data-model trade-off.** Active-active serves from every site and fails over almost instantly, but requires multi-writer conflict handling; active-passive is simpler (one writer) but slower to promote.
> 2. **Hot, warm, and cold standbys trade cost for RTO.** Hot standby recovers in seconds (high cost), warm in minutes (scale-up needed), and cold in hours (backups/provisioning).
> 3. **RTO is downtime; RPO is data loss.** Synchronous replication gives $\text{RPO} \approx 0$ at the cost of cross-site write latency; async replication gives fast writes but risks losing the replication lag window.
> 4. **Prevent split brain with quorum leases and fencing tokens.** Two primaries accepting writes at once corrupt data—storage must reject stale writers via monotonic fencing tokens.
> 5. **Fail back slowly and rehearse on game days.** An untested standby is false confidence; measure actual RTO in drills and never rush failback before resyncing data.

> [!TIP]
> **Free PDF Notes:** [Download SD-G-012.pdf](/notes/system-design/SD-G-012.pdf) · [Phase 3 Notes (PDF)](/notes/system-design/Phase3_Caching_Scaling_Traffic_Notes.pdf)

## Roadmap

Failover is where load balancing, health detection, and distributed data guarantees collide—getting routing right without fencing or replica-lag discipline causes silent data corruption.

After this lecture you will be able to:
- Choose between active-active and active-passive topologies based on RTO, RPO, and write-conflict complexity.
- Size hot, warm, and cold standbys to meet business Recovery Time and Recovery Point Objectives.
- Prevent split-brain dual-primary corruption using consensus quorums, leases, and monotonic fencing tokens.
- Execute safe, gradual failback after resynchronizing and verifying replicated data.
- Design game-day failover drills that measure real end-to-end RTO and replica lag.

> [!key]
> Active-active topologies serve from every site for near-instant failover at the cost of conflict resolution, while active-passive standbys (hot, warm, or cold) trade recovery speed for simpler single-writer consistency—both require multi-location detection, fencing tokens against split brain, and regular game-day testing.

> [!model]
> **Mental Model — Cockpit Co-Pilot & Baton Pass:** In active-passive, only one pilot holds the yoke (primary) while the co-pilot watches instruments (standby); if the pilot passes out, the co-pilot must verify they are truly incapacitated and take a physical key (fencing token) so both pilots never steer in opposite directions at once (split brain).

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Failover** | Switch traffic/writes to a standby when primary fails. | DNS, anycast, LB, or floating IP cutover. |
| **Active-passive** | One site serves; standby waits. | Simple single-writer data model. |
| **Active-active** | All sites serve continuously. | Near-instant absorb of a lost site's share. |
| **Hot / warm / cold** | Standby readiness levels. | Seconds vs minutes vs hours recovery. |
| **RTO** | Recovery Time Objective—how long you may be down. | Drives hot vs warm vs cold choice. |
| **RPO** | Recovery Point Objective—how much data you may lose. | Sync vs async replication. |
| **Split brain** | Two primaries accept writes at once. | Corrupts data; prevent with quorum/fencing. |
| **Fencing token** | Monotonic token storage rejects stale writers. | Stale primary cannot write after lease loss. |

---

## Visual Mental Models & Architecture

### Everyday Picture: Fire Drill

Failover is a fire drill. The plan on paper does not count; what counts is whether people, tools, and data behave at 3 a.m. Questions are always: how fast must we recover (**RTO**), how much data can we lose (**RPO**), and how much does the standby cost?

```mermaid
flowchart LR
    subgraph AP["Active-Passive"]
      P["Primary serves 100%"] --> S["Standby hot/warm/cold"]
    end
    subgraph AA["Active-Active"]
      A1["Site A serves"] --- A2["Site B serves"]
    end
```

*Figure 1. Two ways to be ready—idle capacity vs multi-writer complexity.*

---

## Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Active-passive** | One writer/site; failover promotes standby. | Primary us-east + hot standby us-west. |
| **Active-active** | All sites serve; others absorb share. | Reads everywhere; writes partitioned by user home. |
| **Hot standby** | Full size, data continuously replicated. | Seconds–minutes takeover; highest cost. |
| **Warm standby** | Reduced size; scale up on failover. | Minutes; medium cost. |
| **Cold standby** | Backups + IaC only. | Hours; lowest cost. |

**Trade-off:** Cheaper means slower recovery. Active-active avoids idle capacity but demands conflict handling or data partitioning.

---

## Component Anatomy & The Observability Gap

### Detection

- Health checks from **several locations** confirm failure.
- Thresholds and time windows avoid flapping.
- Distinguish a dead site from a broken monitor or network path.

### Moving Traffic

| Method | Speed | Note |
| :--- | :--- | :--- |
| DNS failover | TTL-bound | Simple; coarse |
| Anycast withdrawal | Seconds | Needs network/provider |
| LB / Front Door probes | Seconds–minute | Managed health routing |

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| Primary green dashboard | Local health | Replica lag → unknown RPO |
| Single probe | One path | False positive failover |
| "Standby exists" billing | Capacity paid | Drifted IaC, untested scale-up |
| Metrics to add | Replica lag, lease owner, fencing rejects, game-day RTO/RPO, split-brain alarms | Slide RTO without measurement |

---

## Mathematical Model: RTO, RPO & Standby Cost

$$\text{RTO}_{\text{actual}} = T_{\text{detect}} + T_{\text{decide}} + T_{\text{promote}} + T_{\text{scale}} + T_{\text{shift}} + T_{\text{verify}}$$

$$\text{RPO}_{\text{async}} \approx \text{replication lag at failover}$$

Zero RPO requires **synchronous** replication (higher write latency, availability coupling).

| Strategy | Illustrative recovery | Relative cost |
| :--- | :--- | :--- |
| Active-active | ~1 min absorb | High (always-on) but no idle |
| Hot standby | ~5 min | ~2× stack |
| Warm standby | ~30 min | Medium |
| Cold standby | ~240 min | Low |

---

## Metrics, Percentiles & Worked Example

**East US planned failover:**
1. Monitoring confirms outage from three locations.
2. Promote West US DB replica to primary.
3. Scale warm app tier up.
4. Switch traffic with Front Door or DNS.
5. Writes resume; data not yet replicated may be lost—know RPO.

If lag was `90 s` at cutover, RPO ≈ `90 s` regardless of a "zero data loss" slide.

---

## Compounding Effects at Scale

Automatic failover without fencing:

$$P(\text{split brain}) > 0 \text{ under network partitions}$$

Two writers → divergent datasets → expensive reconciliation or permanent corruption.

Failback too fast without resync:

$$\text{lost writes}_{\text{new primary}} \quad\text{if traffic flips back while old primary still writable}$$

---

## Numbers Every Backend Engineer Must Know

| Item | Rule of thumb |
| :--- | :--- |
| Detection window | Several consecutive failed intervals |
| Lease TTL | Seconds (e.g. 10 s) with renew |
| Hot RTO target | Seconds–minutes |
| Warm RTO | Tens of minutes |
| Cold RTO | Hours |
| Game day cadence | Quarterly minimum |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant Old as Old primary
    participant New as Standby
    participant Storage as Lease + Storage

    Note over New: multi-location health fail
    New->>Storage: acquire lease db-primary → token=42
    New->>Storage: write with fencing_token=42
    Note over Old: still thinks it is primary
    Old->>Storage: write with token=41
    Storage-->>Old: REJECT stale token
```

Automate where you can, but guard split brain with **quorum, fencing token, or lease**.

---

## Hierarchical Budgets & Capacity Sizing

| Objective | Design choice |
| :--- | :--- |
| RTO ≤ 5 min | Hot standby or active-active |
| RPO = 0 | Sync replication |
| RPO ≤ 1 min | Async OK if lag monitored/alerted |
| Cost floor | Warm/cold + longer RTO |
| Failback | Resync → verify → gradual shift |

---

## Top Engineering Mitigation Techniques

1. Multi-location detection with hysteresis.
2. Leases + fencing tokens for single primary.
3. Monitor replica lag continuously.
4. Size standby for full load (or shed on failover).
5. Fail back deliberately after resync.
6. Treat standby IaC as production—apply every change.
7. Quarterly game days measuring real RTO/RPO.

---

## Production War Story (SEV-1): Untested Warm Standby

**Severity & Impact:** Planned 30-minute RTO became **9 hours**.

**What Happened:** Warm standby paid for two years. On primary failure, replica was **6 hours behind**; infrastructure code had drifted so scale-up failed.

```mermaid
sequenceDiagram
    participant Team
    participant Primary
    participant Standby

    Primary->>Primary: fails
    Team->>Standby: runbook start
    Note over Standby: replica lag 6h · IaC drift
    Team->>Team: scale-up fails
    Note over Team: recovery 9h vs 30m plan
```

**RCA:** Untested standby + unmonitored lag + config drift.

**The Fix:** Quarterly failover tests; lag alerts; apply standby infra on every change.

---

## Multi-Language Production Code Tabs

Leader lease with fencing token pattern (conceptual coordinator + storage check).

````carousel
```go
package failover

import (
	"errors"
	"sync"
	"time"
)

type Lease struct {
	Token int64
	Exp   time.Time
}

type Coordinator struct {
	mu     sync.Mutex
	owner  string
	lease  Lease
	next   int64
}

func (c *Coordinator) Acquire(owner string, ttl time.Duration) (Lease, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := time.Now()
	if c.owner != "" && c.owner != owner && now.Before(c.lease.Exp) {
		return Lease{}, false
	}
	c.next++
	c.owner = owner
	c.lease = Lease{Token: c.next, Exp: now.Add(ttl)}
	return c.lease, true
}

type FencedStorage struct {
	mu        sync.Mutex
	minToken  int64
	lastValue string
}

func (s *FencedStorage) Write(value string, token int64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if token < s.minToken {
		return errors.New("stale fencing token rejected")
	}
	s.minToken = token
	s.lastValue = value
	return nil
}
```
<!-- slide -->
```typescript
export type Lease = { token: number; exp: number };

export class Coordinator {
  private owner = "";
  private lease: Lease = { token: 0, exp: 0 };
  private next = 0;

  acquire(owner: string, ttlMs: number): Lease | null {
    const now = Date.now();
    if (this.owner && this.owner !== owner && now < this.lease.exp) return null;
    this.next += 1;
    this.owner = owner;
    this.lease = { token: this.next, exp: now + ttlMs };
    return this.lease;
  }
}

export class FencedStorage {
  private minToken = 0;
  private lastValue = "";

  write(value: string, token: number): void {
    if (token < this.minToken) throw new Error("stale fencing token rejected");
    this.minToken = token;
    this.lastValue = value;
  }
}
```
<!-- slide -->
```python
import threading
import time
from dataclasses import dataclass

@dataclass
class Lease:
    token: int
    exp: float

class Coordinator:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.owner = ""
        self.lease = Lease(0, 0.0)
        self._next = 0

    def acquire(self, owner: str, ttl: float) -> Lease | None:
        with self._lock:
            now = time.time()
            if self.owner and self.owner != owner and now < self.lease.exp:
                return None
            self._next += 1
            self.owner = owner
            self.lease = Lease(self._next, now + ttl)
            return self.lease

class FencedStorage:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.min_token = 0
        self.last_value = ""

    def write(self, value: str, token: int) -> None:
        with self._lock:
            if token < self.min_token:
                raise PermissionError("stale fencing token rejected")
            self.min_token = token
            self.last_value = value
```
<!-- slide -->
```csharp
public sealed record Lease(long Token, DateTimeOffset Exp);

public sealed class Coordinator
{
    private readonly object _gate = new();
    private string _owner = "";
    private Lease _lease = new(0, DateTimeOffset.MinValue);
    private long _next;

    public Lease? Acquire(string owner, TimeSpan ttl)
    {
        lock (_gate)
        {
            var now = DateTimeOffset.UtcNow;
            if (_owner.Length > 0 && _owner != owner && now < _lease.Exp) return null;
            _next++;
            _owner = owner;
            _lease = new Lease(_next, now + ttl);
            return _lease;
        }
    }
}

public sealed class FencedStorage
{
    private readonly object _gate = new();
    private long _minToken;
    private string _lastValue = "";

    public void Write(string value, long token)
    {
        lock (_gate)
        {
            if (token < _minToken) throw new InvalidOperationException("stale fencing token rejected");
            _minToken = token;
            _lastValue = value;
        }
    }
}
```
````

---

## Hands-On CLI Verification Workflows

### 1. Simulate RTO sum

```bash
python3 -c "print('RTO', 30+60+120+300+60+60, 'sec')"
```

### 2. Check replica lag (example Postgres)

```bash
# psql -c "SELECT now()-pg_last_xact_replay_timestamp() AS lag;"
echo "Monitor lag continuously; alert before failover"
```

### 3. Game-day checklist print

```bash
printf '%s\n' "1 detect" "2 promote" "3 scale" "4 shift" "5 verify" "6 fence old primary"
```

---

> [!pitfall]
> **Common Pitfall — Unfenced Auto-Promotion & Hasty Failback:** Promoting a standby on a single-monitor network blip without fencing tokens creates two live primaries (split brain) that silently diverge. Equally dangerous is rushing failback to the original region before its database has resynced—overwriting newer writes.

## Common Mistakes to Avoid

- Standby never tested.
- Split brain from automatic promotion without fencing.
- Replica lag unmonitored → unknown RPO.
- Failing over on one noisy health check.
- Failing back in a hurry and losing writes.
- Standby sized too small for full load.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **RTO** | Max acceptable downtime. |
| **RPO** | Max acceptable data-loss window. |
| **Split brain** | Two primaries writing at once. |
| **Fencing token** | Stops stale writers after lease loss. |
| **Failback** | Return to the original site deliberately. |
| **Game day** | Rehearsed failure with measured outcomes. |

---

## Interview Practice Questions

<details>
<summary><strong>1. Compare active-active and active-passive. [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Active-active serves from every site—no idle capacity, near-instant absorb—but multi-site writes need conflict handling or partitioning. Active-passive keeps a hot/warm/cold standby—simpler data, but wasteful and slower/riskier to fail over.
</details>

<details>
<summary><strong>2. What are RTO and RPO? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
RTO is how long you can be down; RPO is how much recent data you can afford to lose.
</details>

<details>
<summary><strong>3. Hot, warm, and cold standby? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Hot: full size and replicated, seconds to take over. Warm: reduced, must scale up. Cold: backups and code, hours.
</details>

<details>
<summary><strong>4. How do you fail back safely? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Resync data, verify, shift traffic gradually, and rehearse failovers regularly—or keep the new primary and demote the old site.
</details>

<details>
<summary><strong>5. Primary region down at 3 a.m. What do you do? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Confirm from several locations, promote the replica, scale the standby, move traffic, check RPO loss, communicate, fence the old primary, and fail back later.
</details>

<details>
<summary><strong>6. Two nodes both think they are primary. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Split brain—prevent with quorum, leases, and fencing tokens; storage must reject stale tokens.
</details>

<details>
<summary><strong>7. Choose a strategy for a payments API. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Active-active reads with single-writer per account/region, or hot standby with synchronous replication for zero RPO.
</details>

<details>
<summary><strong>8. DNS failover is too slow. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Lower TTL, use anycast or a global proxy, and make clients retry alternate endpoints.
</details>

<details>
<summary><strong>9. How do you get zero RPO? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Synchronous replication to the standby, at the cost of write latency and availability coupling.
</details>

<details>
<summary><strong>10. Why is active-active not just double capacity? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Data consistency, conflict resolution, and routing complexity increase—capacity alone is not the hard part.
</details>

<details>
<summary><strong>11. Can automatic failover be harmful? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Yes—on false positives or without fencing. Require multi-location confirmation and guard rails.
</details>

<details>
<summary><strong>12. How do you know the plan works? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Game days with real failovers, measuring RTO and RPO against targets.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Failover Strategies — Master Cheat Sheet
> ### 1. Topologies & Standby Tiers
> - **Active-Active:** All sites serve live traffic; near-instant failover, requires conflict resolution (CRDTs, LWW, partitioned writes).
> - **Active-Passive:** Single writer; simpler consistency, slower cutover.
> - **Standby Levels:** **Hot** (seconds RTO, full cost) · **Warm** (minutes RTO, scaled-down) · **Cold** (hours RTO, backups/IaC).
>
> ### 2. Objectives & Safety
> - **RTO:** Maximum tolerable downtime (drives hot/warm/cold + DNS vs Anycast).
> - **RPO:** Maximum tolerable data loss (sync $\implies \approx 0$; async $\implies$ replica lag).
> - **Split Brain Prevention:** Quorum + lease + **monotonic fencing token** checked by storage to reject stale writers.
>
> ### 3. Failover & Failback Protocol
> - **Detect:** Multi-location probes with hysteresis (never single-probe auto-promote).
> - **Failback:** Resync $\rightarrow$ verify $\rightarrow$ gradual staged shift (never rush).
>
> ### 4. Production Checklist
> - [ ] Enforce monotonic fencing tokens at the storage/DB layer to prevent split brain
> - [ ] Monitor actual async replica lag continuously as your live RPO indicator
> - [ ] Require multi-location detection before promoting a standby
> - [ ] Run scheduled game days to measure real RTO end-to-end

---

## Interview questions

> [!interview]
> **What is the difference between RTO and RPO, and how do they drive architecture?**  
> RTO (Recovery Time Objective) is how long the system may be down—it dictates hot vs. warm vs. cold standby and Anycast vs. DNS failover. RPO (Recovery Point Objective) is how much data you can afford to lose—it dictates synchronous replication ($\text{RPO} \approx 0$) vs. asynchronous replication ($\text{RPO} \ge \text{replica lag}$).

> [!interview]
> **What is split brain during failover, and how do fencing tokens prevent it?**  
> Split brain happens when a network partition tricks a standby into promoting itself while the old primary is still alive and accepting writes, causing divergent data. A fencing token is a monotonically increasing epoch/generation number issued by the consensus lease; the storage layer rejects any write carrying an older token from the deposed primary.

> [!interview]
> **Why is failback (returning to the primary site after recovery) often riskier than the initial failover?**  
> During the outage, the promoted standby accepted new writes. If you flip traffic back to the original primary immediately upon recovery without resyncing, verifying replication, and draining writes in order, you lose or overwrite transactions written during the outage.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Failover Strategies Quiz](/practice/quiz/lb-failover-strategies/).

<details>
<summary><strong>1. Which standby tier offers recovery in seconds vs minutes vs hours?</strong></summary>

**Hot** standby recovers in seconds, **Warm** standby in minutes (requires scaling up), and **Cold** standby in hours (provisioning + backup restore).
</details>

<details>
<summary><strong>2. Why does Active-Active require conflict resolution while Active-Passive does not?</strong></summary>

In Active-Active, multiple regions can accept concurrent writes to the same logical record, requiring CRDTs, Last-Write-Wins, or strict home-region partitioning. Active-Passive has a single writer.
</details>

<details>
<summary><strong>3. If your async database replica lag is 12 seconds when the primary burns down, what is your actual data loss (RPO)?</strong></summary>

Up to the last ~12 seconds of committed writes that had not yet replicated to the standby.
</details>

<details>
<summary><strong>4. Why isn't a lease timeout alone enough to prevent split brain without a fencing token?</strong></summary>

A paused process (e.g., long GC pause or VM freeze) can wake up unaware its lease expired and send a stale write; only the storage layer checking a monotonic fencing token can reject it.
</details>

<details>
<summary><strong>5. What is the single biggest mistake teams make with disaster recovery standbys?</strong></summary>

Never testing them in live game days—discovering during a real outage that backups are corrupt, IAM roles are missing, or the standby lacks capacity.
</details>

<details>
<summary><strong>6. What is the correct order of steps for a safe failback?</strong></summary>

Resync data from the active site to the recovered site $\rightarrow$ verify consistency/lag $\rightarrow$ fence/freeze writes briefly or switch primary cleanly $\rightarrow$ shift traffic gradually.
</details>

---

## Free PDF notes

Download these notes as a printable PDF: [SD-G-012.pdf](/notes/system-design/SD-G-012.pdf).

---

## Sources

- [AWS Well-Architected — Reliability / DR](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html)
- [Azure Architecture Center — Multi-region](https://learn.microsoft.com/en-us/azure/architecture/guide/)
- Kleppmann, *Designing Data-Intensive Applications*, ch. 8–9

---

## Next

Next comes [Lesson 13: Blue-Green & Canary Releases](../13-blue-green-deployments-canary-releases-with-weighted-traffic/README.md): weighted traffic, progressive delivery, and safe rollbacks. See [the track overview](../README.md).
