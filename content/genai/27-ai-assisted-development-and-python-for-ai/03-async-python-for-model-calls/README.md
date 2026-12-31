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

A single LLM call often takes 1–10 seconds. If your service handles requests synchronously or runs batch evaluations one prompt at a time, throughput collapses. Switching to `async`/`await` lets you run calls concurrently, but naive `asyncio.gather()` creates thundering herds that get rate-limited by providers. Knowing how to bound concurrency, enforce timeouts, and retry safely is essential for any AI backend.

In this lesson, you will cover:
- Why model calls should be async
- Concurrency limits and timeouts
- Retries and backoff

## How it works

```mermaid
flowchart TD
    A["Incoming Prompt"] --> B["Acquire asyncio.Semaphore"]
    B --> C["asyncio.wait_for(model_call, timeout)"]
    C -->|Success| D["Release Semaphore & Return"]
    C -->|Transient Error / Timeout| E{"Attempts Left?"}
    E -->|Yes| F["Sleep: backoff * 2^attempt + jitter"]
    F --> B
    E -->|No| G["Return Named Failure / Raise"]
```

### Worked example: 5 concurrent calls with `Semaphore(2)` and a `0.2s` timeout

Suppose we process 5 prompts concurrently with:
- `asyncio.Semaphore(2)` so at most 2 model calls run at once.
- `timeout_s = 0.2` via `asyncio.wait_for`.
- `max_attempts = 3` with exponential backoff (`0.02 * 2^(attempt-1) + jitter`).

In our simulation:
- Prompt 2 hits a transient `429` on attempt 1, backs off, and succeeds on attempt 2.
- Prompt 4 hangs for `0.5s` (exceeding `0.2s`), times out 3 times, and cleanly reports `failed:4:TimeoutError` without blocking prompts 1, 3, or 5.

## Build it step by step

Save this script as `demo_03.py` and run it with Python 3.10+.

```python
"""Lesson 03 demo: async model calls with Semaphore, timeouts, and retries."""
import asyncio
import random


class TransientModelError(RuntimeError):
    pass


async def fake_model_call(prompt_id: int, attempt: int) -> str:
    await asyncio.sleep(0.05)
    if prompt_id == 2 and attempt == 1:
        raise TransientModelError("429 rate limit")
    if prompt_id == 4:
        await asyncio.sleep(0.5)
    return f"ok:{prompt_id}:attempt={attempt}"


async def call_with_retry(
    prompt_id: int,
    sem: asyncio.Semaphore,
    timeout_s: float = 0.2,
    max_attempts: int = 3,
) -> str:
    rng = random.Random(42 + prompt_id)
    for attempt in range(1, max_attempts + 1):
        try:
            async with sem:
                return await asyncio.wait_for(
                    fake_model_call(prompt_id, attempt), timeout=timeout_s
                )
        except (TransientModelError, asyncio.TimeoutError) as exc:
            if attempt == max_attempts:
                return f"failed:{prompt_id}:{type(exc).__name__}"
            backoff = 0.02 * (2 ** (attempt - 1)) + rng.uniform(0.0, 0.01)
            await asyncio.sleep(backoff)
    return f"failed:{prompt_id}:unknown"


async def main() -> None:
    sem = asyncio.Semaphore(2)
    results = await asyncio.gather(*(call_with_retry(i, sem) for i in range(1, 6)))
    for res in results:
        print(res)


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
```

## Common mistakes and debugging

- **Holding the `Semaphore` while sleeping for backoff:** Notice `async with sem:` wraps only `asyncio.wait_for(...)`, *not* `await asyncio.sleep(backoff)`. If you sleep inside the semaphore, you waste concurrency slots while waiting.
- **Calling `time.sleep()` or `requests.post()` inside `async def`:** This blocks the event loop thread, stalling every other coroutine. Use `asyncio.sleep()` and `httpx.AsyncClient`.
- **Retrying without jitter:** Synchronized retries from 100 failed requests hit the provider at the exact same millisecond, causing another `429` wave.
- **Retrying `400 Bad Request` or `401 Unauthorized`:** Permanent errors will never succeed on retry; fail fast and surface them.

## Interview practice

1. **Question:** Why should `await asyncio.sleep(backoff)` happen *outside* `async with semaphore:`?
   - **Answer:** Holding a semaphore slot during backoff sleep starves other ready requests of concurrency capacity even though no network call is in flight.
2. **Question:** What happens if you use `requests.post()` inside a FastAPI `async def` endpoint?
   - **Answer:** `requests.post()` is synchronous blocking I/O, so it blocks the entire asyncio event loop until the response arrives, preventing other async requests from making progress.
3. **Question:** Why add random jitter to exponential backoff?
   - **Answer:** Jitter spreads out retry timestamps across clients so a burst of failed requests does not retry in lockstep and trigger another rate-limit spike.

> [!cheatsheet]
> - **Concurrency cap:** `async with sem:` around the I/O call only.
> - **Timeout:** `await asyncio.wait_for(coro, timeout=...)` (or `asyncio.timeout(...)` in 3.11+).
> - **Backoff formula:** `base * (2 ** (attempt - 1)) + random.uniform(0, jitter)`.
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

Async Python speeds up I/O-bound model calls, provided you bound concurrency with `asyncio.Semaphore`, enforce per-call timeouts, and retry only transient errors with exponential backoff and jitter.

---

Previous: [Python Habits for AI Work: Types and Data Models](../02-python-habits-for-ai-work-types-and-data-models/README.md) · Next: [Serving a Model with FastAPI](../04-serving-a-model-with-fastapi/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
