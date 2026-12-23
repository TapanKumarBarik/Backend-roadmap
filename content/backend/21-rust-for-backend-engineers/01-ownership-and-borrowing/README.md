# Ownership and Borrowing

<!-- hero: hld -->
**Track 21: Rust for Backend Engineers · Lesson 2 of 8** · Prerequisites: [Why Rust for Backends](../00-why-rust-for-backends/README.md)

> [!sixty]
> 1. **Every value in Rust has exactly one owner.** When the owner goes out of scope, Rust deterministically frees the value's memory via `drop`—preventing both memory leaks and double-frees.
> 2. **Assignment moves heap-backed values by default.** Assigning a `String` or `Vec` to another variable or passing it by value transfers ownership (a *move*), invalidating the original binding at compile time.
> 3. **Borrowing lets you use data without taking ownership.** Immutable references (`&T`) allow unlimited concurrent readers; mutable references (`&mut T`) enforce exclusive single-writer access.
> 4. **The aliasing XOR mutability rule prevents data races.** At any point in time, you can have either *any number of `&T`* OR *exactly one `&mut T`*—never both simultaneously.
> 5. **Lifetimes ensure references never outlive their target.** Most lifetimes are inferred automatically by the compiler (elision), and explicit `'a` annotations simply describe relationships between input and output references.

## Roadmap

Most bugs in multi-threaded backend services—stale cache pointers, concurrent map mutations, and use-after-free crashes—come from shared mutable state. Rust's ownership and borrowing system eliminates them before your binary compiles.

After this lecture you will be able to:
- Trace ownership transfers (*moves*) versus *copies* (`Copy` types) and explicit `.clone()` calls.
- Apply the aliasing XOR mutability rule (`&T` vs `&mut T`) to design clean function signatures.
- Read and resolve common borrow-checker errors (`E0382`, `E0499`, `E0502`, `E0597`).
- Explain when lifetimes (`'a`) are inferred versus when structs or functions require explicit annotations.

> [!key]
> Ownership is Rust's compile-time memory manager, and borrowing is its compile-time reader-writer lock: many readers (`&T`) OR one writer (`&mut T`), never both at once.

---

## Why This Matters

In Python, Go, or Java, passing an object into a function passes a reference to heap memory—multiple parts of your request handler can hold pointers to the same struct and mutate it concurrently unless you remember to add locks or defensive copies.

In Rust, the compiler enforces memory exclusivity at compile time. At first, the borrow checker feels strict because it rejects patterns that *might* alias and mutate simultaneously. Once you internalize the three core rules—**ownership**, **borrowing**, and **lifetimes**—compiler errors turn into clear architectural feedback that keeps your backend services free of data races and dangling pointers.

---

## 1. Architectural Mental Model: Ownership, Moves, and Borrows

### The Three Rules of Ownership
1. Each value in Rust has a single **owner** variable.
2. There can only be **one owner at a time**.
3. When the owner goes out of scope, the value is **dropped** (memory freed).

### Stack Copy vs. Heap Move

Small fixed-size primitives (`i32`, `bool`, `u16`, `f64`) implement the `Copy` trait: assigning them duplicates their bytes on the stack. Heap-allocated types (`String`, `Vec<T>`, `HashMap<K, V>`) do **not** implement `Copy`: assigning them *moves* the pointer/length/capacity metadata and invalidates the old variable so two variables can never double-free the same heap buffer.

```mermaid
flowchart LR
    subgraph Move["Heap Move (String)"]
        S1["s1 (ptr, len, cap)"] -->|"let s2 = s1;"| S2["s2 (owns heap buffer)"]
        S1 -.->|"Invalidated (E0382 if used)"| Heap["Heap: 'hello'"]
        S2 --> Heap
    end
```

### Borrowing: `&T` and `&mut T`

Passing ownership into every helper function would force you to return values constantly. Instead, you **borrow** a reference:
- **`&T` (Shared / Immutable Reference):** Read-only access. Many callers can hold `&T` at the same time.
- **`&mut T` (Exclusive / Mutable Reference):** Read-write access. Only **one** `&mut T` may exist in scope, and no `&T` may overlap with it.

```mermaid
flowchart TD
    Data["Owned Value: request_headers"] --> Check{"Active Borrows?"}
    Check -->|"Read-only"| Shared["Multiple &T allowed simultaneously"]
    Check -->|"Mutate"| Exclusive["Exactly ONE &mut T allowed (no &T)"]
```

> [!model]
> Think of borrowing like a **database row lock or a shared Google Doc**: any number of teammates can open a document in **View-only (`&T`)** mode simultaneously, or one person can check out the **Edit lock (`&mut T`)**—but you cannot have someone editing while others assume the text isn't changing underneath them.

> [!pitfall]
> **Calling `.clone()` everywhere to silence the borrow checker.** Sprinkling `.clone()` across request handlers compiles, but silently allocates and copies heap buffers on every request. Prefer borrowing (`&str`, `&[u8]`, `&AppState`) in function parameters and only clone when you genuinely need independent owned data (e.g., sending to another task).

### Lifetimes in Practice

A **lifetime** (`'a`) is the scope for which a reference is valid. You cannot return a reference to a local variable created inside a function because that local variable is dropped when the function returns (a dangling pointer).

In 90% of backend code, Rust infers lifetimes automatically (**lifetime elision**). You only write `'a` when a function takes multiple references and returns a reference, or when a struct holds a reference instead of an owned `String`.

---

## 2. Systematic Comparison Grids & Command Reference

### Reference & Ownership Comparison Matrix

| Type / Syntax | Meaning | Ownership Transferred? | Heap Allocation? | Typical Backend Use Case |
| :--- | :--- | :--- | :--- | :--- |
| `String` | Owned, growable UTF-8 string | Yes (Move) | Yes | Struct fields, config, owned payloads |
| `&str` | Borrowed string slice | No (Borrow) | No | Function parameters, header/path inspection |
| `&mut String` | Exclusive mutable borrow | No (Borrow) | No (unless growing) | Appending/normalizing a buffer in-place |
| `.clone()` | Explicit deep copy | No (Creates new owner) | Yes | Duplicating data for an async task |
| `i32` / `bool` (`Copy`) | Stack-only primitive | Copied bitwise | No | Ports, status codes, counters, flags |

### Common Borrow-Checker Error Codes

| Error Code | Meaning | Typical Cause | Standard Fix |
| :--- | :--- | :--- | :--- |
| `E0382` | Borrow/use of moved value | Using `s1` after `let s2 = s1` or passing `s1` by value | Pass `&s1` (borrow) instead of `s1`, or `.clone()` |
| `E0499` | Cannot borrow as mutable more than once | Two `&mut` references active at the same time | Shorten the first mutable borrow's scope |
| `E0502` | Cannot borrow as mutable because also borrowed as immutable | Holding `&T` across a `&mut T` call (e.g., reading a `Vec` element while pushing to it) | Finish using `&T` before taking `&mut T` |
| `E0597` | Borrowed value does not live long enough | Returning `&local_var` from a function | Return an owned `String`/`T` instead of `&T` |

---

## 3. Production War Story Post-Mortem: Unintended `.clone()` Storm in a Request Middleware

### What Happened
A Rust authentication middleware parsed a 4 KB JWT claims object and user permissions list, then cloned the entire `UserContext` struct into 6 downstream helper functions "to keep the borrow checker happy." Under 8,000 RPS, p99 latency crept from 2 ms to 28 ms and CPU utilization hit 85%.

### Root Cause Analysis
1. **Unnecessary ownership transfers:** Helper functions took `UserContext` by value (`fn check_role(ctx: UserContext)`) instead of by reference (`fn check_role(ctx: &UserContext)`).
2. **Heap allocation per call:** Each `.clone()` allocated new `String` and `Vec<String>` buffers on the heap for every middleware step.

### The Fix & Architectural Hardening
Changing helper signatures to accept `&UserContext` and `&str` eliminated all 6 heap allocations per request.

> [!IMPORTANT]
> **Result:** Allocations per request dropped by ~85%, CPU dropped from 85% to 24%, and p99 latency returned to 2.1 ms—without changing a single algorithm.

---

## 4. Production Implementation: Borrowing in Request Parsing

Notice how `extract_bearer_token` borrows `&str` and returns `Option<&str>` with zero allocations, while `RequestLog` uses owned `String` fields so it can outlive the raw request buffer.

```rust
fn extract_bearer_token(auth_header: &str) -> Option<&str> {
    auth_header.strip_prefix("Bearer ").map(str::trim)
}

fn normalize_header_key(key: &mut String) {
    *key = key.trim().to_ascii_lowercase();
}

fn main() {
    let raw_header = String::from("Bearer tok_live_12345  ");
    // Borrow raw_header immutably; no heap allocation!
    if let Some(token) = extract_bearer_token(&raw_header) {
        println!("Token: {token}");
    }

    let mut header_name = String::from("  X-Request-Id ");
    normalize_header_key(&mut header_name);
    println!("Normalized: {header_name}");
}
```

---

## 5. Practical Hands-On Verification CLI Workflows

### 1. Inspect borrow-checker diagnostics with `cargo check`
```bash
cargo check
```
Read the `rustc` output from top to bottom: Rust highlights the exact line where a value was **moved** (`value moved here`) and the line where you tried to use it again (`value borrowed here after move`).

### 2. Catch needless clones with Clippy
```bash
cargo clippy -- -W clippy::redundant_clone
```

---

## 6. Common Mistakes & Troubleshooting

- **Returning a reference to a local `String`:** `fn make_id() -> &str { let s = String::from("id"); &s }` fails with `E0106` / `E0597`. Return `String` (owned) instead.
- **Holding an immutable borrow while mutating a collection:** Iterating `for item in &vec { vec.push(...); }` fails with `E0502` because pushing may reallocate the `Vec`'s heap buffer and invalidate `item`. Collect indices or mutate in a separate pass.
- **String parameter types:** Prefer `&str` over `&String` in function parameters; `&str` accepts both `&String` (via deref coercion) and string literals `"hello"`.

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Fix a Move Error Without `.clone()`
> **Goal:** Refactor a function that takes ownership of `String` so it borrows `&str` instead, allowing the caller to reuse the `String`.
>
> **Input:**
> ```rust
> fn log_path(path: String) {
>     println!("GET {path}");
> }
>
> fn main() {
>     let path = String::from("/api/v1/users");
>     log_path(path);
>     println!("Completed: {path}"); // Fails with E0382!
> }
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> Change `fn log_path(path: String)` to `fn log_path(path: &str)` and call `log_path(&path)`. `main` retains ownership of `path`, so `println!("Completed: {path}")` compiles cleanly with zero allocations.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: Aliasing Immutable and Mutable Borrows (`E0502`)
> Why does `rustc` reject this snippet?
>
> ```rust
> fn main() {
>     let mut routes = vec!["/health", "/metrics"];
>     let first = &routes[0];
>     routes.push("/ready");
>     println!("First route: {first}");
> }
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug:** `first` holds an immutable borrow (`&routes[0]`) into the `Vec`'s heap buffer. `routes.push("/ready")` requires `&mut routes` and might reallocate the buffer, turning `first` into a dangling pointer.
> 2. **Fix:** Finish using `first` before calling `routes.push("/ready")`, or clone/copy the slice reference after mutating.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose a service processes 20,000 RPS and clones a 10 KB `RequestContext` at 5 layers of middleware:
1. **Heap Allocator Contention:** 100,000 extra allocations/sec of 10 KB buffers = 1 GB/sec of allocator churn.
2. **Trace:** `Owned Params + .clone() -> 1 GB/sec Heap Churn -> Allocator Lock Contention -> Elevated p99`.

### Explain Out Loud in 60s (Active Recall)

1. **What is the aliasing XOR mutability rule, and what bug does it prevent?**
   <details>
   <summary>Model Answer</summary>

   At any given time, a value can have either any number of immutable references (`&T`) or a single mutable reference (`&mut T`), never both. This prevents iterator invalidation, dangling pointers, and data races at compile time.
   </details>

---

> [!cheatsheet] Ownership and Borrowing — Master Cheat Sheet
> ### 1. Core Rules
> - **One Owner:** Value is dropped when its owner leaves scope.
> - **Move vs Copy:** Heap types (`String`, `Vec`) move; stack primitives (`i32`, `bool`) copy.
> - **Aliasing XOR Mutability:** Many `&T` OR one `&mut T`.
>
> ### 2. Function Signature Checklist
> - [ ] Accept `&str` instead of `&String`, and `&[T]` instead of `&Vec<T>`
> - [ ] Borrow (`&T`) when only reading; take `T` only when storing or consuming ownership
> - [ ] Return owned `T` (not `&T`) when creating new data inside a function
> - [ ] Avoid `.clone()` in hot loops unless ownership transfer is genuinely required

---

## Interview questions

> [!interview]
> **What is the difference between a move, a copy, and a clone in Rust?**  
> A *move* transfers ownership of a value (like `String` or `Vec`) to a new binding and invalidates the old one with no deep heap copy. A *copy* (`Copy` trait, like `i32`) duplicates stack bytes bitwise and keeps both bindings valid. A *clone* (`.clone()`) explicitly performs a potentially expensive deep copy of heap data.

> [!interview]
> **Why does Rust disallow having an immutable reference (`&T`) and a mutable reference (`&mut T`) to the same data at the same time?**  
> Because mutating through `&mut T` (e.g., resizing a `Vec` or replacing an enum variant) can invalidate memory that `&T` points to, causing use-after-free or data races. Enforcing exclusivity at compile time guarantees memory safety without runtime locks.

> [!interview]
> **Why should public Rust functions take `&str` rather than `&String`?**  
> `&str` is a string slice that accepts string literals (`"ok"`), `&String` (via deref coercion), and substrings, whereas `&String` forces callers with a literal or slice to allocate a `String` first.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Ownership and Borrowing Quiz](/practice/quiz/backend-rust-ownership-and-borrowing/).

<details>
<summary><strong>1. What happens to a <code>String</code> variable <code>a</code> after <code>let b = a;</code>?</strong></summary>

Ownership moves to `b`, and `a` is invalidated by the compiler (`E0382` if accessed afterward).
</details>

<details>
<summary><strong>2. How many simultaneous <code>&mut T</code> references can exist to the same value?</strong></summary>

At most one (`&mut T` is an exclusive borrow).
</details>

<details>
<summary><strong>3. When is a value's memory freed in Rust?</strong></summary>

Deterministically at the exact end of the scope where its owning variable goes out of scope (`drop`).
</details>

<details>
<summary><strong>4. Why can't a function return <code>&str</code> pointing to a <code>String</code> created inside that same function?</strong></summary>

Because the local `String` is dropped when the function returns, which would leave a dangling reference. Return `String` instead.
</details>

<details>
<summary><strong>5. What is lifetime elision?</strong></summary>

Compiler rules that automatically infer `'a` lifetime annotations in common function signatures so you don't have to write them explicitly.
</details>

<details>
<summary><strong>6. Which is cheaper for passing a read-only <code>User</code> struct to a validator: <code>&User</code> or <code>user.clone()</code>?</strong></summary>

`&User`—it passes a single pointer with zero heap allocations.
</details>

---

## Further Reading & Sources

- [The Rust Book: Understanding Ownership](https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html) - Official deep dive into ownership, references, and slices.
- [The Rust Book: Validating References with Lifetimes](https://doc.rust-lang.org/book/ch10-03-lifetime-syntax.html) - Explains lifetime syntax and elision rules.
- [The Rustonomicon: Ownership and Lifetimes](https://doc.rust-lang.org/nomicon/ownership.html) - Advanced aliasing and borrow-checker semantics.

---

## Next

Previous: [Why Rust for Backends](../00-why-rust-for-backends/README.md) · Next: [Types, Enums and Pattern Matching](../02-types-enums-and-pattern-matching/README.md) · Track overview: [Track: Rust for Backend Engineers](../README.md)
