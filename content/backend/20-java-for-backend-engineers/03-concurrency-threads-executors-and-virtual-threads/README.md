# Concurrency: Threads, Executors and Virtual Threads

<!-- hero: hld -->
**Track 20: Java for Backend Engineers · Lesson 4 of 8** · Prerequisites: [Collections and Streams](../02-collections-and-streams/README.md)

> [!sixty]
> 1. **Platform threads wrap OS kernel threads (~1 MB stack each); virtual threads are cheap JVM-managed continuations.** You can run ~1,000–4,000 platform threads before exhausting RAM/context-switching, but 100,000+ virtual threads fit easily in heap for blocking I/O.
> 2. **Virtual threads do NOT make CPU-bound code faster.** They eliminate thread-per-request memory and blocking bottlenecks for network/DB I/O by unmounting from their carrier OS thread whenever they park on I/O.
> 3. **Never pool virtual threads; create one per task.** Use `Executors.newVirtualThreadPerTaskExecutor()` and bound downstream concurrency (e.g. DB connections) with a `Semaphore` instead of a thread pool.
> 4. **Avoid `synchronized` blocks around blocking I/O on Java 21 (pinning).** On Java 21, holding a `synchronized` monitor while doing network/DB I/O *pins* the virtual thread to its carrier OS thread; prefer `ReentrantLock` for I/O-wrapping locks (resolved in Java 24 via JEP 491).
> 5. **Race conditions require explicit synchronization or lock-free atomics.** Use `AtomicLong` / `LongAdder` for counters, `ConcurrentHashMap` for shared maps, and `CompletableFuture` or `StructuredTaskScope` for fan-out/fan-in.

## Roadmap

Modern Java backends handle thousands of concurrent HTTP requests, database queries, and downstream API calls. Understanding how OS platform threads, `ExecutorService` pools, locks, and Java 21 Virtual Threads (Project Loom) work prevents both thread-pool starvation and subtle race conditions.

After this lecture you will be able to:
- Contrast OS platform threads (`Thread`, `ExecutorService`) with Java 21 Virtual Threads (`Thread.ofVirtual()`, `newVirtualThreadPerTaskExecutor()`).
- Prevent race conditions and visibility bugs using `volatile`, `AtomicLong`, `ConcurrentHashMap`, and `ReentrantLock`.
- Fan out concurrent I/O calls cleanly with `CompletableFuture` or virtual threads while bounding downstream load with `Semaphore` and timeouts.
- Diagnose virtual thread **pinning** (`-Djdk.tracePinnedThreads=full`) and thread-pool exhaustion under slow downstream dependencies.

> [!key]
> Use **bounded platform-thread pools** for CPU-bound work and **one virtual thread per task** (paired with explicit timeouts and `Semaphore` concurrency limits) for blocking I/O.

---

## Why This Matters

For two decades, Java backend engineers had an unpleasant choice:
- **Thread-per-request with platform threads (Tomcat default 200 threads):** Simple synchronous code, but 200 slow downstream calls saturate all 200 threads and stall the entire service even when CPU is at 5%.
- **Reactive / async callbacks (WebFlux / Netty):** High concurrency, but painful stack traces, viral `Mono`/`Flux` types, and complex debugging.

Java 21 **Virtual Threads** solve this by letting you write straightforward, readable, synchronous blocking code that scales like async non-blocking I/O.

---

## 1. Architectural Mental Model: Platform Threads vs. Virtual Threads

```mermaid
flowchart TD
    subgraph Platform["Platform Thread Model (1:1 OS Thread)"]
        PT1["Platform Thread 1 (~1MB stack)"] --> OS1["OS Kernel Thread 1"]
        PT2["Platform Thread 2 (~1MB stack)"] --> OS2["OS Kernel Thread 2"]
    end

    subgraph Virtual["Java 21 Virtual Thread Model (M:N)"]
        VT1["Virtual Thread 1"] -.->|Mounted when running| Carrier["ForkJoinPool Carrier<br/>(OS Thread per CPU core)"]
        VT2["Virtual Thread 2 (Parked on DB I/O)"] -.->|Unmounted to Heap| Heap["JVM Heap Stack Chunk (~KB)"]
        VT3["Virtual Thread 3"] -.->|Mounted| Carrier
    end
```

When a virtual thread calls `httpClient.send(...)` or `socket.read()`:
1. The JDK intercepts the blocking call, **unmounts** the virtual thread's stack frame onto the Java heap, and frees the carrier OS thread.
2. The carrier OS thread immediately picks up another runnable virtual thread.
3. When the OS `epoll`/`kqueue` signals the socket is ready, the virtual thread is scheduled back onto an available carrier thread and resumes seamlessly.

> [!model]
> Think of **platform threads** like **dedicated VIP chauffeurs**: each guest gets their own driver who sits in the car waiting while the guest eats dinner (blocking I/O), so 200 diners tie up 200 cars. **Virtual threads** are like **an Uber fleet equal to your CPU cores**: drivers drop a guest off at the restaurant (unmount on I/O) and immediately serve other passengers until the guest requests a pickup.

> [!pitfall]
> **Pinning virtual threads with `synchronized` around I/O (Java 21) or unbounded fan-out.** In Java 21, if a virtual thread enters a `synchronized` block and performs blocking I/O (JDBC, HTTP, `Thread.sleep`), it **pins** to its carrier OS thread, collapsing concurrency down to CPU core count! Also, spawning 50,000 virtual threads that all hit PostgreSQL simultaneously will still crush your database—always bound downstream concurrency with a `Semaphore`.

---

## 2. Systematic Comparison Grids & Concurrency Primitives

### Platform Threads vs. Virtual Threads vs. Reactive

| Dimension | Platform Thread Pool (`FixedThreadPool`) | Virtual Threads (Java 21) | Reactive (`WebFlux` / Netty) |
| :--- | :--- | :--- | :--- |
| **Memory per thread** | ~1 MB native stack (`-Xss`) | ~Few KB on heap (grows dynamically) | Event-loop (few threads total) |
| **Max concurrent tasks** | Hundreds to low thousands | Hundreds of thousands | Hundreds of thousands |
| **Best workload** | CPU-bound computation | **Blocking network / DB I/O** | Streaming / backpressure pipelines |
| **Code & stack traces** | Simple blocking; clear stack traces | Simple blocking; clear stack traces | Callback/operator chains; harder debugging |
| **Should you pool them?** | **Yes** (creation is expensive) | **No** (create a fresh one per task) | N/A (event loop) |

### Thread-Safety & Coordination Primitives

| Primitive | Use Case | Pitfall to Avoid |
| :--- | :--- | :--- |
| **`volatile`** | Visibility of a single flag across threads (`volatile boolean running`) | Does **not** make `count++` atomic (read-modify-write still races!) |
| **`AtomicLong` / `LongAdder`** | Lock-free counters (`LongAdder` wins under high contention) | Don't use two separate `AtomicLong`s expecting joint atomicity |
| **`ReentrantLock`** | Mutual exclusion around critical sections; safe with Java 21 virtual threads | Always `unlock()` inside a `finally` block |
| **`Semaphore`** | Bounding concurrent access to a scarce resource (e.g., max 20 DB/API calls) | Forgetting `release()` in `finally` leaks permits |
| **`CompletableFuture`** | Async composition (`supplyAsync`, `allOf`, `.orTimeout(2, SECONDS)`) | Leaving `supplyAsync` on `commonPool()` for blocking I/O |

---

## 3. Production War Story Post-Mortem: Carrier Thread Pinning via `synchronized` Cache

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Virtual-Thread Service Deadlocked at 100 RPS) |
| **Detection / Resolution Time** | Detected in 5 minutes via p99 latency > 30s / Resolved in 20 minutes |
| **Impact** | Enabling `spring.threads.virtual.enabled=true` made throughput *worse* than platform threads |

### What Happened

A team upgraded to Java 21 and enabled virtual threads. Under load, the 4-vCPU container stopped accepting requests at just ~100 RPS. Thread dumps showed all 4 carrier threads stuck inside `TokenCache.getOrRefresh()`, which was marked `synchronized` and called an external OAuth endpoint over HTTP when a token expired.

```mermaid
sequenceDiagram
    autonumber
    participant VT as Virtual Threads (4 concurrent)
    participant Carrier as 4 Carrier OS Threads
    participant Auth as OAuth Server (500ms)

    VT->>Carrier: Enter synchronized getOrRefresh()
    Carrier->>Auth: Blocking HTTP call inside synchronized!
    Note over Carrier: Java 21 PINNING: carrier OS thread cannot unmount!<br/>All 4 carrier threads blocked waiting on Auth!
```

### Root Cause Analysis

1. **Java 21 `synchronized` Pinning:** On Java 21, a virtual thread inside a `synchronized` method cannot unmount from its carrier OS thread during blocking I/O.
2. **All Carriers Exhausted:** With only 4 carrier threads on a 4-vCPU pod, 4 concurrent cache refreshes pinned all 4 OS threads, starving every other virtual thread in the JVM.

### The Fix & Architectural Hardening

> [!IMPORTANT]
> **Replace `synchronized` with `ReentrantLock`** around any code path that can perform I/O or call unknown callbacks when running on Java 21 virtual threads.

- **Fixed code:** Swapped `synchronized` for `private final ReentrantLock lock = new ReentrantLock();` (allowing virtual threads to unmount cleanly even while waiting or doing I/O).
- **Diagnostics:** Added `-Djdk.tracePinnedThreads=full` in staging tests to catch any library holding monitors across blocking calls.

---

## 4. Practical Example: Bounded Fan-Out with Virtual Threads & `Semaphore`

```java
import java.time.Duration;
import java.util.List;
import java.util.concurrent.*;

public class ParallelPriceFetcher {
    // Cap concurrent downstream calls so we don't DDoS our own partner API
    private static final Semaphore DOWNSTREAM_LIMIT = new Semaphore(20);

    public static List<String> fetchAllPrices(List<String> skus) throws InterruptedException {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<String>> futures = skus.stream()
                .map(sku -> executor.submit(() -> fetchWithLimit(sku)))
                .toList();

            return futures.stream()
                .map(f -> {
                    try {
                        return f.get(2, TimeUnit.SECONDS);
                    } catch (Exception e) {
                        return "UNAVAILABLE";
                    }
                })
                .toList();
        }
    }

    private static String fetchWithLimit(String sku) throws InterruptedException {
        DOWNSTREAM_LIMIT.acquire();
        try {
            // Simulated blocking HTTP/DB call: virtual thread unmounts here!
            Thread.sleep(Duration.ofMillis(50));
            return sku + ":19.99";
        } finally {
            DOWNSTREAM_LIMIT.release();
        }
    }
}
```

---

## 5. Practice Labs & Spot the Bug

> [!exercise] Lab 1: Detect Carrier Pinning with `-Djdk.tracePinnedThreads=full`
> **Goal:** Observe how `synchronized` pins a virtual thread on `Thread.sleep` in Java 21 and verify `ReentrantLock` fixes it.
>
> <details>
> <summary>Step-by-Step Solution</summary>
>
> 1. Run a small test with `Thread.startVirtualThread(() -> { synchronized (lock) { Thread.sleep(100); } });` using:
>    ```bash
>    java -Djdk.tracePinnedThreads=full PinningDemo.java
>    ```
> 2. Observe the stack trace printed by the JVM flagging the `synchronized` frame.
> 3. Replace `synchronized (lock)` with `reentrantLock.lock(); try { ... } finally { reentrantLock.unlock(); }` and re-run—the pinning warning disappears.
>
> </details>

> [!exercise] Spot the Bug: Why Does `counter` Lose Increments Under Load?
> ```java
> public class RequestCounter {
>     private volatile long count = 0;
>     public void recordRequest() {
>         count++; // Called concurrently by 200 request threads!
>     }
> }
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> **Bug:** `volatile` guarantees cross-thread visibility, *not* atomicity. `count++` is three separate operations (read `count`, add 1, write `count`), so concurrent threads overwrite each other's updates.
> **Fix:** Use `private final AtomicLong count = new AtomicLong();` (or `LongAdder` under heavy contention) and call `count.incrementAndGet()`.
>
> </details>

---

> [!cheatsheet] Concurrency & Virtual Threads — Master Cheat Sheet
> ### 1. Choosing the Threading Model
> - **Blocking I/O (HTTP, JDBC, gRPC):** Virtual threads (`Executors.newVirtualThreadPerTaskExecutor()`), never pooled.
> - **CPU-bound math/compression:** Fixed platform thread pool sized to `Runtime.getRuntime().availableProcessors()`.
>
> ### 2. Safety & Production Checklist
> - [ ] Never pool virtual threads; bound downstream concurrency with a `Semaphore` instead
> - [ ] Replace `synchronized` with `ReentrantLock` around I/O paths on Java 21 to avoid carrier pinning
> - [ ] Never rely on `volatile` for compound `count++` updates—use `AtomicLong` / `LongAdder`
> - [ ] Always set explicit timeouts (`Future.get(timeout, unit)`, `orTimeout(...)`) on concurrent fan-outs

---

## Interview questions

> [!interview]
> **How do Java 21 Virtual Threads scale to 100,000+ concurrent requests when the OS only has 8 CPU cores?**  
> Virtual threads are managed by the JVM rather than mapped 1:1 to OS kernel threads. When a virtual thread performs blocking I/O (like a socket read or `Thread.sleep`), the JVM unmounts its lightweight stack frame onto the heap, freeing the underlying carrier OS thread to run other virtual threads.

> [!interview]
> **Why shouldn't you put virtual threads inside a fixed-size `ThreadPoolExecutor`?**  
> Pooling exists to amortize the high creation cost and ~1 MB stack memory of OS platform threads. Virtual threads are cheap to create (~KB on heap) and designed to be created per task (`newVirtualThreadPerTaskExecutor()`). If you need to cap concurrent calls to a database or API, use a `Semaphore` instead of a thread pool.

> [!interview]
> **What is virtual thread pinning in Java 21, and how do you fix it?**  
> Pinning occurs when a virtual thread executes blocking I/O while inside a `synchronized` block or JNI call, preventing the JVM from unmounting it from its carrier OS thread. You can detect it with `-Djdk.tracePinnedThreads=full` and fix it by replacing `synchronized` with `ReentrantLock` (or upgrading to Java 24+, where JEP 491 unpins `synchronized`).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Concurrency & Virtual Threads Quiz](/practice/quiz/backend-java-concurrency-virtual-threads/).

<details>
<summary><strong>1. Why can't a JVM comfortably spawn 50,000 platform threads?</strong></summary>

Each platform thread wraps an OS thread with ~1 MB of native stack memory (~50 GB total) plus heavy OS kernel context-switching overhead.
</details>

<details>
<summary><strong>2. Do virtual threads speed up a single-threaded CPU-bound loop (e.g., calculating primes)?</strong></summary>

No. Virtual threads improve throughput for *blocking I/O* workloads by freeing carrier threads while waiting; CPU-bound work is still bounded by physical CPU cores.
</details>

<details>
<summary><strong>3. What does <code>volatile</code> guarantee—and what does it NOT guarantee?</strong></summary>

It guarantees cross-thread visibility and prevents instruction reordering for that variable, but it does **not** make compound operations like `count++` atomic.
</details>

<details>
<summary><strong>4. How should you limit concurrent database or API calls when using virtual threads?</strong></summary>

Use a `Semaphore` (e.g., `new Semaphore(20)`) with `acquire()` and `release()` in a `finally` block—not a thread pool.
</details>

<details>
<summary><strong>5. Which JVM flag logs stack traces whenever a virtual thread pins its carrier thread?</strong></summary>

`-Djdk.tracePinnedThreads=full` (or `short`).
</details>

<details>
<summary><strong>6. What happens if you forget <code>lock.unlock()</code> in a <code>finally</code> block when using <code>ReentrantLock</code>?</strong></summary>

If an exception is thrown inside the critical section, the lock stays held forever, deadlocking all other threads waiting on it.
</details>

---

## Further Reading & Sources

- [JEP 444: Virtual Threads (Java 21)](https://openjdk.org/jeps/444)
- [Oracle Java 21 Virtual Threads Guide](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html)

---

## Next

Previous: [Collections and Streams](../02-collections-and-streams/README.md) · Next: [Building a Service with Spring Boot](../04-building-a-service-with-spring-boot/README.md) · Track overview: [Track: Java for Backend Engineers](../README.md)
