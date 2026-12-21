# Concurrency and Parallelism: Event Loops, Goroutines & Thread Safety

<!-- hero: hld -->
**Track 05: Caching & Performance · Lesson 8 of 10** · Prerequisites: [06-scaling-strategies-and-batch-processing](../06-scaling-strategies-and-batch-processing/README.md)

> [!sixty]
> 1. **Concurrency is structure; parallelism is simultaneous execution.** An async event loop handles 20,000 concurrent I/O sockets on 1 core by interleaving waits, while multi-core parallelism runs CPU math simultaneously across $N$ cores.
> 2. **Never run CPU-heavy work on a single-threaded event loop.** Calling `bcrypt.compareSync` (350 ms CPU) inside Node.js or sync compute in Python `asyncio` freezes all sockets and `/healthz` probes, triggering container crash loops.
> 3. **Offload CPU-bound work to worker pools or processes.** Use `worker_threads` in Node.js, `asyncio.to_thread` (for C-releasing extensions) or `ProcessPoolExecutor` (to bypass CPython's GIL), and goroutines across `GOMAXPROCS` in Go.
> 4. **`counter++` is not atomic—protect shared state.** Concurrent read-modify-write operations lose updates unless guarded by `sync.Mutex` or `atomic.AddInt64`.
> 5. **Always pass `context.Context` or cancellation bounds to goroutines.** Launching a goroutine that writes to an unbuffered channel with no receiver leaks its 2 KB stack and heap references until OOM.

> [!TIP]
> **The Golden Rule:** **Concurrency** is about *structure* (dealing with multiple I/O waits simultaneously on one or more cores); **Parallelism** is about *execution* (doing multiple CPU computations simultaneously on multiple hardware cores). Never run CPU-heavy operations (cryptography, image processing) directly inside an asynchronous event loop—it will block the main thread and freeze thousands of concurrent I/O connections.

## Roadmap

Async frameworks can juggle tens of thousands of concurrent connections on a single thread—right up until one synchronous password hash or un-cancelled goroutine freezes the event loop or leaks gigabytes of RAM.

After this lecture you will be able to:
- Distinguish I/O-bound **concurrency** (event loops, epoll, `async/await`) from CPU-bound **parallelism** (multi-core worker threads/processes).
- Compare Go's $M:N$ goroutine scheduler, Node.js's `libuv` event loop, and Python's `asyncio` + GIL model.
- Offload CPU-intensive tasks safely using Go fan-out/fan-in worker pools, Node.js `worker_threads`, and FastAPI `asyncio.to_thread`.
- Prevent shared-state race conditions (`sync.Mutex` / atomics), CPython GIL bottlenecks (`ProcessPoolExecutor`), and unbuffered-channel goroutine leaks.

> [!key]
> Keep event loops strictly non-blocking for I/O, offload CPU-bound math to worker threads or multi-process pools, and guard every shared counter and goroutine lifecycle.

---

## 1. Visual Mental Model: Concurrency vs Parallelism

Understanding the mechanical distinction between interleaving I/O waits and simultaneous hardware execution:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   Concurrency vs. Parallelism                          │
├───────────────────────────────────┬────────────────────────────────────┤
│ Concurrency (Structure)           │ Parallelism (Execution)            │
├───────────────────────────────────┼────────────────────────────────────┤
│ 1 Cook juggling 4 dishes          │ 4 Cooks cooking 4 dishes at once   │
│ Interleaves tasks while water boil│ Simultaneous instructions on CPUs  │
│ Solves I/O-Bound bottlenecks      │ Solves CPU-Bound bottlenecks       │
│ e.g., async/await, epoll, Node.js │ e.g., multiprocessing, multi-core  │
└───────────────────────────────────┴────────────────────────────────────┘
```

#### Asynchronous Non-Blocking Event Loop (I/O-Bound)

```mermaid
flowchart LR
    Req1["Req 1: Awaiting DB"] --> Loop["Single Event Loop\n(libuv / asyncio)\n20k concurrent sockets"]
    Req2["Req 2: Awaiting Redis"] --> Loop
    Req3["Req 3: Parsing JSON"] --> Loop

    classDef io fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    class Req1,Req2,Req3,Loop io;
```

#### Parallel Multiprocessing (CPU-Bound)

```mermaid
flowchart LR
    T1["Image Resize"] --> C1["Core 1"]
    T2["Argon2id Hash"] --> C2["Core 2"]
    T3["Brotli Compress"] --> C3["Core 3"]
    T4["PDF Render"] --> C4["Core 4"]

    classDef cpu fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    class T1,T2,T3,T4,C1,C2,C3,C4 cpu;
```

> [!model]
> Think of **Concurrency vs. Parallelism** like **one chef juggling four simmering pots (concurrency)** versus **four chefs each chopping vegetables at their own station (parallelism)**: if that single chef stops to hand-grind spices for 350 ms (`bcrypt.compareSync`), all four pots boil over and the kitchen's `/healthz` bell goes unanswered.

> [!pitfall]
> **Running synchronous CPU work on an event loop, using Python `threading` for CPU math, or leaking goroutines on unbuffered channels.** Sync hashing freezes Node/FastAPI health checks, CPython's GIL serializes threads onto 1 core (12.5% on an 8-core box), and abandoned unbuffered channel sends leak goroutines forever.

---

## 2. Runtimes Concurrency Architecture Comparison

| Runtime | Concurrency Primitive | Scheduling Model | CPU-Bound Strategy | I/O-Bound Strategy |
| :--- | :--- | :--- | :--- | :--- |
| **Go** | Goroutines (`go func()`) | $M:N$ Green Thread Scheduler across OS threads | Distribute work across goroutines (`GOMAXPROCS`) | Non-blocking channels & network poller |
| **Node.js** | Event Loop (libuv) | Single-threaded asynchronous cooperative loop | Offload to `Worker Threads` or external process | Asynchronous promises & non-blocking I/O |
| **Python** | `asyncio` Event Loop | Single-threaded cooperative loop with **GIL** | `ProcessPoolExecutor` (bypasses GIL) | `async def` with `await` on non-blocking drivers |

---

## 3. Production War Story: The CPU-Bound Hash Event Loop Freeze

### The Incident
A fast-growing fintech platform processed user authentication requests on a Node.js / FastAPI asynchronous backend. An engineer added password hashing during user login:

```javascript
// The Flaw: Calling synchronous CPU-bound hashing inside an async handler
app.post('/v1/auth/login', async (req, res) => {
  const { password, hash } = req.body;
  // Synchronous bcrypt takes 350ms of pure 100% CPU time!
  const valid = bcrypt.compareSync(password, hash); // BLOCKS THE ENTIRE EVENT LOOP!
  res.json({ valid });
});
```

During a marketing event, 500 users attempted to log in within a 5-second window:
1. Each login request held the single event-loop thread for **350 milliseconds** of continuous CPU execution.
2. During those 350ms, the main thread was completely frozen: it could not accept new TCP connections, process active database callbacks, or respond to health checks.
3. 500 sequential logins blocked the event loop for $500 \times 350\text{ms} = \mathbf{175 \text{ seconds}}$!
4. AWS load balancers marked the containers as unhealthy because `/healthz` probes timed out.
5. All application pods were terminated and restarted in an endless death loop, crashing the entire service for 40 minutes.

```mermaid
sequenceDiagram
    autonumber
    actor UserA as User (Login)
    participant EvLoop as Event Loop (1 Thread)
    participant ALB as Load Balancer

    UserA->>EvLoop: POST /login (bcrypt.compareSync)
    Note over EvLoop: CPU hash locks thread 350ms (FROZEN!)
    ALB->>EvLoop: GET /healthz (Timeout: 2s)
    Note over EvLoop: Cannot respond while hashing!
    ALB-->>ALB: Health Check FAILED!
    ALB->>EvLoop: Kill & restart container (Crash Loop)
```

### The Root Cause
**Synchronous CPU-Bound Execution on an Asynchronous Event Loop:** Calling compute-heavy algorithms synchronously blocks the event loop thread from interleaving concurrent I/O tasks.

### The Verified Fix
- **Offload CPU Work to Worker Pools / Threads:**
  In Node.js: Use asynchronous `bcrypt.compare` (which runs on libuv's background thread pool) or `worker_threads`.
  In Python: Use `await asyncio.to_thread(ph.verify, ...)` or a `ProcessPoolExecutor`.

---

## 4. Multi-Language Production Implementation

### Go: Fan-Out / Fan-In Worker Pool with Sync WaitGroup & Channels

```go
package main

import (
	"context"
	"fmt"
	"sync"
	"time"
)

type Job struct {
	ID    int
	Data  string
}

type Result struct {
	JobID  int
	Output string
	Err    error
}

// WorkerPool demonstrates parallel multi-core execution in Go
func WorkerPool(numWorkers int, jobs []Job) []Result {
	jobsChan := make(chan Job, len(jobs))
	resultsChan := make(chan Result, len(jobs))

	var wg sync.WaitGroup

	// 1. Spawn worker goroutines
	for w := 1; w <= numWorkers; w++ {
		wg.Add(1)
		go func(workerID int) {
			defer wg.Done()
			for job := range jobsChan {
				// Process job
				out := fmt.Sprintf("Worker %d processed job %d (%s)", workerID, job.ID, job.Data)
				resultsChan <- Result{JobID: job.ID, Output: out}
			}
		}(w)
	}

	// 2. Feed jobs to channel
	for _, job := range jobs {
		jobsChan <- job
	}
	close(jobsChan)

	// 3. Wait for all workers to finish in background
	wg.Wait()
	close(resultsChan)

	// 4. Collect results (Fan-In)
	var results []Result
	for res := range resultsChan {
		results = append(results, res)
	}

	return results
}
```

---

### Node.js (TypeScript): Offloading CPU-Bound Tasks to Worker Threads

```typescript
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import express, { Request, Response } from 'express';

if (!isMainThread) {
  // Worker Thread: Computes heavy CPU work without blocking main event loop
  const { iterations } = workerData;
  let count = 0;
  for (let i = 0; i < iterations; i++) {
    count += i;
  }
  parentPort?.postMessage({ result: count });
} else {
  // Main Thread: Serves HTTP API
  const app = express();

  function runCpuTask(iterations: number): Promise<number> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(__filename, { workerData: { iterations } });
      worker.on('message', (data) => resolve(data.result));
      worker.on('error', reject);
    });
  }

  app.get('/v1/heavy-compute', async (req: Request, res: Response) => {
    // Non-blocking: Offloaded to worker thread!
    const result = await runCpuTask(100_000_000);
    res.json({ result });
  });

  app.get('/healthz', (req: Request, res: Response) => {
    // Stays 100% responsive (<1ms) even while heavy compute runs!
    res.send('OK');
  });

  app.listen(3000, () => console.log('Server running on port 3000'));
}
```

---

### Python: FastAPI Asyncio with `to_thread` for CPU-Bound Offloading

```python
import asyncio
import time
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="Non-Blocking Concurrency API")

def cpu_intensive_password_hash(secret: str) -> str:
    # Heavy CPU calculation: 200ms CPU burn
    time.sleep(0.2)
    return f"hashed_{secret}"

@app.post("/v1/auth/hash")
async def compute_hash(secret: str):
    # CRITICAL: asyncio.to_thread runs CPU work on a background worker thread!
    # Event loop remains 100% free to serve other concurrent HTTP requests
    hashed_result = await asyncio.to_thread(cpu_intensive_password_hash, secret)
    return {"status": "computed", "result": hashed_result}

@app.get("/healthz")
async def health():
    # Instant response: never blocked by hashing operations!
    return {"status": "healthy"}
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Query Health Check Under Simulated Load
```bash
curl.exe -i http://localhost:8000/healthz
```
**Expected Response (<1ms Latency):**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{"status":"healthy"}
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The Danger of Race Conditions with Shared Variables</b></summary>

**Scenario:** In a multi-threaded Go or Node.js worker, two threads simultaneously execute: `counter++` where `counter = 0`. What is the value of `counter` after both complete?

**Correct Analysis:** 1 or 2. `counter++` is not an atomic operation; it consists of three separate CPU assembly instructions: (1) Read memory into CPU register, (2) Increment register value, (3) Write register back to memory. If Thread A and Thread B read `0` simultaneously, both increment to `1` and both write `1` back, losing one of the updates. Shared state must be protected using a **Mutex (`sync.Mutex`)** or atomic instructions (**`atomic.AddInt64`**).
</details>

<details>
<summary><b>Checkpoint 2: The Python Global Interpreter Lock (GIL) Limitation</b></summary>

**Scenario:** A developer uses Python's `threading.Thread` to spawn 8 threads on an 8-core CPU to crunch matrix mathematical calculations. CPU utilization peaks at only 12.5% (exactly 1 core). Why?

**Correct Analysis:** The Global Interpreter Lock (GIL). In standard CPython, the GIL is a mutex that prevents multiple native OS threads from executing Python bytecode simultaneously. While threads can achieve concurrency on I/O waits (network/disk), CPU-bound Python operations are strictly serialized onto a single CPU core. True multi-core CPU parallelism in Python requires the **`multiprocessing`** module or `ProcessPoolExecutor`, which spawns independent OS processes with their own memory spaces and GILs.
</details>

<details>
<summary><b>Checkpoint 3: Goroutine Leaks in Go Applications</b></summary>

**Scenario:** A Go handler launches a goroutine: `go func() { ch <- compute() }()`. If the caller times out or abandons the unbuffered channel `ch`, what happens to that goroutine?

**Correct Analysis:** A Goroutine Leak. Because `ch` is unbuffered and has no active receiver, the goroutine blocks forever trying to write to `ch`. The goroutine's 2 KB stack and associated heap objects remain permanently allocated in memory. Over millions of requests, leaked goroutines consume gigabytes of RAM until the server crashes. Goroutines must always be passed a `context.Context` to handle cancellation and avoid unbuffered channel blocks.
</details>

---

> [!cheatsheet] Concurrency & Parallelism — Master Cheat Sheet
> ### 1. Runtime Models
> - **Go:** $M:N$ goroutines across `GOMAXPROCS` OS threads; channels + `sync.Mutex` / `atomic`.
> - **Node.js:** Single-threaded `libuv` event loop for I/O; `worker_threads` for CPU-bound work.
> - **Python:** Single-threaded `asyncio` for I/O; `ProcessPoolExecutor` / `multiprocessing` to bypass GIL for CPU math.
>
> ### 2. Classic Concurrency Traps
> - **Event Loop Freeze:** Sync CPU work (`bcrypt.compareSync`) blocks all requests + `/healthz`.
> - **Race Condition:** `counter++` is 3 non-atomic steps (read, add, write) $\rightarrow$ use `Mutex` or `atomic`.
> - **Goroutine Leak:** Unbuffered `ch <- val` with no receiver blocks forever $\rightarrow$ use `context.Context` + `select`.
>
> ### 3. Production Checklist
> - [ ] Never call sync CPU functions (`compareSync`, heavy JSON/regex/crypto) on Node/asyncio event loops
> - [ ] Use `ProcessPoolExecutor` (not `threading.Thread`) for CPU-bound Python workloads
> - [ ] Protect shared mutable state with `sync.Mutex` or `atomic` operations
> - [ ] Always pass `context.Context` to background goroutines so abandoned sends can cancel

---

## Interview questions

> [!interview]
> **Why did calling `bcrypt.compareSync()` inside a Node.js `/login` route cause Kubernetes/ALB health check crash loops?**  
> Node.js runs JavaScript on a single event-loop thread. Each `bcrypt.compareSync()` call monopolized the thread for 350 ms of 100% CPU, preventing the server from accepting sockets or answering `GET /healthz`. 500 concurrent logins queued 175 seconds of CPU work, causing the ALB to mark pods unhealthy and restart them in a loop.

> [!interview]
> **Why does spawning 8 `threading.Thread` workers in Python on an 8-core machine still max out at ~12.5% total CPU for matrix math?**  
> CPython's **Global Interpreter Lock (GIL)** allows only one native OS thread to execute Python bytecode at a time. Threads help with I/O waits, but CPU-bound Python code is serialized onto 1 core. Use `multiprocessing` or `ProcessPoolExecutor` so each worker runs in its own OS process with its own GIL.

> [!interview]
> **What causes a goroutine leak on `go func() { ch <- compute() }()`, and how do you prevent it?**  
> If `ch` is unbuffered and the caller returns early on a timeout, nobody ever reads from `ch`, so the goroutine blocks forever holding its stack and heap objects. Prevent it by buffering `ch` (`make(chan T, 1)`) or selecting on `ctx.Done()`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Concurrency & Parallelism Quiz](/practice/quiz/backend-cache-concurrency-and-parallelism/).

<details>
<summary><strong>1. What is the core distinction between concurrency and parallelism?</strong></summary>

**Concurrency** is structuring a program to interleave multiple tasks (e.g., 20k I/O waits on one event loop), while **parallelism** is executing multiple CPU computations simultaneously across multiple cores.
</details>

<details>
<summary><strong>2. How should you run a 200 ms CPU-heavy calculation in a Node.js Express API without blocking `/healthz`?</strong></summary>

Offload it to a **`worker_threads` Worker** (or async C++ addon pool like `bcrypt.compare`), keeping the main event loop free to answer `/healthz` in `<1 ms`.
</details>

<details>
<summary><strong>3. Why is `counter++` unsafe across two concurrent threads without synchronization?</strong></summary>

It compiles to three non-atomic steps (load, increment, store); two threads can both read `0` and both write `1`, losing an increment. Use a Mutex or `atomic.AddInt64`.
</details>

<details>
<summary><strong>4. Why does `threading.Thread` fail to parallelize CPU-bound Python code across 8 cores?</strong></summary>

CPython's **Global Interpreter Lock (GIL)** serializes Python bytecode execution to one thread at a time; use `ProcessPoolExecutor` / `multiprocessing` instead.
</details>

<details>
<summary><strong>5. In Go's `WorkerPool`, why must `close(jobsChan)` be called after feeding all jobs?</strong></summary>

So each worker's `for job := range jobsChan` loop terminates cleanly after draining all jobs, allowing `wg.Wait()` to unblock.
</details>

<details>
<summary><strong>6. What happens if a goroutine tries to send to an unbuffered channel after the HTTP handler timed out and exited?</strong></summary>

It blocks forever (**goroutine leak**), retaining its stack and referenced memory until the process restarts or OOMs.
</details>

---

## Further Reading & Sources

- [Rob Pike: Concurrency is not Parallelism](https://go.dev/blog/waza-talk)
- [Node.js Documentation: The Node.js Event Loop, Timers, and process.nextTick()](https://nodejs.org/en/docs/guides/event-loop-timers-and-nexttick/)
- [Python Documentation: asyncio — Asynchronous I/O](https://docs.python.org/3/library/asyncio.html)

---

## Next Steps

Advance to the next module:
[../08-profiling-and-performance-testing/README.md](../08-profiling-and-performance-testing/README.md)
Master profiling tools (pprof, flamegraphs, memory allocation analysis) and load testing frameworks (k6, Locust) to detect latency degradation before deploying to production.
