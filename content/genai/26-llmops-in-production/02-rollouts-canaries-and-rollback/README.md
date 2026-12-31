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

### Canary-to-Rollback Decision Loop (State Machine)

Before promoting a canary stage, the rollout controller evaluates minimum sample guards, absolute error/schema ceilings, and relative error ratios against the concurrent control cohort:

```mermaid
stateDiagram-v2
    [*] --> Shadow: "0% user impact (async mirror)"
    Shadow --> Stage1: "0 crashes, schema OK"
    Stage1 --> Stage5: "N >= 20 AND err <= 2.0%"
    Stage5 --> Stage25: "N >= 20 AND err <= 2.0%"
    Stage25 --> Stage100: "N >= 20 AND err <= 2.0%"
    Stage1 --> RolledBack: "err > 2.0% OR schema > 1.5%"
    Stage5 --> RolledBack: "err > 2.0% OR > 2.5x stable"
    Stage25 --> RolledBack: "err > 2.0% OR > 2.5x stable"
    RolledBack --> [*]: "Config flip: canary_pct = 0%"
    Stage100 --> [*]: "Promoted (skip stable ratio check)"
```

### Concrete numerical example: Blast radius & soak-window math

Suppose your service handles `200` requests/minute (`12,000` requests/hour). You deploy a candidate with an undetected `6.0%` schema-failure rate (compared to `1.0%` on stable):
- **0-to-100% deploy for 15 minutes before manual rollback:** `3,000` requests $\times 6.0\% = 180$ failed user requests.
- **Staged canary at `5%` with automated rollback after `80` canary requests (`~8` minutes):** `80` canary requests $\times 6.25\% = 5$ failed user requests—a **36x reduction in user impact**.

Notice also two subtle boundary conditions:
1. **Minimum sample rule (`N >= 20`):** At `1%` traffic, `1` random failure in `15` requests gives `6.67%`, which can be statistical noise. Requiring `N >= 20` (or `N >= 50` in high-traffic systems) before triggering automated rollback prevents false-positive rollbacks at tiny traffic slices.
2. **100% stage edge case:** When `canary_pct = 100%`, `stable.requests == 0`, so `stable.err_rate == 0.0`. Relative ratio checks (`canary.err_rate > 2.5 * stable.err_rate`) must be guarded with `stable.requests >= min_canary_samples` so you do not divide by zero or roll back a healthy `100%` rollout!

---

## Structured Comparison Matrix: Rollout Strategies

| Strategy | User Impact | What It Validates | Blast Radius | Best Used For |
|---|---|---|---|---|
| **Shadow / Dark Launch** | `0%` (async mirror, responses dropped) | Latency, provider `429`s, crashes, JSON schema validity, token cost | Zero user-facing errors (doubles inference cost during test) | Major model migrations, new provider endpoints, schema rewrites |
| **Sticky Tenant Canary (`1% -> 5% -> 25% -> 100%`)** | Progressive (`1%` to `100%` of tenants) | Live user satisfaction, multi-turn consistency, tool timeouts, business KPIs | Bounded to `canary_pct` for one soak window | Prompt updates, RAG index swaps, router threshold changes |
| **Blue / Green Instant Swap** | `100%` cutover with warm standby | Full-capacity readiness; instant revert to Blue | High (`100%` briefly if Green fails) | Vector index collection swaps where dual-serving is expensive |
| **A/B Experiment (Fixed Split)** | Fixed `50/50` or `90/10` over days | Statistical lift on conversion, retention, or CSAT | Moderate (fixed % for experiment duration) | UX/tone changes where quality differences are subtle |

---

## Constructed Engineering Scenario (Hypothetical Failure)

> [!NOTE]
> **Hypothetical Incident: Mid-Conversation Version Flipping & False-Positive Rollback**
>
> **Context:** A multi-turn customer support agent handles `150` requests/minute (`~9,000` req/hr). The team deploys `v1.6.0` (which changes tool-calling output format from Markdown tables to structured JSON cards) using `random.random() < 0.05` per request instead of sticky hashing.
>
> **What went wrong:**
> 1. **Session corruption:** In `5%` of turns, a user who started on `v1.5.0` (Markdown) suddenly received `v1.6.0` (JSON) on turn 2, and flipped back to `v1.5.0` on turn 3. The frontend parser threw `142` hydration errors in `20` minutes because conversation history mixed two formats.
> 2. **100% rollout trap:** Later, after fixing sticky routing and promoting `v1.6.0` to `100%`, a naive alert rule (`canary_err_rate > 2.5 * stable_err_rate`) fired a false-positive rollback because `stable_requests` had dropped to `0` (`stable_err_rate = 0.0%`, while `canary_err_rate = 0.65% > 2.5 * 0.0%`).
>
> **Remediation:**
> 1. Replace `random.random()` with deterministic sticky hashing `sha256(f"{tenant_id}:{salt}") % 100 < canary_pct`, guaranteeing monotonic cohort expansion (`< 5` is a subset of `< 25`).
> 2. Guard relative cohort comparisons with `stable.requests >= min_canary_samples` so `100%` promotion does not compare against an empty control group.
> 3. Include `release_fingerprint` in Redis session/cache keys so rolling back `v1.6.0 -> v1.5.0` never causes `v1.5.0` to deserialize `v1.6.0` state.

---

## Build it step by step

This pure-Python standard-library rollout controller implements:
- `route_tenant`: deterministic `sha256` sticky routing with monotonic stage expansion and boundary guards (`0%`, `100%`).
- `CohortStats` and `evaluate_canary_stage`: multi-signal gate checking `min_canary_samples`, `max_error_rate`, `max_schema_err_rate`, and guarded relative error ratio (`stable.requests >= min_canary_samples`).
- `simulate_rollout` plus unit tests verifying stickiness, monotonicity, minimum-sample hold, schema-error rollback, faulty-candidate rollback, and healthy `100%` promotion.

```python
import hashlib
import random
from dataclasses import dataclass


@dataclass(frozen=True)
class RolloutConfig:
    stages: tuple[int, ...] = (1, 5, 25, 100)
    min_canary_samples: int = 20
    max_error_rate: float = 0.020
    max_schema_err_rate: float = 0.015
    salt: str = "rel-2026-12"


def route_tenant(tenant_id: str, canary_pct: int, salt: str = "rel-2026-12") -> str:
    if canary_pct <= 0:
        return "stable"
    if canary_pct >= 100:
        return "canary"
    digest = hashlib.sha256(f"{tenant_id}:{salt}".encode("utf-8")).digest()
    bucket = int.from_bytes(digest[:4], "big") % 100
    return "canary" if bucket < canary_pct else "stable"


@dataclass
class CohortStats:
    requests: int = 0
    errors: int = 0
    schema_errors: int = 0

    @property
    def err_rate(self) -> float:
        return self.errors / self.requests if self.requests else 0.0

    @property
    def schema_rate(self) -> float:
        return self.schema_errors / self.requests if self.requests else 0.0


def evaluate_canary_stage(
    canary: CohortStats,
    stable: CohortStats,
    cfg: RolloutConfig,
) -> tuple[str, str]:
    if canary.requests < cfg.min_canary_samples:
        return "HOLD", f"insufficient canary samples ({canary.requests} < {cfg.min_canary_samples})"
    if canary.err_rate > cfg.max_error_rate:
        return "ROLLBACK", f"canary err_rate {canary.err_rate:.2%} > {cfg.max_error_rate:.2%}"
    if canary.schema_rate > cfg.max_schema_err_rate:
        return "ROLLBACK", f"canary schema_rate {canary.schema_rate:.2%} > {cfg.max_schema_err_rate:.2%}"
    if stable.requests >= cfg.min_canary_samples and canary.err_rate > stable.err_rate * 2.5 and canary.errors >= 3:
        return "ROLLBACK", f"canary err_rate {canary.err_rate:.2%} > 2.5x stable ({stable.err_rate:.2%})"
    return "PROMOTE", "healthy within soak thresholds"


def simulate_rollout(cfg: RolloutConfig, canary_err_rate: float, total_per_stage: int = 1000) -> str:
    rng = random.Random(7)
    stable_err_rate = 0.008
    for pct in cfg.stages:
        stats = {"stable": CohortStats(), "canary": CohortStats()}
        for i in range(total_per_stage):
            cohort = route_tenant(f"tenant-{i % 200}", pct, cfg.salt)
            st = stats[cohort]
            st.requests += 1
            err_p = canary_err_rate if cohort == "canary" else stable_err_rate
            if rng.random() < err_p:
                st.errors += 1
        decision, reason = evaluate_canary_stage(stats["canary"], stats["stable"], cfg)
        print(
            f"Stage {pct:>3}% | stable: {stats['stable'].errors}/{stats['stable'].requests} ({stats['stable'].err_rate:.2%}) | "
            f"canary: {stats['canary'].errors}/{stats['canary'].requests} ({stats['canary'].err_rate:.2%}) -> {decision} ({reason})"
        )
        if decision == "ROLLBACK":
            return "ROLLED_BACK"
    return "PROMOTED_100%"


def run_tests() -> None:
    # 1. Sticky routing determinism and monotonicity
    t = "tenant-42"
    c1 = route_tenant(t, 10, "s1")
    assert c1 == route_tenant(t, 10, "s1")
    # If in canary at 10%, must also be in canary at 25% with same salt
    for i in range(100):
        tid = f"t-{i}"
        if route_tenant(tid, 10, "s1") == "canary":
            assert route_tenant(tid, 25, "s1") == "canary"

    # 2. Boundary routing
    assert route_tenant("any", 0) == "stable"
    assert route_tenant("any", 100) == "canary"

    # 3. Minimum sample guard prevents false rollback at N < 20
    cfg = RolloutConfig()
    dec, _ = evaluate_canary_stage(CohortStats(requests=15, errors=1), CohortStats(requests=985, errors=5), cfg)
    assert dec == "HOLD"

    # 4. Schema failure triggers rollback
    dec_sch, _ = evaluate_canary_stage(
        CohortStats(requests=100, errors=0, schema_errors=3),
        CohortStats(requests=900, errors=5, schema_errors=1),
        cfg,
    )
    assert dec_sch == "ROLLBACK"

    print("Rollout 1 (faulty candidate 3.5% error rate):")
    res1 = simulate_rollout(cfg, canary_err_rate=0.035)
    assert res1 == "ROLLED_BACK"

    print("\nRollout 2 (healthy candidate 0.5% error rate):")
    res2 = simulate_rollout(cfg, canary_err_rate=0.005, total_per_stage=2000)
    assert res2 == "PROMOTED_100%"
    print("All assertions passed!")


if __name__ == "__main__":
    run_tests()
```

**Observed output:**

```text
Rollout 1 (faulty candidate 3.5% error rate):
Stage   1% | stable: 12/985 (1.22%) | canary: 1/15 (6.67%) -> HOLD (insufficient canary samples (15 < 20))
Stage   5% | stable: 10/920 (1.09%) | canary: 5/80 (6.25%) -> ROLLBACK (canary err_rate 6.25% > 2.00%)

Rollout 2 (healthy candidate 0.5% error rate):
Stage   1% | stable: 24/1970 (1.22%) | canary: 0/30 (0.00%) -> PROMOTE (healthy within soak thresholds)
Stage   5% | stable: 14/1840 (0.76%) | canary: 0/160 (0.00%) -> PROMOTE (healthy within soak thresholds)
Stage  25% | stable: 9/1430 (0.63%) | canary: 4/570 (0.70%) -> PROMOTE (healthy within soak thresholds)
Stage 100% | stable: 0/0 (0.00%) | canary: 13/2000 (0.65%) -> PROMOTE (healthy within soak thresholds)
All assertions passed!
```

Notice how in Rollout 1, `Stage 1%` (`15` canary requests) held rather than rolling back on `1` noisy error (`6.67%`), while `Stage 5%` (`80` canary requests, `6.25%`) confirmed the regression and triggered `ROLLBACK`. In Rollout 2, the healthy candidate promoted cleanly through `100%`.

### Walkthrough of the Rollout Controller & Edge-Case Guards

The implementation models four production invariants that prevent common canary bugs:
- **Deterministic & monotonic `route_tenant`**: Hashing `f"{tenant_id}:{salt}"` and taking `int.from_bytes(digest[:4], "big") % 100` ensures that any tenant in the `5%` cohort (`bucket < 5`) remains in the `25%` cohort (`bucket < 25`) when promoted, avoiding mid-conversation version flips.
- **Explicit boundary short-circuits**: `canary_pct <= 0` always returns `"stable"` and `canary_pct >= 100` always returns `"canary"`, preventing off-by-one bucket bugs at `0%` or `100%`.
- **Minimum sample guard (`HOLD`)**: At `1%` traffic, `1` failure in `15` requests is `6.67%`. Returning `"HOLD"` instead of `"ROLLBACK"` when `canary.requests < min_canary_samples` prevents false-positive rollbacks during the first few minutes of a stage.
- **Empty-control guard at `100%`**: Checking `stable.requests >= cfg.min_canary_samples` before evaluating `canary.err_rate > stable.err_rate * 2.5` prevents a false rollback at `Stage 100%` when `stable.requests == 0`.
- **Dual-signal rollback**: Both general request errors (`err_rate > 2.0%`) and malformed JSON outputs (`schema_rate > 1.5%`) trigger an immediate `ROLLBACK` even if HTTP status codes are `200 OK`.

### Designing Instant Rollback and Backward-Compatible State

A canary rollout is only safe if **rollback is faster than the incident**:
- **Keep N-1 warm in the gateway:** Both `v1.4.0` (stable) and `v1.5.0` (canary) manifests must be loaded in memory or in a fast config store (Redis, etcd, LaunchDarkly). Rolling back means setting `canary_pct = 0`, which takes `< 1` second and requires zero container rebuilds.
- **Isolate caches and session state:** If `v1.5.0` adds a new required field to cached JSON responses or writes a new tool-call format into conversation history, include `release_fingerprint` in cache keys and keep conversation-history readers forward-compatible (ignore unknown fields). Otherwise, rolling back to `v1.4.0` will cause `v1.4.0` to crash on state written during the `5%` canary.
- **Automate soak-window promotion, or require 1-click sign-off:** Low-risk prompt releases can auto-promote from `1% -> 5% -> 25% -> 100%` after each `15–60` minute soak window passes all telemetry checks; high-risk model swaps should pause at `25%` for human dashboard review before `100%`.

### Production Canary Checklist

Before promoting a release through `1% -> 5% -> 25% -> 100%`, confirm these operational safeguards are active:
1. **Cohort-tagged telemetry:** Every log line, OTel span, and Prometheus metric must carry `cohort="canary"|"stable"` and `release_fingerprint` so dashboards split cleanly without manual log parsing.
2. **Soak-window timers:** Define explicit minimum soak durations per stage (e.g., `15m` at `1%`, `30m` at `5%`, `60m` at `25%`) *and* minimum sample counts (`N >= 20` or `N >= 50`) so neither low traffic nor brief blips cause erratic promotion/rollback decisions.
3. **Latency and cost parity checks:** Do not gate canary promotion solely on HTTP `5xx` errors; also compare `p95` latency (`<= 1.25x` stable) and average output tokens per request (`<= 1.3x` stable) to catch verbose-output regressions early.
4. **Salt rotation:** Change `rollout_salt` on every new release (e.g., `rel-2026-12-15`) so the same 5% of tenants are not permanently stuck in experimental cohorts.
5. **Drain-safe rollback:** Ensure in-flight streaming responses finish on their assigned manifest while new requests immediately route to `stable` when `canary_pct` flips to `0%`.

---

## Common mistakes and debugging

- **Random per-request coin flips instead of sticky hashing:** If a user's turn 1 hits `v2` and turn 2 hits `v1`, conversation tone and tool behavior shift mid-session, corrupting multi-turn metrics. Fix: hash `session_id` or `tenant_id` deterministically.
- **Rolling back by reverting Git and waiting for a 10-minute Docker rebuild:** By the time CI finishes, the incident is over and thousands of users were impacted. Fix: keep the previous bundle active and roll back via a runtime feature flag or gateway weight change.
- **Forgetting stateful dependencies during rollback:** If `v2` wrote a new memory/cache schema that `v1` cannot parse, rolling back `v2` breaks `v1`. Always keep cache keys and state schemas versioned or backward-compatible.
- **Using the same hash salt across every release:** If `umbrella` is always in the `0–4%` bucket, the same 5% of customers suffer every experimental canary. Rotate `salt` per release so canary exposure is fairly distributed.
- **Relative ratio checks at 100% traffic:** Comparing `canary.err_rate > 2.5 * stable.err_rate` when `stable.requests == 0` triggers a spurious rollback at the final stage. Always guard relative comparisons with `stable.requests >= min_canary_samples`.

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

3. **How do you prevent shadow traffic from doubling your production rate-limit (`429`) exposure?**
   <details>
   <summary>Model Answer</summary>

   Apply a sampling cap to shadow mirroring (e.g., mirror `10%` of requests up to a fixed RPS ceiling), use a separate provider API key/quota pool for shadow runs, and give shadow requests lower priority with no retries so they never compete with live user traffic.
   </details>

4. **Your canary shows +400ms p95 latency at 5% traffic, even though error rate is 0%. Should you promote to 25%?**
   <details>
   <summary>Model Answer</summary>

   No—hold or roll back if it breaches your latency SLO. A 400ms regression at 5% traffic can become much worse at 25–100% due to queue amplification or longer output token generation, and can trigger downstream gateway timeouts.
   </details>

5. **What happens if a canary writes a new vector memory format to your user-profile store and you have to roll back?**
   <details>
   <summary>Model Answer</summary>

   If `v1` cannot parse `v2`'s new format, rollback will fail for every user touched during the canary. To guarantee safe rollback, use expand-and-contract schema evolution: `v1` must ignore unknown fields (forward compatibility) or `v2` must dual-write/version its namespace (`mem_v2`) so `v1` continues reading `mem_v1` cleanly.
   </details>

6. **Why should you compare canary vs. concurrent control rather than canary vs. yesterday's production metrics?**
   <details>
   <summary>Model Answer</summary>

   Traffic mix, time-of-day complexity, upstream provider latency, and external events shift constantly. Comparing against a concurrent control cohort over the exact same time window isolates the release's true causal effect from environmental noise.
   </details>

7. **If your service only gets 500 requests per day, how do you adapt a `1% -> 5% -> 25% -> 100%` canary schedule?**
   <details>
   <summary>Model Answer</summary>

   At 500 requests/day, `1%` is only `5` requests/day—far below `min_canary_samples = 20`. Use **shadow traffic** on `100%` of requests for 24 hours to validate schema/latency with zero user risk, then start the live canary at `10%` or `20%` (`50–100` requests/day) so you reach statistical confidence within hours instead of weeks.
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
