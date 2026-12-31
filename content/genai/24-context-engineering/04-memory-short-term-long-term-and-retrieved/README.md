# Memory: Short-Term, Long-Term and Retrieved

**Track 24: Context Engineering · Lesson 5 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Separate memory by lifetime, not just storage engine.** Working (short-term) memory holds the current task's bounded buffer; long-term memory persists durable facts across sessions and is selectively retrieved on demand.
> 2. **Writing memory requires a policy.** Dumping every turn into long-term memory pollutes retrieval; write only high-importance facts, preferences, or resolved decisions, and supersede old keys when facts change.
> 3. **Reading memory is scored retrieval under a budget.** Combine importance, recency decay, and query relevance—then pack only what fits the memory token cap.
> 4. **Forgetting on purpose prevents stale contradictions.** Time-to-live (TTL) expiration and key superseding stop an agent from acting on expired tokens or yesterday's database hostname.

> [!key]
> **Good agent memory is as much about what you supersede and forget as what you store: bound working memory with FIFO, score long-term retrieval by importance + recency + relevance, and enforce TTLs.**

<!-- play: genai-lc-memory -->

## Why this matters

If an agent remembers nothing between sessions, users have to repeat their environment, preferences, and constraints every time. If an agent remembers *everything* forever without pruning, retrieval fills the context with contradictory facts (`db_host=pg-old.internal` alongside `db_host=pg-new.internal`) and expired ephemeral state (`deploy_token=tmp-991`). Worse, injecting a huge unbudgeted memory dump into every turn crowds out current tool observations.

This lesson covers:
- **What to remember and for how long**: distinguishing short-term working memory from durable long-term memory.
- **Writing and reading memory**: key-superseding writes and scored retrieval (`importance + recency + query overlap`) under a token budget.
- **Forgetting on purpose**: TTL expiration, superseding stale values, and bounded working buffers.

## How it works

### Two-tier memory lifecycle: write, expire, retrieve

```mermaid
flowchart TD
    E["New Fact / Observation"] --> T{"Tier?"}
    T -- "Working (ephemeral)" --> W["Append to FIFO buffer\n(evict oldest if > limit)"]
    T -- "Long-Term (durable)" --> S["Upsert by key\n(supersede old value)"]
    S --> TTL["At query time:\nexpire entries past TTL"]
    TTL --> Score["Score = (0.5*importance + 0.5*recency) * overlap"]
    Score --> Pack["Pack top-scored entries\ninto long_term_budget"]
```

### Concrete worked example: `90`-token long-term budget at Step 10

Suppose `MemoryManager` has `working_limit = 2` and `long_term_budget = 90` tokens:
- Step 1: Write `region=eu-west-1` (`long_term`, `importance=0.9`, `TTL=None`, `25` tok) and `deploy_token=tmp-991` (`long_term`, `importance=0.6`, `TTL=5`, `25` tok).
- Step 2: Write `db_host=pg-old.internal` (`long_term`, `30` tok).
- Step 6: Write `db_host=pg-new.internal` (`long_term`, `importance=0.95`, `30` tok). Because the key is `db_host`, it **supersedes** `pg-old.internal`—no contradiction remains.
- Steps 7–9: Write three working-memory items (`last_cmd`, `last_err`, `last_fix`). With `working_limit=2`, `last_cmd` is evicted by FIFO, leaving `['last_err=CrashLoopBackOff', 'last_fix=bump memory limit']`.
- Step 10: Query for `{"db", "region"}`. First, `forget_expired(10)` removes `deploy_token` (`10 - 1 = 9 >= TTL 5`). Then `db_host=pg-new.internal` (`score=0.784`, `30` tok) and `region=eu-west-1` (`score=0.620`, `25` tok) are retrieved within the `90`-token budget (`55 / 90` tokens used).

## Build it step by step

Run this pure-Python 3 script to implement `MemoryManager` with FIFO working memory, key-superseding long-term writes, TTL expiration, and recency-weighted retrieval.

```python
from dataclasses import dataclass
import math


@dataclass
class MemoryEntry:
    key: str
    value: str
    tier: str          # "working", "long_term"
    importance: float  # [0.0, 1.0]
    created_step: int
    ttl_steps: int | None
    tokens: int


class MemoryManager:
    def __init__(self, working_limit: int = 3, long_term_budget: int = 120):
        self.working: list[MemoryEntry] = []
        self.long_term: dict[str, MemoryEntry] = {}
        self.working_limit = working_limit
        self.long_term_budget = long_term_budget

    def write(self, entry: MemoryEntry) -> None:
        if entry.tier == "working":
            self.working.append(entry)
            if len(self.working) > self.working_limit:
                self.working.pop(0)  # FIFO eviction for short-term buffer
        else:
            # Supersede existing key on update (prevents stale contradictions)
            self.long_term[entry.key] = entry

    def forget_expired(self, current_step: int) -> list[str]:
        expired = [
            k for k, m in self.long_term.items()
            if m.ttl_steps is not None and (current_step - m.created_step) >= m.ttl_steps
        ]
        for k in expired:
            del self.long_term[k]
        return expired

    def retrieve(self, current_step: int, query_terms: set[str]) -> list[tuple[MemoryEntry, float]]:
        self.forget_expired(current_step)
        scored = []
        for m in self.long_term.values():
            age = max(0, current_step - m.created_step)
            recency = math.exp(-0.12 * age)
            overlap = 1.0 if any(t in m.key or t in m.value.lower() for t in query_terms) else 0.2
            score = (0.5 * m.importance + 0.5 * recency) * overlap
            scored.append((m, score))
        scored.sort(key=lambda x: x[1], reverse=True)

        selected, used = [], 0
        for m, s in scored:
            if used + m.tokens <= self.long_term_budget:
                selected.append((m, s))
                used += m.tokens
        return selected


mgr = MemoryManager(working_limit=2, long_term_budget=90)
mgr.write(MemoryEntry("region", "eu-west-1", "long_term", 0.9, 1, None, 25))
mgr.write(MemoryEntry("deploy_token", "tmp-991", "long_term", 0.6, 1, 5, 25))  # TTL=5
mgr.write(MemoryEntry("db_host", "pg-old.internal", "long_term", 0.85, 2, None, 30))
mgr.write(MemoryEntry("db_host", "pg-new.internal", "long_term", 0.95, 6, None, 30))  # supersedes old
mgr.write(MemoryEntry("last_cmd", "kubectl get pods", "working", 0.4, 7, None, 20))
mgr.write(MemoryEntry("last_err", "CrashLoopBackOff", "working", 0.8, 8, None, 20))
mgr.write(MemoryEntry("last_fix", "bump memory limit", "working", 0.8, 9, None, 20))

expired = mgr.forget_expired(current_step=10)
retrieved = mgr.retrieve(current_step=10, query_terms={"db", "region"})

print(f"Expired keys at step 10: {expired}")
print(f"Working buffer (limit {mgr.working_limit}): {[m.key + '=' + m.value for m in mgr.working]}")
print("Retrieved long-term memories within 90-token budget:")
for m, score in retrieved:
    print(f"  {m.key}={m.value} (score={score:.3f}, tokens={m.tokens})")
```

**Observed output:**

```text
Expired keys at step 10: ['deploy_token']
Working buffer (limit 2): ['last_err=CrashLoopBackOff', 'last_fix=bump memory limit']
Retrieved long-term memories within 90-token budget:
  db_host=pg-new.internal (score=0.784, tokens=30)
  region=eu-west-1 (score=0.620, tokens=25)
```

## Common mistakes and debugging

- **Append-only long-term memory without superseding**: Storing `"user prefers dark mode"` and later `"user prefers light mode"` as two independent vector chunks causes the model to flip-flop depending on which chunk ranks higher. Use canonical keys or conflict-resolution on write.
- **No TTL on transient operational facts**: Remembering `"canary deploy is currently at 10%"` forever without a TTL will mislead the agent weeks later. Tag ephemeral facts with explicit expiration.
- **Writing memory unconditionally on every turn**: Recording `"user said thanks"` wastes storage and pollutes retrieval. Gate writes with an importance threshold or explicit memory-write tool call.

## Interview practice

1. **How do you prevent an agent's long-term memory from returning contradictory facts after a configuration change?**
   <details>
   <summary>Model Answer</summary>

   Model mutable facts as keyed records (or entities with `updated_at` / `superseded_by` metadata) so a new write overwrites or marks the old record inactive, rather than appending an unlinked duplicate chunk to a vector store.
   </details>

2. **Why combine `importance`, `recency`, and `query_overlap` when retrieving long-term memory?**
   <details>
   <summary>Model Answer</summary>

   `query_overlap` ensures relevance to the current task, `recency` favors fresh state over stale history, and `importance` ensures critical invariants (like production region or compliance rules) still surface even if they were written many steps ago.
   </details>

> [!cheatsheet] Memory Tiers — Quick Reference
> - **Working memory:** Bounded FIFO buffer (`2–5` items) for immediate scratchpad state.
> - **Long-term memory:** Keyed/indexed store with `importance`, `created_at`, and optional `TTL`.
> - **Forgetting:** Expire by TTL, supersede on key update, and evict lowest-utility entries when storage caps are hit.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Memory Tiers Quiz](/practice/quiz/genai-24-04-memory-short-term-long-term-and-retrieved/).

<details>
<summary><strong>1. Why did `db_host=pg-old.internal` not appear in retrieved memories at Step 10?</strong></summary>

Because writing `db_host=pg-new.internal` at Step 6 used the same key (`db_host`) and superseded the old entry.
</details>

<details>
<summary><strong>2. What happened to `deploy_token` at Step 10?</strong></summary>

It had `ttl_steps = 5` from `created_step = 1`, so `forget_expired(10)` deleted it (`10 - 1 >= 5`).
</details>

<details>
<summary><strong>3. What eviction policy does the working memory buffer use in `MemoryManager`?</strong></summary>

FIFO (First-In, First-Out): when `len(self.working) > working_limit`, index `0` (`last_cmd`) is popped.
</details>

<details>
<summary><strong>4. Why does `recency` use exponential decay (`math.exp(-0.12 * age)`)?</strong></summary>

So newer memories decay smoothly in score rather than dropping abruptly at an arbitrary step cutoff.
</details>

<details>
<summary><strong>5. True or False: Long-term memory should be injected in full into every prompt regardless of the current query.</strong></summary>

False. Long-term memory should be retrieved selectively and packed within a dedicated token budget (`long_term_budget`).
</details>

<details>
<summary><strong>6. What is "forgetting on purpose" in context engineering?</strong></summary>

Intentionally expiring transient facts via TTL, overwriting superseded values, and bounding buffers so stale data never enters the context.
</details>

## References

- [Packer et al. (2023): MemGPT: Towards LLMs as Operating Systems (arXiv:2310.08560)](https://arxiv.org/abs/2310.08560)
- [Park et al. (2023): Generative Agents — Importance, Recency, Relevance Retrieval (arXiv:2304.03442)](https://arxiv.org/abs/2304.03442)
- [LangChain Docs: Memory overview](https://python.langchain.com/docs/concepts/memory/)

## Summary

Effective agent memory separates a small FIFO working buffer from a keyed, TTL-aware long-term store. By superseding changed facts, expiring transient state, and scoring retrieval under a token budget, the agent stays grounded in current truth without bloating the prompt.

---

Previous: [Compaction and Summarisation](../03-compaction-and-summarisation/README.md) · Next: [Tool Results and Long Outputs](../05-tool-results-and-long-outputs/README.md) · Track overview: [Track: Context Engineering](../README.md)
