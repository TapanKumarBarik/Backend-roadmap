# Capstone: A Small API in Rust

<!-- hero: hld -->
**Track 21: Rust for Backend Engineers · Lesson 8 of 8** · Prerequisites: [Building a Web Service](../06-building-a-web-service/README.md)

> [!sixty]
> 1. **Put all 7 previous lessons together in one cohesive API.** Ownership (`&str`), enums (`TaskStatus`), `thiserror` (`ApiError`), traits (`TaskStore`), Tokio (`spawn`/graceful shutdown), and `axum` (`Router` + `State`) compose cleanly into a production-ready service.
> 2. **Graceful shutdown drains in-flight requests before exit.** Listening for `SIGINT`/`SIGTERM` with `axum::serve(...).with_graceful_shutdown(...)` prevents dropped `502` responses during Kubernetes rolling deploys.
> 3. **In-memory `tower::ServiceExt::oneshot` tests run in milliseconds.** Testing the full `Router` without binding TCP ports gives you fast, deterministic integration tests in `cargo test`.
> 4. **Multi-stage Docker builds shrink Rust images from ~1.5 GB to ~25 MB.** Compile in `rust:1-slim` with `--release`, then copy only the single static/stripped binary into `gcr.io/distroless/cc-debian12`.
> 5. **Rust vs. Python (FastAPI) is a deliberate trade-off, not a dogma.** FastAPI wins on lines of code and prototyping speed; Rust/`axum` wins on memory footprint (10x lower RSS), flat p99 latency, and compile-time contract guarantees.

## Roadmap

Understanding individual Rust features is only useful when you can ship a complete, testable, containerizable API. In this capstone, you design, implement, test, and compare a small **Task Tracker API** in Rust (`axum`) side-by-side with the equivalent Python (`FastAPI`) service.

After this lecture you will be able to:
- Design REST endpoints (`GET /health`, `POST /tasks`, `GET /tasks`, `PATCH /tasks/{id}`) with clean domain types and `ApiError` mapping.
- Implement a complete `axum` service with graceful shutdown, structured `tracing` logs, and a trait-backed store.
- Write fast in-memory integration tests using `tower::ServiceExt::oneshot`.
- Compare Rust (`axum`) and Python (`FastAPI`) objectively across code ergonomics, binary/image size, memory RSS, and tail latency.

> [!key]
> A production Rust API is small, layered, and boring by design: typed domain enums at the core, a `Send + Sync` store trait, an `axum` HTTP boundary with `IntoResponse` errors, and graceful shutdown for zero-downtime deploys.

---

## Why This Matters

Everything you learned in Track 21—ownership, enums, `Result`, traits, Tokio, and `axum`—converges here. Being able to build a small API from scratch, test it without mocks of HTTP itself, and package it into a 25 MB container is the exact baseline expected of a backend engineer picking up Rust on the job.

---

## 1. Architectural Mental Model: Layered Rust API & Graceful Shutdown

```mermaid
flowchart TD
    Sig["SIGTERM / SIGINT"] -->|"with_graceful_shutdown"| Server["axum::serve"]
    Client["HTTP Client"] --> Server
    Server --> Mw["TraceLayer + TimeoutLayer"]
    Mw --> Routes["Router (/health, /tasks, /tasks/{id})"]
    Routes --> Store["Arc<dyn TaskStore> (Send + Sync)"]
    Store --> Mem["InMemoryTaskStore (or PgTaskStore)"]
```

### Graceful Shutdown Flow
During a rolling deploy, Kubernetes sends `SIGTERM` to your container. Without graceful shutdown, the process exits immediately and kills in-flight requests mid-response (causing `502 Bad Gateway` at the load balancer). With `with_graceful_shutdown(shutdown_signal())`, `axum` stops accepting *new* connections and waits for active handlers to finish before exiting.

> [!model]
> Think of graceful shutdown like **closing a store at 9:00 PM**: you lock the front door so no new shoppers enter (`stop accepting`), let everyone already at the register finish paying (`drain in-flight requests`), and only then turn off the lights (`process exit`).

> [!pitfall]
> **Ignoring `SIGTERM` in containers.** If your `Dockerfile` uses shell form (`CMD cargo run` or `CMD ./api` wrapped in `sh -c`) or your binary doesn't listen for `SIGTERM`, Kubernetes waits the full `terminationGracePeriodSeconds` (30s) and then sends `SIGKILL`, abruptly severing active requests.

---

## 2. Systematic Comparison Grids & Command Reference

### Capstone API Endpoints

| Method & Path | Request Body | Success Status | Error Statuses |
| :--- | :--- | :--- | :--- |
| `GET /health` | None | `200 OK` (`{"status":"ok"}`) | — |
| `POST /tasks` | `{"title": "..."}` | `201 Created` (`Task`) | `400` (empty title), `422` (bad JSON) |
| `GET /tasks` | None | `200 OK` (`Vec<Task>`) | — |
| `PATCH /tasks/{id}` | `{"status": "Done"}` | `200 OK` (`Task`) | `404` (not found), `422` (invalid enum) |

### Rust (`axum`) vs. Python (`FastAPI`) Comparison

| Dimension | Rust (`axum` + `tokio`) | Python (`FastAPI` + `uvicorn`) |
| :--- | :--- | :--- |
| **Type & Schema Safety** | Compile-time (`rustc` + `serde`) | Runtime (`Pydantic` + optional `mypy`) |
| **Idle Memory (1 replica)** | ~15–25 MB RSS | ~90–160 MB RSS per worker |
| **Docker Image Size** | ~25 MB (`distroless`) | ~180–350 MB (`python:3.12-slim`) |
| **Cold Start Time** | < 10 ms | ~300–800 ms |
| **Lines of Code (Small CRUD)** | ~140 lines | ~55 lines |
| **Prototyping Speed** | Slower (borrow checker + compile) | Very fast |

---

## 3. Production War Story Post-Mortem: Dropped Requests During Rolling Deploys

### What Happened
Every time a Rust microservice deployed a new release to Kubernetes, error monitoring recorded a 2-second burst of `502 Bad Gateway` responses at the Ingress controller—even though the new pods were healthy.

### Root Cause Analysis
1. **No `SIGTERM` handler:** The `axum` server awaited `axum::serve(listener, app).await` directly without `.with_graceful_shutdown(...)`.
2. **Shell-form `CMD`:** The `Dockerfile` used `CMD /app/api` (implicitly `/bin/sh -c`), which swallowed `SIGTERM` instead of forwarding it to PID 1.

### The Fix & Architectural Hardening
1. Added `.with_graceful_shutdown(shutdown_signal())` handling both `Ctrl+C` and Unix `SIGTERM`.
2. Switched `Dockerfile` to exec-form `ENTRYPOINT ["/app/api"]` inside `gcr.io/distroless/cc-debian12`.

> [!IMPORTANT]
> **Result:** Zero `502` errors across subsequent rolling deployments, and container image size dropped from 1.4 GB to 24 MB.

---

## 4. Production Implementation: Complete Task Tracker API + Integration Test

```rust
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, patch, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    sync::{Arc, RwLock},
    time::Duration,
};
use thiserror::Error;
use tower_http::{timeout::TimeoutLayer, trace::TraceLayer};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
enum TaskStatus {
    Open,
    Done,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Task {
    id: u64,
    title: String,
    status: TaskStatus,
}

#[derive(Debug, Deserialize)]
struct CreateTaskRequest {
    title: String,
}

#[derive(Debug, Deserialize)]
struct UpdateTaskRequest {
    status: TaskStatus,
}

#[derive(Debug, Error)]
enum ApiError {
    #[error("task {0} not found")]
    NotFound(u64),
    #[error("validation error: {0}")]
    Validation(&'static str),
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let status = match &self {
            ApiError::NotFound(_) => StatusCode::NOT_FOUND,
            ApiError::Validation(_) => StatusCode::BAD_REQUEST,
        };
        (status, Json(serde_json::json!({ "error": self.to_string() }))).into_response()
    }
}

trait TaskStore: Send + Sync {
    fn create(&self, title: String) -> Task;
    fn list(&self) -> Vec<Task>;
    fn update_status(&self, id: u64, status: TaskStatus) -> Option<Task>;
}

#[derive(Default)]
struct InMemoryTaskStore {
    inner: RwLock<HashMap<u64, Task>>,
}

impl TaskStore for InMemoryTaskStore {
    fn create(&self, title: String) -> Task {
        let mut guard = self.inner.write().expect("rwlock poisoned");
        let id = (guard.len() as u64) + 1;
        let task = Task { id, title, status: TaskStatus::Open };
        guard.insert(id, task.clone());
        task
    }

    fn list(&self) -> Vec<Task> {
        let guard = self.inner.read().expect("rwlock poisoned");
        guard.values().cloned().collect()
    }

    fn update_status(&self, id: u64, status: TaskStatus) -> Option<Task> {
        let mut guard = self.inner.write().expect("rwlock poisoned");
        let task = guard.get_mut(&id)?;
        task.status = status;
        Some(task.clone())
    }
}

#[derive(Clone)]
struct AppState {
    store: Arc<dyn TaskStore>,
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok" }))
}

async fn create_task(
    State(state): State<AppState>,
    Json(req): Json<CreateTaskRequest>,
) -> Result<(StatusCode, Json<Task>), ApiError> {
    let title = req.title.trim();
    if title.is_empty() {
        return Err(ApiError::Validation("title must not be empty"));
    }
    Ok((StatusCode::CREATED, Json(state.store.create(title.to_string()))))
}

async fn list_tasks(State(state): State<AppState>) -> Json<Vec<Task>> {
    Json(state.store.list())
}

async fn update_task(
    State(state): State<AppState>,
    Path(id): Path<u64>,
    Json(req): Json<UpdateTaskRequest>,
) -> Result<Json<Task>, ApiError> {
    state
        .store
        .update_status(id, req.status)
        .map(Json)
        .ok_or(ApiError::NotFound(id))
}

fn build_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/tasks", post(create_task).get(list_tasks))
        .route("/tasks/{id}", patch(update_task))
        .layer(TraceLayer::new_for_http())
        .layer(TimeoutLayer::new(Duration::from_secs(5)))
        .with_state(state)
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
}

#[tokio::main]
async fn main() -> Result<(), std::io::Error> {
    let state = AppState {
        store: Arc::new(InMemoryTaskStore::default()),
    };
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await?;
    axum::serve(listener, build_router(state))
        .with_graceful_shutdown(shutdown_signal())
        .await
}
```

### Equivalent Python (FastAPI) Comparison

For contrast, the same core API in FastAPI is ~35–55 lines with Pydantic models—much faster to type initially, while using ~5–8x more RAM per worker and requiring runtime tests to catch type mismatches that `rustc` rejects at compile time.

---

## 5. Practical Hands-On Verification CLI Workflows

### 1. Run tests, clippy, and release build
```bash
cargo fmt --check
cargo clippy -- -D warnings -D clippy::unwrap_used
cargo test
cargo build --release
```

### 2. Smoke-test the running API
```bash
curl -s http://localhost:3000/health
curl -s -X POST http://localhost:3000/tasks -H "Content-Type: application/json" -d '{"title":"Write tests"}'
curl -s -X PATCH http://localhost:3000/tasks/1 -H "Content-Type: application/json" -d '{"status":"Done"}'
```

---

## 6. Common Mistakes & Troubleshooting

- **Returning `200 OK` on `POST` creation:** REST conventions expect `201 Created` when creating a new resource (`(StatusCode::CREATED, Json(task))`).
- **Using shell-form `CMD` in Docker:** Always use exec-form `ENTRYPOINT ["/app/api"]` so `SIGTERM` reaches your Rust process directly.
- **Skipping `cargo clippy` in CI:** Treating warnings as errors (`-D warnings`) keeps `.unwrap()` and dead code out of production.

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Write an In-Memory `oneshot` Integration Test
> **Goal:** Verify `POST /tasks` returns `201 Created` and `PATCH /tasks/999` returns `404 Not Found` using `tower::ServiceExt::oneshot`.
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> ```rust
> #[cfg(test)]
> mod tests {
>     use super::*;
>     use axum::body::Body;
>     use axum::http::Request;
>     use tower::ServiceExt;
>
>     #[tokio::test]
>     async fn create_and_not_found() {
>         let app = build_router(AppState {
>             store: Arc::new(InMemoryTaskStore::default()),
>         });
>
>         let res = app
>             .clone()
>             .oneshot(
>                 Request::builder()
>                     .method("POST")
>                     .uri("/tasks")
>                     .header("content-type", "application/json")
>                     .body(Body::from(r#"{"title":"Ship Rust API"}"#))
>                     .unwrap(),
>             )
>             .await
>             .unwrap();
>         assert_eq!(res.status(), StatusCode::CREATED);
>
>         let missing = app
>             .oneshot(
>                 Request::builder()
>                     .method("PATCH")
>                     .uri("/tasks/999")
>                     .header("content-type", "application/json")
>                     .body(Body::from(r#"{"status":"Done"}"#))
>                     .unwrap(),
>             )
>             .await
>             .unwrap();
>         assert_eq!(missing.status(), StatusCode::NOT_FOUND);
>     }
> }
> ```
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: `502` Errors on Every Kubernetes Deploy
> A team's `Dockerfile` ends with `CMD ./target/release/task-api` and `main.rs` calls `axum::serve(listener, app).await.unwrap();`. Why do users see `502` errors during every rolling update?
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug 1:** Shell-form `CMD` runs `/bin/sh -c` as PID 1, which may not forward `SIGTERM` to `task-api`.
> 2. **Bug 2:** `axum::serve` has no `.with_graceful_shutdown(...)`, so even when `SIGTERM` arrives, the server aborts in-flight HTTP requests immediately.
> 3. **Fix:** Use exec-form `ENTRYPOINT ["/app/task-api"]` and `.with_graceful_shutdown(shutdown_signal())`.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose you replace `InMemoryTaskStore` (single `RwLock<HashMap>`) with a multi-pod deployment without switching to a shared database (`sqlx::PgPool`):
1. **Split-Brain State:** Each pod has its own isolated `HashMap` in RAM; `POST /tasks` on Pod A returns `404` when `GET /tasks/1` lands on Pod B.
2. **Trace:** `InMemoryTaskStore + Horizontal Scaling (N Pods) -> Per-Pod State Divergence -> Random 404s`.
3. **Fix:** Implement `TaskStore` with `PgTaskStore` backed by `sqlx::PgPool`—zero changes to your `axum` handlers!

### Explain Out Loud in 60s (Active Recall)

1. **Why did we put `Arc<dyn TaskStore>` behind a trait in the capstone instead of using `HashMap` directly inside handlers?**
   <details>
   <summary>Model Answer</summary>

   Putting `TaskStore` behind a trait decouples HTTP routing/validation from storage. We can run fast, deterministic `oneshot` integration tests with `InMemoryTaskStore` and swap in `PgTaskStore` (`sqlx::PgPool`) for multi-pod production deployments without rewriting a single handler.
   </details>

---

> [!cheatsheet] Capstone: A Small API in Rust — Master Cheat Sheet
> ### 1. Layered Service Anatomy
> - **Domain:** Enums (`TaskStatus`), structs (`Task`), `thiserror` (`ApiError`).
> - **Storage:** `trait TaskStore: Send + Sync` shared via `Arc<dyn TaskStore>` in `AppState`.
> - **HTTP Boundary:** `axum::Router` + `tower-http` (`TraceLayer`, `TimeoutLayer`) + `IntoResponse`.
>
> ### 2. Production Release Checklist
> - [ ] `with_graceful_shutdown` listening for `SIGINT` / `SIGTERM`
> - [ ] Multi-stage `Dockerfile` (`rust:1-slim` builder -> `distroless` runtime with exec-form `ENTRYPOINT`)
> - [ ] `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test` green in CI
> - [ ] Switch `InMemoryTaskStore` to `sqlx::PgPool` before scaling beyond 1 replica

---

## Interview questions

> [!interview]
> **How do you implement zero-downtime graceful shutdown in an `axum` service?**  
> Pass a shutdown future (awaiting `Ctrl+C` and Unix `SIGTERM`) to `axum::serve(listener, app).with_graceful_shutdown(shutdown_signal())`, and run the binary with exec-form `ENTRYPOINT` in Docker so PID 1 receives `SIGTERM` directly and drains in-flight requests before exiting.

> [!interview]
> **Why use a multi-stage `Dockerfile` for a Rust backend service?**  
> The Rust toolchain (`rustc`, `cargo`, `target/` build cache) is ~1.5+ GB. Compiling with `--release` in a builder stage and copying only the compiled binary into `gcr.io/distroless/cc-debian12` or `scratch` produces a ~20–30 MB image with a minimal attack surface.

> [!interview]
> **How do you decide between building a new microservice in Rust (`axum`) vs. Python (`FastAPI`)?**  
> Choose `FastAPI` when iteration speed, rapid schema experimentation, or ML/data library integration is the bottleneck. Choose Rust/`axum` when predictable p99 latency, low memory footprint at high concurrency, or compile-time correctness justifies the upfront type-system investment.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Rust API Quiz](/practice/quiz/backend-rust-capstone-api/).

<details>
<summary><strong>1. Why does <code>axum::serve(...).with_graceful_shutdown(...)</code> prevent <code>502</code> errors during deploys?</strong></summary>

It stops accepting new connections on `SIGTERM` while allowing already-started in-flight requests to finish cleanly before the process exits.
</details>

<details>
<summary><strong>2. Why does the capstone wrap <code>TaskStore</code> in <code>Arc&lt;dyn TaskStore&gt;</code>?</strong></summary>

So `AppState` can be cloned cheaply across concurrent handlers and easily swapped between `InMemoryTaskStore` (tests) and `PgTaskStore` (production).
</details>

<details>
<summary><strong>3. What happens if you scale an <code>InMemoryTaskStore</code> API to 3 Kubernetes pods?</strong></summary>

Each pod has its own isolated memory, so requests routed to different pods see inconsistent state (e.g., `404` for a task created on another pod).
</details>

<details>
<summary><strong>4. Why should a Rust `Dockerfile` use exec-form <code>ENTRYPOINT ["/app/api"]</code> instead of shell-form <code>CMD /app/api</code>?</strong></summary>

Exec-form runs the binary as PID 1 so OS signals like `SIGTERM` are delivered directly to your graceful-shutdown handler rather than being swallowed by `/bin/sh`.
</details>

<details>
<summary><strong>5. How do <code>tower::ServiceExt::oneshot</code> tests differ from running <code>curl</code> against a live server?</strong></summary>

`oneshot` invokes the `Router` and middleware stack directly in-memory without binding a TCP port, making integration tests fast and port-conflict-free.
</details>

<details>
<summary><strong>6. Name two advantages and one trade-off of Rust (`axum`) compared to Python (`FastAPI`).</strong></summary>

Advantages: ~5–10x lower memory RSS and flat GC-free p99 latency (plus compile-time type safety). Trade-off: slower initial prototyping and longer compile times.
</details>

---

## Further Reading & Sources

- [`axum` Examples Repository](https://github.com/tokio-rs/axum/tree/main/examples) - Official reference examples for graceful shutdown, testing, and SQLx integration.
- [Tokio Graceful Shutdown Guide](https://tokio.rs/tokio/topics/shutdown) - Signal handling and task draining patterns.
- [GoogleCloudPlatform `distroless` Images](https://github.com/GoogleContainerTools/distroless) - Minimal runtime containers for compiled Rust binaries.

---

## Next

Previous: [Building a Web Service](../06-building-a-web-service/README.md) · Track overview: [Track: Rust for Backend Engineers](../README.md)
