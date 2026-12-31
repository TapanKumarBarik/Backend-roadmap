# Serving a Model with FastAPI

**Track 27: AI-Assisted Development and Python for AI · Lesson 5 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (Python 3.10+)

> [!sixty]
> 1. **Separate HTTP transport from model logic.** Routes parse Pydantic request models, call an injected client, and return Pydantic response models.
> 2. **Use `Depends(...)` for settings and clients.** Dependency injection lets you share connection pools in production and swap in fakes during tests with `app.dependency_overrides`.
> 3. **Expose `/healthz` (liveness) and `/readyz` (readiness).** Keep `/healthz` fast and dependency-free; check model/client readiness in `/readyz`.
> 4. **Validate payloads at the route edge.** FastAPI turns Pydantic `Field(...)` violations into `422 Unprocessable Entity` before your model client is ever called.
> 5. **Run with a production ASGI server.** Use `uvicorn` (or `gunicorn -k uvicorn.workers.UvicornWorker`) with explicit worker counts and timeouts—never `fastapi dev` in production.

> [!key]
> A clean FastAPI AI service keeps routes thin: Pydantic validates the boundary, `Depends` supplies the settings and async model client, and an ASGI server manages workers and graceful shutdown.

<!-- play: genai-api-bucket -->

## Why this matters

Turning a Python script into an HTTP service is where prototypes meet real traffic. Without clear boundaries, routes end up constructing new `httpx.AsyncClient` objects on every request (leaking sockets), hardcoding settings, and returning unvalidated dicts. FastAPI's Pydantic integration and `Depends` system give you automatic request validation, OpenAPI schemas, and clean dependency wiring out of the box.

In this lesson, you will cover:
- Routes, request and response models
- Dependency injection for clients and settings
- Running it with a production server

## How it works

```mermaid
flowchart LR
    A["HTTP Request JSON"] --> B["FastAPI Route + Pydantic Request"]
    B -->|Invalid| C["422 Validation Error"]
    B -->|Valid| D["Depends: get_settings & get_client"]
    D --> E["Async Model Client"]
    E --> F["Pydantic Response Model -> 200 JSON"]
```

### Worked example: `/healthz` and `POST /v1/classify`

Our service defines:
- `ClassifyRequest(text=Field(min_length=3, max_length=500))` and `ClassifyResponse(model, label, confidence)`.
- `get_settings()` and `get_client(settings=Depends(get_settings))`, so the route never instantiates clients directly.
- `GET /healthz` returning `{"status": "ok"}` for container orchestrators.

When a client sends `{"text": "hi"}` (2 characters), FastAPI rejects it with `422` (`string_too_short`) without invoking `client.classify`. When a client sends `{"text": "API outage in eu-west"}`, it returns `200` with the typed `ClassifyResponse`.

## Build it step by step

Save this script as `demo_04.py` and run it (requires `fastapi` and `httpx`). It uses `httpx.ASGITransport` to exercise the FastAPI routes in-process without binding a port.

```python
"""Lesson 04 demo: FastAPI model service with Depends and httpx ASGITransport."""
import asyncio
from typing import Annotated
from fastapi import Depends, FastAPI
import httpx
from pydantic import BaseModel, Field


class Settings(BaseModel):
    model_name: str = "demo-classifier-v1"


class EchoModelClient:
    def __init__(self, model_name: str) -> None:
        self.model_name = model_name

    async def classify(self, text: str) -> tuple[str, float]:
        label = "urgent" if "outage" in text.lower() else "normal"
        return label, 0.94 if label == "urgent" else 0.81


class ClassifyRequest(BaseModel):
    text: str = Field(min_length=3, max_length=500)


class ClassifyResponse(BaseModel):
    model: str
    label: str
    confidence: float


def get_settings() -> Settings:
    return Settings()


def get_client(settings: Annotated[Settings, Depends(get_settings)]) -> EchoModelClient:
    return EchoModelClient(settings.model_name)


app = FastAPI(title="Track 27 Demo Service")


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/v1/classify", response_model=ClassifyResponse)
async def classify(
    payload: ClassifyRequest,
    client: Annotated[EchoModelClient, Depends(get_client)],
) -> ClassifyResponse:
    label, confidence = await client.classify(payload.text)
    return ClassifyResponse(model=client.model_name, label=label, confidence=confidence)


async def main() -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        r_health = await client.get("/healthz")
        r_ok = await client.post("/v1/classify", json={"text": "API outage in eu-west"})
        r_bad = await client.post("/v1/classify", json={"text": "hi"})
        print("GET /healthz:", r_health.status_code, r_health.json())
        print("POST /v1/classify (valid):", r_ok.status_code, r_ok.json())
        print("POST /v1/classify (short):", r_bad.status_code, r_bad.json()["detail"][0]["type"])


if __name__ == "__main__":
    asyncio.run(main())
```

Observed output:

```text
GET /healthz: 200 {'status': 'ok'}
POST /v1/classify (valid): 200 {'model': 'demo-classifier-v1', 'label': 'urgent', 'confidence': 0.94}
POST /v1/classify (short): 422 string_too_short
```

To run this app with a production ASGI server:

```bash
uvicorn demo_04:app --host 0.0.0.0 --port 8000 --workers 2
```

## Common mistakes and debugging

- **Creating a new `httpx.AsyncClient` inside every request:** This skips connection pooling and can exhaust ephemeral ports under load. Create shared clients in FastAPI's `lifespan` context manager and inject them via `Depends`.
- **Running `uvicorn --reload` in production:** File-watching adds overhead and restarts workers unexpectedly. Never use `--reload` outside local development.
- **Returning raw `dict` without `response_model`:** You lose response validation and risk leaking internal fields in the API output.
- **Putting heavy model inference inside `async def` without offloading:** CPU-bound local inference blocks the event loop; use `def` (threadpool) or an async remote API client.

## Interview practice

1. **Question:** Why use FastAPI `Depends` for the model client instead of importing a global variable directly inside the route?
   - **Answer:** `Depends` decouples route handlers from concrete implementations, enables `app.dependency_overrides` in tests without monkeypatching, and composes cleanly with `get_settings`.
2. **Question:** What is the difference between `/healthz` and `/readyz` in an AI service?
   - **Answer:** `/healthz` (liveness) checks that the ASGI process is alive and responsive; `/readyz` (readiness) verifies that required dependencies (loaded model weights, config, or upstream client) are ready to serve traffic.
3. **Question:** When should a FastAPI route be `async def` vs. plain `def`?
   - **Answer:** Use `async def` when awaiting non-blocking async I/O (like `httpx.AsyncClient`). Use plain `def` when calling synchronous blocking code so FastAPI runs it in a worker threadpool instead of blocking the event loop.

> [!cheatsheet]
> - **Route contract:** `@app.post("/v1/...", response_model=OutModel)` + `payload: InModel`.
> - **DI:** `client: Annotated[Client, Depends(get_client)]`.
> - **Lifecycle:** Create/close shared `httpx.AsyncClient` in `lifespan`.
> - **Production run:** `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2`.

## Quiz

<details>
<summary>1. What HTTP status code does FastAPI return when `ClassifyRequest` fails `min_length=3`?</summary>

`422 Unprocessable Entity` with a structured JSON `detail` list describing the validation failure.
</details>

<details>
<summary>2. Why is `Annotated[EchoModelClient, Depends(get_client)]` useful for testing?</summary>

Tests can replace `get_client` via `app.dependency_overrides[get_client] = ...` without modifying route code or patching module globals.
</details>

<details>
<summary>3. Where should a shared `httpx.AsyncClient` be created and closed in a production FastAPI app?</summary>

Inside the FastAPI `lifespan` async context manager so one connection pool is reused across requests and closed cleanly on shutdown.
</details>

<details>
<summary>4. What happens if you run `uvicorn app:app --reload` in a production container?</summary>

It runs a single-process file watcher meant for local development, wasting CPU and risking unexpected restarts.
</details>

<details>
<summary>5. Why specify `response_model=ClassifyResponse` on a route?</summary>

FastAPI validates and serializes the return value against `ClassifyResponse`, preventing accidental extra fields and generating accurate OpenAPI docs.
</details>

<details>
<summary>6. True or False: Declaring a route as `async def` automatically makes synchronous `requests.get()` calls non-blocking.</summary>

False. Synchronous I/O inside `async def` blocks the event loop; only `await` on async-native libraries is non-blocking.
</details>

Practice the full 16-question set: [Quiz: Serving a Model with FastAPI](/practice/quiz/genai-27-04-serving-a-model-with-fastapi/)

## References

- [FastAPI — Dependencies](https://fastapi.tiangolo.com/tutorial/dependencies/)
- [FastAPI — Lifespan Events](https://fastapi.tiangolo.com/advanced/events/)
- [Uvicorn Deployment documentation](https://www.uvicorn.org/deployment/)

## Summary

Serving a model with FastAPI cleanly separates HTTP validation (Pydantic), wiring (`Depends` + `lifespan`), and async model calls, all hosted behind a production ASGI server like Uvicorn.

---

Previous: [Async Python for Model Calls](../03-async-python-for-model-calls/README.md) · Next: [Streaming Responses](../05-streaming-responses/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
