# Validation and Error Handling

<!-- hero: hld -->
**Track 19: TypeScript & Node.js for Backend Engineers · Lesson 5 of 8** · Prerequisites: Lesson 01 (`01-the-typescript-type-system`), Lesson 03 (`03-building-an-http-service`)

> [!sixty]
> 1. **Validate every external byte at the boundary.** `req.body`, `req.query`, `req.params`, webhooks, and `process.env` are `unknown` at runtime—use a schema validator (`zod`, `valibot`, or `TypeBox`) so one schema gives you both runtime parsing and TypeScript types (`z.infer<typeof Schema>`).
> 2. **Never trust client-supplied fields blindly (mass assignment).** Schema `.parse()` strips unknown fields like `role: "admin"` or `isVerified: true` before data ever reaches your service layer.
> 3. **Separate expected domain errors from unexpected crashes.** Model predictable failures (`NotFoundError`, `ConflictError`, `ValidationError`) as typed `AppError` classes or `Result<T, E>` unions; treat everything else as an internal `500`.
> 4. **Return consistent RFC 9457 Problem Details (`application/problem+json`).** Standardizing `{ type, title, status, detail, instance }` across every `4xx`/`5xx` endpoint simplifies frontend and partner integrations.
> 5. **Never leak stack traces, SQL queries, or secrets in `5xx` responses.** Log full error details + `requestId` server-side, and send clients a safe generic message with the `requestId` for support correlation.

## Roadmap

In TypeScript backends, compile-time types give a false sense of security if you forget that JSON over HTTP is untyped text. Without boundary validation and structured error mapping, malformed inputs either crash your process or leak internal SQL stack traces to attackers.

After this lecture you will be able to:
- Validate HTTP bodies, query strings, route params, and environment variables at runtime using Zod while deriving static TypeScript types via `z.infer`.
- Distinguish operational (expected) domain errors from programmer bugs using typed `AppError` hierarchies or `Result<T, E>` discriminated unions.
- Implement a centralized error-handling middleware that formats RFC 9457 (`application/problem+json`) responses.
- Prevent mass-assignment vulnerabilities and sensitive stack-trace leaks in production.

> [!key]
> A schema at the HTTP boundary is the single source of truth: it rejects bad payloads with `400`/`422`, strips unexpected fields, and hands your business logic a statically typed value it can actually trust.

---

## Why This Matters

Suppose your TypeScript interface says `interface TransferInput { amountCents: number; toAccountId: string }`. A malicious or buggy client sends `{ "amountCents": -50000, "toAccountId": 123, "role": "admin" }`. TypeScript already compiled and vanished—so without runtime validation, `-50000` credits the sender's account, `123` crashes a `.startsWith()` call, or `role: "admin"` gets spread into `db.update(user)`.

---

## 1. Architectural Mental Model: The Trust Boundary & Error Funnel

Everything outside your process—HTTP requests, webhooks, database rows from migrations, environment variables—enters as `unknown`. Validation converts `unknown` into trusted domain types; errors funnel into one global mapper.

```mermaid
flowchart LR
    Client["Untrusted Client JSON<br/>(unknown)"] -->|Zod .safeParse| Valid{"Valid?"}
    Valid -->|No| E400["422 Unprocessable Entity<br/>(Problem Details + field errors)"]
    Valid -->|Yes| Service["Typed Domain Service<br/>(CreateOrderInput)"]
    Service -->|AppError| Mapper["Global Error Middleware"]
    Service -->|Unexpected Bug| Mapper
    Mapper -->|Operational 4xx| Safe4xx["Safe 4xx JSON + requestId"]
    Mapper -->|Internal 500| Safe500["Log stack server-side<br/>Return generic 500 + requestId"]
```

> [!model]
> Think of boundary validation like **customs inspection at an international border**: once luggage (JSON) passes customs (`Schema.safeParse`), domestic flights (your internal service and repository functions) can trust the contents without re-inspecting every bag.

> [!pitfall]
> **Returning `err.message` or `err.stack` directly in `500` HTTP responses.** Database drivers often include table names, constraint names, or partial SQL queries in `err.message`. Always log the full error internally and return a generic `"Internal Server Error"` with `requestId` to the caller.

---

## 2. Systematic Comparison Grids

### Validation Libraries in TypeScript Backends

| Library | Type Inference | Bundle / Speed | Best Fit |
| :--- | :--- | :--- | :--- |
| **Zod** | `z.infer<typeof Schema>` | Rich DX, moderate speed | Most TypeScript APIs, Hono, tRPC |
| **Valibot** | `v.InferOutput<typeof Schema>` | Tiny tree-shakeable footprint, fast | Edge/serverless & size-sensitive services |
| **TypeBox** | `Static<typeof Schema>` | Compiles to JSON Schema + Ajv (fastest) | Fastify & OpenAPI-first high-RPS APIs |

### Exceptions (`AppError`) vs `Result<T, E>` Pattern

| Approach | Pros | Cons | When to Use |
| :--- | :--- | :--- | :--- |
| **Typed `AppError` + Central Middleware** | Idiomatic JS/TS; clean happy path; works naturally with `async/await` | Callers don't see possible errors in function return types | HTTP route handlers + global error middleware |
| **`Result<T, E>` Discriminated Union** | Forces callers to handle every error variant at compile time | More boilerplate (`if (!res.ok) return res`) | Critical domain logic (payments, state machines) |

---

## 3. Production War Story Post-Mortem: The Mass-Assignment Privilege Escalation

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Security Vulnerability — Unauthorized Admin Access) |
| **Detection / Resolution Time** | Reported via bug bounty / Patched in 40 minutes |
| **Impact** | Any registered user could pass `"role": "admin"` in `PATCH /api/me` and elevate privileges |

### What Happened

The profile update endpoint cast `const body = req.body as UpdateProfileDto` and passed `body` straight into `await db.users.update({ where: { id: userId }, data: body })`. Because TypeScript's `as` is erased at runtime, sending `{ "displayName": "Alice", "role": "admin" }` wrote `role = 'admin'` directly to PostgreSQL.

### The Fix & Architectural Hardening

1. Replaced `as UpdateProfileDto` with a strict Zod schema (`z.object({ displayName: z.string().min(1).max(80) })`), which strips unrecognized keys by default.
2. Explicitly whitelisted columns in the repository `UPDATE` query rather than spreading request objects.

---

## 4. Production Implementation: Zod Boundary + RFC 9457 Error Mapper

````carousel
```typescript
// src/errors.ts — typed operational errors + RFC 9457 Problem Details
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super(404, 'RESOURCE_NOT_FOUND', `${resource} ${id} was not found`);
  }
}

export class ValidationError extends AppError {
  constructor(details: unknown) {
    super(422, 'VALIDATION_ERROR', 'Request validation failed', details);
  }
}

export function toProblemDetails(err: unknown, requestId: string) {
  if (err instanceof AppError) {
    return {
      status: err.status,
      body: {
        type: `https://api.example.com/errors/${err.code.toLowerCase()}`,
        title: err.code,
        status: err.status,
        detail: err.message,
        instance: requestId,
        ...(err.details !== undefined ? { errors: err.details } : {}),
      },
    };
  }

  // Unexpected bug: log full `err` internally, never expose details externally
  return {
    status: 500,
    body: {
      type: 'https://api.example.com/errors/internal_server_error',
      title: 'INTERNAL_SERVER_ERROR',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: requestId,
    },
  };
}
```
<!-- slide -->
```typescript
// src/validation.ts — runtime schema + inferred TypeScript type
import { z } from 'zod';
import { ValidationError } from './errors.js';

export const CreateOrderSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(100),
  note: z.string().max(200).optional(),
});

export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;

export function parseBody<T extends z.ZodTypeAny>(
  schema: T,
  raw: unknown
): z.infer<T> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(result.error.flatten().fieldErrors);
  }
  return result.data;
}
```
````

---

## 5. Hands-On Verification Workflow

Test invalid payloads and confirm unknown keys are stripped:

```bash
# Send invalid quantity + injected role field; expect 422 Problem Details
curl -i -X POST http://localhost:3000/orders \
  -H "Content-Type: application/json" \
  -d '{"productId":"not-a-uuid","quantity":-5,"role":"admin"}'
```

> [!cheatsheet] Validation and Error Handling — Master Cheat Sheet
> ### 1. Boundary Validation
> - **Single Source of Truth:** Define Zod/Valibot/TypeBox schemas at the edge and infer TS types (`z.infer`).
> - **Strip Unknown Keys:** Never spread raw `req.body` into DB `INSERT` or `UPDATE` calls.
>
> ### 2. Error Architecture
> - **Operational (`4xx`) vs Programmer (`5xx`):** `AppError` subclasses carry explicit status + code; unknown errors become safe `500`s.
> - **RFC 9457:** Return `Content-Type: application/problem+json` with `type`, `title`, `status`, `detail`, and `instance` (`requestId`).
>
> ### 3. Security & Reliability Checklist
> - [ ] Validate `req.body`, `req.query`, `req.params`, and `process.env` at runtime
> - [ ] Never return `err.stack` or raw DB error messages in production `500` responses
> - [ ] Log full error + stack + `requestId` server-side before returning the safe response

---

## Interview questions

> [!interview]
> **Why isn't TypeScript enough to validate incoming HTTP request bodies?**  
> TypeScript types are erased during compilation to JavaScript. At runtime, Node.js has no knowledge of interfaces or type aliases, so a client can send missing fields, wrong types, or extra admin properties unless you parse `unknown` payloads with a runtime schema validator like Zod.

> [!interview]
> **How do you prevent mass-assignment vulnerabilities in a TypeScript API?**  
> Never pass `req.body` directly to an ORM or SQL `UPDATE`. Parse the input through a strict schema validator that strips unknown properties (or rejects them with `.strict()`), and explicitly map validated fields to database columns.

> [!interview]
> **How should a centralized error handler distinguish expected business errors from unexpected crashes?**  
> Define an `AppError` base class (or `Result` union) for known operational conditions (`NotFoundError` -> 404, `ConflictError` -> 409, `ValidationError` -> 422). In the global error middleware, `err instanceof AppError` returns its structured `4xx` Problem Details payload, while any unknown `Error` logs the full stack server-side and returns a generic `500` with the `requestId`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Validation & Error Handling Quiz](/practice/quiz/backend-ts-validation-error-handling/).

<details>
<summary><strong>1. What does `z.infer<typeof CreateUserSchema>` give you?</strong></summary>

It automatically derives the static TypeScript type from the runtime Zod schema, eliminating duplicate interface definitions.
</details>

<details>
<summary><strong>2. What security vulnerability occurs when you pass `req.body as UpdateUserDto` straight into `db.users.update()`?</strong></summary>

**Mass assignment**—an attacker can include extra fields like `"role": "admin"` or `"balance": 99999` that TypeScript didn't strip at runtime.
</details>

<details>
<summary><strong>3. What `Content-Type` header does RFC 9457 Problem Details use?</strong></summary>

`application/problem+json`.
</details>

<details>
<summary><strong>4. Why should a `500 Internal Server Error` response include a `requestId` but NOT `err.stack`?</strong></summary>

`err.stack` can expose internal file paths, SQL queries, and secrets to attackers, while `requestId` lets engineers look up the full server-side log safely.
</details>

<details>
<summary><strong>5. When is a `Result<T, E>` union preferable to `throw new AppError()`?</strong></summary>

In core domain/billing logic where you want the TypeScript compiler to force every caller to explicitly handle each failure variant.
</details>

<details>
<summary><strong>6. What is the difference between `schema.parse(raw)` and `schema.safeParse(raw)` in Zod?</strong></summary>

`parse` throws a `ZodError` on invalid input; `safeParse` returns `{ success: true, data }` or `{ success: false, error }` without throwing.
</details>

---

## Further Reading & Sources

- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html)
- [Zod Documentation](https://zod.dev/)
- [OWASP API Security Top 10: Mass Assignment / Broken Object Property Level Authorization](https://owasp.org/API-Security/)

---

## Next

Previous: [Building an HTTP Service](../03-building-an-http-service/README.md) · Next: [Working with Databases](../05-working-with-databases/README.md) · Track overview: [Track: TypeScript and Node.js for Backend Engineers](../README.md)
