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

Turning a Python script into an HTTP service is where prototypes meet real traffic. Without clear boundaries, routes end up constructing new `httpx.AsyncClient` objects on every request (leaking sockets and skipping TLS session reuse), hardcoding settings, and returning unvalidated dicts. FastAPI's Pydantic integration and `Depends` system give you automatic request validation, OpenAPI schemas, and clean dependency wiring out of the box.

Just as importantly, production container orchestrators (Kubernetes, Cloud Run, ECS) need two distinct signals: **is the process alive** (`/healthz`) and **is it ready to serve model requests** (`/readyz`). Conflating the two causes orchestrators to restart healthy containers during transient upstream slowness, or route live traffic to a worker whose model client hasn't initialized yet.

In this lesson, you will cover:
- Routes, request and response models (thin HTTP edge, strict schemas)
- Dependency injection and `lifespan` for shared clients and settings
- Health probes (`/healthz` vs `/readyz`) and running with a production ASGI server

## How it works

### Request Flow and Dependency Injection

When a request arrives, FastAPI validates the JSON body against your Pydantic request schema *before* resolving dependencies or running the route handler:

```mermaid
flowchart LR
    A["HTTP Request JSON"] --> B["FastAPI Route + Pydantic Request"]
    B -->|Invalid| C["422 Validation Error"]
    B -->|Valid| D["Depends: get_settings & get_client"]
    D --> E["Shared Async Model Client (from lifespan)"]
    E --> F["Pydantic Response Model -> 200 JSON"]
```

### Lifespan Connection Pooling vs. Per-Request Clients

Creating a shared `httpx.AsyncClient` once in FastAPI's `lifespan` context manager reuses TCP/TLS connections across thousands of requests and guarantees graceful socket cleanup on shutdown:

```mermaid
sequenceDiagram
    participant ASGI as "Uvicorn Lifespan"
    participant Pool as "Shared httpx.AsyncClient"
    participant Route as "POST /v1/classify"
    ASGI->>Pool: "Startup: open connection pool"
    Route->>Pool: "Req 1: reuse keep-alive socket"
    Route->>Pool: "Req 2: reuse keep-alive socket"
    ASGI->>Pool: "Shutdown: await client.aclose()"
```

### Structured Comparison: Route & Server Execution Patterns

| Pattern | How It Executes | Connection / Memory Behavior | When to Use | When to Avoid |
| :--- | :--- | :--- | :--- | :--- |
| **`async def` route + shared `httpx.AsyncClient`** | Single event loop per worker; non-blocking awaits | Reuses TCP/TLS pool; low memory per concurrent request | Calling remote LLM APIs (OpenAI, Anthropic, vLLM) | Calling synchronous `requests` or heavy CPU code |
| **`def` route (sync)** | FastAPI runs handler in AnyIO worker threadpool | Bounded by threadpool size (default 40 threads/worker) | Wrapping legacy sync SDKs or short local CPU work | High-concurrency long-lived SSE streams |
| **Per-request `async with httpx.AsyncClient()`** | Opens fresh TCP + TLS handshake on every call | High latency (+50–150ms TLS) and ephemeral port exhaustion | One-off CLI scripts only | Never in a FastAPI route under load |
| **`uvicorn --workers N`** (or `gunicorn`) | `N` independent OS processes, each with an event loop | `N`x base memory; scales across CPU cores | Production containers (1–2 workers per vCPU for I/O-bound) | Never use `--reload` or `fastapi dev` in prod |

### Production FastAPI Lifespan & Probes Pattern

In a real FastAPI app, store the shared client on `app.state` inside `lifespan` and expose it through `Depends`:

```python
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Request
import httpx

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.http_client = httpx.AsyncClient(timeout=10.0)
    try:
        yield
    finally:
        await app.state.http_client.aclose()

def get_http_client(request: Request) -> httpx.AsyncClient:
    return request.app.state.http_client
```

### Constructed Engineering Scenario: The Ephemeral Port Exhaustion Outage

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):** A FastAPI classification service handles 150 requests/second behind a load balancer. Each route handler creates `async with httpx.AsyncClient() as client:` inside `POST /v1/classify` to call an internal vLLM server. During a traffic spike to 400 req/s, latency jumps from 120ms to **8 seconds** and the service starts logging `OSError: [Errno 99] Cannot assign requested address`.
>
> **What went wrong:** Every incoming request opened a new TCP socket and TLS session to the upstream model server, then closed it—leaving thousands of sockets in `TIME_WAIT` state. At 400 req/s with a 60s `TIME_WAIT` window, the container needed 24,000 ephemeral ports and ran out. Meanwhile, `/healthz` was checking the upstream LLM server, so when the LLM slowed down, Kubernetes marked all pods unhealthy and restarted them in a cascading crash loop.
>
> **Root cause:** (1) Per-request `AsyncClient` creation disabled connection pooling, and (2) `/healthz` (liveness) was coupled to an external dependency instead of belonging to `/readyz` (readiness).
>
> **Fix:** Move `httpx.AsyncClient` into FastAPI's `lifespan` with explicit `limits=httpx.Limits(max_connections=100, max_keepalive_connections=20)`, inject it via `Depends`, keep `/healthz` dependency-free (`return {"status": "ok"}`), and report upstream readiness in `/readyz`.

### Worked example: `/healthz`, `/readyz`, and `POST /v1/classify`

Our service defines:
- `GET /healthz` returning `200 {"status": "ok"}` immediately for liveness probes.
- `GET /readyz` checking `client.ready` via `Depends` and returning `503 {"status": "not_ready"}` if unready.
- `POST /v1/classify` validating `text` length (`3 <= len <= 500`), returning `422` on invalid payloads, and returning `200` with `model`, `label`, and `confidence` when valid.

### Production ASGI Server Sizing and Graceful Shutdown

Running `fastapi dev` or `uvicorn --reload` in production disables multi-worker scaling and watches the filesystem. In production, configure Uvicorn (or Gunicorn with `UvicornWorker`) with explicit operational bounds:
- **Worker count:** For I/O-bound LLM gateways, `1–2` workers per vCPU (typically `2–4` workers per container) gives high concurrency without duplicating large in-memory caches.
- **Keep-alive & graceful shutdown:** Set `--timeout-keep-alive 30` (matching or slightly exceeding your load balancer's idle timeout to avoid `502` race conditions) and `--timeout-graceful-shutdown 30` so in-flight model calls finish before `SIGKILL` during a rolling deploy.
- **Request ID propagation:** Add lightweight middleware that reads or generates `X-Request-ID` so every FastAPI log line and upstream LLM call can be correlated in traces.

### Mapping Upstream Failures to Clean HTTP Status Codes

Never let raw `httpx.TimeoutException` or `json.JSONDecodeError` bubble up as an unhandled `500 Internal Server Error` with a Python traceback. Map domain errors consistently at the HTTP edge:

| Failure Condition | HTTP Status | Client Meaning |
| :--- | :--- | :--- |
| Invalid request JSON / `Field` violation | `422 Unprocessable Entity` | Caller sent invalid input; do not retry unchanged |
| Client unready during startup / drain | `503 Service Unavailable` | Load balancer should route to another healthy pod |
| Upstream LLM returned `5xx` or bad JSON | `502 Bad Gateway` | Upstream dependency failed or violated output contract |
| Upstream LLM exceeded `wait_for` timeout | `504 Gateway Timeout` | Upstream dependency did not respond within SLO budget |

## Build it step by step

Save this script as `demo_04.py` and run it with Python 3.10+ (stdlib only—no external packages needed). It implements a minimal ASGI-style `MiniServiceApp` with `lifespan`, `dependency_overrides`, `/healthz`, `/readyz`, and `POST /v1/classify`, and verifies all routes and shutdown cleanup with `assert`.

```python
"""Lesson 04 demo: stdlib model-serving router with Depends overrides, lifespan, and health probes."""
import asyncio
from collections.abc import Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
import json
from typing import Any


@dataclass(frozen=True)
class Settings:
    model_name: str = "demo-classifier-v1"


class EchoModelClient:
    def __init__(self, model_name: str) -> None:
        self.model_name = model_name
        self.ready = True
        self.closed = False

    async def classify(self, text: str) -> tuple[str, float]:
        label = "urgent" if "outage" in text.lower() else "normal"
        return label, 0.94 if label == "urgent" else 0.81

    async def aclose(self) -> None:
        self.closed = True


@dataclass(frozen=True)
class HttpResponse:
    status_code: int
    body: dict[str, Any]


class MiniServiceApp:
    """Minimal stdlib ASGI-style router with dependency_overrides and lifespan."""

    def __init__(self) -> None:
        self.dependency_overrides: dict[Callable[..., Any], Callable[..., Any]] = {}
        self.state: dict[str, Any] = {}

    def resolve(self, dep: Callable[..., Any]) -> Any:
        provider = self.dependency_overrides.get(dep, dep)
        return provider()

    @asynccontextmanager
    async def lifespan(self):
        settings = Settings()
        client = EchoModelClient(settings.model_name)
        self.state["client"] = client
        try:
            yield
        finally:
            await client.aclose()

    def get_client(self) -> EchoModelClient:
        return self.state["client"]

    async def handle(self, method: str, path: str, body: dict[str, Any] | None = None) -> HttpResponse:
        if method == "GET" and path == "/healthz":
            return HttpResponse(200, {"status": "ok"})

        if method == "GET" and path == "/readyz":
            client: EchoModelClient = self.resolve(self.get_client)
            if not client.ready:
                return HttpResponse(503, {"status": "not_ready"})
            return HttpResponse(200, {"status": "ready", "model": client.model_name})

        if method == "POST" and path == "/v1/classify":
            payload = body or {}
            text = payload.get("text")
            if not isinstance(text, str) or len(text.strip()) < 3 or len(text) > 500:
                return HttpResponse(
                    422,
                    {"detail": [{"loc": ["body", "text"], "type": "string_length_invalid"}]},
                )
            client = self.resolve(self.get_client)
            label, confidence = await client.classify(text.strip())
            return HttpResponse(
                200,
                {"model": client.model_name, "label": label, "confidence": confidence},
            )

        return HttpResponse(404, {"detail": "Not Found"})


class OverrideFakeClient:
    model_name = "test-fake-v0"
    ready = False

    async def classify(self, text: str) -> tuple[str, float]:
        return "test_label", 1.0


async def run_tests() -> None:
    app = MiniServiceApp()
    async with app.lifespan():
        r_health = await app.handle("GET", "/healthz")
        r_ready = await app.handle("GET", "/readyz")
        r_ok = await app.handle("POST", "/v1/classify", {"text": "API outage in eu-west"})
        r_bad = await app.handle("POST", "/v1/classify", {"text": "hi"})

        assert r_health.status_code == 200 and r_health.body == {"status": "ok"}
        assert r_ready.status_code == 200 and r_ready.body["status"] == "ready"
        assert r_ok.status_code == 200 and r_ok.body["label"] == "urgent"
        assert r_bad.status_code == 422

        # Dependency override for testing unready state and fake model
        app.dependency_overrides[app.get_client] = lambda: OverrideFakeClient()
        r_unready = await app.handle("GET", "/readyz")
        r_override = await app.handle("POST", "/v1/classify", {"text": "hello world"})
        assert r_unready.status_code == 503
        assert r_override.body == {"model": "test-fake-v0", "label": "test_label", "confidence": 1.0}
        app.dependency_overrides.clear()

        print("GET /healthz:", r_health.status_code, r_health.body)
        print("GET /readyz:", r_ready.status_code, r_ready.body)
        print("POST /v1/classify (valid):", r_ok.status_code, r_ok.body)
        print("POST /v1/classify (short):", r_bad.status_code, json.dumps(r_bad.body["detail"][0]["type"]))
        print("GET /readyz (override unready):", r_unready.status_code, r_unready.body)

    assert app.state["client"].closed is True, "lifespan did not close shared client"
    print("Lifespan client closed on shutdown:", app.state["client"].closed)
    print("All Lesson 04 assertions passed.")


if __name__ == "__main__":
    asyncio.run(run_tests())
```

Observed output:

```text
GET /healthz: 200 {'status': 'ok'}
GET /readyz: 200 {'status': 'ready', 'model': 'demo-classifier-v1'}
POST /v1/classify (valid): 200 {'model': 'demo-classifier-v1', 'label': 'urgent', 'confidence': 0.94}
POST /v1/classify (short): 422 "string_length_invalid"
GET /readyz (override unready): 503 {'status': 'not_ready'}
Lifespan client closed on shutdown: True
All Lesson 04 assertions passed.
```

To run a FastAPI app with a production ASGI server:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2 --timeout-keep-alive 30
```

## Common mistakes and debugging

- **Creating a new `httpx.AsyncClient` inside every request:** This skips connection pooling, adds TLS handshake latency, and can exhaust ephemeral ports under load. Create shared clients in FastAPI's `lifespan` context manager and inject them via `Depends`.
- **Running `uvicorn --reload` in production:** File-watching adds CPU overhead and restarts workers unexpectedly. Never use `--reload` or `fastapi dev` outside local development.
- **Returning raw `dict` without `response_model`:** You lose response validation and risk leaking internal fields (such as raw prompts or debug scores) in the API output.
- **Putting heavy model inference inside `async def` without offloading:** CPU-bound local inference blocks the event loop; use `def` (threadpool), `asyncio.to_thread`, or an async remote API client.
- **Coupling `/healthz` to upstream LLM calls:** If your liveness probe calls the model provider and times out, Kubernetes restarts your healthy pods during a provider blip. Keep `/healthz` dependency-free and put readiness checks in `/readyz`.

## Interview practice

1. **Question:** Why use FastAPI `Depends` for the model client instead of importing a global variable directly inside the route?
   - **Answer:** `Depends` decouples route handlers from concrete implementations, enables `app.dependency_overrides` in tests without monkeypatching, and composes cleanly with `get_settings` and `lifespan`.
2. **Question:** What is the difference between `/healthz` and `/readyz` in an AI service?
   - **Answer:** `/healthz` (liveness) checks that the ASGI process is alive and responsive; `/readyz` (readiness) verifies that required dependencies (loaded model weights, config, or upstream client) are ready to serve traffic.
3. **Question:** When should a FastAPI route be `async def` vs. plain `def`?
   - **Answer:** Use `async def` when awaiting non-blocking async I/O (like `httpx.AsyncClient`). Use plain `def` when calling synchronous blocking code so FastAPI runs it in a worker threadpool instead of blocking the event loop.
4. **Question:** Why should `httpx.AsyncClient` be managed in FastAPI `lifespan` rather than created per request?
   - **Answer:** Reusing one `AsyncClient` per worker maintains a persistent TCP/TLS connection pool, avoids ephemeral port exhaustion, and ensures `await client.aclose()` runs cleanly on shutdown.
5. **Question:** How do you choose the number of Uvicorn workers for an I/O-bound LLM gateway vs. a CPU-bound local embedding service?
   - **Answer:** An I/O-bound LLM gateway handles high concurrency per event loop, so 1–2 workers per vCPU (or 2–4 total) is plenty. A CPU-bound local model needs worker count tuned to CPU cores and available RAM/VRAM so processes don't thrash memory.
6. **Question:** What happens if a FastAPI route returns an extra field not declared in `response_model=ClassifyResponse`?
   - **Answer:** FastAPI validates and filters the output through `ClassifyResponse`, stripping undeclared fields (or raising a server validation error if required fields are missing or mistyped).

> [!cheatsheet]
> - **Route contract:** `@app.post("/v1/...", response_model=OutModel)` + `payload: InModel`.
> - **DI:** `client: Annotated[Client, Depends(get_client)]`.
> - **Lifecycle:** Create/close shared `httpx.AsyncClient` in `lifespan`.
> - **Probes:** `/healthz` = process alive; `/readyz` = dependencies ready (`200` / `503`).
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

Serving a model with FastAPI cleanly separates HTTP validation (Pydantic), wiring (`Depends` + `lifespan`), health vs. readiness probes, and async model calls, all hosted behind a production ASGI server like Uvicorn.

---

Previous: [Async Python for Model Calls](../03-async-python-for-model-calls/README.md) · Next: [Streaming Responses](../05-streaming-responses/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
