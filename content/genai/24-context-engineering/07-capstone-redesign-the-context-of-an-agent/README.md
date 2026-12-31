# Capstone: Redesign the Context of an Agent

**Track 24: Context Engineering · Lesson 8 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Measure the baseline first.** Before changing anything, record total input tokens, uncached tokens, peak prompt size, KV-cache hits, and retained facts across the full agent trajectory.
> 2. **Apply changes incrementally and measure each one.** Layering (1) prefix-cache ordering, (2) tool-output pointer offloading, and (3) rolling structured compaction isolates how much each change contributes.
> 3. **Tool offloading cuts the biggest chunk of tokens; compaction caps the tail.** In our 5-step debugging trajectory, offloading alone drops cumulative input tokens from `34,106` to `9,075` and restores `5/5` retained facts; compaction trims peak prompt further to `1,770` and keeps 12+ step runs bounded.
> 4. **Report quality and cost together.** A redesign succeeds only when both fact retention (`5/5`) and uncached token/cache efficiency improve simultaneously.

> [!key]
> **A disciplined context redesign measures a baseline, applies one architectural change at a time, and proves both higher fact retention and lower uncached token cost.**

<!-- play: genai-context-window -->

## Why this matters

Everything in Track 24 comes together when you inherit a real, struggling agent: it hits its `8,192`-token context limit by Step 3, forgets early diagnostic facts (`2/5` retained), gets `0` KV-cache hits, and burns `34,106` uncached input tokens in just 5 steps. Rather than guessing which tweak to make, you run a structured, ablated engineering redesign.

This capstone covers:
- **Measure a baseline**: quantify total tokens, uncached tokens, peak prompt size, cached tokens, and fact retention on a 5-step trajectory.
- **Apply three changes incrementally**: (1) prefix-cache ordering, (2) tool-output pointer offloading, and (3) rolling structured compaction.
- **Stress-test over longer horizons**: verify why compaction matters even after offloading when an agent runs `12+` steps.
- **Report quality and cost**: compare all four stages side by side in a clear engineering report.

## How it works

### Incremental three-stage redesign pipeline

```mermaid
flowchart LR
    B["0. Baseline\n34,106 uncached | peak 8,192 | 2/5 facts"] --> C1["1. +Prefix Cache Ordering\n29,306 uncached | cached 4,800 | 2/5 facts"]
    C1 --> C2["2. +Tool Pointer Offloading\n4,275 uncached | peak 2,225 | 5/5 facts"]
    C2 --> C3["3. +Rolling Structured Compaction\n3,445 uncached | peak 1,770 | 5/5 facts"]
```

### Integrated runtime architecture of the redesigned agent

Every turn of the redesigned agent passes through four coordinated components before hitting the model API:

```mermaid
flowchart TD
    T["Tool executes in host\n(1,800-2,400 tok)"] --> Off["1. ToolOutputProcessor\n(offload to artifact://, keep 95-tok preview)"]
    Off --> Comp["2. HistoryCompactor\n(pinned_facts + 2-turn rolling window)"]
    Comp --> Bud["3. BudgetAllocator\n(enforce context_limit - output_reserve)"]
    Bud --> Ord["4. PromptAssembler\n(static sys+tools prefix first -> KV-cache hit)"]
    Ord --> LLM["Model API Call\n(bounded latency, 5/5 facts kept)"]
```

### Production rollout checklist for a context redesign

Before shipping a redesigned context pipeline to `100%` of traffic:
1. **Shadow / replay evaluation**: Run the new `PromptAssembler` + `ToolOutputProcessor` + `HistoryCompactor` on `100` recorded production trajectories and compare `total_tokens`, `uncached_tokens`, `facts_kept`, and `prefix_intact_rate` against the old pipeline.
2. **Canary with provider cache telemetry**: Roll out to `5%–10%` of sessions and verify `usage.cached_tokens` rises as predicted while p95 TTFT drops.
3. **Verify drill-down tool usage**: Check that when the agent encounters an `[OFFLOADED artifact://...]` preview, it calls `grep_artifact` or `read_artifact` cleanly without looping.

### Why ablation order matters

Notice why we apply and measure the three changes in this exact sequence:
1. **Prefix-cache ordering first**: Zero risk to accuracy, immediate latency and cost win on `system + tools`, and establishes a clean baseline for `cached_tokens`.
2. **Tool-output offloading second**: Removes `~95%` of spiky per-step bloat in host code, immediately eliminating overflow truncation (`facts_kept: 2/5 -> 5/5`) without touching summarization logic.
3. **Rolling structured compaction third**: Caps long-horizon linear growth (`12+` steps) by keeping `pinned_facts` lossless and only the newest `2` turns verbatim—ensuring `peak_prompt` stays flat even on `30`-step investigations.

### Diagnostic decision tree: matching symptoms to Track 24 fixes

When auditing a struggling production agent, match the observed symptom to its primary architectural fix:

| Observed Symptom | Primary Diagnostic Signal | Track 24 Fix to Apply |
| :--- | :--- | :--- |
| **`0%` KV-cache hits & high TTFT** | `first_mismatch_block` is `sys_prompt` or `tool_schemas` | Static-first ordering & deterministic JSON serialization (Lesson 00) |
| **`400 context_length_exceeded` / cut JSON** | `used_tokens + output_reserve > context_limit` | `BudgetAllocator` with `safety_margin` & `section_caps` (Lesson 01) |
| **RAG repeats same paragraph 3x** | Low `unique_parents` in selected chunks | `min_score` + MMR + `max_per_parent` (Lesson 02) |
| **Forgets Turn 1 constraint by Turn 10** | Old turns dropped or blurred by prose summary | Lossless `pinned_facts` + watermark compaction (Lesson 03) |
| **Agent flip-flops on old DB/config** | Contradictory or expired entries in memory | Keyed superseding + `ttl_steps` expiration (Lesson 04) |
| **Single tool call blows up every turn** | One `tool` message `> 1,500` tokens | Host-side `ToolOutputProcessor` + `artifact://` pointers (Lesson 05) |

### Cost and latency math: translating tokens into production impact

Using our 5-step benchmark numbers (`Baseline`: `34,106` uncached, `0` cached vs. `Stage 3`: `3,445` uncached, `4,800` cached at `0.25x` rate):
- **Effective cost units per 5-step run**:
  - `Baseline`: `34,106` units
  - `Stage 3`: `3,445 + 0.25 * 4,800 = 4,645` units (**`86.4%` lower input cost**)
- **At `2,500` investigations/week (`10,000`/month)**:
  - `Baseline`: `341.06M` uncached input tokens/month
  - `Stage 3`: `34.45M` uncached + `48.00M` cached tokens/month
- **Latency (`peak_prompt`)**: Dropping `peak_prompt` from `8,192` to `1,770` tokens (with `1,200` cached) means the model prefills at most `570` new tokens on the busiest step instead of `8,192`—keeping p95 Time-to-First-Token fast and predictable.

### Extending the redesign to multi-agent and RAG workloads

The four-stage benchmark focuses on a single-agent incident loop, but the same architecture scales directly to more complex systems:
- **RAG-heavy agents**: Insert `RetrievalSelector` (Lesson 02) between `HistoryCompactor` and `BudgetAllocator`, using `min_score`, `MMR`, and `section_caps={"retrieval": 2000}` so retrieved chunks never starve history.
- **Cross-session memory**: Connect `MemoryManager` (Lesson 04) as a session-stable block (`volatility = 1`) right after `tool_schemas`, keeping `long_term_budget` bounded and superseding stale keys on write.
- **Sub-agent delegation**: When a sub-task requires `15+` noisy search steps, isolate it in a sub-agent window and return only a `~200`-token summary + `artifact://` pointer to the parent agent.

### Concrete worked example: 5-step incident-response agent (and 12-step stress test)

Our agent runs a 5-step incident investigation (`static_prefix = 1,200` tokens, `context_limit = 8,192`):
- Step 1: `2,200` raw tool tokens (`gateway=502`)
- Step 2: `2,400` raw tool tokens (`auth_svc=503`)
- Step 3: `2,100` raw tool tokens (`cert_expired=true`)
- Step 4: `1,800` raw tool tokens (`cert_rotated=ok`)
- Step 5: `1,900` raw tool tokens (`gateway=200`)

Watch what each change accomplishes when measured independently:
1. **Change 1 — Prefix-cache ordering**: Moving `system + tools` (`1,200` tokens) to a stable prefix does not reduce total logical tokens (`34,106`), nor does it fix overflow (`peak = 8,192`, `facts = 2/5`), *but* it unlocks `4,800` cached prefix tokens across Steps 2–5, dropping uncached tokens from `34,106` to `29,306`.
2. **Change 2 — Tool-output pointer offloading**: Replacing each `1,800–2,400`-token raw tool output with a `95`-token `artifact://` preview slashes cumulative tokens by `73.4%` (`34,106 -> 9,075`, uncached `4,275`), drops peak prompt from `8,192` to `2,225`, and eliminates overflow truncation so all `5/5` facts survive!
3. **Change 3 — Rolling structured compaction**: Keeping `pinned_facts` (`40` tok each) plus a `2`-turn verbatim rolling window trims cumulative tokens further to `8,245` (`3,445` uncached—an `89.9%` reduction in uncached tokens vs. baseline!) and caps peak prompt at `1,770` tokens. On a **12-step stress test**, Stage 2 grows to `30,390` total tokens (`peak = 3,660`), whereas Stage 3 stays bounded at `21,755` total tokens (`peak = 2,050`) with `12/12` facts preserved.

### Four-stage redesign: comparison matrix

| Stage | TTFT / Latency | KV-Cache Prefix-Hit Impact | Fact Retention | Total / Uncached Tokens (5-Step) | 12-Step Scalability |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **0. Baseline (raw, uncached)** | Worst (hits `8,192` ceiling by Step 3) | `0` cached (`0.0%`) | `2/5` (overflow drops early facts) | `34,106` / `34,106` | Fails catastrophically |
| **1. +Prefix cache ordering** | Improved on Steps 2–5 | `4,800` cached (`14.1%`) | `2/5` (still overflows) | `34,106` / `29,306` | Still overflows |
| **2. +Tool pointer offloading** | Fast (`peak = 2,225`) | `4,800` cached (`52.9%`) | `5/5` (`100%`) | `9,075` / `4,275` | Linear growth (`peak = 3,660`) |
| **3. +Rolling structured compaction** | Fastest (`peak = 1,770`) | `4,800` cached (`58.2%`) | `5/5` (`100%`) | `8,245` / `3,445` | Bounded (`peak = 2,050`, `12/12` facts) |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):**
> A production SRE on-call agent handles `2,500` multi-step incident investigations/week (`average = 8` steps). Before redesign, `38%` of investigations fail after Step 4 because `2,000+`-token `kubectl logs` dumps overflow the `8,192`-token window, losing the initial service name and error code.
> - **Root cause:** Three compounding context bugs: (1) per-request timestamps in `system_prompt` (`0%` cache hits), (2) unthrottled inline tool logs (`~2,100` tok/step), and (3) no compaction over multi-step runs.
> - **Token math:** In the 5-step benchmark above, uncached input drops from `34,106` tokens (Baseline) to `3,445` tokens (Stage 3)—a `10x` reduction in uncached prefill compute—while fact retention rises from `40%` (`2/5`) to `100%` (`5/5`), and `peak_prompt` drops by `78.4%` (`8,192 -> 1,770`).

## Build it step by step

Run this pure-Python 3 script to simulate all four redesign stages on both the 5-step incident trajectory and a 12-step stress test, track `uncached_tokens` and `est_cost_units`, and verify invariants with unit tests.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class StepRecord:
    step: int
    raw_tool_tokens: int
    pinned_fact: str


@dataclass(frozen=True)
class RedesignReport:
    label: str
    total_tokens: int
    cached_tokens: int
    uncached_tokens: int
    peak_prompt: int
    facts_kept: int
    facts_total: int
    est_cost_units: float


def simulate_agent(
    label: str,
    steps: list[StepRecord],
    static_prefix_tokens: int,
    apply_prefix_cache: bool,
    apply_tool_offload: bool,
    apply_compaction: bool,
    context_limit: int = 8192,
) -> RedesignReport:
    total_input_tokens = 0
    cached_tokens = 0
    history_tokens = 0
    retained_facts: set[str] = set()
    peak_prompt = 0
    window_history: list[int] = []

    for s in steps:
        tool_tok = 95 if apply_tool_offload else s.raw_tool_tokens
        step_tok = 110 + tool_tok  # thought/action + tool result

        if apply_compaction:
            window_history.append(step_tok)
            if len(window_history) > 2:
                window_history.pop(0)
            history_tokens = len(retained_facts) * 40 + sum(window_history)
        else:
            history_tokens += step_tok

        prompt_tok = static_prefix_tokens + history_tokens
        if prompt_tok <= context_limit:
            retained_facts.add(s.pinned_fact)
        else:
            prompt_tok = context_limit

        peak_prompt = max(peak_prompt, prompt_tok)
        total_input_tokens += prompt_tok
        if apply_prefix_cache and s.step > 1:
            cached_tokens += static_prefix_tokens

    uncached = total_input_tokens - cached_tokens
    # Cached input tokens typically cost ~0.25x of uncached input tokens
    est_cost = uncached + 0.25 * cached_tokens
    return RedesignReport(
        label=label,
        total_tokens=total_input_tokens,
        cached_tokens=cached_tokens,
        uncached_tokens=uncached,
        peak_prompt=peak_prompt,
        facts_kept=len(retained_facts),
        facts_total=len(steps),
        est_cost_units=est_cost,
    )


def main() -> None:
    trajectory_5 = [
        StepRecord(1, 2200, "gateway=502"),
        StepRecord(2, 2400, "auth_svc=503"),
        StepRecord(3, 2100, "cert_expired=true"),
        StepRecord(4, 1800, "cert_rotated=ok"),
        StepRecord(5, 1900, "gateway=200"),
    ]

    configs = [
        ("0. Baseline (raw, no cache, no compact)", False, False, False),
        ("1. +Prefix cache ordering", True, False, False),
        ("2. +Tool output pointer offloading", True, True, False),
        ("3. +Rolling structured compaction", True, True, True),
    ]

    print("=== 5-Step Incident Investigation Trajectory ===")
    reports: list[RedesignReport] = []
    for label, c1, c2, c3 in configs:
        r = simulate_agent(label, trajectory_5, 1200, c1, c2, c3)
        reports.append(r)
        print(
            f"{r.label:<40} | total={r.total_tokens:>6,} | uncached={r.uncached_tokens:>6,} | "
            f"peak={r.peak_prompt:>5,} | cached={r.cached_tokens:>5,} | facts={r.facts_kept}/{r.facts_total}"
        )

    # 12-step extended horizon stress test comparing Stage 2 vs Stage 3
    trajectory_12 = [StepRecord(i, 2000, f"fact_{i}=ok") for i in range(1, 13)]
    s2_12 = simulate_agent("Stage 2 (12-step)", trajectory_12, 1200, True, True, False)
    s3_12 = simulate_agent("Stage 3 (12-step)", trajectory_12, 1200, True, True, True)
    print(f"\n=== 12-Step Stress Test ===")
    print(f"{s2_12.label:<20} | total={s2_12.total_tokens:>6,} | peak={s2_12.peak_prompt:>5,} | facts={s2_12.facts_kept}/{s2_12.facts_total}")
    print(f"{s3_12.label:<20} | total={s3_12.total_tokens:>6,} | peak={s3_12.peak_prompt:>5,} | facts={s3_12.facts_kept}/{s3_12.facts_total}")

    # Unit tests for invariants
    for r in reports:
        assert r.total_tokens == r.cached_tokens + r.uncached_tokens
    assert reports[0].facts_kept == 2 and reports[3].facts_kept == 5
    assert reports[3].uncached_tokens < reports[2].uncached_tokens < reports[1].uncached_tokens < reports[0].uncached_tokens
    assert s3_12.peak_prompt < s2_12.peak_prompt and s3_12.facts_kept == 12
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

**Observed output:**

```text
=== 5-Step Incident Investigation Trajectory ===
0. Baseline (raw, no cache, no compact)  | total=34,106 | uncached=34,106 | peak=8,192 | cached=    0 | facts=2/5
1. +Prefix cache ordering                | total=34,106 | uncached=29,306 | peak=8,192 | cached=4,800 | facts=2/5
2. +Tool output pointer offloading       | total= 9,075 | uncached= 4,275 | peak=2,225 | cached=4,800 | facts=5/5
3. +Rolling structured compaction        | total= 8,245 | uncached= 3,445 | peak=1,770 | cached=4,800 | facts=5/5

=== 12-Step Stress Test ===
Stage 2 (12-step)    | total=30,390 | peak=3,660 | facts=12/12
Stage 3 (12-step)    | total=21,755 | peak=2,050 | facts=12/12
All assertions passed.
```

### Extending this prototype to production

- **Walkthrough of `simulate_agent`**:
  - Models each step's `step_tok = 110 + tool_tok`, switching `tool_tok` from `raw_tool_tokens` to `95` when `apply_tool_offload=True`.
  - When `apply_compaction=True`, maintains a `2`-turn `window_history` plus `40` tokens per pinned fact, keeping `peak_prompt` bounded (`1,770` on 5 steps, `2,050` on 12 steps).
  - Enforces the `total_tokens == cached_tokens + uncached_tokens` accounting invariant and computes `est_cost_units` using a `0.25x` cached-token rate.
- **Wire real components together**: Replace the `95`-token constant with `ToolOutputProcessor` (Lesson 05), the `window_history` list with `HistoryCompactor` (Lesson 03), and enforce `BudgetAllocator` (Lesson 01) before every API call.
- **Add per-turn cost and latency logging**: Emit `(step, prompt_tokens, cached_tokens, uncached_tokens, ttft_ms)` as structured logs so any regression is immediately visible on dashboards.
- **Promote the 5-step and 12-step trajectories into CI**: Run them via `ContextEvaluator` (Lesson 06) so future prompt or tool changes never re-introduce overflow or prefix-cache breaks.

## Common mistakes and debugging

1. **Applying all three changes at once without ablating**:
   - *Symptom:* Cost or accuracy changes unexpectedly and you cannot tell which modification caused it.
   - *Root cause:* Bundling ordering, offloading, and compaction into a single unmeasured rewrite.
   - *Fix:* Measure baseline first, then apply and benchmark each architectural change independently.

2. **Compacting before offloading tool outputs**:
   - *Symptom:* The compactor spends extra LLM calls trying to summarise `2,400`-token raw `INFO` logs every few turns.
   - *Root cause:* Running history compaction on unthrottled tool payloads instead of offloading at the tool boundary.
   - *Fix:* Offload raw payloads to `artifact://` pointers first (`95` tokens), then compact only the lightweight turn history.

3. **Reporting only token savings without fact retention**:
   - *Symptom:* Token spend drops `80%`, but task completion rate silently collapses because key IDs or error codes were dropped.
   - *Root cause:* Optimizing cost metrics in isolation from quality/retention metrics.
   - *Fix:* Always report `facts_kept / facts_total` (or eval `pass_rate`) alongside `total_tokens`, `uncached_tokens`, and `peak_prompt`.

4. **Stopping after tool offloading on `20+`-step agents**:
   - *Symptom:* A 5-step test looks great (`peak = 2,225`), but a 25-step coding session still bloats past `7,000` tokens.
   - *Root cause:* Even `205`-token compacted turns (`110 + 95`) accumulate linearly without rolling compaction.
   - *Fix:* Pair offloading with rolling structured compaction (`Stage 3`) so `peak_prompt` stays bounded over long horizons.

5. **Ignoring `uncached_tokens` when evaluating prefix caching**:
   - *Symptom:* Stakeholders dismiss Stage 1 (`+Prefix cache ordering`) because `total_tokens` stayed at `34,106`.
   - *Root cause:* Reporting only logical `total_tokens` hides the `4,800` tokens served from KV cache at lower latency and `~0.25x` cost.
   - *Fix:* Always break down `total_tokens = cached_tokens + uncached_tokens` in your redesign report.

## Interview practice

1. **You inherit an agent that hits context overflow at Step 4 and costs too much. In what order do you apply context-engineering fixes and why?**
   <details>
   <summary>Model Answer</summary>

   First, measure a baseline (`total_tokens`, `uncached_tokens`, `peak_prompt`, `cached_tokens`, `facts_kept`). Second, stabilize the static prefix (`system + tools`) for immediate KV-cache savings. Third, offload large tool outputs to `artifact://` pointers, which removes the single largest source of quadratic token growth. Fourth, add rolling structured compaction so long-horizon conversations stay bounded.
   </details>

2. **Why did Change 1 (`+Prefix cache ordering`) leave `total_tokens` at `34,106` while still being a valuable improvement?**
   <details>
   <summary>Model Answer</summary>

   Prefix caching does not reduce the *logical* token count of the prompt, so `total_tokens` and `peak_prompt` stay the same—but `4,800` of those tokens are served from the KV cache instead of recomputing prefill, lowering latency and input-token billing.
   </details>

3. **In the 5-step run, Stage 3 only saved `830` tokens over Stage 2 (`9,075 -> 8,245`). Why is Stage 3 still essential in production?**
   <details>
   <summary>Model Answer</summary>

   In a 5-step run, rolling compaction barely triggers. Over 12–30 steps (as shown in our 12-step stress test), Stage 2 grows linearly (`30,390` total, `3,660` peak), whereas Stage 3 keeps the prompt bounded (`21,755` total, `2,050` peak) while preserving `100%` of pinned facts.
   </details>

4. **How do you decide whether an agent's context problem is a *budgeting* bug, a *selection* bug, or an *offloading* bug?**
   <details>
   <summary>Model Answer</summary>

   Inspect a single failing trajectory's token breakdown by block: if `system + tools + history` exceeds `context_limit - output_reserve`, it's a budgeting/compaction bug; if `retrieval` is huge and repetitive, it's a selection/MMR bug; if a single `tool` message spikes the prompt by `2,000+` tokens, it's an offloading bug.
   </details>

5. **What happens if your redesigned agent needs a detail that was offloaded at Step 1 and compacted at Step 4?**
   <details>
   <summary>Model Answer</summary>

   Because `pinned_facts` (or the compacted summary) retains the `artifact://` pointer ID, the agent can call `read_artifact` or `grep_artifact` on Step 5 to retrieve the exact lines on demand without having carried `2,200` raw tokens through Steps 2–4.
   </details>

6. **How would you verify this entire redesign in CI before deploying to production?**
   <details>
   <summary>Model Answer</summary>

   Run a deterministic `ContextEvaluator` regression suite (Lesson 06) asserting `facts_kept == 5/5`, `peak_prompt <= budget`, and `prefix_intact_rate == 1.0`, followed by a pre-release live LLM evaluation comparing end-to-end task success rate, p95 TTFT, and real `cached_tokens` from the provider API.
   </details>

7. **If your redesigned agent still exhibits occasional instruction drift on 20-step runs despite `peak_prompt = 2,050`, what is the next fix?**
   <details>
   <summary>Model Answer</summary>

   Check *where* the violated instruction sits in the prompt. If it is buried in `pinned_facts` or `summary_lines` in the middle, echo a 1-line constraint reminder right before `user_query` (the sandwich pattern from Lesson 00) so it benefits from peak recency attention.
   </details>

### Production checklist for agent context redesign

- Measure and record a baseline (`total_tokens`, `uncached_tokens`, `peak_prompt`, `cached_tokens`, `facts_kept`) before changing code.
- Ablate changes one layer at a time: (1) prefix ordering, (2) tool-output offloading, (3) rolling structured compaction.
- Break down `total_tokens = cached_tokens + uncached_tokens` so KV-cache savings are visible in reports.
- Stress-test on `12+`-step trajectories to confirm `peak_prompt` stays bounded and `facts_kept == facts_total`.
- Lock in the gains with a `ContextEvaluator` CI regression gate (Lesson 06) and monitor `cached_tokens` in production telemetry.

### Key invariants verified by the capstone simulation

- **Conservation of tokens**: `total_tokens == cached_tokens + uncached_tokens` holds at every stage, preventing double-counting or hidden cache assumptions.
- **Monotonic uncached reduction**: `uncached_tokens` drops strictly at each stage (`34,106 -> 29,306 -> 4,275 -> 3,445`).
- **Bounded horizon scaling**: On the 12-step stress test, Stage 3 keeps `peak_prompt = 2,050` (`44.0%` lower than Stage 2's `3,660`) while retaining `12/12` facts.
- **Zero-regression quality bar**: `facts_kept` improves from `2/5` (`40%`) in the baseline to `5/5` (`100%`) in Stages 2 and 3, proving cost savings never came at the expense of lost diagnostic facts.

### Track 24 integration map

| Component | Lesson | Role in Redesigned Agent |
| :--- | :--- | :--- |
| `PromptAssembler` | Lesson 00 | Orders `sys + tools` at token `0` for `4,800` cached tokens |
| `BudgetAllocator` | Lesson 01 | Reserves `output_reserve` & enforces `context_limit` |
| `RetrievalSelector` | Lesson 02 | Deduplicates RAG chunks via `min_score` + MMR |
| `HistoryCompactor` | Lesson 03 | Pins `retained_facts` + `2`-turn rolling window |
| `MemoryManager` | Lesson 04 | Persists keyed, TTL-aware cross-session facts |
| `ToolOutputProcessor` | Lesson 05 | Offloads `1,800–2,400` tok logs to `95`-tok previews |
| `ContextEvaluator` | Lesson 06 | Gates every change in CI on facts, tokens & cache hits |

### Summary of redesign invariants

- **Measure before tuning**: Baseline `total_tokens`, `uncached_tokens`, `peak_prompt`, `cached_tokens`, and `facts_kept` first.
- **Ablate incrementally**: Apply (1) prefix ordering, (2) tool-output offloading, and (3) rolling structured compaction one at a time.
- **Never trade away correctness**: Every optimization must preserve `facts_kept == facts_total` (`5/5` and `12/12`) while cutting uncached token cost.
- **Lock in with CI**: Encode the trajectory invariants in `ContextEvaluator` so future changes cannot re-introduce overflow or cache breaks.
- **Production telemetry**: Log `(step, prompt_tokens, cached_tokens, uncached_tokens, ttft_ms)` on every turn to catch drift early.
- **Position awareness**: Echo critical negative constraints near `user_query` if long sessions still show middle-trough instruction drift.
- **Drill-down safety**: Ensure `read_artifact` and `grep_artifact` remain capped so inspecting offloaded logs never re-triggers overflow.
- **Reproducibility**: Keep tool schemas and `pinned_facts` serialized deterministically so `cached_tokens` stay predictable across runs.

> [!cheatsheet] Capstone Agent Redesign — Quick Reference
> - **Measure first:** `total_tokens`, `uncached_tokens`, `peak_prompt`, `cached_tokens`, `facts_kept / facts_total`.
> - **Order of operations:** (1) Prefix-stable ordering → (2) Tool-output pointer offloading → (3) Rolling structured compaction.
> - **Success bar:** Higher or equal fact retention (`5/5`) AND lower uncached token cost.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Agent Context Redesign Quiz](/practice/quiz/genai-24-07-capstone-redesign-the-context-of-an-agent/).

<details>
<summary><strong>1. In the capstone simulation, why did the baseline only retain `2/5` facts?</strong></summary>

Because uncompacted raw tool outputs pushed `prompt_tok` past `context_limit = 8,192` after Step 2, causing overflow truncation on Steps 3–5.
</details>

<details>
<summary><strong>2. Which single change produced the largest drop in `total_tokens`?</strong></summary>

Change 2 (`+Tool output pointer offloading`), which dropped `total_tokens` from `34,106` to `9,075` and restored `5/5` facts.
</details>

<details>
<summary><strong>3. What did Change 3 (`+Rolling structured compaction`) improve beyond Change 2?</strong></summary>

It reduced `total_tokens` further (`9,075 -> 8,245`) and lowered `peak_prompt` (`2,225 -> 1,770`), keeping the prompt bounded over longer runs.
</details>

<details>
<summary><strong>4. How many tokens were served from the prefix cache after Change 1?</strong></summary>

`4,800` tokens (`1,200` static prefix tokens reused on Steps 2, 3, 4, and 5).
</details>

<details>
<summary><strong>5. True or False: You should apply compaction *before* tool-output offloading to maximize efficiency.</strong></summary>

False. Offloading raw tool outputs to pointers first removes ~95% of the payload cheaply in host code so compaction doesn't waste compute summarising log noise.
</details>

<details>
<summary><strong>6. What must a capstone context-redesign report always pair with cost savings?</strong></summary>

Quality/fact-retention metrics (`facts_kept` or eval `pass_rate`) to prove cost was not cut at the expense of correctness.
</details>

## References

- [Anthropic Engineering: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [Anthropic Docs: Prompt caching](https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching)
- [Liu et al. (2023): Lost in the Middle (arXiv:2307.03172)](https://arxiv.org/abs/2307.03172)

## Summary

Redesigning an agent's context is an empirical engineering loop: measure a baseline, apply prefix-stable ordering, offload bulky tool outputs to pointers, add rolling structured compaction, and verify that both fact retention (`5/5`) and uncached token efficiency (`3,445` vs `34,106`) improve.

---

Previous: [Testing Context Changes](../06-testing-context-changes/README.md) · Track overview: [Track: Context Engineering](../README.md)
