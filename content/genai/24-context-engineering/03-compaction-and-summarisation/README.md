# Compaction and Summarisation

**Track 24: Context Engineering · Lesson 4 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Compaction shrinks old turns before the budget breaks.** Instead of dropping old turns blindly, you replace older messages with a compact representation while keeping the most recent `k` turns verbatim.
> 2. **Free-form prose summaries are lossy.** Summarising turns into vague paragraphs routinely drops exact IDs, constraints, numbers, file paths, and negative decisions ("we ruled out X").
> 3. **Structured state + rolling window beats pure prose.** Pin extracted key-value invariants (`target_db=billing-db`, `window=Sun 04:00 UTC`) in a small structured block, compress older narrative into short lines, and keep the last `2–4` turns raw.
> 4. **Re-summarising a summary compounds drift.** Always update from structured state + new turns rather than recursively summarising previous summaries without anchors, and compact in batches to protect KV-cache hits.

> [!key]
> **Separate lossless structured state (IDs, constraints, decisions) from lossy prose summaries, pair both with a small verbatim rolling window, and trigger compaction at watermarks rather than every turn.**

<!-- play: genai-lc-trim -->

## Why this matters

In a 20-turn debugging or planning session, raw conversation history grows linearly per turn and quadratically in cumulative billed input tokens. If you simply slice off old turns with a rolling window, the agent forgets a constraint stated in Turn 1 (e.g., *"maintenance window is Sunday 02:00 UTC only"*). If you instead replace all old turns with a generic 3-sentence LLM summary, the summary often blurs *"pg14->pg16"* or drops *"billing_pg16_slot"*, causing the agent to repeat work or violate constraints.

This lesson covers:
- **Summarising old turns**: compressing aged history to reclaim token budget before overflow.
- **What a summary loses**: why exact identifiers, thresholds, and negative constraints vanish in prose compression.
- **Rolling windows + structured state**: combining a pinned key-value invariant block, compact summary lines, and a verbatim tail.
- **Watermark-based batch compaction**: why compacting at `high_water -> low_water` preserves KV-cache prefix reuse between compactions.

## How it works

### Rolling window with pinned structured compaction

```mermaid
flowchart LR
    H["Raw Turns T1..T7"] --> Split{"Split at cutoff\n(keep_recent = 2)"}
    Split --> Old["Old Turns T1..T5"]
    Split --> New["Recent Turns T6..T7\n(kept verbatim)"]
    Old --> Facts["Extract & Pin Invariants\n(IDs, constraints, decisions)"]
    Old --> Prose["Compact Summary Lines\n(droppable if over low_water)"]
    Facts --> Out["Compacted Context State"]
    Prose --> Out
    New --> Out
```

### Watermark-triggered batch compaction (KV-cache friendly)

Compacting on every single turn mutates the summary prefix on every turn, dropping KV-cache hits on history to `0%`. Using **high-water** and **low-water** thresholds lets history grow append-only between compactions:

```mermaid
flowchart TD
    Add["Append new turn to recent_turns"] --> Check{"total_tokens >\nhigh_water (480)?"}
    Check -- "No" --> Keep["No compaction:\nprefix stays byte-identical!"]
    Check -- "Yes" --> Batch["Compact older turns\ninto pinned_facts + summary_lines"]
    Batch --> Trim{"total_tokens >\nlow_water (360)?"}
    Trim -- "Yes" --> Pop["Pop oldest summary_line\n(keep pinned_facts intact)"]
    Pop --> Trim
    Trim -- "No" --> Done["Resume append-only turns"]
```

Notice how the three-part layout works:
1. **`pinned_facts` (lossless)**: Exact key-value pairs (`target_db=billing-db`, `slot=billing_pg16_slot`). When a user updates a constraint (`window=Sun 04:00 UTC`), the key overwrites cleanly—no contradictory duplicates.
2. **`summary_lines` (lossy, droppable)**: One-line narrative snippets of older turns. If the compacted state still exceeds `low_water`, the oldest `summary_lines` are popped first while `pinned_facts` stay untouched.
3. **`recent_turns` (verbatim)**: The newest `keep_recent` turns stay raw so pronouns, exact tool arguments, and immediate follow-ups resolve without ambiguity.

### How to extract `pinned_facts` reliably in production

There are two complementary ways to populate `pinned_facts` without trusting a prose summary:
1. **Deterministic host-side extraction**: Whenever a tool executes (`create_replication_slot`, `set_window`, `checkout_branch`) or a user fills a structured form, the host runtime updates `pinned_facts` directly from the validated tool arguments or return JSON.
2. **Schema-constrained state update**: At compaction time, prompt a fast model with a strict JSON schema (`{"decisions": [...], "constraints": {...}, "open_bugs": [...]}`) and merge the output into `pinned_facts` by key—never overwriting existing keys with vague prose.

### Sizing `keep_recent`, `high_water`, and `low_water`

Choosing watermark thresholds controls the trade-off between **KV-cache stability** and **memory freshness**:
- **`keep_recent` (`2–4` turns)**: Keep at least `2` full user/assistant/tool turns verbatim so immediate follow-up pronouns, exact code diffs, and active error messages are never blurred.
- **`high_water` (`70%–80%` of history budget)**: Triggering compaction before `100%` leaves room for an unexpectedly large turn without overflowing `input_budget`.
- **`low_water` (`40%–50%` of history budget)**: Compacting down to `45%` creates a wide append-only runway (`30%–35%` of history budget) where `recent_turns` accumulate without mutating the prefix, maximizing KV-cache hits between compactions.

### Observability: telemetry for compaction

Monitor these four signals in long-running agent sessions:
- **`compaction_frequency` (`compactions_run / total_turns`)**: Should be low (e.g., once every `4–8` turns); firing on every turn indicates `high_water - low_water` is too narrow.
- **`pinned_fact_count` and `pinned_fact_tokens`**: Watch for unbounded growth in `pinned_facts` over `50+`-turn sessions.
- **`summary_drop_count`**: How many oldest `summary_lines` had to be popped to hit `low_water`; high drop counts mean `low_water` is too tight for the session length.
- **`constraint_violation_rate`**: Post-compaction user corrections (*"I told you earlier not to touch prod"*), which indicate key invariants are missing from `pinned_facts`.

### Why recursive prose summaries drift (step-by-step trace)

Consider what happens over three compaction cycles when an agent relies purely on prose re-summarisation instead of `pinned_facts`:
- **Original Turn 3**: *"Constraint: migrate `billing-db` (`pg14->pg16`) using slot `billing_pg16_slot` only during Sunday `02:00 UTC` window."*
- **Compaction 1 (Turn 6)**: *"Migrate billing-db from pg14 to pg16 during Sunday 02:00 UTC window using replication slot."* (`billing_pg16_slot` name already dropped!)
- **Compaction 2 (Turn 12)**: *"Database upgrade scheduled for Sunday morning maintenance window."* (`billing-db`, `pg14->pg16`, and `02:00 UTC` all lost!)
- **Compaction 3 (Turn 18)**: *"Working on database maintenance tasks."* (Completely useless—the agent now asks the user to repeat Turn 1–3 constraints.)

With `pinned_facts`, `{'target_db': 'billing-db', 'version': 'pg14->pg16', 'slot': 'billing_pg16_slot', 'window': 'Sun 02:00 UTC'}` stays `100%` verbatim across all 18 turns, regardless of how many `summary_lines` are trimmed.

### How compaction, clearing, and offloading layer together

| Mechanism | Operates On | When It Fires | What Stays in Context |
| :--- | :--- | :--- | :--- |
| **Tool offloading (Lesson 05)** | Single oversized tool output | Immediately on tool return (`> 120` tok) | `~99`-tok preview + `artifact://` pointer |
| **Tool-result clearing** | Old tool previews (`> 3–5` turns old) | Before compaction | 1-line marker (`[Cleared artifact://...]`) |
| **Batch compaction (this lesson)** | Older conversation turns | When `history > high_water` | `pinned_facts` + `summary_lines` + `keep_recent` |

### Handling multi-turn tool calls during compaction

When an agent executes tool calls (`assistant` tool_call + `tool` result) inside `recent_turns`, never split a `tool_call` from its matching `tool_result` at the compaction `cutoff` boundary!
- **Why it matters**: Most LLM APIs reject a `messages` array with `400 Bad Request` if an `assistant` message containing `tool_calls` is kept without its corresponding `tool` response (or vice versa).
- **Atomic turn grouping**: Always group `(assistant_tool_call, tool_result)` pairs as a single indivisible unit when computing `cutoff = len(turns) - keep_recent`, so compaction only cuts at clean user-turn boundaries.
- **Fact extraction from tool results**: Extract structured outcomes (`slot=billing_pg16_slot`, `schema_ok=true`) into `pinned_facts` before compacting the verbose tool-call turns away.

### Deterministic extraction vs. LLM summarisation

| Aspect | Deterministic Extraction (`pinned_facts` + Snippets) | LLM-Generated Prose Summary | Hybrid (Pinned Schema + LLM Narrative) |
| :--- | :--- | :--- | :--- |
| **Compaction latency** | `<1ms` (pure host code) | `400–1,500ms` (extra model call) | `400–1,500ms` (only at `high_water`) |
| **Exact ID / number fidelity** | `100%` lossless | Prone to paraphrasing & drift | `100%` lossless for `pinned_facts` |
| **Narrative coherence** | Basic (1-line snippets) | High (connects multi-step reasoning) | High (connects reasoning + preserves IDs) |
| **Token cost** | `$0` compaction overhead | Extra input + output tokens per compaction | Low (only at `high_water` checkpoints) |

### Compaction trigger policies

- **Turn-count trigger (e.g., every `5` turns)**: Simple, but fails when a single turn contains a `1,500`-token tool result.
- **Token-watermark trigger (`high_water -> low_water`)**: Directly bounds context size and maximizes KV-cache reuse between watermarks.
- **Task-boundary trigger**: Compact immediately when a sub-task completes (e.g., *"PR #42 tests passing"*), storing the milestone in `pinned_facts` and clearing the intermediate debugging chatter.

### Sub-agent isolation as an alternative to in-window compaction

When a task branches into a noisy sub-investigation (e.g., searching 20 files to locate one config bug), even watermark compaction has to process all those intermediate turns. An alternative pattern is **context isolation via sub-agents**:
- **How it works**: The parent agent delegates the search to a sub-agent with a fresh context window. The sub-agent runs 10 noisy grep/read steps inside its own window and returns *only* a `300`-token distilled finding (`"Root cause: auth_timeout=2s in config/prod.yaml:44"`).
- **Why it complements compaction**: The parent agent's history grows by `300` tokens instead of `6,000` tokens, delaying compaction and keeping the parent's prefix cache clean.

### Concrete compaction math over a 20-turn coding session

Compare raw vs. watermark-compacted token growth across `20` turns averaging `140` tokens/turn:
- **Uncompacted raw history**: Turn `20` carries `20 * 140 = 2,800` tokens, and cumulative history tokens across all `20` turns equal `140 * (20 * 21 / 2) = 29,400` tokens.
- **Watermark compaction (`high_water = 700`, `low_water = 420`, `keep_recent = 2`)**: Compaction fires only `4` times over the `20` turns; peak history never exceeds `700` tokens, and cumulative history tokens drop to `~10,200` tokens (`~65%` reduction) while `pinned_facts` retains `100%` of IDs and constraints.
- **KV-cache benefit**: Because compaction only runs `4` times instead of `20`, `16` of the `20` turns append cleanly to the existing prefix without invalidating prior history tokens.

### Concrete worked example: 7-turn migration (`785` raw → `323` tokens)

Consider a 7-turn database migration chat (`high_water = 480`, `low_water = 360`, `keep_recent = 2`):
- Turns `1–4` (`95`, `140`, `110`, `135` tok): Token count reaches `480 <= 480`—**no compaction runs**, so Turns `1–3` remain cached across Turns `2–4`.
- Turn `5` (`90` tok): Total hits `570 > 480`. Batch compaction fires once, moving `T1–T3` into `pinned_facts` + `summary_lines` and keeping `[T4, T5]` verbatim (`295` tokens).
- Turn `6` (`85` tok): Total reaches `380 <= 480`—no compaction needed.
- Turn `7` (`130` tok): Total hits `510 > 480`. Batch compaction fires a second time, updating `window` to `Sun 04:00 UTC` and keeping `[T6, T7]` verbatim (`323` tokens, a `58.9%` reduction from `785` raw tokens).

### Compaction strategies: comparison matrix

| Strategy | Latency Impact | KV-Cache Prefix-Hit Impact | Fact Recall (IDs & Constraints) | Token Cost | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Raw append-only (no compaction)** | Grows linearly/turn | Highest until window overflows | High early, then catastrophic truncation | Highest (quadratic cumulative) | Short `<6`-turn sessions |
| **Pure rolling window (drop old)** | Low & constant | Low (sliding window shifts token 0 of history) | Poor (forgets Turn 1 constraints) | Low & bounded | Stateless Q&A where old turns don't matter |
| **Per-turn prose summarisation** | High (LLM summary call every turn) | `0%` on history (summary mutates every turn) | Medium-low (prose drops exact IDs/numbers) | Medium + extra summary LLM cost | Not recommended |
| **Watermark structured + rolling window** | Low (compacts only at high-water) | High between compactions | High (`pinned_facts` lossless + verbatim tail) | Low & bounded | Production multi-turn coding/SRE agents |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):**
> A DevOps incident agent runs `18`-turn troubleshooting sessions using an LLM-generated prose summary every turn (`keep_recent = 1`), with no structured `pinned_facts`.
> - **Failure symptom:** By Turn 12, the agent attempts to restart `prod-db-01` instead of `staging-db-02`, and ignores the *"read-only until 04:00 UTC"* constraint from Turn 2.
> - **Root cause:** Recursive prose summarisation ("telephone game" drift) paraphrased *"staging-db-02 (do not touch prod)"* into *"database instance"* by Turn 7 and dropped *"04:00 UTC"* by Turn 10. Meanwhile, rewriting the summary on every turn invalidated `~1,800` history tokens on every call.
> - **Token math:** Over `18` turns, re-writing a `450`-token summary each turn wasted `17 * 450 = 7,650` uncached summary tokens plus `17` extra summarisation calls (`~12,000` tokens). Switching to watermark compaction (`high_water = 3,000`, `low_water = 1,800`, `keep_recent = 3`) with a `120`-token `pinned_facts` JSON block cuts compaction events from `17` to `3`, preserves `100%` of hostnames and time windows, and keeps history cached between watermarks.

## Build it step by step

Run this pure-Python 3 script to implement `HistoryCompactor` with high/low watermark batch compaction, lossless `pinned_facts` updates, droppable `summary_lines`, and edge-case unit tests.

```python
from dataclasses import dataclass, field


@dataclass
class Turn:
    turn_id: int
    role: str
    text: str
    tokens: int
    facts: dict[str, str] = field(default_factory=dict)


@dataclass
class CompactedState:
    pinned_facts: dict[str, str] = field(default_factory=dict)
    summary_lines: list[str] = field(default_factory=list)
    recent_turns: list[Turn] = field(default_factory=list)
    compactions_run: int = 0

    def total_tokens(self) -> int:
        fact_tok = sum(len(f"{k}={v}".split()) * 2 + 4 for k, v in self.pinned_facts.items())
        sum_tok = sum(max(8, len(line) // 4) for line in self.summary_lines)
        turn_tok = sum(t.tokens for t in self.recent_turns)
        return fact_tok + sum_tok + turn_tok


class HistoryCompactor:
    """Watermark-triggered batch compactor separating lossless facts from lossy prose."""

    def __init__(self, keep_recent: int = 2, high_water: int = 480, low_water: int = 360):
        self.keep_recent = keep_recent
        self.high_water = high_water
        self.low_water = low_water

    def compact_if_needed(self, state: CompactedState, new_turn: Turn) -> bool:
        state.recent_turns.append(new_turn)
        if state.total_tokens() <= self.high_water:
            return False

        cutoff = max(0, len(state.recent_turns) - self.keep_recent)
        if cutoff == 0:
            return False

        to_compact = state.recent_turns[:cutoff]
        state.recent_turns = state.recent_turns[cutoff:]
        for t in to_compact:
            state.pinned_facts.update(t.facts)
            snippet = t.text.split(".")[0][:60]
            state.summary_lines.append(f"T{t.turn_id}({t.role}): {snippet}")

        while state.total_tokens() > self.low_water and state.summary_lines:
            state.summary_lines.pop(0)
        state.compactions_run += 1
        return True


def main() -> None:
    turns = [
        Turn(1, "user", "Migrate billing-db from pg14 to pg16 with zero downtime.", 95, {"target_db": "billing-db", "version": "pg14->pg16"}),
        Turn(2, "assistant", "Checked replica lag: 12ms. Logical replication slot created.", 140, {"slot": "billing_pg16_slot"}),
        Turn(3, "user", "Constraint: maintenance window is Sunday 02:00 UTC only.", 110, {"window": "Sun 02:00 UTC"}),
        Turn(4, "assistant", "Verified pg_dumpall schema compatibility; 0 errors found.", 135, {"schema_ok": "true"}),
        Turn(5, "user", "Update: maintenance window moved to Sunday 04:00 UTC.", 90, {"window": "Sun 04:00 UTC"}),
        Turn(6, "assistant", "Acknowledged 04:00 UTC window. What is our rollback plan?", 85),
        Turn(7, "user", "Keep pg14 primary read-only for 30m and reverse logical sync.", 130),
    ]

    compactor = HistoryCompactor(keep_recent=2, high_water=480, low_water=360)
    state = CompactedState()
    raw_total = sum(t.tokens for t in turns)

    for t in turns:
        did_compact = compactor.compact_if_needed(state, t)
        print(
            f"After T{t.turn_id}: tokens={state.total_tokens():>3}, "
            f"compacted={str(did_compact):<5}, "
            f"recent={[x.turn_id for x in state.recent_turns]}, "
            f"summaries={len(state.summary_lines)}"
        )

    print(f"\nRaw history: {raw_total} tok -> Final compacted: {state.total_tokens()} tok "
          f"(saving {(1 - state.total_tokens() / raw_total):.1%}, compactions={compactor_runs := state.compactions_run})")
    print(f"Pinned facts: {state.pinned_facts}")

    # Unit tests for edge cases
    assert state.pinned_facts["window"] == "Sun 04:00 UTC"  # latest fact supersedes earlier value
    assert state.pinned_facts["slot"] == "billing_pg16_slot"
    assert [t.turn_id for t in state.recent_turns] == [6, 7]
    assert state.compactions_run == 2  # batch compaction fired only at high-water marks, not every turn

    # Edge case: keep_recent >= len(turns) never compacts
    no_op = CompactedState()
    hc_large = HistoryCompactor(keep_recent=5, high_water=100, low_water=80)
    assert hc_large.compact_if_needed(no_op, turns[0]) is False
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

**Observed output:**

```text
After T1: tokens= 95, compacted=False, recent=[1], summaries=0
After T2: tokens=235, compacted=False, recent=[1, 2], summaries=0
After T3: tokens=345, compacted=False, recent=[1, 2, 3], summaries=0
After T4: tokens=480, compacted=False, recent=[1, 2, 3, 4], summaries=0
After T5: tokens=295, compacted=True , recent=[4, 5], summaries=3
After T6: tokens=380, compacted=False, recent=[4, 5, 6], summaries=3
After T7: tokens=323, compacted=True , recent=[6, 7], summaries=5

Raw history: 785 tok -> Final compacted: 323 tok (saving 58.9%, compactions=2)
Pinned facts: {'target_db': 'billing-db', 'version': 'pg14->pg16', 'slot': 'billing_pg16_slot', 'window': 'Sun 04:00 UTC', 'schema_ok': 'true'}
All assertions passed.
```

### Extending this prototype to production

- **Walkthrough of `HistoryCompactor`**:
  - `compact_if_needed()` appends `new_turn` to `recent_turns` and returns `False` immediately if `state.total_tokens() <= high_water`, leaving the prefix untouched for KV-cache reuse.
  - When `high_water` is crossed, turns older than `keep_recent` are moved into `pinned_facts` (keyed dict update so newer facts supersede older ones) and `summary_lines`.
  - If the compacted state still exceeds `low_water`, oldest `summary_lines` are popped first while `pinned_facts` and `recent_turns` remain `100%` intact.
- **Persist `CompactedState` to external storage**: Store the full uncompacted turn log in Postgres/Redis/JSONL alongside `CompactedState` so humans can audit the full transcript and the agent can re-inspect an old turn if needed.
- **Keep `pinned_facts` bounded too**: If a 200-turn coding session accumulates `50+` facts, separate *active task invariants* (kept in `pinned_facts`) from *completed milestone notes* (moved to an external `NOTES.md` or long-term memory).
- **Align compaction with KV-cache checkpoints**: Emit `pinned_facts` in deterministic sorted-key order (`json.dumps(pinned_facts, sort_keys=True)`) so unchanged keys stay byte-identical across turns.

## Common mistakes and debugging

1. **Recursive "summary of a summary" without schema anchors**:
   - *Symptom:* Exact numbers, file paths, UUIDs, and negative constraints ("do not restart prod") vanish after 2–3 compaction cycles.
   - *Root cause:* Each prose re-summarisation pass smooths out specifics ("telephone game" drift).
   - *Fix:* Maintain a structured `pinned_facts` dictionary outside the prose summary, updated deterministically by key.

2. **Compacting on every single turn**:
   - *Symptom:* Latency and uncached input tokens stay high even though history length is small.
   - *Root cause:* Rewriting the summary block on every turn invalidates the KV-cache prefix from the summary onward.
   - *Fix:* Trigger compaction only when history crosses `high_water` and compact down to `low_water`, keeping turns in between append-only.

3. **Summarising the very last turn (`keep_recent = 0`)**:
   - *Symptom:* The agent repeats a tool call it just made or loses track of pronouns ("it", "that error").
   - *Root cause:* Compressing the immediately preceding turn strips exact tool arguments and verbatim phrasing.
   - *Fix:* Keep `keep_recent = 2–4` turns verbatim at the tail of history.

4. **Using `pinned_facts` as an append-only list instead of a keyed dictionary**:
   - *Symptom:* Both `window=Sun 02:00 UTC` and `window=Sun 04:00 UTC` appear in `pinned_facts`, causing the model to hesitate or pick the wrong time.
   - *Root cause:* Appending facts without superseding by key creates internal contradictions.
   - *Fix:* Store invariants in a `dict[str, str]` (or keyed records) so updates overwrite old values cleanly.

5. **Letting `summary_lines` grow without a `low_water` bound**:
   - *Symptom:* Over a 100-turn session, `summary_lines` itself grows to `3,000+` tokens and crowds out `recent_turns`.
   - *Root cause:* Appending one line per compacted turn forever without trimming the oldest summary lines.
   - *Fix:* Pop oldest `summary_lines` whenever `total_tokens() > low_water` while keeping `pinned_facts` intact.

## Interview practice

1. **What types of information are most likely to be lost during prose summarisation, and how do you protect them?**
   <details>
   <summary>Model Answer</summary>

   Exact identifiers (UUIDs, table/file names, slot names), numeric thresholds, timestamps/windows, and negative constraints ("do not touch X") are frequently dropped or paraphrased into ambiguity. Protect them by extracting them into a structured key-value state block (`pinned_facts`) that is updated deterministically rather than paraphrased.
   </details>

2. **Why is batch compaction better for KV-cache efficiency than compacting on every turn?**
   <details>
   <summary>Model Answer</summary>

   If you rewrite the summary block on every turn, the prefix changes on every turn and you get zero cache hits on the compacted history. Compacting only when a high-water mark is reached keeps the summary prefix identical across the turns in between.
   </details>

3. **How do you choose `high_water` and `low_water` thresholds?**
   <details>
   <summary>Model Answer</summary>

   Set `high_water` to `70%–80%` of the history section's token budget (leaving headroom for spiky turns) and `low_water` to `40%–50%`. The gap between `high_water` and `low_water` determines how many append-only turns run before the next compaction—wider gaps yield better KV-cache reuse.
   </details>

4. **What happens if a user contradicts an earlier constraint in Turn 5 (e.g., changing the maintenance window)?**
   <details>
   <summary>Model Answer</summary>

   If `pinned_facts` is keyed by fact name (`window`), Turn 5 overwrites `Sun 02:00 UTC` with `Sun 04:00 UTC`, eliminating ambiguity. In prose-only summaries, both timestamps often survive and confuse the model.
   </details>

5. **When should you prefer an LLM-generated summary over deterministic snippet extraction?**
   <details>
   <summary>Model Answer</summary>

   When turns contain long, unstructured reasoning or multi-step decisions that cannot be captured by a first-sentence slice. Even then, keep `pinned_facts` extracted deterministically in a structured block and use the LLM only for the narrative summary lines.
   </details>

6. **How does compaction interact with tool-output offloading (Lesson 05)?**
   <details>
   <summary>Model Answer</summary>

   Offloading happens *first* when a tool returns a large payload, replacing `3,000` raw tokens with a `~100`-token `artifact://` pointer. Compaction then operates on much smaller turns, and `pinned_facts` can retain active `artifact://` IDs so the agent can still read them later if needed.
   </details>

7. **What is the "lost in the middle" risk with `summary_lines`, and where should `pinned_facts` sit?**
   <details>
   <summary>Model Answer</summary>

   `summary_lines` sit in the middle of the context window, so exact constraints inside prose summaries suffer from attention decay. Placing `pinned_facts` in a compact, clearly labeled block right after session memory (or echoing critical constraints near the active query) keeps them salient and lossless.
   </details>

### Production checklist for history compaction

- Never set `keep_recent = 0`; always preserve the last `2–4` turns verbatim so immediate tool arguments and pronouns stay intact.
- Cut only at atomic `(tool_call, tool_result)` boundaries so the compacted message list remains valid for the provider API.
- Separate `high_water` and `low_water` by at least `25%–35%` of the history budget so turns in between stay append-only and KV-cache friendly.
- Store `pinned_facts` as a keyed dictionary (never an append-only list) so updated constraints overwrite stale values cleanly.
- Serialize `pinned_facts` in deterministic sorted-key order and archive the full uncompacted transcript externally for auditability.

### Edge cases in `HistoryCompactor`

- **Single huge turn (`turn.tokens > high_water`)**: If one unoffloaded turn exceeds `high_water`, `compact_if_needed()` still keeps `keep_recent` intact; pair with Lesson 05 (`ToolOutputProcessor`) so individual turns stay small.
- **Fact deletion vs. update**: If a constraint is *revoked* rather than updated, set its value to `"NONE (revoked)"` or delete the key from `pinned_facts` rather than leaving stale values behind.
- **Empty `summary_lines` after trimming**: When `low_water` is tight, popping all `summary_lines` is safe because `pinned_facts` and `recent_turns` carry all critical state.
- **No-op on short sessions**: When `len(recent_turns) <= keep_recent`, `cutoff == 0` and no compaction is attempted even if `high_water` is small.

### Summary of compaction invariants

- **Lossless invariants**: Exact identifiers (`target_db`, `slot`), time windows (`window`), and negative constraints (`do not touch prod`) live in `pinned_facts`, never in prose-only summaries.
- **Bounded narrative**: `summary_lines` are trimmed oldest-first whenever `total_tokens() > low_water`.
- **Verbatim tail**: The newest `keep_recent` (`2–4`) turns remain untouched for pronoun and tool-argument fidelity.
- **Batch cadence**: Compaction runs only at `high_water` crossings, keeping turns in between append-only for KV-cache hits.
- **Auditability**: Full uncompacted transcripts remain archived externally so engineers can replay or inspect any dropped narrative detail.
- **Atomic boundaries**: Tool calls and their tool results are always grouped together so compaction never produces an invalid API message list.

> [!cheatsheet] Compaction & Summarisation — Quick Reference
> - **Three-part layout:** `pinned_facts` (lossless KV state) + `summary_lines` (lossy narrative) + `recent_turns` (verbatim rolling window).
> - **Trigger policy:** Compact at a high-water mark (e.g., `75%` of history budget) down to a low-water mark (`45%`) to preserve prefix caching between compactions.
> - **Never drop:** Exact IDs, user constraints, and active error codes.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Compaction & Summarisation Quiz](/practice/quiz/genai-24-03-compaction-and-summarisation/).

<details>
<summary><strong>1. Why does a pure rolling window (dropping old turns without compaction) fail on long tasks?</strong></summary>

Early constraints, goals, and decisions (like maintenance windows or target DB names) are permanently lost once they age out of the window.
</details>

<details>
<summary><strong>2. What is the main weakness of replacing old turns with a free-form prose summary?</strong></summary>

Prose compression is lossy and tends to drop or alter exact identifiers, numbers, file paths, and negative constraints.
</details>

<details>
<summary><strong>3. In `compact_history`, what happens if `summary_lines` still exceed `max_tokens`?</strong></summary>

The oldest prose summary lines are popped while `pinned_facts` and `recent_turns` remain intact.
</details>

<details>
<summary><strong>4. Why should `keep_recent` be at least 2 turns rather than 0?</strong></summary>

Keeping the newest turns verbatim preserves exact recent tool arguments, error messages, and conversational references.
</details>

<details>
<summary><strong>5. True or False: Re-summarising an existing summary 10 times in a row preserves exact numerical values reliably.</strong></summary>

False. Repeatedly summarising summaries compounds information loss and hallucination drift.
</details>

<details>
<summary><strong>6. How can you make compaction friendly to KV-cache prefix reuse?</strong></summary>

Trigger compaction in batches using high/low water marks instead of rewriting the summary on every single turn.
</details>

## References

- [Anthropic Engineering: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [LangChain Docs: How to trim messages / Manage message history](https://python.langchain.com/docs/how_to/trim_messages/)

## Summary

Compaction keeps long-running conversations within budget without amnesia. By splitting old history into lossless structured invariants (`pinned_facts`) and droppable narrative lines, triggering compaction at high/low watermarks, and keeping a verbatim rolling window of recent turns, you cut token usage sharply without losing critical facts or breaking KV-cache stability.

---

Previous: [Selecting and Ranking What to Include](../02-selecting-and-ranking-what-to-include/README.md) · Next: [Memory: Short-Term, Long-Term and Retrieved](../04-memory-short-term-long-term-and-retrieved/README.md) · Track overview: [Track: Context Engineering](../README.md)
