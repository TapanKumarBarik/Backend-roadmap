# Testing and Packaging an AI Service

**Track 27: AI-Assisted Development and Python for AI · Lesson 7 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (Python 3.10+)

> [!sixty]
> 1. **Never hit live LLM APIs in unit tests.** Live calls are slow, non-deterministic, and cost money; inject a `FakeModelClient` via `app.dependency_overrides`.
> 2. **Write contract tests for prompts and outputs.** Assert that your route builds the expected prompt, parses valid JSON, and maps malformed model JSON or upstream errors to clean `502`/`504` responses.
> 3. **Keep fake clients honest.** Test both happy paths and realistic failures (malformed JSON, timeouts, `503` errors).
> 4. **Package with pinned dependencies and a non-root user.** Use a slim Python base image, `pip install --no-cache-dir`, and `USER appuser` in your `Dockerfile`.
> 5. **Bake `/healthz` into the container.** Configure `HEALTHCHECK` and never copy `.env` or API keys into the image layer.

> [!key]
> A reliable AI service separates deterministic unit/contract tests (using `FakeModelClient` and `dependency_overrides`) from live smoke checks, and packages the app into a reproducible, non-root container image.

<!-- play: genai-lc-stream -->

## Why this matters

If your test suite calls a real LLM endpoint, CI breaks whenever the provider has a blip, costs scale with every commit, and flaky outputs mask real regressions in your Python code. Worse, live endpoints rarely fail on command—so your error-mapping paths for malformed JSON, `503` outages, and `504` timeouts go untested until they crash in production with an unhandled `500 Internal Server Error`.

By testing against a `FakeModelClient` that implements your `ModelClient` `Protocol`, you verify prompt construction, Pydantic parsing, and HTTP error mapping (`422` / `502` / `504`) in milliseconds—and then ship the exact same code inside a deterministic, non-root Docker container with `.dockerignore` protecting your secrets.

In this lesson, you will cover:
- Testing with a fake model (`Protocol` + `dependency_overrides`)
- Contract tests for prompts, outputs, and upstream error mapping
- Containerising and packaging the service safely

## How it works

### Deterministic Contract Testing vs. Live Smoke Checks

Your CI pipeline should run fast, deterministic **contract tests** on every commit using `FakeModelClient`, and reserve **live smoke tests** (1–2 cheap calls) for post-deploy verification or nightly runs:

```mermaid
flowchart LR
    A["Contract Test Suite"] --> B["app.dependency_overrides[get_model_client]"]
    B --> C["FakeModelClient (valid / bad JSON / error / timeout)"]
    C --> D["Assert Prompt Sent + HTTP Status (200/502/504) + Schema"]
    D --> E["Container Build (python:3.12-slim, non-root, no .env)"]
```

### Container Build & Security Hygiene Pipeline

A clean `Dockerfile` separates dependency installation (cached layer) from application code, strips `.env` and `.venv` via `.dockerignore`, and drops root privileges before starting Uvicorn:

```mermaid
flowchart TD
    Ctx["Build Context + .dockerignore (excludes .env, .venv, .git)"] --> Base["FROM python:3.12-slim"]
    Base --> Deps["COPY requirements.txt -> pip install --no-cache-dir"]
    Deps --> App["COPY app/ ./app/"]
    App --> User["RUN useradd appuser -> USER appuser"]
    User --> Run["HEALTHCHECK /healthz + CMD uvicorn"]
```

### Structured Comparison: Test Doubles for AI Services

| Strategy | Speed & Cost | Determinism | What It Proves | Where It Belongs |
| :--- | :--- | :--- | :--- | :--- |
| **`FakeModelClient` (`Protocol`)** | <1ms, \$0 | 100% deterministic | Prompt formatting, schema parsing, `502`/`504` error mapping | Every PR / unit & contract test suite |
| **Recorded Replay / Cassette** | ~5ms, \$0 | Deterministic for recorded prompts | Parsing of real historical provider payloads & edge headers | Regression tests for tricky provider response shapes |
| **`unittest.mock.patch`** | <1ms, \$0 | Deterministic, but brittle | Only that a specific internal function was called | Avoid when `Depends` + `Protocol` is available |
| **Live LLM API Smoke Test** | 1–5s per call, \$ | Non-deterministic | API key validity, model availability, real network/TLS | Manual pre-release or scheduled staging canary only |

### Constructed Engineering Scenario: The `.env` Layer Leak & Unhandled `500`

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):** A team ships a FastAPI sentiment service in Docker. Two issues surface in the same week: (1) a security scan flags an active `OPENAI_API_KEY` inside the pushed container image history, and (2) when the upstream LLM returns `"Sure! Here is the JSON: {\"sentiment\": \"positive\"}"` (markdown prose instead of raw JSON), the endpoint crashes with an unhandled `500 Internal Server Error` and triggers a PagerDuty alert.
>
> **What went wrong:** The `Dockerfile` ran `COPY . .` without a `.dockerignore` file, copying the developer's local `.env` into an image layer (even though runtime env vars overrode it later, the secret remained in `docker history`). Meanwhile, the test suite only tested `FakeModelClient(reply='{"sentiment": "positive"}')`—never malformed or prose-wrapped model output.
>
> **Root cause:** Missing `.dockerignore` secret exclusions and missing negative contract tests for non-JSON / invalid-schema model replies.
>
> **Fix:** Add `.env*`, `.venv/`, `.git/`, and `__pycache__/` to `.dockerignore`, run the container as a non-root `appuser`, and add contract tests verifying that malformed model JSON maps to `502 Bad Gateway` and upstream timeouts map to `504 Gateway Timeout`.

### Worked example: five contract tests with `FakeModelClient`

In `demo_06.py`, `handle_analyze` formats the prompt and maps every failure mode to an explicit HTTP status:
1. **Valid JSON + Prompt Contract:** Returns `{"sentiment": "positive"}`, asserts HTTP `200`, and verifies `fake_ok.seen_prompts` received the exact formatted prompt.
2. **Malformed Model Output:** Returns `"not json"`, asserts HTTP `502` with `"Invalid model JSON"` (never a `500` crash).
3. **Valid JSON, Invalid Label:** Returns `'{"sentiment": "unknown"}'`, asserts HTTP `502` with `"Invalid model JSON"`.
4. **Upstream Failure:** Raises `UpstreamError("upstream 503")`, asserts HTTP `502` with `"Model backend unavailable"`.
5. **Upstream Timeout:** Raises `TimeoutError("upstream timed out")`, asserts HTTP `504` with `"Model backend timed out"`.

### `pytest` Fixture Pattern for `dependency_overrides`

In a real `pytest` suite, use a `yield` fixture so `app.dependency_overrides.clear()` always runs even when an assertion fails:

```python
import pytest
import httpx

@pytest.fixture
async def test_client():
    fake = FakeModelClient()
    app.dependency_overrides[get_model_client] = lambda: fake
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            yield client, fake
    finally:
        app.dependency_overrides.clear()
```

### Multi-Stage Docker Builds and CI Gate Ordering

For services that compile native wheels or use `uv` / `poetry`, a **two-stage `Dockerfile`** keeps compilers (`gcc`, `build-essential`) out of the runtime image, shrinking attack surface and image size from ~900 MB to ~150 MB. Run your CI checks in fail-fast order:
1. **Lint & Format (`ruff check`)** — ~1 second.
2. **Static Type Check (`mypy` / `pyright`)** — ~3 seconds.
3. **Unit & Contract Tests (`pytest` with `FakeModelClient`)** — ~2 seconds, \$0 API cost.
4. **Container Build & `.dockerignore` Audit** — verifies the exact artifact you will deploy.

## Build it step by step

Save this script as `demo_06.py` and run it with Python 3.10+ (stdlib only). It exercises all five contract tests plus a `.dockerignore` packaging hygiene check.

```python
"""Lesson 06 demo: stdlib AI service contract tests with FakeModelClient and packaging hygiene."""
import asyncio
from dataclasses import dataclass
import json
from typing import Any, Literal, Protocol


class ModelClient(Protocol):
    async def complete(self, prompt: str) -> str: ...


class UpstreamError(RuntimeError):
    pass


class FakeModelClient:
    def __init__(
        self,
        reply: str | None = None,
        fail: bool = False,
        timeout: bool = False,
    ) -> None:
        self.reply = reply or '{"sentiment": "positive"}'
        self.fail = fail
        self.timeout = timeout
        self.seen_prompts: list[str] = []

    async def complete(self, prompt: str) -> str:
        self.seen_prompts.append(prompt)
        if self.timeout:
            raise TimeoutError("upstream timed out")
        if self.fail:
            raise UpstreamError("upstream 503")
        return self.reply


@dataclass(frozen=True)
class HttpResponse:
    status_code: int
    body: dict[str, Any]


ALLOWED_SENTIMENTS: frozenset[str] = frozenset({"positive", "negative", "neutral"})


async def handle_analyze(payload: dict[str, Any], client: ModelClient) -> HttpResponse:
    text = payload.get("text")
    if not isinstance(text, str) or not (1 <= len(text.strip()) <= 200):
        return HttpResponse(422, {"detail": "text must be 1..200 chars"})

    prompt = f"Classify sentiment as positive, negative, or neutral: {text.strip()}"
    try:
        raw = await client.complete(prompt)
        data = json.loads(raw)
        sentiment: Literal["positive", "negative", "neutral"] = data["sentiment"]
        if sentiment not in ALLOWED_SENTIMENTS:
            raise ValueError("unexpected sentiment value")
        return HttpResponse(200, {"sentiment": sentiment})
    except TimeoutError:
        return HttpResponse(504, {"detail": "Model backend timed out"})
    except UpstreamError:
        return HttpResponse(502, {"detail": "Model backend unavailable"})
    except (json.JSONDecodeError, KeyError, TypeError, ValueError):
        return HttpResponse(502, {"detail": "Invalid model JSON"})


def check_dockerignore(content: str) -> list[str]:
    required = {".env", ".venv", "__pycache__", ".git"}
    present = {line.strip().rstrip("/") for line in content.splitlines() if line.strip() and not line.startswith("#")}
    return sorted(required - present)


async def run_contract_tests() -> None:
    # 1. Happy path + prompt contract verification
    fake_ok = FakeModelClient(reply='{"sentiment": "positive"}')
    r1 = await handle_analyze({"text": "Fast tests!"}, fake_ok)
    assert r1.status_code == 200 and r1.body == {"sentiment": "positive"}
    assert fake_ok.seen_prompts == ["Classify sentiment as positive, negative, or neutral: Fast tests!"]

    # 2. Malformed JSON from model -> 502 (not 500)
    r2 = await handle_analyze({"text": "Broken output"}, FakeModelClient(reply="not json"))
    assert r2.status_code == 502 and r2.body["detail"] == "Invalid model JSON"

    # 3. Valid JSON but wrong schema value -> 502
    r3 = await handle_analyze({"text": "Wrong label"}, FakeModelClient(reply='{"sentiment": "unknown"}'))
    assert r3.status_code == 502 and r3.body["detail"] == "Invalid model JSON"

    # 4. Upstream 503 -> 502
    r4 = await handle_analyze({"text": "Downstream down"}, FakeModelClient(fail=True))
    assert r4.status_code == 502 and r4.body["detail"] == "Model backend unavailable"

    # 5. Upstream timeout -> 504
    r5 = await handle_analyze({"text": "Slow backend"}, FakeModelClient(timeout=True))
    assert r5.status_code == 504 and r5.body["detail"] == "Model backend timed out"

    # 6. Packaging hygiene: .dockerignore check
    sample_dockerignore = ".git\n.env\n.venv/\n__pycache__/\n"
    missing = check_dockerignore(sample_dockerignore)
    assert missing == [], f"Missing .dockerignore entries: {missing}"

    print("Contract test 1 (200 + prompt check):", r1.status_code, r1.body)
    print("Contract test 2 (bad model JSON -> 502):", r2.status_code, r2.body)
    print("Contract test 3 (invalid label -> 502):", r3.status_code, r3.body)
    print("Contract test 4 (upstream error -> 502):", r4.status_code, r4.body)
    print("Contract test 5 (upstream timeout -> 504):", r5.status_code, r5.body)
    print("Dockerignore hygiene missing entries:", missing)
    print("All Lesson 06 assertions passed.")


if __name__ == "__main__":
    asyncio.run(run_contract_tests())
```

Observed output:

```text
Contract test 1 (200 + prompt check): 200 {'sentiment': 'positive'}
Contract test 2 (bad model JSON -> 502): 502 {'detail': 'Invalid model JSON'}
Contract test 3 (invalid label -> 502): 502 {'detail': 'Invalid model JSON'}
Contract test 4 (upstream error -> 502): 502 {'detail': 'Model backend unavailable'}
Contract test 5 (upstream timeout -> 504): 504 {'detail': 'Model backend timed out'}
Dockerignore hygiene missing entries: []
All Lesson 06 assertions passed.
```

A minimal production `Dockerfile` and `.dockerignore` for this service:

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ ./app/
RUN useradd --create-home appuser
USER appuser
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/healthz')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
```

## Common mistakes and debugging

- **Forgetting `app.dependency_overrides.clear()` after tests:** Overrides leak into subsequent tests in the same `pytest` session. Put `app.dependency_overrides.clear()` in a `pytest` fixture `yield` teardown.
- **Returning `500 Internal Server Error` on malformed LLM output:** Always catch `ValidationError`/`ValueError`/`JSONDecodeError` when parsing model output and return `502 Bad Gateway` (or retry).
- **Copying `.env` into Docker images:** `COPY . .` without `.dockerignore` bakes local API keys into image layers. Always add `.env*`, `.venv/`, `.git/`, and `__pycache__/` to `.dockerignore`.
- **Running containers as `root`:** Create and switch to a non-root user (`USER appuser`) to limit blast radius if the service is compromised.
- **Installing unpinned dependencies (`fastapi` without `==`):** An unpinned `requirements.txt` or missing lockfile can pull a breaking minor/major release during a rebuild and break production unexpectedly.

## Interview practice

1. **Question:** How do you test an AI service deterministically without paying for LLM calls in CI?
   - **Answer:** Define a `ModelClient` `Protocol`, inject it via FastAPI `Depends`, and override it in tests with a `FakeModelClient` that records `seen_prompts` and returns canned valid, malformed, or failing responses.
2. **Question:** What is a contract test for an AI endpoint?
   - **Answer:** A test that verifies the boundary invariants: the exact prompt template sent to the model, the response schema returned to the caller, and the HTTP error mapping (`422` / `502` / `504`) when input is invalid or the model returns bad JSON or times out.
3. **Question:** Name three essentials of a production `Dockerfile` for a Python AI service.
   - **Answer:** Pinned dependencies (`requirements.txt` / lockfile), `.dockerignore` excluding `.env`/caches, and running as a non-root user (`USER appuser`) with a `HEALTHCHECK`.
4. **Question:** Why is `502 Bad Gateway` or `504 Gateway Timeout` better than `500` when the LLM returns invalid JSON or times out?
   - **Answer:** `502` and `504` accurately signal to callers, load balancers, and alerts that an *upstream dependency* failed or timed out, rather than an unhandled bug in your own API code.
5. **Question:** Why copy `requirements.txt` and run `pip install` *before* `COPY app/ ./app/` in a `Dockerfile`?
   - **Answer:** Docker caches each layer; installing dependencies before copying frequently changing application code lets rebuilds reuse the cached dependency layer and finish in seconds.
6. **Question:** If a `FakeModelClient` only ever returns valid JSON, what class of production bugs will your test suite miss?
   - **Answer:** It will miss unhandled `JSONDecodeError`, schema `ValidationError` on unexpected enum values, upstream `503`s, and `TimeoutError` handling—the exact paths that cause `500` crashes in production.

> [!cheatsheet]
> - **Test double:** `FakeModelClient` recording `seen_prompts` + simulating `503`/timeout/bad JSON.
> - **FastAPI override:** `app.dependency_overrides[dep] = lambda: fake` + `.clear()` in teardown.
> - **Error mapping:** Bad model JSON / `503` -> `502`; upstream timeout -> `504`.
> - **Container hygiene:** `python:3.12-slim`, pinned deps, `--no-cache-dir`, `.dockerignore`, `USER appuser`, `HEALTHCHECK`.

## Quiz

<details>
<summary>1. Why should unit tests use `FakeModelClient` instead of calling a real LLM API?</summary>

Real LLM calls are slow, expensive, and non-deterministic; `FakeModelClient` runs in milliseconds and lets you deterministically test edge cases like malformed JSON.
</details>

<details>
<summary>2. What should you always do in test teardown after setting `app.dependency_overrides`?</summary>

Call `app.dependency_overrides.clear()` so test overrides do not leak into other tests.
</details>

<details>
<summary>3. Why does `FakeModelClient` record `seen_prompts`?</summary>

So contract tests can assert that the endpoint formatted the prompt with the expected instructions and user input.
</details>

<details>
<summary>4. What HTTP status code is appropriate when the upstream LLM returns unparseable JSON?</summary>

`502 Bad Gateway`, indicating an invalid response from an upstream dependency rather than a client `400` or unhandled `500`.
</details>

<details>
<summary>5. Why is `.dockerignore` critical when building a container image with `COPY . .`?</summary>

It prevents local secrets (`.env`), virtual environments, and test artifacts from being baked into the Docker image layers.
</details>

<details>
<summary>6. True or False: Running a FastAPI container as `root` is recommended for production deployments.</summary>

False. Containers should run as a non-root user (`USER appuser`) to follow least-privilege security practices.
</details>

Practice the full 16-question set: [Quiz: Testing and Packaging an AI Service](/practice/quiz/genai-27-06-testing-and-packaging-an-ai-service/)

## References

- [FastAPI — Testing Dependencies with Overrides](https://fastapi.tiangolo.com/advanced/testing-dependencies/)
- [pytest — Fixtures documentation](https://docs.pytest.org/en/stable/how-to/fixtures.html)
- [Docker — Best practices for writing Dockerfiles](https://docs.docker.com/build/building/best-practices/)

## Summary

Testing and packaging an AI service relies on `Protocol`-based `FakeModelClient` contract tests with `dependency_overrides` (covering valid, malformed, `503`, and timeout paths) and clean, non-root Docker images with `.dockerignore` protecting secrets.

---

Previous: [Streaming Responses](../05-streaming-responses/README.md) · Next: [Capstone: A Small AI Service, Built with an Assistant](../07-capstone-a-small-ai-service-built-with-an-assistant/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
