# Types, Enums and Pattern Matching

<!-- hero: hld -->
**Track 21: Rust for Backend Engineers · Lesson 3 of 8** · Prerequisites: [Ownership and Borrowing](../01-ownership-and-borrowing/README.md)

> [!sixty]
> 1. **Structs group product data; enums model mutually exclusive states.** Unlike C/Java enums that are just named integers, Rust enums are tagged unions where each variant can carry distinct typed data.
> 2. **Exhaustive `match` forces you to handle every case.** Adding a new enum variant (e.g., `OrderStatus::Refunded`) causes compile errors at every unhandled `match` across your codebase—eliminating forgotten `switch` branches.
> 3. **Make illegal states unrepresentable.** Replace boolean flags (`is_paid: bool`, `is_cancelled: bool`) and nullable fields with an enum whose variants carry only the fields valid in that state.
> 4. **Newtypes prevent primitive obsession.** Wrapping `Uuid` or `String` in `struct UserId(Uuid);` stops you from accidentally passing an `OrderId` into a function expecting a `UserId`.
> 5. **`if let` and `let-else` keep single-variant matching concise.** Use `match` when branching on all variants, and `if let` or `let ... else` when extracting one expected case cleanly.

## Roadmap

In dynamic languages or Java/Go structs full of optional fields, half of your validation code exists just to check combinations that shouldn't exist—like a `Payment` with `status = "failed"` that still has a `receipt_url`, or `status = "paid"` with `paid_at = null`.

After this lecture you will be able to:
- Model domain entities with `struct`s, tuple structs (newtypes), and data-carrying `enum`s.
- Use exhaustive `match`, `if let`, and `let-else` to destructure variants safely.
- Refactor boolean-flag "bag of optional fields" structs into illegal-state-free state machines.
- Derive standard traits (`Debug`, `Clone`, `PartialEq`, `Eq`) and serialize enums cleanly with `serde` patterns.

> [!key]
> Every runtime `if state == "paid" && receipt == nil` bug in production is a missing enum in your domain model.

---

## Why This Matters

Backend systems are state machines: orders move from `Pending` to `Paid` to `Shipped` or `Cancelled`; auth tokens are `Valid`, `Expired`, or `Revoked`; webhook deliveries are `Queued`, `Succeeded`, or `Failed`.

When you model those states with flat structs and nullable columns or boolean flags, every handler has to remember implicit invariants. When you model them with Rust enums and exhaustive pattern matching, the compiler enforces those invariants across every endpoint, background worker, and serializer.

---

## 1. Architectural Mental Model: Product Types, Sum Types, and State Machines

In type theory, **structs** are *product types* (field A **and** field B), while **enums** are *sum types* (variant X **or** variant Y). Combining them lets you encode exact business rules directly in the type system.

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Paid : pay(transaction_id, paid_at)
    Pending --> Cancelled : cancel(reason)
    Paid --> Shipped : ship(tracking_code)
    Paid --> Refunded : refund(amount_cents)
```

Instead of one flat `Order` struct with 6 `Option<T>` fields that can contradict each other, each `OrderState` variant owns *only* the data valid for that state:

```rust
enum OrderState {
    Pending { expires_at: u64 },
    Paid { transaction_id: String, paid_at: u64 },
    Shipped { tracking_code: String },
    Cancelled { reason: String },
}
```

> [!model]
> Think of an `enum` as a **sealed envelope with a label on the outside**: you cannot read the contents inside until `match` opens the envelope and proves you handled every possible label (`Pending`, `Paid`, `Shipped`, `Cancelled`).

> [!pitfall]
> **Using catch-all `_ => {}` arms everywhere.** Writing `_ => ...` in `match` silences the compiler's exhaustiveness check. When a teammate adds `OrderState::Disputed` six months later, `_ =>` silently swallows it instead of flagging every place in the codebase that needs to handle disputes.

### Newtypes for Domain IDs

Passing raw `String` or `i64` IDs around a service invites swapped-argument bugs (`create_invoice(order_id, user_id)` vs `(user_id, order_id)`). A **newtype** is a zero-runtime-cost single-field tuple struct:

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct UserId(u64);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct OrderId(u64);
```

At runtime, `UserId(42)` compiles to the exact same 64-bit integer as `u64`—zero memory overhead—while at compile time `rustc` rejects passing an `OrderId` where a `UserId` is expected.

---

## 2. Systematic Comparison Grids & Command Reference

### Modeling Construct Comparison Matrix

| Construct | Type Kind | Data Carried | Exhaustiveness Enforced? | Best Backend Use Case |
| :--- | :--- | :--- | :--- | :--- |
| `struct User { ... }` | Product type | All fields simultaneously | N/A | Entities, DTOs, configuration |
| `struct UserId(u64)` | Newtype (tuple struct) | Single wrapped value | N/A | Type-safe IDs, units (`Millis(u64)`), validated strings |
| `enum Role { Admin, Member }` | Unit enum | Tag only (no payload) | Yes (`match`) | Permissions, HTTP methods, feature flags |
| `enum Event { ... }` | Data-carrying enum | Per-variant typed payloads | Yes (`match`) | State machines, domain events, API responses |

### Pattern Matching Forms

| Syntax | When to Use | Example |
| :--- | :--- | :--- |
| `match expr { ... }` | Branching on all variants; compiler enforces exhaustiveness | Routing `WebhookEvent` variants |
| `if let Some(x) = opt { ... }` | Handling one variant and ignoring the rest | Optional header parsing |
| `let Some(x) = opt else { return ...; };` | Early-return guard when a pattern must match | Extracting required auth claims |
| `match` guards (`if cond`) | Adding runtime conditions to a pattern arm | `Paid { amount, .. } if amount > 10_000` |

---

## 3. Production War Story Post-Mortem: The Swapped Tenant ID & Catch-All Match Bug

### What Happened
A multi-tenant billing worker had two bugs in the same sprint:
1. A helper `charge_account(account_id: u64, tenant_id: u64)` was called as `charge_account(tenant_id, account_id)` in a retry job, charging the wrong customer's balance because both IDs were plain `u64`.
2. A `match` on `SubscriptionStatus` used `_ => BillingAction::Skip`. When `SubscriptionStatus::PastDueGrace` was added, the worker silently skipped grace-period notifications for 3 weeks.

### Root Cause Analysis
1. **Primitive obsession:** `u64` carried no semantic distinction between `AccountId` and `TenantId`.
2. **Wildcard arm masking:** `_ =>` disabled compiler exhaustiveness checking when a new enum variant was introduced.

### The Fix & Architectural Hardening
1. Wrapped IDs in `struct AccountId(u64)` and `struct TenantId(u64)` newtypes.
2. Replaced `_ =>` with explicit variant arms in `match subscription.status`.

> [!IMPORTANT]
> **Result:** Swapped-ID bugs became compile-time type errors, and adding any future `SubscriptionStatus` variant now produces an immediate compiler checklist of every handler that must be updated.

---

## 4. Production Implementation: Exhaustive Webhook Event Dispatcher

```rust
#[derive(Debug, Clone, PartialEq, Eq)]
struct OrderId(String);

#[derive(Debug)]
enum WebhookEvent {
    PaymentSucceeded { order_id: OrderId, amount_cents: u64 },
    PaymentFailed { order_id: OrderId, reason: String },
    RefundIssued { order_id: OrderId, amount_cents: u64 },
}

fn handle_webhook(event: WebhookEvent) -> String {
    match event {
        WebhookEvent::PaymentSucceeded { order_id, amount_cents } => {
            format!("mark {} paid ({} cents)", order_id.0, amount_cents)
        }
        WebhookEvent::PaymentFailed { order_id, reason } => {
            format!("alert {} failed: {}", order_id.0, reason)
        }
        WebhookEvent::RefundIssued { order_id, amount_cents } => {
            format!("credit {} ({} cents)", order_id.0, amount_cents)
        }
    }
}

fn parse_auth_header(header: Option<&str>) -> Option<&str> {
    let raw = header?;
    let token = raw.strip_prefix("Bearer ")?;
    if token.is_empty() {
        return None;
    }
    Some(token)
}

fn main() {
    let ev = WebhookEvent::PaymentSucceeded {
        order_id: OrderId("ord_99".to_string()),
        amount_cents: 4900,
    };
    println!("{}", handle_webhook(ev));
    println!("{:?}", parse_auth_header(Some("Bearer abc123")));
}
```

---

## 5. Practical Hands-On Verification CLI Workflows

### 1. Check exhaustiveness and unused variants
```bash
cargo check
cargo clippy -- -W clippy::wildcard_enum_match_arm
```

### 2. Inspect struct/enum memory layout sizes in tests
```rust
#[test]
fn newtype_has_zero_size_overhead() {
    assert_eq!(std::mem::size_of::<OrderId>(), std::mem::size_of::<String>());
}
```

---

## 6. Common Mistakes & Troubleshooting

- **Forgetting `#[derive(Debug)]`:** Without `#[derive(Debug)]`, `println!("{:?}", val)` and `assert_eq!` in tests fail to compile. Always derive `Debug` on domain structs and enums.
- **Using `_` in `match` on internal enums:** Only use `_` for `#[non_exhaustive]` external library enums or integer ranges; for your own domain enums, list every variant explicitly.
- **Over-nesting `match` blocks:** Use `let ... else` for early returns instead of nesting 3 levels of `match` inside handlers.

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Eliminate Illegal States from a `Job` Struct
> **Goal:** Refactor a flat `Job` struct with contradicting optional fields into a clean `enum JobStatus`.
>
> **Input:**
> ```rust
> struct Job {
>     id: u64,
>     is_running: bool,
>     finished_at: Option<u64>,
>     error_msg: Option<String>,
> }
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> ```rust
> enum JobStatus {
>     Queued,
>     Running { started_at: u64 },
>     Succeeded { finished_at: u64 },
>     Failed { finished_at: u64, error_msg: String },
> }
> ```
> Now a `Queued` job cannot accidentally carry an `error_msg`, and a `Failed` job is guaranteed to have both `finished_at` and `error_msg`.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: Silent Variant Drop
> Why will `cargo clippy` warn on this pattern, and what production bug does it hide?
>
> ```rust
> enum AuthOutcome {
>     Allow,
>     Deny,
>     MfaRequired,
> }
>
> fn is_allowed(outcome: AuthOutcome) -> bool {
>     match outcome {
>         AuthOutcome::Allow => true,
>         _ => false,
>     }
> }
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug:** Using `_ => false` silently treats `MfaRequired` the same as `Deny` and hides future variants (e.g., `PasswordExpired`) from compiler errors.
> 2. **Fix:** Match all variants explicitly (`AuthOutcome::Deny | AuthOutcome::MfaRequired => false`).
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose a growing team adds 12 new `OrderState` variants across 40 handlers using `_ =>` wildcard matches:
1. **Silent State Corruption:** Half the handlers fall into `_ =>` and skip newly required side effects (like issuing refunds or releasing inventory).
2. **Trace:** `New Enum Variant + Wildcard _ Arms -> Zero Compiler Warnings -> Silent Production State Drift`.

### Explain Out Loud in 60s (Active Recall)

1. **How do Rust enums differ from Java/C enums, and how do they "make illegal states unrepresentable"?**
   <details>
   <summary>Model Answer</summary>

   Rust enums are tagged unions where each variant can hold its own distinct fields. Instead of one struct with nullable fields that might contradict each other, each state variant holds only the fields valid in that state, and `match` forces every caller to handle all variants exhaustively.
   </details>

---

> [!cheatsheet] Types, Enums & Pattern Matching — Master Cheat Sheet
> ### 1. Core Patterns
> - **Struct:** Product type (all fields present together).
> - **Enum:** Sum type (exactly one variant active, each with its own typed payload).
> - **Newtype:** `struct UserId(u64);` — compile-time type safety with zero runtime overhead.
>
> ### 2. Domain Modeling Checklist
> - [ ] Derive `Debug, Clone, PartialEq, Eq` on domain types where appropriate
> - [ ] Replace `(status: String, error: Option<String>)` pairs with a data-carrying `enum`
> - [ ] Wrap raw `u64` / `String` / `Uuid` IDs in newtypes
> - [ ] Avoid `_ =>` wildcard arms on internal domain enums so new variants trigger compiler checks

---

## Interview questions

> [!interview]
> **What does "making illegal states unrepresentable" mean in Rust?**  
> It means encoding state invariants directly in types—typically by replacing a struct full of booleans and `Option` fields with an `enum` whose variants carry only the fields valid in that specific state. Invalid combinations fail to compile rather than slipping into the database.

> [!interview]
> **What is the newtype pattern, and what is its runtime cost?**  
> Wrapping an existing type in a single-field tuple struct (`struct UserId(u64);`) creates a distinct type at compile time so `UserId` and `OrderId` cannot be mixed up. It has zero runtime memory or CPU cost.

> [!interview]
> **Why is `let ... else` useful in backend request handlers?**  
> `let Some(user) = req.user() else { return Err(StatusCode::UNAUTHORIZED); };` lets you unwrap an expected pattern and return early on failure without deep `match` nesting.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Types, Enums & Pattern Matching Quiz](/practice/quiz/backend-rust-types-enums-matching/).

<details>
<summary><strong>1. How is a Rust <code>enum</code> different from a C or Java <code>enum</code>?</strong></summary>

Rust enums are algebraic sum types (tagged unions): each variant can carry different types and numbers of fields, not just a constant integer tag.
</details>

<details>
<summary><strong>2. What happens if you add a new variant to an enum and forget to update a <code>match</code> expression without a <code>_</code> arm?</strong></summary>

The code fails to compile because `match` in Rust must be exhaustive.
</details>

<details>
<summary><strong>3. What is the runtime overhead of <code>struct TenantId(u64);</code> compared to raw <code>u64</code>?</strong></summary>

Zero—the wrapper is erased at compile time and occupies the exact same memory as `u64`.
</details>

<details>
<summary><strong>4. When should you prefer <code>if let</code> over <code>match</code>?</strong></summary>

When you only care about matching one specific variant and want to ignore all other cases concisely.
</details>

<details>
<summary><strong>5. Why can wildcard <code>_ =></code> arms be risky on internal domain enums?</strong></summary>

They suppress compiler exhaustiveness errors when new variants are added later, which can cause new states to be silently ignored.
</details>

<details>
<summary><strong>6. Which derive trait is needed to print a struct with <code>{:?}</code> or use <code>assert_eq!</code> in tests?</strong></summary>

`#[derive(Debug)]` (plus `PartialEq` for `assert_eq!`).
</details>

---

## Further Reading & Sources

- [The Rust Book: Enums and Pattern Matching](https://doc.rust-lang.org/book/ch06-00-enums.html) - Official guide to enums, `Option`, `match`, and `if let`.
- [Rust Design Patterns: Newtype](https://rust-unofficial.github.io/patterns/patterns/behavioural/newtype.html) - Idiomatic use of tuple structs for type safety.
- [The Rust Reference: `let-else` statements](https://doc.rust-lang.org/reference/statements.html#let-else-statements) - Syntax and divergence rules for `let-else`.

---

## Next

Previous: [Ownership and Borrowing](../01-ownership-and-borrowing/README.md) · Next: [Errors with Result and Option](../03-errors-with-result-and-option/README.md) · Track overview: [Track: Rust for Backend Engineers](../README.md)
