# The Event Loop, Promises and async/await

<!-- hero: hld -->
**Track 19: TypeScript & Node.js for Backend Engineers · Lesson 3 of 8** · Prerequisites: Lesson 01 (`01-the-typescript-type-system`)

> [!sixty]
> 1. **Microtasks run between every event loop phase.** After every callback finishes, Node.js drains `process.nextTick` first and then the `Promise` microtask queue before moving to timers, I/O poll, or `setImmediate`.
> 2. **Sequential `await` in a loop destroys latency.** Awaiting three 40 ms queries one after another takes 120 ms; `Promise.all` runs them concurrently in 40 ms—while bounded concurrency (`p-limit`) prevents DB pool exhaustion.
> 3. **Pick the right combinator for the failure contract.** `Promise.all` fails fast on the first rejection; `Promise.allSettled` waits for all outcomes; `Promise.race` settles on the first finish (useful for timeouts).
> 4. **Always propagate `AbortSignal` on async I/O.** `AbortController` + `AbortSignal.timeout(ms)` cancels stale `fetch` calls and timers instead of leaking sockets after a client disconnects.
> 5. **Unhandled rejections crash modern Node.js.** Since Node 15+, an unhandled Promise rejection terminates the process by default—so every background task and `Promise.race` loser must attach error handling.

## Roadmap

Every Node.js performance mystery—from mysterious 10x endpoint slowdowns to memory leaks and sudden process crashes—traces back to misunderstanding how `libuv` schedules work and how Promises compose.

After this lecture you will be able to:
- Trace the execution order of synchronous code, `process.nextTick`, `Promise.then`, `setTimeout`, and `setImmediate` across `libuv` event loop phases.
- Replace accidental sequential `await` waterfalls with concurrent `Promise.all` / `Promise.allSettled` and bounded worker pools.
- Cancel hung outbound HTTP requests cleanly using `AbortController` and `AbortSignal.timeout`.
- Offload CPU-heavy work to `worker_threads` without starving the main event loop.

> [!key]
> `async/await` is syntactic sugar over Promises and microtasks—it never creates OS threads, and awaiting independent I/O calls sequentially wastes the very concurrency Node.js was built for.

---

## Why This Matters

A common pattern in backend code reviews looks completely innocent:

```typescript
const user = await db.getUser(userId);
const orders = await db.getOrders(userId);
const prefs = await db.getPreferences(userId);
```

Each query takes 30 ms, so the handler takes **90 ms** instead of **30 ms**—and holds the client's HTTP socket open 3x longer. Worse, if you wrap a 10,000-item array in `Promise.all(items.map(callExternalApi))`, you immediately open 10,000 concurrent sockets, triggering `ECONNRESET` and rate-limit bans. Mastering Node.js concurrency means knowing both how to **parallelize** independent I/O and how to **bound** it.

---

## 1. Architectural Mental Model: libuv Phases & Microtask Queues

Each tick of the Node.js event loop visits `libuv` macrotask phases in order, draining the **microtask queues** (`nextTick`, then `Promise`) after every single callback.

```mermaid
flowchart TD
    Sync["Synchronous Call Stack"] --> NextTick["nextTick Queue<br/>(process.nextTick)"]
    NextTick --> Micro["Promise Microtask Queue<br/>(.then / await continuations)"]
    Micro --> Timers["1. Timers Phase<br/>(setTimeout / setInterval)"]
    Timers --> Poll["2. Poll Phase<br/>(Incoming I/O, Sockets, fs)"]
    Poll --> Check["3. Check Phase<br/>(setImmediate)"]
    Check --> Close["4. Close Callbacks<br/>(socket.on('close'))"]
    Close -->|Next Tick| NextTick
```

> [!model]
> Think of the event loop like a **restaurant host seating tables in fixed rounds (Timers → Poll → Check)**, while **microtasks (`nextTick` / `Promise`) are VIP walk-ins cut to the front of the line before the host moves to the next round**. If VIPs keep inviting more VIPs recursively (`process.nextTick` loop), the host never moves to the Poll round and I/O starves.

> [!pitfall]
> **Using `Promise.all` over an unbounded array.** Passing 5,000 user IDs to `Promise.all(ids.map(id => fetchProfile(id)))` fires 5,000 simultaneous network connections, exhausting ephemeral ports, DB connection pools, or downstream rate limits. Always bound concurrency (e.g., batching or a semaphore of 10–20).

---

## 2. Systematic Comparison Grids

### Promise Combinators

| Combinator | Resolves When | Rejects When | Backend Use Case |
| :--- | :--- | :--- | :--- |
| **`Promise.all(list)`** | All promises fulfill | **First** promise rejects (fail-fast) | Fetching required data for one response (user + org) |
| **`Promise.allSettled(list)`** | All promises settle (fulfill or reject) | Never rejects | Fan-out notifications/webhooks where partial failure is OK |
| **`Promise.race(list)`** | **First** promise settles (either way) | First settled promise rejects | Enforcing a hard timeout alongside `AbortSignal` |
| **`Promise.any(list)`** | **First** promise fulfills | **All** promises reject (`AggregateError`) | Hedged reads across redundant replicas |

### `process.nextTick` vs `Promise` Microtasks vs `setImmediate` vs `setTimeout(..., 0)`

| Scheduler | Queue / Phase | Execution Priority |
| :--- | :--- | :--- |
| **`process.nextTick(fn)`** | Node `nextTick` queue | Highest—runs immediately after current JS frame, before Promises |
| **`queueMicrotask(fn)` / `Promise.then`** | V8 Microtask queue | Runs right after `nextTick` drains, before next `libuv` phase |
| **`setImmediate(fn)`** | `libuv` Check phase | Runs after the current Poll (I/O) phase completes |
| **`setTimeout(fn, 0)`** | `libuv` Timers phase | Runs on next Timers phase (clamped to >= 1 ms) |

---

## 3. Production War Story Post-Mortem: The Unbounded `Promise.all` Outage

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Downstream Billing Service Cascading Failure) |
| **Detection / Resolution Time** | Detected in 3 minutes via `503` spike / Resolved in 18 minutes |
| **Impact** | Nightly invoice cron overwhelmed the billing microservice and caused a 15-minute outage |

### What Happened

A nightly TypeScript job loaded 4,000 active subscriptions and called `await Promise.all(subs.map(s => billingClient.generateInvoice(s.id)))`. Within 200 ms, the Node.js worker opened thousands of concurrent HTTP connections, saturating the billing service's PostgreSQL pool (`max: 50`) and triggering cascading timeouts across live customer traffic.

### The Fix & Architectural Hardening

1. **Bounded Concurrency:** Replaced unbounded `Promise.all` with a concurrency-limited pool (`concurrency = 10`) using `Promise.allSettled` so one bad subscription didn't abort the batch.
2. **Per-Request Timeout:** Attached `AbortSignal.timeout(5000)` to every outbound `fetch` call so hung sockets abort cleanly.

---

## 4. Production Implementation: Bounded Concurrency & `AbortController` Timeouts

````carousel
```typescript
// Bounded concurrency helper (zero external dependencies)
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      const item = items[idx];
      if (item === undefined) continue;
      try {
        results[idx] = { status: 'fulfilled', value: await worker(item) };
      } catch (reason) {
        results[idx] = { status: 'rejected', reason };
      }
    }
  }

  const pool = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => runWorker()
  );
  await Promise.all(pool);
  return results;
}
```
<!-- slide -->
```typescript
// Outbound HTTP call with AbortSignal timeout + cleanup
export async function fetchWithTimeout(
  url: string,
  timeoutMs = 3000
): Promise<unknown> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Upstream HTTP ${response.status} from ${url}`);
  }
  return (await response.json()) as unknown;
}
```
````

---

## 5. Hands-On Verification Workflow

Run this one-liner to observe exact event loop ordering in Node.js:

```bash
node -e "
console.log('1: sync');
setTimeout(() => console.log('5: setTimeout'), 0);
setImmediate(() => console.log('6: setImmediate'));
Promise.resolve().then(() => console.log('4: promise microtask'));
process.nextTick(() => console.log('3: nextTick'));
console.log('2: sync end');
"
```

> [!cheatsheet] Event Loop, Promises & async/await — Master Cheat Sheet
> ### 1. Execution Order
> - **Sync stack → `process.nextTick` → `Promise` microtasks → Timers → I/O Poll → `setImmediate` (Check) → Close.**
>
> ### 2. Concurrency Rules
> - **Independent I/O:** Use `Promise.all` (fail-fast) or `Promise.allSettled` (partial success).
> - **Large batches:** Always cap concurrency (e.g., 10–25 in-flight) to protect DB pools and downstream APIs.
> - **CPU work:** Offload to `node:worker_threads` so the main event loop keeps ticking.
>
> ### 3. Reliability Checklist
> - [ ] Pass `AbortSignal.timeout(ms)` to every outbound `fetch()` call
> - [ ] Never `await` independent queries sequentially inside request handlers
> - [ ] Never leave floating Promises without `await` or `.catch()` (unhandled rejections exit Node.js)

---

## Interview questions

> [!interview]
> **In what order do `console.log`, `process.nextTick`, `Promise.then`, `setTimeout(..., 0)`, and `setImmediate` execute?**  
> Synchronous `console.log` runs first. When the call stack empties, Node.js drains `process.nextTick`, then the `Promise` microtask queue. Only after all microtasks finish does `libuv` enter the event loop phases: `setTimeout(..., 0)` runs in Timers and `setImmediate` runs in Check (and inside an I/O callback, `setImmediate` always fires before `setTimeout(..., 0)`).

> [!interview]
> **What is the difference between `Promise.all` and `Promise.allSettled` in a backend API?**  
> `Promise.all` short-circuits and rejects as soon as *any* input Promise rejects—ideal when all pieces are required to build a response. `Promise.allSettled` waits for every Promise to finish and returns an array of `{ status: 'fulfilled' | 'rejected' }` objects—ideal for batch jobs or webhook fan-outs where partial failures should be logged rather than aborting the rest.

> [!interview]
> **How do you cancel a slow downstream `fetch()` call in Node.js so it doesn't leak sockets?**  
> Pass an `AbortSignal` (e.g., `AbortSignal.timeout(3000)` or `new AbortController().signal`) to `fetch(url, { signal })`. When the timeout expires or the client disconnects (`req.on('close', () => controller.abort())`), Node.js aborts the underlying HTTP request and frees the socket.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Event Loop & Async Quiz](/practice/quiz/backend-ts-event-loop-async/).

<details>
<summary><strong>1. Does `async/await` run the awaited function on a separate OS thread?</strong></summary>

No. `async/await` suspends the function on the single main thread and schedules its continuation as a `Promise` microtask once the awaited I/O settles.
</details>

<details>
<summary><strong>2. Which drains first after synchronous code completes: `process.nextTick` or `Promise.resolve().then()`?</strong></summary>

`process.nextTick` drains first, followed by the `Promise` microtask queue.
</details>

<details>
<summary><strong>3. Three independent DB queries take 25 ms each. How fast is `await q1; await q2; await q3;` vs `await Promise.all([q1, q2, q3])`?</strong></summary>

Sequential takes ~75 ms; `Promise.all` runs them concurrently in ~25 ms.
</details>

<details>
<summary><strong>4. Why is `Promise.all(10_000_items.map(fn))` dangerous in production?</strong></summary>

It launches 10,000 concurrent operations simultaneously, exhausting DB connection pools, ephemeral ports, or downstream rate limits.
</details>

<details>
<summary><strong>5. What happens in Node.js 22 by default if a Promise rejects and has no `.catch()` or `try/catch` around `await`?</strong></summary>

The process terminates with a non-zero exit code (`UnhandledPromiseRejection`).
</details>

<details>
<summary><strong>6. When should you reach for `node:worker_threads` instead of `async/await`?</strong></summary>

When performing CPU-intensive work (image resizing, large CSV parsing, heavy crypto) that would otherwise block the main V8 event loop.
</details>

---

## Further Reading & Sources

- [Node.js Official Docs: The Node.js Event Loop](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [MDN: Promise.allSettled()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled)
- [Node.js Docs: Worker Threads](https://nodejs.org/api/worker_threads.html)
- [MDN: AbortSignal.timeout()](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static)

---

## Next

Previous: [The TypeScript Type System](../01-the-typescript-type-system/README.md) · Next: [Building an HTTP Service](../03-building-an-http-service/README.md) · Track overview: [Track: TypeScript and Node.js for Backend Engineers](../README.md)
