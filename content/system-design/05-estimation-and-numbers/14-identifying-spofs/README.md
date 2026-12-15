# Lesson 14: Identifying SPOFs: Ask 'What If This Dies?' for Every Box

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 14 of 14** · Prerequisites: [Lesson 13: Identifying Bottlenecks](../13-identifying-bottlenecks/README.md)

> [!sixty]
> 1. **Ask "what if this dies?" on every box, arrow, and off-diagram dependency.** Any single point whose failure stops a critical function is a Single Point of Failure (SPOF).
> 2. **Audit all three SPOF classes.** Look for Box SPOFs (single primary DB), Arrow SPOFs (single LB or NAT gateway), and Hidden SPOFs (DNS, TLS certs, IdP, secrets, CI/CD).
> 3. **Two copies in the same failure domain are not redundant.** Avoid correlated failures (same rack, same AZ, same power/DNS provider) and ensure automatic failover works.
> 4. **Redundancy you have never failed over is just a hope.** Test failover drills regularly and verify cold-cache survival so a failover doesn't trigger a DB stampede.
> 5. **Degrade gracefully and name any accepted SPOFs.** Use timeouts, circuit breakers, and fallbacks so non-critical failures (like recommendations) never take down the core path.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-014.pdf](/notes/system-design/SD-D-014.pdf)

## Roadmap

Before finishing any system design, you must walk the diagram and eliminate silent single points of failure across compute, networking, data, and external dependencies.

After this lecture you will be able to:
- Systematically audit boxes, network arrows, and off-diagram dependencies for SPOFs.
- Distinguish true independent redundancy ($A_2 = 1 - (1 - a)^2$) from correlated failures sharing fate in one AZ or rack.
- Protect against cascading failures using timeouts, circuit breakers, and graceful degradation.
- Spot hidden SPOFs like DNS, TLS certificates, identity providers (IdP), secrets managers, and single-region monitoring.
- Decide when to consciously accept a low-risk SPOF and document its blast radius and recovery plan.

> [!key]
> Identifying SPOFs requires asking "what if this dies?" for every box, arrow, and hidden dependency, then eliminating critical single points with cross-zone redundancy, automated tested failover, timeouts, and graceful degradation.

---

## Words You'll Meet Today

| Word | Meaning |
| :--- | :--- |
| **SPOF** | One failure stops a critical function. |
| **Failover** | Promote/backup takes over. |
| **Blast radius** | Users/features affected. |
| **Graceful degradation** | Core works when extras die. |
| **Correlated failure** | “Two copies” sharing fate. |

---

## Core Definition & Taxonomic Comparison

```mermaid
flowchart TD
    Audit["Ask: What if this dies?"] --> Box["Box SPOF<br/>Single DB"]
    Audit --> Arrow["Arrow SPOF<br/>Single LB / NAT"]
    Audit --> Hidden["Hidden SPOF<br/>DNS, Certs, IdP"]
    Box -->|"Fix"| BoxFix["Multi-AZ +<br/>Auto Failover"]
    Arrow -->|"Fix"| ArrowFix["Anycast /<br/>Dual-AZ LB"]
    Hidden -->|"Fix"| HiddenFix["Multi-provider +<br/>Local Cache"]

    style Audit fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    style Box fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    style Arrow fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    style Hidden fill:#fef9c3,stroke:#ca8a04,color:#713f12
    style BoxFix fill:#dcfce7,stroke:#16a34a,color:#14532d
    style ArrowFix fill:#dcfce7,stroke:#16a34a,color:#14532d
    style HiddenFix fill:#dcfce7,stroke:#16a34a,color:#14532d
```

| Term | Meaning | Example |
| :--- | :--- | :--- |
| **Server SPOF** | One box. | Single primary DB |
| **Arrow SPOF** | One link/NAT/LB | Single LB |
| **Hidden SPOF** | Off-diagram | DNS, certs, IdP, secrets |
| **Accepted SPOF** | Conscious risk | Internal tool single region |

> [!model]
> **The "What If This Dies?" Walk:** Trace a request from the user's device to disk and back, tapping every box (DB, cache, app), every arrow (DNS, LB, NAT), and every off-diagram helper (certs, IdP, monitoring). If tapping one item stops the core business flow—or blinds you during an outage—you found a SPOF.

> [!pitfall]
> **Correlated "Redundancy" & Untested Failover:** Putting two database replicas in the same rack/AZ, placing monitoring inside the same region it monitors, or leaving a synchronous recommendation call without a timeout turns redundancy into an illusion. Always separate failure domains, add timeouts + circuit breakers, and run game-day failover tests.

---

## Component Anatomy & The Observability Gap

```text
 For each box/arrow/hidden dep:
   copies? failure domains? failover auto+tested? blast radius?
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **Multi-pod Deployment** | App redundancy | Single LB/NAT |
| **Primary+replica** | Data copies | Manual failover at 3am |
| **Same-region monitoring** | Metrics | Blind in regional outage |

---

## Mathematical Model & Worked Estimates

Independent nodes: $A_2=1-(1-a)^2$. For $a=0.999$, $A_2=0.999999$ (~32 s/yr)—**only if** failover works and failures are independent.

Single DB at 99.9% ≈ 8.8 h downtime/year.

---

## Metrics, Percentiles & Distributions

MTTR dominates perceived availability more than adding a third idle replica with untested failover.

---

## Compounding Effects at Scale

Cold cache after Redis failover: DB suddenly sees $(1/(1-h))$× reads—cache HA without DB headroom is a latent SPOF cascade.

---

## Numbers Every Backend Engineer Must Know

| Often-forgotten SPOF | Mitigation |
| :--- | :--- |
| LB / NAT | Multi-AZ managed LB |
| DB primary | Auto failover, tested |
| DNS provider | Secondary DNS |
| TLS cert | Auto renew + alert |
| Config/flags | Local cache + defaults |
| One region | Multi-region / DR |
| One person | Docs + rotation |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant User
    participant API
    participant Recs as Recs service
    User->>API: GET page
    API->>Recs: fetch (no timeout)
    Note over API,Recs: Recs hangs → API threads exhaust → total outage
    API-->>User: timeout (everything)
```

---

## Hierarchical Budgets & Capacity Sizing

| Control | Budget |
| :--- | :--- |
| Dependency timeout | e.g. 200 ms for optional |
| Failover RPO/RTO | Stated explicitly |
| Replica placement | Anti-affinity across AZ |

---

## Top Engineering Mitigation Techniques

1. Redundancy across zones. 2. Automatic tested failover. 3. Timeouts + circuit breakers. 4. Graceful degradation. 5. External probes. 6. Name accepted SPOFs.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-1:** Recommendations hung without timeout; page rendering blocked; thread pools drained; core browse died with an optional feature.

**Fix:** 200 ms timeout, circuit breaker, render without recs; chaos-test dependency loss.

---

## Multi-Language Production Code Tabs

````carousel
```go
package spof
func AvailabilityTwoNodes(a float64) float64 {
	// independent failures
	return 1 - (1-a)*(1-a)
}
```

<!-- slide -->

```typescript
export const twoNodeAvailability = (a: number) => 1 - (1 - a) ** 2;
console.log(twoNodeAvailability(0.999)); // 0.999999
// Still need tested automatic failover + independent failure domains
```

<!-- slide -->

```python
def two_node(a=0.999):
    return 1 - (1 - a) ** 2
print(two_node())
# K8s: topologySpreadConstraints across zones
```

<!-- slide -->

```csharp
public static double TwoNode(double a) => 1 - (1 - a) * (1 - a);
// Redundancy without tested failover is hope, not HA.
```
````

---

## Hands-On CLI Verification

```bash
python -c "a=0.999; print(1-(1-a)**2); print((1-0.999)*365*24, 'hours/yr single')"
```

---

## Common Mistakes to Avoid

- Only checking servers.
- Manual-only failover.
- Cache HA but DB can't survive cold cache.
- No timeouts.
- Silent SPOFs.
- Replicas in one rack/zone.
- Monitoring in same failure domain.
- Untested DR.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **SPOF** | Component whose loss stops the system or a critical feature. |
| **Blast radius** | Portion affected by a failure. |
| **Graceful degradation** | Keep core features when non-core deps fail. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How find SPOFs? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Ask what-if for every box/arrow/hidden dep; check copies, domains, failover speed.

</details>

<details>
<summary><strong>Q2. How remove them? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Multi-AZ redundancy, automatic failover, degradation, timeouts/breakers.

</details>

<details>
<summary><strong>Q3. Is a SPOF always a server? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
No—link, cert, config store, region, or person.

</details>

<details>
<summary><strong>Q4. What is blast radius? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Share of users/functions affected; cells/shards shrink it.

</details>

<details>
<summary><strong>Q5. Auth provider down an hour — what still works? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Local JWT validation with cached keys; new logins degrade or secondary IdP.

</details>

<details>
<summary><strong>Q6. Redis failover empties cache — risk? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
DB stampede; size for cold cache, warm, or rate-limit refill.

</details>

<details>
<summary><strong>Q7. Recs hang, whole page dies — why? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
No timeout; add timeout+breaker+degrade.

</details>

<details>
<summary><strong>Q8. Three apps, one LB, one DB — SPOFs? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
LB, DB primary, shared DNS/certs/config; apps themselves not one SPOF.

</details>

<details>
<summary><strong>Q9. Monitoring in same region — problem? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Regional outage blinds you; probe from outside.

</details>

<details>
<summary><strong>Q10. When is keeping a SPOF OK? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
When cost > risk; say so, estimate impact, have recovery plan.

</details>

<details>
<summary><strong>Q11. Are two replicas always enough? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Only with separate domains, auto failover, replicated state, and tests.

</details>

<details>
<summary><strong>Q12. Hidden SPOFs not on the diagram? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
DNS, certs, IdP, secrets, CI/CD, third parties, people.

</details>

---

## Interview questions

> [!interview]
> **You have 3 app servers, 1 load balancer, and 1 primary DB. What are the SPOFs?**  
> The load balancer (Arrow SPOF), the single primary DB (Box SPOF), and any shared hidden dependencies (DNS, TLS certs, IdP, config store). The 3 app servers themselves are not a SPOF if spread across AZs.

> [!interview]
> **A recommendations microservice hangs, and the entire e-commerce homepage goes down. Why?**  
> Missing timeouts, bulkheads, and circuit breakers on a non-critical dependency. Fix by enforcing strict short timeouts, tripping a circuit breaker on failures, and degrading gracefully (returning cached or empty recommendations).

> [!interview]
> **What hidden SPOFs rarely appear on an architecture diagram?**  
> DNS providers, TLS certificate renewal, Identity Providers (IdP/SSO), secrets managers, CI/CD pipelines, third-party payment/SMS webhooks, and monitoring hosted in the same region as production.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Identifying SPOFs Quiz](/practice/quizzes/est-identifying-spofs/).

<details>
<summary><strong>1. What are the three categories of SPOFs to check in every design?</strong></summary>

1. **Box SPOFs** (single primary DB, single queue broker), 2. **Arrow SPOFs** (single LB, NAT gateway, VPC link), and 3. **Hidden SPOFs** (DNS, TLS certs, IdP, secrets, CI/CD).
</details>

<details>
<summary><strong>2. Why are two database replicas in the same rack or Availability Zone NOT true redundancy?</strong></summary>

They suffer **correlated failure**—a single power, cooling, or top-of-rack switch outage kills both copies simultaneously.
</details>

<details>
<summary><strong>3. When does the parallel availability formula `A2 = 1 - (1 - a)^2` actually hold?</strong></summary>

Only when the two components fail **independently** (separate failure domains) and **automatic failover** actually works under load.
</details>

<details>
<summary><strong>4. What happens if your monitoring and alerting stack runs in the exact same region as your production app?</strong></summary>

A regional outage blinds you—alerting goes down with the app. Always probe and alert from an external/independent region.
</details>

<details>
<summary><strong>5. How do you prevent a cache failover from causing a database stampede?</strong></summary>

Size the DB for a cold-cache miss storm, pre-warm the replacement cache before cutover, or use request coalescing (`singleflight`) and rate-limited refill.
</details>

<details>
<summary><strong>6. Is it ever acceptable to leave a SPOF in a system design?</strong></summary>

Yes—when the cost of eliminating it outweighs the risk (e.g., an internal admin tool in one region). State it explicitly, estimate the blast radius, and document the recovery plan.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Identifying SPOFs — Master Cheat Sheet
> ### 1. The 3 SPOF Surfaces
> - **Boxes:** Single primary DB, single coordinator, single queue node
> - **Arrows:** Single Load Balancer, NAT gateway, cross-AZ link
> - **Hidden:** DNS, TLS certs, IdP/auth, secrets manager, CI/CD, same-region monitoring
>
> ### 2. Resilience Formula & Controls
> - **Independent Parallel Availability:** `A_2 = 1 - (1 - a)^2` (requires separate failure domains + working failover)
> - **Cascade Prevention:** Timeouts + Circuit Breakers + Bulkheads + Graceful Degradation
>
> ### 3. SPOF Audit Checklist
> - [ ] Walk every box, arrow, and off-diagram dependency asking *"What if this dies?"*
> - [ ] Separate failure domains (multi-AZ / multi-region)
> - [ ] Test automatic failover and cold-cache recovery regularly
> - [ ] Host monitoring/probing outside the failure domain it watches
> - [ ] Explicitly name any accepted SPOFs and their recovery plan

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-014.pdf](/notes/system-design/SD-D-014.pdf).

---

## Sources

- [SD-D-014.pdf](/notes/system-design/SD-D-014.pdf).
- Google SRE — managing overload & reliability.

---

## Next

You finished the Estimation track. Return to [the track overview](../README.md) or the [System Design course index](../../README.md).
