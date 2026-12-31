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

If your test suite calls a real LLM endpoint, CI breaks whenever the provider has a blip, costs scale with every commit, and flaky outputs mask real regressions in your Python code. By testing against a `FakeModelClient` that implements your `Protocol`, you verify prompt construction, Pydantic parsing, and HTTP error mapping in milliseconds—and then ship the exact same code inside a deterministic Docker container.

In this lesson, you will cover:
- Testing with a fake model
- Contract tests for prompts and outputs
- Containerising the service

## How it works

```mermaid
flowchart LR
    A["Contract Test Suite"] --> B["app.dependency_overrides[get_model_client]"]
    B --> C["FakeModelClient (valid / bad JSON / error)"]
    C --> D["Assert Prompt Sent + HTTP Status + Schema"]
    D --> E["Container Build (python:3.12-slim, non-root, no .env)"]
```

### Worked example: three contract tests with `FakeModelClient`

In `demo_06.py`, `get_model_client` raises `RuntimeError` if unconfigured. In tests, we override it with `FakeModelClient`:
1. **Valid JSON + Prompt Contract:** Returns `{"sentiment": "positive"}`, asserts HTTP `200`, and verifies `fake_ok.seen_prompts` received the exact formatted prompt.
2. **Malformed Model Output:** Returns `"not json"`, asserts HTTP `502` with `"Invalid model JSON"` (never a `500` crash).
3. **Upstream Failure:** Raises `UpstreamError("upstream 503")`, asserts HTTP `502` with `"Model backend unavailable"`.

## Build it step by step

Save this script as `demo_06.py` and run it (requires `fastapi` and `httpx`).

```python
"""Lesson 06 demo: testing an AI service with FakeModelClient and contract checks."""
import asyncio
from typing import Annotated, Protocol
from fastapi import Depends, FastAPI, HTTPException
import httpx
from pydantic import BaseModel, Field


class ModelClient(Protocol):
    async def complete(self, prompt: str) -> str: ...


class UpstreamError(RuntimeError):
    pass


class FakeModelClient:
    def __init__(self, reply: str | None = None, fail: bool = False) -> None:
        self.reply = reply or '{"sentiment": "positive"}'
        self.fail = fail
        self.seen_prompts: list[str] = []

    async def complete(self, prompt: str) -> str:
        self.seen_prompts.append(prompt)
        if self.fail:
            raise UpstreamError("upstream 503")
        return self.reply


class AnalyzeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=200)


class AnalyzeResponse(BaseModel):
    sentiment: str


def get_model_client() -> ModelClient:
    raise RuntimeError("Production client not configured in unit tests")


app = FastAPI()


@app.post("/v1/analyze", response_model=AnalyzeResponse)
async def analyze(
    req: AnalyzeRequest,
    client: Annotated[ModelClient, Depends(get_model_client)],
) -> AnalyzeResponse:
    prompt = f"Classify sentiment as positive or negative: {req.text}"
    try:
        raw = await client.complete(prompt)
        return AnalyzeResponse.model_validate_json(raw)
    except UpstreamError as exc:
        raise HTTPException(status_code=502, detail="Model backend unavailable") from exc
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="Invalid model JSON") from exc


async def run_contract_tests() -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        fake_ok = FakeModelClient(reply='{"sentiment": "positive"}')
        app.dependency_overrides[get_model_client] = lambda: fake_ok
        r1 = await client.post("/v1/analyze", json={"text": "Fast tests!"})
        assert r1.status_code == 200 and r1.json() == {"sentiment": "positive"}
        assert fake_ok.seen_prompts == ["Classify sentiment as positive or negative: Fast tests!"]

        app.dependency_overrides[get_model_client] = lambda: FakeModelClient(reply="not json")
        r2 = await client.post("/v1/analyze", json={"text": "Broken output"})
        assert r2.status_code == 502 and r2.json()["detail"] == "Invalid model JSON"

        app.dependency_overrides[get_model_client] = lambda: FakeModelClient(fail=True)
        r3 = await client.post("/v1/analyze", json={"text": "Downstream down"})
        assert r3.status_code == 502 and r3.json()["detail"] == "Model backend unavailable"
        app.dependency_overrides.clear()

    print("Contract test 1 (200 + prompt check):", r1.status_code, r1.json())
    print("Contract test 2 (bad model JSON -> 502):", r2.status_code, r2.json())
    print("Contract test 3 (upstream error -> 502):", r3.status_code, r3.json())


if __name__ == "__main__":
    asyncio.run(run_contract_tests())
```

Observed output:

```text
Contract test 1 (200 + prompt check): 200 {'sentiment': 'positive'}
Contract test 2 (bad model JSON -> 502): 502 {'detail': 'Invalid model JSON'}
Contract test 3 (upstream error -> 502): 502 {'detail': 'Model backend unavailable'}
```

A minimal production `Dockerfile` for this service:

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ ./app/
RUN useradd --create-home appuser
USER appuser
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

## Common mistakes and debugging

- **Forgetting `app.dependency_overrides.clear()` after tests:** Overrides leak into subsequent tests in the same `pytest` session. Put `app.dependency_overrides.clear()` in a `pytest` fixture `yield` teardown.
- **Returning `500 Internal Server Error` on malformed LLM output:** Always catch `ValidationError`/`ValueError` when parsing model output and return `502 Bad Gateway` (or retry).
- **Copying `.env` into Docker images:** `COPY . .` without `.dockerignore` bakes local API keys into image layers. Always add `.env*` and `.venv/` to `.dockerignore`.
- **Running containers as `root`:** Create and switch to a non-root user (`USER appuser`) to limit blast radius.

## Interview practice

1. **Question:** How do you test an AI service deterministically without paying for LLM calls in CI?
   - **Answer:** Define a `ModelClient` `Protocol`, inject it via FastAPI `Depends`, and override it in tests with a `FakeModelClient` that records `seen_prompts` and returns canned valid, malformed, or failing responses.
2. **Question:** What is a contract test for an AI endpoint?
   - **Answer:** A test that verifies the boundary invariants: the exact prompt template sent to the model, the response schema returned to the caller, and the HTTP error mapping when the model returns invalid JSON or fails.
3. **Question:** Name three essentials of a production `Dockerfile` for a Python AI service.
   - **Answer:** Pinned dependencies (`requirements.txt` / lockfile), `.dockerignore` excluding `.env`/caches, and running as a non-root user.

> [!cheatsheet]
> - **Test double:** `FakeModelClient` recording `seen_prompts` + simulating errors.
> - **FastAPI override:** `app.dependency_overrides[dep] = lambda: fake` + `.clear()` in teardown.
> - **Error mapping:** Upstream failure / bad model JSON -> `502` (not unhandled `500`).
> - **Container hygiene:** `python:3.12-slim`, `--no-cache-dir`, `.dockerignore`, `USER appuser`.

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

Testing and packaging an AI service relies on `Protocol`-based `FakeModelClient` contract tests with `dependency_overrides` and clean, non-root Docker images with `.dockerignore` protecting secrets.

---

Previous: [Streaming Responses](../05-streaming-responses/README.md) · Next: [Capstone: A Small AI Service, Built with an Assistant](../07-capstone-a-small-ai-service-built-with-an-assistant/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
