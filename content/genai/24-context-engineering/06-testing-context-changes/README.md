# Testing Context Changes

**Track 24: Context Engineering · Lesson 7 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Never ship a context change on vibes.** Changing chunk size, compaction thresholds, or block ordering can silently drop a critical constraint on 15% of queries while looking fine on one manual test.
> 2. **Build a golden evaluation set.** Each test case pairs a scenario with `required_facts` (must survive into the assembled context), `forbidden_facts` (stale or leaked values that must not appear), and a `max_tokens` budget.
> 3. **Measure quality, cost, and cache efficiency together.** Track `pass_rate`, `avg_tokens`, `prefix_intact_rate`, and `cache_hit_rate` side by side so you see both accuracy gains and cost/latency regressions.
> 4. **Enforce CI regression gates.** A candidate context builder should only ship if `pass_rate >= baseline`, `avg_tokens` stays within budget, and `cache_hit_rate` does not collapse.

> [!key]
> **Treat context assembly as testable software: run a deterministic eval set checking fact retention, forbidden-fact absence, token budget compliance, and prefix-cache stability before shipping any change.**

<!-- play: genai-agent-memory -->

## Why this matters

Every context optimization introduces a trade-off:
- Raising `min_score` in retrieval cuts tokens, but might drop a subtle cross-reference needed for edge cases.
- Tightening `keep_recent` in compaction saves money, but might lose a parameter from 3 turns ago.
- Reordering blocks might fix recency attention, but accidentally break the KV-cache prefix.
- Updating a memory write rule might leave a stale `forbidden_fact` (`pg14_old`) in the prompt.

Without an automated evaluation harness, teams discover these regressions in production from user complaints or surprise invoices. Crucially, **90% of context bugs can be caught deterministically in pure Python**—before spending a cent on live LLM API calls.

This lesson covers:
- **An evaluation set for context changes**: defining deterministic `EvalCase` assertions (`required_facts`, `forbidden_facts`, `max_tokens`, `expected_prefix`).
- **Two-layer testing**: separating fast deterministic assembly tests (run on every commit in CI) from slower live LLM-as-judge evals (run nightly or pre-release).
- **Measuring quality against cost**: computing `pass_rate`, `avg_tokens`, `peak_tokens`, `cache_hit_rate`, and `prefix_intact_rate` in one pass.
- **Catching regressions**: gating deployments on explicit multi-metric assertions.

## How it works

### Context evaluation and regression gate

```mermaid
flowchart LR
    Set["Golden Eval Set\n(required_facts, forbidden_facts, max_tokens)"] --> Run["Run Baseline & Candidate\nContext Builders"]
    Run --> Metrics["Compute Metrics:\npass_rate, avg_tokens, cache_hit_rate, prefix_intact"]
    Metrics --> Gate{"pass_rate >= baseline\nAND avg_tokens <= target\nAND cache_hit >= min?"}
    Gate -- "Yes" --> Ship["Approve context change"]
    Gate -- "No" --> Block["Block & inspect failing reasons"]
```

### Two-layer evaluation architecture (CI vs. pre-release)

Testing context changes efficiently means separating **assembly correctness** (deterministic, `<50ms`, `$0` API cost) from **end-to-end model reasoning** (stochastic, slower, billed per token):

```mermaid
flowchart TD
    PR["Pull Request\n(context builder change)"] --> L1["Layer 1: Deterministic Assembly Eval (CI)\n- required_facts & forbidden_facts\n- max_tokens & prefix_intact_rate"]
    L1 -- "Fail" --> Reject["Block PR immediately ($0 spent)"]
    L1 -- "Pass" --> L2["Layer 2: Live LLM Task Eval (Pre-Release)\n- End-to-end answer accuracy\n- Actual API TTFT & cached_tokens"]
    L2 -- "Pass" --> Deploy["Deploy to production"]
```

Notice what Layer 1 catches without calling an LLM:
1. **Missing facts**: Compaction or MMR dropped `limit_512mb` or `cert_expired`.
2. **Stale/forbidden facts**: Memory failed to supersede `pg14_old` or leaked a raw `INFO` dump.
3. **Budget overflows**: A retrieval change pushed `tokens > max_tokens`.
4. **Silent prefix-cache breakage**: A middleware change prepended `ts=2026-12-30;` before `sys+tools;`, passing `100%` of accuracy checks while dropping `cache_hit_rate` to `0.0%`.

### Designing a high-signal golden eval set

A useful golden eval set does not need `1,000` cases to catch `90%` of context bugs—`20–50` well-chosen cases covering four failure classes are enough:
1. **Constraint-retention cases**: Multi-turn trajectories where a critical constraint (`window=Sun 04:00 UTC`, `limit_512mb`) is stated in Turn 1 and must survive compaction at Turn 10.
2. **Stale-fact / `forbidden_facts` cases**: Memory updates (`pg-old.internal -> pg-new.internal`) and expired TTLs (`deploy_token`) where the old value must be absent.
3. **Tool-bloat stress cases**: `3,000+`-token log/SQL outputs that must trigger offloading without exceeding `max_tokens`.
4. **Prefix-stability cases**: Multi-turn sequences asserting `prefix_intact_rate == 1.0` across turns `2..N` between compactions.

### Integrating context gates into CI/CD

Treat `ContextEvaluator` like a unit-test suite in your pull-request pipeline:
1. **Run on every commit (`<100ms`)**: Execute `ContextEvaluator.run_eval` against your golden `EvalCase` fixtures whenever `system_prompt`, `tool_schemas`, retrieval ranking, compaction, or memory logic changes.
2. **Diff against main-branch baseline**: Run `check_regression_gate(baseline, candidate)` and fail the CI job if `pass_rate` drops, `avg_tokens` spikes beyond `max_token_increase_pct`, or `prefix_intact_rate < 1.0`.
3. **Emit structured failure diagnostics**: Print `(case_id, reason)` for every failed case so engineers immediately see whether a change broke `required_facts`, leaked a `forbidden_fact`, or overflowed `max_tokens`.

### Failure taxonomy: mapping eval failures to root causes

| Eval Failure Reason | Most Likely Root Cause | Where to Fix |
| :--- | :--- | :--- |
| `missing_required_fact` | Compaction dropped an ID, or `min_score` filtered a needed chunk | Pin key in `pinned_facts` (Lesson 03) or tune `min_score`/MMR (Lesson 02) |
| `stale_forbidden_fact` | Long-term memory failed to supersede or expire an old value | Enforce keyed upsert & `forget_expired` (Lesson 04) |
| `overflow(tokens > max_tokens)` | Unthrottled tool output or missing `BudgetAllocator` cap | Enforce `inline_token_cap` (Lesson 05) & `section_caps` (Lesson 01) |
| `prefix_intact_rate < 100%` | Dynamic timestamp, UUID, or re-sorted tools placed at token `0` | Move volatile fields to trailing `user_query` (Lesson 00) |

### Concrete worked example: gating a context redesign

Suppose we have 4 golden cases (`c1`–`c4`), each with `required_facts`, `forbidden_facts`, `expected_prefix = "sys+tools;"`, and a `max_tokens = 2,500` ceiling:
- **Baseline builder** (raw logs inline, dynamic query first, no pinned facts):
  - `c1` (`3,400` tok), `c2` (`3,600` tok), `c4` (`3,200` tok): all exceed `max_tokens = 2,500`!
  - `c3` (`3,900` tok): exceeds budget *and* drops `limit_512mb` due to truncation.
  - Result: `pass_rate = 0%`, `avg_tokens = 3,525`, `cache_hit_rate = 0.0%`.
- **Candidate builder** (static prefix cached at `1,000` tok, offloaded logs, pinned facts):
  - All 4 cases retain `required_facts`, exclude `forbidden_facts`, preserve `sys+tools;`, and stay under `1,480` tokens (`<= 2,500`).
  - Result: `pass_rate = 100%`, `avg_tokens = 1,435`, `cache_hit_rate = 69.7%`. Gate: **`approved=True`**.
- **Broken-cache builder** (passes all facts and budgets, but prepends `ts=2026-12-30;` at token `0`):
  - `pass_rate = 100%`, `avg_tokens = 1,445`, *but* `cache_hit_rate = 0.0%` and `prefix_intact_rate = 0%`.
  - Gate check vs. Candidate: **`approved=False`** (`cache_hit_rate too low`, `prefix_intact_rate < 100%`).

### Context testing strategies: comparison matrix

| Testing Strategy | Latency per Run | KV-Cache Regression Detection | Recall / Fact-Loss Detection | Token Cost per Run | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Manual spot-checking ("vibes")** | Slow (human time) | None | Poor (misses edge cases) | `$0` (until prod failure) | Never in production |
| **Live LLM-only E2E evals** | Minutes | Indirect (noisy TTFT) | High (tests full reasoning) | High (`$5–$50` per run) | Nightly / pre-release validation |
| **Deterministic assembly evals (Layer 1)** | `<50ms` | Exact (`prefix_intact_rate`, `cache_hit_rate`) | Exact (`required_facts`, `forbidden_facts`) | `$0` | Every commit / PR in CI |
| **Two-layer (Deterministic CI + Pre-release LLM)** | Fast CI + thorough release | Exact + real API verification | Highest (both assembly & reasoning) | Optimal | Production agent platforms |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):**
> A team ships a "quick fix" to their RAG prompt that moves `user_timezone` into the system prompt header and raises `top_k` from `4` to `10` to improve recall on one customer bug. They test `3` short manual queries—all look good—and deploy.
> - **Failure symptom:** Within 24 hours, p95 TTFT jumps from `650ms` to `1,950ms` and daily input token spend doubles (`$420/day -> $860/day`), while long-session accuracy drops `9%` due to middle bloat.
> - **Root cause:** Moving `user_timezone` into the system prompt header broke the static prefix across users (`cache_hit_rate: 72% -> 8%`), and `top_k = 10` pushed `avg_tokens` from `1,850` to `4,100`—exceeding the `2,500`-token budget on multi-turn sessions.
> - **Token math:** Across `50,000` calls/day, losing `1,300` cached tokens/call and adding `2,250` uncached retrieval tokens/call added `~177M` uncached input tokens/day. A 20-line Layer 1 CI gate checking `avg_tokens <= 2,200` and `prefix_intact_rate == 1.0` would have blocked the PR in `<10ms` at `$0` cost.

## Build it step by step

Run this pure-Python 3 script to implement `ContextEvaluator` with `required_facts`, `forbidden_facts`, `expected_prefix`, and `check_regression_gate`, compare `baseline_builder`, `candidate_builder`, and `broken_cache_builder`, and run edge-case unit tests.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class EvalCase:
    case_id: str
    required_facts: tuple[str, ...]
    forbidden_facts: tuple[str, ...]
    max_tokens: int
    expected_prefix: str = "sys+tools;"


@dataclass
class EvalReport:
    pass_rate: float
    avg_tokens: float
    peak_tokens: int
    cache_hit_rate: float
    prefix_intact_rate: float
    failures: list[tuple[str, str]]


class ContextEvaluator:
    """Runs deterministic context-assembly evaluations and enforces CI regression gates."""

    @staticmethod
    def run_eval(cases: list[EvalCase], builder_fn) -> EvalReport:
        if not cases:
            raise ValueError("EvalCase list must not be empty")

        passed = 0
        prefix_ok = 0
        total_tokens = 0
        peak_tokens = 0
        total_cache_hits = 0
        failures: list[tuple[str, str]] = []

        for c in cases:
            context_text, tokens, cache_hit_tokens = builder_fn(c.case_id)
            has_all = all(f in context_text for f in c.required_facts)
            no_forbidden = all(f not in context_text for f in c.forbidden_facts)
            within_budget = tokens <= c.max_tokens
            has_prefix = context_text.startswith(c.expected_prefix)

            if has_prefix:
                prefix_ok += 1
            if has_all and no_forbidden and within_budget:
                passed += 1
            else:
                reasons = []
                if not has_all:
                    reasons.append("missing_required_fact")
                if not no_forbidden:
                    reasons.append("stale_forbidden_fact")
                if not within_budget:
                    reasons.append(f"overflow({tokens}>{c.max_tokens})")
                failures.append((c.case_id, ",".join(reasons)))

            total_tokens += tokens
            peak_tokens = max(peak_tokens, tokens)
            total_cache_hits += cache_hit_tokens

        n = len(cases)
        return EvalReport(
            pass_rate=passed / n,
            avg_tokens=total_tokens / n,
            peak_tokens=peak_tokens,
            cache_hit_rate=total_cache_hits / max(1, total_tokens),
            prefix_intact_rate=prefix_ok / n,
            failures=failures,
        )

    @staticmethod
    def check_regression_gate(
        baseline: EvalReport,
        candidate: EvalReport,
        max_token_increase_pct: float = 0.05,
        min_cache_hit_rate: float = 0.50,
    ) -> tuple[bool, list[str]]:
        reasons: list[str] = []
        if candidate.pass_rate < baseline.pass_rate:
            reasons.append(f"pass_rate regressed ({candidate.pass_rate:.0%} < {baseline.pass_rate:.0%})")
        if candidate.avg_tokens > baseline.avg_tokens * (1.0 + max_token_increase_pct):
            reasons.append(f"avg_tokens spiked ({candidate.avg_tokens:.0f} > {baseline.avg_tokens:.0f})")
        if candidate.cache_hit_rate < min_cache_hit_rate:
            reasons.append(f"cache_hit_rate too low ({candidate.cache_hit_rate:.1%} < {min_cache_hit_rate:.1%})")
        if candidate.prefix_intact_rate < 1.0:
            reasons.append(f"prefix_intact_rate < 100% ({candidate.prefix_intact_rate:.0%})")
        return len(reasons) == 0, reasons


def baseline_builder(case_id: str) -> tuple[str, int, int]:
    data = {
        "c1": ("query=502; raw_log=2000_lines; fact:cert_expired; fact:auth-svc", 3400, 0),
        "c2": ("query=lag; raw_log=2000_lines; fact:slot_active; fact:pg16", 3600, 0),
        "c3": ("query=oom; raw_log=2000_lines; fact:pod_killed", 3900, 0),
        "c4": ("query=dns; raw_log=2000_lines; fact:ttl_300; fact:old_ip", 3200, 0),
    }
    return data[case_id]


def candidate_builder(case_id: str) -> tuple[str, int, int]:
    data = {
        "c1": ("sys+tools; pinned:cert_expired,auth-svc; ptr://log1", 1450, 1000),
        "c2": ("sys+tools; pinned:slot_active,pg16; ptr://log2", 1480, 1000),
        "c3": ("sys+tools; pinned:pod_killed,limit_512mb; ptr://log3", 1420, 1000),
        "c4": ("sys+tools; pinned:ttl_300,old_ip; ptr://log4", 1390, 1000),
    }
    return data[case_id]


def broken_cache_builder(case_id: str) -> tuple[str, int, int]:
    # Passes facts and token budget, but injects timestamp at index 0 (breaks KV cache)
    txt, tok, _ = candidate_builder(case_id)
    return f"ts=2026-12-30; {txt}", tok + 10, 0


def main() -> None:
    eval_set = [
        EvalCase("c1", ("cert_expired", "auth-svc"), ("stale_cert",), 2500),
        EvalCase("c2", ("slot_active", "pg16"), ("pg14_old",), 2500),
        EvalCase("c3", ("pod_killed", "limit_512mb"), (), 2500),
        EvalCase("c4", ("ttl_300", "old_ip"), (), 2500),
    ]

    base = ContextEvaluator.run_eval(eval_set, baseline_builder)
    cand = ContextEvaluator.run_eval(eval_set, candidate_builder)
    broken = ContextEvaluator.run_eval(eval_set, broken_cache_builder)

    print(f"Baseline:     pass={base.pass_rate:.0%}, avg_tok={base.avg_tokens:.0f}, cache={base.cache_hit_rate:.1%}, failures={base.failures}")
    print(f"Candidate:    pass={cand.pass_rate:.0%}, avg_tok={cand.avg_tokens:.0f}, cache={cand.cache_hit_rate:.1%}, failures={cand.failures}")
    print(f"Broken-Cache: pass={broken.pass_rate:.0%}, avg_tok={broken.avg_tokens:.0f}, cache={broken.cache_hit_rate:.1%}, prefix_ok={broken.prefix_intact_rate:.0%}")

    ok_cand, reasons_cand = ContextEvaluator.check_regression_gate(base, cand)
    ok_broken, reasons_broken = ContextEvaluator.check_regression_gate(cand, broken)
    print(f"Gate (Candidate vs Baseline):     approved={ok_cand}, reasons={reasons_cand}")
    print(f"Gate (Broken-Cache vs Candidate): approved={ok_broken}, reasons={reasons_broken}")

    # Unit tests for edge cases
    assert ok_cand is True and cand.pass_rate == 1.0
    assert ok_broken is False and len(reasons_broken) >= 2

    # Forbidden stale fact must fail even if required facts and budget pass
    stale_case = [EvalCase("c1", ("cert_expired",), ("auth-svc",), 5000)]
    stale_rep = ContextEvaluator.run_eval(stale_case, candidate_builder)
    assert stale_rep.pass_rate == 0.0 and stale_rep.failures[0][1] == "stale_forbidden_fact"

    try:
        ContextEvaluator.run_eval([], candidate_builder)
        assert False, "Expected ValueError on empty eval set"
    except ValueError:
        pass
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

**Observed output:**

```text
Baseline:     pass=0%, avg_tok=3525, cache=0.0%, failures=[('c1', 'overflow(3400>2500)'), ('c2', 'overflow(3600>2500)'), ('c3', 'missing_required_fact,overflow(3900>2500)'), ('c4', 'overflow(3200>2500)')]
Candidate:    pass=100%, avg_tok=1435, cache=69.7%, failures=[]
Broken-Cache: pass=100%, avg_tok=1445, cache=0.0%, prefix_ok=0%
Gate (Candidate vs Baseline):     approved=True, reasons=[]
Gate (Broken-Cache vs Candidate): approved=False, reasons=['cache_hit_rate too low (0.0% < 50.0%)', 'prefix_intact_rate < 100% (0%)']
All assertions passed.
```

### Extending this prototype to production

- **Walkthrough of `ContextEvaluator`**:
  - `run_eval()` evaluates every `EvalCase` across four deterministic checks: `required_facts` presence, `forbidden_facts` absence, `tokens <= max_tokens`, and `startswith(expected_prefix)`.
  - `check_regression_gate()` compares `candidate` against `baseline` on `pass_rate`, `avg_tokens`, `cache_hit_rate`, and `prefix_intact_rate`, returning both a boolean decision and human-readable failure reasons.
- **Run `ContextEvaluator` in CI on every PR**: Export the report as JSON and fail the build whenever `check_regression_gate` returns `approved=False`.
- **Use exact tokenizers in evals**: Pass your production `tiktoken` / `count_tokens` function into `builder_fn` so `max_tokens` assertions match provider billing and limits.
- **Pair with position-sensitivity checks**: Verify not only that `required_facts` are *present*, but that critical invariants are not buried in the middle `20%–80%` of a `16K+` prompt.

## Common mistakes and debugging

1. **Evaluating only on "happy path" short prompts**:
   - *Symptom:* All CI tests pass, yet production agents drop facts or crash on `15`-turn sessions.
   - *Root cause:* Short prompts never trigger priority eviction, compaction watermarks, or tool-output offloading.
   - *Fix:* Include long-horizon, high-token stress cases (`>3,000`-token tool outputs, `12+` turns) in your golden `EvalCase` suite.

2. **Checking `pass_rate` without checking `avg_tokens` or `cache_hit_rate`**:
   - *Symptom:* A context change improves accuracy by `1%` while tripling token spend or breaking prefix caching.
   - *Root cause:* Single-metric gating ignores cost and latency regressions.
   - *Fix:* Gate on `pass_rate`, `avg_tokens` (and `peak_tokens`), `cache_hit_rate`, and `prefix_intact_rate` simultaneously.

3. **Testing only `required_facts` without `forbidden_facts`**:
   - *Symptom:* Both `pg-new.internal` and stale `pg-old.internal` appear in the assembled prompt, causing intermittent hallucinations.
   - *Root cause:* Substring checks for `required_facts` pass even when superseded or expired facts were not purged.
   - *Fix:* Add `forbidden_facts` assertions to verify that superseded keys, expired TTL entries, and noisy `INFO` lines are absent.

4. **Running live LLM evals on every commit instead of Layer 1 deterministic checks**:
   - *Symptom:* CI takes `15` minutes, costs `$20` per PR, and flakes due to non-deterministic model sampling.
   - *Root cause:* Mixing context-assembly verification with end-to-end model generation in the inner dev loop.
   - *Fix:* Run deterministic assembly evals (`ContextEvaluator`) on every commit, and run live LLM-as-judge evals nightly or pre-release.

5. **Testing context builders without logging exact failure reasons**:
   - *Symptom:* `pass_rate` drops from `100%` to `75%` and engineers waste an hour guessing which case broke and why.
   - *Root cause:* Aggregating only a scalar pass count without recording `(case_id, reason)`.
   - *Fix:* Always emit per-case failure tuples (`('c3', 'missing_required_fact,overflow(3900>2500)')`) in the eval report.

## Interview practice

1. **How can you unit-test a context-engineering change quickly and deterministically without paying for live LLM calls on every commit?**
   <details>
   <summary>Model Answer</summary>

   Separate context-assembly tests from end-to-end LLM evals. In fast CI unit tests, assert that the assembled context for golden cases contains all `required_facts`, excludes `forbidden_facts`, stays under `max_tokens`, and preserves the expected static prefix (`cache_hit_rate`, `prefix_intact_rate`). Reserve live LLM-as-judge or end-to-end task evals for nightly or pre-release runs.
   </details>

2. **What metrics should every context-change report include?**
   <details>
   <summary>Model Answer</summary>

   Quality/task pass rate (fact retention and absence of stale facts), token cost (`avg_tokens` and `peak_tokens`), and cache stability (`cache_hit_rate` and `prefix_intact_rate`).
   </details>

3. **Why is `forbidden_facts` an essential addition to `required_facts` in memory and compaction tests?**
   <details>
   <summary>Model Answer</summary>

   If memory superseding or TTL expiration breaks, the new value (`pg-new.internal`) might still be present—so `required_facts` passes—while the old value (`pg-old.internal`) also remains and confuses the model. `forbidden_facts` catches stale leaks deterministically.
   </details>

4. **How would you test that a compaction change doesn't break KV-cache prefix reuse across turns?**
   <details>
   <summary>Model Answer</summary>

   Simulate a multi-turn trajectory (e.g., Turns `1–8`), hash the token prefix up to `history` on each turn, and assert that between compaction watermarks, `prefix_intact_rate == 1.0` and `cache_hit_rate` meets your minimum threshold.
   </details>

5. **When a Layer 1 deterministic eval passes `100%` but a Layer 2 live LLM eval drops `5%`, what does that tell you?**
   <details>
   <summary>Model Answer</summary>

   The required facts are present in the window and within budget, so the issue is likely **position or phrasing**—for example, a fact was moved into the middle attention trough ("lost in the middle"), or a compact preview stripped surrounding context the model needed to interpret it.
   </details>

6. **How do you prevent an eval set from overfitting to a few synthetic examples?**
   <details>
   <summary>Model Answer</summary>

   Continuously harvest anonymized failure traces from production (overflows, missed facts, stale-memory contradictions) and promote them into regression `EvalCase`s alongside synthetic stress cases.
   </details>

7. **How should you handle legitimate trade-offs where a context fix increases `avg_tokens` by `10%` to raise `pass_rate` from `80%` to `98%`?**
   <details>
   <summary>Model Answer</summary>

   Make the regression gate configurable per change or require explicit sign-off when `avg_tokens` exceeds `max_token_increase_pct`—the goal of a gate is to make cost/quality trade-offs visible and intentional rather than accidental.
   </details>

### Production checklist for context testing

- Include `required_facts`, `forbidden_facts`, `max_tokens`, and `expected_prefix` in every `EvalCase`.
- Add long-horizon stress cases (`10+` turns, `3,000+`-token tool outputs) so eviction and compaction paths are exercised in CI.
- Gate PRs on both quality (`pass_rate`) and efficiency (`avg_tokens`, `cache_hit_rate`, `prefix_intact_rate`).
- Harvest production incidents (overflows, missed constraints, stale memory) into permanent regression `EvalCase` fixtures.
- Run Layer 1 deterministic assembly checks on every commit (`$0`) and Layer 2 live LLM evals nightly or before major releases.
- Version your golden eval set alongside your prompt templates so baseline comparisons stay reproducible across branches.
- Track per-case failure tuples in CI logs so engineers can diagnose regressions in seconds without re-running locally.

### Edge cases in `ContextEvaluator`

- **Empty `EvalCase` list**: Raises `ValueError` immediately rather than dividing by zero or silently reporting `pass_rate = 0%`.
- **Forbidden fact alongside required fact**: Even if `required_facts` and `max_tokens` pass, a single leaked `forbidden_fact` fails the case with `stale_forbidden_fact`.
- **Cache-breaking prefix with `100%` accuracy**: Caught by `check_regression_gate` via both `cache_hit_rate < min_cache_hit_rate` and `prefix_intact_rate < 1.0`.

> [!cheatsheet] Testing Context Changes — Quick Reference
> - **Two-layer testing:** Fast deterministic assembly tests (`required_facts`, `forbidden_facts`, `max_tokens`, prefix hash) in CI + end-to-end task evals before release.
> - **Stress cases:** Include multi-turn compaction, noisy retrieval, and `>3,000`-token tool outputs in your golden set.
> - **Release gate:** Block if `pass_rate` drops, `avg_tokens` spikes, OR `cache_hit_rate` / `prefix_intact_rate` collapses.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Testing Context Changes Quiz](/practice/quiz/genai-24-06-testing-context-changes/).

<details>
<summary><strong>1. What two conditions must an `EvalCase` satisfy to pass in `run_eval`?</strong></summary>

All `required_facts` must be present in the assembled context (`has_all_facts`), and total tokens must be `<= max_tokens` (`within_budget`).
</details>

<details>
<summary><strong>2. Why did `c3` fail on both checks in `baseline_builder`?</strong></summary>

Its token count (`3,900`) exceeded `max_tokens` (`2,500`), and it was missing the required fact `limit_512mb`.
</details>

<details>
<summary><strong>3. Why is `cache_hit_rate` tracked alongside `pass_rate` and `avg_tokens`?</strong></summary>

To catch regressions where a context change accidentally inserts volatile data early in the prompt and destroys KV-cache prefix reuse.
</details>

<details>
<summary><strong>4. Why should golden eval sets include long-context stress cases?</strong></summary>

Because short prompts never exercise eviction, compaction, or tool-output offloading—the exact code paths where production bugs hide.
</details>

<details>
<summary><strong>5. True or False: You must call a live LLM API to verify whether a compaction rule preserved `required_facts` or stayed under `max_tokens`.</strong></summary>

False. Fact presence, token counts, and prefix cache hits can all be verified deterministically in pure Python before any LLM call.
</details>

<details>
<summary><strong>6. What is a regression gate?</strong></summary>

An automated pass/fail check that blocks a change if quality drops below baseline or cost/tokens exceed allowed thresholds.
</details>

## References

- [Anthropic Docs: Evaluate prompts and systems](https://docs.anthropic.com/en/docs/test-and-evaluate/develop-tests)
- [OpenAI Docs: Evaluation best practices](https://platform.openai.com/docs/guides/evals)

## Summary

Context engineering requires the same test discipline as any backend subsystem. By maintaining a golden eval set that asserts fact retention, forbidden-fact absence, token budgets, and prefix-cache stability, you catch regressions early and ship optimizations with confidence.

---

Previous: [Tool Results and Long Outputs](../05-tool-results-and-long-outputs/README.md) · Next: [Capstone: Redesign the Context of an Agent](../07-capstone-redesign-the-context-of-an-agent/README.md) · Track overview: [Track: Context Engineering](../README.md)
