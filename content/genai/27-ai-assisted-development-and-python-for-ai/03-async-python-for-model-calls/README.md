# Async Python for Model Calls

**Track 27: AI-Assisted Development and Python for AI · Lesson 4 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (Python 3.10+)

> [!sixty]
> 1. **Model calls are I/O-bound, not CPU-bound.** Waiting on a remote LLM API wastes an entire thread if done synchronously; `asyncio` lets one event loop overlap many in-flight requests.
> 2. **Never run unbounded `asyncio.gather`.** Firing 500 concurrent model calls triggers `429` rate limits and exhausts sockets; cap concurrency with `asyncio.Semaphore`.
> 3. **Every model call needs a timeout.** Wrap awaits in `asyncio.wait_for(..., timeout=...)` or an HTTP client timeout so hung connections cannot wedge your workers.
> 4. **Retry only transient failures, with exponential backoff and jitter.** Retry `429` and `503`/timeouts; never retry `400` validation errors.
> 5. **Never call blocking I/O inside `async def`.** `time.sleep()` or `requests.get()` freezes the entire event loop for all concurrent users.

> [!key]
> `asyncio` gives you concurrency without thread overhead, but production stability comes from three guardrails around every model call: a `Semaphore` cap, a strict timeout, and bounded exponential backoff with jitter.

<!-- play: genai-lc-retry -->

## Why this matters

A single LLM call often takes 1–10 seconds. If your service handles requests synchronously or runs batch evaluations one prompt at a time, throughput collapses: 100 prompts at 2 seconds each take **200 seconds** sequentially, versus ~10 seconds with a concurrency cap of 20. Switching to `async`/`await` lets you overlap network waits on a single thread, but naive `asyncio.gather()` creates thundering herds that get rate-limited (`429`) by providers and exhaust local file descriptors.

Knowing how to bound concurrency, enforce per-call timeouts, distinguish retryable from permanent errors, and avoid blocking the event loop is essential for any Python AI backend.

In this lesson, you will cover:
- Why model calls should be async (I/O-bound vs CPU-bound vs threadpools)
- Concurrency limits and timeouts (`asyncio.Semaphore` and `asyncio.wait_for`)
- Retries and backoff (transient vs permanent errors, jitter outside the semaphore)

## How it works

### Retry and Concurrency Lifecycle

Every model call passes through three layers: acquire a concurrency slot (`Semaphore`), execute with a strict deadline (`wait_for`), and release the slot *before* sleeping for exponential backoff + jitter on transient failures:

```mermaid
flowchart TD
    A["Incoming Prompt"] --> B["Acquire asyncio.Semaphore"]
    B --> C["asyncio.wait_for(model_call, timeout)"]
    C -->|Success| D["Release Semaphore & Return"]
    C -->|Permanent Error 400/401| H["Fail Fast (No Retry)"]
    C -->|Transient Error 429/503 / Timeout| E{"Attempts Left?"}
    E -->|Yes| F["Release Semaphore -> Sleep backoff * 2^attempt + jitter"]
    F --> B
    E -->|No| G["Return Named Failure / Raise"]
```

### Event Loop vs. Blocking I/O

Why does one `time.sleep(2)` or `requests.post()` inside `async def` hurt every user? Because `asyncio` runs coroutines cooperatively on a **single OS thread**:

```mermaid
sequenceDiagram
    participant C1 as Request 1
    participant EL as Event Loop
    participant C2 as Request 2
    C1->>EL: await httpx.AsyncClient.post()
    Note over EL: C1 yields so EL runs C2 immediately
    C2->>EL: await httpx.AsyncClient.post()
    Note over C1,EL: Blocking time.sleep(2) in C1 freezes C2 too
```

### Structured Comparison: Sync vs. Threadpool vs. `asyncio` for AI Workloads

| Execution Model | How Concurrency Works | Memory / Context-Switch Cost | Pitfall to Watch | Best Used For |
| :--- | :--- | :--- | :--- | :--- |
| **Synchronous** (`requests.post`) | 1 request per process/worker at a time | Minimal per worker, huge per-concurrency (needs many workers) | 100% idle CPU waiting on LLM network I/O | Simple CLI scripts, one-off batch jobs |
| **Threadpool** (`def` route in FastAPI / `ThreadPoolExecutor`) | OS threads (typically 20–40 per worker) | ~1–8 MB stack per thread + GIL contention on CPU | Thread exhaustion under slow 10s LLM streams | Wrapping legacy sync SDKs (`boto3`, sync DB drivers) |
| **`asyncio` + `httpx.AsyncClient`** | Single-threaded cooperative event loop | Kilobytes per coroutine; scales to hundreds of open streams | Calling `time.sleep()` or `requests` freezes the whole loop | High-concurrency LLM API gateways, SSE streaming, fan-out |
| **Process Pool** (`ProcessPoolExecutor`) | Separate OS processes with own GIL | High (process memory + IPC serialization) | Slow startup; cannot share `AsyncClient` pools | Local CPU-heavy tokenization, embeddings, or PDF parsing |

### Constructed Engineering Scenario: The Semaphore Starvation Outage

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):** A batch enrichment service uses `asyncio.Semaphore(10)` to cap concurrent OpenAI calls, with `max_attempts=4` and exponential backoff (`1s, 2s, 4s`). During a provider rate-limit spike (`429`), p99 latency jumps from 2.5s to **45s** and healthy requests start timing out in the queue—even though provider capacity recovers after 3 seconds.
>
> **What went wrong:** The engineer wrote `async with sem:` around the *entire* `for attempt in range(4):` retry loop, including `await asyncio.sleep(backoff)`. When 10 requests hit `429` at once, all 10 held their semaphore permits while sleeping for `1 + 2 + 4 = 7` seconds doing zero network I/O. New, healthy requests could not acquire a permit until the sleeping tasks finished all retries.
>
> **Root cause:** Holding a concurrency permit (`Semaphore`) across backoff sleep turns a rate-limit retry into self-inflicted head-of-line blocking.
>
> **Fix:** Move `async with sem:` *inside* the retry loop so it wraps **only** `await asyncio.wait_for(model_call(...), timeout=...)`. Release the semaphore before `await asyncio.sleep(backoff + jitter)` so other ready tasks can use the slot immediately.

### Worked example: 6 concurrent calls with `Semaphore(2)` and `0.15s` timeout

Suppose we process 6 prompts concurrently with:
- `asyncio.Semaphore(2)` so at most 2 model calls run at once.
- `timeout_s = 0.15` via `asyncio.wait_for`.
- `max_attempts = 3` with exponential backoff (`0.015 * 2^(attempt-1) + jitter`) **outside** the semaphore.

In our simulation:
- Prompt 2 hits a transient `429` on attempt 1, releases the semaphore, backs off, and succeeds on attempt 2.
- Prompt 4 hangs for `0.43s` (exceeding `0.15s`), times out 3 times, and cleanly reports `failed:4:TimeoutError` without blocking prompts 1, 3, or 5.
- Prompt 6 raises `PermanentModelError("400 invalid prompt schema")` and fails in **1 attempt** without wasting retries.

### Backoff, Jitter, and Total Request Deadline

In production, per-attempt timeouts are not enough—you also need a **total deadline budget** so a user request with `max_attempts=4` doesn't wait 30+ seconds across retries:
- **Full jitter:** `sleep_s = random.uniform(0, min(cap, base * 2 ** (attempt - 1)))`. Full jitter spreads retries evenly across `[0, ceiling]` and minimizes collisions better than fixed + small jitter.
- **Respect `Retry-After`:** When a `429` response includes `Retry-After: 3`, wait `max(retry_after, sleep_s)`—unless that would exceed your remaining total request deadline, in which case fail fast with `503` or `429`.
- **Total deadline:** Track `deadline = time.monotonic() + total_budget_s` and pass `min(per_attempt_timeout, deadline - time.monotonic())` to `asyncio.wait_for`.

### `asyncio.gather` vs. `asyncio.TaskGroup` vs. `asyncio.to_thread`

Choosing the right concurrency primitive prevents subtle cancellation bugs:
1. **Batch processing (`asyncio.gather(..., return_exceptions=True)`):** Use when 100 prompts are independent and one failure should *not* cancel the other 99.
2. **Fail-fast fan-out (`async with asyncio.TaskGroup() as tg:` in Python 3.11+):** Use when a single user request needs both an embedding call and a policy-check call, and if either fails, the other should be cancelled immediately.
3. **Legacy sync SDKs (`await asyncio.to_thread(sync_fn, arg)`):** Use when an internal library or tokenizer has no async API; it runs the blocking call on a bounded threadpool so the event loop stays responsive.

## Build it step by step

Save this script as `demo_03.py` and run it with Python 3.10+ (stdlib only). It includes a `ConcurrencyTracker` that proves `max_observed <= 2` and verifies permanent vs. transient error handling.

```python
"""Lesson 03 demo: async model calls with Semaphore, timeouts, permanent vs transient errors."""
import asyncio
from dataclasses import dataclass, field
import random


class TransientModelError(RuntimeError):
    """Retryable upstream error (429, 503, network reset)."""


class PermanentModelError(ValueError):
    """Non-retryable client/contract error (400, 401, 422)."""


@dataclass
class ConcurrencyTracker:
    in_flight: int = 0
    max_observed: int = 0
    attempts_by_prompt: dict[int, int] = field(default_factory=dict)


async def fake_model_call(prompt_id: int, attempt: int, tracker: ConcurrencyTracker) -> str:
    tracker.in_flight += 1
    tracker.max_observed = max(tracker.max_observed, tracker.in_flight)
    tracker.attempts_by_prompt[prompt_id] = attempt
    try:
        await asyncio.sleep(0.03)
        if prompt_id == 2 and attempt == 1:
            raise TransientModelError("429 rate limit")
        if prompt_id == 4:
            await asyncio.sleep(0.4)
        if prompt_id == 6:
            raise PermanentModelError("400 invalid prompt schema")
        return f"ok:{prompt_id}:attempt={attempt}"
    finally:
        tracker.in_flight -= 1


async def call_with_retry(
    prompt_id: int,
    sem: asyncio.Semaphore,
    tracker: ConcurrencyTracker,
    timeout_s: float = 0.15,
    max_attempts: int = 3,
) -> str:
    rng = random.Random(42 + prompt_id)
    for attempt in range(1, max_attempts + 1):
        try:
            async with sem:
                return await asyncio.wait_for(
                    fake_model_call(prompt_id, attempt, tracker), timeout=timeout_s
                )
        except PermanentModelError as exc:
            return f"permanent_fail:{prompt_id}:{exc}"
        except (TransientModelError, asyncio.TimeoutError) as exc:
            if attempt == max_attempts:
                return f"failed:{prompt_id}:{type(exc).__name__}"
            # Backoff sleep MUST happen outside `async with sem:`
            backoff = 0.015 * (2 ** (attempt - 1)) + rng.uniform(0.0, 0.01)
            await asyncio.sleep(backoff)
    return f"failed:{prompt_id}:unknown"


async def main() -> None:
    sem = asyncio.Semaphore(2)
    tracker = ConcurrencyTracker()
    results = await asyncio.gather(
        *(call_with_retry(i, sem, tracker) for i in range(1, 7))
    )

    assert tracker.max_observed <= 2, f"Concurrency cap violated: {tracker.max_observed}"
    assert tracker.in_flight == 0, f"Leaked in-flight count: {tracker.in_flight}"
    assert results[0] == "ok:1:attempt=1"
    assert results[1] == "ok:2:attempt=2"
    assert results[2] == "ok:3:attempt=1"
    assert results[3] == "failed:4:TimeoutError"
    assert results[4] == "ok:5:attempt=1"
    assert results[5] == "permanent_fail:6:400 invalid prompt schema"
    assert tracker.attempts_by_prompt[6] == 1, "Permanent error should not be retried"

    for res in results:
        print(res)
    print(f"Max concurrent in-flight observed: {tracker.max_observed} (cap=2)")
    print("All Lesson 03 assertions passed.")


if __name__ == "__main__":
    asyncio.run(main())
```

Observed output:

```text
ok:1:attempt=1
ok:2:attempt=2
ok:3:attempt=1
failed:4:TimeoutError
ok:5:attempt=1
permanent_fail:6:400 invalid prompt schema
Max concurrent in-flight observed: 2 (cap=2)
All Lesson 03 assertions passed.
```

## Common mistakes and debugging

- **Holding the `Semaphore` while sleeping for backoff:** Notice `async with sem:` wraps only `asyncio.wait_for(...)`, *not* `await asyncio.sleep(backoff)`. If you sleep inside the semaphore, you waste concurrency slots while waiting.
- **Calling `time.sleep()` or `requests.post()` inside `async def`:** This blocks the event loop thread, stalling every other coroutine on that worker. Use `asyncio.sleep()` and `httpx.AsyncClient` (or `asyncio.to_thread()` for unavoidable sync libraries).
- **Retrying without jitter:** Synchronized retries from 100 failed requests hit the provider at the exact same millisecond, causing another `429` wave.
- **Retrying `400 Bad Request` or `401 Unauthorized`:** Permanent errors will never succeed on retry; fail fast and surface them immediately.
- **Forgetting `return_exceptions=True` or per-task error handling in `asyncio.gather`:** Without catching errors per task, one failed prompt cancels or aborts your entire batch report.

## Interview practice

1. **Question:** Why should `await asyncio.sleep(backoff)` happen *outside* `async with semaphore:`?
   - **Answer:** Holding a semaphore slot during backoff sleep starves other ready requests of concurrency capacity even though no network call is in flight.
2. **Question:** What happens if you use `requests.post()` inside a FastAPI `async def` endpoint?
   - **Answer:** `requests.post()` is synchronous blocking I/O, so it blocks the entire asyncio event loop until the response arrives, preventing other async requests from making progress.
3. **Question:** Why add random jitter to exponential backoff?
   - **Answer:** Jitter spreads out retry timestamps across clients so a burst of failed requests does not retry in lockstep and trigger another rate-limit spike.
4. **Question:** When a provider returns `429 Too Many Requests` with a `Retry-After` header, how should your retry logic behave?
   - **Answer:** Respect `max(Retry-After, calculated_backoff)` (capped at a reasonable ceiling) so you don't burn retry attempts before the provider's rate-limit window resets.
5. **Question:** How do you run a synchronous CPU-bound function (like local tokenization) or a sync SDK inside an `async def` handler without blocking the event loop?
   - **Answer:** Offload short blocking/sync I/O calls with `await asyncio.to_thread(fn, ...)` (bounded by the threadpool) or use a `ProcessPoolExecutor` for heavy CPU work.
6. **Question:** What is the difference between `asyncio.wait_for(coro, timeout)` and `asyncio.TaskGroup` when one task in a batch fails?
   - **Answer:** `wait_for` bounds a single coroutine and raises `TimeoutError` if exceeded; `TaskGroup` (Python 3.11+) cancels all sibling tasks in the group if any task raises an unhandled exception, which is great for fail-fast fan-out but wrong for independent batch items unless each item catches its own errors.

> [!cheatsheet]
> - **Concurrency cap:** `async with sem:` around the I/O call only.
> - **Timeout:** `await asyncio.wait_for(coro, timeout=...)` (or `asyncio.timeout(...)` in 3.11+).
> - **Backoff formula:** `base * (2 ** (attempt - 1)) + random.uniform(0, jitter)` outside the semaphore.
> - **Retryable vs non-retryable:** Retry `429`, `502`/`503`, `TimeoutError`; fail fast on `400`/`401`/`422`.

## Quiz

<details>
<summary>1. Why are LLM API calls a good fit for `asyncio`?</summary>

They spend almost all their wall-clock time waiting on network I/O from the model provider rather than doing local CPU computation.
</details>

<details>
<summary>2. What problem does `asyncio.Semaphore` solve when running `asyncio.gather` over many prompts?</summary>

It caps the number of simultaneous in-flight calls so you do not overwhelm provider rate limits or exhaust local file descriptors.
</details>

<details>
<summary>3. Where should `await asyncio.sleep(backoff)` be placed relative to `async with sem:`?</summary>

Outside the `async with sem:` block, so other tasks can use the semaphore slot while the failed task waits to retry.
</details>

<details>
<summary>4. What happens if you omit `asyncio.wait_for` (or client timeouts) on model calls?</summary>

A stalled upstream connection can hang indefinitely, tying up memory, semaphores, and request handlers.
</details>

<details>
<summary>5. Which status codes should you generally NOT retry?</summary>

Client errors like `400 Bad Request`, `401 Unauthorized`, or `422 Unprocessable Entity`, because repeating the same request will fail again.
</details>

<details>
<summary>6. True or False: Using `time.sleep(1)` inside an `async def` function only pauses that single coroutine.</summary>

False. `time.sleep()` blocks the entire OS thread running the event loop, freezing all coroutines on that loop.
</details>

Practice the full 16-question set: [Quiz: Async Python for Model Calls](/practice/quiz/genai-27-03-async-python-for-model-calls/)

## References

- [Python `asyncio` — Asynchronous I/O documentation](https://docs.python.org/3/library/asyncio.html)
- [Python `asyncio.Semaphore` and Synchronization Primitives](https://docs.python.org/3/library/asyncio-sync.html#asyncio.Semaphore)
- [Python `asyncio.wait_for` documentation](https://docs.python.org/3/library/asyncio-task.html#asyncio.wait_for)

## Summary

Async Python speeds up I/O-bound model calls, provided you bound concurrency with `asyncio.Semaphore`, enforce per-call timeouts, and retry only transient errors with exponential backoff and jitter outside the semaphore.

---

Previous: [Python Habits for AI Work: Types and Data Models](../02-python-habits-for-ai-work-types-and-data-models/README.md) · Next: [Serving a Model with FastAPI](../04-serving-a-model-with-fastapi/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
