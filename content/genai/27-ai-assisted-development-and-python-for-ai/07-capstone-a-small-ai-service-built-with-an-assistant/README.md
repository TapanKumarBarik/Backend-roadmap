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

Building a small service end-to-end with a coding assistant tests whether you can keep architectural control across multiple moving parts. When you combine Pydantic schemas, `asyncio.Semaphore`, retries, FastAPI routes, and SSE streaming, an unreviewed assistant will often mix sync and async calls or drop error handling. Following a tests-first, step-by-step workflow lets you ship fast without surrendering correctness.

In this lesson, you will cover:
- Plan it and write the tests first
- Build it with an assistant, reviewing each step
- Report what the assistant got wrong

## How it works

```mermaid
flowchart TD
    A["1. Plan: Schemas, Limits, Routes, SSE"] --> B["2. Write Failing Contract Tests"]
    B --> C["3. Prompt Assistant: Step 1 (Models & Client)"]
    C --> D["4. Review & Test Step 1"]
    D --> E["5. Prompt Assistant: Step 2 (FastAPI + SSE)"]
    E --> F["6. Review, Fix Assistant Bugs & Report"]
```

### Worked example: what the assistant got wrong on the capstone

When asked to build `POST /v1/summarize` and `GET /v1/summarize/stream`, a typical first assistant draft makes three mistakes you catch during review:
1. **Blocking sleep in retry:** It wrote `time.sleep(0.02)` instead of `await asyncio.sleep(0.02)` inside `async def summarize`, freezing the event loop during retries.
2. **Unbounded concurrency:** It omitted `asyncio.Semaphore`, allowing unlimited concurrent calls to the backend.
3. **Missing terminal SSE marker:** It forgot `data: [DONE]\n\n` at the end of `/v1/summarize/stream`, leaving clients unsure whether the stream completed or dropped.

Catching and fixing these three issues in review—and logging them in a short "what the assistant got wrong" note—completes the engineering loop.

## Build it step by step

Save this complete capstone service and test runner as `demo_07.py` and run it (requires `fastapi` and `httpx`).

```python
"""Lesson 07 capstone demo: small AI service with async semaphore, retry, SSE, and tests."""
import asyncio
import json
from collections.abc import AsyncIterator
from typing import Annotated, Literal, Protocol
from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import StreamingResponse
import httpx
from pydantic import BaseModel, Field


class SummarizeRequest(BaseModel):
    text: str = Field(min_length=10, max_length=1000)
    tone: Literal["concise", "bullet"] = "concise"


class SummarizeResponse(BaseModel):
    summary: str
    attempts: int


class BackendClient(Protocol):
    async def summarize(self, prompt: str, attempt: int) -> str: ...


class FlakyFakeBackend:
    def __init__(self, fail_first: bool = True) -> None:
        self.fail_first = fail_first

    async def summarize(self, prompt: str, attempt: int) -> str:
        await asyncio.sleep(0.01)
        if self.fail_first and attempt == 1:
            raise TimeoutError("transient timeout")
        return f"[{attempt}] Summary of: {prompt[:28]}..."


def get_backend() -> BackendClient:
    return FlakyFakeBackend(fail_first=True)


app = FastAPI(title="Capstone AI Service")
SEM = asyncio.Semaphore(4)


@app.post("/v1/summarize", response_model=SummarizeResponse)
async def summarize(
    req: SummarizeRequest,
    backend: Annotated[BackendClient, Depends(get_backend)],
) -> SummarizeResponse:
    prompt = f"tone={req.tone}: {req.text}"
    for attempt in range(1, 3):
        try:
            async with SEM:
                text = await asyncio.wait_for(backend.summarize(prompt, attempt), timeout=0.2)
            return SummarizeResponse(summary=text, attempts=attempt)
        except TimeoutError:
            if attempt == 2:
                raise HTTPException(status_code=504, detail="Model timed out")
            await asyncio.sleep(0.02)
    raise HTTPException(status_code=504, detail="Model timed out")


@app.get("/v1/summarize/stream")
async def summarize_stream(text: str) -> StreamingResponse:
    async def events() -> AsyncIterator[str]:
        for word in text.split()[:4]:
            yield f"data: {json.dumps({'token': word})}\n\n"
            await asyncio.sleep(0.01)
        yield "data: [DONE]\n\n"

    return StreamingResponse(events(), media_type="text/event-stream")


async def main() -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        r_sum = await client.post(
            "/v1/summarize",
            json={"text": "Async FastAPI services use Semaphore and timeouts."},
        )
        print("POST /v1/summarize:", r_sum.status_code, r_sum.json())

        streamed: list[str] = []
        async with client.stream(
            "GET", "/v1/summarize/stream", params={"text": "Plan tests first always"}
        ) as resp:
            async for line in resp.aiter_lines():
                if line:
                    streamed.append(line)
        print("GET /v1/summarize/stream:", streamed)


if __name__ == "__main__":
    asyncio.run(main())
```

Observed output:

```text
POST /v1/summarize: 200 {'summary': '[2] Summary of: tone=concise: Async FastAPI ...', 'attempts': 2}
GET /v1/summarize/stream: ['data: {"token": "Plan"}', 'data: {"token": "tests"}', 'data: {"token": "first"}', 'data: {"token": "always"}', 'data: [DONE]']
```

## Common mistakes and debugging

- **Prompting the whole capstone in one message:** Break it into schemas, async client, REST endpoint, and SSE endpoint, testing each piece before moving on.
- **Forgetting `504` vs `502` distinction:** Map upstream timeouts to `504 Gateway Timeout` and invalid responses/upstream `503`s to `502 Bad Gateway`.
- **Skipping the "what the assistant got wrong" post-mortem:** If you don't note recurring mistakes (like `time.sleep` in `async def`), you'll miss them in the next PR.

## Interview practice

1. **Question:** Walk through how you would build a new AI microservice from scratch using a coding assistant.
   - **Answer:** Start by defining the Pydantic request/response schemas and writing contract tests with a `FakeModelClient`. Then prompt the assistant step by step (async client with `Semaphore` and `wait_for`, FastAPI routes with `Depends`, SSE streaming with `[DONE]` and cleanup), running tests and reviewing every diff for blocking I/O or swallowed errors.
2. **Question:** Why does `POST /v1/summarize` return `attempts: 2` in the capstone demo?
   - **Answer:** `FlakyFakeBackend` raises `TimeoutError` on `attempt == 1`; the retry loop catches `TimeoutError`, sleeps asynchronously outside the `Semaphore`, and succeeds on `attempt == 2`.
3. **Question:** What are the most common bugs to report when reviewing an assistant-built FastAPI AI service?
   - **Answer:** Blocking calls (`time.sleep`, `requests`) inside `async def`, missing concurrency/timeout bounds, unmasked secrets, and missing SSE `\n\n` or `[DONE]` framing.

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
