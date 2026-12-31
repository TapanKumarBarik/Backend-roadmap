# Rollouts, Canaries and Rollback

**Track 26: LLMOps in Production · Lesson 3 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Offline evals cannot predict every live failure.** Real users send adversarial, messy, and multi-turn inputs that never appeared in your golden set; ship changes gradually (`1% -> 5% -> 25% -> 100%`).
> 2. **Use deterministic sticky routing.** Hash `tenant_id` or `user_id` with a rollout salt so a user stays on the same version across turns rather than flipping between `v1` and `v2` mid-conversation.
> 3. **Shadow traffic tests latency and schema safely.** Mirroring live requests asynchronously to `v2` without returning `v2` to users catches crashes and latency spikes with zero user impact.
> 4. **Compare cohorts on identical time windows.** Never compare `v2` today against `v1` last week; compare `v2` canary against `v1` control on the same live traffic window.
> 5. **Rollback must be a single config flip, not a redeploy.** Keep the prior manifest warm and revert routing weights in seconds when error or schema-failure thresholds trip.

> [!key]
> Ship LLM changes through staged traffic ramps with deterministic sticky routing, live control-vs-canary comparison, and automated config-flag rollback—never a 0-to-100% cutover.

<!-- play: genai-agent-breaker -->

## Why this matters

Even a release that passes every offline gate can fail in production. Live traffic brings distribution shifts, unexpected tool outputs, rate-limit interactions, and multi-turn context buildup that static eval sets rarely capture. If you flip 100% of users onto a new prompt or model snapshot at once, a subtle JSON formatting bug or latency spike hits every customer simultaneously.

Learning how to handle **shipping a prompt or model change gradually**, **comparing versions on live traffic**, and **rolling back safely** limits the blast radius of any bad release to a small percentage of requests for a few minutes.

---

## How it works

Traffic enters an LLM gateway that hashes `tenant_id + rollout_salt` into a `[0, 99]` bucket and compares it against the current canary percentage:

```mermaid
flowchart LR
    REQ["Incoming Request (tenant_id)"] --> H["hash(tenant_id + salt) % 100"]
    H -->|"< canary_pct"| CAN["Canary Bundle (v1.5.0)"]
    H -->|">= canary_pct"| STB["Stable Bundle (v1.4.0)"]
    CAN --> MET["Live Cohort Telemetry (error%, schema_err%, p95, cost)"]
    STB --> MET
    MET -->|"Canary > threshold"| RB["Auto-Rollback: canary_pct = 0%"]
    MET -->|"Healthy over soak window"| PR["Promote: 1% -> 5% -> 25% -> 100%"]
```

### Concrete numerical example: Blast radius & soak-window math

Suppose your service handles `200` requests/minute (`12,000` requests/hour). You deploy a candidate with an undetected `6.0%` schema-failure rate (compared to `1.0%` on stable):
- **0-to-100% deploy for 15 minutes before manual rollback:** `3,000` requests $\times 6.0\% = 180$ failed user requests.
- **Staged canary at `5%` with automated rollback after `80` canary requests (`~8` minutes):** `80` canary requests $\times 6.25\% = 5$ failed user requests—a **36x reduction in user impact**.

Notice also the minimum sample rule: at `1%` traffic, `1` random failure in `15` requests gives `6.67%`, which can be statistical noise. Requiring at least `N >= 20` (or `N >= 50` in high-traffic systems) canary requests before triggering automated rollback prevents false-positive rollbacks at tiny traffic slices.

---

## Build it step by step

This pure-Python standard-library script implements deterministic sticky tenant routing (`sha256` modulo 100) and simulates a staged rollout (`1% -> 5% -> 25% -> 100%`) that automatically rolls back when the canary error rate breaches `2.0%` with sufficient sample size.

```python
import hashlib
import random


def route_tenant(tenant_id: str, canary_pct: int, salt: str = "rel-2026-12") -> str:
    digest = hashlib.sha256(f"{tenant_id}:{salt}".encode("utf-8")).digest()
    bucket = int.from_bytes(digest[:4], "big") % 100
    return "canary" if bucket < canary_pct else "stable"


def simulate_rollout(stages: list[int], total_per_stage: int = 1000, canary_err_rate: float = 0.035):
    rng = random.Random(7)
    stable_err_rate = 0.008
    max_err_threshold = 0.020

    for pct in stages:
        counts = {"stable": [0, 0], "canary": [0, 0]}  # [requests, errors]
        for i in range(total_per_stage):
            cohort = route_tenant(f"tenant-{i % 200}", pct)
            err_p = canary_err_rate if cohort == "canary" else stable_err_rate
            counts[cohort][0] += 1
            if rng.random() < err_p:
                counts[cohort][1] += 1

        c_req, c_err = counts["canary"]
        s_req, s_err = counts["stable"]
        c_rate = (c_err / c_req) if c_req else 0.0
        s_rate = (s_err / s_req) if s_req else 0.0
        print(f"Stage {pct:>3}% | stable: {s_err}/{s_req} ({s_rate:.2%}) | canary: {c_err}/{c_req} ({c_rate:.2%})")
        if c_req >= 20 and c_rate > max_err_threshold:
            print(f"  -> ROLLBACK triggered at {pct}%: canary error rate {c_rate:.2%} > {max_err_threshold:.2%}")
            return "ROLLED_BACK"
    return "PROMOTED_100%"


print("Sticky routing check:")
for t in ["acme", "globex", "initech", "umbrella"]:
    print(f"  {t:8s} @ 25% -> {route_tenant(t, 25)}")

print("\nRollout simulation:")
result = simulate_rollout([1, 5, 25, 100])
print(f"Final state: {result}")
```

**Observed output:**

```text
Sticky routing check:
  acme     @ 25% -> stable
  globex   @ 25% -> stable
  initech  @ 25% -> stable
  umbrella @ 25% -> canary

Rollout simulation:
Stage   1% | stable: 12/985 (1.22%) | canary: 1/15 (6.67%)
Stage   5% | stable: 10/920 (1.09%) | canary: 5/80 (6.25%)
  -> ROLLBACK triggered at 5%: canary error rate 6.25% > 2.00%
Final state: ROLLED_BACK
```

Notice how at `1%` (`15` canary requests), `1` error was `6.67%`, which did not trip the `c_req >= 20` guard; at `5%` (`80` canary requests), `5` errors (`6.25%`) confirmed the regression and triggered `ROLLED_BACK` before reaching `25%` or `100%`.

---

## Common mistakes and debugging

- **Random per-request coin flips instead of sticky hashing:** If a user's turn 1 hits `v2` and turn 2 hits `v1`, conversation tone and tool behavior shift mid-session, corrupting multi-turn metrics. Fix: hash `session_id` or `tenant_id` deterministically.
- **Rolling back by reverting Git and waiting for a 10-minute Docker rebuild:** By the time CI finishes, the incident is over and thousands of users were impacted. Fix: keep the previous bundle active and roll back via a runtime feature flag or gateway weight change.
- **Forgetting stateful dependencies during rollback:** If `v2` wrote a new memory/cache schema that `v1` cannot parse, rolling back `v2` breaks `v1`. Always keep cache keys and state schemas versioned or backward-compatible.
- **Using the same hash salt across every release:** If `umbrella` is always in the `0–4%` bucket, the same 5% of customers suffer every experimental canary. Rotate `salt` per release so canary exposure is fairly distributed.

---

## Interview practice

1. **When would you use shadow (dark-launch) traffic instead of a 1% live canary?**
   <details>
   <summary>Model Answer</summary>

   Use shadow traffic when you want to measure latency, token usage, provider rate limits, and JSON schema validity on real production inputs with zero user-facing risk—for example, when migrating to a new model provider or a major prompt rewrite. Shadowing cannot measure user clicks or thumbs-up/down, so it precedes—rather than replaces—a live canary.
   </details>

2. **Why is `hash(tenant_id + release_salt) % 100 < canary_pct` better than `random.random() < canary_pct / 100`?**
   <details>
   <summary>Model Answer</summary>

   Deterministic hashing keeps a tenant or session pinned to the same version across requests (and across `5% -> 25%` promotions, since `< 5` is a subset of `< 25`), preventing mid-conversation behavior flips while rotating which tenants are in the canary on future releases via `release_salt`.
   </details>

---

> [!cheatsheet] Rollouts, Canaries & Rollback — Cheat Sheet
> - **Ramp:** Shadow (0% user impact) -> `1%` -> `5%` -> `25%` -> `100%`
> - **Sticky Routing:** `int(sha256(f"{tenant_id}:{salt}")[:4]) % 100 < canary_pct`
> - **Minimum Sample Guard:** Require `canary_requests >= N_min` before auto-rollback to avoid 1-request noise
> - **Instant Rollback:** Flip gateway weight to `0%` in seconds; keep cache/state schemas backward-compatible

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Rollouts, Canaries and Rollback Quiz](/practice/quiz/genai-26-02-rollouts-canaries-and-rollback/).

<details>
<summary><strong>1. Why should a canary router hash <code>tenant_id + release_salt</code> instead of calling <code>random.random()</code>?</strong></summary>

Hashing keeps a user or tenant on the same version across a session and monotonically expands the cohort as `canary_pct` increases, while `release_salt` prevents the same tenants from always being guinea pigs.
</details>

<details>
<summary><strong>2. What can shadow traffic validate, and what can it NOT validate?</strong></summary>

Shadow traffic validates latency, token cost, exceptions, and output schema validity on live inputs, but cannot measure user-facing engagement, clicks, or explicit feedback.
</details>

<details>
<summary><strong>3. Why should automated rollback wait for a minimum canary request count (e.g., <code>N >= 20</code>)?</strong></summary>

At very low traffic (such as 1% during the first minute), a single transient failure out of 5–15 requests creates a misleadingly high error rate.
</details>

<details>
<summary><strong>4. Why must rollback be a runtime config/routing change rather than a code redeploy?</strong></summary>

A code rebuild and container rollout takes minutes, whereas flipping a gateway weight or feature flag restores stable traffic in seconds.
</details>

<details>
<summary><strong>5. What happens if <code>v2</code> writes a new response format into a shared Redis cache before rolling back to <code>v1</code>?</strong></summary>

`v1` may fail to deserialize `v2`'s cached entries. Including the bundle fingerprint in the cache key prevents cross-version cache poisoning.
</details>

<details>
<summary><strong>6. Why should you compare canary metrics against a concurrent control cohort rather than yesterday's baseline?</strong></summary>

Time-of-day traffic shifts, upstream provider latency spikes, and breaking news events affect both cohorts equally only when measured over the same live time window.
</details>

---

## References

- [Google SRE Workbook: Canarying Releases](https://sre.google/workbook/canarying-releases/) — cohort selection, soak windows, and automated rollback criteria.
- [Martin Fowler: Canary Release](https://martinfowler.com/bliki/CanaryRelease.html) — incremental traffic shifting and risk reduction.
- [LaunchDarkly / Feature Flag Best Practices](https://launchdarkly.com/blog/canary-releases/) — sticky bucketing and instant flag-based rollbacks.

---

## Summary

You now know how to roll out prompt and model changes incrementally using deterministic sticky routing, compare live canary and control cohorts safely, and trigger fast, config-driven rollbacks when error thresholds trip.

---

Previous: [Release Gates for LLM Changes](../01-release-gates-for-llm-changes/README.md) · Next: [Cost Controls: Caching, Routing and Budgets](../03-cost-controls-caching-routing-and-budgets/README.md) · Track overview: [Track: LLMOps in Production](../README.md)
