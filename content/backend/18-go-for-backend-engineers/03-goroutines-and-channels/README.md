# Goroutines and Channels

<!-- hero: hld -->
**Track 18: Go for Backend Engineers · Lesson 4 of 8** · Prerequisites: [Lesson 3: Errors and defer](../02-errors-and-defer/README.md)

> [!sixty]
> 1. **Goroutines are cheap user-space tasks, not OS threads.** Starting at ~2 KB of stack, hundreds of thousands of goroutines are multiplexed onto a small pool of OS threads (`GOMAXPROCS`) by Go's M:N scheduler.
> 2. **Channels synchronize and communicate by value.** Sending on an unbuffered channel blocks until a receiver is ready; buffered channels block only when full.
> 3. **Only the sender should close a channel.** Closing tells receivers "no more values" (`v, ok := <-ch` returns `ok == false`), while sending to or double-closing a closed channel panics.
> 4. **`select` multiplexes channels and enforces timeouts.** Combine `case v := <-ch:` with `case <-ctx.Done():` so goroutines never block forever when a caller disappears.
> 5. **Every goroutine needs a clear exit path.** A goroutine blocked on an unbuffered send whose receiver already timed out and returned will leak memory forever.

## Roadmap

In Python, scaling I/O concurrency means choosing between threading (constrained by the GIL) or `asyncio` (requiring `async/await` everywhere). Go gives you lightweight goroutines and typed channels as first-class primitives—but without discipline, they make it easy to leak goroutines under timeouts.

After this lecture you will be able to:
- Explain how Go's M:N scheduler (`G`, `M`, `P`) multiplexes goroutines across CPU cores without OS-thread overhead.
- Choose between unbuffered (rendezvous) and buffered channels and apply channel-closing rules safely.
- Use `select` with `context.Done()` or `time.NewTimer` to enforce timeouts and prevent goroutine leaks.
- Build bounded worker pools and fan-out/fan-in pipelines for concurrent backend workloads.

> [!key]
> Never spawn a goroutine without knowing how and when it will terminate; use `select` with `ctx.Done()` or buffered results so timed-out callers never leave orphaned senders behind.

---

## Why This Matters

A common backend pattern is fanning out 3 downstream calls (user profile, inventory, pricing) in parallel and returning within a 200 ms SLA. If you launch 3 goroutines with unbuffered channels and return early when the 200 ms timeout fires, the slow downstream goroutine will block forever trying to send its result to a receiver that no longer exists—slowly leaking goroutines and memory until the pod OOMs.

---

## 1. Architectural Mental Model: The M:N Scheduler & Channels

Go's runtime scheduler maps **G** (goroutines) onto **M** (OS threads) via **P** (logical processors, defaulting to `runtime.NumCPU()`):

```mermaid
flowchart LR
    subgraph Goroutines["Goroutines (G) ~2 KB each"]
        G1["G1 (HTTP Req 1)"]
        G2["G2 (HTTP Req 2)"]
        G3["G3 (Worker)"]
    end
    subgraph Processors["Logical Processors (P = GOMAXPROCS)"]
        P1["P1 Local Run Queue"]
        P2["P2 Local Run Queue"]
    end
    subgraph Threads["OS Threads (M)"]
        M1["M1"]
        M2["M2"]
    end
    G1 --> P1 --> M1
    G2 --> P1
    G3 --> P2 --> M2
```

> [!model]
> Think of **unbuffered channels** like a **hand-to-hand baton pass** (both runner and receiver must meet at the same instant), and **buffered channels** like a **fixed-size mail slot** (the sender drops a letter and walks away unless the slot is full).

> [!pitfall]
> **Leaking goroutines on timeout with unbuffered channels.**
> If a handler creates `ch := make(chan Result)` (unbuffered), spawns a goroutine that does `ch <- res`, and returns early on `case <-ctx.Done():`, the spawned goroutine blocks **forever** on `ch <- res`. Always either buffer the channel (`make(chan Result, 1)`) or `select` on `ctx.Done()` in the sender too.

### Channel Behavior Matrix

| Operation | `nil` Channel | Open Channel | Closed Channel |
| :--- | :--- | :--- | :--- |
| **Send (`ch <- v`)** | Blocks forever | Blocks if full / no receiver | **Panic** (`send on closed channel`) |
| **Receive (`v, ok := <-ch`)** | Blocks forever | Blocks if empty | Returns zero value immediately (`ok == false`) |
| **`close(ch)`** | **Panic** | Marks channel closed | **Panic** (`close of closed channel`) |

---

## 2. `select`, Timeouts, and Leak-Free Fan-Out

Here is a leak-free timeout wrapper around a slow operation using a **buffered channel of size 1** so the sender never hangs even if the caller times out:

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

func fetchWithTimeout(ctx context.Context) (string, error) {
	ch := make(chan string, 1) // Buffer of 1 prevents goroutine leak on timeout

	go func() {
		time.Sleep(120 * time.Millisecond) // Simulate slow downstream call
		ch <- "pricing-ok"
	}()

	select {
	case res := <-ch:
		return res, nil
	case <-ctx.Done():
		return "", fmt.Errorf("fetch pricing: %w", ctx.Err())
	}
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()

	res, err := fetchWithTimeout(ctx)
	fmt.Println("res:", res, "err:", errors.Is(err, context.DeadlineExceeded))
}
```

### Bounded Worker Pool Pattern

Spawning `go process(job)` for 100,000 queued jobs can overwhelm databases and file descriptors. Instead, start a fixed number of workers reading from one shared `jobs` channel:

```go
func runPool(ctx context.Context, jobs <-chan int, workers int) <-chan int {
	results := make(chan int, workers)
	// Typically paired with sync.WaitGroup (covered in Lesson 5) to close(results)
	for w := 0; w < workers; w++ {
		go func() {
			for j := range jobs {
				select {
				case <-ctx.Done():
					return
				case results <- j * 2:
				}
			}
		}()
	}
	return results
}
```

---

## 3. Production War Story: The `time.After` Memory Spike in a Hot Loop

| Field | Incident Details |
| :--- | :--- |
| **Symptom** | A Go stream consumer processing 50,000 messages/sec saw steady heap growth and GC pressure |
| **Root Cause** | Inside a `for { select { case msg := <-in: ... case <-time.After(5*time.Second): ... } }` loop, every message allocated a brand-new 5-second `time.Timer` that stayed live in the runtime timer heap until it expired (5 seconds * 50,000/s = 250,000 live timers) |
| **Fix** | Create one `timer := time.NewTimer(5 * time.Second)` outside the loop and `timer.Reset(5 * time.Second)` on each iteration (with `defer timer.Stop()`) |

---

> [!cheatsheet] Goroutines & Channels — Master Cheat Sheet
> ### 1. Goroutine & Channel Rules
> - **Sender closes, never receiver:** Receivers detect closure with `v, ok := <-ch` or `for v := range ch`.
> - **Directional types:** Use `chan<- T` (send-only) and `<-chan T` (receive-only) in function signatures to enforce ownership at compile time.
> - **Unbuffered = synchronization; Buffered = bounded queue.**
>
> ### 2. Leak & Deadlock Prevention Checklist
> - [ ] Ensure every spawned goroutine can exit on `<-ctx.Done()` or channel close
> - [ ] Use buffered channels (`make(chan T, 1)`) for single-result async goroutines that may be abandoned on timeout
> - [ ] Bound concurrency with a fixed worker pool or semaphore channel instead of unbounded `go func()` in loops
> - [ ] Reuse `time.NewTimer` + `Reset` instead of `time.After` inside high-throughput `for/select` loops

---

## Interview questions

> [!interview]
> **How does a goroutine differ from an OS thread, and what is Go's M:N scheduler?**  
> An OS thread starts with ~1–8 MB of fixed stack and requires kernel context switches. A goroutine is a user-space task managed by the Go runtime starting at ~2 KB of growable stack. Go's M:N scheduler multiplexes `G` goroutines across `M` OS threads using `P` logical processors (`GOMAXPROCS`), parking goroutines on channel ops or network I/O (`netpoller`) without blocking the underlying OS thread.

> [!interview]
> **What happens if you send to a closed channel, receive from a closed channel, or receive from a `nil` channel?**  
> Sending to a closed channel panics. Receiving from a closed channel never blocks—it drains any buffered values and then immediately returns the channel's zero value with `ok == false`. Sending to or receiving from a `nil` channel blocks forever (which is useful inside `select` to dynamically disable a case).

> [!interview]
> **Describe a common way goroutines leak in HTTP services and how to prevent it.**  
> If an HTTP handler spawns a goroutine that sends its result to an unbuffered channel, and the handler returns early when the request context times out, the child goroutine blocks forever on the channel send. Prevent it by giving the channel a buffer of 1 (`make(chan T, 1)`) or having the sender `select` on `<-ctx.Done()`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Goroutines and Channels Quiz](/practice/quiz/backend-go-goroutines-and-channels/).

<details>
<summary><strong>1. Who should close a channel—the sender or the receiver?</strong></summary>

Only the sender (or a coordinator after all senders have finished). Receivers never close a channel because sending to a closed channel panics.
</details>

<details>
<summary><strong>2. What does <code>v, ok := &lt;-ch</code> return after <code>ch</code> is closed and drained?</strong></summary>

It returns immediately without blocking, with `v` set to the zero value of the channel's element type and `ok` set to `false`.
</details>

<details>
<summary><strong>3. What happens if two cases in a <code>select</code> statement are ready at the same time?</strong></summary>

Go picks one of the ready cases uniformly at random, preventing starvation.
</details>

<details>
<summary><strong>4. Why does <code>make(chan Result, 1)</code> prevent a goroutine leak in a timeout wrapper?</strong></summary>

Because the single send can succeed into the buffer without waiting for a receiver, allowing the goroutine to finish and be garbage-collected even if the caller already timed out.
</details>

<details>
<summary><strong>5. What happens when you send to or receive from a <code>nil</code> channel?</strong></summary>

Both operations block forever. Inside a `select` statement, setting a channel variable to `nil` is an idiomatic way to disable that `case`.
</details>

<details>
<summary><strong>6. Why should you avoid <code>time.After</code> inside a high-throughput <code>for/select</code> loop?</strong></summary>

`time.After` allocates a new `time.Timer` on every iteration that is not garbage-collected until it fires, causing memory and timer-heap pressure under high message rates.
</details>

---

## Further Reading & Sources

- [Effective Go: Concurrency](https://go.dev/doc/effective_go#concurrency)
- [Go Blog: Share Memory By Communicating](https://go.dev/blog/codelab-share)
- [Go Blog: Pipelines and cancellation](https://go.dev/blog/pipelines)

---

## Next

Next: [Synchronization and Context](../04-synchronization-and-context/README.md) · Track overview: [Track: Go for Backend Engineers](../README.md)
