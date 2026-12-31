# Capstone: A Small AI Service, Built with an Assistant

**Track 27: AI-Assisted Development and Python for AI · Lesson 8 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (Python 3.10+)

> [!sixty]
> 1. **Plan and write tests before prompting for code.** Define the Pydantic schemas, concurrency limits, timeout/retry policy, and SSE contract first.
> 2. **Build one vertical slice at a time.** Generate schemas -> async client -> FastAPI routes -> streaming endpoint, running tests after every step.
> 3. **Audit every assistant diff for subtle bugs.** Watch for blocking `time.sleep` in `async def`, missing `Semaphore`, unvalidated JSON, or swallowed exceptions.
> 4. **Document what the assistant got wrong.** Recording real assistant mistakes builds your team's review checklist and sharpens future prompts.
> 5. **Verify end-to-end with `httpx.ASGITransport`.** Exercise both JSON and SSE endpoints deterministically before deploying.

> [!key]
> A capstone AI service combines everything in Track 27: typed Pydantic boundaries, bounded `asyncio` retries, FastAPI `Depends`, SSE streaming, and tests-first verification—with you owning every design decision.

<!-- play: genai-api-stream -->

## Why this matters

Building a small service end-to-end with a coding assistant tests whether you can keep architectural control across multiple moving parts. When you combine typed request/response schemas, `asyncio.Semaphore`, timeouts and retries, dependency-injected backends, and SSE streaming, an unreviewed assistant will often mix sync and async calls, omit concurrency bounds, or drop terminal stream markers.

Following a **plan -> tests-first -> vertical slice -> audit** workflow lets you move fast with an assistant without surrendering reliability. Every lesson in Track 27—context bundles, AST/diff review, typed boundaries, `asyncio` guardrails, FastAPI `Depends`, SSE streaming, and contract testing—comes together in this capstone.

In this lesson, you will cover:
- Plan it and write the tests first (architecture + contract spec)
- Build it with an assistant, reviewing each step (vertical slices)
- Report what the assistant got wrong (post-mortem & team checklist)

## How it works

### Vertical-Slice Build Loop

Rather than prompting *"build the whole summarization service,"* you drive the assistant through four small, test-gated slices:

```mermaid
flowchart TD
    A["1. Plan: Schemas, Limits, Routes, SSE"] --> B["2. Write Failing Contract Tests"]
    B --> C["3. Slice 1: Typed Schemas & Validation"]
    C --> D["4. Slice 2: Async Client (Semaphore + wait_for + Retry)"]
    D --> E["5. Slice 3: REST + SSE Endpoints & Cleanup"]
    E --> F["6. Audit Assistant Diffs & Log Mistakes"]
```

### Capstone Request & Streaming Architecture

The finished service exposes two endpoints backed by a single `BackendClient` `Protocol` and bounded by `asyncio.Semaphore`:

```mermaid
flowchart LR
    Req1["POST /v1/summarize"] --> Val["Validate SummarizeRequest (10..1000 chars, tone)"]
    Val -->|Invalid| E422["422 Unprocessable Entity"]
    Val -->|Valid| Retry["Retry Loop: Semaphore + wait_for(timeout)"]
    Retry -->|Timeout Exhausted| E504["504 Model timed out"]
    Retry -->|Success| E200["200 SummarizeResponse (summary, attempts)"]
    Req2["GET /v1/summarize/stream"] --> SSE["SSE Generator -> data: {...}\n\n -> data: [DONE]\n\n"]
```

### Structured Comparison: One-Shot Generation vs. Tests-First Vertical Slices

| Dimension | One-Shot Assistant Prompt | Tests-First Vertical Slices (Capstone Method) |
| :--- | :--- | :--- |
| **Prompt size** | 1 huge prompt listing all routes, retries, and SSE rules | 3–4 focused prompts (~350–500 chars each) with pinned types & tests |
| **Common failure mode** | `time.sleep` in `async def`, missing `Semaphore`, no `[DONE]` | Caught immediately at the slice's unit/contract test gate |
| **Diff review effort** | Hard: 200+ lines of interacting code to untangle at once | Easy: 25–45 lines per slice with clear pass/fail signal |
| **Ownership** | Low: assistant picks error codes and abstractions | High: you own the schemas, status codes (`422`/`502`/`504`), and limits |

### Constructed Engineering Scenario: What the Assistant Got Wrong on the Capstone

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):** Suppose you prompt an assistant to build `POST /v1/summarize` and `GET /v1/summarize/stream` in one pass without pre-written contract tests. The code compiles and passes a manual `curl` happy-path check, so it looks ready.
>
> **What went wrong:** A careful review and load test uncover three classic assistant mistakes:
> 1. **Blocking sleep in retry:** It wrote `time.sleep(0.02)` instead of `await asyncio.sleep(0.02)` inside `async def post_summarize`, freezing the entire event loop for all concurrent users during every retry.
> 2. **Unbounded concurrency:** It omitted `asyncio.Semaphore`, allowing 500 concurrent requests to hit the upstream backend at once and trigger `429` rate limits.
> 3. **Missing terminal SSE marker:** It yielded `data: {"token": word}\n\n` but forgot `data: [DONE]\n\n` at the end of `/v1/summarize/stream`, leaving frontend clients unable to tell normal completion from a dropped TCP socket.
>
> **Root cause:** Asking for multiple cooperating components without pre-written contract tests for concurrency, timeout (`504`), and SSE terminal framing.
>
> **Fix:** Write the 5 contract assertions first (flaky retry, `422` validation, `504` timeout exhaustion, `max_in_flight <= Semaphore`, and `[DONE]` SSE framing), then build and review one slice at a time.

### Worked example: the capstone contract checklist

Before accepting the capstone implementation, verify all five invariants automatically:
1. **Validation (`422`):** `text` shorter than 10 chars or invalid `tone` fails before touching the backend.
2. **Bounded Retry (`200`):** `FlakyFakeBackend(fail_attempts=1)` fails attempt 1 with `TimeoutError`, sleeps asynchronously *outside* `Semaphore`, and succeeds on attempt 2 (`attempts == 2`).
3. **Timeout Exhaustion (`504`):** `FlakyFakeBackend(hang=True)` times out on both attempts and returns `504 {"detail": "Model timed out"}`.
4. **Concurrency Cap:** A burst of 6 concurrent requests never exceeds `Semaphore(2)` (`max_in_flight <= 2`).
5. **SSE Framing:** `stream_summarize` yields valid `data: {...}\n\n` frames ending with `data: [DONE]\n\n`.

### Assistant Mistake Audit Log (Sample Report)

When you finish a capstone build with an assistant, writing a 4-row audit log turns one-off bug fixes into permanent team guardrails:

| Slice | What the Assistant Generated | How It Failed | Fix & Prevention Rule |
| :--- | :--- | :--- | :--- |
| **Schemas** | Used `dict[str, Any]` for `SummarizeRequest` | Accepted `text="hi"` and unknown `tone="sarcastic"` | Enforced `10..1000` length & `Literal["concise", "bullet"]` |
| **Retry loop** | `time.sleep(0.02)` inside `async def` | Froze the entire event loop during backoff | Replaced with `await asyncio.sleep(0.02)` outside `Semaphore` |
| **Concurrency** | Unbounded `backend.summarize(...)` calls | Burst test had `max_in_flight == 6` | Added `asyncio.Semaphore(2)` around `wait_for` only |
| **SSE stream** | Omitted `data: [DONE]\n\n` terminal frame | Client could not distinguish completion from drop | Added `else: yield "data: [DONE]\n\n"` and `CancelledError` cleanup |

## Build it step by step

Save this complete capstone service and contract test runner as `demo_07.py` and run it with Python 3.10+ (stdlib only).

```python
"""Lesson 07 capstone demo: stdlib AI service with Semaphore, retry, SSE, and contract tests."""
import asyncio
from collections.abc import AsyncIterator
from dataclasses import dataclass
import json
from typing import Any, Literal, Protocol


Tone = Literal["concise", "bullet"]


@dataclass(frozen=True)
class SummarizeRequest:
    text: str
    tone: Tone = "concise"

    @classmethod
    def parse(cls, payload: dict[str, Any]) -> "SummarizeRequest":
        text = payload.get("text")
        tone = payload.get("tone", "concise")
        if not isinstance(text, str) or not (10 <= len(text.strip()) <= 1000):
            raise ValueError("text must be 10..1000 chars")
        if tone not in ("concise", "bullet"):
            raise ValueError("tone must be 'concise' or 'bullet'")
        return cls(text=text.strip(), tone=tone)


@dataclass(frozen=True)
class SummarizeResponse:
    summary: str
    attempts: int


class BackendClient(Protocol):
    async def summarize(self, prompt: str, attempt: int) -> str: ...


class FlakyFakeBackend:
    def __init__(self, fail_attempts: int = 1, hang: bool = False) -> None:
        self.fail_attempts = fail_attempts
        self.hang = hang
        self.in_flight = 0
        self.max_in_flight = 0

    async def summarize(self, prompt: str, attempt: int) -> str:
        self.in_flight += 1
        self.max_in_flight = max(self.max_in_flight, self.in_flight)
        try:
            await asyncio.sleep(0.01)
            if self.hang:
                await asyncio.sleep(0.5)
            if attempt <= self.fail_attempts:
                raise TimeoutError("transient timeout")
            return f"[{attempt}] Summary of: {prompt[:28]}..."
        finally:
            self.in_flight -= 1


class CapstoneService:
    def __init__(self, max_concurrency: int = 2, timeout_s: float = 0.1) -> None:
        self.sem = asyncio.Semaphore(max_concurrency)
        self.timeout_s = timeout_s

    async def post_summarize(
        self, payload: dict[str, Any], backend: BackendClient
    ) -> tuple[int, dict[str, Any]]:
        try:
            req = SummarizeRequest.parse(payload)
        except ValueError as exc:
            return 422, {"detail": str(exc)}

        prompt = f"tone={req.tone}: {req.text}"
        for attempt in range(1, 3):
            try:
                async with self.sem:
                    text = await asyncio.wait_for(
                        backend.summarize(prompt, attempt), timeout=self.timeout_s
                    )
                res = SummarizeResponse(summary=text, attempts=attempt)
                return 200, {"summary": res.summary, "attempts": res.attempts}
            except TimeoutError:
                if attempt == 2:
                    return 504, {"detail": "Model timed out"}
                # Backoff outside Semaphore so other requests aren't starved
                await asyncio.sleep(0.02)
        return 504, {"detail": "Model timed out"}

    async def stream_summarize(self, text: str, stop_after: int | None = None) -> AsyncIterator[str]:
        sent = 0
        try:
            for word in text.split()[:4]:
                if stop_after is not None and sent >= stop_after:
                    break
                yield f"data: {json.dumps({'token': word})}\n\n"
                sent += 1
                await asyncio.sleep(0.005)
            else:
                yield "data: [DONE]\n\n"
        except asyncio.CancelledError:
            raise


async def run_capstone_tests() -> None:
    svc = CapstoneService(max_concurrency=2, timeout_s=0.1)

    # 1. Flaky backend fails attempt 1, succeeds on attempt 2
    flaky = FlakyFakeBackend(fail_attempts=1)
    code1, body1 = await svc.post_summarize(
        {"text": "Async FastAPI services use Semaphore and timeouts."}, flaky
    )
    assert code1 == 200 and body1["attempts"] == 2

    # 2. Invalid request -> 422
    code_bad, body_bad = await svc.post_summarize({"text": "too short"}, flaky)
    assert code_bad == 422

    # 3. Exhausted timeouts -> 504
    hung = FlakyFakeBackend(hang=True)
    code_504, body_504 = await svc.post_summarize(
        {"text": "This request will time out on both attempts."}, hung
    )
    assert code_504 == 504 and body_504 == {"detail": "Model timed out"}

    # 4. Burst concurrency stays <= Semaphore(2)
    burst_backend = FlakyFakeBackend(fail_attempts=0)
    burst = await asyncio.gather(
        *(
            svc.post_summarize({"text": f"Burst request number {i} for cap test."}, burst_backend)
            for i in range(6)
        )
    )
    assert all(code == 200 for code, _ in burst)
    assert burst_backend.max_in_flight <= 2

    # 5. SSE stream ends with [DONE]
    streamed = [frame async for frame in svc.stream_summarize("Plan tests first always")]
    assert len(streamed) == 5 and streamed[-1] == "data: [DONE]\n\n"

    print("POST /v1/summarize (retry):", code1, body1)
    print("POST /v1/summarize (422):", code_bad, body_bad)
    print("POST /v1/summarize (504):", code_504, body_504)
    print("Burst max_in_flight:", burst_backend.max_in_flight, "(cap=2)")
    print("GET /v1/summarize/stream:", [line.strip() for line in streamed])
    print("All Lesson 07 assertions passed.")


if __name__ == "__main__":
    asyncio.run(run_capstone_tests())
```

Observed output:

```text
POST /v1/summarize (retry): 200 {'summary': '[2] Summary of: tone=concise: Async FastAPI ...', 'attempts': 2}
POST /v1/summarize (422): 422 {'detail': 'text must be 10..1000 chars'}
POST /v1/summarize (504): 504 {'detail': 'Model timed out'}
Burst max_in_flight: 2 (cap=2)
GET /v1/summarize/stream: ['data: {"token": "Plan"}', 'data: {"token": "tests"}', 'data: {"token": "first"}', 'data: {"token": "always"}', 'data: [DONE]']
All Lesson 07 assertions passed.
```

## Common mistakes and debugging

- **Prompting the whole capstone in one message:** Break it into schemas, async client, REST endpoint, and SSE endpoint, testing each piece before moving on.
- **Forgetting `504` vs `502` distinction:** Map upstream timeouts to `504 Gateway Timeout` and invalid responses/upstream `503`s to `502 Bad Gateway`.
- **Skipping the "what the assistant got wrong" post-mortem:** If you don't note recurring mistakes (like `time.sleep` in `async def` or missing `Semaphore`), you'll miss them in the next PR.
- **Testing only with in-memory transports and never checking real Uvicorn + proxy headers:** In-memory tests verify contracts fast, but always run one manual smoke check over Uvicorn to confirm SSE chunks flush without buffering.

## Interview practice

1. **Question:** Walk through how you would build a new AI microservice from scratch using a coding assistant.
   - **Answer:** Start by defining the Pydantic request/response schemas and writing contract tests with a `FakeModelClient`. Then prompt the assistant step by step (async client with `Semaphore` and `wait_for`, FastAPI routes with `Depends`, SSE streaming with `[DONE]` and cleanup), running tests and reviewing every diff for blocking I/O or swallowed errors.
2. **Question:** Why does `POST /v1/summarize` return `attempts: 2` in the capstone demo?
   - **Answer:** `FlakyFakeBackend` raises `TimeoutError` on `attempt == 1`; the retry loop catches `TimeoutError`, sleeps asynchronously outside the `Semaphore`, and succeeds on `attempt == 2`.
3. **Question:** What are the most common bugs to report when reviewing an assistant-built FastAPI AI service?
   - **Answer:** Blocking calls (`time.sleep`, `requests`) inside `async def`, missing concurrency/timeout bounds, unmasked secrets, and missing SSE `\n\n` or `[DONE]` framing.
4. **Question:** How do you prove in a unit test that your `asyncio.Semaphore` actually caps concurrency?
   - **Answer:** Instrument the `FakeModelClient` with `in_flight` and `max_in_flight` counters around `await asyncio.sleep(...)`, fire a burst with `asyncio.gather`, and assert `fake.max_in_flight <= semaphore_limit`.
5. **Question:** Why should `Semaphore` be initialized inside FastAPI `lifespan` (or per event loop) rather than at module import time in Python 3.10+?
   - **Answer:** Creating loop-bound primitives at module import time can bind to the wrong loop or fail across multiple test event loops in `pytest-asyncio`; creating them inside `lifespan` or injecting them via `Depends` keeps each test and worker isolated.
6. **Question:** What belongs in a "what the assistant got wrong" section of a capstone PR?
   - **Answer:** Each bug caught during review (e.g., `time.sleep` in `async def`, missing `extra="forbid"`, omitted `[DONE]` frame), how it was caught (spec test vs diff audit), and the constraint added to future prompts or CI linters.

> [!cheatsheet]
> - **Step 1 (Plan):** Schemas + `Protocol` + error mapping (`422` / `502` / `504`).
> - **Step 2 (Tests):** `FakeModelClient` + `FlakyFakeBackend` + `httpx.ASGITransport`.
> - **Step 3 (Build):** `Semaphore` + `wait_for` + `Depends` + `StreamingResponse`.
> - **Step 4 (Audit):** Log every assistant bug caught and verify all tests pass.

## Quiz

<details>
<summary>1. What is the first step before asking an assistant to implement the capstone service?</summary>

Plan the schemas, limits, and error contracts, and write the failing tests first.
</details>

<details>
<summary>2. Why does `demo_07.py` use `asyncio.Semaphore(4)` around `backend.summarize(...)`?</summary>

To cap concurrent in-flight model calls so a burst of requests does not overwhelm the backend or hit rate limits.
</details>

<details>
<summary>3. What HTTP status code does `summarize` return if all retry attempts time out?</summary>

`504 Gateway Timeout` (`HTTPException(status_code=504, detail="Model timed out")`).
</details>

<details>
<summary>4. Why is `await asyncio.sleep(0.02)` used for retry backoff instead of `time.sleep(0.02)`?</summary>

`asyncio.sleep` yields control back to the event loop so other requests continue running, whereas `time.sleep` blocks the entire event loop.
</details>

<details>
<summary>5. Why should you document what the assistant got wrong during the build?</summary>

It reveals recurring failure modes (such as missing bounds or blocking I/O) and improves both your review checklist and future prompts.
</details>

<details>
<summary>6. True or False: Once `httpx.ASGITransport` tests pass with a fake backend, you never need to verify streaming over a real ASGI server like Uvicorn.</summary>

False. In-memory `ASGITransport` is great for fast contract tests, but real-socket streaming and proxy buffering should also be verified against Uvicorn.
</details>

Practice the full 16-question set: [Quiz: Capstone: A Small AI Service, Built with an Assistant](/practice/quiz/genai-27-07-capstone-a-small-ai-service-built-with-an-assistant/)

## References

- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [Python `asyncio` Documentation](https://docs.python.org/3/library/asyncio.html)
- [Pydantic v2 Documentation](https://docs.pydantic.dev/latest/)
- [pytest Documentation](https://docs.pytest.org/en/stable/)

## Summary

You have completed Track 27: from bounding context and reviewing AI-written Python, to typing and validating data models, running bounded async calls, serving and streaming with FastAPI, and shipping a tested capstone service.

---

Previous: [Testing and Packaging an AI Service](../06-testing-and-packaging-an-ai-service/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
