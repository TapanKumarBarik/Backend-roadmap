# Memory: Short-Term, Long-Term and Retrieved

**Track 24: Context Engineering · Lesson 5 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Separate memory by lifetime, not just storage engine.** Working (short-term) memory holds the current task's bounded buffer; long-term memory persists durable facts across sessions and is selectively retrieved on demand.
> 2. **Writing memory requires a policy.** Dumping every turn into long-term memory pollutes retrieval; write only high-importance facts, preferences, or resolved decisions, and supersede old keys when facts change.
> 3. **Reading memory is scored retrieval under a budget.** Combine importance, recency decay, and query relevance—then pack only what fits the memory token cap.
> 4. **Forgetting on purpose prevents stale contradictions.** Time-to-live (TTL) expiration and key superseding stop an agent from acting on expired tokens or yesterday's database hostname.

> [!key]
> **Good agent memory is as much about what you supersede and forget as what you store: gate writes by importance, bound working memory with FIFO, score long-term retrieval by importance + recency + relevance, and enforce TTLs.**

<!-- play: genai-lc-memory -->

## Why this matters

If an agent remembers nothing between sessions, users have to repeat their environment, preferences, and constraints every time. If an agent remembers *everything* forever without pruning, retrieval fills the context with contradictory facts (`db_host=pg-old.internal` alongside `db_host=pg-new.internal`) and expired ephemeral state (`deploy_token=tmp-991`). Worse, injecting a huge unbudgeted memory dump into every turn crowds out current tool observations and pushes latency up.

This lesson covers:
- **What to remember and for how long**: distinguishing short-term working memory from durable long-term memory.
- **Writing and reading memory**: importance-gated writes, key-superseding updates, and scored retrieval (`importance + recency + query overlap`) under a token budget.
- **Forgetting on purpose**: TTL expiration, superseding stale values, and bounded working buffers.

## How it works

### Two-tier memory lifecycle: write, expire, retrieve

```mermaid
flowchart TD
    E["New Fact / Observation"] --> T{"Tier?"}
    T -- "Working (ephemeral)" --> W["Append to FIFO buffer\n(evict oldest if > limit)"]
    T -- "Long-Term (durable)" --> G{"importance >=\nmin_write_importance?"}
    G -- "No" --> Reject["Reject write (noise)"]
    G -- "Yes" --> S["Upsert by key\n(supersede old value)"]
    S --> TTL["At query time:\nexpire entries past TTL"]
    TTL --> Score["Score = (0.5*importance + 0.5*recency) * overlap"]
    Score --> Pack["Pack top-scored entries\ninto long_term_budget"]
```

### Key superseding vs. append-only vector memory

Why do naive vector-backed memories contradict themselves? Because appending every fact as an immutable chunk leaves both old and new versions in the index:

```mermaid
flowchart LR
    U1["Step 2: db_host=pg-old.internal"] --> A["Append-Only Store:\nBoth old & new chunks exist\n-> Contradiction at query time"]
    U2["Step 6: db_host=pg-new.internal"] --> A
    U1 --> K["Keyed Upsert Store:\nkey='db_host' overwritten\n-> Only pg-new.internal exists"]
    U2 --> K
```

Notice the four rules that keep memory clean:
1. **Write-gating (`min_write_importance`)**: Filter out low-signal chatter (`"user said thanks"`, `importance=0.2`) before it ever enters long-term storage.
2. **Keyed superseding**: Mutable state (`db_host`, `user_timezone`, `primary_region`) is stored by canonical key so updates overwrite old values cleanly instead of creating conflicting chunks.
3. **TTL expiration (`forget_expired`)**: Ephemeral operational facts (`deploy_token`, `canary_pct`) carry a `ttl_steps` (or wall-clock TTL) and are purged automatically once expired.
4. **Scored retrieval under budget**: At query time, rank surviving long-term entries by `(0.5 * importance + 0.5 * recency) * overlap`, where `recency = exp(-0.12 * age)`, and stop packing at `long_term_budget`.

### Hybrid storage architecture: keyed store + vector index

In production, long-term memory rarely lives in a single Python dict or a raw vector database alone. A **hybrid store** gives you both exact key superseding and semantic recall:
- **Key-value / relational table (e.g., Postgres or SQLite)**: Stores `key`, `value`, `importance`, `created_at`, `expires_at`, and `status` (`active` vs. `superseded`). Updating `db_host` atomically marks the old row `superseded` and inserts the new row.
- **Vector index (filtered by `status = 'active'` and `expires_at > now`)**: Enables semantic matching when the user asks *"Where is the billing database hosted?"* even if the exact substring `"db_host"` is absent from the query.
- **External notes (`NOTES.md` / progress files)**: For long-running coding or research agents, writing structured milestone notes outside the context window lets a fresh session resume work without replaying `50` turns of history.

### Tuning retrieval weights and TTL policies

How you balance `importance`, `recency`, and `ttl_steps` determines whether an agent feels sharp or forgetful:
- **Scoring weights (`0.5 * importance + 0.5 * recency`)**: Equal weighting lets critical architecture constraints (`importance = 0.95`) survive across long sessions while still prioritizing recent updates when importance is tied.
- **Decay constant (`exp(-0.12 * age)`)**: At `age = 0`, `recency = 1.00`; at `age = 6`, `recency = 0.49`; at `age = 15`, `recency = 0.17`. Use a smaller constant (e.g., `0.03`) for multi-day project memory and a larger constant (`0.20`) for fast-moving incident debugging.
- **TTL tiers**: Never set `ttl_steps = None` on deployment locks, temporary tokens, or feature-flag percentages; reserve `ttl_steps = None` for durable environment and preference facts.

### Observability: telemetry for memory tiers

Track these four memory health metrics in production:
- **`rejected_write_rate`**: Fraction of candidate writes blocked by `min_write_importance`; ensures conversational filler isn't polluting long-term storage.
- **`superseded_key_count`**: Confirms mutable facts (`db_host`, `region`) are updating in place rather than accumulating conflicting duplicates.
- **`expired_entry_count`**: Verifies transient operational state is actually being purged on schedule.
- **`memory_budget_utilization` (`retrieved_tokens / long_term_budget`)**: Flags when a user's active memory set is outgrowing its allocated prompt budget.

### Memory write-policy decision table

Use this policy matrix to decide where—and for how long—an observation should be stored:

| Observation Example | Tier | `importance` | `ttl_steps` | Action on Duplicate Key |
| :--- | :--- | :--- | :--- | :--- |
| `"user said thanks"` | Rejected | `0.20 < 0.50` | N/A | Dropped by write gate |
| `"last_err=CrashLoopBackOff"` | `working` | `0.80` | FIFO (`limit=2–5`) | Evicted when newer steps arrive |
| `"deploy_token=tmp-991"` | `long_term` | `0.60` | `5` steps (or `1h`) | Purged automatically by `forget_expired` |
| `"db_host=pg-new.internal"` | `long_term` | `0.95` | `None` (durable) | Supersedes `pg-old.internal` in place |
| `"region=eu-west-1"` | `long_term` | `0.90` | `None` (durable) | Retained across sessions |

### Multi-tenant scoping and conflict resolution

In production multi-user agents, memory isolation is both a **correctness** and a **security** requirement:
- **Namespace every key by `(tenant_id, user_id, project_id)`**: Never store `db_host` under a global key—otherwise User A's staging database leaks into User B's session.
- **Separate scope tiers**: Store organization-wide compliance rules at `tenant` scope, personal formatting preferences at `user` scope, and repository-specific hostnames at `project` scope.
- **Conflict resolution policies**:
  - *Last-write-wins (LWW)*: Best for mutable operational state (`db_host`, `window`, `region`).
  - *Explicit confirmation*: When a new low-confidence inference contradicts a high-importance pinned fact, ask the user before overwriting.

### Procedural vs. episodic vs. semantic memory

In agent architectures, long-term memory is often split into three functional categories, each with different update and retrieval rules:
- **Semantic memory (facts & preferences)**: Keyed environment facts (`region=eu-west-1`, `db_host=pg-new.internal`). Updated via keyed upsert; retrieved by relevance + importance.
- **Episodic memory (past incidents & outcomes)**: Timestamped records of what worked or failed (`"2026-12-20: 502 on auth-svc fixed by cert rotation"`). Retrieved by similarity + recency decay.
- **Procedural memory (learned playbooks & rules)**: Stable conventions (*"Always run `pytest -q` before committing"*). Usually stored in `System Prompt` or a project `NOTES.md` / instructions file rather than a decaying vector store.

### Concrete memory decay math across 20 steps

With `recency = math.exp(-0.12 * age)` and `score = (0.5 * importance + 0.5 * recency) * overlap`:
- **At `age = 0` (`importance = 0.90`, `overlap = 1.0`)**: `recency = 1.000`, `score = 0.950`.
- **At `age = 6` (`importance = 0.90`, `overlap = 1.0`)**: `recency = 0.487`, `score = 0.693`.
- **At `age = 20` (`importance = 0.90`, `overlap = 1.0`)**: `recency = 0.091`, `score = 0.495`—still strong enough to beat a low-importance recent note (`importance = 0.30, age = 1 -> score = 0.593` if matched, or `0.119` if unmatched).
- **At `ttl_steps = 5`**: Transient entries are deleted completely at `age >= 5`, regardless of their `importance` score.

### Memory retrieval vs. RAG retrieval: how they differ

Although both use scored retrieval under a token budget, **memory retrieval** and **document RAG** (Lesson 02) solve different problems:
- **Document RAG** queries a largely static corpus (`runbooks`, `docs`) using semantic relevance and MMR diversity—documents rarely supersede one another mid-session.
- **Agent Memory** queries mutable, user- or project-scoped state (`db_host`, `deploy_token`, `last_err`) where **recency**, **key superseding**, and **TTL expiration** matter just as much as semantic similarity.
- **Context order**: Place session-stable long-term memory *before* per-query RAG chunks so memory stays inside the KV-cache prefix whenever it does not change.

### Concrete worked example: `90`-token long-term budget at Step 10

Suppose `MemoryManager` has `working_limit = 2`, `long_term_budget = 90` tokens, and `min_write_importance = 0.5`:
- Step 1: Write `region=eu-west-1` (`long_term`, `importance=0.9`, `TTL=None`, `25` tok), `deploy_token=tmp-991` (`long_term`, `importance=0.6`, `TTL=5`, `25` tok), and `compliance=soc2-strict` (`long_term`, `importance=0.9`, `45` tok).
- Step 2: Write `chitchat="user said thanks"` (`importance=0.2 < 0.5`) — **rejected** by write-gating. Write `db_host=pg-old.internal` (`30` tok).
- Step 6: Write `db_host=pg-new.internal` (`importance=0.95`, `30` tok). Because the key is `db_host`, it **supersedes** `pg-old.internal`—no contradiction remains.
- Steps 7–9: Write three working-memory items (`last_cmd`, `last_err`, `last_fix`). With `working_limit=2`, `last_cmd` is evicted by FIFO, leaving `['last_err=CrashLoopBackOff', 'last_fix=bump memory limit']`.
- Step 10: Query for `{"db", "region"}`. First, `forget_expired(10)` removes `deploy_token` (`10 - 1 = 9 >= TTL 5`). Then `db_host=pg-new.internal` (`score=0.784`, `30` tok) and `region=eu-west-1` (`score=0.620`, `25` tok) are retrieved within the `90`-token budget (`55 / 90` tokens used); `compliance` (`45` tok) does not fit in the remaining `35` tokens and is skipped.

### Memory management strategies: comparison matrix

| Strategy | Latency Impact | KV-Cache Prefix-Hit Impact | Recall & Consistency | Token Cost | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **No memory (stateless)** | Lowest | Highest (no memory block changes) | `0%` cross-session recall | `0` memory tokens | Single-turn tools, stateless APIs |
| **Dump all memory every turn** | High (grows unboundedly) | High if static, but bloats prefill | Low (stale facts & distractors compete) | Unbounded | Anti-pattern (fails past ~20 facts) |
| **Append-only vector memory** | Medium (embedding + DB lookup) | Neutral (retrieved block sits after static prefix) | Medium (high recall, but contradictions persist) | Bounded by `top_k` | Static knowledge bases, not mutable state |
| **Two-tier keyed + scored + TTL** | Low-medium | High (session-stable memory sits before RAG) | Highest (no stale contradictions, fresh state) | Strictly bounded by `long_term_budget` | Long-running assistants, SRE/coding agents |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):**
> A cloud-ops assistant stores every user statement in an append-only vector memory with no key superseding and no TTL, injecting `top_k = 10` memories (`~1,200` tokens) per turn.
> - **Failure symptom:** After migrating a database from `pg-old.internal` to `pg-new.internal` and rotating a temporary `canary_flag=true`, the agent intermittently queries `pg-old.internal` (`18%` of sessions) and refuses normal deploys because it thinks a canary is still active.
> - **Root cause:** Both `db_host=pg-old.internal` and `db_host=pg-new.internal` remain in the vector store with `0.89` vs `0.91` cosine similarity, and `canary_flag=true` from three weeks ago never expired. Meanwhile, `60%` of the `1,200` memory tokens are low-value conversational filler (`"ok thanks"`, `"sounds good"`).
> - **Token math:** Switching to `MemoryManager` with `min_write_importance = 0.5`, canonical key superseding, `ttl_steps` on transient flags, and `long_term_budget = 250` tokens cuts injected memory from `1,200` to `<= 250` tokens per turn (`79.2%` reduction—saving `9,500` tokens over a `10`-turn session) while eliminating `100%` of stale-host contradictions.

## Build it step by step

Run this pure-Python 3 script to implement `MemoryManager` with write-gating (`min_write_importance`), FIFO working memory, key-superseding long-term writes, TTL expiration, recency-weighted retrieval, and edge-case unit tests.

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
    """Two-tier memory manager with write-gating, key superseding, TTL expiry, and scored retrieval."""

    def __init__(
        self,
        working_limit: int = 3,
        long_term_budget: int = 120,
        min_write_importance: float = 0.5,
    ):
        self.working: list[MemoryEntry] = []
        self.long_term: dict[str, MemoryEntry] = {}
        self.working_limit = working_limit
        self.long_term_budget = long_term_budget
        self.min_write_importance = min_write_importance
        self.superseded_count = 0
        self.rejected_writes = 0

    def write(self, entry: MemoryEntry) -> bool:
        if entry.tier == "working":
            self.working.append(entry)
            if len(self.working) > self.working_limit:
                self.working.pop(0)  # FIFO eviction
            return True

        # Long-term write policy: gate out low-signal noise
        if entry.importance < self.min_write_importance:
            self.rejected_writes += 1
            return False

        if entry.key in self.long_term:
            self.superseded_count += 1
        self.long_term[entry.key] = entry
        return True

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


def main() -> None:
    mgr = MemoryManager(working_limit=2, long_term_budget=90, min_write_importance=0.5)
    mgr.write(MemoryEntry("region", "eu-west-1", "long_term", 0.9, 1, None, 25))
    mgr.write(MemoryEntry("deploy_token", "tmp-991", "long_term", 0.6, 1, 5, 25))  # TTL=5
    mgr.write(MemoryEntry("chitchat", "user said thanks", "long_term", 0.2, 2, None, 15))  # rejected
    mgr.write(MemoryEntry("db_host", "pg-old.internal", "long_term", 0.85, 2, None, 30))
    mgr.write(MemoryEntry("db_host", "pg-new.internal", "long_term", 0.95, 6, None, 30))  # supersedes old
    mgr.write(MemoryEntry("compliance", "soc2-strict", "long_term", 0.9, 1, None, 45))  # exceeds remaining 90 budget
    mgr.write(MemoryEntry("last_cmd", "kubectl get pods", "working", 0.4, 7, None, 20))
    mgr.write(MemoryEntry("last_err", "CrashLoopBackOff", "working", 0.8, 8, None, 20))
    mgr.write(MemoryEntry("last_fix", "bump memory limit", "working", 0.8, 9, None, 20))

    expired = mgr.forget_expired(current_step=10)
    retrieved = mgr.retrieve(current_step=10, query_terms={"db", "region"})

    print(f"Expired keys at step 10: {expired}")
    print(f"Rejected low-importance writes: {mgr.rejected_writes} | Superseded keys: {mgr.superseded_count}")
    print(f"Working buffer (limit {mgr.working_limit}): {[m.key + '=' + m.value for m in mgr.working]}")
    print("Retrieved long-term memories within 90-token budget:")
    for m, score in retrieved:
        print(f"  {m.key}={m.value} (score={score:.3f}, tokens={m.tokens})")

    # Unit tests for edge cases
    assert expired == ["deploy_token"]
    assert mgr.rejected_writes == 1 and "chitchat" not in mgr.long_term
    assert mgr.superseded_count == 1 and mgr.long_term["db_host"].value == "pg-new.internal"
    assert len(mgr.working) == 2 and mgr.working[0].key == "last_err"
    assert sum(m.tokens for m, _ in retrieved) <= mgr.long_term_budget
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

**Observed output:**

```text
Expired keys at step 10: ['deploy_token']
Rejected low-importance writes: 1 | Superseded keys: 1
Working buffer (limit 2): ['last_err=CrashLoopBackOff', 'last_fix=bump memory limit']
Retrieved long-term memories within 90-token budget:
  db_host=pg-new.internal (score=0.784, tokens=30)
  region=eu-west-1 (score=0.620, tokens=25)
All assertions passed.
```

### Extending this prototype to production

- **Walkthrough of `MemoryManager`**:
  - `write()` routes `tier == "working"` items into a bounded FIFO list (`working_limit`) and gates `tier == "long_term"` items against `min_write_importance`, tracking `superseded_count` and `rejected_writes`.
  - `forget_expired()` purges any long-term entry where `current_step - created_step >= ttl_steps` before scoring runs.
  - `retrieve()` computes `(0.5 * importance + 0.5 * exp(-0.12 * age)) * overlap` and packs highest-scoring entries until `long_term_budget` is reached.
- **Add semantic similarity to `overlap`**: Replace the substring check (`any(t in m.key ...)`) with embedding cosine similarity combined with exact key match so synonyms still retrieve the right memory.
- **Enforce `max_long_term_entries` eviction**: Beyond TTL expiration, cap total stored entries per user/project (e.g., `1,000` entries) and evict lowest `importance * recency` items so storage never grows unboundedly.
- **Audit memory mutations**: Log every `superseded` and `expired` transition with timestamps so engineers can debug *why* an agent believed a specific fact at step `t`.

## Common mistakes and debugging

1. **Append-only long-term memory without superseding**:
   - *Symptom:* The model flip-flops between `"user prefers dark mode"` and `"user prefers light mode"` or queries an old database hostname.
   - *Root cause:* Storing updates as independent vector chunks leaves both versions in retrieval results.
   - *Fix:* Use canonical keys (`db_host`, `theme`) or `superseded_by` metadata so new writes deactivate or overwrite old entries.

2. **No TTL on transient operational facts**:
   - *Symptom:* Weeks later, the agent still assumes a temporary canary deploy or maintenance lock is active.
   - *Root cause:* Operational state was written into durable long-term memory without an expiration policy.
   - *Fix:* Tag ephemeral facts with explicit `ttl_steps` or wall-clock expiration (`expires_at`) and run `forget_expired` before retrieval.

3. **Writing memory unconditionally on every turn**:
   - *Symptom:* Long-term memory fills with thousands of trivial entries (`"user said thanks"`), degrading retrieval precision.
   - *Root cause:* Missing write-gating (`min_write_importance`) or writing every raw message instead of extracted facts.
   - *Fix:* Gate writes on `importance >= min_write_importance` (or require an explicit `save_memory` tool call).

4. **Injecting long-term memory *before* the static system prompt**:
   - *Symptom:* Whenever a memory entry updates or expires, the entire system prompt and tool schema prefix cache is invalidated.
   - *Root cause:* Placing dynamic/session-mutable memory at token `0`.
   - *Fix:* Keep `System Prompt` and `Tool Schemas` first (Lesson 00), followed by `Long-Term Memory`.

5. **Returning `0` memories when `query_terms` don't match literally**:
   - *Symptom:* Critical global constraints (like `region=eu-west-1`) disappear whenever the user's question doesn't contain the word `"region"`.
   - *Root cause:* Hard-filtering by keyword overlap instead of using a soft multiplier (`overlap = 0.2` when unmatched) or pinning high-importance invariants.
   - *Fix:* Use soft query-overlap weighting so high-importance, recent memories can still surface when relevant, or pin session invariants separately.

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

3. **What is the difference between working memory and compacted conversation history?**
   <details>
   <summary>Model Answer</summary>

   Compacted conversation history preserves *what was said* (summarised turns + recent verbatim dialogue), whereas working memory holds *structured scratchpad state* for the active task (last command, last error, current hypothesis) in a small bounded buffer.
   </details>

4. **How do you decide whether a fact belongs in working memory vs. long-term memory?**
   <details>
   <summary>Model Answer</summary>

   Ask: *"Will this fact still be true and useful in a brand-new session next week?"* Ephemeral debugging state (`last_err=CrashLoopBackOff`) belongs in working memory (or short-TTL memory). Durable preferences, architecture facts, and recurring constraints (`region=eu-west-1`) belong in long-term memory.
   </details>

5. **How does memory retrieval affect KV-cache prefix hits in a multi-turn session?**
   <details>
   <summary>Model Answer</summary>

   If you re-query and reorder `long_term_memory` on every turn, the memory block mutates every turn and breaks prefix caching for everything after it. A common optimization is to load session-relevant long-term memory once at session start (keeping it session-stable, `volatility = 1`), and only refresh it when a new memory write occurs or a sub-task changes.
   </details>

6. **What happens when long-term memory grows to 100,000 entries per user?**
   <details>
   <summary>Model Answer</summary>

   In-memory dictionary scans won't scale; you combine a vector/hybrid index (to fetch top-`N` candidates by semantic similarity) with keyed metadata filtering (`active=True`, `expires_at > now`), then apply the `(importance, recency, relevance)` reranker and `long_term_budget` packer on those `N` candidates.
   </details>

7. **Why should an agent's memory write path be separated from its read path?**
   <details>
   <summary>Model Answer</summary>

   Separating writes from reads lets you validate, deduplicate, supersede, and importance-gate facts asynchronously or via dedicated tool calls without slowing down the hot-path prompt assembly—and ensures stale or low-importance noise never enters the index in the first place.
   </details>

### Production checklist for memory tiers

- Enforce `min_write_importance` on every long-term write so conversational filler never enters the index.
- Namespace every memory record by `(tenant_id, user_id, project_id)` to prevent cross-tenant or cross-project leaks.
- Model mutable state with canonical keys (`db_host`, `primary_region`) so updates overwrite old values instead of creating contradictions.
- Require explicit `ttl_steps` (or wall-clock `expires_at`) on all transient operational flags, canary states, and temporary tokens.
- Bound both `working_limit` (`2–5` items) and `long_term_budget` (`150–400` tokens) so memory never crowds out active tool observations.
- Log `rejected_writes`, `superseded_count`, and `expired` purges to verify memory hygiene over time.

### Edge cases in `MemoryManager`

- **Clock / step resets across sessions**: When persisting long-term memory across sessions, store `created_at` as a UTC Unix timestamp rather than an in-memory `created_step` integer, so `age` and `TTL` remain accurate after restarts.
- **Zero-overlap fallback (`0.2` multiplier)**: Even if a query doesn't literally mention `"region"`, high-importance memories (`importance >= 0.9`) still receive a non-zero score (`0.2 * (0.45 + 0.5*recency)`) and can surface when budget allows.
- **Working buffer overflow**: `working_limit` (`2–5`) guarantees immediate scratchpad state stays constant-size regardless of how many tool calls run.
- **Exact budget tie-breaking**: When two memories have identical scores, sort deterministically by `(score_desc, created_step_desc, key)` so prompt assembly remains reproducible.
- **Empty memory store**: `retrieve()` returns `[]` cleanly without errors on brand-new sessions.

### Summary of memory invariants

- **Write-gating**: Reject low-importance chatter (`importance < min_write_importance`) before it pollutes long-term storage.
- **Key superseding**: Overwrite mutable keys in place so contradictory facts never coexist.
- **TTL expiration**: Purge transient operational state automatically via `forget_expired`.
- **Bounded buffers**: Cap both `working_limit` (FIFO) and `long_term_budget` (scored packing).
- **Tenant isolation**: Prefix every key with `(tenant_id, user_id, project_id)` so operational facts never cross user boundaries.
- **Soft fallback**: Keep a small `0.2` overlap multiplier so critical high-importance invariants can still surface when budget permits.
- **Audit trail**: Log `superseded` and `expired` transitions so engineers can trace why a fact changed at step `t`.
- **Hybrid index**: Combine keyed metadata filtering (`active=True`) with semantic vector search when memory scales past `1,000` entries.

> [!cheatsheet] Memory Tiers — Quick Reference
> - **Working memory:** Bounded FIFO buffer (`2–5` items) for immediate scratchpad state.
> - **Long-term memory:** Keyed/indexed store with `min_write_importance`, `created_at`, and optional `TTL`.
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

Effective agent memory separates a small FIFO working buffer from a write-gated, keyed, TTL-aware long-term store. By superseding changed facts, expiring transient state, and scoring retrieval under a token budget, the agent stays grounded in current truth without bloating the prompt.

---

Previous: [Compaction and Summarisation](../03-compaction-and-summarisation/README.md) · Next: [Tool Results and Long Outputs](../05-tool-results-and-long-outputs/README.md) · Track overview: [Track: Context Engineering](../README.md)
