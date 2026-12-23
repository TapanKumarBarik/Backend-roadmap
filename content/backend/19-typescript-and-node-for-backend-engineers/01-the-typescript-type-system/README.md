# The TypeScript Type System

<!-- hero: hld -->
**Track 19: TypeScript & Node.js for Backend Engineers · Lesson 2 of 8** · Prerequisites: Lesson 00 (`00-why-typescript-and-node-js-for-backends`)

> [!sixty]
> 1. **TypeScript is structurally typed, not nominally typed.** Two types with identical shapes are interchangeable—even `UserId` and `OrderId` if both are `string`—unless you use branded types to enforce domain boundaries.
> 2. **Discriminated unions make invalid states unrepresentable.** Pairing a literal tag (`status: 'paid' | 'failed'`) with variant-specific fields lets `switch` + `never` exhaustiveness catch unhandled cases at compile time.
> 3. **Prefer `unknown` over `any` at every trust boundary.** `any` disables type checking and infects callers; `unknown` forces explicit narrowing (`typeof`, `in`, or type predicates) before property access.
> 4. **Generics + utility types eliminate DTO duplication.** `Pick`, `Omit`, `Partial`, `Record`, and `extends` constraints let you derive `CreateUserInput` and `PublicUser` from one canonical entity type.
> 5. **`satisfies` validates shape without widening literals.** Using `as const satisfies Record<string, RouteConfig>` checks the contract while preserving exact literal keys for autocomplete and type inference.

## Roadmap

In backend codebases, most bugs aren't algorithmic—they are mismatched shapes: passing an `orderId` where a `userId` was expected, forgetting a newly added payment state in a `switch`, or letting `any` leak out of `JSON.parse()`.

After this lecture you will be able to:
- Model domain entities using interfaces, type aliases, discriminated unions, and branded IDs.
- Write reusable generic functions and DTOs using `extends`, `keyof`, `Pick`, `Omit`, and `Record`.
- Narrow `unknown` values safely with control-flow analysis, `in` checks, and `is` type predicates.
- Enforce exhaustive branch handling using the `never` type so new enum/union variants fail at compile time.

> [!key]
> A well-designed TypeScript type system turns entire classes of production runtime bugs—wrong IDs, missing switch branches, and unchecked `undefined`s—into immediate compiler errors.

---

## Why This Matters

When you work on a 50-endpoint backend with a team, the hardest part isn't writing a single route handler—it's evolving data models safely six months later. If you add a `'refunded'` status to an order, how do you guarantee every webhook, billing job, and API serializer handles it?

If you model statuses as loose `string`s or optional bags of fields (`{ data?: T; error?: E }`), the compiler can't help you. If you model them with **discriminated unions**, **exhaustiveness checks**, and **`unknown`-first narrowing**, the TypeScript compiler acts like an automated pair programmer that highlights every file you forgot to update.

---

## 1. Architectural Mental Model: Structural Typing & Narrowing Flow

Unlike Java or C# (nominal typing, where class names determine compatibility), TypeScript uses **structural typing**: if it has the required properties, it matches.

```mermaid
flowchart TD
    Raw["Raw Input: unknown<br/>(JSON.parse / req.body)"] -->|Type Guard / Narrowing| Check{"Discriminant<br/>kind / status?"}
    Check -->|"'ok'"| Ok["{ kind: 'ok', data: Order }"]
    Check -->|"'error'"| Err["{ kind: 'error', code: string }"]
    Check -->|default| Never["assertNever(x)<br/>Compile error if unhandled!"]
```

> [!model]
> Think of TypeScript types as **sets of possible values**: `never` is the empty set (0 values), `'admin'` is a 1-value set, `string` is an infinite set, and `unknown` is the universal set of all possible values. Narrowing (`if (typeof x === 'string')`) shrinks the set step by step until only valid operations remain.

> [!pitfall]
> **Using `any` as an escape hatch for `JSON.parse()` or `catch (err)`.** `any` silently turns off the type checker for every expression it touches. Always treat external data and caught errors as `unknown` and narrow them explicitly.

### Structural Typing Trap: Branded Types

Because both `UserId` and `OrderId` are strings at runtime, a plain type alias won't stop you from swapping them:

```typescript
type UserId = string & { readonly __brand: 'UserId' };
type OrderId = string & { readonly __brand: 'OrderId' };

function getOrderForUser(userId: UserId, orderId: OrderId) {
  return { userId, orderId };
}

const uid = 'usr_123' as UserId;
const oid = 'ord_456' as OrderId;

// getOrderForUser(oid, uid); // Compile Error: OrderId is not assignable to UserId!
getOrderForUser(uid, oid);    // OK
```

Zero runtime cost—`__brand` never exists in emitted JavaScript—yet it prevents ID-swap bugs across your service layer.

---

## 2. Systematic Comparison Grids

### `interface` vs `type` vs `unknown` vs `any`

| Construct | Best Used For | Key Capability / Limitation |
| :--- | :--- | :--- |
| **`interface`** | Object contracts, class shapes, service ports | Supports declaration merging and `extends`; cannot express unions or primitives |
| **`type`** | Unions, intersections, tuples, mapped/utility types | Expressive (`A \| B`, `Pick<T, K>`); cannot be reopened after declaration |
| **`unknown`** | Untrusted inputs (`JSON.parse`, `catch (e)`) | Type-safe top type: must narrow before reading properties or calling methods |
| **`any`** | **Avoid** (only temporary JS migration shims) | Disables type checking completely; propagates unsafety to callers |
| **`never`** | Exhaustiveness checks, functions that always throw | Empty set: assignable to everything, nothing (except `never`) is assignable to it |

### Essential Backend Utility Types

| Utility Type | Example | Backend Use Case |
| :--- | :--- | :--- |
| **`Pick<T, K>`** | `Pick<User, 'id' \| 'email'>` | Public response DTOs without `passwordHash` |
| **`Omit<T, K>`** | `Omit<User, 'id' \| 'createdAt'>` | Create-entity input payloads |
| **`Partial<T>`** | `Partial<Omit<User, 'id'>>` | `PATCH` update payloads |
| **`Record<K, V>`** | `Record<ErrorCode, number>` | Exhaustive mapping from error codes to HTTP status codes |
| **`ReturnType<F>`** | `Awaited<ReturnType<typeof loadConfig>>` | Inferring resolved config type without duplicating an interface |

---

## 3. Production War Story Post-Mortem: The Unhandled `'refunded'` State

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-2** (Double-Payouts in Billing Settlement Job) |
| **Detection / Resolution Time** | Detected in 4 hours during finance reconciliation / Fixed in 35 minutes |
| **Impact** | 140 refunded orders were treated as `'pending'` and re-queued for merchant payout |

### What Happened

A payments team added `'refunded'` to their `PaymentStatus` union (`'pending' | 'paid' | 'failed' | 'refunded'`). The settlement worker had an `if / else` block checking `if (payment.status === 'paid') { ... } else { queueRetry(payment); }`—with no exhaustiveness check. Because `'refunded'` wasn't `'paid'`, it fell into the `else` branch and triggered retries.

### The Fix & Architectural Hardening

They refactored the status model into a **discriminated union** and added an `assertNever` helper in `default`:

```typescript
type Payment =
  | { status: 'pending'; retryCount: number }
  | { status: 'paid'; settledAt: Date }
  | { status: 'failed'; reason: string }
  | { status: 'refunded'; refundedAt: Date };

function assertNever(x: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(x)}`);
}

function processPayment(p: Payment): string {
  switch (p.status) {
    case 'pending':  return `retry #${p.retryCount}`;
    case 'paid':     return `settled ${p.settledAt.toISOString()}`;
    case 'failed':   return `failed: ${p.reason}`;
    case 'refunded': return `refunded ${p.refundedAt.toISOString()}`;
    default:         return assertNever(p); // Compile error if any case is missing!
  }
}
```

---

## 4. Production Implementation: Generics, Narrowing & `satisfies`

````carousel
```typescript
// Generic repository contract + DTO derivation
export interface Entity {
  readonly id: string;
  readonly createdAt: Date;
}

export interface User extends Entity {
  email: string;
  passwordHash: string;
  role: 'admin' | 'member';
}

export type PublicUser = Omit<User, 'passwordHash'>;
export type CreateUserInput = Omit<User, 'id' | 'createdAt' | 'passwordHash'> & {
  password: string;
};

export function indexById<T extends Entity>(items: readonly T[]): Record<string, T> {
  const map: Record<string, T> = {};
  for (const item of items) {
    map[item.id] = item;
  }
  return map;
}
```
<!-- slide -->
```typescript
// Type predicate narrowing + `satisfies` for config tables
export interface ApiErrorShape {
  code: string;
  message: string;
}

export function isApiErrorShape(val: unknown): val is ApiErrorShape {
  return (
    typeof val === 'object' &&
    val !== null &&
    'code' in val &&
    typeof val.code === 'string' &&
    'message' in val &&
    typeof val.message === 'string'
  );
}

const HTTP_STATUS_BY_CODE = {
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  CONFLICT: 409,
} as const satisfies Record<string, number>;

// TypeScript knows HTTP_STATUS_BY_CODE.NOT_FOUND is literal `404`, not just `number`!
```
````

---

## 5. Hands-On Verification Workflow

Test structural typing, `never` exhaustiveness, and `unknown` narrowing locally:

```bash
# Create a quick scratch check (or run in your project) and verify with tsc
npx tsc --noEmit
```

> [!cheatsheet] The TypeScript Type System — Master Cheat Sheet
> ### 1. Core Design Patterns
> - **Discriminated Unions:** Tag every variant with a literal (`kind` or `status`) and enforce exhaustiveness with `assertNever(x: never)`.
> - **Branded Types:** `string & { readonly __brand: 'UserId' }` prevents mixing domain IDs at zero runtime cost.
> - **DTO Derivation:** Use `Pick`, `Omit`, and `Partial` from one canonical entity instead of copy-pasting fields.
>
> ### 2. Narrowing & Safety Checklist
> - [ ] Type `JSON.parse()` and `catch (err)` as `unknown`, never `any`
> - [ ] Write `val is MyType` predicates when validating external objects
> - [ ] Use `satisfies` on configuration maps to validate types without losing literal autocomplete
> - [ ] Enable `"noUncheckedIndexedAccess": true` so `map[id]` is `T | undefined`

---

## Interview questions

> [!interview]
> **What is the difference between structural typing and nominal typing, and how do you simulate nominal typing in TypeScript?**  
> In structural typing (used by TypeScript), type compatibility is based on property shapes rather than explicit type names. Two `string` aliases like `UserId` and `OrderId` are interchangeable. To enforce nominal safety without runtime overhead, use a **branded type** (`string & { readonly __brand: 'UserId' }`) so the compiler treats them as distinct.

> [!interview]
> **Why should you prefer `unknown` over `any` when handling `catch (err)` or `JSON.parse()`?**  
> `any` completely disables TypeScript checking, allowing invalid property access or method calls to compile and crash in production. `unknown` forces you to narrow the value (`err instanceof Error`, `typeof`, or a schema validator) before using it.

> [!interview]
> **How do discriminated unions and `never` prevent bugs as a codebase evolves?**  
> A discriminated union pairs a shared literal tag (e.g., `status: 'paid' | 'failed'`) with variant-specific fields. In a `switch` statement, passing the `default` branch to `assertNever(x: never)` causes a compile-time error the moment a new union member is added and not yet handled.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question TypeScript Type System Quiz](/practice/quiz/backend-ts-type-system/).

<details>
<summary><strong>1. If `type A = { id: string }` and `type B = { id: string }`, can you pass a value of type `A` to a function expecting `B`?</strong></summary>

Yes. TypeScript is structurally typed, so identical object shapes are mutually assignable regardless of their alias names.
</details>

<details>
<summary><strong>2. What does `Omit<User, 'passwordHash'>` produce?</strong></summary>

A new type containing all properties of `User` except `passwordHash`.
</details>

<details>
<summary><strong>3. What happens if you call `.toUpperCase()` on a variable typed as `unknown` without narrowing first?</strong></summary>

TypeScript refuses to compile (`'x' is of type 'unknown'`), forcing you to check `typeof x === 'string'` first.
</details>

<details>
<summary><strong>4. Why does `const cfg = { port: 8080 } satisfies Record<string, number>` beat `: Record<string, number>`?</strong></summary>

With `: Record<string, number>`, TypeScript forgets that `cfg.port` exists as a specific key and widens `8080` to `number`. `satisfies` checks the `Record<string, number>` constraint while keeping the exact key `port` and literal `8080`.
</details>

<details>
<summary><strong>5. What does the return type `x is ApiError` signify on a function?</strong></summary>

It is a **type predicate** (custom type guard): when the function returns `true`, TypeScript narrows the argument `x` to `ApiError` in that `if` branch.
</details>

<details>
<summary><strong>6. What is the purpose of `function assertNever(x: never): never` in a `switch` default branch?</strong></summary>

Exhaustiveness checking: if all union variants are handled, `x` narrows to `never` and compiles cleanly; if a variant is missed, TypeScript fails compilation.
</details>

---

## Further Reading & Sources

- [TypeScript Handbook: Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [TypeScript Handbook: Utility Types](https://www.typescriptlang.org/docs/handbook/utility-types.html)
- [TypeScript 4.9 Release Notes: The `satisfies` Operator](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html)

---

## Next

Previous: [Why TypeScript and Node.js for Backends](../00-why-typescript-and-node-js-for-backends/README.md) · Next: [The Event Loop, Promises and async/await](../02-the-event-loop-promises-and-async-await/README.md) · Track overview: [Track: TypeScript and Node.js for Backend Engineers](../README.md)
