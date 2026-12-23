# Building a Web Service

<!-- hero: hld -->
**Track 21: Rust for Backend Engineers · Lesson 7 of 8** · Prerequisites: [Async Rust and Tokio](../05-async-rust-and-tokio/README.md)

> [!sixty]
> 1. **`axum` builds directly on `tower` and `hyper` for ergonomics without magic.** Route handlers are plain `async fn`s whose arguments are type-safe **extractors** (`Path`, `Query`, `Json`, `State`), and whose return values implement `IntoResponse`.
> 2. **Extractor order matters because the request body can only be consumed once.** Put non-body extractors (`State`, `Path`, `Query`, `HeaderMap`) *before* `Json<T>` or `String`, which consume the streaming request body.
> 3. **Share connection pools and clients via `State<AppState>` (backed by `Arc` or `PgPool`).** Cloning `PgPool` or `Arc<T>` on every request is a cheap atomic reference-count increment—never open a new database connection per request.
> 4. **Middleware is just `tower::Layer` / `tower-http`.** Request tracing (`TraceLayer`), timeouts, CORS, and compression wrap your `Router` with zero framework lock-in.
> 5. **Validate and serialize with `serde`, and query Postgres safely with `sqlx`.** `serde` derives zero-boilerplate JSON parsing; `sqlx` provides async connection pooling and compile-time-checked SQL queries.

## Roadmap

Knowing Rust syntax and Tokio is half the job; the other half is assembling a clean HTTP service with routing, JSON validation, shared database pools, structured logging, and centralized error responses.

After this lecture you will be able to:
- Build an HTTP service in `axum` with typed routes, `Path`/`Query`/`Json` extractors, and `IntoResponse` error mapping.
- Share `AppState` (e.g., `sqlx::PgPool` or `Arc<Config>`) safely across concurrent request handlers.
- Layer `tower-http` middleware (`TraceLayer`, `TimeoutLayer`) and graceful shutdown onto a `Router`.
- Integrate `serde` for JSON serialization/deserialization and `sqlx` for async database access.

> [!key]
> In `axum`, the handler signature *is* your request parser: if a request lacks a valid path param, query param, or JSON body, `axum` rejects it with `400`/`422` before your handler body even runs.

---

## Why This Matters

In Python (FastAPI) or TypeScript (Express/Nest), you wire up routers, dependency injection, body parsers, and middleware with runtime decorators or reflection. In Rust (`axum`), all of that happens through the type system at compile time:
- Invalid extractor combinations fail to compile (`Handler` trait bound error) rather than crashing in production.
- `tower` middleware gives you battle-tested timeouts, rate limiting, and tracing shared across the entire Rust HTTP ecosystem (`axum`, `tonic`, `hyper`).

---

## 1. Architectural Mental Model: Request Flow Through `tower` and `axum`

```mermaid
flowchart LR
    Client["HTTP Client"] --> Hyper["hyper HTTP Server"]
    Hyper --> Tower["tower-http Layers<br/>(TraceLayer, Timeout, CORS)"]
    Tower --> Router["axum::Router<br/>(Method + Path Match)"]
    Router --> Extract["Extractors<br/>(State, Path, Query, Json)"]
    Extract -->|"Invalid input"| Resp4xx["400 / 422 Response"]
    Extract -->|"Valid"| Handler["async fn handler(...) -> Result<Json<T>, AppError>"]
    Handler --> Resp["IntoResponse -> HTTP Response"]
```

### Extractors & Body Consumption

Every argument to an `axum` handler implements `FromRequestParts` (headers, path, query, state) or `FromRequest` (consumes the request body, like `Json<T>`). Because an HTTP body is an async stream, **at most one `FromRequest` extractor** can appear, and it **must be the last parameter**.

> [!model]
> Think of an `axum` handler signature as an **assembly-line inspection gate**: `State` hands you the shared database pool, `Path` and `Query` inspect the URL envelope, and `Json<T>` (last!) opens the package box. If any inspection fails, the gate rejects the request before your business logic ever runs.

> [!pitfall]
> **Putting `Json<T>` before `Path<u64>` or `State<AppState>`.** Because `Json<T>` consumes the request, placing it anywhere except the *final* extractor position causes a confusing `the trait Handler<_, _> is not implemented` compile error.

### State, `serde`, and `sqlx`

- **`State<T>`:** `axum` clones `T` per request. Wrap heavy state in `Arc<AppState>` or store `sqlx::PgPool` directly (since `PgPool` is already an `Arc`-backed handle internally).
- **`serde`:** `#[derive(Deserialize, Serialize)]` generates fast, zero-reflection JSON codecs. Combine with `#[serde(rename_all = "camelCase")]` or `#[serde(deny_unknown_fields)]` as needed.
- **`sqlx`:** Async Postgres/SQLite/MySQL driver with built-in connection pooling (`PgPoolOptions::new().max_connections(20).connect(&url).await?`) and parameterized queries (`$1`, `$2`) that prevent SQL injection.

---

## 2. Systematic Comparison Grids & Command Reference

### Rust Web Framework Comparison Matrix

| Framework | Underlying Engine | Programming Model | Strengths |
| :--- | :--- | :--- | :--- |
| **`axum`** | `hyper` + `tower` + `tokio` | Macro-free extractors + `Router` | First-class Tokio/Tower ecosystem, clean compile errors, great ergonomics |
| **`actix-web`** | Custom actor/runtime on `tokio` | Attribute macros (`#[get("/")]`) + extractors | Very high raw throughput, mature ecosystem |
| **`rocket`** | `hyper` + `tokio` | Attribute macros + request guards | Batteries-included ergonomics |

### Common `axum` Extractors

| Extractor | Source in HTTP Request | Failure Status | Consumes Body? |
| :--- | :--- | :--- | :--- |
| `State<S>` | Shared router state (`with_state`) | Compile error if missing | No |
| `Path<T>` | URL path segments (`/users/{id}`) | `400 Bad Request` | No |
| `Query<T>` | URL query string (`?limit=20`) | `400 Bad Request` | No |
| `HeaderMap` | Request headers | N/A | No |
| `Json<T>` | Request body (`application/json`) | `400` / `415` / `422` | **Yes (must be last)** |

---

## 3. Production War Story Post-Mortem: Unbounded DB Pool & Missing Request Timeout

### What Happened
An `axum` service connected to PostgreSQL using default settings and had no `TimeoutLayer` on its router. When a slow analytics query locked a table for 15 seconds, incoming HTTP requests piled up holding database pool connections and open sockets until all 100 Postgres connections were exhausted—taking down unrelated `/health` and `/users` endpoints.

### Root Cause Analysis
1. **No HTTP request timeout:** Clients disconnected after 5s, but handlers kept waiting on Postgres.
2. **Oversized connection pool:** Each of 10 pods opened 50 connections (500 total against a 200-connection Postgres limit).

### The Fix & Architectural Hardening
1. Added `TimeoutLayer::new(Duration::from_secs(5))` via `tower_http::timeout` and `acquire_timeout(Duration::from_secs(2))` on `PgPoolOptions`.
2. Sized `max_connections` per pod to `15` (10 pods × 15 = 150 < 200 DB max) and kept `/health` lightweight without hitting the DB on liveness probes.

> [!IMPORTANT]
> **Result:** Slow queries fail fast with `408`/`504` instead of exhausting the connection pool, and healthy endpoints remain unaffected during DB contention.

---

## 4. Production Implementation: `axum` Service with State, `serde`, `tower-http`, and `IntoResponse`

```rust
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::{Arc, RwLock}, time::Duration};
use tower_http::{timeout::TimeoutLayer, trace::TraceLayer};

#[derive(Clone, Default)]
struct AppState {
    items: Arc<RwLock<HashMap<u64, Item>>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Item {
    id: u64,
    name: String,
}

#[derive(Debug, Deserialize)]
struct CreateItem {
    name: String,
}

enum ApiError {
    NotFound,
    Validation(&'static str),
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, msg) = match self {
            ApiError::NotFound => (StatusCode::NOT_FOUND, "item not found"),
            ApiError::Validation(m) => (StatusCode::BAD_REQUEST, m),
        };
        (status, Json(serde_json::json!({ "error": msg }))).into_response()
    }
}

async fn health() -> StatusCode {
    StatusCode::OK
}

async fn get_item(
    State(state): State<AppState>,
    Path(id): Path<u64>,
) -> Result<Json<Item>, ApiError> {
    let guard = state.items.read().expect("rwlock poisoned");
    guard.get(&id).cloned().map(Json).ok_or(ApiError::NotFound)
}

async fn create_item(
    State(state): State<AppState>,
    Json(payload): Json<CreateItem>, // Body extractor MUST be last
) -> Result<(StatusCode, Json<Item>), ApiError> {
    if payload.name.trim().is_empty() {
        return Err(ApiError::Validation("name must not be empty"));
    }
    let mut guard = state.items.write().expect("rwlock poisoned");
    let id = (guard.len() as u64) + 1;
    let item = Item { id, name: payload.name };
    guard.insert(id, item.clone());
    Ok((StatusCode::CREATED, Json(item)))
}

fn build_app(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/items", post(create_item))
        .route("/items/{id}", get(get_item))
        .layer(TraceLayer::new_for_http())
        .layer(TimeoutLayer::new(Duration::from_secs(5)))
        .with_state(state)
}
```

---

## 5. Practical Hands-On Verification CLI Workflows

### 1. Run the service and test endpoints with `curl`
```bash
cargo run
curl -i http://localhost:3000/health
curl -i -X POST http://localhost:3000/items -H "Content-Type: application/json" -d '{"name":"bolt"}'
curl -i http://localhost:3000/items/1
```

### 2. Test `Router` in-memory without binding a TCP port
Using `tower::ServiceExt::oneshot`, you can test `build_app(AppState::default())` directly in `cargo test` in milliseconds without opening sockets.

---

## 6. Common Mistakes & Troubleshooting

- **`the trait Handler<_, _> is not implemented`:** Almost always caused by (1) `Json<T>` not being the last argument, (2) a handler not being `async`, or (3) a return type that doesn't implement `IntoResponse`.
- **Missing `Content-Type: application/json`:** `axum::Json<T>` rejects requests without `Content-Type: application/json` with `415 Unsupported Media Type`.
- **Holding `std::sync::RwLock` across `.await`:** Here `guard` is dropped before `get_item` returns (no `.await` inside the lock). If you do async work while locked, use `tokio::sync::RwLock` or `sqlx::PgPool`.

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Add a `Query<Pagination>` Extractor to `GET /items`
> **Goal:** Support `GET /items?limit=10` using `axum::extract::Query` and `#[derive(Deserialize)]`.
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> ```rust
> #[derive(Deserialize)]
> struct Pagination {
>     limit: Option<usize>,
> }
>
> async fn list_items(
>     State(state): State<AppState>,
>     Query(params): Query<Pagination>,
> ) -> Json<Vec<Item>> {
>     let limit = params.limit.unwrap_or(20).min(100);
>     let guard = state.items.read().expect("rwlock poisoned");
>     let list = guard.values().take(limit).cloned().collect();
>     Json(list)
> }
> ```
> Making `limit: Option<usize>` allows `/items` to work both with and without `?limit=...`, while `.min(100)` prevents unbounded responses.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: `Handler` Trait Error in `axum`
> Why does this handler fail to compile?
>
> ```rust
> async fn update_item(
>     Json(body): Json<CreateItem>,
>     Path(id): Path<u64>,
>     State(state): State<AppState>,
> ) -> StatusCode {
>     StatusCode::OK
> }
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug:** `Json<CreateItem>` consumes the request body, so it implements `FromRequest` rather than `FromRequestParts`. It must be the **last** parameter in the handler signature.
> 2. **Fix:** Reorder parameters to `(State(state): State<AppState>, Path(id): Path<u64>, Json(body): Json<CreateItem>)`.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose an `axum` service omits `TimeoutLayer` and `PgPool` `acquire_timeout`:
1. **Connection Starvation:** Slow downstream queries hold DB pool slots indefinitely while clients keep retrying.
2. **Trace:** `Slow SQL + No TimeoutLayer -> Pool Exhaustion -> Cascading 504s Across All Routes`.

### Explain Out Loud in 60s (Active Recall)

1. **How do `axum` extractors work, and why must `Json<T>` be the last parameter?**
   <details>
   <summary>Model Answer</summary>

   `axum` extractors parse parts of the incoming HTTP request based on the handler's parameter types. Non-body extractors (`State`, `Path`, `Query`) only read headers/URL (`FromRequestParts`), whereas `Json<T>` consumes the streaming request body (`FromRequest`). Because the body stream can only be consumed once, `Json<T>` must come last.
   </details>

---

> [!cheatsheet] Building a Web Service — Master Cheat Sheet
> ### 1. `axum` Architecture
> - **Stack:** `hyper` (HTTP) + `tower` (middleware `Layer`) + `axum` (routing & extractors).
> - **Extractors:** `State`, `Path`, `Query`, `HeaderMap` first; `Json<T>` / `String` **last**.
> - **Responses:** Implement `IntoResponse` on your `ApiError` enum once; return `Result<Json<T>, ApiError>` from handlers.
>
> ### 2. Production Service Checklist
> - [ ] Add `TraceLayer` + `TimeoutLayer` from `tower-http`
> - [ ] Bound `sqlx::PgPool` `max_connections` and `acquire_timeout`
> - [ ] Return structured JSON errors via `IntoResponse` (never leak internal SQL errors to clients)
> - [ ] Test `Router` in-memory with `tower::ServiceExt::oneshot`

---

## Interview questions

> [!interview]
> **Why does `axum` require body-consuming extractors like `Json<T>` to be the last parameter in a handler?**  
> Because an HTTP request body is an async stream that can only be consumed once. Extractors implementing `FromRequestParts` (`Path`, `Query`, `State`, `HeaderMap`) only borrow the request head, while `FromRequest` (`Json<T>`, `Bytes`, `String`) takes ownership of the entire request including the body.

> [!interview]
> **How do you share a database connection pool safely across `axum` handlers?**  
> Store `sqlx::PgPool` inside `AppState` (which is `Clone` and internally `Arc`-backed) and attach it with `.with_state(state)`. Handlers receive `State(state): State<AppState>`, which performs a cheap atomic reference-count increment per request.

> [!interview]
> **How does `tower` middleware integrate with `axum`?**  
> `axum::Router` implements `tower::Service`, so any `tower::Layer` (such as `tower_http::trace::TraceLayer`, `TimeoutLayer`, or `CorsLayer`) wraps routes via `.layer(...)` without `axum`-specific middleware APIs.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Building a Web Service Quiz](/practice/quiz/backend-rust-building-web-service/).

<details>
<summary><strong>1. Why must <code>Json&lt;T&gt;</code> be placed after <code>State&lt;S&gt;</code> and <code>Path&lt;P&gt;</code> in an <code>axum</code> handler?</strong></summary>

Because `Json<T>` consumes the HTTP request body (`FromRequest`), whereas `State` and `Path` only read request parts (`FromRequestParts`).
</details>

<details>
<summary><strong>2. What trait must your custom error type implement so an <code>axum</code> handler can return <code>Result&lt;Json&lt;T&gt;, AppError&gt;</code>?</strong></summary>

`axum::response::IntoResponse`.
</details>

<details>
<summary><strong>3. What HTTP status code does <code>axum::Json&lt;T&gt;</code> return if the client omits <code>Content-Type: application/json</code>?</strong></summary>

`415 Unsupported Media Type`.
</details>

<details>
<summary><strong>4. Why is cloning <code>sqlx::PgPool</code> or <code>Arc&lt;AppState&gt;</code> on every request fast?</strong></summary>

Both are reference-counted pointers (`Arc`), so `.clone()` only increments an atomic counter without duplicating the underlying pool or config.
</details>

<details>
<summary><strong>5. Which crate provides standard HTTP middleware like <code>TraceLayer</code>, <code>CorsLayer</code>, and <code>TimeoutLayer</code> for <code>axum</code>?</strong></summary>

`tower-http` (built on `tower`).
</details>

<details>
<summary><strong>6. How can you unit-test an <code>axum::Router</code> without binding a real TCP port?</strong></summary>

By calling `app.oneshot(Request::builder()...)` using `tower::ServiceExt::oneshot`.
</details>

---

## Further Reading & Sources

- [`axum` Documentation](https://docs.rs/axum/latest/axum/) - Official docs for routing, extractors, `State`, and `IntoResponse`.
- [`tower-http` Documentation](https://docs.rs/tower-http/latest/tower_http/) - Tracing, timeouts, CORS, and compression middleware.
- [`sqlx` Documentation](https://docs.rs/sqlx/latest/sqlx/) - Async SQL toolkit and connection pooling for Rust.
- [`serde` Documentation](https://serde.rs/) - Serialization and deserialization framework.

---

## Next

Previous: [Async Rust and Tokio](../05-async-rust-and-tokio/README.md) · Next: [Capstone: A Small API in Rust](../07-capstone-a-small-api-in-rust/README.md) · Track overview: [Track: Rust for Backend Engineers](../README.md)
