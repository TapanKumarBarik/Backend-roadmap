# Async Rust and Tokio

<!-- hero: hld -->
**Track 21: Rust for Backend Engineers · Lesson 6 of 8** · Prerequisites: [Traits and Generics](../04-traits-and-generics/README.md)

> [!sixty]
> 1. **Rust `Future`s are lazy state machines.** Calling an `async fn` does nothing until you `.await` it or spawn it onto a runtime—unlike JavaScript `Promise`s or Go goroutines that start eagerly.
> 2. **Tokio multiplexes thousands of tasks onto a small OS thread pool.** An async task yields at `.await` points so the worker thread can serve other connections instead of sitting idle on network I/O.
> 3. **Never block the Tokio executor thread.** Calling `std::thread::sleep`, synchronous file/DB I/O, or heavy CPU loops inside an `async fn` stalls all other tasks sharing that worker thread—use `tokio::task::spawn_blocking` instead.
> 4. **Use `tokio::join!` for concurrent fan-out and `tokio::select!` for racing/timeouts.** `join!` waits for multiple futures in parallel; `select!` cancels remaining branches as soon as the first branch completes.
> 5. **Cancellation happens by dropping the `Future`.** When a client disconnects or a timeout fires, Tokio drops the task's `Future` at its next `.await` point—meaning `Drop` cleans up resources, and you shouldn't hold `std::sync::Mutex` guards across `.await`.

## Roadmap

Modern Rust web frameworks (`axum`, `actix-web`, `tonic`) and database drivers (`sqlx`, `reqwest`) are built on async I/O. If you misunderstand how `Future`s and Tokio worker threads interact, a single blocking call can freeze your entire server.

After this lecture you will be able to:
- Explain how lazy `Future` polling and Tokio's M:N work-stealing runtime work.
- Run concurrent operations with `tokio::spawn`, `tokio::join!`, and `tokio::select!`.
- Avoid executor starvation by offloading CPU-heavy or blocking calls to `spawn_blocking`.
- Communicate safely between tasks using `mpsc` / `oneshot` channels and `tokio::sync::Mutex`.

> [!key]
> Async Rust is cooperative multitasking: tasks only yield control at `.await` points, so any blocking call between `.await`s freezes an entire Tokio worker thread.

---

## Why This Matters

In Go, every goroutine has a growable stack and the Go runtime preemptively schedules them. In Node.js/Python `asyncio`, a single-threaded event loop runs callbacks.

In Rust, the language itself provides `async`/`await` and the `Future` trait, while **Tokio** provides the runtime (reactor + work-stealing thread pool). Because Rust compiles each `async fn` into a zero-allocation state machine, Tokio can run **hundreds of thousands of concurrent connections** on a handful of OS threads—provided you respect the golden rule: *never block the async runtime*.

---

## 1. Architectural Mental Model: Lazy Futures & Cooperative Scheduling

```mermaid
flowchart LR
    Req["10,000 Concurrent Connections"] --> Pool["Tokio Worker Thread Pool (e.g. 8 OS threads)"]
    Pool -->|"Task A hits .await (DB I/O)"| Epoll["OS Reactor (epoll / kqueue / IOCP)"]
    Pool -->|"Worker immediately runs Task B"| TaskB["Task B CPU work"]
    Epoll -->|"Socket ready -> Wake Task A"| Pool
```

1. **Lazy by default:** `let fut = fetch_user(42);` creates a state machine struct in memory, but sends **zero** network packets until `fut.await` or `tokio::spawn(fut)`.
2. **Cooperative yielding:** When `fetch_user` hits `.await` on a socket read that isn't ready, it returns `Poll::Pending` and registers a waker with Tokio's I/O reactor (`epoll`/`kqueue`). The worker thread immediately picks up another ready task.
3. **Structured concurrency vs. spawning:**
   - `tokio::join!(a(), b())` runs both futures concurrently on the current task and waits for both.
   - `tokio::spawn(async move { ... })` detaches a task onto the runtime pool; it requires `'static + Send` (meaning you usually move owned data or `Arc<T>` into it).

> [!model]
> Think of a Tokio worker thread like a **restaurant waiter serving 20 tables**: taking an order and sending it to the kitchen (`.await`) takes seconds, so the waiter immediately walks to another table. If one table forces the waiter to stand there peeling potatoes for 10 minutes (blocking sync code), all 19 other tables starve.

> [!pitfall]
> **Holding a `std::sync::MutexGuard` across an `.await` point.** If Task A locks a `std::sync::Mutex`, hits `.await`, and yields, Task B on the same thread trying to lock that mutex will deadlock the worker thread. Use `tokio::sync::Mutex` if you must hold a lock across `.await`, or better yet, scope `std::sync::Mutex` locks tightly so they drop *before* `.await`.

---

## 2. Systematic Comparison Grids & Command Reference

### Async Primitives & Concurrency Matrix

| Primitive | Purpose | Requires `'static + Send`? | Typical Backend Use Case |
| :--- | :--- | :--- | :--- |
| `.await` | Suspend current task until `Future` completes | No | Sequential async I/O (`db.query().await`) |
| `tokio::join!(f1, f2)` | Run multiple futures concurrently, wait for all | No | Fetching user profile + permissions in parallel |
| `tokio::select! { ... }` | Race multiple futures, cancel losers on first win | No | Request timeout (`tokio::time::sleep`) or graceful shutdown |
| `tokio::spawn(fut)` | Spawn independent background task on thread pool | Yes | Fire-and-forget audit log, background worker |
| `tokio::task::spawn_blocking(f)` | Run sync/CPU work on dedicated blocking thread pool | Yes | Password hashing (`argon2`), PDF/image processing, sync SDK |
| `tokio::sync::mpsc` | Multi-producer, single-consumer bounded async channel | Send items | Buffering events to a background batch writer |

---

## 3. Production War Story Post-Mortem: Argon2 Password Hashing Starved the Entire API

### What Happened
A Rust authentication service handled 3,000 RPS smoothly until a login traffic spike hit. Suddenly, `/health` and unrelated `GET /products` endpoints began timing out at 5+ seconds, even though database CPU was 12%.

### Root Cause Analysis
1. **CPU-bound work on the async executor:** The `/login` handler called `argon2::verify_password(...)` (~80 ms of pure CPU) directly inside an `async fn` on an 8-core pod (8 Tokio worker threads).
2. **Thread starvation:** 8 concurrent logins occupied all 8 Tokio worker threads for 80 ms each, leaving zero threads to poll `/health` or `/products` I/O events.

### The Fix & Architectural Hardening
Wrapped `argon2::verify_password` inside `tokio::task::spawn_blocking(move || ...).await`.

> [!IMPORTANT]
> **Result:** Tokio's dedicated blocking pool handled CPU-intensive hashing while the 8 async worker threads stayed free to serve `/health` and `/products` at < 2 ms p99—even during login bursts.

---

## 4. Production Implementation: Concurrent Fan-Out & Timeout with Tokio

```rust
use std::time::Duration;
use tokio::time::{sleep, timeout};

async fn fetch_profile(user_id: u64) -> String {
    sleep(Duration::from_millis(20)).await;
    format!("profile:{user_id}")
}

async fn fetch_permissions(user_id: u64) -> Vec<&'static str> {
    sleep(Duration::from_millis(30)).await;
    let _ = user_id;
    vec!["read", "write"]
}

async fn handle_request(user_id: u64) -> Result<String, &'static str> {
    // Run both I/O calls concurrently (~30ms total, not 50ms)
    // and enforce a strict 100ms upper bound.
    let work = async {
        let (profile, perms) = tokio::join!(
            fetch_profile(user_id),
            fetch_permissions(user_id)
        );
        format!("{profile} perms={perms:?}")
    };

    timeout(Duration::from_millis(100), work)
        .await
        .map_err(|_| "upstream timeout")
}

#[tokio::main]
async fn main() {
    match handle_request(7).await {
        Ok(body) => println!("200 OK: {body}"),
        Err(e) => println!("504 Gateway Timeout: {e}"),
    }
}
```

---

## 5. Practical Hands-On Verification CLI Workflows

### 1. Enable Tokio full features and test async code
```toml
# Cargo.toml
[dependencies]
tokio = { version = "1", features = ["full"] }
```

```bash
cargo test
```

### 2. Detect blocking calls or mutex-across-await issues with Clippy
```bash
cargo clippy -- -W clippy::await_holding_lock
```

---

## 6. Common Mistakes & Troubleshooting

- **Forgetting `.await`:** Calling `save_audit_log(event);` without `.await` or `tokio::spawn` does nothing at all! Look for the `unused implementer of Future` compiler warning.
- **Using `std::thread::sleep` in async code:** Blocks the entire OS worker thread. Always use `tokio::time::sleep(...).await`.
- **Unbounded `mpsc::unbounded_channel`:** Without a bounded capacity (`mpsc::channel(1024)`), a slow consumer lets producers queue millions of messages until the pod OOMs. Always use bounded channels for backpressure.

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Parallelize Sequential `.await` Calls
> **Goal:** Cut latency in half by converting two sequential `.await` calls into `tokio::join!`.
>
> **Input:**
> ```rust
> let a = fetch_a().await; // 50ms
> let b = fetch_b().await; // 50ms
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> ```rust
> let (a, b) = tokio::join!(fetch_a(), fetch_b());
> ```
> `tokio::join!` polls both futures concurrently on the same task, reducing total wait time from 100 ms to ~50 ms.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: Holding `std::sync::Mutex` Across `.await`
> Why does `cargo clippy` flag this function?
>
> ```rust
> async fn update_cache(cache: &std::sync::Mutex<Vec<String>>, item: String) {
>     let mut guard = cache.lock().unwrap();
>     tokio::time::sleep(std::time::Duration::from_millis(10)).await;
>     guard.push(item);
> }
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug:** `guard` (`std::sync::MutexGuard`) is held across `.await`, which can deadlock the Tokio worker thread and makes the future `!Send` (unable to be passed to `tokio::spawn`).
> 2. **Fix:** Drop `guard` before `.await`, or switch to `tokio::sync::Mutex`.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose an async service uses `std::fs::read` or `argon2` directly inside `async fn` handlers:
1. **Executor Starvation:** All Tokio worker threads stall on blocking syscalls/CPU work, causing unrelated `/health` probes to time out.
2. **Trace:** `Blocking Call in async fn -> Tokio Worker Threads Starved -> Health Check Timeout -> Kubernetes Restarts Pod`.

### Explain Out Loud in 60s (Active Recall)

1. **Why shouldn't you call `std::thread::sleep` or heavy synchronous CPU work inside a Tokio `async fn`?**
   <details>
   <summary>Model Answer</summary>

   Tokio uses a small pool of OS worker threads (typically one per CPU core) to run thousands of cooperative tasks. Blocking a worker thread without yielding at `.await` freezes every other task scheduled on that thread. Offload blocking or CPU-heavy work to `tokio::task::spawn_blocking`.
   </details>

---

> [!cheatsheet] Async Rust & Tokio — Master Cheat Sheet
> ### 1. Core Rules
> - **Lazy Futures:** Calling `async fn` does nothing until `.await` or `tokio::spawn`.
> - **Never Block Workers:** Offload sync I/O and heavy CPU work to `tokio::task::spawn_blocking`.
> - **Concurrency:** `tokio::join!` for fan-out; `tokio::select!` for racing/timeouts; `tokio::spawn` for detached tasks.
>
> ### 2. Production Async Checklist
> - [ ] Never hold `std::sync::MutexGuard` across `.await` (`clippy::await_holding_lock`)
> - [ ] Use bounded `tokio::sync::mpsc::channel(N)` for backpressure
> - [ ] Wrap external calls in `tokio::time::timeout(...)`
> - [ ] Always `.await` or `spawn` futures (never ignore `unused Future` warnings)

---

## Interview questions

> [!interview]
> **How do Rust `Future`s differ from JavaScript `Promise`s or Go goroutines?**  
> Rust `Future`s are lazy state machines: creating a `Future` does not start execution until it is polled via `.await` or spawned onto an executor like Tokio. JS Promises and Go goroutines start executing eagerly upon creation.

> [!interview]
> **What happens if you run CPU-bound work or synchronous blocking I/O inside a Tokio `async fn`?**  
> It blocks the Tokio OS worker thread, preventing that thread from polling any other async tasks—causing tail-latency spikes and health-check timeouts across unrelated endpoints. The fix is `tokio::task::spawn_blocking`.

> [!interview]
> **When does cancellation happen in async Rust, and what is the pitfall?**  
> A task is cancelled when its `Future` is dropped (for example, when `tokio::select!` picks another branch or `timeout` expires). Any state held inside the future is dropped at the current `.await` point, so non-atomic multi-step operations must be designed to be cancellation-safe.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Async Rust & Tokio Quiz](/practice/quiz/backend-rust-async-and-tokio/).

<details>
<summary><strong>1. What happens if you call an <code>async fn</code> without <code>.await</code> or <code>tokio::spawn</code>?</strong></summary>

Nothing executes—Rust `Future`s are lazy and only make progress when polled.
</details>

<details>
<summary><strong>2. Why should you use <code>tokio::task::spawn_blocking</code> for password hashing (e.g., Argon2)?</strong></summary>

Because CPU-heavy hashing would block Tokio's async worker threads and starve other concurrent I/O requests.
</details>

<details>
<summary><strong>3. What is the difference between <code>tokio::join!</code> and <code>tokio::select!</code>?</strong></summary>

`join!` waits for *all* branches to complete concurrently; `select!` waits for the *first* branch to complete and cancels the others.
</details>

<details>
<summary><strong>4. Why is holding a <code>std::sync::MutexGuard</code> across an <code>.await</code> problematic?</strong></summary>

It can deadlock the worker thread and makes the resulting `Future` `!Send`, preventing `tokio::spawn`.
</details>

<details>
<summary><strong>5. Why should you prefer bounded <code>mpsc::channel(N)</code> over unbounded channels in production?</strong></summary>

Bounded channels provide backpressure so a slow consumer cannot cause unbounded memory growth and OOM crashes.
</details>

<details>
<summary><strong>6. What trait bound does <code>tokio::spawn</code> require on the spawned future?</strong></summary>

`Send + 'static`, because the task may be moved across worker threads and outlive the spawning stack frame.
</details>

---

## Further Reading & Sources

- [Tokio Tutorial](https://tokio.rs/tokio/tutorial) - Official guide to spawning, shared state, channels, and `select!`.
- [Alice Ryhl: Async: What is blocking?](https://ryhl.io/blog/async-what-is-blocking/) - Essential mental model for Tokio worker threads vs `spawn_blocking`.
- [Tokio `select!` & Cancellation Safety](https://tokio.rs/tokio/tutorial/select) - Understanding how dropped futures behave.

---

## Next

Previous: [Traits and Generics](../04-traits-and-generics/README.md) · Next: [Building a Web Service](../06-building-a-web-service/README.md) · Track overview: [Track: Rust for Backend Engineers](../README.md)
