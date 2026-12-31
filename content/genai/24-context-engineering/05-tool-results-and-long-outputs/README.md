# Tool Results and Long Outputs

**Track 24: Context Engineering · Lesson 6 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Raw tool outputs are the #1 cause of sudden context blowup.** A single `query_logs`, `SELECT *`, or `cat` call can return `3,000–20,000` tokens and get re-sent on every subsequent step of the agent loop.
> 2. **Trim and filter before the observation enters history.** Extract error lines, schema headers, or summary stats in host code rather than pasting raw payloads into the message list.
> 3. **Use pointers instead of payloads.** Save the full output to an external store (`artifact://query_logs/005`) and inject a compact `~100`-token preview + pointer so the agent can drill down only if needed.
> 4. **Keep the model on task over many steps.** Small, clean observations prevent attention dilution and keep quadratic multi-step token costs flat.

> [!key]
> **Never let an unthrottled tool payload enter the message history: store the full artifact externally, inject a bounded preview with an `artifact://` pointer, and expose targeted drill-down tools.**

<!-- play: genai-context-cut -->

## Why this matters

In a multi-step agent loop, every observation added at step `t` is re-sent in the prompt at steps `t+1, t+2, ..., k`. If `query_logs` returns `250` lines (`~3,361` tokens) of mostly `INFO status=200` noise on each of 5 steps, your cumulative billed input tokens explode to `56,415` tokens—and the 3 `ERROR`/`FATAL` lines that actually matter are buried inside 1,200 lines of `200 OK` clutter.

Worse still, prompt instructions like *"keep tool outputs short"* cannot stop a database query or shell command from returning `15,000` tokens—the tool runs in host code, not inside the model. The **host runtime** must enforce the token cap before appending the tool result to `messages`.

This lesson covers:
- **Trimming tool output before it enters the context**: enforcing an `inline_token_cap` in the host runtime.
- **Pointers instead of payloads**: offloading full outputs to an artifact store and returning a structured preview (`Head`, `Key matches`, `Tail`, `artifact://...`).
- **Lossless drill-down**: pairing offloading with `read_artifact` and `grep_artifact` tools so the model can inspect omitted lines on demand.
- **Keeping the model on task over many steps**: why bounded observations preserve both budget and reasoning focus.

## How it works

### Host-side tool output offloading

```mermaid
flowchart TD
    T["Tool executes in host\n(e.g. 250 log lines, 3,361 tokens)"] --> C{"tokens <= inline_token_cap\n(120)?"}
    C -- "Yes" --> Inline["Return raw output to context"]
    C -- "No" --> Store["Save full output to artifact store\n(artifact://query_logs/005)"]
    Store --> Preview["Build compact preview (~99 tokens):\nHead + ERROR/FATAL matches + Tail + pointer"]
    Preview --> Ctx["Append preview to message history"]
```

### Targeted drill-down with `read_artifact` and `grep_artifact`

Offloading is **not** blind truncation—the full output is preserved in the artifact store. When the preview alone isn't enough (for example, the model needs the 10 lines surrounding an `ERROR`), it calls a lightweight drill-down tool:

```mermaid
flowchart LR
    P["Context has compact preview:\n[OFFLOADED artifact://query_logs/005]"] --> D{"Need context\naround error?"}
    D -- "No (preview has root cause)" --> Next["Proceed to fix"]
    D -- "Yes" --> Call["Model calls grep_artifact(\n'artifact://query_logs/005', 'TLS handshake')"]
    Call --> Line["Returns exact line 120\n(~25 tokens instead of 3,361)"]
```

Notice why `Head + Key matches + Tail + pointer` works across tool types:
- **Logs / test runners**: `ERROR`/`FATAL`/`FAIL` lines + `Tail` (exit code and summary) surface the root cause immediately.
- **SQL / CSV results**: `Head` (column headers) + row count + first 3 rows + `artifact://` pointer let the model verify the schema without dumping 5,000 rows.
- **Large JSON / API responses**: Top-level keys + array lengths + `artifact://` pointer prevent minified JSON from exhausting the window.

### Artifact lifecycle, TTL, and security boundaries

Storing tool outputs outside the prompt introduces two operational responsibilities in production:
1. **Artifact TTL and garbage collection**: Tool artifacts (`artifact://query_logs/005`) can hold megabytes of logs or SQL rows. Scope artifacts to a `session_id` and expire them when the session closes (or after `24h`) so disk/object storage stays bounded.
2. **Access control and secret redaction**: Never allow `read_artifact` to accept arbitrary filesystem paths (path traversal); map opaque IDs (`artifact://tool/005`) in host memory or a sandboxed session directory, and redact secrets (`Authorization: Bearer ...`, API keys) *before* storing or previewing.

### Sizing `inline_token_cap` and drill-down limits

Setting the right thresholds prevents both context bloat and unnecessary extra tool calls:
- **`inline_token_cap` (`120–300` tokens)**: Small enough that `5–10` tool calls in a session stay under `1,500–3,000` tokens total, yet large enough that short status checks (`kubectl get pods` with `3` pods, `git status`) pass through inline without offloading overhead.
- **`read_artifact` window (`max_lines = 40–60`)**: Bounds each drill-down call to `~400–600` tokens so inspecting an offloaded log never re-triggers overflow.
- **`grep_artifact` cap (`max_hits = 5–10`)**: Prevents a broad pattern like `"2026-12-30"` from returning all `250` lines through the back door.

### Observability: telemetry for tool offloading

Monitor these four metrics in your agent harness:
- **`offload_rate` (`offloaded_calls / total_tool_calls`)**: Identifies which tools (`query_logs`, `run_sql`, `read_file`) produce oversized payloads most often.
- **`bytes_and_tokens_saved`**: Difference between `raw_tokens` and `preview_tokens` multiplied by remaining turns—directly quantifies cost savings.
- **`drill_down_rate` (`(read_artifact + grep_artifact calls) / offloaded_calls`)**: A very low rate (`<5%`) means your previews are self-sufficient; a very high rate (`>80%`) means your preview extractor is missing key signal lines.
- **`drill_down_loop_count`**: Alerts if the model calls `read_artifact` on the same ID `3+` times in a row.

### Format-specific preview templates (Logs, SQL, JSON)

A generic line-slicer works well for logs, but different tools carry signal in different places. Tailor the preview extractor by tool output type:

| Tool Output Type | What to Keep in Preview (`<= 120` tok) | What to Offload to `artifact://` |
| :--- | :--- | :--- |
| **Application / CI logs** | `Head` (1 line) + up to `3` `ERROR`/`FATAL`/`FAIL` lines + `Tail` (exit summary) | All `INFO`/`DEBUG` lines and verbose setup warnings |
| **SQL / CSV query results** | Column header + total row count + first `3` rows | Rows `4..N` (inspectable via `read_artifact`) |
| **Large JSON API responses** | Top-level keys + array lengths + error/status fields | Deeply nested arrays and repetitive metadata objects |
| **File reads / diffs** | File path + line count + changed hunk headers | Unchanged surrounding context lines |

### Turn-age clearing and paginated tool outputs

Offloading is Step 1; **turn-age clearing** is Step 2 for long sessions:
- **Clearing old previews**: On Step 6, a `99`-token preview from Step 1 is rarely needed verbatim. Replacing previews older than `3–5` turns with a `15`-token marker (`[Cleared artifact://query_logs/001 — call read_artifact if needed]`) saves another `85%` of historical tool tokens while keeping the pointer intact.
- **Paginated & streaming tools**: For tools that inherently return unbounded streams (`tail -f`, `git log`, `SELECT *`), enforce `LIMIT` / `--max-count` at the tool-parameter level *and* wrap the return value in `ToolOutputProcessor` as defense in depth.
- **Binary / image outputs**: Never base64-encode large images or PDFs into text tool results; store them as artifacts and pass only metadata (`width`, `height`, `mime_type`, `artifact://`) unless the model explicitly needs vision inspection.

### Defense in depth: tool-side vs. host-side limits

Relying on a single layer to control tool output size is fragile. Combine **tool-side** and **host-side** controls:
- **Tool-side parameter defaults**: Give tools sensible defaults (`limit=50`, `tail_lines=100`, `fields=["id", "status", "error"]`) so well-behaved calls return compact data natively.
- **Host-side `inline_token_cap` (`ToolOutputProcessor`)**: Acts as an unbypassable circuit breaker when a query ignores `limit`, a stack trace explodes, or a log file is unexpectedly huge.
- **Prompt guidance**: Tell the model in `System Prompt` that `[OFFLOADED artifact://...]` previews can be inspected with `read_artifact` and `grep_artifact`—so it never guesses omitted lines.

### Quadratic cost of unthrottled tool outputs

Why does one oversized tool output hurt so much more in an agent loop than in a single-turn call? Consider a `k`-step loop where step `1` returns `T` tokens of raw logs:
- Over `k` steps, that single output is re-sent `k` times, costing $k \cdot T$ input tokens.
- If *every* step returns `T` tokens of raw logs, cumulative input tokens grow quadratically:
  $$\text{Cumulative tool tokens} = T \cdot \frac{k(k + 1)}{2}$$
- For `T = 3,361` and `k = 5`, that is `3,361 * 15 = 50,415` tokens (plus `5 * 1,200 = 6,000` base prompt tokens = `56,415`). Capping `T` at `99` tokens cuts `50,415` down to `99 * 15 = 1,485` tokens!

### Designing model-friendly tool previews

A good offloaded preview does two jobs at once: it **saves tokens** and **guides the model's next decision**. Follow these three formatting rules:
- **Always state the scale**: Include total line count and approximate token count (`250 lines, ~3,361 tokens`) so the model knows whether a `read_artifact` slice is worth calling.
- **Highlight anomalies first**: Surface `ERROR`, `FATAL`, `Exception`, or non-200 status lines in `Key matches` even if they occurred on line `120` of `250`.
- **Preserve the exit tail**: Always include the final line(s) (`Tail`), because test runners, compilers, and CLIs print their exit summary at the very end.

### Concrete worked example: 5-step log debugging run

Compare a 5-step agent run (`base_prompt = 1,200` tokens) where each step calls `query_logs` returning a `250`-line log (`3,361` tokens):
- **Raw inline (`inline_token_cap = None`)**:
  - Step 1 prompt: `1,200 + 3,361 = 4,561` tokens
  - Step 5 prompt: `1,200 + 5 * 3,361 = 18,005` tokens
  - **5-step cumulative input:** `56,415` tokens
- **Pointer offloading (`inline_token_cap = 120`)**:
  - Each `3,361`-token log is saved to `artifact://query_logs/001..005` and replaced by a `99`-token preview containing the first line, the 3 `ERROR`/`FATAL` lines, and the last line.
  - Step 5 prompt: `1,200 + 5 * 99 = 1,695` tokens
  - **5-step cumulative input:** `7,485` tokens (**`86.7%` reduction!**)

All three diagnostic lines (`TLS handshake failed`, `502 Bad Gateway`, `FATAL healthcheck failed`) remain visible in the context, while the `247` `INFO` lines stay in external storage—and if the model runs `grep_artifact("artifact://query_logs/005", "TLS handshake")`, it gets exact line `120` in `~25` tokens.

### Tool-output handling strategies: comparison matrix

| Strategy | Latency Impact | KV-Cache Prefix-Hit Impact | Diagnostic Recall | Token Cost (5-Step Run) | Failure Mode |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Raw inline (no cap)** | Spikes rapidly per step | Prefix grows huge; slower prefill | Drops due to `INFO` clutter | `56,415` tokens (quadratic) | Context overflow by Step 3–5 |
| **Naive head slice (`[:1000]`)** | Low & bounded | High (small history) | Poor (misses tail stack traces) | Low | Hides `FATAL` errors at bottom of logs |
| **LLM-summarised tool output** | High (+1 LLM call per tool!) | Neutral | Medium (may paraphrase exact error codes) | Medium + extra summary call | Slow and expensive |
| **Host offload + structured preview + `grep`/`read`** | Lowest (pure host string ops) | High (tiny append-only history) | Highest (`ERROR`s surfaced + lossless store) | `7,485` tokens (`86.7%` saved) | Requires adding `read`/`grep_artifact` tools |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):**
> A CI-debugging agent has access to `run_pytest` and `read_file`. On a failing PR, `run_pytest` outputs `420` lines (`~5,400` tokens) of test setup warnings followed by `2` assertion failures at the bottom.
> - **Failure symptom:** The agent hits its `16,384`-token budget after `3` edit-test cycles, and on Step 2 it misses the assertion failure because a naive `raw_output[:1500]` slice kept only the setup warnings.
> - **Root cause:** Head-only truncation discards the tail of test output where `pytest` prints the `FAILURES` summary, while re-sending `5,400` tokens on every step burns `16,200` tokens by Step 3.
> - **Token math:** Replacing raw output with a `110`-token `artifact://run_pytest/001` preview (`Head` + `FAILED`/`AssertionError` lines + `Tail` summary) reduces `3` cycles from `5,400 + 10,800 + 16,200 = 32,400` tool-history tokens down to `110 + 220 + 330 = 660` tokens (`98.0%` reduction), while surfacing both assertion failures on Step 1.

## Build it step by step

Run this pure-Python 3 script to build `ToolOutputProcessor` with `inline_token_cap`, `read_artifact`, and `grep_artifact` drill-down methods, compare 5-step cumulative token costs, and run edge-case unit tests (empty output, small inline output, unknown artifact ID, and line-accurate `grep`/`read`).

```python
from dataclasses import dataclass


@dataclass
class ToolArtifact:
    artifact_id: str
    tool_name: str
    full_text: str
    lines: list[str]
    tokens: int


class ToolOutputProcessor:
    """Offloads oversized tool payloads to an artifact store and exposes targeted drill-down tools."""

    def __init__(self, inline_token_cap: int = 120):
        self.inline_token_cap = inline_token_cap
        self.store: dict[str, ToolArtifact] = {}
        self._counter = 0

    def process(self, tool_name: str, raw_output: str) -> tuple[str, int, bool]:
        if not raw_output:
            return "", 1, False
        raw_tokens = max(1, len(raw_output) // 4)
        if raw_tokens <= self.inline_token_cap:
            return raw_output, raw_tokens, False

        self._counter += 1
        art_id = f"artifact://{tool_name}/{self._counter:03d}"
        lines = raw_output.splitlines()
        self.store[art_id] = ToolArtifact(art_id, tool_name, raw_output, lines, raw_tokens)

        errors = [ln for ln in lines if "ERROR" in ln or "FATAL" in ln][:3]
        preview = (
            f"[OFFLOADED {art_id} | {len(lines)} lines, ~{raw_tokens} tokens]\n"
            f"Head: {lines[0][:70] if lines else ''}\n"
            f"Key matches ({len(errors)}): " + " | ".join(e[:60] for e in errors) + "\n"
            f"Tail: {lines[-1][:70] if lines else ''}"
        )
        preview_tokens = max(1, len(preview) // 4)
        return preview, preview_tokens, True

    def read_artifact(self, artifact_id: str, start_line: int = 0, end_line: int = 20) -> str:
        art = self.store.get(artifact_id)
        if art is None:
            return f"[ERROR: unknown artifact {artifact_id}]"
        sliced = art.lines[max(0, start_line):min(len(art.lines), end_line)]
        return "\n".join(f"{start_line + i}: {ln}" for i, ln in enumerate(sliced))

    def grep_artifact(self, artifact_id: str, pattern: str, max_hits: int = 5) -> str:
        art = self.store.get(artifact_id)
        if art is None:
            return f"[ERROR: unknown artifact {artifact_id}]"
        hits = [f"{i}: {ln}" for i, ln in enumerate(art.lines) if pattern in ln][:max_hits]
        return "\n".join(hits) if hits else f"[NO MATCHES for '{pattern}' in {artifact_id}]"


def main() -> None:
    sample_log_lines = [f"2026-12-30T10:00:{i:02d}Z INFO request_id={1000+i} status=200" for i in range(247)]
    sample_log_lines.insert(120, "2026-12-30T10:02:00Z ERROR auth-svc: TLS handshake failed (cert expired)")
    sample_log_lines.insert(180, "2026-12-30T10:03:00Z ERROR gateway: 502 Bad Gateway upstream=auth-svc")
    sample_log_lines.append("2026-12-30T10:04:10Z FATAL healthcheck failed 3 consecutive times")
    raw_log = "\n".join(sample_log_lines)

    proc = ToolOutputProcessor(inline_token_cap=120)
    base_prompt_tokens = 1200
    raw_step_total = 0
    trimmed_step_total = 0
    raw_history_tok = 0
    trimmed_history_tok = 0

    for step in range(1, 6):
        raw_tok = max(1, len(raw_log) // 4)
        preview, trim_tok, offloaded = proc.process("query_logs", raw_log)
        assert offloaded is True
        raw_history_tok += raw_tok
        trimmed_history_tok += trim_tok
        raw_step_total += base_prompt_tokens + raw_history_tok
        trimmed_step_total += base_prompt_tokens + trimmed_history_tok

    # Simulate one targeted drill-down grep on artifact://query_logs/005
    grep_res = proc.grep_artifact("artifact://query_logs/005", "TLS handshake")
    print(f"Single tool output: raw={len(raw_log)//4} tokens -> pointer preview={trim_tok} tokens")
    print(f"5-step cumulative input tokens (raw):     {raw_step_total:,}")
    print(f"5-step cumulative input tokens (trimmed): {trimmed_step_total:,}")
    print(f"Token reduction: {(1 - trimmed_step_total / raw_step_total):.1%}")
    print(f"Targeted grep_artifact result:\n  {grep_res}")

    # Unit tests for edge cases
    empty_txt, empty_tok, empty_off = proc.process("empty_tool", "")
    assert empty_txt == "" and empty_tok == 1 and empty_off is False

    small_txt, small_tok, small_off = proc.process("health", "status=200 OK")
    assert small_txt == "status=200 OK" and small_off is False and small_tok <= 120

    assert "unknown artifact" in proc.read_artifact("artifact://missing/999")
    assert "120:" in grep_res
    slice_res = proc.read_artifact("artifact://query_logs/005", 120, 122)
    assert "TLS handshake failed" in slice_res
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

**Observed output:**

```text
Single tool output: raw=3361 tokens -> pointer preview=99 tokens
5-step cumulative input tokens (raw):     56,415
5-step cumulative input tokens (trimmed): 7,485
Token reduction: 86.7%
Targeted grep_artifact result:
  120: 2026-12-30T10:02:00Z ERROR auth-svc: TLS handshake failed (cert expired)
All assertions passed.
```

### Extending this prototype to production

- **Walkthrough of `ToolOutputProcessor`**:
  - `process()` checks empty/small outputs first (`raw_tokens <= inline_token_cap`) and returns them verbatim with `offloaded = False`.
  - Oversized payloads are stored in `self.store` under a deterministic `artifact://tool_name/NNN` ID and replaced by a bounded `Head + Key matches + Tail` preview.
  - `read_artifact()` and `grep_artifact()` give the model safe, line-numbered drill-down access to any stored artifact without exposing raw filesystem paths.
- **Plug in format-specific summarizers**: Route log outputs through an `ERROR`/`FATAL` extractor, SQL/CSV outputs through a schema + `3`-row sample formatter, and HTML/API responses through a key-structure summary.
- **Cap `read_artifact` and `grep_artifact` return sizes**: Enforce `max_lines <= 50` and `max_chars <= 2,000` inside both drill-down tools so a model asking for lines `0–10000` cannot re-bloat the context.
- **Pair with turn-age clearing**: After `3–5` turns, collapse older `99`-token previews down to a single line (`[Cleared artifact://query_logs/001 — call read_artifact if needed]`) to keep long sessions lean.

## Common mistakes and debugging

1. **Blindly slicing `raw_output[:1000]`**:
   - *Symptom:* The agent cannot diagnose failed builds or unit tests even when the error was printed.
   - *Root cause:* Naive head slicing discards stack traces, assertion errors, and `FATAL` summaries that appear at the *bottom* of outputs.
   - *Fix:* Always extract `Head` + `Key matches` (`ERROR`/`FATAL`/`FAIL`) + `Tail` + `artifact://` pointer.

2. **Offloading without providing a read-back tool**:
   - *Symptom:* The model sees `artifact://query_logs/005` and either hallucinates the missing lines or gives up.
   - *Root cause:* Saving the artifact externally without exposing `read_artifact(id, start, end)` or `grep_artifact(id, pattern)`.
   - *Fix:* Pair every offloader with targeted `read_artifact` and `grep_artifact` tools in the session's static tool catalog.

3. **Letting raw tool errors loop forever**:
   - *Symptom:* A failing command returns a 500-line stack trace, and the model retries the same call 4 times in a row.
   - *Root cause:* Unbounded retry loops multiply unthrottled tool outputs across turns.
   - *Fix:* Offload the stack trace, cap consecutive identical tool calls in the harness, and surface a concise error hint.

4. **Using a single huge `inline_token_cap` (e.g., `8,000` tokens) on a `32K` model**:
   - *Symptom:* Four `6,000`-token SQL dumps slip under the cap and overflow the `32K` window anyway.
   - *Root cause:* Setting `inline_token_cap` per call without considering cumulative multi-step growth (`4 * 6,000 = 24,000` tokens).
   - *Fix:* Keep `inline_token_cap` small (`120–400` tokens) and also clear/replace older tool results with one-line markers after `3–5` turns.

5. **Crashing on single-line minified JSON payloads**:
   - *Symptom:* `raw_output.splitlines()` returns `1` line of `40,000` characters, and `Key matches` is empty.
   - *Root cause:* Minified JSON or single-line blobs have no newlines, so line-based `Head`/`Tail` without character slicing leaks huge lines.
   - *Fix:* Always slice individual preview lines (`lines[0][:70]`, `e[:60]`) and pretty-print or summarize JSON keys before building the preview.

## Interview practice

1. **Why is offloading a 3,000-token tool output to an `artifact://` pointer much more impactful in an agent loop than in a single-turn call?**
   <details>
   <summary>Model Answer</summary>

   In a stateless agent loop, every message in history is re-sent on all subsequent steps. A `3,000`-token payload at step 1 of a 10-step run costs `10 * 3,000 = 30,000` input tokens, not `3,000`, and dilutes attention on every turn.
   </details>

2. **What should a good offloaded tool preview contain?**
   <details>
   <summary>Model Answer</summary>

   The `artifact://` ID and total size/line count, the head (schema/header), key signal lines (e.g., `ERROR`/`FATAL` matches or row counts), and the tail (final status/exit summary), paired with `read_artifact` and `grep_artifact` tools for targeted drill-down.
   </details>

3. **How do you prevent `read_artifact` itself from causing another context blowup?**
   <details>
   <summary>Model Answer</summary>

   Enforce a strict `max_lines` or `max_tokens` cap on `read_artifact` (e.g., at most `50` lines per call) and `max_hits` on `grep_artifact` (e.g., `5–10` matching lines), so drill-down reads stay bounded.
   </details>

4. **Why should `inline_token_cap` be enforced in the host runtime rather than via a system prompt rule?**
   <details>
   <summary>Model Answer</summary>

   The model does not execute tools or control how many rows a SQL query or log search returns—the host runtime receives the raw stdout/JSON. Enforcing the cap in host code is deterministic and `100%` reliable.
   </details>

5. **What is "clearing old tool results", and how does it complement offloading?**
   <details>
   <summary>Model Answer</summary>

   Even a `100`-token preview becomes dead weight 5 turns later. Clearing old tool results replaces tool observations older than `N` turns with a one-line marker (keeping the `artifact://` pointer), reclaiming tokens while keeping the transcript coherent.
   </details>

6. **How would you adapt `ToolOutputProcessor` for structured SQL query results instead of text logs?**
   <details>
   <summary>Model Answer</summary>

   Save the full CSV/JSON result as `artifact://sql_query/001`, and format the preview with column names, total row count, the first `3–5` sample rows, and basic summary stats (e.g., min/max/null counts), rather than grepping for `"ERROR"`.
   </details>

7. **Why must `read_artifact` use opaque session-scoped IDs instead of raw file paths?**
   <details>
   <summary>Model Answer</summary>

   If a prompt-injected tool output or confused model passes `../../etc/passwd` or another tenant's file path, a raw-path reader becomes a security vulnerability. Opaque, session-scoped IDs (`artifact://query_logs/005`) looked up in a per-session registry prevent path traversal and cross-tenant data leaks.
   </details>

### Production checklist for tool offloading

- Enforce `inline_token_cap` (`120–300` tokens) in host code before appending any tool observation to `messages`.
- Tailor preview extractors by format (logs: `Head + ERROR/FATAL + Tail`; SQL: `columns + row_count + 3 rows`).
- Always pair offloading with `read_artifact` and `grep_artifact` tools (capped at `<= 50` lines / `<= 10` hits per call).
- Collapse offloaded previews older than `3–5` turns into 1-line markers while keeping the `artifact://` pointer.
- Use opaque, session-scoped `artifact://` IDs and redact secrets before persisting or previewing payloads.
- Set a session TTL on the artifact store so megabytes of offloaded logs are garbage-collected automatically.

### Edge cases in `ToolOutputProcessor`

- **Empty or whitespace-only tool output**: Handled cleanly by returning `("", 1, False)` without indexing `lines[0]` or `lines[-1]` on an empty list.
- **No `ERROR` or `FATAL` lines in a `500`-line log**: `Key matches (0)` is emitted alongside `Head` and `Tail`, and the model can use `grep_artifact` with a domain-specific keyword (e.g., `"timeout"`, `"502"`).
- **Unknown or expired `artifact_id`**: `read_artifact` and `grep_artifact` return a structured `[ERROR: unknown artifact ...]` message instead of raising an unhandled exception that crashes the agent loop.
- **Out-of-bounds line slices in `read_artifact`**: `start_line` and `end_line` are clamped to `[0, len(art.lines)]` so requests past EOF return the valid tail without crashing.
- **Multiple calls to the same tool**: Each offloaded call gets a unique monotonic ID (`001`, `002`, ..., `005`) so earlier artifacts are never overwritten.

### Summary of tool-offloading invariants

- **Host-enforced cap**: `inline_token_cap` runs in host code, never relying on prompt instructions alone.
- **Lossless external store**: Full outputs remain intact in `artifact://` storage for targeted `read_artifact` / `grep_artifact` calls.
- **Bounded drill-down**: Both `read_artifact` and `grep_artifact` enforce strict line/hit caps so drill-downs cannot re-bloat the window.
- **Turn-age clearing**: Stale previews older than `3–5` turns collapse to 1-line markers while retaining their `artifact://` IDs.
- **Secret redaction**: Strip bearer tokens, API keys, and credentials before persisting artifacts or emitting previews.
- **Tool-level defaults**: Pair host-side `inline_token_cap` with sensible tool parameter limits (`limit=50`, `tail_lines=100`) for defense in depth.
- **Format awareness**: Extract `Head + Key matches + Tail` for logs, `columns + row_count + sample` for SQL, and top-level keys for large JSON.
- **Telemetry**: Track `offload_rate`, `bytes_and_tokens_saved`, and `drill_down_rate` to tune preview extractors.
- **Loop guard**: Alert if the model calls `read_artifact` on the same `artifact_id` more than `3` times consecutively.
- **Deterministic IDs**: Generate monotonic session-scoped IDs (`artifact://tool/001`) so previews remain easy to audit and cite.
- **Line-level truncation**: Slice individual preview lines (`[:70]`) so minified single-line JSON blobs cannot bypass `inline_token_cap`.
- **Session GC**: Expire stored artifacts when the session closes or after a fixed TTL (`24h`) to keep disk/memory usage bounded.
- **Clean error messages**: Return structured `[ERROR: unknown artifact ...]` strings on invalid IDs instead of crashing the agent loop.
- **KV-cache stability**: Keeping tool results compact prevents premature compaction, preserving the prompt's cached prefix for more turns.

> [!cheatsheet] Tool Results & Long Outputs — Quick Reference
> - **Hard cap:** Enforce `inline_token_cap` in the host tool runner, not via prompt instructions.
> - **Pointer format:** `[OFFLOADED artifact://tool/id | N lines, ~M tokens]` + Head + Key matches + Tail.
> - **Drill-down:** Pair offloading with `read_artifact(id, start_line, end_line)` and `grep_artifact(id, pattern)`.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Tool Results & Long Outputs Quiz](/practice/quiz/genai-24-05-tool-results-and-long-outputs/).

<details>
<summary><strong>1. Why does naive `raw_output[:500]` truncation often hide the root cause of a failed command?</strong></summary>

Build logs, test suites, and stack traces usually print the actual error and exit summary at the tail, not the first 500 characters.
</details>

<details>
<summary><strong>2. In the 5-step simulation, by what percentage did pointer offloading reduce cumulative input tokens?</strong></summary>

`86.7%` (from `56,415` down to `7,485` tokens).
</details>

<details>
<summary><strong>3. Where should `inline_token_cap` be enforced?</strong></summary>

In the host program's tool-execution wrapper before appending the observation to the message list.
</details>

<details>
<summary><strong>4. What companion tool makes pointer offloading lossless when the model needs more detail?</strong></summary>

A targeted reader tool such as `read_artifact(artifact_id, start_line, end_line)` or `grep_artifact(artifact_id, pattern)`.
</details>

<details>
<summary><strong>5. True or False: Offloading a 3,361-token log to a 99-token preview saved 3,262 tokens only once on Step 1.</strong></summary>

False. Because the history is re-sent on every subsequent step, it saved `3,262` tokens on Step 1, Step 2, Step 3, Step 4, and Step 5.
</details>

<details>
<summary><strong>6. Besides token cost, how does trimming noisy `INFO` lines help the model?</strong></summary>

It raises the signal-to-noise ratio in the context window, keeping attention focused on the `ERROR`/`FATAL` lines and the active goal.
</details>

## References

- [Anthropic Engineering: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [OpenAI Docs: Function calling best practices](https://platform.openai.com/docs/guides/function-calling)

## Summary

Unbounded tool outputs multiply across every turn of an agent loop. Enforcing an `inline_token_cap` in the host runtime—storing full payloads externally, injecting a compact `Head + Key matches + Tail + artifact://` preview, and exposing `read_artifact`/`grep_artifact`—slashes token cost while keeping the model focused on task-critical signals.

---

Previous: [Memory: Short-Term, Long-Term and Retrieved](../04-memory-short-term-long-term-and-retrieved/README.md) · Next: [Testing Context Changes](../06-testing-context-changes/README.md) · Track overview: [Track: Context Engineering](../README.md)
