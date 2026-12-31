# Compaction and Summarisation

**Track 24: Context Engineering · Lesson 4 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Compaction shrinks old turns before the budget breaks.** Instead of dropping old turns blindly, you replace older messages with a compact representation while keeping the most recent `k` turns verbatim.
> 2. **Free-form prose summaries are lossy.** Summarising turns into vague paragraphs routinely drops exact IDs, constraints, numbers, file paths, and negative decisions ("we ruled out X").
> 3. **Structured state + rolling window beats pure prose.** Pin extracted key-value invariants (`target_db=billing-db`, `window=Sun 02:00 UTC`) in a small structured block, compress older narrative into short lines, and keep the last `2–4` turns raw.
> 4. **Re-summarising a summary compounds drift.** Always update from structured state + new turns rather than recursively summarising previous summaries without anchors.

> [!key]
> **Separate lossless structured state (IDs, constraints, decisions) from lossy prose summaries, and pair both with a small verbatim rolling window of the newest turns.**

<!-- play: genai-lc-trim -->

## Why this matters

In a 20-turn debugging or planning session, raw conversation history grows linearly per turn and quadratically in cumulative billed input tokens. If you simply slice off old turns with a rolling window, the agent forgets a constraint stated in Turn 1 (e.g., *"maintenance window is Sunday 02:00 UTC only"*). If you instead replace all old turns with a generic 3-sentence LLM summary, the summary often blurs *"pg14->pg16"* or drops *"billing_pg16_slot"*, causing the agent to repeat work or violate constraints.

This lesson covers:
- **Summarising old turns**: compressing aged history to reclaim token budget.
- **What a summary loses**: why exact identifiers, thresholds, and negative constraints vanish in prose compression.
- **Rolling windows**: combining a pinned structured-state block, compact summary lines, and a verbatim tail.

## How it works

### Rolling window with pinned structured compaction

```mermaid
flowchart LR
    H["Raw Turns T1..T6"] --> Split{"Split at cutoff\n(keep_recent = 2)"}
    Split --> Old["Old Turns T1..T4"]
    Split --> New["Recent Turns T5..T6\n(kept verbatim)"]
    Old --> Facts["Extract & Pin Invariants\n(IDs, constraints, decisions)"]
    Old --> Prose["Compact Summary Lines\n(droppable if over budget)"]
    Facts --> Out["Compacted Context State"]
    Prose --> Out
    New --> Out
```

### Concrete worked example: `695` tokens → `308` tokens (`55.7%` saved)

Consider a 6-turn database migration chat totaling `695` tokens:
- `T1`: *"Migrate billing-db from pg14 to pg16 with zero downtime."* (`95` tok) -> Facts: `target_db=billing-db`, `version=pg14->pg16`
- `T2`: *"Checked replica lag: 12ms. Logical replication slot created."* (`140` tok) -> Fact: `slot=billing_pg16_slot`
- `T3`: *"Constraint: maintenance window is Sunday 02:00 UTC only."* (`110` tok) -> Fact: `window=Sun 02:00 UTC`
- `T4`: *"Verified pg_dumpall schema compatibility; 0 errors found."* (`135` tok) -> Fact: `schema_ok=true`
- `T5–T6`: Rollback discussion (`215` tok) -> Kept verbatim in the rolling window (`keep_recent = 2`).

After compaction with `max_tokens = 360`:
- All 5 structured facts are preserved losslessly in `pinned_facts`.
- Turns `1–4` are compressed to 4 one-line summary items.
- Turns `5–6` stay verbatim so immediate follow-up pronouns ("it", "that plan") resolve cleanly.
- Total drops from `695` to `308` tokens (`55.7%` reduction) with zero loss of critical parameters.

## Build it step by step

Run this pure-Python 3 script to implement `compact_history` and verify both the token savings and the preservation of structured facts.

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

    def total_tokens(self) -> int:
        fact_tok = sum(len(f"{k}={v}".split()) * 2 + 4 for k, v in self.pinned_facts.items())
        sum_tok = sum(max(8, len(line) // 4) for line in self.summary_lines)
        turn_tok = sum(t.tokens for t in self.recent_turns)
        return fact_tok + sum_tok + turn_tok


def compact_history(turns: list[Turn], keep_recent: int = 2, max_tokens: int = 450) -> CompactedState:
    state = CompactedState()
    cutoff = max(0, len(turns) - keep_recent)
    old_turns = turns[:cutoff]
    state.recent_turns = list(turns[cutoff:])

    for t in old_turns:
        # Preserve structured invariants (decisions, constraints, IDs) in pinned_facts
        state.pinned_facts.update(t.facts)
        # Lossy prose compression for the rest
        snippet = t.text.split(".")[0][:60]
        state.summary_lines.append(f"T{t.turn_id}({t.role}): {snippet}")

    # If still over budget, drop oldest summary prose lines while keeping pinned_facts intact
    while state.total_tokens() > max_tokens and state.summary_lines:
        state.summary_lines.pop(0)
    return state


conversation = [
    Turn(1, "user", "Migrate billing-db from pg14 to pg16 with zero downtime.", 95, {"target_db": "billing-db", "version": "pg14->pg16"}),
    Turn(2, "assistant", "Checked replica lag: 12ms. Logical replication slot created.", 140, {"slot": "billing_pg16_slot"}),
    Turn(3, "user", "Constraint: maintenance window is Sunday 02:00 UTC only.", 110, {"window": "Sun 02:00 UTC"}),
    Turn(4, "assistant", "Verified pg_dumpall schema compatibility; 0 errors found.", 135, {"schema_ok": "true"}),
    Turn(5, "user", "What is our rollback plan if cutover fails?", 85),
    Turn(6, "assistant", "Keep pg14 primary read-only for 30m and reverse logical sync.", 130),
]

raw_tokens = sum(t.tokens for t in conversation)
compacted = compact_history(conversation, keep_recent=2, max_tokens=360)

print(f"Raw history tokens: {raw_tokens}")
print(f"Compacted tokens:   {compacted.total_tokens()} (saving {(1 - compacted.total_tokens() / raw_tokens):.1%})")
print(f"Pinned facts preserved: {compacted.pinned_facts}")
print(f"Summary lines kept: {len(compacted.summary_lines)}")
for line in compacted.summary_lines:
    print(f"  {line}")
print(f"Recent verbatim turns: {[t.turn_id for t in compacted.recent_turns]}")
```

**Observed output:**

```text
Raw history tokens: 695
Compacted tokens:   308 (saving 55.7%)
Pinned facts preserved: {'target_db': 'billing-db', 'version': 'pg14->pg16', 'slot': 'billing_pg16_slot', 'window': 'Sun 02:00 UTC', 'schema_ok': 'true'}
Summary lines kept: 4
  T1(user): Migrate billing-db from pg14 to pg16 with zero downtime
  T2(assistant): Checked replica lag: 12ms
  T3(user): Constraint: maintenance window is Sunday 02:00 UTC only
  T4(assistant): Verified pg_dumpall schema compatibility; 0 errors found
Recent verbatim turns: [5, 6]
```

## Common mistakes and debugging

- **Recursive "summary of a summary" without schema anchors**: Each re-summarisation pass smooths out exact numbers, file paths, and error codes ("telephone game" drift). Keep a structured state dictionary (`pinned_facts`) outside the prose summary.
- **Compacting on every single turn**: Re-writing the summary every turn invalidates the prefix cache on every turn. Instead, compact in **batches** (e.g., when history exceeds `N` tokens, compact the oldest `M` turns at once) so the prefix stays stable between compactions.
- **Summarising the very last turn**: Keeping `keep_recent = 0` strips exact phrasing and tool arguments the model just produced, breaking coherence on the next step. Always keep `2–4` recent turns verbatim.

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

Compaction keeps long-running conversations within budget without amnesia. By splitting old history into lossless structured invariants (`pinned_facts`) and droppable narrative lines, while keeping a verbatim rolling window of recent turns, you cut token usage sharply without losing critical facts.

---

Previous: [Selecting and Ranking What to Include](../02-selecting-and-ranking-what-to-include/README.md) · Next: [Memory: Short-Term, Long-Term and Retrieved](../04-memory-short-term-long-term-and-retrieved/README.md) · Track overview: [Track: Context Engineering](../README.md)
