# Collections and Streams

<!-- hero: hld -->
**Track 20: Java for Backend Engineers · Lesson 3 of 8** · Prerequisites: [Classes, Interfaces and Generics](../01-classes-interfaces-and-generics/README.md)

> [!sixty]
> 1. **Pick the collection by access pattern, not habit.** `ArrayList` wins for index/iteration (`O(1)` get), `HashMap`/`HashSet` win for key lookup (`O(1)` average), and `ArrayDeque` beats `LinkedList` for queues and stacks.
> 2. **Broken `equals()`/`hashCode()` contracts corrupt `HashMap` and `HashSet`.** Any key type—especially mutable entities—must keep `hashCode()` consistent with `equals()` and never mutate key fields after insertion.
> 3. **Use `ConcurrentHashMap` for shared in-memory caches, never plain `HashMap`.** Concurrent writes to a non-synchronized `HashMap` cause lost updates, infinite loops, or `ConcurrentModificationException`.
> 4. **Java Streams are lazy, single-use data pipelines.** Intermediate operations (`filter`, `map`, `flatMap`) do zero work until a terminal operation (`toList()`, `collect()`, `sum()`) triggers execution.
> 5. **Avoid `parallelStream()` inside web request handlers.** `parallelStream()` shares the global `ForkJoinPool.commonPool()`, which can starve other HTTP requests if one stream blocks on I/O or slow CPU work.

## Roadmap

Every backend request transforms data—grouping line items by SKU, deduplicating webhook IDs, looking up feature flags in `O(1)` time, or aggregating metrics across thousands of records. Choosing the wrong collection or misusing `Stream`s silently degrades p99 latency.

After this lecture you will be able to:
- Choose the right `List`, `Set`, `Map`, or `Queue` implementation based on time complexity, ordering, and thread-safety guarantees.
- Implement `equals()` and `hashCode()` safely (or use `record`s) so `HashMap` and `HashSet` lookups never silently fail.
- Build readable, allocation-conscious data pipelines using `Stream` (`filter`, `map`, `flatMap`, `Collectors.groupingBy`, `toMap`, `toList()`).
- Recognize when `parallelStream()` hurts latency and when a plain `for` loop is cleaner and faster.

> [!key]
> Data structure choice (`ArrayList` vs. `HashMap` vs. `ConcurrentHashMap`) sets your **asymptotic latency floor**; Streams express transformations cleanly over those collections, but they never replace choosing the right `O(1)` lookup structure first.

---

## Why This Matters

In production Java services, two collection mistakes account for a surprising number of incidents:
1. **Accidental `O(n²)` loops:** Calling `list.contains(id)` inside a loop over 50,000 orders instead of indexing into a `HashSet` or `HashMap` turns a 5 ms request into a 12-second CPU spike.
2. **Thread-unsafe shared maps:** Storing an in-memory cache in a `static HashMap` or mutating a `List` while iterating throws `ConcurrentModificationException` or drops entries under concurrent HTTP traffic.

---

## 1. Architectural Mental Model: The Java Collections Framework & Stream Pipeline

```mermaid
flowchart TD
    Iterable["Iterable&lt;T&gt;"] --> Collection["Collection&lt;T&gt;"]
    Collection --> List["List&lt;T&gt;<br/>ArrayList (default), CopyOnWriteArrayList"]
    Collection --> Set["Set&lt;T&gt;<br/>HashSet, LinkedHashSet, TreeSet"]
    Collection --> Queue["Queue / Deque<br/>ArrayDeque, PriorityQueue, BlockingQueue"]
    Map["Map&lt;K, V&gt; (Separate Hierarchy)<br/>HashMap, LinkedHashMap, TreeMap, ConcurrentHashMap"]
```

### How `HashMap` Actually Works

When you call `map.put(key, value)`:
1. `HashMap` computes `key.hashCode()`, mixes high bits into low bits, and maps the hash to a bucket index (`hash & (n - 1)`).
2. If the bucket is empty, it stores the entry. If occupied (hash collision), it compares keys with `key.equals(existingKey)`.
3. In Java 8+, if a single bucket exceeds 8 colliding entries (and table capacity ≥ 64), the bucket converts from a linked list into a **red-black tree** (`O(log n)` worst case instead of `O(n)`).

> [!model]
> Think of a `HashMap` like a **hotel mailroom with numbered cubbies**: `hashCode()` tells the clerk *which cubby* to walk to in `O(1)`, and `equals()` checks *which envelope* inside that cubby belongs to you. If two equal keys return different `hashCode()` values, the clerk looks in the wrong cubby and claims your mail doesn't exist!

> [!pitfall]
> **Mutating a key after inserting it into a `HashMap` or `HashSet`.** If a mutable JPA `@Entity` uses a database-generated `id` in `equals()`/`hashCode()`, inserting it into a `Set` before `save()` (when `id == null`) and then persisting it (assigning `id = 42`) changes its `hashCode()`, stranding the object in the wrong bucket forever! Use immutable keys (`String`, `UUID`, `record`) or stable business keys.

### Stream Pipeline Architecture

```mermaid
flowchart LR
    Source["Source<br/>orders.stream()"] -->|Lazy| Filter["Intermediate<br/>filter(o -> o.paid())"]
    Filter -->|Lazy| Map["Intermediate<br/>map(Order::totalCents)"]
    Map -->|Triggers Execution| Terminal["Terminal<br/>reduce(0L, Long::sum)"]
```

- **Lazy evaluation:** Intermediate ops (`filter`, `map`, `flatMap`, `sorted`, `distinct`) only attach pipeline stages. Nothing runs until a terminal op (`toList()`, `collect(...)`, `findFirst()`, `count()`, `sum()`) pulls elements through.
- **Immutable `toList()` (Java 16+):** `stream.toList()` is shorter than `collect(Collectors.toList())` and returns an unmodifiable list (rejects `null`? No—`stream.toList()` *allows* `null` elements, whereas `List.of()` rejects `null`s!).

---

## 2. Systematic Comparison Grids

### Choosing the Right Collection

| Need | Best Choice | Lookup / Access | Ordering | Thread-Safe? |
| :--- | :--- | :--- | :--- | :--- |
| **Dynamic array / DTO list** | `ArrayList` | `O(1)` by index | Insertion order | No |
| **Immutable small list** | `List.of(...)` / `stream.toList()` | `O(1)` by index | Insertion order | Effectively immutable |
| **Fast deduplication / membership** | `HashSet` | `O(1)` avg | Unordered | No |
| **Deduplication preserving order** | `LinkedHashSet` | `O(1)` avg | Insertion order | No |
| **Key-value lookup** | `HashMap` | `O(1)` avg | Unordered | No |
| **Sorted key-value range queries** | `TreeMap` | `O(log n)` | Natural / `Comparator` | No |
| **FIFO queue or LIFO stack** | `ArrayDeque` | `O(1)` ends | FIFO / LIFO | No |
| **Shared concurrent cache / counters** | `ConcurrentHashMap` | `O(1)` avg | Unordered | **Yes** (lock-free reads, bucket-level writes) |
| **Read-heavy listener list** | `CopyOnWriteArrayList` | `O(1)` get, `O(n)` write | Insertion order | **Yes** |

### Common Stream Collectors Cheat Table

| Goal | Idiomatic Java 21 Code |
| :--- | :--- |
| Collect to unmodifiable list | `.toList()` |
| Collect to `Set` | `.collect(Collectors.toSet())` |
| Group by key | `.collect(Collectors.groupingBy(Order::customerId))` |
| Group & count | `.collect(Collectors.groupingBy(Order::status, Collectors.counting()))` |
| Build lookup map (handle duplicates!) | `.collect(Collectors.toMap(User::id, Function.identity(), (a, b) -> a))` |
| Join strings | `.collect(Collectors.joining(", "))` |

---

## 3. Production War Story Post-Mortem: `parallelStream()` Starving the Common ForkJoinPool

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Checkout & Auth Endpoints Timing Out Across Service) |
| **Detection / Resolution Time** | Detected in 3 minutes via p99 latency > 10s / Resolved in 15 minutes |
| **Impact** | Unrelated endpoints froze whenever `/reports/export` ran |

### What Happened

To speed up an invoice enrichment endpoint, a developer changed `invoices.stream().map(this::fetchTaxRate).toList()` to `invoices.parallelStream().map(this::fetchTaxRate).toList()`. Each `fetchTaxRate` made a blocking HTTP call (~150 ms) to a tax microservice. Whenever two users exported 200 invoices concurrently, unrelated `CompletableFuture.supplyAsync()` tasks across the entire JVM stalled for 10+ seconds.

```mermaid
sequenceDiagram
    autonumber
    participant Export as /reports/export
    participant Pool as ForkJoinPool.commonPool() (7 threads on 8-vCPU pod)
    participant Auth as Unrelated Async Task

    Export->>Pool: parallelStream() submits 200 blocking HTTP calls
    Note over Pool: All 7 commonPool worker threads block on HTTP I/O
    Auth->>Pool: CompletableFuture.supplyAsync(checkSession)
    Note over Auth,Pool: Queued behind blocked export tasks -> 10s timeout!
```

### Root Cause Analysis

1. **`parallelStream()` Uses the Global Common Pool:** By default, `parallelStream()` executes on `ForkJoinPool.commonPool()`, sized to `CPU cores - 1`.
2. **Blocking I/O on a CPU Pool:** `ForkJoinPool` is designed for pure CPU-bound divide-and-conquer work, not blocking network/DB calls. Blocking all 7 threads starved every other task sharing `commonPool()`.

### The Fix & Architectural Hardening

> [!IMPORTANT]
> **Never run blocking I/O inside `parallelStream()`.** Use `parallelStream()` only for large, pure in-memory CPU computations (and benchmark first); for concurrent I/O, use Java 21 **Virtual Threads** (`Executors.newVirtualThreadPerTaskExecutor()`).

- **Fixed code:** Replaced `parallelStream()` with bounded virtual-thread fan-out (covered in Lesson 03) or batched `WHERE id IN (...)` tax queries.

---

## 4. Practical Example: Grouping, Indexing, and Avoiding `O(n²)` Lookups

```java
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

public class OrderAnalytics {
    record Order(String id, String customerId, String status, long totalCents) {}

    public static Map<String, Long> revenueByPaidCustomer(List<Order> orders) {
        return orders.stream()
            .filter(o -> "PAID".equals(o.status()))
            .collect(Collectors.groupingBy(
                Order::customerId,
                Collectors.summingLong(Order::totalCents)
            ));
    }

    // O(n + m) join using a HashMap index instead of O(n * m) nested loops
    public static Map<String, Order> indexById(List<Order> orders) {
        return orders.stream()
            .collect(Collectors.toMap(
                Order::id,
                Function.identity(),
                (existing, replacement) -> replacement // explicit merge prevents IllegalStateException
            ));
    }
}
```

---

## 5. Practice Labs & Spot the Bug

> [!exercise] Lab 1: Eliminate an `O(n²)` Nested Loop with `HashSet`
> **Goal:** Given `List<Order> orders` (50,000 items) and `List<String> blockedCustomerIds` (5,000 items), filter out blocked customers in `O(n + m)` time.
>
> <details>
> <summary>Step-by-Step Solution</summary>
>
> ```java
> Set<String> blocked = new HashSet<>(blockedCustomerIds); // O(m) build
> List<Order> allowed = orders.stream()
>     .filter(o -> !blocked.contains(o.customerId()))     // O(1) lookup per order
>     .toList();
> ```
> Building the `HashSet` upfront turns `50,000 * 5,000` (250M comparisons) into ~55,000 hash operations.
>
> </details>

> [!exercise] Spot the Bug: Why Does `Collectors.toMap` Crash in Production?
> ```java
> Map<String, Order> latestByCustomer = orders.stream()
>     .collect(Collectors.toMap(Order::customerId, Function.identity()));
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> **Bug:** The 2-argument `Collectors.toMap(keyMapper, valueMapper)` throws `IllegalStateException: Duplicate key` as soon as a customer places a second order!
> **Fix:** Always provide a merge function as the 3rd argument:
> ```java
> Map<String, Order> latestByCustomer = orders.stream()
>     .collect(Collectors.toMap(Order::customerId, Function.identity(), (oldVal, newVal) -> newVal));
> ```
>
> </details>

---

> [!cheatsheet] Collections & Streams — Master Cheat Sheet
> ### 1. Collection Selection
> - **Default List:** `ArrayList` (or `List.of(...)` / `stream.toList()` when immutable).
> - **Default Map / Set:** `HashMap` / `HashSet` (`O(1)` lookup); `LinkedHashMap` / `LinkedHashSet` to preserve insertion order.
> - **Concurrent Map:** `ConcurrentHashMap` (never share a plain `HashMap` across threads).
> - **Queue / Stack:** `ArrayDeque` (never `LinkedList` or legacy `Stack`).
>
> ### 2. Stream & `hashCode` Checklist
> - [ ] Never mutate fields used in `equals()`/`hashCode()` while an object is a `Map` key or in a `Set`
> - [ ] Always pass a merge function `(a, b) -> b` to `Collectors.toMap` if keys might collide
> - [ ] Never perform blocking I/O inside `parallelStream()` (starves `ForkJoinPool.commonPool()`)
> - [ ] Use `flatMap` to flatten nested `List<List<T>>` or `Optional` streams

---

## Interview questions

> [!interview]
> **What happens if you override `equals()` on a class without overriding `hashCode()`, and then use it as a `HashMap` key?**  
> Two logically equal instances (`a.equals(b) == true`) will inherit `Object.hashCode()` (memory-address-based), producing different hash codes. `HashMap` will route them to different buckets, so `map.get(b)` returns `null` even though an equal key `a` is in the map.

> [!interview]
> **Why should you almost never use `parallelStream()` for database or HTTP calls in a Spring Boot service?**  
> `parallelStream()` submits tasks to the JVM-wide `ForkJoinPool.commonPool()`, which has `CPU cores - 1` threads. Blocking those threads on network/DB I/O starves unrelated `CompletableFuture` and `parallelStream` workloads across the entire application. Use bounded virtual threads or batched queries instead.

> [!interview]
> **Why does `ArrayDeque` outperform `LinkedList` as a queue or stack in Java?**  
> `ArrayDeque` stores elements in a contiguous circular array, giving great CPU cache locality and zero per-element node allocations, whereas `LinkedList` allocates a heap `Node` object on every push/offer and scatters pointers across the heap.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Collections & Streams Quiz](/practice/quiz/backend-java-collections-and-streams/).

<details>
<summary><strong>1. What is the time complexity of <code>ArrayList.get(index)</code> vs. <code>ArrayList.contains(value)</code>?</strong></summary>

`get(index)` is `O(1)`; `contains(value)` is `O(n)` linear scan.
</details>

<details>
<summary><strong>2. Why is <code>ConcurrentHashMap</code> preferred over <code>Collections.synchronizedMap(new HashMap<>())</code>?</strong></summary>

`ConcurrentHashMap` allows lock-free reads and fine-grained bucket-level locking on writes, whereas `synchronizedMap` locks the entire map on every read and write.
</details>

<details>
<summary><strong>3. When does an intermediate Stream operation like <code>.filter(...)</code> actually execute?</strong></summary>

Only when a terminal operation (such as `.toList()`, `.collect()`, `.count()`, or `.findFirst()`) is invoked.
</details>

<details>
<summary><strong>4. What exception does 2-arg <code>Collectors.toMap(k, v)</code> throw if two items have the same key?</strong></summary>

`IllegalStateException: Duplicate key ...`. Pass a 3rd merge-function argument `(a, b) -> b` to resolve collisions.
</details>

<details>
<summary><strong>5. Can you reuse a Java <code>Stream</code> after calling a terminal operation on it?</strong></summary>

No. Streams are single-use; calling a second operation throws `IllegalStateException: stream has already been operated upon or closed`.
</details>

<details>
<summary><strong>6. Which <code>Set</code> implementation preserves insertion order while keeping <code>O(1)</code> membership checks?</strong></summary>

`LinkedHashSet`.
</details>

---

## Further Reading & Sources

- [Oracle Java Collections Framework Overview](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/doc-files/coll-overview.html)
- [Package `java.util.stream` Documentation](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html)

---

## Next

Previous: [Classes, Interfaces and Generics](../01-classes-interfaces-and-generics/README.md) · Next: [Concurrency: Threads, Executors and Virtual Threads](../03-concurrency-threads-executors-and-virtual-threads/README.md) · Track overview: [Track: Java for Backend Engineers](../README.md)
