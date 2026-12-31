# Capstone: An LLMOps Runbook

**Track 26: LLMOps in Production · Lesson 7 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **An LLMOps runbook connects all six operational controls into one executable contract.** Versioning, offline gates, staged canaries, cost budgets, slice monitoring, and incident response only work when wired together.
> 2. **Write the release process as a checklist with hard stop conditions.** Every PR must produce an immutable bundle fingerprint, pass Tier 1/2 offline gates, and ramp `1% -> 5% -> 25% -> 100%` with sticky routing.
> 3. **Pair every alert with an explicit owner and action.** An alert without a runbook step ("if `exports` NegFB > 10%, inspect cluster and revert or patch") is just noise.
> 4. **Practice mock incidents before a real outage.** Running tabletop drills verifies that rollback flags, fallback models, and budget throttles actually work under pressure.
> 5. **Every incident closes the loop.** Postmortems feed sanitized failure traces back into the CI regression set so the runbook gets stronger over time.

> [!key]
> A production LLMOps runbook is not a static wiki page—it is a concrete, tested operating loop linking release manifests, CI gates, canary rollbacks, cost caps, slice alerts, and incident drills.

<!-- play: genai-api-bucket -->

## Why this matters

Individual tools—a prompt repo, a dashboard, a cache, a Slack alert—do not keep an LLM service reliable on their own. During a 2:00 AM incident or a high-stakes model upgrade, engineers need a single, unambiguous playbook that answers: how do we **write the release process**, how do we **write the monitoring and alert plan**, and what happens when we **walk through a mock incident**?

This capstone brings all six previous lessons together into a unified LLMOps runbook and an end-to-end Python drill you can adapt directly for your own team.

---

## How it works

The complete LLMOps lifecycle forms a closed loop from commit to production telemetry and back to CI:

```mermaid
flowchart LR
    VER["00: Immutable Bundle (prompt + model + index)"] --> GATE["01: CI Release Gate (overall, slices, P0 safety)"]
    GATE -->|"PASS"| CAN["02: Canary Ramp (1% -> 5% -> 25% -> 100%)"]
    CAN -->|"Healthy"| PROD["03 & 04: Prod Gateway (Cache, Router, Budget, Slice Monitor)"]
    CAN -->|"Error > 2%"| RB["05: Auto-Rollback + Incident Drill"]
    PROD -->|"Drift / Burn Alert"| RB
    RB -->|"Sanitized Failure Trace"| GATE
```

### 1. The Release Process (Template)

1. **Bundle:** Tag manifest `vX.Y.Z` with pinned `model_id`, `prompt_template`, `output_schema`, `decoding_params`, and `index_snapshot_id`; record its `12`-char SHA-256 fingerprint.
2. **Offline Gate:** Run Tier 1 (`0` P0 safety/schema failures) and Tier 2 (`500+` case regression set: overall delta $\ge -1.0\%$, every slice $\ge -2.0\%$, `p95 <= 1,800 ms`, `cost <= $4.50 / 1k`).
3. **Canary Ramp:** Deploy via sticky `tenant_id` hash at `1%` (`15` min) -> `5%` (`30` min) -> `25%` (`60` min) -> `100%`. Auto-rollback if `canary_requests >= 20` and `error_rate > 2.0%`.

### 2. The Monitoring & Alert Plan (Concrete Thresholds)

| Signal | Window | Threshold | Severity | Immediate Runbook Action |
|---|---|---|---|---|
| SLO Error-Budget Burn (`99.5%`) | `1h` / `5m` | `>= 14.4x` (`7.2%` err) | **SEV-1** | Rollback active canary; open circuit breaker to fallback model |
| Schema / JSON Failure Rate | `5m` | `> 2.0%` | **SEV-1** | Rollback manifest via gateway flag; inspect malformed output sample |
| Slice Negative Feedback | `1h` | `> 10.0%` (min `N=50`) | **SEV-2** | Cluster failing `trace_id`s; hotfix or disable affected slice/tool |
| Daily Cost Budget | Rolling `24h` | `90%` / `100%` | **Warn / SEV-2** | `90%`: throttle complex route to small model; `100%`: cap/cache-only |

### 3. Mock Incident Walkthrough

- **02:00 UTC:** `v2.1.0` (`1ab4a526c51f`) passes offline gates (`+1.4%` overall, `0` safety failures, `1,280 ms` p95) and enters `5%` canary.
- **02:12 UTC:** Canary `err_rate` hits `3.2%` (above `2.0%` limit) due to an edge-case tool timeout in production; automated rollback reverts canary weight to `0%`.
- **02:18 UTC:** Simultaneously, a retry burst pushes daily spend to `$46.50 / $50.00` (`93%`); budget guard throttles non-critical routes to the small model (`THROTTLE_TO_SMALL`).
- **09:00 UTC:** Postmortem promotes the anonymized timeout trace into the CI regression set and adds a per-tool timeout assertion.

---

## Build it step by step

This pure-Python standard-library runbook engine executes all four stages of the mock drill—bundle fingerprinting, offline gate evaluation, canary rollback check, and daily cost-budget throttling—in a single deterministic run.

```python
import hashlib
import json


def runbook_drill():
    manifest = {"version": "2.1.0", "model": "gpt-4o-mini", "prompt_sha": "a9f31c", "temp": 0.0}
    bundle_id = hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()[:12]

    gate = {"pass_rate_delta": +0.014, "safety_failures": 0, "p95_ms": 1280, "cost_per_1k": 3.40}
    gate_ok = gate["safety_failures"] == 0 and gate["pass_rate_delta"] >= -0.01 and gate["p95_ms"] <= 1800

    canary = {"stage_pct": 5, "err_rate": 0.032, "err_limit": 0.020}
    rollback = canary["err_rate"] > canary["err_limit"]

    budget = {"daily_limit_usd": 50.0, "spent_usd": 46.5}
    budget_pct = budget["spent_usd"] / budget["daily_limit_usd"]

    print(f"1. Release bundle: {manifest['version']} ({bundle_id})")
    print(f"2. Offline gate:   {'PASS' if gate_ok else 'BLOCK'} (delta={gate['pass_rate_delta']:+.3f}, p95={gate['p95_ms']}ms)")
    print(f"3. Canary @ {canary['stage_pct']}%:   {'ROLLBACK' if rollback else 'PROMOTE'} (err={canary['err_rate']:.1%} > {canary['err_limit']:.1%})")
    print(f"4. Cost budget:    {budget_pct:.0%} used (${budget['spent_usd']:.2f}/${budget['daily_limit_usd']:.2f}) -> {'THROTTLE_TO_SMALL' if budget_pct >= 0.9 else 'OK'}")


runbook_drill()
```

**Observed output:**

```text
1. Release bundle: 2.1.0 (1ab4a526c51f)
2. Offline gate:   PASS (delta=+0.014, p95=1280ms)
3. Canary @ 5%:   ROLLBACK (err=3.2% > 2.0%)
4. Cost budget:    93% used ($46.50/$50.00) -> THROTTLE_TO_SMALL
```

Even when `v2.1.0` passed offline evals, the canary check caught the `3.2%` live error rate at `5%` traffic and the cost guard throttled spend at `93%`—demonstrating defense in depth.

---

## Common mistakes and debugging

- **Writing a runbook once and never testing it:** Untested rollback flags, stale dashboards, and expired fallback API keys fail during real outages. Schedule quarterly game-day drills.
- **Alert fatigue from noisy thresholds:** Paging on-call for `1` error at `1%` traffic or `5%` daily budget variance causes engineers to mute alerts. Require minimum sample sizes and action-mapped thresholds.
- **Disconnecting the postmortem from CI:** If incident findings stay in a Google Doc instead of becoming a new eval case or gate check, the same regression will recur within months.

---

## Interview practice

1. **You are asked to design the LLMOps production readiness checklist for a new customer-facing RAG assistant. What are the 5 non-negotiable items before launch?**
   <details>
   <summary>Model Answer</summary>

   (1) Immutable release manifest (prompt, schema, pinned model snapshot, decoding params, index snapshot) logged with every `trace_id`; (2) CI release gate with P0 safety/schema checks and per-slice regression floors; (3) Staged canary rollout with sticky routing and one-click config rollback; (4) Cost controls (prefix/response caching, small-model routing, and 90%/100% spend caps); (5) Slice-level quality + SLO burn-rate alerts paired with a tested fallback model and incident runbook.
   </details>

2. **Why did a release that passed a 500-case offline eval still trigger a canary rollback in production?**
   <details>
   <summary>Model Answer</summary>

   Offline evals approximate historical traffic, whereas live traffic includes unseen user phrasing, real-time upstream latency/timeouts, multi-turn state, and third-party tool failures. That is exactly why staged canaries (`1% -> 5% -> 25% -> 100%`) and automated rollback exist as a second line of defense.
   </details>

---

> [!cheatsheet] LLMOps Runbook — Master Cheat Sheet
> - **00 Versioning:** Immutable bundle `(prompt, schema, model_snapshot, params, index)` -> `sha256[:12]`
> - **01 Gates:** Tier 1 deterministic (`0` safety/schema) + Tier 2 slices (`>= -2%`) + latency/cost ceilings
> - **02 Rollouts:** Sticky `tenant_id` hash -> `1% -> 5% -> 25% -> 100%` -> instant flag rollback
> - **03 Costs:** Response cache + prefix layout + complexity router + `90%` soft downgrade / `100%` cap
> - **04 Monitoring:** Implicit + explicit + sampled judge by slice -> promote sanitized failures to CI
> - **05 Incidents:** SLO burn-rate paging + circuit breaker fallback + blameless postmortem

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone: An LLMOps Runbook Quiz](/practice/quiz/genai-26-06-capstone-an-llmops-runbook/).

<details>
<summary><strong>1. Why must every alert in a monitoring plan map to a concrete runbook action and owner?</strong></summary>

Alerts without a clear owner and mitigation step cause confusion during outages and lead to alert fatigue.
</details>

<details>
<summary><strong>2. In the mock incident walkthrough, why did <code>v2.1.0</code> reach canary despite passing offline gates?</strong></summary>

Offline evals cannot replicate live production dependencies like real-time tool timeouts or unseen traffic distributions; defense in depth uses canaries to catch what offline evals miss.
</details>

<details>
<summary><strong>3. What action does the cost budget guard take at 90% of daily spend?</strong></summary>

It gracefully throttles/downgrades eligible requests to a smaller, cheaper model (`THROTTLE_TO_SMALL`) instead of immediately failing all requests.
</details>

<details>
<summary><strong>4. Why should teams run periodic mock incident drills (game days)?</strong></summary>

To verify that rollback flags, fallback model credentials, circuit breakers, and alert routing actually work before a real SEV-1 outage.
</details>

<details>
<summary><strong>5. How does the LLMOps loop close after an incident is resolved?</strong></summary>

The sanitized failing production trace is promoted into the CI regression set and a gate or guardrail is added so the failure cannot reoccur silently.
</details>

<details>
<summary><strong>6. Which Track 26 artifact ties a live production error back to the exact prompt, model, and index that produced it?</strong></summary>

The immutable release manifest fingerprint logged alongside `trace_id`.
</details>

---

## References

- [Google SRE Book: Managing Incidents](https://sre.google/sre-book/managing-incidents/) — roles, communication cadence, and runbook execution.
- [Google SRE Workbook: Production Readiness Review](https://sre.google/workbook/production-readiness/) — launch checklists, SLOs, and operational handoff.
- [OpenTelemetry GenAI Semantic Conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/) — end-to-end observability across prompts, models, and tools.

---

## Summary

You have completed Track 26 (**LLMOps in Production**) by assembling an end-to-end runbook that connects immutable versioning, multi-slice CI gates, sticky canary rollouts, cost controls, slice-level quality monitoring, and incident response into one resilient operational loop.

---

Previous: [Incident Response for LLM Applications](../05-incident-response-for-llm-applications/README.md) · Track overview: [Track: LLMOps in Production](../README.md)
