# Traits and Generics

<!-- hero: hld -->
**Track 21: Rust for Backend Engineers · Lesson 5 of 8** · Prerequisites: [Errors with Result and Option](../03-errors-with-result-and-option/README.md)

> [!sixty]
> 1. **Traits define shared behavior without inheritance.** Rust has no class hierarchies; instead, structs implement traits (`impl Repository for PostgresRepo`) to satisfy interfaces cleanly.
> 2. **Generics use monomorphization (static dispatch) for zero-cost speed.** `fn save<R: UserRepo>(repo: &R)` compiles a specialized machine-code version per concrete type—no vtable lookup overhead, at the cost of slightly larger binaries.
> 3. **Trait objects (`dyn Trait`) provide dynamic dispatch when types vary at runtime.** Use `Box<dyn Storage>` or `Arc<dyn Storage>` for plugin registries, heterogeneous collections, or swapping implementations at runtime via config.
> 4. **Standard library traits power Rust's ergonomics.** `Display`, `Debug`, `From`/`Into`, `Default`, `Clone`, and `Send + Sync` integrate your types with formatting, `?` conversion, and multi-threaded Tokio tasks.
> 5. **Object safety limits which traits can be `dyn Trait`.** Traits with generic methods or returning `Self` cannot be made into trait objects (`dyn Trait`); keep runtime-polymorphic interfaces simple and concrete.

## Roadmap

Every maintainable backend needs clean seams—swapping a PostgreSQL repository for an in-memory fake in tests, or switching between S3 and local disk storage via config. In Rust, **traits and generics** are how you build those seams without inheritance hierarchies.

After this lecture you will be able to:
- Define custom traits and implement them for domain structs and test fakes.
- Choose between static dispatch (`impl Trait` / `<T: Trait>`) and dynamic dispatch (`dyn Trait`) based on performance and flexibility needs.
- Use `where` clauses and standard traits (`From`, `Display`, `Default`, `Send + Sync`) fluently.
- Diagnose "trait is not object-safe" (`E0038`) and missing trait bound errors.

> [!key]
> Use generics (`<T: Trait>`) for zero-cost compile-time polymorphism on hot paths, and trait objects (`Arc<dyn Trait>`) when the concrete implementation is chosen at runtime or shared in app state.

---

## Why This Matters

In Go, interfaces are satisfied implicitly; in Java/TypeScript, classes implement interfaces via inheritance and heap-allocated vtables. Rust gives you **both** worlds explicitly:
- **Static dispatch** (`<T: Trait>`) gives you C++-template speed with type-checked error messages at definition time.
- **Dynamic dispatch** (`dyn Trait`) gives you runtime flexibility (e.g., `Arc<dyn PaymentGateway>`) when you need to swap Stripe for a mock gateway via environment variables or store different handlers in one `Vec`.

---

## 1. Architectural Mental Model: Static Dispatch vs. Dynamic Dispatch

```mermaid
flowchart TD
    Trait["trait UserRepo"] --> Static["Static Dispatch: fn handle<R: UserRepo>(repo: &R)"]
    Trait --> Dynamic["Dynamic Dispatch: fn handle(repo: &dyn UserRepo)"]
    Static -->|"Monomorphization"| Fast["Specialized machine code per type<br/>(Inlinable, larger binary)"]
    Dynamic -->|"Fat Pointer (data ptr + vtable ptr)"| Flex["Single compiled function<br/>(Runtime vtable lookup, heterogeneous collections)"]
```

- **Static dispatch (`impl Trait` or `<T: Trait>`):** The compiler generates a separate copy of the function for `PostgresRepo` and `InMemoryRepo` (monomorphization). Calls can be inlined completely.
- **Dynamic dispatch (`&dyn Trait` or `Arc<dyn Trait>`):** Passes a two-word *fat pointer* (one pointer to the struct data, one pointer to its method vtable). Slightly more indirection, but keeps binary size small and lets you hold `Vec<Box<dyn Notifier>>` or swap implementations at startup.

> [!model]
> Think of generics (`<T: Trait>`) as **custom-printed molds at the factory** (every shape gets its own ultra-fast dedicated tool), whereas `dyn Trait` is a **universal adapter plug** (one socket that works with any device you plug in at runtime, with a tiny adapter hop).

> [!pitfall]
> **Using `async fn` directly in a trait meant for `dyn Trait` without `Send` bounds or `async-trait`.** While Rust 1.75 stabilized `async fn` in traits for static dispatch, `dyn Trait` with `async` methods in multi-threaded Tokio still commonly requires `#[async_trait]` (or returning boxed futures) so the trait remains object-safe and `Send`.

### Standard Library Traits You Will Use Daily

- **`From<T>` / `Into<T>`:** Idiomatic infallible conversions (also powers `?` error conversion).
- **`Display` vs `Debug`:** `Debug` (`{:?}`) is for developers/logs; `Display` (`{}`) is for user-facing messages and `Error` formatting.
- **`Send` and `Sync`:** Auto-traits marking types safe to transfer across threads (`Send`) or share via `&T` across threads (`Sync`). Required by Tokio tasks!

---

## 2. Systematic Comparison Grids & Command Reference

### Static vs. Dynamic Dispatch Matrix

| Dimension | Generics (`<T: Trait>` / `impl Trait`) | Trait Objects (`&dyn Trait` / `Arc<dyn Trait>`) |
| :--- | :--- | :--- |
| **Dispatch Time** | Compile time (monomorphization) | Runtime (vtable lookup) |
| **Inlining** | Yes (zero-cost) | No (indirect call through vtable) |
| **Binary Size** | Larger (duplicated per concrete `T`) | Smaller (one compiled function) |
| **Heterogeneous Collections** | No (`Vec<T>` holds one concrete type) | Yes (`Vec<Box<dyn Trait>>`) |
| **Object Safety Required?** | No (generics & `Self` return allowed) | Yes (no generic methods, no bare `Self` return) |
| **Best Backend Fit** | Hot-path parsers, serializers (`serde`), iterators | App state dependencies (`Arc<dyn Repo>`), plugins |

---

## 3. Production War Story Post-Mortem: Binary Bloat & Compile Times from Over-Genericizing Handlers

### What Happened
A service had 45 Axum route handlers, each parameterized over 4 generic repository traits: `async fn create_order<U: UserRepo, I: InventoryRepo, P: PaymentRepo, N: Notifier>(...)`. Release builds took 14 minutes and the binary ballooned to 95 MB because tests and production instantiated multiple combinations of those 4 generics.

### Root Cause Analysis
1. **Combinatorial monomorphization:** Every unique tuple of `<U, I, P, N>` caused LLVM to compile and optimize a separate copy of the handler.
2. **Negligible runtime gain:** A network/DB handler spends 2–10 ms waiting on PostgreSQL I/O; saving a 2-nanosecond vtable lookup via static dispatch mattered zero percent.

### The Fix & Architectural Hardening
Replaced the 4 generic type parameters on `AppState` with `Arc<dyn UserRepo>`, `Arc<dyn InventoryRepo>`, etc.

> [!IMPORTANT]
> **Result:** Compile times dropped by 55%, binary size shrank by 35%, and route signatures became clean and readable—while p99 latency remained unchanged.

---

## 4. Production Implementation: Repository Trait with Production & Test Implementations

```rust
use std::collections::HashMap;
use std::sync::Mutex;

#[derive(Debug, Clone, PartialEq, Eq)]
struct User {
    id: u64,
    email: String,
}

trait UserRepo: Send + Sync {
    fn find_by_id(&self, id: u64) -> Option<User>;
    fn save(&self, user: User);
}

struct InMemoryUserRepo {
    store: Mutex<HashMap<u64, User>>,
}

impl InMemoryUserRepo {
    fn new() -> Self {
        Self {
            store: Mutex::new(HashMap::new()),
        }
    }
}

impl UserRepo for InMemoryUserRepo {
    fn find_by_id(&self, id: u64) -> Option<User> {
        self.store.lock().expect("mutex poisoned").get(&id).cloned()
    }

    fn save(&self, user: User) {
        self.store.lock().expect("mutex poisoned").insert(user.id, user);
    }
}

// Static dispatch: zero-cost generic helper
fn greet_user<R: UserRepo>(repo: &R, id: u64) -> String {
    match repo.find_by_id(id) {
        Some(u) => format!("Hello, {}", u.email),
        None => "User not found".to_string(),
    }
}

fn main() {
    let repo = InMemoryUserRepo::new();
    repo.save(User { id: 1, email: "ada@example.com".to_string() });

    // Works with static dispatch...
    println!("{}", greet_user(&repo, 1));

    // ...and dynamic dispatch via &dyn UserRepo
    let dyn_repo: &dyn UserRepo = &repo;
    println!("{:?}", dyn_repo.find_by_id(1));
}
```

---

## 5. Practical Hands-On Verification CLI Workflows

### 1. Check trait bounds and object safety
```bash
cargo check
cargo test
```

### 2. Inspect generated documentation for trait implementations
```bash
cargo doc --no-deps --open
```

---

## 6. Common Mistakes & Troubleshooting

- **Orphan Rule (`E0117`):** You cannot implement a foreign trait (e.g., `serde::Serialize`) for a foreign type (e.g., `chrono::DateTime` if not enabled). Wrap the foreign type in a local newtype struct first.
- **Object safety error (`E0038`):** If `dyn MyTrait` fails with "cannot be made into an object", check if a method returns `Self` or has generic type parameters `<T>`. Remove the generic parameter or bound `where Self: Sized` on that method.
- **Forgetting `Send + Sync` on `dyn Trait`:** In multi-threaded async services, `Arc<dyn Repo>` needs `trait Repo: Send + Sync` so it can be shared across worker threads.

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Swap Static Dispatch for `Box<dyn Notifier>`
> **Goal:** Store two different notifier implementations (`EmailNotifier` and `SlackNotifier`) in a single `Vec` using trait objects.
>
> **Input:**
> ```rust
> trait Notifier {
>     fn notify(&self, msg: &str);
> }
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> ```rust
> struct EmailNotifier;
> impl Notifier for EmailNotifier {
>     fn notify(&self, msg: &str) { println!("Email: {msg}"); }
> }
>
> struct SlackNotifier;
> impl Notifier for SlackNotifier {
>     fn notify(&self, msg: &str) { println!("Slack: {msg}"); }
> }
>
> fn broadcast(notifiers: &[Box<dyn Notifier>], msg: &str) {
>     for n in notifiers {
>         n.notify(msg);
>     }
> }
> ```
> `Box<dyn Notifier>` erases the concrete type size so `EmailNotifier` and `SlackNotifier` can live together in one `Vec`.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: Non-Object-Safe Trait (`E0038`)
> Why does `fn use_cache(c: &dyn Cache)` fail to compile?
>
> ```rust
> trait Cache {
>     fn get<T>(&self, key: &str) -> Option<T>;
> }
>
> fn use_cache(c: &dyn Cache) { /* ... */ }
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug:** `get<T>` is a generic method. A vtable for `dyn Cache` cannot contain an entry for every possible `T` in the universe (`E0038`).
> 2. **Fix:** Either make `Cache` return concrete bytes/JSON (`Option<Vec<u8>>`) for `dyn Cache`, or use static dispatch `fn use_cache<C: Cache>(c: &C)`.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose a codebase parameterizes every service struct with 5 generic type parameters instead of `Arc<dyn Trait>`:
1. **Slow CI & Large Binaries:** Every test and binary instantiates dozens of monomorphized copies.
2. **Trace:** `Deep Generic Nesting -> Combinatorial Monomorphization -> Slow LLVM Codegen -> Bloated Container & CI`.

### Explain Out Loud in 60s (Active Recall)

1. **How do you decide between `<T: Trait>` (generics) and `dyn Trait` (trait objects) in a backend service?**
   <details>
   <summary>Model Answer</summary>

   Use generics (`<T: Trait>`) on CPU-bound hot paths or when you need zero-cost inlining and compile-time specialization. Use trait objects (`Arc<dyn Trait>`) for dependency injection in `AppState`, plugin lists (`Vec<Box<dyn Trait>>`), or when concrete implementations are chosen at runtime—where a nanosecond vtable lookup is negligible compared to I/O.
   </details>

---

> [!cheatsheet] Traits and Generics — Master Cheat Sheet
> ### 1. Dispatch Choices
> - **Static (`<T: Trait>` / `impl Trait`):** Monomorphized, zero-cost, inlinable, homogeneous.
> - **Dynamic (`&dyn Trait` / `Arc<dyn Trait>`):** Vtable fat pointer, heterogeneous collections, smaller binary.
>
> ### 2. Backend Trait Checklist
> - [ ] Add `: Send + Sync` supertraits on repository/client traits shared across async tasks
> - [ ] Implement `From<A> for B` (you get `Into<B>` for free)
> - [ ] Avoid generic methods on traits intended for `dyn Trait`
> - [ ] Prefer `Arc<dyn Repo>` over 4+ generic parameters on HTTP handlers

---

## Interview questions

> [!interview]
> **What is monomorphization in Rust, and what is its trade-off?**  
> Monomorphization is the compiler generating a specialized copy of a generic function or struct for each concrete type it is called with. It gives zero-cost runtime performance (full inlining, no vtable) at the trade-off of longer compile times and larger binary size.

> [!interview]
> **What is a trait object (`dyn Trait`), and what makes a trait object-safe?**  
> A trait object is a dynamically dispatched fat pointer (data pointer + vtable pointer). A trait is object-safe (dyn-compatible) when its methods don't have generic type parameters and don't require `Self: Sized` / returning bare `Self` by value.

> [!interview]
> **What is the orphan rule in Rust?**  
> You can only implement a trait for a type if either the trait or the type is defined in your current crate. This prevents conflicting implementations across third-party crates; if you need to work around it, wrap the external type in a local newtype struct.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Traits and Generics Quiz](/practice/quiz/backend-rust-traits-and-generics/).

<details>
<summary><strong>1. How does Rust achieve polymorphism without class inheritance?</strong></summary>

Through traits (`trait`) implemented for structs/enums, used either statically via generics (`<T: Trait>`) or dynamically via trait objects (`dyn Trait`).
</details>

<details>
<summary><strong>2. What is inside a <code>&dyn Trait</code> fat pointer?</strong></summary>

Two pointers: one to the concrete value's data, and one to the vtable (virtual method table) for that type's trait implementation.
</details>

<details>
<summary><strong>3. Why can't a trait with a generic method <code>fn parse&lt;T&gt;(&amp;self)</code> be used as <code>dyn MyTrait</code>?</strong></summary>

Because a vtable has a fixed set of function pointers and cannot enumerate infinite monomorphized `T` instantiations (`E0038`).
</details>

<details>
<summary><strong>4. Which standard trait should you implement so <code>Into</code> works automatically too?</strong></summary>

`From<T>`—implementing `From` gives you `Into` automatically via a blanket implementation.
</details>

<details>
<summary><strong>5. Why do backend repository traits often include <code>: Send + Sync</code>?</strong></summary>

So `Arc<dyn Repo>` can be safely shared across multi-threaded async worker tasks in runtimes like Tokio.
</details>

<details>
<summary><strong>6. What is the orphan rule?</strong></summary>

You cannot implement an external crate's trait for an external crate's type; at least one of the trait or type must be local to your crate.
</details>

---

## Further Reading & Sources

- [The Rust Book: Generic Types, Traits, and Lifetimes](https://doc.rust-lang.org/book/ch10-00-generics.html) - Core generics and trait bounds.
- [The Rust Book: Trait Objects](https://doc.rust-lang.org/book/ch17-02-trait-objects.html) - Dynamic dispatch and object safety.
- [Rust Reference: `Send` and `Sync`](https://doc.rust-lang.org/nomicon/send-and-sync.html) - Thread-safety marker traits explained.

---

## Next

Previous: [Errors with Result and Option](../03-errors-with-result-and-option/README.md) · Next: [Async Rust and Tokio](../05-async-rust-and-tokio/README.md) · Track overview: [Track: Rust for Backend Engineers](../README.md)
